import { Injectable, inject } from '@angular/core';
import { Observable, from, of } from 'rxjs';
import { catchError, filter, map, switchMap, take } from 'rxjs/operators';
import { SUPABASE_CLIENT } from '../core/supabase';
import type {
	CarReminder,
	CompleteReminderDto,
	CreateReminderDto,
	ReminderKind,
	UpdateReminderDto,
} from '../models/reminder.model';
import type { AuthState } from '../models/user.model';
import { buildCompletedReminderState, reminderNeedsOdometerToComplete } from '../utils/reminder.util';
import { AuthService } from './auth.service';
import { JournalStoreService } from './journal-store.service';
import { NetworkStatusService } from './network-status.service';
import type { JournalSnapshot } from '../models/journal-store.model';
import { isNetworkFailure } from '../utils/network-error.util';

interface CarReminderRow {
	id: string;
	car_id: string;
	title: string;
	kind: string;
	due_date: string | null;
	due_odometer: number | null;
	repeat_months: number | null;
	repeat_km: number | null;
	last_completed_at: string | null;
	last_completed_odometer: number | null;
	is_active: boolean;
	created_at: string;
	updated_at: string;
}

function parseDbTimestamp(value: string): Date {
	const normalized: string = value.includes('T') ? value : value.replace(' ', 'T');
	const hasZone: boolean = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(normalized);
	return new Date(hasZone ? normalized : `${normalized}Z`);
}

function mapReminderKind(kind: string): ReminderKind {
	return kind === 'document' ? 'document' : 'work';
}

export function mapReminderFromDb(row: CarReminderRow): CarReminder {
	return {
		id: row.id,
		carId: row.car_id,
		title: row.title,
		kind: mapReminderKind(row.kind),
		dueDate: row.due_date,
		dueOdometer: row.due_odometer,
		repeatMonths: row.repeat_months,
		repeatKm: row.repeat_km,
		lastCompletedAt: row.last_completed_at ? parseDbTimestamp(row.last_completed_at) : null,
		lastCompletedOdometer: row.last_completed_odometer,
		isActive: row.is_active,
		createdAt: parseDbTimestamp(row.created_at),
		updatedAt: parseDbTimestamp(row.updated_at),
	};
}

function toDbReminder(dto: CreateReminderDto | UpdateReminderDto): Record<string, unknown> {
	const row: Record<string, unknown> = {};
	if ('carId' in dto && dto.carId !== undefined) row['car_id'] = dto.carId;
	if (dto.title !== undefined) row['title'] = dto.title.trim();
	if (dto.kind !== undefined) row['kind'] = dto.kind;
	if (dto.dueDate !== undefined) row['due_date'] = dto.dueDate;
	if (dto.dueOdometer !== undefined) row['due_odometer'] = dto.dueOdometer;
	if (dto.repeatMonths !== undefined) row['repeat_months'] = dto.repeatMonths;
	if (dto.repeatKm !== undefined) row['repeat_km'] = dto.repeatKm;
	return row;
}

@Injectable({ providedIn: 'root' })
export class ReminderService {
	private readonly supabase = inject(SUPABASE_CLIENT);
	private readonly auth = inject(AuthService);
	private readonly journalStore = inject(JournalStoreService);
	private readonly network = inject(NetworkStatusService);

	/** Активные сроки одного автомобиля. */
	public getActiveRemindersByCarId(carId: string): Observable<{ data: CarReminder[]; error: string | null }> {
		return from(this.loadRemindersByCarId(carId));
	}

	/** Активные сроки всех автомобилей текущего пользователя. */
	public getActiveRemindersForUser(): Observable<{ data: CarReminder[]; error: string | null }> {
		return this.auth.authState$.pipe(
			filter((authState: AuthState) => !authState.isLoading),
			take(1),
			switchMap((authState: AuthState) => {
				const userId: string | null = authState.user?.id ?? null;
				if (userId === null) {
					return of({ data: [], error: null });
				}
				return from(this.loadRemindersForUser(userId));
			})
		);
	}

	public createReminder(dto: CreateReminderDto): Observable<{ data: CarReminder | null; error: string | null }> {
		const row: Record<string, unknown> = {
			...toDbReminder(dto),
			is_active: true,
		};
		return from(this.supabase.from('car_reminders').insert(row).select('*').single()).pipe(
			map(({ data, error }) => ({
				data: data ? mapReminderFromDb(data as CarReminderRow) : null,
				error: error?.message ?? null,
			})),
			catchError((err: Error) => of({ data: null, error: err.message }))
		);
	}

