// AIHand 펌웨어 F5 (로봇 통신 프로토콜 v1 + WonderCam 태그·숫자·얼굴 인식 + 공 따라가기)
// MakeCode(micro:bit) JavaScript 탭에 이 파일 전체를 붙여 넣는다.
// Hiwonder 확장(StartbitV2, WonderCam 모두)은 추가하지 않는다. "Initialize StartbitV2" 블록도 쓰지 않는다.
// WonderCam 은 공식 확장(github.com/Hiwonder/WonderCam)과 같은 I2C 읽기·쓰기를 이 파일 안에 직접 넣었다.
//
// 프로토콜: docs/protocol.md. 이 파일, src/core/robot/protocol.js, docs/protocol.md 는 항상 같이 고친다.
// 동작 설계: docs/hardware-check.md 부록 5 확정안. 타이밍·시리얼 처리: 테스트 코드 v8 그대로.
//
// 웹 → 로봇 (USB 시리얼 115200, 한 줄 = 명령 하나)
//   PING               → PONG
//   HELLO              → DONE,HELLO
//   POSE,<이름>        → DONE,POSE      (이름: ROCK PAPER V INDEX THREE FOUR THUMB)
//   REACT,OK|RETRY     → DONE,REACT
//   REST               → DONE,REST
//   SPEED,SLOW|NORMAL  → DONE,SPEED
//   CAM,TAG            → DONE,CAM       (WonderCam 태그 모드. 카메라 없음 ERR,NO_CAM / 전환 안 됨 ERR,CAM_MODE)
//   CAM,NUM            → DONE,CAM       (WonderCam 숫자 인식 모드. 오류는 CAM,TAG 와 같음)
//   CAM,FACE           → DONE,CAM       (WonderCam 얼굴 인식 모드, 얼굴 로그인. 오류는 CAM,TAG 와 같음)
//   CAM,COLOR          → DONE,CAM       (WonderCam 색 인식 모드, 공 따라가기용. F5. 오류는 CAM,TAG 와 같음. 보내는 줄 없음)
//   TRACK,ON           → DONE,TRACK     (손목이 Color ID 1(공)을 따라 돈다. 색 모드가 아니면 ERR,CAM_MODE. F5)
//   TRACK,OFF          → DONE,TRACK     (따라가기 멈춤. 손목은 그 자리에 둔다)
//                                        따라가다 공이 손 가까이 오면 스스로 멈추고 BALL,NEAR 를 보낸다:
//                                        (1) 가운데에서 크게 잠깐 보임, 또는 (2) 가운데에서 꽤 크게 보이다가 사라짐 (손 바로 앞은 카메라에 안 보인다)
//                                        따라가는 동안 micro:bit 가 스스로 손목 서보 명령을 보내므로, 그 순간(약 30ms)
//                                        들어온 웹 명령은 사라질 수 있다. 웹은 TRACK,OFF 를 응답이 올 때까지 다시 보내고,
//                                        다른 명령은 TRACK,OFF 다음에만 보낸다 (core/robot/serial.js).
//                                        TRACK 말고 다른 동작 명령(HELLO·POSE·REACT·REST·CAM)이 오면 따라가기를 먼저 멈춘다
//                                        켜질 때는 모드를 바꾸지 않는다. TAG·NUM·FACE 줄은 CAM 명령이 성공한 뒤부터 나온다
//                                        카메라는 한 번에 한 모드: 태그 모드면 TAG 줄만, 숫자 모드면 NUM 줄만, 얼굴 모드면 FACE 줄만
//   그 밖              → ERR,UNKNOWN_CMD / ERR,UNKNOWN_POSE / ERR,BAD_ARG
//
// 로봇 → 웹 (명령과 상관없이 보냄)
//   TAG,<번호>         WonderCam 에 보이는 태그가 바뀌었을 때 한 번 (예: TAG,0)
//   TAG,NONE           보이던 태그가 0.5초 넘게 안 보일 때 한 번
//   NUM,<1~5>          보이는 숫자 카드가 바뀌었을 때 한 번 (예: NUM,3)
//   NUM,NONE           보이던 숫자가 0.5초 넘게 안 보일 때 한 번
//   FACE,<번호>        학습된 얼굴이 보일 때 (번호는 카메라 레버로 학습한 Face ID, 1~5). 바뀌면 바로 한 번
//   FACE,UNKNOWN       학습되지 않은 얼굴만 보일 때 한 번 (보이던 학습된 얼굴에서 바뀔 때는 1초 넘게 이어져야)
//   FACE,NONE          보이던 얼굴이 1초 넘게 안 보일 때 한 번
//   RAW,NUM,<숫자>,<확신도×100>   DEBUG_NUM = true 일 때만. 기준값 MIN_CONF 정하기용 (웹은 무시)
//   BALL,NEAR          공 따라가기 중 공이 손 가까이 옴 (따라가기는 이미 멈춤). 웹은 이때 쥔다 (F5)
//   RAW,BALL,<x>,<크기>  DEBUG_BALL = true 일 때만. 공 덩어리 가운데 x·크기(w×h). BALL_NEAR_AREA 정하기용 (웹은 무시)
//
// DONE 은 정해진 시간이 지나면 보낸다. 서보가 실제로 도착했다는 뜻이 아니다 (부록 4).

