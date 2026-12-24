import type { Car } from './car.model';
import type { CarEvent, EventSyncStatus, EventType, EventTypeName } from './event.model';
import type { CarReminder } from './reminder.model';

/** Событие ленты с подписью автомобиля. */
export type JournalFeedEvent = CarEvent & {
	carSummary?: { brand: string; model: string; year?: number | null };
};

/** Снимок журнала пользователя для чтения без сети. */
export interface JournalSnapshot {
	userId: string;
	cars: Car[];
	events: JournalFeedEvent[];
	eventTypes: EventType[];
	reminders: CarReminder[];
}

/** Запись очереди создания события. */
export interface QueuedEventCreate {
	id: string;
	userId: string;
	carId: string;
	eventTypeName: EventTypeName;
	eventTypeId: number;
	date: Date;
	odometer: number | null;
	notes: string | null;
	cost: number | null;
	metadata: Record<string, unknown>;
	photoFileName: string | null;
	photoMimeType: string | null;
	status: EventSyncStatus;
	createdAt: Date;
	carSummary?: { brand: string; model: string; year?: number | null };
}

export const NEED_NETWORK_TO_MUTATE_EVENT = 'Нужна сеть, чтобы изменить или удалить эту запись';
export const EVENT_SYNC_CONFLICT_MESSAGE =
	'На сервере уже есть другая запись. Серверная версия сохранена, локальная её не заменила.';
