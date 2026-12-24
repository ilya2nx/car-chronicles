import { Component, inject, signal, output, input, OnInit, DestroyRef } from '@angular/core';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import {
	IonItem,
	IonLabel,
	IonList,
	IonInput,
	IonTextarea,
	IonImg,
	IonButton,
	IonSegment,
	IonSegmentButton,
} from '@ionic/angular/standalone';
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
	selector: 'app-wash-event-form',
	standalone: true,
	imports: [
		ReactiveFormsModule,
		IonItem,
		IonLabel,
		IonList,
		IonInput,
		IonTextarea,
		IonImg,
		IonButton,
		IonSegment,
		IonSegmentButton,
	],
	templateUrl: './wash-event-form.component.html',
	styleUrls: ['./wash-event-form.component.scss'],
})
export class WashEventFormComponent implements OnInit {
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
		washType: ['self' as 'self' | 'automatic', [Validators.required]],
		cost: [null as number | null, [Validators.min(0)]],
		odometer: [null as number | null, [Validators.min(0)]],
		notes: [''],
	});

	readonly washPhotoPreviewUrl = signal<string | null>(null);
	private washPhotoFile: File | null = null;
	private existingWashImageUrl: string | null = null;

	protected get currencySymbol(): string {
		return getCurrencySymbol(this.settings.currency());
	}

	protected get distanceUnitLabel(): string {
		return getDistanceUnitLabel(this.settings.distanceUnit());
	}

	public ngOnInit(): void {
		const init: CarEvent | null = this.initialEvent();
		if (init?.eventTypeName === 'wash') {
			const imageUrl: string | undefined = init.metadata.imageUrl;
			if (imageUrl) {
				this.existingWashImageUrl = imageUrl;
				this.washPhotoPreviewUrl.set(imageUrl);
			}
			this.storedOdometerKm = init.odometer ?? null;
			this.form.patchValue({
				eventDate: init.date.toISOString().slice(0, 10),
				washType: init.metadata.washType,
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

	protected onPickWashPhoto(): void {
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
					this.washPhotoFile = picked;
					this.washPhotoPreviewUrl.set(URL.createObjectURL(picked));
					this.emitPayload();
				}),
				takeUntilDestroyed(this.destroyRef)
			)
			.subscribe();
	}

	protected removeWashPhoto(): void {
		this.washPhotoFile = null;
		this.existingWashImageUrl = null;
		this.washPhotoPreviewUrl.set(null);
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
		const washType: 'self' | 'automatic' = raw['washType'] as 'self' | 'automatic';
		const imageUrlMeta: string | undefined = this.washPhotoFile
			? undefined
			: (this.existingWashImageUrl ?? undefined);
		const payload: EventFormPayload = {
			date,
			odometer,
			notes,
			cost,
			metadata: imageUrlMeta !== undefined ? { washType, imageUrl: imageUrlMeta } : { washType },
			file: this.washPhotoFile ?? null,
		};
		this.payloadChange.emit({ payload, valid: this.form.valid });
	}
}
