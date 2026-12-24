import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { InjectionToken } from '@angular/core';
import { environment } from '../../../environments/environment';

export const SUPABASE_CLIENT = new InjectionToken<SupabaseClient>('SupabaseClient');

/**
 * Фабрика для создания единственного экземпляра Supabase-клиента.
 * Используется в провайдере приложения.
 */
export function createSupabaseClient(): SupabaseClient {
	return createClient(environment.supabaseUrl, environment.supabaseKey, {
		auth: {
			autoRefreshToken: true,
			persistSession: true,
			detectSessionInUrl: true,
		},
	});
}
