import { Component, inject, signal, output, input, OnInit, DestroyRef } from '@angular/core';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { IonItem, IonLabel, IonList, IonInput, IonTextarea, IonImg, IonButton } from '@ionic/angular/standalone';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, of } from 'rxjs';
import { catchError, mergeMap, tap } from 'rxjs/operators';
import type { CarEvent } from '../../../../../models/event.model';
import type { EventFormPayload, EventFormPayloadChange } from '../event-form.payload';
import { formOdometerToKilometers, parseNum } from '../event-form.util';
import { PhotoCaptureService } from '../../../../../services/photo-capture.service';
import { SettingsService } from '../../../../../services/settings.service';
import { getCurrencySymbol, getDistanceUnitLabel, kilometersToDisplay } from '../../../../../utils/units-format.util';

@Component({
	selector: 'app-service-event-form',
	standalone: true,
	imports: [ReactiveFormsModule, IonItem, IonLabel, IonList, IonInput, IonTextarea, IonImg, IonButton],
	templateUrl: './service-event-form.component.html',
	styleUrls: ['./service-event-form.component.scss'],
})
export class ServiceEventFormComponent implements OnInit {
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
		serviceType: ['', [Validators.required]],
		cost: [null as number | null, [Validators.min(0)]],
		odometer: [null as number | null, [Validators.min(0)]],
		notes: [''],
	});

	readonly servicePhotoPreviewUrl = signal<string | null>(null);
	private servicePhotoFile: File | null = null;
	private existingServiceImageUrl: string | null = null;

	protected get currencySymbol(): string {
		return getCurrencySymbol(this.settings.currency());
	}

	protected get distanceUnitLabel(): string {
		return getDistanceUnitLabel(this.settings.distanceUnit());
	}

	public ngOnInit(): void {
		const init: CarEvent | null = this.initialEvent();
		if (init?.eventTypeName === 'service') {
			const imageUrl: string | undefined = init.metadata.imageUrl;
			if (imageUrl) {
				this.existingServiceImageUrl = imageUrl;
				this.servicePhotoPreviewUrl.set(imageUrl);
			}
			this.storedOdometerKm = init.odometer ?? null;
			this.form.patchValue({
				eventDate: init.date.toISOString().slice(0, 10),
				serviceType: init.metadata.serviceType,
				cost: init.cost ?? null,
				odometer:
					init.odometer !== null && init.odometer !== undefined
						? kilometersToDisplay(init.odometer, this.settings.distanceUnit())
						: null,
				notes: init.notes ?? '',
			});
		}
		this.emitPayload();
		this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.emitPayload());
	}

	protected onPickServicePhoto(): void {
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
					this.servicePhotoFile = picked;
					this.servicePhotoPreviewUrl.set(URL.createObjectURL(picked));
					this.emitPayload();
				}),
				takeUntilDestroyed(this.destroyRef)
			)
			.subscribe();
	}

	protected removeServicePhoto(): void {
		this.servicePhotoFile = null;
		this.existingServiceImageUrl = null;
		this.servicePhotoPreviewUrl.set(null);
		this.emitPayload();
	}

	private emitPayload(): void {
		const raw: Record<string, unknown> = this.form.getRawValue() as Record<string, unknown>;
		const dateStr: string = raw['eventDate'] as string;
		const date: Date = dateStr ? new Date(dateStr + 'T12:00:00') : new Date();
		const notes: string | null = (raw['notes'] as string)?.trim() || null;
		const cost: number | null = parseNum(raw['cost'] as number) ?? null;
		const odometer: number | null = formOdometerToKilometers(
			raw['odometer'],
			this.settings.distanceUnit(),
			this.storedOdometerKm
		);
		const serviceType: string = (raw['serviceType'] as string)?.trim() ?? '';
		const imageUrlMeta: string | undefined = this.servicePhotoFile
			? undefined
			: (this.existingServiceImageUrl ?? undefined);
		const payload: EventFormPayload = {
			date,
			odometer,
			notes,
			cost,
			metadata: imageUrlMeta !== undefined ? { serviceType, imageUrl: imageUrlMeta } : { serviceType },
			file: this.servicePhotoFile ?? null,
		};
		this.payloadChange.emit({ payload, valid: this.form.valid });
	}
}
