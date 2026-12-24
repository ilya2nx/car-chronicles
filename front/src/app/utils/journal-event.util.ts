import type { Car } from '../models/car.model';
import type { CarEvent, EventTypeName } from '../models/event.model';
import type { JournalFeedEvent, QueuedEventCreate } from '../models/journal-store.model';
import type { CarReminder } from '../models/reminder.model';
import type { EventType } from '../models/event.model';

interface StoredCar {
	id: string;
	userId: string;
	brand: string;
	model: string;
	year?: number | null;
	vin?: string | null;
	imageUrl?: string | null;
	initialMileage?: number | null;
	createdAt: string;
	updatedAt: string;
}

interface StoredEvent {
	id: string;
	carId: string;
	eventTypeId: number;
	eventTypeName: EventTypeName;
	date: string;
	odometer?: number | null;
	notes?: string | null;
	cost?: number | null;
	createdAt: string;
	syncStatus?: 'pending' | 'conflict';
	metadata: Record<string, unknown>;
	carSummary?: { brand: string; model: string; year?: number | null };
}

interface StoredReminder {
	id: string;
	carId: string;
	title: string;
	kind: 'work' | 'document';
	dueDate: string | null;
	dueOdometer: number | null;
	repeatMonths: number | null;
	repeatKm: number | null;
	lastCompletedAt: string | null;
	lastCompletedOdometer: number | null;
	isActive: boolean;
	createdAt: string;
	updatedAt: string;
}

interface StoredEventType {
	id: number;
	name: EventTypeName;
	icon: string;
	createdAt: string;
}

export interface StoredJournalSnapshot {
	userId: string;
	cars: StoredCar[];
	events: StoredEvent[];
	eventTypes: StoredEventType[];
	reminders: StoredReminder[];
}

export interface StoredQueuedEventCreate {
	id: string;
	userId: string;
	carId: string;
	eventTypeName: EventTypeName;
	eventTypeId: number;
	date: string;
	odometer: number | null;
	notes: string | null;
	cost: number | null;
	metadata: Record<string, unknown>;
	photoFileName: string | null;
	photoMimeType: string | null;
	status: 'pending' | 'conflict';
	createdAt: string;
	carSummary?: { brand: string; model: string; year?: number | null };
}

export function serializeCar(car: Car): StoredCar {
	return {
		id: car.id,
		userId: car.userId,
		brand: car.brand,
		model: car.model,
		year: car.year,
		vin: car.vin,
		imageUrl: car.imageUrl,
		initialMileage: car.initialMileage,
		createdAt: car.createdAt.toISOString(),
		updatedAt: car.updatedAt.toISOString(),
	};
}

export function deserializeCar(stored: StoredCar): Car {
	return {
		...stored,
		createdAt: new Date(stored.createdAt),
		updatedAt: new Date(stored.updatedAt),
	};
}

export function serializeEvent(event: JournalFeedEvent): StoredEvent {
	return {
		id: event.id,
		carId: event.carId,
		eventTypeId: event.eventTypeId,
		eventTypeName: event.eventTypeName,
		date: event.date.toISOString(),
		odometer: event.odometer,
		notes: event.notes,
		cost: event.cost,
		createdAt: event.createdAt.toISOString(),
		syncStatus: event.syncStatus,
		metadata: { ...event.metadata },
		carSummary: event.carSummary,
	};
}

export function deserializeEvent(stored: StoredEvent): JournalFeedEvent {
	return {
		id: stored.id,
		carId: stored.carId,
		eventTypeId: stored.eventTypeId,
		eventTypeName: stored.eventTypeName,
		date: new Date(stored.date),
		odometer: stored.odometer,
		notes: stored.notes,
		cost: stored.cost,
		createdAt: new Date(stored.createdAt),
		syncStatus: stored.syncStatus,
		metadata: { ...stored.metadata },
		carSummary: stored.carSummary,
	} as JournalFeedEvent;
}

export function serializeReminder(reminder: CarReminder): StoredReminder {
	return {
		id: reminder.id,
		carId: reminder.carId,
		title: reminder.title,
		kind: reminder.kind,
		dueDate: reminder.dueDate,
		dueOdometer: reminder.dueOdometer,
		repeatMonths: reminder.repeatMonths,
		repeatKm: reminder.repeatKm,
		lastCompletedAt: reminder.lastCompletedAt ? reminder.lastCompletedAt.toISOString() : null,
		lastCompletedOdometer: reminder.lastCompletedOdometer,
		isActive: reminder.isActive,
		createdAt: reminder.createdAt.toISOString(),
		updatedAt: reminder.updatedAt.toISOString(),
	};
}

