import { Injectable, inject } from '@angular/core';
import { Observable, Subject, from, of } from 'rxjs';
import { map, switchMap, filter, take } from 'rxjs/operators';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { SUPABASE_CLIENT } from '../core/supabase';
import {
	CarEvent,
	CreateEventDto,
	EventTypeName,
	EventType,
	ExpenseCategory,
	UpdateEventDto,
} from '../models/event.model';
import {
	EVENT_SYNC_CONFLICT_MESSAGE,
	NEED_NETWORK_TO_MUTATE_EVENT,
	type JournalFeedEvent,
	type JournalSnapshot,
	type QueuedEventCreate,
} from '../models/journal-store.model';
import { AuthService } from './auth.service';
import type { AuthState } from '../models/user.model';
import { StorageService, BUCKET_EVENTS } from './storage.service';
import { getEventImageStoragePath } from './event-storage.util';
import { JournalStoreService } from './journal-store.service';
import { NetworkStatusService } from './network-status.service';
import { sortEventsForFeed } from '../utils/event-feed.util';
import { isNetworkFailure } from '../utils/network-error.util';
import {
	eventsMatchForSync,
	isLocalOnlyEvent,
	mergeEventsWithQueue,
	queuedEventToCarEvent,
} from '../utils/journal-event.util';

interface CarEventRow {
	id: string;
	car_id: string;
	event_type_id: number;
	date: string;
	odometer: number | null;
	notes: string | null;
	cost: number | null;
	metadata: Record<string, unknown>;
	created_at: string;
}

interface QueryError {
	message: string;
	code?: string;
}

/** PostgREST отдаёт timestamptz без смещения; без Z браузер читает UTC-часы как местные. */
function parseDbTimestamp(value: string): Date {
	const normalized: string = value.includes('T') ? value : value.replace(' ', 'T');
	const hasZone: boolean = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(normalized);
	return new Date(hasZone ? normalized : `${normalized}Z`);
}

function mapEventFromDb(row: CarEventRow, eventTypeName: EventTypeName): CarEvent {
	const base = {
		id: row.id,
		carId: row.car_id,
		eventTypeId: row.event_type_id,
		eventTypeName,
		date: parseDbTimestamp(row.date),
		odometer: row.odometer ?? undefined,
		notes: row.notes ?? undefined,
		cost: row.cost ?? undefined,
		createdAt: parseDbTimestamp(row.created_at),
	};
	const metadata = row.metadata ?? {};

	switch (eventTypeName) {
		case 'refuel':
			return {
				...base,
				eventTypeName: 'refuel',
				metadata: {
					liters: (metadata['liters'] as number) ?? 0,
					pricePerLiter: (metadata['price_per_liter'] as number) ?? undefined,
					fullTank: readOptionalBoolean(metadata['full_tank']),
					missedFillUp: readOptionalBoolean(metadata['missed_fill_up']),
				},
			};
		case 'photo':
			return {
				...base,
				eventTypeName: 'photo',
				metadata: {
					imageUrl: (metadata['image_url'] as string) ?? '',
				},
			};
		case 'wash':
			return {
				...base,
				eventTypeName: 'wash',
				metadata: {
					washType: (metadata['wash_type'] as 'self' | 'automatic') ?? 'self',
					imageUrl: (metadata['image_url'] as string) ?? undefined,
				},
			};
		case 'service':
			return {
				...base,
				eventTypeName: 'service',
				metadata: {
					serviceType: (metadata['service_type'] as string) ?? '',
					partsCost: (metadata['parts_cost'] as number) ?? undefined,
					imageUrl: (metadata['image_url'] as string) ?? undefined,
				},
			};
		case 'expense':
			return {
				...base,
				eventTypeName: 'expense',
				metadata: {
					category: (metadata['category'] as ExpenseCategory) ?? 'other',
				},
			};
		default:
			return { ...base, eventTypeName: 'refuel', metadata: { liters: 0 } };
	}
}

function readOptionalBoolean(value: unknown): boolean | undefined {
	return typeof value === 'boolean' ? value : undefined;
}

@Injectable({ providedIn: 'root' })
export class EventService {
	private readonly supabase = inject(SUPABASE_CLIENT);
	private readonly auth = inject(AuthService);
	private readonly storage = inject(StorageService);
	private readonly journalStore = inject(JournalStoreService);
	private readonly network = inject(NetworkStatusService);

