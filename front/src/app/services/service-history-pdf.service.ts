import { Injectable, inject } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import type { Car } from '../models/car.model';
import type { CarEvent } from '../models/event.model';
import { getAccentHex } from '../utils/accent-color.util';
import {
	buildPdfFromJpegPages,
	buildServiceHistoryReport,
	dataUrlToUint8Array,
	type PdfJpegPage,
	type ServiceHistoryReport,
	type ServiceHistoryReportItem,
} from '../utils/service-history-pdf.util';
import { SettingsService } from './settings.service';

export interface ServiceHistoryPdfOptions {
	includePhotos: boolean;
}

const PAGE_WIDTH_PX = 1240;
const PAGE_HEIGHT_PX = 1754;
const PAGE_MARGIN_PX = 72;
const CONTENT_WIDTH_PX = PAGE_WIDTH_PX - PAGE_MARGIN_PX * 2;
const FOOTER_RESERVE_PX = 110;
const CARD_PADDING_PX = 28;
const CARD_GAP_PX = 22;
const NOTES_LINE_HEIGHT_PX = 30;
const RECEIPT_PHOTO_HEIGHT_PX = 260;
const CAR_PHOTO_WIDTH_PX = 280;
const CAR_PHOTO_HEIGHT_PX = 180;

const PAPER_BG = '#ffffff';
const SURFACE_BG = '#f6f7fb';
const BORDER_COLOR = '#e2e5ef';
const TEXT_PRIMARY = '#161823';
const TEXT_SECONDARY = '#5e6478';

interface RenderedServiceCardPlan {
	item: ServiceHistoryReportItem;
	noteLines: string[];
	receiptImage: HTMLImageElement | null;
	heightPx: number;
}

@Injectable({ providedIn: 'root' })
export class ServiceHistoryPdfService {
	private readonly settings = inject(SettingsService);

	public async generateServiceHistoryPdf(
		car: Car,
		events: CarEvent[],
		options: ServiceHistoryPdfOptions
	): Promise<{ blob: Blob; report: ServiceHistoryReport }> {
		const report: ServiceHistoryReport = buildServiceHistoryReport({
			car,
			events,
			currency: this.settings.currency(),
			distanceUnit: this.settings.distanceUnit(),
			includePhotos: options.includePhotos,
		});

		const accentHex: string = getAccentHex(this.settings.accentColor());
		const carImage: HTMLImageElement | null =
			report.carPhotoUrl !== null ? await this.tryLoadImage(report.carPhotoUrl) : null;

		const measureCanvas: HTMLCanvasElement = document.createElement('canvas');
		measureCanvas.width = PAGE_WIDTH_PX;
		measureCanvas.height = 200;
		const measureCtx: CanvasRenderingContext2D | null = measureCanvas.getContext('2d');
		if (measureCtx === null) {
			throw new Error('Canvas 2D context not available');
		}

		const cardPlans: RenderedServiceCardPlan[] = [];
		for (const item of report.items) {
			const receiptImage: HTMLImageElement | null =
				item.receiptPhotoUrl !== null ? await this.tryLoadImage(item.receiptPhotoUrl) : null;
			const noteLines: string[] =
				item.notes !== null
					? this.wrapText(measureCtx, item.notes, CONTENT_WIDTH_PX - CARD_PADDING_PX * 2, '22px sans-serif')
					: [];
			const heightPx: number = this.computeServiceCardHeight(item, noteLines, receiptImage);
			cardPlans.push({
				item,
				noteLines,
				receiptImage,
				heightPx,
			});
		}

		const pageCanvases: HTMLCanvasElement[] = this.renderReportPages(report, accentHex, carImage, cardPlans);
		const jpegPages: PdfJpegPage[] = pageCanvases.map((pageCanvas: HTMLCanvasElement) => {
			const dataUrl: string = pageCanvas.toDataURL('image/jpeg', 0.92);
			return {
				jpegBytes: dataUrlToUint8Array(dataUrl),
				widthPx: pageCanvas.width,
				heightPx: pageCanvas.height,
			};
		});

		const blob: Blob = buildPdfFromJpegPages(jpegPages);
		return { blob, report };
	}

