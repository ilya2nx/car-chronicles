import { Component, computed, effect, inject, input, viewChild } from '@angular/core';
import { IonCard, IonCardContent, IonCardHeader, IonCardTitle } from '@ionic/angular/standalone';
import { ArcElement, DoughnutController, Legend, Tooltip } from 'chart.js';
import type { ChartData, ChartOptions, TooltipItem } from 'chart.js';
import { BaseChartDirective, provideCharts } from 'ng2-charts';
import type { StatsChartPoint } from '../../../models/stats.model';
import { SettingsService } from '../../../services/settings.service';
import { readThemeColor, STATS_CHART_SLICE_COLORS } from '../../../utils/stats-chart-theme.util';

@Component({
	selector: 'app-stats-doughnut-chart',
	templateUrl: './stats-doughnut-chart.component.html',
	styleUrls: ['./stats-doughnut-chart.component.scss'],
	standalone: true,
	imports: [IonCard, IonCardHeader, IonCardTitle, IonCardContent, BaseChartDirective],
	providers: [
		provideCharts({
			registerables: [DoughnutController, ArcElement, Tooltip, Legend],
		}),
	],
})
export class StatsDoughnutChartComponent {
	private readonly settings = inject(SettingsService);
	private readonly chartDirective = viewChild(BaseChartDirective);

	readonly title = input.required<string>();
	readonly points = input.required<StatsChartPoint[]>();
	readonly emptyMessage = input<string>('Недостаточно данных для графика.');

	readonly hasPoints = computed(() => this.points().length > 0);
	readonly chartData = computed((): ChartData<'doughnut', number[], string> => this.buildChartData());
	readonly chartOptions = computed((): ChartOptions<'doughnut'> => this.buildChartOptions());

	public constructor() {
		effect(() => {
			this.chartData();
			this.chartOptions();
			const directive: BaseChartDirective | undefined = this.chartDirective();
			queueMicrotask(() => {
				directive?.chart?.resize();
			});
		});
	}

	public resize(): void {
		this.chartDirective()?.chart?.resize();
	}

	private buildChartData(): ChartData<'doughnut', number[], string> {
		const points: StatsChartPoint[] = this.points();
		return {
			labels: points.map((point: StatsChartPoint) => point.label),
			datasets: [
				{
					data: points.map((point: StatsChartPoint) => point.value),
					backgroundColor: points.map(
						(_point: StatsChartPoint, index: number) =>
							STATS_CHART_SLICE_COLORS[index % STATS_CHART_SLICE_COLORS.length]
					),
					borderWidth: 0,
				},
			],
		};
	}

	private buildChartOptions(): ChartOptions<'doughnut'> {
		this.settings.theme();
		const textColor: string = readThemeColor('--ion-text-color', '#1c1c1e');

		return {
			responsive: true,
			maintainAspectRatio: false,
			plugins: {
				legend: {
					display: true,
					position: 'bottom',
					labels: { color: textColor, boxWidth: 12 },
				},
				tooltip: {
					callbacks: {
						label: (context: TooltipItem<'doughnut'>): string => {
							const value: number = typeof context.parsed === 'number' ? context.parsed : 0;
							return `${context.label}: ${value}`;
						},
					},
				},
			},
		};
	}
}
