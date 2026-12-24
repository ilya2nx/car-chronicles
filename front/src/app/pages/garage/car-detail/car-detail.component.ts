import { Component, inject, signal, DestroyRef, computed } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { forkJoin } from 'rxjs';
import { startWith, take, exhaustMap, finalize } from 'rxjs/operators';
import type { RefresherCustomEvent } from '@ionic/angular';
import { SettingsService } from '../../../services/settings.service';
import { formatDistance } from '../../../utils/units-format.util';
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
	ModalController,
	AlertController,
} from '@ionic/angular/standalone';
import { CarService } from '../../../services/car.service';
import { EventService } from '../../../services/event.service';
import { ShareService } from '../../../services/share.service';
import type { Car } from '../../../models/car.model';
import type { CarEvent } from '../../../models/event.model';
import { EventCardComponent } from '../../../shared/event-card/event-card.component';
import { EmptyStateComponent } from '../../../shared/empty-state/empty-state.component';
import { AiInsightsComponent } from '../../../shared/ai-insights/ai-insights.component';
import { type StatsPeriod } from '../../../models/stats.model';
import { AddEventPage } from '../add-event/add-event.component';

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
	],
})
export class CarDetailPage {
	private readonly route = inject(ActivatedRoute);
	private readonly carService = inject(CarService);
	private readonly eventService = inject(EventService);
	private readonly shareService = inject(ShareService);
	private readonly destroyRef = inject(DestroyRef);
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
	readonly isLoading = signal(true);
	readonly eventsLoading = signal(true);
	readonly error = signal<string | null>(null);
	readonly eventsError = signal<string | null>(null);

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

	/** Открывает экран «Добавить событие» как модал (снизу, по iOS HIG). */
	public async openAddEventModal(): Promise<void> {
		const presentingElement = document.querySelector('ion-tabs ion-router-outlet') as HTMLElement;
		const modal = await this.modalCtrl.create({
			component: AddEventPage,
			componentProps: {
				vehicleId: this.carId,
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

	protected onPullRefresh(event: RefresherCustomEvent): void {
		if (!this.carId) {
			void event.target.complete();
			return;
		}
		forkJoin({
			car: this.carService.getCarById(this.carId),
			events: this.eventService.getEventsByCarId(this.carId),
		})
			.pipe(
				take(1),
				finalize(() => {
					void event.target.complete();
				}),
				takeUntilDestroyed(this.destroyRef)
			)
			.subscribe(({ car, events }) => {
				this.car.set(car.data ?? null);
				this.error.set(car.error ?? null);
				this.events.set(events.data ?? []);
				this.eventsError.set(events.error ?? null);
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

	private refreshCarEvents(): void {
		if (!this.carId) return;
		this.eventService
			.getEventsByCarId(this.carId)
			.pipe(take(1))
			.subscribe(({ data: eventsData }) => {
				this.events.set(eventsData ?? []);
			});
	}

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
		} else {
			this.isLoading.set(false);
			this.eventsLoading.set(false);
		}
	}
}
