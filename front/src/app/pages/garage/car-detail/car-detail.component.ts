import { Component, inject, signal, DestroyRef, computed } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { forkJoin } from 'rxjs';
import { startWith, take, exhaustMap, finalize } from 'rxjs/operators';
import type { RefresherCustomEvent } from '@ionic/angular';
import { SettingsService } from '../../../services/settings.service';
import { displayDistanceToKilometers, formatDistance } from '../../../utils/units-format.util';
import {
	IonHeader,
	IonToolbar,
	IonContent,
	IonRefresher,
	IonRefresherContent,
	IonButton,
	IonBackButton,
	IonButtons,
	IonImg,
	IonItem,
	IonLabel,
	IonList,
	IonSpinner,
	IonIcon,
	IonFab,
	IonFabButton,
	IonNote,
	ActionSheetController,
	ModalController,
	AlertController,
} from '@ionic/angular/standalone';
import { CarService } from '../../../services/car.service';
import { EventService } from '../../../services/event.service';
import { ReminderService } from '../../../services/reminder.service';
import { ServiceHistoryPdfService } from '../../../services/service-history-pdf.service';
import { ShareService } from '../../../services/share.service';
import type { Car } from '../../../models/car.model';
import type { CarEvent } from '../../../models/event.model';
import type { CarReminder } from '../../../models/reminder.model';
import { EventCardComponent } from '../../../shared/event-card/event-card.component';
import { EmptyStateComponent } from '../../../shared/empty-state/empty-state.component';
import { AiInsightsComponent } from '../../../shared/ai-insights/ai-insights.component';
import { type StatsPeriod } from '../../../models/stats.model';
import {
	formatReminderDueLabel,
	getCurrentOdometerKm,
	getReminderStatus,
	REMINDER_KIND_LABELS,
	REMINDER_STATUS_LABELS,
	sortActiveReminders,
	type ReminderStatus,
} from '../../../utils/reminder.util';
import { AddEventPage } from '../add-event/add-event.component';
import { ReminderFormPage } from '../reminder-form/reminder-form.component';

@Component({
	selector: 'app-car-detail',
	templateUrl: './car-detail.component.html',
	styleUrls: ['./car-detail.component.scss'],
	standalone: true,
	imports: [
		RouterLink,
		IonHeader,
		IonToolbar,
		IonContent,
		IonRefresher,
		IonRefresherContent,
		IonButton,
		IonBackButton,
		IonButtons,
		IonImg,
		IonItem,
		IonLabel,
		IonList,
		IonSpinner,
		EventCardComponent,
		EmptyStateComponent,
		AiInsightsComponent,
		IonIcon,
		IonFab,
		IonFabButton,
		IonNote,
	],
})
export class CarDetailPage {
	private readonly route = inject(ActivatedRoute);
	private readonly carService = inject(CarService);
	private readonly eventService = inject(EventService);
	private readonly reminderService = inject(ReminderService);
	private readonly serviceHistoryPdf = inject(ServiceHistoryPdfService);
	private readonly shareService = inject(ShareService);
	private readonly destroyRef = inject(DestroyRef);
	private readonly actionSheetCtrl = inject(ActionSheetController);
	private readonly modalCtrl = inject(ModalController);
	private readonly alertCtrl = inject(AlertController);
	private readonly settings = inject(SettingsService);

	protected readonly carId = this.route.snapshot.paramMap.get('id') ?? '';
	protected readonly insightsPeriod: StatsPeriod = {
		preset: 'last90days',
		dateFrom: null,
		dateTo: null,
	};
	readonly car = signal<Car | null>(null);
	readonly events = signal<CarEvent[]>([]);
	readonly reminders = signal<CarReminder[]>([]);
	readonly isLoading = signal(true);
	readonly eventsLoading = signal(true);
	readonly remindersLoading = signal(true);
	readonly error = signal<string | null>(null);
	readonly eventsError = signal<string | null>(null);
	readonly remindersError = signal<string | null>(null);
	readonly kindLabels = REMINDER_KIND_LABELS;
	readonly statusLabels = REMINDER_STATUS_LABELS;

	readonly currentOdometerKm = computed((): number | null => {
		return getCurrentOdometerKm(this.car()?.initialMileage, this.events());
	});

	readonly sortedReminders = computed((): CarReminder[] => {
		return sortActiveReminders(this.reminders(), new Date(), this.currentOdometerKm());
	});

	readonly carTitle = computed((): string => {
		const currentCar = this.car();
		if (!currentCar) return 'Автомобиль';
		const parts: string[] = [currentCar.brand, currentCar.model];
		if (currentCar.year !== null && currentCar.year !== undefined) {
			parts.push(String(currentCar.year));
		}
		return parts.join(' ');
	});

	readonly shareInProgress = signal(false);
	readonly pdfInProgress = signal(false);

