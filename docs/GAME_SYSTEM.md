# 오목 게임 시스템 마스터 레퍼런스 (`GAME_SYSTEM.md`)

> **최종 동기화:** 2026-12-02 · 최근 반영: 첫 화면 3가지 모드 로비(① 3인 AI 대전 · ② 3인 로컬 대전 · ③ 3인 온라인 대전), 3인 로컬 턴 전환 은닉 정보 보호 오버레이(`#localTurnHandoffOverlay`), 서버 다중 방(`rooms = new Map()`, 5자리 방 코드, `?room=코드` 초대 링크) 지원  
> 본 문서는 `Omok/` 워크스페이스의 실제 최신 소스코드를 100% 직접 분석해 작성한 시스템 기준 문서다.  
> **주의:** `Omok/_archive/` 내 과거 문서는 구버전 명세가 섞여 있으므로 참조하지 않는다. 코드 수정·유지보수 시 항상 본 문서와 `Omok/docs/ITEMS_MASTER.md` 및 실제 소스를 기준으로 삼는다.

---

## 1. 프로젝트 파일 구조 및 역할 분담

| 파일 / 경로 | 역할 및 주요 엔트리 포인트 |
|---|---|
| `Omok/server.js` | Express + Socket.IO **다중 룸(`rooms = new Map()`, `socketToRoom = new Map()`)** 실시간 멀티플레이 서버 (`PORT = process.env.PORT \|\| 3000`). 정적 파일 서빙을 `public/`(`{ dotfiles: 'ignore' }`)으로 제한하고 `./public/engine.js`를 로드. `safeSocketOn`(`normalizePayload` + `try-catch`) 전 소켓 핸들러 예외 격리, `ALLOWED_ORIGINS` CORS, `TRUST_PROXY` 기반 클라이언트 IP 판별, HTTP 보안 헤더 + `maxHttpBufferSize: 16KB`, `crypto.randomInt` 방 코드·셔플, `clientId` 전용 재접속 복구, 대기실 10분/종료방 15분 TTL, `GET /health` 및 Graceful Shutdown, `getStateForPlayer(room, ...)` 보안 마스킹, 비식별 전적 API(`/api/match-stats`) |
| `Omok/stats_store.js` | 비식별 대국 전적 저장 (`Omok/stats/match-history.jsonl`, 닉네임 제외) 및 밸런스 리포트 생성 (`balance-summary.json`, `balance-summary.md`) |
| `Omok/public/engine.js` | UMD 코어 규칙 엔진 (`window.OmokEngine` / `module.exports`). `OmokGame` 클래스, 2인/3인 승리·금수 판정, 12수 안전지대 축소·중앙 3×3 회전, 특수 돌, 5종 전장 맵, 9종 패시브 특성, 56종 아이템, AI 휴리스틱(`chooseAIMove`, `chooseAIHeldItemSlot`, `chooseAIItemAction`, `chooseAIBonusPlacement`) 전담 |
| `Omok/public/app.js` | 브라우저 UI 컨트롤러 및 Canvas 2D 렌더러(`renderBoard`). 첫 화면 3가지 모드 로비 제어, 개인 전적(`localStorage`), 프로덕션 시 `POST /api/match-stats` 및 `#masterControlBtn` 완전 비활성화(Fail-Closed), XSS `textContent` 전용 렌더링, 로컬 3인 턴 전환 가림막(`showLocalTurnHandoff`), 5×5 도감 실시간 시연, 모바일 2단계 터치 착수(`touchPreviewCell`) |
| `Omok/public/index.html` | 데스크톱 `100vh` 3컬럼 및 모바일 `900px` 이하 반응형 UI 마크업 (`#masterControlBtn` 기본 `hidden`, 로비·규칙·도감·이용약관/개인정보처리방침 모달 포함) |
| `Omok/public/style.css` | 파스텔 디자인 시스템, 데스크톱 `100vh` 무스크롤 잠금(`min-width: 1121px`), `max-width: 900px` → `720px` → `540px` 순서로 정렬된 반응형 규칙 |
| `Omok/public/codex-presets.js` | UMD 5×5 도감 시연 프리셋 56종 (`window.OmokCodexPresets`) |
| `Omok/Server_Start.bat` | Windows 원클릭 서버 실행 진입 배치 스크립트 (순수 ASCII 12줄 · CRLF, `scripts\Server_Launcher.ps1` 호출) |
| `Omok/scripts/Server_Launcher.ps1` | 로컬 Node 서버(`server.js`) + `ngrok`(`$env:OMOK_NGROK_URL` 고정 도메인 우선 / 미지정 시 임시 도메인) 1순위 연결 + `Pinggy` SSH 자동 폴백·실접속(`HTTP 200`) 검증·종료 정리 스크립트 |
| `Omok/docs/` | `GAME_SYSTEM.md`, `ITEMS_MASTER.md`, `ITEM_BALANCE.md`, `SERVER_BRIEFING.md`, `PRE_LAUNCH_AUDIT_2026-12-02.md` 문서 디렉터리 |
| `Omok/package.json` & `Omok/.gitignore` | Node 패키지 메타(`private: true`, `express`, `socket.io`) 및 Git 제외 규칙(`node_modules/`, `.env`, `.env.*`, `*.log`, `stats/`, `_archive/`) |
| `Omok/stats/` | 런타임 밸런스 통계 저장 디렉터리 (`.gitignore` 제외) |
| `Omok/_archive/` | 과거 개발 기록 아카이브 (구버전 문서 포함 — 수정 기준 금지, `.gitignore` 제외) |

---

## 2. 첫 화면 3가지 모드 로비 및 핵심 불변 규칙 (Architectural Invariants)

