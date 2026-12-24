import {
	createExpenseEvent,
	createPhotoEvent,
	createRefuelEvent,
	createServiceEvent,
	createWashEvent,
} from '../../testing/event-fixtures';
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

	it('formats odometer when the event has mileage', () => {
		expect(getEventOdometerLabel(createServiceEvent({ odometer: 12200 }), 'km')).toBe(formatDistance(12200, 'km'));
		expect(getEventOdometerLabel(createWashEvent({ odometer: 16093 }), 'mi')).toBe(formatDistance(16093, 'mi'));
		expect(getEventOdometerLabel(createServiceEvent({ odometer: null }), 'km')).toBeNull();
	});
});
