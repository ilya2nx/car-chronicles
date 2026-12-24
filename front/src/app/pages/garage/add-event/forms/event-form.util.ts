import type { DistanceUnit } from '../../../../models/settings.model';
import { toLocalIsoDate } from '../../../../utils/reminder.util';
import { displayDistanceToKilometers } from '../../../../utils/units-format.util';

/** Сегодняшняя дата или дата события в локальном формате `YYYY-MM-DD` для `<ion-input type="date">`. */
export function toEventFormIsoDate(date: Date = new Date()): string {
	return toLocalIsoDate(date);
}

/** Переводит `YYYY-MM-DD` из формы в локальный полдень выбранного дня. */
export function eventFormIsoDateToDate(dateStr: string | null | undefined, fallback: Date = new Date()): Date {
	const trimmed: string = dateStr?.trim() ?? '';
	if (!trimmed) {
		return fallback;
	}
	return new Date(`${trimmed}T12:00:00`);
}

export function parseNum(val: number | string | null | undefined): number | undefined {
	if (val === null || val === undefined || val === '') return undefined;
	const numValue: number = typeof val === 'string' ? parseFloat(val) : val;
	return isNaN(numValue) ? undefined : numValue;
}

/** Пробег из поля формы (единицы отображения) в километры для `car_events.odometer`. */
export function formOdometerToKilometers(
	rawOdometer: unknown,
	unit: DistanceUnit,
	storedOdometerKm: number | null
): number | null {
	const odometerDisplay: number | undefined =
		typeof rawOdometer === 'number' || typeof rawOdometer === 'string' ? parseNum(rawOdometer) : undefined;
	if (odometerDisplay === undefined) {
		return null;
	}
	return displayDistanceToKilometers(odometerDisplay, unit, storedOdometerKm);
}
