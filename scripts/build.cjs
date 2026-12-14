/**
 * 生产构建包装脚本。
 *
 * 为什么需要它：酒店看板包含大量分钟级 JSON，Rollup 在 Node 默认堆上限下可能 OOM。
 * 这里显式抬高堆上限后再跑「清理 static/data → vite build」，避免 `npm run build` 随机失败。
 *
 * 用法：node scripts/build.cjs（package.json 的 build 脚本已指向它）
 */
const path = require('path');
const { spawnSync } = require('child_process');

const ENV = {
	...process.env,
	NODE_OPTIONS: `${process.env.NODE_OPTIONS || ''} --max-old-space-size=8192`.trim()
};

function run(args) {
	const r = spawnSync(process.execPath, args, { stdio: 'inherit', env: ENV });
	if (r.error) throw r.error;
	if (r.status !== 0) process.exit(r.status ?? 1);
}

run([path.join(__dirname, 'sync-data.cjs'), '--clean']);
run([path.join(__dirname, '..', 'node_modules', 'vite', 'bin', 'vite.js'), 'build']);
