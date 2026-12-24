import { TestBed } from '@angular/core/testing';
import { BehaviorSubject, of } from 'rxjs';
import type { AuthState } from '../models/user.model';
import { createCar, createRefuelEvent, createUserProfile, createWashEvent } from '../testing/event-fixtures';
import { AuthService } from './auth.service';
import { CarService } from './car.service';
import { EventService } from './event.service';
import { ProfileService } from './profile.service';

describe('ProfileService', () => {
	let service: ProfileService;
	let authState$: BehaviorSubject<AuthState>;
	let carServiceSpy: jasmine.SpyObj<CarService>;
	let eventServiceSpy: jasmine.SpyObj<EventService>;

	beforeEach(() => {
		authState$ = new BehaviorSubject<AuthState>({
			user: createUserProfile(),
			isLoading: false,
			error: null,
		});
		carServiceSpy = jasmine.createSpyObj<CarService>('CarService', ['getCars']);
		eventServiceSpy = jasmine.createSpyObj<EventService>('EventService', ['getAllEventsForUser']);

		TestBed.configureTestingModule({
			providers: [
				ProfileService,
				{ provide: AuthService, useValue: { authState$ } },
				{ provide: CarService, useValue: carServiceSpy },
				{ provide: EventService, useValue: eventServiceSpy },
			],
		});

		service = TestBed.inject(ProfileService);
	});

	it('returns null stats when the user is not authenticated', (done: DoneFn) => {
		authState$.next({ user: null, isLoading: false, error: null });

		service.getUserStats().subscribe((result) => {
			expect(result).toEqual({ data: null, error: null });
			done();
		});
	});

	it('aggregates cars, events, spending and last activity', (done: DoneFn) => {
		carServiceSpy.getCars.and.returnValue(of({ data: [createCar()], error: null }));
		eventServiceSpy.getAllEventsForUser.and.returnValue(
			of({
				data: [
					createRefuelEvent({ cost: 2500, date: new Date('2026-03-10T12:00:00') }),
					createWashEvent({ cost: 800, date: new Date('2026-03-18T12:00:00') }),
				],
				error: null,
			})
		);

		service.getUserStats().subscribe((result) => {
			expect(result.error).toBeNull();
			expect(result.data?.carsCount).toBe(1);
			expect(result.data?.eventsCount).toBe(2);
			expect(result.data?.totalSpent).toBe(3300);
			expect(result.data?.lastActive).toEqual(new Date('2026-03-18T12:00:00'));
			done();
		});
	});
});
