import { DEFAULT_STATS_PERIOD, type VehicleStats } from '../models/stats.model';
import { createCar } from '../testing/event-fixtures';
import {
	buildStatsShareCollage,
	buildStatsShareText,
	formatStatsPeriodLabel,
	getStatsShareCarTitle,
} from './stats-share.util';

function createStats(overrides: Partial<VehicleStats> = {}): VehicleStats {
	return {
		currency: 'RUB',
		distanceUnit: 'km',
		totalSpent: 35673,
		averageMonthlySpend: 5946,
		monthlyOwnershipCost: 5946,
		refuelCount: 7,
		totalLiters: 282,
		averagePricePerLiter: 52,
		mileageKm: 3854,
		mileageDisplay: 3854,
		eventCount: 12,
		mostExpensiveMonth: { year: 2026, month: 11, amount: 14232 },
		litersPer100Km: 7.3,
		costPerDistanceUnit: 9,
		frequentServiceType: 'Замена масла',
		...overrides,
	};
}

describe('stats-share.util', () => {
	it('formats preset and custom period labels', () => {
		expect(formatStatsPeriodLabel(DEFAULT_STATS_PERIOD)).toBe('Всё время');
		expect(formatStatsPeriodLabel({ preset: 'last30days', dateFrom: null, dateTo: null })).toBe('30 дней');
		expect(formatStatsPeriodLabel({ preset: 'custom', dateFrom: '2026-07-01', dateTo: '2026-07-31' })).toBe(
			'2026-07-01 — 2026-07-31'
		);
	});

	it('builds car title or falls back to all cars', () => {
		expect(getStatsShareCarTitle(createCar({ brand: 'Ford', model: 'Focus', year: 2008 }))).toBe('Ford Focus 2008');
		expect(getStatsShareCarTitle(null)).toBe('Все автомобили');
	});

	it('builds share text with period, money, mileage and consumption', () => {
		const text: string = buildStatsShareText({
			car: createCar({ brand: 'Ford', model: 'Focus', year: 2008 }),
			period: DEFAULT_STATS_PERIOD,
			stats: createStats(),
			monthlySpendSeries: [],
		});

		expect(text).toContain('Ford Focus 2008');
		expect(text).toContain('Период: Всё время');
		expect(text).toContain('Потрачено:');
		expect(text).toContain('Пробег: 3');
		expect(text).toContain('Событий: 12');
		expect(text).toContain('л/100 км: 7,3');
	});

	it('omits consumption from text when it is missing', () => {
		const text: string = buildStatsShareText({
			car: createCar(),
			period: { preset: 'last30days', dateFrom: null, dateTo: null },
			stats: createStats({ litersPer100Km: null, eventCount: 3, totalSpent: 3823 }),
			monthlySpendSeries: [],
		});

		expect(text).toContain('Период: 30 дней');
		expect(text).not.toContain('л/100 км');
	});

	it('builds collage metrics and uses monthly spend when consumption is missing', () => {
		const collage = buildStatsShareCollage({
			car: createCar({ imageUrl: 'https://example.com/car.jpg' }),
			period: DEFAULT_STATS_PERIOD,
			stats: createStats({ litersPer100Km: null }),
			monthlySpendSeries: [{ label: 'нояб.', value: 14232 }],
		});

		expect(collage.photoUrl).toBe('https://example.com/car.jpg');
		expect(collage.metrics.length).toBe(4);
		expect(collage.metrics[3].label).toBe('Средний расход/мес');
		expect(collage.monthlySpendSeries).toEqual([{ label: 'нояб.', value: 14232 }]);
	});
});