	public constructor() {
		if (this.carId) {
			this.carService
				.getCarById(this.carId)
				.pipe(takeUntilDestroyed(this.destroyRef))
				.subscribe(({ data, error }) => {
					this.isLoading.set(false);
					this.car.set(data ?? null);
					this.error.set(error ?? null);
				});

			this.eventService.carEventsRefresh$
				.pipe(
					startWith(undefined),
					exhaustMap(() => this.eventService.getEventsByCarId(this.carId)),
					takeUntilDestroyed(this.destroyRef)
				)
				.subscribe(({ data, error }) => {
					this.eventsLoading.set(false);
					this.events.set(data ?? []);
					this.eventsError.set(error ?? null);
				});

			this.refreshReminders();
		} else {
			this.isLoading.set(false);
			this.eventsLoading.set(false);
			this.remindersLoading.set(false);
		}
	}

	public async shareCar(): Promise<void> {
		const currentCar = this.car();
		if (!currentCar || this.shareInProgress()) return;
		this.shareInProgress.set(true);
		try {
			await this.shareService.shareCarCard(currentCar, this.events());
		} catch (err) {
			console.error('Share failed', err);
		} finally {
			this.shareInProgress.set(false);
		}
	}

	/** Открывает меню выбора режима PDF сервисной истории («Без фото» / «С фото»). */
	public async openServiceHistoryPdfSheet(): Promise<void> {
		const currentCar: Car | null = this.car();
		if (currentCar === null || this.pdfInProgress()) {
			return;
		}

		const actionSheet: HTMLIonActionSheetElement = await this.actionSheetCtrl.create({
			header: 'PDF сервисной истории',
			buttons: [
				{
					text: 'Без фото',
					handler: (): void => {
						void this.exportServiceHistoryPdf(false);
					},
				},
				{
					text: 'С фото',
					handler: (): void => {
						void this.exportServiceHistoryPdf(true);
					},
				},
				{ text: 'Отмена', role: 'cancel' },
			],
		});
		await actionSheet.present();
	}

	/** Открывает экран «Добавить событие» как модал (снизу, по iOS HIG). */
	public async openAddEventModal(): Promise<void> {
		const presentingElement = document.querySelector('ion-tabs ion-router-outlet') as HTMLElement;
		const modal = await this.modalCtrl.create({
			component: AddEventPage,
			componentProps: {
				vehicleId: this.carId,
				vehicleOdometerKm: this.currentOdometerKm(),
			},
			presentingElement: presentingElement ?? undefined,
			breakpoints: [0, 0.5, 1],
			initialBreakpoint: 1,
			backdropBreakpoint: 0.5,
		});
		await modal.present();
		const { data, role } = await modal.onWillDismiss();
		if (role === 'saved' && data?.carId && this.carId === data.carId) {
			this.refreshCarEvents();
		}
	}

	/** Редактирование события (модал с формой). */
	public async openEditEventModal(ev: CarEvent): Promise<void> {
		const presentingElement = document.querySelector('ion-tabs ion-router-outlet') as HTMLElement;
		const modal = await this.modalCtrl.create({
			component: AddEventPage,
			componentProps: {
				vehicleId: this.carId,
				editEvent: ev,
			},
			presentingElement: presentingElement ?? undefined,
			breakpoints: [0, 0.5, 1],
			initialBreakpoint: 1,
			backdropBreakpoint: 0.5,
		});
		await modal.present();
		const { data, role } = await modal.onWillDismiss();
		if (role === 'saved' && data?.carId && this.carId === data.carId) {
			this.refreshCarEvents();
		}
	}

	protected formatMileage(kilometers: number): string {
		return formatDistance(kilometers, this.settings.distanceUnit());
	}

	protected reminderStatus(reminder: CarReminder): ReminderStatus {
		return getReminderStatus(reminder, new Date(), this.currentOdometerKm());
	}

	protected reminderDueLabel(reminder: CarReminder): string {
		return formatReminderDueLabel(reminder, this.settings.distanceUnit(), this.currentOdometerKm());
	}

	protected async openAddReminderModal(): Promise<void> {
		await this.openReminderModal(null);
	}

	protected async openEditReminderModal(reminder: CarReminder): Promise<void> {
		await this.openReminderModal(reminder);
	}

	protected async completeReminder(reminder: CarReminder): Promise<void> {
		const currentOdometerKm: number | null = this.currentOdometerKm();
		if (reminder.repeatKm !== null && currentOdometerKm === null) {
			await this.askOdometerAndComplete(reminder);
			return;
		}
		this.submitReminderCompletion(reminder, currentOdometerKm);
	}

	protected onPullRefresh(event: RefresherCustomEvent): void {
		if (!this.carId) {
			void event.target.complete();
			return;
		}
		forkJoin({
			car: this.carService.getCarById(this.carId),
			events: this.eventService.getEventsByCarId(this.carId),
			reminders: this.reminderService.getActiveRemindersByCarId(this.carId),
		})
			.pipe(
				take(1),
				finalize(() => {
					void event.target.complete();
				}),
				takeUntilDestroyed(this.destroyRef)
			)
			.subscribe(({ car, events, reminders }) => {
				this.car.set(car.data ?? null);
				this.error.set(car.error ?? null);
				this.events.set(events.data ?? []);
				this.eventsError.set(events.error ?? null);
				this.reminders.set(reminders.data ?? []);
				this.remindersError.set(reminders.error ?? null);
			});
	}

