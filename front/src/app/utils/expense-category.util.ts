import type { ExpenseCategory } from '../models/event.model';

const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
	insurance: 'Страховка',
	tax: 'Налог',
	parking: 'Парковка',
	fine: 'Штраф',
	tires: 'Шины',
	other: 'Другое',
};

export const EXPENSE_CATEGORY_OPTIONS: { value: ExpenseCategory; label: string }[] = (
	Object.keys(EXPENSE_CATEGORY_LABELS) as ExpenseCategory[]
).map((value: ExpenseCategory) => ({ value, label: EXPENSE_CATEGORY_LABELS[value] }));

/** Метка категории расхода по значению; неизвестное значение — «Другое». */
export function getExpenseCategoryLabel(category: string | undefined): string {
	if (category !== undefined && category in EXPENSE_CATEGORY_LABELS) {
		return EXPENSE_CATEGORY_LABELS[category as ExpenseCategory];
	}
	return EXPENSE_CATEGORY_LABELS['other'];
}
