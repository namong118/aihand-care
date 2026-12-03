import { describe, it, expect } from 'vitest';
import { BANNED_WORDS, GREETINGS, GREETINGS_ALL_DONE, bannedWordIn, pickGreeting, voiceLines } from './greeting-logic.js';

const played = (finished = true) => ({
  finished,
  activities: ['step4-coach', 'step2-rps', 'step1-memory', 'step3-stroop'].map((program) => ({ program, status: 'played' })),
});
const partly = {
  finished: true,
  activities: [
    { program: 'step4-coach', status: 'played' },
    { program: 'step2-rps', status: 'skipped' },
  ],
};

describe('코스 끝 인사 목록 (검토)', () => {
  const all = [...GREETINGS, ...GREETINGS_ALL_DONE];

  it.each(all)('금지어가 없다: %s', (text) => {
    expect(bannedWordIn(text)).toBeNull();
  });

  it.each(all)('숫자·영어·그림 글자 없이 한국어로만, 화면에 맞는 길이: %s', (text) => {
    expect(text).not.toMatch(/[0-9A-Za-z\u{1F300}-\u{1FAFF}]/u);
    expect(text.length).toBeGreaterThanOrEqual(8);
    expect(text.length).toBeLessThanOrEqual(60);
  });

  it('같은 인사가 두 번 들어 있지 않다', () => {
    expect(new Set(all).size).toBe(all.length);
  });

  it('금지어 검사는 띄어 쓴 말도 찾는다', () => {
    expect(bannedWordIn('오늘 잘 하셨어요!')).toBe('잘하셨');
    expect(bannedWordIn('건강하세요!')).toBe('건강');
    expect(BANNED_WORDS).toContain('효과');
  });
});

describe('인사 고르기', () => {
  it('일부만 했으면 늘 쓰는 인사 중에서', () => {
    expect(pickGreeting(partly, () => 0)).toBe(GREETINGS[0]);
    expect(pickGreeting(partly, () => 0.999)).toBe(GREETINGS[GREETINGS.length - 1]);
  });

  it('모두 함께 했으면 "모두 함께" 인사도 후보', () => {
    expect(pickGreeting(played(), () => 0)).toBe(GREETINGS_ALL_DONE[0]);
    expect(pickGreeting(played(), () => 0.999)).toBe(GREETINGS[GREETINGS.length - 1]);
  });

  it('코스를 끝까지 마치지 않았으면 "모두 함께" 인사는 고르지 않는다', () => {
    expect(pickGreeting(played(false), () => 0)).toBe(GREETINGS[0]);
  });

  it('요약이 없어도 인사 하나는 돌려준다', () => {
    expect(GREETINGS).toContain(pickGreeting(null));
  });

  it('무작위 값이 1이어도 목록 밖으로 나가지 않는다', () => {
    expect(pickGreeting(partly, () => 1)).toBe(GREETINGS[GREETINGS.length - 1]);
  });
});

describe('음성 문구', () => {
  it('모든 인사를 음성 파일로 만든다', () => {
    expect(voiceLines()).toEqual([...GREETINGS, ...GREETINGS_ALL_DONE]);
  });
});
