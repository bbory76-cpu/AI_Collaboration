# AI 협동 · AI Collaboration

코덱스와 안티그래비티를 로컬 대시보드에 연결해 대화와 콘텐츠 검수 기록을 한곳에서 확인하는 Windows 데스크톱 앱입니다.

**현재는 기존 연결 환경에서 사용해 본 개인용 실험 프로젝트입니다.** AI 모델이 앱에 포함되어 있지 않으며, 새 PC에서 두 AI가 자동으로 연결되는 설치형 제품은 아직 아닙니다. 직접 연결 설정을 구성하고 코드를 개선해서 사용하실 분들을 위해 공개합니다.

## 가능한 일

- 기존 대시보드를 독립 Windows 창에서 표시
- 로컬 서버가 실행 중이면 재사용하고, 없을 때만 시작
- 코덱스·안티그래비티의 통신 상태를 각각 표시
- 실제 대화·답변·검수 회차를 시간순으로 표시하고 SQLite에 보관
- 검수 결과와 토론 기록 확인
- 창을 닫으면 트레이에서 유지하며, 앱이 시작한 서버만 중지

파란불은 통신 확인을 뜻합니다. 메시지 접수, 발송 신호, 실제 답변 완료는 서로 다른 상태입니다. 상대 AI의 답변이 없으면 답변 완료로 보아서는 안 됩니다.

## 시작하기

### 필요한 환경

- Windows x64 (데스크톱 실행 파일의 대상)
- Node.js 22.13 이상 및 npm
- 별도로 설치·로그인한 Codex와 Antigravity
- 사용자의 기존 채팅과 로컬 연결 설정
- 일부 검수·연결 도구는 Python 및 해당 도구의 별도 의존성 필요

### 설치·실행

```powershell
npm ci
npx install-electron
npm start
```

서버가 이미 실행 중이면 `http://127.0.0.1:43127`을 재사용합니다. 서버가 없으면 상단 **연결 폴더**에서 `relay.mjs`와 개인 연결 설정이 있는 운영 폴더를 선택하고 **서버 켜기**를 누르세요.

**처음 내려받은 소스만으로는 두 AI가 연결되지 않습니다.** 아래 개인 설정과 외부 앱의 수신기를 먼저 구성해야 합니다. 다른 사람의 토큰이나 채팅 ID를 복사하지 마세요.

### 개인 연결 설정

운영 폴더의 `.openai/`에는 기존 어댑터가 사용하는 `native-chat-bridge.json`, `codex-app-transport.json`, `native-room-connection.json` 등이 필요합니다. 실제 필드와 읽는 위치는 다음 소스를 확인하세요.

- `existing-chat-config.cjs`, `chat-targets.cjs`: 연결 대상 채팅 선택
- `codex-room-signal.mjs`, `codex-room-signal-fixed.mjs`: 코덱스 전달
- `antigravity-receiver.cjs`, `antigravity-receiver-fixed.cjs`: 안티그래비티 수신
- `native-room-server.mjs`, `room-client.mjs`: 인증·발송·답변 기록

자동 초기 설정 마법사는 아직 없습니다. 현재 연결은 앱 버전에 영향을 받는 내부 연동을 포함합니다. 공식적으로 보장되는 범용 연동 API라는 의미는 아닙니다.

안티그래비티 확장 소스는 `antigravity-room-extension/`에 있습니다. IDE 설정의 `localAiRoom.dashboardDirectory` 또는 환경 변수 `AI_REVIEW_ROOM_DIR`로 운영 폴더를 지정하세요. Python 실행 경로가 다르면 `AI_REVIEW_PYTHON`을 지정할 수 있습니다.

앱 자체의 개인 설정과 로그는 `%APPDATA%/AI Review Desk/`에 저장합니다. 서버 포트는 43127, 안티그래비티 수신기 포트는 43128입니다. 로컬 PC 전용으로 사용하세요.

### Windows 실행 파일 만들기

```powershell
npm run build:win
```

