import { ComponentFixture, TestBed } from '@angular/core/testing';
import type { RefuelEvent } from '../../../../../models/event.model';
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

	it('emits an invalid payload until liters and either total cost or price per liter are filled', () => {
		const emissions: EventFormPayloadChange[] = [];
		component.payloadChange.subscribe((change: EventFormPayloadChange) => emissions.push(change));

		fixture.detectChanges();
		expect(emissions[emissions.length - 1].valid).toBeFalse();

		component.form.patchValue({ liters: 40 });
		fixture.detectChanges();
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
		expect(component.form.get('totalCost')?.value).toBe(2500);
		expect(lastChange.payload.cost).toBe(2500);
		expect(lastChange.payload.metadata['liters']).toBe(40);
		expect(lastChange.payload.metadata['pricePerLiter']).toBe(62.5);
		expect(lastChange.payload.metadata['fullTank']).toBeTrue();
		expect(lastChange.payload.metadata['missedFillUp']).toBeFalse();
	});

	it('calculates price per liter from liters and total cost', () => {
		const emissions: EventFormPayloadChange[] = [];
		component.payloadChange.subscribe((change: EventFormPayloadChange) => emissions.push(change));
		fixture.detectChanges();

		component.form.patchValue({ liters: 40, totalCost: 2500 });
		fixture.detectChanges();

		const lastChange: EventFormPayloadChange = emissions[emissions.length - 1];
		expect(lastChange.valid).toBeTrue();
		expect(component.form.get('pricePerLiter')?.value).toBe(62.5);
		expect(lastChange.payload.cost).toBe(2500);
		expect(lastChange.payload.metadata['liters']).toBe(40);
		expect(lastChange.payload.metadata['pricePerLiter']).toBe(62.5);
	});

	it('prefills suggested odometer for a new refuel and allows clearing or restoring it', () => {
		const emissions: EventFormPayloadChange[] = [];
		component.payloadChange.subscribe((change: EventFormPayloadChange) => emissions.push(change));
		fixture.componentRef.setInput('suggestedOdometerKm', 48200);
		fixture.detectChanges();

		expect(component.form.get('odometer')?.value).toBe(48200);
		expect(emissions[emissions.length - 1].payload.odometer).toBe(48200);

		component.form.patchValue({ liters: 35, totalCost: 2100, odometer: null });
		fixture.detectChanges();

		const clearedChange: EventFormPayloadChange = emissions[emissions.length - 1];
		expect(clearedChange.valid).toBeTrue();
		expect(clearedChange.payload.odometer).toBeNull();
	});

	it('does not overwrite odometer with suggested value when editing an existing refuel', () => {
		const existingEvent: RefuelEvent = {
			id: 'event-1',
			carId: 'car-1',
			eventTypeId: 1,
			eventTypeName: 'refuel',
			date: new Date('2026-12-20T12:00:00Z'),
			odometer: 41000,
			cost: 2400,
			notes: 'АЗС у дома',
			createdAt: new Date('2026-12-20T12:05:00Z'),
			metadata: {
				liters: 40,
				pricePerLiter: 60,
				fullTank: true,
				missedFillUp: false,
			},
		};
		fixture.componentRef.setInput('initialEvent', existingEvent);
		fixture.componentRef.setInput('suggestedOdometerKm', 48200);
		fixture.detectChanges();

		expect(component.form.get('odometer')?.value).toBe(41000);
		expect(component.showExtraFields()).toBeTrue();
	});

	it('emits partial tank and missed fill-up flags', () => {
		const emissions: EventFormPayloadChange[] = [];
		component.payloadChange.subscribe((change: EventFormPayloadChange) => emissions.push(change));
		fixture.detectChanges();

		component.form.patchValue({ liters: 20, totalCost: 1200, fullTank: false, missedFillUp: true });
		fixture.detectChanges();

		const lastChange: EventFormPayloadChange = emissions[emissions.length - 1];
		expect(lastChange.valid).toBeTrue();
		expect(lastChange.payload.metadata['fullTank']).toBeFalse();
		expect(lastChange.payload.metadata['missedFillUp']).toBeTrue();
	});
});
