#!/usr/bin/env bash
# 批量抓酒店五页的 LCP 元素（预发环境，需登录态）。
# 内部调用 scripts/capture-lcp-element.cjs，逐页落 JSON + PNG，最后汇总 landedOnLogin。
#
# 用法：
#   ./scripts/capture_lcp.sh --cookie-file /tmp/trip-pre-cookie.txt --detail-id 123456
#   ./scripts/capture_lcp.sh --cookie-file /tmp/trip-pre-cookie.txt --detail-id 123456 --only home,jump
#   ./scripts/capture_lcp.sh --cookie-file /tmp/trip-pre-cookie.txt --detail-id 123456 --enterprise-name '京东商旅'
#
# Cookie 从 DevTools 复制（Request Headers 里的 Cookie 整串），存仓外文件，跑完删掉。
# 预发多企业账号会被重定向到 /whotel/enterprise-select，脚本默认先选「京东商旅」再进入，
# 选择器与流程取自 wmhotel/e2e/pages/HotelHomePage.ts。

set -euo pipefail

ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
COOKIE_FILE=/tmp/trip-pre-cookie.txt
DATE=$(date +%Y%m%d)
OUT_DIR="$ROOT/src/data/hotel/perf"
WAIT=12000
DETAIL_ID=
ORDER_PATH=/whotel/order
BASE=https://trip-pre.jd.com
ONLY=home,jump,list,detail,order
ENTERPRISE_NAME='京东商旅'
NO_ENTERPRISE=0

while [ $# -gt 0 ]; do
	case "$1" in
		--cookie-file) COOKIE_FILE=$2; shift 2 ;;
		--date) DATE=$2; shift 2 ;;
		--out-dir) OUT_DIR=$2; shift 2 ;;
		--wait) WAIT=$2; shift 2 ;;
		--detail-id) DETAIL_ID=$2; shift 2 ;;
		--order-path) ORDER_PATH=$2; shift 2 ;;
		--base) BASE=$2; shift 2 ;;
		--only) ONLY=$2; shift 2 ;;
		--enterprise-name) ENTERPRISE_NAME=$2; shift 2 ;;
		--no-enterprise) NO_ENTERPRISE=1; shift ;;
		-h|--help) sed -n '2,10p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
		*) echo "未知参数：$1（--help 看用法）" >&2; exit 2 ;;
	esac
done

if [ ! -f "$COOKIE_FILE" ]; then
	echo "找不到 Cookie 文件：$COOKIE_FILE" >&2
	echo "从 DevTools 复制 Cookie 请求头存进去：printf '%s' '<Cookie>' > $COOKIE_FILE" >&2
	exit 1
fi
[ -s "$COOKIE_FILE" ] || { echo "Cookie 文件是空的：$COOKIE_FILE" >&2; exit 1; }

# node 不在 PATH 时用 Qoder 自带内核跑（ELECTRON_RUN_AS_NODE）。
run_node() {
	if command -v node >/dev/null 2>&1; then
		node "$@"
	elif [ -x /Applications/Qoder.app/Contents/MacOS/Qoder ]; then
		ELECTRON_RUN_AS_NODE=1 /Applications/Qoder.app/Contents/MacOS/Qoder "$@"
	else
		echo "找不到 node，也没找到 Qoder 内核" >&2
		exit 1
	fi
}

page_path() {
	case "$1" in
		home) echo /whotel ;;
		jump) echo /whotel/jump ;;
		list) echo /whotel/list ;;
		detail)
			if [ -z "$DETAIL_ID" ]; then
				echo ""
			else
				echo "/whotel/detail/$DETAIL_ID"
			fi
			;;
		order) echo "$ORDER_PATH" ;;
	esac
}

mkdir -p "$OUT_DIR"
FAILED=0
DONE=()

for page in ${ONLY//,/ }; do
	path=$(page_path "$page")
	if [ -z "$path" ]; then
		echo "跳过 $page：需要 --detail-id <真实酒店id>"
		continue
	fi
	out="$OUT_DIR/lcp-element-$page-$DATE.json"
	echo
	echo "=== $page  $BASE$path"
	enterprise_args=(--enterprise-name "$ENTERPRISE_NAME")
	[ "$NO_ENTERPRISE" = 1 ] && enterprise_args=(--no-enterprise)
	if ! run_node "$ROOT/scripts/capture-lcp-element.cjs" \
		--url "$BASE$path" \
		--out "$out" \
		--cookie-file "$COOKIE_FILE" \
		--wait "$WAIT" \
		"${enterprise_args[@]}"; then
		echo "  ✗ 抓取失败：$page" >&2
		FAILED=$((FAILED + 1))
		continue
	fi
	if grep -q '"usable": true' "$out"; then
		DONE+=("$page")
	elif grep -q '"landedOnEnterpriseSelect": true' "$out"; then
		echo "  ✗ 落在企业选择页：--enterprise-name 与页面企业名不一致？当前「$ENTERPRISE_NAME」" >&2
		FAILED=$((FAILED + 1))
	else
		echo "  ✗ 落在登录页（landedOnLogin=true），Cookie 可能过期或域名不匹配：$page" >&2
		FAILED=$((FAILED + 1))
	fi
done

echo
echo "=== 汇总（$DATE）"
if command -v python3 >/dev/null 2>&1; then
	PYTHONUTF8=1 python3 - "$OUT_DIR" "$DATE" <<'PY'
import json, sys
from pathlib import Path

out_dir, date = Path(sys.argv[1]), sys.argv[2]
rows = []
for page in ("home", "jump", "list", "detail", "order"):
    f = out_dir / f"lcp-element-{page}-{date}.json"
    if not f.exists():
        rows.append((page, "-", "无文件", "-"))
        continue
    d = json.loads(f.read_text(encoding="utf-8"))
    meta = d.get("meta", {})
    cands = d.get("lcpCandidates") or []
    last = cands[-1] if cands else None
    login = "有效" if meta.get("usable") else ("登录页(无效)" if meta.get("landedOnLogin") else "企业选择页(无效)")
    where = last["element"]["selector"] if last and last.get("element") else "-"
    t = f'{last["startTime"]}ms' if last else "-"
    rows.append((page, login, t, where))
    if last and last.get("element", {}).get("src"):
        rows[-1] = rows[-1] + (last["element"]["src"],)

w = [max(len(str(r[i])) for r in rows + [("page", "状态", "LCP", "元素")]) for i in range(4)]
print(f'{"page".ljust(w[0])}  {"状态".ljust(w[1])}  {"LCP".ljust(w[2])}  {"元素"}')
for r in rows:
    print(f'{r[0].ljust(w[0])}  {r[1].ljust(w[1])}  {r[2].ljust(w[2])}  {r[3]}')
PY
fi

echo
if [ "$FAILED" -gt 0 ]; then
	echo "失败 $FAILED 页；有效的：${DONE[*]:-无}" >&2
	exit 1
fi
echo "全部有效：${DONE[*]}"
echo "提醒：结果里含真实业务数据，Cookie 文件用完执行 rm $COOKIE_FILE"