	public updateReminder(
		id: string,
		dto: UpdateReminderDto
	): Observable<{ data: CarReminder | null; error: string | null }> {
		const row: Record<string, unknown> = {
			...toDbReminder(dto),
			updated_at: new Date().toISOString(),
		};
		return from(this.supabase.from('car_reminders').update(row).eq('id', id).select('*').single()).pipe(
			map(({ data, error }) => ({
				data: data ? mapReminderFromDb(data as CarReminderRow) : null,
				error: error?.message ?? null,
			})),
			catchError((err: Error) => of({ data: null, error: err.message }))
		);
	}

	public deleteReminder(id: string): Observable<{ error: string | null }> {
		return from(this.supabase.from('car_reminders').delete().eq('id', id)).pipe(
			map(({ error }) => ({ error: error?.message ?? null })),
			catchError((err: Error) => of({ error: err.message }))
		);
	}

	/** Отмечает срок выполненным: сдвигает повтор или снимает разовый срок. */
	public completeReminder(
		reminder: CarReminder,
		completion: CompleteReminderDto
	): Observable<{ data: CarReminder | null; error: string | null }> {
		if (reminderNeedsOdometerToComplete(reminder) && completion.completedOdometerKm === null) {
			return of({ data: null, error: 'Укажите текущий пробег' });
		}
		const completedState = buildCompletedReminderState(reminder, completion);
		return from(
			this.supabase
				.from('car_reminders')
				.update({
					due_date: completedState.dueDate,
					due_odometer: completedState.dueOdometer,
					is_active: completedState.isActive,
					last_completed_at: completedState.lastCompletedAt.toISOString(),
					last_completed_odometer: completedState.lastCompletedOdometer,
					updated_at: new Date().toISOString(),
				})
				.eq('id', reminder.id)
				.select('*')
				.single()
		).pipe(
			map(({ data, error }) => ({
				data: data ? mapReminderFromDb(data as CarReminderRow) : null,
				error: error?.message ?? null,
			})),
			catchError((err: Error) => of({ data: null, error: err.message }))
		);
	}

	private async loadRemindersByCarId(carId: string): Promise<{ data: CarReminder[]; error: string | null }> {
		const userId: string | null = this.auth.userId;
		if (this.network.isOnline()) {
			try {
				const { data, error } = await this.supabase
					.from('car_reminders')
					.select('*')
					.eq('car_id', carId)
					.eq('is_active', true);
				if (!error) {
					const reminders: CarReminder[] = ((data ?? []) as CarReminderRow[]).map((row: CarReminderRow) =>
						mapReminderFromDb(row)
					);
					if (userId !== null) {
						const snapshot: JournalSnapshot | null = await this.journalStore.loadSnapshot(userId);
						const other: CarReminder[] = (snapshot?.reminders ?? []).filter(
							(reminder: CarReminder) => reminder.carId !== carId
						);
						await this.journalStore.saveReminders(userId, [...reminders, ...other]);
					}
					return { data: reminders, error: null };
				}
				if (!isNetworkFailure(error.message, this.network.isOnline())) {
					return { data: [], error: error.message };
				}
			} catch (err) {
				const message: string = err instanceof Error ? err.message : 'Ошибка загрузки сроков';
				if (!isNetworkFailure(message, this.network.isOnline())) {
					return { data: [], error: message };
				}
			}
		}
		return this.cachedReminders(userId, carId);
	}

	private async loadRemindersForUser(userId: string): Promise<{ data: CarReminder[]; error: string | null }> {
		if (this.network.isOnline()) {
			try {
				const { data, error } = await this.supabase
					.from('car_reminders')
					.select('*, cars!inner(user_id)')
					.eq('cars.user_id', userId)
					.eq('is_active', true);
				if (!error) {
					const reminders: CarReminder[] = ((data ?? []) as CarReminderRow[]).map((row: CarReminderRow) =>
						mapReminderFromDb(row)
					);
					await this.journalStore.saveReminders(userId, reminders);
					return { data: reminders, error: null };
				}
				if (!isNetworkFailure(error.message, this.network.isOnline())) {
					return { data: [], error: error.message };
				}
			} catch (err) {
				const message: string = err instanceof Error ? err.message : 'Ошибка загрузки сроков';
				if (!isNetworkFailure(message, this.network.isOnline())) {
					return { data: [], error: message };
				}
			}
		}
		return this.cachedReminders(userId, null);
	}

	private async cachedReminders(
		userId: string | null,
		carId: string | null
	): Promise<{ data: CarReminder[]; error: string | null }> {
		if (userId === null) {
			return { data: [], error: 'Нет сети' };
		}
		const snapshot: JournalSnapshot | null = await this.journalStore.loadSnapshot(userId);
		if (snapshot === null) {
			return { data: [], error: 'Нет сети' };
		}
		const reminders: CarReminder[] =
			carId === null
				? snapshot.reminders
				: snapshot.reminders.filter((reminder: CarReminder) => reminder.carId === carId);
		return { data: reminders, error: null };
	}
}
