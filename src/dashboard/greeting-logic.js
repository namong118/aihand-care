// 코스 끝 "오늘의 한마디": 미리 써 둔 따뜻한 마무리 인사 중 하나를 무작위로 골라 음성으로 들려주고, 요약 화면 제목 아래 작은 글자로도 보여 준다.
// 순수 함수만 둔다 (DOM 사용 금지). 자세한 내용: docs/course-greeting.md
//
// 원칙
// - 실행 중에 AI 로 문장을 만들지 않는다. 어르신께는 팀이 검토한 문장만 들려준다 (2026-12-03, PR #159)
// - 건강·치료·예방·효과처럼 지어낸 조언, 점수·평가처럼 들리는 말은 쓰지 않는다 (CLAUDE.md, docs/decisions.md 6번).
//   BANNED_WORDS 는 인사를 새로 넣을 때 검토를 돕는다 (greeting-logic.test.js 가 모든 인사를 검사한다)
// - 인사마다 음성 파일이 있다 (src/programs/voice-lines.js 가 모은다 → npm run voice)

/** 인사에 들어가면 안 되는 말. 좋은 뜻이어도 넓게 막는다 (예: "건강하세요") */
export const BANNED_WORDS = [
  // 건강·의료 (지어낸 건강 조언 금지)
  '건강', '치매', '예방', '치료', '진단', '증상', '질병', '질환', '환자', '병원', '의사', '의학', '처방', '복용', '약을', '약은', '약도',
  '혈압', '혈당', '통증', '재활', '회복', '노화', '장수',
  // 효과·좋아진다는 주장
  '효과', '효능', '개선', '향상', '좋아지', '나아지', '젊어지', '튼튼', '강화', '도움이 되', '도움이 될', '도움이 돼', '좋습니다',
  '기억력', '인지', '두뇌', '뇌', '집중력', '근력', '근육',
  // 점수·평가 (활동 기록만 말한다)
  '점수', '등급', '정답', '틀렸', '틀린', '실패', '못하', '부족', '잘하셨', '우수', '평균', '상위', '하위',
];

/** 늘 쓸 수 있는 인사 */
export const GREETINGS = [
  '오늘도 함께해 주셔서 고마워요. 다음에 또 반갑게 만나요!',
  '손으로 함께한 시간이 즐거웠어요. 편히 쉬세요!',
  '오늘 함께해서 정말 즐거웠어요. 좋은 하루 보내세요!',
  '로봇도 오늘 함께해서 신났어요. 다음에 또 만나요!',
  '오늘도 밝게 함께해 주셔서 고마워요. 다음에도 꼭 함께해요!',
  '함께 웃으며 보낸 시간이 참 좋았어요. 따뜻한 하루 보내세요!',
  '오늘 만나서 반가웠어요. 다음에 또 손 흔들며 만나요!',
  '즐거운 시간 함께해 주셔서 고마워요. 편안한 하루 보내세요!',
];

/** 네 가지 활동을 모두 함께 했을 때 더 고르는 인사 */
export const GREETINGS_ALL_DONE = [
  '네 가지 활동을 끝까지 함께해 주셨어요. 고마워요, 다음에 또 만나요!',
  '오늘 활동을 모두 함께했어요. 즐거운 하루 보내세요!',
];

/** 문장에 들어 있는 금지어 (없으면 null). 띄어쓰기를 빼고도 본다: "잘 하셨어요"가 빠져나가지 않게 */
export function bannedWordIn(text) {
  const compact = String(text).replace(/\s+/g, '');
  return BANNED_WORDS.find((w) => text.includes(w) || compact.includes(w.replace(/\s+/g, ''))) ?? null;
}

/**
 * 인사 하나 고르기.
 *   summary: summarizeCourse() 결과 (모두 함께 했으면 GREETINGS_ALL_DONE 도 후보)
 *   rand: 0 이상 1 미만을 돌려주는 함수 (테스트에서 바꾼다)
 */
export function pickGreeting(summary, rand = Math.random) {
  const list = playedAll(summary) ? [...GREETINGS_ALL_DONE, ...GREETINGS] : GREETINGS;
  return list[Math.min(list.length - 1, Math.floor(rand() * list.length))];
}

/** 음성 파일을 만들 문구 (src/programs/voice-lines.js) */
export function voiceLines() {
  return [...GREETINGS, ...GREETINGS_ALL_DONE];
}

function playedAll(summary) {
  return Boolean(summary?.finished && summary.activities?.length && summary.activities.every((a) => a.status === 'played'));
}
