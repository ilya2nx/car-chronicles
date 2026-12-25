import { DEFAULT_EVENT_FILTER, type EventFilter } from '../models/filter.model';
import {
	createExpenseEvent,
	createPhotoEvent,
	createRefuelEvent,
	createServiceEvent,
	createWashEvent,
} from '../testing/event-fixtures';
import {
	applyEventFilter,
	cloneEventFilter,
	countActiveFilters,
	getDateRangeForFilter,
	hasActiveFilters,
	parseStoredEventFilter,
} from './event-filter.util';

describe('event-filter.util', () => {
	describe('countActiveFilters / hasActiveFilters', () => {
		it('returns 0 for the default filter', () => {
			expect(countActiveFilters(DEFAULT_EVENT_FILTER)).toBe(0);
			expect(hasActiveFilters(DEFAULT_EVENT_FILTER)).toBeFalse();
		});

		it('counts each changed group once', () => {
			const filter: EventFilter = {
				...DEFAULT_EVENT_FILTER,
				eventType: 'refuel',
				datePreset: 'last7days',
				odometerMin: 1000,
				costMax: 5000,
			};

			expect(countActiveFilters(filter)).toBe(4);
			expect(hasActiveFilters(filter)).toBeTrue();
		});
	});

	describe('cloneEventFilter', () => {
		it('returns a shallow copy that can be mutated independently', () => {
			const original: EventFilter = { ...DEFAULT_EVENT_FILTER, eventType: 'wash' };
			const cloned: EventFilter = cloneEventFilter(original);

			cloned.eventType = 'photo';

			expect(original.eventType).toBe('wash');
			expect(cloned.eventType).toBe('photo');
		});
	});

	describe('parseStoredEventFilter', () => {
		it('returns default filter for invalid values', () => {
			expect(parseStoredEventFilter(null)).toEqual(DEFAULT_EVENT_FILTER);
			expect(parseStoredEventFilter('broken')).toEqual(DEFAULT_EVENT_FILTER);
		});

		it('keeps valid stored fields and falls back for unknown enums', () => {
			const parsed: EventFilter = parseStoredEventFilter({
				eventType: 'spaceship',
				datePreset: 'last30days',
				odometerMin: 5000,
			});

			expect(parsed.eventType).toBe('all');
			expect(parsed.datePreset).toBe('last30days');
			expect(parsed.odometerMin).toBe(5000);
		});
	});

	describe('getDateRangeForFilter', () => {
		beforeEach(() => {
			jasmine.clock().install();
			jasmine.clock().mockDate(new Date(2026, 2, 20, 15, 30, 0));
		});

		afterEach(() => {
			jasmine.clock().uninstall();
		});

		it('returns open range for the all preset', () => {
			expect(getDateRangeForFilter(DEFAULT_EVENT_FILTER)).toEqual({ from: null, to: null });
		});

		it('builds last 7 days from start of day to end of today', () => {
			const range = getDateRangeForFilter({ ...DEFAULT_EVENT_FILTER, datePreset: 'last7days' });

			expect(range.from).toEqual(new Date(2026, 2, 13, 0, 0, 0, 0));
			expect(range.to).toEqual(new Date(2026, 2, 20, 23, 59, 59, 999));
		});

		it('parses a custom ISO date range in local time', () => {
			const range = getDateRangeForFilter({
				...DEFAULT_EVENT_FILTER,
				datePreset: 'custom',
				dateFrom: '2026-03-01',
				dateTo: '2026-03-10',
			});

			expect(range.from).toEqual(new Date(2026, 2, 1, 0, 0, 0, 0));
			expect(range.to).toEqual(new Date(2026, 2, 10, 23, 59, 59, 999));
		});
	});

	describe('applyEventFilter', () => {
		const events = [
			createRefuelEvent({ id: 'refuel-1', date: new Date(2026, 2, 18), odometer: 12000, cost: 2500 }),
			createPhotoEvent({ id: 'photo-1', date: new Date(2026, 2, 10), odometer: null, cost: null }),
			createWashEvent({ id: 'wash-1', date: new Date(2026, 2, 5), odometer: 11000, cost: 800 }),
			createServiceEvent({ id: 'service-1', date: new Date(2026, 1, 1), odometer: 9000, cost: 15000 }),
		];

		beforeEach(() => {
			jasmine.clock().install();
			jasmine.clock().mockDate(new Date(2026, 2, 20, 12, 0, 0));
		});

		afterEach(() => {
			jasmine.clock().uninstall();
		});

		it('returns all events for the default filter', () => {
			expect(applyEventFilter(events, DEFAULT_EVENT_FILTER).map((event) => event.id)).toEqual([
				'refuel-1',
				'photo-1',
				'wash-1',
				'service-1',
			]);
		});

		it('filters by event type', () => {
			const filtered = applyEventFilter(events, { ...DEFAULT_EVENT_FILTER, eventType: 'wash' });

			expect(filtered.map((event) => event.id)).toEqual(['wash-1']);
		});

		it('filters expense events by type', () => {
			const eventsWithExpense = [
				...events,
				createExpenseEvent({ id: 'expense-1', date: new Date(2026, 2, 12), cost: 12000 }),
			];

			const filtered = applyEventFilter(eventsWithExpense, { ...DEFAULT_EVENT_FILTER, eventType: 'expense' });

			expect(filtered.map((event) => event.id)).toEqual(['expense-1']);
		});

		it('filters by last 7 days', () => {
			const filtered = applyEventFilter(events, { ...DEFAULT_EVENT_FILTER, datePreset: 'last7days' });

			expect(filtered.map((event) => event.id)).toEqual(['refuel-1']);
		});

		it('excludes events without odometer when odometer range is set', () => {
			const filtered = applyEventFilter(events, {
				...DEFAULT_EVENT_FILTER,
				odometerMin: 10000,
				odometerMax: 13000,
			});

			expect(filtered.map((event) => event.id)).toEqual(['refuel-1', 'wash-1']);
		});

		it('excludes events without cost when cost range is set', () => {
			const filtered = applyEventFilter(events, {
				...DEFAULT_EVENT_FILTER,
				costMin: 1000,
				costMax: 3000,
			});

			expect(filtered.map((event) => event.id)).toEqual(['refuel-1']);
		});
	});
});
