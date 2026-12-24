import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { AlertController, ModalController } from '@ionic/angular/standalone';
import { ReminderService } from '../../../services/reminder.service';
import { ReminderFormPage } from './reminder-form.component';

describe('ReminderFormPage', () => {
	let fixture: ComponentFixture<ReminderFormPage>;
	let component: ReminderFormPage;

	beforeEach(async () => {
		await TestBed.configureTestingModule({
			imports: [ReminderFormPage],
			providers: [
				{
					provide: ReminderService,
					useValue: {
						createReminder: () => of({ data: null, error: null }),
						updateReminder: () => of({ data: null, error: null }),
						deleteReminder: () => of({ error: null }),
					},
				},
				{ provide: ModalController, useValue: { dismiss: () => Promise.resolve(true) } },
				{
					provide: AlertController,
					useValue: { create: () => Promise.resolve({ present: () => Promise.resolve() }) },
				},
			],
		}).compileComponents();

		fixture = TestBed.createComponent(ReminderFormPage);
		component = fixture.componentInstance;
		fixture.detectChanges();
	});

	it('requires a title and a date or odometer', () => {
		expect(component.form.invalid).toBeTrue();

		component.form.patchValue({ title: 'ОСАГО' });
		expect(component.form.hasError('dueRequired')).toBeTrue();

		component.form.patchValue({ dueDate: '2027-03-15' });
		expect(component.form.valid).toBeTrue();
	});

	it('requires a due date when month repeat is set', () => {
		component.form.patchValue({
			title: 'ОСАГО',
			dueOdometer: 10000,
			repeatMonths: 12,
		});

		expect(component.form.hasError('repeatMonthsNeedDate')).toBeTrue();
	});
});
