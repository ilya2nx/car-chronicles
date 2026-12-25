export type EventTypeName = 'refuel' | 'photo' | 'wash' | 'service' | 'expense';

/** Категория прочего расхода (задача 15). */
export type ExpenseCategory = 'insurance' | 'tax' | 'parking' | 'fine' | 'tires' | 'other';

/** Состояние записи относительно сервера. Нет поля — обычная серверная запись. */
export type EventSyncStatus = 'pending' | 'conflict';

export interface BaseEvent {
	id: string;
	carId: string;
	eventTypeId: number;
	eventTypeName: EventTypeName;
	date: Date;
	odometer?: number | null;
	notes?: string | null;
	cost?: number | null;
	createdAt: Date;
	syncStatus?: EventSyncStatus;
}

export interface RefuelEvent extends BaseEvent {
	eventTypeName: 'refuel';
	metadata: {
		liters: number;
		pricePerLiter?: number | null;
		fullTank?: boolean;
		missedFillUp?: boolean;
	};
}

export interface PhotoEvent extends BaseEvent {
	eventTypeName: 'photo';
	metadata: {
		imageUrl: string;
	};
}

export interface WashEvent extends BaseEvent {
	eventTypeName: 'wash';
	metadata: {
		washType: 'self' | 'automatic';
		imageUrl?: string;
	};
}

export interface ServiceEvent extends BaseEvent {
	eventTypeName: 'service';
	metadata: {
		serviceType: string;
		partsCost?: number | null;
		imageUrl?: string;
	};
}

export interface ExpenseEvent extends BaseEvent {
	eventTypeName: 'expense';
	metadata: {
		category: ExpenseCategory;
	};
}

export type CarEvent = RefuelEvent | PhotoEvent | WashEvent | ServiceEvent | ExpenseEvent;

export interface CreateEventDto {
	carId: string;
	eventTypeName: EventTypeName;
	date?: Date;
	odometer?: number | null;
	notes?: string | null;
	cost?: number | null;
	metadata: Record<string, unknown>;
}

/** Поля для обновления строки `car_events` (тип события не меняем в UI). */
export interface UpdateEventDto {
	eventTypeName: EventTypeName;
	date?: Date;
	odometer?: number | null;
	notes?: string | null;
	cost?: number | null;
	metadata: Record<string, unknown>;
}

export interface EventType {
	id: number;
	name: EventTypeName;
	icon: string;
	createdAt: Date;
}
