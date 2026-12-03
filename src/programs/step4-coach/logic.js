// STEP 4 손운동 코칭: 루틴 펼치기와 진행 기록 (순수 함수, DOM·ctx 사용 금지)
//
// 로봇이 시범을 보여주는 동안 사용자가 보면서 따라 한다.
// 맞고 틀림을 따지지 않고 "어떻게 마쳤는지"만 센다.
// routine 은 data/routines.json 모양:
//   { id, title, repeat, steps: [{ pose, holdMs, say }] }
//   repeat 이 0 이하이거나 없으면 1번 (팀 결정 2026-11-12)

/**
 * 동작 하나를 마친 방식
 *   detected: 손 인식으로 따라 한 것이 확인됨
 *   manual:   사용자가 "따라 했어요" 버튼을 누름
 *   skipped:  건너뜀
 */
export const METHODS = ['detected', 'manual', 'skipped'];

/** 루틴에 holdMs 가 없을 때 쓰는 유지 시간 (ms) */
export const DEFAULT_HOLD_MS = 1000;

/** 동작 사이 쉬는 시간 (ms, 보통 속도). 느리게(SLOW)면 2배 */
export const REST_MS = 2000;

/** 숫자 세기에 쓰는 말. 1초에 하나씩 센다 */
export const COUNT_WORDS = ['하나', '둘', '셋', '넷', '다섯', '여섯', '일곱', '여덟', '아홉', '열'];

/** 동작 하나의 유지 시간 (ms). 루틴에 없으면 DEFAULT_HOLD_MS */
export function holdMsOf(step) {
  return step.holdMs ?? DEFAULT_HOLD_MS;
}

/** 동작 사이 쉬는 시간 (ms). speed: 'SLOW' | 'NORMAL' (홈의 진행 속도) */
export function restMs(speed) {
  return speed === 'SLOW' ? REST_MS * 2 : REST_MS;
}

/** 루틴을 실제로 할 동작 목록으로 펼친다 (repeat 번 반복). */
export function expandRoutine(routine) {
  const repeat = Math.max(1, routine.repeat ?? 1);
  const list = [];
  for (let r = 0; r < repeat; r++) {
    for (const step of routine.steps) {
      list.push({ ...step, round: r + 1 });
    }
  }
  return list;
}

/**
 * 유지 게이지 값 (0 ~ 1). 시범과 같은 손모양을 얼마나 유지했는지.
 * 다른 손모양이거나 손이 없으면 0.
 */
export function holdProgress(pose, step) {
  if (!pose || pose.name !== step.pose) return 0;
  const hold = holdMsOf(step);
  if (hold <= 0) return 1; // 유지 시간이 0 이면 손모양을 만들자마자 다 찬 것 (0 으로 나누지 않기)
  return Math.min(1, pose.stableMs / hold);
}

/**
 * 숫자 세기 (유지하는 동안 1초에 하나씩). 몇 번째 숫자인지 1, 2, 3… 을 돌려준다.
 * 다른 손모양이거나 손이 없으면 0. holdMs 가 1초면 1까지, 3초면 3까지 센다.
 *   예) holdMs 3000: stableMs 0~999 → 1(하나), 1000~1999 → 2(둘), 2000 이상 → 3(셋)
 */
export function holdCount(pose, step) {
  if (!pose || pose.name !== step.pose) return 0;
  const max = Math.max(1, Math.ceil(holdMsOf(step) / 1000));
  return Math.min(max, Math.floor(Math.max(0, pose.stableMs) / 1000) + 1);
}

/** holdCount 의 숫자를 말로 바꾼다. 1 → '하나'. 0 이면 '' (표시 안 함) */
export function countWord(n) {
  if (!n || n < 1) return '';
  return COUNT_WORDS[n - 1] ?? String(n);
}

/**
 * 동작 화면에서 지금 손 상태. 판단은 waitForPose 확정 규칙과 같다
 * (동작이 시작된 since 뒤에 새로 만든, 시범과 같은 손모양만 인정).
 *   pose: ctx.hand.onPose 로 받은 값, now: 지금 시각, since: 동작 시작 시각
 * 반환:
 *   'none'    손이 안 보임
 *   'other'   시범과 다른 손모양
 *   'old'     시범과 같지만, 동작이 시작되기 전부터 들고 있던 손 (새로 만들어야 함)
 *   'holding' 시범과 같은 손모양을 유지하는 중 (게이지가 찬다)
 */
