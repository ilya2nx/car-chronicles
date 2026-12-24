import type { CarEvent, EventTypeName } from '../../models/event.model';
import type { DistanceUnit } from '../../models/settings.model';
import { formatDistance } from '../../utils/units-format.util';
import { getExpenseCategoryLabel } from '../../utils/expense-category.util';

const EVENT_ICON_MAP: Record<EventTypeName, string> = {
	refuel: 'flash',
	photo: 'camera',
	wash: 'water',
	service: 'construct',
	expense: 'receipt',
};

/**
 * Иконка типа события для ion-icon (без суффикса -outline).
 */
export function getEventIcon(eventTypeName: EventTypeName): string {
	return EVENT_ICON_MAP[eventTypeName] ?? 'ellipse';
}

/**
 * Краткое описание события для карточки.
 */
export function getEventDescription(event: CarEvent): string {
	switch (event.eventTypeName) {
		case 'refuel': {
			const liters = event.metadata?.liters;
			if (typeof liters !== 'number') {
				return 'Заправка';
			}
			const parts: string[] = [`Заправка • ${liters} л`];
			if (event.metadata.fullTank === false) {
				parts.push('неполный бак');
			}
			if (event.metadata.missedFillUp === true) {
				parts.push('пропуск');
			}
			return parts.join(' • ');
		}
		case 'photo':
			return event.notes?.trim() || 'Фото';
		case 'wash': {
			const washType = event.metadata?.washType === 'automatic' ? 'автомойка' : 'самостоятельная';
			return `Мойка (${washType})`;
		}
		case 'service':
			return event.metadata?.serviceType?.trim() || 'Техническое обслуживание';
		case 'expense':
			return `Расход • ${getExpenseCategoryLabel(event.metadata?.category)}`;
		default:
			return 'Событие';
	}
}

/**
 * Пробег события в единицах настроек. Без одометра строка не показывается.
 */
export function getEventOdometerLabel(event: CarEvent, unit: DistanceUnit): string | null {
	if (event.odometer === null || event.odometer === undefined) {
		return null;
	}
	return formatDistance(event.odometer, unit);
}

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

/**
 * URL фото события (если есть): photo — imageUrl, wash / service — imageUrl в metadata.
 */
export function getEventImageUrl(event: CarEvent): string | null {
	if (event.eventTypeName === 'photo' && event.metadata?.imageUrl) {
		return event.metadata.imageUrl as string;
	}
	if (event.eventTypeName === 'wash' && event.metadata?.imageUrl) {
		return event.metadata.imageUrl as string;
	}
	if (event.eventTypeName === 'service' && event.metadata?.imageUrl) {
		return event.metadata.imageUrl as string;
	}
	return null;
}
