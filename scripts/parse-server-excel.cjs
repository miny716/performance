/**
 * 解析服务端提供的接口耗时 Excel → JSON
 *
 * 用法：
 *   单文件：node scripts/parse-server-excel.cjs <excel路径> <输出json路径>
 *             [--sheet <名称>] [--app <SGM应用>] [--path <接口路径>]
 *   多 sheet：node scripts/parse-server-excel.cjs <excel路径> --out-dir <目录>
 *             [--app <SGM应用>] [--sheet <名称>]
 *             （--all-sheets 为兼容写法，等价于只给 --out-dir）
 *
 * 时间支持两种格式（均按 UTC+8 墙钟理解）：
 *   - 字符串 "2026-10-12 00:00:00"
 *   - Excel 日期序列号（46307 = 2026-10-12 00:00）
 * 表头按列名匹配（忽略单位括号，先精确再包含），支持前置标题/说明行；支持 5 列或 6 列：
 *   时间 | tp99 | tp999 | avg | max | 调用次数
 * 每分钟一行；只有时间、没有 tp99 的分钟视为该分钟无数据，跳过不补点；完全相同的重复行去掉。
 *
 * sheet 表头之前若有代理路径（如 ..._/mall-hotel-web/hotel/search），
 * 会提取为 meta.path（去掉代理域名与应用前缀，得到 hotel/search）。
 *
 * --out-dir 时，同一接口若已有其它日期范围的 JSON，会删掉旧文件，
 * 并把 src/ 里引用旧文件名的 import 改成新文件名。日期范围没变则直接覆盖。
 *
 * 产出：
 * {
 *   meta: { source, sheet, app, path, sourcePath, caliber, fields, range, note,
 *           duplicateRowsDropped, dataIntegrity },
 *   data: [{ time(秒), timeStr, tp99, tp999, avg, max, total }]
 * }
 */
const XLSX = require('xlsx');
const fs = require('fs');
const path = require('path');

const APP_BY_BUSINESS = {
	hotel: 'BTripHotel'
};

// 酒店工作簿的接口路径 → 输出文件名（保留既有命名，避免页面 import 大面积改名）
const NAME_BY_PATH = {
	'hotel/search': 'hotelSearch',
	'hotel/detail': 'hotelDetail',
	'hotel/hotelRatePlans': 'hotelRatePlans',
	'mallHotelOrderWeb/validateOrder': 'validateOrder',
	'mallHotelOrderWeb/calculateAmount': 'calculateAmount',
	'mallHotelOrderWeb/checkOrderInfo': 'checkOrderInfo',
	'hotel/filter/list': 'hotelFilterList',
	'hotel/bim/locationCategory': 'hotelLocationCategory',
	'hotel/images': 'hotelImages',
	'mallHotelOrderWeb/getVpUserIds': 'getVpUserIds',
	'mallHotelOrderWeb/getPayTypeList': 'getPayTypeList'
};

function inferApp(outPath) {
	if (!outPath) return null;
	for (const [biz, app] of Object.entries(APP_BY_BUSINESS)) {
		if (outPath.includes(`/data/${biz}/`) || outPath.includes(`\\data\\${biz}\\`)) return app;
	}
	return null;
}

function toCamel(parts) {
	return parts
		.map((p, i) => {
			const clean = p.replace(/[^a-zA-Z0-9]+/g, ' ').trim();
			if (!clean) return '';
			const words = clean.split(/\s+/);
			return words
				.map((w, j) =>
					i === 0 && j === 0 ? w[0].toLowerCase() + w.slice(1) : w[0].toUpperCase() + w.slice(1)
				)
				.join('');
		})
		.join('');
}

/**
 * 输出文件名（不含 -tp99-minute-起止.json 后缀）：
 * 1. 酒店工作簿按接口路径查固定映射
 * 2. sheet 名本身就是合法接口标识时直接用
 * 3. 兜底取接口路径末段转小驼峰
 */
function baseNameFor(sheetName, shortPath) {
	if (shortPath && NAME_BY_PATH[shortPath]) return NAME_BY_PATH[shortPath];
	if (/^[A-Za-z][A-Za-z0-9_.-]*$/.test(String(sheetName || ''))) return sheetName;
	const parts = String(shortPath || '')
		.split('/')
		.filter(Boolean);
	return toCamel([parts[parts.length - 1] || 'interface']);
}

