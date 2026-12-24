import type { DistanceUnit } from '../models/settings.model';
import type { CarReminder, CompleteReminderDto, ReminderKind } from '../models/reminder.model';
import { formatDistance } from './units-format.util';

export type ReminderStatus = 'overdue' | 'soon' | 'upcoming';

export const REMINDER_SOON_DAYS = 30;
export const REMINDER_SOON_KM = 1000;

export const REMINDER_KIND_LABELS: Record<ReminderKind, string> = {
	work: 'Работа',
	document: 'Документ',
};

export const REMINDER_STATUS_LABELS: Record<ReminderStatus, string> = {
	overdue: 'Просрочено',
	soon: 'Скоро',
	upcoming: 'Впереди',
};

interface OdometerSource {
	odometer?: number | null;
}

/** Локальная календарная дата `YYYY-MM-DD`. */
export function toLocalIsoDate(date: Date): string {
	const year: string = String(date.getFullYear());
	const month: string = String(date.getMonth() + 1).padStart(2, '0');
	const day: string = String(date.getDate()).padStart(2, '0');
	return `${year}-${month}-${day}`;
}

export function parseLocalIsoDate(isoDate: string): Date {
	const [yearText, monthText, dayText] = isoDate.split('-');
	return new Date(Number(yearText), Number(monthText) - 1, Number(dayText));
}

export function formatReminderDate(isoDate: string): string {
	return parseLocalIsoDate(isoDate).toLocaleDateString('ru-RU');
}

/** Прибавляет месяцы и не перескакивает на следующий месяц из-за длины февраля. */
export function addMonthsToIsoDate(isoDate: string, months: number): string {
	const sourceDate: Date = parseLocalIsoDate(isoDate);
	const targetMonthIndex: number = sourceDate.getMonth() + months;
	const targetYear: number = sourceDate.getFullYear() + Math.floor(targetMonthIndex / 12);
	const normalizedMonth: number = ((targetMonthIndex % 12) + 12) % 12;
	const lastDayOfTargetMonth: number = new Date(targetYear, normalizedMonth + 1, 0).getDate();
	const targetDay: number = Math.min(sourceDate.getDate(), lastDayOfTargetMonth);
	return toLocalIsoDate(new Date(targetYear, normalizedMonth, targetDay));
}

export function daysBetweenIsoDates(fromIsoDate: string, toIsoDate: string): number {
	const millisecondsPerDay = 24 * 60 * 60 * 1000;
	const fromTime: number = parseLocalIsoDate(fromIsoDate).getTime();
	const toTime: number = parseLocalIsoDate(toIsoDate).getTime();
	return Math.round((toTime - fromTime) / millisecondsPerDay);
}

/**
 * Текущий пробег: максимум начального пробега авто и одометров событий.
 * Если цифр нет, возвращает `null`.
 */
export function getCurrentOdometerKm(
	initialMileage: number | null | undefined,
	events: OdometerSource[]
): number | null {
	const odometerValues: number[] = [];
	if (initialMileage !== null && initialMileage !== undefined) {
		odometerValues.push(initialMileage);
	}
	for (const event of events) {
		if (event.odometer !== null && event.odometer !== undefined) {
			odometerValues.push(event.odometer);
		}
	}
	if (odometerValues.length === 0) {
		return null;
	}
	return Math.max(...odometerValues);
}

function isDateOverdue(dueDate: string | null, todayIsoDate: string): boolean {
	return dueDate !== null && dueDate < todayIsoDate;
}

function isOdometerOverdue(dueOdometer: number | null, currentOdometerKm: number | null): boolean {
	return dueOdometer !== null && currentOdometerKm !== null && currentOdometerKm >= dueOdometer;
}

function isDateSoon(dueDate: string | null, todayIsoDate: string): boolean {
	if (dueDate === null) {
		return false;
	}
	const daysUntilDue: number = daysBetweenIsoDates(todayIsoDate, dueDate);
	return daysUntilDue >= 0 && daysUntilDue <= REMINDER_SOON_DAYS;
}

function isOdometerSoon(dueOdometer: number | null, currentOdometerKm: number | null): boolean {
	if (dueOdometer === null || currentOdometerKm === null) {
		return false;
	}
	const remainingKm: number = dueOdometer - currentOdometerKm;
	return remainingKm > 0 && remainingKm <= REMINDER_SOON_KM;
}

/** Статус срока: просрочено, если сработала дата или пробег. */
export function getReminderStatus(
	reminder: CarReminder,
	today: Date,
	currentOdometerKm: number | null
): ReminderStatus {
	const todayIsoDate: string = toLocalIsoDate(today);
	if (isDateOverdue(reminder.dueDate, todayIsoDate) || isOdometerOverdue(reminder.dueOdometer, currentOdometerKm)) {
		return 'overdue';
	}
	if (isDateSoon(reminder.dueDate, todayIsoDate) || isOdometerSoon(reminder.dueOdometer, currentOdometerKm)) {
		return 'soon';
	}
	return 'upcoming';
}

