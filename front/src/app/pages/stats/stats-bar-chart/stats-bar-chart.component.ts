import { Component, computed, effect, inject, input, viewChild } from '@angular/core';
import { IonCard, IonCardContent, IonCardHeader, IonCardTitle } from '@ionic/angular/standalone';
import { BarController, BarElement, CategoryScale, LinearScale, Tooltip } from 'chart.js';
import type { ChartData, ChartOptions, TooltipItem } from 'chart.js';
import { BaseChartDirective, provideCharts } from 'ng2-charts';
import type { CurrencyCode } from '../../../models/settings.model';
import type { StatsChartPoint } from '../../../models/stats.model';
import { SettingsService } from '../../../services/settings.service';
import { getAccentHex } from '../../../utils/accent-color.util';
import { readThemeColor } from '../../../utils/stats-chart-theme.util';
import { formatMoney } from '../../../utils/units-format.util';

@Component({
	selector: 'app-stats-bar-chart',
	templateUrl: './stats-bar-chart.component.html',
	styleUrls: ['./stats-bar-chart.component.scss'],
	standalone: true,
	imports: [IonCard, IonCardHeader, IonCardTitle, IonCardContent, BaseChartDirective],
	providers: [
		provideCharts({
			registerables: [BarController, BarElement, CategoryScale, LinearScale, Tooltip],
		}),
	],
})
export class StatsBarChartComponent {
	private readonly settings = inject(SettingsService);
	private readonly chartDirective = viewChild(BaseChartDirective);

	readonly title = input.required<string>();
	readonly points = input.required<StatsChartPoint[]>();
	readonly currency = input<CurrencyCode>('RUB');
	readonly emptyMessage = input<string>('Недостаточно данных для графика.');

	readonly hasPoints = computed(() => this.points().length > 0);
	readonly chartData = computed((): ChartData<'bar', number[], string> => this.buildChartData());
	readonly chartOptions = computed((): ChartOptions<'bar'> => this.buildChartOptions());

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

	private buildChartData(): ChartData<'bar', number[], string> {
		const points: StatsChartPoint[] = this.points();
		const barColor: string = getAccentHex(this.settings.accentColor());
		return {
			labels: points.map((point: StatsChartPoint) => point.label),
			datasets: [
				{
					data: points.map((point: StatsChartPoint) => point.value),
					backgroundColor: barColor,
					borderColor: barColor,
					borderWidth: 0,
					borderRadius: 8,
				},
			],
		};
	}

	private buildChartOptions(): ChartOptions<'bar'> {
		this.settings.theme();
		const textColor: string = readThemeColor('--ion-text-color', '#1c1c1e');
		const gridColor: string = readThemeColor('--ion-color-step-150', 'rgba(0, 0, 0, 0.12)');

		return {
			responsive: true,
			maintainAspectRatio: false,
			plugins: {
				legend: { display: false },
				tooltip: {
					callbacks: {
						label: (context: TooltipItem<'bar'>): string =>
							formatMoney(context.parsed.y ?? 0, this.currency(), 0),
					},
				},
			},
			scales: {
				x: {
					ticks: {
						color: textColor,
						autoSkip: false,
						maxRotation: 40,
						minRotation: 0,
					},
					grid: { display: false },
				},
				y: {
					beginAtZero: true,
					ticks: {
						color: textColor,
						maxTicksLimit: 4,
						callback: (tickValue: string | number): string => {
							const numericValue: number = typeof tickValue === 'number' ? tickValue : Number(tickValue);
							return Number.isNaN(numericValue)
								? String(tickValue)
								: formatMoney(numericValue, this.currency(), 0);
						},
					},
					grid: { color: gridColor },
				},
			},
		};
	}
}
