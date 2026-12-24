import { Component, DestroyRef, computed, inject, signal, viewChildren } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { forkJoin, merge, type Observable } from 'rxjs';
import { distinctUntilChanged, exhaustMap, filter, finalize, map, startWith, take } from 'rxjs/operators';
import type { RefresherCustomEvent, SelectCustomEvent } from '@ionic/angular';
import {
	ActionSheetController,
	IonButton,
	IonButtons,
	IonCard,
	IonCardContent,
	IonCardHeader,
	IonContent,
	IonHeader,
	IonIcon,
	IonInput,
	IonItem,
	IonLabel,
	IonList,
	IonRefresher,
	IonRefresherContent,
	IonSelect,
	IonSelectOption,
	IonSpinner,
	IonTitle,
	IonToolbar,
	ToastController,
} from '@ionic/angular/standalone';
import { AuthService } from '../../services/auth.service';
import { CarService } from '../../services/car.service';
import { EventService } from '../../services/event.service';
import { SettingsService } from '../../services/settings.service';
import { ShareService } from '../../services/share.service';
import type { Car } from '../../models/car.model';
import type { CarEvent } from '../../models/event.model';
import {
	DEFAULT_STATS_PERIOD,
	STATS_PERIOD_OPTIONS,
	type StatsCalculationInput,
	type StatsPeriod,
	type StatsPeriodPreset,
	type VehicleStats,
} from '../../models/stats.model';
import { EmptyStateComponent } from '../../shared/empty-state/empty-state.component';
import { AiInsightsComponent } from '../../shared/ai-insights/ai-insights.component';
import { getCachedStatsView, type StatsViewData } from '../../utils/stats-cache.util';
import { buildStatsShareCollage, buildStatsShareText, type StatsShareCollage } from '../../utils/stats-share.util';
import { filterEventsForStats } from '../../utils/stats.util';
import { StatsBarChartComponent } from './stats-bar-chart/stats-bar-chart.component';
import { StatsDoughnutChartComponent } from './stats-doughnut-chart/stats-doughnut-chart.component';
import { StatsLineChartComponent } from './stats-line-chart/stats-line-chart.component';
import { formatDistance, formatMoney, getDistanceUnitLabel } from '../../utils/units-format.util';

interface StatsCard {
	label: string;
	value: string;
}

interface StatsLoadResult {
	cars: Car[];
	events: CarEvent[];
	error: string | null;
}

@Component({
	selector: 'app-stats',
	templateUrl: './stats.component.html',
	styleUrls: ['./stats.component.scss'],
	standalone: true,
	imports: [
		IonHeader,
		IonToolbar,
		IonTitle,
		IonButtons,
		IonButton,
		IonIcon,
		IonContent,
		IonRefresher,
		IonRefresherContent,
		IonSpinner,
		IonItem,
		IonLabel,
		IonList,
		IonSelect,
		IonSelectOption,
		IonInput,
		IonCard,
		IonCardHeader,
		IonCardContent,
		EmptyStateComponent,
		AiInsightsComponent,
		StatsLineChartComponent,
		StatsBarChartComponent,
		StatsDoughnutChartComponent,
	],
})
export class StatsPage {
	private readonly authService = inject(AuthService);
	private readonly carService = inject(CarService);
	private readonly eventService = inject(EventService);
	private readonly settings = inject(SettingsService);
	private readonly shareService = inject(ShareService);
	private readonly actionSheetCtrl = inject(ActionSheetController);
	private readonly toastCtrl = inject(ToastController);
	private readonly destroyRef = inject(DestroyRef);
	private readonly lineCharts = viewChildren(StatsLineChartComponent);
	private readonly barCharts = viewChildren(StatsBarChartComponent);
	private readonly doughnutCharts = viewChildren(StatsDoughnutChartComponent);

	readonly cars = signal<Car[]>([]);
	readonly events = signal<CarEvent[]>([]);
	readonly isLoading = signal(true);
	readonly error = signal<string | null>(null);
	readonly selectedCarId = signal<string | null>(null);
	readonly period = signal<StatsPeriod>({ ...DEFAULT_STATS_PERIOD });
	readonly periodOptions = STATS_PERIOD_OPTIONS;
	readonly shareInProgress = signal(false);

