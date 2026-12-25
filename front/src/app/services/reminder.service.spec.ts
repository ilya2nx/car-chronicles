import { TestBed } from '@angular/core/testing';
import { BehaviorSubject, firstValueFrom } from 'rxjs';
import { SUPABASE_CLIENT } from '../core/supabase';
import type { CarReminder } from '../models/reminder.model';
import type { AuthState } from '../models/user.model';
import { createUserProfile } from '../testing/event-fixtures';
import { createThenableQuery } from '../testing/supabase-query.mock';
import { AuthService } from './auth.service';
import { ReminderService } from './reminder.service';
import { JournalStoreService } from './journal-store.service';
import { createJournalStoreMock } from '../testing/journal-store.mock';

describe('ReminderService', () => {
	let service: ReminderService;
	let fromSpy: jasmine.Spy;
	let authState$: BehaviorSubject<AuthState>;

	const reminderRow = {
		id: 'reminder-1',
		car_id: 'car-1',
		title: 'Замена масла',
		kind: 'work',
		due_date: null,
		due_odometer: 50000,
		repeat_months: null,
		repeat_km: 10000,
		last_completed_at: null,
		last_completed_odometer: null,
		is_active: true,
		created_at: '2026-03-15T12:00:00.000Z',
		updated_at: '2026-03-15T12:00:00.000Z',
	};

	beforeEach(() => {
		authState$ = new BehaviorSubject<AuthState>({
			user: createUserProfile(),
			isLoading: false,
			error: null,
		});
		fromSpy = jasmine.createSpy('from').and.returnValue(createThenableQuery({ data: [reminderRow], error: null }));

		TestBed.configureTestingModule({
			providers: [
				ReminderService,
				{ provide: AuthService, useValue: { authState$, userId: 'user-1' } },
				{ provide: JournalStoreService, useValue: createJournalStoreMock() },
				{
					provide: SUPABASE_CLIENT,
					useValue: {
						from: fromSpy,
					},
				},
			],
		});
		service = TestBed.inject(ReminderService);
	});

	it('maps active reminders for a car from snake_case', async () => {
		const result = await firstValueFrom(service.getActiveRemindersByCarId('car-1'));

		expect(fromSpy).toHaveBeenCalledWith('car_reminders');
		expect(result.error).toBeNull();
		expect(result.data[0].title).toBe('Замена масла');
		expect(result.data[0].dueOdometer).toBe(50000);
		expect(result.data[0].repeatKm).toBe(10000);
	});

	it('asks for odometer when completing a mileage repeat without current mileage', async () => {
		const reminder: CarReminder = {
			id: 'reminder-1',
			carId: 'car-1',
			title: 'Замена масла',
			kind: 'work',
			dueDate: null,
			dueOdometer: 50000,
			repeatMonths: null,
			repeatKm: 10000,
			lastCompletedAt: null,
			lastCompletedOdometer: null,
			isActive: true,
			createdAt: new Date('2026-03-15T12:00:00.000Z'),
			updatedAt: new Date('2026-03-15T12:00:00.000Z'),
		};

		const result = await firstValueFrom(
			service.completeReminder(reminder, {
				completedAt: new Date('2026-12-24T12:00:00.000Z'),
				completedOdometerKm: null,
			})
		);

		expect(result.data).toBeNull();
		expect(result.error).toBe('Укажите текущий пробег');
	});
});
