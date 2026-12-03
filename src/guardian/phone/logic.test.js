import { describe, it, expect } from 'vitest';
import {
  normalizeCode,
  cleanDisplayName,
  parseHash,
  parseConnection,
  pageTitle,
  pairedText,
  rpcUrl,
  parseSummaries,
  countByDate,
  monthOf,
  shiftMonth,
  compareMonth,
  monthRange,
  monthCells,
  daysInMonth,
  monthText,
  timeText,
  seoulHour,
  josa,
  pickBySeed,
  daysBetween,
  whenText,
  dayTitle,
  coursesOn,
  durationMinutes,
  orderedActivities,
  courseInfo,
  difficultyText,
  sharedDifficulty,
  cheerText,
  radarData,
  radarValue,
  toFive,
  recordText,
  RADAR_MAX,
  activityColumns,
  homeIdea,
  findRoutine,
  routineSizeText,
  POSE_SHORT,
  reactionText,
  talkTopic,
  favorites,
  rhythm,
  rhythmText,
  reactionByDate,
  shortDate,
  REACTION_NOTE,
  reportTitle,
} from './logic.js';
import { pairingUrl } from '../logic.js';
import { demoSummaries } from './demo.js';

const CODE = 'ABCDEFGHJKMN';

describe('연결 코드 입력', () => {
  it('빈칸·- 를 빼고 대문자로 바꾼다', () => {
    expect(normalizeCode('abcd-efgh-jkmn')).toBe(CODE);
    expect(normalizeCode(' ABCD EFGH JKMN ')).toBe(CODE);
  });

  it('모양이 틀리면 null', () => {
    expect(normalizeCode('ABCD-EFGH')).toBeNull(); // 짧음
    expect(normalizeCode('ABCD-EFGH-JKM0')).toBeNull(); // 0 은 쓰지 않는 글자
    expect(normalizeCode('')).toBeNull();
    expect(normalizeCode(null)).toBeNull();
  });
});

describe('parseHash', () => {
  it('스테이션이 만든 QR 주소를 그대로 읽는다', () => {
    const hash = new URL(pairingUrl(CODE, '봄날 어르신')).hash;
    expect(parseHash(hash)).toEqual({ kind: 'pair', code: CODE, name: '봄날 어르신' });
  });

  it('호칭이 없어도 연결한다', () => {
    expect(parseHash(`#c=${CODE}`)).toEqual({ kind: 'pair', code: CODE, name: '' });
  });

  it('호칭은 다듬고 12글자까지', () => {
    expect(parseHash(`#c=${CODE}&n=${encodeURIComponent('  봄날   어르신 ')}`).name).toBe('봄날 어르신');
    expect(parseHash(`#c=${CODE}&n=${'가'.repeat(20)}`).name).toHaveLength(12);
  });

  it('#demo 는 예시 화면', () => {
    expect(parseHash('#demo')).toEqual({ kind: 'demo' });
  });

  it('코드 모양이 틀리면 bad, 아무것도 없으면 none', () => {
    expect(parseHash('#c=ABC')).toEqual({ kind: 'bad' });
    expect(parseHash('')).toEqual({ kind: 'none' });
    expect(parseHash('#')).toEqual({ kind: 'none' });
    expect(parseHash('#other=1')).toEqual({ kind: 'none' });
  });
});

describe('저장된 연결', () => {
  it('맞는 모양이면 읽는다', () => {
    expect(parseConnection(JSON.stringify({ code: CODE, name: '해님' }))).toEqual({ code: CODE, name: '해님' });
  });

  it('깨졌거나 코드가 틀리면 null', () => {
    expect(parseConnection('{깨짐')).toBeNull();
    expect(parseConnection(null)).toBeNull();
    expect(parseConnection(JSON.stringify({ code: 'short' }))).toBeNull();
  });
});

describe('제목·안내 글', () => {
  it('호칭은 적은 그대로 쓴다 (님을 붙이지 않음)', () => {
    expect(pageTitle('봄날 어르신')).toBe('봄날 어르신 활동 기록');
    expect(pageTitle('어머니')).toBe('어머니 활동 기록');
    expect(pageTitle('')).toBe('활동 기록');
    expect(pairedText('해바라기님')).toBe('연결했어요: 해바라기님');
    expect(pairedText(undefined)).toBe('연결했어요');
    expect(cleanDisplayName(undefined)).toBe('');
  });
});

