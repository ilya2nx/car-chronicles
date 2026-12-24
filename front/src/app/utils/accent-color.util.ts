import { ACCENT_OPTIONS, type AccentColorKey } from '../models/settings.model';

export interface AccentCssVariables {
	primary: string;
	primaryRgb: string;
	primaryContrast: string;
	primaryContrastRgb: string;
	primaryShade: string;
	primaryTint: string;
}

const SHADE_RATIO = 0.88;
const TINT_RATIO = 0.1;

export function getAccentHex(accentColor: AccentColorKey): string {
	const option: { value: AccentColorKey; label: string; color: string } | undefined = ACCENT_OPTIONS.find(
		(accentOption) => accentOption.value === accentColor
	);
	return option?.color ?? '#007AFF';
}

export function buildAccentCssVariables(accentColor: AccentColorKey): AccentCssVariables {
	const primary: string = getAccentHex(accentColor);
	const rgb: { red: number; green: number; blue: number } = hexToRgb(primary);

	return {
		primary,
		primaryRgb: `${rgb.red}, ${rgb.green}, ${rgb.blue}`,
		primaryContrast: '#ffffff',
		primaryContrastRgb: '255, 255, 255',
		primaryShade: rgbToHex(
			Math.round(rgb.red * SHADE_RATIO),
			Math.round(rgb.green * SHADE_RATIO),
			Math.round(rgb.blue * SHADE_RATIO)
		),
		primaryTint: rgbToHex(
			Math.round(rgb.red + (255 - rgb.red) * TINT_RATIO),
			Math.round(rgb.green + (255 - rgb.green) * TINT_RATIO),
			Math.round(rgb.blue + (255 - rgb.blue) * TINT_RATIO)
		),
	};
}

export function applyAccentCssVariables(target: HTMLElement, accentColor: AccentColorKey): void {
	const variables: AccentCssVariables = buildAccentCssVariables(accentColor);
	target.style.setProperty('--ion-color-primary', variables.primary);
	target.style.setProperty('--ion-color-primary-rgb', variables.primaryRgb);
	target.style.setProperty('--ion-color-primary-contrast', variables.primaryContrast);
	target.style.setProperty('--ion-color-primary-contrast-rgb', variables.primaryContrastRgb);
	target.style.setProperty('--ion-color-primary-shade', variables.primaryShade);
	target.style.setProperty('--ion-color-primary-tint', variables.primaryTint);
}

function hexToRgb(hexColor: string): { red: number; green: number; blue: number } {
	const normalized: string = hexColor.replace('#', '');
	return {
		red: Number.parseInt(normalized.slice(0, 2), 16),
		green: Number.parseInt(normalized.slice(2, 4), 16),
		blue: Number.parseInt(normalized.slice(4, 6), 16),
	};
}

function rgbToHex(red: number, green: number, blue: number): string {
	return `#${toHexChannel(red)}${toHexChannel(green)}${toHexChannel(blue)}`;
}

function toHexChannel(channel: number): string {
	return channel.toString(16).padStart(2, '0');
}
