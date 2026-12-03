# 손잇다 (SON:IT)

저장소 이름은 `aihand-care`입니다 (배포 주소·폴더 이름은 그대로).


AIHand 로봇손과 함께하는 **어르신 두뇌·손 놀이 활동** 웹 앱입니다.
로봇손이 손모양을 보여주고 반응하며, 어르신은 손과 카드로 답합니다.

2026 청년 피지컬AI 일경험 프로젝트 · 4인 팀

**바로 써 보기: <https://namong118.github.io/aihand-care/>** (PC의 Chrome 또는 라즈베리파이의 Chromium에서 열어 주세요. 하드웨어가 없으면 Mock 모드로 동작합니다.)

---

## 1. 프로젝트 소개

화면 속 그림 대신 **실물 로봇손**이 손가락을 접고 펴며 문제를 내고, 맞히면 칭찬하고 틀리면 "다시 해 볼까요" 몸짓으로 반응합니다.
피지컬 AI의 기본 흐름인 **센서 입력 → 웹 판단 → 로봇 출력**이 한 활동 안에서 화면과 실물로 동시에 보이도록 설계했습니다.

- 교구 주제 02 "AI 협동로봇 기반 신호 전달·협업 지원 서비스" (적용 예시: 교육·훈련 보조)
- 시연 스테이션: 라즈베리파이 5 + Touch Display 2(7인치) + 로지텍 C270 웹캠 + USB 스피커폰, AIHand 1대를 USB로 연결 (6. 하드웨어 구성, 시연 배치도)
- 하드웨어가 없어도 모든 프로그램이 **Mock(가상) 모드**로 끝까지 동작

| 단계 | 프로그램 | 한 줄 설명 | 로봇 역할 |
|---|---|---|---|
| STEP 1 | 숫자 기억 | 로봇이 손가락으로 보여준 숫자를 기억했다가 같은 순서로 숫자 카드(1~5)를 WonderCam에 보여주기 | 숫자를 차례로 보여준 뒤 손을 내림 |
| STEP 2 | 사고력 가위바위보 | "져주세요" 같은 조건을 읽고 맞는 손 내기 | 가위바위보 손 내기 |
| STEP 3 | 색깔손 | 글자 뜻이 아니라 **글자 색**과 같은 색깔 카드 보여주기 | 카드 인식, 반응 |
| STEP 4 | 손운동 코칭 | 로봇 시범을 보면서 손동작 따라 하기 | 시범 손모양을 든 채 기다림 |

## 2. 시스템 아키텍처

```mermaid
flowchart TB
  subgraph WEB["라즈베리파이 5 Chromium · 웹 앱 (src/)"]
    DASH["대시보드<br/>홈 · 코스 · 나의 시작 찾기 · 상태 표시줄 · 결과 · CSV"]
    LOGIN["얼굴 로그인 (login/)<br/>호칭 · 동의 · 사용자 등록"]
    PROG["프로그램 4종<br/>STEP 1 ~ STEP 4 · 짝 도전 포함"]
    CTX["ctx<br/>프로그램이 장치를 부르는 창구"]
    subgraph CORE["공통 모듈 (core/)"]
      HAND["hand<br/>MediaPipe 손 인식"]
      ROBOT["robot<br/>mock · serial · protocol"]
      CARD["card<br/>색 카드 · 숫자 · 얼굴"]
      LOG["log<br/>활동 기록"]
    end
    GUARD["보호자 보내기 (guardian/)<br/>연결 QR · 대기열"]
    DASH -- "코스 시작" --> LOGIN
    DASH --> PROG
    LOGIN & PROG --> CTX
    CTX --> HAND & ROBOT & CARD & LOG
    DASH -- "코스가 끝나면 요약" --> GUARD
  end

  CAM["웹캠 (C270)"] --> HAND
  ROBOT -- "USB 시리얼 115200" --> MB
  MB -- "DONE · 카드 · 숫자 · 얼굴 값" --> ROBOT
  ROBOT -- "카드 값" --> CARD
  GUARD -- "인터넷이 되면" --> SB["Supabase<br/>userId · 요약만"]
  SB --> PWA["보호자 폰 앱 (PWA)<br/>guardian/phone/"]

  subgraph HW["AIHand 하드웨어"]
    MB["micro:bit<br/>펌웨어 F5 (firmware/)"]
    BOARD["Start:bit 확장보드"]
    SERVO["서보 6개<br/>손가락 5 · 손목"]
    WC["WonderCam<br/>태그 · 숫자 · 얼굴 · 공"]
    MB <--> BOARD
    BOARD --> SERVO
    WC -- "I2C" --> BOARD
  end
```