describe('Supabase', () => {
  it('RPC 주소 (끝의 / 는 하나만)', () => {
    expect(rpcUrl('https://x.supabase.co/', 'get_summaries')).toBe('https://x.supabase.co/rest/v1/rpc/get_summaries');
    expect(rpcUrl('https://x.supabase.co', 'get_summaries')).toBe('https://x.supabase.co/rest/v1/rpc/get_summaries');
  });

  it('주소를 /rest/v1/ 까지 복사해 넣어도 겹치지 않는다', () => {
    expect(rpcUrl('https://x.supabase.co/rest/v1/', 'get_summaries')).toBe('https://x.supabase.co/rest/v1/rpc/get_summaries');
    expect(rpcUrl('https://x.supabase.co/rest/v1', 'get_summaries')).toBe('https://x.supabase.co/rest/v1/rpc/get_summaries');
  });

  it('요약 목록: 모양이 틀린 것은 버리고, 같은 코스는 하나만, 최근 것부터', () => {
    const a = { courseId: '2026-11-13T01:05:00.000Z', date: '2026-11-13', startedAt: '2026-11-13T01:05:00.000Z' };
    const b = { courseId: '2026-11-17T01:15:00.000Z', date: '2026-11-17', startedAt: '2026-11-17T01:15:00.000Z' };
    expect(parseSummaries([a, b, a, null, { courseId: 'x' }, { date: '2026-11-01' }])).toEqual([b, a]);
    expect(parseSummaries({ not: 'list' })).toEqual([]);
  });
});

describe('달력', () => {
  it('날짜별 코스 수', () => {
    const counts = countByDate([{ date: '2026-11-13' }, { date: '2026-11-13' }, { date: '2026-11-17' }]);
    expect(counts.get('2026-11-13')).toBe(2);
    expect(counts.get('2026-11-17')).toBe(1);
  });

  it('달 옮기기는 해를 넘는다', () => {
    expect(shiftMonth({ year: 2026, month: 11 }, 2)).toEqual({ year: 2027, month: 1 });
    expect(shiftMonth({ year: 2026, month: 1 }, -1)).toEqual({ year: 2025, month: 12 });
    expect(monthOf('2026-11-18')).toEqual({ year: 2026, month: 11 });
    expect(compareMonth({ year: 2026, month: 1 }, { year: 2025, month: 12 })).toBeGreaterThan(0);
  });

  it('볼 수 있는 달은 이번 달부터 11달 전까지 (1년 보관)', () => {
    expect(monthRange('2026-11-18')).toEqual({ min: { year: 2025, month: 12 }, max: { year: 2026, month: 11 } });
  });

  it('2026년 11월은 일요일에 시작하고 30일까지', () => {
    const cells = monthCells({ year: 2026, month: 11 });
    expect(cells[0]).toEqual({ day: 1, date: '2026-11-01' });
    expect(cells.at(-1)).toEqual({ day: 30, date: '2026-11-30' });
  });

  it('2026년 12월은 화요일에 시작해서 앞에 빈칸 2개', () => {
    const cells = monthCells({ year: 2026, month: 12 });
    expect(cells.slice(0, 3)).toEqual([null, null, { day: 1, date: '2026-12-01' }]);
    expect(cells.filter(Boolean)).toHaveLength(31);
  });

  it('윤년 2월', () => {
    expect(monthCells({ year: 2028, month: 2 }).filter(Boolean)).toHaveLength(29);
  });

  it('그 달에 함께한 날 수 (하루 여러 번은 하루)', () => {
    const counts = countByDate([{ date: '2026-11-13' }, { date: '2026-11-13' }, { date: '2026-11-17' }, { date: '2026-10-30' }]);
    expect(daysInMonth(counts, { year: 2026, month: 11 })).toBe(2);
    expect(daysInMonth(counts, { year: 2026, month: 10 })).toBe(1);
  });

  it('달력 아래 글: 센 것만, 판정 없이', () => {
    const today = '2026-11-18';
    expect(monthText(6, { year: 2026, month: 11 }, today)).toBe('이번 달 6일 함께했어요');
    expect(monthText(5, { year: 2026, month: 10 }, today)).toBe('10월에 5일 함께했어요');
    expect(monthText(0, { year: 2026, month: 11 }, today)).toBe('이번 달 기록은 아직 없어요');
    expect(monthText(0, { year: 2026, month: 9 }, today)).toBe('9월 기록은 없어요');
  });

  it('시각 글자는 한국 시간', () => {
    expect(timeText('2026-11-13T01:05:00.000Z')).toBe('오전 10:05');
    expect(timeText('2026-11-13T05:30:00.000Z')).toBe('오후 2:30');
    expect(timeText('2026-11-13T03:00:00.000Z')).toBe('오후 12:00');
    expect(timeText('2026-11-12T15:00:00.000Z')).toBe('오전 12:00');
    expect(timeText('엉뚱')).toBe('');
  });
});