function statusRank(status: ReminderStatus): number {
	if (status === 'overdue') {
		return 0;
	}
	if (status === 'soon') {
		return 1;
	}
	return 2;
}

function compareNullableDate(left: string | null, right: string | null): number {
	if (left === null && right === null) {
		return 0;
	}
	if (left === null) {
		return 1;
	}
	if (right === null) {
		return -1;
	}
	return left.localeCompare(right);
}

function compareNullableNumber(left: number | null, right: number | null): number {
	if (left === null && right === null) {
		return 0;
	}
	if (left === null) {
		return 1;
	}
	if (right === null) {
		return -1;
	}
	return left - right;
}

/** Сначала просроченные, затем «скоро», внутри группы — ближайшая дата и меньший пробег. */
export function compareReminders(
	left: CarReminder,
	right: CarReminder,
	today: Date,
	currentOdometerKm: number | null
): number {
	const statusDifference: number =
		statusRank(getReminderStatus(left, today, currentOdometerKm)) -
		statusRank(getReminderStatus(right, today, currentOdometerKm));
	if (statusDifference !== 0) {
		return statusDifference;
	}
	const dateDifference: number = compareNullableDate(left.dueDate, right.dueDate);
	if (dateDifference !== 0) {
		return dateDifference;
	}
	return compareNullableNumber(left.dueOdometer, right.dueOdometer);
}

export function sortActiveReminders(
	reminders: CarReminder[],
	today: Date,
	currentOdometerKm: number | null
): CarReminder[] {
	return [...reminders]
		.filter((reminder: CarReminder) => reminder.isActive)
		.sort((left: CarReminder, right: CarReminder) => compareReminders(left, right, today, currentOdometerKm));
}

export function pickNearestReminder(
	reminders: CarReminder[],
	today: Date,
	currentOdometerKm: number | null
): CarReminder | null {
	const sortedReminders: CarReminder[] = sortActiveReminders(reminders, today, currentOdometerKm);
	return sortedReminders[0] ?? null;
}

export function reminderNeedsOdometerToComplete(reminder: CarReminder): boolean {
	return reminder.repeatKm !== null;
}

export interface CompletedReminderState {
	dueDate: string | null;
	dueOdometer: number | null;
	isActive: boolean;
	lastCompletedAt: Date;
	lastCompletedOdometer: number | null;
}

/**
 * Сдвигает срок после «Сделано».
 * Измерение без повтора не меняется. Без повтора срок становится неактивным.
 */
export function buildCompletedReminderState(
	reminder: CarReminder,
	completion: CompleteReminderDto
): CompletedReminderState {
	const hasRepeat: boolean = reminder.repeatMonths !== null || reminder.repeatKm !== null;
	const completedIsoDate: string = toLocalIsoDate(completion.completedAt);
	let nextDueDate: string | null = reminder.dueDate;
	let nextDueOdometer: number | null = reminder.dueOdometer;

	if (reminder.repeatMonths !== null) {
		nextDueDate = addMonthsToIsoDate(completedIsoDate, reminder.repeatMonths);
	}
	if (reminder.repeatKm !== null && completion.completedOdometerKm !== null) {
		nextDueOdometer = completion.completedOdometerKm + reminder.repeatKm;
	}

	return {
		dueDate: nextDueDate,
		dueOdometer: nextDueOdometer,
		isActive: hasRepeat,
		lastCompletedAt: completion.completedAt,
		lastCompletedOdometer: completion.completedOdometerKm,
	};
}

export function formatReminderDueLabel(
	reminder: CarReminder,
	distanceUnit: DistanceUnit,
	currentOdometerKm: number | null
): string {
	const parts: string[] = [];
	if (reminder.dueDate !== null) {
		parts.push(formatReminderDate(reminder.dueDate));
	}
	if (reminder.dueOdometer !== null) {
		parts.push(formatDistance(reminder.dueOdometer, distanceUnit));
		if (currentOdometerKm !== null) {
			const remainingKm: number = reminder.dueOdometer - currentOdometerKm;
			if (remainingKm > 0) {
				parts.push(`осталось ${formatDistance(remainingKm, distanceUnit)}`);
			}
		}
	}
	return parts.join(' · ');
}

export function formatGarageReminderLine(
	reminder: CarReminder,
	today: Date,
	currentOdometerKm: number | null,
	distanceUnit: DistanceUnit
): string {
	const status: ReminderStatus = getReminderStatus(reminder, today, currentOdometerKm);
	const dueLabel: string = formatReminderDueLabel(reminder, distanceUnit, currentOdometerKm);
	if (status === 'upcoming') {
		return `${reminder.title} · ${dueLabel}`;
	}
	return `${REMINDER_STATUS_LABELS[status]}: ${reminder.title} · ${dueLabel}`;
}