핵심은 **ctx**입니다. 프로그램은 장치를 직접 만지지 않고 `ctx.robot.showPose('V')`처럼 ctx에 요청만 합니다.
그래서 로봇이 Mock이든 실물이든 프로그램 코드는 바뀌지 않고, 팀원은 각자 자기 프로그램 폴더만 개발하면 됩니다.

## 3. 명령 한 번의 흐름

STEP 1에서 로봇이 브이(가위)를 보여주는 순간을 따라가 보면 이렇습니다.

```
STEP 1 코드         ctx.robot.showPose('V')
  ↓
core/robot          Mock이면 화면 속 로봇손이 움직이고 끝
  ↓ (실물일 때)
serial.js           protocol.js로 "POSE,V" 를 만들어 USB로 전송
  ↓
micro:bit 펌웨어     확장보드로 서보 명령 전송 → 손가락이 움직임
  ↓
micro:bit 펌웨어     "DONE,POSE" 응답
  ↓
STEP 1 코드         응답을 받고 다음 단계로
```

명령은 한 번에 하나씩 보내고, `DONE`이 올 때까지 기다립니다. 정해진 시간 안에 응답이 없으면 상태 표시줄에 알리고 활동은 계속 진행합니다.

## 4. 디렉터리 구조

```
aihand-care/
├─ src/
│  ├─ main.js              앱 시작, 화면 전환
│  ├─ core/                공통 모듈 (담당 A만 수정)
│  │  ├─ context.js        ctx 만들기, 장치 상태
│  │  ├─ robot/            로봇: mock(가상) · serial(실물) · protocol(명령·응답)
│  │  ├─ hand/             손 인식: 웹캠 MediaPipe
│  │  ├─ card/             카드 인식: WonderCam
│  │  └─ log.js            활동 기록
│  ├─ programs/            프로그램 4종 (각자 자기 폴더만 수정)
│  │  ├─ step1-memory/     STEP 1 숫자 기억
│  │  ├─ step2-rps/        STEP 2 사고력 가위바위보
│  │  ├─ step3-stroop/     STEP 3 색깔손
│  │  └─ step4-coach/      STEP 4 손운동 코칭
│  ├─ dashboard/           홈, 장치 상태 표시줄, 결과 화면, 설정
│  ├─ ui/                  공통 화면 부품, styles.css
│  └─ data/                손모양 · 카드 색 · 운동 루틴 데이터
├─ firmware/               micro:bit 펌웨어 (MakeCode)
├─ docs/                   통신 규약, 손 인식 API, 하드웨어 검증 기록, 회의록
└─ .github/workflows/      PR마다 테스트 · 빌드, main 합치면 GitHub Pages 배포
```

프로그램 폴더는 모두 같은 모양입니다. 판정 규칙은 `logic`, 화면은 `screen`, 진행 흐름은 `index`, 담당과 할 일은 `CLAUDE.md`, 그리고 테스트 파일이 있습니다.

## 5. 실행 방법

### 처음 한 번만

1. **Node.js 설치**: <https://nodejs.org> 에서 LTS 버전을 설치합니다. 터미널에서 `node -v`를 입력해 `v22.12.0` 이상이 나오면 됩니다. 그보다 낮으면 테스트 도구(Vitest)가 동작하지 않습니다.
2. **코드 받기**
   ```
   git clone https://github.com/namong118/aihand-care.git
   cd aihand-care
   ```