describe('예시 데이터 (#demo)', () => {
  const today = '2026-11-18';
  const list = demoSummaries(today);

  it('모두 요약 모양이고 최근 것부터, 오늘을 넘지 않는다', () => {
    expect(parseSummaries(list)).toEqual(list);
    expect(list[0].date).toBe('2026-11-17');
    expect(list.every((s) => s.date <= today)).toBe(true);
  });

  it('하루에 두 번 한 날이 있다 (회차 탭 확인용)', () => {
    expect([...countByDate(list).values()]).toContain(2);
  });

  it('지난달 기록도 있다 (달 넘기기 확인용)', () => {
    expect(list.some((s) => s.date.startsWith('2026-10-'))).toBe(true);
  });

  it('활동 수가 맞는다: outcomes 합 = total, first+second = done, 건너뛴 활동은 0', () => {
    for (const s of list) {
      expect(s.activities.map((a) => a.order)).toEqual([1, 2, 3, 4]);
      for (const a of s.activities) {
        if (a.status !== 'played') {
          expect([a.total, a.done, a.rounds]).toEqual([0, 0, 0]);
          continue;
        }
        expect(a.done + a.skipped).toBeLessThanOrEqual(a.total);
        if (a.outcomes) {
          const o = a.outcomes;
          expect(o.first + o.second + o.shown + o.skipped).toBe(a.total);
          expect(o.first + o.second).toBe(a.done);
          expect(o.skipped).toBe(a.skipped);
        }
      }
    }
  });

  it('실제 앱 숫자와 같다: 손운동 = 루틴 동작 수 × 반복의 합, 나머지 = 한 회차 5문제 (PR #152 리뷰)', async () => {
    const routines = (await import('../../data/routines.json')).default;
    const motions = (id) => {
      const r = routines.find((x) => x.id === id);
      return r.steps.length * Math.max(1, r.repeat ?? 1);
    };
    expect(motions('basic-grip')).toBe(6); // 2동작 × 3번
    for (const s of list) {
      for (const a of s.activities) {
        if (a.status !== 'played') continue;
        if (a.program === 'step4-coach') expect(a.total).toBe(a.routines.reduce((n, id) => n + motions(id), 0));
        else expect(a.total).toBe(5 * a.rounds);
      }
    }
    expect(list.some((s) => s.activities.some((a) => a.rounds > 1))).toBe(true); // "한 번 더" 회차도 있다
  });

  it('손운동 루틴은 routines.json 에 있는 id', async () => {
    const routines = (await import('../../data/routines.json')).default;
    const ids = new Set(routines.map((r) => r.id));
    for (const s of list) for (const id of s.activities[0].routines ?? []) expect(ids.has(id)).toBe(true);
  });

  it('시작 시각은 한국 시간 그대로', () => {
    const twice = list.filter((s) => s.date === '2026-11-13');
    expect(twice.map((s) => timeText(s.startedAt))).toEqual(['오후 2:30', '오전 10:05']);
  });
});


// ---- 회차 화면 (2026-11-29 대시보드 목업) ----

const ROUTINES = [
  { id: 'basic-grip', title: '손 깨우기', repeat: 3, steps: [{ pose: 'ROCK' }, { pose: 'PAPER' }] },
  { id: 'day-closing', title: '하루 마무리', repeat: 1, steps: [{ pose: 'ROCK' }, { pose: 'THUMB' }, { pose: 'PAPER' }] },
  { id: 'finger-count', title: '손가락 숫자 세기', repeat: 1, steps: [{ pose: 'INDEX' }] },
];
const NAMES = { 'step4-coach': '손운동', 'step2-rps': '가위바위보', 'step1-memory': '숫자 기억', 'step3-stroop': '색깔손' };
const nameOf = (id) => NAMES[id];
const PROGRAMS = ['step4-coach', 'step2-rps', 'step1-memory', 'step3-stroop'];
const played = (o) => ({ status: 'played', rounds: 1, skipped: 0, avgReactionMs: null, outcomes: null, routines: null, ...o });

/** 요약 하나 만들기: date 'YYYY-MM-DD', time 'HH:MM'(한국), minutes, activities */
function course(date, time, activities, { minutes = 20, finished = true } = {}) {
  const start = new Date(`${date}T${time}:00+09:00`);
  return {
    courseId: start.toISOString(),
    date,
    startedAt: start.toISOString(),
    endedAt: new Date(start.getTime() + minutes * 60000).toISOString(),
    finished,
    activities: activities.map((a, i) => ({ order: i + 1, ...a })),
  };
}

const FOUR = [
  played({ program: 'step4-coach', total: 6, done: 6, routines: ['basic-grip'] }),
  played({ program: 'step2-rps', total: 5, done: 4, outcomes: { first: 3, second: 1, shown: 1, skipped: 0 } }),
  played({ program: 'step1-memory', total: 5, done: 4, skipped: 1, outcomes: { first: 2, second: 2, shown: 0, skipped: 1 } }),
  played({ program: 'step3-stroop', total: 5, done: 5 }),
];

describe('회차 고르기', () => {
  it('날짜 제목', () => {
    expect(dayTitle('2026-11-13')).toBe('11월 13일 (금)');
    expect(dayTitle('2026-11-18')).toBe('11월 18일 (수)');
  });

  it('그날 회차를 먼저 한 것부터 (회차 탭 순서)', () => {
    const list = [course('2026-11-13', '14:30', []), course('2026-11-13', '10:05', []), course('2026-11-12', '10:00', [])];
    expect(coursesOn(list, '2026-11-13').map((s) => timeText(s.startedAt))).toEqual(['오전 10:05', '오후 2:30']);
  });

  it('걸린 분 (짧아도 1분, 시각이 없으면 null)', () => {
    expect(durationMinutes({ startedAt: '2026-11-13T01:05:00Z', endedAt: '2026-11-13T01:27:00Z' })).toBe(22);
    expect(durationMinutes({ startedAt: '2026-11-13T01:05:00Z', endedAt: '2026-11-13T01:05:10Z' })).toBe(1);
    expect(durationMinutes({ startedAt: '2026-11-13T01:05:00Z', endedAt: null })).toBe(null);
  });

  it('활동은 코스 순서(order)대로', () => {
    expect(orderedActivities({ activities: [{ order: 2 }, { order: 1 }] }).map((a) => a.order)).toEqual([1, 2]);
    expect(orderedActivities({})).toEqual([]);
  });
});

