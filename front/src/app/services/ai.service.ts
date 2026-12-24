import { Injectable, inject } from '@angular/core';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { Observable, from, of } from 'rxjs';
import { catchError, switchMap } from 'rxjs/operators';
import { SUPABASE_CLIENT } from '../core/supabase';
import type { CarEvent } from '../models/event.model';
import type { AiInsightsRequest, AiInsightsResponse } from '../models/ai-insight.model';
import type { StatsCalculationInput } from '../models/stats.model';
import { buildRuleInsights, parseAiInsightsResponse } from '../utils/ai-insights.util';

@Injectable({ providedIn: 'root' })
export class AiService {
	private readonly supabase = inject(SUPABASE_CLIENT);

	public loadInsights(
		request: AiInsightsRequest,
		events: CarEvent[],
		statsInput: StatsCalculationInput
	): Observable<AiInsightsResponse> {
		return from(
			this.supabase.functions.invoke('ai-insights', {
				body: request,
			})
		).pipe(
			switchMap(({ data, error }) => this.readInvokeResult(data, error, request.carId, events, statsInput)),
			catchError(() =>
				of(this.localFallback(events, statsInput, 'Советы по правилам: сервис временно недоступен'))
			)
		);
	}

	private async readInvokeResult(
		data: unknown,
		error: unknown,
		carId: string,
		events: CarEvent[],
		statsInput: StatsCalculationInput
	): Promise<AiInsightsResponse> {
		if (error instanceof FunctionsHttpError) {
			const parsedError: AiInsightsResponse | null = await this.readHttpError(error, carId);
			if (parsedError !== null && parsedError.insights.length > 0) {
				return parsedError;
			}
			return this.localFallback(events, statsInput, 'Советы по правилам: сервис временно недоступен');
		}
		if (error) {
			return this.localFallback(events, statsInput, 'Советы по правилам: сервис временно недоступен');
		}
		const parsed: AiInsightsResponse | null = parseAiInsightsResponse(data, carId);
		if (parsed === null || parsed.insights.length === 0) {
			return this.localFallback(events, statsInput, 'Советы по правилам: ответ сервиса не подошёл');
		}
		return parsed;
	}

	private async readHttpError(error: FunctionsHttpError, carId: string): Promise<AiInsightsResponse | null> {
		try {
			const body: unknown = await error.context.json();
			return parseAiInsightsResponse(body, carId);
		} catch {
			return null;
		}
	}

	private localFallback(events: CarEvent[], statsInput: StatsCalculationInput, notice: string): AiInsightsResponse {
		return {
			insights: buildRuleInsights(events, statsInput),
			source: 'rules',
			refusal: false,
			remainingManualRefreshes: 0,
			notice,
		};
	}
}
