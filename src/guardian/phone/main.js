// 보호자 폰 앱 시작 (#62). guardian/index.html 이 이 파일을 불러온다.
// 흐름: 주소(# 뒤) 읽기 → 연결 저장 → Supabase 에서 요약 읽기 → 참여 달력
//   #c=코드&n=호칭  QR로 열림: 폰에 저장하고 주소에서 지운다 (주소를 남에게 보내도 코드가 따라가지 않게)
//   #demo          예시 화면 (가상 인물 순자 님, 저장하지 않음)
//   그 밖          저장된 연결로 열기, 없으면 코드 입력 화면
// 스테이션 함수(src/guardian/index.js)는 불러오지 않는다: 그 파일은 불러오면 보내기 타이머가 켜진다.

import './phone.css';
import { formatCode } from '../logic.js';
import { localDate } from '../../dashboard/course-logic.js';
import {
  parseHash,
  normalizeCode,
  cleanDisplayName,
  pageTitle,
  pairedText,
  countByDate,
  monthOf,
  shiftMonth,
  monthRange,
  dayTitle,
  coursesOn,
  reportTitle,
} from './logic.js';
import routines from '../../data/routines.json';
import { demoSummaries, DEMO_NAME } from './demo.js';
import { hasApi, fetchSummaries } from './api.js';
import { loadConnection, saveConnection, clearConnection } from './store.js';
import { renderConnect, renderHome, renderSettings, renderDay, renderReport } from './screen.js';

const TAG = '[보호자 앱]';
const REFRESH_AFTER_MS = 60 * 1000; // 앱으로 돌아왔을 때 1분이 지났으면 새로 불러오기

const root = document.getElementById('app');
const today = () => localDate(new Date().toISOString());

const state = {
  view: 'home', // 'connect' | 'home' | 'settings' | 'day'
  day: null, // 회차 화면의 날짜 'YYYY-MM-DD'
  picking: false, // 첫 화면에서 보고서 만들 날짜를 고르는 중
  tab: 0, // 회차 탭 (그날 몇 번째 코스)
  open: null, // 회차 화면에서 연 활동 id (null 이면 회차 첫 화면)
  routine: null, // 손운동 활동 화면에서 고른 루틴 id
  ins: 'fav', // 첫 화면 탭: 'fav' 좋아하시는 활동 | 'trend' 반응 시간 | 'rhythm' 참여 리듬
  trend: 'step4-coach', // "반응 시간" 탭에서 고른 활동
  conn: null, // { code, name }
  demo: false,
  summaries: [],
  status: 'loading', // 'loading' | 'ok' | 'empty' | 'error' | 'nosetup'
  loadedAt: null,
  month: monthOf(today()),
  notice: '',
  saved: false,
  connectError: '',
};

/** 주소에서 # 뒤를 지운다 (새로고침해도 다시 읽지 않게) */
function clearHash() {
  history.replaceState(null, '', location.pathname + location.search);
}

function start() {
  const parsed = parseHash(location.hash);
  Object.assign(state, { view: 'home', day: null, tab: 0, open: null, routine: null, picking: false, notice: '', saved: false, connectError: '', month: monthOf(today()), loadedAt: null });

  state.demo = parsed.kind === 'demo';
  if (state.demo) {
    state.conn = { code: null, name: DEMO_NAME };
    state.summaries = demoSummaries(today());
    state.status = 'ok';
    render();
    return;
  }

  state.summaries = [];
  if (parsed.kind === 'pair') {
    const before = loadConnection();
    const name = parsed.name || (before?.code === parsed.code ? before.name : '');
    state.conn = { code: parsed.code, name };
    saveConnection(state.conn);
    state.notice = pairedText(name);
    clearHash();
  } else {
    state.conn = loadConnection();
    if (parsed.kind === 'bad') {
      clearHash();
      state.connectError = 'QR 주소에서 연결 코드를 읽지 못했어요. 스테이션 화면의 코드를 직접 넣어 주세요.';
      if (state.conn) state.notice = 'QR 주소에서 연결 코드를 읽지 못해, 전에 연결한 기록을 보여 드려요.';
    }
  }

  if (!state.conn) {
    state.view = 'connect';
    render();
    return;
  }
  refresh();
}

