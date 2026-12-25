import { createRefuelEvent } from '../testing/event-fixtures';
import {
	averageLitersPer100Km,
	buildValidFuelIntervals,
	isRefuelFullTank,
	isRefuelMissedFillUp,
} from './fuel-consumption.util';

describe('fuel-consumption.util', () => {
	it('treats missing flags as a full tank without a missed fill-up', () => {
		const refuel = createRefuelEvent();

		expect(isRefuelFullTank(refuel)).toBeTrue();
		expect(isRefuelMissedFillUp(refuel)).toBeFalse();
	});

	it('builds an interval from two full tanks using the closing liters', () => {
		const intervals = buildValidFuelIntervals([
			createRefuelEvent({
				id: 'first',
				date: new Date(2026, 10, 1),
				odometer: 10000,
				metadata: { liters: 40, fullTank: true },
			}),
			createRefuelEvent({
				id: 'second',
				date: new Date(2026, 10, 20),
				odometer: 10500,
				metadata: { liters: 45, fullTank: true },
			}),
		]);

		expect(intervals.length).toBe(1);
		expect(intervals[0].distanceKm).toBe(500);
		expect(intervals[0].liters).toBe(45);
		expect(intervals[0].litersPer100Km).toBeCloseTo(9);
	});

	it('adds partial fill liters to the next full-tank interval', () => {
		const intervals = buildValidFuelIntervals([
			createRefuelEvent({
				id: 'first',
				date: new Date(2026, 10, 1),
				odometer: 10000,
				metadata: { liters: 40, fullTank: true },
			}),
			createRefuelEvent({
				id: 'partial',
				date: new Date(2026, 10, 10),
				odometer: 10200,
				metadata: { liters: 20, fullTank: false },
			}),
			createRefuelEvent({
				id: 'second',
				date: new Date(2026, 10, 20),
				odometer: 10500,
				metadata: { liters: 30, fullTank: true },
			}),
		]);

		expect(intervals.length).toBe(1);
		expect(intervals[0].liters).toBe(50);
		expect(intervals[0].litersPer100Km).toBeCloseTo(10);
	});

	it('skips an interval that contains a missed fill-up', () => {
		const intervals = buildValidFuelIntervals([
			createRefuelEvent({
				id: 'first',
				date: new Date(2026, 10, 1),
				odometer: 10000,
				metadata: { liters: 40, fullTank: true },
			}),
			createRefuelEvent({
				id: 'missed',
				date: new Date(2026, 10, 20),
				odometer: 10500,
				metadata: { liters: 45, fullTank: true, missedFillUp: true },
			}),
			createRefuelEvent({
				id: 'third',
				date: new Date(2026, 11, 1),
				odometer: 11000,
				metadata: { liters: 40, fullTank: true },
			}),
		]);

		expect(intervals.length).toBe(1);
		expect(intervals[0].dateTo).toEqual(new Date(2026, 11, 1));
		expect(intervals[0].litersPer100Km).toBeCloseTo(8);
	});

	it('returns null average when there are no valid intervals', () => {
		expect(averageLitersPer100Km([])).toBeNull();
	});
});
