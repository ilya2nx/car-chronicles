/**
 * Payload, который форма конкретного типа события отдаёт родителю для создания события.
 * file используется для типов photo (обязательно), wash и service (опционально).
 */
export interface EventFormPayload {
	date?: Date;
	odometer?: number | null;
	notes?: string | null;
	cost?: number | null;
	metadata: Record<string, unknown>;
	file?: File | null;
}

export interface EventFormPayloadChange {
	payload: EventFormPayload;
	valid: boolean;
}
