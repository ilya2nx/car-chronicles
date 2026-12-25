import type { CarReminder } from '../models/reminder.model';
import {
	addMonthsToIsoDate,
	buildCompletedReminderState,
	formatGarageReminderLine,
	getCurrentOdometerKm,
	getReminderStatus,
	pickNearestReminder,
	sortActiveReminders,
} from './reminder.util';

function createReminder(overrides: Partial<CarReminder> = {}): CarReminder {
	return {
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
		createdAt: new Date('2026-01-01T00:00:00.000Z'),
		updatedAt: new Date('2026-01-01T00:00:00.000Z'),
		...overrides,
	};
}

describe('reminder.util', () => {
	const today: Date = new Date(2026, 11, 24);

	it('takes the max of initial mileage and event odometers', () => {
		expect(getCurrentOdometerKm(12000, [{ odometer: 18000 }, { odometer: null }])).toBe(18000);
		expect(getCurrentOdometerKm(20000, [{ odometer: 15000 }])).toBe(20000);
		expect(getCurrentOdometerKm(null, [])).toBeNull();
	});

	it('marks a reminder overdue when either date or odometer is reached', () => {
		const dateReminder: CarReminder = createReminder({
			dueDate: '2026-12-20',
			dueOdometer: 80000,
			repeatKm: null,
		});
		const odometerReminder: CarReminder = createReminder({ dueOdometer: 15000 });

		expect(getReminderStatus(dateReminder, today, 10000)).toBe('overdue');
		expect(getReminderStatus(odometerReminder, today, 15000)).toBe('overdue');
	});

	it('marks a reminder soon within 30 days or 1000 km', () => {
		const dateReminder: CarReminder = createReminder({
			dueDate: '2027-01-10',
			dueOdometer: null,
			repeatKm: null,
			repeatMonths: 12,
		});
		const odometerReminder: CarReminder = createReminder({ dueOdometer: 40900 });

		expect(getReminderStatus(dateReminder, today, 10000)).toBe('soon');
		expect(getReminderStatus(odometerReminder, today, 40000)).toBe('soon');
	});

	it('does not treat a mileage reminder as overdue without a current odometer', () => {
		expect(getReminderStatus(createReminder({ dueOdometer: 1000 }), today, null)).toBe('upcoming');
	});

	it('sorts overdue first and picks the nearest reminder', () => {
		const upcoming: CarReminder = createReminder({
			id: 'upcoming',
			title: 'ОСАГО',
			dueDate: '2027-06-01',
			dueOdometer: null,
			repeatKm: null,
			repeatMonths: 12,
		});
		const overdue: CarReminder = createReminder({
			id: 'overdue',
			dueOdometer: 10000,
		});
		const sorted: CarReminder[] = sortActiveReminders([upcoming, overdue], today, 12000);

		expect(sorted.map((reminder: CarReminder) => reminder.id)).toEqual(['overdue', 'upcoming']);
		expect(pickNearestReminder([upcoming, overdue], today, 12000)?.id).toBe('overdue');
	});

	it('shifts date and odometer by the repeat interval', () => {
		const reminder: CarReminder = createReminder({
			dueDate: '2026-12-01',
			dueOdometer: 40000,
			repeatMonths: 12,
			repeatKm: 10000,
		});
		const completed = buildCompletedReminderState(reminder, {
			completedAt: today,
			completedOdometerKm: 41200,
		});

		expect(completed.dueDate).toBe('2027-12-24');
		expect(completed.dueOdometer).toBe(51200);
		expect(completed.isActive).toBeTrue();
	});

	it('deactivates a one-shot reminder after completion', () => {
		const reminder: CarReminder = createReminder({
			dueDate: '2026-12-30',
			dueOdometer: null,
			repeatKm: null,
			repeatMonths: null,
		});
		const completed = buildCompletedReminderState(reminder, {
			completedAt: today,
			completedOdometerKm: 20000,
		});

		expect(completed.isActive).toBeFalse();
		expect(completed.dueDate).toBe('2026-12-30');
	});

	it('clamps month addition to the last day of the target month', () => {
		expect(addMonthsToIsoDate('2026-01-31', 1)).toBe('2026-02-28');
	});

	it('prefixes garage line with overdue or soon status', () => {
		const reminder: CarReminder = createReminder({ dueOdometer: 10000 });
		expect(formatGarageReminderLine(reminder, today, 12000, 'km')).toContain('Просрочено');
	});
});
