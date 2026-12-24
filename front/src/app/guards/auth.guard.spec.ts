import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, UrlTree } from '@angular/router';
import { firstValueFrom, of, type Observable } from 'rxjs';
import { createUserProfile } from '../testing/event-fixtures';
import { AuthService } from '../services/auth.service';
import type { AuthState } from '../models/user.model';
import { authGuard } from './auth.guard';

describe('authGuard', () => {
	async function runGuard(authState: AuthState): Promise<boolean | UrlTree> {
		TestBed.configureTestingModule({
			providers: [
				provideRouter([]),
				{
					provide: AuthService,
					useValue: { authState$: of(authState) },
				},
			],
		});

		const guardResult = TestBed.runInInjectionContext(() => authGuard({} as never, {} as never)) as Observable<
			boolean | UrlTree
		>;

		return firstValueFrom(guardResult);
	}

	it('allows navigation for an authenticated user', async () => {
		const result: boolean | UrlTree = await runGuard({
			user: createUserProfile(),
			isLoading: false,
			error: null,
		});

		expect(result).toBeTrue();
	});

	it('redirects guests to registration', async () => {
		const result: boolean | UrlTree = await runGuard({
			user: null,
			isLoading: false,
			error: null,
		});
		const router: Router = TestBed.inject(Router);

		expect(result instanceof UrlTree).toBeTrue();
		expect(router.serializeUrl(result as UrlTree)).toBe('/auth/register');
	});
});
