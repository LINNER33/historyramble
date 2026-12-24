/* ------------------------------------------------------------
 * 干支日换算
 * 依赖 js/ganzhiri-data.js 提供的 GANZHIRI_DATA
 * 全部在浏览器内计算，不联网，不保存输入内容
 * 页面：ganzhiri.html
 * ------------------------------------------------------------ */
(function (root) {
  'use strict';

  var D = (typeof module !== 'undefined' && module.exports) ? require('./ganzhiri-data.js') : root.GANZHIRI_DATA;
  var STEMS = '甲乙丙丁戊己庚辛壬癸';
  var BRANCHES = '子丑寅卯辰巳午未申酉戌亥';
  var B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  var MONTHS = ['', '正', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'];
  var DIGITS = { '〇': 0, '零': 0, '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9 };
  var GREGORIAN_START = 2299161; // 1582-10-15

  function mod(a, b) { return ((a % b) + b) % b; }

  /* ---------- 历日与儒略日 ---------- */
  function ganzhi(jd) { return STEMS.charAt(mod(jd + 9, 10)) + BRANCHES.charAt(mod(jd + 1, 12)); }
  function yearGanzhi(y) { return STEMS.charAt(mod(y - 4, 10)) + BRANCHES.charAt(mod(y - 4, 12)); }

  // y 用天文纪年：0 = 前1年，-1 = 前2年
  function toJd(y, m, d, gregorian) {
    var a = Math.floor((14 - m) / 12), yy = y + 4800 - a, mm = m + 12 * a - 3;
    var j = d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4);
    return gregorian ? j - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045 : j - 32083;
  }
  function fromJd(jd, gregorian) {
    var b = 0, c = jd + 32082;
    if (gregorian) {
      var a = jd + 32044;
      b = Math.floor((4 * a + 3) / 146097);
      c = a - Math.floor(146097 * b / 4);
    }
    var d = Math.floor((4 * c + 3) / 1461), e = c - Math.floor(1461 * d / 4), m = Math.floor((5 * e + 2) / 153);
    return {
      y: 100 * b + d - 4800 + Math.floor(m / 10),
      m: m + 3 - 12 * Math.floor(m / 10),
      d: e - Math.floor((153 * m + 2) / 5) + 1
    };
  }
  function western(jd) { return fromJd(jd, jd >= GREGORIAN_START); }
  function yearText(y) { return y <= 0 ? '前' + (1 - y) : String(y); }
  function dateText(o) { return (o.y <= 0 ? '公元' : '') + yearText(o.y) + ' 年 ' + o.m + ' 月 ' + o.d + ' 日'; }
  function calendarName(jd) { return jd >= GREGORIAN_START ? '格里历' : '儒略历'; }

  /* ---------- 朔闰表解码 ---------- */
  var LINES = D.lines.map(function (raw) {
    var first = raw[1], codes = raw[2], over = raw[3], diff = raw[4];
    var list = [], byYear = {}, y = null;
    for (var i = 0; i < codes.length; i++) {
      var v = B64.indexOf(codes.charAt(i));
      var len = v >= 24 ? 30 : 29, r = v % 24, leap = r >= 12, mo = r % 12 + 1;
      var o = over[i];
      if (o) y = o[0]; else if (mo === 1 && !leap && i > 0) y += 1;
      var item = {
        first: first, len: len, year: y, month: mo, leap: leap,
        name: o && o[1] ? o[1] : (leap ? '闰' : '') + MONTHS[mo],
        diff: diff[first], index: i
      };
      list.push(item);
      (byYear[y] = byYear[y] || []).push(item);
      first += len;
    }
    return { key: raw[0], months: list, years: byYear };
  });
  var MAIN = LINES[0];

  function monthAt(line, jd) {
    var list = line.months, lo = 0, hi = list.length - 1;
    if (!list.length || jd < list[0].first || jd >= list[hi].first + list[hi].len) return null;
    while (lo < hi) {
      var mid = (lo + hi + 1) >> 1;
      if (list[mid].first <= jd) lo = mid; else hi = mid - 1;
    }
    return list[lo];
  }

  /* ---------- 年号 ---------- */
  var ERAS = D.eras.map(function (r) {
    return {
      name: r[0], alts: r[1] ? r[1].split('/') : [], polity: D.polities[r[2]], polityId: r[2],
      line: LINES[r[3]], y0: r[4], start: r[5], end: r[5] + r[6],
      rulers: r[7].map(function (x) { return [x[0], r[5] + x[1]]; })
    };
  });
  ERAS.forEach(function (e) {
    var m = monthAt(e.line, e.end) || monthAt(MAIN, e.end);
    e.lastYear = m ? m.year : e.y0;
  });
  var NAMES = [];
  ERAS.forEach(function (e) {
    [e.name].concat(e.alts).forEach(function (n) { if (n.charAt(0) !== '（' && NAMES.indexOf(n) < 0) NAMES.push(n); });
  });
  NAMES.sort(function (a, b) { return b.length - a.length; });

  function rulerAt(e, jd) {
    var name = e.rulers[0][0];
    e.rulers.forEach(function (r) { if (r[1] <= jd) name = r[0]; });
    return name;
  }

  /* ---------- 输入解析 ---------- */
  var T2S = {};
  for (var k = 0; k + 1 < D.t2s.length; k += 2) T2S[D.t2s.charAt(k)] = D.t2s.charAt(k + 1);

  function normalize(s) {
    return String(s || '').replace(/[０-９]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 65248); })
      .split('').map(function (c) { return T2S[c] || c; }).join('')
      .replace(/[\s,，.．。、;；:：·「」『』《》〈〉()（）\[\]【】]/g, '')
      .replace(/([元一二三四五六七八九十0-9])载/g, '$1年');
  }

  function number(s) {
    if (!s) return null;
    if (/^\d+$/.test(s)) return parseInt(s, 10);
    if (s === '元') return 1;
    s = s.replace(/^初/, '').replace(/廿/g, '二十').replace(/卅/g, '三十').replace(/^二十?十/, '二十');
    var p = s.split('十');
    if (p.length === 2) return (p[0] ? DIGITS[p[0]] : 1) * 10 + (p[1] ? DIGITS[p[1]] : 0);
    return p.length === 1 && s in DIGITS ? DIGITS[s] : null;
  }

  var NUM = '元|\\d+|[一二三四五六七八九十廿卅]+';

  function parseTail(s) {
    var q = { month: null, monthName: null, leap: false, gz: null, day: null, mark: null };
    s = s.replace(/^[春夏秋冬]/, '');
    var m = s.match(/^(闰|后)?(正|元|腊|冬|建[子丑寅卯辰巳午未申酉戌亥]|\d{1,2}|十[一二]|[一二三四五六七八九十])?月/);
    if (m && (m[1] || m[2])) {
      s = s.slice(m[0].length);
      q.leap = !!m[1];
      q.after = m[1] === '后';
      if (!m[2]) q.anyLeap = true;
      else if (m[2].charAt(0) === '建') q.monthName = m[2];
      else if (m[2] === '腊') { q.month = 12; q.monthName = '腊'; }
      else if (m[2] === '冬') q.month = 11;
      else if (m[2] === '正' || m[2] === '元') { q.month = 1; q.monthName = '正'; }
      else {
        q.month = number(m[2]);
        if (m[2] === '一') q.monthName = '一';
        if (q.month === 1 && m[2] !== '一') q.monthName = '正';
      }
      q.hasMonth = true;
      if (!q.anyLeap && !q.monthName && !(q.month >= 1 && q.month <= 12)) q.error = '月份看不懂，请写成「八月」「闰八月」这样的形式。';
    }
    var g = s.match(/([甲乙丙丁戊己庚辛壬癸])([子丑寅卯辰巳午未申酉戌亥])/);
    if (!g && /[甲乙丙丁戊己庚辛壬癸][已己]/.test(s)) g = ['', s.match(/([甲乙丙丁戊己庚辛壬癸])[已己]/)[1], '巳'];
    if (!g && /[已巳][丑卯巳未酉亥]/.test(s)) g = ['', '己', s.match(/[已巳]([丑卯巳未酉亥])/)[1]];
    if (g) {
      q.gz = g[1] + g[2];
      if (mod(STEMS.indexOf(g[1]) - BRANCHES.indexOf(g[2]), 2)) q.error = '六十甲子里没有「' + q.gz + '」：阳干只配阳支，阴干只配阴支。请核对原文。';
    }
    var mk = s.match(/[朔晦]/);
    if (mk) q.mark = mk[0];
    if (!q.gz && !q.mark) {
      var d = s.match(/^(初?[一二三四五六七八九十廿卅]+|\d{1,2})日?$/);
      if (d) {
        q.day = number(d[1]);
        if (!(q.day >= 1 && q.day <= 30)) q.error = '日序应在初一到三十之间。';
      } else if (s) q.error = '「' + s + '」看不懂。日子可以写干支（甲辰）、日序（十七日）、朔或晦。';
    }
    return q;
  }

  function parse(raw) {
    var s = normalize(raw);
    if (!s) return { error: '请输入一个史书日期，例如「贞观五年八月甲辰」。' };
    // 公元年 + 农历月日
    var w = s.match(/^(公元)?(前|-)?(\d{1,4})年?(.*)$/);
    if (w) {
      var y = parseInt(w[3], 10);
      if (!y) return { error: '公元没有 0 年。' };
      var t = parseTail(w[4]);
      t.kind = 'western'; t.year = w[2] ? 1 - y : y;
      return t;
    }
    var best = null;
    NAMES.forEach(function (n) {
      var i = s.indexOf(n);
      while (i >= 0) {
        var m = s.slice(i + n.length).match(new RegExp('^(' + NUM + ')年'));
        if (m && (!best || n.length > best.name.length)) best = { name: n, prefix: s.slice(0, i), n: number(m[1]), rest: s.slice(i + n.length + m[0].length) };
        i = s.indexOf(n, i + 1);
      }
    });
    var jian = !best && s.match(/^(.*?)(?:元年|二年)?(建[子丑寅卯辰巳戌亥]月.*)$/);
    if (jian) {
      var j = parseTail(jian[2]);
      j.kind = 'era'; j.era = '（无年号）'; j.prefix = '唐肃宗'; j.n = 1;
      if (/^建[寅卯辰巳]/.test(jian[2])) j.n = 2;
      return j;
    }
    if (!best) {
      return { error: /年/.test(s) ? '没有找到这个年号。本工具收汉武帝太初元年（前 104）至清宣统三年（1911）的中国年号；年份请写成「五年」「元年」。' : '请写出年号和年份，例如「贞观五年八月甲辰」，也可以写「631年八月甲辰」。' };
    }
    if (!best.n) return { error: '年份看不懂，请写成「五年」「元年」「二十三年」。' };
    var q = parseTail(best.rest);
    q.kind = 'era'; q.era = best.name; q.n = best.n; q.prefix = best.prefix;
    return q;
  }

  /* ---------- 查询 ---------- */
  function altLabel(mo) { return typeof mo.diff === 'string' ? mo.diff : null; }

  function pickMonths(line, year, q) {
    var ms = line.years[year] || [];
    if (!q.hasMonth) return ms.slice();
    if (q.anyLeap) return ms.filter(function (m) { return m.leap || /^后/.test(m.name); });
    var out;
    if (q.monthName) {
      out = ms.filter(function (m) { return m.name === q.monthName && !q.leap; });
      if (out.length) return out;
      if (/^建/.test(q.monthName)) return [];
    }
    if (q.after) {
      out = ms.filter(function (m) { return m.name === '后' + MONTHS[q.month]; });
      if (out.length) return out;
    }
    return ms.filter(function (m) { return m.month === q.month && m.leap === q.leap && !/^后/.test(m.name); });
  }

  // 另一套推算把别的月份叫作所查月份
  function altMonths(line, year, q) {
    if (!q.month) return [];
    var label = (q.leap ? '闰' : '') + MONTHS[q.month];
    return (line.years[year] || []).filter(function (m) { return altLabel(m) === label; });
  }

  function daysIn(line, mo, q) {
    if (q.gz) {
      for (var i = 0; i < mo.len; i++) if (ganzhi(mo.first + i) === q.gz) return [{ jd: mo.first + i, month: mo, day: i + 1 }];
      // 朔日存异时，月首或月尾可能多出一日
      if (mo.diff === -1 && ganzhi(mo.first - 1) === q.gz) return [{ jd: mo.first - 1, month: mo, day: 1, edge: '朔' }];
      var next = line.months[mo.index + 1];
      if (next && next.diff === 1 && ganzhi(next.first) === q.gz) return [{ jd: next.first, month: mo, day: mo.len + 1, edge: '晦' }];
      return [];
    }
    var d = q.mark === '朔' ? 1 : q.mark === '晦' ? mo.len : q.day;
    return d && d <= mo.len ? [{ jd: mo.first + d - 1, month: mo, day: d }] : [];
  }

  function neighbours(line, mo, gz) {
    var out = [];
    [-1, 1].forEach(function (step) {
      for (var i = 1; i <= 2; i++) {
        var m = line.months[mo.index + step * i];
        if (!m) break;
        var hit = daysIn({ months: [] }, m, { gz: gz });
        if (hit.length) { out.push(hit[0]); break; }
      }
    });
    return out;
  }

  function lookup(line, year, q) {
    var months = pickMonths(line, year, q), hits = [];
    months.forEach(function (m) { hits = hits.concat(daysIn(line, m, q)); });
    var alt = [];
    if (!hits.length || !months.length) {
      altMonths(line, year, q).forEach(function (m) {
        if (q.gz || q.day || q.mark) alt = alt.concat(daysIn(line, m, q)); else alt.push({ month: m });
      });
    }
    return { line: line, year: year, months: months, hits: hits, alt: alt, altMonths: altMonths(line, year, q) };
  }

  function search(raw) {
    var q = parse(raw);
    if (q.error) return { error: q.error };
    q.wantsDay = !!(q.gz || q.day || q.mark);
    var res = [];
    if (q.kind === 'western') {
      if (!MAIN.years[q.year]) return { error: '超出范围：本工具收前 104 年至 1911 年。' };
      LINES.forEach(function (line) {
        if (!line.years[q.year]) return;
        var r = lookup(line, q.year, q);
        r.users = ERAS.filter(function (e) { return e.line === line && e.y0 <= q.year && e.lastYear >= q.year; });
        if (r.users.length) res.push(r);
      });
      return { query: q, results: res };
    }
    var es = ERAS.filter(function (e) { return e.name === q.era || e.alts.indexOf(q.era) >= 0; });
    if (q.prefix) {
      var f = es.filter(function (e) {
        return q.prefix.indexOf(e.polity) >= 0 || q.prefix.indexOf(e.polity.slice(-1)) >= 0
          || e.rulers.some(function (r) { return q.prefix.indexOf(r[0]) >= 0; });
      });
      if (f.length) es = f; else q.prefixIgnored = true;
    }
    var fit = es.filter(function (e) { return e.y0 + q.n - 1 <= e.lastYear; });
    var over = !fit.length;
    if (over) {
      var last = Math.max.apply(null, es.map(function (e) { return e.lastYear; }));
      fit = es.filter(function (e) { return e.lastYear === last; });
    }
    fit.forEach(function (e) {
      var year = e.y0 + q.n - 1;
      var line = e.line.years[year] ? e.line : MAIN;
      if (!line.years[year]) return;
      var r = lookup(line, year, q);
      r.era = e; r.n = q.n; r.over = over;
      res.push(r);
    });
    if (!res.length) return { error: '「' + q.era + '」没有这一年，或已超出本工具的范围（前 104 年至 1911 年）。' };
    res.sort(function (a, b) { return (b.hits.length > 0) - (a.hits.length > 0); });
    return { query: q, results: res };
  }

  function erasAt(jd) {
    return ERAS.filter(function (e) { return e.start <= jd && jd <= e.end; }).map(function (e) {
      var m = monthAt(e.line, jd) || monthAt(MAIN, jd);
      return { era: e, month: m, n: m.year - e.y0 + 1, day: jd - m.first + 1 };
    });
  }

  function parseWestern(raw) {
    var s = String(raw || '').trim().replace(/公元/g, '');
    var bc = /^(前|-|BC)/i.test(s);
    var n = s.replace(/^(前|-|BC)\s*/i, '').match(/^(\d{1,4})\D+(\d{1,2})\D+(\d{1,2})\D*$/);
    if (!n) return { error: '请写成「631-9-18」或「631年9月18日」；公元前写「前87-3-29」。' };
    var y = +n[1], m = +n[2], d = +n[3];
    if (!y) return { error: '公元没有 0 年。' };
    if (bc) y = 1 - y;
    var greg = y > 1582 || (y === 1582 && (m > 10 || (m === 10 && d >= 15)));
    if (y === 1582 && m === 10 && d > 4 && d < 15) return { error: '1582 年 10 月 5 日至 14 日在历法改革中被跳过，没有这一天。' };
    var jd = toJd(y, m, d, greg), back = fromJd(jd, greg);
    if (back.y !== y || back.m !== m || back.d !== d) return { error: '没有这一天，请核对月份和日期。' };
    if (!monthAt(MAIN, jd)) return { error: '超出范围：本工具收前 104 年 11 月至 1912 年 2 月。' };
    return { jd: jd };
  }

  var API = {
    search: search, parseWestern: parseWestern, erasAt: erasAt, ganzhi: ganzhi, yearGanzhi: yearGanzhi,
    toJd: toJd, fromJd: fromJd, western: western, neighbours: neighbours, lines: LINES, eras: ERAS, monthAt: monthAt
  };
  if (typeof module !== 'undefined' && module.exports) { module.exports = API; return; }

  /* ============================================================
   * 页面
   * ============================================================ */
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  function cn(n) {
    if (n <= 10) return n === 10 ? '十' : '〇一二三四五六七八九'.charAt(n);
    if (n < 20) return '十' + cn(n - 10);
    if (n < 100) return cn(Math.floor(n / 10)) + '十' + (n % 10 ? cn(n % 10) : '');
    return String(n);
  }
  function dayName(d) { return d <= 10 ? '初' + cn(d) : cn(d) + '日'; }
  function nth(n) { return n === 1 ? '元年' : cn(n) + '年'; }
  function monthLabel(m) { return m.name + '月'; }
  function eraYear(e, n) { return e.name === '（无年号）' && e.polity === '唐' ? '元年（去年号）' : e.name + nth(n); }
  function sameLineEra(e, jd) {
    return erasAt(jd).filter(function (x) { return x.era.polityId === e.polityId || (e.polity === '武周' && x.era.polity === '唐') || (e.polity === '唐' && x.era.polity === '武周'); })[0];
  }

  function diffNote(m) {
    if (D.fixed.indexOf(m.first) >= 0) return '法鼓原表嘉靖元年至三年间有二十七个朔日偏后一、二日，与当时合朔不合，本页据天文推算改正。';
    if (m.diff === -1 || m.diff === 1) {
      return '本月朔日有异说：本页所据的表作' + ganzhi(m.first) + '朔，另一套推算作' + ganzhi(m.first + m.diff) + '朔，相差一日。所以日序可能差一，干支与公历的对应不受影响。';
    }
    if (typeof m.diff === 'string') return '置闰有异说：本页所据的表以此月为' + monthLabel(m) + '，另一套推算以为' + m.diff + '月。';
    return '';
  }

  function dayBlock(h, r, q, gzNote) {
    var o = western(h.jd), notes = [], e = r.era, m = h.month;
    var html = '<div class="tool-summary"><div class="tool-big"><span class="tool-big-value">' + esc(dateText(o)) + '</span>'
      + '<span class="tool-big-label">' + calendarName(h.jd) + '</span></div></div>';
    var rows = [];
    if (e) {
      rows.push(['史书日期', esc(e.polity + ' ' + rulerAt(e, h.jd) + ' ' + eraYear(e, r.n) + monthLabel(m)) + '<strong>' + dayName(h.day) + ' ' + ganzhi(h.jd) + '</strong>']);
    } else {
      rows.push(['史书日期', esc(yearGanzhi(r.year) + '年' + monthLabel(m)) + '<strong>' + dayName(h.day) + ' ' + ganzhi(h.jd) + '</strong>']);
      rows.push(['通行于', esc(r.users.map(function (u) { return u.polity + u.name + nth(r.year - u.y0 + 1); }).join('、'))]);
    }
    rows.push(['当月', ganzhi(m.first) + '朔，' + (m.len === 30 ? '大月三十日' : '小月二十九日') + '，' + ganzhi(m.first + m.len - 1) + '晦（公历 ' + esc(dateText(western(m.first))) + ' 至 ' + esc(dateText(western(m.first + m.len - 1))) + '）']);
    if (h.jd < GREGORIAN_START) rows.push(['逆推格里历', esc(dateText(fromJd(h.jd, true)))]);
    rows.push(['儒略日', String(h.jd)]);
    html += '<table class="tool-table"><tbody>' + rows.map(function (x) { return '<tr><th scope="row">' + x[0] + '</th><td>' + x[1] + '</td></tr>'; }).join('') + '</tbody></table>';

    if (e) {
      if (r.over) notes.push('「' + e.name + '」只到' + nth(e.lastYear - e.y0 + 1) + '，这里按顺延推算。');
      if (h.jd < e.start) {
        var a = sameLineEra(e, h.jd);
        notes.push('这一天在改元之前。「' + e.name + '」始于' + dateText(western(e.start)) + '（' + ganzhi(e.start) + '）'
          + (a ? '，当天实际行用的是' + eraYear(a.era, a.n) : '') + '。史书常以新年号追记全年，所以仍按此年换算。');
      } else if (h.jd > e.end && !r.over) {
        var b = sameLineEra(e, h.jd);
        notes.push('这一天已在「' + e.name + '」停用之后（止于' + dateText(western(e.end)) + '）' + (b ? '，当天行用的是' + eraYear(b.era, b.n) : '') + '。');
      }
      if (D.borrowed.indexOf(e.polityId) >= 0) notes.push('本页没有' + e.polity + '自己的朔闰表，这里借用同时期通行历推算，与当时实际行用的历日或有出入；年号起止多以月计。');
    }
    if (h.edge) notes.push('按本页所据的表，' + monthLabel(m) + '没有' + ganzhi(h.jd) + '；按另一套推算，这一天正是当月' + h.edge + '日。');
    if (q.gz && q.mark && !h.edge) {
      var real = q.mark === '朔' ? m.first : m.first + m.len - 1;
      if (real !== h.jd) notes.push('原文称「' + q.gz + q.mark + '」，但当月' + q.mark + '日是' + ganzhi(real) + '，' + q.gz + '为' + dayName(h.day) + '。请核对原文。');
    }
    var dn = diffNote(m);
    if (dn) notes.push(dn);
    if (gzNote) notes.push(gzNote);
    return html + notes.map(function (n) { return '<p class="tool-hint ganzhiri-hint">' + esc(n) + '</p>'; }).join('');
  }

  function missBlock(r, q) {
    var line = r.line, html = '', label = q.monthName && q.monthName !== '正' && q.monthName !== '一' ? q.monthName + '月' : q.anyLeap ? '闰月' : (q.after ? '后' : q.leap ? '闰' : '') + (MONTHS[q.month] || '') + '月';
    if (!r.months.length) {
      var ms = line.years[r.year] || [], leap = ms.filter(function (m) { return m.leap; })[0];
      html += '<p class="ganzhiri-miss">这一年没有' + esc(label) + '。</p>';
      if (r.altMonths.length) {
        var am = r.altMonths[0];
        return html + '<p class="tool-hint ganzhiri-hint">置闰有异说：本页所据的表以' + ganzhi(am.first) + '朔的那个月为' + esc(monthLabel(am)) + '，另一套推算才作' + esc(label) + '（公历 ' + esc(dateText(western(am.first))) + ' 起，' + (am.len === 30 ? '三十' : '二十九') + '日）' + (q.gz ? '，其中也没有' + q.gz + '日' : '') + '。</p>';
      }
      html += '<p class="tool-hint ganzhiri-hint">' + (leap ? '这一年的闰月是' + monthLabel(leap) + '。' : '这一年没有闰月。') + '请核对原文的年份与月份。</p>';
      return html;
    }
    var m = r.months[0];
    if (!q.gz) {
      return '<p class="ganzhiri-miss">' + esc(monthLabel(m)) + '是小月，只有二十九日，没有' + dayName(q.day) + '。</p>';
    }
    html += '<p class="ganzhiri-miss">' + (q.hasMonth ? esc(monthLabel(m)) : '这一年') + '没有' + q.gz + '日。</p>';
    if (!q.hasMonth) return html;
    html += '<p class="tool-hint ganzhiri-hint">当月' + ganzhi(m.first) + '朔，' + ganzhi(m.first + m.len - 1) + '晦，' + (m.len === 30 ? '大月三十日' : '小月二十九日')
      + '。史书里遇到这种情形，多半是干支传写有误，或者月份误系、脱去月份，宜与他书对校。</p>';
    var near = neighbours(line, m, q.gz), rows = [];
    near.forEach(function (h) { rows.push([q.gz, monthLabel(h.month) + dayName(h.day), dateText(western(h.jd)), h.jd < m.first ? '在前' : '在后']); });
    for (var i = 0; i < m.len; i++) {
      var g = ganzhi(m.first + i);
      if (g.charAt(1) === q.gz.charAt(1)) rows.push([g, monthLabel(m) + dayName(i + 1), dateText(western(m.first + i)), '当月同支']);
    }
    for (i = 0; i < m.len; i++) {
      g = ganzhi(m.first + i);
      if (g.charAt(0) === q.gz.charAt(0)) rows.push([g, monthLabel(m) + dayName(i + 1), dateText(western(m.first + i)), '当月同干']);
    }
    html += '<table class="tool-table"><thead><tr><th scope="col">干支</th><th scope="col">农历</th><th scope="col">公历</th><th scope="col">关系</th></tr></thead><tbody>'
      + rows.map(function (x) { return '<tr>' + x.map(function (c) { return '<td>' + esc(c) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>'
      + '<p class="tool-hint ganzhiri-hint">上表只列可供对校的日子，不表示原文应当改作其中某一个。</p>';
    return html;
  }

  function monthTable(list) {
    return '<table class="tool-table"><thead><tr><th scope="col">月</th><th scope="col">朔</th><th scope="col">大小</th><th scope="col">朔日公历</th></tr></thead><tbody>'
      + list.map(function (m) {
        return '<tr><td>' + esc(monthLabel(m)) + (m.diff ? '<span class="tool-side-tag">有异说</span>' : '') + '</td><td>' + ganzhi(m.first) + '</td><td>' + (m.len === 30 ? '大' : '小') + '</td><td>' + esc(dateText(western(m.first))) + '</td></tr>';
      }).join('') + '</tbody></table>';
  }

  // 这一年里在位的君主
  function rulersIn(r) {
    var ms = r.line.years[r.year], a = ms[0].first, z = ms[ms.length - 1].first + ms[ms.length - 1].len - 1;
    var names = [rulerAt(r.era, Math.max(a, r.era.start))];
    r.era.rulers.forEach(function (x) { if (x[1] > a && x[1] <= z && names.indexOf(x[0]) < 0) names.push(x[0]); });
    return names.join('、');
  }

  function title(r) {
    if (r.era) return r.era.polity + ' ' + rulersIn(r) + '：' + eraYear(r.era, r.n) + '，' + yearGanzhi(r.year) + '年，公元' + yearText(r.year) + '年';
    var p = r.users.map(function (u) { return u.polity; }).filter(function (x, i, a) { return a.indexOf(x) === i; });
    return p.join('、') + '：' + yearGanzhi(r.year) + '年，公元' + yearText(r.year) + '年';
  }

  function renderSearch(raw, out) {
    var a = search(raw), html = '';
    if (a.error) { out.innerHTML = '<p class="tool-empty">' + esc(a.error) + '</p>'; return; }
    var q = a.query;
    if (q.prefixIgnored) html += '<p class="tool-hint">没有认出年号前的「' + esc(q.prefix) + '」，已按年号本身查找。</p>';
    // 同名年号里，已有对得上的（或有自己朔闰表的）就详列，其余只提一句
    var main = a.results, rest = [];
    if (q.kind === 'era' && q.wantsDay && a.results.length > 1) {
      var good = a.results.filter(function (r) { return r.hits.length || r.alt.length; });
      if (!good.length) good = a.results.filter(function (r) { return D.borrowed.indexOf(r.era.polityId) < 0; });
      if (good.length) { main = good; rest = a.results.filter(function (r) { return good.indexOf(r) < 0; }); }
    }
    if (main.length > 1) {
      html += '<p class="tool-count">' + (q.kind === 'era' ? '「' + esc(q.era) + '」这个年号不止用过一次，分别列出：' : '这一年有几部历并行，分别列出：') + '</p>';
    }
    main.forEach(function (r) {
      html += '<section class="tool-side"><h2 class="tool-side-title">' + esc(title(r)) + '</h2>';
      if (!q.wantsDay) {
        var list = r.months.length ? r.months : r.alt.map(function (x) { return x.month; });
        html += list.length ? monthTable(list) : missBlock(r, q);
      } else if (r.hits.length) {
        if (r.hits.length > 1) html += '<p class="tool-count">符合的日子有 ' + r.hits.length + ' 个：</p>';
        r.hits.forEach(function (h) { html += dayBlock(h, r, q); });
      } else {
        html += missBlock(r, q);
        r.alt.forEach(function (h) { html += '<p class="tool-count">按另一套置闰推算，则为：</p>' + dayBlock(h, r, q); });
      }
      html += '</section>';
    });
    if (rest.length) {
      html += '<p class="tool-hint">另有同名年号，那一年没有这个日子：' + rest.map(function (r) { return esc(r.era.polity + ' ' + rulersIn(r) + '（公元' + yearText(r.year) + '年）'); }).join('、') + '。</p>';
    }
    out.innerHTML = html;
  }

  function renderWestern(raw, out) {
    var p = parseWestern(raw);
    if (p.error) { out.innerHTML = '<p class="tool-empty">' + esc(p.error) + '</p>'; return; }
    var jd = p.jd, m0 = monthAt(MAIN, jd), list = erasAt(jd), noted = [];
    var html = '<div class="tool-summary"><div class="tool-big"><span class="tool-big-value">' + ganzhi(jd) + '日</span><span class="tool-big-label">' + yearGanzhi(m0.year) + '年</span></div>'
      + '<div class="tool-gz">' + esc(dateText(western(jd))) + '，' + calendarName(jd) + '，儒略日 ' + jd + '</div></div>';
    if (!list.length) html += '<p class="tool-empty">这一天没有收录的年号。</p>';
    else {
      html += '<table class="tool-table"><thead><tr><th scope="col">政权</th><th scope="col">君主</th><th scope="col">年月日</th></tr></thead><tbody>'
        + list.map(function (x) {
          if (x.month.diff && noted.indexOf(x.month) < 0) noted.push(x.month);
          return '<tr><td>' + esc(x.era.polity) + (D.borrowed.indexOf(x.era.polityId) >= 0 ? '<span class="tool-side-tag">借用</span>' : '') + '</td><td>' + esc(rulerAt(x.era, jd)) + '</td><td>' + esc(eraYear(x.era, x.n) + monthLabel(x.month) + dayName(x.day)) + '</td></tr>';
        }).join('') + '</tbody></table>';
      if (list.some(function (x) { return D.borrowed.indexOf(x.era.polityId) >= 0; })) html += '<p class="tool-hint ganzhiri-hint">标「借用」者没有自己的朔闰表，借同时期通行历推算。</p>';
      noted.forEach(function (m) { html += '<p class="tool-hint ganzhiri-hint">' + esc(diffNote(m)) + '</p>'; });
    }
    out.innerHTML = html;
  }

  function init() {
    var out = document.getElementById('result');
    var a = document.getElementById('dateInput'), b = document.getElementById('westInput');
    var goA = function () { renderSearch(a.value, out); }, goB = function () { renderWestern(b.value, out); };
    ['贞观五年八月甲辰', '龙朔三年八月戊申', '总章元年九月癸巳', '上元元年十月', '景龙四年', '开元九年九月己巳朔'].forEach(function (v) {
      var c = document.createElement('button');
      c.type = 'button'; c.className = 'tool-chip'; c.textContent = v;
      c.addEventListener('click', function () { a.value = v; goA(); });
      document.getElementById('quickDates').appendChild(c);
    });
    document.getElementById('dateBtn').addEventListener('click', goA);
    document.getElementById('westBtn').addEventListener('click', goB);
    a.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); goA(); } });
    b.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); goB(); } });
    a.value = '贞观五年八月甲辰';
    goA();
  }
  root.GANZHIRI = API;
  // 纪年换算、年号速查也引用本文件，只取数据，不启动页面
  if (document.getElementById('dateInput')) init();
})(this);
