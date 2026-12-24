import type { CarEvent, ExpenseEvent, RefuelEvent, ServiceEvent, WashEvent } from '../models/event.model';
import { DEFAULT_STATS_PERIOD, type StatsCalculationInput } from '../models/stats.model';
import {
	buildCategorySpendSeries,
	buildEventTypeShareSeries,
	buildFuelConsumptionSeries,
	buildMonthlySpendSeries,
	buildOdometerSeries,
	calculateVehicleStats,
	filterEventsForStats,
} from './stats.util';

const NOW: Date = new Date(2026, 11, 23, 15, 0, 0);

function createInput(overrides: Partial<StatsCalculationInput> = {}): StatsCalculationInput {
	return {
		period: DEFAULT_STATS_PERIOD,
		currency: 'RUB',
		distanceUnit: 'km',
		now: NOW,
		...overrides,
	};
}

function createRefuel(overrides: Partial<RefuelEvent> = {}): RefuelEvent {
	return {
		id: 'refuel-1',
		carId: 'car-1',
		eventTypeId: 1,
		eventTypeName: 'refuel',
		date: new Date(2026, 10, 1),
		odometer: 100000,
		cost: 3000,
		createdAt: new Date(2026, 10, 1),
		metadata: { liters: 40, pricePerLiter: 75 },
		...overrides,
	};
}

function createWash(overrides: Partial<WashEvent> = {}): WashEvent {
	return {
		id: 'wash-1',
		carId: 'car-1',
		eventTypeId: 3,
		eventTypeName: 'wash',
		date: new Date(2026, 10, 10),
		odometer: 100200,
		cost: 800,
		createdAt: new Date(2026, 10, 10),
		metadata: { washType: 'self' },
		...overrides,
	};
}

function createService(overrides: Partial<ServiceEvent> = {}): ServiceEvent {
	return {
		id: 'service-1',
		carId: 'car-1',
		eventTypeId: 4,
		eventTypeName: 'service',
		date: new Date(2026, 11, 5),
		odometer: 100500,
		cost: 5000,
		createdAt: new Date(2026, 11, 5),
		metadata: { serviceType: 'Масло' },
		...overrides,
	};
}

function createExpense(overrides: Partial<ExpenseEvent> = {}): ExpenseEvent {
	return {
		id: 'expense-1',
		carId: 'car-1',
		eventTypeId: 5,
		eventTypeName: 'expense',
		date: new Date(2026, 11, 1),
		odometer: 100500,
		cost: 12000,
		createdAt: new Date(2026, 11, 1),
		metadata: { category: 'insurance' },
		...overrides,
	};
}