	private readonly carEventsRefreshSubject = new Subject<void>();
	private carEventsRealtimeChannel: RealtimeChannel | null = null;
	private carEventsRealtimeUserId: string | null = null;

	public constructor() {
		this.auth.authState$.pipe(map((state) => state.user?.id ?? null)).subscribe((userId: string | null) => {
			this.syncCarEventsRealtimeChannel(userId);
		});
		this.journalStore.queueChanged$.subscribe(() => {
			this.carEventsRefreshSubject.next();
		});
	}

	/**
	 * Поток «тиков» для перезагрузки ленты при изменениях в `car_events` (Realtime).
	 */
	public get carEventsRefresh$(): Observable<void> {
		return this.carEventsRefreshSubject.asObservable();
	}

	/**
	 * Типы событий (refuel, photo, wash, service).
	 */
	public getEventTypes(): Observable<{ data: EventType[]; error: string | null }> {
		return from(this.loadEventTypes());
	}

	/**
	 * События по car_id, новые сверху.
	 */
	public getEventsByCarId(carId: string): Observable<{ data: CarEvent[]; error: string | null }> {
		return from(this.loadEventsByCarId(carId));
	}

	/**
	 * Все события текущего пользователя (для ленты) по всем машинам.
	 * В каждом событии опционально есть carSummary для подписи в ленте.
	 */
	public getAllEventsForUser(): Observable<{
		data: JournalFeedEvent[];
		error: string | null;
	}> {
		/** Один запрос на вызов: иначе switchMap/switchMap с Realtime бесконечно отменяет in-flight запрос. */
		return this.auth.authState$.pipe(
			filter((authState: AuthState) => !authState.isLoading),
			take(1),
			switchMap((authState: AuthState) => {
				const userId: string | null = authState.user?.id ?? null;
				if (!userId) return of({ data: [], error: null });
				return from(this.loadAllEventsForUser(userId));
			})
		);
	}

	/**
	 * Добавление события. event_type_id определяется по eventTypeName.
	 * photoFile нужен, чтобы без сети сохранить фото вместе с записью.
	 */
	public createEvent(
		dto: CreateEventDto,
		photoFile: File | null = null
	): Observable<{ data: CarEvent | null; error: string | null }> {
		return from(this.createEventInternal(dto, photoFile));
	}

	/**
	 * Удаление события.
	 */
	public deleteEvent(id: string): Observable<{ error: string | null }> {
		return from(this.deleteEventInternal(id));
	}

	/**
	 * Удаление события и файла в Storage для фото / мойки с изображением.
	 */
	public deleteEventWithStorageCleanup(event: CarEvent): Observable<{ error: string | null }> {
		if (isLocalOnlyEvent(event)) {
			return from(this.journalStore.removeQueued(event.id)).pipe(map(() => ({ error: null })));
		}
		if (!this.network.isOnline()) {
			return of({ error: NEED_NETWORK_TO_MUTATE_EVENT });
		}
		const path: string | null = getEventImageStoragePath(event);
		const afterStorage$: Observable<{ error: string | null }> = path
			? this.storage.remove(BUCKET_EVENTS, path)
			: of({ error: null as string | null });
		return afterStorage$.pipe(switchMap(() => this.deleteEvent(event.id)));
	}

	/**
	 * Обновление события (PUT-эквивалент через Supabase client).
	 */
	public updateEvent(
		id: string,
		dto: UpdateEventDto,
		photoFile: File | null = null
	): Observable<{ data: CarEvent | null; error: string | null }> {
		return from(this.updateEventInternal(id, dto, photoFile));
	}

	/** Отправляет одну запись очереди. Не вызывает update при конфликте id. */
	public syncQueuedEvent(
		item: QueuedEventCreate
	): Observable<{ synced: boolean; conflict: boolean; error: string | null }> {
		return from(this.syncQueuedEventInternal(item));
	}

	public notifyJournalChanged(): void {
		this.carEventsRefreshSubject.next();
	}

