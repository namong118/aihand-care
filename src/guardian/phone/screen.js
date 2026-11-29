// 보호자 폰 앱 화면 그리기. 계산은 logic.js, 흐름은 main.js 가 맡는다.
// 표현 원칙(docs/guardian-app.md 6-12): "활동 기록"만, 점수·판정 없이, 안 한 날은 빈칸.
// 모양은 2026-11-29 대시보드 목업(회차 화면 한 화면, 활동은 눌러서 자세히, 첫 화면은 대화거리 + 탭)을 따른다.
// 한 화면에 같은 정보를 두 번 쓰지 않는다.

import {
  compareMonth,
  monthCells,
  daysInMonth,
  monthText,
  timeText,
  orderedActivities,
  courseInfo,
  cheerText,
  radarData,
  recordText,
  activityColumns,
  homeIdea,
  findRoutine,
  routineSizeText,
  POSE_SHORT,
  dayTitle,
  talkTopic,
  favorites,
  rhythm,
  reactionByDate,
  reactionText,
  shortDate,
  REACTION_NOTE,
  josa,
} from './logic.js';
import { CATALOG, findProgramInfo } from '../../dashboard/catalog.js';
import poses from '../../data/poses.json';

/** 코스 순서 (손운동 → 가위바위보 → 숫자 기억 → 색깔손) */
const PROGRAMS = CATALOG.map((p) => p.id);

function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === null || value === undefined || value === false) continue;
    if (key.startsWith('on') && typeof value === 'function') el.addEventListener(key.slice(2).toLowerCase(), value);
    else if (key === 'class') el.className = value;
    else el.setAttribute(key, value === true ? '' : value);
  }
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    el.append(child instanceof Node ? child : String(child));
  }
  return el;
}

const DOW = ['일', '월', '화', '수', '목', '금', '토'];

function appName() {
  return h('p', { class: 'app-name' }, '손잇다 보호자');
}

// ---- 연결 화면 ----

/**
 * 코드를 직접 넣는 화면 (QR 없이 열었을 때, 연결을 지운 뒤)
 * onSubmit({ code, name }) → 문제가 있으면 안내 글자를 돌려준다
 */
export function renderConnect(root, { error = '', onSubmit, onDemo }) {
  const message = h('p', { class: 'form-msg', role: 'alert', id: 'connect-msg' }, error);
  const codeInput = h('input', {
    id: 'code',
    name: 'code',
    type: 'text',
    inputmode: 'text',
    autocomplete: 'off',
    autocapitalize: 'characters',
    spellcheck: 'false',
    maxlength: '16',
    placeholder: 'ABCD-EFGH-JKMN',
    'aria-describedby': 'connect-msg',
  });
  const nameInput = h('input', { id: 'name', name: 'name', type: 'text', autocomplete: 'off', maxlength: '12', placeholder: '예: 어머니' });

  const form = h(
    'form',
    { class: 'card form', novalidate: true },
    h('label', { for: 'code' }, '연결 코드 (12글자)'),
    codeInput,
    h('label', { for: 'name' }, '어르신 호칭 (선택)'),
    nameInput,
    message,
    h('button', { type: 'submit', class: 'btn primary' }, '연결하기'),
  );
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const problem = onSubmit({ code: codeInput.value, name: nameInput.value });
    if (problem) {
      message.textContent = problem;
      codeInput.focus();
    }
  });

  root.replaceChildren(
    h(
      'main',
      { class: 'page' },
      h('header', { class: 'top' }, h('div', {}, appName(), h('h1', {}, '보호자 연결'))),
      h(
        'p',
        { class: 'lead' },
        '스테이션 화면의 QR을 폰 카메라로 찍으면 저절로 연결돼요. QR을 찍기 어려우면 화면에 보이는 연결 코드를 넣어 주세요.',
      ),
      form,
      h('button', { type: 'button', class: 'btn', onClick: onDemo }, '예시 화면 보기'),
    ),
  );
  codeInput.focus();
}

// ---- 첫 화면 (참여 달력) ----

function statusBlock({ status, onReload }) {
  if (status === 'ok') return null;
  const text = {
    loading: '기록을 불러오는 중이에요…',
    empty: '아직 받은 활동 기록이 없어요. 스테이션에서 연결을 준비하는 중이거나, 아직 코스를 하지 않으셨을 수 있어요. 코스를 마치면 여기에 보여요.',
    error: '기록을 가져오지 못했어요. 인터넷 연결을 확인한 뒤 다시 불러와 주세요.',
    nosetup: '이 주소에서는 기록을 불러올 수 없어요 (저장소 주소가 설정되지 않았어요). 예시 화면은 볼 수 있어요.',
  }[status];
  return h(
    'div',
    { class: `card status status-${status}`, role: 'status' },
    h('p', {}, text),
    status === 'error' ? h('button', { type: 'button', class: 'btn', onClick: onReload }, '다시 불러오기') : null,
  );
}