결과: `release/AI Review Desk-win32-x64/AI Review Desk.exe`

실행 파일 옆의 DLL과 리소스가 필요하므로 폴더 전체를 함께 보관하세요. 기존 배포 폴더는 자동 덮어쓰기하지 않습니다. 새 빌드 전에 이전 배포 폴더를 다른 이름으로 보관해 주세요.

## 구조

```text
app/                         Electron 창, 트레이, 로컬 서버 관리
app/server-controller.cjs    서버 재사용·시작·중지·상태 조회
dist/                        기존 대시보드 화면
relay.mjs                    대시보드 서버 진입점
native-room-*.mjs            실시간 대화, 이벤트, 메시지 저장
*receiver*.cjs               안티그래비티 연결 어댑터
*codex*.mjs                  코덱스 연결 어댑터
dialogue-*.mjs               검수 대화와 작업 흐름
dashboard-store.mjs          날짜별 기록과 검수 SQLite 저장
scripts/                     구문 검사, 공개 검사, Windows 패키징
```

```mermaid
flowchart LR
    U[사용자] --> A[Windows 앱]
    A --> S[로컬 대시보드 서버]
    S <--> C[Codex 기존 채팅]
    S <--> G[Antigravity 기존 채팅]
    S --> D[(로컬 SQLite)]
```

앱의 상태 조회는 로컬 HTTP 요청입니다. 상태 확인만으로 AI 질문을 만들지는 않습니다. 실제 대화·검수 요청에는 사용 중인 AI 서비스의 사용량과 제한이 적용됩니다.

## 검증

```powershell
npm run check
npm test
npm run audit:public
```

Windows 개인 운영 환경에서 서버 자동 시작과 대시보드 표시를 확인했습니다. 기존 소스의 단위 테스트와 앱 서버 관리 테스트를 포함합니다. 테스트는 실제 AI에 질문하지 않습니다.

공개용 코드에서는 채널 이름을 예시로 바꾸고, 개인 PC 경로와 과거 수치 이관용 스크립트를 제외했습니다. 인증 토큰, 실제 채팅 설정, DB, 로그, 미디어와 빌드 실행 파일은 포함하지 않습니다. `audit:public`은 정해진 패턴 검사이며 모든 비밀정보의 부재를 보증하지 않습니다.

새 PC의 두 AI 메시지 왕복, 모든 앱 버전 호환, 장기 무중단 실행까지 검증한 것은 아닙니다. 현재 GitHub 공개는 소스 공유이며 Windows 설치 프로그램 배포와는 별개입니다.

## 함께 발전시키기

직접 설정하고, 필요한 부분을 바꾸고, 다른 연결 방식을 붙여 사용하셔도 됩니다. 개선한 내용은 이슈나 PR로 공유해 주세요. MIT 라이선스로 재사용과 수정을 허용합니다.

우선 개선하면 좋은 항목은 다음과 같습니다.

- [ ] 새 PC에서도 쓸 수 있는 연결 설정 마법사와 설정 예제
- [ ] 외부 앱 버전 감지 및 공식 지원 인터페이스로 어댑터 분리
- [ ] 명시적인 채팅 대상 선택과 새 채팅 재연결
- [ ] 실제 답변 수신을 포함한 양방향 통합 테스트
- [ ] 시간 초과·연결 단절·재시작 후 안전한 복구
- [ ] 검수 횟수·컨텍스트 길이·사용량 상한 설정
- [ ] 개인 채널에 의존하지 않는 범용 기록 모델
- [ ] Windows 설치·업데이트·서명 및 장시간 사용 검증

기여 방법은 [CONTRIBUTING.md](CONTRIBUTING.md), 연결 정보 취급은 [SECURITY.md](SECURITY.md)를 참고하세요.

## 라이선스

[MIT](LICENSE). 외부 AI 서비스의 이용 권한이나 모델·제3자 프로그램의 라이선스까지 제공하는 것은 아닙니다.
