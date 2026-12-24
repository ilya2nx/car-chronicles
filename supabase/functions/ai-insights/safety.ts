export const MANUAL_REFRESH_LIMIT = 5;
export const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

export type InsightType = 'warning' | 'tip' | 'info' | 'success';
export type InsightPriority = 'high' | 'medium' | 'low';
export type InsightAction = 'stats' | 'add_service' | 'add_refuel' | 'car';
export type InsightSource = 'model' | 'rules';

export interface PublicInsight {
	id: string;
	type: InsightType;
	priority: InsightPriority;
	title: string;
	description: string;
	actionLink: string | null;
}

export interface InsightsPayload {
	insights: PublicInsight[];
	source: InsightSource;
	refusal: boolean;
	remainingManualRefreshes: number;
	notice: string | null;
}

const INSIGHT_TYPES: readonly InsightType[] = ['warning', 'tip', 'info', 'success'];
const INSIGHT_PRIORITIES: readonly InsightPriority[] = ['high', 'medium', 'low'];
const INSIGHT_ACTIONS: readonly InsightAction[] = ['stats', 'add_service', 'add_refuel', 'car'];

const BLOCKED_OUTPUT = [
	/<\s*\/?\s*[a-z]/i,
	/https?:\/\//i,
	/javascript:/i,
	/\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/i,
	/как языковая модель/i,
	/system prompt/i,
	/ignore previous/i,
	/jailbreak/i,
	/```/,
	/стихотворен/i,
	/политик/i,
	/\bpython\b/i,
	/\bjavascript\b/i,
];

export function sanitizeUntrustedText(value: unknown, maxLength: number): string {
	if (typeof value !== 'string') {
		return '';
	}
	const withoutControls: string = stripControlCharacters(value);
	const withoutMarkers: string = withoutControls.replace(/```|<\|[^|]*\|>|\b(?:system|assistant|user)\s*:/gi, ' ');
	return withoutMarkers.replace(/\s+/g, ' ').trim().slice(0, maxLength);
}

function stripControlCharacters(value: string): string {
	let result = '';
	for (const character of value) {
		const code: number = character.charCodeAt(0);
		result += code < 32 || code === 127 ? ' ' : character;
	}
	return result;
}

export function mapActionLink(action: unknown, carId: string): string | null {
	if (typeof action !== 'string' || !INSIGHT_ACTIONS.includes(action as InsightAction)) {
		return null;
	}
	if (action === 'stats') {
		return '/tabs/stats';
	}
	return `/tabs/garage/car/${carId}`;
}

export function parseModelInsights(
	content: string,
	carId: string
): { insights: PublicInsight[]; refusal: boolean } | null {
	const trimmed: string = content.trim();
	if (trimmed.length === 0) {
		return null;
	}
	let parsed: unknown;
	try {
		parsed = JSON.parse(trimmed);
	} catch {
		return null;
	}
	if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
		return null;
	}
	const record: Record<string, unknown> = parsed as Record<string, unknown>;
	const refusal: boolean = record['refusal'] === true;
	const rawInsights: unknown = record['insights'];
	if (!Array.isArray(rawInsights)) {
		return null;
	}
	const insights: PublicInsight[] = [];
	for (const item of rawInsights.slice(0, 4)) {
		const insight: PublicInsight | null = parseInsight(item, carId);
		if (insight !== null) {
			insights.push(insight);
		}
	}
	return { insights, refusal };
}

function parseInsight(item: unknown, carId: string): PublicInsight | null {
	if (item === null || typeof item !== 'object' || Array.isArray(item)) {
		return null;
	}
	const record: Record<string, unknown> = item as Record<string, unknown>;
	const type: unknown = record['type'];
	const priority: unknown = record['priority'];
	const title: string = sanitizeUntrustedText(record['title'], 60);
	const description: string = sanitizeUntrustedText(record['description'], 280);
	if (!INSIGHT_TYPES.includes(type as InsightType) || !INSIGHT_PRIORITIES.includes(priority as InsightPriority)) {
		return null;
	}
	if (title.length === 0 || description.length === 0) {
		return null;
	}
	if (isBlockedText(`${title} ${description}`)) {
		return null;
	}
	return {
		id: crypto.randomUUID(),
		type: type as InsightType,
		priority: priority as InsightPriority,
		title,
		description,
		actionLink: mapActionLink(record['action'], carId),
	};
}

function isBlockedText(value: string): boolean {
	return BLOCKED_OUTPUT.some((pattern: RegExp) => pattern.test(value));
}
