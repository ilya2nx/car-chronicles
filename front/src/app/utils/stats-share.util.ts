import type { Car } from '../models/car.model';
import { STATS_PERIOD_OPTIONS, type StatsChartPoint, type StatsPeriod, type VehicleStats } from '../models/stats.model';
import { formatDistance, formatMoney } from './units-format.util';

export interface StatsShareMetric {
	label: string;
	value: string;
}

export interface StatsShareCollage {
	carTitle: string;
	periodLabel: string;
	photoUrl: string | null;
	metrics: StatsShareMetric[];
	monthlySpendSeries: StatsChartPoint[];
}

export interface StatsSharePayloadInput {
	car: Car | null;
	period: StatsPeriod;
	stats: VehicleStats;
	monthlySpendSeries: StatsChartPoint[];
}

/** Подпись периода для текста и коллажа. */
export function formatStatsPeriodLabel(period: StatsPeriod): string {
	if (period.preset === 'custom') {
		const fromLabel: string = period.dateFrom ?? '…';
		const toLabel: string = period.dateTo ?? '…';
		return `${fromLabel} — ${toLabel}`;
	}

	const option: { value: StatsPeriod['preset']; label: string } | undefined = STATS_PERIOD_OPTIONS.find(
		(periodOption) => periodOption.value === period.preset
	);
	return option?.label ?? 'Всё время';
}

export function getStatsShareCarTitle(car: Car | null): string {
	if (car === null) {
		return 'Все автомобили';
	}

	const parts: string[] = [car.brand, car.model];
	if (car.year !== null && car.year !== undefined) {
		parts.push(String(car.year));
	}
	return parts.join(' ');
}

/** Текст статистики для мессенджеров. */
export function buildStatsShareText(input: StatsSharePayloadInput): string {
	const lines: string[] = [
		'Car Chronicles — статистика',
		getStatsShareCarTitle(input.car),
		`Период: ${formatStatsPeriodLabel(input.period)}`,
		`Потрачено: ${formatMoney(input.stats.totalSpent, input.stats.currency, 0)}`,
		`Пробег: ${formatDistance(input.stats.mileageKm, input.stats.distanceUnit)}`,
		`Событий: ${input.stats.eventCount}`,
	];

	if (input.stats.litersPer100Km !== null) {
		lines.push(`л/100 км: ${formatConsumption(input.stats.litersPer100Km)}`);
	}

	return lines.join('\n');
}

/** Данные коллажа: фото, четыре цифры и ряд расходов по месяцам. */
export function buildStatsShareCollage(input: StatsSharePayloadInput): StatsShareCollage {
	const fourthMetric: StatsShareMetric =
		input.stats.litersPer100Km !== null
			? { label: 'л/100 км', value: formatConsumption(input.stats.litersPer100Km) }
			: {
					label: 'Средний расход/мес',
					value: formatMoney(input.stats.averageMonthlySpend, input.stats.currency, 0),
				};

	return {
		carTitle: getStatsShareCarTitle(input.car),
		periodLabel: formatStatsPeriodLabel(input.period),
		photoUrl: input.car?.imageUrl?.trim() ? input.car.imageUrl : null,
		metrics: [
			{ label: 'Потрачено', value: formatMoney(input.stats.totalSpent, input.stats.currency, 0) },
			{ label: 'Пробег', value: formatDistance(input.stats.mileageKm, input.stats.distanceUnit) },
			{ label: 'События', value: String(input.stats.eventCount) },
			fourthMetric,
		],
		monthlySpendSeries: input.monthlySpendSeries,
	};
}

function formatConsumption(value: number): string {
	return new Intl.NumberFormat('ru-RU', {
		minimumFractionDigits: 1,
		maximumFractionDigits: 1,
	}).format(value);
}
