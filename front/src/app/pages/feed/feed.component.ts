import { Component, inject, signal, computed, DestroyRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { merge } from 'rxjs';
import { exhaustMap, filter, map, distinctUntilChanged, startWith, take, finalize } from 'rxjs/operators';
import type { RefresherCustomEvent } from '@ionic/angular';
import {
	AlertController,
	IonHeader,
	IonToolbar,
	IonTitle,
	IonContent,
	IonSpinner,
	IonItem,
	IonLabel,
	IonRefresher,
	IonRefresherContent,
	IonButtons,
	IonButton,
	IonIcon,
	IonBadge,
	ModalController,
} from '@ionic/angular/standalone';
import { EventService } from '../../services/event.service';
import { AuthService } from '../../services/auth.service';
import { FeedFilterService } from '../../services/feed-filter.service';
import { EventCardComponent } from '../../shared/event-card/event-card.component';
import { EmptyStateComponent } from '../../shared/empty-state/empty-state.component';
import type { CarEvent } from '../../models/event.model';
import { AddEventPage } from '../garage/add-event/add-event.component';
import { FeedFilterModalComponent } from './feed-filter-modal/feed-filter-modal.component';

/** Событие в ленте с опциональной подписью автомобиля. */
export type FeedEventItem = CarEvent & {
	carSummary?: { brand: string; model: string; year?: number | null };
};

@Component({
	selector: 'app-feed',
	templateUrl: './feed.component.html',
	styleUrls: ['./feed.component.scss'],
	standalone: true,
	imports: [
		IonHeader,
		IonToolbar,
		IonTitle,
		IonContent,
		IonRefresher,
		IonRefresherContent,
		IonSpinner,
		IonItem,
		IonLabel,
		IonButtons,
		IonButton,
		IonIcon,
		IonBadge,
		IonButton,
		EventCardComponent,
		EmptyStateComponent,
	],
})
export class FeedPage {
	private readonly eventService = inject(EventService);
	private readonly authService = inject(AuthService);
	private readonly feedFilterService = inject(FeedFilterService);
	private readonly destroyRef = inject(DestroyRef);
	private readonly modalCtrl = inject(ModalController);
	private readonly alertCtrl = inject(AlertController);

	readonly allEvents = signal<FeedEventItem[]>([]);
	readonly isLoading = signal(true);
	readonly error = signal<string | null>(null);

	readonly displayedEvents = computed(() => this.feedFilterService.filterEvents(this.allEvents()));
	readonly activeFilterCount = this.feedFilterService.activeFilterCount;
	readonly isFilteredEmpty = computed(() => this.allEvents().length > 0 && this.displayedEvents().length === 0);

	public constructor() {
		const authReady$ = this.authService.authState$.pipe(
			filter((authState) => !authState.isLoading),
			distinctUntilChanged((prev, next) => prev.user?.id === next.user?.id),
			map(() => undefined)
		);
		merge(this.eventService.carEventsRefresh$, authReady$)
			.pipe(
				startWith(),
				exhaustMap(() => this.eventService.getAllEventsForUser()),
				takeUntilDestroyed(this.destroyRef)
			)
			.subscribe(({ data, error }) => {
				this.isLoading.set(false);
				this.allEvents.set((data ?? []) as FeedEventItem[]);
				this.error.set(error ?? null);
			});
	}

	protected onPullRefresh(event: RefresherCustomEvent): void {
		this.eventService
			.getAllEventsForUser()
			.pipe(
				take(1),
				finalize(() => {
					void event.target.complete();
				}),
				takeUntilDestroyed(this.destroyRef)
			)
			.subscribe(({ data, error }) => {
				this.allEvents.set((data ?? []) as FeedEventItem[]);
				this.error.set(error ?? null);
			});
	}

	protected getCarLabel(event: FeedEventItem): string | null {
		const summary = event.carSummary;
		if (!summary) return null;
		const parts: string[] = [summary.brand, summary.model];
		if (summary.year !== null && summary.year !== undefined) parts.push(String(summary.year));
		return parts.join(' ').trim() || null;
	}

	protected async openFilterModal(): Promise<void> {
		const presentingElement: HTMLElement | null = document.querySelector('ion-tabs ion-router-outlet');
		const modal = await this.modalCtrl.create({
			component: FeedFilterModalComponent,
			cssClass: 'feed-filter-sheet-modal',
			presentingElement: presentingElement ?? undefined,
			breakpoints: [0, 0.5, 0.92, 1],
			initialBreakpoint: 0.92,
			backdropBreakpoint: 0.5,
		});
		await modal.present();
	}

	protected async resetFilters(): Promise<void> {
		await this.feedFilterService.resetFilter();
	}

	protected async onEditEvent(ev: CarEvent): Promise<void> {
		const presentingElement: HTMLElement | null = document.querySelector('ion-tabs ion-router-outlet');
		const modal = await this.modalCtrl.create({
			component: AddEventPage,
			componentProps: {
				vehicleId: ev.carId,
				editEvent: ev,
			},
			presentingElement: presentingElement ?? undefined,
			breakpoints: [0, 0.5, 1],
			initialBreakpoint: 1,
			backdropBreakpoint: 0.5,
		});
		await modal.present();
	}

	protected onDeleteEvent(ev: CarEvent): void {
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
					}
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
}
