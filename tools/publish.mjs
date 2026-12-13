/**
 * 安全发布：同步 → 体检 → 构建 → 提交 → 推送。
 * 用法：
 *   node tools/publish.mjs "提交说明"                     执行并推送
 *   node tools/publish.mjs "提交说明" --dry-run           只做到构建，不提交不推送
 *   node tools/publish.mjs "提交说明" --add a.html,b.js   额外纳入指定的新文件
 *
 * 规则：只提交已被跟踪文件的改动和 --add 指定的文件；不使用 add -A、force、reset。
 * 任何一步失败都会停下并保留工作区改动，由用户决定下一步。
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LOCK = path.join(ROOT, '.agent-lock');
const GIT_DIR = path.join(ROOT, '.git');

const argv = process.argv.slice(2);
const dryRun = argv.includes('--dry-run');
const addPaths = [];
const messageParts = [];
for (let i = 0; i < argv.length; i += 1) {
  if (argv[i] === '--dry-run') continue;
  if (argv[i] === '--add') {
    const v = argv[i + 1] || '';
    addPaths.push(...v.split(',').map((s) => s.trim()).filter(Boolean));
    i += 1;
    continue;
  }
  messageParts.push(argv[i]);
}
const message = messageParts.join(' ').trim();

const git = (...args) =>
  execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

const step = (label, cmd, args) => {
  console.log(`\n${label}`);
  const r = spawnSync(cmd, args, { cwd: ROOT, stdio: 'inherit' });
  if (r.status !== 0) throw new Error(`${label} 失败（退出码 ${r.status}）`);
};

const releaseLock = () => {
  try { fs.unlinkSync(LOCK); } catch { /* 已不存在 */ }
};

const acquireLock = () => {
  if (fs.existsSync(LOCK)) {
    const ageMin = (Date.now() - fs.statSync(LOCK).mtimeMs) / 60000;
    if (ageMin < 30) {
      throw new Error(`另一个发布流程正在进行（.agent-lock 创建于 ${Math.round(ageMin)} 分钟前）。请等它结束；若确认没有其他流程，删除该文件后重试。`);
    }
    console.log('发现超过 30 分钟的旧锁，已接管。');
  }
  fs.writeFileSync(LOCK, `${process.pid}\n${new Date().toISOString()}\n`, 'utf8');
  process.on('exit', releaseLock);
};

const rebaseInProgress = () =>
  fs.existsSync(path.join(GIT_DIR, 'rebase-merge')) || fs.existsSync(path.join(GIT_DIR, 'rebase-apply'));

const main = () => {
  if (!message) throw new Error('请提供提交说明，例如：node tools/publish.mjs "新增文章：某某"');
  acquireLock();

  const untracked = git('ls-files', '--others', '--exclude-standard')
    .split('\n').filter(Boolean).map((s) => s.replace(/\\/g, '/'));
  const stray = untracked.filter((f) => !addPaths.includes(f));
  if (stray.length) {
    throw new Error(
      `有 ${stray.length} 个未跟踪文件，未纳入提交：\n${stray.join('\n')}\n` +
      '确需纳入请用 --add 路径1,路径2 指定；否则请删除或加入 .gitignore。',
    );
  }

  console.log('① 同步远程');
  try {
    git('pull', '--rebase', '--autostash');
  } catch (err) {
    if (rebaseInProgress()) {
      spawnSync('git', ['rebase', '--abort'], { cwd: ROOT, stdio: 'ignore' });
      throw new Error('远程有新提交且与本地改动冲突，已中止同步。你的改动仍在工作区，请先让用户查看 git log origin/main 与本地差异。');
    }
    throw new Error(`同步失败：\n${err.stderr || err.message}`);
  }

  step('② 数据体检', process.execPath, ['tools/check-data.mjs']);
  step('③ 内容体检', process.execPath, ['tools/audit-content.mjs']);
  step('④ 构建', process.execPath, ['tools/build.mjs']);

  git('add', '-u');
  if (addPaths.length) {
    for (const p of addPaths) {
      if (!fs.existsSync(path.join(ROOT, p))) throw new Error(`--add 指定的文件不存在：${p}`);
    }
    git('add', '--', ...addPaths);
  }

  const staged = git('diff', '--cached', '--name-status');
  if (!staged) {
    console.log('\n没有可提交的改动，线上无需更新。');
    return;
  }
  console.log(`\n将提交以下改动：\n${staged}`);

  if (dryRun) {
    console.log('\n--dry-run：检查与构建已通过，未提交、未推送。');
    return;
  }

  git('commit', '-m', message);
  console.log(`\n⑤ 推送（${git('rev-parse', '--short', 'HEAD')}）`);
  const pushed = spawnSync('git', ['push', 'origin', 'main'], { cwd: ROOT, stdio: 'inherit' });
  if (pushed.status !== 0) {
    throw new Error('推送失败。提交已保留在本地，请勿使用 force；先查看 git status 与 git log origin/main..HEAD，再向用户报告。');
  }
  console.log(`\n完成：${git('rev-parse', '--short', 'HEAD')}  ${message}`);
  console.log('GitHub Pages 约 1 分钟后生效，请核对线上页面。');
};

try {
  main();
} catch (err) {
  console.error(`\n已中止：${err.message}`);
  process.exitCode = 1;
} finally {
  releaseLock();
}
