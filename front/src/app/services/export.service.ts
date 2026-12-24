import { Injectable, inject } from '@angular/core';
import { Observable, of } from 'rxjs';
import { switchMap, map, catchError } from 'rxjs/operators';
import { Car } from '../models/car.model';
import { CarEvent } from '../models/event.model';
import { CarService } from './car.service';
import { EventService } from './event.service';

export type ExportFormat = 'json' | 'csv';

export interface ExportPayload {
	cars: Car[];
	events: (CarEvent & { carBrand?: string; carModel?: string })[];
	exportedAt: string;
}

@Injectable({ providedIn: 'root' })
export class ExportService {
	private readonly carService = inject(CarService);
	private readonly eventService = inject(EventService);

	/**
	 * Собирает все автомобили и события пользователя и отдаёт payload для экспорта.
	 */
	public getExportData(): Observable<{ data: ExportPayload; error: string | null }> {
		return this.carService.getCars().pipe(
			switchMap(({ data: cars, error: carsError }) => {
				if (carsError) return of({ data: null as unknown as ExportPayload, error: carsError });
				return this.eventService.getAllEventsForUser().pipe(
					map(({ data: events, error: eventsError }) => {
						if (eventsError) return { data: null as unknown as ExportPayload, error: eventsError };
						const payload: ExportPayload = {
							cars: cars.map((car) => ({ ...car })),
							events: (events ?? []).map((e) => ({
								...e,
								carBrand: e.carSummary?.brand,
								carModel: e.carSummary?.model,
							})),
							exportedAt: new Date().toISOString(),
						};
						return { data: payload, error: null };
					})
				);
			}),
			catchError((err) => of({ data: null as unknown as ExportPayload, error: err.message }))
		);
	}

	/**
	 * Формирует JSON-строку для выгрузки.
	 */
	public toJson(payload: ExportPayload): string {
		const serialized = {
			...payload,
			cars: payload.cars.map((car) => ({
				...car,
				createdAt: car.createdAt.toISOString(),
				updatedAt: car.updatedAt.toISOString(),
			})),
			events: payload.events.map((e) => ({
				...e,
				date: e.date instanceof Date ? e.date.toISOString() : e.date,
				createdAt: e.createdAt.toISOString(),
			})),
		};
		return JSON.stringify(serialized, null, 2);
	}

	/**
	 * Формирует CSV: один лист автомобили, один — события (упрощённо).
	 */
	public toCsv(payload: ExportPayload): string {
		const lines: string[] = [];
		lines.push('"Тип","ID","Марка","Модель","Год","VIN","Пробег нач.","Создан"');
		for (const car of payload.cars) {
			lines.push(
				[
					'car',
					car.id,
					car.brand,
					car.model,
					car.year ?? '',
					car.vin ?? '',
					car.initialMileage ?? '',
					car.createdAt.toISOString(),
				]
					.map((val) => `"${String(val).replace(/"/g, '""')}"`)
					.join(',')
			);
		}
		lines.push('');
		lines.push('"Тип","ID","car_id","Тип события","Дата","Пробег","Заметки","Стоимость","Создан"');
		for (const ev of payload.events) {
			lines.push(
				[
					'event',
					ev.id,
					ev.carId,
					ev.eventTypeName,
					ev.date instanceof Date ? ev.date.toISOString() : ev.date,
					ev.odometer ?? '',
					ev.notes ?? '',
					ev.cost ?? '',
					ev.createdAt.toISOString(),
				]
					.map((val) => `"${String(val).replace(/"/g, '""')}"`)
					.join(',')
			);
		}
		return '\uFEFF' + lines.join('\r\n'); // BOM для Excel
	}

	/**
	 * Скачивает файл в браузере.
	 */
	public downloadFile(content: string, filename: string, mimeType: string): void {
		const blob = new Blob([content], { type: mimeType });
		const url = URL.createObjectURL(blob);
		const anchor = document.createElement('a');
		anchor.href = url;
		anchor.download = filename;
		anchor.click();
		URL.revokeObjectURL(url);
	}
}
