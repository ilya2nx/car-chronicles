import { Injectable, inject } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';
import { Filesystem, Directory } from '@capacitor/filesystem';
import type { Car } from '../models/car.model';
import type { CarEvent } from '../models/event.model';
import type { StatsChartPoint } from '../models/stats.model';
import { SettingsService } from './settings.service';
import { getAccentHex } from '../utils/accent-color.util';
import type { StatsShareCollage, StatsShareMetric } from '../utils/stats-share.util';
import { formatDistance, formatMoney } from '../utils/units-format.util';

export interface CarShareMetrics {
	totalEvents: number;
	totalCost: number;
	maxOdometer: number | null;
}

const CARD_WIDTH = 400;
const CARD_HEIGHT = 560;
const STATS_CARD_HEIGHT = 680;
const PADDING = 24;
const PHOTO_HEIGHT = 220;
const STATS_PHOTO_HEIGHT = 180;
const BG_COLOR = '#1a1a2e';
const TEXT_PRIMARY = '#eeeeee';
const TEXT_SECONDARY = '#a0a0a0';
const CHART_HEIGHT = 120;
/**
 * Сервис генерации и шеринга карточки автомобиля (п.3.5 спеки).
 */
@Injectable({ providedIn: 'root' })
export class ShareService {
	private readonly settings = inject(SettingsService);

	/**
	 * Вычисляет ключевые метрики по событиям для отображения на карточке.
	 */
	public computeMetrics(events: CarEvent[]): CarShareMetrics {
		let totalCost = 0;
		let maxOdometer: number | null = null;

		for (const ev of events) {
			if (ev.cost !== null && ev.cost !== undefined && !Number.isNaN(ev.cost)) {
				totalCost += ev.cost;
			}
			if (ev.odometer !== null && ev.odometer !== undefined && !Number.isNaN(ev.odometer)) {
				if (maxOdometer === null || ev.odometer > maxOdometer) {
					maxOdometer = ev.odometer;
				}
			}
		}

		return {
			totalEvents: events.length,
			totalCost,
			maxOdometer,
		};
	}

