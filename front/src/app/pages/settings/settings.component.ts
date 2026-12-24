import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { finalize, take } from 'rxjs/operators';
import type { SelectCustomEvent } from '@ionic/angular';
import {
	IonHeader,
	IonToolbar,
	IonTitle,
	IonContent,
	IonBackButton,
	IonButtons,
	IonList,
	IonListHeader,
	IonItem,
	IonLabel,
	IonNote,
	IonSelect,
	IonSelectOption,
	IonIcon,
	IonSpinner,
	ActionSheetController,
	AlertController,
} from '@ionic/angular/standalone';

import { SettingsService } from '../../services/settings.service';
import { ExportService, type ExportPayload } from '../../services/export.service';
import { AuthService } from '../../services/auth.service';
import {
	ACCENT_OPTIONS,
	DISTANCE_OPTIONS,
	CURRENCY_OPTIONS,
	THEME_OPTIONS,
	type AccentColorKey,
	type DistanceUnit,
	type CurrencyCode,
	type ThemeMode,
} from '../../models/settings.model';

@Component({
	selector: 'app-settings',
	templateUrl: './settings.component.html',
	styleUrls: ['./settings.component.scss'],
	standalone: true,
	imports: [
		IonHeader,
		IonToolbar,
		IonTitle,
		IonContent,
		IonBackButton,
		IonButtons,
		IonList,
		IonListHeader,
		IonItem,
		IonLabel,
		IonNote,
		IonSelect,
		IonSelectOption,
		IonIcon,
		IonSpinner,
	],
})
export class SettingsPage {
	private readonly settingsService = inject(SettingsService);
	private readonly exportService = inject(ExportService);
	private readonly authService = inject(AuthService);
	private readonly actionSheetCtrl = inject(ActionSheetController);
	private readonly alertCtrl = inject(AlertController);
	private readonly router = inject(Router);
	private readonly destroyRef = inject(DestroyRef);

	readonly settings = this.settingsService.settings;
	readonly themeOptions = THEME_OPTIONS;
	readonly accentOptions = ACCENT_OPTIONS;
	readonly distanceOptions = DISTANCE_OPTIONS;
	readonly currencyOptions = CURRENCY_OPTIONS;
	readonly selectedThemeLabel = computed<string>(() => {
		const currentTheme: ThemeMode = this.settings().theme;
		const currentThemeOption: { value: ThemeMode; label: string } | undefined = this.themeOptions.find(
			(option: { value: ThemeMode; label: string }) => option.value === currentTheme
		);

		return currentThemeOption?.label ?? 'Системная';
	});

	readonly isExporting = signal(false);
	readonly isDeleting = signal(false);
	readonly deleteError = signal<string | null>(null);

	public async openThemeSelection(): Promise<void> {
		const currentTheme: ThemeMode = this.settings().theme;
		const themeSelectionSheet = await this.actionSheetCtrl.create({
			header: 'Тема оформления',
			buttons: [
				...this.themeOptions.map((option: { value: ThemeMode; label: string }) => ({
					text: currentTheme === option.value ? `${option.label} (выбрано)` : option.label,
					handler: (): void => {
						void this.settingsService.setTheme(option.value);
					},
				})),
				{ text: 'Отмена', role: 'cancel' },
			],
		});

		await themeSelectionSheet.present();
	}

	public selectAccent(key: AccentColorKey): void {
		this.settingsService.setAccentColor(key);
	}

	public onDistanceUnitChange(ev: SelectCustomEvent): void {
		const value = ev.detail.value as DistanceUnit;
		if (value) this.settingsService.setDistanceUnit(value);
	}

	public onCurrencyChange(ev: SelectCustomEvent): void {
		const value = ev.detail.value as CurrencyCode;
		if (value) this.settingsService.setCurrency(value);
	}

	public async exportData(): Promise<void> {
		const sheet = await this.actionSheetCtrl.create({
			header: 'Формат экспорта',
			buttons: [
				{ text: 'JSON', data: 'json' },
				{ text: 'CSV', data: 'csv' },
				{ text: 'Отмена', role: 'cancel' },
			],
		});
		await sheet.present();
		const { data } = await sheet.onWillDismiss();
		if (!data) return;

		this.isExporting.set(true);
		this.exportService
			.getExportData()
			.pipe(take(1))
			.subscribe({
				next: (res) => {
					this.isExporting.set(false);
					if (res.error || !res.data) return;
					const payload = res.data as ExportPayload;
					const date = new Date().toISOString().slice(0, 10);
					if (data === 'json') {
						const content = this.exportService.toJson(payload);
						this.exportService.downloadFile(content, `car-chronicles-${date}.json`, 'application/json');
					} else {
						const content = this.exportService.toCsv(payload);
						this.exportService.downloadFile(
							content,
							`car-chronicles-${date}.csv`,
							'text/csv;charset=utf-8'
						);
					}
				},
				error: () => this.isExporting.set(false),
			});
	}

	public async confirmDeleteAccount(): Promise<void> {
		const alert = await this.alertCtrl.create({
			header: 'Удалить аккаунт?',
			message:
				'Аккаунт, автомобили, события и фото будут удалены безвозвратно. Войти этим паролем больше не получится. Продолжить?',
			buttons: [
				{ text: 'Отмена', role: 'cancel' },
				{ text: 'Удалить', role: 'destructive', handler: () => this.deleteAccount() },
			],
		});
		await alert.present();
	}

	private deleteAccount(): void {
		this.isDeleting.set(true);
		this.deleteError.set(null);
		this.authService
			.deleteAccount()
			.pipe(
				finalize(() => this.isDeleting.set(false)),
				takeUntilDestroyed(this.destroyRef)
			)
			.subscribe({
				next: ({ error }) => {
					if (error) {
						this.deleteError.set(error);
						return;
					}
					this.afterDelete();
				},
				error: () => this.deleteError.set('Не удалось удалить аккаунт'),
			});
	}

	private afterDelete(): void {
		this.router.navigate(['/auth/login'], { replaceUrl: true });
	}
}