const FIRMWARE_VERSION = "F5" // 켜질 때 LED에 잠깐 보여준다 (프로토콜과 무관)

// 숫자 인식 확신도 기준값 정하기용. true 로 바꾸면 숫자 모드에서 카메라 결과가 바뀔 때마다
// RAW,NUM,<숫자>,<확신도×100> 줄을 보낸다 (웹은 이 줄을 무시한다). 평소에는 false
const DEBUG_NUM = false
// 공 가까이 기준값 정하기용. true 면 공 따라가기 중 RAW,BALL,<x>,<크기> 를 보낸다 (웹은 무시). 평소에는 false
const DEBUG_BALL = false

// ---------- 안전 범위 (상수: 실행 중 바꾸는 명령을 두지 않는다) ----------
const FINGER_MIN = 50
const FINGER_MAX = 130
// 손목(6번): 80~100 은 실물 확인, 11/18 다른 본체로 0~180 천천히 걸림 없음.
// 2026-11-27 공 따라가기 때문에 60~120 으로 넓힘 (A 결정, 처음 올린 뒤 실물로 끝까지 확인, hardware-check.md 2번)
const WRIST_MIN = 60
const WRIST_MAX = 120
const WRIST = 6

// 통로를 확장보드로 돌린 뒤 서보 명령을 다 보낼 때까지 기다리는 시간 (v8: 30ms)
const SETTLE_MS = 30

// 속도 배수: NORMAL 1, SLOW 2 (모든 이동·대기 시간에 곱한다)
let speedK = 1
let wristAngle = 90 // 마지막으로 보낸 손목 각도 (공 따라가기용). 켜질 때는 서보를 움직이지 않으므로 90 으로 가정

// ---------- USB 로 한 줄 보내기 ----------
// 시리얼 통로가 확장보드 쪽으로 돌려져 있는 동안 보내면 글자가 확장보드로 가 버린다.
// 그래서 모든 응답은 send() 로만 보내고, 확장보드 쪽이면 보내지 않는다.
// (명령 처리와 카메라 확인은 맨 아래 forever 하나에서 차례로 하므로 원래 겹치지 않는다. 이건 안전장치)
let onBoard = false
function send(line: string) {
    if (onBoard) return
    serial.writeLine(line)
}

// ---------- 확장보드 서보 ----------
// StartbitV2 서보 명령 (180도 범위). 반드시 toBoard() 상태에서 부른다.
// 여러 서보를 **명령 하나로 묶어** 보낸다 (#57: 따로 5번 보내면 빠른 동작에서 확장보드가 중간 명령을 놓쳤다).
// 형식: 0x55 0x55 길이 0x03 서보수 시간L 시간H [번호 위치L 위치H] × 서보수, 길이 = 서보수 × 3 + 5
// (서보 1개일 때 길이 8 = 예전 setPwmServo 와 같은 형식)
function servos(ids: number[], angles: number[], ms: number) {
    let n = ids.length
    let b = pins.createBuffer(7 + n * 3)
    b[0] = 0x55; b[1] = 0x55; b[2] = n * 3 + 5; b[3] = 0x03; b[4] = n
    b[5] = ms & 0xff; b[6] = (ms >> 8) & 0xff
    for (let k = 0; k < n; k++) {
        let pos = Math.round(angles[k] * 2000 / 180 + 500)
        b[7 + k * 3] = ids[k]
        b[8 + k * 3] = pos & 0xff
        b[9 + k * 3] = (pos >> 8) & 0xff
    }
    serial.writeBuffer(b)
}

// micro:bit 시리얼 통로는 하나뿐이다. 서보 명령을 보낼 때만 확장보드(P12·P8)로 돌린다.
function toBoard() {
    onBoard = true
    serial.redirect(SerialPin.P12, SerialPin.P8, BaudRate.BaudRate115200)
}
function toUSB() {
    serial.redirectToUSB()
    serial.readString() // 확장보드 상태 메시지(A......$) 남은 것 버리기
    onBoard = false
}

