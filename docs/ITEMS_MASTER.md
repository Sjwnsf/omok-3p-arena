# 오목 아이템·알림·도감·AI 마스터 레퍼런스 (`ITEMS_MASTER.md`)

> **최종 동기화:** 2026-12-01 · 최근 반영: 1~3단계 대개편(오버클럭 5/3/10·`first_rare` 즉시 강화·기존 6종 아이템 개편·`cross_annihilate` 삭제·`calamity_doom` 신설·안개 숲 유령 분신 및 용암 지대 `3×3` 1곳 인접 소각 반영) 기준 56종 전수 동기화  
> 본 문서는 `Omok/engine.js`, `Omok/app.js`, `Omok/index.html`, `Omok/style.css`, `Omok/codex-presets.js`의 **실제 최신 구현(총 56종 아이템)**과 100% 일치하도록 작성한 기준 문서다.  
> **주의:** `Omok/_archive/` 내 구버전 문서(구 스펙·폐기된 UI 기준 등)는 참조하지 않는다.

---

## 1. 2칸 인벤토리, 오버클럭 및 턴 소모(`freeAction`) 규칙

### 1.1 2칸 슬롯 구조 및 자동 투입·교체 (`Omok/engine.js`)
각 플레이어(`BLACK=1`, `WHITE=2`, `BLUE=3`)는 2개의 독립 슬롯을 가진다:
- **일반 슬롯 (`this.heldItems[player]`):** 즉시 사용하거나 빈 오버클럭 슬롯으로 수동 투입할 수 있는 기본 슬롯 (`{ type, acquiredTurn, fallbackType, instantOverclock }`).
- **오버클럭 슬롯 (`this.overclockItems[player]`):** 숙성 전용 슬롯 (`{ type, acquiredTurn, insertedTurn, mutated }`).
  - `transferHeldToOverclock(player)`로 일반 슬롯에서 **단방향 수동 투입** 가능 (투입 후 **반출/교체 불가**; `instantOverclock: true` 아이템 투입 시 즉시 강화 완료 처리).
  - **신화(`mythic`) 등급 투입 불가** (`reason: 'mythic_not_allowed'`).
  - 이미 오버클럭 슬롯이 차 있으면 투입 불가 (`reason: 'overclock_occupied'`).
- **`?` 상자 획득 시 자동 배분 (`_grantBoardItemPickup`):**
  1. **신화(`mythic`) 등급 획득 시:** 오버클럭 슬롯을 우회하고 무조건 **일반 슬롯**에 저장한다(기존 일반 슬롯이 차 있으면 교체).
  2. **`first_rare` 첫 `?` 상자 특례:** 비신화 아이템 1종을 **빈 오버클럭 슬롯에 즉시 강화 완료 상태**(`insertedTurn = moveCount - chargeTurns`)로 지급한다. 이미 오버클럭 슬롯이 차 있으면 일반 슬롯에 **`instantOverclock: true`** 플래그를 부여해 지급하며, 발동 시 오버클럭 강화 효과가 적용된다.
  3. **일반 슬롯이 비어 있음:** **일반 슬롯**에 저장한다.
  4. **일반 슬롯은 차 있고 오버클럭 슬롯이 비어 있음 (비신화):** 별도 조작 없이 **오버클럭 슬롯에 자동 투입**(`insertedTurn: moveCount`)된다.
  5. **두 슬롯이 모두 차 있음:** 잠긴 오버클럭 슬롯은 그대로 유지하고 **일반 슬롯을 교체**한다.

### 1.2 오버클럭 숙성·폭주 변이 공식
| 함수 / 상수 | 기준 값 | 설명 |
|---|---|---|
| `OVERCLOCK_CHARGE_TURNS` | `5`턴 | 기본 오버클럭 강화 완료 턴 수 |
| `TREASURE_OVERCLOCK_CHARGE_TURNS` | `3`턴 | `treasure_vault`(보물 창고) 맵에서의 강화 필요 턴 수 |
| `getOverclockChargeTurns(player)` | `5` 또는 `3` (`overclock_master` 보유 시 `-2`, **최소 `2`턴 하한**) | 실제 필요 숙성 턴: 일반 `3`턴, 보물 창고 `2`턴 (`overclock_master` 기준) |
| `OVERCLOCK_OVERLOAD_TURNS` | `10`턴 | 투입 후 10턴 경과 시 폭주 변이 임계치 |
| `_tickOverclockSlots()` | `age >= 10` | `overload_guard` 특성 미보유 시 `rollOverclockMutationType(oldType, activeMapId)`를 호출해 **비신화 변수기(`chaos`) 풀**(활성 맵 전용 변수기 포함, 기존 아이템 제외) 중 **균등 무작위 1종**으로 기본 상태(`mutated: true`) 강제 변이 (`overclockItems[p]` 교체) |
| `getOverclockStatus(player)` | `{ empty, stage, age, chargeTurns, overloadGuarded, turnsToCharge, turnsToOverload, isCharged, isOverloadWarning, mutated, item }` | `stage`는 `'empty' \| 'charging' \| 'charged' \| 'mutated'` |

### 1.3 턴 소모 (`freeAction`) 판정 규칙
아이템의 0턴(차례 유지 — 발동 후 동일 턴에 정상 착수 1회 진행) 여부는 `ITEM_META[id].freeAction` 표시 외에 실제 실행 경로 두 곳(`_activateResolvedItem` / `applyPendingItem`)에서 결정된다.

1. **즉시 발동 0턴 (`_activateResolvedItem` → `_executeInstantItem`):**
   - `reverse_turn`, `golden_duplicator`, `last_stand`, `all_in_dice`, **`calamity_doom`** (단, `all_in_dice`로 즉시 승리하거나 합법 빈칸이 없으면 턴 종료)
   - 비강화 `drop_joker` (**주의:** 오버클럭 `drop_joker`는 지정 착수로 전환되며 **1턴 소모**)
   - 비강화 `fog_peek` (오버클럭 `fog_peek`는 아래 `isFreeActionItem`으로 0턴 유지)
   - 판 위 `?` 상자가 0개일 때의 `mimic_box` (기본 무작위 투하, 또는 가짜 돌 빈칸 없는 강화 잠복 예약)
   - ※ **`slot_shift`:** 일반·오버클럭 단독 발동 모두 **기본 1턴 소모**이며, **`bonusFreeAction`**(강화 `copy_item`·강화 `steal_item`으로 복제/강탈 발동)이 붙고 합법 빈칸이 있을 때만(`Boolean(bonusFreeAction) && _hasAnyLegalMoveFor(player)`) 차례를 유지한다. (참고: AI 판단 헬퍼 `chooseAIHeldItemSlot`의 `isFreeMeta`에서는 오버클럭 `slot_shift`를 우선 사용 후보로 취급)
2. **조준 발동 0턴 (`applyPendingItem` 내 `isFreeActionItem`):**
   - **상시 0턴 (20종):** `barrier_3x3`, `swap`, `sanctuary`, `absolute_domain`, `landmine`, `enemy_of_enemy`, `tricolor_cycle`, `smoke_bomb`, `fog_peek`, `open_fissure`, `treasure_magnet`, `time_lock`, `shield_breaker`, `chain_curse`, **`spreading_ember`**, `ice_slide`, **`telekinesis`**, `mimic_box`, `assassinate_pact`, `cataclysm_swap`
   - **오버클럭 시 0턴 전환 (6종):** `meteor_sacrifice`, `afterimage_revive`, `destroy_place`, `mirror_flip`, `call_thundercloud`, `gust_blow`
   - **보너스 프리액션 (`bonusFreeAction`):** 강화 `copy_item`·강화 `steal_item`으로 복제/강탈 발동 시 대상 아이템과 무관하게 0턴 유지
