import { Injectable, inject } from '@angular/core';
import { Observable, of } from 'rxjs';
import { map, switchMap, catchError } from 'rxjs/operators';
import { AuthService } from './auth.service';
import { CarService } from './car.service';
import { EventService } from './event.service';
import type { UserStats } from '../models/user.model';

@Injectable({ providedIn: 'root' })
export class ProfileService {
	private readonly auth = inject(AuthService);
	private readonly carService = inject(CarService);
	private readonly eventService = inject(EventService);

	/**
	 * Статистика пользователя для страницы профиля.
	 */
	public getUserStats(): Observable<{ data: UserStats | null; error: string | null }> {
		return this.auth.authState$.pipe(
			switchMap((authState) => {
				const user = authState.user;
				if (!user) return of({ data: null, error: null });

				const memberSince = user.createdAt;

				return this.carService.getCars().pipe(
					switchMap(({ data: cars, error: carsError }) => {
						if (carsError) return of({ data: null, error: carsError });
						const carsCount = cars.length;

						return this.eventService.getAllEventsForUser().pipe(
							map(({ data: events, error: eventsError }) => {
								if (eventsError) return { data: null, error: eventsError };

								const eventsCount = events.length;
								const totalSpent = events.reduce((sum, e) => sum + (e.cost ?? 0), 0);
								const lastActive =
									events.length > 0
										? new Date(Math.max(...events.map((e) => e.date.getTime())))
										: memberSince;

								return {
									data: {
										carsCount,
										eventsCount,
										totalSpent,
										memberSince,
										lastActive,
									},
									error: null,
								};
							}),
							catchError((err) => of({ data: null, error: err.message }))
						);
					}),
					catchError((err) => of({ data: null, error: err.message }))
				);
			})
		);
	}
}
