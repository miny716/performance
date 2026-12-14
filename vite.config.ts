import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [sveltekit()],
	// 分钟级 JSON 单文件就有 1MB+，转成 JSON.parse("...") 而不是展开成对象字面量，否则 rollup 堆会爆。
	json: {
		stringify: true
	},
	build: {
		// 产物很大，gzip 体积统计会再复制一整份到内存里。
		reportCompressedSize: false,
		chunkSizeWarningLimit: 4000
	}
});
