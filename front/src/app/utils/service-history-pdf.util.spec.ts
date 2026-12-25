import type { Car } from '../models/car.model';
import type { CarEvent, ServiceEvent } from '../models/event.model';
import { createCar, createRefuelEvent, createServiceEvent } from '../testing/event-fixtures';
import {
	buildPdfFromJpegPages,
	buildServiceHistoryPdfFileName,
	buildServiceHistoryReport,
	type PdfJpegPage,
	type ServiceHistoryReport,
} from './service-history-pdf.util';

describe('service-history-pdf.util', () => {
	it('builds report only from service events sorted newest first with mileage and totals', () => {
		const car: Car = createCar({
			brand: 'Toyota',
			model: 'Camry',
			year: 2020,
			vin: 'JTDBR32E720123456',
			initialMileage: 10000,
			imageUrl: 'https://example.supabase.co/car.jpg',
		});
		const olderService: ServiceEvent = createServiceEvent({
			id: 'service-1',
			date: new Date(2026, 1, 10, 10, 0, 0),
			createdAt: new Date(2026, 1, 10, 10, 0, 0),
			odometer: 15000,
			cost: 8500,
			notes: 'Масло 5W-30 и фильтр',
			metadata: {
				serviceType: 'Замена масла',
				partsCost: 4200,
				imageUrl: 'https://example.supabase.co/receipt-1.jpg',
			},
		});
		const newerService: ServiceEvent = createServiceEvent({
			id: 'service-2',
			date: new Date(2026, 5, 20, 14, 30, 0),
			createdAt: new Date(2026, 5, 20, 14, 30, 0),
			odometer: 22400,
			cost: 16500,
			notes: 'Передние колодки',
			metadata: {
				serviceType: 'Замена тормозных колодок',
				partsCost: 9800,
			},
		});
		const refuel: CarEvent = createRefuelEvent({
			id: 'refuel-1',
			date: new Date(2026, 6, 1, 9, 0, 0),
			odometer: 23100,
			cost: 3200,
		});

		const report: ServiceHistoryReport = buildServiceHistoryReport({
			car,
			events: [olderService, refuel, newerService],
			currency: 'RUB',
			distanceUnit: 'km',
			includePhotos: true,
			generatedAt: new Date(2026, 11, 25, 12, 0, 0),
		});

		expect(report.carTitle).toBe('Toyota Camry 2020');
		expect(report.vin).toBe('JTDBR32E720123456');
		expect(report.serviceCount).toBe(2);
		expect(report.currentMileageLabel).toContain('23');
		expect(report.lastServiceMileageLabel).toContain('22');
		expect(report.totalServiceCostLabel).toContain('25');
		expect(report.totalPartsCostLabel).toContain('14');
		expect(report.carPhotoUrl).toBe('https://example.supabase.co/car.jpg');
		expect(report.items.map((item) => item.id)).toEqual(['service-2', 'service-1']);
		expect(report.items[1].receiptPhotoUrl).toBe('https://example.supabase.co/receipt-1.jpg');
	});

	it('omits car and receipt photo URLs when includePhotos is false', () => {
		const car: Car = createCar({
			imageUrl: 'https://example.supabase.co/car.jpg',
		});
		const service: ServiceEvent = createServiceEvent({
			metadata: {
				serviceType: 'ТО-1',
				imageUrl: 'https://example.supabase.co/receipt.jpg',
			},
		});

		const report: ServiceHistoryReport = buildServiceHistoryReport({
			car,
			events: [service],
			currency: 'USD',
			distanceUnit: 'mi',
			includePhotos: false,
		});

		expect(report.carPhotoUrl).toBeNull();
		expect(report.items[0].receiptPhotoUrl).toBeNull();
		expect(report.items[0].odometerLabel).toContain('ми');
	});

	it('builds a clean filename from car brand, model, and year', () => {
		const car: Car = createCar({ brand: ' Skoda ', model: 'Octavia A7', year: 2019 });
		const fileName: string = buildServiceHistoryPdfFileName(car);
		expect(fileName).toBe('car-chronicles-service-skoda-octavia-a7-2019.pdf');
	});

	it('creates a valid multi-page PDF 1.4 blob from JPEG pages', async () => {
		const fakeJpegBytes: Uint8Array = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
		const pages: PdfJpegPage[] = [
			{ jpegBytes: fakeJpegBytes, widthPx: 1240, heightPx: 1754 },
			{ jpegBytes: fakeJpegBytes, widthPx: 1240, heightPx: 1754 },
		];

		const pdfBlob: Blob = buildPdfFromJpegPages(pages);
		const pdfBuffer: ArrayBuffer = await pdfBlob.arrayBuffer();
		const pdfText: string = new TextDecoder('latin1').decode(pdfBuffer);

		expect(pdfBlob.type).toBe('application/pdf');
		expect(pdfText.startsWith('%PDF-1.4')).toBeTrue();
		expect(pdfText).toContain('/Type /Catalog');
		expect(pdfText).toContain('/Count 2');
		expect(pdfText).toContain('/Filter /DCTDecode');
		expect(pdfText).toContain('xref');
		expect(pdfText.trim().endsWith('%%EOF')).toBeTrue();
	});
});