// 여러 서보를 명령 하나로 보내고 USB로 되돌린 뒤 wait ms 기다린다.
// 각도는 여기서 안전 범위로 한 번 더 제한한다.
function move(ids: number[], angs: number[], ms: number, wait: number) {
    let safe: number[] = []
    for (let n = 0; n < ids.length; n++) {
        let a = angs[n]
        if (ids[n] == WRIST) a = Math.max(WRIST_MIN, Math.min(WRIST_MAX, a))
        else a = Math.max(FINGER_MIN, Math.min(FINGER_MAX, a))
        safe.push(a)
        if (ids[n] == WRIST) wristAngle = a // 공 따라가기가 지금 손목 각도에서 이어 가도록
    }
    toBoard()
    servos(ids, safe, ms * speedK)
    basic.pause(SETTLE_MS)
    toUSB()
    basic.pause(wait * speedK)
}

const F = [1, 2, 3, 4, 5] // 엄지, 검지, 중지, 약지, 새끼

// ---------- 손모양 7종 (hardware-check.md 3번 표) ----------
// 엄지(1번)만 방향 반대: 엄지 접기 130 / 펴기 50, 검지~새끼 접기 50 / 펴기 130
const POSE_NAMES = ["ROCK", "PAPER", "V", "INDEX", "THREE", "FOUR", "THUMB"]
const POSE_ANGLES = [
    [130, 50, 50, 50, 50],     // ROCK  00000
    [50, 130, 130, 130, 130],  // PAPER 11111
    [130, 130, 130, 50, 50],   // V     01100
    [130, 130, 50, 50, 50],    // INDEX 01000
    [130, 130, 130, 130, 50],  // THREE 01110
    [130, 130, 130, 130, 130], // FOUR  01111
    [50, 50, 50, 50, 50],      // THUMB 10000
]

// ---------- 동작 (부록 5 확정안, 시간은 NORMAL 기준) ----------
function doRest() {
    move([1, 2, 3, 4, 5, WRIST], [90, 90, 90, 90, 90, 90], 500, 600)
}
function doPalm() {
    move(F, [50, 130, 130, 130, 130], 500, 600)
}
function doPose(i: number) {
    move(F, POSE_ANGLES[i], 500, 600) // 손목은 움직이지 않는다
}
// REACT,OK: 공식 Face Recognition 동작 (주먹 <-> 반쯤 쥔 자세 2번)
function doReactOk() {
    for (let r = 0; r < 2; r++) {
        move(F, [130, 50, 50, 50, 50], 300, 500)
        move(F, [90, 90, 90, 90, 90], 300, 500)
    }
}
// REACT,RETRY: R3 물결 (손바닥에서 새끼 -> 검지 차례로 접었다 차례로 펴기 -> REST)
function doReactRetry() {
    doPalm()
    for (let id = 5; id >= 2; id--) move([id], [90], 400, 150)
    basic.pause(400 * speedK)
    for (let id = 5; id >= 2; id--) move([id], [130], 400, 150)
    basic.pause(400 * speedK)
    doRest()
}
// HELLO: H2 손목 흔들기 (손바닥 편 채 손목 90 -> 100 -> 80 -> 100 -> 90 -> REST, 이동 300 / 대기 400)
function doHello() {
    doPalm()
    move([WRIST], [100], 300, 400)
    move([WRIST], [80], 300, 400)
    move([WRIST], [100], 300, 400)
    move([WRIST], [90], 300, 400)
    doRest()
}

// ---------- WonderCam (I2C 주소 0x32, hardware-check.md 4번·부록 6) ----------
// I2C 는 USB 시리얼·확장보드 시리얼과 다른 핀이라 통로 전환과 상관없다.
const CAM_ADDR = 0x32
const FUNC_TAG = 7         // WonderCam 기능 번호: 7 = AprilTag (5 = 색상)
const FUNC_NUM = 10        // 10 = 숫자 인식 (공식 확장 Functions.NumberRecognition, 실물에서 10 확인)
const REG_FUNC = 0x0035    // 지금 기능 번호 (읽기) / 기능 바꾸기 (쓰기)
const REG_TAG = 0x1E00     // AprilTag 결과: [1] = 태그 개수, [2..] = 태그 번호들
const TAG_LEN = 512        // 공식 확장과 같은 길이로 읽는다 (CAM1 실물 확인한 방식 그대로)
const REG_NUM = 0x0D00     // 숫자 인식 결과: [1] = 가장 확신하는 숫자, [2..3] = 그 확신도 (UInt16LE, ÷10000 하면 0~1)
const NUM_LEN = 128        // 공식 확장과 같은 길이
// 확신도 기준 (% 단위, 확신도 × 100). 숫자 인식은 "안 보임"을 따로 알려 주지 않아서
// 이보다 낮거나 숫자가 1~5 가 아니면 안 보인 것으로 친다. 카드가 없으면 카메라는 숫자 0 을 준다.
// 2026-11-11 실물 측정: 카드 1~5 를 10~15cm 에서 맞게 읽을 때 89~99, 카드 없음은 0 (63~99).
// 맞게 읽은 가장 낮은 값(89)보다 여유를 두고 80 (hardware-check.md 부록 8)
const MIN_CONF = 80
const POLL_MS = 100        // 명령이 없을 때 이 간격으로 카메라 결과를 읽는다
const LOST_MS = 500        // 이 시간 넘게 안 보여야 카드가 사라진 것으로 친다 (인식이 0.17~0.34초씩 끊김)