describe('글자 도우미', () => {
  it('받침에 따라 조사', () => {
    expect(josa('숫자 기억', '을', '를')).toBe('을');
    expect(josa('가위바위보', '을', '를')).toBe('를');
    expect(josa('손가락 숫자 세기', '과', '와')).toBe('와');
    expect(josa('반가운 만남', '과', '와')).toBe('과');
  });

  it('같은 seed 면 늘 같은 것', () => {
    const list = ['가', '나', '다'];
    expect(pickBySeed(list, 'abc')).toBe(pickBySeed(list, 'abc'));
    expect(list).toContain(pickBySeed(list, '2026-11-13T01:05:00.000Z'));
  });

  it('오늘 기준 말', () => {
    expect(daysBetween('2026-11-28', '2026-11-29')).toBe(1);
    expect(whenText('2026-11-29', '2026-11-29')).toBe('오늘');
    expect(whenText('2026-11-28', '2026-11-29')).toBe('어제');
    expect(whenText('2026-11-27', '2026-11-29')).toBe('그저께');
    expect(whenText('2026-11-24', '2026-11-29')).toBe('5일 전');
  });

  it('한국 시간 몇 시', () => {
    expect(seoulHour('2026-11-13T01:05:00Z')).toBe(10);
    expect(seoulHour('2026-11-13T05:30:00Z')).toBe(14);
    expect(seoulHour('nope')).toBe(null);
  });
});

describe('회차 정보 칸', () => {
  it('시작 시간·걸린 시간', () => {
    expect(courseInfo(course('2026-11-13', '10:05', [], { minutes: 22 }))).toEqual([
      { label: '시작 시간', value: '오전 10:05' },
      { label: '걸린 시간', value: '22분' },
    ]);
  });

  it('진행 속도는 summary.speed, 값이 없거나 모르는 값이면 뺀다', () => {
    const c = course('2026-11-13', '10:05', []);
    expect(courseInfo({ ...c, speed: 'SLOW' }).slice(2)).toEqual([{ label: '진행 속도', value: '천천히' }]);
    expect(courseInfo({ ...c, speed: null }).map((r) => r.label)).toEqual(['시작 시간', '걸린 시간']);
    expect(courseInfo({ ...c, speed: 'weird' }).map((r) => r.label)).toEqual(['시작 시간', '걸린 시간']);
  });

  it('난이도는 모든 활동이 같을 때만 회차 정보에 한 번 (손운동 null은 빼고 견줌)', () => {
    const acts = (d2, d1, d3) => [
      { order: 1, program: 'step4-coach', difficulty: null },
      { order: 2, program: 'step2-rps', difficulty: d2 },
      { order: 3, program: 'step1-memory', difficulty: d1 },
      { order: 4, program: 'step3-stroop', difficulty: d3 },
    ];
    const c = { ...course('2026-11-13', '10:05', []), speed: 'NORMAL' };
    expect(courseInfo({ ...c, activities: acts('easy', 'easy', 'easy') }).slice(2)).toEqual([
      { label: '난이도', value: '쉬움' },
      { label: '진행 속도', value: '보통' },
    ]);
    expect(courseInfo({ ...c, activities: acts('normal', 'easy', 'easy') }).map((r) => r.label)).not.toContain('난이도');
    expect(courseInfo({ ...c, activities: acts(null, null, null) }).map((r) => r.label)).not.toContain('난이도');
  });
});

describe('난이도 글자', () => {
  it('활동 하나: easy·normal·hard → 쉬움·보통·어려움, 없거나 모르는 값은 null', () => {
    expect(difficultyText({ difficulty: 'easy' })).toBe('쉬움');
    expect(difficultyText({ difficulty: 'normal' })).toBe('보통');
    expect(difficultyText({ difficulty: 'hard' })).toBe('어려움');
    expect(difficultyText({ difficulty: null })).toBe(null);
    expect(difficultyText({})).toBe(null);
    expect(difficultyText({ difficulty: 'weird' })).toBe(null);
  });

  it('모두 같으면 그 글자: 난이도 없는 활동은 빼고 견주고, 하나도 없으면 null', () => {
    const s = (...ds) => ({ activities: ds.map((difficulty) => ({ difficulty })) });
    expect(sharedDifficulty(s(null, 'hard', 'hard'))).toBe('어려움');
    expect(sharedDifficulty(s('easy', 'hard'))).toBe(null);
    expect(sharedDifficulty(s(null, null))).toBe(null);
    expect(sharedDifficulty({})).toBe(null);
  });

  it('예시 데이터(#demo): 활동마다 난이도가 섞여 있어서 회차 정보에는 진행 속도만', () => {
    const d = demoSummaries('2026-11-18')[0];
    expect(courseInfo(d).map((r) => r.label)).toEqual(['시작 시간', '걸린 시간', '진행 속도']);
    expect(orderedActivities(d).map(difficultyText)).toEqual([null, '보통', '쉬움', '쉬움']);
  });
});

