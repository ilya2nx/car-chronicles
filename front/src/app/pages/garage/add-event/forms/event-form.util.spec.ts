import { eventFormIsoDateToDate, formOdometerToKilometers, parseNum, toEventFormIsoDate } from './event-form.util';

describe('toEventFormIsoDate', () => {
	it('uses local calendar day instead of UTC day after midnight', () => {
		const localAfterMidnight: Date = new Date(2026, 11, 25, 2, 6, 0);
		expect(toEventFormIsoDate(localAfterMidnight)).toBe('2026-12-25');
	});

	it('converts form YYYY-MM-DD to local noon of that day', () => {
		const parsed: Date = eventFormIsoDateToDate('2026-12-25');
		expect(parsed.getFullYear()).toBe(2026);
		expect(parsed.getMonth()).toBe(11);
		expect(parsed.getDate()).toBe(25);
		expect(parsed.getHours()).toBe(12);
	});
});

describe('parseNum', () => {
	it('returns undefined for empty values', () => {
		expect(parseNum(null)).toBeUndefined();
		expect(parseNum(undefined)).toBeUndefined();
		expect(parseNum('')).toBeUndefined();
	});

	it('parses numeric strings and numbers', () => {
		expect(parseNum('12.5')).toBe(12.5);
		expect(parseNum(40)).toBe(40);
	});

	it('returns undefined for non-numeric strings', () => {
		expect(parseNum('abc')).toBeUndefined();
	});
});

describe('formOdometerToKilometers', () => {
	it('returns null for empty values', () => {
		expect(formOdometerToKilometers(null, 'km', null)).toBeNull();
		expect(formOdometerToKilometers('', 'km', 12000)).toBeNull();
	});

	it('keeps kilometers as entered', () => {
		expect(formOdometerToKilometers(15400, 'km', null)).toBe(15400);
	});

	it('converts miles to kilometers', () => {
		expect(formOdometerToKilometers(100, 'mi', null)).toBe(161);
	});

	it('keeps stored kilometers when the displayed miles value is unchanged', () => {
		expect(formOdometerToKilometers(62, 'mi', 100)).toBe(100);
	});
});
