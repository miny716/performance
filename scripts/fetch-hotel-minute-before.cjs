#!/usr/bin/env node
/**
 * 酒店四段链路：2026-10-12 00:00–10-19 00:00（不含）真分钟桶。
 * 按 2 小时分块 duration=60，逐块 fetch + verify，合并去重后只留原始桶。
 * P95 / P99 不在这里算。可断点续跑：分块已通过分钟校验且验证 PASS 的不再重查。
 */
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const FETCH = path.join(ROOT, '.claude/skills/sgm-fetch/scripts/sgm-fetch.cjs');
const OUT_DIR = path.join(ROOT, 'src/data/hotel/perf/minute-20261012-20261018');
const CHUNK_DIR = path.join(OUT_DIR, 'chunks');
const APP = 'BTripHotel';

/** 与日桶窗口一致：2026-10-12 00:00 CST */
const START = 1791734400;
/** 2026-10-19 00:00 CST，不含 */
const END = 1792339200;
const CHUNK = 2 * 3600;

const PAGES = [
	{ key: 'home', extra: ['--url', 'https://trip.jd.com/whotel'] },
	{ key: 'jump', extra: ['--url', 'https://trip.jd.com/whotel/jump'] },
	{ key: 'list', extra: ['--url', 'https://trip.jd.com/whotel/list'] },
	{ key: 'detail', extra: ['--set', 'url_like=whotel/detail'] },
	{ key: 'order', extra: ['--url', 'https://trip.jd.com/whotel/order'] }
];

const APIS = [
	'csc/basics/user/getCurrentUser',
	'csc/basics/company/findCompanyById',
	'csc/companyConfig/getApplyConfig',
	'csc/basics/applicationForm/findByTravelTypeAndUserId',
	'csc/companyConfig/getWhiteUserIdList',
	'csc/standard/secretaryRule/findUserInfoByNew',
	'csc/basics/rank/findRankApprove',
	'csc/basics/company/new/canPay',
	'csc/criteria/hotel/listByCityCodeWithSceneCascading',
	'csc/criteria/hotel/listByCityCodeWithScene',
	'csc/basics/channelConfig/getByChannelId',
	'hotel/basics/platformAccountApply/status',
	'csc/companyConfig/getHotelSexControlConfig',
	'csc/basics/user/findByIdsIsRank'
];

function run(args) {
	return new Promise((resolve) => {
		const child = spawn(process.execPath, [FETCH, ...args], { cwd: ROOT });
		let out = '';
		let settled = false;
		const finish = (code) => {
			if (settled) return;
			settled = true;
			clearTimeout(timer);
			resolve({ code, out });
		};
		const timer = setTimeout(() => {
			out += '\nTIMEOUT';
			child.kill('SIGKILL');
			finish(1);
		}, 90000);
		child.stdout.on('data', (b) => {
			out += b.toString();
		});
		child.stderr.on('data', (b) => {
			out += b.toString();
		});
		child.on('close', (code) => finish(code ?? 1));
	});
}

function chunks() {
	const list = [];
	for (let s = START; s < END; s += CHUNK) {
		list.push({ start: s, end: Math.min(s + CHUNK, END) });
	}
	return list;
}

function series() {
	const list = [];
	for (const p of PAGES) {
		list.push({
			kind: 'page',
			key: p.key,
			api: 'page_metric',
			extra: p.extra,
			file: `page-${p.key}.json`
		});
	}
	for (const apiPath of APIS) {
		const name = apiPath.split('/').pop();
		list.push({
			kind: 'api',
			key: name,
			api: 'api_metric',
			extra: ['--path', apiPath],
			path: apiPath,
			file: `api-${name}.json`
		});
	}
	return list;
}

