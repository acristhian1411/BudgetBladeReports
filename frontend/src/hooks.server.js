import { proxyRequest, shouldProxy } from '$lib/apiProxy.js';

/**
 * Forwards every `/api/*` request to the Express backend.
 *
 * Without this the SvelteKit app answers `/api/...` with its own HTML 404,
 * because the API lives in a separate container. Proxying here keeps the
 * browser on a single origin, so no CORS handling is needed.
 */
export const handle = async ({ event, resolve }) => {
	if (!shouldProxy(event.url.pathname)) {
		return resolve(event);
	}

	try {
		return await proxyRequest(event.request);
	} catch (error) {
		console.error('API proxy error:', error);
		return new Response(
			JSON.stringify({ error: 'API unreachable' }),
			{
				status: 502,
				headers: { 'Content-Type': 'application/json' },
			}
		);
	}
};