const pad = (n) => String(n).padStart(2, '0');

function excelSerialToTime(serial) {
	const d = XLSX.SSF.parse_date_code(serial);
	if (!d) return null;
	// 墙钟按 UTC+8 理解 → UTC 秒，与 SGM 分钟桶 time(ms)/1000 对齐
	return {
		sec: Math.floor(Date.UTC(d.y, d.m - 1, d.d, d.H - 8, d.M, Math.round(d.S)) / 1000),
		str: `${d.y}-${pad(d.m)}-${pad(d.d)} ${pad(d.H)}:${pad(d.M)}:${pad(Math.floor(d.S))}`
	};
}

function timeStringToTime(value) {
	const m = /^(\d{4})[-/](\d{2})[-/](\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(
		String(value).trim()
	);
	if (!m) return null;
	return {
		sec: Math.floor(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4] - 8, +m[5], +(m[6] || 0)) / 1000),
		str: `${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}:${m[6] || '00'}`
	};
}

function parseTime(value) {
	if (value == null || value === '') return null;
	return typeof value === 'number' && Number.isFinite(value)
		? excelSerialToTime(value)
		: timeStringToTime(value);
}

function num(v) {
	return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function ymd(timeStr) {
	return timeStr.slice(0, 10).replace(/-/g, '');
}

const normalize = (h) =>
	String(h ?? '')
		.replace(/\(.*?\)/g, '')
		.replace(/（.*?）/g, '')
		.replace(/\s+/g, '')
		.toLowerCase();

// 先精确匹配再包含匹配，保证 tp99 不会命中 tp999 列
function findCol(header, names) {
	for (const n of names) {
		const i = header.findIndex((h) => normalize(h) === normalize(n));
		if (i >= 0) return i;
	}
	for (const n of names) {
		const i = header.findIndex((h) => normalize(h).includes(normalize(n)));
		if (i >= 0) return i;
	}
	return -1;
}

// 表头可能不在第 0 行（酒店工作簿前面有标题/说明行）
function findHeaderRow(rows) {
	for (let r = 0; r < Math.min(rows.length, 10); r++) {
		const cells = (rows[r] || []).map(normalize);
		const hasTime = cells.some((c) => c === '时间' || c.includes('时间'));
		if (hasTime && cells.some((c) => c.includes('tp99'))) return r;
	}
	return -1;
}

function extractSourcePath(rows, headerRow) {
	for (let r = 0; r < headerRow; r++) {
		for (const cell of rows[r] || []) {
			const m = /_(\/.*)$/.exec(String(cell || ''));
			if (m) return m[1];
		}
	}
	return null;
}

function shortPathOf(sourcePath) {
	if (!sourcePath) return null;
	const parts = sourcePath.split('/').filter(Boolean);
	if (parts.length < 2) return parts.join('/');
	// 首段是代理应用前缀（如 mall-hotel-web），接口路径从第二段开始
	return parts.slice(1).join('/');
}

function parseSheet(wb, sheetName, opts = {}) {
	const ws = wb.Sheets[sheetName];
	if (!ws) throw new Error(`找不到 sheet: ${sheetName}`);
	const rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null });
	if (!rows.length) throw new Error(`sheet 为空: ${sheetName}`);

	const headerRow = findHeaderRow(rows);
	if (headerRow < 0) throw new Error(`sheet ${sheetName} 找不到表头（时间 + tp99）`);
	const header = (rows[headerRow] || []).map((h) => String(h ?? '').trim());
	const idx = {
		time: findCol(header, ['时间']),
		tp99: findCol(header, ['tp99']),
		tp999: findCol(header, ['tp999']),
		avg: findCol(header, ['avg', '平均']),
		max: findCol(header, ['max', '最大']),
		total: findCol(header, ['调用次数', '次数'])
	};
	if (idx.time < 0 || idx.tp99 < 0) throw new Error(`表头无法识别: ${JSON.stringify(header)}`);

	const sourcePath = extractSourcePath(rows, headerRow);
	const shortPath = opts.path || shortPathOf(sourcePath) || sheetName;

	const data = [];
	let skippedNoTime = 0;
	let skippedNoMetric = 0;
	for (let r = headerRow + 1; r < rows.length; r++) {
		const row = rows[r];
		if (!row) {
			skippedNoTime++;
			continue;
		}
		const time = parseTime(row[idx.time]);
		if (!time) {
			skippedNoTime++;
			continue;
		}
		// 只有时间、没有 tp99 的分钟视为该分钟无数据，跳过不补点
		const tp99 = num(row[idx.tp99]);
		if (tp99 == null) {
			skippedNoMetric++;
			continue;
		}
		data.push({
			time: time.sec, // 秒级 UTC 时间戳，与 SGM 桶 time(ms)/1000 对齐
			timeStr: time.str,
			tp99,
			tp999: idx.tp999 >= 0 ? num(row[idx.tp999]) : null,
			avg: idx.avg >= 0 ? num(row[idx.avg]) : null,
			max: idx.max >= 0 ? num(row[idx.max]) : null,
			total: idx.total >= 0 ? num(row[idx.total]) : null
		});
	}
	data.sort((a, b) => a.time - b.time);

	// 导出时可能有完全相同的重复行，去掉；时间相同但指标不同的保留
	let duplicateRowsDropped = 0;
	const deduped = [];
	for (const row of data) {
		const prev = deduped[deduped.length - 1];
		if (
			prev &&
			prev.time === row.time &&
			prev.tp99 === row.tp99 &&
			prev.tp999 === row.tp999 &&
			prev.avg === row.avg &&
			prev.max === row.max &&
			prev.total === row.total
		) {
			duplicateRowsDropped++;
			continue;
		}
		deduped.push(row);
	}
	if (!deduped.length) throw new Error(`sheet ${sheetName} 没有有效数据行（时间为空或 tp99 缺失）`);

	const first = deduped[0];
	const last = deduped[deduped.length - 1];
	const fields = ['time', 'timeStr', 'tp99', 'tp999', 'avg', 'max'];
	if (idx.total >= 0) fields.push('total');
	const payload = {
		meta: {
			source: path.basename(opts.excelPath),
			sheet: sheetName,
			app: opts.app || 'unknown',
			path: shortPath,
			sourcePath: sourcePath || null,
			caliber:
				'服务端统计口径（Excel 提供），分钟级 tp99/tp999/avg/max' +
				(idx.total >= 0 ? '/调用次数' : '') +
				'，未补点未聚合',
			fields,
			range: `${first.timeStr} ~ ${last.timeStr}`,
			duplicateRowsDropped,
			note: '原始点位，每个有数据的分钟一个点；只有时间、没有指标值的分钟视为该分钟无数据，已跳过未补点。time 为 UTC 秒时间戳（UTC+8 墙钟减 8 小时），与 SGM 分钟桶对齐。',
			dataIntegrity: {
				totalRows: rows.length - headerRow - 1,
				points: deduped.length,
				skippedNoTime,
				skippedNoMetric,
				duplicateRowsDropped,
				headerRow
			}
		},
		data: deduped
	};
	return { payload, header };
}