async function refresh() {
  if (state.demo || !state.conn) return;
  if (!hasApi()) {
    console.info(`${TAG} VITE_SUPABASE_URL·VITE_SUPABASE_ANON_KEY 가 없어 기록을 읽지 않아요. #demo 로 예시 화면을 볼 수 있어요.`);
    state.status = 'nosetup';
    render();
    return;
  }
  const code = state.conn.code;
  state.status = 'loading';
  render();
  try {
    const list = await fetchSummaries(code);
    if (state.conn?.code !== code || state.demo) return; // 그사이 연결이 바뀌었으면 버린다
    state.summaries = list;
    state.status = list.length ? 'ok' : 'empty';
    state.loadedAt = new Date().toISOString();
  } catch (err) {
    console.error(`${TAG} 요약을 읽지 못했어요`, err);
    state.status = 'error';
  }
  render();
}

function connectManually({ code, name }) {
  const c = normalizeCode(code);
  if (!c) return '연결 코드 12글자를 다시 확인해 주세요. (예: ABCD-EFGH-JKMN)';
  state.conn = { code: c, name: cleanDisplayName(name) };
  saveConnection(state.conn);
  state.view = 'home';
  state.summaries = [];
  state.notice = pairedText(state.conn.name);
  refresh();
  return '';
}

/** 날짜를 누르면 회차 화면 (6-5 B). 휴대폰 뒤로 가기로 달력에 돌아올 수 있게 기록을 하나 쌓는다 */
function openDay(date) {
  Object.assign(state, { view: 'day', day: date, tab: 0, open: null, routine: null, notice: '' });
  history.pushState({ view: 'day', date }, '');
  render();
  window.scrollTo(0, 0);
}

function closeDay() {
  Object.assign(state, { view: 'home', day: null, tab: 0, open: null, routine: null });
  render();
}

const APP_TITLE = document.title;

// 보고서는 화면에 따로 띄우지 않는다: 보이지 않는 칸(#print-root)에 그려 두고 인쇄할 때만 그것을 쓴다
// (phone.css @media print). 그래서 보던 화면(달력·회차 화면) 위에 인쇄 창만 뜬다
const printRoot = document.createElement('div');
printRoot.id = 'print-root';
document.body.append(printRoot);

/**
 * 날짜별 보고서 인쇄 (첫 화면 날짜 고르기, 회차 화면 "보고서 받기") → 인쇄 창에서 "PDF로 저장".
 * 문서 제목을 보고서 이름으로 바꿔 PDF 파일 이름이 되게 하고, 인쇄가 끝나면 되돌린다
 */
function printReport(date) {
  renderReport(printRoot, {
    name: state.conn?.name ?? '',
    date,
    courses: coursesOn(state.summaries, date),
    routines,
    createdAt: today(),
    demo: state.demo, // 예시 화면(#demo)이면 보고서에 "예시(가상 인물)" 표시
  });
  document.title = reportTitle(state.conn?.name, date, state.demo);
  printing = true;
  // 인쇄 창 뒤에 깔리는 안내. 카카오톡 안 브라우저처럼 print() 가 아무 일도 안 하는 곳에서는 이 안내가 그대로 보인다 (#176 리뷰)
  showToast('인쇄 창을 열어요', PRINT_HELP);
  // 그린 다음에 연다 (바로 부르면 빈 종이가 인쇄될 수 있다)
  setTimeout(() => {
    try {
      window.print();
    } catch (err) {
      console.warn(`${TAG} 인쇄 창을 열지 못했어요`, err);
    }
  }, 100);
}

let printing = false; // 보고서 인쇄 창이 열려 있는 중 (끝났을 때 한 번만 알림)
const PRINT_HELP = "인쇄 창이 뜨면 'PDF로 저장'을 고르세요. 안 뜨면 Chrome·Safari에서 열어 주세요."

