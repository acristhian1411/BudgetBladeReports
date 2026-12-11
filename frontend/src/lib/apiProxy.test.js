import { describe, expect, it, vi } from 'vitest';
import {
	buildClientResponse,
	buildUpstreamHeaders,
	proxyRequest,
	resolveApiOrigin,
	shouldProxy,
} from './apiProxy.js';

describe('shouldProxy', () => {
	it('matches the API prefix only', () => {
		expect(shouldProxy('/api/auth/login')).toBe(true);
		expect(shouldProxy('/api')).toBe(true);
		expect(shouldProxy('/apiary')).toBe(false);
		expect(shouldProxy('/dashboard')).toBe(false);
		expect(shouldProxy('/')).toBe(false);
	});
});

describe('resolveApiOrigin', () => {
	it('defaults to the backend service on the internal network', () => {
		expect(resolveApiOrigin({})).toBe('http://backend:3000');
	});

	it('trims trailing slashes', () => {
		expect(resolveApiOrigin({ API_ORIGIN: 'http://backend:3000/' })).toBe(
			'http://backend:3000'
		);
		expect(resolveApiOrigin({ API_ORIGIN: 'http://backend:3000///' })).toBe(
			'http://backend:3000'
		);
	});
});

describe('buildUpstreamHeaders', () => {
	it('drops hop-by-hop headers but keeps auth and body headers', () => {
		const request = new Request('http://app.test/api/auth/login', {
			method: 'POST',
			headers: {
				authorization: 'Bearer abc',
				'content-type': 'application/json',
				host: 'app.test',
				connection: 'keep-alive',
				'transfer-encoding': 'chunked',
			},
		});

		const headers = buildUpstreamHeaders(request);

		expect(headers.get('authorization')).toBe('Bearer abc');
		expect(headers.get('content-type')).toBe('application/json');
		expect(headers.get('host')).toBe(null);
		expect(headers.get('connection')).toBe(null);
		expect(headers.get('transfer-encoding')).toBe(null);
	});
});

describe('buildClientResponse', () => {
	it('preserves status and every set-cookie header', () => {
		const upstream = new Response('{"ok":true}', {
			status: 201,
			statusText: 'Created',
			headers: { 'content-type': 'application/json' },
		});
		upstream.headers.append('set-cookie', 'a=1');
		upstream.headers.append('set-cookie', 'b=2');

		const response = buildClientResponse(upstream);

		expect(response.status).toBe(201);
		expect(response.headers.getSetCookie()).toEqual(['a=1', 'b=2']);
		expect(response.headers.get('content-type')).toBe('application/json');
	});
});

describe('proxyRequest', () => {
	it('forwards method, path, query and body to the backend', async () => {
		const fetchImpl = vi.fn(async () => new Response('{"token":"x"}', { status: 200 }));

		const request = new Request('http://app.test/api/auth/login?x=1', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ email: 'a@b.com', password: 'secret' }),
		});

		const response = await proxyRequest(request, {
			fetchImpl,
			env: { API_ORIGIN: 'http://backend:3000' },
		});

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ token: 'x' });

		const [url, init] = fetchImpl.mock.calls[0];
		expect(url).toBe('http://backend:3000/api/auth/login?x=1');
		expect(init.method).toBe('POST');
		expect(init.headers.get('content-type')).toBe('application/json');
		expect(await new Response(init.body).text()).toBe(
			JSON.stringify({ email: 'a@b.com', password: 'secret' })
		);
	});

	it('streams the body instead of buffering it', async () => {
		const fetchImpl = vi.fn(async () => new Response(null, { status: 204 }));
		const stream = new ReadableStream({
			start(controller) {
				controller.enqueue(new TextEncoder().encode('chunk'));
				controller.close();
			},
		});
		const request = new Request('http://app.test/api/statement/parse', {
			method: 'POST',
			body: stream,
			duplex: 'half',
		});

		await proxyRequest(request, { fetchImpl, env: { API_ORIGIN: 'http://backend:3000' } });

		const [, init] = fetchImpl.mock.calls[0];
		expect(init.body).toBe(stream);
		expect(init.duplex).toBe('half');
	});

	it('surfaces backend errors with their original status', async () => {
		const fetchImpl = vi.fn(
			async () => new Response('{"error":"email and password are required"}', { status: 400 })
		);
		const request = new Request('http://app.test/api/auth/login', {
			method: 'POST',
			body: '{}',
		});

		const response = await proxyRequest(request, { fetchImpl, env: {} });

		expect(response.status).toBe(400);
		expect((await response.json()).error).toBe('email and password are required');
	});
});