	private async loadEventTypes(): Promise<{ data: EventType[]; error: string | null }> {
		const userId: string | null = this.auth.userId;
		if (!this.network.isOnline()) {
			return this.cachedEventTypes(userId, 'Нет сети');
		}
		try {
			const { data, error } = await this.supabase.from('event_types').select('*').order('id');
			if (error) {
				if (isNetworkFailure(error.message, this.network.isOnline())) {
					return this.cachedEventTypes(userId, error.message);
				}
				return { data: [], error: error.message };
			}
			const eventTypes: EventType[] = (data ?? []).map(
				(row: { id: number; name: string; icon: string; created_at: string }) => ({
					id: row.id,
					name: row.name as EventTypeName,
					icon: row.icon,
					createdAt: new Date(row.created_at),
				})
			);
			if (userId !== null) {
				await this.journalStore.saveEventTypes(userId, eventTypes);
			}
			return { data: eventTypes, error: null };
		} catch (err) {
			const message: string = err instanceof Error ? err.message : 'Ошибка загрузки типов';
			return this.cachedEventTypes(userId, message);
		}
	}

	private async cachedEventTypes(
		userId: string | null,
		fallbackError: string
	): Promise<{ data: EventType[]; error: string | null }> {
		if (userId === null) {
			return { data: [], error: fallbackError };
		}
		const snapshot: JournalSnapshot | null = await this.journalStore.loadSnapshot(userId);
		if (snapshot !== null && snapshot.eventTypes.length > 0) {
			return { data: snapshot.eventTypes, error: null };
		}
		return { data: [], error: fallbackError };
	}

	private async loadEventsByCarId(carId: string): Promise<{ data: CarEvent[]; error: string | null }> {
		const userId: string | null = this.auth.userId;
		if (this.network.isOnline()) {
			try {
				const { data, error } = await this.supabase
					.from('car_events')
					.select('*, event_types(name)')
					.eq('car_id', carId)
					.order('date', { ascending: false });
				if (!error) {
					const rows = (data ?? []) as (CarEventRow & { event_types: { name: string } })[];
					const events: JournalFeedEvent[] = rows.map((row) =>
						mapEventFromDb(row, (row.event_types?.name ?? 'refuel') as EventTypeName)
					);
					if (userId !== null) {
						await this.journalStore.saveCarEvents(userId, carId, events);
					}
					return { data: await this.mergeCarEvents(userId, carId, events), error: null };
				}
				if (!isNetworkFailure(error.message, this.network.isOnline())) {
					return { data: [], error: error.message };
				}
			} catch (err) {
				const message: string = err instanceof Error ? err.message : 'Ошибка загрузки событий';
				if (!isNetworkFailure(message, this.network.isOnline())) {
					return { data: [], error: message };
				}
			}
		}
		return this.cachedEventsByCarId(userId, carId);
	}

	private async cachedEventsByCarId(
		userId: string | null,
		carId: string
	): Promise<{ data: CarEvent[]; error: string | null }> {
		if (userId === null) {
			return { data: [], error: 'Нет сети' };
		}
		const snapshot: JournalSnapshot | null = await this.journalStore.loadSnapshot(userId);
		const cachedEvents: JournalFeedEvent[] = (snapshot?.events ?? []).filter(
			(event: JournalFeedEvent) => event.carId === carId
		);
		if (snapshot === null && cachedEvents.length === 0) {
			const queuedOnly: JournalFeedEvent[] = sortEventsForFeed(await this.queuedEventsForUser(userId, carId));
			if (queuedOnly.length > 0) {
				return { data: queuedOnly, error: null };
			}
			return { data: [], error: 'Нет сети' };
		}
		return { data: await this.mergeCarEvents(userId, carId, cachedEvents), error: null };
	}

	private async loadAllEventsForUser(userId: string): Promise<{ data: JournalFeedEvent[]; error: string | null }> {
		if (this.network.isOnline()) {
			try {
				const { data, error } = await this.supabase
					.from('car_events')
					.select('*, event_types(name), cars!inner(user_id, brand, model, year)')
					.eq('cars.user_id', userId)
					.order('date', { ascending: false });
				if (!error) {
					const rows = (data ?? []) as (CarEventRow & {
						event_types: { name: string };
						cars: { brand: string; model: string; year: number | null };
					})[];
					const events: JournalFeedEvent[] = rows.map((row) => {
						const event = mapEventFromDb(row, (row.event_types?.name ?? 'refuel') as EventTypeName);
						const car = row.cars;
						return {
							...event,
							carSummary: car ? { brand: car.brand, model: car.model, year: car.year } : undefined,
						};
					});
					await this.journalStore.saveEvents(userId, events);
					return { data: await this.mergeAllEvents(userId, events), error: null };
				}
				if (!isNetworkFailure(error.message, this.network.isOnline())) {
					return { data: [], error: error.message };
				}
			} catch (err) {
				const message: string = err instanceof Error ? err.message : 'Ошибка загрузки ленты';
				if (!isNetworkFailure(message, this.network.isOnline())) {
					return { data: [], error: message };
				}
			}
		}
		const snapshot: JournalSnapshot | null = await this.journalStore.loadSnapshot(userId);
		if (snapshot === null) {
			const queuedOnly: JournalFeedEvent[] = sortEventsForFeed(await this.queuedEventsForUser(userId, null));
			if (queuedOnly.length > 0) {
				return { data: queuedOnly, error: null };
			}
			return { data: [], error: 'Нет сети' };
		}
		return { data: await this.mergeAllEvents(userId, snapshot.events), error: null };
	}

