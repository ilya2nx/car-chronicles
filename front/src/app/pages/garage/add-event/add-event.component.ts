import { Component, DestroyRef, inject, signal, computed, OnInit, input } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { forkJoin } from 'rxjs';
import { take } from 'rxjs/operators';
import {
	IonHeader,
	IonToolbar,
	IonTitle,
	IonContent,
	IonButton,
	IonButtons,
	IonBackButton,
	IonItem,
	IonLabel,
	IonList,
	IonIcon,
	ModalController,
} from '@ionic/angular/standalone';
import { CarService } from '../../../services/car.service';
import { EventService } from '../../../services/event.service';
import { StorageService, BUCKET_EVENTS } from '../../../services/storage.service';
import { getEventsBucketPathFromPublicUrl, getEventImageStoragePath } from '../../../services/event-storage.util';
import { getCurrentOdometerKm } from '../../../utils/reminder.util';
import type { EventTypeName, EventType, CreateEventDto, CarEvent } from '../../../models/event.model';
import type { EventFormPayload, EventFormPayloadChange } from './forms/event-form.payload';
import { RefuelEventFormComponent } from './forms/refuel-event-form/refuel-event-form.component';
import { PhotoEventFormComponent } from './forms/photo-event-form/photo-event-form.component';
import { ServiceEventFormComponent } from './forms/service-event-form/service-event-form.component';
import { WashEventFormComponent } from './forms/wash-event-form/wash-event-form.component';
import { ExpenseEventFormComponent } from './forms/expense-event-form/expense-event-form.component';

const EVENT_TYPE_LABELS: Record<EventTypeName, string> = {
	refuel: 'Заправка',
	photo: 'Фото',
	service: 'Техобслуживание',
	wash: 'Мойка',
	expense: 'Расход',
};

@Component({
	selector: 'app-add-event',
	templateUrl: './add-event.component.html',
	styleUrls: ['./add-event.component.scss'],
	standalone: true,
	imports: [
		FormsModule,
		RouterLink,
		IonHeader,
		IonToolbar,
		IonTitle,
		IonContent,
		IonButton,
		IonButtons,
		IonBackButton,
		IonItem,
		IonLabel,
		IonList,
		IonIcon,
		RefuelEventFormComponent,
		PhotoEventFormComponent,
		ServiceEventFormComponent,
		WashEventFormComponent,
		ExpenseEventFormComponent,
	],
})
export class AddEventPage implements OnInit {
	private readonly route = inject(ActivatedRoute);
	private readonly router = inject(Router);
	private readonly carService = inject(CarService);
	private readonly eventService = inject(EventService);
	private readonly storageService = inject(StorageService);
	private readonly modalCtrl = inject(ModalController);
	private readonly destroyRef = inject(DestroyRef);

	/** Передаётся при открытии как модал (ModalController). */
	readonly carIdInput = input<string>('');

	/** Режим модала: определяем по факту открытия через ModalController (без componentProps, чтобы не перезаписать сигнал). */
	private readonly isModalFlag = signal(false);
	/** carId, переданный при открытии модала (ключ vehicleId в componentProps, чтобы не перезаписывать carId). */
	private readonly carIdFromModal = signal('');
	/** Пробег авто, переданный при открытии модала (ключ vehicleOdometerKm в componentProps, чтобы не перезаписывать сигнал). */
	private readonly odometerFromModal = signal<number | null>(null);
	private readonly loadedOdometerKm = signal<number | null>(null);
	readonly carId = computed(
		() => this.carIdFromModal() || this.carIdInput() || (this.route.snapshot.queryParamMap.get('carId') ?? '')
	);
	readonly suggestedOdometerKm = computed<number | null>(() => this.odometerFromModal() ?? this.loadedOdometerKm());
	readonly isModal = computed(() => this.isModalFlag());
	readonly eventTypes = signal<EventType[]>([]);
	readonly eventTypesError = signal<string | null>(null);
	readonly selectedType = signal<EventTypeName | null>(null);
	readonly isLoading = signal(false);
	readonly isUploadingPhoto = signal(false);
	readonly errorMessage = signal<string | null>(null);

	readonly currentPayload = signal<EventFormPayload | null>(null);
	readonly formValid = signal(false);

	readonly typeLabels = EVENT_TYPE_LABELS;
	readonly noCarId = computed(() => !this.carId());

	private readonly editEventSignal = signal<CarEvent | null>(null);
	readonly isEditMode = computed(() => this.editEventSignal() !== null);

	readonly canSubmit = computed(() => this.formValid() && !this.isLoading() && !this.isUploadingPhoto());