function escapeRegExp(s) {
	return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// 同一接口换了日期范围时，去掉旧 JSON，并改掉源码里的 import。
function replaceStale(outDir, baseName, outPath) {
	const keep = path.basename(outPath);
	const re = new RegExp(`^${escapeRegExp(baseName)}-tp99-minute-\\d{8}-\\d{8}\\.json$`);
	const dir = path.resolve(outDir);
	let names = [];
	try {
		names = fs.readdirSync(dir);
	} catch {
		return;
	}
	const stale = names.filter((name) => name !== keep && re.test(name));
	if (!stale.length) return;
	const srcRoot = path.resolve('src');
	const files = [];
	const walk = (d) => {
		for (const ent of fs.readdirSync(d, { withFileTypes: true })) {
			const p = path.join(d, ent.name);
			if (ent.isDirectory()) walk(p);
			else if (/\.(svelte|ts|js|md)$/.test(ent.name)) files.push(p);
		}
	};
	if (fs.existsSync(srcRoot)) walk(srcRoot);
	for (const name of stale) {
		for (const file of files) {
			const text = fs.readFileSync(file, 'utf8');
			if (!text.includes(name)) continue;
			fs.writeFileSync(file, text.split(name).join(keep));
			console.log(`  引用更新 ${path.relative(process.cwd(), file)} : ${name} → ${keep}`);
		}
		fs.unlinkSync(path.join(dir, name));
		console.log(`  移除旧文件 ${name}`);
	}
}

function writePayload(outPath, payload, header) {
	fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
	fs.writeFileSync(outPath, JSON.stringify(payload, null, 2));
	const size = fs.statSync(outPath).size;
	const d = payload.meta.dataIntegrity;
	console.log(
		`✓ ${payload.meta.sheet} → ${outPath} (${payload.data.length} 点, ${(size / 1024).toFixed(1)}KB)`
	);
	console.log(`  路径: ${payload.meta.path} | 应用: ${payload.meta.app} | ${payload.meta.range}`);
	console.log(
		`  跳过: 时间无效 ${d.skippedNoTime} 行, 无指标 ${d.skippedNoMetric} 行, 完全重复 ${d.duplicateRowsDropped} 行`
	);
	console.log(`  表头: ${JSON.stringify(header)}`);
}

function parseWorkbook(excelPath, options) {
	const wb = XLSX.readFile(excelPath);
	const sheetNames = options.sheet
		? [options.sheet]
		: options.outDir
			? wb.SheetNames
			: [wb.SheetNames[0]];
	const app = options.app || inferApp(options.outDir || options.out) || 'unknown';
	if (sheetNames.length > 1) {
		console.log(`工作簿 ${path.basename(excelPath)}，共 ${wb.SheetNames.length} 个 sheet`);
	}
	for (const sheet of sheetNames) {
		// 多 sheet 模式下 --path 不统一覆盖，交给表头上方的代理路径 / sheet 名推断
		const sheetPath = sheetNames.length > 1 ? '' : options.path;
		const { payload, header } = parseSheet(wb, sheet, {
			excelPath,
			app,
			path: sheetPath
		});
		if (!options.outDir) {
			writePayload(options.out, payload, header);
			continue;
		}
		const baseName = options.name || baseNameFor(sheet, payload.meta.path);
		const range = `${ymd(payload.data[0].timeStr)}-${ymd(payload.data[payload.data.length - 1].timeStr)}`;
		const outPath = path.join(options.outDir, `${baseName}-tp99-minute-${range}.json`);
		writePayload(outPath, payload, header);
		replaceStale(options.outDir, baseName, outPath);
	}
}

function parseArgs(argv) {
	const positional = [];
	const opts = { app: '', path: '', sheet: '', outDir: '', name: '' };
	for (let i = 0; i < argv.length; i++) {
		const a = argv[i];
		if (a === '--out-dir') opts.outDir = argv[++i];
		else if (a === '--app') opts.app = argv[++i];
		else if (a === '--path') opts.path = argv[++i];
		else if (a === '--sheet') opts.sheet = argv[++i];
		else if (a === '--name') opts.name = argv[++i];
		else if (a === '--all-sheets') opts.allSheets = true; // 兼容旧写法，等价于只给 --out-dir
		else if (a.startsWith('--')) {
			console.error(`未知参数: ${a}`);
			process.exit(1);
		} else positional.push(a);
	}
	opts.excel = positional[0];
	opts.out = positional[1];
	// --all-sheets 时忽略 --sheet，按整本工作簿处理
	if (opts.allSheets) opts.sheet = '';
	// 单文件模式沿用公线 jwt 的默认接口路径
	if (!opts.path && !opts.outDir) opts.path = 'csc/jwt';
	return opts;
}

const opts = parseArgs(process.argv.slice(2));
if (!opts.excel || (!opts.out && !opts.outDir)) {
	console.error(
		'用法:\n' +
			'  node parse-server-excel.cjs <excel> <out.json> [--sheet <名称>] [--app <SGM应用>] [--path <接口路径>]\n' +
			'  node parse-server-excel.cjs <excel> --out-dir <目录> [--app <SGM应用>] [--sheet <名称>]'
	);
	process.exit(1);
}
parseWorkbook(opts.excel, opts);