	readonly showCarSelector = computed(() => this.cars().length > 1);
	readonly statsInput = computed(
		(): StatsCalculationInput => ({
			carId: this.effectiveCarId(),
			period: this.period(),
			currency: this.settings.currency(),
			distanceUnit: this.settings.distanceUnit(),
		})
	);
	readonly statsView = computed((): StatsViewData => getCachedStatsView(this.events(), this.statsInput()));
	readonly stats = computed(() => this.statsView().stats);
	readonly scopedEventCount = computed(() => filterEventsForStats(this.events(), this.statsInput()).length);
	readonly metricCards = computed(() => this.buildMetricCards(this.stats()));
	readonly monthlySpendSeries = computed(() => this.statsView().monthlySpendSeries);
	readonly odometerSeries = computed(() => this.statsView().odometerSeries);
	readonly categorySpendSeries = computed(() => this.statsView().categorySpendSeries);
	readonly eventTypeShareSeries = computed(() => this.statsView().eventTypeShareSeries);
	readonly fuelConsumptionSeries = computed(() => this.statsView().fuelConsumptionSeries);
	readonly chartCurrency = computed(() => this.settings.currency());
	readonly chartDistanceUnit = computed(() => this.settings.distanceUnit());
	readonly canShareStats = computed(() => !this.isLoading() && this.error() === null && this.scopedEventCount() > 0);
	readonly insightCarId = computed((): string | null => this.effectiveCarId());
	private readonly shareCar = computed((): Car | null => {
		const carId: string | null = this.effectiveCarId();
		if (carId === null) {
			return null;
		}
		return this.cars().find((car: Car) => car.id === carId) ?? null;
	});

	public constructor() {
		const authReady$ = this.authService.authState$.pipe(
			filter((authState) => !authState.isLoading),
			distinctUntilChanged((previous, next) => previous.user?.id === next.user?.id),
			map(() => undefined)
		);
		merge(this.eventService.carEventsRefresh$, authReady$)
			.pipe(
				startWith(),
				exhaustMap(() => this.loadStatsData()),
				takeUntilDestroyed(this.destroyRef)
			)
			.subscribe((result: StatsLoadResult) => {
				this.isLoading.set(false);
				this.cars.set(result.cars);
				this.events.set(result.events);
				this.error.set(result.error);
			});
	}

	public ionViewDidEnter(): void {
		for (const chart of this.lineCharts()) {
			chart.resize();
		}
		for (const chart of this.barCharts()) {
			chart.resize();
		}
		for (const chart of this.doughnutCharts()) {
			chart.resize();
		}
	}

	protected async openShareFormatSheet(): Promise<void> {
		if (!this.canShareStats() || this.shareInProgress()) {
			return;
		}

		const shareSheet: HTMLIonActionSheetElement = await this.actionSheetCtrl.create({
			header: 'Поделиться статистикой',
			buttons: [
				{
					text: 'Текст',
					handler: (): void => {
						void this.shareStatsText();
					},
				},
				{
					text: 'Картинка',
					handler: (): void => {
						void this.shareStatsImage();
					},
				},
				{ text: 'Отмена', role: 'cancel' },
			],
		});
		await shareSheet.present();
	}

	protected onPullRefresh(event: RefresherCustomEvent): void {
		this.loadStatsData()
			.pipe(
				take(1),
				finalize(() => {
					void event.target.complete();
				}),
				takeUntilDestroyed(this.destroyRef)
			)
			.subscribe((result: StatsLoadResult) => {
				this.cars.set(result.cars);
				this.events.set(result.events);
				this.error.set(result.error);
			});
	}

	protected onCarChange(event: SelectCustomEvent): void {
		const carId: string | null = (event.detail.value as string | null) ?? null;
		this.selectedCarId.set(carId);
	}

	protected onPeriodChange(event: SelectCustomEvent): void {
		const preset: StatsPeriodPreset = event.detail.value as StatsPeriodPreset;
		this.period.update((current: StatsPeriod) => ({
			...current,
			preset,
		}));
	}

	protected onDateFromChange(value: string): void {
		this.period.update((current: StatsPeriod) => ({
			...current,
			dateFrom: value === '' ? null : value,
		}));
	}

	protected onDateToChange(value: string): void {
		this.period.update((current: StatsPeriod) => ({
			...current,
			dateTo: value === '' ? null : value,
		}));
	}

	protected getCarTitle(car: Car): string {
		const parts: string[] = [car.brand, car.model];
		if (car.year !== null && car.year !== undefined) {
			parts.push(String(car.year));
		}
		return parts.join(' ');
	}

