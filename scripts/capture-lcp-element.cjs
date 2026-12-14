#!/usr/bin/env node
// 抓取页面 LCP 元素：用 PerformanceObserver('largest-contentful-paint') 取全部候选（buffered），
// 记录元素选择器、尺寸、文本、外链资源，并落盘截图。SGM 不提供 LCP 元素，只能现场抓。
//
// 用法：
//   node scripts/capture-lcp-element.cjs --url https://trip-pre.jd.com/whotel --out data/hotel/lcp/home.json
//   node scripts/capture-lcp-element.cjs --url ... --out ... --storage state.json
//   node scripts/capture-lcp-element.cjs --url ... --out ... --cookie 'pt_key=...; pt_pin=...'
//   node scripts/capture-lcp-element.cjs --url ... --out ... --cookie-file cookies.txt
//
// 登录态（三选一）：
//   --storage <playwright storageState JSON>  推荐，含 localStorage
//   --cookie "<Cookie 请求头原文>"             从 DevTools 的 Request Headers 复制，含 httpOnly cookie
//   --cookie-file <文件>                       内容同上
// 没有登录态就抓不到登录后的页面（脚本会提示落在登录页）。Cookie 是凭证，不要提交进仓。
// 企业选择：预发多企业账号会被守卫重定向到 /whotel/enterprise-select，脚本默认先选「京东商旅」再进入
//   --enterprise-name <名称>   改选的企业名（默认 京东商旅）
//   --no-enterprise            跳过企业选择
// 浏览器：默认用系统 Chrome（channel 探测失败时回退 executablePath），不额外下载 Playwright 浏览器。

const fs = require('fs');
const path = require('path');

function loadPlaywright() {
	const candidates = [
		'playwright',
		'@playwright/test',
		path.resolve(process.cwd(), 'node_modules/@playwright/test'),
		path.resolve(process.cwd(), '../wmhotel/node_modules/@playwright/test')
	];
	for (const c of candidates) {
		try {
			return require(c);
		} catch {
			/* try next */
		}
	}
	throw new Error('找不到 playwright / @playwright/test，请先在有 Playwright 的目录下运行');
}

function parseArgs(argv) {
	const args = {};
	for (let i = 2; i < argv.length; i++) {
		const k = argv[i];
		if (k.startsWith('--')) args[k.slice(2)] = argv[i + 1];
	}
	if (!args.url) throw new Error('需要 --url <页面地址>');
	if (!args.out) throw new Error('需要 --out <输出 JSON 路径>（由使用者选择存放位置）');
	if (/[<>]|:id\b/.test(args.url)) {
		throw new Error(`--url 里还有占位符（${args.url}），请替换成真实路径参数后再跑`);
	}
	return args;
}

/** 跳到京东登录域即视为没有登录态，此时记录的元素属于登录页，不能用于业务页归因。 */
function isLoginUrl(href) {
	try {
		const u = new URL(href);
		return /(^|\.)(plogin|passport)\./.test(u.hostname) || /\/login\b/.test(u.pathname);
	} catch {
		return false;
	}
}

/**
 * 预发环境有多企业账号时，路由守卫会把所有酒店页重定向到 /whotel/enterprise-select，
 * 不选企业抓到的只是企业选择页的 LCP。
 * 两种形态都要兼容：带 radio + 「进入企业」按钮的（wmhotel/e2e/pages/HotelHomePage.ts 那套），
 * 以及预发的纯列表「选择企业账号」（点行即进入）。
 */
