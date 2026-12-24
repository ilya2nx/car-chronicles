import { Injectable, inject } from '@angular/core';
import { BehaviorSubject, from, Observable, of } from 'rxjs';
import { map, catchError, tap, switchMap } from 'rxjs/operators';
import type { User, Session, AuthChangeEvent } from '@supabase/supabase-js';
import { SUPABASE_CLIENT } from '../core/supabase';
import { UserProfile, AuthState } from '../models/user.model';

@Injectable({ providedIn: 'root' })
export class AuthService {
	private readonly supabase = inject(SUPABASE_CLIENT);

	private readonly state$ = new BehaviorSubject<AuthState>({
		user: null,
		isLoading: true,
		error: null,
	});

	readonly authState$ = this.state$.asObservable();

	constructor() {
		this.supabase.auth.onAuthStateChange((event: AuthChangeEvent, session: Session | null) => {
			this.handleSessionChange(session);
		});
		this.restoreSession();
	}

	private mapUser(user: User | null): UserProfile | null {
		if (!user) return null;
		const meta = user.user_metadata ?? {};
		return {
			id: user.id,
			email: user.email ?? '',
			fullName: meta['full_name'] ?? meta['fullName'] ?? null,
			avatarUrl: meta['avatar_url'] ?? meta['avatarUrl'] ?? null,
			createdAt: new Date(user.created_at),
		};
	}

	private handleSessionChange(session: Session | null): void {
		const user = session?.user ?? null;
		this.state$.next({
			user: this.mapUser(user),
			isLoading: false,
			error: null,
		});
	}

	private restoreSession(): void {
		this.supabase.auth.getSession().then(({ data: { session } }) => {
			this.handleSessionChange(session);
		});
	}

	/**
	 * Регистрация по email и паролю.
	 */
	public signUp(email: string, password: string, fullName?: string): Observable<{ error: string | null }> {
		this.setStateLoading();
		return from(
			this.supabase.auth.signUp({
				email,
				password,
				options: { data: { full_name: fullName } },
			})
		).pipe(
			map(({ data, error }) => {
				if (error) {
					this.state$.next({
						...this.state$.value,
						isLoading: false,
						error: error.message,
					});
					return { error: error.message };
				}
				this.handleSessionChange(data.session);
				return { error: null };
			}),
			catchError((err) => {
				this.setStateError(err.message);
				return of({ error: err.message });
			})
		);
	}

	/**
	 * Вход по email и паролю.
	 */
	public signIn(email: string, password: string): Observable<{ error: string | null }> {
		this.setStateLoading();
		return from(this.supabase.auth.signInWithPassword({ email, password })).pipe(
			map(({ data, error }) => {
				if (error) {
					this.state$.next({
						...this.state$.value,
						isLoading: false,
						error: error.message,
					});
					return { error: error.message };
				}
				this.handleSessionChange(data.session);
				return { error: null };
			}),
			catchError((err) => {
				this.setStateError(err.message);
				return of({ error: err.message });
			})
		);
	}

	/**
	 * Удаляет аккаунт текущего пользователя через Edge Function и завершает сессию.
	 */
	public deleteAccount(): Observable<{ error: string | null }> {
		return from(this.supabase.functions.invoke('delete-account', { method: 'POST' })).pipe(
			switchMap(({ data, error }) => {
				if (error) {
					return of({ error: error.message });
				}
				const payload: { error?: string } | null = data as { error?: string } | null;
				if (payload?.error) {
					return of({ error: payload.error });
				}
				return this.signOut();
			}),
			catchError((err: Error) => of({ error: err.message }))
		);
	}

	/**
	 * Выход из аккаунта.
	 */
	public signOut(): Observable<{ error: string | null }> {
		return from(this.supabase.auth.signOut()).pipe(
			tap(() => this.handleSessionChange(null)),
			map(({ error }) => ({ error: error?.message ?? null })),
			catchError((err) => of({ error: err.message }))
		);
	}

	/**
	 * Обновление профиля пользователя (имя, аватар).
	 * Передайте avatarUrl: null или '' чтобы удалить аватар.
	 */
	public updateProfile(updates: {
		fullName?: string | null;
		avatarUrl?: string | null;
	}): Observable<{ error: string | null }> {
		const user = this.state$.value.user;
		if (!user) return of({ error: 'Не авторизован' });

		const avatarUrl =
			updates.avatarUrl === '' || updates.avatarUrl === null
				? null
				: updates.avatarUrl !== undefined
					? updates.avatarUrl
					: user.avatarUrl;

		return from(
			this.supabase.auth.updateUser({
				data: {
					full_name: updates.fullName !== undefined ? updates.fullName : user.fullName,
					avatar_url: avatarUrl,
				},
			})
		).pipe(
			map(({ data, error }) => {
				if (!error && data.user) {
					this.state$.next({
						...this.state$.value,
						user: this.mapUser(data.user),
					});
				}
				return { error: error?.message ?? null };
			}),
			catchError((err) => of({ error: err.message }))
		);
	}

	/**
	 * Текущий идентификатор пользователя или null.
	 */
	public get userId(): string | null {
		return this.state$.value.user?.id ?? null;
	}

	/**
	 * Проверка: авторизован ли пользователь.
	 */
	public get isAuthenticated(): boolean {
		return this.state$.value.user !== null;
	}

	private setStateLoading(): void {
		this.state$.next({ ...this.state$.value, isLoading: true, error: null });
	}

	private setStateError(message: string): void {
		this.state$.next({
			...this.state$.value,
			isLoading: false,
			error: message,
		});
	}
}