3. **핵심 예외 / 안전장치:**
   - **`force_target`(강제 착수)은 `freeAction: false`(1턴 소모)** 이다. (단, 강제 착수에 걸린 상대도 보유 아이템을 사용할 수 있으며, 0턴 아이템 사용 시 강제 착수는 유지되고 1턴 소모 아이템 사용 시 턴 종료와 함께 강제 착수가 소진됨)
   - **`fake_stone`(가짜 돌 심기)은 `freeAction: false`(1턴 소모)** 이다.
   - 0턴 아이템이라도 효과 결과로 **즉시 승리**하거나, 효과 적용 후 시전자에게 합법 빈칸이 0개이면(`!this._hasAnyLegalMoveFor(player)`, `applyPendingItem`) 자동으로 턴을 종료(`isFreeActionItem = false`)해 소프트락을 방지한다.

---

## 2. 페이즈별 가중치, 등급 해금 및 드랍 알고리즘

### 2.1 상자 스폰 및 등급 해금 상수
- `INITIAL_ITEM_SPAWN_COUNT = 3` (게임 시작 시 초기 `?` 상자 3개 배치)
- `ITEM_SPAWN_INTERVAL = 4` (`treasure_vault` 맵: `TREASURE_ITEM_SPAWN_INTERVAL = 3`)
- `ITEM_SPAWN_BATCH_COUNT = 2` (스폰 주기마다 2개씩 배치)
- `MAX_BOARD_ITEMS = 4` (`treasure_vault` 맵: `TREASURE_MAX_BOARD_ITEMS = 8`)
- `RARE_UNLOCK_TURN = 9` (9수 이상부터 희귀 `rare` 해금)
- `MYTHIC_UNLOCK_TURN = 15` (15수 이상부터 신화 `mythic` 해금)
- `MYTHIC_CATEGORY_CHANCE = 0.10` (**10% 독립 추첨** — 신화 5종의 가중치가 모두 `5`로 동일하므로 **각 2.0%** 균등 확률)
- `MAP_EXCLUSIVE_ITEM_CHANCE = 0.25` (맵 활성 시 비신화 풀에서 **25%** 확률로 해당 맵 전용 2종 중 추첨)

### 2.2 페이즈별 카테고리 가중치 (`ITEM_PHASE_CONFIG`, `getItemPhaseForTurn(moveCount)`)
| 페이즈 | 적용 턴 | 라벨 | 방어기 (`defense`) | 공격기 (`attack`) | 변수기 (`chaos`) | 이동기 (`move`) |
|---|---|---|---:|---:|---:|---:|
| Phase 1 | `0 ~ 8`수 | 초반 포석 | `40` | `35` | `20` | `5` |
| Phase 2 | `9 ~ 20`수 | 중반 대혼란 | `15` | `35` | `35` | `15` |
| Phase 3 | `21+`수 | 후반 결전 | `5` | `40` | `20` | `35` |

### 2.3 동적 추첨 파이프라인 (`rollDynamicItemType`, `_grantBoardItemPickup`)
1. **특별 상자 선분기 (`_grantBoardItemPickup`):**
   - `first_rare` 특성 보유자의 **생애 첫 `?` 상자**는 `firstRareUsed = true`와 함께 `_rollNonMythicItemType()`(비신화 1종)으로 추첨해 빈 오버클럭 슬롯에 즉시 강화 완료 상태로 지급한다(오버클럭 슬롯 점유 시 일반 슬롯 `instantOverclock: true`).
   - `pandora_drop`(판도라의 투하)으로 스폰된 상자는 `forcedTiers: ['common', 'tactical', 'rare']` 풀에서 `ITEM_DROP_WEIGHTS` 기반 가중 추첨.
2. **일반 동적 추첨 (`rollDynamicItemType(moveCount, poolTypes, mapId)`):**
   - `isItemUnlockedAtTurn(t, moveCount)`로 현재 턴 해금 아이템 필터링.
   - `moveCount >= 15`이고 신화 풀이 비어 있지 않으면 `Math.random() < 0.10` 독립 판정 → 신화 5종(`weight = 5` 동일) 중 가중 추첨(개당 2.0%).
   - 미당첨 시 비신화 해금 풀을 분리하고, `activeMapId !== 'none'`이면 `Math.random() < 0.25` 판정 → 해당 맵 전용 2종 중 `ITEM_DROP_WEIGHTS` 기반 추첨.
   - 공용 비신화 풀(`exclusiveMap` 없음)에서 현재 페이즈 가중치(`ITEM_PHASE_CONFIG[phase].weights`)로 **카테고리를 먼저 추첨**한 뒤, 선택된 카테고리 내 아이템의 `ITEM_DROP_WEIGHTS` 가중치로 최종 1종 결정.

---

## 3. 전체 56종 아이템 마스터 표 (공용 46종 + 맵 전용 10종)

> 등급 표기: `일반(common)` · `전술(tactical)` · `희귀(rare)` · `신화(mythic)`  
> 턴 소모 표기: `0턴` = 발동 후 정상 착수 계속 / `1턴` = 발동 즉시 턴 종료 / `조건부` = 오버클럭 시 0턴 등 조건 명시

