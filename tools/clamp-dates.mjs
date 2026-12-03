/**
 * 内容排期日期钳制工具
 * ------------------------------------------------------------
 * 批量新增内容时，排期日期容易落到今天之后，导致页面、sitemap
 * 与 RSS 出现未来时间戳。本脚本把 js/data.js 里所有 ISO 日期字段
 * 统一前移，使最新一条恰好落在今天，保持原有先后顺序与每天的
 * 条目数，不会产生同一天堆叠多条的情况。
 *
 * 用法：
 *   node tools/clamp-dates.mjs                          # 预览，不写入
 *   node tools/clamp-dates.mjs --write                  # 写入
 *   node tools/clamp-dates.mjs --today=2026-12-03 --write
 *
 * 幂等：最新日期不晚于今天时不改动文件。
 * 写入后必须重跑 node tools/build.mjs，让全站产物同步。
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, 'js', 'data.js');
const opt = (k) => {
  const a = process.argv.find((x) => x.startsWith(`--${k}=`));
  return a ? a.slice(a.indexOf('=') + 1) : undefined;
};
const write = process.argv.includes('--write');
const TODAY =
  opt('today') ||
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(new Date());

if (!/^\d{4}-\d{2}-\d{2}$/.test(TODAY)) {
  console.error('今天日期格式不正确：' + TODAY);
  process.exit(1);
}

const src = fs.readFileSync(FILE, 'utf8');
const DATE_FIELD = /(\bdate:\s*")(\d{4}-\d{2}-\d{2})(")/g;
const fields = [...src.matchAll(DATE_FIELD)];
if (!fields.length) {
  console.error('js/data.js 里没有找到 ISO 日期字段');
  process.exit(1);
}

const dates = fields.map((m) => m[2]).sort();
const newest = dates[dates.length - 1];
const oldest = dates[0];
const future = dates.filter((d) => d > TODAY).length;
const delta = Math.round(
  (Date.parse(`${newest}T00:00:00Z`) - Date.parse(`${TODAY}T00:00:00Z`)) / 86400000
);

function shift(iso) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - delta);
  return d.toISOString().slice(0, 10);
}

console.log(`日期字段 ${fields.length} 个，区间 ${oldest} ~ ${newest}，其中未来日期 ${future} 个`);
console.log(`今天 ${TODAY}，需整体前移 ${delta} 天 → 新区间 ${shift(oldest)} ~ ${shift(newest)}`);

if (delta <= 0) {
  console.log('最新日期不晚于今天，无需调整。');
  process.exit(0);
}
if (!write) {
  console.log('（预览模式，加 --write 才会写入）');
  process.exit(0);
}

const next = src.replace(DATE_FIELD, (_, pre, iso, post) => `${pre}${shift(iso)}${post}`);

// 校验 1：除日期字面量外，正文与其它字段一字未动
const blank = (s) => s.replace(DATE_FIELD, (_, pre, iso, post) => `${pre}@@@${post}`);
if (blank(src) !== blank(next)) {
  console.error('校验失败：日期以外的正文被改动，未保存。');
  process.exit(1);
}

// 校验 2：JS 仍可解析，且各集合条目数不变
const load = (t) =>
  vm.runInNewContext(t + ';({articles, snippets, biographies, research, books, resources, downloads})');
const before = load(src);
const after = load(next);
for (const k of Object.keys(before)) {
  if (!after[k] || before[k].length !== after[k].length) {
    console.error(`校验失败：${k} 条目数变化，未保存。`);
    process.exit(1);
  }
}

// 校验 3：改后无未来日期，且最新日期恰为今天
const newDates = [...next.matchAll(DATE_FIELD)].map((m) => m[2]).sort();
if (newDates.some((d) => d > TODAY) || newDates[newDates.length - 1] !== TODAY) {
  console.error('校验失败：仍存在未来日期，未保存。');
  process.exit(1);
}

fs.writeFileSync(FILE, next, 'utf8');
console.log(`已写入：${fields.length} 个日期全部前移 ${delta} 天，最新日期 ${TODAY}`);
console.log('下一步：node tools/build.mjs');