describe('회차 응원 문구', () => {
  it('끝까지 다 하면 "끝까지" 제목 중 하나, 같은 회차면 늘 같은 문구', () => {
    const c = course('2026-11-13', '10:05', FOUR);
    const t = cheerText(c, nameOf);
    expect([
      '오늘도 활동 4개를 끝까지 함께하셨어요! 👏',
      '활동 4개 완주! 정말 수고 많으셨어요 🎉',
      '끝까지 함께하셨어요! 멋져요 👏',
    ]).toContain(t.title);
    expect(cheerText(c, nameOf)).toEqual(t);
    expect(['다음에도 함께해요!', '다음 만남도 기대할게요!', '오늘도 고마워요!']).toContain(t.close);
  });

  it('가운데 줄은 이번 회차에 한 일 (모두 완료한 활동)', () => {
    const t = cheerText(course('2026-11-13', '10:05', FOUR), nameOf);
    expect(['손운동 6동작을 하나도 빠짐없이 완료하셨어요 🙌', '색깔손 5문제를 모두 완료하셨어요 ✨']).toContain(t.fact);
  });

  it('한 번 더 하기를 했으면 그것도 후보, 받침에 맞는 조사', () => {
    const acts = [played({ program: 'step1-memory', total: 10, done: 8, rounds: 2 })];
    expect(cheerText(course('2026-11-13', '10:05', acts), nameOf).fact).toBe('숫자 기억을 한 번 더 해서 2번이나 하셨어요 💪');
  });

  it('중간에 마치면 한 활동 수만, 끝까지 하지 않았는데 "끝까지" 문구는 안 나온다', () => {
    const acts = [
      played({ program: 'step4-coach', total: 6, done: 5, skipped: 1, routines: ['basic-grip'] }),
      played({ program: 'step2-rps', total: 5, done: 4, outcomes: { first: 3, second: 1, shown: 1, skipped: 0 } }),
      { program: 'step1-memory', status: 'skipped' },
      { program: 'step3-stroop', status: 'notPlayed' },
    ];
    const t = cheerText(course('2026-11-13', '10:05', acts, { finished: false }), nameOf);
    expect(t.title).toMatch(/활동 2개/);
    expect(t.fact).toBe(null); // 모두 완료한 활동도, 한 번 더 하기도 없음 → 가운데 줄 없음
  });

  it('걸린 시간·지난번과 견주기·빠르기는 말하지 않는다', () => {
    for (const s of demoSummaries('2026-11-18')) {
      const t = cheerText(s, nameOf);
      for (const text of [t.title, t.fact, t.close].filter(Boolean)) expect(text).not.toMatch(/분 동안|지난번|저번|빨라|느려|%|점수|정답|등급|틀/);
    }
  });

  it('활동 기록이 없으면 그렇게 적는다', () => {
    expect(cheerText(course('2026-11-13', '10:05', [{ program: 'step4-coach', status: 'notPlayed' }], { finished: false })).title).toBe(
      '이번 코스에는 활동 기록이 없어요',
    );
  });
});

describe('방사형 (6-9 B, 끝값 5 고정)', () => {
  it('toFive: 안 했으면 0, 다 했으면 5, 그 사이는 1~4', () => {
    expect(toFive(0, 6)).toBe(0);
    expect(toFive(3, 0)).toBe(0);
    expect(toFive(6, 6)).toBe(5);
    expect(toFive(7, 6)).toBe(5);
    expect(toFive(1, 6)).toBe(1);
    expect(toFive(1, 16)).toBe(1);
    expect(toFive(15, 16)).toBe(4);
    expect(toFive(8, 9)).toBe(4);
  });

  it('radarValue·radarData: 다 했을 때만 5, 건너뛴·하지 않은 활동은 0', () => {
    expect(radarValue(played({ program: 'step1-memory', total: 10, done: 9, rounds: 2 }))).toBe(4);
    expect(radarValue({ status: 'skipped' })).toBe(0);
    expect(radarData([played({ total: 5, done: 5 }), { status: 'notPlayed' }])).toEqual({ values: [5, 0], max: RADAR_MAX });
    expect(RADAR_MAX).toBe(5);
  });

  it('기록 글자: 손운동도 "완료" (환산 숫자·분수 모양 아님)', () => {
    expect(recordText(played({ program: 'step4-coach', total: 6, done: 5 }))).toEqual({ short: '5동작 완료', long: '6동작 중 5동작 완료하셨어요' });
    expect(recordText(played({ program: 'step2-rps', total: 5, done: 4 }))).toEqual({ short: '4문제 완료', long: '5문제 중 4문제 완료하셨어요' });
    expect(recordText({ status: 'skipped' }).short).toBe('건너뜀');
    expect(recordText({ status: 'notPlayed' }).short).toBe('하지 않음');
  });
});

