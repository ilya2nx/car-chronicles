import type { Car } from '../models/car.model';
import type { CarEvent, ServiceEvent } from '../models/event.model';
import type { CurrencyCode, DistanceUnit } from '../models/settings.model';
import { sortEventsForFeed } from './event-feed.util';
import { getCurrentOdometerKm } from './reminder.util';
import { formatDistance, formatMoney } from './units-format.util';

export interface ServiceHistoryReportInput {
	car: Car;
	events: CarEvent[];
	currency: CurrencyCode;
	distanceUnit: DistanceUnit;
	includePhotos: boolean;
	generatedAt?: Date;
}

export interface ServiceHistoryReportItem {
	id: string;
	dateLabel: string;
	serviceType: string;
	odometerLabel: string;
	costLabel: string;
	partsCostLabel: string | null;
	notes: string | null;
	receiptPhotoUrl: string | null;
}

export interface ServiceHistoryReport {
	carTitle: string;
	vin: string | null;
	initialMileageLabel: string | null;
	currentMileageLabel: string | null;
	lastServiceMileageLabel: string | null;
	carPhotoUrl: string | null;
	generatedDateLabel: string;
	includePhotos: boolean;
	serviceCount: number;
	totalServiceCostLabel: string;
	totalPartsCostLabel: string | null;
	items: ServiceHistoryReportItem[];
	fileName: string;
}

export interface PdfJpegPage {
	jpegBytes: Uint8Array;
	widthPx: number;
	heightPx: number;
}

const PDF_A4_WIDTH_PT = 595.28;
const PDF_A4_HEIGHT_PT = 841.89;

export function isServiceEvent(event: CarEvent): event is ServiceEvent {
	return event.eventTypeName === 'service';
}

export function buildServiceHistoryPdfFileName(car: Car): string {
	const rawName: string = [car.brand, car.model, car.year].filter(Boolean).join('-').toLowerCase();
	const sanitizedSlug: string = rawName
		.replace(/[^a-z0-9а-яё-]+/gi, '-')
		.replace(/-+/g, '-')
		.replace(/^-|-$/g, '');
	const suffix: string = sanitizedSlug.length > 0 ? sanitizedSlug : 'car';
	return `car-chronicles-service-${suffix}.pdf`;
}

export function formatReportDate(date: Date): string {
	return date.toLocaleDateString('ru-RU', {
		day: '2-digit',
		month: '2-digit',
		year: 'numeric',
	});
}

