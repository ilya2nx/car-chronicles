import { ComponentFixture, TestBed } from '@angular/core/testing';
import { createWashEvent } from '../../../../../testing/event-fixtures';
import { PhotoCaptureService } from '../../../../../services/photo-capture.service';
import type { EventFormPayloadChange } from '../event-form.payload';
import { WashEventFormComponent } from './wash-event-form.component';

describe('WashEventFormComponent', () => {
	let fixture: ComponentFixture<WashEventFormComponent>;
	let component: WashEventFormComponent;

	beforeEach(async () => {
		await TestBed.configureTestingModule({
			imports: [WashEventFormComponent],
			providers: [{ provide: PhotoCaptureService, useValue: { pickImage$: () => undefined } }],
		}).compileComponents();

		fixture = TestBed.createComponent(WashEventFormComponent);
		component = fixture.componentInstance;
	});

	it('emits a valid wash payload with default type', () => {
		const emissions: EventFormPayloadChange[] = [];
		component.payloadChange.subscribe((change: EventFormPayloadChange) => emissions.push(change));

		fixture.detectChanges();
		component.form.patchValue({ washType: 'automatic', cost: 800 });
		fixture.detectChanges();

		const lastChange: EventFormPayloadChange = emissions[emissions.length - 1];
		expect(lastChange.valid).toBeTrue();
		expect(lastChange.payload.cost).toBe(800);
		expect(lastChange.payload.metadata['washType']).toBe('automatic');
		expect(lastChange.payload.odometer).toBeNull();
	});

	it('emits odometer in kilometers', () => {
		const emissions: EventFormPayloadChange[] = [];
		component.payloadChange.subscribe((change: EventFormPayloadChange) => emissions.push(change));
		fixture.detectChanges();

		component.form.patchValue({ washType: 'self', odometer: 31800 });
		fixture.detectChanges();

		const lastChange: EventFormPayloadChange = emissions[emissions.length - 1];
		expect(lastChange.payload.odometer).toBe(31800);
	});

	it('fills odometer when editing a wash event', () => {
		const emissions: EventFormPayloadChange[] = [];
		component.payloadChange.subscribe((change: EventFormPayloadChange) => emissions.push(change));
		fixture.componentRef.setInput('initialEvent', createWashEvent({ odometer: 12150 }));

		fixture.detectChanges();

		const lastChange: EventFormPayloadChange = emissions[emissions.length - 1];
		expect(component.form.get('odometer')?.value).toBe(12150);
		expect(lastChange.payload.odometer).toBe(12150);
	});
});
