// 설정 영역: 상단 바 "설정" 또는 홈 제목 아래 "바꾸기"를 누르면 상단 바 바로 아래에 열린다.
// 활동 전에 난이도와 진행 속도를 맞춘다.
//
// 7인치 화면(1280×720)에서 스크롤이 생기지 않게 (2026-12-03): 머리 한 줄(제목 · 보는 칸 3개 · 닫기)에
// 칸을 하나씩 보여 준다. 등록한 분이 많으면 [‹ 이전] [다음 ›]으로 넘긴다 (ui/fit-pages.js).

import { h, button } from '../ui/components.js';
import { pageTile, pageCard, headButton } from '../ui/page.js';
import { fitPages } from '../ui/fit-pages.js';
import { findProgramInfo } from './catalog.js';

/** 위쪽 보는 칸. 등록한 분이 없으면(people 없음) 시작 단계 칸은 빼지 않고 안내만 보여 준다 */
const TABS = [
  { id: 'people', label: '등록한 분 시작 단계' },
  { id: 'guest', label: '손님 · 진행 속도' },
  { id: 'manage', label: '사용자와 기록' },
];

/** 지금 보는 칸. 설정을 닫으면 처음(등록한 분 시작 단계)으로 */
let tab = 'people';

/** 설정을 열 때 처음 보여 줄 칸 (홈 난이도·속도 옆 [바꾸기]는 'guest') */
export function setSettingsTab(id) {
  tab = id;
}

/** 시작 단계 글자 "숫자 기억 보통 · 숫자 야구 1단계". 정한 것이 없으면 "홈 설정대로" */
function levelsText(levels) {
  const parts = Object.entries(levels).map(
    ([id, lv]) => `${findProgramInfo(id)?.name ?? id} ${typeof lv === 'number' ? `${lv}단계` : labelOf(DIFFICULTIES, lv)}`,
  );
  return parts.length > 0 ? parts.join(' · ') : '홈 설정대로';
}

// 사람별 시작 단계 고르기 (도전 활동). null = 정하지 않음 → 1단계
const CHALLENGE_CHOICES = [
  { value: null, label: '정하지 않음' },
  { value: 1, label: '1단계' },
  { value: 2, label: '2단계' },
  { value: 3, label: '3단계' },
];

/** 호칭 + 얼굴 번호: 어느 분의 단계인지 사진(얼굴 번호)과 맞춰 볼 수 있게 (2026-11-29 실물) */
function personName(u) {
  return h('strong', {}, u.displayName, h('span', { class: 'settings-face' }, u.faceId != null ? ` · 얼굴 ${u.faceId}번` : ' · 얼굴 없음'));
}

/**
 * 사람별 시작 단계 (docs/decisions.md 3번). 설정에서 그분의 단계를 바꾼다. 자동으로 올리지 않는다.
 * 사람마다 한 줄(호칭 + 지금 단계 + [바꾸기]). [바꾸기]를 누르면 그분의 활동별 고르기만 보여 준다.
 * 반환: { card, items, nav } — items 는 화면에 붙인 뒤 쪽으로 나눈다
 */
