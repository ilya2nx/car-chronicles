import { Injectable, signal } from '@angular/core';
import { Subject } from 'rxjs';
import type { Car } from '../models/car.model';
import type { EventType } from '../models/event.model';
import type { JournalFeedEvent, JournalSnapshot, QueuedEventCreate } from '../models/journal-store.model';
import type { CarReminder } from '../models/reminder.model';
import {
	deserializeCar,
	deserializeEvent,
	deserializeEventType,
	deserializeQueuedEvent,
	deserializeReminder,
	emptySnapshot,
	serializeCar,
	serializeEvent,
	serializeEventType,
	serializeQueuedEvent,
	serializeReminder,
	type StoredJournalSnapshot,
	type StoredQueuedEventCreate,
} from '../utils/journal-event.util';

const DB_NAME = 'car-chronicles-journal';
const DB_VERSION = 1;
const SNAPSHOT_STORE = 'snapshots';
const QUEUE_STORE = 'queue';
const PHOTO_STORE = 'photos';

interface PhotoRecord {
	id: string;
	userId: string;
	blob: Blob;
}

@Injectable({ providedIn: 'root' })
export class JournalStoreService {
	private dbPromise: Promise<IDBDatabase | null> | null = null;
	private readonly memorySnapshots = new Map<string, StoredJournalSnapshot>();
	private readonly memoryQueue = new Map<string, StoredQueuedEventCreate>();
	private readonly memoryPhotos = new Map<string, PhotoRecord>();
	private readonly objectUrls = new Map<string, string>();

	private readonly queueChangedSubject = new Subject<void>();
	readonly pendingCount = signal(0);
	readonly conflictNotice = signal<string | null>(null);

	public get queueChanged$() {
		return this.queueChangedSubject.asObservable();
	}

	public async loadSnapshot(userId: string): Promise<JournalSnapshot | null> {
		const stored: StoredJournalSnapshot | null = await this.readSnapshot(userId);
		if (stored === null) {
			return null;
		}
		return {
			userId: stored.userId,
			cars: stored.cars.map((car) => deserializeCar(car)),
			events: stored.events.map((event) => deserializeEvent(event)),
			eventTypes: stored.eventTypes.map((eventType) => deserializeEventType(eventType)),
			reminders: stored.reminders.map((reminder) => deserializeReminder(reminder)),
		};
	}

	public async saveCars(userId: string, cars: Car[]): Promise<void> {
		const snapshot = await this.readOrEmpty(userId);
		snapshot.cars = cars.map((car) => serializeCar(car));
		await this.writeSnapshot(snapshot);
	}

	public async saveEvents(userId: string, events: JournalFeedEvent[]): Promise<void> {
		const snapshot = await this.readOrEmpty(userId);
		snapshot.events = events
			.filter((event: JournalFeedEvent) => event.syncStatus === undefined)
			.map((event: JournalFeedEvent) => serializeEvent(event));
		await this.writeSnapshot(snapshot);
	}

	public async saveCarEvents(userId: string, carId: string, events: JournalFeedEvent[]): Promise<void> {
		const snapshot = await this.readOrEmpty(userId);
		const otherEvents: StoredJournalSnapshot['events'] = snapshot.events.filter((event) => event.carId !== carId);
		const carEvents = events
			.filter((event: JournalFeedEvent) => event.syncStatus === undefined)
			.map((event: JournalFeedEvent) => serializeEvent(event));
		snapshot.events = [...carEvents, ...otherEvents];
		await this.writeSnapshot(snapshot);
	}

	public async saveEventTypes(userId: string, eventTypes: EventType[]): Promise<void> {
		const snapshot = await this.readOrEmpty(userId);
		snapshot.eventTypes = eventTypes.map((eventType) => serializeEventType(eventType));
		await this.writeSnapshot(snapshot);
	}

	public async saveReminders(userId: string, reminders: CarReminder[]): Promise<void> {
		const snapshot = await this.readOrEmpty(userId);
		snapshot.reminders = reminders.map((reminder) => serializeReminder(reminder));
		await this.writeSnapshot(snapshot);
	}

	public async listQueue(userId: string): Promise<QueuedEventCreate[]> {
		const storedItems: StoredQueuedEventCreate[] = await this.readQueue(userId);
		return storedItems
			.map((item: StoredQueuedEventCreate) => deserializeQueuedEvent(item))
			.sort(
				(left: QueuedEventCreate, right: QueuedEventCreate) =>
					left.createdAt.getTime() - right.createdAt.getTime()
			);
	}

