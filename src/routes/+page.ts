import { redirect } from '@sveltejs/kit';

// 看板只保留酒店，入口统一进入酒店页。
export function load() {
	throw redirect(307, '/hotel');
}