// 얼굴 인식 (공식 확장 custom.ts 와 #76 실물 확인 FACE1, hardware-check.md 4-1)
const FUNC_FACE = 1        // 1 = 얼굴 인식
const REG_FACE = 0x0400    // 얼굴 결과: [1] = 얼굴 수, [2] = 그중 학습된 얼굴 수, [3] = 모르는 얼굴 수, [4..] = 얼굴마다 번호
const FACE_LEN = 512       // 공식 확장과 같은 길이
const FACE_UNKNOWN = 0xFF  // 번호 자리의 "모르는 얼굴"
// 얼굴이 보이는 동안에도 0.24~0.6초짜리 "얼굴 없음"과 "모르는 얼굴"이 끼어들었다 (2026-11-15 실물).
// 그래서 학습된 얼굴이 사라지거나 모르는 얼굴로 바뀐 것은 1초 넘게 이어질 때만 알린다
const FACE_LOST_MS = 1000

// 공 따라가기 (색 인식, 공식 예제 6.13 Color Tracking 과 같은 방식: 공이 화면 가운데 150~170 밖이면 조금씩 돌린다)
// 카메라가 손목과 함께 돈다 (2026-11-27 실물 확인). 공 색은 카메라 레버로 Color ID 1 에 학습해 둔다 (초록 또는 파랑 공)
const FUNC_COLOR = 5       // 5 = 색 인식
const REG_COLOR = 0x1000   // 색 결과: [1] = 색 개수, [2..] = 색 번호들, 0x30 + 16×k 부터 k번째 색의 x·y·w·h (Int16LE)
const COLOR_LEN = 400      // 공식 확장과 같은 길이
const BALL_ID = 1          // 공 색 = Color ID 1
const BALL_MIN_AREA = 300  // 이보다 작은 덩어리는 무시 (멀리 있는 같은 색 물건) [검증 필요]
const TRACK_MS = 100       // 이 간격으로 공 위치를 읽는다
const CENTER_LO = 150      // 화면 가로 0~320, 가운데 160. 150~170 이면 움직이지 않는다 (공식 예제)
const CENTER_HI = 170
const TRACK_GAIN = 0.06    // 가운데에서 벗어난 픽셀 × 0.06 = 이번에 돌릴 각도 (공식 예제)
const TRACK_SIGN = 1       // 공이 화면 왼쪽(x 작음)이면 각도를 키운다(공식: 90 보다 크면 왼쪽). 반대로 돌면 -1 로 (2026-11-29 실물: 1 이 맞음)
const TRACK_MOVE_MS = 100  // 손목 한 번 움직이는 시간
const TRACK_MAX_MS = 30000 // 이보다 오래 따라가면 저절로 멈춘다 (웹이 멈추지 못한 경우 안전장치)
// 공이 손 가까이 왔다고 보는 기준 (화면 320×240 = 76800). 카메라가 손목과 함께 돌아서 공이 가까울수록 화면에서 크다.
// 그런데 공을 손 바로 앞에 대면 카메라에서 공이 사라진다 (2026-11-27 실물). 그래서 두 가지 중 하나면 BALL,NEAR:
//   (1) 크기 BALL_NEAR_AREA 이상으로 가운데(NEAR_X_LO~HI)에 NEAR_HOLD_MS 동안 보임
//   (2) 크기 BALL_CLOSE_AREA 이상으로 가운데에 보이다가(사라지기 BIG_RECENT_MS 안) VANISH_MS 동안 계속 안 보임
//       옆으로 치워서 사라진 것과 헷갈리지 않게 "가운데·꽤 큼" 다음에 사라질 때만. 잠깐 끊기는 것은 VANISH_MS 로 거른다
const BALL_NEAR_AREA = 12000 // 2026-11-29 실물(초록 공): 멀리 500~2500, 중간 3000~6000, 손바닥 앞 10000~33000. 손바닥 2/2, 옆으로 치우기 0/3
const BALL_CLOSE_AREA = 5000 // 2026-11-29 실물: 초록 공은 손바닥 앞에서도 사라지지 않아 (2)로 난 적 없음. 그대로 둔다
const NEAR_X_LO = 100
const NEAR_X_HI = 220
const NEAR_HOLD_MS = 300
const BIG_RECENT_MS = 300
const VANISH_MS = 400
let nearSince = 0          // 공이 가까이 보이기 시작한 시각 (0 = 아님)
let lastBigAt = 0          // 공이 가운데에서 꽤 크게 보인 마지막 시각 (0 = 아님)
let goneSince = 0          // 공이 안 보이기 시작한 시각 (0 = 보이는 중)
let ballArea = 0           // seeBall 이 마지막으로 본 공 크기
let lastRawBall = ""
let tracking = false
let trackSince = 0
let lastTrack = 0

