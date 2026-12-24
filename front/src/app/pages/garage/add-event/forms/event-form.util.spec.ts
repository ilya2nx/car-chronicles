import { parseNum } from './event-form.util';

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
