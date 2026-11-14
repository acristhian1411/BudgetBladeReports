import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [sveltekit()],
	server: {
		allowedHosts: ['budget.daemon-lab.duckdns.org'],
		proxy: {
			'/api': process.env.VITE_PROXY_TARGET || 'http://backend:3000'
		}
	}
});