	public async getQueued(id: string): Promise<QueuedEventCreate | null> {
		const stored: StoredQueuedEventCreate | null = await this.readQueued(id);
		return stored === null ? null : deserializeQueuedEvent(stored);
	}

	public async putQueued(item: QueuedEventCreate): Promise<void> {
		await this.writeQueued(serializeQueuedEvent(item));
		await this.refreshPendingCount(item.userId);
		this.queueChangedSubject.next();
	}

	public async removeQueued(id: string): Promise<void> {
		const existing: QueuedEventCreate | null = await this.getQueued(id);
		await this.deleteQueued(id);
		await this.deletePhoto(id);
		this.revokeObjectUrl(id);
		if (existing !== null) {
			await this.refreshPendingCount(existing.userId);
		}
		this.queueChangedSubject.next();
	}

	public async putPhoto(id: string, userId: string, blob: Blob): Promise<void> {
		await this.writePhoto({ id, userId, blob });
		this.revokeObjectUrl(id);
	}

	public async getPhoto(id: string): Promise<Blob | null> {
		const record: PhotoRecord | null = await this.readPhoto(id);
		return record?.blob ?? null;
	}

	public async getPhotoObjectUrl(id: string): Promise<string | null> {
		const cachedUrl: string | undefined = this.objectUrls.get(id);
		if (cachedUrl !== undefined) {
			return cachedUrl;
		}
		const blob: Blob | null = await this.getPhoto(id);
		if (blob === null) {
			return null;
		}
		const objectUrl: string = URL.createObjectURL(blob);
		this.objectUrls.set(id, objectUrl);
		return objectUrl;
	}

	public async refreshPendingCount(userId: string | null): Promise<void> {
		if (userId === null) {
			this.pendingCount.set(0);
			return;
		}
		const items: QueuedEventCreate[] = await this.listQueue(userId);
		this.pendingCount.set(items.length);
	}

	public async clearUser(userId: string): Promise<void> {
		const queued: QueuedEventCreate[] = await this.listQueue(userId);
		for (const item of queued) {
			await this.deleteQueued(item.id);
			await this.deletePhoto(item.id);
			this.revokeObjectUrl(item.id);
		}
		await this.deleteSnapshot(userId);
		this.pendingCount.set(0);
		this.conflictNotice.set(null);
		this.queueChangedSubject.next();
	}

	private async readOrEmpty(userId: string): Promise<StoredJournalSnapshot> {
		const existing: StoredJournalSnapshot | null = await this.readSnapshot(userId);
		if (existing !== null) {
			return existing;
		}
		const empty = emptySnapshot(userId);
		return {
			userId,
			cars: empty.cars.map((car) => serializeCar(car)),
			events: [],
			eventTypes: [],
			reminders: [],
		};
	}

	private async openDb(): Promise<IDBDatabase | null> {
		if (this.dbPromise === null) {
			this.dbPromise = this.createDb();
		}
		return this.dbPromise;
	}

	private createDb(): Promise<IDBDatabase | null> {
		if (typeof indexedDB === 'undefined') {
			return Promise.resolve(null);
		}
		return new Promise((resolve) => {
			const request: IDBOpenDBRequest = indexedDB.open(DB_NAME, DB_VERSION);
			request.onupgradeneeded = (): void => {
				const db: IDBDatabase = request.result;
				if (!db.objectStoreNames.contains(SNAPSHOT_STORE)) {
					db.createObjectStore(SNAPSHOT_STORE, { keyPath: 'userId' });
				}
				if (!db.objectStoreNames.contains(QUEUE_STORE)) {
					const queueStore: IDBObjectStore = db.createObjectStore(QUEUE_STORE, { keyPath: 'id' });
					queueStore.createIndex('userId', 'userId', { unique: false });
				}
				if (!db.objectStoreNames.contains(PHOTO_STORE)) {
					db.createObjectStore(PHOTO_STORE, { keyPath: 'id' });
				}
			};
			request.onsuccess = (): void => resolve(request.result);
			request.onerror = (): void => resolve(null);
		});
	}

	private async readSnapshot(userId: string): Promise<StoredJournalSnapshot | null> {
		const db: IDBDatabase | null = await this.openDb();
		if (db === null) {
			return this.memorySnapshots.get(userId) ?? null;
		}
		return this.idbGet<StoredJournalSnapshot>(db, SNAPSHOT_STORE, userId);
	}

