import type { CarEvent, EventTypeName, RefuelEvent, ServiceEvent } from '../models/event.model';
import {
	STATS_EVENT_TYPE_LABELS,
	STATS_EVENT_TYPE_ORDER,
	type StatsCalculationInput,
	type StatsChartPoint,
	type StatsMonth,
	type StatsPeriod,
	type VehicleStats,
} from '../models/stats.model';
import { kilometersToDisplay } from './units-format.util';

interface DateRangeBounds {
	from: Date | null;
	to: Date | null;
}

export function calculateVehicleStats(events: CarEvent[], input: StatsCalculationInput): VehicleStats {
	const scopedEvents: CarEvent[] = filterEventsForStats(events, input);
	const totalSpent: number = scopedEvents.reduce((sum: number, event: CarEvent) => sum + (event.cost ?? 0), 0);
	const monthCount: number = countCalendarMonths(scopedEvents);
	const averageMonthlySpend: number = scopedEvents.length === 0 ? 0 : totalSpent / monthCount;
	const refuelEvents: RefuelEvent[] = scopedEvents.filter(isRefuelEvent);
	const totalLiters: number = refuelEvents.reduce(
		(sum: number, event: RefuelEvent) => sum + event.metadata.liters,
		0
	);
	const refuelSpent: number = refuelEvents.reduce((sum: number, event: RefuelEvent) => sum + (event.cost ?? 0), 0);
	const mileageKm: number = calculateMileageKm(scopedEvents);
	const mileageDisplay: number = kilometersToDisplay(mileageKm, input.distanceUnit);

	return {
		currency: input.currency,
		distanceUnit: input.distanceUnit,
		totalSpent,
		averageMonthlySpend,
		monthlyOwnershipCost: averageMonthlySpend,
		refuelCount: refuelEvents.length,
		totalLiters,
		averagePricePerLiter: totalLiters > 0 ? refuelSpent / totalLiters : null,
		mileageKm,
		mileageDisplay,
		eventCount: scopedEvents.length,
		mostExpensiveMonth: findMostExpensiveMonth(scopedEvents),
		litersPer100Km: mileageKm > 0 && totalLiters > 0 ? (totalLiters / mileageKm) * 100 : null,
		costPerDistanceUnit: mileageDisplay > 0 ? totalSpent / mileageDisplay : null,
		frequentServiceType: findFrequentServiceType(scopedEvents),
	};
}

/** Сумма расходов по календарным месяцам. Пустые месяцы между первым и последним заполняются нулём. */
export function buildMonthlySpendSeries(events: CarEvent[], input: StatsCalculationInput): StatsChartPoint[] {
	const scopedEvents: CarEvent[] = filterEventsForStats(events, input);
	if (scopedEvents.length === 0) {
		return [];
	}

	const totals: Map<string, number> = new Map<string, number>();
	let firstYear: number = scopedEvents[0].date.getFullYear();
	let firstMonth: number = scopedEvents[0].date.getMonth() + 1;
	let lastYear: number = firstYear;
	let lastMonth: number = firstMonth;

	for (const event of scopedEvents) {
		const year: number = event.date.getFullYear();
		const month: number = event.date.getMonth() + 1;
		const key: string = `${year}-${month}`;
		totals.set(key, (totals.get(key) ?? 0) + (event.cost ?? 0));
		if (year < firstYear || (year === firstYear && month < firstMonth)) {
			firstYear = year;
			firstMonth = month;
		}
		if (year > lastYear || (year === lastYear && month > lastMonth)) {
			lastYear = year;
			lastMonth = month;
		}
	}

	const includeYear: boolean = firstYear !== lastYear;
	const points: StatsChartPoint[] = [];
	let year: number = firstYear;
	let month: number = firstMonth;
	while (year < lastYear || (year === lastYear && month <= lastMonth)) {
		points.push({
			label: formatChartMonth(year, month, includeYear),
			value: totals.get(`${year}-${month}`) ?? 0,
		});
		month += 1;
		if (month > 12) {
			month = 1;
			year += 1;
		}
	}

	return points;
}

/** Одометр событий по дате, в единицах отображения. События без пробега не входят в ряд. */
export function buildOdometerSeries(events: CarEvent[], input: StatsCalculationInput): StatsChartPoint[] {
	const scopedEvents: CarEvent[] = filterEventsForStats(events, input);
	const withOdometer: CarEvent[] = scopedEvents.filter((event: CarEvent) => {
		return event.odometer !== null && event.odometer !== undefined;
	});
	withOdometer.sort((left: CarEvent, right: CarEvent) => {
		const dateDifference: number = left.date.getTime() - right.date.getTime();
		if (dateDifference !== 0) {
			return dateDifference;
		}
		return (left.odometer ?? 0) - (right.odometer ?? 0);
	});

	return withOdometer.map((event: CarEvent) => ({
		label: event.date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }),
		value: kilometersToDisplay(event.odometer ?? 0, input.distanceUnit),
	}));
}

