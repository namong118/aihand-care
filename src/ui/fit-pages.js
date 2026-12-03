// 7인치 화면(1280×720)에서 스크롤 없이 보이게: 목록이 화면 아래로 넘치면 들어가는 만큼만 보여 주고
// [‹ 이전] 1 / 3 [다음 ›] 버튼으로 넘긴다 (2026-12-03 A, 라즈베리파이에서 스크롤이 생긴 화면들).
//
// 글꼴(라즈베리파이 Noto Sans CJK KR, PC IBM Plex Sans KR)마다 글자 높이가 달라서, 몇 개씩 보일지를
// 숫자로 정하지 않고 화면에 붙인 뒤 실제 높이를 재서 나눈다. 넘치지 않으면 버튼을 그리지 않는다.
//
//   const list = h('div', {}, rows);
//   const nav = h('div');
//   container.append(..., list, nav);           // 먼저 화면에 붙인다
//   fitPages([...list.children], nav);
//
// 개발자 입력 영역(키오스크가 아닐 때 아래에 붙음)은 재지 않는다: 화면 칸(.layout, .settings-wrap)의 아래 끝만 본다.

import { h, button } from './components.js';

/** 화면 아래 끝에서 남겨 둘 여백(px) */
const SAFE = 8;

/**
 * @param items   나눌 요소 목록. 이미 화면에 붙어 있고, 위에서 아래로 차례로 놓여 있어야 한다
 * @param navHost 넘김 버튼을 둘 빈 요소 (목록 아래)
 * @param o.root  넘치는지 볼 칸 (없으면 items[0] 이 들어 있는 .layout 또는 .settings-wrap)
 * @returns { refit() } 내용 높이가 바뀌었을 때 다시 나누기
 */
export function fitPages(items, navHost, { root = null } = {}) {
  const box = root ?? items[0]?.closest('.layout, .settings-wrap');
  let pages = [];
  let page = 0;

  function show() {
    const [from, to] = pages[page];
    items.forEach((el, i) => {
      el.style.display = i >= from && i <= to ? '' : 'none';
    });
    navHost.replaceChildren(nav());
  }

  function nav() {
    return h(
      'div',
      { class: 'fit-nav', role: 'group', 'aria-label': '쪽 넘기기' },
      button('‹ 이전', () => go(-1), { variant: 'secondary', disabled: page === 0 }),
      h('span', { class: 'fit-nav-count' }, `${page + 1} / ${pages.length}쪽`),
      button('다음 ›', () => go(1), { variant: 'secondary', disabled: page === pages.length - 1 }),
    );
  }

  function go(step) {
    page = Math.min(Math.max(page + step, 0), pages.length - 1);
    show();
  }

  /** 칸 아래 끝이 화면 아래를 넘는 길이 (px). 넘지 않으면 0 이하 */
  function overflow() {
    return box.getBoundingClientRect().bottom + window.scrollY - window.innerHeight + SAFE;
  }

  function fit() {
    if (!box || items.length === 0 || !items[0].isConnected) return;
    const firstShown = pages.length > 0 ? pages[page][0] : 0;
    items.forEach((el) => (el.style.display = ''));
    navHost.replaceChildren();
    pages = [[0, items.length - 1]];
    page = 0;
    if (overflow() <= 0) return;

    // 넘김 버튼을 먼저 붙여 그 높이까지 잰다
    pages = [[0, 0], [1, 1]];
    navHost.replaceChildren(nav());
    const over = overflow();
    const rects = items.map((el) => el.getBoundingClientRect());
    const limit = rects[rects.length - 1].bottom - over; // 목록이 여기까지만 내려와야 한다
    const budget = Math.max(limit - rects[0].top, 1);

    pages = [];
    for (let s = 0; s < items.length; ) {
      let e = s;
      while (e + 1 < items.length && rects[e + 1].bottom - rects[s].top <= budget) e++;
      pages.push([s, e]);
      s = e + 1;
    }
    page = Math.max(0, pages.findIndex(([from, to]) => firstShown >= from && firstShown <= to));
    show();
  }

  fit();
  // 웹 글꼴이 늦게 들어오면 글자 높이가 바뀐다
  document.fonts?.ready.then(() => {
    if (items[0]?.isConnected) fit();
  });
  return { refit: fit };
}
