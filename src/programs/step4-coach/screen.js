// STEP 4 화면 그리기. 판정은 하지 않고 보여주기만 한다.
// 모양은 styles.css "활동 화면 공통"(act-*) 클래스 (시안 v11, docs/ui-classes.md)

import { h, button, message } from '../../ui/components.js';
import { handIcon } from '../../ui/icons.js';
import { speak } from '../../ui/voice.js';
import { camBox, withCam } from '../../ui/cam-box.js';
// 칭찬 그림 (2026-12-03 B가 준비). Vite 가 앱에 함께 묶으므로 인터넷 없이도 나온다
import praiseGood from './images/praise-good.png';
import praiseWellDone from './images/praise-well-done.png';
import praiseBest from './images/praise-best.png';
import routineBasicGrip from './images/routine-basic-grip.png';
import routineFingerCount from './images/routine-finger-count.png';
import routineHappyMeeting from './images/routine-happy-meeting.png';
import routineDayClosing from './images/routine-day-closing.png';
import { stepLine, progressTexts, makePraisePicker, OLD_HAND_TEXT, MANUAL_HINT_TEXT, REST_SKIPPED_TEXT, REST_SKIPPED_VOICE, FINISH_TEXT } from './logic.js';

/**
 * 루틴 카드 배치: 항상 2열 (루틴 4개면 2×2). 300px 보다 좁아지는 화면에서만 1열.
 * 홈 카드(home-grid)는 카드 최소 폭이 460px 라서, 로봇이 Mock 일 때 오른쪽에 가상 로봇손 칸이 붙으면
 * 활동 화면 폭이 좁아져 1열(1×4)이 된다. 카드 최소 폭을 "폭의 절반"으로 잡아 그때도 2열이 되게 한다.
 * 카드 사이 간격은 16px (아래 grid 의 gap 과 같은 값). 홈(24px)보다 좁혀 세로 공간을 아낀다.
 */
const CHOOSER_COLUMNS =
  'repeat(auto-fit, minmax(min(100%, max(300px, calc((100% - 16px) / 2))), 1fr))';

/** 루틴 카드(버튼) 모양. 홈 코스 카드처럼 STEP 4 파스텔 면 (시안 v11). 테두리 없이 높이를 줄인다 */
const CHOOSER_CARD_STYLE = {
  'text-align': 'center',
  font: 'inherit',
  color: 'inherit',
  cursor: 'pointer',
  padding: '18px 24px',
  gap: '6px',
  'min-height': '64px',
  'align-items': 'center', // 제목·그림·"고르기 ›" 모두 가운데 (2026-12-03 B)
  'justify-content': 'center', // 옆 카드 제목이 2줄이라 카드가 높아져도 내용은 세로 가운데
  border: '0',
  background: 'var(--step-bg)',
};

/**
 * 루틴 그림 (2026-12-03 B가 준비, images/routine-<루틴 id>.png). 그림이 없는 루틴은 그림 없이 제목만.
 * 제목 왼쪽에 아이콘처럼 둔다. 높이(CHOOSER_ART_PX)는 제목 두 줄 높이쯤
 */
const ROUTINE_ART = {
  'basic-grip': routineBasicGrip,
  'finger-count': routineFingerCount,
  'happy-meeting': routineHappyMeeting,
  'day-closing': routineDayClosing,
};
const CHOOSER_ART_PX = 56;

/** 카드 아래쪽 "고르기 ›" 표시 (시작하기 버튼과 같은 색) */
const CHOOSER_GO_STYLE = {
  flex: 'none',
  background: 'var(--step-btn)',
  color: '#FFFFFF',
  'font-size': '24px', // 고령자 UX 기본값: 글씨 24px 이상 (#101)
  'font-weight': '600',
  'line-height': '1.3', // 글꼴에 따라 높이가 달라지지 않게 (라즈베리파이 Noto Sans CJK)
  padding: '6px 16px',
  'border-radius': 'var(--r-start)',
  'white-space': 'nowrap',
};

/**
 * 공통 그림(src/ui/icons.js)에 없는 손모양 그림 (2026-12-03 B).
 * 공통 그림은 주먹·손바닥·브이만 있고, 없는 이름은 손바닥으로 그려져서
 * "검지를 펴 보세요"에 손바닥 그림이 나왔다. 공통 그림과 같은 선 모양(24칸, 선 굵기는 공통 그림을 따름)으로 그렸다.
 * 공통 파일은 A 담당이라 STEP 4 안에만 둔다. 공통 파일에 넣게 되면 이 표를 옮기고 지운다
 */