	public async ngOnInit(): Promise<void> {
		const editRaw: unknown = (this as Record<string, unknown>)['editEvent'];
		if (editRaw !== null && typeof editRaw === 'object' && 'id' in editRaw && 'carId' in editRaw) {
			const ev: CarEvent = editRaw as CarEvent;
			this.editEventSignal.set(ev);
			this.selectedType.set(ev.eventTypeName);
			this.carIdFromModal.set(ev.carId);
			this.isModalFlag.set(true);
		}
		const top = await this.modalCtrl.getTop();
		if (top !== null) {
			this.isModalFlag.set(true);
			const vehicleId = (this as Record<string, unknown>)['vehicleId'];
			if (typeof vehicleId === 'string' && !this.editEventSignal()) {
				this.carIdFromModal.set(vehicleId);
			}
			const rawSuggestedOdometer: unknown = (this as Record<string, unknown>)['vehicleOdometerKm'];
			if (
				typeof rawSuggestedOdometer === 'number' &&
				Number.isFinite(rawSuggestedOdometer) &&
				rawSuggestedOdometer >= 0
			) {
				this.odometerFromModal.set(rawSuggestedOdometer);
			}
		}
		const resolvedCarId: string = this.carId();
		if (!this.editEventSignal() && this.suggestedOdometerKm() === null && resolvedCarId !== '') {
			this.loadSuggestedOdometer(resolvedCarId);
		}
		this.eventService
			.getEventTypes()
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe({
				next: ({ data, error }) => {
					if (error) {
						this.eventTypesError.set(error);
						return;
					}
					this.eventTypes.set(data ?? []);
					this.eventTypesError.set(null);
				},
				error: (err: Error) => this.eventTypesError.set(err.message ?? 'Ошибка загрузки типов'),
			});
	}

	protected selectType(type: EventTypeName): void {
		this.selectedType.set(type);
		this.errorMessage.set(null);
		this.currentPayload.set(null);
		this.formValid.set(false);
	}

	protected onFormPayload(change: EventFormPayloadChange): void {
		this.currentPayload.set(change.payload);
		this.formValid.set(change.valid);
	}

	protected initialEventForForm(): CarEvent | null {
		const ev: CarEvent | null = this.editEventSignal();
		const type: EventTypeName | null = this.selectedType();
		if (ev === null || type === null || ev.eventTypeName !== type) {
			return null;
		}
		return ev;
	}

	protected onSubmit(): void {
		const type = this.selectedType();
		const payload = this.currentPayload();
		if (!type || !this.carId() || !payload || !this.formValid()) return;

		this.errorMessage.set(null);

		const editing: CarEvent | null = this.editEventSignal();
		if (editing !== null) {
			if (payload.file) {
				this.isUploadingPhoto.set(true);
				this.uploadAndUpdate(type, payload, editing);
				return;
			}
			this.updateEventFromPayload(type, payload, editing, null);
			return;
		}

		if (payload.file) {
			this.isUploadingPhoto.set(true);
			this.uploadAndCreate(type, payload);
			return;
		}
		this.createEvent(type, payload, null);
	}

	private uploadAndUpdate(type: EventTypeName, payload: EventFormPayload, oldEvent: CarEvent): void {
		const file = payload.file;
		if (!file) {
			this.updateEventFromPayload(type, payload, oldEvent, null);
			return;
		}
		const fileExtension = file.name.split('.').pop() ?? 'jpg';
		const storagePath = `${oldEvent.carId}/${crypto.randomUUID()}.${fileExtension}`;

		this.storageService
			.upload(BUCKET_EVENTS, storagePath, file)
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe({
				next: ({ url, error }) => {
					this.isUploadingPhoto.set(false);
					if (error) {
						this.errorMessage.set(error);
						return;
					}
					this.updateEventFromPayload(type, payload, oldEvent, url ?? null);
				},
				error: (err: Error) => {
					this.isUploadingPhoto.set(false);
					this.errorMessage.set(err.message ?? 'Ошибка загрузки фото');
				},
			});
	}

