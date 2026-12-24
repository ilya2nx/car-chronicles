import type { CarEvent, RefuelEvent } from '../models/event.model';

export interface FuelConsumptionInterval {
	dateFrom: Date;
	dateTo: Date;
	distanceKm: number;
	liters: number;
	litersPer100Km: number;
}

/** Старые заправки без флага считаются полным баком. */
export function isRefuelFullTank(event: RefuelEvent): boolean {
	return event.metadata.fullTank !== false;
}

/** Старые заправки без флага считаются без пропуска. */
export function isRefuelMissedFillUp(event: RefuelEvent): boolean {
	return event.metadata.missedFillUp === true;
}

export function collectRefuelEvents(events: CarEvent[]): RefuelEvent[] {
	return events.filter((event: CarEvent): event is RefuelEvent => event.eventTypeName === 'refuel');
}

/**
 * Годные интервалы от полного бака до следующего полного бака.
 * Литры неполных заправок входят в интервал. Пропуск делает интервал негодным.
 */
export function buildValidFuelIntervals(refuels: RefuelEvent[]): FuelConsumptionInterval[] {
	const sortedRefuels: RefuelEvent[] = [...refuels].sort(compareRefuels);
	const intervals: FuelConsumptionInterval[] = [];
	let startRefuel: RefuelEvent | null = null;
	let intervalLiters: number = 0;
	let intervalMissed: boolean = false;

	for (const refuel of sortedRefuels) {
		if (startRefuel === null) {
			if (canStartInterval(refuel)) {
				startRefuel = refuel;
				intervalLiters = 0;
				intervalMissed = false;
			}
			continue;
		}

		intervalLiters += refuel.metadata.liters;
		if (isRefuelMissedFillUp(refuel)) {
			intervalMissed = true;
		}

		if (!isRefuelFullTank(refuel)) {
			continue;
		}

		if (!hasOdometer(refuel)) {
			startRefuel = null;
			intervalLiters = 0;
			intervalMissed = false;
			continue;
		}

		const distanceKm: number = (refuel.odometer ?? 0) - (startRefuel.odometer ?? 0);
		if (!intervalMissed && distanceKm > 0 && intervalLiters > 0) {
			intervals.push({
				dateFrom: startRefuel.date,
				dateTo: refuel.date,
				distanceKm,
				liters: intervalLiters,
				litersPer100Km: (intervalLiters / distanceKm) * 100,
			});
		}

		startRefuel = refuel;
		intervalLiters = 0;
		intervalMissed = false;
	}

	return intervals;
}

export function averageLitersPer100Km(intervals: FuelConsumptionInterval[]): number | null {
	if (intervals.length === 0) {
		return null;
	}

	const total: number = intervals.reduce(
		(sum: number, interval: FuelConsumptionInterval) => sum + interval.litersPer100Km,
		0
	);
	return total / intervals.length;
}

function canStartInterval(event: RefuelEvent): boolean {
	return isRefuelFullTank(event) && hasOdometer(event);
}

function hasOdometer(event: RefuelEvent): boolean {
	return event.odometer !== null && event.odometer !== undefined;
}

function compareRefuels(left: RefuelEvent, right: RefuelEvent): number {
	const dateDifference: number = left.date.getTime() - right.date.getTime();
	if (dateDifference !== 0) {
		return dateDifference;
	}
	return (left.odometer ?? 0) - (right.odometer ?? 0);
}