function calendar({ month, range, counts, today, onPrev, onNext, onOpenDay, picking }) {
  const cells = monthCells(month).map((cell) => {
    if (!cell) return h('div', { class: 'day blank', 'aria-hidden': 'true' });
    const n = counts.get(cell.date) ?? 0;
    const isToday = cell.date === today;
    const label = `${month.month}월 ${cell.day}일${isToday ? ' 오늘' : ''}${n ? `, ${n}번 함께함, ${picking ? '보고서 만들기' : '기록 보기'}` : ''}`;
    const cls = ['day', n ? 'has' : '', isToday ? 'today' : ''].join(' ').trim();
    const inner = [
      h('span', { class: 'dn', 'aria-hidden': 'true' }, cell.day),
      n ? h('span', { class: 'sp', 'aria-hidden': 'true' }, '🌱', n > 1 ? h('small', {}, n) : null) : null,
    ];
    // 함께한 날만 누를 수 있다 → 회차 화면 (6-5 B). 보고서 날짜 고르기 중이면 그날 보고서
    if (n) return h('div', { role: 'listitem' }, h('button', { type: 'button', class: cls, 'aria-label': label, onClick: () => onOpenDay(cell.date) }, inner));
    return h('div', { class: cls, role: 'listitem', 'aria-label': label }, inner);
  });

  return h(
    'section',
    { class: `card${picking ? ' picking' : ''}`, 'aria-labelledby': 'cal-title' },
    h(
      'div',
      { class: 'cal-head' },
      h('button', { type: 'button', class: 'navbtn', 'aria-label': '이전 달', disabled: compareMonth(month, range.min) <= 0, onClick: onPrev }, '‹'),
      h('h2', { id: 'cal-title', 'aria-live': 'polite' }, `${month.year}년 ${month.month}월`),
      h('button', { type: 'button', class: 'navbtn', 'aria-label': '다음 달', disabled: compareMonth(month, range.max) >= 0, onClick: onNext }, '›'),
    ),
    h('div', { class: 'cal', 'aria-hidden': 'true' }, DOW.map((d, i) => h('div', { class: `dow${i === 0 ? ' sun' : ''}` }, d))),
    h('div', { class: 'cal', role: 'list', 'aria-label': `${month.month}월 달력` }, cells),
    h(
      'div',
      { class: 'cal-foot' },
      h('span', {}, '🌱 = 함께한 날'),
      h('b', {}, monthText(daysInMonth(counts, month), month, today)),
    ),
  );
}

/**
 * 첫 화면: 제목, 상태 안내, 참여 달력
 * props: { title, demo, notice, status, loadedAt, month, range, counts, today, onPrev, onNext, onReload, onSettings, onExitDemo }
 */
export function renderHome(root, props) {
  const { title, demo, notice, status, loadedAt, onReload, onSettings, onExitDemo, picking, onPickStart, onPickCancel } = props;
  const hasRecords = (demo || status === 'ok') && props.summaries.length > 0;
  const actions = h(
    'div',
    { class: 'top-actions' },
    hasRecords && !picking ? h('button', { type: 'button', class: 'btn small', onClick: onPickStart }, '보고서 받기') : null,
    demo
      ? h('button', { type: 'button', class: 'btn small', onClick: onExitDemo }, '예시 나가기')
      : [
          h('button', { type: 'button', class: 'btn small', onClick: onReload, disabled: status === 'loading' }, '새로 불러오기'),
          h('button', { type: 'button', class: 'btn small', onClick: onSettings }, '설정'),
        ],
  );
  // 보고서 날짜 고르기: 달력 위에 안내와 취소 (🌱 날짜를 누르면 그날 보고서)
  const pickBar = picking
    ? h(
        'div',
        { class: 'pick-bar', role: 'status' },
        h('p', {}, '보고서를 만들 날짜(🌱)를 눌러 주세요.'),
        h('button', { type: 'button', class: 'btn small', onClick: onPickCancel }, '취소'),
      )
    : null;

  root.replaceChildren(
    h(
      'main',
      { class: 'page' },
      h('header', { class: 'top' }, h('div', {}, appName(), h('h1', {}, title)), actions),
      demo ? h('p', { class: 'banner', role: 'note' }, '예시 화면이에요. 가상 인물 순자 님의 기록이에요.') : null,
      notice ? h('p', { class: 'banner ok', role: 'status' }, notice) : null,
      statusBlock({ status, onReload }),
      pickBar,
      calendar(props),
      demo || status === 'ok' ? homeExtras(props) : null,
      loadedAt && !demo ? h('p', { class: 'loaded-at' }, `${timeText(loadedAt)}에 불러왔어요`) : null,
    ),
  );
}


// ---- 첫 화면 아래: 오늘의 대화거리 + 탭 (좋아하시는 활동 / 반응 시간 / 참여 리듬) ----

