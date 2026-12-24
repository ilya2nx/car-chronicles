/** Читает CSS-переменную темы Ionic с запасным цветом. */
export function readThemeColor(variableName: string, fallback: string): string {
	if (typeof document === 'undefined') {
		return fallback;
	}
	const host: Element = document.querySelector('ion-app') ?? document.documentElement;
	const value: string = getComputedStyle(host).getPropertyValue(variableName).trim();
	return value.length > 0 ? value : fallback;
}

export const STATS_CHART_SLICE_COLORS: string[] = ['#007aff', '#34c759', '#af52de', '#ff9500'];