const EXTRA_HAND_PATHS = {
  // 검지 하나: 브이에서 손가락 하나만
  INDEX:
    '<path d="M9 12V4.5a1.5 1.5 0 0 1 3 0V12"/><path d="M9 12l-1.5-1a1.5 1.5 0 0 0-2 2.2L8 17a5 5 0 0 0 4 2h1a5 5 0 0 0 5-5v-2a1.5 1.5 0 0 0-3 0a1.5 1.5 0 0 0-3 0"/>',
  // 손가락 셋: 브이에 약지 하나 더
  THREE:
    '<path d="M9 12V4.5a1.5 1.5 0 0 1 3 0V12"/><path d="M12 12V4a1.5 1.5 0 0 1 3 0V12"/><path d="M15 12V5.5a1.5 1.5 0 0 1 3 0V12"/><path d="M9 12l-1.5-1a1.5 1.5 0 0 0-2 2.2L8 17a5 5 0 0 0 4 2h1a5 5 0 0 0 5-5v-2"/>',
  // 손가락 넷: 손바닥에서 엄지를 접음
  FOUR:
    '<path d="M7 11V6.5a1.5 1.5 0 0 1 3 0V11"/><path d="M10 10V4.5a1.5 1.5 0 0 1 3 0V10"/><path d="M13 10V5.5a1.5 1.5 0 0 1 3 0V12"/><path d="M16 12V8.5a1.5 1.5 0 0 1 3 0V14a6 6 0 0 1-6 6h-1a5 6 0 0 1-5-6V11"/><path d="M7 15.5c1.8 0 3.2-.7 4-2"/>',
  // 엄지 척: 주먹 위로 엄지
  THUMB: '<path d="M7 11V5.5a1.5 1.5 0 0 1 3 0V10"/><rect x="7" y="10" width="12" height="10" rx="4"/><path d="M12 10v3M15 10v3"/>',
};

/** 손모양 그림. 공통 그림이 있으면 그것을 쓰고, 없는 손모양은 위 표에서 그린다 (공통 그림의 svg 틀을 그대로 쓴다) */
function poseIcon(name, size) {
  const icon = handIcon(name, size);
  const paths = EXTRA_HAND_PATHS[name];
  if (paths) icon.querySelector('svg').innerHTML = paths;
  return icon;
}

/** 칭찬 문구 → 그 아래 그림 (logic.js PRAISE_TEXTS 와 같은 문구) */
const PRAISE_ICONS = { '좋아요!': praiseGood, '잘하셨어요!': praiseWellDone, '최고예요!': praiseBest };

/** 한 번만 눌리는 버튼. 누르면 바로 잠가서 두 번 눌러도 회차가 두 개 시작되지 않게 한다 */
function onceButton(label, onClick, opts) {
  const btn = button(
    label,
    () => {
      if (btn.disabled) return;
      btn.disabled = true;
      onClick();
    },
    opts,
  );
  return btn;
}