const SVG_NS = 'http://www.w3.org/2000/svg';

/** SVG 요소 만들기 */
function svg(tag, attrs = {}, ...children) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined) el.setAttribute(k, v);
  for (const c of children.flat(Infinity)) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return el;
}

/** 활동 정보: 이름·알약 글자(catalog.js)와 색(STEP 번호) */
function programInfo(id) {
  const info = findProgramInfo(id);
  return { name: info?.name ?? '활동', tag: info?.tag ?? '', color: info ? `s${info.step}` : 's1' };
}

const nameOf = (id) => programInfo(id).name;

/** 오늘의 대화거리: 오늘 전 최근 회차 2개를 함께 보고 하나 */
function talkCard({ summaries, today, routines }) {
  const t = talkTopic(summaries, today, routines, nameOf);
  if (!t) return null;
  return h(
    'section',
    { class: 'card talk' },
    h('div', { class: 'card-head' }, h('h2', {}, '오늘의 대화거리'), h('span', { class: 'sub-note' }, `${t.source} 기록에서`)),
    h('p', { class: 'talk-text' }, t.text),
  );
}

/** 꺾은선 (반응 시간): 점에 손을 대면 날짜·초. 세로축 글자에 단위 "(초)" */
function lineChart(points, color, title) {
  const W = 340;
  const H = 150;
  const m = { l: 62, r: 14, t: 18, b: 26 };
  const secs = points.map((p) => p.ms / 1000);
  const min = Math.max(0, Math.floor(Math.min(...secs) * 2) / 2 - 0.5);
  const max = Math.ceil(Math.max(...secs) * 2) / 2 + 0.5;
  const y = (v) => m.t + (H - m.t - m.b) * (1 - (v - min) / (max - min));
  const x = (i) => m.l + ((W - m.l - m.r) * i) / Math.max(points.length - 1, 1);
  const last = points.length - 1;
  const fg = `var(--${color}-fg)`;

  const tip = h('span', { class: 'tip', hidden: true });
  const show = (i) => {
    tip.hidden = false;
    tip.textContent = `${shortDate(points[i].date)} · ${reactionText(points[i].ms)}`;
    tip.style.left = `${(x(i) / W) * 100}%`;
    tip.style.top = `${(y(secs[i]) / H) * 100}%`;
  };
  const hide = () => (tip.hidden = true);

  const hits = secs.map((v, i) => {
    const r = svg('rect', { x: x(i) - 18, y: 0, width: 36, height: H, class: 'hit', tabindex: '0', 'aria-label': `${shortDate(points[i].date)} ${reactionText(points[i].ms)}` });
    r.addEventListener('mouseenter', () => show(i));
    r.addEventListener('focus', () => show(i));
    r.addEventListener('click', () => show(i));
    r.addEventListener('mouseleave', hide);
    r.addEventListener('blur', hide);
    return r;
  });
  const chart = svg(
    'svg',
    { viewBox: `0 0 ${W} ${H}`, width: '100%', role: 'img', 'aria-label': `${title}: ${points.map((p) => `${shortDate(p.date)} ${reactionText(p.ms)}`).join(', ')}` },
    [min, max].map((t) => [
      svg('line', { x1: m.l, x2: W - m.r, y1: y(t), y2: y(t), class: 'grid-line' }),
      svg('text', { x: m.l - 6, y: y(t) + 5, 'text-anchor': 'end', class: 't-axis' }, `${t.toFixed(1)}(초)`),
    ]),
    svg('polyline', { points: secs.map((v, i) => `${x(i)},${y(v)}`).join(' '), class: 'trend-line', style: `stroke:${fg}` }),
    secs.map((v, i) => svg('circle', { cx: x(i), cy: y(v), r: i === last ? 6 : 4, class: 'trend-dot', style: `stroke:${fg};fill:${i === last ? fg : 'var(--surface)'}` })),
    [0, last]
      .filter((i, k, arr) => arr.indexOf(i) === k)
      .map((i) => svg('text', { x: x(i), y: H - 4, 'text-anchor': i === 0 && last > 0 ? 'start' : 'end', class: 't-axis' }, shortDate(points[i].date))),
    hits,
  );
  return h('div', { class: 'trend' }, chart, tip);
}

