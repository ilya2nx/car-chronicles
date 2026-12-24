import type { DistanceUnit } from '../../../../models/settings.model';
import { displayDistanceToKilometers } from '../../../../utils/units-format.util';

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
