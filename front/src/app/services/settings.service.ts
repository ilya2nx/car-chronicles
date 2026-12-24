import { Injectable, signal, computed } from '@angular/core';
import { Preferences } from '@capacitor/preferences';
import {
	AppSettings,
	DEFAULT_SETTINGS,
	ThemeMode,
	AccentColorKey,
	DistanceUnit,
	CurrencyCode,
} from '../models/settings.model';
import { applyAccentCssVariables } from '../utils/accent-color.util';

const PREF_KEY = 'app-settings';

@Injectable({ providedIn: 'root' })
export class SettingsService {
	private readonly settingsSignal = signal<AppSettings>(DEFAULT_SETTINGS);
	private mediaQuery: MediaQueryList | null = null;
	private mediaListener: (() => void) | null = null;

	readonly settings = this.settingsSignal.asReadonly();
	readonly theme = computed(() => this.settingsSignal().theme);
	readonly accentColor = computed(() => this.settingsSignal().accentColor);
	readonly distanceUnit = computed(() => this.settingsSignal().distanceUnit);
	readonly currency = computed(() => this.settingsSignal().currency);

	constructor() {
		this.applyAccentColor(this.settingsSignal().accentColor);
		this.loadFromStorage().then(() => {
			this.applyTheme(this.settingsSignal().theme);
			this.applyAccentColor(this.settingsSignal().accentColor);
		});
		this.setupSystemThemeListener();
	}

	public async init(): Promise<void> {
		await this.loadFromStorage();
		this.applyTheme(this.settingsSignal().theme);
		this.applyAccentColor(this.settingsSignal().accentColor);
	}

	public async setTheme(mode: ThemeMode): Promise<void> {
		this.settingsSignal.update((state) => ({ ...state, theme: mode }));
		this.applyTheme(mode);
		await this.persist();
	}

	public async setAccentColor(key: AccentColorKey): Promise<void> {
		this.settingsSignal.update((state) => ({ ...state, accentColor: key }));
		this.applyAccentColor(key);
		await this.persist();
	}

	public async setDistanceUnit(unit: DistanceUnit): Promise<void> {
		this.settingsSignal.update((state) => ({ ...state, distanceUnit: unit }));
		await this.persist();
	}

	public async setCurrency(code: CurrencyCode): Promise<void> {
		this.settingsSignal.update((state) => ({ ...state, currency: code }));
		await this.persist();
	}

	/**
	 * Применяет акцентный цвет: выставляет primary-переменные Ionic на корне документа.
	 */
	public applyAccentColor(accentColor: AccentColorKey): void {
		applyAccentCssVariables(document.documentElement, accentColor);

		const ionApp: Element | null = document.querySelector('ion-app');
		if (ionApp instanceof HTMLElement) {
			applyAccentCssVariables(ionApp, accentColor);
		}
	}

	/**
	 * Применяет тему: добавляет/удаляет класс ion-palette-dark на ion-app.
	 * Для system слушает prefers-color-scheme.
	 */
	public applyTheme(mode: ThemeMode): void {
		const ionApp: Element | null = document.querySelector('ion-app');
		if (!ionApp) return;

		const isDarkTheme: boolean = this.isDarkTheme(mode);

		if (isDarkTheme) {
			ionApp.classList.add('ion-palette-dark');
		} else {
			ionApp.classList.remove('ion-palette-dark');
		}

		this.applyPwaStatusBarStyle(isDarkTheme);
	}

	private setupSystemThemeListener(): void {
		this.mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
		this.mediaListener = (): void => {
			if (this.settingsSignal().theme === 'system') {
				this.applyTheme('system');
			}
		};
		this.mediaQuery.addEventListener('change', this.mediaListener);
	}

	private async loadFromStorage(): Promise<void> {
		try {
			const { value } = await Preferences.get({ key: PREF_KEY });
			if (value) {
				const parsed = JSON.parse(value) as Partial<AppSettings>;
				this.settingsSignal.set({ ...DEFAULT_SETTINGS, ...parsed });
			}
		} catch {
			// оставляем значения по умолчанию
		}
	}

	private async persist(): Promise<void> {
		try {
			await Preferences.set({
				key: PREF_KEY,
				value: JSON.stringify(this.settingsSignal()),
			});
		} catch {
			// игнорируем ошибки записи
		}
	}

	private isDarkTheme(mode: ThemeMode): boolean {
		if (mode === 'dark') {
			return true;
		}

		if (mode === 'light') {
			return false;
		}

		return window.matchMedia('(prefers-color-scheme: dark)').matches;
	}

	private applyPwaStatusBarStyle(isDarkTheme: boolean): void {
		const statusBarMeta: HTMLMetaElement | null = document.querySelector(
			'meta[name="apple-mobile-web-app-status-bar-style"]'
		);

		if (!statusBarMeta) {
			return;
		}

		statusBarMeta.setAttribute('content', isDarkTheme ? 'black-translucent' : 'black');
	}
}