### 2.0 첫 진입 로비 화면 및 3가지 게임 모드 (`#startLobbyOverlay`)
최초 접속 시 보드 위를 가리지 않는 독립 뷰포트 오버레이(`#startLobbyOverlay`, `z-index: 75`)로 3가지 모드를 선택할 수 있으며, 대국 중에도 헤더의 `[🏠 로비]`(`#returnLobbyBtn`) 또는 온라인 대기실의 `[🚪 방 나가기]`(`#onlineLeaveRoomBtn`)로 복귀한다.
- **공통 상단 바 (`.lobby-topbar`) · 개인 전적 (`#lobbyPersonalStatsBar`) · Footer (`.lobby-footer`):** 게임 타이틀, 닉네임 입력란(`#lobbyNicknameInput`, `localStorage` 저장), 전장 맵 선택 드롭다운(`#lobbyMapSelect`), `[📖 아이템 도감(5×5)]`, `[📜 게임 규칙]`, `localStorage`(`omok_personal_stats_v1`) 기반 개인 누적 전적(총 대국·우승·승률), 하단 제작자 크레딧·GitHub 링크·`이용약관`/`개인정보처리방침` 모달(`#legalModalOverlay`, `z-index: 84`)을 배치한다. 대국 결과 배너(`#resultBanner`)에는 `[📋 결과 복사]`(`#copyResultBtn`) 버튼을 제공한다. (`NODE_ENV=production` 시 `/api/config` 조회를 통해 `#masterControlBtn` 및 테스트 기능을 자동 차단, 모든 사용자 입력 DOM 렌더는 `textContent` 전용으로 XSS 차단)
- **선택지 ① 🤖 3인 AI 대전 (`launchAi3FromLobby`):** 클릭 즉시 서버 대기나 카드 뽑기 없이 플레이어 1명(흑) + AI 봇 2명(`ai3`, 20초 제한 시간 내 공격·방어 수읽기 및 보유 아이템·오버클럭 활용) 대국을 시작한다.
- **선택지 ② 📱 3인 로컬 대전 (`launchLocal3FromLobby` + `#localTurnHandoffOverlay`):** 한 기기에서 흑·백·청 3명이 순서대로 착수하는 패스 앤 플레이(`pvp3`) 모드. 턴이 다른 플레이어로 넘어갈 때마다 전체 화면 가림막(`#localTurnHandoffOverlay`, `z-index: 68`)을 띄워 20초 타이머를 일시 정지하고 `getViewerColor()`를 `null`로 전환해 안개 숲 유령 분신(`fogGhostStones`)·회색 `?` 돌·미믹 상자·투명 지뢰·가짜 돌·보유 아이템 등 은닉 정보를 보호한다.
- **선택지 ③ 🌐 3인 온라인 대전:** 카드 내부를 두 영역으로 분할해 **[새 방 만들기(🌐 공개방 / 🔒 비공개방 선택)]**와 **[5자리 방 코드 입장 + 공개방 목록/⚡ 빠른 참가]**를 동시에 제공한다. URL에 `?room=코드` 파라미터가 포함되면 5자리 코드를 자동 채우고 온라인 카드를 강조(`.is-room-prefilled`)하며, 대기실 `#onlineLobbyCard`에서 `[🔗 초대 복사]`로 `?room=코드` 초대 URL을 복사할 수 있다.

코드 수정 후 반드시 아래 4대 불변 규칙을 검증해야 한다.

### 2.1 Canvas 렌더링 불변성 (`Omok/app.js`)
- **`.shadowBlur =` 0건 / `.shadowColor =` 0건:** Canvas 2D 컨텍스트에서 그림자 블러 연산을 전면 금지해 60fps 렌더링 성능을 보장한다. 하이라이트·네온 연출은 다중 스트로크·알파 링·그라데이션으로 대체한다.
- **`renderBoard(` 총 3건:** 정의 1곳과 호출부(`requestAnimationFrame` 루프 등) 합산 정확히 3건만 유지한다.

### 2.2 데스크톱 `100vh` 무스크롤 & 모바일(`900px` 이하) 반응형 레이아웃 (`Omok/style.css`, `Omok/index.html`, `Omok/app.js`)
- 데스크톱(`min-width: 901px`, 특히 `min-width: 1121px`) 뷰포트는 `Desktop 100vh zero-scroll lock` 규칙(`html, body` `height: 100vh;`, `style.css`) 및 기존 3단 컬럼 구성을 그대로 유지한다.
- 플로팅 UI(팝업·툴팁·도감·마스터 패널)는 레이아웃 흐름을 밀어내지 않도록 오버레이로 띄운다:
  - `#boardCenterPopup`: `#boardFrame` 내부에 `position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); z-index: 38; pointer-events: none;`
  - `#traitTooltipPopover`: 뷰포트 고정 `position: fixed` (`index.html` `#traitTooltipPopover`)
  - `#masterControlPanel`: 플로팅 `<aside>` 패널 (`index.html` `#masterControlPanel`)
- **모바일·태블릿 반응형 (`@media (max-width: 900px)`):**
  - `100dvh` 세로 스크롤 허용(`overflow-y: auto`) 및 `display: contents` + `order` 재배치로 **① 상단 컴팩트 헤더(`#mobileSoundQuickBtn`, `#mobileCodexQuickBtn`) → ② 3인 가로형 전적판(`#scoreboard`) / 상태·타이머(`#statusCard`) → ③ 정사각형 오목판(`#boardFrame`: `width: min(94vw, 56dvh)`, `aspect-ratio: 1 / 1`) → ④ 하단 엄지 조작 영역(`#mobileActionInfoBar`, `#heldItemCard`, `#turnOrderCard`, `#gameLogPanel`, `#settingsAccordion`)** 순으로 배치한다.
  - 모바일 브라우저 자동 확대 방지를 위해 텍스트 `input`/`select`/`textarea`의 `font-size`를 `16px` 이상으로 강제하고, 주요 버튼과 슬롯(`#myHeldItemBox`, `#overclockSlotBox`)의 터치 높이(`min-height: 44px`)를 확보한다. 모달·도감(`.codex-modal-card`)·결과 배너(`#resultBanner`)·마스터 패널은 `max-width: calc(100vw - 24px)`, `max-height: 85dvh` 내부 스크롤로 제한한다.
  - **터치 2단계 착수 (`touchPreviewCell`) 및 탭 UX (`app.js`):**
    - `pointerType === 'mouse'`는 기존 1회 클릭 즉시 `handleBoardClick`을 실행하고, `pointerType === 'touch'`는 1차 터치 시 `state.touchPreviewCell`에 좌표를 저장해 고스트 돌·펄스 링 및 `#mobileActionInfoBar` 안내(`"한 번 더 터치하면 확정"`)를 띄우며, 동일 좌표 2차 재터치(또는 바 내 `[확정]` 버튼) 시 실제 확정한다. 다른 칸 터치 시 미리보기만 이동하며, 보드 바깥 탭이나 취소 시 해제된다.
    - `isAlkkagiAimingState()`(`alkkagi_flick` 조준 상태) 활성 시에는 2단계 탭 대신 `touchstart`/`touchmove`/`touchend` 슬링샷 드래그(각도 가이드라인 + 힘 게이지 `drawAlkkagiSlingshotGuide`)가 우선 동작한다.
    - 모바일(`isMobileTouchUX()`)에서 아이템 슬롯(`#myHeldItemBox`, `#overclockSlotBox`) 또는 패시브 배지(`.score-trait-badge`)를 1회 탭하면 즉시 발동되지 않고 `#mobileActionInfoBar`에 이름·턴 소모(0턴/1턴)·기본/오버클럭 효과가 먼저 표시되며, 선택된 슬롯 재탭 또는 `[사용]` 버튼으로 발동한다.
    - `resizeCanvas()`는 `Math.min(window.devicePixelRatio || 1, 3)` DPR 스케일링을 유지하며 `ResizeObserver`, `resize`, `orientationchange`, `visualViewport.resize`에 연동된다.

