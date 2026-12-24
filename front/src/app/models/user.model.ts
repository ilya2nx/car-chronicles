export interface UserProfile {
	id: string;
	email: string;
	fullName?: string | null;
	avatarUrl?: string | null;
	createdAt: Date;
}

export interface UserStats {
	carsCount: number;
	eventsCount: number;
	totalSpent: number;
	memberSince: Date;
	lastActive: Date;
}

export interface AuthState {
	user: UserProfile | null;
	isLoading: boolean;
	error: string | null;
}
