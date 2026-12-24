import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

const PAGE_SIZE = 100;

interface CarIdRow {
	id: string;
}

Deno.serve(async (request: Request): Promise<Response> => {
	if (request.method !== 'POST') {
		return jsonResponse({ error: 'Метод не поддерживается' }, 405);
	}

	const authorizationHeader: string | null = request.headers.get('Authorization');
	if (!authorizationHeader) {
		return jsonResponse({ error: 'Нужна сессия' }, 401);
	}

	const supabaseUrl: string | undefined = Deno.env.get('SUPABASE_URL');
	const anonKey: string | undefined = Deno.env.get('SUPABASE_ANON_KEY');
	const serviceRoleKey: string | undefined = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
	if (!supabaseUrl || !anonKey || !serviceRoleKey) {
		return jsonResponse({ error: 'Функция не настроена' }, 500);
	}

	const userClient: SupabaseClient = createClient(supabaseUrl, anonKey, {
		global: { headers: { Authorization: authorizationHeader } },
	});
	const { data: userData, error: userError } = await userClient.auth.getUser();
	const userId: string | undefined = userData.user?.id;
	if (userError || !userId) {
		return jsonResponse({ error: 'Нужна сессия' }, 401);
	}

	const adminClient: SupabaseClient = createClient(supabaseUrl, serviceRoleKey);
	const { data: cars, error: carsError } = await adminClient
		.from('cars')
		.select('id')
		.eq('user_id', userId);
	if (carsError) {
		return jsonResponse({ error: carsError.message }, 500);
	}

	const carRows: CarIdRow[] = (cars ?? []) as CarIdRow[];
	const avatarError: string | null = await removeFolder(adminClient, 'avatars', userId);
	if (avatarError) {
		return jsonResponse({ error: avatarError }, 500);
	}
	const carPhotosError: string | null = await removeFolder(adminClient, 'car-photos', userId);
	if (carPhotosError) {
		return jsonResponse({ error: carPhotosError }, 500);
	}
	for (const car of carRows) {
		const eventsError: string | null = await removeFolder(adminClient, 'events', car.id);
		if (eventsError) {
			return jsonResponse({ error: eventsError }, 500);
		}
	}

	const { error: carsDeleteError } = await adminClient.from('cars').delete().eq('user_id', userId);
	if (carsDeleteError) {
		return jsonResponse({ error: carsDeleteError.message }, 500);
	}

	const { error: profileDeleteError } = await adminClient.from('profiles').delete().eq('id', userId);
	if (profileDeleteError) {
		return jsonResponse({ error: profileDeleteError.message }, 500);
	}

	const { error: authDeleteError } = await adminClient.auth.admin.deleteUser(userId, false);
	if (authDeleteError) {
		return jsonResponse({ error: authDeleteError.message }, 500);
	}

	return jsonResponse({ ok: true }, 200);
});

async function removeFolder(adminClient: SupabaseClient, bucket: string, folder: string): Promise<string | null> {
	while (true) {
		const { data, error } = await adminClient.storage.from(bucket).list(folder, {
			limit: PAGE_SIZE,
		});
		if (error) {
			return error.message;
		}
		const entries = data ?? [];
		const filePaths: string[] = entries
			.filter((entry) => entry.id !== null)
			.map((entry) => `${folder}/${entry.name}`);
		if (filePaths.length === 0) {
			return null;
		}
		const { error: removeError } = await adminClient.storage.from(bucket).remove(filePaths);
		if (removeError) {
			return removeError.message;
		}
	}
}

function jsonResponse(body: { ok?: boolean; error?: string }, status: number): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: { 'Content-Type': 'application/json' },
	});
}
