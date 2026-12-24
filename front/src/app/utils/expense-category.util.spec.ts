import { getExpenseCategoryLabel } from './expense-category.util';

describe('expense-category.util', () => {
	it('returns a label for each known category', () => {
		expect(getExpenseCategoryLabel('insurance')).toBe('Страховка');
		expect(getExpenseCategoryLabel('tax')).toBe('Налог');
		expect(getExpenseCategoryLabel('parking')).toBe('Парковка');
		expect(getExpenseCategoryLabel('fine')).toBe('Штраф');
		expect(getExpenseCategoryLabel('tires')).toBe('Шины');
		expect(getExpenseCategoryLabel('other')).toBe('Другое');
	});

	it('falls back to «Другое» for unknown or missing categories', () => {
		expect(getExpenseCategoryLabel('unknown')).toBe('Другое');
		expect(getExpenseCategoryLabel(undefined)).toBe('Другое');
	});
});
