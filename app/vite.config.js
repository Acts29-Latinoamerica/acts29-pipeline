import adapter from '@sveltejs/adapter-cloudflare';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	// En el servidor de desarrollo, Vite no debe empaquetar aparte a SvelteKit: si lo hace,
	// quedan dos copias y falla con «Could not get the request store».
	environments: {
		ssr: { optimizeDeps: { exclude: ['@sveltejs/kit', '@sveltejs/kit/hooks', '@sveltejs/kit/env', '@sveltejs/kit/internal/env'] } }
	},
	plugins: [
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			adapter: adapter()
		})
	]
});