function peopleCard(people) {
  const { users, levelsOf, activities, editing, onEdit, onSetLevel, onClearLevels = null } = people;
  if (users.length === 0) {
    return {
      card: pageCard(
        '등록한 분마다 시작 단계 (코스)',
        h('p', { class: 'settings-levels' }, '등록한 분이 없어요. 사용자를 등록하면 그분마다 시작 단계를 정할 수 있어요.'),
      ),
      items: [],
    };
  }

  const editUser = users.find((u) => u.userId === editing);
  if (editUser) return { card: editCard(editUser, people), items: [] };

  const nav = h('div', { class: 'results-nav' });
  const rows = users.map((u) =>
    h(
      'div',
      { class: 'settings-person' },
      h(
        'div',
        { class: 'settings-person-head' },
        personName(u),
        h('span', { class: 'settings-levels' }, levelsText(levelsOf(u.userId))),
        headButton('바꾸기', () => onEdit(u.userId)),
      ),
    ),
  );
  const card = h(
    'section',
    { class: 'page-card' },
    h('div', { class: 'results-bar' }, h('h2', {}, '등록한 분마다 시작 단계 (코스)'), nav),
    h(
      'p',
      { class: 'settings-levels' },
      '코스를 시작할 때 얼굴로 로그인한 분은 그분의 단계로 해요. [바꾸기]를 눌러 정하고, 나의 시작 찾기를 다시 해도 바뀌어요.',
    ),
    h('div', { class: 'settings-people' }, rows),
  );
  return { card, items: rows, nav };

  /** 한 분의 활동별 고르기: 왼쪽 기본 활동, 오른쪽 도전 활동 */
  function editCard(u, { levelsOf: get }) {
    const levels = get(u.userId);
    // 기본 활동. null = 정하지 않음 → 위 난이도
    const basicChoices = [{ value: null, label: '홈 설정대로' }, ...DIFFICULTIES];
    const pick = (list) =>
      list.map((a) =>
        choiceRow(
          `${u.displayName} · ${a.name}`,
          a.challenge ? CHALLENGE_CHOICES : basicChoices,
          levels[a.id] ?? null,
          (v) => onSetLevel(u.userId, a.id, v),
          a.name,
          true,
        ),
      );
    return h(
      'section',
      { class: 'page-card settings-edit' },
      h(
        'div',
        { class: 'settings-person-head' },
        personName(u),
        h('span', { class: 'settings-levels' }, '시작 단계 바꾸기'),
        h(
          'div',
          { class: 'settings-person-actions' },
          // 한 번에 모두 "홈 설정대로"로 (시연 리허설 뒤 나의 시작 찾기를 처음처럼 보여 주려고, 2026-11-29)
          onClearLevels && Object.keys(levels).length > 0
            ? button('모두 비우기', () => onClearLevels(u.userId), { variant: 'secondary' })
            : null,
          headButton('다 했어요', () => onEdit(null)),
        ),
      ),
      h(
        'div',
        { class: 'settings-edit-grid' },
        h('div', { class: 'settings-edit-col' }, h('p', { class: 'settings-group' }, '기본 활동'), pick(activities.filter((a) => !a.challenge))),
        h('div', { class: 'settings-edit-col' }, h('p', { class: 'settings-group' }, '도전 활동'), pick(activities.filter((a) => a.challenge))),
      ),
    );
  }
}

export const DIFFICULTIES = [
  { value: 'easy', label: '쉬움' },
  { value: 'normal', label: '보통' },
  { value: 'hard', label: '어려움' },
];
export const SPEEDS = [
  { value: 'SLOW', label: '천천히' },
  { value: 'NORMAL', label: '보통' },
];

export function labelOf(list, value) {
  return list.find((x) => x.value === value)?.label ?? value;
}

/** 선택 버튼. 선택된 것은 파란 배경 + ✔ (색만으로 구분하지 않게) */
function choice(label, on, onClick) {
  return h(
    'button',
    { type: 'button', class: 'choice', 'aria-pressed': String(on), onClick },
    on ? `✔ ${label}` : label,
  );
}

/** label: 화면에 보이는 짧은 이름 (없으면 title). title 은 화면 읽기용 이름. stacked: 이름을 버튼 위 줄에 */
function choiceRow(title, list, current, onPick, label = title, stacked = false) {
  return h(
    'div',
    { class: `settings-row${stacked ? ' is-stacked' : ''}`, role: 'group', 'aria-label': title },
    h('span', { class: 'settings-label' }, label),
    h(
      'div',
      { class: 'settings-choices' },
      list.map((x) => choice(x.label, current === x.value, () => onPick(x.value))),
    ),
  );
}

