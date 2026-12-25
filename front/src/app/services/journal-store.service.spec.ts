import { TestBed } from '@angular/core/testing';
import { JournalStoreService } from './journal-store.service';
import type { QueuedEventCreate } from '../models/journal-store.model';

describe('JournalStoreService', () => {
	let store: JournalStoreService;

	const queued: QueuedEventCreate = {
		id: 'local-1',
		userId: 'user-1',
		carId: 'car-1',
		eventTypeName: 'refuel',
		eventTypeId: 1,
		date: new Date('2026-03-15T12:00:00.000Z'),
		odometer: 12000,
		notes: null,
		cost: 2500,
		metadata: { liters: 40 },
		photoFileName: null,
		photoMimeType: null,
		status: 'pending',
		createdAt: new Date('2026-03-15T12:00:00.000Z'),
	};

	beforeEach(async () => {
		TestBed.configureTestingModule({});
		store = TestBed.inject(JournalStoreService);
		await store.clearUser('user-1');
	});

	afterEach(async () => {
		await store.clearUser('user-1');
	});

	it('stores and reads a queued event', async () => {
		await store.putQueued(queued);

		const items = await store.listQueue('user-1');

		expect(items.length).toBe(1);
		expect(items[0].id).toBe('local-1');
		expect(store.pendingCount()).toBe(1);
	});

	it('clears the user queue and snapshot on logout cleanup', async () => {
		await store.putQueued(queued);
		await store.saveCars('user-1', []);

		await store.clearUser('user-1');

		expect(await store.listQueue('user-1')).toEqual([]);
		expect(await store.loadSnapshot('user-1')).toBeNull();
		expect(store.pendingCount()).toBe(0);
	});
});