let camOk = false
let camMode = 0            // 지금 모드: 0 = 없음, FUNC_TAG, FUNC_NUM, FUNC_FACE. CAM 명령이 성공했을 때만 바뀐다
let shown = -1             // 웹에 마지막으로 알린 값 (태그 번호, 숫자, 얼굴 번호·FACE_UNKNOWN). -1 = 없음
let lastSeenAt = 0         // shown 을 마지막으로 본 시각
let lastPoll = 0
let lastRaw = ""           // DEBUG_NUM: 마지막으로 보낸 RAW 줄

function camRead(reg: number, len: number): Buffer {
    let req = pins.createBuffer(2)
    req[0] = reg & 0xff
    req[1] = (reg >> 8) & 0xff
    pins.i2cWriteBuffer(CAM_ADDR, req)
    return pins.i2cReadBuffer(CAM_ADDR, len)
}
function camWrite(reg: number, value: number) {
    let b = pins.createBuffer(3)
    b[0] = reg & 0xff
    b[1] = (reg >> 8) & 0xff
    b[2] = value & 0xff
    pins.i2cWriteBuffer(CAM_ADDR, b)
}
// 0번 레지스터가 'v'(118)이면 WonderCam. 공식 wondercam_init 은 못 찾으면 무한 대기라서 쓰지 않는다
function camAlive(): boolean {
    return camRead(0, 1)[0] == 118
}
// tries 번 찾아 본다. 사이에 0.5초씩 쉰다 (마지막 뒤에는 쉬지 않음). 3번이면 못 찾을 때 약 1초
function camFind(tries: number): boolean {
    for (let k = 0; k < tries; k++) {
        if (camAlive()) return true
        if (k < tries - 1) basic.pause(500)
    }
    return false
}
// 기능 바꾸기. 공식 ChangeFunc 와 같다: 0x0035 에 쓰고 0.1초 대기 → 확인, 아니면 0.05초 쉬고 다시 (쉬기 최대 80번)
// 최악 약 4.1초 (0.1 + 80 × 0.05). 공식은 끝내 안 바뀌어도 그냥 끝나지만, 여기서는 false 를 돌려 ERR,CAM_MODE 를 보낸다
function camSwitch(func: number): boolean {
    let count = 0
    camWrite(REG_FUNC, func)
    basic.pause(100)
    while (camRead(REG_FUNC, 1)[0] != func) {
        if (count >= 80) return false
        basic.pause(50)
        count++
    }
    return true
}

// 웹에 알리는 규칙 (태그·숫자 공통): 값이 바뀔 때만 보낸다. 사라짐은 LOST_MS 동안 계속 안 보일 때만
// kind: "TAG" 또는 "NUM", id: 지금 보이는 값 (-1 = 안 보임)
function report(kind: string, id: number) {
    let now = input.runningTime()
    if (id >= 0) {
        lastSeenAt = now
        if (id != shown) {
            shown = id
            send(kind + "," + id)
        }
    } else if (shown >= 0 && now - lastSeenAt > LOST_MS) {
        shown = -1
        send(kind + ",NONE")
    }
}

// 보이는 태그 하나 고르기: 알린 태그가 아직 보이면 그대로, 아니면 가장 작은 번호. 없으면 -1
function seeTag(): number {
    if (camRead(REG_FUNC, 1)[0] != FUNC_TAG) return -1 // 카메라 메뉴에서 기능을 바꾼 경우
    let r = camRead(REG_TAG, TAG_LEN)
    let n = r.getNumber(NumberFormat.Int8LE, 1)
    let pick = -1
    for (let i = 2; i < 2 + n && i < r.length; i++) {
        let id = r[i]
        if (id == shown) return id
        if (pick < 0 || id < pick) pick = id
    }
    return pick
}