async function selectEnterprise(page, targetUrl, name, shotPath) {
	// 必须经 /whotel 走守卫重定向，直接打开 /whotel/enterprise-select 会渲染「暂无企业列表」。
	const entry = new URL(targetUrl).origin + '/whotel';
	await page.goto(entry, { waitUntil: 'domcontentloaded', timeout: 90000 }).catch(() => {});
	const radio = page.locator('label.enterprise-select-radio').filter({ hasText: name }).first();
	const row = page.getByText(name, { exact: true }).first();

	let picked = false;
	const radioVisible = await radio
		.waitFor({ state: 'visible', timeout: 15000 })
		.then(() => true)
		.catch(() => false);
	console.log(`  企业选择页 radio=${radioVisible} url=${page.url()}`);
	if (radioVisible) {
		// EUI 把原生 radio 藏起来了，点可见的 content 才会触发组件的选中逻辑。
		await radio.locator('.eui-radio-content').first().click({ force: true });
		picked = true;
	} else {
		const rowVisible = await row
			.waitFor({ state: 'visible', timeout: 15000 })
			.then(() => true)
			.catch(() => false);
		console.log(`  企业选择页 row=${rowVisible} url=${page.url()}`);
		if (!rowVisible) {
			fs.mkdirSync(path.dirname(shotPath), { recursive: true });
			await page.screenshot({ path: shotPath }).catch(() => {});
			console.log(`  企业选择页未匹配到「${name}」，现场截图 ${shotPath}`);
			return false;
		}
		await row.click();
		picked = true;
	}
	if (!picked) return false;

	const enter = page.getByRole('button', { name: '进入企业', exact: true });
	if (await enter.isVisible().catch(() => false)) await enter.click();
	await page.waitForURL((u) => !u.pathname.endsWith('/enterprise-select'), { timeout: 30000 });
	return true;
}

/** 把 `k1=v1; k2=v2` 拆成 Playwright cookie（域名取 URL 的父域，如 .jd.com；IP / 单段主机名原样用）。 */
function parseCookieHeader(header, url) {
	const host = new URL(url).hostname;
	const parts = host.split('.');
	const isIp = /^\d+(\.\d+){3}$/.test(host) || host.includes(':');
	const domain = isIp || parts.length < 3 ? host : '.' + parts.slice(-2).join('.');
	return header
		.split(';')
		.map((s) => s.trim())
		.filter(Boolean)
		.map((pair) => {
			const i = pair.indexOf('=');
			if (i < 0) return null;
			return { name: pair.slice(0, i).trim(), value: pair.slice(i + 1).trim(), domain, path: '/' };
		})
		.filter((c) => c && c.name);
}

const CHROME_PATHS = [
	'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
	'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'
];

async function launch(chromium) {
	for (const executablePath of CHROME_PATHS) {
		if (fs.existsSync(executablePath)) {
			return chromium.launch({ headless: true, executablePath, args: ['--no-sandbox'] });
		}
	}
	// 没装系统浏览器时回退 Playwright 自带内核（需要 npx playwright install chromium）。
	return chromium.launch({ headless: true });
}

