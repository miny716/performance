/**
 * 同步 src/data 下的 JSON 到 static/data，供前端 fetch。
 *
 * 为什么需要：SvelteKit adapter-static build 不会把 src/data 复制到产物，
 * 前端 fetch('/src/data/...') 在 dev 可用但 build 后 404。
 * 统一用 /data/... 路径，dev 和 build 都指向 static/data。
 *
 * src/data 是数据源（含原始 JSON + README），static/data 是构建副本（可 gitignore）。
 *
 * 用法：node scripts/sync-data.cjs        # 单次同步
 *       node scripts/sync-data.cjs --watch # 监听变化自动同步（dev 时用）
 */
const fs = require('fs');
const path = require('path');

const SRC = path.resolve(__dirname, '..', 'src', 'data');
const DST = path.resolve(__dirname, '..', 'static', 'data');

function syncDir(src, dst) {
	let count = 0;
	if (!fs.existsSync(src)) return 0;
	fs.mkdirSync(dst, { recursive: true });
	for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
		const s = path.join(src, entry.name);
		const d = path.join(dst, entry.name);
		if (entry.isDirectory()) {
			count += syncDir(s, d);
		} else if (entry.name.endsWith('.json')) {
			fs.copyFileSync(s, d);
			count++;
		}
	}
	return count;
}

function run() {
	const n = syncDir(SRC, DST);
	console.log(`[sync-data] ${n} 个 JSON → static/data/`);
}

if (process.argv.includes('--clean')) {
	// 生产构建用：数据已 import 进 bundle/chunk，不需要把 src/data 再复制一份进 build/。
	// 清掉可能残留的 static/data，避免被 adapter-static 原样拷进产物。
	fs.rmSync(DST, { recursive: true, force: true });
	console.log('[sync-data] 已清理 static/data（生产构建不需要静态数据副本）');
	process.exit(0);
}

if (process.argv.includes('--watch')) {
	const chokidar = (() => { try { return require('chokidar'); } catch { return null; } })();
	if (!chokidar) { console.error('[sync-data] --watch 需要 chokidar，请先 npm i -D chokidar'); process.exit(1); }
	run();
	chokidar.watch(SRC, { ignoreInitial: true }).on('all', (e, p) => {
		if (p.endsWith('.json')) { run(); }
	});
} else {
	run();
}
