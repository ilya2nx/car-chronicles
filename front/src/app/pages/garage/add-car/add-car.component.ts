import { Component, DestroyRef, inject, signal, computed, OnInit } from '@angular/core';
import { ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, of } from 'rxjs';
import { catchError, finalize, mergeMap, switchMap, tap } from 'rxjs/operators';
import {
	IonHeader,
	IonToolbar,
	IonTitle,
	IonContent,
	IonButton,
	IonButtons,
	IonBackButton,
	IonItem,
	IonLabel,
	IonList,
	IonInput,
	IonImg,
} from '@ionic/angular/standalone';
import { CarService } from '../../../services/car.service';
import { StorageService, BUCKET_CARS } from '../../../services/storage.service';
import { AuthService } from '../../../services/auth.service';
import { PhotoCaptureService } from '../../../services/photo-capture.service';
import { SettingsService } from '../../../services/settings.service';
import type { Car, CreateCarDto } from '../../../models/car.model';
import {
	displayDistanceToKilometers,
	getDistanceUnitLabel,
	kilometersToDisplay,
} from '../../../utils/units-format.util';

@Component({
	selector: 'app-add-car',
	templateUrl: './add-car.component.html',
	styleUrls: ['./add-car.component.scss'],
	standalone: true,
	imports: [
		ReactiveFormsModule,
		IonHeader,
		IonToolbar,
		IonTitle,
		IonContent,
		IonButton,
		IonButtons,
		IonBackButton,
		IonItem,
		IonLabel,
		IonList,
		IonInput,
		IonImg,
	],
})
export class AddCarPage implements OnInit {
	private readonly carService = inject(CarService);
	private readonly storageService = inject(StorageService);
	private readonly authService = inject(AuthService);
	private readonly route = inject(ActivatedRoute);
	private readonly router = inject(Router);
	private readonly fb = inject(FormBuilder);
	private readonly destroyRef = inject(DestroyRef);
	private readonly photoCapture = inject(PhotoCaptureService);
	private readonly settings = inject(SettingsService);
	private storedInitialMileageKm: number | null = null;

	readonly isEditMode = signal(false);
	readonly carId = signal<string | null>(null);
	readonly isLoading = signal(false);
	readonly isUploadingPhoto = signal(false);
	readonly errorMessage = signal<string | null>(null);
	readonly imagePreviewUrl = signal<string | null>(null);
	private fileToUpload: File | null = null;

	readonly form = this.fb.nonNullable.group({
		brand: ['', [Validators.required]],
		model: ['', [Validators.required]],
		year: [null as number | null, []],
		vin: ['', []],
		initialMileage: [null as number | null, []],
	});

	protected get isFormInvalid(): boolean {
		return this.form.invalid || this.isLoading() || this.isUploadingPhoto();
	}

	readonly pageTitle = computed(() => (this.isEditMode() ? 'Редактировать автомобиль' : 'Добавить автомобиль'));

	protected get distanceUnitLabel(): string {
		return getDistanceUnitLabel(this.settings.distanceUnit());
	}

	public ngOnInit(): void {
		const id = this.route.snapshot.paramMap.get('id');
		if (id) {
			this.isEditMode.set(true);
			this.carId.set(id);
			this.loadCar(id);
		} else {
			this.form.valueChanges
				.pipe(takeUntilDestroyed(this.destroyRef))
				.subscribe(() => this.errorMessage.set(null));
		}
	}

	private loadCar(id: string): void {
		this.isLoading.set(true);
		this.carService.getCarById(id).subscribe({
			next: ({ data, error }) => {
				this.isLoading.set(false);
				if (error) {
					this.errorMessage.set(error);
					return;
				}
				if (data) {
					this.patchFormFromCar(data);
				}
			},
			error: (err: Error) => {
				this.isLoading.set(false);
				this.errorMessage.set(err.message ?? 'Ошибка загрузки');
			},
		});
	}

	private patchFormFromCar(car: Car): void {
		this.form.patchValue({
			brand: car.brand,
			model: car.model,
			year: car.year ?? null,
			vin: car.vin ?? '',
			initialMileage:
				car.initialMileage !== null && car.initialMileage !== undefined
					? kilometersToDisplay(car.initialMileage, this.settings.distanceUnit())
					: null,
		});
		this.storedInitialMileageKm = car.initialMileage ?? null;
		if (car.imageUrl) {
			this.imagePreviewUrl.set(car.imageUrl);
		}
	}

	protected onPickCarPhoto(): void {
		this.photoCapture
			.pickImage$({ allowEditing: true })
			.pipe(
				catchError((error: unknown) => {
					const message: string =
						error instanceof Error ? error.message : 'Не удалось открыть камеру или галерею';
					this.errorMessage.set(message);
					return EMPTY;
				}),
				mergeMap((file: File | null) => {
					if (!file) {
						return EMPTY;
					}
					if (!file.type.startsWith('image/')) {
						this.errorMessage.set('Выберите изображение (jpg, png, webp)');
						return EMPTY;
					}
					return of(file);
				}),
				tap((file: File) => {
					this.fileToUpload = file;
					this.imagePreviewUrl.set(URL.createObjectURL(file));
					this.errorMessage.set(null);
				}),
				takeUntilDestroyed(this.destroyRef)
			)
			.subscribe();
	}