/** 탭 블록: 좋아하시는 활동 / 반응 시간 / 참여 리듬 (늘 하나가 열려 있다) */
function insightTabs({ summaries, today, insTab, onInsTab, trendProgram, onTrend }) {
  const tabsDef = [
    ['fav', '좋아하시는 활동'],
    ['trend', '반응 시간'],
    ['rhythm', '참여 리듬'],
  ];
  const cur = tabsDef.some(([id]) => id === insTab) ? insTab : 'fav';
  const tabs = h(
    'div',
    { class: 'seg', role: 'tablist', 'aria-label': '함께 보면 좋은 것' },
    tabsDef.map(([id, label]) =>
      h('button', { type: 'button', role: 'tab', class: 'seg-btn', id: `ins-${id}`, 'aria-selected': String(cur === id), 'aria-controls': 'ins-panel', onClick: () => onInsTab(id) }, label),
    ),
  );

  let body;
  if (cur === 'fav') {
    const f = favorites(summaries, today, PROGRAMS);
    const top = f.again[0];
    const most = Math.max(1, ...f.counts.map((c) => c.count));
    body = [
      h('p', { class: 'sub-note' }, '최근 한 달'),
      h(
        'p',
        { class: 'ins-line' },
        top ? `${nameOf(top.program)}${josa(nameOf(top.program), '을', '를')} 스스로 한 번 더 하신 날이 ${top.days}번 있어요. 좋아하시는 활동일 수 있어요.` : '"한 번 더 하기"를 고르시면 여기에 보여 드려요.',
      ),
      h(
        'div',
        { class: 'hbars', role: 'list', 'aria-label': '최근 한 달 활동별 한 횟수' },
        h('p', { class: 'sub-note' }, '활동별 한 횟수 ("한 번 더 하기" 포함)'),
        f.counts.map((c) => {
          const info = programInfo(c.program);
          return h(
            'div',
            { class: 'hbar', role: 'listitem' },
            h('span', { class: 'hb-name' }, info.name),
            h('span', { class: 'hb-track' }, h('i', { style: `width:${(100 * c.count) / most}%;background:var(--${info.color}-fg)` })),
            h('b', {}, `${c.count}번`),
          );
        }),
      ),
    ];
  } else if (cur === 'trend') {
    const tp = PROGRAMS.includes(trendProgram) ? trendProgram : PROGRAMS[0];
    const info = programInfo(tp);
    const points = reactionByDate(summaries, tp);
    body = [
      h(
        'div',
        { class: 'chips', role: 'group', 'aria-label': '활동 고르기' },
        PROGRAMS.map((id) => {
          const pi = programInfo(id);
          return h('button', { type: 'button', class: `chip ${pi.color}`, 'aria-pressed': String(id === tp), onClick: () => onTrend(id) }, pi.name);
        }),
      ),
      points.length
        ? [h('p', { class: 'sub-note' }, `평균 반응 시간 (최근 ${points.length}일)`), lineChart(points, info.color, `${info.name} 평균 반응 시간`), h('p', { class: 'sub-note' }, REACTION_NOTE[tp] ?? '')]
        : h('p', { class: 'ins-line' }, '이 활동의 반응 시간 기록이 아직 없어요.'),
    ];
  } else {
    const r = rhythm(summaries, today);
    const most = Math.max(1, ...r.byDow);
    body = [
      h('p', { class: 'sub-note' }, '최근 8주 · 요일별 함께한 횟수'),
      r.top.length ? h('p', { class: 'ins-line' }, `주로 ${r.top.join('·')}요일 ${r.when}에 함께하세요.`) : h('p', { class: 'ins-line' }, '최근 8주 기록이 아직 없어요.'),
      h(
        'div',
        { class: 'dows', role: 'img', 'aria-label': `요일별 함께한 횟수: ${r.byDow.map((n, i) => `${DOW[i]} ${n}번`).join(', ')}` },
        r.byDow.map((n, i) =>
          h(
            'div',
            { class: 'dow-col' },
            h('span', { class: 'dow-wrap' }, h('i', { class: `dow-bar${n && n === Math.max(...r.byDow) ? ' top' : ''}`, style: `height:${(100 * n) / most}%` })),
            h('span', { class: `dow-lab${i === 0 ? ' sun' : ''}` }, DOW[i]),
          ),
        ),
      ),
      r.avgMinutes ? h('p', { class: 'sub-note' }, `한 번에 평균 ${r.avgMinutes}분이에요. 통화나 방문 시간을 정할 때 참고해 보세요.`) : null,
    ];
  }
  return h('section', { class: 'card ins' }, tabs, h('div', { class: 'ins-panel', id: 'ins-panel', role: 'tabpanel', 'aria-labelledby': `ins-${cur}` }, body));
}

/** 달력 아래: 오늘의 대화거리 + 탭 블록 (기록이 있을 때만) */
function homeExtras(props) {
  if (!props.summaries.length) return null;
  return [talkCard(props), insightTabs(props)];
}

// ---- 설정 ----

