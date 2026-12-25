import { TestBed } from '@angular/core/testing';
import type { Car } from '../models/car.model';
import type { ServiceEvent } from '../models/event.model';
import { createCar, createServiceEvent } from '../testing/event-fixtures';
import { ServiceHistoryPdfService } from './service-history-pdf.service';
import { SettingsService } from './settings.service';

describe('ServiceHistoryPdfService', () => {
	let service: ServiceHistoryPdfService;

	beforeEach(() => {
		TestBed.configureTestingModule({
			providers: [
				ServiceHistoryPdfService,
				{
					provide: SettingsService,
					useValue: {
						currency: () => 'RUB',
						distanceUnit: () => 'km',
						accentColor: () => 'blue',
					},
				},
			],
		});
		service = TestBed.inject(ServiceHistoryPdfService);
	});

	it('generates a valid PDF blob for a car with service records', async () => {
		const car: Car = createCar({
			brand: 'Toyota',
			model: 'Camry',
			year: 2020,
			initialMileage: 10000,
		});
		const serviceEvents: ServiceEvent[] = [
			createServiceEvent({
				id: 'srv-1',
				odometer: 18500,
				cost: 12400,
				notes: 'Замена масла, масляного и воздушного фильтра',
				metadata: { serviceType: 'Плановое ТО', partsCost: 6400 },
			}),
		];

		const { blob, report } = await service.generateServiceHistoryPdf(car, serviceEvents, {
			includePhotos: false,
		});
		const pdfBuffer: ArrayBuffer = await blob.arrayBuffer();
		const pdfHeader: string = new TextDecoder('latin1').decode(pdfBuffer.slice(0, 16));

		expect(blob.type).toBe('application/pdf');
		expect(blob.size).toBeGreaterThan(500);
		expect(pdfHeader.startsWith('%PDF-1.4')).toBeTrue();
		expect(report.serviceCount).toBe(1);
		expect(report.items[0].serviceType).toBe('Плановое ТО');
	});

	it('paginates into multiple PDF pages when there are many service records', async () => {
		const car: Car = createCar();
		const manyEvents: ServiceEvent[] = Array.from({ length: 14 }, (_unused: unknown, index: number) =>
			createServiceEvent({
				id: `srv-${index + 1}`,
				date: new Date(2026, 0, index + 1, 10, 0, 0),
				odometer: 15000 + index * 1000,
				cost: 5000 + index * 500,
				notes: 'Подробное описание выполненных сервисных работ и проверка ходовой части на подъёмнике',
				metadata: {
					serviceType: `Сервисное обслуживание #${index + 1}`,
					partsCost: 2500,
				},
			})
		);

		const { blob } = await service.generateServiceHistoryPdf(car, manyEvents, {
			includePhotos: false,
		});
		const pdfText: string = new TextDecoder('latin1').decode(await blob.arrayBuffer());

		expect(pdfText).toContain('/Type /Pages');
		expect(pdfText).not.toContain('/Count 1 ');
	});

	it('falls back to file download when Web Share API is unavailable', async () => {
		const car: Car = createCar({ brand: 'Toyota', model: 'Camry', year: 2020 });
		const anchorSpy: jasmine.SpyObj<HTMLAnchorElement> = jasmine.createSpyObj<HTMLAnchorElement>('a', ['click']);
		const originalCreateElement = document.createElement.bind(document);
		spyOn(document, 'createElement').and.callFake((tagName: string): HTMLElement => {
			if (tagName === 'a') {
				return anchorSpy;
			}
			return originalCreateElement(tagName);
		});
		if (typeof navigator.canShare === 'function') {
			spyOn(navigator, 'canShare').and.returnValue(false);
		}

		await service.shareServiceHistoryPdf(car, [], { includePhotos: false });

		expect(anchorSpy.click).toHaveBeenCalledTimes(1);
		expect(anchorSpy.download).toBe('car-chronicles-service-toyota-camry-2020.pdf');
	});
});