	/**
	 * Генерирует изображение карточки (PNG Blob): фото авто, марка/модель/год, метрики.
	 */
	public async generateShareImage(car: Car, events: CarEvent[]): Promise<Blob> {
		const canvas = document.createElement('canvas');
		canvas.width = CARD_WIDTH;
		canvas.height = CARD_HEIGHT;
		const ctx = canvas.getContext('2d');
		if (!ctx) {
			throw new Error('Canvas 2D context not available');
		}

		const metrics = this.computeMetrics(events);

		// Фон карточки
		ctx.fillStyle = BG_COLOR;
		ctx.beginPath();
		const radius = 16;
		ctx.roundRect(0, 0, CARD_WIDTH, CARD_HEIGHT, radius);
		ctx.fill();

		let photoLoaded = false;
		const imageUrl = car.imageUrl?.trim();
		if (imageUrl) {
			try {
				const img = await this.loadImage(imageUrl);
				photoLoaded = true;
				ctx.save();
				ctx.beginPath();
				ctx.roundRect(0, 0, CARD_WIDTH, PHOTO_HEIGHT, [radius, radius, 0, 0]);
				ctx.clip();
				this.drawImageCover(ctx, img, 0, 0, CARD_WIDTH, PHOTO_HEIGHT);
				ctx.restore();
			} catch {
				// Ошибка загрузки (CORS и т.д.) — рисуем плейсхолдер ниже
			}
		}

		if (!photoLoaded) {
			ctx.fillStyle = '#2a2a3e';
			ctx.beginPath();
			ctx.roundRect(0, 0, CARD_WIDTH, PHOTO_HEIGHT, [radius, radius, 0, 0]);
			ctx.fill();
			ctx.fillStyle = TEXT_SECONDARY;
			ctx.font = '48px sans-serif';
			ctx.textAlign = 'center';
			ctx.textBaseline = 'middle';
			ctx.fillText('🚗', CARD_WIDTH / 2, PHOTO_HEIGHT / 2);
		}

		// Блок текста: марка, модель, год
		const titleY = PHOTO_HEIGHT + PADDING + 28;
		ctx.fillStyle = TEXT_PRIMARY;
		ctx.font = 'bold 24px sans-serif';
		ctx.textAlign = 'left';
		ctx.textBaseline = 'middle';
		const titleLine = [car.brand, car.model].filter(Boolean).join(' ');
		ctx.fillText(titleLine || 'Автомобиль', PADDING, titleY);

		if (car.year !== null && car.year !== undefined) {
			ctx.fillStyle = TEXT_SECONDARY;
			ctx.font = '18px sans-serif';
			ctx.fillText(String(car.year), PADDING, titleY + 32);
		}

		// Метрики
		const metricsY = titleY + (car.year !== null && car.year !== undefined ? 72 : 48);
		ctx.fillStyle = getAccentHex(this.settings.accentColor());
		ctx.font = 'bold 14px sans-serif';
		ctx.fillText('Метрики', PADDING, metricsY);

		ctx.fillStyle = TEXT_SECONDARY;
		ctx.font = '14px sans-serif';
		const lines: string[] = [`Событий: ${metrics.totalEvents}`];
		if (metrics.totalCost > 0) {
			lines.push(`Расходы: ${formatMoney(metrics.totalCost, this.settings.currency(), 0)}`);
		}
		if (metrics.maxOdometer !== null && metrics.maxOdometer !== undefined) {
			lines.push(`Пробег: ${formatDistance(metrics.maxOdometer, this.settings.distanceUnit())}`);
		}
		lines.forEach((line, i) => {
			ctx.fillText(line, PADDING, metricsY + 24 + i * 22);
		});

		// Подпись приложения
		ctx.fillStyle = TEXT_SECONDARY;
		ctx.font = '12px sans-serif';
		ctx.textAlign = 'center';
		ctx.fillText('Car Chronicles', CARD_WIDTH / 2, CARD_HEIGHT - PADDING);

		return new Promise<Blob>((resolve, reject) => {
			canvas.toBlob(
				(blob) => (blob ? resolve(blob) : reject(new Error('Failed to create blob'))),
				'image/png',
				0.92
			);
		});
	}

	/**
	 * Показывает нативный/Web диалог шаринга с сгенерированной карточкой.
	 */
	public async shareCarCard(car: Car, events: CarEvent[]): Promise<void> {
		const blob: Blob = await this.generateShareImage(car, events);
		const title: string = [car.brand, car.model].filter(Boolean).join(' ') || 'Мой автомобиль';
		const text: string = `Мой автомобиль — ${title}. Car Chronicles`;
		const fileName: string = `car-chronicles-${car.brand}-${car.model}.png`.replace(/\s+/g, '-');
		await this.shareImageBlob(blob, title, text, fileName);
	}

	/** Делится текстом статистики или копирует его в буфер, если системный share недоступен. */
	public async shareStatsText(text: string): Promise<'shared' | 'copied'> {
		const title: string = 'Статистика Car Chronicles';
		const isNative: boolean = Capacitor.getPlatform() !== 'web';

		if (isNative) {
			await Share.share({
				title,
				text,
				dialogTitle: 'Поделиться',
			});
			return 'shared';
		}

		if (navigator.share) {
			await navigator.share({ title, text });
			return 'shared';
		}

		await navigator.clipboard.writeText(text);
		return 'copied';
	}

