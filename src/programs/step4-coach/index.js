// STEP 4 손운동 코칭: logic 과 screen 을 연결한다. core 는 import 하지 않고 ctx 만 쓴다.

import poses from '../../data/poses.json';
import routines from '../../data/routines.json';
import {
  expandRoutine,
  holdMsOf,
  holdProgress,
  holdCount,
  countWord,
  holdState,
  shouldShowOldNotice,
  roundCount,
  restMs,
  summarizeSteps,
  finishRows,
  stepCountOf,
  needsChooser,
} from './logic.js';
import { createScreen } from './screen.js';
import { stopSpeaking } from '../../ui/voice.js';

const ID = 'step4-coach';

let session = null;

/** 비동기 흐름을 시작하고, 에러는 콘솔에 남긴다 */
const run = (promise) => promise.catch((err) => console.error(err));

/** 루틴 고르기 화면 (루틴이 2개 이상일 때). 카드 하나를 고르면 그 루틴 소개로 */
function showChooser(ctx, screen, s) {
  if (!s.alive) return;
  const items = routines.map((routine) => ({ routine, stepCount: stepCountOf(routine) }));
  screen.chooser(items, (routine) => showIntro(ctx, screen, s, routine));
}

/** 루틴 소개 → "시작하기"로 회차 시작. 루틴이 여러 개면 "다른 손운동 고르기"로 돌아갈 수 있다 */
function showIntro(ctx, screen, s, routine) {
  if (!s.alive) return;
  const back = needsChooser(routines) ? () => showChooser(ctx, screen, s) : null;
  screen.intro(routine, () => run(playRound(ctx, screen, s, routine)), back);
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * 동작 하나: 손 인식 확인('detected'), "따라 했어요"('manual'), 건너뛰기('skipped') 중 먼저 온 것.
 * 화면이 닫히면 null.
 */
async function runStep(ctx, screen, s, info) {
  const { step } = info;
  const holdMs = holdMsOf(step);
  const since = Date.now();
  const stop = new AbortController();
  s.waits.add(stop);

  // 유지 게이지·숫자 세기: onPose 의 stableMs 로 계속 보여준다 (확정은 waitForPose 가 한다).
  // 동작 시작 전부터 들고 있던 손('old')은 확정되지 않으므로 게이지도 0 으로 두고,
  // 그 상태가 1초 계속되면 "손을 잠깐 내렸다가 다시" 안내를 띄운다.
  let state = null;
  let stateAt = since; // 지금 state 가 시작된 시각
  const offGauge = ctx.hand.onPose((pose) => {
    const now = Date.now();
    const next = holdState(pose, step, { now, since });
    if (next !== state) {
      state = next;
      stateAt = now;
    }
    const holding = state === 'holding';
    screen.hold({
      ratio: holding ? holdProgress(pose, step) : 0,
      stableMs: pose.stableMs,
      holdMs,
      count: holding ? countWord(holdCount(pose, step)) : '',
      showOld: shouldShowOldNotice(state, now - stateAt),
    });
  });

  const method = await Promise.race([
    ctx.hand
      .waitForPose({ holdMs, since, names: [step.pose], signal: stop.signal })
      .then((pose) => (pose ? 'detected' : null)),
    new Promise((resolve) => {
      screen.step(info, {
        onDone: () => resolve('manual'),
        onSkip: () => resolve('skipped'),
      });
    }),
  ]);
  offGauge();
  stop.abort();
  s.waits.delete(stop);
  if (!s.alive || !method) return null;
  return { method, reactionMs: method === 'skipped' ? null : Date.now() - since };
}

async function playRound(ctx, screen, s, routine) {
  const startedAt = new Date().toISOString();
  const steps = expandRoutine(routine);
  const rounds = roundCount(steps);
  const results = [];

  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    screen.waiting('로봇 시범을 봐 주세요.');
    // 보면서 반복: 로봇은 시범 손모양을 든 채로 있고, 사용자가 동시에 따라 한다
    await ctx.robot.showPose(step.pose);
    if (!s.alive) return;

    const info = { index: i + 1, count: steps.length, step, rounds, holdMs: holdMsOf(step) };
    const result = await runStep(ctx, screen, s, info);
    if (!result) return;
    results.push(result);
    // 동작 사이 쉬는 시간: 어떻게 마쳤는지와 다음 동작을 보여 주고, 건너뛴 뒤에도 쉬었다가 다음 시범으로 넘어간다
    screen.rest(result.method, steps[i + 1]);
    await wait(restMs(ctx.settings.speed));
    if (!s.alive) return;
  }

  const summary = summarizeSteps(results);
  screen.finish(summary, finishRows(steps, results));
  // 코칭은 맞고 틀림이 없으므로 끝나면 항상 칭찬 반응
  await ctx.robot.react('ok');
  await ctx.robot.rest();
  if (!s.alive) return;

  ctx.log.record({
    program: ID,
    startedAt,
    endedAt: new Date().toISOString(),
    total: summary.total,
    done: summary.done,
    skipped: summary.skipped,
    avgReactionMs: summary.avgReactionMs,
    detail: {
      routine: routine.id,
      // 완료 방식별 개수 { detected, manual, skipped } — 결과 화면에 표시된다
      methods: summary.methods,
      // 동작마다 { pose, method, reactionMs }
      steps: steps.map((st, i) => ({
        pose: st.pose,
        method: results[i].method,
        reactionMs: results[i].reactionMs,
      })),
    },
  });
  screen.end(
    () => run(playRound(ctx, screen, s, routine)),
    needsChooser(routines) ? () => showChooser(ctx, screen, s) : null,
  );
}

export default {
  id: ID,
  title: '손운동 코칭',

  mount(container, ctx) {
    // waits: 기다리는 중인 손 입력들. unmount 할 때 모두 멈춘다
    session = { alive: true, waits: new Set() };
    const s = session;
    const screen = createScreen(container, poses, ctx.hand);
    s.screen = screen;
    // 루틴이 여러 개면 고르는 화면부터, 1개면 바로 그 루틴 소개
    if (needsChooser(routines)) showChooser(ctx, screen, s);
    else showIntro(ctx, screen, s, routines[0]);
  },

  unmount() {
    if (!session) return;
    session.alive = false;
    stopSpeaking();
    session.waits.forEach((w) => w.abort());
    session.screen?.close(); // 내 손 캠 화면 끊기
    session = null;
  },
};