/**
 * @param el   설정 영역 자리. 닫혀 있으면 비워서 숨긴다
 * @param opts { open, settings, setSetting(key, value), close(), openRegister() }
 *   openRegister: 사용자 등록 화면(#84)으로. 없으면 버튼을 그리지 않는다
 *   openResults: 결과 화면("지난 기록 보기")으로. 없으면 버튼을 그리지 않는다
 *   openForget: 사용자 지우기 화면(forget.js)으로. 없으면 버튼을 그리지 않는다
 *   people: 사람별 시작 단계 (없으면 그 칸을 그리지 않는다)
 *     { users: [{ userId, displayName }], levelsOf(userId), activities: [{ id, name, challenge }],
 *       editing: 바꾸는 중인 userId | null, onEdit(userId | null), onSetLevel(userId, 활동 id, 단계 | null),
 *       onClearLevels(userId): 그분 단계 모두 지우기 (없으면 버튼을 그리지 않는다) }
 */
export function renderSettings(el, { open, settings, setSetting, close, openRegister, openForget = null, openResults = null, people = null }) {
  el.innerHTML = '';
  el.hidden = !open;
  if (!open) {
    tab = 'people';
    return;
  }
  // 바로 가기 칸: 사용자 등록(#82, #84) · 사용자 지우기(동의서 "지우는 방법") · 지난 기록(홈에서 옮김, 2026-11-26)
  const tiles = [
    openRegister ? pageTile('사용자 등록하기', '호칭과 얼굴을 등록해요', openRegister) : null,
    openForget ? pageTile('사용자 지우기', '등록한 분과 그분의 기록을 지워요', openForget) : null,
    openResults ? pageTile('지난 기록 보기', '날짜별·활동별 기록', openResults) : null,
  ].filter(Boolean);
  const tabs = TABS.filter((t) => (t.id === 'people' ? people : t.id === 'manage' ? tiles.length > 0 : true));
  if (!tabs.some((t) => t.id === tab)) tab = tabs[0].id;

  const head = h(
    'div',
    { class: 'page-head page-head-row' },
    h('h1', {}, '설정'),
    h(
      'div',
      { class: 'page-tabs', role: 'group', 'aria-label': '설정 고르기' },
      tabs.map((t) =>
        h(
          'button',
          {
            type: 'button',
            class: 'choice',
            'aria-pressed': String(tab === t.id),
            onClick: () => {
              tab = t.id;
              renderSettings(el, { open, settings, setSetting, close, openRegister, openForget, openResults, people });
            },
          },
          tab === t.id ? `✔ ${t.label}` : t.label,
        ),
      ),
    ),
    headButton('닫기', close),
  );

  // 사람별 시작 단계를 처음 칸으로 (2026-11-29 실물: 위 난이도가 누구 것인지 몰라 헷갈림).
  // 로그인한 분은 코스를 아래 난이도 대신 그분의 시작 단계로 시작한다 (나의 시작 찾기 또는 여기서 정함)
  let body;
  let paged = null;
  if (tab === 'people') {
    paged = peopleCard(people);
    body = paged.card;
  } else if (tab === 'guest') {
    body = pageCard(
      '손님 · 하나만 해 보기',
      choiceRow('난이도', DIFFICULTIES, settings.difficulty, (v) => setSetting('difficulty', v)),
      choiceRow('진행 속도', SPEEDS, settings.speed, (v) => setSetting('speed', v)),
      h(
        'p',
        { class: 'settings-note' },
        '난이도는 손님과 하나만 해 보기에 써요. 진행 속도는 모든 분께 같고, 로봇 동작 속도도 함께 바뀌어요.',
      ),
    );
  } else {
    body = pageCard('사용자와 기록', h('div', { class: 'page-tiles' }, tiles));
  }

  el.append(h('section', { class: 'page settings-page', 'aria-label': '설정' }, head, body));
  if (paged?.items.length > 0) fitPages(paged.items, paged.nav);
}