### 3.1 방어기 공용 12종 (`defense`, 공용 12 + 맵 전용 3 = 총 15종)
| ID | 이름 (아이콘) | 등급 | 가중치 | 턴 소모 | 단계 | 기본 효과 | 오버클럭 강화 효과 | 특수 판정 / 비고 |
|---|---|---|---:|---:|---:|---|---|---|
| `barrier_3x3` | 3×3 봉인 (🔒) | 일반 | 14 | 0턴 | 1 | 5×5 구역을 `BARRIER_TURNS = 6`턴간 착수 금지 봉인 (`barriers`) | `BARRIER_OVERCLOCK_TURNS = 9`턴 | 차례 유지 |
| `stone_wall` | 돌벽 세우기 (🧱) | 일반 | 13 | 1턴 | 2 | 빈칸 2곳에 `WALL_TURNS = 9`턴간 모든 효과 면역 바위벽(`WALL=5`) 설치 | 빈칸 **3곳** + `WALL_OVERCLOCK_TURNS = 15`턴 | 착수·파괴·이동 면역 |
| `temp_shield` | 방패 돌 (🛡️) | 전술 | 11 | 1턴 | 1 | `SHIELD_STONE_TURNS = 12`턴간 모든 효과 면역 돌 배치. 만료 시 일반 돌로 전환 | `SHIELD_STONE_OVERCLOCK_TURNS = 15`턴 | 5목 연결 가능, `SHIELD_CRACK_TURNS = 3` 균열 경고 |
| `sanctuary` | 성역 선포 (⛪) | 전술 | 10 | 0턴 | 1 | 3×3 구역에 `SANCTUARY_TURNS = 3`턴간 **이후 발생하는** 모든 효과 면역 성역 생성 (기존 장판 정화 없음) | `SANCTUARY_OVERCLOCK_TURNS = 6`턴 | 차례 유지 |
| `double_place` | 두 번 두기 (✌️) | 희귀 | 8 | 1턴 | 2 | 가로·세로 **4칸 이상** 간격으로 내 돌 2개 연속 착수 | 최소 간격 **1칸**으로 완화 | **즉시 5목 불가** |
| `absolute_domain` | 절대 영토 (👑) | 신화 | 5 | 0턴 | 1 | 내 돌 중심 3×3 내 상대 돌 8개 전부 밀어내기(막히면 파괴) + 아군 면역 + 빈칸 `DOMAIN_ZONE_TURNS = 9`턴 전용 영토 생성 | *(신화: 오버클럭 불가)* | 위험구역 경계 통과 밀기 가능 |
| `time_lock` | 시간 고정 (🕰️) | 일반 | 12 | 0턴 | 2 | 내 돌 최대 2개에 자동 삭제 영구 방지 + `TIME_LOCK_TURNS = 9`턴 이동·색변화 차단 | 최대 **3개** 선택 + **파괴 1회 방어막** 추가 | 방어막 발동 시 중앙 팝업 |
| `guardian_decoy` | 수호 대리석 (🫧) | 일반 | 12 | 1턴 | 1 | `GUARDIAN_TURNS = 9`턴간 4×4 보호 구역 생성. 구역 내 내 돌 공격받으면 수호 대리석이 대신 파괴 (불길 차단) | `GUARDIAN_OVERCLOCK_TURNS = 12`턴 | 대신 파괴 시 중앙 팝업 |
| `thorn_stone` | 가시 방패 돌 (🛡️) | 전술 | 11 | 1턴 | 1 | `THORN_TURNS = 9`턴 유지. 상대가 파괴·변환 시도 시 1회 방어 + 공격자 돌 1개 반격 파괴 | `THORN_OVERCLOCK_TURNS = 12`턴 + 반격 시 **2개** 파괴 | 반격 시 중앙 팝업 |
| `afterimage_revive` | 잔상 복원 (✨) | 희귀 | 8 | 1턴<br>(강화 0턴) | 1 | 최근 `AFTERIMAGE_HISTORY_TURNS = 6`턴 내 사라진 내 돌 1개 복원 + `AFTERIMAGE_IMMUNITY_TURNS = 6`턴 파괴 면역 | 복원 후 **바로 1번 더 착수 (`0턴`)** | **즉시 5목 불가** |
| `blood_oath` | 피의 맹세 (🩸) | 전술 | 10 | 1턴 | 3 | 내 돌 **2개**를 스스로 희생해 내 돌 **1개**에 영구 완전 면역 부여 | 희생 **1개**로 감소 + 영구 면역 대상 **2개** | `permanentFullImmunity` (파괴·이동·변환·자동삭제 모두 차단), 희생 시 `chain_curse` 동반 파괴 트리거 연동 |
| `last_stand` | 배수의 진 (🏰) | 희귀 | 8 | 0턴 | 0 | 반대 슬롯 아이템 소멸 + 1바퀴 동안 제한시간 `LAST_STAND_TIME_LIMIT_SEC = 8초` 압축 대신, `LAST_STAND_IMMUNITY_TURNS = 6`턴 내 모든 돌 밀림·변환 면역 | 제한시간 페널티 **삭제** + `LAST_STAND_OVERCLOCK_IMMUNITY_TURNS = 9`턴 | 즉시 발동 |

### 3.2 공격기 공용 10종 (`attack`, 공용 10 + 맵 전용 2 = 총 12종)
| ID | 이름 (아이콘) | 등급 | 가중치 | 턴 소모 | 단계 | 기본 효과 | 오버클럭 강화 효과 | 특수 판정 / 비고 |
|---|---|---|---:|---:|---:|---|---|---|
| `force_target` | 강제 착수 (🎯) | 전술 | 13 | **1턴** | 1 | 다음 상대가 둘 빈칸 1곳 지정 후 턴 종료 (`forcedTargets`) | 다음 상대 + 그 다음 상대 **총 2명** 지정 | **지정된 상대도 아이템 사용 가능** (0턴 유지 · 1턴 소진) |
| `destroy_place` | 부수고 두기 (💥) | 전술 | 12 | 1턴<br>(강화 0턴) | 1 | 상대 일반 돌 1개 파괴 후 그 자리에 즉시 착수 | 발동 후 **턴 소모 제거 (`0턴`)** | **즉시 5목 불가**, 4-3 허용 |
| `bomb_stone` | 폭탄 돌 두기 (💣) | 전술 | 11 | 1턴 | 1 | 5목 연결 가능한 폭탄 돌 착수, `BOMB_FUSE_TURNS = 5`턴 뒤 자폭해 주변 3×3 일반 돌 파괴 | 타이머 `BOMB_OVERCLOCK_FUSE_TURNS = 3`턴 단축 + 자폭 범위 **4×4** 확대 | 즉시 5목 가능, 자폭 시 중앙 팝업 |
| `line_laser` | 직선 레이저 (☄️) | 희귀 | 8 | 1턴 | 2 | 선택 축(`LASER_AXES`) **1줄** 폭 일반 돌 파괴 + `LASER_BURN_TURNS = 6`턴 화염 장판(`burnedCells`) | **3줄 폭** 확대 + `LASER_OVERCLOCK_BURN_TURNS = 9`턴 | 가로/세로/대각선 2종 선택 |
| `calamity_doom` | 재앙의 심판 (☄️) | 신화 | 5 | **0턴** | 0 | `CALAMITY_DOOM_TURNS = 9`턴 동안 매 턴 종료 시 **모든 면역·방어를 무시**하고 안전지대 내 무작위 상대 실제 돌 1개(가짜 돌 제외) 직격 파괴 (`calamityEffects`) | *(신화: 오버클럭 불가)* | 즉시 발동·차례 유지, 발동 시 중앙 팝업(`gold`), 매 턴 파괴 시 Canvas 직격 이펙트(`renderCalamityStrikeLayer`) |
| `shield_breaker` | 파쇄 망치 (🔨) | 일반 | 12 | 0턴 | 1 | 방어·보호가 걸린 칸 1곳의 보호 효과를 무시하고 파괴 후 정상 착수 | 중심 **3×3** 내 모든 방어·보호 일괄 해제 | 차례 유지 |
| `chain_curse` | 사슬 저주 (⛓️) | 전술 | 10 | 0턴 | 2 | 상대 돌 **2개**를 `CHAIN_CURSE_TURNS = 9`턴간 결속(`chainedGroups`). 하나가 파괴·변환(`meteor_sacrifice`/`blood_oath`/`all_in_dice` 실패 포함, 이동 제외)되면 나머지 동반 파괴 | 최대 **3개** 묶기 + 부서진 빈칸(트리거+동반 파괴 칸) 정확히 `CHAIN_SEAL_TURNS = 3`턴 봉인 | 중복 사슬 금지(`_hasDuplicateChainGroup`), `guardian_decoy`/`thorn_stone` 방어 적용(`_interceptAttackTargets`), 가짜 돌 결속 시 가짜 돌 발각·소멸 및 사슬 즉시 파쇄(추가 보상 없음), 안개·연막 숨김 돌 선택 불가(`isStoneHiddenByFogFor`), 동반 파괴 시 중앙 팝업 |
| `spreading_ember` | 번지는 불씨 (🔥) | 희귀 | 8 | **0턴** | 1 | 지정 빈칸에 `EMBER_TURNS = 6`턴간 불씨(`embers`) 설치 · **불씨 위 착수 불가** + 매 턴 종료 시 **인접 8방향** 일반 돌 1개 소각 | `EMBER_OVERCLOCK_TURNS = 9`턴 유지 | 차례 유지, `canPlace` `'ember'` 차단, 8방향 소각 시 중앙 팝업 |
| `meteor_sacrifice` | 자폭 유성 (☄️) | 희귀 | 8 | 1턴<br>(강화 0턴) | 1 | 내 돌 1개를 희생해 중심 **3×3**의 모든 돌(면역·방어 포함)과 장판 일괄 소멸 | 폭발 범위 **5×5** 확대 + **직후 1회 추가 착수 (`0턴`)** | 면역/방패 관통 파괴, `chain_curse` 동반 파괴 트리거 연동 |
| `assassinate_pact` | 암살 계약 (🗡️) | 전술 | 10 | 0턴 | 2 | 상대 **2명**에게 아이템 지급(보유 시 1등급 상승)하는 대신 상대 돌 **2개** 즉시 파괴 | 보상 대상 무작위 **1명** 축소 + 부순 칸 `ASSASSINATE_SEAL_TURNS = 3`턴 봉인 | **즉시 5목 불가** · 차례 유지 |

