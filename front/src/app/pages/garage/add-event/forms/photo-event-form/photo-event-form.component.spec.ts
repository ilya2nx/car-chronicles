import { ComponentFixture, TestBed } from '@angular/core/testing';
import { createPhotoEvent } from '../../../../../testing/event-fixtures';
import { PhotoCaptureService } from '../../../../../services/photo-capture.service';
import type { EventFormPayloadChange } from '../event-form.payload';
import { PhotoEventFormComponent } from './photo-event-form.component';

describe('PhotoEventFormComponent', () => {
	let fixture: ComponentFixture<PhotoEventFormComponent>;
	let component: PhotoEventFormComponent;

	beforeEach(async () => {
		await TestBed.configureTestingModule({
			imports: [PhotoEventFormComponent],
			providers: [{ provide: PhotoCaptureService, useValue: { pickImage$: () => undefined } }],
		}).compileComponents();

		fixture = TestBed.createComponent(PhotoEventFormComponent);
		component = fixture.componentInstance;
	});

	it('is invalid without a photo', () => {
		const emissions: EventFormPayloadChange[] = [];
		component.payloadChange.subscribe((change: EventFormPayloadChange) => emissions.push(change));

		fixture.detectChanges();

		expect(emissions[emissions.length - 1].valid).toBeFalse();
	});

	it('keeps the existing image URL in edit mode', () => {
		const emissions: EventFormPayloadChange[] = [];
		component.payloadChange.subscribe((change: EventFormPayloadChange) => emissions.push(change));
		fixture.componentRef.setInput('initialEvent', createPhotoEvent());

		fixture.detectChanges();

		const lastChange: EventFormPayloadChange = emissions[emissions.length - 1];
		expect(lastChange.valid).toBeTrue();
		expect(lastChange.payload.metadata['imageUrl']).toContain('/events/car-1/photo.jpg');
		expect(lastChange.payload.file).toBeNull();
	});
});