/** Сумма расходов по типам событий. Категории без трат не входят в ряд. */
export function buildCategorySpendSeries(events: CarEvent[], input: StatsCalculationInput): StatsChartPoint[] {
	const scopedEvents: CarEvent[] = filterEventsForStats(events, input);
	const totals: Map<EventTypeName, number> = new Map<EventTypeName, number>();

	for (const event of scopedEvents) {
		totals.set(event.eventTypeName, (totals.get(event.eventTypeName) ?? 0) + (event.cost ?? 0));
	}

	return STATS_EVENT_TYPE_ORDER.filter((eventType: EventTypeName) => (totals.get(eventType) ?? 0) > 0).map(
		(eventType: EventTypeName) => ({
			label: STATS_EVENT_TYPE_LABELS[eventType],
			value: totals.get(eventType) ?? 0,
		})
	);
}

/** Число событий каждого типа. Типы без событий не входят в ряд. */
export function buildEventTypeShareSeries(events: CarEvent[], input: StatsCalculationInput): StatsChartPoint[] {
	const scopedEvents: CarEvent[] = filterEventsForStats(events, input);
	const counts: Map<EventTypeName, number> = new Map<EventTypeName, number>();

	for (const event of scopedEvents) {
		counts.set(event.eventTypeName, (counts.get(event.eventTypeName) ?? 0) + 1);
	}

	return STATS_EVENT_TYPE_ORDER.filter((eventType: EventTypeName) => (counts.get(eventType) ?? 0) > 0).map(
		(eventType: EventTypeName) => ({
			label: STATS_EVENT_TYPE_LABELS[eventType],
			value: counts.get(eventType) ?? 0,
		})
	);
}

/**
 * Расход л/100 км между соседними заправками с одометром.
 * Берутся литры второй заправки и положительная дистанция между показаниями.
 */
export function buildFuelConsumptionSeries(events: CarEvent[], input: StatsCalculationInput): StatsChartPoint[] {
	const scopedEvents: CarEvent[] = filterEventsForStats(events, input);
	const refuels: RefuelEvent[] = scopedEvents.filter(isRefuelEvent).filter((event: RefuelEvent) => {
		return event.odometer !== null && event.odometer !== undefined;
	});
	refuels.sort((left: RefuelEvent, right: RefuelEvent) => {
		const dateDifference: number = left.date.getTime() - right.date.getTime();
		if (dateDifference !== 0) {
			return dateDifference;
		}
		return (left.odometer ?? 0) - (right.odometer ?? 0);
	});

	const points: StatsChartPoint[] = [];
	for (let index = 1; index < refuels.length; index += 1) {
		const previousRefuel: RefuelEvent = refuels[index - 1];
		const currentRefuel: RefuelEvent = refuels[index];
		const distanceKm: number = (currentRefuel.odometer ?? 0) - (previousRefuel.odometer ?? 0);
		if (distanceKm <= 0) {
			continue;
		}
		points.push({
			label: currentRefuel.date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }),
			value: (currentRefuel.metadata.liters / distanceKm) * 100,
		});
	}

	return points;
}

export function filterEventsForStats(events: CarEvent[], input: StatsCalculationInput): CarEvent[] {
	const dateRange: DateRangeBounds = getStatsDateRange(input.period, input.now ?? new Date());
	const carId: string | null | undefined = input.carId;

	return events.filter((event: CarEvent) => {
		if (carId !== null && carId !== undefined && event.carId !== carId) {
			return false;
		}
		if (dateRange.from !== null && event.date < dateRange.from) {
			return false;
		}
		if (dateRange.to !== null && event.date > dateRange.to) {
			return false;
		}
		return true;
	});
}

