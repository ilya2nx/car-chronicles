import type { CarEvent, RefuelEvent, ServiceEvent } from '../models/event.model';
import type { AiInsight, AiInsightPriority, AiInsightType } from '../models/ai-insight.model';
import type { CurrencyCode, DistanceUnit } from '../models/settings.model';
import type { StatsCalculationInput } from '../models/stats.model';
import { filterEventsForStats, getStatsDateRange } from './stats.util';
import { formatDistance, formatMoney, getDistanceUnitLabel, KILOMETERS_PER_MILE } from './units-format.util';

const WASH_SHARE_THRESHOLD = 0.25;
const SERVICE_SHARE_THRESHOLD = 0.4;
const FUEL_SHARE_THRESHOLD = 0.7;
const CONSUMPTION_SPIKE_RATIO = 1.2;
const FUEL_PRICE_UP_RATIO = 1.08;
const SPEND_UP_RATIO = 1.3;
const EXPENSIVE_MONTH_RATIO = 1.4;
const STALE_JOURNAL_DAYS = 45;
const SERVICE_AGE_DAYS = 365;
const MIN_MILEAGE_WITHOUT_SERVICE_KM = 1000;
const KM_SINCE_SERVICE_THRESHOLD = 8000;
const MIN_PLAUSIBLE_CONSUMPTION = 3;
const MAX_PLAUSIBLE_CONSUMPTION = 30;
const SERVICE_TYPE_MAX_LENGTH = 40;

interface ConsumptionInterval {
	dateFrom: Date;
	dateTo: Date;
	litersPer100Km: number;
}

interface MonthSpend {
	year: number;
	month: number;
	amount: number;
}

