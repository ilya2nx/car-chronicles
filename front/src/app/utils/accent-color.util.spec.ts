import { applyAccentCssVariables, buildAccentCssVariables, getAccentHex } from './accent-color.util';

describe('accent-color.util', () => {
	it('returns iOS palette colors for accent keys', () => {
		expect(getAccentHex('blue')).toBe('#007AFF');
		expect(getAccentHex('green')).toBe('#34C759');
		expect(getAccentHex('purple')).toBe('#AF52DE');
		expect(getAccentHex('orange')).toBe('#FF9500');
	});

	it('builds Ionic primary CSS variables from the accent color', () => {
		const variables = buildAccentCssVariables('green');

		expect(variables.primary).toBe('#34C759');
		expect(variables.primaryRgb).toBe('52, 199, 89');
		expect(variables.primaryContrast).toBe('#ffffff');
		expect(variables.primaryShade).toMatch(/^#[0-9a-f]{6}$/);
		expect(variables.primaryTint).toMatch(/^#[0-9a-f]{6}$/);
	});

	it('writes primary variables onto the target element', () => {
		const target: HTMLElement = document.createElement('div');

		applyAccentCssVariables(target, 'orange');

		expect(target.style.getPropertyValue('--ion-color-primary')).toBe('#FF9500');
		expect(target.style.getPropertyValue('--ion-color-primary-rgb')).toBe('255, 149, 0');
	});
});