export function buildServiceHistoryReport(input: ServiceHistoryReportInput): ServiceHistoryReport {
	const generatedAt: Date = input.generatedAt ?? new Date();
	const titleParts: string[] = [input.car.brand, input.car.model].filter(Boolean);
	if (input.car.year !== null && input.car.year !== undefined) {
		titleParts.push(String(input.car.year));
	}
	const carTitle: string = titleParts.join(' ') || 'Автомобиль';

	const sortedServiceEvents: ServiceEvent[] = sortEventsForFeed(input.events.filter(isServiceEvent));

	let totalServiceCost: number = 0;
	let totalPartsCost: number = 0;
	let maxServiceOdometerKm: number | null = null;

	const items: ServiceHistoryReportItem[] = sortedServiceEvents.map((serviceEvent: ServiceEvent) => {
		if (
			serviceEvent.cost !== null &&
			serviceEvent.cost !== undefined &&
			Number.isFinite(serviceEvent.cost) &&
			serviceEvent.cost > 0
		) {
			totalServiceCost += serviceEvent.cost;
		}

		const partsCost: number | null | undefined = serviceEvent.metadata.partsCost;
		const hasValidPartsCost: boolean =
			partsCost !== null && partsCost !== undefined && Number.isFinite(partsCost) && partsCost > 0;
		if (hasValidPartsCost && partsCost !== null && partsCost !== undefined) {
			totalPartsCost += partsCost;
		}

		if (
			serviceEvent.odometer !== null &&
			serviceEvent.odometer !== undefined &&
			Number.isFinite(serviceEvent.odometer)
		) {
			if (maxServiceOdometerKm === null || serviceEvent.odometer > maxServiceOdometerKm) {
				maxServiceOdometerKm = serviceEvent.odometer;
			}
		}

		const serviceTypeTitle: string = serviceEvent.metadata.serviceType?.trim() || 'Сервисное обслуживание';
		const odometerLabel: string =
			serviceEvent.odometer !== null &&
			serviceEvent.odometer !== undefined &&
			Number.isFinite(serviceEvent.odometer)
				? formatDistance(serviceEvent.odometer, input.distanceUnit)
				: '—';
		const costLabel: string =
			serviceEvent.cost !== null && serviceEvent.cost !== undefined && Number.isFinite(serviceEvent.cost)
				? formatMoney(serviceEvent.cost, input.currency, 0)
				: '—';
		const partsCostLabel: string | null =
			hasValidPartsCost && partsCost !== null && partsCost !== undefined
				? formatMoney(partsCost, input.currency, 0)
				: null;
		const trimmedNotes: string = serviceEvent.notes?.trim() ?? '';
		const receiptUrl: string = serviceEvent.metadata.imageUrl?.trim() ?? '';

		return {
			id: serviceEvent.id,
			dateLabel: formatReportDate(serviceEvent.date),
			serviceType: serviceTypeTitle,
			odometerLabel,
			costLabel,
			partsCostLabel,
			notes: trimmedNotes.length > 0 ? trimmedNotes : null,
			receiptPhotoUrl: input.includePhotos && receiptUrl.length > 0 ? receiptUrl : null,
		};
	});

	const currentOdometerKm: number | null = getCurrentOdometerKm(input.car.initialMileage, input.events);
	const initialMileageLabel: string | null =
		input.car.initialMileage !== null &&
		input.car.initialMileage !== undefined &&
		Number.isFinite(input.car.initialMileage)
			? formatDistance(input.car.initialMileage, input.distanceUnit)
			: null;
	const currentMileageLabel: string | null =
		currentOdometerKm !== null ? formatDistance(currentOdometerKm, input.distanceUnit) : null;
	const lastServiceMileageLabel: string | null =
		maxServiceOdometerKm !== null ? formatDistance(maxServiceOdometerKm, input.distanceUnit) : null;

	const trimmedVin: string = input.car.vin?.trim() ?? '';
	const trimmedCarPhoto: string = input.car.imageUrl?.trim() ?? '';

	return {
		carTitle,
		vin: trimmedVin.length > 0 ? trimmedVin : null,
		initialMileageLabel,
		currentMileageLabel,
		lastServiceMileageLabel,
		carPhotoUrl: input.includePhotos && trimmedCarPhoto.length > 0 ? trimmedCarPhoto : null,
		generatedDateLabel: formatReportDate(generatedAt),
		includePhotos: input.includePhotos,
		serviceCount: items.length,
		totalServiceCostLabel: formatMoney(totalServiceCost, input.currency, 0),
		totalPartsCostLabel: totalPartsCost > 0 ? formatMoney(totalPartsCost, input.currency, 0) : null,
		items,
		fileName: buildServiceHistoryPdfFileName(input.car),
	};
}

export function dataUrlToUint8Array(dataUrl: string): Uint8Array {
	const commaIndex: number = dataUrl.indexOf(',');
	const base64Content: string = commaIndex >= 0 ? dataUrl.slice(commaIndex + 1) : dataUrl;
	const binaryString: string = atob(base64Content);
	const bytes: Uint8Array = new Uint8Array(binaryString.length);
	for (let i: number = 0; i < binaryString.length; i++) {
		bytes[i] = binaryString.charCodeAt(i);
	}
	return bytes;
}

/**
 * Собирает многостраничный документ PDF 1.4 из массива JPEG-страниц формата A4.
 */
