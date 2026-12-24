export function parseNum(val: number | string | null | undefined): number | undefined {
	if (val === null || val === undefined || val === '') return undefined;
	const numValue: number = typeof val === 'string' ? parseFloat(val) : val;
	return isNaN(numValue) ? undefined : numValue;
}