/** 설정: 호칭 바꾸기, 연결 해제 */
export function renderSettings(root, { conn, codeText, saved, onSaveName, onDisconnect, onBack }) {
  const nameInput = h('input', { id: 'name', type: 'text', autocomplete: 'off', maxlength: '12', value: conn.name, placeholder: '예: 어머니' });
  const nameForm = h(
    'form',
    { class: 'card form' },
    h('h2', {}, '호칭'),
    h('label', { for: 'name' }, '화면 제목에 보일 어르신 호칭 (이 폰에만 저장돼요)'),
    nameInput,
    saved ? h('p', { class: 'form-msg ok', role: 'status' }, '저장했어요') : null,
    h('button', { type: 'submit', class: 'btn primary' }, '호칭 저장'),
  );
  nameForm.addEventListener('submit', (e) => {
    e.preventDefault();
    onSaveName(nameInput.value);
  });

  root.replaceChildren(
    h(
      'main',
      { class: 'page' },
      h('header', { class: 'top' }, h('div', {}, appName(), h('h1', {}, '설정')), h('button', { type: 'button', class: 'btn small', onClick: onBack }, '← 기록으로')),
      nameForm,
      h(
        'section',
        { class: 'card' },
        h('h2', {}, '연결'),
        h('p', {}, '연결 코드 ', h('b', { class: 'code' }, codeText)),
        h('p', { class: 'sub' }, '연결을 해제하면 이 폰에서 코드가 지워져요. 다시 보려면 QR을 다시 찍거나 코드를 넣어 주세요. 스테이션 쪽 연결까지 끊으려면 이용하시는 곳에 말씀해 주세요.'),
        h('button', { type: 'button', class: 'btn danger', onClick: onDisconnect }, '연결 해제'),
      ),
    ),
  );
}


// ---- 회차 화면 (2026-11-29 대시보드 목업) ----
// 첫 화면: 회차 정보 → 응원 문구 → 방사형 (활동 이름을 누르면 그 활동 화면)
// 활동 화면: 활동 칩 → 제목 → 막대 + 숫자 칸 → (손운동) 루틴 탭 → 함께 해 볼 거리. 회차 정보·응원 문구·회차 탭은 숨긴다

const POSE_CODE = Object.fromEntries(poses.map((p) => [p.name, p.code]));

/** 회차 정보 칸: 시작 시간, 걸린 시간, (있을 때만) 난이도·진행 속도. 이름은 노션 태그처럼 연한 무채색 둥근 바탕 */
function infoCard(course) {
  return h(
    'section',
    { class: 'card info' },
    h(
      'dl',
      { class: 'info-grid' },
      courseInfo(course).map((r) => h('div', { class: 'kv' }, h('dt', { class: 'k' }, r.label), h('dd', {}, r.value))),
    ),
    course.finished ? null : h('span', { class: 'badge' }, '중간에 마침'),
  );
}

/** 응원 문구 블록 */
function cheerCard(course) {
  const c = cheerText(course, nameOf);
  return h(
    'section',
    { class: 'card cheer' },
    h('p', { class: 'cheer-title' }, c.title),
    c.fact ? h('p', { class: 'cheer-fact' }, c.fact) : null,
    c.close ? h('p', { class: 'cheer-close' }, c.close) : null,
  );
}

/**
 * 방사형 (6-9 B): 축 = 활동 4개, 끝값 5 (손운동은 5칸으로 환산, logic.js toFive).
 * 활동 이름은 HTML 버튼(박스)이고 누르면 그 활동 화면. 기록 글자는 박스 아래
 */
function radarCard(acts, onOpen) {
  const { values, max } = radarData(acts);
  const W = 340;
  const H = 290;
  const cx = W / 2;
  const cy = H / 2;
  const R = 58; // 옆 이름 버튼(카드 양 끝에 붙임)과 겹치지 않는 크기
  const ang = acts.map((_, i) => ((-90 + (360 / acts.length) * i) * Math.PI) / 180);
  const pt = (r, i) => [cx + r * Math.cos(ang[i]), cy + r * Math.sin(ang[i])];
  const ring = (f) => ang.map((_, i) => pt(R * f, i).join(',')).join(' ');
  const chart = svg(
    'svg',
    { viewBox: `0 0 ${W} ${H}`, width: '100%', role: 'img', 'aria-label': `활동별 완료 수: ${acts.map((a) => `${nameOf(a.program)} ${recordText(a).short}`).join(', ')}` },
    Array.from({ length: max }, (_, k) => svg('polygon', { points: ring((k + 1) / max), class: 'radar-ring' })),
    ang.map((_, i) => {
      const [x, y] = pt(R, i);
      return svg('line', { x1: cx, y1: cy, x2: x, y2: y, class: 'radar-ring' });
    }),
    svg('polygon', { points: values.map((v, i) => pt((R * v) / max, i).join(',')).join(' '), class: 'radar-shape' }),
    values.map((v, i) => {
      const [x, y] = pt((R * v) / max, i);
      return svg('circle', { cx: x, cy: y, r: 6, class: 'radar-dot', style: `fill:var(--${programInfo(acts[i].program).color}-fg)` });
    }),
  );
  const labels = acts.map((a, i) => {
    const info = programInfo(a.program);
    const [x, y] = pt(R + 16, i);
    const cos = Math.cos(ang[i]);
    const sin = Math.sin(ang[i]);
    // 위·아래 이름은 꼭짓점 위·아래 가운데, 옆 이름은 카드 끝에 붙인다 (폰 폭에서 밖으로 나가지 않게)
    const top = `top:${(y / H) * 100}%`;
    const place =
      Math.abs(cos) < 0.3
        ? `left:${(x / W) * 100}%;${top};transform:${sin < 0 ? 'translate(-50%,-100%)' : 'translate(-50%,0)'}`
        : `${cos > 0 ? 'right' : 'left'}:0;${top};transform:translateY(-50%)`;
    const off = a.status !== 'played';
    const record = recordText(a);
    const name = off
      ? h('span', { class: 'r-name off' }, info.name)
      : !onOpen
        ? h('span', { class: `r-name ${info.color} static` }, info.name)
        : h('button', { type: 'button', class: `r-name ${info.color}`, 'aria-label': `${info.name}, ${record.long}, 자세히 보기`, onClick: () => onOpen(a.program) }, `${info.name} ›`);
    return h('div', { class: 'r-label', style: place }, name, h('small', { 'aria-hidden': off ? null : 'true' }, record.short));
  });
  return h(
    'section',
    { class: 'card radar-card' },
    h('h2', {}, '활동별 완료 수'),
    h('div', { class: 'radar' }, chart, labels),
    h('p', { class: 'sub-note' }, `바깥 선까지 = 그 활동을 모두 완료 (손운동은 동작 수를 5칸으로 나눠요).${onOpen ? ' 활동 이름을 누르면 자세히 볼 수 있어요.' : ''}`),
  );
}

