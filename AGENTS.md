# 循史漫记 · 协作约定

本仓库由多个智能体（豆包、WorkBuddy、Claude 等）轮流维护，彼此**不共享记忆**。
每次接手都从本文件开始，不要凭印象推断结构。

## 接手时先做

1. 读本文件。
2. `git status` 确认工作区是否干净，`git log --oneline -5` 看最近改了什么。
3. 工作区有别人留下的未提交改动时，**不要提交、不要清理**，先向用户确认。

## 站点事实

- 线上地址 <https://historyramble.org>，GitHub Pages 托管，`main` 分支根目录即站点。
- 纯静态、无第三方构建依赖；构建只需要 Node 18+（`node tools/build.mjs`）。
- 域名绑定在 `CNAME`，不要改动或删除。

## 内容怎么改

**唯一的内容入口是 `js/data.js`**（文章、专题、史料、人物、书单都在里面）。

标准流程：

```bash
node tools/check-data.mjs      # 数据体检，有问题会以非零退出码结束
node tools/audit-content.mjs   # 内容体检
node tools/build.mjs           # 生成详情页、列表数据、sitemap、feed、tags
```

以下文件由构建生成，**禁止手动编辑**，下次构建会被覆盖：

- `articles/`、`research/`、`snippets/`、`biographies/` 下的详情页
- `js/data-index.js`、`sitemap.xml`、`feed.xml`、`tags.html`
- 页面里 css/js 的 `?v=` 版本号

列表页（`index.html`、`articles.html` 等）由 `js/main.js` 在浏览器里渲染，一般不需要改。

## 页面与游戏的结构

- **根目录的 `xxx.html` 是「壳页」**：站点导航、面包屑、canonical、OG 标签都在这一层。
- **游戏本体放在 `games/xxx.html`**，由壳页用 `<iframe class="game-frame">` 加载。
- 更新游戏时只替换 `games/` 里的本体，**不要用游戏文件覆盖根目录壳页**。
- 新增页面要沿用现有壳页模板，保持导航、`canonical`、`og:` 与 JSON-LD 齐全。

## 怎么发布

推荐用一条命令完成（同步 → 体检 → 构建 → 提交 → 推送）：

```bash
node tools/publish.mjs "更新说明"
```

- 有新增文件时必须显式列出，否则脚本会拒绝执行：
  `node tools/publish.mjs "新增游戏页" --add games/new.html`（多个文件用逗号分隔）
- 只想检查不想发布：加 `--dry-run`。

脚本只提交**已被跟踪文件的改动**和 `--add` 指定的文件，不会带上无关内容。

## 禁止事项

- 不用 `git add -A`、`git add .`。
- 不用 `git push --force`、`--force-with-lease`、`git reset --hard`、改写历史。
- 不手改生成文件；不直接改线上，所有变更都经由本仓库提交。
- 不同时开两个发布流程（脚本用 `.agent-lock` 互斥）。
- 推送失败或出现冲突时**停下来报告用户**，不要自行强行解决。

## 写作与格式口径

- 日期统一 `YYYY-MM-DD`；引号用「」；正文用简体，书名保留原书字形。
- 文末「参考出处」体例：`《书名》卷次〈篇名〉`，现代著作写 `作者《书名》`，末尾保留
  「引用依通行点校本；卷次之外的页码从略。」
- 新增文章以中国史为主（见 README「内容方针」），动笔前先查 `js/data.js` 里是否已有同题条目。
- 标签沿用 `tags.html` 已有的口径，不随意造近义标签。

## 完成后要报告

提交哈希、改了哪些文件、需要用户在线上核对的网址。