/** hand: ctx.hand (동작 화면 오른쪽 내 손 캠 화면에 쓴다, 2026-11-27 A). 없으면 캠 화면 없이 */
export function createScreen(container, poses, hand = null) {
  container.innerHTML = '';
  const area = h('div', { class: 'program-body' });
  container.append(area);
  const labelOf = (name) => poses.find((p) => p.name === name)?.label ?? name;
  const sayOf = (step) => stepLine(step, labelOf);
  const card = (...children) => h('div', { class: 'act-card' }, ...children);
  let gaugeBar = null;
  let gaugeText = null;
  let countText = null;
  let footText = null; // 동작 화면 아래 안내 한 줄. 미리 든 손 안내가 뜨면 그 자리에 바꿔 보여 준다
  let oldNotice = null;
  let oldSpoken = false; // 이번 동작에서 미리 든 손 안내를 읽었는지 (동작마다 한 번만 읽는다)
  let cam = null; // 동작 화면의 내 손 캠 화면 (화면을 바꾸면 끊는다)
  const nextPraise = makePraisePicker(); // 쉬는 시간 칭찬: 세 칭찬을 섞어 차례로 (같은 것 연달아 안 나옴)

  function closeCam() {
    cam?.close();
    cam = null;
  }

  /**
   * 지금 웹캠 영상이 나오는지. 동작 화면의 캠 칸(ui/cam-box.js)은 웹캠이 꺼져 있으면 영상(video)을 숨기므로 그것을 본다.
   * 캠 칸이 없으면(ctx.hand.preview 없음) 알 수 없으니 꺼진 것으로 본다
   */
  function camIsOn() {
    const video = cam?.el.querySelector('video');
    return Boolean(video && !video.hidden);
  }

  /**
   * 글상자(.msg)와 카드 밖 안내 줄의 글 시작 위치를 흰 카드 안 글 시작 위치에 맞춘다 (2026-12-03 B).
   * 카드 안쪽 여백은 화면 높이에 따라 32px/28px 로 바뀌므로(styles.css) 숫자를 박지 않고 빈 카드를 잠깐 넣어 잰다.
   * 글상자는 상자 테두리는 그대로 두고 안쪽 여백만 바꾼다.
   */
  function alignText() {
    const probe = h('div', { class: 'act-card', style: { position: 'absolute', visibility: 'hidden' } });
    area.append(probe);
    const pad = getComputedStyle(probe).paddingLeft;
    probe.remove();
    for (const el of area.querySelectorAll('.msg, .act-foot-text')) {
      el.style.paddingLeft = pad;
      el.style.paddingRight = pad;
    }
  }

  function set(...children) {
    closeCam();
    area.innerHTML = '';
    gaugeBar = null;
    gaugeText = null;
    countText = null;
    footText = null;
    oldNotice = null;
    area.append(...children.flat().filter(Boolean));
    alignText();
  }

  /** 가운데 정렬한 버튼 줄 (루틴 소개, 동작 화면) */
  const centerRow = (...buttons) => h('div', { class: 'row', style: { 'justify-content': 'center' } }, ...buttons);

  return {
    /**
     * 루틴 고르기: 루틴 카드를 나란히 보여 준다 (넓은 화면에서 2열 → 루틴 4개면 2×2).
     * 홈 화면 활동 카드와 같은 클래스(home-grid, home-card step4)를 써서 모양을 맞춘다.
     *   items: [{ routine, stepCount }], onPick(routine)
     */
    chooser(items, onPick) {
      let picked = false;
      // 카드 전체가 버튼 하나다. 시연 화면(1280×720)에 카드 4개가 스크롤 없이 다 보이게
      // 카드 아래 따로 두던 64px 버튼을 없애고, 카드 위쪽 "고르기 ›" 표시로 누를 수 있음을 알린다.
      // 누르는 곳이 카드 전체라서 버튼보다 더 크다.
      // 카드에는 제목과 "고르기 ›"만 둔다 (#101). "동작 N개"(15px)와 설명(20px)은 글씨 24px 기준에 못 미치고
      // 가상 로봇손 칸이 붙으면 카드가 높아져서 일단 뺐다. 설명은 다음 화면(루틴 소개)에 나온다.
      // items 의 stepCount 는 다시 넣을 때를 위해 그대로 받는다
      const card = ({ routine }) =>
        h(
          'button',
          {
            type: 'button',
            class: 'home-card step4',
            style: CHOOSER_CARD_STYLE,
            onClick: () => {
              if (picked) return; // 두 번 눌러도 한 번만
              picked = true;
              onPick(routine);
            },
          },
          // 윗줄: 루틴 그림(아이콘처럼 제목 왼쪽) + 제목, 아랫줄: "고르기 ›". 모두 가운데 (2026-12-03 B)
          h(
            'span',
            { style: { display: 'flex', 'align-items': 'center', 'justify-content': 'center', gap: '12px' } },
            ROUTINE_ART[routine.id]
              ? h('img', { src: ROUTINE_ART[routine.id], alt: '', style: { height: `${CHOOSER_ART_PX}px`, width: 'auto', flex: 'none' } })
              : null,
            h('span', { style: { 'font-size': '28px', 'font-weight': '600', 'line-height': '1.3' } }, routine.title),
          ),
          h('span', { style: CHOOSER_GO_STYLE }, '고르기 ›'),
        );
      set(
        h('h2', { style: { margin: '0', 'font-size': '30px' } }, '어떤 손운동을 해 볼까요? 카드를 눌러 골라 주세요.'),
        h(
          'div',
          // grid-auto-rows: 1fr → 모든 줄 높이를 가장 높은 줄에 맞춘다 (제목이 2줄인 카드가 있어도 카드 크기가 모두 같게)
          { class: 'home-grid', style: { 'grid-template-columns': CHOOSER_COLUMNS, 'grid-auto-rows': '1fr', gap: '16px' } },
          items.map(card),
        ),
      );
    },

    /** 루틴 소개. onBack 이 있으면 "다른 손운동 고르기" 버튼도 보여 준다 (루틴이 여러 개일 때) */
    intro(routine, onStart, onBack) {
      set(
        h(
          'div',
          // 제목·설명·버튼 모두 가운데 정렬 (2026-12-03 B)
          { class: 'act-card', style: { 'text-align': 'center' } },
          // 제목 글씨는 다른 활동 소개 화면과 같은 기본값(act-question 60px)
          h('p', { class: 'act-question' }, routine.title),
          h('p', { class: 'act-text' }, routine.description),
          h('p', { class: 'act-text' }, '로봇을 보면서 같은 손모양을 함께 만들어 주세요. 힘들면 건너뛰어도 괜찮아요.'),
        ),
        centerRow(
          onceButton('시작하기', onStart),
          onBack ? onceButton('다른 손운동 고르기', onBack, { variant: 'secondary' }) : null,
        ),
      );
    },

    /** 로봇 시범을 기다리는 동안 ("로봇 시범을 봐 주세요."). 글상자를 두 배쯤 높게, 글자는 가운데 (2026-12-03 B) */
    waiting(text) {
      const box = message(text, 'info');
      Object.assign(box.style, { 'min-height': '120px', display: 'flex', 'align-items': 'center', 'justify-content': 'center', 'text-align': 'center' });
      set(box);
    },

    /**
     * 동작 하나: 진행 위치, 안내 문구, 숫자 세기, 유지 게이지, 대체 입력 버튼("따라 했어요"), 건너뛰기
     * info: { index, count, step, rounds, holdMs }
     */
    step({ index, count, step, rounds, holdMs }, { onDone, onSkip }) {
      const holdSec = (holdMs / 1000).toFixed(1);
      const where = progressTexts({ index, count, round: step.round, rounds });
      countText = h('p', { class: 'act-prompt', 'aria-live': 'polite', style: { padding: '0', color: 'var(--step-fg)', 'min-width': '2.5em' } }, '');
      oldSpoken = false;
      // 아래쪽: 안내 한 줄 → 그 아래 가운데에 "따라 했어요"·"건너뛰기" (2026-12-03 B).
      // 미리 든 손 안내는 STEP 2 손 인식 안내처럼 안내 한 줄 자리에 노란 글상자로 바꿔 보여 준다.
      // 둘을 같은 칸에 겹쳐 두고 visibility 로 하나만 보이게 해서, 칸 높이(큰 쪽 = 글상자)가 변하지 않는다.
      // 그래서 안내가 떠도 버튼 위치가 같다 (#101)
      const layer = { 'grid-area': '1 / 1', 'align-self': 'center', margin: '0' };
      footText = h('p', { class: 'act-foot-text', style: layer }, '로봇을 보면서 따라 해 주세요. 손 인식이 안 되면 "따라 했어요"를 눌러 주세요.');
      oldNotice = h('p', { class: 'msg msg-retry act-foot-notice', 'aria-live': 'polite', style: { ...layer, visibility: 'hidden' } }, `↻ ${OLD_HAND_TEXT}`);
      gaugeBar = h('div', { class: 'gauge-fill' });
      // act-label 기본은 18px 라서 고령자 UX 기준(24px 이상)으로 올린다 (STEP 2 "손이 안 보여요"와 같은 방식)
      gaugeText = h('span', { class: 'act-label', style: { 'font-size': '24px' } }, `유지: 0.0 / ${holdSec}초`);
      const gauge = h(
        'div',
        { class: 'gauge', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0' },
        gaugeBar,
      );
      closeCam();
      cam = camBox(hand); // 오른쪽 내 손 캠 화면: 손이 카메라에 잘 보이는지 (2026-11-27 실물 테스트)
      area.innerHTML = '';
      area.append(
        // 진행 표시: 동작은 활동 색 알약, 반복은 흰 알약(act-tag)으로 따로 (반복이 1번이면 없음)
        h(
          'div',
          { class: 'act-head' },
          h('span', { class: 'act-progress' }, where.step),
          where.round ? h('span', { class: 'act-tag', style: { 'font-weight': '600' } }, where.round) : null,
        ),
        // 왼쪽: 동작 안내 + 유지 게이지, 오른쪽: 내 손 캠 화면 (2026-11-27 A)
        withCam(
          h(
            'div',
            { style: { display: 'flex', 'flex-direction': 'column', gap: '12px', flex: '1' } },
            h(
              'div',
              { class: 'act-card act-card-row', style: { flex: '1' } },
              h('span', { class: 'act-art act-art-lg' }, poseIcon(step.pose, 58)),
              h(
                'div',
                { style: { display: 'flex', 'flex-direction': 'column', gap: '6px', flex: '1 1 300px', 'min-width': '0' } },
                // "손모양: 주먹(바위)" 줄은 뺐다 (2026-12-03 B). 손 그림과 안내 문장으로 충분하다
                h('p', { class: 'act-question', style: { 'font-size': '44px', 'line-height': '1.3' } }, sayOf(step)),
              ),
              countText,
            ),
            // 위아래 여백만 줄인다. 양옆은 카드 기본값 그대로라 글 시작 위치가 위 카드와 같다
            h('div', { class: 'act-card', style: { gap: '10px', 'padding-top': '20px', 'padding-bottom': '20px' } }, gauge, gaugeText),
          ),
          cam,
        ),
        h('div', { style: { display: 'grid' } }, footText, oldNotice),
        centerRow(button('따라 했어요', onDone), button('건너뛰기', onSkip, { variant: 'secondary' })),
      );
      alignText();
      speak(sayOf(step));
    },

    /**
     * 유지 상태 갱신 (0.1초마다).
     *   ratio 0~1 게이지, count 숫자 세기 말('하나' 등, 없으면 ''), showOld 미리 든 손 안내 표시 여부
     */
    hold({ ratio, stableMs, holdMs, count, showOld }) {
      if (!gaugeBar) return;
      const pct = Math.round(ratio * 100);
      gaugeBar.style.width = `${pct}%`;
      gaugeBar.parentElement.setAttribute('aria-valuenow', String(pct));
      const shown = ratio > 0 ? Math.min(stableMs, holdMs) : 0;
      gaugeText.textContent = `유지: ${(shown / 1000).toFixed(1)} / ${(holdMs / 1000).toFixed(1)}초`;
      if (countText.textContent !== count) countText.textContent = count;
      // 안내 한 줄과 미리 든 손 안내는 같은 자리에서 하나만 보인다
      oldNotice.style.visibility = showOld ? 'visible' : 'hidden';
      footText.style.visibility = showOld ? 'hidden' : 'visible';
      if (showOld && !oldSpoken) {
        oldSpoken = true;
        speak(OLD_HAND_TEXT);
      }
    },

    /** 동작 사이 쉬는 시간: 어떻게 마쳤는지 + 다음 동작 안내. next 가 없으면 마지막 동작 */
    rest(method, next) {
      // 따라 했으면 칭찬 하나 ("좋아요!" / "최고예요!" / "잘하셨어요!"를 섞어 차례로, makePraisePicker). 손 인식·버튼 구분은 화면에 쓰지 않는다 (기록에만).
      // 버튼으로 넘어갔으면 줄을 바꿔 "다음에는 손을 카메라에 잘 보여 주세요."를 덧붙인다 (2026-12-03 B).
      // 웹캠이 꺼져 있으면 버튼으로만 할 수 있어서 이 안내가 맞지 않으므로 칭찬만 보여 준다.
      // set() 이 캠 칸을 닫기 전에 웹캠 상태를 먼저 본다
      const praise = nextPraise();
      const msg = method === 'skipped' ? message(REST_SKIPPED_TEXT, 'info') : message(praise, 'good');
      // 칭찬 바로 아래에 문구에 맞는 그림. 글자로 이미 말하므로 그림은 화면 읽기에서 건너뛴다 (alt 비움)
      const icon = method === 'skipped' ? null : PRAISE_ICONS[praise];
      if (icon) msg.append(h('img', { src: icon, alt: '', style: { display: 'block', height: '120px', margin: '10px auto 6px' } }));
      if (method === 'manual' && camIsOn()) msg.append(icon ? '' : h('br'), MANUAL_HINT_TEXT);
      msg.style.textAlign = 'center';
      set(
        msg,
        // 다른 활동처럼 카드(act-card) 안에 문장을 넣는다. 글자는 가운데.
        // 다음 동작 안내("다음 동작: …")는 뺐다 (2026-12-03 B). 다음 동작 화면에서 바로 보여 준다
        card(h('p', { class: 'act-text', style: { 'text-align': 'center' } }, next ? '잠깐 쉬어요.' : '마지막 동작이었어요.')),
      );
      // 다음 동작 문구는 다음 동작 화면에서 읽으므로 여기서는 짧게만 읽는다 (쉬는 시간 2초)
      speak(method === 'skipped' ? REST_SKIPPED_VOICE : praise);
    },

    /**
     * 회차 요약: STEP 1·2 끝 화면처럼 "오늘의 활동 기록" 카드.
     * 동작은 보호자 앱 루틴 칸처럼 가로로 늘어놓는다: 손 그림 → 짧은 이름 → "통과!" / "건너뜀".
     * 따라 했는지는 색만이 아니라 글자로도 보여 준다. rows: logic.finishRows 결과 (동작은 많아야 6개)
     */
    finish({ total, done }, rows) {
      set(
        message(FINISH_TEXT, 'good'),
        card(
          h('h2', { style: { 'font-size': '30px', margin: '0' } }, '오늘의 활동 기록'),
          h('p', { class: 'act-text' }, `동작 ${total}개 중 ${done}개를 함께 했어요.`),
          h(
            'ol',
            {
              'aria-label': '동작별 기록',
              style: {
                'list-style': 'none',
                margin: '0',
                padding: '0',
                display: 'grid',
                'grid-template-columns': `repeat(${rows.length}, minmax(0, 1fr))`,
                gap: '10px',
              },
            },
            rows.map((r, i) =>
              h(
                'li',
                {
                  'aria-label': `${i + 1}번째 ${r.name} ${r.status}`,
                  style: {
                    display: 'flex',
                    'flex-direction': 'column',
                    'align-items': 'center',
                    gap: '4px',
                    padding: '12px 4px',
                    'border-radius': '16px',
                    background: 'var(--c-page)',
                    'text-align': 'center',
                    'word-break': 'keep-all',
                  },
                },
                h('span', { class: 'act-art', style: r.done ? null : { opacity: '0.45' } }, poseIcon(r.pose, 40)),
                h('span', { style: { 'font-size': '22px', 'line-height': '1.3', color: 'var(--c-text-sub)' } }, r.name),
                h(
                  'strong',
                  { style: { 'font-size': '24px', 'line-height': '1.3', color: r.done ? 'var(--c-ok-fg)' : 'var(--c-text-muted)' } },
                  r.status,
                ),
              ),
            ),
          ),
        ),
      );
      speak(FINISH_TEXT);
    },

    /**
     * 회차 끝. onChoose 가 있으면 "다른 손운동 고르기" 버튼도 보여 준다 (루틴이 여러 개일 때).
     * STEP 1·2 끝 화면처럼 버튼만 둔다. "이번 회차가 끝났어요…" 문장은 동작 목록 카드가 들어오면서
     * 코스 진행 중 시연 화면(1280×720)에서 버튼을 화면 밖으로 밀어서 뺐다 (2026-12-03).
     * 위쪽 막대의 버튼은 시연 코스 안팎에서 달라서 ("활동 기록 보기" / "다음 활동으로") 여기서 말하지 않는다 (#59)
     */
    end(onAgain, onChoose) {
      // 두 버튼 중 먼저 누른 것 하나만 동작한다 (회차가 두 개 시작되지 않게)
      let chosen = false;
      const first = (fn) => () => {
        if (chosen) return;
        chosen = true;
        fn();
      };
      area.append(
        // 루틴 소개 화면처럼 가운데 (2026-12-03 B)
        centerRow(
          onceButton('한 번 더 하기', first(onAgain)),
          onChoose ? onceButton('다른 손운동 고르기', first(onChoose), { variant: 'secondary' }) : null,
        ),
      );
    },

    /** 화면을 떠날 때 (unmount): 내 손 캠 화면 끊기 */
    close() {
      closeCam();
    },
  };
}
