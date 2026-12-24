import { TestBed } from '@angular/core/testing';
import { Preferences } from '@capacitor/preferences';
import { DEFAULT_SETTINGS } from '../models/settings.model';
import { SettingsService } from './settings.service';

const PREF_KEY = 'app-settings';

describe('SettingsService', () => {
	let ionApp: HTMLElement;

	beforeEach(async () => {
		await Preferences.remove({ key: PREF_KEY });
		ionApp = document.createElement('ion-app');
		document.body.appendChild(ionApp);
		TestBed.configureTestingModule({});
	});

	afterEach(async () => {
		ionApp.remove();
		document.documentElement.style.removeProperty('--ion-color-primary');
		document.documentElement.style.removeProperty('--ion-color-primary-rgb');
		document.documentElement.style.removeProperty('--ion-color-primary-contrast');
		document.documentElement.style.removeProperty('--ion-color-primary-contrast-rgb');
		document.documentElement.style.removeProperty('--ion-color-primary-shade');
		document.documentElement.style.removeProperty('--ion-color-primary-tint');
		await Preferences.remove({ key: PREF_KEY });
	});

	it('starts with default settings', async () => {
		const service: SettingsService = TestBed.inject(SettingsService);
		await service.init();

		expect(service.settings()).toEqual(DEFAULT_SETTINGS);
	});

	it('persists theme, accent, units and currency', async () => {
		const service: SettingsService = TestBed.inject(SettingsService);
		await service.init();

		await service.setTheme('dark');
		await service.setAccentColor('green');
		await service.setDistanceUnit('mi');
		await service.setCurrency('USD');

		expect(service.theme()).toBe('dark');
		expect(service.accentColor()).toBe('green');
		expect(service.distanceUnit()).toBe('mi');
		expect(service.currency()).toBe('USD');
		expect(document.documentElement.style.getPropertyValue('--ion-color-primary')).toBe('#34C759');

		const stored = await Preferences.get({ key: PREF_KEY });
		expect(stored.value).toContain('"currency":"USD"');
	});

	it('toggles the Ionic dark palette class', async () => {
		const service: SettingsService = TestBed.inject(SettingsService);
		await service.init();

		service.applyTheme('dark');
		expect(ionApp.classList.contains('ion-palette-dark')).toBeTrue();

		service.applyTheme('light');
		expect(ionApp.classList.contains('ion-palette-dark')).toBeFalse();
	});

	it('restores stored settings', async () => {
		await Preferences.set({
			key: PREF_KEY,
			value: JSON.stringify({ ...DEFAULT_SETTINGS, theme: 'light', currency: 'EUR' }),
		});

		const service: SettingsService = TestBed.inject(SettingsService);
		await service.init();

		expect(service.theme()).toBe('light');
		expect(service.currency()).toBe('EUR');
	});

	it('applies the stored accent color on init', async () => {
		await Preferences.set({
			key: PREF_KEY,
			value: JSON.stringify({ ...DEFAULT_SETTINGS, accentColor: 'purple' }),
		});

		const service: SettingsService = TestBed.inject(SettingsService);
		await service.init();

		expect(service.accentColor()).toBe('purple');
		expect(document.documentElement.style.getPropertyValue('--ion-color-primary')).toBe('#AF52DE');
	});
});
