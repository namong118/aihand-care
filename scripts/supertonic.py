# Supertonic 한국어 음성 (sherpa-onnx, 오프라인). 문서: docs/voice.md
#
# 음성 파일 만들기 (npm run voice 가 부른다):
#   python scripts/supertonic.py batch <jobs.json> <저장 폴더>
#   jobs.json = [{ "text": 읽을 글자, "file": 파일 이름 }, ...]
# 앱이 실행 중에 음성을 만드는 일은 없다. 모든 문장은 미리 만든 파일이다 (코스 끝 인사도, PR #159)
#
# 설정은 여기 한곳에: 목소리 1번, 품질(num_steps) 10, 빠르기 0.9, CPU 2개 (2026-11-25 정함, 2026-12-03 D가 들어 보고 품질·빠르기를 바꿈)
# 모델 폴더: 환경 변수 VOICE_MODEL_DIR, 없으면 ~/aihand-ai/tts-models/sherpa-onnx-supertonic-3-tts-int8-2026-05-11
# 필요한 것: pip install sherpa-onnx (numpy 없이 동작)

import array
import io
import json
import os
import pathlib
import sys
import time
import wave

import sherpa_onnx

VOICE_ID = 1  # 목소리 번호 (0~9)
STEPS = 10  # 품질: 5 에서는 문장 끝 글자("요" 등)가 짧고 약해 잘린 듯 들렸다. 파일을 미리 만드니 느려도 된다
SPEED = 0.9  # 조금 천천히: 끝 글자가 또렷하고 인사가 부드럽게 끝난다 (1.0 과 비교해 들어 봄)
THREADS = 2  # 4개로 늘려도 거의 빨라지지 않았다. 적게 써서 라즈베리파이 열을 줄인다
LANG = 'ko'
OUT_RATE = 22050  # Supertonic 은 44100 Hz. 목소리에는 22050 이면 충분하고 파일이 절반이 된다
LEAD_MS = 30  # 앞 무음 (짧을수록 빨리 들린다)
TAIL_MS = 300  # 뒤 무음 (문장을 이어 읽을 때 쉼)
SILENCE = 300  # 16비트 기준 이 크기 이하는 무음으로 본다

# 문장 하나만 끝을 더 늘여 읽기: 읽을 글자 → (실제로 읽힐 글자, 빠르기). 화면 글자는 그대로다
# '~' 로 끝내면 끝 글자를 늘여 읽는다 (2026-12-03 D가 들어 보고 정함)
STRETCH = {
    '잘하셨어요!': ('잘하셨어요~', 0.85),
}

DEFAULT_MODEL = pathlib.Path.home() / 'aihand-ai' / 'tts-models' / 'sherpa-onnx-supertonic-3-tts-int8-2026-05-11'


def load_tts():
    d = pathlib.Path(os.environ.get('VOICE_MODEL_DIR') or DEFAULT_MODEL)
    if not (d / 'tts.json').exists():
        sys.exit(f'Supertonic 모델이 없어요: {d}\n  docs/voice.md "Supertonic 준비"를 봐 주세요 (VOICE_MODEL_DIR 로 폴더를 바꿀 수 있어요)')
    f = lambda name: str(d / name)
    config = sherpa_onnx.OfflineTtsConfig(
        model=sherpa_onnx.OfflineTtsModelConfig(
            supertonic=sherpa_onnx.OfflineTtsSupertonicModelConfig(
                duration_predictor=f('duration_predictor.int8.onnx'),
                text_encoder=f('text_encoder.int8.onnx'),
                vector_estimator=f('vector_estimator.int8.onnx'),
                vocoder=f('vocoder.int8.onnx'),
                tts_json=f('tts.json'),
                unicode_indexer=f('unicode_indexer.bin'),
                voice_style=f('voice.bin'),
            ),
            num_threads=THREADS,
            provider='cpu',
        )
    )
    return sherpa_onnx.OfflineTts(config)


def synthesize(tts, text):
    """글자 → 16비트 모노 PCM (OUT_RATE), 앞뒤 무음 다듬음"""
    g = sherpa_onnx.GenerationConfig()
    g.sid = VOICE_ID
    g.num_steps = STEPS
    text, g.speed = STRETCH.get(text, (text, SPEED))
    g.extra['lang'] = LANG
    audio = tts.generate(text, g)
    samples = [max(-32768, min(32767, int(s * 32767))) for s in audio.samples]
    rate = audio.sample_rate
    # 44100 → 22050: 두 샘플씩 평균 (간단한 저역 통과를 겸한다)
    if rate == OUT_RATE * 2:
        samples = [(samples[i] + samples[i + 1]) // 2 for i in range(0, len(samples) - 1, 2)]
        rate = OUT_RATE
    return trim(samples, rate), rate


def trim(samples, rate):
    first = next((i for i, s in enumerate(samples) if abs(s) > SILENCE), None)
    if first is None:
        return samples
    last = len(samples) - 1 - next(i for i, s in enumerate(reversed(samples)) if abs(s) > SILENCE)
    start = max(0, first - rate * LEAD_MS // 1000)
    end = min(len(samples), last + 1 + rate * TAIL_MS // 1000)
    return samples[start:end]


def wav_bytes(samples, rate):
    buf = io.BytesIO()
    with wave.open(buf, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(array.array('h', samples).tobytes())
    return buf.getvalue()


def settings():
    """음성 파일 표(src/data/voice.json)에 적는 설정. 바뀌면 npm run voice 가 모두 다시 만든다"""
    return {'engine': 'supertonic-3-int8', 'voice': VOICE_ID, 'steps': STEPS, 'speed': SPEED, 'rate': OUT_RATE,
            'stretch': sorted(STRETCH)}


def batch(jobs_path, out_dir):
    jobs = json.loads(pathlib.Path(jobs_path).read_text(encoding='utf-8'))
    out = pathlib.Path(out_dir)
    tts = load_tts()
    for job in jobs:
        t = time.time()
        samples, rate = synthesize(tts, job['text'])
        (out / job['file']).write_bytes(wav_bytes(samples, rate))
        print(f"  {job['file']}  {time.time() - t:.1f}초  {job['text']}", flush=True)


if __name__ == '__main__':
    if len(sys.argv) >= 4 and sys.argv[1] == 'batch':
        batch(sys.argv[2], sys.argv[3])
    elif len(sys.argv) >= 2 and sys.argv[1] == 'settings':
        print(json.dumps(settings()))
    else:
        print('사용: supertonic.py batch <jobs.json> <폴더> | settings')
        sys.exit(1)
