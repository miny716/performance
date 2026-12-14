import adapter from '@sveltejs/adapter-static';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

/** @type {import('@sveltejs/kit').Config} */
const config = {
	preprocess: vitePreprocess(),
	kit: {
		// SPA 模式：构建出 index.html 兜底，路由全走客户端
		adapter: adapter({
			fallback: 'index.html'
		})
	}
};

export default config;
