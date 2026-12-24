import type { CarEvent, EventTypeName } from '../models/event.model';
import {
	DEFAULT_EVENT_FILTER,
	type EventFilter,
	type EventTypeFilter,
	type FilterPreset,
} from '../models/filter.model';

const EVENT_TYPE_NAMES: EventTypeName[] = ['refuel', 'photo', 'wash', 'service', 'expense'];
const FILTER_PRESETS: FilterPreset[] = ['all', 'last7days', 'last30days', 'last90days', 'custom'];

export interface DateRangeBounds {
	from: Date | null;
	to: Date | null;
}

/** Сколько групп фильтров отличаются от значений по умолчанию. */
export function countActiveFilters(filter: EventFilter): number {
	let count: number = 0;
	if (filter.eventType !== DEFAULT_EVENT_FILTER.eventType) {
		count += 1;
	}
	if (filter.datePreset !== DEFAULT_EVENT_FILTER.datePreset) {
		count += 1;
	}
	if (filter.odometerMin !== null || filter.odometerMax !== null) {
		count += 1;
	}
	if (filter.costMin !== null || filter.costMax !== null) {
		count += 1;
	}
	return count;
}

export function hasActiveFilters(filter: EventFilter): boolean {
	return countActiveFilters(filter) > 0;
}

export function cloneEventFilter(filter: EventFilter): EventFilter {
	return {
		eventType: filter.eventType,
		datePreset: filter.datePreset,
		dateFrom: filter.dateFrom,
		dateTo: filter.dateTo,
		odometerMin: filter.odometerMin,
		odometerMax: filter.odometerMax,
		costMin: filter.costMin,
		costMax: filter.costMax,
	};
}

export function parseStoredEventFilter(raw: unknown): EventFilter {
	if (raw === null || raw === undefined || typeof raw !== 'object') {
		return cloneEventFilter(DEFAULT_EVENT_FILTER);
	}
	const partial: Partial<EventFilter> = raw as Partial<EventFilter>;
	const eventType: EventTypeFilter = isEventTypeFilter(partial.eventType)
		? partial.eventType
		: DEFAULT_EVENT_FILTER.eventType;
	const datePreset: FilterPreset = isFilterPreset(partial.datePreset)
		? partial.datePreset
		: DEFAULT_EVENT_FILTER.datePreset;
	return {
		...DEFAULT_EVENT_FILTER,
		...partial,
		eventType,
		datePreset,
	};
}

export function getDateRangeForFilter(filter: EventFilter): DateRangeBounds {
	const now: Date = new Date();
	const endOfToday: Date = endOfDay(now);

	switch (filter.datePreset) {
		case 'all':
			return { from: null, to: null };
		case 'last7days':
			return { from: startOfDay(addDays(now, -7)), to: endOfToday };
		case 'last30days':
			return { from: startOfDay(addDays(now, -30)), to: endOfToday };
		case 'last90days':
			return { from: startOfDay(addDays(now, -90)), to: endOfToday };
		case 'custom': {
			const from: Date | null = filter.dateFrom ? parseIsoDate(filter.dateFrom) : null;
			const to: Date | null = filter.dateTo ? parseIsoDate(filter.dateTo) : null;
			return {
				from: from ? startOfDay(from) : null,
				to: to ? endOfDay(to) : null,
			};
		}
		default:
			return { from: null, to: null };
	}
}

export function applyEventFilter<T extends CarEvent>(events: T[], filter: EventFilter): T[] {
	const dateRange: DateRangeBounds = getDateRangeForFilter(filter);
	const hasOdometerFilter: boolean = filter.odometerMin !== null || filter.odometerMax !== null;
	const hasCostFilter: boolean = filter.costMin !== null || filter.costMax !== null;

	return events.filter((event: T) => {
		if (filter.eventType !== 'all' && event.eventTypeName !== filter.eventType) {
			return false;
		}

		if (dateRange.from !== null && event.date < dateRange.from) {
			return false;
		}
		if (dateRange.to !== null && event.date > dateRange.to) {
			return false;
		}

		if (hasOdometerFilter) {
			const odometer: number | null | undefined = event.odometer;
			if (odometer === null || odometer === undefined) {
				return false;
			}
			if (filter.odometerMin !== null && odometer < filter.odometerMin) {
				return false;
			}
			if (filter.odometerMax !== null && odometer > filter.odometerMax) {
				return false;
			}
		}

		if (hasCostFilter) {
			const cost: number | null | undefined = event.cost;
			if (cost === null || cost === undefined) {
				return false;
			}
			if (filter.costMin !== null && cost < filter.costMin) {
				return false;
			}
			if (filter.costMax !== null && cost > filter.costMax) {
				return false;
			}
		}

		return true;
	});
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

function isEventTypeFilter(value: unknown): value is EventTypeFilter {
	return value === 'all' || EVENT_TYPE_NAMES.includes(value as EventTypeName);
}

function isFilterPreset(value: unknown): value is FilterPreset {
	return FILTER_PRESETS.includes(value as FilterPreset);
}
