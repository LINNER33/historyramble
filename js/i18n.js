/* ------------------------------------------------------------
 * 中韩切换（工具、闲暇共用）
 * 页面先载入 js/i18n/<名>.js（设定 window.HR_KO），再载入本文件。
 *   HR_KO.d     词典：中文 → 韩文；键里的 {} 代表会变的部分，译文用 {1}{2}… 取回，省略编号则按顺序
 *               译文里的 [을/를]、[이/가]、[으로/로] 按前一个字有无收音自动取舍
 *   HR_KO.fn    可选函数 (中文, 词典名) → 韩文或 null，处理棋谱、牌名这类有规律的文字
 *   HR_KO.skip  选择器：里面的文字不翻译（棋子、转换结果、史料原文等）
 *   HR_KO.scope 可选函数 (元素) → 另一份词典名，如日本年号用日文读音
 * 语言存在 localStorage 的 hr-lang，同站的内嵌页面自动跟着切换。
 * ------------------------------------------------------------ */
(function () {
  'use strict';
  var KEY = 'hr-lang', HAN = /[\u3400-\u9fff]/;
  var K = window.HR_KO || { d: {} };
  var ATTRS = ['title', 'placeholder', 'aria-label', 'alt', 'label'];
  var SKIP = 'script,style,textarea,[data-i18n-skip],[data-lang]' + (K.skip ? ',' + K.skip : '');
  var lang = 'zh', store = new WeakMap(), books = {}, miss = {};
  try { if (localStorage.getItem(KEY) === 'ko') lang = 'ko'; } catch (e) { /* 禁用存储时只在本页有效 */ }

  function book(name) {
    if (books[name]) return books[name];
    var d = K[name] || {}, tpl = [], frag = [];
    Object.keys(d).forEach(function (k) {
      if (k.indexOf('{}') < 0) { frag.push(k); return; }
      tpl.push({
        n: k.replace(/\{\}/g, '').length, out: d[k],
        re: new RegExp('^' + k.split('{}').map(function (s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('([^]*?)') + '$')
      });
    });
    tpl.sort(function (a, b) { return b.n - a.n; });
    frag.sort(function (a, b) { return b.length - a.length; });
    return (books[name] = { d: d, tpl: tpl, frag: frag, cache: {} });
  }

  /* 韩文助词：前一个字有收音取前者，没有取后者；数字按读音算 */
  function josa(s) {
    return s.replace(/([^\[\s]?)((?:\([^()]*\))?[\s)」』"”'’]*)\[([^\/\]]+)\/([^\]]+)\]/g, function (_, c, gap, a, b) {
      var o = c.charCodeAt(0), f = o >= 0xac00 && o <= 0xd7a3 ? (o - 0xac00) % 28 : ('013678'.indexOf(c) >= 0 && c ? ('178'.indexOf(c) >= 0 ? 8 : 1) : 0);
      if (HAN.test(c)) return c + gap + a + '(' + b + ')';
      return c + gap + (f && !(f === 8 && a === '으로') ? a : b);
    });
  }

  function tr(s, name, strict) {
    if (!s || !HAN.test(s)) return s;
    name = name || 'd';
    if (Object.prototype.hasOwnProperty.call(book(name).d, s)) return book(name).d[s];
    var core = s.trim().replace(/\s+/g, ' ');
    if (core !== s) {
      var lead = s.match(/^\s*/)[0], tail = s.match(/\s*$/)[0];
      return lead + tr(core, name, strict) + tail;
    }
    var B = book(name), own = Object.prototype.hasOwnProperty;
    if (own.call(B.d, s)) return B.d[s];
    if (name !== 'd' && own.call(book('d').d, s)) return K.d[s];
    var fx = K.fn && K.fn(s, name);
    if (fx) return fx;
    var ck = (strict ? '!' : '') + s;
    if (own.call(B.cache, ck)) return B.cache[ck];
    var out = null;
    for (var i = 0; i < B.tpl.length && out === null; i++) {
      var m = B.tpl[i].re.exec(s);
      if (!m) continue;
      var n = 0;
      out = B.tpl[i].out.replace(/\{(\d*)\}/g, function (_, k) { return tr(m[k ? +k : ++n] || '', name, strict); });
      out = josa(out);
    }
    if (out === null && name !== 'd') { out = tr(s, 'd', strict); }
    if (out === null) {
      out = s;
      if (!strict) {
        for (var j = 0; j < B.frag.length && HAN.test(out); j++) {
          var f = B.frag[j];
          if (f.length > 1 && out.indexOf(f) >= 0) out = out.split(f).join(B.d[f]);
        }
      }
      if (HAN.test(out)) miss[s] = out;
    }
    if (typeof out === 'string' && s.length < 400) B.cache[ck] = out;
    return out;
  }

  function scopeOf(el) { return (K.scope && el && K.scope(el)) || 'd'; }
  function skipped(el) { return !el || !!el.closest(SKIP); }

  function doText(n) {
    var r = store.get(n);
    if (lang === 'zh') { if (r && n.data === r.ko) n.data = r.zh; return; }
    if ((r && n.data === r.ko) || !HAN.test(n.data) || skipped(n.parentElement)) return;
    var ko = tr(n.data, scopeOf(n.parentElement));
    if (ko !== n.data) { store.set(n, { zh: n.data, ko: ko }); n.data = ko; }
  }
  function doAttrs(el) {
    if (el.closest('[data-i18n-skip]')) return;
    var r = store.get(el) || {};
    ATTRS.forEach(function (a) {
      var v = el.getAttribute(a);
      if (v === null) return;
      if (lang === 'zh') { if (r[a] && v === r[a].ko) el.setAttribute(a, r[a].zh); return; }
      if ((r[a] && v === r[a].ko) || !HAN.test(v)) return;
      var ko = tr(v, scopeOf(el));
      if (ko !== v) { r[a] = { zh: v, ko: ko }; store.set(el, r); el.setAttribute(a, ko); }
    });
  }
  function walk(root) {
    if (root.nodeType === 3) { doText(root); return; }
    if (root.nodeType !== 1) return;
    var w = document.createTreeWalker(root, 5), n = root;
    while (n) { if (n.nodeType === 3) doText(n); else doAttrs(n); n = w.nextNode(); }
  }

  function roots() {
    var r = document.querySelectorAll('[data-i18n-root]');
    return r.length ? [].slice.call(r) : [document.body];
  }
  var title = document.title, hooks = [];
  function apply() {
    if (!roots()[0]) return;
    document.title = lang === 'ko' ? tr(title) : title;
    roots().forEach(function (r) {
      (r === document.body ? document.documentElement : r).lang = lang === 'ko' ? 'ko' : 'zh-CN';
      walk(r);
    });
    /* 有中韩双版本的 iframe（如高句丽游戏）随语言切换 src */
    [].forEach.call(document.querySelectorAll('iframe[data-src-zh][data-src-ko]'), function (f) {
      var src = f.getAttribute(lang === 'ko' ? 'data-src-ko' : 'data-src-zh');
      if (src && f.getAttribute('src') !== src) f.setAttribute('src', src);
    });
    [].forEach.call(document.querySelectorAll('[data-lang]'), function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-lang') === lang));
    });
    hooks.forEach(function (f) { f(lang); });
  }
  function setLang(v, save) {
    if (v === lang) return;
    lang = v;
    if (save) try { localStorage.setItem(KEY, v); } catch (e) { /* 同上 */ }
    apply();
    if (save) [].forEach.call(document.querySelectorAll('iframe'), function (f) {
      if (f.hasAttribute('data-src-ko')) return;
      try { f.contentWindow.HR_I18N.set(v); } catch (e) { /* 内嵌页面还没载入，载入时会自己读取 */ }
    });
  }

  /* 弹窗与画布里的文字 */
  ['alert', 'confirm', 'prompt'].forEach(function (k) {
    var f = window[k];
    window[k] = function (s, v) { return f.call(window, lang === 'ko' ? tr(String(s)) : s, v); };
  });
  if (window.CanvasRenderingContext2D) ['fillText', 'strokeText', 'measureText'].forEach(function (k) {
    var P = CanvasRenderingContext2D.prototype, f = P[k];
    P[k] = function (s) {
      if (lang === 'ko' && !K.noCanvas) arguments[0] = tr(String(s), 'd', true);
      return f.apply(this, arguments);
    };
  });

  window.HR_I18N = {
    t: function (s, name) { return lang === 'ko' ? tr(s, name) : s; },
    set: function (v) { setLang(v, false); }, lang: function () { return lang; },
    onchange: function (f) { hooks.push(f); }, miss: miss
  };
  window.addEventListener('storage', function (e) { if (e.key === KEY) setLang(e.newValue === 'ko' ? 'ko' : 'zh', false); });
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-lang]');
    if (b) setLang(b.getAttribute('data-lang'), true);
  });

  function start() {
    var css = document.createElement('style');
    css.textContent = ':lang(ko){word-break:keep-all;overflow-wrap:break-word}';
    document.head.appendChild(css);
    var mo = new MutationObserver(function (list) {
      if (lang !== 'ko') return;
      list.forEach(function (m) {
        if (m.type === 'childList') [].forEach.call(m.addedNodes, walk);
        else if (m.type === 'characterData') doText(m.target);
        else doAttrs(m.target);
      });
    });
    roots().forEach(function (r) {
      mo.observe(r, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    });
    apply();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