export function buildJournalRuleInsights(events: CarEvent[], input: StatsCalculationInput): AiInsight[] {
	const carId: string = input.carId ?? '';
	const now: Date = input.now ?? new Date();
	const carEvents: CarEvent[] = events.filter((event: CarEvent) => {
		return input.carId === null || input.carId === undefined || event.carId === input.carId;
	});

	if (carEvents.length === 0) {
		return [
			createInsight(
				'info',
				'medium',
				'Журнал пока пустой',
				'Добавьте заправку с пробегом, мойку или сервис — тогда появятся расход и траты.',
				carLink(carId)
			),
		];
	}

	const scopedEvents: CarEvent[] = filterEventsForStats(carEvents, { ...input, now });
	if (scopedEvents.length === 0) {
		return [
			createInsight(
				'info',
				'medium',
				'Нет данных за период',
				'За этот период записей нет. Выберите другой период или добавьте событие.',
				carLink(carId)
			),
		];
	}

	const insights: AiInsight[] = [];
	const refuelEvents: RefuelEvent[] = scopedEvents.filter(isRefuelEvent);
	const refuelsWithOdometer: RefuelEvent[] = refuelEvents.filter(hasOdometer);
	const serviceEvents: ServiceEvent[] = scopedEvents.filter(isServiceEvent);
	const mileageKm: number = calculateMileageKm(scopedEvents);
	const totalCost: number = sumCost(scopedEvents);
	const washCost: number = sumCost(scopedEvents.filter((event: CarEvent) => event.eventTypeName === 'wash'));
	const serviceCost: number = sumCost(serviceEvents);
	const refuelCost: number = sumCost(refuelEvents);
	const intervals: ConsumptionInterval[] = buildConsumptionIntervals(refuelsWithOdometer);
	const plausibleIntervals: ConsumptionInterval[] = intervals.filter(isPlausibleInterval);

	if (refuelEvents.length < 2) {
		insights.push(
			createInsight(
				'tip',
				'medium',
				'Мало заправок для расхода',
				`Чтобы посчитать литры на 100 км, нужны хотя бы две заправки с пробегом. Сейчас их ${refuelEvents.length}.`,
				carLink(carId)
			)
		);
	} else if (refuelsWithOdometer.length < 2) {
		insights.push(
			createInsight(
				'tip',
				'medium',
				'У заправок нет пробега',
				'Расход считается по одометру. Добавьте пробег хотя бы к двум заправкам периода.',
				carLink(carId)
			)
		);
	}

	if (isPeriodIncludingToday(input, now)) {
		const latestEvent: CarEvent = latestByDate(carEvents);
		const daysSinceLatest: number = daysBetween(latestEvent.date, now);
		if (daysSinceLatest > STALE_JOURNAL_DAYS) {
			insights.push(
				createInsight(
					'tip',
					'low',
					'Давно не было записей',
					`Последнее событие в журнале — ${formatDate(latestEvent.date)}. Новые заправки нужны, чтобы расход и траты не устарели.`,
					carLink(carId)
				)
			);
		}
	}

	const reversedEvent: CarEvent | null = findOdometerRollback(scopedEvents);
	if (reversedEvent !== null) {
		insights.push(
			createInsight(
				'warning',
				'high',
				'Пробег в журнале уменьшился',
				`У записи ${formatDate(reversedEvent.date)} пробег меньше, чем у более ранней. Пока цифры не сходятся, расход лучше не читать как точный.`,
				carLink(carId)
			)
		);
	}

	const implausibleInterval: ConsumptionInterval | undefined = intervals.find(
		(interval: ConsumptionInterval) => !isPlausibleInterval(interval)
	);
	if (implausibleInterval !== undefined) {
		insights.push(
			createInsight(
				'warning',
				'high',
				'Расход выглядит неправдоподобно',
				`Между заправками ${formatDate(implausibleInterval.dateFrom)} и ${formatDate(implausibleInterval.dateTo)} вышло ${formatConsumption(implausibleInterval.litersPer100Km)} л/100 км. Часто так бывает из-за пропуска заправки или ошибки в пробеге.`,
				'/tabs/stats'
			)
		);
	}

	if (plausibleIntervals.length >= 3) {
		const lastInterval: ConsumptionInterval = plausibleIntervals[plausibleIntervals.length - 1];
		const previousValues: number[] = plausibleIntervals
			.slice(0, -1)
			.map((interval: ConsumptionInterval) => interval.litersPer100Km);
		const medianValue: number = median(previousValues);
		if (medianValue > 0 && lastInterval.litersPer100Km > medianValue * CONSUMPTION_SPIKE_RATIO) {
			insights.push(
				createInsight(
					'warning',
					'high',
					'Последний бак заметно прожорливее',
					`На отрезке до ${formatDate(lastInterval.dateTo)} вышло ${formatConsumption(lastInterval.litersPer100Km)} л/100 км, обычно по журналу около ${formatConsumption(medianValue)}. Имеет смысл сверить литры и пробег этой заправки.`,
					'/tabs/stats'
				)
			);
		}
	}

	if (serviceEvents.length === 0 && mileageKm >= MIN_MILEAGE_WITHOUT_SERVICE_KM) {
		insights.push(
			createInsight(
				'warning',
				'high',
				'Нет записи о сервисе',
				`За период пробег ${formatDistance(mileageKm, input.distanceUnit)}, сервисных записей нет. Если обслуживание было, его стоит отметить в журнале.`,
				carLink(carId)
			)
		);
	}

	const latestService: ServiceEvent | null = findLatestService(carEvents);
	if (latestService !== null && daysBetween(latestService.date, now) > SERVICE_AGE_DAYS) {
		insights.push(
			createInsight(
				'warning',
				'high',
				'Давно не было записи о сервисе',
				`Последний сервис в журнале — ${formatDate(latestService.date)}, вид работ: ${clipServiceType(latestService.metadata.serviceType)}. Это напоминание по записям, не проверка состояния авто.`,
				carLink(carId)
			)
		);
	}

	if (latestService !== null && hasOdometer(latestService)) {
		const currentOdometerKm: number | null = maxOdometer(carEvents);
		if (currentOdometerKm !== null) {
			const distanceSinceServiceKm: number = currentOdometerKm - (latestService.odometer ?? 0);
			if (distanceSinceServiceKm >= KM_SINCE_SERVICE_THRESHOLD) {
				insights.push(
					createInsight(
						'tip',
						'medium',
						'После сервиса уже большой пробег',
						`С записи «${clipServiceType(latestService.metadata.serviceType)}» от ${formatDate(latestService.date)} прошло ${formatDistance(distanceSinceServiceKm, input.distanceUnit)}. Сверьте это со своим обычным интервалом обслуживания.`,
						carLink(carId)
					)
				);
			}
		}
	}

	if (plausibleIntervals.length >= 2) {
		const values: number[] = plausibleIntervals.map((interval: ConsumptionInterval) => interval.litersPer100Km);
		insights.push(
			createInsight(
				'info',
				'medium',
				`Средний расход ${formatConsumption(average(values))} л/100 км`,
				`По ${values.length} отрезкам между заправками. Лучший — ${formatConsumption(Math.min(...values))}, худший — ${formatConsumption(Math.max(...values))}.`,
				'/tabs/stats'
			)
		);
	}

	const pricedRefuels: RefuelEvent[] = [...refuelEvents]
		.filter((event: RefuelEvent) => typeof event.metadata.pricePerLiter === 'number')
		.sort(compareByDate);
	if (pricedRefuels.length >= 3) {
		const recentPrices: number[] = pricedRefuels
			.slice(-2)
			.map((event: RefuelEvent) => event.metadata.pricePerLiter ?? 0);
		const earlierPrices: number[] = pricedRefuels
			.slice(0, -2)
			.map((event: RefuelEvent) => event.metadata.pricePerLiter ?? 0);
		const recentAverage: number = average(recentPrices);
		const earlierAverage: number = average(earlierPrices);
		if (earlierAverage > 0 && recentAverage > earlierAverage * FUEL_PRICE_UP_RATIO) {
			insights.push(
				createInsight(
					'info',
					'low',
					'Литр стал дороже',
					`Недавние заправки в среднем по ${formatMoney(recentAverage, input.currency)} за литр, раньше в этом периоде — ${formatMoney(earlierAverage, input.currency)}.`,
					'/tabs/stats'
				)
			);
		}
	}

	if (totalCost > 0 && refuelCost / totalCost >= FUEL_SHARE_THRESHOLD) {
		insights.push(
			createInsight(
				'info',
				'low',
				'Большая часть трат — топливо',
				`Заправки дали ${formatPercent(refuelCost / totalCost)}% расходов периода, это ${formatMoney(refuelCost, input.currency, 0)}.`,
				'/tabs/stats'
			)
		);
	}

	const previousSpend: number | null = previousPeriodSpend(carEvents, input, now);
	if (previousSpend !== null && previousSpend > 0 && totalCost > previousSpend * SPEND_UP_RATIO) {
		const days: number = input.period.preset === 'last30days' ? 30 : 90;
		insights.push(
			createInsight(
				'tip',
				'medium',
				'Траты выше, чем в прошлом периоде',
				`Сейчас ${formatMoney(totalCost, input.currency, 0)}, в предыдущие ${days} дней было ${formatMoney(previousSpend, input.currency, 0)}.`,
				'/tabs/stats'
			)
		);
	}

	const monthSpends: MonthSpend[] = buildMonthSpends(scopedEvents);
	if (monthSpends.length >= 2) {
		const expensiveMonth: MonthSpend = monthSpends.reduce((winner: MonthSpend, candidate: MonthSpend) => {
			return candidate.amount > winner.amount ? candidate : winner;
		});
		const averageMonth: number = average(monthSpends.map((item: MonthSpend) => item.amount));
		if (averageMonth > 0 && expensiveMonth.amount > averageMonth * EXPENSIVE_MONTH_RATIO) {
			insights.push(
				createInsight(
					'info',
					'medium',
					`Самый дорогой месяц — ${formatMonth(expensiveMonth.year, expensiveMonth.month)}`,
					`Тогда ушло ${formatMoney(expensiveMonth.amount, input.currency, 0)}. Имеет смысл открыть статистику и посмотреть, сервис это был или топливо.`,
					'/tabs/stats'
				)
			);
		}
	}

	if (totalCost > 0 && serviceCost / totalCost >= SERVICE_SHARE_THRESHOLD) {
		const frequentServiceType: string = findFrequentServiceType(serviceEvents);
		insights.push(
			createInsight(
				'info',
				'medium',
				'Сервис занял большую часть трат',
				`На работы ушло ${formatMoney(serviceCost, input.currency, 0)} из ${formatMoney(totalCost, input.currency, 0)}. Частый вид работ: ${frequentServiceType}.`,
				'/tabs/stats'
			)
		);
	}

	if (totalCost > 0 && washCost > 0 && washCost / totalCost >= WASH_SHARE_THRESHOLD) {
		insights.push(
			createInsight(
				'info',
				'low',
				'Мойки — заметная статья',
				`На мойки ушло ${formatMoney(washCost, input.currency, 0)}, это ${formatPercent(washCost / totalCost)}% расходов периода.`,
				'/tabs/stats'
			)
		);
	}

	if (mileageKm > 0 && totalCost > 0) {
		insights.push(
			createInsight(
				'info',
				'low',
				`Около ${formatCostPerDistance(totalCost, mileageKm, input.distanceUnit, input.currency)} за ${getDistanceUnitLabel(input.distanceUnit)}`,
				'Это все траты периода, делённые на пробег по журналу.',
				'/tabs/stats'
			)
		);
	}

	if (totalCost > 0) {
		insights.push(
			createInsight(
				'info',
				'low',
				`За период потрачено ${formatMoney(totalCost, input.currency, 0)}`,
				`В среднем ${formatMoney(totalCost / Math.max(monthSpends.length, 1), input.currency, 0)} в месяц. Самая крупная статья — ${mainSpendCategory(refuelCost, washCost, serviceCost)}.`,
				'/tabs/stats'
			)
		);
	}

	if (insights.length < 2) {
		const consumptionText: string =
			plausibleIntervals.length >= 2
				? ` Расход ${formatConsumption(average(plausibleIntervals.map((interval: ConsumptionInterval) => interval.litersPer100Km)))} л/100 км.`
				: '';
		insights.push(
			createInsight(
				'success',
				'low',
				'Сводка за период',
				`${scopedEvents.length} событий, ${formatMoney(totalCost, input.currency, 0)}, пробег ${formatDistance(mileageKm, input.distanceUnit)}.${consumptionText}`,
				'/tabs/stats'
			)
		);
	}

	return insights.slice(0, 4);
}