function readJson(file) {
	return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function assertMinute(file, start, end) {
	const parsed = readJson(file);
	const data = Array.isArray(parsed.data) ? parsed.data : [];
	const startMs = start * 1000;
	const endMs = end * 1000;
	const inside = data.filter((b) => b.time >= startMs && b.time < endMs);
	if (!inside.length) return inside;
	const times = [...new Set(inside.map((b) => b.time))].sort((a, b) => a - b);
	const gaps = [];
	for (let i = 1; i < times.length; i++) gaps.push(times[i] - times[i - 1]);
	gaps.sort((a, b) => a - b);
	const median = gaps.length ? gaps[Math.floor(gaps.length / 2)] : 0;
	if (times.length <= 20 && median >= 5 * 60 * 1000) {
		throw new Error(`${path.basename(file)} 不像真分钟桶：${times.length} 点，间隔中位数 ${median / 1000}s`);
	}
	return inside;
}

function alreadyPassed(file, start, end) {
	if (!fs.existsSync(file)) return false;
	try {
		const parsed = readJson(file);
		if (parsed.meta?.minuteVerify !== 'PASS') return false;
		assertMinute(file, start, end);
		return true;
	} catch {
		return false;
	}
}

async function fetchChunk(job) {
	const out = path.join(CHUNK_DIR, `${job.id}.json`);
	const args = [
		'fetch',
		'--api',
		job.api,
		'--app',
		APP,
		'--duration',
		'60',
		'--set',
		`start_second=${job.start}`,
		'--set',
		`end_second=${job.end}`,
		...job.extra,
		'--out',
		out
	];
	const r = await run(args);
	if (r.code !== 0) {
		throw new Error(`fetch ${job.id} failed\n${r.out.slice(-400)}`);
	}
	return out;
}

async function verify(file) {
	const r = await run(['verify', '--file', file]);
	if (r.code !== 0 || !r.out.includes('验证 PASS')) {
		throw new Error(`verify ${path.basename(file)} failed\n${r.out.slice(-500)}`);
	}
	const parsed = readJson(file);
	parsed.meta = parsed.meta || {};
	parsed.meta.minuteVerify = 'PASS';
	fs.writeFileSync(file, JSON.stringify(parsed));
}

async function pool(jobs, limit, worker) {
	let i = 0;
	let done = 0;
	const fails = [];
	async function loop() {
		while (i < jobs.length) {
			const job = jobs[i++];
			try {
				await worker(job);
			} catch (e) {
				fails.push(e.message);
				console.error(e.message);
			} finally {
				done += 1;
				if (done % 20 === 0 || done === jobs.length) console.log(`progress ${done}/${jobs.length}`);
			}
		}
	}
	await Promise.all(Array.from({ length: limit }, loop));
	return fails;
}

async function main() {
	fs.mkdirSync(CHUNK_DIR, { recursive: true });
	const jobs = [];
	for (const s of series()) {
		for (const c of chunks()) {
			jobs.push({
				...s,
				...c,
				id: `${s.kind}-${s.key}-${c.start}`
			});
		}
	}
	console.log(`jobs ${jobs.length}`);
	const fails = await pool(jobs, 4, async (job) => {
		const file = path.join(CHUNK_DIR, `${job.id}.json`);
		if (alreadyPassed(file, job.start, job.end)) {
			console.log(`· ${job.id}`);
			return;
		}
		let last;
		for (let attempt = 1; attempt <= 3; attempt++) {
			try {
				await fetchChunk(job);
				assertMinute(file, job.start, job.end);
				await verify(file);
				console.log(`✓ ${job.id}`);
				return;
			} catch (e) {
				last = e;
				console.error(`retry ${job.id} #${attempt}: ${e.message.split('\n')[0]}`);
				await new Promise((r) => setTimeout(r, 2000 * attempt));
			}
		}
		throw last;
	});
	if (fails.length) {
		console.error(`\n${fails.length} 个分块失败，不合并`);
		process.exit(1);
	}

	for (const s of series()) {
		const buckets = [];
		const chunkMeta = [];
		for (const c of chunks()) {
			const file = path.join(CHUNK_DIR, `${s.kind}-${s.key}-${c.start}.json`);
			const inside = assertMinute(file, c.start, c.end);
			buckets.push(...inside);
			chunkMeta.push({
				start_second: c.start,
				end_second: c.end,
				buckets: inside.length,
				verify: 'PASS'
			});
		}
		buckets.sort((a, b) => a.time - b.time);
		const seen = new Set();
		const data = [];
		for (const b of buckets) {
			if (seen.has(b.time)) continue;
			seen.add(b.time);
			data.push(b);
		}
		const payload = {
			meta: {
				api: s.api === 'page_metric' ? '/api/sgm.console.web/page_metric' : '/api/sgm.console.web/api_metric',
				app: APP,
				kind: s.kind,
				key: s.key,
				path: s.path || null,
				window: '2026-10-12 00:00–2026-10-19 00:00 CST',
				caliber: '真分钟桶。按 2 小时分块 duration=60 查询，窗口内桶合并去重，未计算分位数。',
				chunks: chunkMeta,
				fetchedAt: new Date().toISOString()
			},
			data
		};
		fs.writeFileSync(path.join(OUT_DIR, s.file), JSON.stringify(payload));
		console.log(`merged ${s.file} ${data.length} buckets`);
	}
	fs.rmSync(CHUNK_DIR, { recursive: true, force: true });
	console.log('done');
}

main().catch((e) => {
	console.error(e);
	process.exit(1);
});
