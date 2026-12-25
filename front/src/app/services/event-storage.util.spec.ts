import { createPhotoEvent, createRefuelEvent, createServiceEvent, createWashEvent } from '../testing/event-fixtures';
import { getEventImageStoragePath, getEventsBucketPathFromPublicUrl } from './event-storage.util';

describe('event-storage.util', () => {
	it('extracts object path from a public events URL', () => {
		const publicUrl = 'https://example.supabase.co/storage/v1/object/public/events/car-1/photo.jpg?token=abc';

		expect(getEventsBucketPathFromPublicUrl(publicUrl)).toBe('car-1/photo.jpg');
	});

	it('decodes encoded path segments', () => {
		const publicUrl = 'https://example.supabase.co/storage/v1/object/public/events/car-1/my%20photo.jpg';

		expect(getEventsBucketPathFromPublicUrl(publicUrl)).toBe('car-1/my photo.jpg');
	});

	it('returns null for empty or unrelated URLs', () => {
		expect(getEventsBucketPathFromPublicUrl('')).toBeNull();
		expect(getEventsBucketPathFromPublicUrl('https://cdn.example.com/photo.jpg')).toBeNull();
	});

	it('reads storage path from photo, wash and service metadata', () => {
		expect(getEventImageStoragePath(createPhotoEvent())).toBe('car-1/photo.jpg');
		expect(
			getEventImageStoragePath(
				createWashEvent({
					metadata: {
						washType: 'self',
						imageUrl: 'https://example.supabase.co/storage/v1/object/public/events/car-1/wash.jpg',
					},
				})
			)
		).toBe('car-1/wash.jpg');
		expect(
			getEventImageStoragePath(
				createServiceEvent({
					metadata: {
						serviceType: 'ТО',
						imageUrl: 'https://example.supabase.co/storage/v1/object/public/events/car-1/receipt.jpg',
					},
				})
			)
		).toBe('car-1/receipt.jpg');
		expect(getEventImageStoragePath(createRefuelEvent())).toBeNull();
	});
});
