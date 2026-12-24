import type { AiInsight, AiInsightPriority, AiInsightType, AiInsightsResponse } from '../models/ai-insight.model';
import type { CarEvent } from '../models/event.model';
import type { StatsCalculationInput, StatsPeriod } from '../models/stats.model';
import { buildJournalRuleInsights } from './insight-rules.util';

const INSIGHT_TYPES: readonly AiInsightType[] = ['warning', 'tip', 'info', 'success'];
const INSIGHT_PRIORITIES: readonly AiInsightPriority[] = ['high', 'medium', 'low'];
const SAFE_LINKS = [/^\/tabs\/stats$/, /^\/tabs\/garage\/car\/[0-9a-f-]{36}$/i];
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
];

export function sanitizeUntrustedText(value: unknown, maxLength: number): string {
	if (typeof value !== 'string') {
		return '';
	}
	const withoutControls: string = stripControlCharacters(value);
	const withoutMarkers: string = withoutControls.replace(/```|<\|[^|]*\|>|\b(?:system|assistant|user)\s*:/gi, ' ');
	return withoutMarkers.replace(/\s+/g, ' ').trim().slice(0, maxLength);
}

function hasIsoDate(value: string | null): boolean {
	return value !== null && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function stripControlCharacters(value: string): string {
	let result = '';
	for (const character of value) {
		const code: number = character.charCodeAt(0);
		result += code < 32 || code === 127 ? ' ' : character;
	}
	return result;
}

export function parseAiInsightsResponse(value: unknown, carId: string): AiInsightsResponse | null {
	if (value === null || typeof value !== 'object' || Array.isArray(value)) {
		return null;
	}
	const record: Record<string, unknown> = value as Record<string, unknown>;
	if (!Array.isArray(record['insights'])) {
		return null;
	}
	if (record['source'] !== 'model' && record['source'] !== 'rules') {
		return null;
	}
	const insights: AiInsight[] = [];
	for (const item of record['insights'].slice(0, 4)) {
		const insight: AiInsight | null = parseInsight(item, carId);
		if (insight !== null) {
			insights.push(insight);
		}
	}
	const remaining: unknown = record['remainingManualRefreshes'];
	return {
		insights,
		source: record['source'],
		refusal: record['refusal'] === true,
		remainingManualRefreshes: typeof remaining === 'number' ? remaining : 0,
		notice: typeof record['notice'] === 'string' ? sanitizeUntrustedText(record['notice'], 160) : null,
	};
}

export function isInsightsPeriodReady(period: StatsPeriod): boolean {
	if (period.preset !== 'custom') {
		return true;
	}
	return hasIsoDate(period.dateFrom) && hasIsoDate(period.dateTo);
}

export function buildIncompletePeriodResponse(): AiInsightsResponse {
	return {
		insights: [],
		source: 'rules',
		refusal: false,
		remainingManualRefreshes: 0,
		notice: 'Укажите даты периода, чтобы собрать советы.',
	};
}

export function buildRuleInsights(events: CarEvent[], input: StatsCalculationInput): AiInsight[] {
	return buildJournalRuleInsights(events, input);
}

function parseInsight(item: unknown, carId: string): AiInsight | null {
	if (item === null || typeof item !== 'object' || Array.isArray(item)) {
		return null;
	}
	const record: Record<string, unknown> = item as Record<string, unknown>;
	const type: unknown = record['type'];
	const priority: unknown = record['priority'];
	const title: string = sanitizeUntrustedText(record['title'], 60);
	const description: string = sanitizeUntrustedText(record['description'], 280);
	if (!INSIGHT_TYPES.includes(type as AiInsightType) || !INSIGHT_PRIORITIES.includes(priority as AiInsightPriority)) {
		return null;
	}
	if (title.length === 0 || description.length === 0) {
		return null;
	}
	if (BLOCKED_OUTPUT.some((pattern: RegExp) => pattern.test(`${title} ${description}`))) {
		return null;
	}
	return {
		id: typeof record['id'] === 'string' && record['id'].length > 0 ? record['id'] : createInsightId(),
		type: type as AiInsightType,
		priority: priority as AiInsightPriority,
		title,
		description,
		actionLink: sanitizeActionLink(record['actionLink'], carId),
	};
}

function sanitizeActionLink(value: unknown, carId: string): string | null {
	if (typeof value !== 'string') {
		return null;
	}
	const allowed: boolean = SAFE_LINKS.some((pattern: RegExp) => pattern.test(value));
	if (!allowed) {
		return null;
	}
	if (value.startsWith('/tabs/garage/car/') && !value.endsWith(carId)) {
		return null;
	}
	return value;
}

function createInsightId(): string {
	return crypto.randomUUID();
}
