import { Component, DestroyRef, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { combineLatest, of } from 'rxjs';
import { distinctUntilChanged, map, switchMap } from 'rxjs/operators';
import { IonButton, IonCard, IonCardContent, IonCardHeader, IonIcon, IonSpinner } from '@ionic/angular/standalone';
import { AiService } from '../../services/ai.service';
import { SettingsService } from '../../services/settings.service';
import { AI_INSIGHT_DISCLAIMER, type AiInsight, type AiInsightsResponse } from '../../models/ai-insight.model';
import { buildIncompletePeriodResponse, isInsightsPeriodReady } from '../../utils/ai-insights.util';
import type { CarEvent } from '../../models/event.model';
import type { StatsPeriod } from '../../models/stats.model';

@Component({
	selector: 'app-ai-insights',
	templateUrl: './ai-insights.component.html',
	styleUrls: ['./ai-insights.component.scss'],
	standalone: true,
	imports: [RouterLink, IonButton, IonCard, IonCardContent, IonCardHeader, IonIcon, IonSpinner],
})
export class AiInsightsComponent {
	private readonly aiService = inject(AiService);
	private readonly settings = inject(SettingsService);
	private readonly destroyRef = inject(DestroyRef);

	readonly carId = input.required<string>();
	readonly period = input.required<StatsPeriod>();
	readonly events = input<CarEvent[]>([]);

	readonly isLoading = signal(true);
	readonly response = signal<AiInsightsResponse | null>(null);
	readonly disclaimer = AI_INSIGHT_DISCLAIMER;

	public constructor() {
		combineLatest([
			toObservable(this.carId),
			toObservable(this.period),
			toObservable(this.events),
			toObservable(this.settings.currency),
			toObservable(this.settings.distanceUnit),
		])
			.pipe(
				map(([carId, period, events, currency, distanceUnit]) => ({
					carId,
					period,
					events,
					currency,
					distanceUnit,
					fingerprint: [
						carId,
						period.preset,
						period.dateFrom ?? '',
						period.dateTo ?? '',
						currency,
						distanceUnit,
						...events.map((event: CarEvent) => `${event.id}:${event.date.getTime()}:${event.cost ?? ''}`),
					].join('|'),
				})),
				distinctUntilChanged((previous, next) => previous.fingerprint === next.fingerprint),
				switchMap((request) => {
					this.isLoading.set(true);
					if (!isInsightsPeriodReady(request.period)) {
						return of(buildIncompletePeriodResponse());
					}
					return this.aiService.loadInsights(
						{
							carId: request.carId,
							period: request.period.preset,
							dateFrom: request.period.dateFrom,
							dateTo: request.period.dateTo,
							currency: request.currency,
							distanceUnit: request.distanceUnit,
							forceRefresh: false,
						},
						request.events,
						{
							carId: request.carId,
							period: request.period,
							currency: request.currency,
							distanceUnit: request.distanceUnit,
						}
					);
				}),
				takeUntilDestroyed(this.destroyRef)
			)
			.subscribe((response: AiInsightsResponse) => {
				this.response.set(response);
				this.isLoading.set(false);
			});
	}

	protected refresh(): void {
		if (!this.canRefresh()) {
			return;
		}
		if (!isInsightsPeriodReady(this.period())) {
			this.response.set(buildIncompletePeriodResponse());
			this.isLoading.set(false);
			return;
		}
		this.isLoading.set(true);
		this.aiService
			.loadInsights(
				{
					carId: this.carId(),
					period: this.period().preset,
					dateFrom: this.period().dateFrom,
					dateTo: this.period().dateTo,
					currency: this.settings.currency(),
					distanceUnit: this.settings.distanceUnit(),
					forceRefresh: true,
				},
				this.events(),
				{
					carId: this.carId(),
					period: this.period(),
					currency: this.settings.currency(),
					distanceUnit: this.settings.distanceUnit(),
				}
			)
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe((response: AiInsightsResponse) => {
				this.response.set(response);
				this.isLoading.set(false);
			});
	}

	protected insightIcon(insight: AiInsight): string {
		switch (insight.type) {
			case 'warning':
				return 'warning-outline';
			case 'success':
				return 'checkmark-circle-outline';
			case 'tip':
				return 'bulb-outline';
			default:
				return 'information-circle-outline';
		}
	}

	protected canRefresh(): boolean {
		const current: AiInsightsResponse | null = this.response();
		if (this.isLoading() || current === null) {
			return false;
		}
		if (current.notice !== null && current.source === 'rules' && current.remainingManualRefreshes === 0) {
			return !current.notice.includes('исчерпан');
		}
		return current.remainingManualRefreshes > 0;
	}
}
