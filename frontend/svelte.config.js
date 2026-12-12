import adapter from '@sveltejs/adapter-node';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

export default {
  preprocess: vitePreprocess(),
  kit: {
    adapter: adapter({
      out: 'build',
      precompress: false,
    }),
    serviceWorker: {
      register: process.env.NODE_ENV === 'production',
    },
    // SvelteKit bloquea con 403 los POST/PUT/PATCH/DELETE con content-type de
    // formulario (multipart/form-data) cuando el header `Origin` del navegador
    // no coincide con el origin del servidor. El único POST así en la app es
    // el upload de extractos bancarios (api/statement/parse).
    //
    // `ORIGIN` define el origin real; acá se aceptan también las variantes
    // locales (localhost vs 127.0.0.1) para no depender de cómo se escriba
    // la URL en el navegador. En producción el dominio real manda.
    csrf: {
      trustedOrigins: [
        'http://localhost:8081',
        'http://127.0.0.1:8081',
        'http://localhost:5173',
        'http://127.0.0.1:5173',
        'http://localhost:3000',
        'http://127.0.0.1:3000',
      ],
    },
    env: {
      dir: '.',
      publicPrefix: '',
    },
  },
};
