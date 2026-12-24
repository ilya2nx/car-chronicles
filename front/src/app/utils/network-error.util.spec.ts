import { isNetworkFailure } from './network-error.util';

describe('isNetworkFailure', () => {
	it('treats offline state as a network failure', () => {
		expect(isNetworkFailure(null, false)).toBeTrue();
	});

	it('detects fetch failures while the browser thinks it is online', () => {
		expect(isNetworkFailure('TypeError: Failed to fetch', true)).toBeTrue();
	});

	it('does not treat a server validation error as a network failure', () => {
		expect(isNetworkFailure('duplicate key value violates unique constraint', true)).toBeFalse();
	});
});