export function buildPdfFromJpegPages(pages: PdfJpegPage[]): Blob {
	if (pages.length === 0) {
		throw new Error('At least one page is required to build a PDF');
	}

	const encoder: TextEncoder = new TextEncoder();
	const chunks: Uint8Array[] = [];
	const objectOffsets: number[] = [0];
	let currentOffset: number = 0;

	const pushAscii = (text: string): void => {
		const encoded: Uint8Array = encoder.encode(text);
		chunks.push(encoded);
		currentOffset += encoded.byteLength;
	};

	const pushBytes = (bytes: Uint8Array): void => {
		chunks.push(bytes);
		currentOffset += bytes.byteLength;
	};

	const startObject = (objectNumber: number): void => {
		objectOffsets[objectNumber] = currentOffset;
		pushAscii(`${objectNumber} 0 obj\n`);
	};

	const endObject = (): void => {
		pushAscii('endobj\n');
	};

	pushAscii('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

	startObject(1);
	pushAscii('<< /Type /Catalog /Pages 2 0 R >>\n');
	endObject();

	const pageObjectNumbers: number[] = pages.map((_page: PdfJpegPage, index: number) => 3 + index * 3);
	const kidsRefs: string = pageObjectNumbers.map((objNum: number) => `${objNum} 0 R`).join(' ');

	startObject(2);
	pushAscii(`<< /Type /Pages /Kids [ ${kidsRefs} ] /Count ${pages.length} >>\n`);
	endObject();

	pages.forEach((page: PdfJpegPage, index: number) => {
		const pageObjNum: number = 3 + index * 3;
		const contentObjNum: number = pageObjNum + 1;
		const imageObjNum: number = pageObjNum + 2;

		startObject(pageObjNum);
		pushAscii(
			`<< /Type /Page /Parent 2 0 R /MediaBox [ 0 0 ${PDF_A4_WIDTH_PT} ${PDF_A4_HEIGHT_PT} ] ` +
				`/Resources << /XObject << /Im0 ${imageObjNum} 0 R >> >> /Contents ${contentObjNum} 0 R >>\n`
		);
		endObject();

		const contentStreamText: string = `q ${PDF_A4_WIDTH_PT} 0 0 ${PDF_A4_HEIGHT_PT} 0 0 cm /Im0 Do Q\n`;
		const contentStreamBytes: Uint8Array = encoder.encode(contentStreamText);

		startObject(contentObjNum);
		pushAscii(`<< /Length ${contentStreamBytes.byteLength} >>\nstream\n`);
		pushBytes(contentStreamBytes);
		pushAscii('endstream\n');
		endObject();

		startObject(imageObjNum);
		pushAscii(
			`<< /Type /XObject /Subtype /Image /Width ${page.widthPx} /Height ${page.heightPx} ` +
				`/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.jpegBytes.byteLength} >>\nstream\n`
		);
		pushBytes(page.jpegBytes);
		pushAscii('\nendstream\n');
		endObject();
	});

	const totalObjects: number = 2 + pages.length * 3;
	const xrefOffset: number = currentOffset;

	pushAscii(`xref\n0 ${totalObjects + 1}\n`);
	pushAscii('0000000000 65535 f \n');
	for (let i: number = 1; i <= totalObjects; i++) {
		const offsetStr: string = String(objectOffsets[i] ?? 0).padStart(10, '0');
		pushAscii(`${offsetStr} 00000 n \n`);
	}

	pushAscii(`trailer\n<< /Size ${totalObjects + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

	const totalByteLength: number = currentOffset;
	const pdfBuffer: ArrayBuffer = new ArrayBuffer(totalByteLength);
	const pdfBytes: Uint8Array = new Uint8Array(pdfBuffer);
	let writePosition: number = 0;
	for (const chunk of chunks) {
		pdfBytes.set(chunk, writePosition);
		writePosition += chunk.byteLength;
	}

	return new Blob([pdfBuffer], { type: 'application/pdf' });
}
