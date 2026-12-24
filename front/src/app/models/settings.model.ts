/** Режим темы оформления */
export type ThemeMode = 'light' | 'dark' | 'system';

/** Ключ акцентного цвета (синий iOS по умолчанию) */
export type AccentColorKey = 'blue' | 'green' | 'purple' | 'orange';

/** Единица расстояния */
export type DistanceUnit = 'km' | 'mi';

/** Валюта отображения */
export type CurrencyCode = 'RUB' | 'USD' | 'EUR';

export interface AppSettings {
	theme: ThemeMode;
	accentColor: AccentColorKey;
	distanceUnit: DistanceUnit;
	currency: CurrencyCode;
}

export const DEFAULT_SETTINGS: AppSettings = {
	theme: 'system',
	accentColor: 'blue',
	distanceUnit: 'km',
	currency: 'RUB',
};

export const THEME_OPTIONS: { value: ThemeMode; label: string }[] = [
	{ value: 'light', label: 'Светлая' },
	{ value: 'dark', label: 'Тёмная' },
	{ value: 'system', label: 'Системная' },
];

export const ACCENT_OPTIONS: { value: AccentColorKey; label: string; color: string }[] = [
	{ value: 'blue', label: 'Синий (iOS)', color: '#007AFF' },
	{ value: 'green', label: 'Зелёный', color: '#34C759' },
	{ value: 'purple', label: 'Фиолетовый', color: '#AF52DE' },
	{ value: 'orange', label: 'Оранжевый', color: '#FF9500' },
];

export const DISTANCE_OPTIONS: { value: DistanceUnit; label: string }[] = [
	{ value: 'km', label: 'км' },
	{ value: 'mi', label: 'мили' },
];

export const CURRENCY_OPTIONS: { value: CurrencyCode; label: string; symbol: string }[] = [
	{ value: 'RUB', label: 'Рубли', symbol: '₽' },
	{ value: 'USD', label: 'Доллары', symbol: '$' },
	{ value: 'EUR', label: 'Евро', symbol: '€' },
];
