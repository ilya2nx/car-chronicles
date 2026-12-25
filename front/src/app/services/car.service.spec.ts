import { TestBed } from '@angular/core/testing';
import { BehaviorSubject, firstValueFrom } from 'rxjs';
import { SUPABASE_CLIENT } from '../core/supabase';
import type { AuthState } from '../models/user.model';
import { createUserProfile } from '../testing/event-fixtures';
import { createThenableQuery } from '../testing/supabase-query.mock';
import { AuthService } from './auth.service';
import { CarService } from './car.service';
import { JournalStoreService } from './journal-store.service';
import { createJournalStoreMock } from '../testing/journal-store.mock';

describe('CarService', () => {
	let service: CarService;
	let fromSpy: jasmine.Spy;
	let authState$: BehaviorSubject<AuthState>;

	const carRow = {
		id: 'car-1',
		user_id: 'user-1',
		brand: 'Toyota',
		model: 'Camry',
		year: 2020,
		vin: null,
		image_url: null,
		initial_mileage: 10000,
		created_at: '2026-01-10T10:00:00.000Z',
		updated_at: '2026-01-10T10:00:00.000Z',
	};

	beforeEach(() => {
		authState$ = new BehaviorSubject<AuthState>({
			user: createUserProfile(),
			isLoading: false,
			error: null,
		});
		fromSpy = jasmine.createSpy('from').and.returnValue(createThenableQuery({ data: [carRow], error: null }));

		TestBed.configureTestingModule({
			providers: [
				CarService,
				{
					provide: AuthService,
					useValue: {
						authState$,
						userId: 'user-1',
					},
				},
				{ provide: JournalStoreService, useValue: createJournalStoreMock() },
				{
					provide: SUPABASE_CLIENT,
					useValue: {
						from: fromSpy,
						auth: {
							getSession: () => Promise.resolve({ data: { session: { user: { id: 'user-1' } } } }),
						},
					},
				},
			],
		});

		service = TestBed.inject(CarService);
	});

	it('maps cars from the database for the current user', async () => {
		const result = await firstValueFrom(service.getCars());

		expect(result.error).toBeNull();
		expect(result.data[0].brand).toBe('Toyota');
		expect(result.data[0].userId).toBe('user-1');
		expect(result.data[0].initialMileage).toBe(10000);
		expect(fromSpy).toHaveBeenCalledWith('cars');
	});

	it('returns an empty list when the user is not authenticated', async () => {
		authState$.next({ user: null, isLoading: false, error: null });

		const result = await firstValueFrom(service.getCars());

		expect(result).toEqual({ data: [], error: null });
		expect(fromSpy).not.toHaveBeenCalled();
	});

	it('loads a single car by id', async () => {
		fromSpy.and.returnValue(createThenableQuery({ data: carRow, error: null }));

		const result = await firstValueFrom(service.getCarById('car-1'));

		expect(result.data?.model).toBe('Camry');
		expect(result.data?.year).toBe(2020);
	});

	it('creates a car for the current session user', async () => {
		fromSpy.and.returnValue(createThenableQuery({ data: carRow, error: null }));

		const result = await firstValueFrom(service.createCar({ brand: 'Toyota', model: 'Camry', year: 2020 }));

		expect(result.error).toBeNull();
		expect(result.data?.id).toBe('car-1');
	});

	it('deletes a car', async () => {
		fromSpy.and.returnValue(createThenableQuery({ data: null, error: null }));

		const result = await firstValueFrom(service.deleteCar('car-1'));

		expect(result.error).toBeNull();
	});
});