/**
 * 인쇄 창이 닫히면: 문서 제목을 되돌리고 위쪽 알림을 띄운다.
 * 브라우저는 저장했는지 취소했는지 알려 주지 않아서, 알림은 두 경우 모두 맞는 말로 쓴다
 *
 * 인쇄 칸(printRoot)은 비우지 않는다: 안드로이드 Chrome·삼성 인터넷·iOS 는 인쇄 창이 떠 있는 동안
 * afterprint 를 먼저 보내는 경우가 있어서, 여기서 비우면 빈 PDF 가 나올 수 있다 (#176 리뷰).
 * 인쇄 칸은 화면에서 늘 숨겨져 있고(phone.css), 다음 printReport 가 새 보고서로 덮어쓴다
 */
function finishPrint() {
  if (!printing) return;
  printing = false;
  document.title = APP_TITLE;
  // 저장·취소를 알 수 없으니 두 경우 모두 맞는 말로 (완료라고 단정하지 않는다)
  showToast('보고서 인쇄 창을 닫았어요', 'PDF로 저장했다면 "파일" 앱이나 다운로드에서 볼 수 있어요. 저장하지 않았다면 "보고서 받기"를 다시 눌러 주세요.');
}

window.addEventListener('afterprint', finishPrint);
// afterprint 를 보내지 않는 브라우저를 위해 인쇄 모양이 풀릴 때도 본다
window.matchMedia?.('print').addEventListener?.('change', (e) => {
  if (!e.matches) finishPrint();
});

// 위쪽 알림 (몇 초 뒤 사라짐). 화면 읽기 프로그램도 읽도록 role=status
const toast = document.createElement('div');
toast.className = 'toast';
toast.setAttribute('role', 'status');
toast.hidden = true;
document.body.append(toast);
let toastTimer = null;

function showToast(title, sub = '') {
  toast.replaceChildren();
  const t = document.createElement('b');
  t.textContent = title;
  toast.append(t);
  if (sub) {
    const p = document.createElement('span');
    p.textContent = sub;
    toast.append(p);
  }
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toast.hidden = true), 6000); // 두 줄 안내라 조금 길게
}

/**
 * 회차 화면에서 활동 열기·닫기 (null = 회차 첫 화면으로).
 * 처음 열 때만 기록을 쌓아 휴대폰 뒤로 가기로 회차 첫 화면에 돌아오게 하고, 활동끼리 옮길 때는 바꿔 쓴다
 */
function openActivity(program) {
  if (!program) {
    if (history.state?.view === 'day' && history.state.open) history.back();
    else {
      Object.assign(state, { open: null, routine: null });
      render();
    }
    return;
  }
  const entry = { view: 'day', date: state.day, open: program };
  if (state.open) history.replaceState(entry, '');
  else history.pushState(entry, '');
  Object.assign(state, { open: program, routine: null });
  render();
  window.scrollTo(0, 0);
}

// 휴대폰 뒤로 가기: 활동 화면이면 회차 첫 화면, 회차 화면이면 달력으로 (주소 # 가 바뀔 때는 hashchange 의 start 가 맡는다)
window.addEventListener('popstate', (e) => {
  if (e.state?.view === 'day' && state.conn) {
    const sameDay = state.day === e.state.date;
    Object.assign(state, { view: 'day', day: e.state.date, tab: sameDay ? state.tab : 0, open: e.state.open ?? null, routine: null });
    render();
  } else if (state.view === 'day') {
    closeDay();
  }
});

