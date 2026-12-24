import type { CarEvent } from '../models/event.model';

/**
 * Дата карточки: календарный день события и время добавления записи.
 */
export function getEventCardDateTime(eventDate: Date, createdAt: Date): Date {
	return new Date(
		eventDate.getFullYear(),
		eventDate.getMonth(),
		eventDate.getDate(),
		createdAt.getHours(),
		createdAt.getMinutes(),
		createdAt.getSeconds(),
		createdAt.getMilliseconds()
	);
}

/** Новые сверху: тот же момент, что на карточке — день события и время добавления. */
export function compareEventsForFeed(left: CarEvent, right: CarEvent): number {
	const leftTime: number = getEventCardDateTime(left.date, left.createdAt).getTime();
	const rightTime: number = getEventCardDateTime(right.date, right.createdAt).getTime();
	if (rightTime !== leftTime) {
		return rightTime - leftTime;
	}
	return right.id.localeCompare(left.id);
}

export function sortEventsForFeed<T extends CarEvent>(events: T[]): T[] {
	return [...events].sort((left: T, right: T) => compareEventsForFeed(left, right));
}
