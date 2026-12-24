import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { SUPABASE_CLIENT } from '../core/supabase';
import { AuthService } from './auth.service';

describe('AuthService', () => {
	let service: AuthService;
	let signInSpy: jasmine.Spy;
	let signUpSpy: jasmine.Spy;
	let signOutSpy: jasmine.Spy;
	let updateUserSpy: jasmine.Spy;
	let invokeSpy: jasmine.Spy;

	const sessionUser = {
		id: 'user-1',
		email: 'driver@example.com',
		created_at: '2026-01-01T00:00:00.000Z',
		user_metadata: { full_name: 'Иван', avatar_url: null },
	};

	beforeEach(async () => {
		signInSpy = jasmine.createSpy('signInWithPassword').and.resolveTo({
			data: { session: { user: sessionUser } },
			error: null,
		});
		signUpSpy = jasmine.createSpy('signUp').and.resolveTo({
			data: { session: { user: sessionUser } },
			error: null,
		});
		signOutSpy = jasmine.createSpy('signOut').and.resolveTo({ error: null });
		updateUserSpy = jasmine.createSpy('updateUser').and.resolveTo({
			data: { user: { ...sessionUser, user_metadata: { full_name: 'Пётр', avatar_url: null } } },
			error: null,
		});
		invokeSpy = jasmine.createSpy('invoke').and.resolveTo({ data: { ok: true }, error: null });

		TestBed.configureTestingModule({
			providers: [
				AuthService,
				{
					provide: SUPABASE_CLIENT,
					useValue: {
						auth: {
							onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => undefined } } }),
							getSession: () => Promise.resolve({ data: { session: null } }),
							signInWithPassword: signInSpy,
							signUp: signUpSpy,
							signOut: signOutSpy,
							updateUser: updateUserSpy,
						},
						functions: {
							invoke: invokeSpy,
						},
					},
				},
			],
		});

		service = TestBed.inject(AuthService);
		await Promise.resolve();
	});

	it('starts unauthenticated after session restore', () => {
		expect(service.isAuthenticated).toBeFalse();
		expect(service.userId).toBeNull();
	});

	it('signs in and maps the user profile', async () => {
		const result = await firstValueFrom(service.signIn('driver@example.com', 'secret1'));

		expect(result.error).toBeNull();
		expect(service.isAuthenticated).toBeTrue();
		expect(service.userId).toBe('user-1');
	});

	it('returns sign-in error message', async () => {
		signInSpy.and.resolveTo({ data: { session: null }, error: { message: 'Invalid login' } });

		const result = await firstValueFrom(service.signIn('driver@example.com', 'wrong'));

		expect(result.error).toBe('Invalid login');
		expect(service.isAuthenticated).toBeFalse();
	});

	it('signs up with optional full name', async () => {
		const result = await firstValueFrom(service.signUp('driver@example.com', 'secret1', 'Иван'));

		expect(result.error).toBeNull();
		expect(signUpSpy).toHaveBeenCalled();
		expect(service.isAuthenticated).toBeTrue();
	});

	it('signs out and clears the user', async () => {
		await firstValueFrom(service.signIn('driver@example.com', 'secret1'));
		const result = await firstValueFrom(service.signOut());

		expect(result.error).toBeNull();
		expect(service.isAuthenticated).toBeFalse();
	});

	it('rejects profile update when the user is not authenticated', async () => {
		const result = await firstValueFrom(service.updateProfile({ fullName: 'Пётр' }));

		expect(result.error).toBe('Не авторизован');
		expect(updateUserSpy).not.toHaveBeenCalled();
	});

	it('updates profile after sign-in', async () => {
		await firstValueFrom(service.signIn('driver@example.com', 'secret1'));
		const result = await firstValueFrom(service.updateProfile({ fullName: 'Пётр' }));

		expect(result.error).toBeNull();
		expect(updateUserSpy).toHaveBeenCalled();
	});

	it('deletes the account through the edge function and signs out', async () => {
		await firstValueFrom(service.signIn('driver@example.com', 'secret1'));
		const result = await firstValueFrom(service.deleteAccount());

		expect(invokeSpy).toHaveBeenCalledWith('delete-account', { method: 'POST' });
		expect(result.error).toBeNull();
		expect(signOutSpy).toHaveBeenCalled();
		expect(service.isAuthenticated).toBeFalse();
	});

	it('keeps the session when account deletion fails', async () => {
		await firstValueFrom(service.signIn('driver@example.com', 'secret1'));
		invokeSpy.and.resolveTo({ data: null, error: { message: 'Нужна сессия' } });

		const result = await firstValueFrom(service.deleteAccount());

		expect(result.error).toBe('Нужна сессия');
		expect(signOutSpy).not.toHaveBeenCalled();
		expect(service.isAuthenticated).toBeTrue();
	});
});
