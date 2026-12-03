// 결과 화면 (#8): 날짜별 코스 기록, 활동별 모아 보기, 반응 시간 변화, 회차별 기록·CSV 내보내기.
// ctx.log 에 쌓인 기록과 코스 진행 정보(course-store)만 읽는다. 프로그램 내부 상태는 읽지 않는다.
// 수치는 "활동 기록"으로만 표시한다. 점수·비율·판정처럼 보이는 표현과 손 유지 시간은 넣지 않는다.
// 묶기·계산은 course-logic.js (테스트 있음), 여기서는 그리기만 한다.

import { h, button, seconds } from '../ui/components.js';
import { headButton } from '../ui/page.js';
import { fitPages } from '../ui/fit-pages.js';
import { summarize, downloadCSV } from '../core/log.js';
import { CATALOG, CHALLENGES, findProgramInfo } from './catalog.js';
import { groupByDay, filterDaysByUser, reactionTrend, challengeText, GUEST, WHO, TIME_ZONE } from './course-logic.js';
import { activityText } from './course.js';

/** 위쪽 탭: 보는 방법 */
const VIEWS = [
  { id: 'days', label: '날짜별 기록' },
  { id: 'programs', label: '활동별 모아 보기' },
  { id: 'reaction', label: '반응 시간 변화' },
  { id: 'rounds', label: '회차별 기록' },
];

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

/** 'YYYY-MM-DD' → '11월 13일 (목)'. 날짜가 없으면 '날짜 모름' */
function dateText(date) {
  if (!date) return '날짜 모름';
  const [y, m, d] = date.split('-').map(Number);
  const weekday = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${m}월 ${d}일 (${weekday})`;
}

/** ISO 시각 → '오후 2:05' (스테이션 현지 시간) */
function timeText(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return new Intl.DateTimeFormat('ko-KR', { timeZone: TIME_ZONE, hour: 'numeric', minute: '2-digit' }).format(d);
}

/** ISO 시각 → '11/13 14:05' (회차별 기록 표) */
function shortTime(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(d);
  const get = (type) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('month')}/${get('day')} ${get('hour')}:${get('minute')}`;
}

function programName(id) {
  const info = findProgramInfo(id);
  return info ? info.title : (id ?? '-');
}

function programTitle(id) {
  return findProgramInfo(id)?.title ?? id ?? '-';
}

/** 기록이 하나라도 있는 도전 활동만 (도전 활동은 코스 밖에서 가끔 하므로, 안 한 활동 줄은 그리지 않는다) */
function playedChallenges(records, also = null) {
  const ids = new Set(records.map((r) => r.program));
  return CHALLENGES.filter((c) => ids.has(c.id) || c.id === also);
}

/** 기록 한 건의 "완료 4 / 5 · 건너뛴 문제 1". 도전 활동은 "2단계 · 3번 만에 찾음"처럼 (challengeText) */
function recordText(r) {
  const challenge = challengeText(r);
  const parts = challenge ? [challenge] : [`완료 ${r.done} / ${r.total}`];
  if (!challenge && (r.skipped ?? 0) > 0) parts.push(`건너뛴 문제 ${r.skipped}`);
  if (r.detail?.findStart) parts.unshift('나의 시작 찾기');
  return parts.join(' · ');
}

/**
 * 회차 기록의 "자세히" 칸. 기록(detail)에 남은 값만 읽는다.
 * STEP 4: 동작을 마친 방식 (손 인식 / 버튼 / 건너뜀)
 */
function detailText(r) {
  if (r.program === 'step4-coach') {
    const m = r.detail?.methods;
    if (!m) return '-';
    return `손 인식 ${m.detected ?? 0} · 버튼 ${m.manual ?? 0} · 건너뜀 ${m.skipped ?? 0}`;
  }
  const text = challengeText(r);
  if (r.detail?.findStart) return text ? `나의 시작 찾기 · ${text}` : '나의 시작 찾기';
  return text ?? '-';
}

