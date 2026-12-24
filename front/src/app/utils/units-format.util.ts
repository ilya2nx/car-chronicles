import { CURRENCY_OPTIONS, DISTANCE_OPTIONS, type CurrencyCode, type DistanceUnit } from '../models/settings.model';

/** 1 миля = 1.609344 км. В базе пробег всегда хранится в километрах. */
export const KILOMETERS_PER_MILE = 1.609344;

export function getCurrencySymbol(currency: CurrencyCode): string {
	const option: { value: CurrencyCode; label: string; symbol: string } | undefined = CURRENCY_OPTIONS.find(
		(currencyOption) => currencyOption.value === currency
	);
	return option?.symbol ?? '₽';
}

export function getDistanceUnitLabel(unit: DistanceUnit): string {
	const option: { value: DistanceUnit; label: string } | undefined = DISTANCE_OPTIONS.find(
		(distanceOption) => distanceOption.value === unit
	);
	return option?.label ?? 'км';
}

export function formatMoney(amount: number, currency: CurrencyCode, fractionDigits: number = 2): string {
	return new Intl.NumberFormat('ru-RU', {
		style: 'currency',
		currency,
		minimumFractionDigits: fractionDigits,
		maximumFractionDigits: fractionDigits,
	}).format(amount);
}

export function kilometersToDisplay(kilometers: number, unit: DistanceUnit): number {
	if (unit === 'km') {
		return kilometers;
	}
	return Math.round(kilometers / KILOMETERS_PER_MILE);
}

export function displayDistanceToKilometers(
	displayValue: number,
	unit: DistanceUnit,
	originalKilometers?: number | null
): number {
	if (
		originalKilometers !== null &&
		originalKilometers !== undefined &&
		kilometersToDisplay(originalKilometers, unit) === displayValue
	) {
		return originalKilometers;
	}

	if (unit === 'km') {
		return displayValue;
	}

	return Math.round(displayValue * KILOMETERS_PER_MILE);
}

export function formatDistance(kilometers: number, unit: DistanceUnit): string {
	const displayValue: number = kilometersToDisplay(kilometers, unit);
	const formattedValue: string = new Intl.NumberFormat('ru-RU').format(displayValue);
	return `${formattedValue} ${getDistanceUnitLabel(unit)}`;
}
