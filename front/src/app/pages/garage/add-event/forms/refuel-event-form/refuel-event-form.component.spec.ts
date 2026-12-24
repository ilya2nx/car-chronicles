import { ComponentFixture, TestBed } from '@angular/core/testing';
import type { EventFormPayloadChange } from '../event-form.payload';
import { RefuelEventFormComponent } from './refuel-event-form.component';

describe('RefuelEventFormComponent', () => {
	let fixture: ComponentFixture<RefuelEventFormComponent>;
	let component: RefuelEventFormComponent;

	beforeEach(async () => {
		await TestBed.configureTestingModule({
			imports: [RefuelEventFormComponent],
		}).compileComponents();

		fixture = TestBed.createComponent(RefuelEventFormComponent);
		component = fixture.componentInstance;
	});

	it('emits an invalid payload until liters are filled', () => {
		const emissions: EventFormPayloadChange[] = [];
		component.payloadChange.subscribe((change: EventFormPayloadChange) => emissions.push(change));

		fixture.detectChanges();

		expect(emissions.length).toBeGreaterThan(0);
		expect(emissions[emissions.length - 1].valid).toBeFalse();
	});

	it('calculates cost from liters and price per liter', () => {
		const emissions: EventFormPayloadChange[] = [];
		component.payloadChange.subscribe((change: EventFormPayloadChange) => emissions.push(change));
		fixture.detectChanges();

		component.form.patchValue({ liters: 40, pricePerLiter: 62.5 });
		fixture.detectChanges();

		const lastChange: EventFormPayloadChange = emissions[emissions.length - 1];
		expect(lastChange.valid).toBeTrue();
		expect(lastChange.payload.cost).toBe(2500);
		expect(lastChange.payload.metadata['liters']).toBe(40);
		expect(lastChange.payload.metadata['pricePerLiter']).toBe(62.5);
		expect(lastChange.payload.metadata['fullTank']).toBeTrue();
		expect(lastChange.payload.metadata['missedFillUp']).toBeFalse();
	});

	it('emits partial tank and missed fill-up flags', () => {
		const emissions: EventFormPayloadChange[] = [];
		component.payloadChange.subscribe((change: EventFormPayloadChange) => emissions.push(change));
		fixture.detectChanges();

		component.form.patchValue({ liters: 20, fullTank: false, missedFillUp: true });
		fixture.detectChanges();

		const lastChange: EventFormPayloadChange = emissions[emissions.length - 1];
		expect(lastChange.payload.metadata['fullTank']).toBeFalse();
		expect(lastChange.payload.metadata['missedFillUp']).toBeTrue();
	});
});
