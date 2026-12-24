import { ComponentFixture, TestBed } from '@angular/core/testing';
import type { EventFormPayloadChange } from '../event-form.payload';
import { ServiceEventFormComponent } from './service-event-form.component';

describe('ServiceEventFormComponent', () => {
	let fixture: ComponentFixture<ServiceEventFormComponent>;
	let component: ServiceEventFormComponent;

	beforeEach(async () => {
		await TestBed.configureTestingModule({
			imports: [ServiceEventFormComponent],
		}).compileComponents();

		fixture = TestBed.createComponent(ServiceEventFormComponent);
		component = fixture.componentInstance;
	});

	it('requires a service type before the form is valid', () => {
		const emissions: EventFormPayloadChange[] = [];
		component.payloadChange.subscribe((change: EventFormPayloadChange) => emissions.push(change));

		fixture.detectChanges();

		expect(emissions[emissions.length - 1].valid).toBeFalse();
	});

	it('emits trimmed service type and cost', () => {
		const emissions: EventFormPayloadChange[] = [];
		component.payloadChange.subscribe((change: EventFormPayloadChange) => emissions.push(change));
		fixture.detectChanges();

		component.form.patchValue({ serviceType: '  Замена масла  ', cost: 15000 });
		fixture.detectChanges();

		const lastChange: EventFormPayloadChange = emissions[emissions.length - 1];
		expect(lastChange.valid).toBeTrue();
		expect(lastChange.payload.cost).toBe(15000);
		expect(lastChange.payload.metadata['serviceType']).toBe('Замена масла');
	});
});