### 2.3 서버 시점별 보안 마스킹 (`Omok/server.js` → `getStateForPlayer(room, viewerColor, socketId, lastEvent)`)
온라인 대국에서 `broadcastState(room, ...)`는 해당 방(`room`)의 연결 소켓마다 `getStateForPlayer(room, viewerColor, socketId, lastEvent)`를 개별 호출해 비공개 정보를 원천 차단한다.

| 대상 데이터 | 마스킹 / 필터링 방식 (`server.js` `getStateForPlayer`) |
|---|---|
| `fakeStones`, `mines` | `owner === viewerColor`인 항목만 유지하고 타인·관전자에게 완전 제거 |
| `mimicBoxes`, `pendingMimicSpawns` | 소유자에게만 `mimicBoxes`와 `pendingMimicSpawns` 노출. 비소유자·관전자에게는 `mimicBoxes`를 `boardItems`에 일반 `?` 상자(`id: 900000 + ...`)로 위장 합병 후 좌표 정렬. **비밀 시전:** 타인·관전자에게 `lastItemEvent`/`lastEvent`의 `mimic_box` 이벤트·배너 완전 제거(`null`), `pendingItem.type === 'mimic_box'`도 `null` 은폐 |
| `tempStones` | `ts.isShield === true` 방패 돌은 남은 턴 전원 공개. 비방패 레거시 임시 돌은 비소유자에게 `turnsLeft: null, createdTurn: null` 마스킹 |
| `pendingItem` | `pendingItem.player !== viewerColor`이면 `mimic_box`는 `null` 완전 은폐. 그 외는 선택 좌표·후보(`selectedOwn`, `selectedAnchor`, `selectedFirstForce`, `selectedFirstCell`, `selectedWallCells`, `selectedFakeCells`, `selectedTimeLockCells`, `selectedChainCells`, `selectedMimicCells`, `selectedSlideStone`, `selectedSacrificeCells`, `selectedProtectCells`, `selectedAssassinateCells`, `cataclysmCenter`, `cataclysmMoves`, `selectedNudgeStone`, `selectedCenter`, `selectedAxis`, `selectedStone`, `telekinesisMoves`, `validTargets`, `stepOptions`, `isMimicFakeStep`, `mimicLatentMode`) 전부 초기화/스트립 (`cataclysmShuffled`, `isRealStep` 상태 플래그만 유지) |
| `pendingBonusPlacements` | 비시전자에게는 `exported.validBonusTargets = []` 빈 배열 전달 |
| 동시 공개 (`multiMarkers`) | `lastMove`, `moveHistory`, `lastEvent.move`에 `multiMarkers` 배열이 있고 `player !== viewerColor`이면 실제 착수 좌표 `r: -1, c: -1` 마스킹 |
| `fog_peek` | 비투시자에게 `fogPeekPlayer = null`, `peekedFogStones = []` 반환. `lastEvent.itemEvent.type === 'fog_peek'`이면 비시전자에게 `triggerPos: null`, `detail.r: -1, detail.c: -1` 마스킹 |
| 안개/연막 (`fogZone` / `smokeZones`) | 게임 종료 전 활성 상태이면 `mapState.fogHiddenStones`와 유령 분신(`mapState.fogGhostStones`)을 모두 **`FOG_STONE(6)`**으로 치환해 적·관전자가 실제/유령·소유 색상을 구분할 수 없게 차단하며, **시전자 본인도 착수 다음 턴(`moveCount > placedTurn`)부터는 구분 불가**(`fog_peek` 활성 `isFogPeeker`에게만 `peekedFogStones` 투시 제공). `fogGhostStones`, `lastMove`, `moveHistory`, `lastEvent.move`, `intermediateMoves` 및 숨김 좌표 14종 메타(`tempStones`, `walls`, `bombs`, `stoneImmunities`, `mutantStones`, `initialStones`, `fakeStones`, `lightningRods`, `anchorStones`, `timeLocks`, `guardianZones`, `thornStones`, `permanentFullImmunity`, `crownStones`)·`chainedGroups`·비-`fog_peek` `pendingItem.validTargets` 전부 스트립 |
| `logs` | `entry.secretOwnerOnly`(미믹 비밀 시전 등)는 게임 종료 전 비소유자 목록에서 완전 필터 제외. `entry.fogSelfText` 존재 시 본인(착수 턴)·사망 후 공개·투시자 외 타인 로그 마스킹 치환 |

### 2.4 위험구역 경계 통과 물리
- `gale_canyon`(강풍 협곡), `shockwave`(충격파), `magnet_pull`(자석 끌어당기기), `absolute_domain`(절대 영토), `gust_blow`(돌풍 불어넣기), `ice_slide`(강화 빙판 활주)는 목적지 검증 시 `isInSafeZone` 대신 **`inBounds(r, c)`**를 사용한다.
- 따라서 안전지대 경계 안쪽 돌이 밀리거나 당겨질 때 안전지대 바깥 위험구역 칸(`EMPTY`이면서 장애물 없는 칸)으로 넘어갈 수 있다.
- 안전지대 밖으로 이동한 돌은 `_clearCellStoneMetadata(r, c)`로 특수 메타가 제거되며, 비활성 돌로 취급되어 Canvas에서 `0.35` 알파로 렌더링되고 승리 라인 판정(`checkWinAt`, `checkDoubleFourAt`)에서 제외된다.

---

## 3. 2인/3인 기본 규칙, 렌주 금수, 안전지대 축소·회전, 특수 돌

### 3.1 핵심 상수 및 열거형 (`Omok/engine.js`)
- 보드 및 말 열거형:
  - `EMPTY = 0`, `BLACK = 1`, `WHITE = 2`, `BLUE = 3`, `JOKER = 4`, `WALL = 5`, `FOG_STONE = 6`
  - `BOARD_SIZE_2P = 15`, `BOARD_SIZE_3P = 15`, `DIRECTIONS = [[0, 1], [1, 0], [1, 1], [1, -1]]`
