import type { CarEvent } from '../models/event.model';

/**
 * Извлекает путь объекта в бакете `events` из публичного URL Supabase Storage.
 */
export function getEventsBucketPathFromPublicUrl(publicUrl: string): string | null {
	if (!publicUrl) return null;
	const marker = '/object/public/events/';
	const idx: number = publicUrl.indexOf(marker);
	if (idx === -1) return null;
	const pathPart: string = publicUrl.slice(idx + marker.length).split('?')[0];
	try {
		return decodeURIComponent(pathPart);
	} catch {
		return pathPart;
	}
}

/**
 * Путь к файлу в бакете `events`, если в `metadata` есть строковое поле `imageUrl`.
 */
export function getEventImageStoragePath(event: CarEvent): string | null {
	const metadata: CarEvent['metadata'] = event.metadata;
	if (!('imageUrl' in metadata)) {
		return null;
	}
	const imageUrl: unknown = (metadata as { imageUrl: unknown }).imageUrl;
	if (typeof imageUrl !== 'string') {
		return null;
	}
	return getEventsBucketPathFromPublicUrl(imageUrl);
}
