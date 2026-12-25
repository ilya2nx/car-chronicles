import { Injectable, inject } from '@angular/core';
import { Observable, from, of } from 'rxjs';
import { map, catchError, switchMap } from 'rxjs/operators';
import { SUPABASE_CLIENT } from '../core/supabase';
import { Car, CreateCarDto, UpdateCarDto } from '../models/car.model';
import type { JournalSnapshot } from '../models/journal-store.model';
import { isNetworkFailure } from '../utils/network-error.util';
import { AuthService } from './auth.service';
import { JournalStoreService } from './journal-store.service';
import { NetworkStatusService } from './network-status.service';

interface CarRow {
	id: string;
	user_id: string;
	brand: string;
	model: string;
	year: number | null;
	vin: string | null;
	image_url: string | null;
	initial_mileage: number | null;
	created_at: string;
	updated_at: string;
}

function mapCarFromDb(row: CarRow): Car {
	return {
		id: row.id,
		userId: row.user_id,
		brand: row.brand,
		model: row.model,
		year: row.year ?? undefined,
		vin: row.vin ?? undefined,
		imageUrl: row.image_url ?? undefined,
		initialMileage: row.initial_mileage ?? undefined,
		createdAt: new Date(row.created_at),
		updatedAt: new Date(row.updated_at),
	};
}

function toDbCar(dto: CreateCarDto | UpdateCarDto): Record<string, unknown> {
	const out: Record<string, unknown> = {};
	if ('brand' in dto && dto['brand'] !== undefined) out['brand'] = dto['brand'];
	if ('model' in dto && dto['model'] !== undefined) out['model'] = dto['model'];
	if (dto['year'] !== undefined) out['year'] = dto['year'];
	if (dto['vin'] !== undefined) out['vin'] = dto['vin'];
	if (dto['imageUrl'] !== undefined) out['image_url'] = dto['imageUrl'];
	if (dto['initialMileage'] !== undefined) out['initial_mileage'] = dto['initialMileage'];
	return out;
}

@Injectable({ providedIn: 'root' })
export class CarService {
	private readonly supabase = inject(SUPABASE_CLIENT);
	private readonly auth = inject(AuthService);
	private readonly journalStore = inject(JournalStoreService);
	private readonly network = inject(NetworkStatusService);

	/**
	 * Список автомобилей текущего пользователя.
	 */
	public getCars(): Observable<{ data: Car[]; error: string | null }> {
		return this.auth.authState$.pipe(
			map((authState) => authState.user?.id ?? null),
			switchMap((userId) => {
				if (!userId) return of({ data: [], error: null });
				return from(this.loadCars(userId));
			})
		);
	}

	/**
	 * Один автомобиль по id (с проверкой владельца через RLS).
	 */
	public getCarById(id: string): Observable<{ data: Car | null; error: string | null }> {
		return from(this.loadCarById(id));
	}

	/**
	 * Создание автомобиля. user_id подставляется из текущей сессии.
	 */
	public createCar(dto: CreateCarDto): Observable<{ data: Car | null; error: string | null }> {
		return from(this.supabase.auth.getSession()).pipe(
			switchMap(({ data: { session } }) => {
				const userId = session?.user?.id ?? this.auth.userId;
				if (!userId) return of({ data: null, error: 'Не авторизован' });

				const row = {
					...toDbCar(dto),
					user_id: userId,
				};

				return from(this.supabase.from('cars').insert(row).select('*').single()).pipe(
					map(({ data, error }) => ({
						data: data ? mapCarFromDb(data as CarRow) : null,
						error: error?.message ?? null,
					})),
					catchError((err) => of({ data: null, error: err.message }))
				);
			}),
			catchError((err) => of({ data: null, error: err.message }))
		);
	}

	/**
	 * Обновление автомобиля.
	 */
	public updateCar(id: string, dto: UpdateCarDto): Observable<{ data: Car | null; error: string | null }> {
		const body = toDbCar(dto);
		if (Object.keys(body).length === 0) {
			return this.getCarById(id);
		}
		return from(
			this.supabase
				.from('cars')
				.update({ ...body, updated_at: new Date().toISOString() })
				.eq('id', id)
				.select('*')
				.single()
		).pipe(
			map(({ data, error }) => ({
				data: data ? mapCarFromDb(data as CarRow) : null,
				error: error?.message ?? null,
			})),
			catchError((err) => of({ data: null, error: err.message }))
		);
	}

	/**
	 * Удаление автомобиля.
	 */
	public deleteCar(id: string): Observable<{ error: string | null }> {
		return from(this.supabase.from('cars').delete().eq('id', id)).pipe(
			map(({ error }) => ({ error: error?.message ?? null })),
			catchError((err) => of({ error: err.message }))
		);
	}

	private async loadCars(userId: string): Promise<{ data: Car[]; error: string | null }> {
		if (this.network.isOnline()) {
			try {
				const { data, error } = await this.supabase
					.from('cars')
					.select('*')
					.eq('user_id', userId)
					.order('created_at', { ascending: false });
				if (!error) {
					const cars: Car[] = (data ?? []).map((row) => mapCarFromDb(row as CarRow));
					await this.journalStore.saveCars(userId, cars);
					return { data: cars, error: null };
				}
				if (!isNetworkFailure(error.message, this.network.isOnline())) {
					return { data: [], error: error.message };
				}
			} catch (err) {
				const message: string = err instanceof Error ? err.message : 'Ошибка загрузки авто';
				if (!isNetworkFailure(message, this.network.isOnline())) {
					return { data: [], error: message };
				}
			}
		}
		const snapshot: JournalSnapshot | null = await this.journalStore.loadSnapshot(userId);
		if (snapshot !== null) {
			return { data: snapshot.cars, error: null };
		}
		return { data: [], error: 'Нет сети' };
	}

	private async loadCarById(id: string): Promise<{ data: Car | null; error: string | null }> {
		const userId: string | null = this.auth.userId;
		if (this.network.isOnline()) {
			try {
				const { data, error } = await this.supabase.from('cars').select('*').eq('id', id).single();
				if (!error && data) {
					const car: Car = mapCarFromDb(data as CarRow);
					if (userId !== null) {
						const snapshot: JournalSnapshot | null = await this.journalStore.loadSnapshot(userId);
						const cars: Car[] = snapshot?.cars ?? [];
						const nextCars: Car[] = [...cars.filter((item: Car) => item.id !== car.id), car];
						await this.journalStore.saveCars(userId, nextCars);
					}
					return { data: car, error: null };
				}
				if (error && !isNetworkFailure(error.message, this.network.isOnline())) {
					return { data: null, error: error.message };
				}
			} catch (err) {
				const message: string = err instanceof Error ? err.message : 'Ошибка загрузки авто';
				if (!isNetworkFailure(message, this.network.isOnline())) {
					return { data: null, error: message };
				}
			}
		}
		if (userId === null) {
			return { data: null, error: 'Нет сети' };
		}
		const snapshot: JournalSnapshot | null = await this.journalStore.loadSnapshot(userId);
		const cached: Car | undefined = snapshot?.cars.find((car: Car) => car.id === id);
		if (cached !== undefined) {
			return { data: cached, error: null };
		}
		return { data: null, error: snapshot === null ? 'Нет сети' : null };
	}
}