	private async shareStatsText(): Promise<void> {
		this.shareInProgress.set(true);
		try {
			const text: string = buildStatsShareText({
				car: this.shareCar(),
				period: this.period(),
				stats: this.stats(),
				monthlySpendSeries: this.monthlySpendSeries(),
			});
			const shareResult: 'shared' | 'copied' = await this.shareService.shareStatsText(text);
			if (shareResult === 'copied') {
				await this.presentShareToast('Текст скопирован');
			}
		} catch (error: unknown) {
			console.error('Stats text share failed', error);
		} finally {
			this.shareInProgress.set(false);
		}
	}

	private async shareStatsImage(): Promise<void> {
		this.shareInProgress.set(true);
		try {
			const collage: StatsShareCollage = buildStatsShareCollage({
				car: this.shareCar(),
				period: this.period(),
				stats: this.stats(),
				monthlySpendSeries: this.monthlySpendSeries(),
			});
			await this.shareService.shareStatsImage(collage);
		} catch (error: unknown) {
			console.error('Stats image share failed', error);
		} finally {
			this.shareInProgress.set(false);
		}
	}

	private async presentShareToast(message: string): Promise<void> {
		const toast: HTMLIonToastElement = await this.toastCtrl.create({
			message,
			duration: 2000,
			position: 'bottom',
		});
		await toast.present();
	}

	private effectiveCarId(): string | null {
		const cars: Car[] = this.cars();
		if (cars.length === 1) {
			return cars[0].id;
		}
		return this.selectedCarId();
	}

	private loadStatsData(): Observable<StatsLoadResult> {
		return forkJoin({
			carsResult: this.carService.getCars().pipe(take(1)),
			eventsResult: this.eventService.getAllEventsForUser(),
		}).pipe(
			map(({ carsResult, eventsResult }) => ({
				cars: carsResult.data ?? [],
				events: eventsResult.data ?? [],
				error: carsResult.error ?? eventsResult.error,
			}))
		);
	}

	private buildMetricCards(stats: VehicleStats): StatsCard[] {
		const distanceUnitLabel: string = getDistanceUnitLabel(stats.distanceUnit);
		return [
			{ label: 'Всего потрачено', value: formatMoney(stats.totalSpent, stats.currency, 0) },
			{ label: 'Средний расход/мес', value: formatMoney(stats.averageMonthlySpend, stats.currency, 0) },
			{ label: 'Владение/мес', value: formatMoney(stats.monthlyOwnershipCost, stats.currency, 0) },
			{ label: 'Заправки', value: String(stats.refuelCount) },
			{ label: 'Литры', value: this.formatLiters(stats.totalLiters) },
			{ label: 'Средняя цена/л', value: this.formatOptionalMoney(stats.averagePricePerLiter, stats.currency) },
			{ label: 'Пробег', value: formatDistance(stats.mileageKm, stats.distanceUnit) },
			{ label: 'Всего событий', value: String(stats.eventCount) },
			{ label: 'Самый дорогой месяц', value: this.formatExpensiveMonth(stats) },
			{ label: 'л/100 км', value: this.formatOptionalNumber(stats.litersPer100Km, 1) },
			{
				label: `Стоимость/${distanceUnitLabel}`,
				value: this.formatOptionalMoney(stats.costPerDistanceUnit, stats.currency),
			},
			{ label: 'Частый сервис', value: stats.frequentServiceType ?? '—' },
		];
	}

	private formatLiters(liters: number): string {
		return `${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 }).format(liters)} л`;
	}

	private formatOptionalMoney(amount: number | null, currency: VehicleStats['currency']): string {
		if (amount === null) {
			return '—';
		}
		return formatMoney(amount, currency, 0);
	}

	private formatOptionalNumber(value: number | null, fractionDigits: number): string {
		if (value === null) {
			return '—';
		}
		return new Intl.NumberFormat('ru-RU', {
			minimumFractionDigits: fractionDigits,
			maximumFractionDigits: fractionDigits,
		}).format(value);
	}

	private formatExpensiveMonth(stats: VehicleStats): string {
		if (stats.mostExpensiveMonth === null) {
			return '—';
		}
		const monthDate: Date = new Date(stats.mostExpensiveMonth.year, stats.mostExpensiveMonth.month - 1, 1);
		const monthLabel: string = monthDate.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' });
		return `${monthLabel}: ${formatMoney(stats.mostExpensiveMonth.amount, stats.currency, 0)}`;
	}
}
