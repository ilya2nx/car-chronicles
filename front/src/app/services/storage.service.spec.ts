import { TestBed } from '@angular/core/testing';
import { SUPABASE_CLIENT } from '../core/supabase';
import { StorageService } from './storage.service';

describe('StorageService', () => {
	let service: StorageService;
	let uploadSpy: jasmine.Spy;
	let getPublicUrlSpy: jasmine.Spy;
	let removeSpy: jasmine.Spy;

	beforeEach(() => {
		uploadSpy = jasmine.createSpy('upload').and.resolveTo({ data: { path: 'user-1/avatar.jpg' }, error: null });
		getPublicUrlSpy = jasmine
			.createSpy('getPublicUrl')
			.and.returnValue({ data: { publicUrl: 'https://cdn.example/user-1/avatar.jpg' } });
		removeSpy = jasmine.createSpy('remove').and.resolveTo({ error: null });

		TestBed.configureTestingModule({
			providers: [
				StorageService,
				{
					provide: SUPABASE_CLIENT,
					useValue: {
						storage: {
							from: () => ({
								upload: uploadSpy,
								getPublicUrl: getPublicUrlSpy,
								remove: removeSpy,
							}),
						},
					},
				},
			],
		});

		service = TestBed.inject(StorageService);
	});

	it('uploads a file and returns the public URL', (done: DoneFn) => {
		const file: File = new File(['avatar'], 'avatar.jpg', { type: 'image/jpeg' });

		service.upload('avatars', 'user-1/avatar.jpg', file).subscribe((result) => {
			expect(result.error).toBeNull();
			expect(result.url).toBe('https://cdn.example/user-1/avatar.jpg');
			expect(uploadSpy).toHaveBeenCalled();
			done();
		});
	});

	it('returns upload error without requesting a public URL', (done: DoneFn) => {
		uploadSpy.and.resolveTo({ data: null, error: { message: '403' } });
		const file: File = new File(['avatar'], 'avatar.jpg', { type: 'image/jpeg' });

		service.upload('avatars', 'user-1/avatar.jpg', file).subscribe((result) => {
			expect(result).toEqual({ url: null, error: '403' });
			expect(getPublicUrlSpy).not.toHaveBeenCalled();
			done();
		});
	});

	it('removes a stored file', (done: DoneFn) => {
		service.remove('events', 'car-1/photo.jpg').subscribe((result) => {
			expect(result.error).toBeNull();
			expect(removeSpy).toHaveBeenCalledWith(['car-1/photo.jpg']);
			done();
		});
	});
});