- 3인 밸런스 모드 활성 조건: `game.isBalanceActive()` → `this.playerCount === 3 && this.balanceRules`
- 착수 순서: `BLACK (흑돌)` → `WHITE (백돌)` → `BLUE (청돌)` (3인 모드에서 `reverse_turn` 발동 시 진행 방향 `turnDirection` 반전)

### 3.2 승리 판정 (`Omok/engine.js`)
1. **기본 5목 / 각성 4목 (`checkWinAt(r, c, player)`):**
   - `isInSafeZone(r, c)` 내 비가짜 돌만 유효.
   - `exactFiveOnly = this.isRenjuBlackTurn(player)` (2인 렌주 룰 흑돌은 정확히 5목만 인정, 6목+ 불인정).
   - `winLen`: `!exactFiveOnly && isBalanceActive() && fourInARowWin[player]`이면 **`4`** (`winType: 'four'`), 아니면 **`5`** (`winType: 'five'`).
2. **3인 쌍4 승리 (`checkDoubleFourAt(r, c, player)`):**
   - `isBalanceActive()`일 때만 활성. 한 돌의 착수/이동으로 서로 다른 **2개 이상 방향**에서 안전지대 내 빈칸 1수로 5목이 완성되는 위협선(`threateningLines.length >= 2`)이 동시에 생기면 `winType: 'double_four'` 즉시 승리.
3. **판정승(`decision`) / 무승부(`draw`):**
   - 안전지대 내 착수 가능한 빈칸이 모두 소진되면 돌 점유·위협 지표에 따라 판정승 또는 무승부 처리.

### 3.3 렌주 금수 (`renjuRule`, 2인 모드 흑돌 전용)
- 활성 조건: `isRenjuBlackTurn(player)` (`playerCount === 2 && renjuRule && player === BLACK`). 3인 모드에서는 미적용.
- 구현: `isForbiddenMove(r, c, depth = 0)`, `getForbiddenMoves()`.
- 판정 우선순위:
  1. **정확히 5목 (`len === 5`)**: 다른 금수 조건이 겹쳐도 무조건 합법 착수 및 즉시 승리.
  2. **장목 (`overline`)**: 연속 돌 `len >= 6`이면 금수.
  3. **쌍4 (`double_four`)**: `_countFoursInDirection` 합계 `fourCount >= 2`이면 금수. 단 `_XXXX_` 형태의 단일 열린 4는 양쪽 완성점이 동일 4돌 블록을 공유(`completionOffsets[1] - completionOffsets[0] === 5`)하므로 4 개수 **1개**로 카운트한다.
  4. **쌍3 (`double_three`)**: `_hasOpenThreeInDirection`으로 열린 3이 2방향 이상이면 금수. 가짜 열린 3을 걸러내기 위해 연장 후 열린 4가 되는 칸 `er, ec`에 대해 `isForbiddenMove(er, ec, depth + 1)`을 재귀 검증한다(`depth <= 4`).

### 3.4 12수 안전지대 축소, 오래된 돌 삭제 및 중앙 3×3 회전
| 상수명 | 값 | 설명 |
|---|---:|---|
| `SHRINK_INTERVAL` | `12` | 12턴마다 안전지대 1변 축소 (`_shrinkSafeZone()`) |
| `FINAL_ZONE_SIZE` | `7` | 최종 안전지대 최소 크기 (`7×7`) |
| `SHRINK_BASE_WEIGHT` | `0.25` | 4변 축소 확률 기본 가중치 |
| `SHRINK_DENSITY_BOOST` | `1.4` | 해당 변 외곽 돌 밀도에 따른 가중치 가산 (`getShrinkSideWeights()`) |
| `OLDEST_REMOVE_COUNT` | `2` | 축소 시 플레이어별 자동 삭제할 가장 오래된 돌 개수 (`survivor` 특성은 1개) |
| `EXPIRE_WARNING_TURNS` | `3` | 자동 삭제 예정 돌에 해골/경고 표시를 시작하는 선행 턴 수 |
| `JOKER_SPAWN_SHRINKS` | `[1, 3, 5, 7]` | 공용 별돌(`JOKER`)이 추가 출현하는 축소 회차 목록 |

- **오래된 돌 자동 삭제 (`_removeOldestStones`):** `shrinkCount` 증가 직후 `timeLocks`·`permanentFullImmunity`·`crownStones` 등 삭제 면역이 없는 돌 중 가장 먼저 놓인 돌을 플레이어당 2개(`survivor` 보유 시 1개) 삭제한다.
- **중앙 3×3 90° 시계방향 회전 (`_rotateCenterGear()`):**
  - 매 축소마다 현재(가능하면 축소 전 중심이 새 안전지대에 포함될 경우 유지) `3×3` 기어 구역을 시계방향 90° 회전 `(dr, dc) → (dc, -dr)`한다.
  - `board`, `turnPlaced`와 함께 `initialStones`, `boardItems`, `barriers`, `walls`, `sanctuaries`, `ownerZones`, `bombs`, `fakeStones`, `permanentFullImmunity`, `crownStones`, `mines`, `lightningRods`, `thunderClouds`, `anchorStones`, `timeLocks`, `thornStones`, `embers`, `mimicBoxes`, `guardianZones`(영역 재계산), `chainedGroups`, `tempStones`, `burnedCells`, `mutantStones`, `mapState` 하위 배열(`fogHiddenStones`, `fogGhostStones` 포함), `stoneImmunities`, `forcedTargets` 좌표를 일괄 회전 동기화한다.
  - 기어 구역에 포함된 `crownStones`도 깨지지 않고 좌표가 함께 회전하며 유지된다.

