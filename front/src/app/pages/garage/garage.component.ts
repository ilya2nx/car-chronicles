import { Component, inject, signal, DestroyRef } from '@angular/core';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { take, finalize } from 'rxjs/operators';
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
import { SettingsService } from '../../services/settings.service';
import type { Car } from '../../models/car.model';
import { EmptyStateComponent } from '../../shared/empty-state/empty-state.component';
import { formatDistance } from '../../utils/units-format.util';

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
	private readonly settings = inject(SettingsService);
	private readonly destroyRef = inject(DestroyRef);

	readonly cars = signal<Car[]>([]);
	readonly isLoading = signal(true);
	readonly error = signal<string | null>(null);

	public constructor() {
		this.carService
			.getCars()
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe(({ data, error }) => {
				this.isLoading.set(false);
				this.cars.set(data ?? []);
				this.error.set(error ?? null);
			});
	}

	protected onPullRefresh(event: RefresherCustomEvent): void {
		this.carService
			.getCars()
			.pipe(
				take(1),
				finalize(() => {
					void event.target.complete();
				}),
				takeUntilDestroyed(this.destroyRef)
			)
			.subscribe(({ data, error }) => {
				this.cars.set(data ?? []);
				this.error.set(error ?? null);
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
}
