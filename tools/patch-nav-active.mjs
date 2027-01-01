/**
 * 统一补齐主导航的当前页高亮。
 * 用法：node tools/patch-nav-active.mjs（由 tools/build.mjs 在末尾自动调用）
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const TOOLS = [
  'hanzi.html',
  'jinian.html',
  'nianhao.html',
  'chronology.html',
  'duliang.html',
  'romaji.html',
  'shiliao.html',
  'ganzhiri.html',
];

const GAMES = [
  'minesweeper.html',
  'weiqi.html',
  'junqi.html',
  'mahjong.html',
  'gomoku.html',
  'chess.html',
  'chess-korean.html',
  'tang-goguryeo.html',
  'history-quiz.html',
  'korean-history.html',
  'haedong-cheongoek.html',
  'seoul-night.html',
  'yeon-gaesomun.html',
  'ansi-fortress.html',
  'gwandung-merge.html',
  'goguryeo-diplomacy.html',
  'cheonri-wall.html',
  'salsu-battle.html',
  'qingshiju.html',
];

const SINGLE_PAGES = new Set([
  'index.html',
  'articles.html',
  'books.html',
  'research.html',
  'snippets.html',
  'biographies.html',
  'resources.html',
  'downloads.html',
  'tools.html',
  'games.html',
  'about.html',
]);

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function currentTarget(rel) {
  const norm = rel.split(path.sep).join('/');
  const base = path.posix.basename(norm);

  if (norm.startsWith('articles/')) return { main: 'articles.html' };
  if (norm.startsWith('books/')) return { main: 'books.html' };
  if (norm.startsWith('research/')) return { main: 'research.html' };
  if (norm.startsWith('snippets/')) return { main: 'snippets.html' };
  if (norm.startsWith('biographies/')) return { main: 'biographies.html' };
  if (TOOLS.includes(base)) return { main: 'tools.html', sub: base };
  if (GAMES.includes(base)) return { main: 'games.html', sub: base };
  if (SINGLE_PAGES.has(base)) return { main: base };
  return null;
}

function markActive(nav, prefix, target) {
  if (!target) return nav;
  const href = escapeRe(`${prefix}${target}`);
  const re = new RegExp(`<a\\b([^>]*\\bhref="${href}"[^>]*)>([\\s\\S]*?)<\\/a>`);

  return nav.replace(re, (full, attrs, inner) => {
    let next = attrs;
    const hasActive = /\bclass="[^"]*\bactive\b[^"]*"/.test(next);

    if (!hasActive) {
      if (/\bclass="[^"]*"/.test(next)) {
        next = next.replace(/\bclass="([^"]*)"/, (_, cls) => `class="${cls} active"`);
      } else {
        next += ' class="active"';
      }
    }

    if (!/\baria-current=/.test(next)) next += ' aria-current="page"';
    return `<a${next}>${inner}</a>`;
  });
}

const htmlFiles = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === 'node_modules') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.name.endsWith('.html')) htmlFiles.push(full);
  }
}
walk(ROOT);

let changed = 0;
for (const file of htmlFiles) {
  const rel = path.relative(ROOT, file);
  const target = currentTarget(rel);
  if (!target) continue;

  let html = fs.readFileSync(file, 'utf8');
  const navRe = /(<nav\b[^>]*aria-label="主导航"[^>]*>)([\s\S]*?)(<\/nav>)/;
  if (!navRe.test(html)) continue;

  const depth = rel.split(path.sep).length - 1;
  const prefix = depth ? '../'.repeat(depth) : '';

  const after = html.replace(navRe, (_, open, inner, close) => {
    let nav = markActive(inner, prefix, target.main);
    if (target.sub) nav = markActive(nav, prefix, target.sub);
    return open + nav + close;
  });

  if (after !== html) {
    fs.writeFileSync(file, after, 'utf8');
    changed++;
  }
}

console.log(`主导航当前页高亮：更新 ${changed} 个页面`);