export function getStatsDateRange(period: StatsPeriod, now: Date): DateRangeBounds {
	const endOfToday: Date = endOfDay(now);

	switch (period.preset) {
		case 'all':
			return { from: null, to: null };
		case 'last30days':
			return { from: startOfDay(addDays(now, -30)), to: endOfToday };
		case 'last90days':
			return { from: startOfDay(addDays(now, -90)), to: endOfToday };
		case 'last365days':
			return { from: startOfDay(addDays(now, -365)), to: endOfToday };
		case 'currentYear':
			return { from: startOfDay(new Date(now.getFullYear(), 0, 1)), to: endOfToday };
		case 'custom': {
			const from: Date | null = period.dateFrom ? parseIsoDate(period.dateFrom) : null;
			const to: Date | null = period.dateTo ? parseIsoDate(period.dateTo) : null;
			return {
				from: from ? startOfDay(from) : null,
				to: to ? endOfDay(to) : null,
			};
		}
		default:
			return { from: null, to: null };
	}
}

function calculateMileageKm(events: CarEvent[]): number {
	const odometerValues: number[] = events
		.map((event: CarEvent) => event.odometer)
		.filter((odometer: number | null | undefined): odometer is number => {
			return odometer !== null && odometer !== undefined;
		});

	if (odometerValues.length < 2) {
		return 0;
	}

	return Math.max(...odometerValues) - Math.min(...odometerValues);
}

function countCalendarMonths(events: CarEvent[]): number {
	if (events.length === 0) {
		return 1;
	}

	const timestamps: number[] = events.map((event: CarEvent) => event.date.getTime());
	const firstDate: Date = new Date(Math.min(...timestamps));
	const lastDate: Date = new Date(Math.max(...timestamps));
	const monthSpan: number =
		(lastDate.getFullYear() - firstDate.getFullYear()) * 12 + (lastDate.getMonth() - firstDate.getMonth()) + 1;
	return Math.max(1, monthSpan);
}

function findMostExpensiveMonth(events: CarEvent[]): StatsMonth | null {
	if (events.length === 0) {
		return null;
	}

	const totals: Map<string, StatsMonth> = new Map<string, StatsMonth>();
	for (const event of events) {
		const year: number = event.date.getFullYear();
		const month: number = event.date.getMonth() + 1;
		const key: string = `${year}-${month}`;
		const current: StatsMonth = totals.get(key) ?? { year, month, amount: 0 };
		current.amount += event.cost ?? 0;
		totals.set(key, current);
	}

	let winner: StatsMonth | null = null;
	const months: StatsMonth[] = Array.from(totals.values());
	for (const candidate of months) {
		if (winner === null) {
			winner = candidate;
			continue;
		}
		if (candidate.amount > winner.amount) {
			winner = candidate;
			continue;
		}
		if (
			candidate.amount === winner.amount &&
			(candidate.year > winner.year || (candidate.year === winner.year && candidate.month > winner.month))
		) {
			winner = candidate;
		}
	}

	return winner;
}

function findFrequentServiceType(events: CarEvent[]): string | null {
	const counts: Map<string, number> = new Map<string, number>();
	for (const event of events) {
		if (!isServiceEvent(event)) {
			continue;
		}
		const serviceType: string = event.metadata.serviceType;
		counts.set(serviceType, (counts.get(serviceType) ?? 0) + 1);
	}

	let winner: string | null = null;
	let winnerCount: number = 0;
	const serviceTypes: string[] = Array.from(counts.keys()).sort();
	for (const serviceType of serviceTypes) {
		const count: number = counts.get(serviceType) ?? 0;
		if (count > winnerCount) {
			winner = serviceType;
			winnerCount = count;
		}
	}

	return winner;
}

function isRefuelEvent(event: CarEvent): event is RefuelEvent {
	return event.eventTypeName === 'refuel';
}

function isServiceEvent(event: CarEvent): event is ServiceEvent {
	return event.eventTypeName === 'service';
}

function formatChartMonth(year: number, month: number, includeYear: boolean): string {
	const monthDate: Date = new Date(year, month - 1, 1);
	return monthDate.toLocaleDateString(
		'ru-RU',
		includeYear ? { month: 'short', year: '2-digit' } : { month: 'short' }
	);
}

function addDays(date: Date, days: number): Date {
	const result: Date = new Date(date);
	result.setDate(result.getDate() + days);
	return result;
}

function startOfDay(date: Date): Date {
	const result: Date = new Date(date);
	result.setHours(0, 0, 0, 0);
	return result;
}

function endOfDay(date: Date): Date {
	const result: Date = new Date(date);
	result.setHours(23, 59, 59, 999);
	return result;
}

function parseIsoDate(isoDate: string): Date {
	const parts: string[] = isoDate.split('-');
	if (parts.length === 3) {
		const year: number = Number(parts[0]);
		const month: number = Number(parts[1]) - 1;
		const day: number = Number(parts[2]);
		return new Date(year, month, day);
	}
	return new Date(isoDate);
}
