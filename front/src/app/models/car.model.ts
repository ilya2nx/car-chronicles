export interface Car {
	id: string;
	userId: string;
	brand: string;
	model: string;
	year?: number | null;
	vin?: string | null;
	imageUrl?: string | null;
	initialMileage?: number | null;
	createdAt: Date;
	updatedAt: Date;
}

export interface CreateCarDto {
	brand: string;
	model: string;
	year?: number | null;
	vin?: string | null;
	imageUrl?: string | null;
	initialMileage?: number | null;
}

export type UpdateCarDto = Partial<CreateCarDto>;
