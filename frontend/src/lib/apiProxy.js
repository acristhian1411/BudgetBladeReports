/**
 * Reverse proxy for `/api/*`.
 *
 * The browser always talks to the app's own origin and asks for `/api/...`.
 * In production that path does not exist in the SvelteKit app, so the request
 * is forwarded to the Express backend over the internal Docker network.
 *
 * This keeps a single origin (no CORS, no preflight) and removes the need for
 * a reverse proxy on the host.
 */

// Headers that describe a single connection and must not be forwarded.
const HOP_BY_HOP = new Set([
	'connection',
	'keep-alive',
	'proxy-authenticate',
	'proxy-authorization',
	'te',
	'trailer',
	'transfer-encoding',
	'upgrade',
	'host',
	'content-length',
	// Forbidden in fetch (undici) and a body-length assertion the upstream
	// must recompute anyway. Browsers send it for large multipart uploads.
	'expect',
]);

/**
 * Builds the upstream URL for an incoming request path.
 *
 * `API_ORIGIN` is the backend origin as seen from the frontend container
 * (e.g. `http://backend:3000`). It is read at request time so the image does
 * not need to be rebuilt per environment.
 */
export function resolveApiOrigin(env = process.env) {
	const origin = String(env.API_ORIGIN || 'http://backend:3000').trim();
	return origin.replace(/\/+$/, '');
}

/**
 * Copies request headers, dropping hop-by-hop ones and the body-length
 * headers (`content-length`, `expect`), which the upstream recomputes for the
 * streamed body.
 */
export function buildUpstreamHeaders(request) {
	const headers = new Headers();

	for (const [name, value] of request.headers.entries()) {
		if (HOP_BY_HOP.has(name.toLowerCase())) continue;
		headers.set(name, value);
	}

	return headers;
}

/**
 * Copies the upstream response back to the browser, preserving status and
 * every `set-cookie` header.
 */
export function buildClientResponse(upstream) {
	const headers = new Headers();
	for (const [name, value] of upstream.headers.entries()) {
		if (name.toLowerCase() === 'set-cookie') continue;
		headers.set(name, value);
	}

	const cookies =
		typeof upstream.headers.getSetCookie === 'function'
			? upstream.headers.getSetCookie()
			: [];
	for (const cookie of cookies) {
		headers.append('set-cookie', cookie);
	}

	return new Response(upstream.body, {
		status: upstream.status,
		statusText: upstream.statusText,
		headers,
	});
}

/**
 * True when the request must be forwarded to the backend.
 */
export function shouldProxy(pathname) {
	return pathname === '/api' || pathname.startsWith('/api/');
}

/**
 * Forwards a request to the backend and returns its response.
 *
 * The body is piped as a stream so large uploads (bank statements up to
 * 60 MB) never get buffered in memory.
 */
export async function proxyRequest(request, { fetchImpl = fetch, env = process.env } = {}) {
	const origin = resolveApiOrigin(env);
	const url = new URL(request.url);

	const upstream = await fetchImpl(`${origin}${url.pathname}${url.search}`, {
		method: request.method,
		headers: buildUpstreamHeaders(request),
		body: request.method === 'GET' || request.method === 'HEAD' ? undefined : request.body,
		duplex: 'half',
	});

	return buildClientResponse(upstream);
}