3. **도구 설치**
   ```
   npm install
   ```

### 실행

```
npm run dev
```

터미널에 나온 `http://localhost:5173` 주소를 **Chrome**에서 엽니다. 로봇 연결에 쓰는 Web Serial은 PC의 Chrome에서만 동작합니다. 끄려면 터미널에서 `Ctrl + C`를 누릅니다.

### 설치 없이 열어 보기 (배포 주소)

<https://namong118.github.io/aihand-care/>

`main`에 PR이 합쳐질 때마다 GitHub Actions가 테스트·빌드한 뒤 이 주소에 자동으로 올립니다(`.github/workflows/deploy.yml`). 반영까지 1~2분 걸립니다. 로봇 연결(Web Serial)도 이 주소에서 Chrome으로 동작합니다.

### 하드웨어 없이 해 보기 (Mock 모드)

- 화면 오른쪽 **가상 로봇손**이 로봇이 할 동작을 손가락 그림으로 보여줍니다.
- **손모양 입력 버튼**은 웹캠 손 인식 대신 씁니다. 한 번 누르면 그 손모양을 들고 있는 것으로 처리되고, **손 내리기**를 누르면 손이 없는 상태가 됩니다.
- 웹캠이 있으면 상단 바 **웹캠 켜기**로 실제 손 인식(MediaPipe)을 씁니다. 맨 아래 "개발자 입력"에서 카메라·해상도를 고르고 미리보기와 FPS를 볼 수 있습니다. 웹캠이 켜져 있어도 손모양 버튼은 계속 쓸 수 있습니다.
- **색 카드 입력**은 버튼을 누르거나 키보드 `R`(빨강) `B`(파랑) `Y`(노랑) `G`(초록)을 누릅니다.

### 테스트와 빌드

```
npm test        # 판정 로직 테스트 (Vitest)
npm run build   # 배포용 파일을 dist/ 에 만들기
npm run preview # dist/ 를 배포 주소와 같은 경로(/aihand-care/)로 미리 보기
```

`npm run dev`·`npm run build` 앞에는 MediaPipe 실행 파일(WASM)을 `node_modules`에서 `public/mediapipe/wasm/`으로 복사하는 단계가 자동으로 돌아갑니다(`scripts/copy-mediapipe-wasm.js`). 손 인식 모델은 `public/models/hand_landmarker.task`에 들어 있습니다. 둘 다 같은 주소에서 불러오므로 인터넷(CDN)이 필요 없습니다.

PR을 올리기 전에 두 명령이 모두 통과하는지 확인해 주세요. PR을 올리면 GitHub Actions에서도 자동으로 실행됩니다.

### 라즈베리파이 준비 (시연 스테이션)

시연은 라즈베리파이 5의 **Chromium**에서 합니다. 아래는 **인터넷이 될 때 미리** 한 번 해 둡니다.

1. **Node.js**: Raspberry Pi OS(Debian 13)의 기본 `apt` 버전(v20.19)으로 충분합니다. 빌드(Vite)는 `v20.19.0` 이상이면 되고, 라즈베리파이에서는 테스트(`npm test`, `v22.12.0` 이상 필요)를 돌리지 않기 때문입니다. (2026-11-13 확인)
   ```
   sudo apt install -y nodejs npm git
   node -v                         # v20.19 이상이면 OK
   ```
   `npm install` 중 Vitest 버전 경고(`EBADENGINE`)가 나와도 괜찮습니다.
2. **한글 글꼴**: 화면 글꼴(Google Fonts)은 인터넷에서 받아 오므로, 인터넷이 없으면 기본 글꼴을 씁니다. 한글 글꼴이 없으면 한글이 깨질 수 있습니다.
   ```
   sudo apt install fonts-noto-cjk
   ```
