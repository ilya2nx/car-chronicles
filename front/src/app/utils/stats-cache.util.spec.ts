import type { CarEvent } from '../models/event.model';
import { DEFAULT_STATS_PERIOD, type StatsCalculationInput } from '../models/stats.model';
import { createRefuelEvent, createServiceEvent, createWashEvent } from '../testing/event-fixtures';
import { buildStatsCacheKey, clearStatsViewCache, getCachedStatsView, getStatsViewCacheSize } from './stats-cache.util';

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

describe('stats-cache.util', () => {
	beforeEach(() => {
		clearStatsViewCache();
	});

	it('returns the same cached view for identical inputs', () => {
		const events: CarEvent[] = [
			createRefuelEvent({ id: 'refuel-1', cost: 2500, odometer: 10000 }),
			createWashEvent({ id: 'wash-1', cost: 800, odometer: 11000 }),
		];
		const input: StatsCalculationInput = createInput();

		const firstView = getCachedStatsView(events, input);
		const secondView = getCachedStatsView(events, input);

		expect(secondView).toBe(firstView);
		expect(getStatsViewCacheSize()).toBe(1);
		expect(firstView.stats.totalSpent).toBe(3300);
		expect(firstView.categorySpendSeries.length).toBe(2);
		expect(firstView.eventTypeShareSeries.length).toBe(2);
	});

	it('recalculates when the period or events change', () => {
		const events: CarEvent[] = [createRefuelEvent({ id: 'refuel-1', cost: 2500 })];
		const firstView = getCachedStatsView(events, createInput());
		const periodView = getCachedStatsView(
			events,
			createInput({ period: { preset: 'last30days', dateFrom: null, dateTo: null } })
		);
		const updatedEvents: CarEvent[] = [
			createRefuelEvent({ id: 'refuel-1', cost: 2500 }),
			createWashEvent({ id: 'wash-1', cost: 800 }),
		];
		const eventsView = getCachedStatsView(updatedEvents, createInput());

		expect(periodView).not.toBe(firstView);
		expect(eventsView).not.toBe(firstView);
		expect(getStatsViewCacheSize()).toBe(3);
		expect(eventsView.stats.eventCount).toBe(2);
	});

	it('includes currency, units and relative now in the cache key', () => {
		const events: CarEvent[] = [createRefuelEvent({ id: 'refuel-1' })];
		const baseKey: string = buildStatsCacheKey(
			events,
			createInput({ period: { preset: 'last30days', dateFrom: null, dateTo: null } })
		);
		const currencyKey: string = buildStatsCacheKey(
			events,
			createInput({
				period: { preset: 'last30days', dateFrom: null, dateTo: null },
				currency: 'USD',
			})
		);
		const unitKey: string = buildStatsCacheKey(
			events,
			createInput({
				period: { preset: 'last30days', dateFrom: null, dateTo: null },
				distanceUnit: 'mi',
			})
		);
		const laterKey: string = buildStatsCacheKey(
			events,
			createInput({
				period: { preset: 'last30days', dateFrom: null, dateTo: null },
				now: new Date(2026, 11, 24, 15, 0, 0),
			})
		);

		expect(currencyKey).not.toBe(baseKey);
		expect(unitKey).not.toBe(baseKey);
		expect(laterKey).not.toBe(baseKey);
	});

	it('changes the cache key when a refuel tank flag changes', () => {
		const originalEvents: CarEvent[] = [createRefuelEvent({ metadata: { liters: 40, fullTank: true } })];
		const updatedEvents: CarEvent[] = [createRefuelEvent({ metadata: { liters: 40, fullTank: false } })];

		expect(buildStatsCacheKey(updatedEvents, createInput())).not.toBe(
			buildStatsCacheKey(originalEvents, createInput())
		);
	});

	it('changes the cache key when service type changes', () => {
		const originalEvents: CarEvent[] = [createServiceEvent({ metadata: { serviceType: 'Масло' } })];
		const updatedEvents: CarEvent[] = [createServiceEvent({ metadata: { serviceType: 'Фильтр' } })];

		expect(buildStatsCacheKey(updatedEvents, createInput())).not.toBe(
			buildStatsCacheKey(originalEvents, createInput())
		);
	});
});
