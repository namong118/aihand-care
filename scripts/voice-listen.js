// 음성 들어 보기 (개발용, scripts/voice-listen.html)
// 프로그램마다 음성으로 읽는 문장을 모두 모아, 문장마다 음성 파일을 들어 볼 수 있게 보여 준다.
// 문장 목록은 npm run voice 와 같은 곳(src/programs/voice-lines.js)에서 가져오므로 문구가 바뀌어도 따로 고칠 것이 없다.

import manifest from '../src/data/voice.json';
import { allVoiceLines } from '../src/programs/voice-lines.js';
import { splitSentences, toSpoken } from '../src/ui/voice-text.js';

// 시연 코스 순서로 보여 준다. 여기 없는 묶음은 뒤에 붙는다
const GROUP_NAMES = {
  'step4-coach': '손운동 (STEP 4)',
  'step2-rps': '가위바위보 (STEP 2)',
  'step1-memory': '숫자 기억 (STEP 1)',
  'step3-stroop': '색깔손 (STEP 3)',
  'course-greeting': '코스 끝 인사',
};
const MARK_KEY = 'aihand-care.voice-listen.v1'; // 체크한 문장 (이 컴퓨터에만)

/** 묶음별 문장 목록. 같은 문장은 처음 나온 묶음에만 둔다 */
function buildGroups() {
  const byProgram = allVoiceLines();
  const order = Object.keys(GROUP_NAMES).filter((id) => id in byProgram);
  const rest = Object.keys(byProgram).filter((id) => !order.includes(id));
  const seen = new Set();
  return [...order, ...rest].map((id) => {
    const items = [];
    for (const line of byProgram[id]) {
      for (const sentence of splitSentences(line)) {
        if (seen.has(sentence)) continue;
        seen.add(sentence);
        const spoken = toSpoken(sentence);
        items.push({ sentence, spoken: spoken !== sentence ? spoken : null, file: manifest.files[sentence] || null });
      }
    }
    return { name: GROUP_NAMES[id] || id, items };
  });
}

function loadMarks() {
  try {
    return new Set(JSON.parse(localStorage.getItem(MARK_KEY) || '[]'));
  } catch {
    return new Set();
  }
}

const groups = buildGroups();
const marks = loadMarks();
const audio = new Audio();
const rows = []; // { el, item, group }
let queue = []; // 이어서 들을 줄 번호

function saveMarks() {
  localStorage.setItem(MARK_KEY, JSON.stringify([...marks]));
  document.getElementById('count').textContent = `체크 ${marks.size}개`;
}

function clearPlaying() {
  for (const row of rows) row.el.classList.remove('playing');
}

function play(index) {
  clearPlaying();
  const row = rows[index];
  if (!row || !row.item.file) {
    playNext();
    return;
  }
  row.el.classList.add('playing');
  row.el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  audio.src = `${import.meta.env.BASE_URL}voice/${row.item.file}`;
  audio.play();
}

function playNext() {
  if (queue.length > 0) play(queue.shift());
  else clearPlaying();
}

audio.addEventListener('ended', () => setTimeout(playNext, 500));

function renderRow(list, item, groupName) {
  const index = rows.length;
  const el = document.createElement('div');
  el.className = 'row';
  el.classList.toggle('marked', marks.has(item.sentence));

  const check = document.createElement('input');
  check.type = 'checkbox';
  check.title = '어색해요';
  check.checked = marks.has(item.sentence);
  check.addEventListener('change', () => {
    if (check.checked) marks.add(item.sentence);
    else marks.delete(item.sentence);
    el.classList.toggle('marked', check.checked);
    saveMarks();
  });

  const text = document.createElement('div');
  const main = document.createElement('div');
  main.textContent = item.sentence;
  text.append(main);
  if (item.spoken) {
    const spoken = document.createElement('div');
    spoken.className = 'spoken';
    spoken.textContent = `읽기: ${item.spoken}`;
    text.append(spoken);
  }
  if (!item.file) {
    const missing = document.createElement('div');
    missing.className = 'nofile';
    missing.textContent = '음성 파일 없음 (npm run voice)';
    text.append(missing);
  }

  const button = document.createElement('button');
  button.textContent = '▶';
  button.disabled = !item.file;
  button.addEventListener('click', () => {
    queue = [];
    play(index);
  });

  el.append(check, text, button);
  list.append(el);
  rows.push({ el, item, group: groupName });
}

function render() {
  const list = document.getElementById('list');
  for (const group of groups) {
    const start = rows.length;
    const title = document.createElement('h2');
    title.textContent = `${group.name} · ${group.items.length}문장`;
    const all = document.createElement('button');
    all.textContent = '▶ 모두 듣기';
    all.addEventListener('click', () => {
      queue = group.items.map((_, k) => start + k);
      audio.pause();
      playNext();
    });
    title.append(all);
    list.append(title);
    for (const item of group.items) renderRow(list, item, group.name);
  }

  const total = rows.length;
  const missing = rows.filter((row) => !row.item.file).length;
  const voice = typeof manifest.voice === 'object' ? JSON.stringify(manifest.voice) : manifest.voice;
  document.getElementById('info').textContent =
    `${total}문장 · 파일 없음 ${missing}개 · 목소리 설정 ${voice}`;

  document.getElementById('stop').addEventListener('click', () => {
    queue = [];
    audio.pause();
    clearPlaying();
  });
  document.getElementById('copy').addEventListener('click', async () => {
    const lines = rows.filter((row) => marks.has(row.item.sentence)).map((row) => `- [${row.group}] ${row.item.sentence}`);
    await navigator.clipboard.writeText(lines.join('\n') || '(체크한 문장 없음)');
    const button = document.getElementById('copy');
    button.textContent = `복사했어요 (${lines.length}개)`;
    setTimeout(() => {
      button.textContent = '체크한 문장 복사';
    }, 2000);
  });
  document.getElementById('clear').addEventListener('click', () => {
    marks.clear();
    for (const row of rows) {
      row.el.classList.remove('marked');
      row.el.querySelector('input').checked = false;
    }
    saveMarks();
  });
  saveMarks();
}

render();