### 3.5 특수 돌 규칙
- **공용 별돌 (`JOKER = 4`, ★):** 모든 플레이어(`BLACK`, `WHITE`, `BLUE`)의 5목/4목/쌍4 라인 연결에 공용으로 포함된다(`_matchesPlayer`). 게임 시작 시 플레이어별 시작 돌(`INITIAL_CLUSTER_COUNT = 2`, 총 6개, `CLUSTER_MIN = 4` ~ `CLUSTER_MAX = 10` 주변 돌)과 함께 1개(보물 창고 맵 2개) 배치되며 `JOKER_SPAWN_SHRINKS`, `drop_joker`, `crown_gambit` 각성 보상으로 추가 등장한다.
- **색 바뀌는 변이돌 (`mutantStones`, ↻):** `MUTANT_SPAWN_INTERVAL = 18`수마다 `_spawnMutantStone()`으로 1개 생성된다(즉시 승리를 유발하는 칸 회피). 매 착수 턴 종료 시 `_advanceMutantStones()`가 호출되어 `from` 색에서 `this.getNextPlayer(from)` 색으로 순환 변화한다.
- **바위벽 (`WALL = 5`, 🧱):** `stone_wall` 아이템으로 설치되며 `WALL_TURNS = 9`턴(오버클럭 `WALL_OVERCLOCK_TURNS = 15`턴) 유지된다. 착수·파괴·이동·색변환 등 모든 효과에 면역이다.
- **왕관 돌 (`crownStones`, 👑):** 신화 아이템 `crown_gambit`으로 1개 배치하며 `CROWN_GAMBIT_TURNS = 6`턴(`6 → 5 → 4 → 3 → 2 → 1`, 배치 턴 제외 6턴 카운트다운) 유지된다. 오래된 돌 자동 삭제(`isPermanentOldestExempt`)에 면역이며, 중앙 3×3 기어 회전 시 좌표가 함께 회전하며 유지된다.
  - **생존 각성:** 6턴을 무사히 버티면 시전자에게 공용 별돌(★) **2개** 지정 착수 기회(`pendingBonusPlacements`, `stoneType: 'joker'`)가 주어지며 `fourInARowWin[player] = true`가 활성화되어 이후 **4목만 완성해도 승리**한다.
    - **4목 경고 UI (`app.js` `computeFourWinThreatsForViewer` / `updateUI` / `renderBoard`):** 4목 승리 활성 플레이어(2인 렌주 흑돌 제외)는 스코어보드 카드(`.is-four-win` 금색 강조 및 `👑 4목 승리 활성` 배지)로 상시 표시되며, 다음 1수로 즉시 4목이 완성되는 빈칸이 생기면 보드 위 해당 칸/라인에 적금색 `4!` 경고 마커가 뜨고 스코어보드가 `.is-four-threat` (`⚠️ 4목 1수 남음!`) 상태로 전환된다. (안개/연막 숨김 타인 돌과 시전자 본인 가짜 돌은 계산에서 제외해 보안·공정성을 유지)
  - **훼손 붕괴:** 6턴 내 파괴·위치 이동·색 변환을 당하면 해당 행위자(상대)에게 일반 돌 **2개** 지정 착수 보상(`bonusPlacementQueue`)이 즉시 부여된다. (상대 투명 지뢰 칸에 착수 시 지뢰 폭발로 파괴·보상 적용; 상대 미믹 상자 칸에 착수 시 일반 착수와 동일하게 미믹 함정이 발동하되 돌 파괴가 아니므로 왕관 붕괴 보상 판정에서는 제외됨)

---

## 4. 5종 전장 맵 시스템

### 4.1 선택 옵션 및 사이클
- `MAP_SELECT_IDS = ['random', 'none', 'lightning_plain', 'gale_canyon', 'fog_forest', 'lava_zone', 'treasure_vault']`
- `MAP_CONCEPT_IDS = ['lightning_plain', 'gale_canyon', 'fog_forest', 'lava_zone', 'treasure_vault']`
- `resolveMapId(mapOption)`: `'random'`이면 `MAP_CONCEPT_IDS` 중 1종 무작위 고정. `isMapActive()`는 `isBalanceActive() && mapId !== 'none'`일 때 참.
- **공통 예고·발동 사이클 (`_tickMapEffects`):**
  - `MAP_EFFECT_CYCLE = 12`
  - **예고 (`moveCount % 12 === MAP_FORECAST_MOD`, 즉 `3, 15, 27...`수):** `_createMapForecast()`로 `mapState.forecast` 생성 (`triggerTurn = moveCount + 3`)
  - **발동 (`moveCount % 12 === MAP_TRIGGER_MOD`, 즉 `6, 18, 30...`수):** 예고된 효과 실행 후 `mapState.forecast = null` 초기화

### 4.2 5종 맵 상세 효과 및 전용 아이템
| 맵 ID | 한글명 / 역할 | 예고 (`turn % 12 === 3`) | 발동 (`turn % 12 === 6`) 및 특수 상수 | 맵 전용 아이템 (2종) | 관련 상태 변수 |
|---|---|---|---|---|---|
| `lightning_plain` | ⚡ 번개 평원 (파괴형) | 안전지대 무작위 **5칸** 낙뢰 예고 | 대상 칸 일반 돌 파괴 + 1턴 그을음(`sootMarks`). `lightningRods` 활성 시 최대 5칸을 피뢰침 인접 8칸으로 유도(강화 피뢰침은 인접 8칸 상대 일반 돌 1개 추가 파괴). 방패·벽·별돌·면역 돌 보존 | `lightning_rod` (방어/일반)<br>`call_thundercloud` (공격/전술) | `mapState.forecast`, `mapState.sootMarks`, `lightningRods`, `thunderClouds` |
| `gale_canyon` | 💨 강풍 협곡 (이동형) | 연속 **3행 또는 3열** + 바람 방향(`up/down/left/right`) 예고 (이동 가능한 돌 포함 구역 우선) | 예고 구역 일반 돌을 바람 방향으로 **최대 2칸** 이동(1칸째만 비어 있으면 1칸 이동, **위험구역 경계 통과 허용**). 이동 후 `_checkSystemFiveWin` · `checkDoubleFourAt` 재판정 | `anchor_stone` (방어/전술)<br>`gust_blow` (이동/일반) | `mapState.forecast`, `anchorStones` |
| `fog_forest` | 🌫️ 안개 숲 (심리전형) | 현재 **안전지대 전체** 안개 예고 | `FOG_DURATION_TURNS = 6`턴간 `mapState.fogZone` 생성. 기존·신규 일반 돌을 회색 `?` 돌(`FOG_STONE`)로 위장하고, 착수 시 5×5 안전지대 빈칸에 **유령 분신(`fogGhostStones`)** 1개를 동시 설치(유령 칸 착수 불가 `occupied`, 승리·돌 집계 제외, 시전자 본인도 다음 턴부터 구분 불가). 실 돌 승리 또는 6턴 만료 시 유령 일괄 제거·색 공개 | `smoke_bomb` (변수/전술)<br>`fog_peek` (변수/일반) | `mapState.fogZone`, `mapState.fogHiddenStones`, `mapState.fogGhostStones`, `smokeZones`, `fogPeekPlayer` |
| `lava_zone` | 🌋 용암 지대 (차단형) | **`3×3` 구역 1곳** 용암 분출 예고 | 예고된 **`3×3` 구역 1곳** 내 빈칸을 `LAVA_DURATION_TURNS = 6`턴간 착수 불가 용암 타일(`mapState.lavaTiles`)로 전환(기존 돌 보존 · 최소 6빈칸 교착 방지 가드) 및 활성 용암 존재 시 **용암 인접 8방향 1칸 내 일반 돌 1개 매 턴 소각** (`cool_lava`로만 용암 제거 가능) | `cool_lava` (방어/일반)<br>`open_fissure` (공격/전술) | `mapState.lavaTiles` |
| `treasure_vault` | ✨ 보물 창고 (가속형) | 보너스 `?` 상자 **2개** 투하 예고 | 예고마다 보너스 상자 2개 투하. 상시 패시브로 시작 별돌 2개, 상자 스폰 주기 `TREASURE_ITEM_SPAWN_INTERVAL = 3`수(기본 4수), 최대 상자 `TREASURE_MAX_BOARD_ITEMS = 8`개(기본 4개), 오버클럭 숙성 `TREASURE_OVERCLOCK_CHARGE_TURNS = 3`턴(기본 5턴) 단축 적용 | `treasure_magnet` (이동/일반)<br>`golden_duplicator` (변수/희귀) | `getOverclockChargeTurns()`, `getItemSpawnInterval()`, `getMaxBoardItems()` |

