// 화면 가운데에 뜨는 확인 창 (예: 로고를 누르면 "홈으로 돌아갈까요?").
// 브라우저 확인 창(window.confirm)은 글자가 작고 키오스크에서 다루기 어려워서 쓰지 않는다.
// 큰 글자·큰 버튼(64px 이상), [예] 버튼과 [계속하기] 버튼. Esc 를 누르거나 바깥을 눌러도 계속하기.

import { h, button, firstOnly } from './components.js';

let openDialog = null; // 한 번에 하나만

/**
 * @param o.question  큰 글자 질문 ("홈으로 돌아갈까요?")
 * @param o.detail    작은 설명 한 줄 (없어도 됨)
 * @param o.yesLabel  [예] 버튼 글자 ("홈으로")
 * @param o.noLabel   [아니요] 버튼 글자 (기본 "계속하기")
 * @param o.onYes     [예]를 누르면 (창을 닫은 뒤 한 번만)
 */
export function confirmDialog({ question, detail = null, yesLabel, noLabel = '계속하기', onYes }) {
  if (openDialog) return; // 이미 떠 있으면 또 띄우지 않는다
  const dialog = h('dialog', { class: 'confirm-dialog', 'aria-labelledby': 'confirm-dialog-q' });
  const close = () => {
    if (dialog.open) dialog.close();
  };
  const [yes, no] = firstOnly(() => {
    close();
    onYes();
  }, close);
  // append 는 null 을 "null" 글자로 넣으므로, 설명이 없으면 빼고 넣는다
  const parts = [
    h('p', { id: 'confirm-dialog-q', class: 'confirm-dialog-q' }, question),
    detail ? h('p', { class: 'confirm-dialog-detail' }, detail) : null,
    h('div', { class: 'confirm-dialog-actions' }, button(yesLabel, yes), button(noLabel, no, { variant: 'secondary' })),
  ];
  dialog.append(...parts.filter(Boolean));
  // 바깥(어두운 곳)을 누르면 계속하기
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) no();
  });
  dialog.addEventListener('close', () => {
    dialog.remove();
    openDialog = null;
  });
  document.body.append(dialog);
  openDialog = dialog;
  dialog.showModal(); // Esc 를 누르면 close (계속하기)
  // 실수로 [예]가 눌리지 않게 처음 포커스는 [계속하기]
  dialog.querySelector('.btn-secondary')?.focus();
}