function render() {
  if (state.view === 'day' && state.conn) {
    renderDay(root, {
      title: dayTitle(state.day),
      courses: coursesOn(state.summaries, state.day),
      index: state.tab,
      routines,
      demo: state.demo,
      open: state.open,
      routine: state.routine,
      onTab: (i, focus) => {
        state.tab = i;
        render();
        if (focus) document.getElementById(`tab-${i}`)?.focus();
      },
      onOpen: openActivity,
      onReport: () => printReport(state.day),
      onRoutine: (id) => {
        state.routine = id;
        render();
      },
      // 이 앱 안에서 연 화면이면 뒤로 가기와 같게, 아니면(새로고침 등) 그냥 달력으로
      // 활동 화면에서 눌러도 바로 달력으로 (쌓인 기록 수만큼 뒤로)
      onBack: () => {
        const depth = history.state?.view === 'day' ? (history.state.open ? 2 : 1) : 0;
        if (depth) history.go(-depth);
        else closeDay();
      },
    });
    return;
  }

  if (state.view === 'connect') {
    renderConnect(root, {
      error: state.connectError,
      onSubmit: connectManually,
      onDemo: () => {
        location.hash = 'demo';
      },
    });
    return;
  }

  if (state.view === 'settings') {
    renderSettings(root, {
      conn: state.conn,
      codeText: formatCode(state.conn.code),
      saved: state.saved,
      onSaveName: (name) => {
        state.conn = { ...state.conn, name: cleanDisplayName(name) };
        saveConnection(state.conn);
        state.saved = true;
        render();
      },
      onDisconnect: () => {
        const ok = window.confirm('이 폰에서 연결을 해제할까요? 다시 보려면 QR을 다시 찍거나 코드를 넣어야 해요.');
        if (!ok) return;
        clearConnection();
        Object.assign(state, { conn: null, summaries: [], view: 'connect', notice: '', connectError: '' });
        render();
      },
      onBack: () => {
        state.view = 'home';
        state.notice = '';
        render();
      },
    });
    return;
  }

  const t = today();
  renderHome(root, {
    title: pageTitle(state.conn.name),
    demo: state.demo,
    notice: state.notice,
    status: state.status,
    loadedAt: state.loadedAt,
    month: state.month,
    range: monthRange(t),
    counts: countByDate(state.summaries),
    summaries: state.summaries,
    routines,
    insTab: state.ins,
    onInsTab: (id) => {
      state.ins = id;
      render();
      document.getElementById(`ins-${id}`)?.focus();
    },
    trendProgram: state.trend,
    onTrend: (id) => {
      state.trend = id;
      render();
    },
    today: t,
    onPrev: () => {
      state.month = shiftMonth(state.month, -1);
      render();
    },
    onNext: () => {
      state.month = shiftMonth(state.month, 1);
      render();
    },
    onReload: () => {
      state.notice = '';
      refresh();
    },
    picking: state.picking,
    onPickStart: () => {
      state.picking = true;
      render();
    },
    onPickCancel: () => {
      state.picking = false;
      render();
    },
    onOpenDay: (date) => {
      state.month = monthOf(date);
      if (state.picking) {
        state.picking = false;
        render();
        printReport(date);
      } else openDay(date);
    },
    onSettings: () => {
      state.view = 'settings';
      state.saved = false;
      state.picking = false; // 날짜 고르기 중에 설정으로 가면 끄기 (돌아왔을 때 고르기가 켜진 채 남지 않게)
      render();
    },
    onExitDemo: () => {
      location.hash = '';
    },
  });
}

window.addEventListener('hashchange', start);

// 홈 화면 앱은 뒤로 갔다 돌아와도 새로 열리지 않는다. 돌아왔을 때 1분이 지났으면 새로 불러온다
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || state.view !== 'home' || state.demo || !state.conn) return;
  const last = state.loadedAt ? Date.parse(state.loadedAt) : 0;
  if (Date.now() - last > REFRESH_AFTER_MS) refresh();
});

// 홈 화면에 추가했을 때 화면 파일을 폰에 저장해 빨리 열리게 (배포 빌드에서만. 개발 서버에서는 끈다)
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker
    .register(`${import.meta.env.BASE_URL}guardian/sw.js`)
    .catch((err) => console.warn(`${TAG} 서비스 워커를 켜지 못했어요`, err));
}

start();