function createInsight(
	type: AiInsightType,
	priority: AiInsightPriority,
	title: string,
	description: string,
	actionLink: string | null
): AiInsight {
	return {
		id: crypto.randomUUID(),
		type,
		priority,
		title: title.slice(0, 60),
		description: description.slice(0, 280),
		actionLink,
	};
}

function carLink(carId: string): string | null {
	return carId === '' ? null : `/tabs/garage/car/${carId}`;
}

function isRefuelEvent(event: CarEvent): event is RefuelEvent {
	return event.eventTypeName === 'refuel';
}

function isServiceEvent(event: CarEvent): event is ServiceEvent {
	return event.eventTypeName === 'service';
}

function hasOdometer(event: CarEvent): boolean {
	return event.odometer !== null && event.odometer !== undefined;
}

function sumCost(events: CarEvent[]): number {
	return events.reduce((sum: number, event: CarEvent) => sum + (event.cost ?? 0), 0);
}

function calculateMileageKm(events: CarEvent[]): number {
	const odometerValues: number[] = events
		.map((event: CarEvent) => event.odometer)
		.filter(
			(odometer: number | null | undefined): odometer is number => odometer !== null && odometer !== undefined
		);
	if (odometerValues.length < 2) {
		return 0;
	}
	return Math.max(...odometerValues) - Math.min(...odometerValues);
}

