import { Injectable, inject } from '@angular/core';
import { from, Observable, of } from 'rxjs';
import { map, catchError, switchMap } from 'rxjs/operators';
import { SUPABASE_CLIENT } from '../core/supabase';
export const BUCKET_AVATARS = 'avatars';
export const BUCKET_CARS = 'car-photos';
export const BUCKET_EVENTS = 'events';

@Injectable({ providedIn: 'root' })
export class StorageService {
	private readonly supabase = inject(SUPABASE_CLIENT);

	/**
	 * Загружает файл в бакет и возвращает публичный URL.
	 */
	public upload(
		bucket: string,
		path: string,
		file: File | Blob,
		options?: { contentType?: string; upsert?: boolean }
	): Observable<{ url: string | null; error: string | null }> {
		// Без политик SELECT/UPDATE на storage.objects upsert даёт 403; используем false для чистой вставки
		const upsert = options?.upsert ?? false;
		return from(
			this.supabase.storage.from(bucket).upload(path, file, {
				contentType: options?.contentType ?? (file instanceof File ? file.type : undefined),
				upsert,
			})
		).pipe(
			switchMap(({ data, error }) => {
				if (error) return of({ url: null, error: error.message });
				return this.getPublicUrl(bucket, data.path).pipe(
					map((res) => ({ url: res.url, error: null as string | null }))
				);
			}),
			catchError((err) => of({ url: null, error: err.message }))
		);
	}

	/**
	 * Публичный URL по пути в бакете.
	 */
	public getPublicUrl(bucket: string, path: string): Observable<{ url: string; error: null }> {
		const { data } = this.supabase.storage.from(bucket).getPublicUrl(path);
		return of({ url: data.publicUrl, error: null });
	}

	/**
	 * Удаление файла по пути.
	 */
	public remove(bucket: string, path: string): Observable<{ error: string | null }> {
		return from(this.supabase.storage.from(bucket).remove([path])).pipe(
			map(({ error }) => ({ error: error?.message ?? null })),
			catchError((err) => of({ error: err.message }))
		);
	}
}
