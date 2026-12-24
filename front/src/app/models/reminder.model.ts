/** Вид срока: работа по авто или документ. */
export type ReminderKind = 'work' | 'document';

/** Срок автомобиля: дата и/или пробег, с необязательным повтором. */
export interface CarReminder {
	id: string;
	carId: string;
	title: string;
	kind: ReminderKind;
	/** Календарная дата `YYYY-MM-DD` или `null`, если срок только по пробегу. */
	dueDate: string | null;
	/** Целевой пробег в километрах. */
	dueOdometer: number | null;
	repeatMonths: number | null;
	repeatKm: number | null;
	lastCompletedAt: Date | null;
	lastCompletedOdometer: number | null;
	isActive: boolean;
	createdAt: Date;
	updatedAt: Date;
}

export interface CreateReminderDto {
	carId: string;
	title: string;
	kind: ReminderKind;
	dueDate: string | null;
	dueOdometer: number | null;
	repeatMonths: number | null;
	repeatKm: number | null;
}

export type UpdateReminderDto = Partial<Omit<CreateReminderDto, 'carId'>>;

export interface CompleteReminderDto {
	completedAt: Date;
	completedOdometerKm: number | null;
}