	/** Рисует коллаж статистики: фото, цифры и мини-график расходов. */
	public async generateStatsShareImage(collage: StatsShareCollage): Promise<Blob> {
		const canvas: HTMLCanvasElement = document.createElement('canvas');
		canvas.width = CARD_WIDTH;
		canvas.height = STATS_CARD_HEIGHT;
		const ctx: CanvasRenderingContext2D | null = canvas.getContext('2d');
		if (ctx === null) {
			throw new Error('Canvas 2D context not available');
		}

		const radius: number = 16;
		ctx.fillStyle = BG_COLOR;
		ctx.beginPath();
		ctx.roundRect(0, 0, CARD_WIDTH, STATS_CARD_HEIGHT, radius);
		ctx.fill();

		let photoLoaded: boolean = false;
		if (collage.photoUrl !== null) {
			try {
				const image: HTMLImageElement = await this.loadImage(collage.photoUrl);
				photoLoaded = true;
				ctx.save();
				ctx.beginPath();
				ctx.roundRect(0, 0, CARD_WIDTH, STATS_PHOTO_HEIGHT, [radius, radius, 0, 0]);
				ctx.clip();
				this.drawImageCover(ctx, image, 0, 0, CARD_WIDTH, STATS_PHOTO_HEIGHT);
				ctx.restore();
			} catch {
				photoLoaded = false;
			}
		}

		if (!photoLoaded) {
			ctx.fillStyle = '#2a2a3e';
			ctx.beginPath();
			ctx.roundRect(0, 0, CARD_WIDTH, STATS_PHOTO_HEIGHT, [radius, radius, 0, 0]);
			ctx.fill();
			ctx.fillStyle = TEXT_SECONDARY;
			ctx.font = '48px sans-serif';
			ctx.textAlign = 'center';
			ctx.textBaseline = 'middle';
			ctx.fillText('🚗', CARD_WIDTH / 2, STATS_PHOTO_HEIGHT / 2);
		}

		ctx.fillStyle = TEXT_PRIMARY;
		ctx.font = 'bold 24px sans-serif';
		ctx.textAlign = 'left';
		ctx.textBaseline = 'middle';
		ctx.fillText(collage.carTitle, PADDING, STATS_PHOTO_HEIGHT + 36);

		ctx.fillStyle = TEXT_SECONDARY;
		ctx.font = '16px sans-serif';
		ctx.fillText(collage.periodLabel, PADDING, STATS_PHOTO_HEIGHT + 64);

		const metricsTop: number = STATS_PHOTO_HEIGHT + 96;
		collage.metrics.forEach((metric: StatsShareMetric, index: number) => {
			const column: number = index % 2;
			const row: number = Math.floor(index / 2);
			const metricX: number = PADDING + column * 180;
			const metricY: number = metricsTop + row * 64;
			ctx.fillStyle = TEXT_SECONDARY;
			ctx.font = '13px sans-serif';
			ctx.fillText(metric.label, metricX, metricY);
			ctx.fillStyle = TEXT_PRIMARY;
			ctx.font = 'bold 18px sans-serif';
			ctx.fillText(metric.value, metricX, metricY + 24);
		});

		this.drawMonthlySpendChart(
			ctx,
			collage.monthlySpendSeries,
			PADDING,
			metricsTop + 140,
			CARD_WIDTH - PADDING * 2
		);

		ctx.fillStyle = TEXT_SECONDARY;
		ctx.font = '12px sans-serif';
		ctx.textAlign = 'center';
		ctx.fillText('Car Chronicles', CARD_WIDTH / 2, STATS_CARD_HEIGHT - PADDING);

		return new Promise<Blob>((resolve, reject) => {
			canvas.toBlob(
				(blob: Blob | null) => (blob ? resolve(blob) : reject(new Error('Failed to create blob'))),
				'image/png',
				0.92
			);
		});
	}

	public async shareStatsImage(collage: StatsShareCollage): Promise<void> {
		const blob: Blob = await this.generateStatsShareImage(collage);
		const text: string = `${collage.carTitle}: ${collage.periodLabel}. Car Chronicles`;
		await this.shareImageBlob(blob, 'Статистика Car Chronicles', text, 'car-chronicles-stats.png');
	}

	private loadImage(url: string): Promise<HTMLImageElement> {
		return new Promise((resolve, reject) => {
			const img = new Image();
			img.crossOrigin = 'anonymous';
			img.onload = () => resolve(img);
			img.onerror = () => reject(new Error('Image load failed'));
			img.src = url;
		});
	}

