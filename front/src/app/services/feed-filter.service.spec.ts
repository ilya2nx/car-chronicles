import { TestBed } from '@angular/core/testing';
import { Preferences } from '@capacitor/preferences';
import { DEFAULT_EVENT_FILTER } from '../models/filter.model';
import { createPhotoEvent, createRefuelEvent } from '../testing/event-fixtures';
import { FeedFilterService } from './feed-filter.service';

const PREF_KEY = 'feed-event-filter';

async function waitForStorageLoad(): Promise<void> {
	await new Promise<void>((resolve: () => void) => {
		setTimeout(resolve, 20);
	});
}

describe('FeedFilterService', () => {
	beforeEach(async () => {
		await Preferences.remove({ key: PREF_KEY });
		TestBed.configureTestingModule({});
	});

	afterEach(async () => {
		await Preferences.remove({ key: PREF_KEY });
	});

	it('starts with the default filter', async () => {
		const service: FeedFilterService = TestBed.inject(FeedFilterService);
		await waitForStorageLoad();

		expect(service.filter()).toEqual(DEFAULT_EVENT_FILTER);
		expect(service.activeFilterCount()).toBe(0);
	});

	it('applies, persists and resets a filter', async () => {
		const service: FeedFilterService = TestBed.inject(FeedFilterService);
		await waitForStorageLoad();

		await service.applyFilter({ ...DEFAULT_EVENT_FILTER, eventType: 'refuel' });

		expect(service.filter().eventType).toBe('refuel');
		expect(service.activeFilterCount()).toBe(1);

		const stored = await Preferences.get({ key: PREF_KEY });
		expect(stored.value).toContain('"eventType":"refuel"');

		await service.resetFilter();

		expect(service.filter()).toEqual(DEFAULT_EVENT_FILTER);
	});

	it('filters events using the current filter', async () => {
		const service: FeedFilterService = TestBed.inject(FeedFilterService);
		await waitForStorageLoad();
		await service.applyFilter({ ...DEFAULT_EVENT_FILTER, eventType: 'photo' });

		const filtered = service.filterEvents([createRefuelEvent(), createPhotoEvent()]);

		expect(filtered.map((event) => event.eventTypeName)).toEqual(['photo']);
	});

	it('restores a stored filter on startup', async () => {
		await Preferences.set({
			key: PREF_KEY,
			value: JSON.stringify({ ...DEFAULT_EVENT_FILTER, datePreset: 'last30days' }),
		});

		const service: FeedFilterService = TestBed.inject(FeedFilterService);
		await waitForStorageLoad();

		expect(service.filter().datePreset).toBe('last30days');
	});
});
