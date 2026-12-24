import {
	displayDistanceToKilometers,
	formatDistance,
	formatMoney,
	getCurrencySymbol,
	getDistanceUnitLabel,
	kilometersToDisplay,
} from './units-format.util';

describe('units-format.util', () => {
	it('returns currency symbols from settings options', () => {
		expect(getCurrencySymbol('RUB')).toBe('₽');
		expect(getCurrencySymbol('USD')).toBe('$');
		expect(getCurrencySymbol('EUR')).toBe('€');
	});

	it('formats money with the selected currency', () => {
		expect(formatMoney(2500, 'RUB', 0)).toContain('₽');
		expect(formatMoney(2500, 'USD', 0)).toContain('$');
		expect(formatMoney(12.5, 'EUR', 2)).toContain('€');
	});

	it('keeps kilometers unchanged and converts miles for display', () => {
		expect(kilometersToDisplay(10000, 'km')).toBe(10000);
		expect(kilometersToDisplay(10000, 'mi')).toBe(6214);
		expect(getDistanceUnitLabel('mi')).toBe('мили');
		expect(formatDistance(10000, 'km')).toContain('км');
		expect(formatDistance(10000, 'mi')).toContain('мили');
	});

	it('preserves stored kilometers when the displayed miles value is unchanged', () => {
		expect(displayDistanceToKilometers(6214, 'mi', 10000)).toBe(10000);
		expect(displayDistanceToKilometers(100, 'mi')).toBe(161);
		expect(displayDistanceToKilometers(12000, 'km', 10000)).toBe(12000);
	});
});
