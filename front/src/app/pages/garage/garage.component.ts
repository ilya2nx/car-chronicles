import { Component, inject, signal, DestroyRef } from '@angular/core';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { forkJoin } from 'rxjs';
import { take, finalize, startWith, switchMap } from 'rxjs/operators';
import type { RefresherCustomEvent } from '@ionic/angular';
import {
	IonHeader,
	IonToolbar,
	IonTitle,
	IonContent,
	IonRefresher,
	IonRefresherContent,
	IonButton,
	IonCard,
	IonCardHeader,
	IonCardTitle,
	IonCardSubtitle,
	IonImg,
	IonSpinner,
	IonItem,
	IonLabel,
} from '@ionic/angular/standalone';
import { CarService } from '../../services/car.service';
import { EventService } from '../../services/event.service';
import { ReminderService } from '../../services/reminder.service';
import { SettingsService } from '../../services/settings.service';
import type { Car } from '../../models/car.model';
import type { CarEvent } from '../../models/event.model';
import type { CarReminder } from '../../models/reminder.model';
import { EmptyStateComponent } from '../../shared/empty-state/empty-state.component';
import { formatDistance } from '../../utils/units-format.util';
import { formatGarageReminderLine, getCurrentOdometerKm, pickNearestReminder } from '../../utils/reminder.util';

@Component({
	selector: 'app-garage',
	templateUrl: './garage.component.html',
	styleUrls: ['./garage.component.scss'],
	standalone: true,
	imports: [
		RouterLink,
		IonHeader,
		IonToolbar,
		IonTitle,
		IonContent,
		IonRefresher,
		IonRefresherContent,
		IonButton,
		IonCard,
		IonCardHeader,
		IonCardTitle,
		IonCardSubtitle,
		IonImg,
		IonSpinner,
		IonItem,
		IonLabel,
		EmptyStateComponent,
	],
})
export class GaragePage {
	private readonly carService = inject(CarService);
	private readonly eventService = inject(EventService);
	private readonly reminderService = inject(ReminderService);
	private readonly settings = inject(SettingsService);
	private readonly destroyRef = inject(DestroyRef);

	readonly cars = signal<Car[]>([]);
	readonly reminders = signal<CarReminder[]>([]);
	readonly events = signal<CarEvent[]>([]);
	readonly isLoading = signal(true);
	readonly error = signal<string | null>(null);

	public constructor() {
		this.carService
			.getCars()
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe(({ data, error }) => {
				this.cars.set(data ?? []);
				this.error.set(error ?? null);
				this.loadRemindersAndEvents();
			});
		this.eventService.carEventsRefresh$
			.pipe(
				startWith(undefined),
				switchMap(() => this.eventService.getAllEventsForUser()),
				takeUntilDestroyed(this.destroyRef)
			)
			.subscribe(({ data }) => {
				this.events.set(data ?? []);
			});
	}

	protected onPullRefresh(event: RefresherCustomEvent): void {
		forkJoin({
			cars: this.carService.getCars().pipe(take(1)),
			reminders: this.reminderService.getActiveRemindersForUser().pipe(take(1)),
			events: this.eventService.getAllEventsForUser().pipe(take(1)),
		})
			.pipe(
				finalize(() => {
					void event.target.complete();
				}),
				takeUntilDestroyed(this.destroyRef)
			)
			.subscribe(({ cars, reminders, events }) => {
				this.cars.set(cars.data ?? []);
				this.reminders.set(reminders.data ?? []);
				this.events.set(events.data ?? []);
				this.error.set(cars.error ?? null);
				this.isLoading.set(false);
			});
	}

	/** MVP: 1 авто на пользователя. Показываем кнопку добавить только если авто нет */
	protected get canAddCar(): boolean {
		return this.cars().length === 0;
	}

	protected getCarTitle(car: Car): string {
		const parts: string[] = [car.brand, car.model];
		if (car.year) parts.push(String(car.year));
		return parts.join(' ');
	}

	protected formatMileage(kilometers: number): string {
		return formatDistance(kilometers, this.settings.distanceUnit());
	}

	protected nearestReminderLine(car: Car): string | null {
		const carReminders: CarReminder[] = this.reminders().filter(
			(reminder: CarReminder) => reminder.carId === car.id
		);
		const carEvents: CarEvent[] = this.events().filter((event: CarEvent) => event.carId === car.id);
		const currentOdometerKm: number | null = getCurrentOdometerKm(car.initialMileage, carEvents);
		const nearestReminder: CarReminder | null = pickNearestReminder(carReminders, new Date(), currentOdometerKm);
		if (nearestReminder === null) {
			return null;
		}
		return formatGarageReminderLine(nearestReminder, new Date(), currentOdometerKm, this.settings.distanceUnit());
	}

	private loadRemindersAndEvents(): void {
		forkJoin({
			reminders: this.reminderService.getActiveRemindersForUser().pipe(take(1)),
			events: this.eventService.getAllEventsForUser().pipe(take(1)),
		})
			.pipe(
				finalize(() => this.isLoading.set(false)),
				takeUntilDestroyed(this.destroyRef)
			)
			.subscribe(({ reminders, events }) => {
				this.reminders.set(reminders.data ?? []);
				this.events.set(events.data ?? []);
			});
	}
}
