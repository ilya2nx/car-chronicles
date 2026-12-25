import type { EventTypeName } from './event.model';

/** Фильтр по типу события: все или один тип. */
export type EventTypeFilter = 'all' | EventTypeName;

/** Пресет периода дат. */
export type FilterPreset = 'all' | 'last7days' | 'last30days' | 'last90days' | 'custom';

export interface EventFilter {
	eventType: EventTypeFilter;
	datePreset: FilterPreset;
	/** ISO `YYYY-MM-DD` для произвольного диапазона. */
	dateFrom: string | null;
	dateTo: string | null;
	odometerMin: number | null;
	odometerMax: number | null;
	costMin: number | null;
	costMax: number | null;
}

export const DEFAULT_EVENT_FILTER: EventFilter = {
	eventType: 'all',
	datePreset: 'all',
	dateFrom: null,
	dateTo: null,
	odometerMin: null,
	odometerMax: null,
	costMin: null,
	costMax: null,
};

export const EVENT_TYPE_FILTER_OPTIONS: { value: EventTypeFilter; label: string }[] = [
	{ value: 'all', label: 'Все' },
	{ value: 'refuel', label: 'Заправки' },
	{ value: 'photo', label: 'Фото' },
	{ value: 'service', label: 'Сервис' },
	{ value: 'wash', label: 'Мойки' },
	{ value: 'expense', label: 'Расходы' },
];

export const DATE_PRESET_OPTIONS: { value: FilterPreset; label: string }[] = [
	{ value: 'all', label: 'Весь период' },
	{ value: 'last7days', label: '7 дней' },
	{ value: 'last30days', label: '30 дней' },
	{ value: 'last90days', label: '90 дней' },
	{ value: 'custom', label: 'Свой диапазон' },
];