	private async mergeCarEvents(
		userId: string | null,
		carId: string,
		baseEvents: JournalFeedEvent[]
	): Promise<JournalFeedEvent[]> {
		if (userId === null) {
			return sortEventsForFeed(baseEvents);
		}
		const queuedEvents: JournalFeedEvent[] = await this.queuedEventsForUser(userId, carId);
		return mergeEventsWithQueue(baseEvents, queuedEvents);
	}

	private async mergeAllEvents(userId: string, baseEvents: JournalFeedEvent[]): Promise<JournalFeedEvent[]> {
		const queuedEvents: JournalFeedEvent[] = await this.queuedEventsForUser(userId, null);
		return mergeEventsWithQueue(baseEvents, queuedEvents);
	}

	private async queuedEventsForUser(userId: string, carId: string | null): Promise<JournalFeedEvent[]> {
		const queued: QueuedEventCreate[] = await this.journalStore.listQueue(userId);
		const filtered: QueuedEventCreate[] =
			carId === null ? queued : queued.filter((item: QueuedEventCreate) => item.carId === carId);
		const events: JournalFeedEvent[] = [];
		for (const item of filtered) {
			const imageUrl: string | null = await this.journalStore.getPhotoObjectUrl(item.id);
			events.push(queuedEventToCarEvent(item, imageUrl));
		}
		return events;
	}

	private async createEventInternal(
		dto: CreateEventDto,
		photoFile: File | null
	): Promise<{ data: CarEvent | null; error: string | null }> {
		const typeId: number | null = await this.resolveEventTypeId(dto.eventTypeName);
		if (typeId === null) {
			return { data: null, error: 'Неизвестный тип события' };
		}
		const userId: string | null = this.auth.userId;
		const localId: string = crypto.randomUUID();
		const metadata: Record<string, unknown> = { ...dto.metadata };

		if (!this.network.isOnline()) {
			return this.enqueueCreate(dto, typeId, localId, photoFile, userId);
		}

		if (photoFile !== null) {
			const uploadResult = await this.uploadEventPhoto(dto.carId, localId, photoFile);
			if (uploadResult.error !== null) {
				if (isNetworkFailure(uploadResult.error, this.network.isOnline())) {
					return this.enqueueCreate(dto, typeId, localId, photoFile, userId);
				}
				return { data: null, error: uploadResult.error };
			}
			if (uploadResult.url !== null) {
				metadata['imageUrl'] = uploadResult.url;
			}
		}

		const insertResult = await this.insertEventRow(localId, dto, typeId, metadata);
		if (insertResult.error !== null) {
			if (insertResult.code === '23505') {
				return this.resolveDuplicateInsert(localId, dto, typeId, metadata);
			}
			if (isNetworkFailure(insertResult.error, this.network.isOnline())) {
				return this.enqueueCreate(dto, typeId, localId, photoFile, userId);
			}
			return { data: null, error: insertResult.error };
		}
		return { data: insertResult.data, error: null };
	}