3. **시리얼 권한** (AIHand 연결): Raspberry Pi OS가 처음 만든 사용자는 이미 `dialout`·`plugdev` 그룹에 있어서 **따로 할 것이 없습니다** (2026-11-18 확인: micro:bit가 `/dev/ttyACM0`, `plugdev` 그룹으로 잡힘). 다른 사용자로 쓸 때만 확인합니다.
   ```
   groups                          # 목록에 dialout, plugdev 가 있으면 끝
   sudo usermod -aG dialout,plugdev $USER  # 없으면 추가한 뒤 로그아웃 → 다시 로그인
   ```
4. **코드 받기와 빌드**
   ```
   git clone https://github.com/namong118/aihand-care.git
   cd aihand-care
   npm install
   npm run build
   ```
5. **키오스크 자동 실행 등록** (한 번만): 전원을 켜면 앱이 전체 화면으로 뜨게 합니다.
   ```
   ./scripts/install-kiosk.sh
   ```
   자동 실행을 끄려면 `./scripts/install-kiosk.sh --remove`
6. **보호자 앱 전송 값** (11/23 실제 전송부터): `npm run build` 전에 앱 폴더에 `.env.local`을 만들어 아래 세 이름에 값을 넣습니다. 하나라도 비어 있으면 보호자 앱 보내기는 Mock(보낸 것처럼만)입니다. 값은 저장소·팀 채팅·PR에 적지 않습니다. `VITE_STATION_KEY`(스테이션 비밀값)는 **라즈베리파이에서 직접 만들어** 넣고, 만드는 방법은 보호자 앱 설계 문서(`docs/guardian-app.md` 4번 "스테이션 비밀값", PR #118)와 `supabase/schema.sql` 맨 위 주석을 따릅니다.
   ```
   VITE_SUPABASE_URL=
   VITE_SUPABASE_ANON_KEY=
   VITE_STATION_KEY=
   ```
   `.env.local`은 `.gitignore`(`.env.*`)에 걸려 올라가지 않습니다. 값을 바꾼 뒤에는 다시 빌드합니다.

#### 키오스크 (전원 ON → 앱 전체 화면)

전원을 켜면 `scripts/kiosk.sh`가 앱 서버(`npm run preview`)를 켜고, Chromium을 **키오스크 모드**(주소창·탭 없는 전체 화면)로 `http://localhost:4173/aihand-care/`에 엽니다. 인터넷이 없어도 됩니다. 손 인식 모델·WASM은 빌드 결과에 들어 있고, `localhost` 주소에서는 https가 아니어도 웹캠과 Web Serial을 쓸 수 있습니다.

- **활동 기록 유지**: 키오스크 전용 Chromium 프로필(`~/.config/aihand-kiosk`)을 써서 활동 기록·카메라 허용·AIHand 포트 허용이 남습니다. 시크릿 모드는 쓰지 않습니다 (끄면 기록이 지워짐). 주소(포트 4173)를 바꾸면 이전 기록이 안 보이니 바꾸지 않습니다.
- **처음 한 번**: 웹캠을 켤 때 카메라 허용 창이 뜨면 "허용"을 누릅니다. 다음부터는 묻지 않습니다.
- **AIHand는 처음 한 번만 "AIHand 연결"**: 상태 표시줄의 "AIHand 연결" → 포트 고르기 창에서 micro:bit를 고릅니다. 다음부터는 **켤 때와 micro:bit USB를 다시 꽂을 때 저절로 연결**됩니다 (허락이 키오스크 프로필에 남음, #123). 웹캠은 켤 때마다 "웹캠 켜기"를 누릅니다.
- **전원을 그냥 뽑아도 됩니다**: 다음에 켤 때 "제대로 종료되지 않았습니다" 창이 뜨지 않게 해 두었습니다.
- **키오스크 닫기**: 키보드를 연결하고 `Alt+F4`. 또는 다른 PC에서 ssh로 접속해 `pkill -f aihand-kiosk`
- **다시 열기**: 메뉴 → 기타 → **손잇다 시연**, 또는 다시 부팅. ssh에서는 `nohup setsid ~/aihand-care/scripts/kiosk.sh &`
- **안 뜰 때**: 기록 파일 `~/.cache/aihand-kiosk.log`를 봅니다. `dist/ 가 없습니다`가 보이면 아래 "코드 업데이트"를 합니다.

#### 켜는 순서 (AIHand 전원 먼저)

**AIHand 어댑터 전원을 먼저 켜고, 그다음 라즈베리파이(또는 micro:bit USB)**를 켭니다.

micro:bit는 라즈베리파이 USB 전원으로 켜지는데, AIHand 어댑터가 꺼져 있어도 USB 쪽 전원이 확장보드·WonderCam에 조금 흘러 들어가는 것으로 보입니다 (추정). 이 상태에서 어댑터를 켜면 **WonderCam이 켜지다 멈춰 작은 화면에 로딩 동그라미가 계속 돌고**, 숫자 기억에서 카메라가 숫자 모드로 바뀌지 못합니다. 앱은 멈추지 않고 "WonderCam 모드를 바꾸지 못했어요 … Mock"으로 바꿔 화면 버튼으로 진행합니다 (2026-11-18 확인, `docs/hardware-check.md` 부록 12).

**로딩 동그라미가 멈추지 않을 때** (명령을 다시 보내거나 **micro:bit USB만 다시 꽂아서는 풀리지 않습니다**):

1. **micro:bit USB를 뽑고, AIHand 어댑터도 끕니다.** 둘 다 끊긴 채 10초 기다립니다
2. **AIHand 어댑터만** 켭니다
3. **WonderCam 화면이 완전히 뜰 때까지** 기다립니다 (로딩 동그라미가 끝나고 카메라 영상이 보임)
4. micro:bit USB를 라즈베리파이에 꽂습니다 → 앱이 저절로 다시 연결
5. 홈의 **숫자 기억** 카드(하나만 해 보기)에서 숫자 카드가 읽히는지 봅니다

시연 전에는 이 순서로 한 번 확인해 둡니다. 시연 중에는 AIHand 어댑터만 따로 껐다 켜지 않습니다.

#### 시계 맞추기

활동 기록의 날짜·시각은 라즈베리파이 시계를 따릅니다. 라즈베리파이 5는 **RTC 배터리가 없으면** 전원을 뽑았다 켤 때 시계가 "마지막으로 꺼진 시각"에서 다시 시작하고, 인터넷에 연결되어야 맞춰집니다. (2026-11-13: 1시간 꺼 두었다 켜니 1시간 늦은 채로 시작, 인터넷 연결 뒤 맞춰짐)

- **RTC 배터리를 달면** 인터넷 없이도 시간이 유지됩니다. 공식 충전식 배터리(Raspberry Pi RTC Battery)를 보드의 `BAT` 단자에 꽂고, 충전을 켭니다 (충전식 배터리일 때만):
  ```
  echo "dtparam=rtc_bbat_vchg=3000000" | sudo tee -a /boot/firmware/config.txt
  sudo reboot
  ```
- **배터리가 없으면** (지금 스테이션) 시연장에서 휴대폰 핫스팟을 **켜 둔 채로** 시연합니다. 시간이 맞춰지고, 보호자 앱 요약도 바로 보낼 수 있습니다. 핫스팟은 미리 한 번 등록해 둡니다 (핫스팟을 켠 상태에서):
  ```
  sudo nmcli dev wifi connect "핫스팟이름" password "비밀번호"
  ```
  다음부터는 핫스팟을 켜면 자동으로 연결되고 1분 안에 시간이 맞춰집니다. (중간에 핫스팟이 꺼져도 맞춰진 시간은 유지되고 앱도 그대로 동작합니다)
  아이폰은 설정 → 개인용 핫스팟 화면을 **연 채로** 두어야 라즈베리파이에 보입니다 ("다른 사람의 연결 허용", 아이폰 12 이후는 "호환성 최대화"도 켜기). 안 보이면 `sudo nmcli dev wifi rescan` 뒤 `nmcli dev wifi list`로 이름을 확인합니다.
- **확인**: `timedatectl`에서 `System clock synchronized: yes`이고 `Time zone: Asia/Seoul`이면 됩니다. 키오스크 기록 파일(`~/.cache/aihand-kiosk.log`)에도 켤 때마다 시계 상태가 남습니다 (`시계: 맞춰지지 않음`이면 기록 날짜가 틀릴 수 있음).

#### 코드 업데이트 (인터넷 될 때)

```
cd ~/aihand-care
./scripts/update-station.sh
```

`main`의 최신 코드를 받아 다시 빌드합니다. 끝나면 키오스크를 다시 열거나 다시 부팅합니다.

인터넷이 되는 다른 PC에서는 배포 주소 <https://namong118.github.io/aihand-care/>로도 볼 수 있습니다 (개발·공유용).

## 6. 하드웨어 구성

| 부품 | 역할 |
|---|---|
| AIHand (Hiwonder) | 서보 6개: 손가락 5개(1~5번) + 손목(6번) |
| micro:bit V2 | 웹과 USB 시리얼로 통신, 확장보드로 서보 명령 전달 |
| Start:bit 확장보드 | 서보 구동, WonderCam 연결 |
| WonderCam | 카드 인식 (태그, 숫자 등 카메라 내장 인식) |
| 라즈베리파이 5 | 시연 스테이션 본체. Chromium으로 웹 앱 실행, AIHand(micro:bit)와 USB 연결 |
| 로지텍 C270 웹캠 | 손 인식 (MediaPipe Hand Landmarker, 기본 640×480, 손 1개) |
| Touch Display 2 (7인치) | 앱 화면·터치 입력. 라즈베리파이를 디스플레이 뒷면에 붙인다 |
| Active Cooler | 라즈베리파이 냉각 (쿨러 없이 85°C까지 올라감) |
| USB 스피커폰 (자브라 스피크 510) | 음성 안내 |

- 확장보드에는 어댑터 전원이 필요합니다. 전원을 끈 상태에서 micro:bit를 꽂고 켭니다.
- 서보 안전 범위: 손가락 50~130°, 손목 80~100° (펌웨어에 상수로 고정)
- 실물에서 확인한 내용과 날짜는 [docs/hardware-check.md](docs/hardware-check.md)에 기록합니다.

### 시연 배치도

![aihand-care 미션맵 · 시연 배치도: 로봇손을 세워 두고, 받침대 앞 웹캠과 WonderCam이 로봇 앞 같은 자리를 본다. 어르신은 그 한곳에 손이나 카드를 보여 준다](docs/images/mission-map.png)

- 웹캠(손모양)과 WonderCam(숫자·색깔 카드)이 **로봇 앞 같은 자리**를 본다. 어르신은 그 한곳에 손이나 카드를 보여 준다.
- 시연 코스 순서: 손운동(STEP 4) → 가위바위보(STEP 2) → 숫자 기억(STEP 1) → 색깔손(STEP 3). 자세한 결정은 [docs/decisions.md](docs/decisions.md)
- 미션맵 매트 크기는 재료가 정해지면 적는다.

### 펌웨어 올리기

1. <https://makecode.microbit.org> 에서 **새 프로젝트**를 만듭니다. 확장은 추가하지 않습니다.
2. JavaScript 탭에 [firmware/main.ts](firmware/main.ts) 전체를 붙여 넣고 다운로드합니다.
3. micro:bit LED에 버전(F4)이 지나간 뒤 ✓가 나오면 준비 완료입니다. ✖가 나오면 WonderCam을 찾지 못한 것이고, 로봇 동작은 그대로 됩니다.
4. 웹에서 연결하기 전에 **MakeCode 탭을 닫습니다.** 시리얼 포트는 한 프로그램만 쓸 수 있습니다.

자세한 확인 절차는 [firmware/README.md](firmware/README.md)를 봐 주세요.

## 7. 통신 프로토콜 요약

웹과 micro:bit는 USB 시리얼(115200)로 한 줄에 명령 하나씩 주고받습니다.

| 웹 → 로봇 | 동작 | 로봇 → 웹 |
|---|---|---|
| `PING` | 연결 확인 | `PONG` |
| `POSE,<이름>` | 손모양 7종 (ROCK, PAPER, V, INDEX, THREE, FOUR, THUMB) | `DONE,POSE` |
| `HELLO` | 인사 (손목 흔들기) | `DONE,HELLO` |
| `REACT,OK` / `REACT,RETRY` | 칭찬 / 다시 해 볼까요 반응 | `DONE,REACT` |
| `REST` | 쉬는 자세 | `DONE,REST` |
| `SPEED,SLOW` / `SPEED,NORMAL` | 동작 속도 | `DONE,SPEED` |
| `CAM,TAG` / `CAM,NUM` | WonderCam 태그(색 카드) / 숫자 인식 모드 | `DONE,CAM` |
| (명령 없이) | 카드가 바뀌면 태그 번호·숫자, 치우면 NONE | `TAG,<번호>` / `NUM,<1~5>` / `…,NONE` |

잘못된 명령에는 `ERR,UNKNOWN_CMD`, `ERR,UNKNOWN_POSE`, `ERR,BAD_ARG`로 답합니다.
프로토콜을 바꿀 때는 `src/core/robot/protocol.js`, `firmware/`, `docs/protocol.md`를 **같은 PR에서 함께** 고칩니다. 전체 규약은 [docs/protocol.md](docs/protocol.md)에 있습니다.

## 8. 팀 역할

| 담당 | 맡은 부분 | GitHub |
|---|---|---|
| A | 공통 모듈(손 인식·로봇·카드), 통신 프로토콜, 펌웨어, 대시보드, 공통 UI, STEP 1 | [namong118](https://github.com/namong118) |
| B | STEP 4 손운동 코칭 | [jen282](https://github.com/jen282) |
| C | STEP 3 색깔손 | [gksdnd0519-commits](https://github.com/gksdnd0519-commits) |
| D | STEP 2 사고력 가위바위보 | [Juyeon-Kim-pjt](https://github.com/Juyeon-Kim-pjt) |

### 협업 규칙

1. `main`에서 새 브랜치를 만듭니다. 예: `git checkout -b step2/판정로직`
2. 작게 고치고 커밋합니다. 예: `git commit -m "[step2] 판정 함수 추가"`
3. GitHub에 올리고 PR을 만듭니다. 리뷰 후 합칩니다.
4. `main`에 직접 push 하지 않습니다.
5. 자기 폴더 밖 파일을 고쳐야 하면 담당 A에게 먼저 확인받습니다.

자세한 규칙은 [CLAUDE.md](CLAUDE.md)와 각 프로그램 폴더의 `CLAUDE.md`를 봐 주세요.

## 9. 개발 일정

| 기간 | 단계 | 주요 작업 | 점검 |
|---|---|---|---|
| 11/6 – 11/12 | 검증·뼈대 | 하드웨어 검증, 프로토콜 v1, Mock 앱 뼈대, 로봇 시리얼 연결 | 11/12 웹에서 손가락 구동, 태그 ID 수신 |
| 11/13 – 11/19 | 첫 연결 | 웹캠 손 인식, 프로그램 하나 실물로 끝까지 | 11/19 한 프로그램 실물 완주 |
| 11/20 – 11/26 | 프로그램 완성 | 네 프로그램 실물 연결, 카드 입력 | 11/26 미달 프로그램은 Mock 범위로 결정 |
| 11/27 – 12/3 | 안정화 | 정확도 측정, 어르신용 화면 다듬기 | 12/3 코드 동결 |
| 12/4 – 12/7 | 제출 | 시연 영상, 결과보고서, 발표자료 | 12/7 제출 |