function table(headers, rows, props = {}) {
  return h(
    'div',
    { class: 'table-wrap' },
    h(
      'table',
      props,
      h('thead', {}, h('tr', {}, headers.map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, rows),
    ),
  );
}

function empty() {
  return h('p', {}, '아직 기록이 없어요. 홈에서 활동을 해 보세요.');
}

// ---- 날짜별 기록 ----

/** 코스를 한 분: 호칭, 손님이면 "손님", 로그인 기능 전 코스는 null(표시 안 함), 지운 분은 따로 (#82) */
function whoOf(summary, names) {
  if (summary.who === WHO.guest) return '손님';
  if (summary.who !== WHO.user) return null;
  return names.get(summary.userId) ?? '등록이 지워진 분';
}

/**
 * 코스 한 번: 제목 줄(날짜·시각·하신 분·마침 여부·한 활동 수) + 활동별 기록.
 * 7인치에서 스크롤 없이 쪽으로 넘기므로 접지 않고 한 덩어리로 둔다 (2026-12-03, 예전에는 접고 펴는 칸)
 */
function courseBlock(summary, date, names = new Map()) {
  const who = whoOf(summary, names);
  const played = summary.activities.filter((a) => a.status === 'played').length;
  const end = summary.finished ? '끝까지 함' : '중간에 마침';
  return h(
    'section',
    { class: 'result-course' },
    h(
      'p',
      { class: 'result-course-head' },
      h('span', { class: 'result-course-title' }, `${dateText(date)} · 코스 · ${timeText(summary.startedAt)} 시작${who ? ` · ${who}` : ''}`),
      h('span', { class: 'result-course-meta' }, `활동 ${summary.activities.length}개 중 ${played}개 함 · ${end}`),
    ),
    table(
      ['순서', '활동', '기록', '평균 반응 시간'],
      summary.activities.map((a) =>
        h(
          'tr',
          { class: `course-row is-${a.status}` },
          h('td', {}, `${a.order}번째`),
          h('td', {}, programTitle(a.program)),
          h('td', {}, activityText(a)),
          h('td', {}, a.status === 'played' ? seconds(a.avgReactionMs) : '-'),
        ),
      ),
      { class: 'course-table' },
    ),
  );
}

/** 코스 밖에서 한 활동: 한 덩어리에 이만큼씩 (쪽 하나가 화면보다 길어지지 않게) */
const SINGLES_PER_BLOCK = 4;

function singlesBlock(records, date) {
  return h(
    'section',
    { class: 'result-course' },
    h('p', { class: 'result-course-head' }, h('span', { class: 'result-course-title' }, `${dateText(date)} · 코스 밖에서 한 활동`)),
    table(
      ['시각', '활동', '기록', '평균 반응 시간'],
      records.map((r) =>
        h(
          'tr',
          {},
          h('td', {}, timeText(r.startedAt)),
          h('td', {}, programName(r.program)),
          h('td', {}, recordText(r)),
          h('td', {}, seconds(r.avgReactionMs)),
        ),
      ),
    ),
  );
}

/** 목록을 size 개씩 묶기 */
function chunk(list, size) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

/**
 * 사용자 고르기 (#82): 모든 분 / 등록된 분 호칭 / 손님. 등록된 분이 없으면 그리지 않는다.
 * 같은 "활동 기록"을 사람별로 나눠 보는 것뿐이다. 사람끼리 비교하는 표·순위는 만들지 않는다
 */
function userRow(users, filter, onFilter) {
  if (users.length === 0) return null;
  const pick = (user) => onFilter({ ...filter, user });
  const now = filter.user ?? null;
  return h(
    'div',
    { class: 'row results-filters', role: 'group', 'aria-label': '하신 분 고르기' },
    button('모든 분', () => pick(null), { variant: 'choice', pressed: now === null }),
    users.map((u) => button(u.displayName, () => pick(u.userId), { variant: 'choice', pressed: now === u.userId })),
    button('손님', () => pick(GUEST), { variant: 'choice', pressed: now === GUEST }),
  );
}

/** 날짜별 기록: 코스 한 번(또는 코스 밖 활동 몇 줄)이 한 칸. 화면을 넘치면 쪽으로 넘긴다 (최근 것이 앞) */
function daysView(records, courses, users, filter, onFilter) {
  const names = new Map(users.map((u) => [u.userId, u.displayName]));
  const days = filterDaysByUser(groupByDay(records, courses), filter.user ?? null);
  const bar = userRow(users, filter, onFilter);
  if (days.length === 0) return { bar, items: [empty()] };
  const items = days.flatMap((day) => [
    ...day.courses.map((c) => courseBlock(c, day.date, names)),
    ...chunk(day.singles, SINGLES_PER_BLOCK).map((list) => singlesBlock(list, day.date)),
  ]);
  return { bar, items };
}

// ---- 활동별 모아 보기 ----

/** 활동별 한 줄: 한 횟수 · 완료 수 / 전체 · 건너뜀 · 평균 반응 시간 */
function programRows(list, summary) {
  return list.map((p) => {
    const s = summary[p.id];
    return h(
      'tr',
      {},
      h('th', { scope: 'row' }, p.title),
      h('td', {}, s ? `${s.count}회` : '0회'),
      h('td', {}, s ? `${s.done} / ${s.total}` : '-'),
      h('td', {}, s ? s.skipped : '-'),
      h('td', {}, s ? seconds(s.avgReactionMs) : '-'),
    );
  });
}

function programsView(records) {
  if (records.length === 0) return { items: [empty()] };
  const summary = summarize(records);
  const challenges = playedChallenges(records);
  const items = [
    table(['활동', '한 횟수', '완료 수 / 전체', '건너뛴 문제', '평균 반응 시간'], programRows(CATALOG, summary)),
    challenges.length > 0
      ? h(
          'section',
          { class: 'result-trend' },
          h('h3', {}, '도전 활동'),
          h(
            'p',
            { class: 'result-note' },
            '숫자 야구·이어 세기는 한 판이 1이에요. 완료: 숫자를 찾았거나 로봇이 끝 숫자를 부른 판 · 건너뜀: 정답 보기·그만하기로 마친 판',
          ),
          table(['도전 활동', '한 횟수', '완료 수 / 전체', '건너뜀', '평균 반응 시간'], programRows(challenges, summary)),
        )
      : null,
  ];
  return { items: items.filter(Boolean) };
}

// ---- 반응 시간 변화 ----

/** 막대 눈금: 0 ~ 이 값(ms). 더 긴 기록이 있으면 그 값까지 (활동끼리 같은 눈금) */
const TREND_SCALE_MS = 5000;

/** 반응 시간 한 덩어리에 날짜 이만큼씩 (쪽 하나가 화면보다 길어지지 않게) */
const TREND_DAYS_PER_BLOCK = 4;

/**
 * 활동 하나의 날짜별 평균 반응 시간. 막대는 길이만 보여 주고, 값은 글자로 함께 쓴다.
 * 날짜가 많으면 "(이어서)" 덩어리로 나눈다 (쪽으로 넘길 수 있게)
 */
function trendBlock(program, trend, max) {
  return chunk(trend, TREND_DAYS_PER_BLOCK).map((part, i) =>
    h(
      'section',
      { class: 'result-trend' },
      h('h3', {}, i === 0 ? programName(program) : `${programName(program)} (이어서)`),
      table(
        ['날짜', '평균 반응 시간', '', '한 횟수'],
        part.map((d) =>
          h(
            'tr',
            {},
            h('td', {}, dateText(d.date)),
            h('td', {}, seconds(d.avgReactionMs)),
            h(
              'td',
              { class: 'trend-cell', 'aria-hidden': 'true' },
              h('span', { class: 'trend-bar', style: { width: `${Math.max(4, Math.round((d.avgReactionMs / max) * 100))}%` } }),
            ),
            h('td', {}, `${d.rounds}회`),
          ),
        ),
        { class: 'trend-table' },
      ),
    ),
  );
}

/** 활동 묶음 하나의 반응 시간 블록들. 눈금은 묶음 안에서만 맞춘다 (도전 활동은 한 번에 더 오래 생각함) */
function trendBlocks(list, records) {
  const trends = list.map((p) => [p.id, reactionTrend(records, p.id)]).filter(([, trend]) => trend.length > 0);
  const max = Math.max(TREND_SCALE_MS, ...trends.flatMap(([, trend]) => trend.map((d) => d.avgReactionMs)));
  return trends.flatMap(([id, trend]) => trendBlock(id, trend, max));
}

function reactionView(records) {
  const blocks = trendBlocks(CATALOG, records);
  const challengeBlocks = trendBlocks(CHALLENGES, records);
  if (blocks.length === 0 && challengeBlocks.length === 0) return { items: [h('p', {}, '아직 반응 시간 기록이 없어요.')] };
  const items = [
    h('p', { class: 'result-note' }, '화면에 문제가 나온 뒤 답할 때까지 걸린 시간의 평균이에요. 반응 시간을 재지 않는 활동(손운동)은 없고, 가위바위보는 "보!"에 맞춰 내는 동시에 가위바위보를 빼고 보여 줘요.'),
    ...blocks,
    challengeBlocks.length > 0
      ? h(
          'p',
          { class: 'result-note' },
          '도전 활동: 숫자 야구는 숫자를 한 번 내는 데, 이어 세기는 내 차례에 셀 개수를 고르는 데 걸린 시간이에요. 기본 활동과 막대 눈금을 따로 맞췄어요.',
        )
      : null,
    ...challengeBlocks,
  ];
  return { items: items.filter(Boolean) };
}

// ---- 회차별 기록 ----

function roundsView(all, filter, onFilter) {
  const records = filter.program ? all.filter((r) => r.program === filter.program) : all;
  const rows = [...records].reverse(); // 최근 것이 위
  const bar = h(
    'div',
    { class: 'row results-filters', role: 'group', 'aria-label': '활동 고르기' },
    button('전체', () => onFilter({ ...filter, program: null }), { variant: 'choice', pressed: !filter.program }),
    [...CATALOG, ...playedChallenges(all, filter.program)].map((p) =>
      button(p.name, () => onFilter({ ...filter, program: p.id }), {
        variant: 'choice',
        pressed: filter.program === p.id,
      }),
    ),
  );
  const csvName = `aihand-${filter.program ?? 'all'}-${new Date().toISOString().slice(0, 10)}.csv`;
  // 쪽 넘기기는 CSV 버튼 줄 오른쪽 (활동 고르기 줄이 길어서)
  const nav = h('div', { class: 'results-nav' });
  const csv = h(
    'div',
    { class: 'results-bar' },
    button('CSV 파일로 내보내기', () => downloadCSV(records, csvName), {
      variant: 'secondary',
      disabled: records.length === 0,
    }),
    nav,
  );
  if (rows.length === 0) return { bar, items: [empty()], after: csv, nav };
  const list = table(
    ['회차', '날짜', '활동', '완료 수 / 전체', '건너뜀', '평균 반응 시간', '자세히'],
    rows.map((r, i) =>
      h(
        'tr',
        {},
        h('td', {}, rows.length - i),
        h('td', {}, shortTime(r.startedAt)),
        h('td', {}, programName(r.program)),
        h('td', {}, `${r.done} / ${r.total}`),
        h('td', {}, r.skipped ?? 0),
        h('td', {}, seconds(r.avgReactionMs)),
        h('td', {}, detailText(r)),
      ),
    ),
  );
  // 표의 줄 하나하나를 쪽으로 나눈다 (머리 줄은 늘 보인다)
  return { bar, list, items: [...list.querySelectorAll('tbody > tr')], after: csv, nav };
}

/**
 * @param container
 * @param opts.log       core/log (list)
 * @param opts.courses   코스 진행 정보 목록 (course-store list()). 없으면 기록만으로 코스를 묶는다
 * @param opts.users     등록된 분 목록 [{ userId, displayName }] (#82). 날짜별 기록에서 사람별로 고를 때
 * @param opts.filter    { view: 'days' | 'programs' | 'reaction' | 'rounds', program, user }
 *                       user: 날짜별 기록에서 고른 분 (null = 모든 분, 'guest' = 손님, 그 밖은 userId)
 *                       program 만 주면(활동 화면의 "기록 보기") 회차별 기록을 그 활동으로 연다
 * @param opts.onFilter  (filter) => 다시 그리기
 * @param opts.onHome
 *
 * 7인치 화면(1280×720)에서 스크롤이 생기지 않게 (2026-12-03): 머리는 한 줄(제목·보는 방법·홈으로),
 * 목록이 화면을 넘치면 들어가는 만큼만 보이고 고르기 줄 오른쪽 [‹ 이전] [다음 ›]으로 넘긴다 (ui/fit-pages.js)
 */
export function renderResults(container, { log, courses = [], users = [], filter = {}, onFilter, onHome }) {
  container.innerHTML = '';
  const all = log.list(); // 날짜순 (오래된 것부터)
  const view = VIEWS.some((v) => v.id === filter.view) ? filter.view : filter.program ? 'rounds' : 'days';
  const current = { ...filter, view };

  // 보는 방법은 설정의 선택 버튼과 같은 모양
  const tabs = h(
    'div',
    { class: 'page-tabs', role: 'group', 'aria-label': '보는 방법' },
    VIEWS.map((v) =>
      h(
        'button',
        { type: 'button', class: 'choice', 'aria-pressed': String(view === v.id), onClick: () => onFilter({ ...current, view: v.id }) },
        view === v.id ? `✔ ${v.label}` : v.label,
      ),
    ),
  );
  const head = h('div', { class: 'page-head page-head-row' }, h('h1', {}, '활동 기록'), tabs, headButton('← 홈으로', onHome));

  let body;
  if (view === 'programs') body = programsView(all);
  else if (view === 'reaction') body = reactionView(all);
  else if (view === 'rounds') body = roundsView(all, current, onFilter);
  else body = daysView(all, courses, users, current, onFilter);

  // 쪽 넘기기: 고르기 줄 오른쪽 (회차별 기록은 CSV 줄 오른쪽)
  const nav = body.nav ?? h('div', { class: 'results-nav' });
  container.append(
    h(
      'div',
      { class: 'page' },
      head,
      h(
        'section',
        { class: 'page-card results', 'aria-label': VIEWS.find((v) => v.id === view).label },
        h('div', { class: 'results-bar' }, body.bar ?? null, body.nav ? null : nav),
        body.list ?? h('div', { class: 'results-list' }, body.items),
        body.after ?? null,
      ),
    ),
  );
  fitPages(body.items, nav);
}
