import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Camera, CameraResultType, CameraSource, type Photo } from '@capacitor/camera';
import { defer, from, type Observable } from 'rxjs';

export interface PhotoCaptureOptions {
	/** Качество JPEG, 0-100. По умолчанию 90. */
	readonly quality?: number;
	/**
	 * Обрезка / мелкие правки (платформенно; на вебе через file input не применяется).
	 * По умолчанию true на нативных платформах.
	 */
	readonly allowEditing?: boolean;
}

@Injectable({
	providedIn: 'root',
})
export class PhotoCaptureService {
	/**
	 * То же, что {@link pickImage}, в виде Observable (вызов камеры/галереи при подписке).
	 */
	public pickImage$(options?: PhotoCaptureOptions): Observable<File | null> {
		return defer(() => from(this.pickImage(options)));
	}

	/**
	 * Съёмка или выбор из галереи через Capacitor Camera; на вебе - выбор файла (без PWA Elements).
	 * При отмене пользователем возвращает null.
	 */
	public pickImage(options?: PhotoCaptureOptions): Promise<File | null> {
		const quality: number = options?.quality ?? 90;
		const isWeb: boolean = Capacitor.getPlatform() === 'web';
		const allowEditing: boolean = isWeb ? false : options?.allowEditing !== undefined ? options.allowEditing : true;

		return Camera.getPhoto({
			quality,
			allowEditing,
			resultType: CameraResultType.Base64,
			source: CameraSource.Prompt,
			webUseInput: isWeb,
			correctOrientation: true,
			promptLabelHeader: 'Фото',
			promptLabelPhoto: 'Из галереи',
			promptLabelPicture: 'Сделать фото',
			promptLabelCancel: 'Отмена',
		})
			.then((photo: Photo) => this.photoToFile(photo))
			.catch((error: unknown) => {
				if (this.isUserCancellation(error)) {
					return null;
				}
				throw error;
			});
	}

	private isUserCancellation(error: unknown): boolean {
		if (error !== null && error !== undefined && typeof error === 'object' && 'message' in error) {
			const message: string = String((error as { message: unknown }).message);
			return /cancel/i.test(message);
		}
		return false;
	}

	private photoToFile(photo: Photo): File {
		const base64String: string | undefined = photo.base64String;
		if (!base64String) {
			throw new Error('Не удалось получить данные изображения');
		}
		const mimeType: string = this.formatToMimeType(photo.format);
		const extension: string = mimeType.split('/')[1] ?? 'jpeg';
		const byteCharacters: string = atob(base64String);
		const byteLength: number = byteCharacters.length;
		const byteNumbers: Uint8Array = new Uint8Array(byteLength);
		for (let index = 0; index < byteLength; index++) {
			byteNumbers[index] = byteCharacters.charCodeAt(index);
		}
		const arrayBuffer: ArrayBuffer = new ArrayBuffer(byteLength);
		const targetBytes: Uint8Array = new Uint8Array(arrayBuffer);
		targetBytes.set(byteNumbers);
		const fileName: string = `photo-${Date.now()}.${extension}`;
		const blob: Blob = new Blob([arrayBuffer], { type: mimeType });
		return new File([blob], fileName, { type: mimeType });
	}

	private formatToMimeType(format: string): string {
		const normalized: string = (format ?? 'jpeg').toLowerCase();
		if (normalized === 'png') {
			return 'image/png';
		}
		if (normalized === 'gif') {
			return 'image/gif';
		}
		if (normalized === 'webp') {
			return 'image/webp';
		}
		return 'image/jpeg';
	}
}
