import { TestBed } from '@angular/core/testing';
import { BehaviorSubject, firstValueFrom, of } from 'rxjs';
import { SUPABASE_CLIENT } from '../core/supabase';
import type { AuthState } from '../models/user.model';
import { createPhotoEvent, createServiceEvent, createUserProfile } from '../testing/event-fixtures';
import { createThenableQuery } from '../testing/supabase-query.mock';
import { AuthService } from './auth.service';
import { EventService } from './event.service';
import { JournalStoreService } from './journal-store.service';
import { NetworkStatusService } from './network-status.service';
import { StorageService } from './storage.service';
import { createJournalStoreMock } from '../testing/journal-store.mock';
import { signal } from '@angular/core';
import { EVENT_SYNC_CONFLICT_MESSAGE } from '../models/journal-store.model';

describe('EventService', () => {
	let service: EventService;
	let fromSpy: jasmine.Spy;
	let storageSpy: jasmine.SpyObj<StorageService>;
	let authState$: BehaviorSubject<AuthState>;
	let journalStore: JournalStoreService;
	let isOnline: ReturnType<typeof signal<boolean>>;

	const eventRow = {
		id: 'event-1',
		car_id: 'car-1',
		event_type_id: 1,
		date: '2026-03-15T12:00:00.000Z',
		odometer: 12000,
		notes: null,
		cost: 2500,
		metadata: { liters: 40, price_per_liter: 62.5, full_tank: false, missed_fill_up: true },
		created_at: '2026-03-15T12:00:00.000Z',
		event_types: { name: 'refuel' },
	};

	beforeEach(() => {
		authState$ = new BehaviorSubject<AuthState>({
			user: createUserProfile(),
			isLoading: false,
			error: null,
		});
		fromSpy = jasmine.createSpy('from').and.callFake((table: string) => {
			if (table === 'event_types') {
				return createThenableQuery({
					data: [{ id: 1, name: 'refuel', icon: 'flash', created_at: '2026-01-01T00:00:00.000Z' }],
					error: null,
				});
			}
			return createThenableQuery({ data: [eventRow], error: null });
		});
		storageSpy = jasmine.createSpyObj<StorageService>('StorageService', ['remove', 'upload']);
		storageSpy.remove.and.returnValue(of({ error: null }));
		storageSpy.upload.and.returnValue(
			of({ url: 'https://example.supabase.co/events/car-1/photo.jpg', error: null })
		);
		journalStore = createJournalStoreMock();
		isOnline = signal(true);

		TestBed.configureTestingModule({
			providers: [
				EventService,
				{ provide: AuthService, useValue: { authState$, userId: 'user-1' } },
				{ provide: StorageService, useValue: storageSpy },
				{ provide: JournalStoreService, useValue: journalStore },
				{ provide: NetworkStatusService, useValue: { isOnline } },
				{
					provide: SUPABASE_CLIENT,
					useValue: {
						from: fromSpy,
						channel: () => ({
							on: () => ({
								subscribe: () => ({}),
							}),
						}),
						removeChannel: () => Promise.resolve(),
					},
				},
			],
		});

		service = TestBed.inject(EventService);
	});

	it('maps event types from the database', async () => {
		const result = await firstValueFrom(service.getEventTypes());

		expect(result.error).toBeNull();
		expect(result.data[0].name).toBe('refuel');
		expect(result.data[0].icon).toBe('flash');
	});

	it('reads timestamps without offset as UTC', async () => {
		fromSpy.and.callFake((table: string) => {
			if (table === 'event_types') {
				return createThenableQuery({
					data: [{ id: 1, name: 'refuel', icon: 'flash', created_at: '2026-01-01T00:00:00.000Z' }],
					error: null,
				});
			}
			return createThenableQuery({
				data: [
					{
						...eventRow,
						date: '2026-12-24T09:00:00',
						created_at: '2026-12-24T19:56:54.354492',
					},
				],
				error: null,
			});
		});

		const result = await firstValueFrom(service.getEventsByCarId('car-1'));

		expect(result.error).toBeNull();
		expect(result.data[0].date.toISOString()).toBe('2026-12-24T09:00:00.000Z');
		expect(result.data[0].createdAt.toISOString()).toBe('2026-12-24T19:56:54.354Z');
	});

	it('maps car events and camelCase metadata', async () => {
		const result = await firstValueFrom(service.getEventsByCarId('car-1'));

		expect(result.error).toBeNull();
		expect(result.data[0].eventTypeName).toBe('refuel');
		if (result.data[0].eventTypeName === 'refuel') {
			expect(result.data[0].metadata.liters).toBe(40);
			expect(result.data[0].metadata.pricePerLiter).toBe(62.5);
			expect(result.data[0].metadata.fullTank).toBeFalse();
			expect(result.data[0].metadata.missedFillUp).toBeTrue();
		}
	});

	it('maps expense events with a category', async () => {
		fromSpy.and.callFake((table: string) => {
			if (table === 'event_types') {
				return createThenableQuery({
					data: [
						{ id: 1, name: 'refuel', icon: 'flash', created_at: '2026-01-01T00:00:00.000Z' },
						{ id: 5, name: 'expense', icon: 'receipt', created_at: '2026-01-01T00:00:00.000Z' },
					],
					error: null,
				});
			}
			return createThenableQuery({
				data: [
					{
						...eventRow,
						event_type_id: 5,
						cost: 12000,
						metadata: { category: 'insurance' },
						event_types: { name: 'expense' },
					},
				],
				error: null,
			});
		});

		const result = await firstValueFrom(service.getEventsByCarId('car-1'));

		expect(result.error).toBeNull();
		expect(result.data[0].eventTypeName).toBe('expense');
		if (result.data[0].eventTypeName === 'expense') {
			expect(result.data[0].metadata.category).toBe('insurance');
		}
	});

	it('creates an event after resolving the type id', async () => {
		fromSpy.and.callFake((table: string) => {
			if (table === 'event_types') {
				return createThenableQuery({
					data: [{ id: 1, name: 'refuel', icon: 'flash', created_at: '2026-01-01T00:00:00.000Z' }],
					error: null,
				});
			}
			return createThenableQuery({ data: eventRow, error: null });
		});

		const result = await firstValueFrom(
			service.createEvent({
				carId: 'car-1',
				eventTypeName: 'refuel',
				cost: 2500,
				metadata: { liters: 40, pricePerLiter: 62.5 },
			})
		);

		expect(result.error).toBeNull();
		expect(result.data?.id).toBe('event-1');
	});

	it('returns an error for an unknown event type', async () => {
		fromSpy.and.returnValue(createThenableQuery({ data: [], error: null }));

		const result = await firstValueFrom(
			service.createEvent({
				carId: 'car-1',
				eventTypeName: 'refuel',
				metadata: { liters: 10 },
			})
		);

		expect(result).toEqual({ data: null, error: 'Неизвестный тип события' });
	});

	it('deletes storage file before deleting a photo event', async () => {
		fromSpy.and.returnValue(createThenableQuery({ data: null, error: null }));
		const photoEvent = createPhotoEvent();

		const result = await firstValueFrom(service.deleteEventWithStorageCleanup(photoEvent));

		expect(storageSpy.remove).toHaveBeenCalled();
		expect(result.error).toBeNull();
	});

	it('deletes storage file before deleting a service event with a receipt photo', async () => {
		fromSpy.and.returnValue(createThenableQuery({ data: null, error: null }));
		const serviceEvent = createServiceEvent({
			metadata: {
				serviceType: 'Замена масла',
				imageUrl: 'https://example.supabase.co/storage/v1/object/public/events/car-1/receipt.jpg',
			},
		});

		const result = await firstValueFrom(service.deleteEventWithStorageCleanup(serviceEvent));

		expect(storageSpy.remove).toHaveBeenCalledWith('events', 'car-1/receipt.jpg');
		expect(result.error).toBeNull();
	});

	it('queues a refuel when the device is offline', async () => {
		isOnline.set(false);
		await journalStore.saveEventTypes('user-1', [
			{ id: 1, name: 'refuel', icon: 'flash', createdAt: new Date('2026-01-01T00:00:00.000Z') },
		]);

		const result = await firstValueFrom(
			service.createEvent({
				carId: 'car-1',
				eventTypeName: 'refuel',
				cost: 2500,
				odometer: 15000,
				metadata: { liters: 40, pricePerLiter: 62.5 },
			})
		);

		expect(result.error).toBeNull();
		expect(result.data?.syncStatus).toBe('pending');
		const queued = await journalStore.listQueue('user-1');
		expect(queued.length).toBe(1);
		expect(fromSpy).not.toHaveBeenCalledWith('car_events');
	});

	it('syncs a queued event and removes it from the queue', async () => {
		await journalStore.putQueued({
			id: 'local-1',
			userId: 'user-1',
			carId: 'car-1',
			eventTypeName: 'refuel',
			eventTypeId: 1,
			date: new Date('2026-03-15T12:00:00.000Z'),
			odometer: 12000,
			notes: null,
			cost: 2500,
			metadata: { liters: 40, pricePerLiter: 62.5 },
			photoFileName: null,
			photoMimeType: null,
			status: 'pending',
			createdAt: new Date('2026-03-15T12:00:00.000Z'),
		});
		fromSpy.and.callFake((table: string) => {
			if (table === 'event_types') {
				return createThenableQuery({
					data: [{ id: 1, name: 'refuel', icon: 'flash', created_at: '2026-01-01T00:00:00.000Z' }],
					error: null,
				});
			}
			return createThenableQuery({
				data: { ...eventRow, id: 'local-1' },
				error: null,
			});
		});

		const queued = (await journalStore.listQueue('user-1'))[0];
		const result = await firstValueFrom(service.syncQueuedEvent(queued));

		expect(result.synced).toBeTrue();
		expect(result.conflict).toBeFalse();
		expect(await journalStore.listQueue('user-1')).toEqual([]);
	});

	it('treats a duplicate insert with the same data as a successful sync', async () => {
		await journalStore.putQueued({
			id: 'local-1',
			userId: 'user-1',
			carId: 'car-1',
			eventTypeName: 'refuel',
			eventTypeId: 1,
			date: new Date('2026-03-15T12:00:00.000Z'),
			odometer: 12000,
			notes: null,
			cost: 2500,
			metadata: { liters: 40, pricePerLiter: 62.5, fullTank: false, missedFillUp: true },
			photoFileName: null,
			photoMimeType: null,
			status: 'pending',
			createdAt: new Date('2026-03-15T12:00:00.000Z'),
		});
		fromSpy.and.callFake(() => {
			const query = createThenableQuery({
				data: null,
				error: { message: 'duplicate key value violates unique constraint', code: '23505' } as {
					message: string;
				},
			});
			query.single = (): Promise<{ data: unknown; error: { message: string; code?: string } | null }> =>
				Promise.resolve({
					data: { ...eventRow, id: 'local-1' },
					error: null,
				});
			query.insert = (): typeof query =>
				createThenableQuery({
					data: null,
					error: { message: 'duplicate key value violates unique constraint', code: '23505' } as {
						message: string;
					},
				});
			return query;
		});

		const queued = (await journalStore.listQueue('user-1'))[0];
		const result = await firstValueFrom(service.syncQueuedEvent(queued));

		expect(result.synced).toBeTrue();
		expect(await journalStore.listQueue('user-1')).toEqual([]);
	});

	it('does not update the server row when a duplicate id has different data', async () => {
		const updateSpy = jasmine.createSpy('update');
		await journalStore.putQueued({
			id: 'local-1',
			userId: 'user-1',
			carId: 'car-1',
			eventTypeName: 'refuel',
			eventTypeId: 1,
			date: new Date('2026-03-15T12:00:00.000Z'),
			odometer: 12000,
			notes: null,
			cost: 1800,
			metadata: { liters: 30 },
			photoFileName: null,
			photoMimeType: null,
			status: 'pending',
			createdAt: new Date('2026-03-15T12:00:00.000Z'),
		});
		fromSpy.and.callFake(() => {
			const query = createThenableQuery({ data: { ...eventRow, id: 'local-1' }, error: null });
			query.insert = (): typeof query =>
				createThenableQuery({
					data: null,
					error: { message: 'duplicate key value violates unique constraint', code: '23505' } as {
						message: string;
					},
				});
			query.update = (): typeof query => {
				updateSpy();
				return query;
			};
			return query;
		});

		const queued = (await journalStore.listQueue('user-1'))[0];
		const result = await firstValueFrom(service.syncQueuedEvent(queued));

		expect(result.conflict).toBeTrue();
		expect(result.error).toBe(EVENT_SYNC_CONFLICT_MESSAGE);
		expect(updateSpy).not.toHaveBeenCalled();
		const remaining = await journalStore.listQueue('user-1');
		expect(remaining[0].status).toBe('conflict');
	});
});