	public async shareServiceHistoryPdf(
		car: Car,
		events: CarEvent[],
		options: ServiceHistoryPdfOptions
	): Promise<void> {
		const { blob, report } = await this.generateServiceHistoryPdf(car, events, options);
		const title: string = `Сервисная история — ${report.carTitle}`;
		const text: string = `${title}. Car Chronicles`;
		await this.shareOrDownloadPdfBlob(blob, title, text, report.fileName);
	}

	private renderReportPages(
		report: ServiceHistoryReport,
		accentHex: string,
		carImage: HTMLImageElement | null,
		cardPlans: RenderedServiceCardPlan[]
	): HTMLCanvasElement[] {
		const pages: HTMLCanvasElement[] = [];
		const firstCanvas: HTMLCanvasElement = this.createBlankPageCanvas();
		const firstCtx: CanvasRenderingContext2D = this.getCanvasContext(firstCanvas);
		pages.push(firstCanvas);

		let currentCanvas: HTMLCanvasElement = firstCanvas;
		let currentCtx: CanvasRenderingContext2D = firstCtx;
		let cursorY: number = this.drawFirstPageHeader(currentCtx, report, accentHex, carImage);

		if (cardPlans.length === 0) {
			this.drawEmptyServiceState(currentCtx, cursorY);
		} else {
			const maxContentBottomY: number = PAGE_HEIGHT_PX - FOOTER_RESERVE_PX;

			for (const plan of cardPlans) {
				if (cursorY + plan.heightPx > maxContentBottomY) {
					currentCanvas = this.createBlankPageCanvas();
					currentCtx = this.getCanvasContext(currentCanvas);
					pages.push(currentCanvas);
					cursorY = this.drawContinuationPageHeader(currentCtx, report, accentHex);
				}

				this.drawServiceCard(currentCtx, plan, cursorY, accentHex);
				cursorY += plan.heightPx + CARD_GAP_PX;
			}
		}

		const totalPages: number = pages.length;
		pages.forEach((pageCanvas: HTMLCanvasElement, index: number) => {
			const pageCtx: CanvasRenderingContext2D = this.getCanvasContext(pageCanvas);
			this.drawPageFooter(pageCtx, index + 1, totalPages, report.generatedDateLabel);
		});

		return pages;
	}

	private createBlankPageCanvas(): HTMLCanvasElement {
		const canvas: HTMLCanvasElement = document.createElement('canvas');
		canvas.width = PAGE_WIDTH_PX;
		canvas.height = PAGE_HEIGHT_PX;
		const ctx: CanvasRenderingContext2D = this.getCanvasContext(canvas);
		ctx.fillStyle = PAPER_BG;
		ctx.fillRect(0, 0, PAGE_WIDTH_PX, PAGE_HEIGHT_PX);
		return canvas;
	}

