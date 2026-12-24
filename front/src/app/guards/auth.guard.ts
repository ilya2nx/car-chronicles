import { inject } from '@angular/core';
import { CanActivateFn, Router, UrlTree } from '@angular/router';
import { Observable } from 'rxjs';
import { filter, map, take } from 'rxjs/operators';
import { AuthService } from '../services/auth.service';
import { AuthState } from '../models/user.model';

/**
 * Guard для защиты маршрутов, требующих авторизации.
 * Перенаправляет неавторизованных пользователей на страницу регистрации.
 */
export const authGuard: CanActivateFn = (): Observable<boolean | UrlTree> => {
	const auth: AuthService = inject(AuthService);
	const router: Router = inject(Router);

	return auth.authState$.pipe(
		filter((state: AuthState) => !state.isLoading),
		take(1),
		map((state: AuthState) => (state.user !== null ? true : router.createUrlTree(['/auth/register'])))
	);
};
