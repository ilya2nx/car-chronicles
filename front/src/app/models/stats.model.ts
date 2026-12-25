import type { CurrencyCode, DistanceUnit } from './settings.model';

/** Пресет периода статистики. */
export type StatsPeriodPreset = 'all' | 'last30days' | 'last90days' | 'last365days' | 'currentYear' | 'custom';

export interface StatsPeriod {
	preset: StatsPeriodPreset;
	/** ISO `YYYY-MM-DD` для произвольного диапазона. */
	dateFrom: string | null;
	dateTo: string | null;
}

export interface StatsMonth {
	year: number;
	/** Месяц от 1 до 12. */
	month: number;
	amount: number;
}

/** Точка графика статистики. */
export interface StatsChartPoint {
	label: string;
	value: number;
}

export const STATS_EVENT_TYPE_ORDER = ['refuel', 'wash', 'service', 'photo', 'expense'] as const;

export const STATS_EVENT_TYPE_LABELS: Record<(typeof STATS_EVENT_TYPE_ORDER)[number], string> = {
	refuel: 'Заправка',
	wash: 'Мойка',
	service: 'Техобслуживание',
	photo: 'Фото',
	expense: 'Прочие расходы',
};

export interface StatsCalculationInput {
	carId?: string | null;
	period: StatsPeriod;
	currency: CurrencyCode;
	distanceUnit: DistanceUnit;
	now?: Date;
}

export interface VehicleStats {
	currency: CurrencyCode;
	distanceUnit: DistanceUnit;
	totalSpent: number;
	averageMonthlySpend: number;
	monthlyOwnershipCost: number;
	refuelCount: number;
	totalLiters: number;
	averagePricePerLiter: number | null;
	mileageKm: number;
	mileageDisplay: number;
	eventCount: number;
	mostExpensiveMonth: StatsMonth | null;
	litersPer100Km: number | null;
	costPerDistanceUnit: number | null;
	frequentServiceType: string | null;
}

export const DEFAULT_STATS_PERIOD: StatsPeriod = {
	preset: 'all',
	dateFrom: null,
	dateTo: null,
};

export const STATS_PERIOD_OPTIONS: { value: StatsPeriodPreset; label: string }[] = [
	{ value: 'all', label: 'Всё время' },
	{ value: 'last30days', label: '30 дней' },
	{ value: 'last90days', label: '90 дней' },
	{ value: 'last365days', label: '365 дней' },
	{ value: 'currentYear', label: 'Текущий год' },
	{ value: 'custom', label: 'Свой диапазон' },
];
