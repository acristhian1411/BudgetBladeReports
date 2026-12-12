// @vitest-environment node
import { describe, expect, it } from 'vitest';
import config from '../../svelte.config.js';

/**
 * SvelteKit blocks POST/PUT/PATCH/DELETE requests whose content type is a
 * form type (multipart/form-data, used by the bank statement upload) when the
 * browser's `Origin` header differs from the server origin. It answers 403
 * before the request ever reaches the backend.
 *
 * `localhost` and `127.0.0.1` are different origins for the browser, so both
 * must be trusted for local development to work regardless of how the URL is
 * typed.
 */
describe('csrf.trustedOrigins', () => {
	const trusted = config.kit.csrf?.trustedOrigins ?? [];

	it('trusts the local stack ports', () => {
		// 8081: production stack published on the host.
		expect(trusted).toContain('http://localhost:8081');
		expect(trusted).toContain('http://127.0.0.1:8081');
	});

	it('trusts the vite dev server ports', () => {
		// 3000: `npm run dev`. 5173: the dev stack's published port.
		expect(trusted).toContain('http://localhost:3000');
		expect(trusted).toContain('http://127.0.0.1:3000');
		expect(trusted).toContain('http://localhost:5173');
		expect(trusted).toContain('http://127.0.0.1:5173');
	});

	it('does not disable the CSRF check', () => {
		// `checkOrigin: false` would turn the check off entirely.
		expect(config.kit.csrf?.checkOrigin).toBeUndefined();
	});

	it('does not trust every origin', () => {
		expect(trusted).not.toContain('*');
	});
});