/**
 * 막대 + 숫자 칸 (흰 블록 하나): 막대는 숫자 칸 바로 위, 같은 순서·같은 너비.
 * 세로 끝 = 전체 수, 그 높이에 회색 점선 기준선 (첫 막대 왼쪽 끝 ~ 마지막 막대 오른쪽 끝). 이름 글자는 두지 않는다 (아래 "전체" 칸과 같은 정보)
 */
function columnsCard(activity, color) {
  const cols = activityColumns(activity);
  const total = activity.total ?? 0;
  const unit = activity.program === 'step4-coach' ? '동작' : '문제';
  const plot = h(
    'div',
    { class: `vplot ${color}`, style: `--n:${cols.length}`, 'aria-hidden': 'true' },
    h('span', { class: 'vref' }),
    cols.map((c) => h('div', { class: 'vcol' }, c.value > 0 ? h('i', { class: `vbar k-${c.kind}`, style: `height:${total ? (100 * c.value) / total : 0}%` }) : null)),
  );
  return h(
    'section',
    { class: 'card sumblock' },
    h('div', { class: 'vchart', role: 'img', 'aria-label': `전체 ${total}${unit} 중 ${cols.slice(1).map((c) => `${c.label} ${c.value}`).join(', ')}` }, plot),
    h(
      'div',
      { class: 'stats', style: `--n:${cols.length}` },
      cols.map((c) => h('div', { class: 'stat' }, h('b', {}, c.value), h('span', {}, c.label))),
    ),
  );
}

/** 손 그림 (core/robot/mock.js handSvg 와 같은 모양, 작게). 펴진 손가락 = 활동 색, 접힌 손가락 = 옅은 색 */
function hand(code, color) {
  const xs = [18, 58, 98, 138, 178];
  return svg(
    'svg',
    { viewBox: '0 0 228 250', 'aria-hidden': 'true' },
    [...code].map((b, i) => {
      const up = b === '1';
      const hh = up ? 110 : 34;
      return svg('rect', { x: xs[i], y: 150 - hh + (i === 0 ? 30 : 0), width: 32, height: hh, rx: 16, style: `fill:var(--${color}-${up ? 'fg' : 'bg'});stroke:var(--fg);stroke-width:6` });
    }),
    svg('rect', { x: 10, y: 140, width: 208, height: 100, rx: 24, style: 'fill:var(--surface);stroke:var(--fg);stroke-width:6' }),
  );
}