	private async writeSnapshot(snapshot: StoredJournalSnapshot): Promise<void> {
		const db: IDBDatabase | null = await this.openDb();
		if (db === null) {
			this.memorySnapshots.set(snapshot.userId, snapshot);
			return;
		}
		await this.idbPut(db, SNAPSHOT_STORE, snapshot);
	}

	private async deleteSnapshot(userId: string): Promise<void> {
		const db: IDBDatabase | null = await this.openDb();
		if (db === null) {
			this.memorySnapshots.delete(userId);
			return;
		}
		await this.idbDelete(db, SNAPSHOT_STORE, userId);
	}

	private async readQueue(userId: string): Promise<StoredQueuedEventCreate[]> {
		const db: IDBDatabase | null = await this.openDb();
		if (db === null) {
			return [...this.memoryQueue.values()].filter((item) => item.userId === userId);
		}
		return new Promise((resolve, reject) => {
			const transaction: IDBTransaction = db.transaction(QUEUE_STORE, 'readonly');
			const index: IDBIndex = transaction.objectStore(QUEUE_STORE).index('userId');
			const request: IDBRequest<StoredQueuedEventCreate[]> = index.getAll(userId);
			request.onsuccess = (): void => resolve(request.result ?? []);
			request.onerror = (): void => reject(request.error);
		});
	}

	private async readQueued(id: string): Promise<StoredQueuedEventCreate | null> {
		const db: IDBDatabase | null = await this.openDb();
		if (db === null) {
			return this.memoryQueue.get(id) ?? null;
		}
		return this.idbGet<StoredQueuedEventCreate>(db, QUEUE_STORE, id);
	}

	private async writeQueued(item: StoredQueuedEventCreate): Promise<void> {
		const db: IDBDatabase | null = await this.openDb();
		if (db === null) {
			this.memoryQueue.set(item.id, item);
			return;
		}
		await this.idbPut(db, QUEUE_STORE, item);
	}

	private async deleteQueued(id: string): Promise<void> {
		const db: IDBDatabase | null = await this.openDb();
		if (db === null) {
			this.memoryQueue.delete(id);
			return;
		}
		await this.idbDelete(db, QUEUE_STORE, id);
	}

	private async readPhoto(id: string): Promise<PhotoRecord | null> {
		const db: IDBDatabase | null = await this.openDb();
		if (db === null) {
			return this.memoryPhotos.get(id) ?? null;
		}
		return this.idbGet<PhotoRecord>(db, PHOTO_STORE, id);
	}

	private async writePhoto(record: PhotoRecord): Promise<void> {
		const db: IDBDatabase | null = await this.openDb();
		if (db === null) {
			this.memoryPhotos.set(record.id, record);
			return;
		}
		await this.idbPut(db, PHOTO_STORE, record);
	}

	private async deletePhoto(id: string): Promise<void> {
		const db: IDBDatabase | null = await this.openDb();
		if (db === null) {
			this.memoryPhotos.delete(id);
			return;
		}
		await this.idbDelete(db, PHOTO_STORE, id);
	}

	private idbGet<T>(db: IDBDatabase, storeName: string, key: string): Promise<T | null> {
		return new Promise((resolve, reject) => {
			const transaction: IDBTransaction = db.transaction(storeName, 'readonly');
			const request: IDBRequest<T> = transaction.objectStore(storeName).get(key);
			request.onsuccess = (): void => resolve(request.result ?? null);
			request.onerror = (): void => reject(request.error);
		});
	}

	private idbPut(db: IDBDatabase, storeName: string, value: unknown): Promise<void> {
		return new Promise((resolve, reject) => {
			const transaction: IDBTransaction = db.transaction(storeName, 'readwrite');
			const request: IDBRequest<IDBValidKey> = transaction.objectStore(storeName).put(value);
			request.onsuccess = (): void => resolve();
			request.onerror = (): void => reject(request.error);
		});
	}

	private idbDelete(db: IDBDatabase, storeName: string, key: string): Promise<void> {
		return new Promise((resolve, reject) => {
			const transaction: IDBTransaction = db.transaction(storeName, 'readwrite');
			const request: IDBRequest<undefined> = transaction.objectStore(storeName).delete(key);
			request.onsuccess = (): void => resolve();
			request.onerror = (): void => reject(request.error);
		});
	}

	private revokeObjectUrl(id: string): void {
		const objectUrl: string | undefined = this.objectUrls.get(id);
		if (objectUrl !== undefined) {
			URL.revokeObjectURL(objectUrl);
			this.objectUrls.delete(id);
		}
	}
}