### 3.3 이동기 공용 8종 (`move`, 공용 8 + 맵 전용 2 = 총 10종)
| ID | 이름 (아이콘) | 등급 | 가중치 | 턴 소모 | 단계 | 기본 효과 | 오버클럭 강화 효과 | 특수 판정 / 비고 |
|---|---|---|---:|---:|---:|---|---|---|
| `shockwave` | 충격파 (🌊) | 일반 | 14 | 1턴 | 1 | 지정 칸 인접 8방향 돌을 바깥으로 1칸 밀어냄 (막히면 2칸 뒤 도약) | 작용 반경 **인접 2칸** 확대 | **위험구역 경계 통과 가능** |
| `magnet_pull` | 자석 끌어당기기 (🧲) | 일반 | 13 | 1턴 | 1 | 지정 빈칸 반경 2칸 내 일반 돌을 중심으로 1칸씩 흡인 | 흡인 반경 **3칸** 확대 | **즉시 5목 돌 제외**, 위험구역 통과 가능 |
| `swap` | 자리 바꾸기 (🔀) | 희귀 | 9 | 0턴 | 2 | 내 돌과 상대 돌 1개 위치 교환 후 정상 착수 | 이동한 내 돌 `SWAP_OVERCLOCK_IMMUNITY_TURNS = 9`턴 이상 효과 면역 | **즉시 5목 불가** |
| `chain_infect` | 연쇄 흡수 (🦠) | 희귀 | 8 | 1턴 | 1 | 선택한 상대 돌 + 상하좌우 연결된 같은 색 돌(최대 **4개**) 내 색으로 흡수 | **인접 8방향** 연결 같은 색 돌 최대 **8개** 흡수 | **즉시 5목 불가** |
| `telekinesis` | 염동력 재배치 (🔮) | 신화 | 5 | **0턴** | 2 | 일반 돌 **최대 3개**를 원하는 빈칸으로 순간 이동 + 이동된 돌 `TELEKINESIS_IMMUNITY_TURNS = 3`턴 효과 면역 후 정상 착수 | *(신화: 오버클럭 불가)* | **즉시 5목 불가 · 차례 유지** |
| `ice_slide` | 빙판 활주 (🛷) | 일반 | 12 | 0턴 | 2 | 내 돌 1개를 한 방향으로 막힐 때까지 직선 활주 | **상대 돌 선택 가능** + **위험구역 바깥 끝까지** 밀기 허용 | **즉시 5목 불가** · 차례 유지 |
| `overdrive_leap` | 과부하 도약 (⚡) | 희귀 | 8 | 1턴 | 2 | **다음 내 차례 1회 자동 휴식(`skipNextTurnPlayers`)** 대신, 이번 턴 빈칸 2곳 연속 착수 | 다음 차례 **휴식 페널티 삭제** (순수 2연속 착수) | **즉시 5목·쌍4 가능** |
| `cataclysm_swap` | 대격변 회오리 (🌪️) | 전술 | 10 | 0턴 | 1<br>(강화 2단계) | 내 돌 포함 4×4 구역 내 이동 가능 돌 위치를 1회 무작위 뒤섞기 후 정상 착수 | **1단계:** 4×4 구역 뒤섞기 즉시 확정·승리 판정 → **2단계:** 뒤섞인 보드 위에서 내 일반 돌 1개 상하좌우 인접 빈칸 1칸 이동(`select_item_step` 분리 처리, 중복 재배치 없음) 후 착수 | **즉시 5목·쌍4 가능** · 4×4 테두리 미리보기(`drawZonePreview`) |