function maxOdometer(events: CarEvent[]): number | null {
	const odometerValues: number[] = events
		.map((event: CarEvent) => event.odometer)
		.filter(
			(odometer: number | null | undefined): odometer is number => odometer !== null && odometer !== undefined
		);
	if (odometerValues.length === 0) {
		return null;
	}
	return Math.max(...odometerValues);
}

function compareByDate(left: CarEvent, right: CarEvent): number {
	const dateDifference: number = left.date.getTime() - right.date.getTime();
	if (dateDifference !== 0) {
		return dateDifference;
	}
	return (left.odometer ?? 0) - (right.odometer ?? 0);
}

function latestByDate(events: CarEvent[]): CarEvent {
	return [...events].sort(compareByDate)[events.length - 1];
}

function findLatestService(events: CarEvent[]): ServiceEvent | null {
	const serviceEvents: ServiceEvent[] = events.filter(isServiceEvent).sort(compareByDate);
	return serviceEvents.length === 0 ? null : serviceEvents[serviceEvents.length - 1];
}

function findOdometerRollback(events: CarEvent[]): CarEvent | null {
	const withOdometer: CarEvent[] = events.filter(hasOdometer).sort(compareByDate);
	for (let index = 1; index < withOdometer.length; index += 1) {
		const previousEvent: CarEvent = withOdometer[index - 1];
		const currentEvent: CarEvent = withOdometer[index];
		if ((currentEvent.odometer ?? 0) < (previousEvent.odometer ?? 0)) {
			return currentEvent;
		}
	}
	return null;
}

function buildConsumptionIntervals(refuels: RefuelEvent[]): ConsumptionInterval[] {
	const sortedRefuels: RefuelEvent[] = [...refuels].sort(compareByDate);
	const intervals: ConsumptionInterval[] = [];
	for (let index = 1; index < sortedRefuels.length; index += 1) {
		const previousRefuel: RefuelEvent = sortedRefuels[index - 1];
		const currentRefuel: RefuelEvent = sortedRefuels[index];
		const distanceKm: number = (currentRefuel.odometer ?? 0) - (previousRefuel.odometer ?? 0);
		if (distanceKm <= 0) {
			continue;
		}
		intervals.push({
			dateFrom: previousRefuel.date,
			dateTo: currentRefuel.date,
			litersPer100Km: (currentRefuel.metadata.liters / distanceKm) * 100,
		});
	}
	return intervals;
}

function isPlausibleInterval(interval: ConsumptionInterval): boolean {
	return interval.litersPer100Km >= MIN_PLAUSIBLE_CONSUMPTION && interval.litersPer100Km <= MAX_PLAUSIBLE_CONSUMPTION;
}