export function holdState(pose, step, { now, since }) {
  if (!pose || pose.code === null || pose.code === undefined) return 'none';
  if (pose.name !== step.pose) return 'other';
  if (now - pose.stableMs < since) return 'old';
  return 'holding';
}

/**
 * 'old' 안내("손을 잠깐 내렸다가 다시 해 주세요")를 띄우기 전에 기다리는 시간.
 * 손을 바꾸는 중에 잠깐 지나가는 상태일 수 있어 1초 계속될 때만 띄운다 (STEP 2와 같은 기준).
 */
export const OLD_HAND_NOTICE_MS = 1000;

/** 'old' 상태가 stateMs 동안 계속됐으면 안내를 띄운다. 다른 상태에서는 띄우지 않는다 */
export function shouldShowOldNotice(state, stateMs) {
  return state === 'old' && stateMs >= OLD_HAND_NOTICE_MS;
}

/** 펼친 동작 목록이 몇 번 반복인지 (expandRoutine 결과의 가장 큰 round). 빈 목록이면 0 */
export function roundCount(steps) {
  return steps.reduce((max, s) => Math.max(max, s.round ?? 1), 0);
}

/** 루틴 하나에서 실제로 하는 동작 수 (반복 포함). 루틴 고르는 카드에 "동작 6개"로 보여 준다 */
export function stepCountOf(routine) {
  return expandRoutine(routine).length;
}

/** 루틴이 2개 이상이면 고르는 화면을 먼저 보여 준다. 1개면 바로 그 루틴 소개로 */
export function needsChooser(routines) {
  return routines.length > 1;
}

/**
 * 동작별 결과를 회차 기록용으로 모은다.
 * results: [{ method: 'detected' | 'manual' | 'skipped', reactionMs }]
 * 반환: { total, done, skipped, avgReactionMs, methods: { detected, manual, skipped } }
 *   done = detected + manual (따라 한 동작)
 *   avgReactionMs 는 따라 한 동작만 평균
 */
export function summarizeSteps(results) {
  const methods = { detected: 0, manual: 0, skipped: 0 };
  for (const r of results) {
    if (!METHODS.includes(r.method)) throw new Error(`알 수 없는 완료 방식: ${r.method}`);
    methods[r.method] += 1;
  }
  const times = results
    .filter((r) => r.method !== 'skipped')
    .map((r) => r.reactionMs)
    .filter((n) => Number.isFinite(n));
  return {
    total: results.length,
    done: methods.detected + methods.manual,
    skipped: methods.skipped,
    avgReactionMs: times.length ? Math.round(times.reduce((a, b) => a + b, 0) / times.length) : null,
    methods,
  };
}

// ---------- 동작 화면 진행 표시 ----------

/**
 * 동작 화면 위쪽 진행 표시 글자 (2026-12-03 B).
 * 반환: { step: '6동작 중 4번째', round: '3번 반복 중 2번째' | null }  반복이 1번이면 round 는 null (표시 안 함)
 *   index·count: 펼친 동작 기준 (expandRoutine), round·rounds: 반복 몇 번째 / 몇 번
 */
export function progressTexts({ index, count, round, rounds }) {
  return {
    step: `${count}동작 중 ${index}번째`,
    round: rounds > 1 ? `${rounds}번 반복 중 ${round}번째` : null,
  };
}

// ---------- 끝 화면 동작 목록 ----------

/** 손 그림 아래 짧은 이름. poses.json 의 label("주먹(바위)")은 동작 6개를 한 줄에 놓기에 길어서 줄인다 (보호자 앱과 같은 이름) */
export const POSE_SHORT = { ROCK: '주먹', PAPER: '손 펴기', V: '브이', INDEX: '검지', THREE: '셋', FOUR: '넷', THUMB: '엄지 척' };

/** 동작마다 어떻게 마쳤는지 한마디. 손 인식·버튼 모두 따라 한 것이라 같은 말 (나눈 기록은 결과 화면 "자세히" 칸) */
export const STEP_STATUS_TEXT = { detected: '통과!', manual: '통과!', skipped: '건너뜀' };

/**
 * 끝 화면에 가로로 늘어놓을 동작 목록.
 * steps: expandRoutine 결과 [{ pose }], results: [{ method }] (같은 순서)
 * 반환: [{ pose, name, status, done }]  name 은 짧은 이름(모르는 손모양이면 pose 그대로), done 은 따라 했는지
 */