	private async enqueueCreate(
		dto: CreateEventDto,
		typeId: number,
		localId: string,
		photoFile: File | null,
		userId: string | null
	): Promise<{ data: CarEvent | null; error: string | null }> {
		if (userId === null) {
			return { data: null, error: 'Не авторизован' };
		}
		const snapshot: JournalSnapshot | null = await this.journalStore.loadSnapshot(userId);
		const car = snapshot?.cars.find((item) => item.id === dto.carId);
		const queued: QueuedEventCreate = {
			id: localId,
			userId,
			carId: dto.carId,
			eventTypeName: dto.eventTypeName,
			eventTypeId: typeId,
			date: dto.date ? new Date(dto.date) : new Date(),
			odometer: dto.odometer ?? null,
			notes: dto.notes ?? null,
			cost: dto.cost ?? null,
			metadata: { ...dto.metadata },
			photoFileName: photoFile?.name ?? null,
			photoMimeType: photoFile?.type ?? null,
			status: 'pending',
			createdAt: new Date(),
			carSummary: car ? { brand: car.brand, model: car.model, year: car.year } : undefined,
		};
		if (photoFile !== null) {
			await this.journalStore.putPhoto(localId, userId, photoFile);
		}
		await this.journalStore.putQueued(queued);
		const imageUrl: string | null = await this.journalStore.getPhotoObjectUrl(localId);
		return { data: queuedEventToCarEvent(queued, imageUrl), error: null };
	}

	private async updateEventInternal(
		id: string,
		dto: UpdateEventDto,
		photoFile: File | null
	): Promise<{ data: CarEvent | null; error: string | null }> {
		const queued: QueuedEventCreate | null = await this.journalStore.getQueued(id);
		if (queued !== null) {
			const updated: QueuedEventCreate = {
				...queued,
				eventTypeName: dto.eventTypeName,
				date: dto.date ? new Date(dto.date) : queued.date,
				odometer: dto.odometer ?? null,
				notes: dto.notes ?? null,
				cost: dto.cost ?? null,
				metadata: { ...dto.metadata },
				photoFileName: photoFile?.name ?? queued.photoFileName,
				photoMimeType: photoFile?.type ?? queued.photoMimeType,
				status: 'pending',
			};
			if (photoFile !== null) {
				await this.journalStore.putPhoto(id, queued.userId, photoFile);
			}
			await this.journalStore.putQueued(updated);
			const imageUrl: string | null = await this.journalStore.getPhotoObjectUrl(id);
			return { data: queuedEventToCarEvent(updated, imageUrl), error: null };
		}
		if (!this.network.isOnline()) {
			return { data: null, error: NEED_NETWORK_TO_MUTATE_EVENT };
		}
		const typeId: number | null = await this.resolveEventTypeId(dto.eventTypeName);
		if (typeId === null) {
			return { data: null, error: 'Неизвестный тип события' };
		}
		const metadata: Record<string, unknown> = this.toDbMetadata(dto.eventTypeName, dto.metadata);
		const row = {
			event_type_id: typeId,
			date: (dto.date ? new Date(dto.date) : new Date()).toISOString(),
			odometer: dto.odometer ?? null,
			notes: dto.notes ?? null,
			cost: dto.cost ?? null,
			metadata,
		};
		try {
			const { data, error } = await this.supabase
				.from('car_events')
				.update(row)
				.eq('id', id)
				.select('*, event_types(name)')
				.single();
			if (error) {
				if (isNetworkFailure(error.message, this.network.isOnline())) {
					return { data: null, error: NEED_NETWORK_TO_MUTATE_EVENT };
				}
				return { data: null, error: error.message };
			}
			const updatedRow = data as CarEventRow & { event_types: { name: string } };
			return {
				data: mapEventFromDb(updatedRow, (updatedRow.event_types?.name ?? dto.eventTypeName) as EventTypeName),
				error: null,
			};
		} catch (err) {
			const message: string = err instanceof Error ? err.message : NEED_NETWORK_TO_MUTATE_EVENT;
			if (isNetworkFailure(message, this.network.isOnline())) {
				return { data: null, error: NEED_NETWORK_TO_MUTATE_EVENT };
			}
			return { data: null, error: message };
		}
	}

	private async deleteEventInternal(id: string): Promise<{ error: string | null }> {
		const queued: QueuedEventCreate | null = await this.journalStore.getQueued(id);
		if (queued !== null) {
			await this.journalStore.removeQueued(id);
			return { error: null };
		}
		if (!this.network.isOnline()) {
			return { error: NEED_NETWORK_TO_MUTATE_EVENT };
		}
		try {
			const { error } = await this.supabase.from('car_events').delete().eq('id', id);
			if (error) {
				if (isNetworkFailure(error.message, this.network.isOnline())) {
					return { error: NEED_NETWORK_TO_MUTATE_EVENT };
				}
				return { error: error.message };
			}
			return { error: null };
		} catch (err) {
			const message: string = err instanceof Error ? err.message : NEED_NETWORK_TO_MUTATE_EVENT;
			if (isNetworkFailure(message, this.network.isOnline())) {
				return { error: NEED_NETWORK_TO_MUTATE_EVENT };
			}
			return { error: message };
		}
	}

