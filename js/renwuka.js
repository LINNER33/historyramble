/* 人物卡：翻看大卡、按阵营筛选、人物关系图。数据在 js/renwuka.json */
(function () {
    'use strict';
    var $ = function (id) { return document.getElementById(id); };
    var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
    var pad = function (n) { return String(n).padStart(2, '0'); };
    var calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    var stage = $('rkStage'), rail = $('rkRail'), info = $('rkInfo'), camps = $('rkCamps'), legend = $('rkLegend'), svg = $('rkNet'), tip = $('rkTip');
    var D, by = {}, shown = [], cur = 0, filter = 'all', pick = null, type = null, lock = 0, timer;

    function kin(id) {
        return D.links.filter(function (l) { return l.a === id || l.b === id; })
            .map(function (l) { return { type: l.type, note: l.note, source: l.source, o: by[l.a === id ? l.b : l.a] }; });
    }
    function face(n) { return 'background-position:' + -((n - 1) % 6) * 46 + 'px ' + -Math.floor((n - 1) / 6) * 46 + 'px'; }

    function showInfo(c) {
        var m = D.camps[c.camp];
        stage.style.setProperty('--c', m.color);
        stage.style.setProperty('--i', m.ink);
        info.innerHTML = '<h2>' + esc(c.name) + (c.aka ? '<span class="rk-dim">　' + esc(c.aka) + '</span>' : '') + '</h2>' +
            '<p>' + esc(c.role) + '　' + esc(c.life) + '　' + esc(c.event) + '</p>' +
            (c.lifeNote ? '<p class="rk-dim">' + esc(c.lifeNote) + '</p>' : '') +
            '<h3>技能出处</h3>' + c.skills.map(function (k) {
                return '<div class="rk-skill"><b>' + esc(k.name) + '</b><span>' + (k.from[0] === '据' ? esc(k.quote) : '「' + esc(k.quote) + '」') +
                    '<br><span class="rk-dim">' + esc(k.from) + '</span></span></div>';
            }).join('') +
            '<h3>有缘的人</h3><div class="rk-kin">' + kin(c.id).map(function (k) {
                return '<button type="button" data-go="' + esc(k.o.id) + '"><span class="rk-face" style="' + face(k.o.no) + '"></span><span><b>' + esc(k.o.name) +
                    '</b><em style="background:' + D.linkTypes[k.type].color + '">' + esc(D.linkTypes[k.type].name) + '</em><br><span class="rk-dim">' + esc(k.note) + '。' + esc(k.source) + '</span></span></button>';
            }).join('') + '</div><p class="rk-dim" style="margin-top:10px">画面：' + esc(c.scene) + '</p><div class="rk-act">' +
            (c.article ? '<a href="' + esc(c.article) + '">读' + esc(c.articleKind) + '全文</a>' : '<span class="rk-dim">本站还没有这个人的文章</span>') + '</div>';
    }

    function mark(i, scroll, smooth) {
        if (!shown.length) return;
        cur = (i + shown.length) % shown.length;
        Array.prototype.forEach.call(rail.children, function (b, j) { b.classList.toggle('on', j === cur); });
        $('rkCount').textContent = (cur + 1) + ' / ' + shown.length;
        showInfo(shown[cur]);
        if (scroll) {
            var b = rail.children[cur];
            lock = Date.now() + (smooth ? 700 : 80);
            rail.scrollTo({ left: b.offsetLeft - rail.offsetLeft - (rail.clientWidth - b.offsetWidth) / 2, behavior: smooth && !calm ? 'smooth' : 'auto' });
        }
    }

    function fill() {
        shown = D.cards.filter(function (c) { return filter === 'all' || c.camp === filter || c.alsoCamp === filter; });
        rail.innerHTML = shown.map(function (c, i) {
            return '<button type="button" data-i="' + i + '" aria-label="' + esc(c.name) + '"><img src="images/renwuka/' + pad(c.no) + '.webp" alt="' + esc(c.name) + '：' + esc(c.says) + '" width="760" height="1170" loading="lazy"></button>';
        }).join('');
        Array.prototype.forEach.call(camps.children, function (b) { b.setAttribute('aria-pressed', String(b.dataset.c === filter)); });
    }

    function go(id, quiet) {
        if (!shown.some(function (c) { return c.id === id; })) { filter = 'all'; fill(); }
        mark(shown.findIndex(function (c) { return c.id === id; }), true, false);
        if (!quiet) {
            history.replaceState(null, '', '#' + id);
            stage.scrollIntoView({ behavior: calm ? 'auto' : 'smooth' });
        }
    }

    function drawNet() {
        var on = function (l) { return (!type || l.type === type) && (!pick || l.a === pick || l.b === pick); };
        var near = {};
        D.links.filter(on).forEach(function (l) { near[l.a] = near[l.b] = true; });
        svg.innerHTML = '<defs>' + D.cards.map(function (c) {
            var n = c.no - 1;
            return '<pattern id="rkp' + c.no + '" width="1" height="1" viewBox="' + (n % 6) * 132 + ' ' + Math.floor(n / 6) * 132 + ' 132 132"><image href="images/renwuka/faces.webp" width="792" height="792"/></pattern>';
        }).join('') + '</defs>' + D.links.map(function (l) {
            var p = D.layout[l.a], q = D.layout[l.b];
            return '<line x1="' + p[0] + '" y1="' + p[1] + '" x2="' + q[0] + '" y2="' + q[1] + '" stroke="' + D.linkTypes[l.type].color + '"' + (on(l) ? '' : ' class="off"') + '/>';
        }).join('') + D.cards.map(function (c) {
            var p = D.layout[c.id];
            return '<g data-n="' + esc(c.id) + '" tabindex="0" role="button" aria-label="' + esc(c.name) + '" transform="translate(' + p[0] + ' ' + p[1] + ')"' + ((pick || type) && !near[c.id] ? ' class="off"' : '') +
                '><circle r="35" fill="' + D.camps[c.camp].color + '"/><circle r="31" fill="url(#rkp' + c.no + ')"/><text y="55">' + esc(c.name) + '</text></g>';
        }).join('');
        Array.prototype.forEach.call(legend.children, function (b) { b.setAttribute('aria-pressed', String(b.dataset.t === type)); });
        tip.textContent = pick ? by[pick].name + '：' + kin(pick).map(function (k) { return k.o.name + '（' + D.linkTypes[k.type].name + '）'; }).join('、') : '';
    }

    function hit(e) {
        var g = e.target.closest('[data-n]');
        if (!g) { pick = null; drawNet(); return; }
        if (pick === g.dataset.n) { go(pick); return; }
        pick = g.dataset.n; type = null; drawNet();
        svg.querySelector('[data-n="' + pick + '"]').focus({ preventScroll: true });
    }

    rail.addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) mark(+b.dataset.i, true, true); });
    rail.addEventListener('scroll', function () {
        clearTimeout(timer);
        timer = setTimeout(function () {
            if (Date.now() < lock) return;
            var mid = rail.scrollLeft + rail.clientWidth / 2, k = 0, d = 1e9;
            Array.prototype.forEach.call(rail.children, function (b, i) {
                var x = Math.abs(b.offsetLeft - rail.offsetLeft + b.offsetWidth / 2 - mid);
                if (x < d) { d = x; k = i; }
            });
            if (k !== cur) mark(k, false);
        }, 110);
    });
    $('rkPrev').addEventListener('click', function () { mark(cur - 1, true, true); });
    $('rkNext').addEventListener('click', function () { mark(cur + 1, true, true); });
    stage.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); mark(cur + (e.key === 'ArrowLeft' ? -1 : 1), true, true); }
    });
    camps.addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) { filter = b.dataset.c; fill(); mark(0, true, false); } });
    info.addEventListener('click', function (e) { var b = e.target.closest('[data-go]'); if (b) go(b.dataset.go); });
    $('rkGrid').addEventListener('click', function (e) { var a = e.target.closest('a'); if (a && D) { e.preventDefault(); go(a.hash.slice(1)); } });
    legend.addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) { type = type === b.dataset.t ? null : b.dataset.t; pick = null; drawNet(); } });
    svg.addEventListener('click', hit);
    svg.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); hit(e); } });
    addEventListener('hashchange', function () { var h = location.hash.slice(1); if (D && by[h]) go(h); });
    addEventListener('resize', function () { if (D) mark(cur, true, false); });

    fetch(stage.dataset.src).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (j) {
        D = j;
        D.cards.forEach(function (c) { by[c.id] = c; });
        var h = location.hash.slice(1);
        fill();
        go(by[h] ? h : 'eulji-mundeok', true);
        if (by[h]) stage.scrollIntoView();
        drawNet();
    }).catch(function () { info.innerHTML = '<p>卡片没有读出来，请刷新页面。下面的一览仍可查看。</p>'; });
})();
