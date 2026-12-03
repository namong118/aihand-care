// 보호자 폰 앱(#62) 순수 함수: 주소 읽기, 연결 코드 입력, 요약 고르기, 달력 계산, 회차 대시보드·첫 화면 문구.
// DOM·localStorage·네트워크를 쓰지 않는다 (logic.test.js 로 시험).
// 설계: docs/guardian-app.md 6번 (6-0 앱 기본, 6-2 참여 달력)

import { isValidCode } from '../logic.js';
import { cleanName, NAME_MAX } from '../../login/users.js';

/** 폰 localStorage 키: { code, name } */
export const PHONE_KEY = 'aihand-care.phone.v1';

// ---- 주소(# 뒤) 읽기 ----

/**
 * 연결 코드 입력값 다듬기: 빈칸·'-'를 빼고 대문자로. 맞는 모양이 아니면 null
 * 'abcd-efgh-jkmn' → 'ABCDEFGHJKMN'
 */
export function normalizeCode(text) {
  const code = String(text ?? '').replace(/[\s-]/g, '').toUpperCase();
  return isValidCode(code) ? code : null;
}

/** 호칭 다듬기 (스테이션 등록 화면과 같은 규칙, 12글자까지) */
export function cleanDisplayName(name) {
  return cleanName(name).slice(0, NAME_MAX);
}

/**
 * QR 주소의 # 뒤를 읽는다.
 *   '#c=ABCDEFGHJKMN&n=봄날' → { kind: 'pair', code, name }
 *   '#demo'                  → { kind: 'demo' }
 *   코드가 틀린 모양이면       → { kind: 'bad' }
 *   아무것도 없으면            → { kind: 'none' }
 */
export function parseHash(hash) {
  const text = String(hash ?? '').replace(/^#/, '');
  if (!text) return { kind: 'none' };
  if (text === 'demo') return { kind: 'demo' };
  const params = new URLSearchParams(text);
  if (!params.has('c')) return { kind: 'none' };
  const code = normalizeCode(params.get('c'));
  if (!code) return { kind: 'bad' };
  return { kind: 'pair', code, name: cleanDisplayName(params.get('n')) };
}

/** 저장된 연결 읽기. 모양이 틀리면 null */
export function parseConnection(raw) {
  try {
    const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!data || typeof data !== 'object') return null;
    const code = normalizeCode(data.code);
    if (!code) return null;
    return { code, name: cleanDisplayName(data.name) };
  } catch {
    return null;
  }
}

/**
 * 화면 제목: "봄날 어르신 활동 기록". 호칭은 적은 그대로 쓴다
 * ('님'을 붙이면 "어머니 님"처럼 어색해진다). 호칭이 없으면 "활동 기록"
 */
export function pageTitle(name) {
  const n = cleanDisplayName(name);
  return n ? `${n} 활동 기록` : '활동 기록';
}

/** 연결했을 때 안내: "연결했어요: 봄날 어르신" */
export function pairedText(name) {
  const n = cleanDisplayName(name);
  return n ? `연결했어요: ${n}` : '연결했어요';
}

// ---- Supabase ----

/**
 * RPC 주소: https://xxx.supabase.co + get_summaries → https://xxx.supabase.co/rest/v1/rpc/get_summaries
 * Supabase 화면에서 주소를 '…/rest/v1/'까지 복사해 넣어도 맞게, 끝의 /rest/v1 은 뗀다.
 */
