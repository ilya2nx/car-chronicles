import { Component, computed, effect, inject, input, viewChild } from '@angular/core';
import { IonCard, IonCardContent, IonCardHeader, IonCardTitle } from '@ionic/angular/standalone';
import { CategoryScale, Filler, LinearScale, LineController, LineElement, PointElement, Tooltip } from 'chart.js';
import type { ChartData, ChartOptions, TooltipItem } from 'chart.js';
import { BaseChartDirective, provideCharts } from 'ng2-charts';
import type { CurrencyCode, DistanceUnit } from '../../../models/settings.model';
import type { StatsChartPoint } from '../../../models/stats.model';
import { SettingsService } from '../../../services/settings.service';
import { getAccentHex } from '../../../utils/accent-color.util';
import { readThemeColor } from '../../../utils/stats-chart-theme.util';
import { formatMoney, getDistanceUnitLabel } from '../../../utils/units-format.util';

@Component({
	selector: 'app-stats-line-chart',
	templateUrl: './stats-line-chart.component.html',
	styleUrls: ['./stats-line-chart.component.scss'],
	standalone: true,
	imports: [IonCard, IonCardHeader, IonCardTitle, IonCardContent, BaseChartDirective],
	providers: [
		provideCharts({
			registerables: [LineController, LineElement, PointElement, LinearScale, CategoryScale, Tooltip, Filler],
		}),
	],
})
export class StatsLineChartComponent {
	private readonly settings = inject(SettingsService);
	private readonly chartDirective = viewChild(BaseChartDirective);

	readonly title = input.required<string>();
	readonly points = input.required<StatsChartPoint[]>();
	readonly minimumPoints = input<number>(1);
	readonly valueKind = input<'money' | 'distance' | 'consumption'>('money');
	readonly currency = input<CurrencyCode>('RUB');
	readonly distanceUnit = input<DistanceUnit>('km');
	readonly emptyMessage = input<string>('Недостаточно данных для графика.');

	readonly hasEnoughPoints = computed(() => this.points().length >= this.minimumPoints());
	readonly chartData = computed((): ChartData<'line', number[], string> => this.buildChartData());
	readonly chartOptions = computed((): ChartOptions<'line'> => this.buildChartOptions());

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

	private buildChartData(): ChartData<'line', number[], string> {
		const points: StatsChartPoint[] = this.points();
		const lineColor: string = getAccentHex(this.settings.accentColor());
		return {
			labels: points.map((point: StatsChartPoint) => point.label),
			datasets: [
				{
					data: points.map((point: StatsChartPoint) => point.value),
					borderColor: lineColor,
					backgroundColor: lineColor,
					borderWidth: 2,
					pointRadius: points.length > 12 ? 0 : 3,
					pointHoverRadius: 4,
					tension: 0,
					fill: false,
				},
			],
		};
	}

	private buildChartOptions(): ChartOptions<'line'> {
		this.settings.theme();
		const textColor: string = readThemeColor('--ion-text-color', '#1c1c1e');
		const gridColor: string = readThemeColor('--ion-color-step-150', 'rgba(0, 0, 0, 0.12)');
		const beginAtZero: boolean = this.valueKind() !== 'distance';

		return {
			responsive: true,
			maintainAspectRatio: false,
			plugins: {
				legend: { display: false },
				tooltip: {
					callbacks: {
						label: (context: TooltipItem<'line'>): string => this.formatValue(context.parsed.y ?? 0),
					},
				},
			},
			scales: {
				x: {
					ticks: {
						color: textColor,
						maxRotation: 0,
						autoSkip: true,
						maxTicksLimit: 4,
					},
					grid: { color: gridColor },
				},
				y: {
					beginAtZero,
					ticks: {
						color: textColor,
						maxTicksLimit: 4,
						callback: (tickValue: string | number): string => this.formatAxisTick(tickValue),
					},
					grid: { color: gridColor },
				},
			},
		};
	}

	private formatValue(value: number): string {
		if (this.valueKind() === 'distance') {
			const formattedValue: string = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 }).format(value);
			return `${formattedValue} ${getDistanceUnitLabel(this.distanceUnit())}`;
		}
		if (this.valueKind() === 'consumption') {
			return `${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 }).format(value)} л/100 км`;
		}
		return formatMoney(value, this.currency(), 0);
	}

	private formatAxisTick(tickValue: string | number): string {
		const numericValue: number = typeof tickValue === 'number' ? tickValue : Number(tickValue);
		if (Number.isNaN(numericValue)) {
			return String(tickValue);
		}
		if (this.valueKind() === 'distance') {
			return new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 }).format(numericValue);
		}
		if (this.valueKind() === 'consumption') {
			return new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 }).format(numericValue);
		}
		return formatMoney(numericValue, this.currency(), 0);
	}
}