describe('stats.util', () => {
	it('returns empty metrics for an empty event list', () => {
		const stats = calculateVehicleStats([], createInput());

		expect(stats.totalSpent).toBe(0);
		expect(stats.averageMonthlySpend).toBe(0);
		expect(stats.eventCount).toBe(0);
		expect(stats.averagePricePerLiter).toBeNull();
		expect(stats.litersPer100Km).toBeNull();
		expect(stats.costPerDistanceUnit).toBeNull();
		expect(stats.mostExpensiveMonth).toBeNull();
		expect(stats.frequentServiceType).toBeNull();
		expect(stats.currency).toBe('RUB');
	});

	it('filters events by car and period', () => {
		const events: CarEvent[] = [
			createRefuel({ id: 'old', date: new Date(2026, 8, 1), cost: 1000 }),
			createRefuel({ id: 'recent', date: new Date(2026, 11, 10), cost: 2000 }),
			createWash({ id: 'other-car', carId: 'car-2', date: new Date(2026, 11, 12), cost: 500 }),
		];

		const filtered: CarEvent[] = filterEventsForStats(
			events,
			createInput({
				carId: 'car-1',
				period: { preset: 'last30days', dateFrom: null, dateTo: null },
			})
		);

		expect(filtered.map((event: CarEvent) => event.id)).toEqual(['recent']);
	});

	it('calculates spend, fuel and mileage metrics', () => {
		const events: CarEvent[] = [
			createRefuel({ date: new Date(2026, 9, 1), odometer: 100000, cost: 3000, metadata: { liters: 40 } }),
			createWash({ date: new Date(2026, 10, 1), odometer: 100400, cost: 800 }),
			createRefuel({
				id: 'refuel-2',
				date: new Date(2026, 11, 1),
				odometer: 101000,
				cost: 3500,
				metadata: { liters: 50 },
			}),
			createService({ date: new Date(2026, 11, 5), odometer: 101000, metadata: { serviceType: 'Масло' } }),
			createService({
				id: 'service-2',
				date: new Date(2026, 11, 8),
				cost: 2000,
				metadata: { serviceType: 'Фильтр' },
			}),
			createService({
				id: 'service-3',
				date: new Date(2026, 11, 9),
				cost: 1500,
				metadata: { serviceType: 'Масло' },
			}),
		];

		const stats = calculateVehicleStats(events, createInput({ currency: 'USD' }));

		expect(stats.currency).toBe('USD');
		expect(stats.totalSpent).toBe(15800);
		expect(stats.eventCount).toBe(6);
		expect(stats.refuelCount).toBe(2);
		expect(stats.totalLiters).toBe(90);
		expect(stats.averagePricePerLiter).toBeCloseTo(6500 / 90);
		expect(stats.mileageKm).toBe(1000);
		expect(stats.mileageDisplay).toBe(1000);
		expect(stats.litersPer100Km).toBeCloseTo(5);
		expect(stats.costPerDistanceUnit).toBeCloseTo(15.8);
		expect(stats.averageMonthlySpend).toBeCloseTo(15800 / 3);
		expect(stats.monthlyOwnershipCost).toBe(stats.averageMonthlySpend);
		expect(stats.mostExpensiveMonth).toEqual({ year: 2026, month: 12, amount: 12000 });
		expect(stats.frequentServiceType).toBe('Масло');
	});

	it('converts mileage to miles and keeps money amounts unchanged', () => {
		const events: CarEvent[] = [
			createRefuel({ odometer: 10000, cost: 1000, metadata: { liters: 20 } }),
			createWash({ odometer: 20000, cost: 500 }),
		];

		const stats = calculateVehicleStats(events, createInput({ currency: 'EUR', distanceUnit: 'mi' }));

		expect(stats.currency).toBe('EUR');
		expect(stats.totalSpent).toBe(1500);
		expect(stats.mileageKm).toBe(10000);
		expect(stats.mileageDisplay).toBe(6214);
		expect(stats.costPerDistanceUnit).toBeCloseTo(1500 / 6214);
	});

	it('keeps events inside a custom date range', () => {
		const events: CarEvent[] = [
			createRefuel({ id: 'before', date: new Date(2026, 10, 1) }),
			createWash({ id: 'inside', date: new Date(2026, 10, 15) }),
			createService({ id: 'after', date: new Date(2026, 11, 1) }),
		];

		const filtered: CarEvent[] = filterEventsForStats(
			events,
			createInput({
				period: { preset: 'custom', dateFrom: '2026-11-10', dateTo: '2026-11-20' },
			})
		);

		expect(filtered.map((event: CarEvent) => event.id)).toEqual(['inside']);
	});

	it('keeps only current-year events for the currentYear preset', () => {
		const events: CarEvent[] = [
			createRefuel({ id: 'previous-year', date: new Date(2025, 11, 31) }),
			createWash({ id: 'this-year', date: new Date(2026, 0, 2) }),
		];

		const filtered: CarEvent[] = filterEventsForStats(
			events,
			createInput({
				period: { preset: 'currentYear', dateFrom: null, dateTo: null },
			})
		);

		expect(filtered.map((event: CarEvent) => event.id)).toEqual(['this-year']);
	});

	it('builds monthly spend series and fills empty months with zero', () => {
		const events: CarEvent[] = [
			createRefuel({ id: 'oct', date: new Date(2026, 9, 4), cost: 1000 }),
			createWash({ id: 'dec', date: new Date(2026, 11, 2), cost: 500 }),
			createService({ id: 'dec-2', date: new Date(2026, 11, 8), cost: 250 }),
		];

		const series = buildMonthlySpendSeries(events, createInput());

		expect(series.map((point) => point.value)).toEqual([1000, 0, 750]);
		expect(series.length).toBe(3);
	});

	it('builds odometer series in date order and converts miles', () => {
		const events: CarEvent[] = [
			createWash({ id: 'later', date: new Date(2026, 11, 10), odometer: 101609 }),
			createRefuel({ id: 'earlier', date: new Date(2026, 10, 1), odometer: 100000 }),
			createService({ id: 'no-odometer', date: new Date(2026, 11, 1), odometer: null }),
		];

		const series = buildOdometerSeries(events, createInput({ distanceUnit: 'mi' }));

		expect(series.map((point) => point.value)).toEqual([62137, 63137]);
	});

	it('builds category spend series and skips categories without cost', () => {
		const events: CarEvent[] = [
			createRefuel({ id: 'refuel-a', cost: 3000 }),
			createRefuel({ id: 'refuel-b', cost: 1500 }),
			createWash({ cost: 800 }),
			createService({ cost: 0 }),
		];

		const series = buildCategorySpendSeries(events, createInput());

		expect(series).toEqual([
			{ label: 'Заправка', value: 4500 },
			{ label: 'Мойка', value: 800 },
		]);
	});

	it('counts expense events in totals and category share', () => {
		const events: CarEvent[] = [
			createExpense({ date: new Date(2026, 11, 1), cost: 12000, metadata: { category: 'insurance' } }),
			createRefuel({ date: new Date(2026, 11, 2), cost: 3000, metadata: { liters: 40 } }),
		];

		const stats = calculateVehicleStats(events, createInput());
		const series = buildCategorySpendSeries(events, createInput());

		expect(stats.totalSpent).toBe(15000);
		expect(stats.eventCount).toBe(2);
		expect(stats.mostExpensiveMonth).toEqual({ year: 2026, month: 12, amount: 15000 });
		expect(series).toEqual([
			{ label: 'Заправка', value: 3000 },
			{ label: 'Прочие расходы', value: 12000 },
		]);
	});

	it('builds event type share series by event count', () => {
		const events: CarEvent[] = [
			createRefuel({ id: 'refuel-a' }),
			createRefuel({ id: 'refuel-b' }),
			createWash(),
			createService(),
		];

		const series = buildEventTypeShareSeries(events, createInput());

		expect(series).toEqual([
			{ label: 'Заправка', value: 2 },
			{ label: 'Мойка', value: 1 },
			{ label: 'Техобслуживание', value: 1 },
		]);
	});

	it('builds fuel consumption between full tanks with odometer', () => {
		const events: CarEvent[] = [
			createRefuel({
				id: 'first',
				date: new Date(2026, 10, 1),
				odometer: 100000,
				metadata: { liters: 40 },
			}),
			createWash({ date: new Date(2026, 10, 10), odometer: 100200 }),
			createRefuel({
				id: 'second',
				date: new Date(2026, 11, 1),
				odometer: 100500,
				metadata: { liters: 50 },
			}),
			createRefuel({
				id: 'partial',
				date: new Date(2026, 11, 8),
				odometer: 100700,
				metadata: { liters: 20, fullTank: false },
			}),
			createRefuel({
				id: 'third',
				date: new Date(2026, 11, 15),
				odometer: 101000,
				metadata: { liters: 25 },
			}),
		];

		const series = buildFuelConsumptionSeries(events, createInput());

		expect(series.length).toBe(2);
		expect(series[0].value).toBeCloseTo(10);
		expect(series[1].value).toBeCloseTo(9);
	});

	it('skips a fuel interval after a missed fill-up', () => {
		const events: CarEvent[] = [
			createRefuel({
				id: 'first',
				date: new Date(2026, 10, 1),
				odometer: 100000,
				metadata: { liters: 40 },
			}),
			createRefuel({
				id: 'missed',
				date: new Date(2026, 11, 1),
				odometer: 100500,
				metadata: { liters: 50, missedFillUp: true },
			}),
		];

		expect(buildFuelConsumptionSeries(events, createInput())).toEqual([]);
		expect(calculateVehicleStats(events, createInput()).litersPer100Km).toBeNull();
	});

	it('returns an empty fuel series when refuels have no positive distance', () => {
		const events: CarEvent[] = [
			createRefuel({ id: 'first', odometer: 100000, metadata: { liters: 40 } }),
			createRefuel({ id: 'same-odometer', odometer: 100000, metadata: { liters: 20 } }),
		];

		expect(buildFuelConsumptionSeries(events, createInput())).toEqual([]);
	});
});