describe('활동 화면: 막대 + 숫자 칸', () => {
  it('손운동: 전체 동작 / 완료 / 건너뜀 (루틴 수 칸은 없음)', () => {
    expect(activityColumns(played({ program: 'step4-coach', total: 9, done: 8, skipped: 1 })).map((c) => [c.kind, c.label, c.value])).toEqual([
      ['total', '전체 동작', 9],
      ['done', '완료', 8],
      ['skipped', '건너뜀', 1],
    ]);
  });

  it('숫자 기억·가위바위보: 전체 문제 / 완료 / 함께 확인 / 건너뜀 ("한 번에·다시 해서" 칸 없음)', () => {
    expect(activityColumns(FOUR[2]).map((c) => [c.label, c.value])).toEqual([
      ['전체 문제', 5],
      ['완료', 4],
      ['함께 확인', 0],
      ['건너뜀', 1],
    ]);
  });

  it('색깔손: 전체 문제 / 완료 / 완료 외', () => {
    expect(activityColumns(played({ program: 'step3-stroop', total: 5, done: 3 })).map((c) => [c.label, c.value])).toEqual([
      ['전체 문제', 5],
      ['완료', 3],
      ['완료 외', 2],
    ]);
  });

  it('예시 데이터: 전체 칸 = 나머지 칸의 합', () => {
    for (const s of demoSummaries('2026-11-18'))
      for (const a of s.activities) {
        if (a.status !== 'played') continue;
        const [total, ...rest] = activityColumns(a);
        expect(rest.reduce((n, c) => n + c.value, 0)).toBe(total.value);
      }
  });
});

describe('활동 화면: 손운동 루틴·함께 해 볼 거리', () => {
  it('루틴 찾기와 동작 수 글자', () => {
    expect(findRoutine('basic-grip', ROUTINES).title).toBe('손 깨우기');
    expect(findRoutine('nope', ROUTINES)).toBe(null);
    expect(routineSizeText(ROUTINES[0])).toBe('2동작 × 3번');
    expect(routineSizeText(ROUTINES[1])).toBe('3동작');
  });

  it('실제 routines.json 의 손모양은 모두 짧은 이름이 있다', async () => {
    const real = (await import('../../data/routines.json')).default;
    for (const r of real) for (const st of r.steps) expect(POSE_SHORT[st.pose]).toBeTruthy();
  });

  it('활동마다 제안이 있고, 건너뜀·함께 확인이 있으면 조금 쉽게', () => {
    for (const p of PROGRAMS) expect(homeIdea(played({ program: p, total: 5, done: 5 }))).toMatchObject({ main: expect.any(String), how: expect.any(String) });
    expect(homeIdea(played({ program: 'step2-rps', total: 5, done: 5 })).main).not.toMatch(/천천히/);
    expect(homeIdea(played({ program: 'step2-rps', total: 5, done: 4, outcomes: { first: 4, second: 0, shown: 1, skipped: 0 } })).main).toMatch(/천천히/);
    expect(homeIdea(played({ program: 'step1-memory', total: 5, done: 3 })).main).toMatch(/숫자 2개/);
  });

  it('효과·판정 말이나 위 칸의 개수를 쓰지 않는다', () => {
    for (const p of PROGRAMS)
      for (const a of [played({ program: p, total: 5, done: 5 }), played({ program: p, total: 5, done: 3, skipped: 1 })]) {
        const idea = homeIdea(a);
        expect(`${idea.main} ${idea.how}`).not.toMatch(/효과|향상|좋아져|예방|치료|\d개 있었/);
      }
  });

  it('손운동: 루틴 그림이 그려질 때만 "위 루틴 그림"이라고 쓴다', () => {
    const coach = (routines) => played({ program: 'step4-coach', total: 6, done: 6, routines });
    expect(homeIdea(coach(['basic-grip']), ROUTINES).main).toMatch(/위 루틴 그림/);
    expect(homeIdea(coach(['basic-grip', 'nope']), ROUTINES).main).toMatch(/위 루틴 그림/);
    for (const a of [coach(['nope']), coach(null), coach(undefined)]) expect(homeIdea(a, ROUTINES).main).not.toMatch(/루틴 그림/);
    expect(homeIdea(coach(['basic-grip'])).main).not.toMatch(/루틴 그림/); // routines 를 안 넘기면 그림 없음
  });

  it('반응 시간 글자', () => {
    expect(reactionText(1400)).toBe('1.4초');
    expect(reactionText(null)).toBe('');
  });
});