	private async syncQueuedEventInternal(
		item: QueuedEventCreate
	): Promise<{ synced: boolean; conflict: boolean; error: string | null }> {
		if (item.status === 'conflict') {
			return { synced: false, conflict: true, error: null };
		}
		const metadata: Record<string, unknown> = { ...item.metadata };
		if (item.photoFileName !== null) {
			const blob: Blob | null = await this.journalStore.getPhoto(item.id);
			if (blob === null) {
				return { synced: false, conflict: false, error: 'Локальное фото не найдено' };
			}
			const file: File =
				blob instanceof File
					? blob
					: new File([blob], item.photoFileName, { type: item.photoMimeType ?? 'image/jpeg' });
			const uploadResult = await this.uploadEventPhoto(item.carId, item.id, file);
			if (uploadResult.error !== null || uploadResult.url === null) {
				return { synced: false, conflict: false, error: uploadResult.error ?? 'Ошибка загрузки фото' };
			}
			metadata['imageUrl'] = uploadResult.url;
		}

		const dto: CreateEventDto = {
			carId: item.carId,
			eventTypeName: item.eventTypeName,
			date: item.date,
			odometer: item.odometer,
			notes: item.notes,
			cost: item.cost,
			metadata,
		};
		const insertResult = await this.insertEventRow(item.id, dto, item.eventTypeId, metadata);
		if (insertResult.error === null) {
			await this.journalStore.removeQueued(item.id);
			return { synced: true, conflict: false, error: null };
		}
		if (insertResult.code === '23505') {
			const duplicate = await this.resolveDuplicateInsert(item.id, dto, item.eventTypeId, metadata);
			if (duplicate.error === EVENT_SYNC_CONFLICT_MESSAGE) {
				const conflicted: QueuedEventCreate = { ...item, status: 'conflict' };
				await this.journalStore.putQueued(conflicted);
				this.journalStore.conflictNotice.set(EVENT_SYNC_CONFLICT_MESSAGE);
				return { synced: false, conflict: true, error: EVENT_SYNC_CONFLICT_MESSAGE };
			}
			if (duplicate.error !== null) {
				return { synced: false, conflict: false, error: duplicate.error };
			}
			await this.journalStore.removeQueued(item.id);
			return { synced: true, conflict: false, error: null };
		}
		return { synced: false, conflict: false, error: insertResult.error };
	}

	private async resolveDuplicateInsert(
		localId: string,
		dto: CreateEventDto,
		typeId: number,
		metadata: Record<string, unknown>
	): Promise<{ data: CarEvent | null; error: string | null }> {
		try {
			const { data, error } = await this.supabase
				.from('car_events')
				.select('*, event_types(name)')
				.eq('id', localId)
				.single();
			if (error || data === null) {
				return { data: null, error: error?.message ?? EVENT_SYNC_CONFLICT_MESSAGE };
			}
			const row = data as CarEventRow & { event_types: { name: string } };
			const serverEvent: CarEvent = mapEventFromDb(
				row,
				(row.event_types?.name ?? dto.eventTypeName) as EventTypeName
			);
			const localEvent: CarEvent = queuedEventToCarEvent(
				{
					id: localId,
					userId: this.auth.userId ?? '',
					carId: dto.carId,
					eventTypeName: dto.eventTypeName,
					eventTypeId: typeId,
					date: dto.date ? new Date(dto.date) : new Date(),
					odometer: dto.odometer ?? null,
					notes: dto.notes ?? null,
					cost: dto.cost ?? null,
					metadata,
					photoFileName: null,
					photoMimeType: null,
					status: 'pending',
					createdAt: new Date(),
				},
				typeof metadata['imageUrl'] === 'string' ? (metadata['imageUrl'] as string) : null
			);
			if (eventsMatchForSync(serverEvent, localEvent)) {
				return { data: serverEvent, error: null };
			}
			return { data: serverEvent, error: EVENT_SYNC_CONFLICT_MESSAGE };
		} catch (err) {
			const message: string = err instanceof Error ? err.message : EVENT_SYNC_CONFLICT_MESSAGE;
			return { data: null, error: message };
		}
	}