### 3.4 변수기 공용 16종 (`chaos`, 공용 16 + 맵 전용 3 = 총 19종)
| ID | 이름 (아이콘) | 등급 | 가중치 | 턴 소모 | 단계 | 기본 효과 | 오버클럭 강화 효과 | 특수 판정 / 비고 |
|---|---|---|---:|---:|---:|---|---|---|
| `fake_stone` | 가짜 돌 심기 (🎭) | 일반 | 12 | 1턴 | 2 | 가짜 돌 1개(`FAKE_STONE_TURNS = 6`턴)와 진짜 돌 1개를 순서대로 골라 동시 공개·착수 (`multiMarkers`) | **가짜 돌 2개** + 진짜 돌 1개 동시 공개·착수 | 좌표 비닉, 중앙 팝업 제외 |
| `landmine` | 지뢰 매설 (🧨) | 일반 | 12 | 0턴 | 1 | `LANDMINE_TURNS = 9`턴 투명 지뢰 설치 (발동 시 밟은 돌 + 상하좌우 4칸 폭파) | 투명 지뢰 **2곳** 동시 매설 | 소유자만 시야 노출, 폭발 시 중앙 팝업 |
| `reverse_turn` | 순서 반전 (🔄) | 일반 | 12 | 0턴 | 0 | 3인 진행 방향(`turnDirection`) 즉시 반전 | 반전 직후 `REVERSE_BONUS_ROUNDS = 5`바퀴 동안 시전자 **`+10초`** (`REVERSE_BONUS_SEC`) / 상대 **`-8초`** (`REVERSE_PENALTY_SEC`) | 즉시 발동 |
| `color_shuffle` | 3×3 색 섞기 (🎨) | 일반 | 11 | 1턴 | 1 | 3×3 내 일반 돌을 다른 2색 중 무작위 변환 | 적용 구역 **4×4** 확장 | **즉시 5목 불가** |
| `drop_joker` | 별돌 추가 투하 (🌠) | 일반 | 11 | **0턴**<br>(강화 **1턴**) | 0<br>(강화 1) | 무작위 빈칸에 공용 별돌(★) 1개 생성 후 정상 착수 | **원하는 위치 지정 생성** 후 **턴 종료 (`1턴`)** | 강화 시 조준 1단계로 전환 |
| `enemy_of_enemy` | 적의 적은 친구 (🤝) | 일반 | 11 | 0턴 | 1 | 상대 A의 일반 돌 1개를 다른 상대 B의 색으로 변환 | 인접 A의 돌 포함 **최대 2개** 변환 | 차례 유지 |
| `pandora_drop` | 판도라의 투하 (📦) | 일반 | 10 | 1턴 | 1 | 상대 1명 아이템 1개 소각 + 제3자 돌 주변에 `?` 상자 1개 스폰 | 상대 아이템 **최대 2개** 소각 + `?` 상자 **2개** 스폰 | 상대 선택 모달/옵션 |
| `copy_item` | 아이템 복사 (📋) | 전술 | 9 | 1턴<br>(강화 0턴) | 1 | 직전에 타인이 사용한 아이템 효과 복사 후 즉시 발동 | 복사 효과 **강화 상태** 발동 + **착수 1회 추가 (`bonusFreeAction`)** | `fake_stone`/`fog_peek` 복사 시 중앙 팝업 차단 |
| `steal_item` | 아이템 뺏기 (🦝) | 전술 | 9 | 1턴<br>(강화 0턴) | 1 | 상대 아이템 1개 강탈 후 즉시 발동 (모두 빈손이면 무작위 일반/전술 아이템 발동) | 빼앗은 아이템 **강화 상태** 발동 + **착수 1회 추가 (`bonusFreeAction`)** | 대상 선택 |
| `slot_shift` | 슬롯 대이동 (🎰) | 전술 | 9 | **1턴**<br>(복제·강탈 강화 시 0턴) | 0<br>(신화 교체 시 2) | 모든 플레이어의 **일반 슬롯(`heldItems`, 오버클럭 미포함)**을 진행 방향으로 1칸씩 회전 | 내가 얻은 아이템 **등급 상승** (신화 획득 시 다른 신화 교체 선택 가능, `bonusFreeAction` 경유 시에만 차례 유지) | 즉시 발동 (`step 2` 신화 선택 가능) |
| `underdog_strike` | 약자 지원 폭격 (⚖️) | 전술 | 9 | 1턴 | 1 | 3×3 내 일반 돌을 돌 개수가 가장 적은 플레이어(`getUnderdogPlayer`) 색으로 일괄 변환 | 적용 구역 **4×4** 확장 | 가짜 돌 제외 카운트 |
| `mirror_flip` | 거울 반전 (🪞) | 희귀 | 7 | 1턴<br>(강화 0턴) | 2 | 5×5 내 일반 돌 위치를 가로(좌우) 또는 세로(상하) 대칭 반전 | 반전 직후 **정상 착수 1회 추가 (`0턴`)** | **즉시 5목 불가** |
| `tricolor_cycle` | 삼색 윤회 (☯️) | 신화 | 5 | 0턴 | 1 | 안전지대 모든 일반 돌 색을 시계/반시계 1단계 순환 후 정상 착수 | *(신화: 오버클럭 불가)* | **즉시 5목 돌 제외** |
| `mimic_box` | 미믹 상자 (👾) | 전술 | **11** | 0턴 | 1<br>(0상자 즉시/1) | 판 위 기존 `?` 상자 1개를 `MIMIC_BOX_TURNS = 9`턴간 미믹으로 비밀 감염 (`?` 상자 0개면 빈칸에 진짜 1개+미믹 1개 무작위 투하). 상대 밟으면 아이템 1개 소각(빈손 `-8초` `MIMIC_TIME_PENALTY_SEC`) + 내 돌 변환 | 기존 `?` 상자 최대 **2개** 감염 + 연동 가짜 돌 1개 설치 (`?` 상자 0개면 `pendingMimicSpawns` 잠복 예약 후 다음 정기 스폰 턴 진짜 2개+미믹 2개 동시 출현). 함정 발동 시 가짜 돌 실체화 | 설치·감염·예약 비밀 시전 (함정 발동 시에만 공개·팝업) |
| `crown_gambit` | 왕관 승부 (👑) | 신화 | 5 | 1턴 | 1 | `CROWN_GAMBIT_TURNS = 6`턴(2바퀴) 생존 목표 왕관 돌 배치. 6턴 생존 시 별돌(★) 2개 지정 착수 + **4목 승리** 각성; 파괴·훼손 시 깬 상대에게 일반 돌 2개 지정 착수 | *(신화: 오버클럭 불가)* | 중앙 회전 유지·자동 삭제 면역, 미믹 함정 발동 시 파괴 보상 제외, 각성/붕괴 중앙 팝업(`forceShow`), 4목 각성 후 스코어보드 강조·보드 1수 `4!` 경고 표시 |
| `all_in_dice` | 올인 주사위 (🎲) | 전술 | 10 | 0턴 | 0 | `ALL_IN_DICE_CHANCE = 50%` 확률로 빈칸 2곳에 내 돌 동시 생성 / 50% 확률로 내 돌 2개 소멸 | `ALL_IN_DICE_OVERCLOCK_CHANCE = 75%` 상승 + 실패 시 소멸 돌 **1개**로 감소 | **즉시 5목 가능**, 실패 시 `chain_curse` 동반 파괴 연동, 시전자 본인에게도 중앙 팝업(`forceShow`) |

### 3.5 맵 전용 10종 (맵 활성 시 비신화 풀에서 25% 확률 추첨)
| ID | 이름 (아이콘) | 전용 맵 | 카테고리 / 등급 | 가중치 | 턴 소모 | 단계 | 기본 효과 | 오버클럭 강화 효과 |
|---|---|---|---|---:|---:|---:|---|---|
| `lightning_rod` | 피뢰침 돌 두기 (⚡) | 번개 평원 | 방어 / 일반 | 12 | 1턴 | 1 | 번개에 안 부서지는 내 돌 배치. 다음 번개 시 최대 5칸을 주변 8칸으로 유도 | 번개 유도 직후 인접 8칸 내 **상대 일반 돌 1개 추가 파괴** |
| `call_thundercloud` | 먹구름 부르기 (🌩️) | 번개 평원 | 공격 / 전술 | 12 | 1턴<br>(강화 0턴) | 1 | 안전지대 1칸에 먹구름 생성 → 다음 내 차례 시작 시 상하좌우 연결 상대 일반 돌 최대 **3개** 연쇄 감전 파괴 | 대기 없이 **즉시 연쇄 낙뢰**로 최대 **4개** 파괴 + **정상 착수 1회 (`0턴`)** |
| `anchor_stone` | 묵직한 닻 돌 (⚓) | 강풍 협곡 | 방어 / 전술 | 12 | 1턴 | 1 | `ANCHOR_STONE_TURNS = 9`턴간 모든 이동 효과 절대 면역 내 돌 배치 (5목 연결 가능) | `ANCHOR_STONE_OVERCLOCK_TURNS = 12`턴 + 인접 8칸 내 아군 돌도 이동 면역 |
| `gust_blow` | 돌풍 불어넣기 (🌪️) | 강풍 협곡 | 이동 / 일반 | 12 | 1턴<br>(강화 0턴) | 2 | 가로/세로 **1줄**의 일반 돌을 지정 방향으로 1칸 밀기 (**즉시 5목 불가**, 위험구역 통과 가능) | 양옆 포함 **3줄 너비** 밀기 + **정상 착수 1회 (`0턴`)** |
| `smoke_bomb` | 연막탄 던지기 (🌫️) | 안개 숲 | 변수 / 전술 | 12 | 0턴 | 1 | 5×5 구역에 `SMOKE_BOMB_TURNS = 3`턴간 연막(`smokeZones`) 생성 — 기존·신규 돌 회색 `?` 위장 + 구역 내 착수 시 5×5 유령 분신(`fogGhostStones`) 설치 | **7×7 구역** 확대 + `SMOKE_BOMB_OVERCLOCK_TURNS = 6`턴 |
| `fog_peek` | 안개 훔쳐보기 (🔭) | 안개 숲 | 변수 / 일반 | 12 | 0턴 | 0<br>(강화 1) | 이번 턴 모든 회색 `?` 돌의 실제 색과 유령 분신 여부를 내 화면에만 투시 후 정상 착수 | 투시한 안개 속 상대 **실제 돌(유령 분신 제외)** 1개를 **내 색으로 몰래 교체** 후 정상 착수 1회 추가 |
| `cool_lava` | 용암 식히기 (🪨) | 용암 지대 | 방어 / 일반 | 12 | 1턴 | 1 | 용암 타일 1곳(**유일한 용암 제거 수단**)을 식혀 즉시 내 일반 돌로 변환 (**즉시 5목 불가**) | 용암 타일 **최대 2곳** 연속 변환 |
| `open_fissure` | 용암 틈새 열기 (🌋) | 용암 지대 | 공격 / 전술 | 12 | 0턴 | 1 | 안전지대 **3×3** 구역 빈칸을 `OPEN_FISSURE_TURNS = 9`턴간 용암 타일로 전환 후 정상 착수 | `OPEN_FISSURE_OVERCLOCK_TURNS = 12`턴 + 구역 내 **상대 일반 돌 1개 녹여 용암 전환** |
| `treasure_magnet` | 보물 자석 (🧲) | 보물 창고 | 이동 / 일반 | 12 | 0턴 | 1 | 판 위 `?` 상자 **1개** 원격 즉시 획득 후 정상 착수 | 판 위 `?` 상자 **최대 2개** 원격 획득 후 정상 착수 |
| `golden_duplicator` | 황금 복제기 (🪞) | 보물 창고 | 변수 / 희귀 | **9** | 0턴 | 0 | 반대편 슬롯의 비신화 아이템 1개를 현재 슬롯에 복제 후 정상 착수 | 일반 슬롯 비신화 아이템을 **오버클럭 슬롯에 즉시 강화 완료 상태로 복제** 후 정상 착수 |