function previousPeriodSpend(events: CarEvent[], input: StatsCalculationInput, now: Date): number | null {
	if (input.period.preset !== 'last30days' && input.period.preset !== 'last90days') {
		return null;
	}
	const days: number = input.period.preset === 'last30days' ? 30 : 90;
	const currentRange = getStatsDateRange(input.period, now);
	if (currentRange.from === null) {
		return null;
	}
	const previousTo: Date = new Date(currentRange.from.getTime() - 1);
	const previousFrom: Date = startOfDay(addDays(currentRange.from, -days));
	return sumCost(events.filter((event: CarEvent) => event.date >= previousFrom && event.date <= previousTo));
}

function isPeriodIncludingToday(input: StatsCalculationInput, now: Date): boolean {
	const range = getStatsDateRange(input.period, now);
	if (range.to !== null && range.to < startOfDay(now)) {
		return false;
	}
	if (range.from !== null && range.from > endOfDay(now)) {
		return false;
	}
	return true;
}

function buildMonthSpends(events: CarEvent[]): MonthSpend[] {
	const totals: Map<string, MonthSpend> = new Map<string, MonthSpend>();
	for (const event of events) {
		const year: number = event.date.getFullYear();
		const month: number = event.date.getMonth() + 1;
		const key: string = `${year}-${month}`;
		const current: MonthSpend = totals.get(key) ?? { year, month, amount: 0 };
		current.amount += event.cost ?? 0;
		totals.set(key, current);
	}
	return Array.from(totals.values()).filter((item: MonthSpend) => item.amount > 0);
}

function findFrequentServiceType(events: ServiceEvent[]): string {
	const counts: Map<string, number> = new Map<string, number>();
	for (const event of events) {
		const serviceType: string = clipServiceType(event.metadata.serviceType);
		counts.set(serviceType, (counts.get(serviceType) ?? 0) + 1);
	}
	let winner = 'сервис';
	let winnerCount = 0;
	for (const [serviceType, count] of counts.entries()) {
		if (count > winnerCount) {
			winner = serviceType;
			winnerCount = count;
		}
	}
	return winner;
}

function mainSpendCategory(refuelCost: number, washCost: number, serviceCost: number): string {
	if (serviceCost >= refuelCost && serviceCost >= washCost && serviceCost > 0) {
		return 'сервис';
	}
	if (washCost >= refuelCost && washCost > 0) {
		return 'мойки';
	}
	if (refuelCost > 0) {
		return 'заправки';
	}
	return 'прочие записи';
}

function clipServiceType(value: string): string {
	const trimmed: string = value.replace(/\s+/g, ' ').trim();
	return trimmed.length === 0 ? 'сервис' : trimmed.slice(0, SERVICE_TYPE_MAX_LENGTH);
}

function formatDate(value: Date): string {
	return value.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
}

function formatMonth(year: number, month: number): string {
	return new Date(year, month - 1, 1).toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' });
}

function formatConsumption(value: number): string {
	return new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value);
}

function formatPercent(share: number): string {
	return String(Math.round(share * 100));
}

function formatCostPerDistance(
	totalCost: number,
	mileageKm: number,
	distanceUnit: DistanceUnit,
	currency: CurrencyCode
): string {
	const distance: number = distanceUnit === 'mi' ? mileageKm / KILOMETERS_PER_MILE : mileageKm;
	return formatMoney(totalCost / distance, currency, 0);
}

function average(values: number[]): number {
	if (values.length === 0) {
		return 0;
	}
	return values.reduce((sum: number, value: number) => sum + value, 0) / values.length;
}

function median(values: number[]): number {
	if (values.length === 0) {
		return 0;
	}
	const sorted: number[] = [...values].sort((left: number, right: number) => left - right);
	const middle: number = Math.floor(sorted.length / 2);
	if (sorted.length % 2 === 0) {
		return (sorted[middle - 1] + sorted[middle]) / 2;
	}
	return sorted[middle];
}

function daysBetween(from: Date, to: Date): number {
	return Math.floor((startOfDay(to).getTime() - startOfDay(from).getTime()) / 86_400_000);
}

function addDays(value: Date, days: number): Date {
	const next: Date = new Date(value);
	next.setDate(next.getDate() + days);
	return next;
}

function startOfDay(value: Date): Date {
	return new Date(value.getFullYear(), value.getMonth(), value.getDate());
}

function endOfDay(value: Date): Date {
	return new Date(value.getFullYear(), value.getMonth(), value.getDate(), 23, 59, 59, 999);
}