	private updateEventFromPayload(
		type: EventTypeName,
		payload: EventFormPayload,
		oldEvent: CarEvent,
		uploadedImageUrl: string | null
	): void {
		this.isLoading.set(true);
		const date: Date = payload.date ?? oldEvent.date;
		const odometer = payload.odometer ?? null;
		const notes = payload.notes ?? null;
		const cost = payload.cost ?? null;
		const metadata: Record<string, unknown> = { ...payload.metadata };
		if (uploadedImageUrl !== null && (type === 'photo' || type === 'wash' || type === 'service')) {
			metadata['imageUrl'] = uploadedImageUrl;
		}
		const finalImageUrl: string | null =
			typeof metadata['imageUrl'] === 'string' && metadata['imageUrl'].length > 0
				? (metadata['imageUrl'] as string)
				: null;

		this.eventService
			.updateEvent(oldEvent.id, {
				eventTypeName: type,
				date,
				odometer,
				notes,
				cost,
				metadata,
			})
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe({
				next: ({ error }) => {
					this.isLoading.set(false);
					if (error) {
						this.errorMessage.set(error);
						return;
					}
					this.removeOldStorageIfChanged(oldEvent, finalImageUrl);
					this.navigateBack(oldEvent.carId);
				},
				error: (err: Error) => {
					this.isLoading.set(false);
					this.errorMessage.set(err.message ?? 'Ошибка сохранения');
				},
			});
	}

	private removeOldStorageIfChanged(oldEvent: CarEvent, newPublicUrl: string | null): void {
		const oldPath: string | null = getEventImageStoragePath(oldEvent);
		const newPath: string | null = newPublicUrl !== null ? getEventsBucketPathFromPublicUrl(newPublicUrl) : null;
		if (oldPath !== null && oldPath !== newPath) {
			this.storageService.remove(BUCKET_EVENTS, oldPath).pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
		}
	}

	private uploadAndCreate(type: EventTypeName, payload: EventFormPayload): void {
		const file = payload.file;
		if (!file) {
			this.createEvent(type, payload, null);
			return;
		}
		const fileExtension = file.name.split('.').pop() ?? 'jpg';
		const storagePath = `${this.carId()}/${crypto.randomUUID()}.${fileExtension}`;

		this.storageService
			.upload(BUCKET_EVENTS, storagePath, file)
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe({
				next: ({ url, error }) => {
					this.isUploadingPhoto.set(false);
					if (error) {
						this.errorMessage.set(error);
						return;
					}
					this.createEvent(type, payload, url ?? null);
				},
				error: (err: Error) => {
					this.isUploadingPhoto.set(false);
					this.errorMessage.set(err.message ?? 'Ошибка загрузки фото');
				},
			});
	}

	private createEvent(type: EventTypeName, payload: EventFormPayload, imageUrl: string | null): void {
		this.isLoading.set(true);

		const date = payload.date ?? new Date();
		const odometer = payload.odometer ?? null;
		const notes = payload.notes ?? null;
		const cost = payload.cost ?? null;
		const metadata = { ...payload.metadata };
		if (imageUrl && (type === 'photo' || type === 'wash' || type === 'service')) {
			metadata['imageUrl'] = imageUrl;
		}

		const carIdToUse: string = this.carId();
		const dto: CreateEventDto = {
			carId: carIdToUse,
			eventTypeName: type,
			date,
			odometer,
			notes,
			cost,
			metadata,
		};

		this.eventService
			.createEvent(dto)
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe({
				next: ({ data, error }) => {
					this.isLoading.set(false);
					if (error) {
						this.errorMessage.set(error);
						return;
					}
					if (data) {
						this.navigateBack(carIdToUse);
					}
				},
				error: (err: Error) => {
					this.isLoading.set(false);
					this.errorMessage.set(err.message ?? 'Ошибка сохранения');
				},
			});
	}

	private navigateBack(carIdFromSave?: string): void {
		const idToUse: string = carIdFromSave ?? this.carId();
		if (this.isModal()) {
			void this.modalCtrl.dismiss({ carId: idToUse }, 'saved');
			return;
		}
		if (idToUse) {
			void this.router.navigate(['/tabs/garage', 'car', idToUse], { replaceUrl: true });
		} else {
			void this.router.navigate(['/tabs/garage'], { replaceUrl: true });
		}
	}

	/** Закрывает модал (только в режиме модала). */
	protected dismissModal(): void {
		void this.modalCtrl.dismiss(null, 'cancel');
	}

	protected backToTypeSelection(): void {
		if (this.editEventSignal() !== null) {
			return;
		}
		this.selectedType.set(null);
		this.currentPayload.set(null);
		this.formValid.set(false);
		this.errorMessage.set(null);
	}

	private loadSuggestedOdometer(carId: string): void {
		forkJoin({
			car: this.carService.getCarById(carId),
			events: this.eventService.getEventsByCarId(carId),
		})
			.pipe(take(1), takeUntilDestroyed(this.destroyRef))
			.subscribe(({ car, events }) => {
				const odometerKm: number | null = getCurrentOdometerKm(car.data?.initialMileage, events.data ?? []);
				this.loadedOdometerKm.set(odometerKm);
			});
	}
}