---

## 4. 알림 UI 규칙 및 37종 보드 중앙 강조 팝업

### 4.1 핵심 알림 정책
1. **좌측 하단 토스트 (`#boardEventToast`) 완전 제거:** `index.html`, `style.css`, `app.js` 내 관련 DOM/스타일/함수 **0건**으로 폐기되었다. 모든 아이템/특수 기믹 피드백은 보드 중앙 강조 팝업(`#boardCenterPopup`), 상단 글로벌 배너(`#globalItemBanner`), 우측 로그/채팅으로 통합되었다.
2. **조준 대기 단계 제외:** `activate_held_item`으로 `pendingItem` 대상 선택 화면에 들어가는 시점에는 중앙 팝업을 띄우지 않고, 실제 효과가 확정 실행된 후에만 표시한다.
3. **시전자 제외 원칙 (`showBoardCenterPopup` — `app.js`):**
   - `actor === getViewerColor()`이면 팝업을 표시하지 않는 것이 기본 원칙이다.
   - **예외 3종:**
     1. **`all_in_dice` (`forceShow: true`):** 50%/75% 확률 성패 결과를 시전자 본인에게도 즉시 표시.
     2. **지연·반격·자동 트리거 이벤트 (`forceShow: true`):** 시전자와 피해자가 시간차로 상호작용하는 11개 케이스 (`call_thundercloud` 지연 낙뢰, `bomb_stone` 자폭, `landmine` 지뢰 폭발, `time_lock` 보호막, `guardian_decoy` 대신 파괴, `thorn_stone` 반격, `chain_curse` 동반 파괴, `spreading_ember` 확산 소각, `mimic_box` 함정/실체화, `crown_gambit` 왕관 각성·붕괴, `lightning_rod` 낙뢰 유도). *(참고: `calamity_doom`의 매 턴 직격 파괴는 중앙 팝업 대신 `renderCalamityStrikeLayer` Canvas 직격 이펙트로만 연출한다.)*
     3. **로컬/AI 마스터 컨트롤 테스트 모드:** `!isOnlineMode() && state.masterControl.enabled`이면 시전자 본인 시점에서도 모든 팝업을 테스트 출력한다.
4. **심리전 절대 제외 3종 (`maybeShowItemCenterPopup` 최상단 가드):** `fake_stone`(가짜 돌 심기), `fog_peek`(안개 훔쳐보기), **`mimic_box`(미믹 상자 시전 시점)**은 `copy_item`/`steal_item` 복제·강탈 경로를 포함해 시전 순간에는 어떤 경우에도 중앙 팝업을 띄우지 않는다. (`mimic_box`는 상대가 밟아 함정이 발동할 때만 `processSpecialCombatEvents`에서 중앙 팝업 표시)
5. **표시 규격 (`#boardCenterPopup` — `index.html`, `style.css`, `app.js`):**
   - `#boardFrame > #boardCenterPopup` (`z-index: 38`, 컨테이너 `pointer-events: none` / 우측 상단 닫기 버튼 `#closeBoardCenterPopupBtn`은 `pointer-events: auto`), 지속 시간 **`BOARD_CENTER_POPUP_DURATION_MS = 5000ms`**(5초).
   - 유저가 내용을 다 읽었거나 이미 아는 스킬이면 각자 `✕` 버튼(`#closeBoardCenterPopupBtn`)을 눌러 `hideBoardCenterPopup()`으로 즉시 닫을 수 있다.
   - 3종 테마 클래스: `.theme-gold` (신화·각성·잭팟), `.theme-danger` (파괴·폭발·공격·붕괴), `.theme-tactical` (전술·방어·이동·변수).
   - 150ms 이내 동시 이벤트는 `state.boardCenterPopupQueue`에 중복 없이 최대 **2건**까지 대기열 처리.

### 4.2 보드 중앙 강조 팝업 37종 전체 매핑 표 (`app.js`)
> 아래 **37종 아이템**(문구 변형 포함 **42개 팝업 타이틀**)만 중앙 팝업을 사용하며, 나머지 19종은 의도적으로 제외되어 있다.

