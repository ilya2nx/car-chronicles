import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const frontRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const envPath = resolve(frontRoot, '.env');
const examplePath = resolve(frontRoot, 'src/environments/environment.example.ts');
const developmentPath = resolve(frontRoot, 'src/environments/environment.ts');
const productionPath = resolve(frontRoot, 'src/environments/environment.prod.ts');
const isOptional = process.argv.includes('--optional');

function readEnvFile(filePath) {
	if (!existsSync(filePath)) {
		return {};
	}

	const values = {};
	const lines = readFileSync(filePath, 'utf8').split(/\r?\n/);
	for (const line of lines) {
		const trimmedLine = line.trim();
		if (trimmedLine === '' || trimmedLine.startsWith('#')) {
			continue;
		}

		const separatorIndex = trimmedLine.indexOf('=');
		if (separatorIndex <= 0) {
			continue;
		}

		const key = trimmedLine.slice(0, separatorIndex).trim();
		const rawValue = trimmedLine.slice(separatorIndex + 1).trim();
		values[key] = rawValue.replace(/^['"]|['"]$/g, '');
	}

	return values;
}

function readConfig() {
	const fileValues = readEnvFile(envPath);
	const supabaseUrl = process.env.SUPABASE_URL || fileValues.SUPABASE_URL || '';
	const supabaseKey = process.env.SUPABASE_ANON_KEY || fileValues.SUPABASE_ANON_KEY || '';
	return { supabaseUrl, supabaseKey };
}

function escapeSingleQuoted(value) {
	return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function readJwtRole(supabaseKey) {
	const parts = supabaseKey.split('.');
	if (parts.length < 2) {
		return '';
	}

	try {
		const payloadJson = Buffer.from(parts[1], 'base64url').toString('utf8');
		const payload = JSON.parse(payloadJson);
		return typeof payload.role === 'string' ? payload.role : '';
	} catch {
		return '';
	}
}

function writeEnvironmentFile(filePath, production, supabaseUrl, supabaseKey) {
	const fileContents = `export const environment = {
	production: ${production},
	supabaseUrl: '${escapeSingleQuoted(supabaseUrl)}',
	supabaseKey: '${escapeSingleQuoted(supabaseKey)}',
	appName: 'Car Chronicles',
	appVersion: '0.1.0',
};
`;
	writeFileSync(filePath, fileContents, 'utf8');
}

const { supabaseUrl, supabaseKey } = readConfig();
const hasConfig = supabaseUrl !== '' && supabaseKey !== '';

if (!hasConfig) {
	if (isOptional) {
		if (!existsSync(developmentPath) && existsSync(examplePath)) {
			writeFileSync(developmentPath, readFileSync(examplePath, 'utf8'));
		}
		if (!existsSync(productionPath) && existsSync(examplePath)) {
			const productionExample = readFileSync(examplePath, 'utf8').replace(
				'production: false',
				'production: true'
			);
			writeFileSync(productionPath, productionExample);
		}
		process.exit(0);
	}

	console.error(
		'Нет SUPABASE_URL и SUPABASE_ANON_KEY. Скопируйте front/.env.example в front/.env и заполните значения.'
	);
	process.exit(1);
}

const jwtRole = readJwtRole(supabaseKey);
if (
	jwtRole === 'service_role' ||
	supabaseKey.includes('service_role') ||
	supabaseUrl.includes('${') ||
	supabaseKey.includes('${')
) {
	console.error('В окружение попал недопустимый ключ или незаполненный плейсхолдер.');
	process.exit(1);
}

if (jwtRole !== '' && jwtRole !== 'anon') {
	console.error('Ожидается anon-ключ Supabase.');
	process.exit(1);
}

writeEnvironmentFile(developmentPath, false, supabaseUrl, supabaseKey);
writeEnvironmentFile(productionPath, true, supabaseUrl, supabaseKey);
