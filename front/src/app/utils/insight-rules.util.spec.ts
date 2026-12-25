import { createRefuelEvent, createServiceEvent, createWashEvent } from '../testing/event-fixtures';
import type { CarEvent } from '../models/event.model';
import type { StatsCalculationInput } from '../models/stats.model';
import { buildJournalRuleInsights } from './insight-rules.util';

const CAR_ID = '11111111-1111-4111-8111-111111111111';

function createInput(overrides: Partial<StatsCalculationInput> = {}): StatsCalculationInput {
	return {
		carId: CAR_ID,
		period: { preset: 'all', dateFrom: null, dateTo: null },
		currency: 'RUB',
		distanceUnit: 'km',
		now: new Date(2026, 11, 23),
		...overrides,
	};
}

function titlesOf(events: CarEvent[], input: StatsCalculationInput = createInput()): string[] {
	return buildJournalRuleInsights(events, input).map((insight) => insight.title);
}

describe('insight rules', () => {
	it('asks to start the journal without inventing consumption', () => {
		const insights = buildJournalRuleInsights([], createInput());
		expect(insights.length).toBe(1);
		expect(insights[0].title).toBe('Журнал пока пустой');
		expect(insights[0].description.toLowerCase()).not.toContain('л/100');
	});

	it('says the period is empty when events exist outside it', () => {
		const insights = buildJournalRuleInsights(
			[createRefuelEvent({ carId: CAR_ID, date: new Date(2026, 11, 23) })],
			createInput({ period: { preset: 'custom', dateFrom: '2026-01-01', dateTo: '2026-01-31' } })
		);
		expect(insights[0].title).toBe('Нет данных за период');
	});

	it('asks for more refuels when there is only one', () => {
		const insights = buildJournalRuleInsights(
			[createRefuelEvent({ carId: CAR_ID, date: new Date(2026, 11, 20), odometer: 45000 })],
			createInput()
		);
		expect(insights[0].title).toBe('Мало заправок для расхода');
		expect(insights.some((insight) => insight.title.includes('л/100'))).toBe(false);
	});

	it('asks for odometer when two refuels have no mileage', () => {
		const insights = buildJournalRuleInsights(
			[
				createRefuelEvent({ id: 'r1', carId: CAR_ID, date: new Date(2026, 10, 1), odometer: null }),
				createRefuelEvent({ id: 'r2', carId: CAR_ID, date: new Date(2026, 10, 20), odometer: null }),
			],
			createInput()
		);
		expect(insights[0].title).toBe('У заправок нет пробега');
	});

	it('warns when a later odometer is smaller', () => {
		const titles: string[] = titlesOf([
			createRefuelEvent({ id: 'r1', carId: CAR_ID, date: new Date(2026, 10, 1), odometer: 46000 }),
			createRefuelEvent({ id: 'r2', carId: CAR_ID, date: new Date(2026, 10, 20), odometer: 45500 }),
		]);
		expect(titles).toContain('Пробег в журнале уменьшился');
	});

	it('does not invent consumption after a missed fill-up', () => {
		const insights = buildJournalRuleInsights(
			[
				createRefuelEvent({
					id: 'r1',
					carId: CAR_ID,
					date: new Date(2026, 10, 1),
					odometer: 45000,
					metadata: { liters: 40, pricePerLiter: 50 },
				}),
				createRefuelEvent({
					id: 'r2',
					carId: CAR_ID,
					date: new Date(2026, 11, 1),
					odometer: 45500,
					metadata: { liters: 40, pricePerLiter: 50, missedFillUp: true },
				}),
			],
			createInput()
		);
		expect(insights.some((insight) => insight.title.includes('л/100'))).toBe(false);
	});

	it('warns when the last tank is much thirstier than usual', () => {
		const titles: string[] = titlesOf([
			createRefuelEvent({
				id: 'r1',
				carId: CAR_ID,
				date: new Date(2026, 8, 1),
				odometer: 45000,
				metadata: { liters: 40, pricePerLiter: 50 },
			}),
			createRefuelEvent({
				id: 'r2',
				carId: CAR_ID,
				date: new Date(2026, 9, 1),
				odometer: 45500,
				metadata: { liters: 40, pricePerLiter: 50 },
			}),
			createRefuelEvent({
				id: 'r3',
				carId: CAR_ID,
				date: new Date(2026, 10, 1),
				odometer: 46000,
				metadata: { liters: 40, pricePerLiter: 50 },
			}),
			createRefuelEvent({
				id: 'r4',
				carId: CAR_ID,
				date: new Date(2026, 11, 1),
				odometer: 46200,
				metadata: { liters: 40, pricePerLiter: 50 },
			}),
			createServiceEvent({ carId: CAR_ID, date: new Date(2026, 11, 2), odometer: 46200 }),
		]);
		expect(titles).toContain('Последний бак заметно прожорливее');
	});

	it('reminds about a service record older than a year', () => {
		const titles: string[] = titlesOf([
			createServiceEvent({
				carId: CAR_ID,
				date: new Date(2025, 0, 10),
				odometer: 40000,
				metadata: { serviceType: 'Замена масла' },
			}),
			createRefuelEvent({
				id: 'r1',
				carId: CAR_ID,
				date: new Date(2026, 10, 1),
				odometer: 45000,
			}),
			createRefuelEvent({
				id: 'r2',
				carId: CAR_ID,
				date: new Date(2026, 11, 1),
				odometer: 45500,
			}),
		]);
		expect(titles).toContain('Давно не было записи о сервисе');
	});

	it('fills a rich journal with numbered cards instead of a generic status', () => {
		const events: CarEvent[] = [
			createRefuelEvent({
				id: 'r1',
				carId: CAR_ID,
				date: new Date(2026, 6, 8),
				odometer: 45420,
				cost: 2091,
				metadata: { liters: 41, pricePerLiter: 51 },
			}),
			createWashEvent({ id: 'w1', carId: CAR_ID, date: new Date(2026, 6, 21), cost: 750 }),
			createServiceEvent({
				id: 's1',
				carId: CAR_ID,
				date: new Date(2026, 7, 3),
				cost: 6200,
				odometer: null,
				metadata: { serviceType: 'Замена масла' },
			}),
			createRefuelEvent({
				id: 'r2',
				carId: CAR_ID,
				date: new Date(2026, 7, 16),
				odometer: 45980,
				cost: 2067,
				metadata: { liters: 39, pricePerLiter: 53 },
			}),
			createRefuelEvent({
				id: 'r3',
				carId: CAR_ID,
				date: new Date(2026, 8, 2),
				odometer: 46510,
				cost: 2268,
				metadata: { liters: 42, pricePerLiter: 54 },
			}),
			createWashEvent({ id: 'w2', carId: CAR_ID, date: new Date(2026, 8, 18), cost: 350 }),
			createRefuelEvent({
				id: 'r4',
				carId: CAR_ID,
				date: new Date(2026, 9, 4),
				odometer: 47040,
				cost: 2090,
				metadata: { liters: 38, pricePerLiter: 55 },
			}),
			createServiceEvent({
				id: 's2',
				carId: CAR_ID,
				date: new Date(2026, 9, 20),
				cost: 4800,
				odometer: null,
				metadata: { serviceType: 'Замена колодок' },
			}),
			createRefuelEvent({
				id: 'r5',
				carId: CAR_ID,
				date: new Date(2026, 10, 6),
				odometer: 47490,
				cost: 2240,
				metadata: { liters: 40, pricePerLiter: 56 },
			}),
			createWashEvent({ id: 'w3', carId: CAR_ID, date: new Date(2026, 10, 22), cost: 850 }),
			createRefuelEvent({
				id: 'r6',
				carId: CAR_ID,
				date: new Date(2026, 11, 4),
				odometer: 47940,
				cost: 2337,
				metadata: { liters: 41, pricePerLiter: 57 },
			}),
			createRefuelEvent({
				id: 'r7',
				carId: CAR_ID,
				date: new Date(2026, 11, 23),
				odometer: 48380,
				cost: 2200,
				metadata: { liters: 40, pricePerLiter: 55 },
			}),
			createWashEvent({ id: 'w4', carId: CAR_ID, date: new Date(2026, 11, 23), cost: 1500 }),
			createRefuelEvent({
				id: 'r8',
				carId: CAR_ID,
				date: new Date(2026, 11, 24),
				odometer: 48720,
				cost: 2146,
				metadata: { liters: 37, pricePerLiter: 58 },
			}),
		];
		const insights = buildJournalRuleInsights(events, createInput({ now: new Date(2026, 11, 24) }));
		const joined: string = insights.map((insight) => `${insight.title} ${insight.description}`).join(' ');
		expect(insights.length).toBeGreaterThanOrEqual(2);
		expect(insights.length).toBeLessThanOrEqual(4);
		expect(joined).not.toContain('Журнал ведётся');
		expect(joined).toContain('л/100 км');
	});

	it('uses miles and dollars in money and distance cards', () => {
		const insights = buildJournalRuleInsights(
			[
				createRefuelEvent({
					id: 'r1',
					carId: CAR_ID,
					date: new Date(2026, 10, 1),
					odometer: 1000,
					cost: 40,
					metadata: { liters: 40, pricePerLiter: 1 },
				}),
				createRefuelEvent({
					id: 'r2',
					carId: CAR_ID,
					date: new Date(2026, 10, 20),
					odometer: 1400,
					cost: 40,
					metadata: { liters: 40, pricePerLiter: 1 },
				}),
				createServiceEvent({ carId: CAR_ID, date: new Date(2026, 10, 21), odometer: 1400, cost: 20 }),
			],
			createInput({ distanceUnit: 'mi', currency: 'USD' })
		);
		const joined: string = insights.map((insight) => `${insight.title} ${insight.description}`).join(' ');
		expect(joined).toContain('$');
		expect(joined).toContain('ми');
	});
});
