import { Injectable, inject } from '@angular/core';
import { Observable, Subject, from, of } from 'rxjs';
import { map, catchError, switchMap, filter, take } from 'rxjs/operators';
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
import { AuthService } from './auth.service';
import type { AuthState } from '../models/user.model';
import { StorageService, BUCKET_EVENTS } from './storage.service';
import { getEventImageStoragePath } from './event-storage.util';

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

	private readonly carEventsRefreshSubject = new Subject<void>();
	private carEventsRealtimeChannel: RealtimeChannel | null = null;
	private carEventsRealtimeUserId: string | null = null;

	public constructor() {
		this.auth.authState$.pipe(map((state) => state.user?.id ?? null)).subscribe((userId: string | null) => {
			this.syncCarEventsRealtimeChannel(userId);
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
		return from(this.supabase.from('event_types').select('*').order('id')).pipe(
			map(({ data, error }) => ({
				data: (data ?? []).map((row: { id: number; name: string; icon: string; created_at: string }) => ({
					id: row.id,
					name: row.name as EventTypeName,
					icon: row.icon,
					createdAt: new Date(row.created_at),
				})),
				error: error?.message ?? null,
			})),
			catchError((err) => of({ data: [], error: err.message }))
		);
	}

	/**
	 * События по car_id, новые сверху.
	 */
	public getEventsByCarId(carId: string): Observable<{ data: CarEvent[]; error: string | null }> {
		return from(
			this.supabase
				.from('car_events')
				.select('*, event_types(name)')
				.eq('car_id', carId)
				.order('date', { ascending: false })
		).pipe(
			map(({ data, error }) => {
				if (error) return { data: [], error: error.message };
				const rows = (data ?? []) as (CarEventRow & { event_types: { name: string } })[];
				const events: CarEvent[] = rows.map((row) =>
					mapEventFromDb(row, (row.event_types?.name ?? 'refuel') as EventTypeName)
				);
				return { data: events, error: null };
			}),
			catchError((err) => of({ data: [], error: err.message }))
		);
	}

	/**
	 * Все события текущего пользователя (для ленты) по всем машинам.
	 * В каждом событии опционально есть carSummary для подписи в ленте.
	 */
	public getAllEventsForUser(): Observable<{
		data: (CarEvent & { carSummary?: { brand: string; model: string; year?: number | null } })[];
		error: string | null;
	}> {
		/** Один запрос на вызов: иначе switchMap/switchMap с Realtime бесконечно отменяет in-flight запрос. */
		return this.auth.authState$.pipe(
			filter((authState: AuthState) => !authState.isLoading),
			take(1),
			switchMap((authState: AuthState) => {
				const userId: string | null = authState.user?.id ?? null;
				if (!userId) return of({ data: [], error: null });
				return from(
					this.supabase
						.from('car_events')
						.select('*, event_types(name), cars!inner(user_id, brand, model, year)')
						.eq('cars.user_id', userId)
						.order('date', { ascending: false })
				).pipe(
					map(({ data, error }) => {
						if (error) return { data: [], error: error.message };
						const rows = (data ?? []) as (CarEventRow & {
							event_types: { name: string };
							cars: { brand: string; model: string; year: number | null };
						})[];
						const events = rows.map((row) => {
							const event = mapEventFromDb(row, (row.event_types?.name ?? 'refuel') as EventTypeName);
							const car = row.cars;
							return {
								...event,
								carSummary: car ? { brand: car.brand, model: car.model, year: car.year } : undefined,
							};
						});
						return { data: events, error: null };
					}),
					catchError((err) => of({ data: [], error: err.message }))
				);
			})
		);
	}

	/**
	 * Добавление события. event_type_id определяется по eventTypeName.
	 */
	public createEvent(dto: CreateEventDto): Observable<{ data: CarEvent | null; error: string | null }> {
		return this.getEventTypeId(dto.eventTypeName).pipe(
			switchMap((typeId) => {
				if (typeId === null) return of({ data: null, error: 'Неизвестный тип события' });
				const metadata = this.toDbMetadata(dto.eventTypeName, dto.metadata);
				const row = {
					car_id: dto.carId,
					event_type_id: typeId,
					date: (dto.date ? new Date(dto.date) : new Date()).toISOString(),
					odometer: dto.odometer ?? null,
					notes: dto.notes ?? null,
					cost: dto.cost ?? null,
					metadata,
				};
				return from(this.supabase.from('car_events').insert(row).select('*, event_types(name)').single()).pipe(
					map(({ data, error }) => {
						if (error) return { data: null, error: error.message };
						const row = data as CarEventRow & { event_types: { name: string } };
						return {
							data: mapEventFromDb(row, (row.event_types?.name ?? dto.eventTypeName) as EventTypeName),
							error: null,
						};
					}),
					catchError((err) => of({ data: null, error: err.message }))
				);
			})
		);
	}

	/**
	 * Удаление события.
	 */
	public deleteEvent(id: string): Observable<{ error: string | null }> {
		return from(this.supabase.from('car_events').delete().eq('id', id)).pipe(
			map(({ error }) => ({ error: error?.message ?? null })),
			catchError((err) => of({ error: err.message }))
		);
	}

	/**
	 * Удаление события и файла в Storage для фото / мойки с изображением.
	 */
	public deleteEventWithStorageCleanup(event: CarEvent): Observable<{ error: string | null }> {
		const path: string | null = getEventImageStoragePath(event);
		const afterStorage$: Observable<{ error: string | null }> = path
			? this.storage.remove(BUCKET_EVENTS, path)
			: of({ error: null as string | null });
		return afterStorage$.pipe(switchMap(() => this.deleteEvent(event.id)));
	}

	/**
	 * Обновление события (PUT-эквивалент через Supabase client).
	 */
	public updateEvent(id: string, dto: UpdateEventDto): Observable<{ data: CarEvent | null; error: string | null }> {
		return this.getEventTypeId(dto.eventTypeName).pipe(
			switchMap((typeId) => {
				if (typeId === null) return of({ data: null, error: 'Неизвестный тип события' });
				const metadata: Record<string, unknown> = this.toDbMetadata(dto.eventTypeName, dto.metadata);
				const row = {
					event_type_id: typeId,
					date: (dto.date ? new Date(dto.date) : new Date()).toISOString(),
					odometer: dto.odometer ?? null,
					notes: dto.notes ?? null,
					cost: dto.cost ?? null,
					metadata,
				};
				return from(
					this.supabase.from('car_events').update(row).eq('id', id).select('*, event_types(name)').single()
				).pipe(
					map(({ data, error }) => {
						if (error) return { data: null, error: error.message };
						const updatedRow = data as CarEventRow & { event_types: { name: string } };
						return {
							data: mapEventFromDb(
								updatedRow,
								(updatedRow.event_types?.name ?? dto.eventTypeName) as EventTypeName
							),
							error: null,
						};
					}),
					catchError((err) => of({ data: null, error: err.message }))
				);
			})
		);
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

	private getEventTypeId(name: EventTypeName): Observable<number | null> {
		return this.getEventTypes().pipe(
			map(({ data }) => data.find((eventType) => eventType.name === name)?.id ?? null)
		);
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