	protected onDeleteCarEvent(ev: CarEvent): void {
		this.eventService
			.deleteEventWithStorageCleanup(ev)
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe({
				next: async ({ error }) => {
					if (error) {
						const alert = await this.alertCtrl.create({
							header: 'Не удалось удалить',
							message: error,
							buttons: ['OK'],
						});
						await alert.present();
						return;
					}
					this.refreshCarEvents();
				},
				error: async (err: Error) => {
					const alert = await this.alertCtrl.create({
						header: 'Ошибка',
						message: err.message ?? 'Не удалось удалить событие',
						buttons: ['OK'],
					});
					await alert.present();
				},
			});
	}

	private async exportServiceHistoryPdf(includePhotos: boolean): Promise<void> {
		const currentCar: Car | null = this.car();
		if (currentCar === null || this.pdfInProgress()) {
			return;
		}
		this.pdfInProgress.set(true);
		try {
			await this.serviceHistoryPdf.shareServiceHistoryPdf(currentCar, this.events(), { includePhotos });
		} catch (error: unknown) {
			console.error('Service history PDF export failed', error);
			const failAlert: HTMLIonAlertElement = await this.alertCtrl.create({
				header: 'Не удалось собрать PDF',
				message: 'Попробуйте ещё раз или выберите режим без фото.',
				buttons: ['OK'],
			});
			await failAlert.present();
		} finally {
			this.pdfInProgress.set(false);
		}
	}

	private refreshCarEvents(): void {
		if (!this.carId) return;
		this.eventService
			.getEventsByCarId(this.carId)
			.pipe(take(1))
			.subscribe(({ data: eventsData }) => {
				this.events.set(eventsData ?? []);
			});
	}

	private refreshReminders(): void {
		if (!this.carId) return;
		this.reminderService
			.getActiveRemindersByCarId(this.carId)
			.pipe(take(1), takeUntilDestroyed(this.destroyRef))
			.subscribe(({ data, error }) => {
				this.remindersLoading.set(false);
				this.reminders.set(data ?? []);
				this.remindersError.set(error ?? null);
			});
	}

	private async openReminderModal(reminder: CarReminder | null): Promise<void> {
		const presentingElement = document.querySelector('ion-tabs ion-router-outlet') as HTMLElement;
		const modal = await this.modalCtrl.create({
			component: ReminderFormPage,
			componentProps: {
				vehicleId: this.carId,
				editReminder: reminder,
			},
			presentingElement: presentingElement ?? undefined,
			breakpoints: [0, 0.5, 1],
			initialBreakpoint: 1,
			backdropBreakpoint: 0.5,
		});
		await modal.present();
		const { role } = await modal.onWillDismiss();
		if (role === 'saved') {
			this.refreshReminders();
		}
	}

	private async askOdometerAndComplete(reminder: CarReminder): Promise<void> {
		const alert = await this.alertCtrl.create({
			header: 'Текущий пробег',
			message: 'Чтобы сдвинуть срок по километрам, укажите пробег сейчас.',
			inputs: [
				{
					name: 'odometer',
					type: 'number',
					placeholder: this.settings.distanceUnit() === 'mi' ? 'мили' : 'км',
					min: 0,
				},
			],
			buttons: [
				{ text: 'Отмена', role: 'cancel' },
				{
					text: 'Сделано',
					handler: (alertData: { odometer?: string }) => {
						const displayValue: number = Number(alertData.odometer);
						if (!Number.isFinite(displayValue) || displayValue < 0) {
							return false;
						}
						const completedOdometerKm: number = displayDistanceToKilometers(
							displayValue,
							this.settings.distanceUnit()
						);
						this.submitReminderCompletion(reminder, completedOdometerKm);
						return true;
					},
				},
			],
		});
		await alert.present();
	}

	private submitReminderCompletion(reminder: CarReminder, completedOdometerKm: number | null): void {
		this.reminderService
			.completeReminder(reminder, {
				completedAt: new Date(),
				completedOdometerKm,
			})
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe({
				next: async ({ error }) => {
					if (error !== null) {
						const failAlert = await this.alertCtrl.create({
							header: 'Не удалось отметить',
							message: error,
							buttons: ['OK'],
						});
						await failAlert.present();
						return;
					}
					this.refreshReminders();
				},
				error: async (err: Error) => {
					const failAlert = await this.alertCtrl.create({
						header: 'Ошибка',
						message: err.message ?? 'Не удалось отметить срок',
						buttons: ['OK'],
					});
					await failAlert.present();
				},
			});
	}
}
