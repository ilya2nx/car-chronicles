import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { createCar, createRefuelEvent } from '../testing/event-fixtures';
import { CarService } from './car.service';
import { EventService } from './event.service';
import { ExportService, type ExportPayload } from './export.service';

describe('ExportService', () => {
	let service: ExportService;
	let carServiceSpy: jasmine.SpyObj<CarService>;
	let eventServiceSpy: jasmine.SpyObj<EventService>;

	beforeEach(() => {
		carServiceSpy = jasmine.createSpyObj<CarService>('CarService', ['getCars']);
		eventServiceSpy = jasmine.createSpyObj<EventService>('EventService', ['getAllEventsForUser']);

		TestBed.configureTestingModule({
			providers: [
				ExportService,
				{ provide: CarService, useValue: carServiceSpy },
				{ provide: EventService, useValue: eventServiceSpy },
			],
		});

		service = TestBed.inject(ExportService);
	});

	it('builds export payload from cars and events', (done: DoneFn) => {
		const car = createCar();
		const event = { ...createRefuelEvent(), carSummary: { brand: 'Toyota', model: 'Camry', year: 2020 } };
		carServiceSpy.getCars.and.returnValue(of({ data: [car], error: null }));
		eventServiceSpy.getAllEventsForUser.and.returnValue(of({ data: [event], error: null }));

		service.getExportData().subscribe((result) => {
			expect(result.error).toBeNull();
			expect(result.data.cars).toEqual([car]);
			expect(result.data.events[0].carBrand).toBe('Toyota');
			expect(result.data.events[0].carModel).toBe('Camry');
			expect(result.data.exportedAt).toBeTruthy();
			done();
		});
	});

	it('serializes dates to ISO strings in JSON', () => {
		const payload: ExportPayload = {
			cars: [createCar()],
			events: [createRefuelEvent()],
			exportedAt: '2026-03-20T00:00:00.000Z',
		};

		const json: string = service.toJson(payload);
		const parsed: { cars: { createdAt: string }[]; events: { date: string }[] } = JSON.parse(json) as {
			cars: { createdAt: string }[];
			events: { date: string }[];
		};

		expect(parsed.cars[0].createdAt).toBe(createCar().createdAt.toISOString());
		expect(parsed.events[0].date).toBe(createRefuelEvent().date.toISOString());
	});

	it('builds Excel-friendly CSV with BOM and escaped quotes', () => {
		const payload: ExportPayload = {
			cars: [createCar({ brand: 'Toyota "Gazoo"' })],
			events: [createRefuelEvent({ notes: 'Полный бак "95"' })],
			exportedAt: '2026-03-20T00:00:00.000Z',
		};

		const csv: string = service.toCsv(payload);

		expect(csv.startsWith('\uFEFF')).toBeTrue();
		expect(csv).toContain('"Toyota ""Gazoo"""');
		expect(csv).toContain('"Полный бак ""95"""');
		expect(csv).not.toContain('""""');
		expect(csv).toContain('"car"');
		expect(csv).toContain('"event"');
	});
});
