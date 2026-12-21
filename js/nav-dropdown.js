/**
 * 让「工具」「闲暇」下拉在触屏设备上可点击展开。
 * 桌面鼠标仍走 CSS :hover / :focus-within，手机端（<=700px）仍按原样
 * 直接跳转总览页，这里只补 701px 以上、无 hover 能力的设备。
 */
(() => {
  const touchNav = window.matchMedia('(min-width: 701px) and (hover: none)');
  const mobile = window.matchMedia('(max-width: 700px)');
  const dropdowns = Array.from(document.querySelectorAll('.nav-dropdown'));
  if (!dropdowns.length) return;

  const buttonOf = (dd) => dd.querySelector('.dropbtn');

  const setExpanded = (dd, open) => {
    if (mobile.matches) return;
    const btn = buttonOf(dd);
    if (btn) btn.setAttribute('aria-expanded', String(open));
  };

  const close = (dd) => {
    if (dd.dataset.open !== '1') return;
    delete dd.dataset.open;
    setExpanded(dd, false);
  };

  const closeAllExcept = (keep) => dropdowns.forEach((dd) => { if (dd !== keep) close(dd); });

  dropdowns.forEach((dd) => {
    const btn = buttonOf(dd);
    if (!btn) return;

    // 鼠标悬停 / 键盘聚焦时同步 aria-expanded，避免恒为 false
    dd.addEventListener('mouseenter', () => setExpanded(dd, true));
    dd.addEventListener('mouseleave', () => { if (dd.dataset.open !== '1') setExpanded(dd, false); });
    dd.addEventListener('focusin', () => setExpanded(dd, true));
    dd.addEventListener('focusout', (e) => {
      if (!dd.contains(e.relatedTarget) && dd.dataset.open !== '1') setExpanded(dd, false);
    });

    btn.addEventListener('click', (e) => {
      if (!touchNav.matches) return;
      if (dd.dataset.open === '1') {
        // 第二次点击：允许跳转到总览页
        close(dd);
        return;
      }
      // 第一次点击：展开下拉，不跳页
      e.preventDefault();
      closeAllExcept(dd);
      dd.dataset.open = '1';
      setExpanded(dd, true);
      btn.focus();
    });
  });

  document.addEventListener('click', (e) => {
    dropdowns.forEach((dd) => { if (!dd.contains(e.target)) close(dd); });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      dropdowns.forEach(close);
    }
  });
})();