	private getCanvasContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
		const ctx: CanvasRenderingContext2D | null = canvas.getContext('2d');
		if (ctx === null) {
			throw new Error('Canvas 2D context not available');
		}
		return ctx;
	}

	private drawFirstPageHeader(
		ctx: CanvasRenderingContext2D,
		report: ServiceHistoryReport,
		accentHex: string,
		carImage: HTMLImageElement | null
	): number {
		ctx.fillStyle = accentHex;
		ctx.fillRect(0, 0, PAGE_WIDTH_PX, 18);

		let currentY: number = PAGE_MARGIN_PX;

		ctx.fillStyle = accentHex;
		ctx.font = 'bold 20px sans-serif';
		ctx.textAlign = 'left';
		ctx.textBaseline = 'top';
		ctx.fillText('CAR CHRONICLES · СЕРВИСНАЯ КНИЖКА', PAGE_MARGIN_PX, currentY);

		ctx.fillStyle = TEXT_SECONDARY;
		ctx.font = '20px sans-serif';
		ctx.textAlign = 'right';
		ctx.fillText(`Дата выгрузки: ${report.generatedDateLabel}`, PAGE_WIDTH_PX - PAGE_MARGIN_PX, currentY);

		currentY += 44;

		const hasCarPhoto: boolean = carImage !== null;
		const profileBoxHeight: number = hasCarPhoto ? 228 : 176;

		ctx.fillStyle = SURFACE_BG;
		ctx.strokeStyle = BORDER_COLOR;
		ctx.lineWidth = 2;
		ctx.beginPath();
		ctx.roundRect(PAGE_MARGIN_PX, currentY, CONTENT_WIDTH_PX, profileBoxHeight, 20);
		ctx.fill();
		ctx.stroke();

		const textStartX: number = PAGE_MARGIN_PX + 32;
		let profileTextY: number = currentY + 28;

		ctx.fillStyle = TEXT_PRIMARY;
		ctx.font = 'bold 38px sans-serif';
		ctx.textAlign = 'left';
		ctx.fillText(report.carTitle, textStartX, profileTextY);
		profileTextY += 54;

		const detailsLines: string[] = [];
		if (report.vin !== null) {
			detailsLines.push(`VIN: ${report.vin}`);
		}
		if (report.currentMileageLabel !== null) {
			detailsLines.push(`Текущий пробег: ${report.currentMileageLabel}`);
		}
		if (report.initialMileageLabel !== null) {
			detailsLines.push(`Начальный пробег: ${report.initialMileageLabel}`);
		}
		if (detailsLines.length === 0) {
			detailsLines.push('Пробег не указан');
		}

		ctx.fillStyle = TEXT_SECONDARY;
		ctx.font = '22px sans-serif';
		detailsLines.forEach((detailLine: string) => {
			ctx.fillText(detailLine, textStartX, profileTextY);
			profileTextY += 32;
		});

		if (carImage !== null) {
			const photoX: number = PAGE_WIDTH_PX - PAGE_MARGIN_PX - CAR_PHOTO_WIDTH_PX - 24;
			const photoY: number = currentY + 24;
			ctx.save();
			ctx.beginPath();
			ctx.roundRect(photoX, photoY, CAR_PHOTO_WIDTH_PX, CAR_PHOTO_HEIGHT_PX, 14);
			ctx.clip();
			this.drawImageCover(ctx, carImage, photoX, photoY, CAR_PHOTO_WIDTH_PX, CAR_PHOTO_HEIGHT_PX);
			ctx.restore();
		}

		currentY += profileBoxHeight + 28;

		const summaryCardGap: number = 20;
		const summaryCardWidth: number = Math.floor((CONTENT_WIDTH_PX - summaryCardGap * 2) / 3);
		const summaryCardHeight: number = 124;

		const summaryItems: { label: string; value: string; sublabel: string | null }[] = [
			{
				label: 'Сервисных записей',
				value: String(report.serviceCount),
				sublabel: report.includePhotos ? 'Режим: с фото' : 'Режим: без фото',
			},
			{
				label: 'Расходы на сервис',
				value: report.totalServiceCostLabel,
				sublabel: report.totalPartsCostLabel !== null ? `Запчасти: ${report.totalPartsCostLabel}` : null,
			},
			{
				label: 'Пробег (последний ТО)',
				value: report.lastServiceMileageLabel ?? report.currentMileageLabel ?? '—',
				sublabel: null,
			},
		];

		summaryItems.forEach(
			(summaryItem: { label: string; value: string; sublabel: string | null }, index: number) => {
				const cardX: number = PAGE_MARGIN_PX + index * (summaryCardWidth + summaryCardGap);
				ctx.fillStyle = SURFACE_BG;
				ctx.strokeStyle = BORDER_COLOR;
				ctx.lineWidth = 2;
				ctx.beginPath();
				ctx.roundRect(cardX, currentY, summaryCardWidth, summaryCardHeight, 16);
				ctx.fill();
				ctx.stroke();

				ctx.fillStyle = TEXT_SECONDARY;
				ctx.font = '18px sans-serif';
				ctx.textAlign = 'left';
				ctx.fillText(summaryItem.label, cardX + 22, currentY + 20);

				ctx.fillStyle = TEXT_PRIMARY;
				ctx.font = 'bold 28px sans-serif';
				ctx.fillText(summaryItem.value, cardX + 22, currentY + 50);

				if (summaryItem.sublabel !== null) {
					ctx.fillStyle = TEXT_SECONDARY;
					ctx.font = '16px sans-serif';
					ctx.fillText(summaryItem.sublabel, cardX + 22, currentY + 88);
				}
			}
		);

		currentY += summaryCardHeight + 36;

		ctx.fillStyle = TEXT_PRIMARY;
		ctx.font = 'bold 26px sans-serif';
		ctx.textAlign = 'left';
		ctx.fillText('История обслуживания', PAGE_MARGIN_PX, currentY);

		return currentY + 42;
	}

	private drawContinuationPageHeader(
		ctx: CanvasRenderingContext2D,
		report: ServiceHistoryReport,
		accentHex: string
	): number {
		ctx.fillStyle = accentHex;
		ctx.fillRect(0, 0, PAGE_WIDTH_PX, 14);

		const headerY: number = PAGE_MARGIN_PX - 12;
		ctx.fillStyle = TEXT_PRIMARY;
		ctx.font = 'bold 24px sans-serif';
		ctx.textAlign = 'left';
		ctx.textBaseline = 'top';
		ctx.fillText(`Сервисная история — ${report.carTitle}`, PAGE_MARGIN_PX, headerY);

		ctx.strokeStyle = BORDER_COLOR;
		ctx.lineWidth = 2;
		ctx.beginPath();
		ctx.moveTo(PAGE_MARGIN_PX, headerY + 42);
		ctx.lineTo(PAGE_WIDTH_PX - PAGE_MARGIN_PX, headerY + 42);
		ctx.stroke();

		return headerY + 66;
	}

	private drawEmptyServiceState(ctx: CanvasRenderingContext2D, startY: number): void {
		const boxHeight: number = 140;
		ctx.fillStyle = SURFACE_BG;
		ctx.strokeStyle = BORDER_COLOR;
		ctx.lineWidth = 2;
		ctx.beginPath();
		ctx.roundRect(PAGE_MARGIN_PX, startY, CONTENT_WIDTH_PX, boxHeight, 16);
		ctx.fill();
		ctx.stroke();

		ctx.fillStyle = TEXT_SECONDARY;
		ctx.font = '24px sans-serif';
		ctx.textAlign = 'center';
		ctx.textBaseline = 'middle';
		ctx.fillText('Сервисных записей пока нет', PAGE_WIDTH_PX / 2, startY + boxHeight / 2);
	}

	private computeServiceCardHeight(
		item: ServiceHistoryReportItem,
		noteLines: string[],
		receiptImage: HTMLImageElement | null
	): number {
		let height: number = CARD_PADDING_PX * 2 + 78;
		if (item.partsCostLabel !== null) {
			height += 26;
		}
		if (noteLines.length > 0) {
			height += 14 + noteLines.length * NOTES_LINE_HEIGHT_PX;
		}
		if (receiptImage !== null) {
			height += 20 + RECEIPT_PHOTO_HEIGHT_PX;
		}
		return height;
	}

	private drawServiceCard(
		ctx: CanvasRenderingContext2D,
		plan: RenderedServiceCardPlan,
		topY: number,
		accentHex: string
	): void {
		const { item, noteLines, receiptImage, heightPx } = plan;

		ctx.fillStyle = PAPER_BG;
		ctx.strokeStyle = BORDER_COLOR;
		ctx.lineWidth = 2;
		ctx.beginPath();
		ctx.roundRect(PAGE_MARGIN_PX, topY, CONTENT_WIDTH_PX, heightPx, 16);
		ctx.fill();
		ctx.stroke();

		ctx.fillStyle = accentHex;
		ctx.beginPath();
		ctx.roundRect(PAGE_MARGIN_PX, topY, 10, heightPx, [16, 0, 0, 16]);
		ctx.fill();

		const leftX: number = PAGE_MARGIN_PX + CARD_PADDING_PX + 8;
		const rightX: number = PAGE_WIDTH_PX - PAGE_MARGIN_PX - CARD_PADDING_PX;
		let lineY: number = topY + CARD_PADDING_PX;

		ctx.fillStyle = TEXT_PRIMARY;
		ctx.font = 'bold 26px sans-serif';
		ctx.textAlign = 'left';
		ctx.textBaseline = 'top';
		ctx.fillText(item.serviceType, leftX, lineY);

		ctx.fillStyle = TEXT_PRIMARY;
		ctx.font = 'bold 26px sans-serif';
		ctx.textAlign = 'right';
		ctx.fillText(item.costLabel, rightX, lineY);

		lineY += 38;

		ctx.fillStyle = TEXT_SECONDARY;
		ctx.font = '21px sans-serif';
		ctx.textAlign = 'left';
		ctx.fillText(`Дата: ${item.dateLabel}   ·   Пробег: ${item.odometerLabel}`, leftX, lineY);

		if (item.partsCostLabel !== null) {
			ctx.textAlign = 'right';
			ctx.font = '19px sans-serif';
			ctx.fillText(`Запчасти: ${item.partsCostLabel}`, rightX, lineY);
			lineY += 26;
		}

		lineY += 36;

		if (noteLines.length > 0) {
			ctx.fillStyle = TEXT_PRIMARY;
			ctx.font = '22px sans-serif';
			ctx.textAlign = 'left';
			for (const noteLine of noteLines) {
				ctx.fillText(noteLine, leftX, lineY);
				lineY += NOTES_LINE_HEIGHT_PX;
			}
			lineY += 10;
		}

		if (receiptImage !== null) {
			const photoWidth: number = 380;
			ctx.save();
			ctx.beginPath();
			ctx.roundRect(leftX, lineY, photoWidth, RECEIPT_PHOTO_HEIGHT_PX, 12);
			ctx.clip();
			this.drawImageCover(ctx, receiptImage, leftX, lineY, photoWidth, RECEIPT_PHOTO_HEIGHT_PX);
			ctx.restore();

			ctx.strokeStyle = BORDER_COLOR;
			ctx.lineWidth = 1.5;
			ctx.beginPath();
			ctx.roundRect(leftX, lineY, photoWidth, RECEIPT_PHOTO_HEIGHT_PX, 12);
			ctx.stroke();
		}
	}

	private drawPageFooter(
		ctx: CanvasRenderingContext2D,
		pageNumber: number,
		totalPages: number,
		generatedDateLabel: string
	): void {
		const footerLineY: number = PAGE_HEIGHT_PX - 76;
		ctx.strokeStyle = BORDER_COLOR;
		ctx.lineWidth = 1.5;
		ctx.beginPath();
		ctx.moveTo(PAGE_MARGIN_PX, footerLineY);
		ctx.lineTo(PAGE_WIDTH_PX - PAGE_MARGIN_PX, footerLineY);
		ctx.stroke();

		ctx.fillStyle = TEXT_SECONDARY;
		ctx.font = '18px sans-serif';
		ctx.textBaseline = 'top';
		ctx.textAlign = 'left';
		ctx.fillText(`Car Chronicles · Сформировано ${generatedDateLabel}`, PAGE_MARGIN_PX, footerLineY + 18);

		ctx.textAlign = 'right';
		ctx.fillText(`Страница ${pageNumber} из ${totalPages}`, PAGE_WIDTH_PX - PAGE_MARGIN_PX, footerLineY + 18);
	}

	private wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidthPx: number, font: string): string[] {
		ctx.font = font;
		const paragraphs: string[] = text.split(/\r?\n/);
		const wrappedLines: string[] = [];

		for (const paragraph of paragraphs) {
			const words: string[] = paragraph.trim().split(/\s+/).filter(Boolean);
			if (words.length === 0) {
				continue;
			}
			let currentLine: string = words[0];
			for (let i: number = 1; i < words.length; i++) {
				const candidateLine: string = `${currentLine} ${words[i]}`;
				if (ctx.measureText(candidateLine).width <= maxWidthPx) {
					currentLine = candidateLine;
				} else {
					wrappedLines.push(currentLine);
					currentLine = words[i];
				}
			}
			wrappedLines.push(currentLine);
		}

		return wrappedLines;
	}

	private async tryLoadImage(url: string): Promise<HTMLImageElement | null> {
		try {
			return await this.loadImage(url);
		} catch {
			return null;
		}
	}

	private loadImage(url: string): Promise<HTMLImageElement> {
		return new Promise((resolve, reject) => {
			const image: HTMLImageElement = new Image();
			image.crossOrigin = 'anonymous';
			image.onload = () => resolve(image);
			image.onerror = () => reject(new Error('Image load failed'));
			image.src = url;
		});
	}

	private drawImageCover(
		ctx: CanvasRenderingContext2D,
		image: HTMLImageElement,
		targetX: number,
		targetY: number,
		targetWidth: number,
		targetHeight: number
	): void {
		const naturalWidth: number = image.naturalWidth;
		const naturalHeight: number = image.naturalHeight;
		if (naturalWidth <= 0 || naturalHeight <= 0) {
			return;
		}
		const scale: number = Math.max(targetWidth / naturalWidth, targetHeight / naturalHeight);
		const drawWidth: number = naturalWidth * scale;
		const drawHeight: number = naturalHeight * scale;
		const offsetX: number = (targetWidth - drawWidth) / 2;
		const offsetY: number = (targetHeight - drawHeight) / 2;
		ctx.drawImage(
			image,
			0,
			0,
			naturalWidth,
			naturalHeight,
			targetX + offsetX,
			targetY + offsetY,
			drawWidth,
			drawHeight
		);
	}

	private blobToBase64(blob: Blob): Promise<string> {
		return new Promise((resolve, reject) => {
			const reader: FileReader = new FileReader();
			reader.onloadend = () => {
				const dataUrl: string = reader.result as string;
				const base64: string = dataUrl.indexOf(',') >= 0 ? dataUrl.split(',')[1] : dataUrl;
				resolve(base64 ?? '');
			};
			reader.onerror = () => reject(reader.error);
			reader.readAsDataURL(blob);
		});
	}

	private downloadPdfFile(file: File): void {
		const anchor: HTMLAnchorElement = document.createElement('a');
		anchor.href = URL.createObjectURL(file);
		anchor.download = file.name;
		anchor.click();
		URL.revokeObjectURL(anchor.href);
	}

	private async shareOrDownloadPdfBlob(blob: Blob, title: string, text: string, fileName: string): Promise<void> {
		const isNative: boolean = Capacitor.getPlatform() !== 'web';

		if (isNative) {
			const base64: string = await this.blobToBase64(blob);
			const cacheFileName: string = `service-history-${Date.now()}.pdf`;
			const writeResult = await Filesystem.writeFile({
				path: cacheFileName,
				data: base64,
				directory: Directory.Cache,
			});
			try {
				await Share.share({
					title,
					text,
					url: writeResult.uri,
					dialogTitle: 'PDF сервисной истории',
				});
			} catch (shareError: unknown) {
				if (!this.isShareAbortError(shareError)) {
					throw shareError;
				}
			} finally {
				try {
					await Filesystem.deleteFile({ path: cacheFileName, directory: Directory.Cache });
				} catch {
					// Игнорируем ошибку удаления кэша
				}
			}
			return;
		}

		const pdfFile: File = new File([blob], fileName, { type: 'application/pdf' });
		if (navigator.canShare?.({ files: [pdfFile] })) {
			try {
				await navigator.share({
					title,
					text,
					files: [pdfFile],
				});
				return;
			} catch (shareError: unknown) {
				if (this.isShareAbortError(shareError)) {
					return;
				}
			}
		}

		this.downloadPdfFile(pdfFile);
	}

	private isShareAbortError(error: unknown): boolean {
		if (error instanceof DOMException && error.name === 'AbortError') {
			return true;
		}
		if (error instanceof Error) {
			return error.name === 'AbortError' || /abort|cancel/i.test(error.message);
		}
		return false;
	}
}
