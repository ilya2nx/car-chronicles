import { createPhotoEvent, createRefuelEvent, createServiceEvent, createWashEvent } from '../../testing/event-fixtures';
import { getEventDescription, getEventIcon, getEventImageUrl } from './event-card.util';

describe('event-card.util', () => {
	it('maps event types to Ionic icon names', () => {
		expect(getEventIcon('refuel')).toBe('flash');
		expect(getEventIcon('photo')).toBe('camera');
		expect(getEventIcon('wash')).toBe('water');
		expect(getEventIcon('service')).toBe('construct');
	});

	it('builds a short description for each event type', () => {
		expect(getEventDescription(createRefuelEvent())).toBe('Заправка • 40 л');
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
	});

	it('returns image URL only for photo and wash events', () => {
		expect(getEventImageUrl(createPhotoEvent())).toContain('/events/car-1/photo.jpg');
		expect(
			getEventImageUrl(createWashEvent({ metadata: { washType: 'self', imageUrl: 'https://cdn/wash.jpg' } }))
		).toBe('https://cdn/wash.jpg');
		expect(getEventImageUrl(createRefuelEvent())).toBeNull();
		expect(getEventImageUrl(createServiceEvent())).toBeNull();
	});
});