(async () => {
	const args = parseArgs(process.argv);
	const { chromium } = loadPlaywright();
	const browser = await launch(chromium);
	const context = await browser.newContext({
		viewport: { width: 390, height: 844 },
		deviceScaleFactor: 3,
		isMobile: true,
		hasTouch: true,
		userAgent:
			'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
		...(args.storage ? { storageState: args.storage } : {})
	});
	if (args.cookie || args['cookie-file']) {
		const header = (
			args.cookie || fs.readFileSync(args['cookie-file'], 'utf8')
		).trim();
		await context.addCookies(parseCookieHeader(header, args.url));
	}

	await context.addInitScript(() => {
		window.__lcp = [];
		const serialize = (el) => {
			if (!el) return null;
			const rect = el.getBoundingClientRect();
			return {
				tag: el.tagName,
				id: el.id || null,
				class: typeof el.className === 'string' ? el.className : null,
				src: el.currentSrc || el.src || null,
				alt: el.getAttribute ? el.getAttribute('alt') : null,
				text: (el.innerText || '').trim().slice(0, 120) || null,
				rect: {
					x: Math.round(rect.x),
					y: Math.round(rect.y),
					w: Math.round(rect.width),
					h: Math.round(rect.height)
				},
				selector: (() => {
					if (!el.tagName) return null;
					let s = el.tagName.toLowerCase();
					if (el.id) s += '#' + el.id;
					const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/).slice(0, 3) : [];
					if (cls.length) s += '.' + cls.join('.');
					return s;
				})(),
				html: el.outerHTML.slice(0, 400)
			};
		};
		try {
			new PerformanceObserver((list) => {
				for (const entry of list.getEntries()) {
					window.__lcp.push({
						startTime: Math.round(entry.startTime),
						size: entry.size,
						url: entry.url || null,
						element: serialize(entry.element)
					});
				}
			}).observe({ type: 'largest-contentful-paint', buffered: true });
		} catch {
			/* 老内核不支持 */
		}
	});

	const page = await context.newPage();
	const started = Date.now();
	if (!args['no-enterprise']) {
		const probeShot = path.resolve(args.out).replace(/\.json$/, '-enterprise.png');
		const picked = await selectEnterprise(
			page,
			args.url,
			args['enterprise-name'] || '京东商旅',
			probeShot
		).catch((e) => {
			console.warn(`  企业选择失败（继续按原样抓）：${e.message.split('\n')[0]}`);
			return false;
		});
		if (picked) console.log('  已选择企业并进入');
	}
	const response = await page
		.goto(args.url, { waitUntil: 'domcontentloaded', timeout: 90000 })
		.catch((e) => ({ error: e.message }));
	await page.waitForTimeout(Number(args.wait || 10000));

	const info = await page.evaluate(() => ({
		href: location.href,
		title: document.title,
		lcp: window.__lcp || [],
		nav: performance.getEntriesByType('navigation').map((n) => ({
			domContentLoaded: Math.round(n.domContentLoadedEventEnd),
			load: Math.round(n.loadEventEnd)
		}))[0] || null
	}));

	const ld = isLoginUrl(info.href);
	const onEnterpriseSelect = /\/enterprise-select/.test(info.href);
	const payload = {
		meta: {
			url: args.url,
			finalUrl: info.href,
			title: info.title,
			status: response && response.status ? response.status() : response,
			viewport: { width: 390, height: 844, dpr: 3 },
			fetchedAt: new Date().toISOString(),
			elapsedMs: Date.now() - started,
			loginState: args.storage ? 'storageState' : args.cookie || args['cookie-file'] ? 'cookie' : 'anonymous',
			landedOnLogin: ld,
			landedOnEnterpriseSelect: onEnterpriseSelect,
			usable: !ld && !onEnterpriseSelect
		},
		nav: info.nav,
		lcpCandidates: info.lcp
	};

	const out = path.resolve(args.out);
	fs.mkdirSync(path.dirname(out), { recursive: true });
	fs.writeFileSync(out, JSON.stringify(payload, null, 2));
	const shot = out.replace(/\.json$/, '.png');
	await page.screenshot({ path: shot, fullPage: false });
	console.log(`→ ${args.url}`);
	console.log(`  status=${payload.meta.status} title=${JSON.stringify(payload.meta.title)}`);
	if (ld) {
		console.log(`  finalUrl=${info.href}`);
		console.log('  ⚠ 落在登录页：下列元素属于登录页，不是业务页 LCP，不可用于归因');
		console.log('    重跑：--storage <storageState.json> 或 --cookie "<DevTools 里的 Cookie 请求头>"');
	}
	if (onEnterpriseSelect) {
		console.log(`  finalUrl=${info.href}`);
		console.log('  ⚠ 落在企业选择页：路由守卫没放行，元素不可用于归因');
		console.log('    重跑：确认 --enterprise-name 与页面上的企业名一致（默认「京东商旅」），或去掉 --no-enterprise');
	}
	console.log(`  LCP 候选 ${info.lcp.length} 条，最大 ${info.lcp.length ? info.lcp[info.lcp.length - 1].startTime + 'ms' : '—'}`);
	if (info.lcp.length) console.log(`  最终元素 ${JSON.stringify(info.lcp[info.lcp.length - 1].element?.selector)}`);
	console.log(`  已写入 ${out}、${shot}`);
	await browser.close();
})().catch((e) => {
	console.error(e);
	process.exit(1);
});