export function finishRows(steps, results) {
  return steps.map((st, i) => {
    const method = results[i]?.method;
    if (!METHODS.includes(method)) throw new Error(`알 수 없는 완료 방식: ${method}`);
    return {
      pose: st.pose,
      name: POSE_SHORT[st.pose] ?? st.pose,
      status: STEP_STATUS_TEXT[method],
      done: method !== 'skipped',
    };
  });
}

// ---------- 음성 안내 (#61) ----------
// 화면과 음성이 같은 문구를 쓰도록 여기 모아 둔다. 음성 파일은 voiceLines() 의 문장으로 만든다 (npm run voice).
// 동작 문구(routines.json 의 say)를 고쳐도 npm run voice 로 음성 파일을 다시 만든다.
// 읽을 것은 CLAUDE.md "음성 안내" 표를 따른다. 숫자 세기("하나")는 읽지 않는다.

/** 동작 안내 문구. say 가 없으면 손모양 이름 (labelOf: 'ROCK' → '주먹(바위)') */
export function stepLine(step, labelOf) {
  return step.say ?? labelOf(step.pose);
}

/** 동작이 시작되기 전부터 같은 손모양을 들고 있을 때 안내 (holdState 의 'old') */
export const OLD_HAND_TEXT = '손을 잠깐 내렸다가 다시 해 주세요.';

/** 동작 사이 쉬는 시간: 따라 했을 때 / 건너뛰었을 때 (화면 글자, 음성) */
/** 따라 했을 때 칭찬 (화면 글자와 음성). 쉬는 시간마다 하나를 무작위로 고른다 (2026-12-03 B) */
export const PRAISE_TEXTS = ['좋아요!', '최고예요!', '잘하셨어요!'];
/** "따라 했어요" 버튼으로 넘어갔을 때 칭찬 아래 줄에 덧붙이는 말 (화면만, 읽지 않음) */
export const MANUAL_HINT_TEXT = '다음에는 손을 카메라에 잘 보여 주세요.';
export const REST_SKIPPED_TEXT = '건너뛰었어요. 괜찮아요.';
export const REST_SKIPPED_VOICE = '괜찮아요.';

/** 루틴을 마쳤을 때 */
export const FINISH_TEXT = '오늘 손운동을 함께 마쳤어요. 수고하셨어요!';

/**
 * 칭찬 고르는 함수를 만든다 (2026-12-03 B). 매번 무작위로 뽑으면 동작이 5~6개뿐인 회차에서
 * 한 칭찬이 거의 안 나올 수 있어서(6동작에 좋아요 0~1번일 확률 약 35%), 세 칭찬을 섞어 차례로 보여 준다.
 *   - 세 개를 다 쓰면 다시 섞는다 → 동작 3개마다 세 칭찬이 한 번씩 나온다
 *   - 다시 섞을 때 첫 칭찬이 바로 앞 칭찬과 같으면 자리를 바꾼다 → 같은 칭찬이 연달아 나오지 않는다
 * random 은 테스트에서 바꿔 넣을 수 있게 받는다 (0 이상 1 미만).
 * 반환: 부를 때마다 칭찬 문구 하나를 돌려주는 함수
 */
export function makePraisePicker(random = Math.random, texts = PRAISE_TEXTS) {
  let bag = [];
  let last = null;
  return function nextPraise() {
    if (bag.length === 0) {
      bag = shuffle(texts, random);
      if (bag.length > 1 && bag[0] === last) [bag[0], bag[1]] = [bag[1], bag[0]];
    }
    last = bag.shift();
    return last;
  };
}

/** 배열을 섞은 새 배열 (피셔-예이츠). 원래 배열은 그대로 */
function shuffle(list, random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(random() * (i + 1)));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** STEP 4에서 음성으로 읽을 수 있는 문구 전부 (음성 파일 만들기용). routines: data/routines.json, poses: data/poses.json */
export function voiceLines(routines, poses) {
  const labelOf = (name) => poses.find((p) => p.name === name)?.label ?? name;
  const lines = [OLD_HAND_TEXT, ...PRAISE_TEXTS, REST_SKIPPED_VOICE, FINISH_TEXT];
  for (const routine of routines) for (const step of routine.steps) lines.push(stepLine(step, labelOf));
  return lines;
}
