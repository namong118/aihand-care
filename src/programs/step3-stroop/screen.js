// STEP 3 화면 그리기. 판정은 하지 않고 보여주기만 한다.
// 모양은 styles.css "활동 화면 공통"(act-*) 클래스 (시안 v11, docs/ui-classes.md)

import { h, button, message } from '../../ui/components.js';
import { speak } from '../../ui/voice.js';
import { startLine, goodLine, retryLine, questionLine, inkLine, endLine } from './lines.js';

export function createScreen(container, colors) {
  container.innerHTML = '';
  const area = h('div', { class: 'program-body' });
  container.append(area);
  const find = (color) => colors.find((c) => c.color === color);

  let hintEl = null; // 답을 기다릴 때 붙는 안내 (한 번만)

  function set(...children) {
    area.innerHTML = '';
    hintEl = null;
    area.append(...children.flat().filter(Boolean));
  }

  return {
    intro(onStart) {
      // 음성만으로 알리지 않는다: 고른 시작 멘트를 화면에도 쓴다 (#112 리뷰)
      const line = startLine();
      set(
        h(
          'div',
          { class: 'act-card' },
          h('p', { class: 'act-text' }, line),
          h('p', { class: 'act-question' }, '글자의 "색깔"을 봐 주세요'),
          h('p', { class: 'act-text' }, '글자를 읽지 말고, 글자 색과 같은 색깔 카드를 로봇 카메라(WonderCam)에 보여 주세요. 아래 버튼을 눌러도 돼요.'),
          h('p', { class: 'act-text' }, '색깔이 잘 구분되지 않으시면 이 활동은 건너뛰셔도 괜찮아요.'),
        ),
        h('div', { class: 'row' }, button('시작하기', onStart)),
      );
      speak(line);
    },

    waiting(text) {
      set(message(text, 'info'));
    },

    /**
     * 문제: 글자 뜻(word)을 글자 색(ink)으로 보여주고, 색 버튼(카드 대체 입력)을 둔다
     * progress: { index, count } → "2 / 5" 진행 표시
     */
    question({ wordColor, inkColor, bgColor }, { index, count }, onPick) {
      const word = find(wordColor);
      const ink = find(inkColor);
      // 어려움: 배경도 색으로 칠한다 (#127). 글자 모양은 진한 테두리로 잘 보이게 (styles.css .is-colored)
      const bg = bgColor ? find(bgColor) : null;
      const stageStyle = bg ? { color: ink.hex, background: bg.hex } : { color: ink.hex };
      set(
        h(
          'div',
          { class: 'act-head' },
          h('span', { class: 'act-progress', 'aria-label': `${count}문제 중 ${index}번째` }, `문제 ${index} / ${count}`),
          // 묻는 말은 크게 (2026-11-29 실물: 7인치 화면에서 작은 칩 글자가 잘 안 보임)
          h('span', { class: 'stroop-ask' }, '이 글자는 무슨 색깔인가요?'),
        ),
        h(
          'div',
          { class: bg ? 'stroop-stage is-colored' : 'stroop-stage', style: stageStyle, 'aria-label': `글자 "${word.label}"` },
          word.label,
        ),
        h(
          'div',
          { class: 'act-answers', role: 'group', 'aria-label': '색 고르기', style: { 'grid-template-columns': `repeat(${colors.length}, minmax(0, 1fr))` } },
          // 색 칸 + 색 이름 글자 (색만으로 알리지 않는다)
          colors.map((c) =>
            h(
              'button',
              { type: 'button', class: 'act-answer', onClick: () => onPick(c.color) },
              h('span', { class: 'act-art', 'aria-hidden': 'true', style: { background: c.hex, width: '48px', height: '48px', 'border-radius': '14px' } }),
              c.label,
            ),
          ),
        ),
      );
      // 글자 뜻은 읽지 않는다
      speak(questionLine(index));
    },

    /** 답을 오래 기다릴 때 문제 아래에 안내를 붙인다 (문제 화면은 그대로) */
    hint(text) {
      if (hintEl) return;
      hintEl = message(text, 'info');
      area.append(hintEl);
      speak(text);
    },

    feedback({ correct, inkColor }) {
      const ink = find(inkColor);
      if (correct) {
        const line = goodLine(ink.label);
        set(message(`${line} ${inkLine(ink.label)}`, 'good'));
        speak(`${line} ${inkLine(ink.label)}`);
      } else {
        const line = retryLine();
        set(
          message(line, 'retry'),
          h('div', { class: 'act-card' }, h('p', { class: 'act-text' }, inkLine(ink.label))),
        );
        speak(`${line} ${inkLine(ink.label)}`);
      }
    },

    /** 회차 끝: summary = { total, done } */
    end({ total, done }, onAgain) {
      set(
        message(`${total}문제를 모두 마쳤어요. 수고하셨어요!`, 'good'),
        h('p', {}, `글자 색과 같은 카드를 고른 문제: ${done}개`),
        h('p', {}, '이번 회차가 끝났어요. 한 번 더 해도 좋아요.'),
        h('div', { class: 'row' }, button('한 번 더 하기', onAgain)),
      );
      speak(endLine(total, done));
    },
  };
}