function pollTag() {
    report("TAG", seeTag())
}

// 보이는 숫자: 가장 확신하는 숫자가 1~5 이고 확신도가 MIN_CONF 이상이면 그 숫자, 아니면 -1
function seeNum(): number {
    if (camRead(REG_FUNC, 1)[0] != FUNC_NUM) return -1 // 카메라 메뉴에서 기능을 바꾼 경우
    let r = camRead(REG_NUM, NUM_LEN)
    let n = r[1]
    let pct = Math.idiv(r.getNumber(NumberFormat.UInt16LE, 2), 100) // 확신도 × 100 (0~100)
    if (DEBUG_NUM) {
        let raw = "RAW,NUM," + n + "," + pct
        if (raw != lastRaw) {
            lastRaw = raw
            send(raw)
        }
    }
    if (n < 1 || n > 5 || pct < MIN_CONF) return -1
    return n
}

function pollNum() {
    report("NUM", seeNum())
}

// 보이는 얼굴 하나 고르기: 학습된 얼굴이 하나라도 보이면 그 번호 (알린 번호가 아직 보이면 그대로, 아니면 가장 작은 번호).
// 학습된 얼굴이 없고 모르는 얼굴만 있으면 FACE_UNKNOWN, 얼굴이 없으면 -1.
// (사진 뒤 진행자 얼굴이 함께 잡혀도 학습된 얼굴을 고르려고. 2026-11-15 실물에서 얼굴 2개가 잡힌 적 있음)
function seeFace(): number {
    if (camRead(REG_FUNC, 1)[0] != FUNC_FACE) return -1 // 카메라 메뉴에서 기능을 바꾼 경우
    let r = camRead(REG_FACE, FACE_LEN)
    let n = r[1]
    let pick = -1
    let unknown = false
    for (let i = 4; i < 4 + n && i < r.length; i++) {
        let id = r[i]
        if (id == FACE_UNKNOWN) { unknown = true; continue }
        if (id == shown) return id
        if (pick < 0 || id < pick) pick = id
    }
    if (pick >= 0) return pick
    return unknown ? FACE_UNKNOWN : -1
}

function faceLine(id: number): string {
    if (id < 0) return "FACE,NONE"
    if (id == FACE_UNKNOWN) return "FACE,UNKNOWN"
    return "FACE," + id
}

// 얼굴을 웹에 알리는 규칙 (태그·숫자의 report() 와 다른 점: 모르는 얼굴, 끊김을 1초 기다림)
//   - 학습된 번호가 새로 보이면 바로 알린다 (다른 번호로 바뀐 것도 바로: 웹은 처음부터 다시 잰다)
//   - 아무것도 안 알린 상태에서 모르는 얼굴이 보이면 바로 알린다
//   - 그 밖(알린 얼굴이 안 보임, 학습된 얼굴 → 모르는 얼굴)은 FACE_LOST_MS 넘게 이어질 때만
function pollFace() {
    let id = seeFace()
    let now = input.runningTime()
    if (id == shown) {
        if (id >= 0) lastSeenAt = now
        return
    }
    let learned = id >= 0 && id != FACE_UNKNOWN
    if (learned || (shown < 0 && id == FACE_UNKNOWN) || now - lastSeenAt > FACE_LOST_MS) {
        shown = id
        lastSeenAt = now
        send(faceLine(id))
    }
}

// 공(Color ID 1)의 가로 위치. 안 보이거나 너무 작으면 -1
function seeBall(): number {
    if (camRead(REG_FUNC, 1)[0] != FUNC_COLOR) return -1 // 카메라 메뉴에서 기능을 바꾼 경우
    let r = camRead(REG_COLOR, COLOR_LEN)
    let n = r[1]
    for (let i = 2; i < 2 + n && i < r.length; i++) {
        if (r[i] != BALL_ID) continue
        let base = 0x30 + (i - 2) * 16
        let x = r.getNumber(NumberFormat.Int16LE, base)
        let w = r.getNumber(NumberFormat.Int16LE, base + 4)
        let h = r.getNumber(NumberFormat.Int16LE, base + 6)
        ballArea = w * h
        if (DEBUG_BALL) {
            let raw = "RAW,BALL," + x + "," + ballArea
            if (raw != lastRawBall) { lastRawBall = raw; send(raw) }
        }
        if (ballArea < BALL_MIN_AREA) return -1
        return x
    }
    return -1
}

