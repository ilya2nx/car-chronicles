import { Injectable, computed, signal } from '@angular/core';
import { Preferences } from '@capacitor/preferences';
import type { CarEvent } from '../models/event.model';
import { DEFAULT_EVENT_FILTER, type EventFilter } from '../models/filter.model';
import {
	applyEventFilter,
	cloneEventFilter,
	countActiveFilters,
	parseStoredEventFilter,
} from '../utils/event-filter.util';

const PREF_KEY = 'feed-event-filter';

@Injectable({ providedIn: 'root' })
export class FeedFilterService {
	private readonly filterSignal = signal<EventFilter>(cloneEventFilter(DEFAULT_EVENT_FILTER));

	readonly filter = this.filterSignal.asReadonly();
	readonly activeFilterCount = computed(() => countActiveFilters(this.filterSignal()));

	public constructor() {
		void this.loadFromStorage();
	}

	public filterEvents<T extends CarEvent>(events: T[]): T[] {
		return applyEventFilter(events, this.filterSignal());
	}

	public async applyFilter(filter: EventFilter): Promise<void> {
		this.filterSignal.set(cloneEventFilter(filter));
		await this.persist();
	}

	public async resetFilter(): Promise<void> {
		await this.applyFilter(DEFAULT_EVENT_FILTER);
	}

	private async loadFromStorage(): Promise<void> {
		try {
			const { value } = await Preferences.get({ key: PREF_KEY });
			if (value) {
				const parsed: unknown = JSON.parse(value) as unknown;
				this.filterSignal.set(parseStoredEventFilter(parsed));
			}
		} catch {
			// оставляем значения по умолчанию
		}
	}

	private async persist(): Promise<void> {
		try {
			await Preferences.set({
				key: PREF_KEY,
				value: JSON.stringify(this.filterSignal()),
			});
		} catch {
			// игнорируем ошибки записи
		}
	}
}