export function deserializeReminder(stored: StoredReminder): CarReminder {
	return {
		...stored,
		lastCompletedAt: stored.lastCompletedAt ? new Date(stored.lastCompletedAt) : null,
		createdAt: new Date(stored.createdAt),
		updatedAt: new Date(stored.updatedAt),
	};
}

export function serializeEventType(eventType: EventType): StoredEventType {
	return {
		id: eventType.id,
		name: eventType.name,
		icon: eventType.icon,
		createdAt: eventType.createdAt.toISOString(),
	};
}

export function deserializeEventType(stored: StoredEventType): EventType {
	return {
		id: stored.id,
		name: stored.name,
		icon: stored.icon,
		createdAt: new Date(stored.createdAt),
	};
}

export function serializeQueuedEvent(item: QueuedEventCreate): StoredQueuedEventCreate {
	return {
		...item,
		date: item.date.toISOString(),
		createdAt: item.createdAt.toISOString(),
		metadata: { ...item.metadata },
	};
}

export function deserializeQueuedEvent(stored: StoredQueuedEventCreate): QueuedEventCreate {
	return {
		...stored,
		date: new Date(stored.date),
		createdAt: new Date(stored.createdAt),
		metadata: { ...stored.metadata },
	};
}

export function queuedEventToCarEvent(item: QueuedEventCreate, imageUrl: string | null): JournalFeedEvent {
	const metadata: Record<string, unknown> = { ...item.metadata };
	if (
		imageUrl !== null &&
		(item.eventTypeName === 'photo' || item.eventTypeName === 'wash' || item.eventTypeName === 'service')
	) {
		metadata['imageUrl'] = imageUrl;
	}
	const base = {
		id: item.id,
		carId: item.carId,
		eventTypeId: item.eventTypeId,
		eventTypeName: item.eventTypeName,
		date: item.date,
		odometer: item.odometer,
		notes: item.notes,
		cost: item.cost,
		createdAt: item.createdAt,
		syncStatus: item.status,
		carSummary: item.carSummary,
	};
	return { ...base, metadata } as JournalFeedEvent;
}

export function mergeEventsWithQueue(
	baseEvents: JournalFeedEvent[],
	queuedEvents: JournalFeedEvent[]
): JournalFeedEvent[] {
	const queuedIds: Set<string> = new Set(queuedEvents.map((event: JournalFeedEvent) => event.id));
	const withoutQueued: JournalFeedEvent[] = baseEvents.filter((event: JournalFeedEvent) => !queuedIds.has(event.id));
	return [...queuedEvents, ...withoutQueued].sort(
		(left: JournalFeedEvent, right: JournalFeedEvent) => right.date.getTime() - left.date.getTime()
	);
}

export function isLocalOnlyEvent(event: CarEvent): boolean {
	return event.syncStatus === 'pending' || event.syncStatus === 'conflict';
}

function normalizeCost(cost: number | null | undefined): number | null {
	if (cost === null || cost === undefined) {
		return null;
	}
	return Number(cost);
}

function stableMetadata(metadata: Record<string, unknown>): string {
	const keys: string[] = Object.keys(metadata).sort();
	const normalized: Record<string, unknown> = {};
	for (const key of keys) {
		normalized[key] = metadata[key];
	}
	return JSON.stringify(normalized);
}

/** Совпадают ли серверная строка и локальная очередь по содержимому журнала. */
export function eventsMatchForSync(serverEvent: CarEvent, queuedEvent: CarEvent): boolean {
	return (
		serverEvent.carId === queuedEvent.carId &&
		serverEvent.eventTypeName === queuedEvent.eventTypeName &&
		serverEvent.date.toISOString() === queuedEvent.date.toISOString() &&
		(serverEvent.odometer ?? null) === (queuedEvent.odometer ?? null) &&
		(serverEvent.notes ?? null) === (queuedEvent.notes ?? null) &&
		normalizeCost(serverEvent.cost) === normalizeCost(queuedEvent.cost) &&
		stableMetadata(serverEvent.metadata as unknown as Record<string, unknown>) ===
			stableMetadata(queuedEvent.metadata as unknown as Record<string, unknown>)
	);
}

export function emptySnapshot(userId: string): {
	userId: string;
	cars: Car[];
	events: JournalFeedEvent[];
	eventTypes: EventType[];
	reminders: CarReminder[];
} {
	return {
		userId,
		cars: [],
		events: [],
		eventTypes: [],
		reminders: [],
	};
}