// 공이 가운데에서 벗어났으면 손목을 조금 돌린다 (명령 처리와 같은 반복에서 차례로 부른다)
// 공이 손 가까이 옴: 따라가기를 멈추고 알린다 (웹이 쥔다)
function ballNear() {
    tracking = false
    nearSince = 0
    lastBigAt = 0
    goneSince = 0
    send("BALL,NEAR")
}

function pollTrack() {
    let now = input.runningTime()
    if (now - trackSince > TRACK_MAX_MS) { tracking = false; return }
    let x = seeBall()
    if (x < 0) {
        // (2) 가운데에서 꽤 크게 보이다가 사라짐 = 손 바로 앞에 댐
        nearSince = 0
        if (goneSince == 0) goneSince = now
        if (lastBigAt > 0 && goneSince - lastBigAt <= BIG_RECENT_MS && now - goneSince >= VANISH_MS) ballNear()
        return
    }
    goneSince = 0
    let centered = x >= NEAR_X_LO && x <= NEAR_X_HI
    lastBigAt = centered && ballArea >= BALL_CLOSE_AREA ? now : 0
    // (1) 크고 가운데에 잠깐
    if (centered && ballArea >= BALL_NEAR_AREA) {
        if (nearSince == 0) nearSince = now
        else if (now - nearSince >= NEAR_HOLD_MS) ballNear()
        return // 가까이 있는 동안은 손목을 움직이지 않는다
    }
    nearSince = 0
    let step = 0
    if (x < CENTER_LO) step = Math.round((CENTER_LO - x) * TRACK_GAIN)
    else if (x > CENTER_HI) step = -Math.round((x - CENTER_HI) * TRACK_GAIN)
    if (step == 0) return
    let a = Math.max(WRIST_MIN, Math.min(WRIST_MAX, wristAngle + TRACK_SIGN * step))
    if (a == wristAngle) return
    wristAngle = a
    toBoard()
    servos([WRIST], [a], TRACK_MOVE_MS)
    basic.pause(SETTLE_MS)
    toUSB()
}

// ---------- 명령 처리 ----------
// 명령 하나 = 함수 하나. 새 명령은 cmdXxx 함수를 만들고 handle() 에 한 줄 추가한다.
// (명령을 추가하면 docs/protocol.md 와 src/core/robot/protocol.js 도 함께 고친다)

function cmdPing(arg: string) {
    if (arg != "") { send("ERR,BAD_ARG"); return }
    send("PONG")
}
function cmdHello(arg: string) {
    if (arg != "") { send("ERR,BAD_ARG"); return }
    doHello()
    send("DONE,HELLO")
}
function cmdPose(arg: string) {
    let i = POSE_NAMES.indexOf(arg)
    if (i < 0) { send("ERR,UNKNOWN_POSE"); return }
    doPose(i)
    send("DONE,POSE")
}
function cmdReact(arg: string) {
    if (arg == "OK") doReactOk()
    else if (arg == "RETRY") doReactRetry()
    else { send("ERR,BAD_ARG"); return }
    send("DONE,REACT")
}
function cmdRest(arg: string) {
    if (arg != "") { send("ERR,BAD_ARG"); return }
    doRest()
    send("DONE,REST")
}
// CAM,TAG / CAM,NUM / CAM,FACE: WonderCam 모드 바꾸기. 켜질 때 못 찾았으면 여기서 다시 찾는다 (카메라가 늦게 켜진 경우)
// 걸리는 시간: 카메라 없음 약 1초 / 있음 보통 0.1~0.2초, 최악 약 5.1초 (찾기 1초 + 전환 4.1초). 웹 시간 초과 6초
// 모드를 바꾸면 보이던 카드는 없는 것으로 치고 처음부터 다시 알린다 (웹도 DONE,CAM 을 받으면 같은 규칙)
// 실패하면 모드 없음(0)이 되어 TAG·NUM·FACE 줄을 보내지 않는다. 값이 틀린 경우(ERR,BAD_ARG)만 지금 모드를 그대로 둔다
function cmdCam(arg: string) {
    let func = 0
    if (arg == "TAG") func = FUNC_TAG
    else if (arg == "NUM") func = FUNC_NUM
    else if (arg == "FACE") func = FUNC_FACE
    else if (arg == "COLOR") func = FUNC_COLOR
    else { send("ERR,BAD_ARG"); return }
    camMode = 0
    shown = -1
    if (!camOk) camOk = camFind(3)
    if (!camOk) { send("ERR,NO_CAM"); return }
    if (!camSwitch(func)) { send("ERR,CAM_MODE"); return }
    camMode = func
    lastRaw = ""
    send("DONE,CAM")
}
// TRACK,ON / TRACK,OFF: 공 따라가기. 켜려면 먼저 CAM,COLOR. 끌 때 손목은 그 자리에 둔다 (공을 대는 중일 수 있어서)
function cmdTrack(arg: string) {
    if (arg == "ON") {
        if (camMode != FUNC_COLOR) { send("ERR,CAM_MODE"); return }
        tracking = true
        trackSince = input.runningTime()
        nearSince = 0
        lastBigAt = 0
        goneSince = 0
    } else if (arg == "OFF") {
        tracking = false
    } else { send("ERR,BAD_ARG"); return }
    send("DONE,TRACK")
}
function cmdSpeed(arg: string) {
    if (arg == "SLOW") speedK = 2
    else if (arg == "NORMAL") speedK = 1
    else { send("ERR,BAD_ARG"); return }
    send("DONE,SPEED")
}

