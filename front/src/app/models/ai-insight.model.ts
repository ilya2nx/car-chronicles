import type { CurrencyCode, DistanceUnit } from './settings.model';
import type { StatsPeriodPreset } from './stats.model';

export type AiInsightType = 'warning' | 'tip' | 'info' | 'success';
export type AiInsightPriority = 'high' | 'medium' | 'low';
export type AiInsightSource = 'model' | 'rules';

export interface AiInsight {
	id: string;
	type: AiInsightType;
	priority: AiInsightPriority;
	title: string;
	description: string;
	actionLink: string | null;
}

export interface AiInsightsResponse {
	insights: AiInsight[];
	source: AiInsightSource;
	refusal: boolean;
	remainingManualRefreshes: number;
	notice: string | null;
}

export interface AiInsightsRequest {
	carId: string;
	period: StatsPeriodPreset;
	dateFrom: string | null;
	dateTo: string | null;
	currency: CurrencyCode;
	distanceUnit: DistanceUnit;
	forceRefresh: boolean;
}

export const AI_INSIGHT_DISCLAIMER = 'Совет по журналу, не заменяет осмотр в сервисе';