describe('첫 화면: 오늘의 대화거리', () => {
  const TODAY = '2026-11-29';
  const coach = (ids, o = {}) => played({ program: 'step4-coach', total: 6, done: 6, routines: ids, ...o });

  it('오늘 전 최근 회차 2개를 보고 하나만, 어떤 기록인지 적는다', () => {
    const list = [
      course('2026-11-20', '10:00', [coach(['basic-grip'])]),
      course('2026-11-24', '10:00', [coach(['basic-grip'])]),
      course('2026-11-28', '10:00', [coach(['basic-grip'])]),
      course('2026-11-29', '10:00', [coach(['day-closing'])]), // 오늘 기록은 보지 않는다
    ];
    expect(talkTopic(list, TODAY, ROUTINES, nameOf)).toEqual({
      source: '어제 · 5일 전',
      text: '최근 두 번 모두 손운동에서 "손 깨우기"를 하셨어요. 통화하면서 같이 손을 움직여 보자고 해 보세요.',
    });
  });

  it('한 번 더 하기가 가장 먼저', () => {
    const list = [
      course('2026-11-27', '10:00', [coach(['day-closing']), played({ program: 'step1-memory', total: 10, done: 9, rounds: 2 })]),
      course('2026-11-28', '10:00', [coach(['basic-grip'])]),
    ];
    expect(talkTopic(list, TODAY, ROUTINES, nameOf).text).toBe('최근 두 번 중에 숫자 기억을 한 번 더 하신 적이 있어요. 재미있으셨는지 여쭤봐 주세요.');
  });

  it('그다음은 처음 해 본 루틴', () => {
    const list = [course('2026-11-20', '10:00', [coach(['basic-grip'])]), course('2026-11-28', '10:00', [coach(['basic-grip', 'day-closing'])])];
    expect(talkTopic(list, TODAY, ROUTINES, nameOf).text).toBe('최근에 손운동 "하루 마무리" 루틴을 처음 해 보셨어요. 어떤 동작이었는지 여쭤봐 주세요.');
  });

  it('루틴이 둘이면 와/과·을/를을 받침에 맞게', () => {
    const list = [
      course('2026-11-10', '10:00', [coach(['finger-count', 'day-closing'])]),
      course('2026-11-24', '10:00', [coach(['day-closing'])]),
      course('2026-11-28', '10:00', [coach(['finger-count'])]),
    ];
    expect(talkTopic(list, TODAY, ROUTINES, nameOf).text).toBe('최근 손운동에서 "손가락 숫자 세기"와 "하루 마무리"를 하셨어요. 통화하면서 같이 손을 움직여 보자고 해 보세요.');
  });

  it('손운동이 없으면 일반 질문, 기록이 없으면 null', () => {
    const list = [course('2026-11-28', '10:00', [played({ program: 'step2-rps', total: 5, done: 5 })])];
    expect(talkTopic(list, TODAY, ROUTINES, nameOf)).toEqual({ source: '어제', text: '지난번에 로봇손과 함께하셨어요. 어떤 활동이 제일 재미있으셨는지 여쭤봐 주세요.' });
    expect(talkTopic([course('2026-11-29', '10:00', [])], TODAY, ROUTINES, nameOf)).toBe(null);
  });
});