	protected removePhoto(): void {
		this.fileToUpload = null;
		this.imagePreviewUrl.set(null);
	}

	private parseNum(val: number | string | null): number | undefined {
		if (val === null || val === undefined || val === '') return undefined;
		const numValue: number = typeof val === 'string' ? parseInt(val, 10) : val;
		return isNaN(numValue) ? undefined : numValue;
	}

	private toStoredMileage(rawMileage: number | string | null): number | undefined {
		const displayMileage: number | undefined = this.parseNum(rawMileage);
		if (displayMileage === undefined) {
			return undefined;
		}
		return displayDistanceToKilometers(displayMileage, this.settings.distanceUnit(), this.storedInitialMileageKm);
	}

	protected onSubmit(): void {
		if (this.form.invalid || this.isLoading()) return;

		const raw = this.form.getRawValue();
		const dto: CreateCarDto = {
			brand: raw.brand,
			model: raw.model,
			year: this.parseNum(raw.year) ?? undefined,
			vin: raw.vin?.trim() || undefined,
			initialMileage: this.toStoredMileage(raw.initialMileage),
		};

		if (this.isEditMode() && this.carId()) {
			this.updateCar(dto);
		} else {
			this.createCar(dto);
		}
	}

	private createCar(dto: CreateCarDto): void {
		this.isLoading.set(true);
		this.errorMessage.set(null);

		if (this.fileToUpload) {
			this.isUploadingPhoto.set(true);
			this.uploadPhotoAndCreate(dto);
		} else {
			this.carService.createCar(dto).subscribe(this.handleCreateResult);
		}
	}

	private uploadPhotoAndCreate(dto: CreateCarDto): void {
		const userId: string | null = this.authService.userId;
		const fileToUpload: File | null = this.fileToUpload;
		if (!userId) {
			this.errorMessage.set('Не авторизован');
			this.isLoading.set(false);
			this.isUploadingPhoto.set(false);
			return;
		}
		if (!fileToUpload) {
			this.errorMessage.set('Файл не выбран');
			this.isLoading.set(false);
			this.isUploadingPhoto.set(false);
			return;
		}
		const fileExtension: string = fileToUpload.name.split('.').pop() ?? 'jpg';
		const storagePath: string = `${userId}/${crypto.randomUUID()}.${fileExtension}`;

		this.storageService
			.upload(BUCKET_CARS, storagePath, fileToUpload)
			.pipe(
				switchMap(({ url, error: uploadError }) => {
					if (uploadError) {
						throw new Error(uploadError);
					}
					return this.carService.createCar({ ...dto, imageUrl: url ?? undefined });
				}),
				finalize(() => this.isUploadingPhoto.set(false)),
				takeUntilDestroyed(this.destroyRef)
			)
			.subscribe(this.handleCreateResult);
	}

	private readonly handleCreateResult = {
		next: (result: { data: Car | null; error: string | null }) => {
			this.isLoading.set(false);
			if (result.error) {
				this.errorMessage.set(result.error);
				return;
			}
			if (result.data) {
				this.router.navigate(['/tabs/garage', 'car', result.data.id]);
			}
		},
		error: (err: Error) => {
			this.isLoading.set(false);
			this.errorMessage.set(err.message ?? 'Ошибка создания');
		},
	};

	private updateCar(dto: CreateCarDto): void {
		const id = this.carId();
		if (!id) return;

		this.isLoading.set(true);
		this.errorMessage.set(null);

		if (this.fileToUpload) {
			this.isUploadingPhoto.set(true);
			this.uploadPhotoAndUpdate(id, dto);
		} else {
			this.carService.updateCar(id, dto).subscribe(this.handleUpdateResult);
		}
	}

	private uploadPhotoAndUpdate(id: string, dto: CreateCarDto): void {
		const userId: string | null = this.authService.userId;
		const fileToUpload: File | null = this.fileToUpload;
		if (!userId) {
			this.errorMessage.set('Не авторизован');
			this.isLoading.set(false);
			this.isUploadingPhoto.set(false);
			return;
		}
		if (!fileToUpload) {
			this.errorMessage.set('Файл не выбран');
			this.isLoading.set(false);
			this.isUploadingPhoto.set(false);
			return;
		}
		const fileExtension: string = fileToUpload.name.split('.').pop() ?? 'jpg';
		const storagePath: string = `${userId}/${crypto.randomUUID()}.${fileExtension}`;

		this.storageService
			.upload(BUCKET_CARS, storagePath, fileToUpload)
			.pipe(
				switchMap(({ url, error: uploadError }) => {
					if (uploadError) {
						throw new Error(uploadError);
					}
					return this.carService.updateCar(id, { ...dto, imageUrl: url ?? undefined });
				}),
				finalize(() => this.isUploadingPhoto.set(false)),
				takeUntilDestroyed(this.destroyRef)
			)
			.subscribe(this.handleUpdateResult);
	}

	private readonly handleUpdateResult = {
		next: (result: { data: Car | null; error: string | null }) => {
			this.isLoading.set(false);
			if (result.error) {
				this.errorMessage.set(result.error);
				return;
			}
			if (result.data) {
				this.router.navigate(['/tabs/garage', 'car', result.data.id]);
			}
		},
		error: (err: Error) => {
			this.isLoading.set(false);
			this.errorMessage.set(err.message ?? 'Ошибка обновления');
		},
	};
}
