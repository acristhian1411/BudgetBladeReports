/**
 * Exposes the API base to the browser as a runtime value, so the production
 * image does not need to be rebuilt when the API origin changes.
 *
 * `PUBLIC_API_URL` is read from the server environment at request time
 * (adapter-node exposes `process.env`). When it is empty the client falls
 * back to a relative `/api`, which is what the reverse proxy provides.
 */
export function load() {
	return {
		apiBase: process.env.PUBLIC_API_URL ?? '',
	};
}
