import { Component, DestroyRef, inject, signal } from '@angular/core';
import { ReactiveFormsModule, FormBuilder } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY } from 'rxjs';
import { catchError, finalize, map, mergeMap, switchMap } from 'rxjs/operators';
import {
	IonHeader,
	IonToolbar,
	IonTitle,
	IonContent,
	IonButton,
	IonButtons,
	IonItem,
	IonLabel,
	IonList,
	IonInput,
	IonNote,
	IonAvatar,
	IonIcon,
	IonCard,
	IonCardContent,
	IonCardHeader,
	IonSpinner,
	IonImg,
} from '@ionic/angular/standalone';
import { AlertController } from '@ionic/angular';
import { AuthService } from '../../services/auth.service';
import { ProfileService } from '../../services/profile.service';
import { SettingsService } from '../../services/settings.service';
import { formatMoney } from '../../utils/units-format.util';
import { StorageService, BUCKET_AVATARS } from '../../services/storage.service';
import { PhotoCaptureService } from '../../services/photo-capture.service';
import type { UserProfile, UserStats } from '../../models/user.model';

@Component({
	selector: 'app-profile',
	templateUrl: './profile.component.html',
	styleUrls: ['./profile.component.scss'],
	standalone: true,
	imports: [
		ReactiveFormsModule,
		RouterLink,
		IonHeader,
		IonToolbar,
		IonTitle,
		IonContent,
		IonButton,
		IonButtons,
		IonItem,
		IonLabel,
		IonList,
		IonInput,
		IonNote,
		IonAvatar,
		IonIcon,
		IonCard,
		IonCardContent,
		IonCardHeader,
		IonSpinner,
		IonImg,
	],
})
export class ProfilePage {
	private readonly auth = inject(AuthService);
	private readonly profileService = inject(ProfileService);
	private readonly storage = inject(StorageService);
	private readonly router = inject(Router);
	private readonly fb = inject(FormBuilder);
	private readonly destroyRef = inject(DestroyRef);
	private readonly alertCtrl = inject(AlertController);
	private readonly photoCapture = inject(PhotoCaptureService);
	private readonly settings = inject(SettingsService);

	readonly user = signal<UserProfile | null>(null);
	readonly stats = signal<UserStats | null>(null);
	readonly isLoadingStats = signal(true);
	readonly isSavingName = signal(false);
	readonly isUploadingAvatar = signal(false);
	readonly errorMessage = signal<string | null>(null);

	readonly fullNameForm = this.fb.nonNullable.group({
		fullName: ['' as string],
	});

	readonly isEditingName = signal(false);

	constructor() {
		this.auth.authState$
			.pipe(
				map((authState) => authState.user),
				takeUntilDestroyed(this.destroyRef)
			)
			.subscribe((userProfile) => {
				this.user.set(userProfile);
				if (userProfile?.fullName !== undefined && userProfile?.fullName !== null) {
					this.fullNameForm.patchValue({ fullName: userProfile.fullName }, { emitEvent: false });
				}
			});

		this.profileService
			.getUserStats()
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe(({ data, error }) => {
				this.isLoadingStats.set(false);
				if (error) {
					this.errorMessage.set(error);
					return;
				}
				this.stats.set(data);
			});
	}

	protected get memberSinceFormatted(): string {
		const currentUser = this.user();
		if (!currentUser?.createdAt) return '—';
		return currentUser.createdAt.toLocaleDateString('ru-RU', {
			day: 'numeric',
			month: 'long',
			year: 'numeric',
		});
	}

	protected startEditName(): void {
		this.isEditingName.set(true);
		this.fullNameForm.patchValue({
			fullName: this.user()?.fullName ?? '',
		});
	}

	protected cancelEditName(): void {
		this.isEditingName.set(false);
		this.fullNameForm.patchValue({ fullName: this.user()?.fullName ?? '' }, { emitEvent: false });
	}