	private async insertEventRow(
		id: string,
		dto: CreateEventDto,
		typeId: number,
		metadata: Record<string, unknown>
	): Promise<{ data: CarEvent | null; error: string | null; code?: string }> {
		const dbMetadata: Record<string, unknown> = this.toDbMetadata(dto.eventTypeName, metadata);
		const row = {
			id,
			car_id: dto.carId,
			event_type_id: typeId,
			date: (dto.date ? new Date(dto.date) : new Date()).toISOString(),
			odometer: dto.odometer ?? null,
			notes: dto.notes ?? null,
			cost: dto.cost ?? null,
			metadata: dbMetadata,
		};
		try {
			const { data, error } = await this.supabase
				.from('car_events')
				.insert(row)
				.select('*, event_types(name)')
				.single();
			if (error) {
				const queryError: QueryError = error as QueryError;
				return { data: null, error: queryError.message, code: queryError.code };
			}
			const inserted = data as CarEventRow & { event_types: { name: string } };
			return {
				data: mapEventFromDb(inserted, (inserted.event_types?.name ?? dto.eventTypeName) as EventTypeName),
				error: null,
			};
		} catch (err) {
			const message: string = err instanceof Error ? err.message : 'Ошибка сохранения';
			return { data: null, error: message };
		}
	}

	private async uploadEventPhoto(
		carId: string,
		eventId: string,
		file: File
	): Promise<{ url: string | null; error: string | null }> {
		const fileExtension: string = file.name.split('.').pop() ?? 'jpg';
		const storagePath: string = `${carId}/${eventId}.${fileExtension}`;
		return new Promise((resolve) => {
			this.storage.upload(BUCKET_EVENTS, storagePath, file).subscribe({
				next: (result) => resolve(result),
				error: (err: Error) => resolve({ url: null, error: err.message }),
			});
		});
	}

	private async resolveEventTypeId(name: EventTypeName): Promise<number | null> {
		const { data } = await this.loadEventTypes();
		return data.find((eventType) => eventType.name === name)?.id ?? null;
	}

	private syncCarEventsRealtimeChannel(userId: string | null): void {
		if (userId === this.carEventsRealtimeUserId && this.carEventsRealtimeChannel !== null) {
			return;
		}
		this.teardownCarEventsRealtimeChannel();
		if (!userId) return;
		this.carEventsRealtimeUserId = userId;
		this.carEventsRealtimeChannel = this.supabase
			.channel(`car_events:${userId}`)
			.on('postgres_changes', { event: '*', schema: 'public', table: 'car_events' }, () => {
				this.carEventsRefreshSubject.next();
			})
			.subscribe();
	}

	private teardownCarEventsRealtimeChannel(): void {
		if (this.carEventsRealtimeChannel !== null) {
			void this.supabase.removeChannel(this.carEventsRealtimeChannel);
		}
		this.carEventsRealtimeChannel = null;
		this.carEventsRealtimeUserId = null;
	}

	private toDbMetadata(eventTypeName: EventTypeName, meta: Record<string, unknown>): Record<string, unknown> {
		const db: Record<string, unknown> = {};
		switch (eventTypeName) {
			case 'refuel':
				if (meta['liters'] !== undefined) db['liters'] = meta['liters'];
				if (meta['pricePerLiter'] !== undefined) db['price_per_liter'] = meta['pricePerLiter'];
				if (typeof meta['fullTank'] === 'boolean') db['full_tank'] = meta['fullTank'];
				if (typeof meta['missedFillUp'] === 'boolean') db['missed_fill_up'] = meta['missedFillUp'];
				break;
			case 'photo':
				if (meta['imageUrl'] !== undefined) db['image_url'] = meta['imageUrl'];
				break;
			case 'wash':
				if (meta['washType'] !== undefined) db['wash_type'] = meta['washType'];
				if (meta['imageUrl'] !== undefined) db['image_url'] = meta['imageUrl'];
				break;
			case 'service':
				if (meta['serviceType'] !== undefined) db['service_type'] = meta['serviceType'];
				if (meta['partsCost'] !== undefined) db['parts_cost'] = meta['partsCost'];
				if (meta['imageUrl'] !== undefined) db['image_url'] = meta['imageUrl'];
				break;
			case 'expense':
				if (meta['category'] !== undefined) db['category'] = meta['category'];
				break;
		}
		return db;
	}
}
