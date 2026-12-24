import type { RefuelEvent } from '../models/event.model';
import type { JournalFeedEvent, QueuedEventCreate } from '../models/journal-store.model';
import { createRefuelEvent } from '../testing/event-fixtures';
import { eventsMatchForSync, mergeEventsWithQueue, queuedEventToCarEvent } from './journal-event.util';

describe('journal-event.util', () => {
	it('puts queued events first and hides the same server id', () => {
		const serverEvent = createRefuelEvent({ id: 'same-id', date: new Date('2026-03-10T10:00:00.000Z') });
		const queuedEvent = createRefuelEvent({
			id: 'same-id',
			date: new Date('2026-03-12T10:00:00.000Z'),
			syncStatus: 'pending',
		});
		const olderServer = createRefuelEvent({ id: 'server-2', date: new Date('2026-03-01T10:00:00.000Z') });

		const merged = mergeEventsWithQueue([serverEvent, olderServer], [queuedEvent]);

		expect(merged.map((event) => event.id)).toEqual(['same-id', 'server-2']);
		expect(merged[0].syncStatus).toBe('pending');
	});

	it('orders merged same-day events by createdAt, newest first', () => {
		const sameDay: Date = new Date(2026, 11, 24, 12, 0, 0);
		const older: RefuelEvent = createRefuelEvent({
			id: 'older',
			date: sameDay,
			createdAt: new Date(2026, 11, 24, 22, 14, 0),
		});
		const newer: RefuelEvent = createRefuelEvent({
			id: 'newer',
			date: sameDay,
			createdAt: new Date(2026, 11, 24, 22, 56, 0),
		});

		const merged: JournalFeedEvent[] = mergeEventsWithQueue([older, newer], []);

		expect(merged.map((event: JournalFeedEvent) => event.id)).toEqual(['newer', 'older']);
	});

	it('builds a pending refuel from the queue item', () => {
		const queued: QueuedEventCreate = {
			id: 'local-1',
			userId: 'user-1',
			carId: 'car-1',
			eventTypeName: 'refuel',
			eventTypeId: 1,
			date: new Date('2026-03-15T12:00:00.000Z'),
			odometer: 12000,
			notes: null,
			cost: 2500,
			metadata: { liters: 40, pricePerLiter: 62.5 },
			photoFileName: null,
			photoMimeType: null,
			status: 'pending',
			createdAt: new Date('2026-03-15T12:00:00.000Z'),
		};

		const event = queuedEventToCarEvent(queued, null);

		expect(event.eventTypeName).toBe('refuel');
		expect(event.syncStatus).toBe('pending');
		expect(event.cost).toBe(2500);
	});

	it('treats matching journal fields as the same record', () => {
		const serverEvent = createRefuelEvent({
			cost: 2500,
			metadata: { liters: 40, pricePerLiter: 62.5 },
		});
		const queuedEvent = createRefuelEvent({
			cost: 2500,
			metadata: { pricePerLiter: 62.5, liters: 40 },
		});

		expect(eventsMatchForSync(serverEvent, queuedEvent)).toBeTrue();
	});

	it('detects a conflict when the server row has different data', () => {
		const serverEvent = createRefuelEvent({ cost: 2500, metadata: { liters: 40 } });
		const queuedEvent = createRefuelEvent({ cost: 1800, metadata: { liters: 30 } });

		expect(eventsMatchForSync(serverEvent, queuedEvent)).toBeFalse();
	});
});
