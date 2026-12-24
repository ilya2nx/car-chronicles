import { ComponentFixture, TestBed } from '@angular/core/testing';
import { createExpenseEvent } from '../../../../../testing/event-fixtures';
import type { EventFormPayloadChange } from '../event-form.payload';
import { ExpenseEventFormComponent } from './expense-event-form.component';

describe('ExpenseEventFormComponent', () => {
	let fixture: ComponentFixture<ExpenseEventFormComponent>;
	let component: ExpenseEventFormComponent;

	beforeEach(async () => {
		await TestBed.configureTestingModule({
			imports: [ExpenseEventFormComponent],
		}).compileComponents();

		fixture = TestBed.createComponent(ExpenseEventFormComponent);
		component = fixture.componentInstance;
	});

	it('requires a cost before the form is valid', () => {
		const emissions: EventFormPayloadChange[] = [];
		component.payloadChange.subscribe((change: EventFormPayloadChange) => emissions.push(change));

		fixture.detectChanges();

		expect(emissions[emissions.length - 1].valid).toBeFalse();
	});

	it('emits category and cost with a default category', () => {
		const emissions: EventFormPayloadChange[] = [];
		component.payloadChange.subscribe((change: EventFormPayloadChange) => emissions.push(change));
		fixture.detectChanges();

		component.form.patchValue({ category: 'insurance', cost: 12000 });
		fixture.detectChanges();

		const lastChange: EventFormPayloadChange = emissions[emissions.length - 1];
		expect(lastChange.valid).toBeTrue();
		expect(lastChange.payload.cost).toBe(12000);
		expect(lastChange.payload.metadata['category']).toBe('insurance');
		expect(lastChange.payload.odometer).toBeNull();
	});

	it('emits odometer in kilometers', () => {
		const emissions: EventFormPayloadChange[] = [];
		component.payloadChange.subscribe((change: EventFormPayloadChange) => emissions.push(change));
		fixture.detectChanges();

		component.form.patchValue({ cost: 500, odometer: 45200 });
		fixture.detectChanges();

		const lastChange: EventFormPayloadChange = emissions[emissions.length - 1];
		expect(lastChange.payload.odometer).toBe(45200);
	});

	it('fills fields when editing an expense event', () => {
		const emissions: EventFormPayloadChange[] = [];
		component.payloadChange.subscribe((change: EventFormPayloadChange) => emissions.push(change));
		fixture.componentRef.setInput('initialEvent', createExpenseEvent({ cost: 12000, odometer: 12250 }));

		fixture.detectChanges();

		const lastChange: EventFormPayloadChange = emissions[emissions.length - 1];
		expect(component.form.get('category')?.value).toBe('insurance');
		expect(component.form.get('odometer')?.value).toBe(12250);
		expect(lastChange.payload.cost).toBe(12000);
		expect(lastChange.payload.metadata['category']).toBe('insurance');
	});
});
