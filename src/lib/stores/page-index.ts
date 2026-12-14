import { writable } from 'svelte/store';

// 页面接口快速索引项。id 对应页面内 DOM 元素 id，点击索引轴滚动到该元素。
export interface IndexItem {
	/** 目标 DOM 元素 id（scrollIntoView 定位用） */
	id: string;
	/** 索引轴显示的标签 */
	label: string;
	/** 可选 emoji/图标 */
	icon?: string;
}

// 当前页面的索引项列表。路由页通过 PageIndex 组件写入，IndexRail 读取渲染。
// 空列表 → 索引轴隐藏，内容区全宽居中。
export const pageIndex = writable<IndexItem[]>([]);
