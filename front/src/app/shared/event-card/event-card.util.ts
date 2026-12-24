import type { CarEvent, EventTypeName } from '../../models/event.model';

const EVENT_ICON_MAP: Record<EventTypeName, string> = {
	refuel: 'flash',
	photo: 'camera',
	wash: 'water',
	service: 'construct',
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
			return typeof liters === 'number' ? `Заправка • ${liters} л` : 'Заправка';
		}
		case 'photo':
			return event.notes?.trim() || 'Фото';
		case 'wash': {
			const washType = event.metadata?.washType === 'automatic' ? 'автомойка' : 'самостоятельная';
			return `Мойка (${washType})`;
		}
		case 'service':
			return event.metadata?.serviceType?.trim() || 'Техническое обслуживание';
		default:
			return 'Событие';
	}
}

/**
 * URL фото события (если есть): photo — imageUrl, wash — imageUrl в metadata.
 */
export function getEventImageUrl(event: CarEvent): string | null {
	if (event.eventTypeName === 'photo' && event.metadata?.imageUrl) {
		return event.metadata.imageUrl as string;
	}
	if (event.eventTypeName === 'wash' && event.metadata?.imageUrl) {
		return event.metadata.imageUrl as string;
	}
	return null;
}