export function rpcUrl(baseUrl, name) {
  const root = String(baseUrl).replace(/\/+$/, '').replace(/\/rest\/v1$/, '');
  return `${root}/rest/v1/rpc/${name}`;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * get_summaries 가 돌려준 값 → 코스 요약 목록 (최근 것부터).
 * 모양이 틀린 것은 버리고, 같은 courseId 는 하나만 남긴다.
 */
export function parseSummaries(data) {
  if (!Array.isArray(data)) return [];
  const seen = new Set();
  const list = [];
  for (const s of data) {
    if (!s || typeof s !== 'object') continue;
    if (typeof s.courseId !== 'string' || !DATE_RE.test(s.date ?? '')) continue;
    if (seen.has(s.courseId)) continue;
    seen.add(s.courseId);
    list.push(s);
  }
  return list.sort((a, b) => String(b.startedAt ?? b.courseId).localeCompare(String(a.startedAt ?? a.courseId)));
}

// ---- 달력 ----

/** 날짜별 코스 수: Map('2026-11-13' → 2) */
export function countByDate(summaries) {
  const map = new Map();
  for (const s of summaries) map.set(s.date, (map.get(s.date) ?? 0) + 1);
  return map;
}

const pad = (n) => String(n).padStart(2, '0');

/** '2026-11-18' → { year: 2026, month: 11 } */
export function monthOf(date) {
  const [year, month] = String(date).split('-').map(Number);
  return { year, month };
}

/** 달 옮기기: { year, month } 에 delta 달을 더한다 */
export function shiftMonth({ year, month }, delta) {
  const index = year * 12 + (month - 1) + delta;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

/** 두 달 비교: a 가 앞이면 음수 */
export function compareMonth(a, b) {
  return a.year * 12 + a.month - (b.year * 12 + b.month);
}

/** 볼 수 있는 달 범위: 이번 달부터 11달 전까지 (요약은 1년 보관) */
export function monthRange(today) {
  const max = monthOf(today);
  return { min: shiftMonth(max, -11), max };
}

/**
 * 한 달 달력 칸 (일요일부터). 앞쪽 빈칸은 null.
 * 반환: [null, null, { day: 1, date: '2026-11-01' }, ...]
 */
export function monthCells({ year, month }) {
  const first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay(); // 0 = 일요일
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const cells = Array.from({ length: first }, () => null);
  for (let day = 1; day <= days; day++) cells.push({ day, date: `${year}-${pad(month)}-${pad(day)}` });
  return cells;
}

/** 그 달에 함께한 날 수 (하루에 여러 번 해도 하루) */
export function daysInMonth(counts, { year, month }) {
  const prefix = `${year}-${pad(month)}-`;
  let n = 0;
  for (const date of counts.keys()) if (date.startsWith(prefix)) n += 1;
  return n;
}

/** 달력 아래 글: "이번 달 6일 함께했어요" / "10월에 5일 함께했어요" / 기록이 없으면 안내 */
export function monthText(days, shown, today) {
  const isThis = compareMonth(shown, monthOf(today)) === 0;
  const when = isThis ? '이번 달' : `${shown.month}월에`;
  if (days === 0) return isThis ? '이번 달 기록은 아직 없어요' : `${shown.month}월 기록은 없어요`;
  return `${when} ${days}일 함께했어요`;
}

/** 시각 글자: ISO → '오후 2:30' (한국 시간) */
export function timeText(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Seoul',
    hour: 'numeric',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(d);
  const hour = Number(parts.find((p) => p.type === 'hour').value) % 24;
  const minute = parts.find((p) => p.type === 'minute').value;
  return `${hour < 12 ? '오전' : '오후'} ${hour % 12 === 0 ? 12 : hour % 12}:${minute}`;
}


/** 한국 시간 몇 시인지 (0~23). 시각이 없으면 null */
export function seoulHour(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const hour = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Seoul', hour: 'numeric', hour12: false })
    .formatToParts(d)
    .find((p) => p.type === 'hour').value;
  return Number(hour) % 24;
}

// ---- 글자 도우미 ----

/** 받침이 있으면 a, 없으면 b: josa('숫자 기억', '을', '를') → '을' */
export function josa(word, a, b) {
  const code = String(word).charCodeAt(String(word).length - 1) - 0xac00;
  if (code < 0 || code > 11171) return b;
  return code % 28 ? a : b;
}

/**
 * 목록에서 하나 고르기. 같은 seed 면 늘 같은 것 (새로고침해도 문구가 바뀌지 않게).
 * seed 는 회차 시작 시각 같은 글자
 */
export function pickBySeed(list, seed) {
  let n = 0;
  for (const ch of String(seed)) n = (n * 31 + ch.charCodeAt(0)) >>> 0;
  return list[n % list.length];
}

/** 두 날짜 사이 날 수: daysBetween('2026-11-28', '2026-11-29') → 1 */
export function daysBetween(from, to) {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86400000);
}

/** 오늘 기준 말: 오늘 / 어제 / 그저께 / 5일 전 */
export function whenText(date, today) {
  const n = daysBetween(date, today);
  if (n <= 0) return '오늘';
  if (n === 1) return '어제';
  if (n === 2) return '그저께';
  return `${n}일 전`;
}


// ---- 회차 화면 (6-4 ~ 6-10, 2026-11-29 대시보드 목업) ----
// 표현 원칙(6-12): 센 개수만, 비율·점수·판정 없이. 화면 글자는 "완료"(맞은 개수 아님).
// 한 화면에 같은 정보를 두 번 쓰지 않는다 (위 숫자 칸에 보이는 개수를 문구로 다시 쓰지 않기).

const DOW = ['일', '월', '화', '수', '목', '금', '토'];

/** 날짜 제목: '2026-11-13' → '11월 13일 (금)' */
export function dayTitle(date) {
  const [y, m, d] = String(date).split('-').map(Number);
  return `${m}월 ${d}일 (${DOW[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]})`;
}

/** 그날의 회차, 먼저 한 것부터 (회차 탭 순서) */
export function coursesOn(summaries, date) {
  return summaries
    .filter((s) => s.date === date)
    .sort((a, b) => String(a.startedAt ?? a.courseId).localeCompare(String(b.startedAt ?? b.courseId)));
}

/** 걸린 분 (1분보다 짧으면 1). 시각이 없으면 null */
export function durationMinutes(summary) {
  const ms = Date.parse(summary.endedAt) - Date.parse(summary.startedAt);
  if (!Number.isFinite(ms) || ms < 0) return null;
  return Math.max(1, Math.round(ms / 60000));
}

/** 활동 목록을 코스 순서로 (order). 없으면 빈 목록 */
export function orderedActivities(summary) {
  return [...(summary.activities ?? [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

/** 난이도·진행 속도 글자 (스테이션 설정 값 → 화면 글자) */
export const DIFFICULTY_TEXT = { easy: '쉬움', normal: '보통', hard: '어려움' };
export const SPEED_TEXT = { NORMAL: '보통', SLOW: '천천히' };

/** 활동 하나의 난이도 글자 (activities[].difficulty, docs/course.md 4번). 손운동·예전 코스·모르는 값은 null */
export function difficultyText(activity) {
  return DIFFICULTY_TEXT[activity?.difficulty] ?? null;
}

/**
 * 모든 활동의 난이도가 같으면 그 글자, 아니면 null.
 * 난이도가 없는 활동(손운동, 예전 코스)은 빼고 견준다. 난이도가 있는 활동이 하나도 없으면 null
 */
export function sharedDifficulty(summary) {
  const texts = new Set((summary.activities ?? []).map(difficultyText).filter(Boolean));
  return texts.size === 1 ? [...texts][0] : null;
}

/**
 * 회차 정보 칸 [{ label, value }]: 시작 시간, 걸린 시간, 난이도, 진행 속도.
 * 난이도: 활동마다 다를 수 있어서 모두 같을 때만 여기 한 번 (다르면 활동 화면에서만). 진행 속도(summary.speed): 코스에 하나.
 * 값이 없으면 그 칸은 뺀다
 */
export function courseInfo(summary) {
  const rows = [];
  const start = timeText(summary.startedAt);
  if (start) rows.push({ label: '시작 시간', value: start });
  const minutes = durationMinutes(summary);
  if (minutes) rows.push({ label: '걸린 시간', value: `${minutes}분` });
  const difficulty = sharedDifficulty(summary);
  if (difficulty) rows.push({ label: '난이도', value: difficulty });
  const speed = SPEED_TEXT[summary.speed];
  if (speed) rows.push({ label: '진행 속도', value: speed });
  return rows;
}

/**
 * 회차 응원 문구 (듀오링고 느낌, 표현 원칙 6-12 안에서): { title, fact, close }
 *   title: 끝까지 다 했는지에 따라 / fact: 이번 회차에 한 일 하나 (없으면 null) / close: 맺음말
 * 이번 회차에 한 일만 센다. 지난번과 견주기·빠르기·맞은/틀린 수는 말하지 않는다.
 * 걸린 시간은 회차 정보 칸에 있어서 문구로 다시 쓰지 않는다.
 */
export function cheerText(summary, programName = (id) => id) {
  const acts = orderedActivities(summary);
  const played = acts.filter((a) => a.status === 'played');
  const seed = summary.startedAt ?? summary.courseId ?? '';
  const all = Boolean(summary.finished) && played.length > 0 && played.length === acts.length;
  let title;
  if (played.length === 0) title = '이번 코스에는 활동 기록이 없어요';
  else if (all)
    title = pickBySeed(
      [`오늘도 활동 ${played.length}개를 끝까지 함께하셨어요! 👏`, `활동 ${played.length}개 완주! 정말 수고 많으셨어요 🎉`, '끝까지 함께하셨어요! 멋져요 👏'],
      seed,
    );
  else title = pickBySeed([`활동 ${played.length}개를 함께하셨어요. 수고 많으셨어요!`, `오늘은 활동 ${played.length}개! 함께해 주셔서 고마워요 😊`], seed);

  const facts = [];
  for (const a of played) {
    const n = programName(a.program);
    if (a.rounds > 1) facts.push(`${n}${josa(n, '을', '를')} 한 번 더 해서 ${a.rounds}번이나 하셨어요 💪`);
    if (a.total > 0 && a.done === a.total)
      facts.push(a.program === 'step4-coach' ? `손운동 ${a.total}동작을 하나도 빠짐없이 완료하셨어요 🙌` : `${n} ${a.total}문제를 모두 완료하셨어요 ✨`);
  }
  if (all && played.every((a) => !a.skipped)) facts.push('건너뛰지 않고 끝까지 하셨어요 👍');

  return {
    title,
    fact: facts.length ? pickBySeed(facts, `${seed}f`) : null,
    close: played.length ? pickBySeed(['다음에도 함께해요!', '다음 만남도 기대할게요!', '오늘도 고마워요!'], `${seed}c`) : null,
  };
}

/** 방사형 끝값: 숫자 기억·가위바위보·색깔손은 한 회차가 늘 5문제라 5로 고정 (PR #152 리뷰) */
export const RADAR_MAX = 5;

/**
 * 손운동 동작 수를 5칸으로 환산 (루틴마다 동작 수가 2·6·5·3… 으로 달라서).
 * 안 했으면 0, 다 했으면 5, 그 사이는 반올림해서 1~4 로 묶는다
 * (내림이면 6동작 중 1개가 0이 되고, 반올림만 하면 16개 중 15개가 5가 된다)
 */
export function toFive(done, total) {
  if (!total || done <= 0) return 0;
  if (done >= total) return 5;
  return Math.min(4, Math.max(1, Math.round((done / total) * 5)));
}

/** 방사형 한 활동의 칸 값 (0~5). 그림에만 쓰고 글자로는 쓰지 않는다. 하지 않았거나 건너뛴 활동은 0 */
export function radarValue(activity) {
  if (activity?.status !== 'played') return 0;
  return toFive(activity.done ?? 0, activity.total ?? 0);
}

/**
 * 방사형 (6-9 B, 2026-11-26 결정 "보호자 폰 앱 회차 화면에만"): 축 = 활동 이름, 칸 = radarValue, 끝값 5 고정.
 * 지난 회차 모양 겹치기, "넓을수록 좋아요" 같은 말은 두지 않는다 (PR #152 리뷰).
 */
export function radarData(activities) {
  return { values: activities.map(radarValue), max: RADAR_MAX };
}

/**
 * 방사형 이름 아래·활동 화면 제목에 쓸 실제 기록 글자 (환산 숫자는 쓰지 않는다)
 *   short: '5동작 완료' / '4문제 완료' / '건너뜀' / '하지 않음'
 *   long:  '6동작 중 5동작 완료하셨어요' / '5문제 중 4문제 완료하셨어요'
 */
export function recordText(activity) {
  if (activity?.status === 'skipped') return { short: '건너뜀', long: '건너뛰었어요' };
  if (activity?.status !== 'played') return { short: '하지 않음', long: '하지 않았어요' };
  if (activity.program === 'step4-coach')
    return { short: `${activity.done}동작 완료`, long: `${activity.total}동작 중 ${activity.done}동작 완료하셨어요` };
  return { short: `${activity.done}문제 완료`, long: `${activity.total}문제 중 ${activity.done}문제 완료하셨어요` };
}

/** 막대 칸 모양 (화면이 무늬를 정한다): total 전체(옅게) / done 완료(꽉 참) / shown 함께 확인·rest 완료 외(테두리) / skipped 건너뜀(빗금) */
export const COLUMN_KINDS = ['total', 'done', 'shown', 'rest', 'skipped'];

/**
 * 활동 화면의 막대 + 숫자 칸 [{ kind, label, value }] (같은 순서·같은 너비로 막대가 숫자 칸 위에 선다).
 *   손운동:            전체 동작 / 완료 / 건너뜀
 *   숫자 기억·가위바위보: 전체 문제 / 완료 / 함께 확인 / 건너뜀  ("다시 해서 함"은 완료에 들어 있다)
 *   색깔손:            전체 문제 / 완료 / 완료 외               (건너뛰기가 없다)
 * 손운동의 루틴 수 칸은 두지 않는다 (아래 루틴 블록과 같은 정보)
 */
export function activityColumns(activity) {
  const total = activity.total ?? 0;
  const done = activity.done ?? 0;
  if (activity.program === 'step4-coach')
    return [
      { kind: 'total', label: '전체 동작', value: total },
      { kind: 'done', label: '완료', value: done },
      { kind: 'skipped', label: '건너뜀', value: activity.skipped ?? 0 },
    ];
  if (activity.outcomes)
    return [
      { kind: 'total', label: '전체 문제', value: total },
      { kind: 'done', label: '완료', value: done },
      { kind: 'shown', label: '함께 확인', value: activity.outcomes.shown ?? 0 },
      { kind: 'skipped', label: '건너뜀', value: activity.outcomes.skipped ?? 0 },
    ];
  return [
    { kind: 'total', label: '전체 문제', value: total },
    { kind: 'done', label: '완료', value: done },
    { kind: 'rest', label: '완료 외', value: Math.max(0, total - done) },
  ];
}

/**
 * 함께 해 볼 거리 (활동 화면 아래): 집에서 보호자와 해 볼 수 있는 비슷한 놀이 { main, how }.
 * 효과·향상 같은 말은 쓰지 않는다. 건너뜀·함께 확인이 있거나 다 완료하지 않았으면 조금 쉽게("천천히") 바꾸는 정도만.
 * 건너뛴 개수 같은 숫자는 위 숫자 칸에 있어서 다시 쓰지 않는다
 * 손운동은 루틴 그림이 그려질 때만(아는 루틴 id 가 하나라도 있을 때) "위 루틴 그림"이라고 쓴다.
 * routines 가 없는 예전 요약이나 모르는 루틴 id 뿐이면 루틴 칸이 안 그려지므로 그림 없이 말한다
 */
export function homeIdea(activity, routines = []) {
  const easy = (activity.skipped ?? 0) > 0 || (activity.outcomes?.shown ?? 0) > 0 || (activity.done ?? 0) < (activity.total ?? 0);
  switch (activity.program) {
    case 'step4-coach': {
      const look = (activity.routines ?? []).some((id) => findRoutine(id, routines)) ? '위 루틴 그림을 보면서' : '주먹 쥐기, 손 펴기 같은 손모양을';
      return easy
        ? { main: `${look}, 건너뛴 동작까지 집에서 천천히 함께 해 보세요.`, how: '보호자가 먼저 손모양을 보여 드리면 따라 하시기 쉬워요.' }
        : { main: `${look} 집에서 함께 손을 움직여 보세요.`, how: '통화하면서 "주먹 쥐고, 활짝 펴고"를 같이 해 보셔도 좋아요.' };
    }
    case 'step2-rps':
      return {
        main: `집에서 "져 주세요" 가위바위보를 ${easy ? '천천히 ' : ''}해 보세요.`,
        how: '보호자가 먼저 손을 내면, 일부러 지는 손을 내는 놀이예요. "비겨 주세요"로 바꿔도 돼요.',
      };
    case 'step1-memory':
      return { main: `숫자 ${easy ? '2개' : '2~3개'}를 불러 드리고 같은 순서로 따라 말해 보는 놀이를 해 보세요.`, how: '손가락으로 숫자를 보여 드리면 로봇처럼 해 볼 수 있어요.' };
    case 'step3-stroop':
      return {
        main: '색 이름을 다른 색 펜으로 쓴 쪽지를 만들어, 글자의 색을 말해 보는 놀이를 해 보세요.',
        how: easy ? '처음에는 글자와 색이 같은 쪽지부터 시작해 보세요.' : '예: 파란 펜으로 쓴 "빨강" → "파랑"이라고 말하기',
      };
    default:
      return null;
  }
}

/** 손 그림 아래 짧은 이름 (poses.json 의 label 은 "주먹(바위)"처럼 길어서 폰에 맞게 줄임) */
export const POSE_SHORT = { ROCK: '주먹', PAPER: '손 펴기', V: '브이', INDEX: '검지', THREE: '셋', FOUR: '넷', THUMB: '엄지 척' };

/** 루틴 id → 루틴 (src/data/routines.json). 모르는 id 는 null */
export function findRoutine(id, routines) {
  return routines.find((r) => r.id === id) ?? null;
}

/** 루틴 동작 수 글자: '2동작 × 3번' / '5동작' */
export function routineSizeText(routine) {
  const n = routine.steps.length;
  const repeat = Math.max(1, routine.repeat ?? 1);
  return repeat > 1 ? `${n}동작 × ${repeat}번` : `${n}동작`;
}

/** 반응 시간 글자: 1400 → '1.4초'. 없으면 '' */
export function reactionText(ms) {
  return Number.isFinite(ms) && ms > 0 ? `${(ms / 1000).toFixed(1)}초` : '';
}

// ---- 첫 화면: 오늘의 대화거리 · 좋아하시는 활동 · 반응 시간 · 참여 리듬 ----

/**
 * 오늘의 대화거리: 오늘(접속한 날) 전의 가장 최근 회차 2개를 함께 보고 하나만 고른다 → { source, text } | null
 *   고르는 순서: 한 번 더 하기 → 처음 해 본 루틴 → 한 손운동 루틴 → 함께한 활동 질문 (판정 없이 한 일만)
 *   source: '어제 · 5일 전' (어떤 기록을 보고 골랐는지)
 */
export function talkTopic(summaries, today, routines = [], programName = (id) => id) {
  const recent = summaries
    .filter((s) => s.date < today)
    .sort((a, b) => String(b.startedAt ?? b.courseId).localeCompare(String(a.startedAt ?? a.courseId)))
    .slice(0, 2);
  if (!recent.length) return null;
  const both = recent.length === 2;
  const source = [...new Set(recent.map((s) => whenText(s.date, today)))].join(' · ');
  const acts = recent.flatMap((s) => orderedActivities(s).filter((a) => a.status === 'played').map((a) => ({ a, s })));
  const title = (id) => findRoutine(id, routines)?.title ?? null;

  // 1. 한 번 더 하기: 어르신이 스스로 고른 활동
  const again = acts.find(({ a }) => a.rounds > 1);
  if (again) {
    const n = programName(again.a.program);
    return { source, text: `${both ? '최근 두 번' : '지난번'} 중에 ${n}${josa(n, '을', '를')} 한 번 더 하신 적이 있어요. 재미있으셨는지 여쭤봐 주세요.` };
  }
  // 2. 처음 해 본 루틴 (그 회차 전 기록에 없던 루틴)
  for (const { a, s } of acts) {
    const start = String(s.startedAt ?? s.courseId);
    for (const id of a.routines ?? []) {
      const seen = summaries.some((x) => String(x.startedAt ?? x.courseId) < start && (x.activities ?? []).some((y) => (y.routines ?? []).includes(id)));
      if (!seen && title(id)) return { source, text: `최근에 손운동 "${title(id)}" 루틴을 처음 해 보셨어요. 어떤 동작이었는지 여쭤봐 주세요.` };
    }
  }
  // 3. 한 손운동 루틴 (두 번 모두 같은 루틴이면 "두 번 모두")
  const names = [...new Set(acts.flatMap(({ a }) => a.routines ?? []))].map(title).filter(Boolean).slice(0, 2);
  if (names.length) {
    const what = names.length === 2 ? `"${names[0]}"${josa(names[0], '과', '와')} "${names[1]}"${josa(names[1], '을', '를')}` : `"${names[0]}"${josa(names[0], '을', '를')}`;
    const lead = both && names.length === 1 ? '최근 두 번 모두 손운동에서' : '최근 손운동에서';
    return { source, text: `${lead} ${what} 하셨어요. 통화하면서 같이 손을 움직여 보자고 해 보세요.` };
  }
  // 4. 그 밖
  return { source, text: `${both ? '최근 두 번' : '지난번에'} 로봇손과 함께하셨어요. 어떤 활동이 제일 재미있으셨는지 여쭤봐 주세요.` };
}

/** 오늘 기준 최근 n일 안의 요약 */
function within(summaries, today, days) {
  return summaries.filter((s) => {
    const n = daysBetween(s.date, today);
    return n >= 0 && n < days;
  });
}

/**
 * 좋아하시는 활동 (최근 한 달): { again, counts }
 *   again:  스스로 "한 번 더 하기"를 고른 날 수가 많은 활동부터 [{ program, days }] (0인 활동은 뺌)
 *           같은 날 여러 회차에서 골라도 하루로 센다 (회차 수가 아니라 날 수)
 *   counts: 활동별 한 횟수 ("한 번 더 하기" 포함, rounds 합), programs 순서 그대로 [{ program, count }]
 *           (많은 순으로 바꾸지 않는다: 색과 자리가 활동을 따라가게)
 */
export function favorites(summaries, today, programs, days = 30) {
  const recent = within(summaries, today, days);
  const again = programs
    .map((program) => ({ program, days: new Set(recent.filter((s) => (s.activities ?? []).some((a) => a.program === program && a.rounds > 1)).map((s) => s.date)).size }))
    .filter((x) => x.days > 0)
    .sort((a, b) => b.days - a.days);
  const counts = programs.map((program) => ({
    program,
    count: recent.reduce((sum, s) => sum + (s.activities ?? []).filter((a) => a.program === program && a.status === 'played').reduce((k, a) => k + (a.rounds ?? 1), 0), 0),
  }));
  return { again, counts };
}

/**
 * 참여 리듬 (최근 8주): { byDow, top, when, avgMinutes, total }
 *   byDow: 요일별 회차 수 [일, 월, …, 토] / top: 가장 많은 요일 글자들 ['목']
 *   when: top 요일에 한 회차만 보고 '오전' | '오후'. 오전·오후가 같거나 시각을 모르면 null
 *   연속 기록(스트릭)·"오래 안 하셨어요" 같은 말은 만들지 않는다 (6-2)
 */
export function rhythm(summaries, today, days = 56) {
  const recent = within(summaries, today, days);
  const byDow = Array(7).fill(0);
  const dows = recent.map((s) => {
    const [y, m, d] = s.date.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  });
  for (const i of dows) byDow[i] += 1;
  const max = Math.max(...byDow);
  const top = max > 0 ? byDow.map((n, i) => (n === max ? DOW[i] : null)).filter(Boolean) : [];
  let am = 0;
  let pm = 0;
  let minutes = 0;
  let timed = 0;
  recent.forEach((s, k) => {
    const hour = seoulHour(s.startedAt);
    if (hour !== null && byDow[dows[k]] === max) hour < 12 ? (am += 1) : (pm += 1);
    const min = durationMinutes(s);
    if (min) {
      minutes += min;
      timed += 1;
    }
  });
  const when = am > pm ? '오전' : pm > am ? '오후' : null;
  return { byDow, top, when, avgMinutes: timed ? Math.round(minutes / timed) : null, total: recent.length };
}

/**
 * 참여 리듬 한 줄. 지난 일을 그대로 말한다 ("함께하세요" 같은 권유 아님).
 *   - "주로"는 가장 많은 요일에 2번 이상 했을 때만 (1회차뿐이거나 요일마다 한 번씩이면 빼기)
 *   - 가장 많은 요일이 넷 이상이면 요일을 늘어놓지 않고 "여러 요일에 고르게"
 *   - 오전·오후를 정할 수 없으면(when = null) 빼기
 */
export function rhythmText({ byDow, top, when }) {
  if (!top.length) return '최근 8주 기록이 아직 없어요.';
  const time = when ? ` ${when}에` : '에';
  if (top.length >= 4) return when ? `여러 요일에 고르게, ${when}에 많이 함께하셨어요.` : '여러 요일에 고르게 함께하셨어요.';
  const often = Math.max(...byDow) >= 2 ? '주로 ' : '';
  return `${often}${top.join('·')}요일${time} 함께하셨어요.`;
}

/**
 * 반응 시간: 한 활동의 날짜별 평균 반응 시간 (ms), 날짜 오름차순, 최근 limit 날만.
 * 하루에 여러 번 했으면 문제 수(total)로 가중 평균한다 (스테이션 결과 화면과 같은 계산, docs/course.md 5번).
 * 반응 시간이 없는 날은 뺀다. 목표선·정상선·"빨라졌어요" 같은 판정은 두지 않는다 (6-11).
 */
export function reactionByDate(summaries, program, limit = 8) {
  const byDate = new Map();
  for (const s of summaries) {
    for (const a of s.activities ?? []) {
      if (a.program !== program || a.status !== 'played' || !(a.avgReactionMs > 0) || !(a.total > 0)) continue;
      const cur = byDate.get(s.date) ?? { sum: 0, n: 0 };
      cur.sum += a.avgReactionMs * a.total;
      cur.n += a.total;
      byDate.set(s.date, cur);
    }
  }
  return [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-limit)
    .map(([date, { sum, n }]) => ({ date, ms: Math.round(sum / n) }));
}

/** 반응 시간을 재는 방법 (그래프 아래 한 줄) */
export const REACTION_NOTE = {
  'step4-coach': '손운동은 동작이 시작된 뒤 손모양을 유지해 마칠 때까지예요 (유지 1초 포함).',
  'step2-rps': '가위바위보는 문제가 나온 뒤 첫 답까지예요.',
  'step1-memory': '숫자 기억은 첫 도전에서 숫자 하나를 입력하는 데 걸린 평균이에요.',
  'step3-stroop': '색깔손은 문제가 나온 뒤 답까지예요.',
};

/** 날짜 짧은 글자: '2026-11-13' → '11/13' */
export function shortDate(date) {
  const [, m, d] = String(date).split('-').map(Number);
  return `${m}/${d}`;
}


/**
 * 보고서 파일 이름 (인쇄 → PDF로 저장할 때 브라우저가 문서 제목을 파일 이름으로 쓴다).
 * '손잇다 활동 기록 2026-11-24 순자 님'. 파일 이름에 쓸 수 없는 글자는 뺀다.
 * demo(예시 화면 #demo)면 '손잇다 활동 기록 (예시) …' — 가상 인물 기록이 실제 기록처럼 돌아다니지 않게
 */
export function reportTitle(name, date, demo = false) {
  const who = cleanDisplayName(name).replace(/[\\/:*?"<>|]/g, '');
  return `손잇다 활동 기록${demo ? ' (예시)' : ''} ${date}${who ? ` ${who}` : ''}`;
}