	protected saveName(): void {
		const value = this.fullNameForm.getRawValue().fullName?.trim() ?? '';
		this.isSavingName.set(true);
		this.errorMessage.set(null);
		this.auth.updateProfile({ fullName: value || undefined }).subscribe({
			next: ({ error }) => {
				this.isSavingName.set(false);
				this.isEditingName.set(false);
				if (error) this.errorMessage.set(error);
			},
			error: (error: Error) => {
				this.isSavingName.set(false);
				this.errorMessage.set(error.message ?? 'Ошибка сохранения');
			},
		});
	}

	protected onAvatarPickClick(): void {
		if (this.isUploadingAvatar()) {
			return;
		}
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
					if (!file || !file.type.startsWith('image/')) {
						if (file) {
							this.errorMessage.set('Выберите изображение (jpg, png, webp)');
						}
						return EMPTY;
					}
					const userId: string | null = this.auth.userId;
					if (!userId) {
						this.errorMessage.set('Не авторизован');
						return EMPTY;
					}
					this.isUploadingAvatar.set(true);
					this.errorMessage.set(null);
					const avatarStoragePath: string = this.getAvatarStoragePath(userId);
					return this.storage
						.upload(BUCKET_AVATARS, avatarStoragePath, file, { contentType: file.type, upsert: true })
						.pipe(
							switchMap(({ url: avatarUrl, error: uploadError }) => {
								if (uploadError) {
									throw new Error(uploadError);
								}
								if (!avatarUrl) {
									throw new Error('Не удалось получить URL аватара');
								}
								return this.auth.updateProfile({ avatarUrl });
							}),
							finalize(() => this.isUploadingAvatar.set(false))
						);
				}),
				takeUntilDestroyed(this.destroyRef)
			)
			.subscribe({
				next: ({ error: updateError }) => {
					if (updateError) this.errorMessage.set(updateError);
				},
				error: (error: Error) => {
					this.errorMessage.set(error.message ?? 'Ошибка загрузки');
				},
			});
	}

	protected removeAvatar(): void {
		this.errorMessage.set(null);
		const userId: string | null = this.auth.userId;
		if (!userId) {
			this.errorMessage.set('Не авторизован');
			return;
		}

		const avatarStoragePath: string = this.getAvatarStoragePath(userId);
		this.isUploadingAvatar.set(true);
		this.storage
			.remove(BUCKET_AVATARS, avatarStoragePath)
			.pipe(
				switchMap(({ error: removeError }) => {
					if (removeError) {
						throw new Error(removeError);
					}
					return this.auth.updateProfile({ avatarUrl: '' });
				}),
				finalize(() => this.isUploadingAvatar.set(false)),
				takeUntilDestroyed(this.destroyRef)
			)
			.subscribe({
				next: ({ error: updateError }) => {
					if (updateError) this.errorMessage.set(updateError);
				},
				error: (error: Error) => {
					this.errorMessage.set(error.message ?? 'Ошибка удаления аватара');
				},
			});
	}

	protected async signOut(): Promise<void> {
		const alert = await this.alertCtrl.create({
			header: 'Выход из аккаунта',
			message: 'Вы уверены, что хотите выйти?',
			buttons: [
				{ text: 'Отмена', role: 'cancel' },
				{
					text: 'Выйти',
					role: 'destructive',
					handler: () => this.performSignOut(),
				},
			],
		});
		await alert.present();
	}

	private performSignOut(): void {
		this.errorMessage.set(null);
		this.auth.signOut().subscribe({
			next: ({ error }) => {
				if (error) this.errorMessage.set(error);
				else this.router.navigate(['/auth/login']);
			},
		});
	}

	private getAvatarStoragePath(userId: string): string {
		return `${userId}/avatar`;
	}

	protected formatCurrency(amount: number): string {
		return formatMoney(amount, this.settings.currency(), 0);
	}

	protected formatDate(date: Date): string {
		return date.toLocaleDateString('ru-RU', {
			day: 'numeric',
			month: 'short',
			year: 'numeric',
		});
	}
}
