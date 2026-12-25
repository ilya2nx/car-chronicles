import type { CarEvent } from '../models/event.model';
import type { StatsCalculationInput, StatsChartPoint, VehicleStats } from '../models/stats.model';
import {
	buildCategorySpendSeries,
	buildEventTypeShareSeries,
	buildFuelConsumptionSeries,
	buildMonthlySpendSeries,
	buildOdometerSeries,
	calculateVehicleStats,
} from './stats.util';

export interface StatsViewData {
	stats: VehicleStats;
	monthlySpendSeries: StatsChartPoint[];
	odometerSeries: StatsChartPoint[];
	categorySpendSeries: StatsChartPoint[];
	eventTypeShareSeries: StatsChartPoint[];
	fuelConsumptionSeries: StatsChartPoint[];
}

const statsViewCache: Map<string, StatsViewData> = new Map<string, StatsViewData>();
const MAX_CACHE_ENTRIES = 20;

/** Возвращает метрики и ряды графиков, повторно используя кэш для того же ключа. */
export function getCachedStatsView(events: CarEvent[], input: StatsCalculationInput): StatsViewData {
	const cacheKey: string = buildStatsCacheKey(events, input);
	const cachedView: StatsViewData | undefined = statsViewCache.get(cacheKey);
	if (cachedView !== undefined) {
		return cachedView;
	}

	const viewData: StatsViewData = {
		stats: calculateVehicleStats(events, input),
		monthlySpendSeries: buildMonthlySpendSeries(events, input),
		odometerSeries: buildOdometerSeries(events, input),
		categorySpendSeries: buildCategorySpendSeries(events, input),
		eventTypeShareSeries: buildEventTypeShareSeries(events, input),
		fuelConsumptionSeries: buildFuelConsumptionSeries(events, input),
	};

	if (statsViewCache.size >= MAX_CACHE_ENTRIES) {
		const oldestKey: string | undefined = statsViewCache.keys().next().value;
		if (oldestKey !== undefined) {
			statsViewCache.delete(oldestKey);
		}
	}
	statsViewCache.set(cacheKey, viewData);
	return viewData;
}

export function clearStatsViewCache(): void {
	statsViewCache.clear();
}

export function getStatsViewCacheSize(): number {
	return statsViewCache.size;
}

export function buildStatsCacheKey(events: CarEvent[], input: StatsCalculationInput): string {
	const eventPart: string = events
		.map((event: CarEvent) => {
			return [
				event.id,
				event.carId,
				event.eventTypeName,
				event.date.getTime(),
				event.cost ?? '',
				event.odometer ?? '',
				getEventCacheDetail(event),
			].join(':');
		})
		.join('|');
	const nowPart: string =
		input.period.preset === 'all' || input.period.preset === 'custom'
			? ''
			: (input.now ?? new Date()).toDateString();

	return [
		eventPart,
		input.carId ?? '',
		input.period.preset,
		input.period.dateFrom ?? '',
		input.period.dateTo ?? '',
		input.currency,
		input.distanceUnit,
		nowPart,
	].join('::');
}

function getEventCacheDetail(event: CarEvent): string {
	if (event.eventTypeName === 'refuel') {
		return [event.metadata.liters, event.metadata.fullTank ?? '', event.metadata.missedFillUp ?? ''].join(':');
	}
	if (event.eventTypeName === 'service') {
		return event.metadata.serviceType;
	}
	if (event.eventTypeName === 'wash') {
		return event.metadata.washType;
	}
	if (event.eventTypeName === 'expense') {
		return event.metadata.category;
	}
	return '';
}