/** 손운동 루틴 블록: 루틴이 둘 이상이면 탭으로 하나씩, 하나면 탭 없이 */
function routineCard(activity, routines, current, onRoutine, color) {
  const list = (activity.routines ?? []).map((id) => findRoutine(id, routines)).filter(Boolean);
  if (!list.length) return null;
  const r = list.find((x) => x.id === current) ?? list[0];
  const many = list.length > 1;
  return h(
    'section',
    { class: 'card routine' },
    h('div', { class: 'card-head' }, h('h3', {}, many ? `루틴 ${list.length}개` : '루틴'), many ? null : h('span', { class: 'sub-note' }, r.title)),
    many
      ? h(
          'div',
          { class: 'seg', role: 'tablist', 'aria-label': '이날 한 루틴' },
          list.map((x) => h('button', { type: 'button', role: 'tab', class: 'seg-btn', id: `rt-${x.id}`, 'aria-selected': String(x.id === r.id), 'aria-controls': 'rt-panel', onClick: () => onRoutine(x.id) }, x.title)),
        )
      : null,
    h(
      'div',
      { class: 'rt-panel', id: 'rt-panel', role: many ? 'tabpanel' : null, 'aria-labelledby': many ? `rt-${r.id}` : null },
      h('div', { class: 'card-head' }, h('p', { class: 'sub-note' }, r.description ?? ''), h('span', { class: 'sub-note nowrap' }, routineSizeText(r))),
      h(
        'div',
        { class: 'motions', role: 'list' },
        r.steps.map((st) => h('div', { class: 'motion', role: 'listitem' }, hand(POSE_CODE[st.pose] ?? '00000', color), POSE_SHORT[st.pose] ?? st.pose)),
      ),
    ),
  );
}

/** 함께 해 볼 거리 */
function ideaCard(activity) {
  const idea = homeIdea(activity);
  if (!idea) return null;
  return h('section', { class: 'card idea' }, h('h3', {}, '함께 해 볼 거리'), h('p', { class: 'idea-main' }, idea.main), h('p', { class: 'idea-how' }, idea.how));
}

/** 활동 화면 */
function activityView(course, program, { routines, routine, onOpen, onRoutine }) {
  const acts = orderedActivities(course);
  const a = acts.find((x) => x.program === program);
  const info = programInfo(program);
  const chips = h(
    'div',
    { class: 'act-chips', role: 'group', 'aria-label': '활동 고르기' },
    h('button', { type: 'button', class: 'chip', onClick: () => onOpen(null) }, '‹ 전체'),
    acts.map((x) => {
      const pi = programInfo(x.program);
      return h('button', { type: 'button', class: `chip ${pi.color}`, 'aria-pressed': String(x.program === program), disabled: x.status !== 'played', onClick: () => onOpen(x.program) }, pi.name);
    }),
  );
  return [
    chips,
    h('div', { class: 'act-head' }, h('h2', {}, info.tag ? h('span', { class: `pill ${info.color}` }, info.tag) : null, info.name), h('p', { class: 'act-long' }, recordText(a).long)),
    columnsCard(a, info.color),
    program === 'step4-coach' ? routineCard(a, routines, routine, onRoutine, info.color) : null,
    ideaCard(a),
  ];
}

/**
 * 회차 화면: 날짜를 누르면 열린다 (6-5 B 새 화면)
 * props: { title, courses(먼저 한 것부터), index, routines, demo, open(활동 id | null), routine, onTab(i), onOpen(id | null), onRoutine(id), onBack }
 */
export function renderDay(root, { title, courses, index, routines, demo, open, routine, onTab, onOpen, onRoutine, onBack, onReport }) {
  const i = Math.min(index, courses.length - 1);
  const course = courses[i];
  const acts = course ? orderedActivities(course) : [];
  const openAct = course && open ? acts.find((a) => a.program === open && a.status === 'played') : null;

  // 회차 탭 (6-4 A): 하루 2번 이상일 때만, 첫 화면에서만. 고른 탭은 바탕·굵기로 구분 (색만으로 아님)
  const tabs =
    courses.length > 1 && !openAct
      ? h(
          'div',
          { class: 'tabs', role: 'tablist', 'aria-label': '이날의 회차' },
          courses.map((c, j) =>
            h(
              'button',
              {
                type: 'button',
                role: 'tab',
                class: 'tab',
                id: `tab-${j}`,
                'aria-selected': String(j === i),
                tabindex: j === i ? '0' : '-1',
                onClick: () => onTab(j),
                onKeydown: (e) => {
                  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                    e.preventDefault();
                    onTab((j + (e.key === 'ArrowRight' ? 1 : -1) + courses.length) % courses.length, true);
                  }
                },
              },
              timeText(c.startedAt) || `${j + 1}번째`,
            ),
          ),
        )
      : null;

  let body;
  if (!course) body = h('section', { class: 'card' }, h('p', {}, '이날의 기록을 찾지 못했어요.'));
  else if (openAct) body = activityView(course, openAct.program, { routines, routine, onOpen, onRoutine });
  else body = [tabs, infoCard(course), cheerCard(course), radarCard(acts, onOpen)];

  root.replaceChildren(
    h(
      'main',
      { class: 'page day-page' },
      h(
        'header',
        { class: 'top' },
        h('div', {}, appName(), h('h1', {}, title)),
        h(
          'div',
          { class: 'top-actions' },
          course && !openAct ? h('button', { type: 'button', class: 'btn small', onClick: onReport }, '보고서 받기') : null,
          h('button', { type: 'button', class: 'btn small', onClick: onBack }, '← 달력'),
        ),
      ),
      demo ? h('p', { class: 'banner', role: 'note' }, '예시 화면이에요. 가상 인물 순자 님의 기록이에요.') : null,
      body,
    ),
  );
}