describe('첫 화면: 좋아하시는 활동 · 참여 리듬 · 반응 시간', () => {
  const TODAY = '2026-11-29';
  const list = [
    course('2026-11-26', '10:00', [played({ program: 'step4-coach', total: 6, done: 6 }), played({ program: 'step1-memory', total: 10, done: 9, rounds: 2 })], { minutes: 20 }),
    course('2026-11-19', '10:30', [played({ program: 'step4-coach', total: 6, done: 6 }), { program: 'step1-memory', status: 'skipped' }], { minutes: 24 }),
    course('2026-11-21', '14:00', [played({ program: 'step2-rps', total: 5, done: 5 })], { minutes: 10 }),
    course('2026-09-01', '10:00', [played({ program: 'step3-stroop', total: 5, done: 5 })]), // 한 달·8주 밖
  ];

  it('좋아하시는 활동: 최근 한 달, 한 횟수는 "한 번 더 하기" 포함, 활동 순서 고정', () => {
    const f = favorites(list, TODAY, PROGRAMS);
    expect(f.again).toEqual([{ program: 'step1-memory', days: 1 }]);
    expect(f.counts).toEqual([
      { program: 'step4-coach', count: 2 },
      { program: 'step2-rps', count: 1 },
      { program: 'step1-memory', count: 2 }, // 건너뛴 날은 세지 않고, 한 번 더 하기는 2번
      { program: 'step3-stroop', count: 0 },
    ]);
  });

  it('좋아하시는 활동: 같은 날 두 회차에서 한 번 더 해도 하루로 센다', () => {
    const twice = [
      course('2026-11-26', '10:00', [played({ program: 'step1-memory', total: 10, done: 9, rounds: 2 })]),
      course('2026-11-26', '15:00', [played({ program: 'step1-memory', total: 10, done: 9, rounds: 2 })]),
    ];
    expect(favorites(twice, TODAY, PROGRAMS).again).toEqual([{ program: 'step1-memory', days: 1 }]);
    expect(favorites(twice, TODAY, PROGRAMS).counts[2]).toEqual({ program: 'step1-memory', count: 4 }); // 한 횟수는 그대로
  });

  it('참여 리듬 오전/오후: 가장 많은 요일의 회차만 보고, 같으면 null', () => {
    const p = [played({ program: 'step2-rps', total: 5, done: 5 })];
    // 목요일은 늘 오후, 다른 요일 오전이 더 많아도 "목요일 오후"
    const thuPm = [course('2026-11-26', '15:00', p), course('2026-11-19', '15:00', p), course('2026-11-24', '09:00', p), course('2026-11-23', '09:00', p), course('2026-11-22', '09:00', p)];
    expect(rhythm(thuPm, TODAY)).toMatchObject({ top: ['목'], when: '오후' });
    expect(rhythm([course('2026-11-26', '09:00', p), course('2026-11-19', '15:00', p)], TODAY).when).toBe(null);
  });

  it('참여 리듬 한 줄: 지난 일로 말하고, "주로"는 2번 이상일 때만, 요일이 많으면 늘어놓지 않는다', () => {
    const r = (byDow, top, when) => rhythmText({ byDow, top, when });
    expect(r([0, 0, 0, 0, 2, 0, 1], ['목'], '오전')).toBe('주로 목요일 오전에 함께하셨어요.');
    expect(r([0, 0, 0, 0, 1, 0, 0], ['목'], '오후')).toBe('목요일 오후에 함께하셨어요.'); // 1회차뿐
    expect(r([0, 1, 0, 1, 0, 0, 0], ['월', '수'], null)).toBe('월·수요일에 함께하셨어요.');
    expect(r([1, 1, 1, 1, 1, 1, 1], ['일', '월', '화', '수', '목', '금', '토'], null)).toBe('여러 요일에 고르게 함께하셨어요.');
    expect(r([2, 2, 2, 2, 0, 0, 0], ['일', '월', '화', '수'], '오전')).toBe('여러 요일에 고르게, 오전에 많이 함께하셨어요.');
    expect(r([0, 0, 0, 0, 0, 0, 0], [], null)).toBe('최근 8주 기록이 아직 없어요.');
    expect(rhythmText(rhythm(demoSummaries(TODAY), TODAY))).not.toMatch(/하세요/);
  });

  it('참여 리듬: 최근 8주 요일별 회차 수, 가장 많은 요일, 오전/오후, 평균 분', () => {
    const r = rhythm(list, TODAY);
    expect(r.byDow).toEqual([0, 0, 0, 0, 2, 0, 1]); // 11/19·11/26 목, 11/21 토
    expect(r.top).toEqual(['목']);
    expect(r.when).toBe('오전');
    expect(r.avgMinutes).toBe(18);
    expect(r.total).toBe(3);
    expect(rhythm([], TODAY)).toMatchObject({ top: [], avgMinutes: null, total: 0 });
  });

  it('반응 시간: 하루 여러 번이면 문제 수로 가중 평균, 날짜 오름차순, 최근 limit 날', () => {
    const two = [
      { date: '2026-11-13', activities: [{ program: 'step2-rps', status: 'played', total: 5, avgReactionMs: 1000 }] },
      { date: '2026-11-13', activities: [{ program: 'step2-rps', status: 'played', total: 15, avgReactionMs: 2000 }] },
      { date: '2026-11-10', activities: [{ program: 'step2-rps', status: 'played', total: 5, avgReactionMs: 1500 }] },
      { date: '2026-11-12', activities: [{ program: 'step2-rps', status: 'skipped', total: 0, avgReactionMs: null }] },
    ];
    expect(reactionByDate(two, 'step2-rps')).toEqual([
      { date: '2026-11-10', ms: 1500 },
      { date: '2026-11-13', ms: 1750 },
    ]);
    expect(reactionByDate(demoSummaries('2026-11-18'), 'step2-rps', 4)).toHaveLength(4);
  });

  it('반응 시간 재는 방법은 활동마다 있고, 날짜 짧은 글자', () => {
    for (const p of PROGRAMS) expect(REACTION_NOTE[p]).toBeTruthy();
    expect(shortDate('2026-11-03')).toBe('11/3');
  });

  it('예시 데이터로 첫 화면 문구가 모두 만들어진다', () => {
    const demo = demoSummaries(TODAY);
    expect(talkTopic(demo, TODAY, ROUTINES, nameOf)).toBeTruthy();
    expect(favorites(demo, TODAY, PROGRAMS).counts).toHaveLength(4);
    expect(rhythm(demo, TODAY).top.length).toBeGreaterThan(0);
  });
});

describe('보고서', () => {
  it('파일 이름 = 앱 이름 + 날짜 + 호칭, 파일 이름에 못 쓰는 글자는 뺀다', () => {
    expect(reportTitle('순자 님', '2026-11-24')).toBe('손잇다 활동 기록 2026-11-24 순자 님');
    expect(reportTitle('', '2026-11-24')).toBe('손잇다 활동 기록 2026-11-24');
    expect(reportTitle('엄마/아빠', '2026-11-24')).toBe('손잇다 활동 기록 2026-11-24 엄마아빠');
  });

  it('예시 화면(#demo)에서 만든 보고서는 파일 이름에 (예시)', () => {
    expect(reportTitle('순자 님', '2026-11-24', true)).toBe('손잇다 활동 기록 (예시) 2026-11-24 순자 님');
    expect(reportTitle('순자 님', '2026-11-24', false)).toBe('손잇다 활동 기록 2026-11-24 순자 님');
  });
});
