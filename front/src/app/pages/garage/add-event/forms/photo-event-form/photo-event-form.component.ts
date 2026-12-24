import { Component, inject, signal, output, input, OnInit, DestroyRef } from '@angular/core';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { IonItem, IonLabel, IonList, IonInput, IonTextarea, IonImg, IonButton } from '@ionic/angular/standalone';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, of } from 'rxjs';
import { catchError, mergeMap, tap } from 'rxjs/operators';
import type { CarEvent } from '../../../../../models/event.model';
import type { EventFormPayload, EventFormPayloadChange } from '../event-form.payload';
import { PhotoCaptureService } from '../../../../../services/photo-capture.service';
import { SettingsService } from '../../../../../services/settings.service';
import {
	displayDistanceToKilometers,
	getDistanceUnitLabel,
	kilometersToDisplay,
} from '../../../../../utils/units-format.util';

@Component({
	selector: 'app-photo-event-form',
	standalone: true,
	imports: [ReactiveFormsModule, IonItem, IonLabel, IonList, IonInput, IonTextarea, IonImg, IonButton],
	templateUrl: './photo-event-form.component.html',
	styleUrls: ['./photo-event-form.component.scss'],
})
export class PhotoEventFormComponent implements OnInit {
	private readonly fb = inject(FormBuilder);
	private readonly destroyRef = inject(DestroyRef);
	private readonly photoCapture = inject(PhotoCaptureService);
	private readonly settings = inject(SettingsService);
	private storedOdometerKm: number | null = null;

	readonly disabled = input<boolean>(false);
	readonly initialEvent = input<CarEvent | null>(null);
	readonly payloadChange = output<EventFormPayloadChange>();

	form: FormGroup = this.fb.nonNullable.group({
		eventDate: [new Date().toISOString().slice(0, 10), [Validators.required]],
		notes: [''],
		odometer: [null as number | null, [Validators.min(0)]],
	});

	readonly photoPreviewUrl = signal<string | null>(null);
	private photoFile: File | null = null;
	private existingImageUrl: string | null = null;

	protected get distanceUnitLabel(): string {
		return getDistanceUnitLabel(this.settings.distanceUnit());
	}

	public ngOnInit(): void {
		const init: CarEvent | null = this.initialEvent();
		if (init?.eventTypeName === 'photo') {
			this.existingImageUrl = init.metadata.imageUrl;
			this.photoPreviewUrl.set(init.metadata.imageUrl);
			this.storedOdometerKm = init.odometer ?? null;
			this.form.patchValue({
				eventDate: init.date.toISOString().slice(0, 10),
				notes: init.notes ?? '',
				odometer:
					init.odometer !== null && init.odometer !== undefined
						? kilometersToDisplay(init.odometer, this.settings.distanceUnit())
						: null,
			});
		}
		this.emitPayload();
		this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.emitPayload());
	}

	protected onPickPhotoEventImage(): void {
		if (this.disabled()) {
			return;
		}
		this.photoCapture
			.pickImage$({ allowEditing: true })
			.pipe(
				catchError(() => {
					this.emitPayload();
					return EMPTY;
				}),
				mergeMap((picked: File | null) => {
					if (picked === null) {
						return EMPTY;
					}
					if (!picked.type.startsWith('image/')) {
						this.emitPayload();
						return EMPTY;
					}
					return of(picked);
				}),
				tap((picked: File) => {
					this.photoFile = picked;
					this.photoPreviewUrl.set(URL.createObjectURL(picked));
					this.emitPayload();
				}),
				takeUntilDestroyed(this.destroyRef)
			)
			.subscribe();
	}

	protected removePhoto(): void {
		this.photoFile = null;
		this.existingImageUrl = null;
		this.photoPreviewUrl.set(null);
		this.emitPayload();
	}

	private emitPayload(): void {
		const raw: Record<string, unknown> = this.form.getRawValue() as Record<string, unknown>;
		const dateStr: string = raw['eventDate'] as string;
		const date: Date = dateStr ? new Date(dateStr + 'T12:00:00') : new Date();
		const notes: string | null = (raw['notes'] as string)?.trim() || null;
		const odometerRaw: unknown = raw['odometer'];
		const odometerValue: number | null =
			odometerRaw !== null && odometerRaw !== undefined && odometerRaw !== ''
				? typeof odometerRaw === 'number'
					? odometerRaw
					: parseFloat(String(odometerRaw))
				: null;
		const odometer: number | null =
			odometerValue !== null && !Number.isNaN(odometerValue)
				? displayDistanceToKilometers(odometerValue, this.settings.distanceUnit(), this.storedOdometerKm)
				: null;
		const hasImage: boolean = !!this.photoFile || !!this.existingImageUrl;
		const valid: boolean = this.form.valid && hasImage;
		const keptUrl: string = this.photoFile ? '' : (this.existingImageUrl ?? '');
		const payload: EventFormPayload = {
			date,
			odometer,
			notes,
			cost: null,
			metadata: { imageUrl: keptUrl },
			file: this.photoFile ?? null,
		};
		this.payloadChange.emit({ payload, valid });
	}
}