| # | 아이템 ID | 팝업 제목 (타이틀 변형) | 부제목 / 요약 | 테마 | `forceShow` | 트리거 위치 (`app.js`) |
|---:|---|---|---|---|---|---|
| 1 | `all_in_dice` | `🎲 올인 주사위 대성공!` / `💀 올인 주사위 실패!` | 내 돌 2개 생성 / 내 돌 2개(강화 1개) 소멸 | `gold` / `danger` | `true` | `maybeShowItemCenterPopup` |
| 2 | `steal_item` | `🦝 아이템 강탈!` | `{대상}의 [{아이템}]을 빼앗아 즉시 발동합니다!` | `danger` | `false` | `maybeShowItemCenterPopup` |
| 3 | `copy_item` | `📋 아이템 복사 발동!` | `직전 사용된 [{아이템}] 효과를 그대로 복사 발동!` | `tactical` | `false` | `maybeShowItemCenterPopup` |
| 4 | `absolute_domain` | `👑 절대 영토 선포!` | 3×3 상대 돌 추방 · 9턴간 전용 면역 영토 생성! | `gold` | `false` | `maybeShowItemCenterPopup` |
| 5 | `calamity_doom` | `☄️ 재앙의 심판 강림!` | 9턴 동안 매 턴 모든 면역·방어를 무시하고 무작위 상대 돌 1개를 파괴! (매 턴 파괴는 팝업 없이 `renderCalamityStrikeLayer` 연출) | `gold` | `false` | `maybeShowItemCenterPopup` |
| 6 | `telekinesis` | `🔮 염동력 재배치!` | 전장의 돌 최대 3개 순간 이동 · 3턴간 효과 면역! (차례 유지) | `gold` | `false` | `maybeShowItemCenterPopup` |
| 7 | `tricolor_cycle` | `☯️ 삼색 윤회 발동!` | 안전지대 모든 일반 돌 색이 1단계 순환합니다! | `gold` | `false` | `maybeShowItemCenterPopup` |
| 8 | `crown_gambit` | `👑 왕관 승부 선언!` / `👑 왕관 각성! 4목 승리 활성` / `💔 왕관 붕괴!` | 선언(일반) / 6턴 생존 각성 / 파괴·훼손 보상 | `gold` / `gold` / `danger` | 선언 `false`<br>각성·붕괴 `true` | `maybeShowItemCenterPopup` / `processSpecialCombatEvents` |
| 9 | `blood_oath` | `🩸 피의 맹세 완성!` | 내 돌을 바쳐 선택한 돌 1개(강화 2개)에 영구 완전 면역 부여! | `tactical` | `false` | `maybeShowItemCenterPopup` |
| 10 | `last_stand` | `🏰 배수의 진 발동!` | 6턴 면역·8초 압축 / (강화) 페널티 없이 9턴 면역! | `tactical` | `false` | `maybeShowItemCenterPopup` |
| 11 | `meteor_sacrifice` | `☄️ 자폭 유성 낙하!` | 3×3 소멸 / (강화) 5×5 초토화 · 바로 1번 더 착수! | `danger` | `false` | `maybeShowItemCenterPopup` |
| 12 | `assassinate_pact` | `🗡️ 암살 계약 체결!` | 상대 돌 파괴 · 2명 보상 / (강화) 3턴 봉인 · 1명 보상 | `danger` | `false` | `maybeShowItemCenterPopup` |
| 13 | `overdrive_leap` | `⚡ 과부하 도약! 2연속 착수` / `⚡ [강화] 과부하 도약!` | 다음 차례 1회 휴식 / (강화) 휴식 없이 2연속 착수 | `gold` | `false` | `maybeShowItemCenterPopup` |
| 14 | `cataclysm_swap` | `🌪️ 대격변 회오리!` | 4×4 무작위 뒤섞기 / (강화) + 내 돌 1칸 이동 후 착수 | `tactical` | `false` | `maybeShowItemCenterPopup` |
| 15 | `call_thundercloud` | `🌩️ 먹구름 연쇄 낙뢰!` | 강화 즉시 발동 및 다음 턴 지연 낙뢰 | `danger` | 즉시 `false`<br>지연 `true` | `maybeShowItemCenterPopup` / `triggerDelayedHazardCenterPopups` |
| 16 | `force_target` | `🎯 강제 착수 지정!` | `{대상}` 다음 차례 지정 칸 착수 강제 | `danger` | `false` | `maybeShowItemCenterPopup` |
| 17 | `line_laser` | `☄️ 직선 레이저 발사!` | 1줄(강화 3줄) 일반 돌 파괴 · 6턴(강화 9턴) 화염 | `danger` | `false` | `maybeShowItemCenterPopup` |
| 18 | `double_place` | `✌️ 두 번 두기 발동!` | `{시전자}`가 이번 턴 돌 2개 연속 착수 | `tactical` | `false` | `maybeShowItemCenterPopup` |
| 19 | `afterimage_revive` | `✨ 잔상 복원 성공!` | 사라진 내 돌 6턴 파괴 면역 복원 (+1착수) | `tactical` | `false` | `maybeShowItemCenterPopup` |
| 20 | `shield_breaker` | `🔨 파쇄 망치 강타!` | 지정 칸(강화 3×3) 방어물·면역 관통 해제 | `danger` | `false` | `maybeShowItemCenterPopup` |
| 21 | `chain_infect` | `🦠 연쇄 흡수 발동!` | 연결된 상대 돌 `{cnt}`개 시전자 색 흡수 | `danger` | `false` | `maybeShowItemCenterPopup` |
| 22 | `reverse_turn` | `🔄 진행 순서 반전!` | 방향 반전 / (강화) + 5바퀴 내 턴 +10초·상대 -8초 | `tactical` | `false` | `maybeShowItemCenterPopup` |
| 23 | `pandora_drop` | `📦 판도라의 투하!` | 대상 아이템 소각 · 제3자 주변 `?` 상자 투하 | `tactical` | `false` | `maybeShowItemCenterPopup` |
| 24 | `slot_shift` | `🎰 슬롯 대이동!` | 전원 일반 슬롯 1칸 회전 (+ 강화 등급 상승) | `tactical` | `false` | `maybeShowItemCenterPopup` |
| 25 | `underdog_strike` | `⚖️ 약자 지원 폭격!` | 3×3(강화 4×4) 일반 돌 꼴찌 색 변환 | `gold` | `false` | `maybeShowItemCenterPopup` |
| 26 | `mirror_flip` | `🪞 거울 반전 발동!` | 5×5 구역 돌 배치 대칭 반전 (+1착수) | `tactical` | `false` | `maybeShowItemCenterPopup` |
| 27 | `smoke_bomb` | `🌫️ 연막탄 투척!` | 5×5 3턴(강화 7×7 6턴) 회색 `?` 위장·5×5 유령 분신 연막 | `tactical` | `false` | `maybeShowItemCenterPopup` |
| 28 | `golden_duplicator` | `🪞 황금 복제기 발동!` | 반대 슬롯 복제 / (강화) 즉시 강화 복제 | `gold` | `false` | `maybeShowItemCenterPopup` |
| 29 | `bomb_stone` | `💣 폭탄 돌 자폭!` | 5턴(강화 3턴) 후 자폭 시 3×3(강화 4×4) 폭파 | `danger` | `true` | `triggerDelayedHazardCenterPopups` |
| 30 | `landmine` | `🧨 투명 지뢰 폭발!` | `{피해자}` 밟을 시 상하좌우 동반 폭파 | `danger` | `true` | `triggerDelayedHazardCenterPopups` |
| 31 | `time_lock` | `🕰️ 시간 고정 방어막 발동!` | 강화 방어막 소모로 파괴 공격 1회 방어 | `tactical` | `true` | `processSpecialCombatEvents` (`combatTriggers`) |
| 32 | `guardian_decoy` | `🫧 수호 대리석 대신 파괴!` | 4×4 보호 구역 내 아군 돌 수호 | `tactical` | `true` | `processSpecialCombatEvents` (`combatTriggers`) |
| 33 | `thorn_stone` | `🛡️ 가시 방패 반격!` | 공격 방어 + 공격자 돌 1개(강화 2개) 파괴 | `danger` | `true` | `processSpecialCombatEvents` (`combatTriggers`) |
| 34 | `chain_curse` | `⛓️ 사슬 저주 동반 파괴!` | 묶인 돌 동반 파괴 (강화: 3턴 봉인) | `danger` | `true` | `processSpecialCombatEvents` (`combatTriggers`) |
| 35 | `spreading_ember` | `🔥 불씨 확산 소각!` | 잔류 불씨가 인접 8방향 돌 1개 소각 | `danger` | `true` | `processSpecialCombatEvents` (`emberStrikes`) |
| 36 | `mimic_box` | `👾 미믹 발동 + 가짜 돌 실체화!` / `👾 미믹 함정 발동!` | 강화 실체화 동반 / 아이템 소각(빈손 -8초)·돌 변환 (시전 시엔 비공개) | `danger` | `true` | `processSpecialCombatEvents` (`mimicTrap`) |
| 37 | `lightning_rod` | `⚡ 피뢰침 낙뢰 유도!` | 낙뢰 피뢰침 주변 유도 (강화: 상대 돌 추가 파괴) | `gold` | `true` | `handleMapEventFeedback` (`redirectedByRod`) |

