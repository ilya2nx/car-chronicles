import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BehaviorSubject, of } from 'rxjs';
import type { AuthState } from '../../models/user.model';
import { createCar, createRefuelEvent, createUserProfile, createWashEvent } from '../../testing/event-fixtures';
import { AiService } from '../../services/ai.service';
import { AuthService } from '../../services/auth.service';
import { CarService } from '../../services/car.service';
import { EventService } from '../../services/event.service';
import { clearStatsViewCache } from '../../utils/stats-cache.util';
import { StatsPage } from './stats.component';

describe('StatsPage', () => {
	let fixture: ComponentFixture<StatsPage>;
	let component: StatsPage;
	let authState$: BehaviorSubject<AuthState>;
	let carServiceSpy: jasmine.SpyObj<CarService>;
	let eventServiceSpy: jasmine.SpyObj<EventService>;

	beforeEach(async () => {
		clearStatsViewCache();
		authState$ = new BehaviorSubject<AuthState>({
			user: createUserProfile(),
			isLoading: false,
			error: null,
		});
		carServiceSpy = jasmine.createSpyObj<CarService>('CarService', ['getCars']);
		eventServiceSpy = jasmine.createSpyObj<EventService>('EventService', ['getAllEventsForUser'], {
			carEventsRefresh$: of(undefined),
		});
		carServiceSpy.getCars.and.returnValue(of({ data: [createCar()], error: null }));
		const recentDate: Date = new Date();
		const oldDate: Date = new Date();
		oldDate.setDate(oldDate.getDate() - 40);
		eventServiceSpy.getAllEventsForUser.and.returnValue(
			of({
				data: [
					createRefuelEvent({ date: recentDate, odometer: 10000, cost: 2500 }),
					createWashEvent({ date: oldDate, odometer: 11000, cost: 800 }),
				],
				error: null,
			})
		);

		await TestBed.configureTestingModule({
			imports: [StatsPage],
			providers: [
				{ provide: AuthService, useValue: { authState$ } },
				{ provide: CarService, useValue: carServiceSpy },
				{ provide: EventService, useValue: eventServiceSpy },
				{
					provide: AiService,
					useValue: {
						loadInsights: () =>
							of({
								insights: [],
								source: 'rules',
								refusal: false,
								remainingManualRefreshes: 5,
								notice: null,
							}),
					},
				},
			],
		}).compileComponents();

		fixture = TestBed.createComponent(StatsPage);
		component = fixture.componentInstance;
		fixture.detectChanges();
	});

	it('creates the page and shows calculated metrics', () => {
		expect(component).toBeTruthy();
		expect(component.showCarSelector()).toBeFalse();
		expect(component.stats().totalSpent).toBe(3300);
		expect(component.stats().eventCount).toBe(2);
		expect(component.metricCards().length).toBe(12);
		expect(component.monthlySpendSeries().length).toBeGreaterThan(0);
		expect(component.odometerSeries().length).toBe(2);
		expect(component.categorySpendSeries().length).toBe(2);
		expect(component.eventTypeShareSeries().length).toBe(2);
		expect(component.fuelConsumptionSeries().length).toBe(0);
		expect(component.canShareStats()).toBeTrue();
	});

	it('recalculates metrics when the period changes', () => {
		component.period.set({ preset: 'last30days', dateFrom: null, dateTo: null });
		fixture.detectChanges();

		expect(component.period().preset).toBe('last30days');
		expect(component.stats().eventCount).toBe(1);
		expect(component.stats().totalSpent).toBe(2500);
		expect(component.monthlySpendSeries().length).toBe(1);
		expect(component.odometerSeries().length).toBe(1);
		expect(component.categorySpendSeries().length).toBe(1);
		expect(component.eventTypeShareSeries().length).toBe(1);
		expect(component.canShareStats()).toBeTrue();
	});

	it('hides sharing when the selected period has no events', () => {
		component.period.set({ preset: 'custom', dateFrom: '2020-01-01', dateTo: '2020-01-31' });
		fixture.detectChanges();

		expect(component.scopedEventCount()).toBe(0);
		expect(component.canShareStats()).toBeFalse();
	});
});
