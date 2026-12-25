import type { CarEvent } from '../../models/event.model';
import {
	createExpenseEvent,
	createPhotoEvent,
	createRefuelEvent,
	createServiceEvent,
	createWashEvent,
} from '../../testing/event-fixtures';
import { sortEventsForFeed } from '../../utils/event-feed.util';
import { formatDistance } from '../../utils/units-format.util';
import {
	getEventCardDateTime,
	getEventDescription,
	getEventIcon,
	getEventImageUrl,
	getEventOdometerLabel,
} from './event-card.util';

describe('event-card.util', () => {
	it('maps event types to Ionic icon names', () => {
		expect(getEventIcon('refuel')).toBe('flash');
		expect(getEventIcon('photo')).toBe('camera');
		expect(getEventIcon('wash')).toBe('water');
		expect(getEventIcon('service')).toBe('construct');
		expect(getEventIcon('expense')).toBe('receipt');
	});

	it('builds a short description for each event type', () => {
		expect(getEventDescription(createRefuelEvent())).toBe('Заправка • 40 л');
		expect(
			getEventDescription(createRefuelEvent({ metadata: { liters: 20, fullTank: false, missedFillUp: true } }))
		).toBe('Заправка • 20 л • неполный бак • пропуск');
		expect(getEventDescription(createRefuelEvent({ metadata: { liters: undefined as unknown as number } }))).toBe(
			'Заправка'
		);
		expect(getEventDescription(createPhotoEvent({ notes: '  ' }))).toBe('Фото');
		expect(getEventDescription(createPhotoEvent({ notes: 'Поездка' }))).toBe('Поездка');
		expect(getEventDescription(createWashEvent({ metadata: { washType: 'self' } }))).toBe(
			'Мойка (самостоятельная)'
		);
		expect(getEventDescription(createWashEvent())).toBe('Мойка (автомойка)');
		expect(getEventDescription(createServiceEvent())).toBe('Замена масла');
		expect(getEventDescription(createServiceEvent({ metadata: { serviceType: '  ' } }))).toBe(
			'Техническое обслуживание'
		);
		expect(getEventDescription(createExpenseEvent())).toBe('Расход • Страховка');
		expect(getEventDescription(createExpenseEvent({ metadata: { category: 'fine' } }))).toBe('Расход • Штраф');
		expect(getEventDescription(createExpenseEvent({ metadata: { category: 'unknown' as never } }))).toBe(
			'Расход • Другое'
		);
	});

	it('returns image URL only for photo, wash and service events with imageUrl', () => {
		expect(getEventImageUrl(createPhotoEvent())).toContain('/events/car-1/photo.jpg');
		expect(
			getEventImageUrl(createWashEvent({ metadata: { washType: 'self', imageUrl: 'https://cdn/wash.jpg' } }))
		).toBe('https://cdn/wash.jpg');
		expect(
			getEventImageUrl(
				createServiceEvent({ metadata: { serviceType: 'ТО', imageUrl: 'https://cdn/receipt.jpg' } })
			)
		).toBe('https://cdn/receipt.jpg');
		expect(getEventImageUrl(createRefuelEvent())).toBeNull();
		expect(getEventImageUrl(createServiceEvent())).toBeNull();
	});

	it('uses the event day and the time the card was added', () => {
		const eventDate: Date = new Date(2026, 11, 20, 9, 0, 0);
		const createdAt: Date = new Date(2026, 11, 24, 22, 54, 0);
		const cardDate: Date = getEventCardDateTime(eventDate, createdAt);

		expect(cardDate.getFullYear()).toBe(2026);
		expect(cardDate.getMonth()).toBe(11);
		expect(cardDate.getDate()).toBe(20);
		expect(cardDate.getHours()).toBe(22);
		expect(cardDate.getMinutes()).toBe(54);
	});

	it('sorts same-day events by the time shown on the card, newest first', () => {
		const sameDay: Date = new Date(2026, 11, 24, 12, 0, 0);
		const earlier: CarEvent = createWashEvent({
			id: 'wash-early',
			date: sameDay,
			createdAt: new Date(2026, 11, 24, 22, 14, 0),
		});
		const later: CarEvent = createRefuelEvent({
			id: 'refuel-late',
			date: sameDay,
			createdAt: new Date(2026, 11, 24, 22, 56, 0),
		});
		const middle: CarEvent = createServiceEvent({
			id: 'service-mid',
			date: sameDay,
			createdAt: new Date(2026, 11, 24, 22, 24, 0),
		});

		const sorted: CarEvent[] = sortEventsForFeed([earlier, later, middle]);

		expect(sorted.map((event: CarEvent) => event.id)).toEqual(['refuel-late', 'service-mid', 'wash-early']);
	});

	it('puts a later calendar day above an earlier day even if the clock time is earlier', () => {
		const laterDay: CarEvent = createRefuelEvent({
			id: 'later-day',
			date: new Date(2026, 11, 25, 12, 0, 0),
			createdAt: new Date(2026, 11, 25, 10, 0, 0),
		});
		const earlierDay: CarEvent = createWashEvent({
			id: 'earlier-day',
			date: new Date(2026, 11, 24, 12, 0, 0),
			createdAt: new Date(2026, 11, 24, 22, 56, 0),
		});

		const sorted: CarEvent[] = sortEventsForFeed([earlierDay, laterDay]);

		expect(sorted.map((event: CarEvent) => event.id)).toEqual(['later-day', 'earlier-day']);
	});

	it('formats odometer when the event has mileage', () => {
		expect(getEventOdometerLabel(createServiceEvent({ odometer: 12200 }), 'km')).toBe(formatDistance(12200, 'km'));
		expect(getEventOdometerLabel(createWashEvent({ odometer: 16093 }), 'mi')).toBe(formatDistance(16093, 'mi'));
		expect(getEventOdometerLabel(createServiceEvent({ odometer: null }), 'km')).toBeNull();
	});
});