- **중앙 팝업 제외 19종:**
  - 심리전 비닉(시전 시점 차단) 3종: `fake_stone`, `fog_peek` (+ `mimic_box`는 시전 시 차단, 함정 발동 시에만 `forceShow: true`로 노출)
  - 직관적 국소 보드 설치·소규모 이동 17종: `barrier_3x3`, `stone_wall`, `temp_shield`, `sanctuary`, `anchor_stone`, `cool_lava`, `destroy_place`, `open_fissure`, `shockwave`, `magnet_pull`, `swap`, `ice_slide`, `gust_blow`, `treasure_magnet`, `color_shuffle`, `drop_joker`, `enemy_of_enemy`

---

## 5. 5×5 아이템 도감, 마스터 컨트롤, AI 아이템 우선순위

### 5.1 5×5 아이템 도감 (`Omok/codex-presets.js` & `Omok/app.js`)
- **프리셋 데이터 (`window.OmokCodexPresets`, `Omok/codex-presets.js`):** 56종 전수에 대해 5×5 미니 보드 시연용 `{ initialStones, initialZones, cast, overclock }` 정의를 보유한다.
- **UI·렌더러 (`#itemCodexOverlay` — `index.html`, `app.js`):**
  - 캔버스 `#codexPreviewCanvas` (`220×220px`)에서 `CODEX_LOOP_MS = 2500ms` 주기로 반복 시연 (`CODEX_CAST_DELAY_MS = 420ms` 후 `triggerCodexDemoAt` 발동, `renderCodexPreview` 60fps 렌더).
  - 6개 필터 탭: `all (56)`, `defense (15)`, `attack (12)`, `move (10)`, `chaos (19)`, `map_exclusive (10)` (`setCodexCategory`).
  - 상태 전환 토글: `기본` / `⚡ 오버클럭` (`setCodexMode`), 신화 아이템 선택 시 `#codexMythicNotice`("신화 · 오버클럭 불가") 노출.

### 5.2 마스터 컨트롤 테스트 패널 (`#masterControlPanel`)
- **적용 범위:** 로컬 2인/3인 및 AI 대전 테스트 전용 플로팅 패널 (`#masterControlPanel` — `index.html`, `app.js` `syncMasterControlUI` / `setMasterModeEnabled`). 온라인 모드에서는 비활성화된다.
- **테스트 모드 토글 (`#masterModeToggle` → `setMasterModeEnabled`):** 활성화 시 `stats_store` 전적·로컬 전적 미기록, 턴 타이머 제한 해제, 시전자 본인 화면에서도 보드 중앙 강조 팝업 전부 표시.
- **기능:**
  - **패시브 특성 즉시 교체:** `#masterTraitSelect` + `#masterApplyTraitBtn` → `applyMasterSelectedTrait()` → `game.setPlayerTrait(player, traitId)` (`starter_pack` 선택 시 일반 아이템 즉시 지급).
  - **56종 아이템 즉시 시전 / 장착:** `#masterItemSelect` + `#masterOverclockToggle` → `triggerMasterSelectedItem('use' | 'equip')` → `game.activateDebugItem(itemType, player, isOc)` 또는 `game.grantDebugHeldItem(itemType, player, slot, isOc)`.

### 5.3 AI 아이템 사용·투입 우선순위 (`Omok/engine.js`)
1. **AI 블라인드 시야 (`createBlindAIView(game)`):** 안개 숲/연막탄으로 숨겨진 돌과 유령 분신(`fogGhostStones`)을 모두 `FOG_STONE(6)`으로 치환하고 타인의 `fakeStones`, `mines`, `mimicBoxes`, `pendingMimicSpawns`를 제거·위장한 공정 시야를 생성해 AI가 치팅하거나 유령 칸에 착수하지 않도록 한다.
2. **슬롯 의사결정 우선순위 (`chooseAIHeldItemSlot(game, player, difficulty)`):**
   - **가드:** `!gameOver`, `isBalanceActive()`, `currentPlayer === player`, `pendingItem === null`, `pendingBonusPlacements === null` (강제 착수 대상이어도 아이템 발동 허용).
   - **위협 분석:** `canInstantWin = findCriticalWinningCells(player).length > 0` (내 즉승 수), `hasUrgentThreat` (타인 즉승 수 존재).
   - **1순위 — 오버클럭 슬롯 (`overclockItems[player]`):**
     - `skipDupSelf` (`golden_duplicator`로 또 다른 `golden_duplicator` 복제 방지)가 아니고 대상이 유효할 때:
     - 충전 완료(`ocStatus.isCharged`)이고 `isFreeMeta(oc.type, true)`이거나 `!canInstantWin`이면 즉시 `{ action: 'activate', slot: 'overclock' }`.
     - 또는 `(hasUrgentThreat || ocStatus.mutated)`이고 `(!canInstantWin || isFreeMeta)`이면 활성화.
   - **2순위 — 일반 슬롯 → 오버클럭 투입 (`transfer`):**
     - 오버클럭 슬롯이 비어 있고(`!oc`), `!hasUrgentThreat && !canInstantWin`이며, 비신화 등급이고 `reverse_turn`이 아니며, 획득 직후(`heldAge === 0`)이고 `difficulty !== 'easy'`이면 확률(`hard: 0.55`, `medium: 0.35`)로 `{ action: 'transfer', slot: 'normal' }` 선택.
   - **3순위 — 일반 슬롯 (`heldItems[player]`) 발동:**
     - `reverse_turn`: `heldAge >= 1`이면 발동.
     - 내 즉승 수(`canInstantWin`)가 있고 0턴/특수승(`overdrive_leap` 등 `isFreeMeta`)이 아니면 아이템을 아끼고 바로 승리 착수.
     - `tier === 'mythic'`이고 `heldAge >= 1`이면 발동.
     - 상대 즉승 위협(`hasUrgentThreat`) 시 즉시 발동.
     - 일반 대기 임계: `heldAge >= (difficulty === 'hard' ? 3 : 2)` 도달 시 발동.
3. **타겟·보너스 착수 선택:** 대기 중인 `pendingItem`은 `chooseAIItemAction(game, difficulty)`가 56종 각각의 최적 목표(방어·파괴·이동·카타클리즘 등)를 계산하며, `crown_gambit` 보너스 돌 배치는 `chooseAIBonusPlacement(game, difficulty)`가 `scorePointForPlayer` 기반으로 즉시 승리·상대 별돌 즉승 회피를 고려해 선택한다.