	/**
	 * Рисует изображение в прямоугольник с сохранением пропорций (режим cover: заполнение с обрезкой).
	 */
	private drawImageCover(
		ctx: CanvasRenderingContext2D,
		img: HTMLImageElement,
		dx: number,
		dy: number,
		dw: number,
		dh: number
	): void {
		const iw = img.naturalWidth;
		const ih = img.naturalHeight;
		if (iw <= 0 || ih <= 0) return;
		const scale = Math.max(dw / iw, dh / ih);
		const sw = iw;
		const sh = ih;
		const sx = 0;
		const sy = 0;
		const drawW = iw * scale;
		const drawH = ih * scale;
		const offsetX = (dw - drawW) / 2;
		const offsetY = (dh - drawH) / 2;
		ctx.drawImage(img, sx, sy, sw, sh, dx + offsetX, dy + offsetY, drawW, drawH);
	}

	private blobToBase64(blob: Blob): Promise<string> {
		return new Promise((resolve, reject) => {
			const reader = new FileReader();
			reader.onloadend = () => {
				const dataUrl = reader.result as string;
				const base64 = dataUrl.indexOf(',') >= 0 ? dataUrl.split(',')[1] : dataUrl;
				resolve(base64 ?? '');
			};
			reader.onerror = () => reject(reader.error);
			reader.readAsDataURL(blob);
		});
	}

	private downloadFile(file: File): void {
		const anchor = document.createElement('a');
		anchor.href = URL.createObjectURL(file);
		anchor.download = file.name;
		anchor.click();
		URL.revokeObjectURL(anchor.href);
	}

	private async shareImageBlob(blob: Blob, title: string, text: string, fileName: string): Promise<void> {
		const isNative: boolean = Capacitor.getPlatform() !== 'web';

		if (isNative) {
			const base64: string = await this.blobToBase64(blob);
			const cacheFileName: string = `share-${Date.now()}.png`;
			const result = await Filesystem.writeFile({
				path: cacheFileName,
				data: base64,
				directory: Directory.Cache,
			});
			await Share.share({
				title,
				text,
				url: result.uri,
				dialogTitle: 'Поделиться',
			});
			try {
				await Filesystem.deleteFile({ path: cacheFileName, directory: Directory.Cache });
			} catch {
				// Игнорируем ошибку удаления кэша
			}
			return;
		}

		const file: File = new File([blob], fileName, { type: 'image/png' });
		if (navigator.canShare?.({ files: [file] })) {
			await navigator.share({
				title,
				text,
				files: [file],
			});
			return;
		}

		this.downloadFile(file);
	}

	private drawMonthlySpendChart(
		ctx: CanvasRenderingContext2D,
		points: StatsChartPoint[],
		originX: number,
		originY: number,
		chartWidth: number
	): void {
		ctx.fillStyle = TEXT_SECONDARY;
		ctx.font = '13px sans-serif';
		ctx.textAlign = 'left';
		ctx.fillText('Расходы по месяцам', originX, originY);

		const plotTop: number = originY + 16;
		const plotHeight: number = CHART_HEIGHT;
		ctx.strokeStyle = '#3a3a4e';
		ctx.strokeRect(originX, plotTop, chartWidth, plotHeight);

		if (points.length === 0) {
			return;
		}

		const values: number[] = points.map((point: StatsChartPoint) => point.value);
		const maxValue: number = Math.max(...values, 1);
		const accentColor: string = getAccentHex(this.settings.accentColor());
		ctx.beginPath();
		ctx.strokeStyle = accentColor;
		ctx.lineWidth = 2;
		points.forEach((point: StatsChartPoint, index: number) => {
			const pointX: number =
				points.length === 1 ? originX + chartWidth / 2 : originX + (chartWidth * index) / (points.length - 1);
			const pointY: number = plotTop + plotHeight - (point.value / maxValue) * (plotHeight - 8) - 4;
			if (index === 0) {
				ctx.moveTo(pointX, pointY);
			} else {
				ctx.lineTo(pointX, pointY);
			}
		});
		ctx.stroke();
	}
}
