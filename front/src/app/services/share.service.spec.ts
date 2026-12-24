import { TestBed } from '@angular/core/testing';
import { createPhotoEvent, createRefuelEvent, createWashEvent } from '../testing/event-fixtures';
import { ShareService } from './share.service';

describe('ShareService', () => {
	let service: ShareService;

	beforeEach(() => {
		TestBed.configureTestingModule({});
		service = TestBed.inject(ShareService);
	});

	it('computes totals, cost and max odometer from events', () => {
		const metrics = service.computeMetrics([
			createRefuelEvent({ cost: 2500, odometer: 12000 }),
			createWashEvent({ cost: 800, odometer: 12500 }),
			createPhotoEvent({ cost: null, odometer: null }),
		]);

		expect(metrics).toEqual({
			totalEvents: 3,
			totalCost: 3300,
			maxOdometer: 12500,
		});
	});

	it('ignores invalid numeric values', () => {
		const metrics = service.computeMetrics([
			createRefuelEvent({ cost: Number.NaN, odometer: Number.NaN }),
			createWashEvent({ cost: 100, odometer: 50 }),
		]);

		expect(metrics.totalCost).toBe(100);
		expect(metrics.maxOdometer).toBe(50);
	});

	it('returns empty metrics for an empty event list', () => {
		expect(service.computeMetrics([])).toEqual({
			totalEvents: 0,
			totalCost: 0,
			maxOdometer: null,
		});
	});
});
