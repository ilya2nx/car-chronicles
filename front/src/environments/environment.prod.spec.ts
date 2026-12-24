import { environment as productionEnvironment } from './environment.prod';
import { environment as developmentEnvironment } from './environment';

describe('production environment', () => {
	it('marks the build as production', () => {
		expect(productionEnvironment.production).toBeTrue();
	});

	it('uses the same public Supabase project as development', () => {
		expect(productionEnvironment.supabaseUrl).toBe(developmentEnvironment.supabaseUrl);
		expect(productionEnvironment.supabaseKey).toBe(developmentEnvironment.supabaseKey);
		expect(productionEnvironment.supabaseUrl.startsWith('https://')).toBeTrue();
		expect(productionEnvironment.supabaseUrl.includes('${')).toBeFalse();
		expect(productionEnvironment.supabaseKey.includes('${')).toBeFalse();
		expect(productionEnvironment.supabaseKey.length).toBeGreaterThan(0);
		expect(productionEnvironment.supabaseKey.includes('service_role')).toBeFalse();
	});
});