---

## 5. 드래프트 패시브 특성 9종 (`PASSIVE_TRAIT_META`)

- **할당 방식:** 3인 밸런스 모드(`traitsEnabled === true`) 시작 시 `drawRandomTraits(3)`(온라인은 `card_draw`에서 카드와 함께 배정)으로 3명에게 중복 없이 1종씩 지급된다.
- **관련 상태 구조 (`OmokGame`):**
  - `this.traitsEnabled`, `this.playerTraits` (`{ [BLACK]: id, [WHITE]: id, [BLUE]: id }`)
  - `this.traitStates[player]` (`createInitialTraitState()`, `engine.js`):
    `{ boxPickupCount: 0, fastMoveCount: 0, fastRewardCount: 0, firstRareUsed: false, destroyedByOpponentCount: 0, revengeRewardCount: 0, starterPackGranted: false }`
  - `this.traitNextTurnBonusSec`

| ID | 아이콘 / 이름 | 실제 효과 설명 | 관련 변수 / 트리거 위치 (`engine.js`) |
|---|---|---|---|
| `overclock_master` | ⚙️ 빠른 강화 | 오버클럭 슬롯 강화 필요 턴 `-2`턴 감소 (5턴→3턴, 보물 창고 3턴→**2턴** · 최소 2턴 하한 보장) | `getOverclockChargeTurns(player)` |
| `treasure_hunter` | 🧲 상자 보너스 | `?` 상자를 **2회** 먹을 때마다 빈 슬롯에 아이템 1개 추가 지급 (두 슬롯 모두 찼으면 다음 턴 `+10초` 보너스) | `_grantBoardItemPickup()`, `traitStates[p].boxPickupCount`, `_addTraitNextTurnTimeBonus(p, 10)` |
| `survivor` | 🛡️ 돌 지키기 | 안전지대 축소 시 자동 삭제되는 내 오래된 돌 수가 `2개 → 1개`로 감소 | `_removeOldestStones()` |
| `speed_striker` | ⚡ 빠른 손 | **10초 이내** 착수를 3회 할 때마다 빈 슬롯에 일반 등급 아이템 1개 획득 (**최대 2회**) | `placeStone()`, `traitStates[p].fastMoveCount`, `fastRewardCount` |
| `starter_pack` | 🎁 시작 보급 | 대국 시작 즉시 일반 슬롯에 일반 등급(`common`) 아이템 1개 지급 | `applyTraitStartEffects()`, `setPlayerTrait()` |
| `overload_guard` | 🔋 폭주 방지 | 오버클럭 슬롯 아이템이 `10턴`을 초과해도 과부하 변이하지 않고 강화 상태 영구 유지 | `getOverclockStatus()`, `_tickOverclockSlots()` |
| `first_rare` | 💎 첫 상자 대박 | 게임 중 **처음 먹는 `?` 상자**에서 비신화 아이템 1종을 **오버클럭 슬롯에 즉시 강화 완료 상태**로 지급 (이미 오버클럭 슬롯이 차 있으면 일반 슬롯에 `instantOverclock: true`로 지급해 발동 시 강화 적용) | `_grantBoardItemPickup()`, `traitStates[p].firstRareUsed`, `_rollNonMythicItemType()` |
| `extra_time` | ⏳ 시간 여유 | 매 내 차례 기본 제한 시간 `+10초` (`20초 → 30초`) | `getTurnTimeLimitSec()` |
| `revenge_supply` | 🔥 반격 보급 | 상대 아이템으로 내 돌이 **3개** 부서질 때마다 빈 슬롯에 아이템 1개 지급 (**횟수 제한 없이 무제한 발동**) | `_recordDestroyedStone()`, `traitStates[p].destroyedByOpponentCount`, `revengeRewardCount` |

---

## 6. 온라인 멀티플레이 (`server.js`), 타이머·페널티, 전적 통계 (`stats_store.js`)

### 6.1 서버 다중 방 구조 (`Omok/server.js`)
- **다중 방 맵(`rooms = new Map()`, `socketToRoom = new Map()`):**
  - `generateRoomCode()`로 혼동 문자(`0/O/1/I`)를 제외한 **5자리 대문자 영숫자 방 코드**를 발급하며 `createRoom()`으로 방 인스턴스를 생성한다. 공개방(`isPublic === true`)은 로비 목록 노출용 불투명 식별자 `publicId` (`pub_...`)를 별도 발급하며, `getPublicRoomList()` 응답은 `{ publicId, title, mapType, playerCount, maxPlayers }`만 반환해 방 입장 전 5자리 `roomCode` 노출을 차단한다.
  - 방 객체 주요 상태: `code`, `isPublic`, `createdAt`, `phase` (`'waiting' | 'card_draw' | 'playing' | 'finished'`), `hostSocketId`, `slots` (`{ [BLACK], [WHITE], [BLUE] }`), `spectators` (`Map`), `scores`, `difficulty`, `mapOption` / `activeMapId`, `traitsEnabled`, `eventSeq`, `lastEvent`, `chatHistory` (최대 80건, 방별 격리 `io.to(room.code)` 전송, 전송 쿨다운 1000ms), `aiTimer`, `turnTimer`, `turnDeadline`, `turnStartedAt`, `turnDurationMs`.
