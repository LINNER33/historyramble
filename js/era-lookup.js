/* ------------------------------------------------------------
 * 年号起止查询（纪年换算、年号速查共用）
 * 依赖 js/ganzhiri-data.js、js/ganzhiri.js（中国年号，太初元年以后）
 * 年份一律用页面写法：公元前 104 年写作 -104，没有 0 年
 * ------------------------------------------------------------ */
(function (root) {
  'use strict';

  var node = typeof module !== 'undefined' && module.exports;
  var D = node ? require('./ganzhiri-data.js') : root.GANZHIRI_DATA;
  var G = node ? require('./ganzhiri.js') : root.GANZHIRI;

  function toAstro(y) { return y < 0 ? y + 1 : y; }
  function toPage(a) { return a <= 0 ? a - 1 : a; }

  /* 太初以前，朔闰表不收，年号起止另列 */
  var EARLY_HAN = {
    '建元': [-140, -135], '元光': [-134, -129], '元朔': [-128, -123],
    '元狩': [-122, -117], '元鼎': [-116, -111], '元封': [-110, -105]
  };

  /* 日本、朝鲜半岛：只列年表中单独出现的年号，[起, 止]；键为「君主|年号」 */
  var OTHERS = {
    '天武|朱鸟': [686, 686], '元明|和铜': [708, 715], '淳仁|天平宝字': [757, 765],
    '桓武|延历': [782, 806], '平城|大同': [806, 810], '嵯峨|弘仁': [810, 824],
    '淳和|天长': [824, 834], '清和|贞观': [859, 877], '阳成|元庆': [877, 885],
    '光孝|仁和': [885, 889], '宇多|宽平': [889, 898], '冷泉|安和': [968, 970],
    '花山|宽和': [985, 987], '后三条|延久': [1069, 1074], '后白河|保元': [1156, 1159],
    '后嵯峨|宽元': [1243, 1247], '后伏见|正安': [1299, 1302], '后龟山|元中': [1384, 1392],
    '后小松|应永': [1394, 1428], '称光|正长': [1428, 1429], '明正|宽永': [1624, 1645],
    '明治|明治': [1868, 1912], '大正|大正': [1912, 1926], '昭和|昭和': [1926, 1989],
    '上皇 明仁|平成': [1989, 2019], '今上天皇 德仁|令和': [2019, 9999],
    '广开土王 谈德|永乐': [391, 412], '法兴王|建元': [536, 550], '真智王|鸿济': [572, 583],
    '真平王|建福': [584, 633], '善德女王|仁平': [634, 647], '真德女王|太和': [648, 650],
    '纯宗 李坧|隆熙': [1907, 1910]
  };

  var POLITY = { '南陈': '陈' };

  /* 正月里就改元的，末年算到上一年；亡国或君主去世而止、没有后继年号的照算
   * （如祯明三年、显德七年），景泰八年正月夺门复辟，史书习称，也照算 */
  function lastYear(e) {
    var ms = e.line.years[e.lastYear];
    if (!ms || e.lastYear === e.y0 || e.end >= ms[0].first + ms[0].len || e.name === '景泰') return e.lastYear;
    var replaced = G.eras.some(function (x) {
      return x !== e && x.polityId === e.polityId && x.start > e.end - 5 && x.start <= e.end + 40;
    });
    return replaced ? e.lastYear - 1 : e.lastYear;
  }

  function names(raw) {
    return String(raw || '').split(/[—\-、\/]/).map(function (s) { return s.trim(); }).filter(Boolean);
  }

  function pickChinese(row, name) {
    var a = toAstro(row[2]), z = toAstro(row[3]), pol = POLITY[row[0]] || row[0];
    var named = G.eras.filter(function (e) { return e.name === name || e.alts.indexOf(name) >= 0; });
    // 沿用前任年号的，起年会早于即位；开国以前已建年号的，再往前放宽
    var list = named.filter(function (e) { return e.y0 <= z + 1 && e.lastYear >= a; });
    if (!list.length) list = named.filter(function (e) { return e.y0 <= z && e.y0 >= a - 12; });
    if (list.length > 1) {
      var same = list.filter(function (e) { return e.polity === pol; });
      if (!same.length) same = list.filter(function (e) { return pol.indexOf(e.polity) >= 0 || e.polity.indexOf(pol) >= 0; });
      if (same.length) list = same;
    }
    return list[0] || null;
  }

  /* row 为年表的一行；返回 [{ name, start, end }]，查不到起止的只有 name */
  function erasOf(row, side) {
    var list = names(row[4]);
    return list.map(function (name) {
      if (side === 'cn') {
        if (row[0] === '西汉' && /^武帝/.test(row[1]) && EARLY_HAN[name]) {
          return { name: name, start: EARLY_HAN[name][0], end: EARLY_HAN[name][1] };
        }
        var e = pickChinese(row, name);
        return e ? { name: name, start: toPage(e.y0), end: toPage(lastYear(e)) } : { name: name };
      }
      var o = OTHERS[row[1] + '|' + name];
      return o ? { name: name, start: o[0], end: o[1] } : { name: name };
    });
  }

  /* 当年没有年号可对应时的说明：尚未改元，或此前已停用 */
  function nearby(info, y, label) {
    var a = toAstro(y);
    var next = info.all.filter(function (e) { return toAstro(e.start) > a; })[0];
    if (next) return next.name + '（始于' + label(next.start) + '）';
    var last = info.all.filter(function (e) { return toAstro(e.end) < a; }).pop();
    return last ? last.name + '（止于' + label(last.end) + '）' : '';
  }

  function nth(era, y) { return toAstro(y) - toAstro(era.start) + 1; }

  /* 某年行用的年号；known 为假表示起止不全，不能断定是哪一个 */
  function activeAt(row, side, y) {
    var all = erasOf(row, side), known = all.length > 0 && all.every(function (e) { return e.start !== undefined; });
    return {
      all: all, known: known,
      active: all.filter(function (e) { return e.start !== undefined && toAstro(e.start) <= toAstro(y) && toAstro(y) <= toAstro(e.end); })
        .map(function (e) { return { name: e.name, n: nth(e, y) }; })
    };
  }

  var T2S = {};
  for (var k = 0; k + 1 < D.t2s.length; k += 2) T2S[D.t2s.charAt(k)] = D.t2s.charAt(k + 1);
  function simplify(s) { return String(s || '').split('').map(function (c) { return T2S[c] || c; }).join(''); }

  var API = { erasOf: erasOf, activeAt: activeAt, nearby: nearby, toAstro: toAstro, simplify: simplify };
  if (node) module.exports = API; else root.ERA_LOOKUP = API;
})(this);