// ---- 날짜별 보고서 (인쇄 → PDF로 저장) ----
// 새 패키지 없이 브라우저 인쇄(window.print)로 PDF 를 만든다. 인쇄 모양은 phone.css 의 @media print.
// 내용은 회차 화면과 같은 기록·같은 문장 틀 (AI 없음). 탭 대신 모두 펼쳐서 보여 준다.

/** 손운동 루틴 모두 펼치기 (보고서용: 탭 없이 루틴마다 손 그림) */
function routineList(activity, routines, color) {
  const list = (activity.routines ?? []).map((id) => findRoutine(id, routines)).filter(Boolean);
  if (!list.length) return null;
  return h(
    'section',
    { class: 'card routine' },
    h('h3', {}, list.length > 1 ? `루틴 ${list.length}개` : '루틴'),
    list.map((r) =>
      h(
        'div',
        { class: 'rt-panel' },
        h('div', { class: 'card-head' }, h('b', {}, r.title), h('span', { class: 'sub-note nowrap' }, routineSizeText(r))),
        h('div', { class: 'motions', role: 'list' }, r.steps.map((st) => h('div', { class: 'motion', role: 'listitem' }, hand(POSE_CODE[st.pose] ?? '00000', color), POSE_SHORT[st.pose] ?? st.pose))),
      ),
    ),
  );
}

/** 보고서 한 회차: 회차 정보 → 응원 문구 → 방사형 → 활동마다 (막대·숫자 칸, 루틴, 함께 해 볼 거리) */
function reportCourse(course, routines, label) {
  const acts = orderedActivities(course);
  return h(
    'section',
    { class: 'report-course' },
    label ? h('h2', { class: 'report-course-title' }, label) : null,
    infoCard(course),
    cheerCard(course),
    radarCard(acts, null),
    acts.map((a) => {
      const info = programInfo(a.program);
      if (a.status !== 'played')
        return h('section', { class: 'report-act' }, h('h3', {}, info.tag ? h('span', { class: `pill ${info.color}` }, info.tag) : null, info.name), h('p', { class: 'sub-note' }, recordText(a).long));
      return h(
        'section',
        { class: 'report-act' },
        h('h3', {}, info.tag ? h('span', { class: `pill ${info.color}` }, info.tag) : null, info.name, h('span', { class: 'act-long' }, recordText(a).long)),
        columnsCard(a, info.color),
        a.program === 'step4-coach' ? routineList(a, routines, info.color) : null,
        ideaCard(a),
      );
    }),
  );
}

/**
 * 날짜별 보고서 화면. 위 도구 줄(화면에만)과 보고서 본문(인쇄되는 부분).
 * props: { name(호칭), date, courses(먼저 한 것부터), routines, createdAt(만든 날 'YYYY-MM-DD'), demo, onPrint, onBack }
 */
export function renderReport(root, { name, date, courses, routines, createdAt, demo, onPrint, onBack }) {
  const many = courses.length > 1;
  root.replaceChildren(
    h(
      'main',
      { class: 'page report-page' },
      h(
        'div',
        { class: 'report-tools no-print' },
        h('div', { class: 'top' }, h('div', {}, appName(), h('h1', {}, '보고서')), h('button', { type: 'button', class: 'btn small', onClick: onBack }, '← 돌아가기')),
        h('button', { type: 'button', class: 'btn primary', onClick: onPrint }, 'PDF로 저장하기'),
        h(
          'p',
          { class: 'sub-note' },
          '인쇄 창이 열리면 프린터를 "PDF로 저장"으로 고르세요. 아이폰은 공유 버튼 → 프린트 → 미리보기를 두 손가락으로 벌리면 PDF로 저장할 수 있어요. 파일에는 어르신 호칭과 활동 기록이 담겨 있으니 보낼 때 받는 분을 확인해 주세요.',
        ),
        demo ? h('p', { class: 'banner', role: 'note' }, '예시 화면이에요. 가상 인물 순자 님의 기록이에요.') : null,
      ),
      h(
        'article',
        { class: 'report' },
        h(
          'header',
          { class: 'report-head' },
          h('p', { class: 'app-name' }, '손잇다 활동 기록'),
          h('h1', {}, `${name ? `${name} · ` : ''}${dayTitle(date)}`),
          h('p', { class: 'sub-note' }, `이날 ${courses.length}번 함께하셨어요 · ${createdAt} 만듦`),
        ),
        courses.map((c, i) => reportCourse(c, routines, many ? `${i + 1}번째 · ${timeText(c.startedAt)}` : null)),
        h('footer', { class: 'report-foot' }, '손잇다는 교육·체험용 활동 도구예요. 이 기록은 함께한 활동을 센 것이고, 진단이나 평가가 아니에요.'),
      ),
    ),
  );
}