- **선공·특성 카드 뽑기 (`card_draw`):**
  - `startOnlineCardDraw(room)` → 12초(`deadline = Date.now() + 12000`) 동안 `deck = shuffleArray([1, 2, 3])`, `traitDeck = drawRandomTraits(3)` 배치.
  - 미선택 슬롯은 타임아웃 시 `assignRemainingDrawCardsAuto()`로 자동 할당 → `revealOnlineCardDraw(room)` 공개 → `finishOnlineCardDrawAndStart(room)`로 게임 개시.
- **방 개수 제한 및 유령방 자동 정리 (`validateRoomCreation`, `scheduleWaitingIdleTimer`, `expireIdleWaitingRoom`):**
  - `MAX_TOTAL_ROOMS = Number(process.env.MAX_TOTAL_ROOMS) || 250`: 전체 방 상한 도달 시 생성 거절 (`max_total_rooms`).
  - `MAX_WAITING_PUBLIC_ROOMS = Number(process.env.MAX_WAITING_PUBLIC_ROOMS) || 20`: 대기(`waiting`) 상태 공개방이 20개 이상이면 공개방 생성 거절 (`max_waiting_public_rooms`, 비공개 방은 제한 제외).
  - `MAX_WAITING_PUBLIC_ROOMS_PER_IP = Number(process.env.MAX_WAITING_PUBLIC_ROOMS_PER_IP) || 2`, `ROOM_CREATE_COOLDOWN_MS = Number(process.env.ROOM_CREATE_COOLDOWN_MS) || 5000`: 클라이언트 IP(`x-forwarded-for` 첫 번째 값 또는 `socket.handshake.address`) 기준 5초 이내 재요청(`create_cooldown`) 및 동일 IP 대기 공개방 2개 초과(`ip_waiting_limit`) 차단.
  - `WAITING_ROOM_IDLE_TTL_MS = Number(process.env.WAITING_ROOM_IDLE_TTL_MS) || (10 * 60 * 1000)`: `waiting` 상태로 10분 이상 게임이 시작되지 않으면 모든 타이머 해제 후 대기 클라이언트에게 `room_expired` 전송, 방 삭제 및 공개방 목록 즉시 갱신(`startOnlineCardDraw` 진입 시 타이머 즉시 `clearTimeout`).
- **방장 자동 위임 · 패킷 도배 제한 · 프로덕션 디버그 차단:**
  - 대기실(`waiting`)에서 방장이 이탈하면 `leaveRoom`이 `compactWaitingLobby(room)` 후 `getHostSocketId(room)`로 남아 있는 다음 플레이어에게 방장 권한을 자동 위임하고 `hostChanged` / `newHostNickname` 이벤트를 전파한다.
  - `io.on('connection')` 소켓 미들웨어(`socket.use`)에서 카테고리별 슬라이딩 윈도우 Rate Limit(`checkSocketRateLimit`: `lobby` 4회/초, `room_ctrl` 5회/초, `gameplay` 10회/초, `chat` 2회/초)을 적용하고, `NODE_ENV=production`일 때 `DEBUG_EVENT_PATTERN` 치트/디버그 이벤트를 즉시 차단(`debug_disabled_in_prod`)한다. (`GET /api/config`로 `isProduction` 플래그 제공)
- **이탈 AI 대리 및 재접속 복구 (`leaveRoom`, `disconnect`, `joinRoom`):**
  - `card_draw` 또는 `playing` 중 플레이어 연결이 끊어지면 `isAI: true, isDisconnectedAI: true`로 전환해 AI가 대신 둔다.
  - 재입장 시 `findDisconnectedReclaimColor(room, clientId, requestedRawNickname)`가 **1순위 `clientId` 일치**, **2순위 `originalNickname`/`baseNickname` 일치** 순으로 슬롯을 복구한다. 모든 인간 플레이어와 관전자가 나가면 `destroyRoomIfEmpty(room)`로 타이머 정리 후 `rooms.delete(room.code)` 실행 및 공개방 목록을 갱신한다.

