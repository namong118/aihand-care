// 실제 카드 입력: 사용자가 카드를 AIHand 의 WonderCam 에 보여준다.
//   색 카드(STEP 3)   태그 모드: 'TAG,<번호>' / 'TAG,NONE' → tags.json 으로 색으로 바꿔 onCard({ color })
//   숫자 카드(STEP 1) 숫자 모드: 'NUM,<1~5>' / 'NUM,NONE' → onNumber({ number })
//   얼굴(얼굴 로그인) 얼굴 모드: 'FACE,<번호>' / 'FACE,UNKNOWN' / 'FACE,NONE' → onFace({ faceId })
// 카메라는 한 번에 한 모드만 쓴다. 모드 바꾸기는 index.js 가 한다.
//
// 흐름: WonderCam → micro:bit(펌웨어 F4) → 로봇 시리얼 → robot/serial.js 가 값만 꺼내 넘김 → 여기
//
// - 펌웨어는 보이는 값이 바뀔 때만 줄을 보낸다. 같은 카드를 계속 들고 있으면 다시 오지 않는다.
// - 카드가 0.5초 넘게 안 보이면 NONE 줄이 온다. 이때는 알리지 않고 "지금 보이는 카드"만 비운다.
// - 얼굴은 NONE 도 onFace({ faceId: null })로 알린다 (로그인 화면이 "얼굴이 안 보여요"를 보여 줄 수 있게, Mock 과 같음).
// - 표에 없는 태그 번호는 무시하고 console.warn.
// - 모양은 mock.js 와 같다: { kind: 'serial', onCard(cb), onNumber(cb), onFace(cb) }
//
// 종이 카드 인식은 2026-11-27 실물 확인 (docs/hardware-check.md 6번). 인식 거리·각도는 따로 재지 않았다

import { tagIdToColor } from './cards.js';
import tags from './tags.json';

export function createSerialCard({ table = tags.ids } = {}) {
  const cardListeners = new Set();
  const numberListeners = new Set();
  const faceListeners = new Set();
  let shown = null; // 지금 보이는 색 카드 { id, color }. color 는 표에 없으면 null
  let shownNumber = null; // 지금 보이는 숫자 카드 (1~5)
  let shownFace = null; // 지금 보이는 얼굴 (번호 | 'unknown')

  return {
    kind: 'serial',

    // ---- ctx.card 로 공개되는 부분 ----
    onCard(cb) {
      cardListeners.add(cb);
      return () => cardListeners.delete(cb);
    },
    onNumber(cb) {
      numberListeners.add(cb);
      return () => numberListeners.delete(cb);
    },
    onFace(cb) {
      faceListeners.add(cb);
      return () => faceListeners.delete(cb);
    },

    // ---- core/card/index.js 전용 ----
    /** 로봇 시리얼의 TAG 줄. id: '0' 같은 태그 번호, 카드가 사라지면 null */
    handleTag(id) {
      if (id === null) {
        shown = null;
        return;
      }
      const color = tagIdToColor(id, table);
      shown = { id, color };
      if (!color) {
        console.warn(`카드 표(tags.json)에 없는 태그 번호예요: ${id}`);
        return;
      }
      const event = { color };
      cardListeners.forEach((cb) => cb(event));
    },

    /** 로봇 시리얼의 NUM 줄. n: 1~5, 숫자 카드가 사라지면 null */
    handleNumber(n) {
      shownNumber = n;
      if (n === null) return;
      const event = { number: n };
      numberListeners.forEach((cb) => cb(event));
    },

    /** 로봇 시리얼의 FACE 줄. faceId: 학습된 얼굴 번호 | 'unknown' | null(안 보임). null 도 알린다 */
    handleFace(faceId) {
      shownFace = faceId;
      const event = { faceId };
      faceListeners.forEach((cb) => cb(event));
    },

    /** 모드를 바꾸면 보이던 카드는 없는 것으로 친다 (펌웨어와 같은 규칙) */
    reset() {
      shown = null;
      shownNumber = null;
      shownFace = null;
    },

    /** 지금 보이는 색 카드 (상태 표시용). 없으면 null */
    shown: () => shown,
    /** 지금 보이는 숫자 카드 (상태 표시용). 없으면 null */
    shownNumber: () => shownNumber,
    /** 지금 보이는 얼굴 (상태 표시용). 없으면 null */
    shownFace: () => shownFace,
  };
}
