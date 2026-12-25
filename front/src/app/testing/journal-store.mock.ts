import { signal } from '@angular/core';
import { Subject } from 'rxjs';
import type { Car } from '../models/car.model';
import type { EventType } from '../models/event.model';
import type { JournalFeedEvent, JournalSnapshot, QueuedEventCreate } from '../models/journal-store.model';
import type { CarReminder } from '../models/reminder.model';
import type { JournalStoreService } from '../services/journal-store.service';

/** Память вместо IndexedDB для unit-тестов сервисов журнала. */
export function createJournalStoreMock(): JournalStoreService {
	const snapshots = new Map<string, JournalSnapshot>();
	const queue = new Map<string, QueuedEventCreate>();
	const photos = new Map<string, Blob>();
	const queueChangedSubject = new Subject<void>();
	const pendingCount = signal(0);

	const mock: Partial<JournalStoreService> = {
		pendingCount,
		conflictNotice: signal<string | null>(null),
		queueChanged$: queueChangedSubject.asObservable(),
		loadSnapshot: async (userId: string): Promise<JournalSnapshot | null> => snapshots.get(userId) ?? null,
		saveCars: async (userId: string, cars: Car[]): Promise<void> => {
			const snapshot: JournalSnapshot = snapshots.get(userId) ?? {
				userId,
				cars: [],
				events: [],
				eventTypes: [],
				reminders: [],
			};
			snapshots.set(userId, { ...snapshot, cars });
		},
		saveEvents: async (userId: string, events: JournalFeedEvent[]): Promise<void> => {
			const snapshot: JournalSnapshot = snapshots.get(userId) ?? {
				userId,
				cars: [],
				events: [],
				eventTypes: [],
				reminders: [],
			};
			snapshots.set(userId, { ...snapshot, events });
		},
		saveCarEvents: async (userId: string, carId: string, events: JournalFeedEvent[]): Promise<void> => {
			const snapshot: JournalSnapshot = snapshots.get(userId) ?? {
				userId,
				cars: [],
				events: [],
				eventTypes: [],
				reminders: [],
			};
			const otherEvents: JournalFeedEvent[] = snapshot.events.filter(
				(event: JournalFeedEvent) => event.carId !== carId
			);
			snapshots.set(userId, { ...snapshot, events: [...events, ...otherEvents] });
		},
		saveEventTypes: async (userId: string, eventTypes: EventType[]): Promise<void> => {
			const snapshot: JournalSnapshot = snapshots.get(userId) ?? {
				userId,
				cars: [],
				events: [],
				eventTypes: [],
				reminders: [],
			};
			snapshots.set(userId, { ...snapshot, eventTypes });
		},
		saveReminders: async (userId: string, reminders: CarReminder[]): Promise<void> => {
			const snapshot: JournalSnapshot = snapshots.get(userId) ?? {
				userId,
				cars: [],
				events: [],
				eventTypes: [],
				reminders: [],
			};
			snapshots.set(userId, { ...snapshot, reminders });
		},
		listQueue: async (userId: string): Promise<QueuedEventCreate[]> =>
			[...queue.values()].filter((item: QueuedEventCreate) => item.userId === userId),
		getQueued: async (id: string): Promise<QueuedEventCreate | null> => queue.get(id) ?? null,
		putQueued: async (item: QueuedEventCreate): Promise<void> => {
			queue.set(item.id, item);
			pendingCount.set(queue.size);
			queueChangedSubject.next();
		},
		removeQueued: async (id: string): Promise<void> => {
			queue.delete(id);
			photos.delete(id);
			pendingCount.set(queue.size);
			queueChangedSubject.next();
		},
		putPhoto: async (id: string, _userId: string, blob: Blob): Promise<void> => {
			photos.set(id, blob);
		},
		getPhoto: async (id: string): Promise<Blob | null> => photos.get(id) ?? null,
		getPhotoObjectUrl: async (id: string): Promise<string | null> => (photos.has(id) ? `blob:${id}` : null),
		refreshPendingCount: async (userId: string | null): Promise<void> => {
			if (userId === null) {
				pendingCount.set(0);
				return;
			}
			pendingCount.set([...queue.values()].filter((item: QueuedEventCreate) => item.userId === userId).length);
		},
		clearUser: async (userId: string): Promise<void> => {
			snapshots.delete(userId);
			for (const item of [...queue.values()]) {
				if (item.userId === userId) {
					queue.delete(item.id);
					photos.delete(item.id);
				}
			}
			pendingCount.set(0);
			queueChangedSubject.next();
		},
	};

	return mock as JournalStoreService;
}
