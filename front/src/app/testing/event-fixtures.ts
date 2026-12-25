import type { Car } from '../models/car.model';
import type { ExpenseEvent, PhotoEvent, RefuelEvent, ServiceEvent, WashEvent } from '../models/event.model';
import type { UserProfile } from '../models/user.model';

const DEFAULT_DATE: Date = new Date('2026-03-15T12:00:00');

export function createRefuelEvent(overrides: Partial<RefuelEvent> = {}): RefuelEvent {
	return {
		id: 'event-refuel',
		carId: 'car-1',
		eventTypeId: 1,
		eventTypeName: 'refuel',
		date: DEFAULT_DATE,
		odometer: 12000,
		notes: null,
		cost: 2500,
		createdAt: DEFAULT_DATE,
		metadata: { liters: 40, pricePerLiter: 62.5 },
		...overrides,
	};
}

export function createPhotoEvent(overrides: Partial<PhotoEvent> = {}): PhotoEvent {
	return {
		id: 'event-photo',
		carId: 'car-1',
		eventTypeId: 2,
		eventTypeName: 'photo',
		date: DEFAULT_DATE,
		odometer: 12100,
		notes: 'Новые диски',
		cost: null,
		createdAt: DEFAULT_DATE,
		metadata: { imageUrl: 'https://example.supabase.co/storage/v1/object/public/events/car-1/photo.jpg' },
		...overrides,
	};
}

export function createWashEvent(overrides: Partial<WashEvent> = {}): WashEvent {
	return {
		id: 'event-wash',
		carId: 'car-1',
		eventTypeId: 3,
		eventTypeName: 'wash',
		date: DEFAULT_DATE,
		odometer: 12150,
		notes: null,
		cost: 800,
		createdAt: DEFAULT_DATE,
		metadata: { washType: 'automatic' },
		...overrides,
	};
}

export function createServiceEvent(overrides: Partial<ServiceEvent> = {}): ServiceEvent {
	return {
		id: 'event-service',
		carId: 'car-1',
		eventTypeId: 4,
		eventTypeName: 'service',
		date: DEFAULT_DATE,
		odometer: 12200,
		notes: null,
		cost: 15000,
		createdAt: DEFAULT_DATE,
		metadata: { serviceType: 'Замена масла' },
		...overrides,
	};
}

export function createExpenseEvent(overrides: Partial<ExpenseEvent> = {}): ExpenseEvent {
	return {
		id: 'event-expense',
		carId: 'car-1',
		eventTypeId: 5,
		eventTypeName: 'expense',
		date: DEFAULT_DATE,
		odometer: 12250,
		notes: null,
		cost: 12000,
		createdAt: DEFAULT_DATE,
		metadata: { category: 'insurance' },
		...overrides,
	};
}

export function createCar(overrides: Partial<Car> = {}): Car {
	return {
		id: 'car-1',
		userId: 'user-1',
		brand: 'Toyota',
		model: 'Camry',
		year: 2020,
		vin: 'JTDBR32E720123456',
		imageUrl: null,
		initialMileage: 10000,
		createdAt: new Date('2026-01-10T10:00:00'),
		updatedAt: new Date('2026-01-10T10:00:00'),
		...overrides,
	};
}

export function createUserProfile(overrides: Partial<UserProfile> = {}): UserProfile {
	return {
		id: 'user-1',
		email: 'driver@example.com',
		fullName: 'Иван',
		avatarUrl: null,
		createdAt: new Date('2026-01-01T00:00:00'),
		...overrides,
	};
}
