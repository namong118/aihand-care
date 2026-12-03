import { describe, it, expect } from 'vitest';
import { voiceLines as step4VoiceLines, stepLine, OLD_HAND_TEXT, PRAISE_TEXTS, makePraisePicker, REST_SKIPPED_VOICE, FINISH_TEXT, finishRows, POSE_SHORT, progressTexts } from './logic.js';
import {
  expandRoutine,
  holdMsOf,
  holdProgress,
  holdCount,
  countWord,
  restMs,
  summarizeSteps,
  holdState,
  shouldShowOldNotice,
  roundCount,
  stepCountOf,
  needsChooser,
  DEFAULT_HOLD_MS,
  REST_MS,
  OLD_HAND_NOTICE_MS,
} from './logic.js';
import routines from '../../data/routines.json';
import poses from '../../data/poses.json';

describe('routines.json', () => {
  it('기본 루틴이 있고, 손모양은 poses.json 에 있는 이름', () => {
    expect(routines.length).toBeGreaterThanOrEqual(1);
    const names = poses.map((p) => p.name);
    for (const r of routines) {
      for (const s of r.steps) expect(names).toContain(s.pose);
    }
  });
  it('루틴 id 가 겹치지 않는다 (기록의 detail.routine 으로 구분)', () => {
    const ids = routines.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('고르는 카드에 보여 줄 제목·설명이 있다', () => {
    for (const r of routines) {
      expect(r.title).toBeTruthy();
      expect(r.description).toBeTruthy();
    }
  });
});

describe('stepCountOf', () => {
  it('반복을 포함한 동작 수', () => {
    const steps = [{ pose: 'ROCK' }, { pose: 'PAPER' }];
    expect(stepCountOf({ repeat: 3, steps })).toBe(6);
    expect(stepCountOf({ steps })).toBe(2);
    expect(stepCountOf({ repeat: 0, steps })).toBe(2);
  });
});

describe('needsChooser', () => {
  it('루틴이 2개 이상일 때만 고르는 화면', () => {
    expect(needsChooser([{ id: 'a' }])).toBe(false);
    expect(needsChooser([{ id: 'a' }, { id: 'b' }])).toBe(true);
  });
});

describe('expandRoutine', () => {
  it('repeat 만큼 반복해서 펼친다', () => {
    const list = expandRoutine({
      repeat: 2,
      steps: [{ pose: 'ROCK' }, { pose: 'PAPER' }],
    });
    expect(list.map((s) => s.pose)).toEqual(['ROCK', 'PAPER', 'ROCK', 'PAPER']);
    expect(list.map((s) => s.round)).toEqual([1, 1, 2, 2]);
  });
  it('repeat 가 없으면 1번', () => {
    expect(expandRoutine({ steps: [{ pose: 'ROCK' }] })).toHaveLength(1);
  });
  // 팀 결정 (2026-11-12): repeat 이 0 이하이거나 비어 있어도 멈추지 않고 1번 한다
  it.each([0, -1, null])('repeat 가 %s 이면 1번', (repeat) => {
    const list = expandRoutine({ repeat, steps: [{ pose: 'ROCK' }, { pose: 'PAPER' }] });
    expect(list.map((s) => s.pose)).toEqual(['ROCK', 'PAPER']);
    expect(list.map((s) => s.round)).toEqual([1, 1]);
  });
});

describe('holdProgress', () => {
  const step = { pose: 'ROCK', holdMs: 1000 };
  it('같은 손모양이면 유지 비율', () => {
    expect(holdProgress({ name: 'ROCK', stableMs: 500 }, step)).toBe(0.5);
    expect(holdProgress({ name: 'ROCK', stableMs: 3000 }, step)).toBe(1);
  });
  it('다른 손모양이거나 손이 없으면 0', () => {
    expect(holdProgress({ name: 'PAPER', stableMs: 900 }, step)).toBe(0);
    expect(holdProgress({ name: null, stableMs: 0 }, step)).toBe(0);
    expect(holdProgress(null, step)).toBe(0);
  });
  it('holdMs 가 없으면 기본 1초 기준', () => {
    expect(holdProgress({ name: 'ROCK', stableMs: 500 }, { pose: 'ROCK' })).toBe(0.5);
  });
  it('holdMs 가 0 이면 NaN 이 아니라 1 (바로 다 참)', () => {
    expect(holdProgress({ name: 'ROCK', stableMs: 0 }, { pose: 'ROCK', holdMs: 0 })).toBe(1);
  });
});

describe('holdMsOf', () => {
  it('루틴 값이 있으면 그 값, 없으면 기본값', () => {
    expect(holdMsOf({ holdMs: 3000 })).toBe(3000);
    expect(holdMsOf({})).toBe(DEFAULT_HOLD_MS);
  });
});

describe('restMs', () => {
  it('보통 속도는 REST_MS, 느리게는 2배', () => {
    expect(restMs('NORMAL')).toBe(REST_MS);
    expect(restMs('SLOW')).toBe(REST_MS * 2);
  });
  it('속도 값이 없으면 보통 속도', () => {
    expect(restMs(undefined)).toBe(REST_MS);
  });
});

describe('holdCount (유지하는 동안 1초에 하나씩)', () => {
  const step3s = { pose: 'ROCK', holdMs: 3000 };
  it('3초 유지면 하나 → 둘 → 셋', () => {
    expect(holdCount({ name: 'ROCK', stableMs: 0 }, step3s)).toBe(1);
    expect(holdCount({ name: 'ROCK', stableMs: 999 }, step3s)).toBe(1);
    expect(holdCount({ name: 'ROCK', stableMs: 1000 }, step3s)).toBe(2);
    expect(holdCount({ name: 'ROCK', stableMs: 2500 }, step3s)).toBe(3);
  });
  it('유지 시간을 넘겨도 마지막 숫자에서 멈춘다', () => {
    expect(holdCount({ name: 'ROCK', stableMs: 9000 }, step3s)).toBe(3);
  });
  it('지금 값(1초)이면 하나까지만', () => {
    expect(holdCount({ name: 'ROCK', stableMs: 800 }, { pose: 'ROCK', holdMs: 1000 })).toBe(1);
    expect(holdCount({ name: 'ROCK', stableMs: 800 }, { pose: 'ROCK' })).toBe(1);
  });
  it('1.5초처럼 나누어떨어지지 않으면 올림 (둘까지)', () => {
    expect(holdCount({ name: 'ROCK', stableMs: 1400 }, { pose: 'ROCK', holdMs: 1500 })).toBe(2);
  });
  it('holdMs 가 0 이어도 하나', () => {
    expect(holdCount({ name: 'ROCK', stableMs: 0 }, { pose: 'ROCK', holdMs: 0 })).toBe(1);
  });
  it('다른 손모양이거나 손이 없으면 0', () => {
    expect(holdCount({ name: 'PAPER', stableMs: 2000 }, step3s)).toBe(0);
    expect(holdCount({ name: null, stableMs: 0 }, step3s)).toBe(0);
    expect(holdCount(null, step3s)).toBe(0);
  });
});

describe('holdState (지금 손 상태)', () => {
  const step = { pose: 'ROCK', holdMs: 1000 };
  const since = 10_000; // 동작 시작 시각
  const now = 12_000; // 시작하고 2초 뒤
  it('손이 없으면 none', () => {
    expect(holdState(null, step, { now, since })).toBe('none');
    expect(holdState({ code: null, name: null, stableMs: 0 }, step, { now, since })).toBe('none');
  });
  it('시범과 다른 손모양이면 other (이름 없는 손모양 포함)', () => {
    expect(holdState({ code: '11111', name: 'PAPER', stableMs: 500 }, step, { now, since })).toBe('other');
    expect(holdState({ code: '11000', name: null, stableMs: 500 }, step, { now, since })).toBe('other');
  });
  it('시작 전부터 들고 있던 같은 손모양이면 old', () => {
    // 3초째 유지 중 → 시작(2초 전)보다 1초 먼저 만든 손
    expect(holdState({ code: '00000', name: 'ROCK', stableMs: 3000 }, step, { now, since })).toBe('old');
  });
  it('시작 뒤에 만든 같은 손모양이면 holding (시작 시각에 딱 만든 손 포함)', () => {
    expect(holdState({ code: '00000', name: 'ROCK', stableMs: 500 }, step, { now, since })).toBe('holding');
    expect(holdState({ code: '00000', name: 'ROCK', stableMs: 2000 }, step, { now, since })).toBe('holding');
  });
});

describe('shouldShowOldNotice', () => {
  it('old 가 1초 계속되면 안내', () => {
    expect(shouldShowOldNotice('old', OLD_HAND_NOTICE_MS - 1)).toBe(false);
    expect(shouldShowOldNotice('old', OLD_HAND_NOTICE_MS)).toBe(true);
  });
  it('다른 상태는 오래 계속돼도 안내하지 않음', () => {
    for (const state of ['none', 'other', 'holding']) {
      expect(shouldShowOldNotice(state, 60_000)).toBe(false);
    }
  });
});

describe('roundCount', () => {
  it('펼친 목록의 반복 횟수', () => {
    const steps = [{ pose: 'ROCK' }, { pose: 'PAPER' }];
    expect(roundCount(expandRoutine({ repeat: 2, steps }))).toBe(2);
    expect(roundCount(expandRoutine({ steps }))).toBe(1);
  });
  it('빈 목록이면 0', () => {
    expect(roundCount([])).toBe(0);
  });
});

describe('countWord', () => {
  it('숫자를 우리말로', () => {
    expect([1, 2, 3].map(countWord)).toEqual(['하나', '둘', '셋']);
  });
  it('0 이면 빈 글자 (표시 안 함)', () => {
    expect(countWord(0)).toBe('');
  });
  it('준비한 말보다 크면 숫자 글자', () => {
    expect(countWord(11)).toBe('11');
  });
});

describe('summarizeSteps', () => {
  it('완료 방식별로 세고, 따라 한 동작만 평균', () => {
    expect(
      summarizeSteps([
        { method: 'detected', reactionMs: 1000 },
        { method: 'skipped', reactionMs: null },
        { method: 'manual', reactionMs: 2000 },
        { method: 'detected', reactionMs: 3000 },
      ]),
    ).toEqual({
      total: 4,
      done: 3,
      skipped: 1,
      avgReactionMs: 2000,
      methods: { detected: 2, manual: 1, skipped: 1 },
    });
  });
  it('빈 결과면 모두 0, 평균은 null', () => {
    expect(summarizeSteps([])).toEqual({
      total: 0,
      done: 0,
      skipped: 0,
      avgReactionMs: null,
      methods: { detected: 0, manual: 0, skipped: 0 },
    });
  });
  it('모두 건너뛰면 평균은 null', () => {
    expect(summarizeSteps([{ method: 'skipped' }]).avgReactionMs).toBe(null);
  });
  it('모르는 방식이면 에러', () => {
    expect(() => summarizeSteps([{ method: 'done' }])).toThrow();
  });
});

describe('음성 문구 (#61)', () => {
  const poses = [{ name: 'ROCK', label: '주먹(바위)' }];

  it('동작 문구는 say, 없으면 손모양 이름', () => {
    const labelOf = (name) => poses.find((p) => p.name === name)?.label ?? name;
    expect(stepLine({ pose: 'ROCK', say: '주먹을 쥐어 보세요' }, labelOf)).toBe('주먹을 쥐어 보세요');
    expect(stepLine({ pose: 'ROCK' }, labelOf)).toBe('주먹(바위)');
  });

  it('루틴의 동작 문구와 공통 안내가 voiceLines 에 들어 있다. 숫자 세기는 넣지 않는다', () => {
    const routines = [{ id: 'r', title: 't', description: 'd', steps: [{ pose: 'ROCK', say: '주먹을 쥐어 보세요' }, { pose: 'ROCK' }] }];
    const lines = step4VoiceLines(routines, poses);
    expect(lines).toEqual(expect.arrayContaining(['주먹을 쥐어 보세요', '주먹(바위)', OLD_HAND_TEXT, ...PRAISE_TEXTS, REST_SKIPPED_VOICE, FINISH_TEXT]));
    expect(lines).not.toContain('하나');
  });
});

describe('finishRows (끝 화면 동작 목록)', () => {
  const steps = [{ pose: 'ROCK' }, { pose: 'PAPER' }, { pose: 'THUMB' }];

  it('동작마다 짧은 이름과 한마디: 손 인식·버튼은 "통과!", 건너뛴 것은 "건너뜀"', () => {
    const rows = finishRows(steps, [{ method: 'detected' }, { method: 'manual' }, { method: 'skipped' }]);
    expect(rows).toEqual([
      { pose: 'ROCK', name: '주먹', status: '통과!', done: true },
      { pose: 'PAPER', name: '손 펴기', status: '통과!', done: true },
      { pose: 'THUMB', name: '엄지 척', status: '건너뜀', done: false },
    ]);
  });

  it('루틴의 모든 손모양에 짧은 이름이 있다', () => {
    const used = new Set(routines.flatMap((r) => r.steps.map((s) => s.pose)));
    for (const pose of used) expect(POSE_SHORT[pose]).toBeTruthy();
  });

  it('모르는 손모양은 이름 대신 pose 그대로, 모르는 완료 방식은 오류', () => {
    expect(finishRows([{ pose: 'NEW' }], [{ method: 'manual' }])[0].name).toBe('NEW');
    expect(() => finishRows(steps, [{ method: 'oops' }])).toThrow();
  });
});

describe('progressTexts (동작 화면 진행 표시)', () => {
  it('반복이 있으면 동작과 반복을 따로', () => {
    expect(progressTexts({ index: 4, count: 6, round: 2, rounds: 3 })).toEqual({ step: '6동작 중 4번째', round: '3번 반복 중 2번째' });
  });

  it('반복이 1번이면 반복 표시 없음', () => {
    expect(progressTexts({ index: 1, count: 5, round: 1, rounds: 1 })).toEqual({ step: '5동작 중 1번째', round: null });
  });
});

describe('makePraisePicker (쉬는 시간 칭찬을 섞어 차례로)', () => {
  it('칭찬은 "좋아요!"·"최고예요!"·"잘하셨어요!" 세 가지', () => {
    expect(PRAISE_TEXTS).toEqual(['좋아요!', '최고예요!', '잘하셨어요!']);
  });

  it('3번마다 세 칭찬이 한 번씩 나오고, 같은 칭찬이 연달아 나오지 않는다', () => {
    for (let run = 0; run < 200; run++) {
      const next = makePraisePicker();
      const got = Array.from({ length: 12 }, () => next());
      for (let k = 0; k < got.length; k += 3) expect([...got.slice(k, k + 3)].sort()).toEqual([...PRAISE_TEXTS].sort());
      for (let k = 1; k < got.length; k++) expect(got[k]).not.toBe(got[k - 1]);
    }
  });

  it('다시 섞을 때 첫 칭찬이 바로 앞과 같으면 자리를 바꾼다', () => {
    // random 이 늘 0 이면 섞은 순서가 매번 같다 → 바꾸지 않으면 3번째와 4번째가 같아진다
    const next = makePraisePicker(() => 0);
    const got = Array.from({ length: 6 }, () => next());
    expect(got[3]).not.toBe(got[2]);
  });
});