### 6.2 Socket.IO 이벤트 명세
| 방향 | 이벤트명 | 주요 페이로드 / 동작 |
|---|---|---|
| C → S | `list_rooms` | 공개방 요약 목록 요청 (`rooms_update` 응답, REST `GET /api/rooms`도 제공) |
| C → S | `create_room` | `{ nickname, clientId, isPublic, mapOption, difficulty, traitsEnabled }` — 5자리 코드 방 생성 후 자동 입장 |
| C → S | `join_room` | `{ roomCode, nickname, clientId }` — 5자리 방 코드로 입장(또는 재접속 복구/관전) |
| C → S | `joinPublicRoom` | `{ publicId, nickname, clientId }` — 로비 공개방 목록에서 `isPublic && phase === 'waiting'` 방에만 입장 |
| C → S | `quick_join` | `{ nickname, clientId, mapOption, difficulty, traitsEnabled }` — 대기 중인 공개방 즉시 입장(없으면 새 공개방 자동 생성) |
| C → S | `leave_room` | 현재 방 퇴장(`left_room` 응답), 빈 방이면 자동 정리 |
| C → S | `join_game` | 하위 호환 이벤트 (`roomCode` 유무에 따라 `join_room` 또는 `quick_join` 위임) |
| C → S | `start_online_game` | 호스트 전용 (`waiting`, 최소 2명 인간 필요) — `startOnlineCardDraw(room)` 진입 |
| C → S | `restart_online_game` | 호스트 전용 (`finished`) — 재대국 카드 뽑기 시작 |
| C → S | `pick_draw_card` | `{ cardIdx }` (0~2) — 카드 선택 |
| C → S | `set_online_difficulty` | `{ difficulty }` — 대기실 호스트 AI 난이도 변경 |
| C → S | `set_online_map` | `{ mapOption }` — 대기실 호스트 맵 선택 (`MAP_SELECT_IDS`) |
| C → S | `set_online_trait_mode` | `{ enabled }` — 대기실 호스트 특성 모드 토글 |
| C → S | `reset_online_scores` | 호스트 전용 점수판 초기화 |
| C → S | `place_stone` | `{ r, c }` — 일반 착수 |
| C → S | `place_bonus_stone` | `{ r, c }` — 왕관 승부 보너스 지정 착수 |
| C → S | `select_swap_own` | `{ r, c }` — `swap` 1단계 내 돌 선택 |
| C → S | `select_laser_anchor` | `{ r, c }` — `line_laser` 기준 칸 선택 |
| C → S | `select_force_first` | `{ r, c }` — 강화 `force_target` 1번 타겟 선택 |
| C → S | `select_item_step` | `cataclysm_swap` 1단계 / 다단계 아이템 중간 선택 처리 (`intermediateMoves` 브로드캐스트) |
| C → S | `apply_item` | 조준 대기 중인 `pendingItem` 최종 확정 (`applyPendingItem`) |
| C → S | `transfer_to_overclock` | 일반 슬롯 → 오버클럭 슬롯 단방향 투입 |
| C → S | `activate_held_item` | `{ slot: 'normal' \| 'overclock' }` — 보유 아이템 발동 |
| C → S | `cancel_pending_item` | 조준 대기 중인 보유 아이템 취소 (`cancelPendingItem`) |
| C → S | `chat_message` | `{ text, kind }` (`'text' \| 'emote'`, 1초 쿨다운, 160자 제한, 해당 방 소켓에만 전송) |
| C → S | `disconnect` | 이탈 시 대기실 정리·빈 방 삭제 또는 AI 대리 전환 |
| S → C | `rooms_update` | `{ rooms, waitingPublicCount, maxWaitingPublicRooms }` — 공개방 목록 및 대기 공개방 수량 실시간 브로드캐스트 |
| S → C | `room_expired` | `{ roomCode, reason, message }` — 대기 10분 초과 유령방 자동 정리 안내 |
| S → C | `join_accepted` | `{ roomCode, isPublic, nickname, assignedColor, isSpectator, reclaimed, chatHistory }` |
| S → C | `left_room` | `{ roomCode }` — 방 퇴장 확인 |
| S → C | `state_update` | `getStateForPlayer(room, ...)` 결과 (방 코드·공개 여부·마스킹 완료 전체 상태 + 타이머 + `forcedAlert`) |
| S → C | `action_error` | `{ reason, message }` — 유효성/권한/방 코드 오류 안내 |
| S → C | `chat_message` | `{ id, senderColor, senderName, isSpectator, kind, text, ts }` (`io.to(room.code)`) |

### 6.3 턴 타이머, 휴식 스킵 및 시간 페널티
1. **제한 시간 계산 (`getTurnTimeLimitSec(player)` — `engine.js`):**
   - `lastStandTimePenaltyRounds[player] > 0 && moveCount >= _lastStandPenaltyStartTurn[player]`가 참이면 다른 가감치를 덮어쓰고 즉시 **`LAST_STAND_TIME_LIMIT_SEC` (8초)** 반환.
   - 그 외에는 `TURN_TIME_LIMIT_SEC`(**20초**) 기준:
     - `+ 10초` (`extra_time` 특성 보유 시 → `30초`)
     - `+ traitNextTurnBonusSec[player].extraSec` (`treasure_hunter` 풀슬롯 보상 등)
     - `+ turnTimeBonuses[player].extraSec` (`reverse_turn` 강화: 시전자 `+10초` `REVERSE_BONUS_SEC`, 상대 `-8초` `REVERSE_PENALTY_SEC`, 5바퀴 `REVERSE_BONUS_ROUNDS = 5`)
     - `- turnTimePenalties[player].penaltySec` (`mimic_box` 빈손 함정 `-8초` `MIMIC_TIME_PENALTY_SEC`)
   - 최종 반환값 하한은 **`Math.max(5, total)`**(최소 5초)이다.
2. **서버 타임아웃 & 연속 2회 AI 자동 대행 (`executeServerTimeoutMove`):** `room.turnDeadline` 만료 시 보너스 착수/대기 중 아이템/일반 착수를 서버가 자동 처리한다. 한 플레이어에게 연속 `CONSECUTIVE_TIMEOUT_AI_LIMIT`(**2회**) 시간 초과가 누적되면(정상 착수·아이템 조작 시 0으로 초기화) 해당 슬롯을 AI 봇 자동 대행(`isAI: true, isDisconnectedAI: true`)으로 전환하고 기존 소켓을 관전자로 이동하며 방장이었던 경우 다음 플레이어에게 방장을 위임한다. (`timeoutAiReplaced` 브로드캐스트)
3. **휴식(턴 스킵) 루프 (`skipNextTurnPlayers` — `engine.js` `_finishTurn`):**
   - `overdrive_leap`(비강화) 발동 시 `skipNextTurnPlayers[player] = true`가 설정된다.
   - `_finishTurn`에서 `nextPlayer`를 순회할 때 `while (this.skipNextTurnPlayers[nextPlayer] && guard < this.playerCount)` 루프로 플래그를 소진하고 자동 휴식 로그를 남긴 뒤 다음 활성 플레이어로 넘긴다.

### 6.4 전적 통계 (`Omok/stats_store.js` & HTTP REST API)
- **REST 엔드포인트 (`server.js` Express 라우트 핸들러):**
  - `GET /api/match-stats`: 현재 집계(`getBalanceSummary()`) JSON 반환
  - `POST /api/match-stats`: `{ record }` 또는 `{ records: [...] }` 수신 후 `recordMatchRecord()` / `recordMatchBatch()` 호출
- **저장 파일 (`Omok/stats/`):**
  - `match-history.jsonl`: `normalizeRecord`를 거친 대국 1건당 1줄 JSONL 누적 (`id` 기준 중복 방지)
  - `balance-summary.json`: 총 판수, 평균·중앙·최소·최대 턴수, 색깔별(`black/white/blue/draw`), 승리유형별(`byWinType`), 모드별(`online/ai/local/watch`), 맵별(`byMap`), 특성별(`byTrait`), Top 15 아이템(`topItems`), 최근 20판(`recentMatches`) 요약
  - `balance-summary.md`: 위 JSON 데이터를 마크다운 표 리포트로 렌더링(`renderMarkdown`)
- **참고 (코드 실구현 동작):** `normalizeRecord`(`stats_store.js`)의 `winType` 허용 목록은 `['five', 'double_four', 'decision', 'draw']`이므로, `crown_gambit` 4목 각성 승리(`'four'`)가 기록으로 들어올 경우 현재 `'five'`로 정규화되어 집계된다.
