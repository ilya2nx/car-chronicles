import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { createServiceEvent } from '../../../../../testing/event-fixtures';
import { PhotoCaptureService } from '../../../../../services/photo-capture.service';
import type { EventFormPayloadChange } from '../event-form.payload';
import { ServiceEventFormComponent } from './service-event-form.component';

describe('ServiceEventFormComponent', () => {
	let fixture: ComponentFixture<ServiceEventFormComponent>;
	let component: ServiceEventFormComponent;
	let pickImageSpy: jasmine.Spy;

	beforeEach(async () => {
		pickImageSpy = jasmine.createSpy('pickImage$').and.returnValue(of(null));
		await TestBed.configureTestingModule({
			imports: [ServiceEventFormComponent],
			providers: [{ provide: PhotoCaptureService, useValue: { pickImage$: pickImageSpy } }],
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
		expect(lastChange.payload.odometer).toBeNull();
	});

	it('emits odometer in kilometers', () => {
		const emissions: EventFormPayloadChange[] = [];
		component.payloadChange.subscribe((change: EventFormPayloadChange) => emissions.push(change));
		fixture.detectChanges();

		component.form.patchValue({ serviceType: 'Замена масла', odometer: 45200 });
		fixture.detectChanges();

		const lastChange: EventFormPayloadChange = emissions[emissions.length - 1];
		expect(lastChange.payload.odometer).toBe(45200);
	});

	it('fills odometer and receipt photo when editing a service event', () => {
		const emissions: EventFormPayloadChange[] = [];
		component.payloadChange.subscribe((change: EventFormPayloadChange) => emissions.push(change));
		fixture.componentRef.setInput(
			'initialEvent',
			createServiceEvent({
				odometer: 12200,
				metadata: { serviceType: 'Замена масла', imageUrl: 'https://cdn/receipt.jpg' },
			})
		);

		fixture.detectChanges();

		const lastChange: EventFormPayloadChange = emissions[emissions.length - 1];
		expect(component.form.get('odometer')?.value).toBe(12200);
		expect(component.servicePhotoPreviewUrl()).toBe('https://cdn/receipt.jpg');
		expect(lastChange.payload.odometer).toBe(12200);
		expect(lastChange.payload.metadata['imageUrl']).toBe('https://cdn/receipt.jpg');
	});

	it('picks and removes a receipt photo', () => {
		const pickedFile: File = new File(['img'], 'receipt.jpg', { type: 'image/jpeg' });
		pickImageSpy.and.returnValue(of(pickedFile));
		const emissions: EventFormPayloadChange[] = [];
		component.payloadChange.subscribe((change: EventFormPayloadChange) => emissions.push(change));
		fixture.detectChanges();
		component.form.patchValue({ serviceType: 'Замена масла' });

		(component as unknown as { onPickServicePhoto: () => void }).onPickServicePhoto();

		let lastChange: EventFormPayloadChange = emissions[emissions.length - 1];
		expect(lastChange.payload.file).toBe(pickedFile);
		expect(component.servicePhotoPreviewUrl()).toBeTruthy();

		(component as unknown as { removeServicePhoto: () => void }).removeServicePhoto();

		lastChange = emissions[emissions.length - 1];
		expect(lastChange.payload.file).toBeNull();
		expect(lastChange.payload.metadata['imageUrl']).toBeUndefined();
		expect(component.servicePhotoPreviewUrl()).toBeNull();
	});
});