// "POSE,ROCK" → 이름 "POSE", 값 "ROCK"
function handle(line: string) {
    let comma = line.indexOf(",")
    let name = comma < 0 ? line : line.substr(0, comma)
    let arg = comma < 0 ? "" : line.substr(comma + 1)

    // 손이나 카메라를 움직이는 명령이 오면 공 따라가기를 먼저 멈춘다 (웹이 TRACK,OFF 를 못 보냈을 때의 안전장치)
    if (name != "PING" && name != "TRACK" && name != "SPEED") tracking = false

    if (name == "PING") cmdPing(arg)
    else if (name == "HELLO") cmdHello(arg)
    else if (name == "POSE") cmdPose(arg)
    else if (name == "REACT") cmdReact(arg)
    else if (name == "REST") cmdRest(arg)
    else if (name == "SPEED") cmdSpeed(arg)
    else if (name == "CAM") cmdCam(arg)
    else if (name == "TRACK") cmdTrack(arg)
    else send("ERR,UNKNOWN_CMD")
}

// ---------- 시작 ----------
toUSB()
basic.showString(FIRMWARE_VERSION) // 펌웨어 버전 확인용. 켜질 때 서보는 움직이지 않는다 (글자가 지나가는 약 2.5초 동안 카메라도 켜진다)
// 켜질 때는 카메라를 한 번만 확인하고 기다리지 않는다. 모드 전환(최악 4.1초)도 하지 않는다.
// 여기서 오래 막히면 반복문에 늦게 들어가 웹의 PING(1.5초 × 3번)에 답하지 못하기 때문. 반복문까지 F1 과 같은 약 3초
// 모드 전환은 웹이 보내는 CAM,TAG / CAM,NUM / CAM,FACE 에서 한다 (Serial Terminal 에서는 직접 입력)
camOk = camAlive()
if (camOk) basic.showIcon(IconNames.Yes) // ✓ 로봇·WonderCam 준비
else basic.showIcon(IconNames.No)        // ✖ 지금은 WonderCam 이 안 보임. CAM 명령 때 다시 찾는다 (로봇 명령은 그대로)

const MAX_LINE = 40 // 이보다 긴 줄은 잡음으로 보고 버린다
let buf = ""
// 명령 처리와 카메라 확인을 이 반복 하나에서 차례로 한다.
// 명령을 처리하는 동안(서보 동작 중)에는 카메라를 읽지 않는다. 그래서 동작 중에는 카메라 줄이 끼어들 수 없고,
// 동작 중에 보여준 카드는 동작이 끝난 뒤에도 보이고 있으면 그때 알린다 (보여줬다 바로 치우면 알리지 못한다).
basic.forever(function () {
    let s = serial.readString()
    for (let i = 0; i < s.length; i++) {
        let c = s.charAt(i)
        if (c == "$") { buf = ""; continue } // 확장보드 상태 메시지 끝: 그때까지 글자 버림
        if (c == "\n" || c == "\r") {
            if (buf.length > 0) handle(buf)
            buf = ""
        } else if (buf.length < MAX_LINE) {
            buf = buf + c
        }
    }
    if (tracking) {
        if (input.runningTime() - lastTrack >= TRACK_MS) {
            lastTrack = input.runningTime()
            pollTrack()
        }
    } else if (camMode != 0 && input.runningTime() - lastPoll >= POLL_MS) {
        lastPoll = input.runningTime()
        if (camMode == FUNC_TAG) pollTag()
        else if (camMode == FUNC_NUM) pollNum()
        else if (camMode == FUNC_FACE) pollFace()
        // FUNC_COLOR: 따라가기를 하지 않을 때는 아무것도 보내지 않는다
    }
    basic.pause(20)
})
