(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.OmokEngine = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const EMPTY = 0;
  const BLACK = 1;
  const WHITE = 2;
  const BLUE = 3;
  const JOKER = 4;
  const WALL = 5;
  const FOG_STONE = 6;

  const BOARD_SIZE_2P = 15;
  const BOARD_SIZE_3P = 15;

  const SHRINK_INTERVAL = 12;
  const MAP_EFFECT_CYCLE = 12;
  const MAP_FORECAST_MOD = 3;
  const MAP_TRIGGER_MOD = 6;
  const FOG_DURATION_TURNS = 6;
  const LAVA_DURATION_TURNS = 6;
  const LAVA_ZONE_PATCH_COUNT = 1;
  const LAVA_ZONE_PATCH_SIZE = 3;
  const LAVA_ZONE_MIN_OPEN_CELLS = 6;
  const TREASURE_OVERCLOCK_CHARGE_TURNS = 3;
  const TREASURE_ITEM_SPAWN_INTERVAL = 3;
  const TREASURE_MAX_BOARD_ITEMS = 8;

  const MAP_EXCLUSIVE_ITEM_CHANCE = 0.25;
  const ANCHOR_STONE_TURNS = 9;
  const ANCHOR_STONE_OVERCLOCK_TURNS = 12;
  const SMOKE_BOMB_TURNS = 3;
  const SMOKE_BOMB_OVERCLOCK_TURNS = 6;
  const OPEN_FISSURE_TURNS = 9;
  const OPEN_FISSURE_OVERCLOCK_TURNS = 12;
  const TIME_LOCK_TURNS = 9;
  const GUARDIAN_TURNS = 9;
  const GUARDIAN_OVERCLOCK_TURNS = 12;
  const THORN_TURNS = 9;
  const THORN_OVERCLOCK_TURNS = 12;
  const AFTERIMAGE_HISTORY_TURNS = 6;
  const AFTERIMAGE_IMMUNITY_TURNS = 6;
  const CHAIN_CURSE_TURNS = 9;
  const CHAIN_SEAL_TURNS = 3;
  const EMBER_TURNS = 6;
  const EMBER_OVERCLOCK_TURNS = 9;
  const MIMIC_BOX_TURNS = 9;
  const MIMIC_TIME_PENALTY_SEC = 8;
  const LAST_STAND_IMMUNITY_TURNS = 6;
  const LAST_STAND_OVERCLOCK_IMMUNITY_TURNS = 9;
  const LAST_STAND_TIME_LIMIT_SEC = 8;
  const ASSASSINATE_SEAL_TURNS = 3;
  const CROWN_GAMBIT_TURNS = 6;
  const ALL_IN_DICE_CHANCE = 0.5;
  const ALL_IN_DICE_OVERCLOCK_CHANCE = 0.75;

  const MAP_CONCEPT_IDS = [
    'lightning_plain',
    'gale_canyon',
    'fog_forest',
    'lava_zone',
    'treasure_vault'
  ];
  const MAP_SELECT_IDS = ['random', 'none', ...MAP_CONCEPT_IDS];
  const MAP_META = {
    random: {
      id: 'random',
      name: '무작위 맵',
      icon: '🎲',
      role: '랜덤',
      desc: '대국 시작 시 5종 맵 컨셉 중 하나를 무작위로 추첨해 고정합니다.'
    },
    none: {
      id: 'none',
      name: '기본 맵',
      icon: '🪵',
      role: '일반',
      desc: '추가 맵 효과 없이 기본 3인 오목 규칙으로 진행합니다.'
    },
    lightning_plain: {
      id: 'lightning_plain',
      name: '번개 평원',
      icon: '⚡',
      role: '파괴형',
      desc: '3턴 전 낙뢰 5칸 예고 후 일반 돌을 파괴합니다. (방패·벽·별돌 면역)'
    },
    gale_canyon: {
      id: 'gale_canyon',
      name: '강풍 협곡',
      icon: '💨',
      role: '이동형',
      desc: '예고된 3줄 너비의 일반 돌을 바람 방향으로 최대 2칸 밀어낸 뒤 승리를 재판정합니다.'
    },
    fog_forest: {
      id: 'fog_forest',
      name: '안개 숲',
      icon: '🌫️',
      role: '심리전형',
      desc: '안전지대 전체에 6턴간 안개를 깔아 모든 일반 돌을 회색 ? 돌로 위장하고, 착수 시 5×5 내 유령 분신을 함께 설치합니다.'
    },
    lava_zone: {
      id: 'lava_zone',
      name: '용암 지대',
      icon: '🌋',
      role: '차단형',
      desc: '예고된 3×3 구역 1곳에 용암이 6턴간 분출하며, 활성 용암이 있으면 매 턴 용암 인접 8방향 1칸 내 일반 돌 1개를 소각합니다.'
    },
    treasure_vault: {
      id: 'treasure_vault',
      name: '보물 창고',
      icon: '✨',
      role: '가속형',
      desc: '별돌 2개 기본 배치, 상자 출현 상향, 숙성 3턴 단축 및 주기적 보너스 상자 2개 생성.'
    }
  };

  function resolveMapId(mapOption = 'random') {
    if (mapOption === 'none') return 'none';
    if (MAP_CONCEPT_IDS.includes(mapOption)) return mapOption;
    return MAP_CONCEPT_IDS[Math.floor(Math.random() * MAP_CONCEPT_IDS.length)];
  }

  const PASSIVE_TRAIT_IDS = [
    'overclock_master',
    'treasure_hunter',
    'survivor',
    'speed_striker',
    'starter_pack',
    'overload_guard',
    'first_rare',
    'extra_time',
    'revenge_supply'
  ];

  const PASSIVE_TRAIT_META = {
    overclock_master: {
      id: 'overclock_master',
      icon: '⚙️',
      name: '빠른 강화',
      desc: '아이템 강화에 필요한 턴이 2턴 줄어듭니다. (5턴 → 3턴, 최소 2턴)'
    },
    treasure_hunter: {
      id: 'treasure_hunter',
      icon: '🧲',
      name: '상자 보너스',
      desc: '? 상자를 2번 먹을 때마다 빈 슬롯에 아이템 1개를 추가로 받습니다. (꽉 차면 다음 턴 +10초)'
    },
    survivor: {
      id: 'survivor',
      icon: '🛡️',
      name: '돌 지키기',
      desc: '구역이 줄어들 때 자동 삭제되는 내 오래된 돌이 2개 → 1개로 줄어듭니다.'
    },
    speed_striker: {
      id: 'speed_striker',
      icon: '⚡',
      name: '빠른 손',
      desc: '10초 안에 두는 것을 3번 할 때마다 빈 슬롯에 일반 아이템 1개를 받습니다. (최대 2회)'
    },
    starter_pack: {
      id: 'starter_pack',
      icon: '🎁',
      name: '시작 보급',
      desc: '게임 시작 시 일반 아이템 1개를 바로 들고 시작합니다.'
    },
    overload_guard: {
      id: 'overload_guard',
      icon: '🔋',
      name: '폭주 방지',
      desc: '강화 슬롯에 둔 아이템이 10턴이 지나도 폭주하지 않고 강화 상태를 계속 유지합니다.'
    },
    first_rare: {
      id: 'first_rare',
      icon: '💎',
      name: '첫 상자 대박',
      desc: '게임에서 처음 먹는 ? 상자에서 비신화 아이템 1개를 즉시 강화 완료 상태로 받습니다.'
    },
    extra_time: {
      id: 'extra_time',
      icon: '⏳',
      name: '시간 여유',
      desc: '매 차례 내 제한 시간이 10초 늘어납니다. (20초 → 30초)'
    },
    revenge_supply: {
      id: 'revenge_supply',
      icon: '🔥',
      name: '반격 보급',
      desc: '상대 아이템으로 내 돌이 3개 부서질 때마다 빈 슬롯에 아이템 1개를 받습니다. (횟수 제한 없음)'
    }
  };

  function drawRandomTraits(count = 3) {
    const pool = PASSIVE_TRAIT_IDS.slice();
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
    }
    return pool.slice(0, Math.max(0, Math.min(count, pool.length)));
  }

  function createInitialTraitState() {
    return {
      boxPickupCount: 0,
      fastMoveCount: 0,
      fastRewardCount: 0,
      firstRareUsed: false,
      destroyedByOpponentCount: 0,
      revengeRewardCount: 0,
      starterPackGranted: false
    };
  }
  const FINAL_ZONE_SIZE = 7;
  const CLUSTER_MIN = 4;
  const CLUSTER_MAX = 10;
  const INITIAL_CLUSTER_COUNT = 2;
  const OLDEST_REMOVE_COUNT = 2;
  const EXPIRE_WARNING_TURNS = 3;
  const JOKER_SPAWN_SHRINKS = [1, 3, 5, 7];
  const SHRINK_BASE_WEIGHT = 0.25;
  const SHRINK_DENSITY_BOOST = 1.4;

  const MUTANT_SPAWN_INTERVAL = 18;
  const TEMP_SHIELD_ROUNDS = 3;
  const SHIELD_STONE_TURNS = 12;
  const SHIELD_STONE_OVERCLOCK_TURNS = 15;
  const SHIELD_CRACK_TURNS = 3;
  const BARRIER_TURNS = 6;
  const BARRIER_OVERCLOCK_TURNS = 9;
  const WALL_TURNS = 9;
  const WALL_OVERCLOCK_TURNS = 15;
  const SANCTUARY_TURNS = 3;
  const SANCTUARY_OVERCLOCK_TURNS = 6;
  const BOMB_FUSE_TURNS = 5;
  const BOMB_OVERCLOCK_FUSE_TURNS = 3;
  const FAKE_STONE_TURNS = 6;
  const LANDMINE_TURNS = 9;
  const DOMAIN_ZONE_TURNS = 9;
  const CALAMITY_DOOM_TURNS = 9;
  const TELEKINESIS_IMMUNITY_TURNS = 3;
  const REVERSE_BONUS_SEC = 10;
  const REVERSE_PENALTY_SEC = 8;
  const REVERSE_BONUS_ROUNDS = 5;
  const LASER_BURN_TURNS = 6;
  const LASER_OVERCLOCK_BURN_TURNS = 9;
  const SWAP_OVERCLOCK_IMMUNITY_TURNS = 9;
  const TURN_TIME_LIMIT_SEC = 20;

  function formatCoord(r, c) {
    if (!Number.isInteger(r) || !Number.isInteger(c) || c < 0) return '';
    return `${String.fromCharCode(65 + c)}${r + 1}`;
  }

  const LASER_AXES = [
    { id: 'horizontal', label: '가로 ─', dr: 0, dc: 1 },
    { id: 'vertical', label: '세로 │', dr: 1, dc: 0 },
    { id: 'diag_down', label: '대각선 ╲', dr: 1, dc: 1 },
    { id: 'diag_up', label: '대각선 ╱', dr: 1, dc: -1 }
  ];

  const ITEM_TIERS = {
    common: { id: 'common', label: '일반', color: '#cfd8dc' },
    tactical: { id: 'tactical', label: '전술', color: '#64b5f6' },
    rare: { id: 'rare', label: '희귀', color: '#ff8a65' },
    mythic: { id: 'mythic', label: '신화', color: '#D4A017' }
  };

  const ITEM_CATEGORIES = {
    defense: {
      id: 'defense',
      label: '방어기',
      bg: '#EDF5FF',
      accent: '#2B6CB0',
      border: 'rgba(43, 108, 176, 0.28)'
    },
    attack: {
      id: 'attack',
      label: '공격기',
      bg: '#FFF0F0',
      accent: '#D64545',
      border: 'rgba(214, 69, 69, 0.28)'
    },
    move: {
      id: 'move',
      label: '이동기',
      bg: '#F4EFFE',
      accent: '#6E47C9',
      border: 'rgba(110, 71, 201, 0.28)'
    },
    chaos: {
      id: 'chaos',
      label: '변수기',
      bg: '#FFF6EA',
      accent: '#C96A1B',
      border: 'rgba(201, 106, 27, 0.28)'
    }
  };

  const ITEM_SPAWN_INTERVAL = 4;
  const INITIAL_ITEM_SPAWN_COUNT = 3;
  const ITEM_SPAWN_BATCH_COUNT = 2;
  const MAX_BOARD_ITEMS = 4;
  const RARE_UNLOCK_TURN = 9;
  const MYTHIC_UNLOCK_TURN = 15;
  const MYTHIC_CATEGORY_CHANCE = 0.10;
  const OVERCLOCK_CHARGE_TURNS = 5;
  const OVERCLOCK_OVERLOAD_TURNS = 10;

  const ITEM_PHASE_CONFIG = {
    1: {
      id: 1,
      label: '1페이즈: 초반 포석',
      weights: { defense: 40, attack: 35, chaos: 20, move: 5 }
    },
    2: {
      id: 2,
      label: '2페이즈: 중반 대혼란',
      weights: { defense: 15, attack: 35, chaos: 35, move: 15 }
    },
    3: {
      id: 3,
      label: '3페이즈: 후반 결전',
      weights: { defense: 5, attack: 40, chaos: 20, move: 35 }
    }
  };

  function getItemPhaseForTurn(moveCount = 0) {
    const turn = Number.isFinite(moveCount) ? moveCount : 0;
    if (turn <= 8) return ITEM_PHASE_CONFIG[1];
    if (turn <= 20) return ITEM_PHASE_CONFIG[2];
    return ITEM_PHASE_CONFIG[3];
  }
  const ITEM_TYPES = [
    // 방어기 (13종: 기본 10 + 맵 전용 3)
    'barrier_3x3',
    'stone_wall',
    'temp_shield',
    'sanctuary',
    'double_place',
    'absolute_domain',
    'time_lock',
    'guardian_decoy',
    'thorn_stone',
    'afterimage_revive',
    'lightning_rod',
    'anchor_stone',
    'cool_lava',
    // 공격기 (10종: 기본 8 + 맵 전용 2)
    'force_target',
    'destroy_place',
    'bomb_stone',
    'line_laser',
    'calamity_doom',
    'shield_breaker',
    'chain_curse',
    'spreading_ember',
    'call_thundercloud',
    'open_fissure',
    // 이동기 (8종: 기본 6 + 맵 전용 2)
    'shockwave',
    'magnet_pull',
    'swap',
    'chain_infect',
    'telekinesis',
    'ice_slide',
    'gust_blow',
    'treasure_magnet',
    // 변수기 (17종: 기본 14 + 맵 전용 3)
    'fake_stone',
    'landmine',
    'reverse_turn',
    'color_shuffle',
    'drop_joker',
    'enemy_of_enemy',
    'pandora_drop',
    'copy_item',
    'steal_item',
    'slot_shift',
    'underdog_strike',
    'mirror_flip',
    'tricolor_cycle',
    'mimic_box',
    'smoke_bomb',
    'fog_peek',
    'golden_duplicator',
    // 하이리스크 하이리턴 신규 공용 8종
    'blood_oath',
    'last_stand',
    'meteor_sacrifice',
    'assassinate_pact',
    'overdrive_leap',
    'cataclysm_swap',
    'crown_gambit',
    'all_in_dice'
  ];

  const ITEM_DROP_WEIGHTS = {
    // 방어기
    barrier_3x3: 14,
    stone_wall: 13,
    temp_shield: 11,
    sanctuary: 10,
    double_place: 8,
    absolute_domain: 5,
    time_lock: 12,
    guardian_decoy: 12,
    thorn_stone: 11,
    afterimage_revive: 8,
    blood_oath: 10,
    last_stand: 8,
    lightning_rod: 12,
    anchor_stone: 12,
    cool_lava: 12,
    // 공격기
    force_target: 13,
    destroy_place: 12,
    bomb_stone: 11,
    line_laser: 8,
    calamity_doom: 5,
    shield_breaker: 12,
    chain_curse: 10,
    spreading_ember: 8,
    meteor_sacrifice: 8,
    assassinate_pact: 10,
    call_thundercloud: 12,
    open_fissure: 12,
    // 이동기
    shockwave: 14,
    magnet_pull: 13,
    swap: 9,
    chain_infect: 8,
    telekinesis: 5,
    ice_slide: 12,
    overdrive_leap: 8,
    cataclysm_swap: 10,
    gust_blow: 12,
    treasure_magnet: 12,
    // 변수기
    fake_stone: 12,
    landmine: 12,
    reverse_turn: 12,
    color_shuffle: 11,
    drop_joker: 11,
    enemy_of_enemy: 11,
    pandora_drop: 10,
    copy_item: 9,
    steal_item: 9,
    slot_shift: 9,
    underdog_strike: 9,
    mirror_flip: 7,
    tricolor_cycle: 5,
    mimic_box: 11,
    crown_gambit: 5,
    all_in_dice: 10,
    smoke_bomb: 12,
    fog_peek: 12,
    golden_duplicator: 9
  };

  const ITEM_META = {
    // ===================== 방어기 (6종) =====================
    barrier_3x3: {
      id: 'barrier_3x3',
      name: '3×3 봉인',
      icon: '🔒',
      tier: 'common',
      category: 'defense',
      weight: ITEM_DROP_WEIGHTS.barrier_3x3,
      freeAction: true,
      needsTarget: true,
      steps: 1,
      desc: `5×5 구역을 ${BARRIER_TURNS}턴간 봉인합니다.`,
      overclockDesc: `봉인 지속 시간 ${BARRIER_TURNS}턴 → ${BARRIER_OVERCLOCK_TURNS}턴`
    },
    stone_wall: {
      id: 'stone_wall',
      name: '돌벽 세우기',
      icon: '🧱',
      tier: 'common',
      category: 'defense',
      weight: ITEM_DROP_WEIGHTS.stone_wall,
      needsTarget: true,
      steps: 2,
      desc: `원하는 빈칸 2곳을 선택해 ${WALL_TURNS}턴간 벽을 세웁니다. (모든 효과 면역)`,
      overclockDesc: `빈칸 3곳 + 바위벽 지속 시간 ${WALL_OVERCLOCK_TURNS}턴`
    },
    temp_shield: {
      id: 'temp_shield',
      name: '방패 돌',
      icon: '🛡️',
      tier: 'tactical',
      category: 'defense',
      weight: ITEM_DROP_WEIGHTS.temp_shield,
      needsTarget: true,
      steps: 1,
      desc: `${SHIELD_STONE_TURNS}턴간 모든 효과 면역 돌을 설치합니다. ${SHIELD_STONE_TURNS}턴 후 면역 효과는 사라지고 일반 돌이 됩니다.`,
      overclockDesc: `지속 시간 ${SHIELD_STONE_TURNS}턴 → ${SHIELD_STONE_OVERCLOCK_TURNS}턴`
    },
    sanctuary: {
      id: 'sanctuary',
      name: '성역 선포',
      icon: '⛪',
      tier: 'tactical',
      category: 'defense',
      weight: ITEM_DROP_WEIGHTS.sanctuary,
      freeAction: true,
      needsTarget: true,
      steps: 1,
      desc: `3×3 구역에 ${SANCTUARY_TURNS}턴간 이후 발생하는 모든 방해 효과에 면역인 성역 생성 (기존 장판 정화 없음)`,
      overclockDesc: `성역 보호 지속 시간 ${SANCTUARY_TURNS}턴 → ${SANCTUARY_OVERCLOCK_TURNS}턴`
    },
    double_place: {
      id: 'double_place',
      name: '두 번 두기',
      icon: '✌️',
      tier: 'rare',
      category: 'defense',
      weight: ITEM_DROP_WEIGHTS.double_place,
      needsTarget: true,
      steps: 2,
      desc: '가로·세로 4칸 이상 간격으로 내 돌 2개를 연속 착수. (즉시 5목 불가)',
      overclockDesc: '최소 간격 제한 4칸 → 1칸으로 완화'
    },
    absolute_domain: {
      id: 'absolute_domain',
      name: '절대 영토',
      icon: '👑',
      tier: 'mythic',
      category: 'defense',
      weight: ITEM_DROP_WEIGHTS.absolute_domain,
      freeAction: true,
      needsTarget: true,
      steps: 1,
      desc: `내 돌 중심 3×3 내 상대 돌 8개 전부를 밀어내고(막히면 파괴), 구역 내 내 돌 이상 효과 면역 + 빈칸 ${DOMAIN_ZONE_TURNS}턴 전용 구역 생성`
    },

    // ===================== 공격기 (5종) =====================
    force_target: {
      id: 'force_target',
      name: '강제 착수',
      icon: '🎯',
      tier: 'tactical',
      category: 'attack',
      weight: ITEM_DROP_WEIGHTS.force_target,
      freeAction: false,
      needsTarget: true,
      steps: 1,
      desc: '다음 상대가 둘 빈칸 1곳 지정 후 턴 종료 (지정된 상대도 아이템 사용 가능)',
      overclockDesc: '다음 상대와 그 다음 상대까지 총 2명 지정'
    },
    destroy_place: {
      id: 'destroy_place',
      name: '부수고 두기',
      icon: '💥',
      tier: 'tactical',
      category: 'attack',
      weight: ITEM_DROP_WEIGHTS.destroy_place,
      needsTarget: true,
      steps: 1,
      desc: '상대 일반 돌 1개 파괴 후 그 자리에 즉시 착수 (즉시 5목 불가, 4-3 허용)',
      overclockDesc: '발동 후 턴 소모 제거'
    },
    bomb_stone: {
      id: 'bomb_stone',
      name: '폭탄 돌 두기',
      icon: '💣',
      tier: 'tactical',
      category: 'attack',
      weight: ITEM_DROP_WEIGHTS.bomb_stone,
      needsTarget: true,
      steps: 1,
      desc: `5목 연결 가능한 돌 착수, ${BOMB_FUSE_TURNS}턴 뒤 자폭해 주변 3×3 일반 돌 파괴`,
      overclockDesc: `자폭 타이머 ${BOMB_FUSE_TURNS}턴 → ${BOMB_OVERCLOCK_FUSE_TURNS}턴 단축 + 파괴 범위 4×4 확대`
    },
    line_laser: {
      id: 'line_laser',
      name: '직선 레이저',
      icon: '☄️',
      tier: 'rare',
      category: 'attack',
      weight: ITEM_DROP_WEIGHTS.line_laser,
      needsTarget: true,
      steps: 2,
      desc: `선택 방향 1줄 폭 일반 돌 파괴 후 ${LASER_BURN_TURNS}턴간 화염 장판 생성`,
      overclockDesc: `3줄 폭 확대 + 화염 장판 ${LASER_OVERCLOCK_BURN_TURNS}턴`
    },
    calamity_doom: {
      id: 'calamity_doom',
      name: '재앙의 심판',
      icon: '☄️',
      tier: 'mythic',
      category: 'attack',
      weight: ITEM_DROP_WEIGHTS.calamity_doom,
      freeAction: true,
      needsTarget: false,
      steps: 0,
      desc: `${CALAMITY_DOOM_TURNS}턴 동안 매 턴 종료 시 모든 면역·방어를 무시하고 무작위 상대 실제 돌 1개를 직격 파괴합니다. (바로 착수)`
    },

    // ===================== 이동기 (5종) =====================
    shockwave: {
      id: 'shockwave',
      name: '충격파',
      icon: '🌊',
      tier: 'common',
      category: 'move',
      weight: ITEM_DROP_WEIGHTS.shockwave,
      needsTarget: true,
      steps: 1,
      desc: '인접 8방향 돌을 바깥으로 1칸 밀어냄 (막혀 있으면 뛰어넘어 2칸 뒤 도약)',
      overclockDesc: '작용 반경 인접 2칸으로 확대'
    },
    magnet_pull: {
      id: 'magnet_pull',
      name: '자석 끌어당기기',
      icon: '🧲',
      tier: 'common',
      category: 'move',
      weight: ITEM_DROP_WEIGHTS.magnet_pull,
      needsTarget: true,
      steps: 1,
      desc: '지정 빈칸 반경 2칸 내 일반 돌을 중심으로 1칸씩 흡인 (즉시 5목 돌 제외)',
      overclockDesc: '끌어당기기 반경 2칸 → 3칸 확대'
    },
    swap: {
      id: 'swap',
      name: '자리 바꾸기',
      icon: '🔀',
      tier: 'rare',
      category: 'move',
      weight: ITEM_DROP_WEIGHTS.swap,
      freeAction: true,
      needsTarget: true,
      steps: 2,
      desc: '내 돌과 상대 돌 1개 위치 교환 후 정상 착수 (즉시 5목 불가)',
      overclockDesc: `이동한 내 돌 ${SWAP_OVERCLOCK_IMMUNITY_TURNS}턴 이상 효과 면역`
    },
    chain_infect: {
      id: 'chain_infect',
      name: '연쇄 흡수',
      icon: '🦠',
      tier: 'rare',
      category: 'move',
      weight: ITEM_DROP_WEIGHTS.chain_infect,
      needsTarget: true,
      steps: 1,
      desc: '선택한 상대 돌과 상하좌우로 연결된 같은 색 돌(최대 4개) 흡수 (즉시 5목 불가)',
      overclockDesc: '인접 8방향 연결 같은 색 돌 최대 8개까지 흡수'
    },
    telekinesis: {
      id: 'telekinesis',
      name: '염동력 재배치',
      icon: '🔮',
      tier: 'mythic',
      category: 'move',
      weight: ITEM_DROP_WEIGHTS.telekinesis,
      freeAction: true,
      needsTarget: true,
      steps: 2,
      desc: `일반 돌 최대 3개를 원하는 빈칸으로 순간 이동 + 이동된 돌 ${TELEKINESIS_IMMUNITY_TURNS}턴간 효과 면역 (즉시 5목 불가 · 바로 착수)`
    },

    // ===================== 변수기 (13종) =====================
    fake_stone: {
      id: 'fake_stone',
      name: '가짜 돌 심기',
      icon: '🎭',
      tier: 'common',
      category: 'chaos',
      weight: ITEM_DROP_WEIGHTS.fake_stone,
      freeAction: false,
      needsTarget: true,
      steps: 2,
      desc: `가짜(미끼) 돌 1개와 진짜 돌 1개를 순서대로 고르면 동시에 공개·착수됩니다. (${FAKE_STONE_TURNS}턴 유지 · 좌표 비닉 · 턴 1회 소모)`,
      overclockDesc: `가짜 돌 2개 + 진짜 돌 1개를 동시에 공개·착수 (좌표 비닉 · 턴 1회 소모)`
    },
    landmine: {
      id: 'landmine',
      name: '지뢰 매설',
      icon: '🧨',
      tier: 'common',
      category: 'chaos',
      weight: ITEM_DROP_WEIGHTS.landmine,
      freeAction: true,
      needsTarget: true,
      steps: 1,
      desc: `${LANDMINE_TURNS}턴간 투명 지뢰를 설치합니다 (발동 시 밟은 돌+인접한 상하좌우 돌 전부 폭파)`,
      overclockDesc: '투명 지뢰 2곳 동시 매설'
    },
    reverse_turn: {
      id: 'reverse_turn',
      name: '순서 반전',
      icon: '🔄',
      tier: 'common',
      category: 'chaos',
      weight: ITEM_DROP_WEIGHTS.reverse_turn,
      freeAction: true,
      needsTarget: false,
      steps: 0,
      desc: '3인 진행 방향 즉시 반전',
      overclockDesc: `반전 직후 ${REVERSE_BONUS_ROUNDS}바퀴 동안 내 턴 제한시간 +${REVERSE_BONUS_SEC}초 / 상대 턴 제한시간 -${REVERSE_PENALTY_SEC}초`
    },
    color_shuffle: {
      id: 'color_shuffle',
      name: '3×3 색 섞기',
      icon: '🎨',
      tier: 'common',
      category: 'chaos',
      weight: ITEM_DROP_WEIGHTS.color_shuffle,
      needsTarget: true,
      steps: 1,
      desc: '3×3 내 일반 돌을 다른 2색 중 무작위로 변환 (즉시 5목 불가)',
      overclockDesc: '적용 구역 4×4로 확장'
    },
    drop_joker: {
      id: 'drop_joker',
      name: '별돌 추가 투하',
      icon: '🌠',
      tier: 'common',
      category: 'chaos',
      weight: ITEM_DROP_WEIGHTS.drop_joker,
      freeAction: true,
      needsTarget: false,
      steps: 0,
      desc: '무작위 빈칸에 공용 별돌 1개 생성 후 정상 착수',
      overclockDesc: '원하는 위치에 공용 별돌(★) 1개 지정 생성 후 턴 종료'
    },
    enemy_of_enemy: {
      id: 'enemy_of_enemy',
      name: '적의 적은 친구',
      icon: '🤝',
      tier: 'common',
      category: 'chaos',
      weight: ITEM_DROP_WEIGHTS.enemy_of_enemy,
      freeAction: true,
      needsTarget: true,
      steps: 1,
      desc: '상대 A의 일반 돌 1개를 다른 상대 B의 색으로 변환',
      overclockDesc: '인접한 A의 돌 포함 최대 2개를 B의 색으로 변환'
    },
    pandora_drop: {
      id: 'pandora_drop',
      name: '판도라의 투하',
      icon: '📦',
      tier: 'common',
      category: 'chaos',
      weight: ITEM_DROP_WEIGHTS.pandora_drop,
      needsTarget: true,
      steps: 1,
      desc: '상대 아이템 1개 소각 + 제3자 돌 주변에 ? 상자 1개를 스폰',
      overclockDesc: '상대 아이템 최대 2개 소각 + ? 상자 2개 스폰'
    },
    copy_item: {
      id: 'copy_item',
      name: '아이템 복사',
      icon: '📋',
      tier: 'tactical',
      category: 'chaos',
      weight: ITEM_DROP_WEIGHTS.copy_item,
      needsTarget: true,
      steps: 1,
      desc: '직전에 타인이 사용한 아이템 복사 후 즉시 발동',
      overclockDesc: '강화 아이템으로 발동되고 착수 1회 추가'
    },
    steal_item: {
      id: 'steal_item',
      name: '아이템 뺏기',
      icon: '🦝',
      tier: 'tactical',
      category: 'chaos',
      weight: ITEM_DROP_WEIGHTS.steal_item,
      needsTarget: true,
      steps: 1,
      desc: '상대 아이템 1개 강탈 후 즉시 사용 (빈손이면 무작위 발동)',
      overclockDesc: '강화 아이템으로 발동되고 정상 착수 1회 추가'
    },
    slot_shift: {
      id: 'slot_shift',
      name: '슬롯 대이동',
      icon: '🎰',
      tier: 'tactical',
      category: 'chaos',
      weight: ITEM_DROP_WEIGHTS.slot_shift,
      needsTarget: false,
      steps: 0,
      desc: '모든 플레이어의 보유 슬롯(오버클럭 미 포함)을 진행 방향으로 1칸씩 회전',
      overclockDesc: '내가 얻은 아이템은 등급이 상승.(신화의 경우 다른 신화 아이템 선택가능)'
    },
    underdog_strike: {
      id: 'underdog_strike',
      name: '약자 지원 폭격',
      icon: '⚖️',
      tier: 'tactical',
      category: 'chaos',
      weight: ITEM_DROP_WEIGHTS.underdog_strike,
      needsTarget: true,
      steps: 1,
      desc: '3×3 내 일반 돌을 돌 개수가 가장 적은 플레이어 색으로 일괄 변환',
      overclockDesc: '적용 구역 4×4로 확장'
    },
    mirror_flip: {
      id: 'mirror_flip',
      name: '거울 반전',
      icon: '🪞',
      tier: 'rare',
      category: 'chaos',
      weight: ITEM_DROP_WEIGHTS.mirror_flip,
      needsTarget: true,
      steps: 2,
      desc: '5×5 내 일반 돌 위치를 좌우 또는 상하 대칭 반전 (즉시 5목 불가)',
      overclockDesc: '반전 직후 정상 착수 1회 추가'
    },
    tricolor_cycle: {
      id: 'tricolor_cycle',
      name: '삼색 윤회',
      icon: '☯️',
      tier: 'mythic',
      category: 'chaos',
      weight: ITEM_DROP_WEIGHTS.tricolor_cycle,
      freeAction: true,
      needsTarget: true,
      steps: 1,
      desc: '안전지대 모든 일반 돌 색을 시계/반시계로 1단계 순환 후 정상 착수 (즉시 5목 돌 제외)'
    },

    // ===================== 5종 전장 맵 전용 공용 아이템 (10종) =====================
    lightning_rod: {
      id: 'lightning_rod',
      name: '피뢰침 돌 두기',
      icon: '⚡',
      tier: 'common',
      rarity: 'common',
      category: 'defense',
      exclusiveMap: 'lightning_plain',
      weight: ITEM_DROP_WEIGHTS.lightning_rod,
      freeAction: false,
      needsTarget: true,
      steps: 1,
      desc: '번개에 안 부서지는 내 돌을 둡니다. 다음 번개가 칠 때 최대 5칸을 이 돌 주변으로 끌어당깁니다.',
      overclockDesc: '번개를 끌어당긴 뒤 인접 8칸 내 상대 일반 돌 1개까지 즉시 추가 파괴'
    },
    call_thundercloud: {
      id: 'call_thundercloud',
      name: '먹구름 부르기',
      icon: '🌩️',
      tier: 'tactical',
      rarity: 'tactical',
      category: 'attack',
      exclusiveMap: 'lightning_plain',
      weight: ITEM_DROP_WEIGHTS.call_thundercloud,
      freeAction: false,
      needsTarget: true,
      steps: 1,
      desc: '안전지대 1칸에 먹구름을 띄워, 다음 내 차례가 시작될 때 대상 칸과 상하좌우로 연결된 상대 일반 돌 최대 3개를 연쇄 감전 파괴합니다.',
      overclockDesc: '기다리지 않고 즉시 연쇄 낙뢰를 내려 연결된 상대 일반 돌 최대 4개를 파괴한 뒤 정상 착수 1회 추가'
    },
    gust_blow: {
      id: 'gust_blow',
      name: '돌풍 불어넣기',
      icon: '🌪️',
      tier: 'common',
      rarity: 'common',
      category: 'move',
      exclusiveMap: 'gale_canyon',
      weight: ITEM_DROP_WEIGHTS.gust_blow,
      freeAction: false,
      needsTarget: true,
      steps: 2,
      desc: '가로 또는 세로 1줄을 골라 원하는 방향으로 그 줄의 일반 돌을 1칸씩 밉니다. (즉시 5목 불가)',
      overclockDesc: '선택 줄 양옆 포함 연속 3줄 너비를 밀어낸 뒤 빈칸에 정상 착수 1회 추가'
    },
    anchor_stone: {
      id: 'anchor_stone',
      name: '묵직한 닻 돌',
      icon: '⚓',
      tier: 'tactical',
      rarity: 'tactical',
      category: 'defense',
      exclusiveMap: 'gale_canyon',
      weight: ITEM_DROP_WEIGHTS.anchor_stone,
      freeAction: false,
      needsTarget: true,
      steps: 1,
      desc: `강풍·충격파 등 모든 이동 효과에 절대 밀리지 않는 내 돌을 ${ANCHOR_STONE_TURNS}턴간 둡니다. (5목 연결 가능)`,
      overclockDesc: `지속 시간 ${ANCHOR_STONE_TURNS}턴 → ${ANCHOR_STONE_OVERCLOCK_TURNS}턴 + 인접 8칸 내 내 돌들도 이동 효과 면역`
    },
    smoke_bomb: {
      id: 'smoke_bomb',
      name: '연막탄 던지기',
      icon: '🌫️',
      tier: 'tactical',
      rarity: 'tactical',
      category: 'chaos',
      exclusiveMap: 'fog_forest',
      weight: ITEM_DROP_WEIGHTS.smoke_bomb,
      freeAction: true,
      needsTarget: true,
      steps: 1,
      desc: `원하는 5×5 구역에 ${SMOKE_BOMB_TURNS}턴간 연막을 뿌려 기존·신규 돌을 회색 ? 돌로 위장하고 구역 내 착수 시 5×5 내 유령 분신을 생성합니다.`,
      overclockDesc: `7×7 구역 확대 + ${SMOKE_BOMB_OVERCLOCK_TURNS}턴 유지`
    },
    fog_peek: {
      id: 'fog_peek',
      name: '안개 훔쳐보기',
      icon: '🔭',
      tier: 'common',
      rarity: 'common',
      category: 'chaos',
      exclusiveMap: 'fog_forest',
      weight: ITEM_DROP_WEIGHTS.fog_peek,
      freeAction: true,
      needsTarget: false,
      steps: 0,
      desc: '이번 턴 동안 모든 회색 ? 돌의 실제 색과 유령 분신 여부를 내 화면에서만 투시한 뒤 정상 착수합니다.',
      overclockDesc: '투시로 확인한 안개 속 상대 실제 돌(유령 분신 제외) 1개를 내 색으로 몰래 교체한 뒤 정상 착수 1회 추가'
    },
    cool_lava: {
      id: 'cool_lava',
      name: '용암 식히기',
      icon: '🪨',
      tier: 'common',
      rarity: 'common',
      category: 'defense',
      exclusiveMap: 'lava_zone',
      weight: ITEM_DROP_WEIGHTS.cool_lava,
      freeAction: false,
      needsTarget: true,
      steps: 1,
      desc: '생성된 용암 타일 1곳을 식혀 즉시 내 일반 돌로 바꿉니다. (즉시 5목 불가)',
      overclockDesc: '용암 타일 최대 2곳을 연속 식혀 내 일반 돌로 변경'
    },
    open_fissure: {
      id: 'open_fissure',
      name: '용암 틈새 열기',
      icon: '🌋',
      tier: 'tactical',
      rarity: 'tactical',
      category: 'attack',
      exclusiveMap: 'lava_zone',
      weight: ITEM_DROP_WEIGHTS.open_fissure,
      freeAction: true,
      needsTarget: true,
      steps: 1,
      desc: `안전지대 3×3 구역의 빈칸을 ${OPEN_FISSURE_TURNS}턴 동안 착수 불가 용암 타일로 만든 뒤 정상 착수합니다.`,
      overclockDesc: `용암 지속 ${OPEN_FISSURE_TURNS}턴 → ${OPEN_FISSURE_OVERCLOCK_TURNS}턴 + 해당 3×3 구역 내 상대 일반 돌 1개까지 녹여 용암 타일로 전환`
    },
    treasure_magnet: {
      id: 'treasure_magnet',
      name: '보물 자석',
      icon: '🧲',
      tier: 'common',
      rarity: 'common',
      category: 'move',
      exclusiveMap: 'treasure_vault',
      weight: ITEM_DROP_WEIGHTS.treasure_magnet,
      freeAction: true,
      needsTarget: true,
      steps: 1,
      desc: '판 위 ? 상자 1개를 원격으로 즉시 획득한 뒤 정상 착수합니다.',
      overclockDesc: '판 위 ? 상자 최대 2개를 원격 획득한 뒤 정상 착수'
    },
    golden_duplicator: {
      id: 'golden_duplicator',
      name: '황금 복제기',
      icon: '🪞',
      tier: 'rare',
      rarity: 'rare',
      category: 'chaos',
      exclusiveMap: 'treasure_vault',
      weight: ITEM_DROP_WEIGHTS.golden_duplicator,
      freeAction: true,
      needsTarget: false,
      steps: 0,
      desc: '내 반대편 슬롯의 비신화 아이템 1개를 똑같이 복제해 가져온 뒤 정상 착수합니다.',
      overclockDesc: '일반 슬롯의 비신화 아이템을 오버클럭 슬롯에 즉시 강화 완료 상태로 복제 후 정상 착수'
    },

    // ===================== 신규 공용 아이템 9종 =====================
    time_lock: {
      id: 'time_lock',
      name: '시간 고정',
      icon: '🕰️',
      tier: 'common',
      rarity: 'common',
      category: 'defense',
      weight: ITEM_DROP_WEIGHTS.time_lock,
      freeAction: true,
      needsTarget: true,
      steps: 2,
      desc: '내 돌 최대 2개의 자동 삭제를 영구 방지하고, 9턴간 이동·색 변화를 막습니다. (바로 착수)',
      overclockDesc: '최대 3개 선택 + 파괴 1회 방어막 추가'
    },
    guardian_decoy: {
      id: 'guardian_decoy',
      name: '수호 대리석',
      icon: '🫧',
      tier: 'common',
      rarity: 'common',
      category: 'defense',
      weight: ITEM_DROP_WEIGHTS.guardian_decoy,
      freeAction: false,
      needsTarget: true,
      steps: 1,
      desc: '9턴간 4×4 보호 구역을 만듭니다. 안의 내 돌이 공격받으면 이 돌만 대신 부서집니다. (불길 차단)',
      overclockDesc: '지속 시간 12턴으로 증가'
    },
    thorn_stone: {
      id: 'thorn_stone',
      name: '가시 방패 돌',
      icon: '🛡️',
      tier: 'tactical',
      rarity: 'tactical',
      category: 'defense',
      weight: ITEM_DROP_WEIGHTS.thorn_stone,
      freeAction: false,
      needsTarget: true,
      steps: 1,
      desc: '9턴간 유지되는 돌을 둡니다. 상대가 부수거나 바꾸려 하면 1번 막고 상대 돌 1개를 부숩니다.',
      overclockDesc: '지속 12턴 + 반격 시 상대 돌 2개 파괴'
    },
    afterimage_revive: {
      id: 'afterimage_revive',
      name: '잔상 복원',
      icon: '✨',
      tier: 'rare',
      rarity: 'rare',
      category: 'defense',
      weight: ITEM_DROP_WEIGHTS.afterimage_revive,
      freeAction: false,
      needsTarget: true,
      steps: 1,
      desc: '최근 6턴 내 사라진 내 돌 1개를 되살리고 6턴간 파괴를 막습니다. (즉시 5목 불가)',
      overclockDesc: '되살린 뒤 바로 1번 더 착수'
    },
    shield_breaker: {
      id: 'shield_breaker',
      name: '파쇄 망치',
      icon: '🔨',
      tier: 'common',
      rarity: 'common',
      category: 'attack',
      weight: ITEM_DROP_WEIGHTS.shield_breaker,
      freeAction: true,
      needsTarget: true,
      steps: 1,
      desc: '방어나 보호가 걸린 칸 1곳을 무시하고 바로 부숩니다. (바로 착수)',
      overclockDesc: '중심 3×3의 모든 방어·보호 효과 한 번에 해제'
    },
    chain_curse: {
      id: 'chain_curse',
      name: '사슬 저주',
      icon: '⛓️',
      tier: 'tactical',
      rarity: 'tactical',
      category: 'attack',
      weight: ITEM_DROP_WEIGHTS.chain_curse,
      freeAction: true,
      needsTarget: true,
      steps: 2,
      desc: '상대 돌 2개를 9턴간 묶습니다. 하나가 부서지거나 색이 바뀌면 나머지도 함께 부서집니다. (바로 착수)',
      overclockDesc: '최대 3개 묶기 + 부서진 칸 3턴 봉인'
    },
    spreading_ember: {
      id: 'spreading_ember',
      name: '번지는 불씨',
      icon: '🔥',
      tier: 'rare',
      rarity: 'rare',
      category: 'attack',
      weight: ITEM_DROP_WEIGHTS.spreading_ember,
      freeAction: true,
      needsTarget: true,
      steps: 1,
      desc: `지정 빈칸에 ${EMBER_TURNS}턴간 불타는 불씨를 설치합니다. 불씨 위는 착수 불가이며 매 턴 종료 시 인접 8방향 돌 1개를 소각합니다. (바로 착수)`,
      overclockDesc: `불씨 유지 시간 ${EMBER_TURNS}턴 → ${EMBER_OVERCLOCK_TURNS}턴 연장`
    },
    ice_slide: {
      id: 'ice_slide',
      name: '빙판 활주',
      icon: '🛷',
      tier: 'common',
      rarity: 'common',
      category: 'move',
      weight: ITEM_DROP_WEIGHTS.ice_slide,
      freeAction: true,
      needsTarget: true,
      steps: 2,
      desc: '내 돌 1개를 한 방향으로 막힐 때까지 쭉 밉니다. (즉시 5목 불가 · 바로 착수)',
      overclockDesc: '상대 돌도 가능 + 바깥 구역 끝까지 밀기'
    },
    mimic_box: {
      id: 'mimic_box',
      name: '미믹 상자',
      icon: '👾',
      tier: 'tactical',
      rarity: 'tactical',
      category: 'chaos',
      weight: ITEM_DROP_WEIGHTS.mimic_box,
      freeAction: true,
      needsTarget: true,
      steps: 1,
      desc: `판 위 기존 ? 상자를 ${MIMIC_BOX_TURNS}턴간 미믹으로 비밀 감염시킵니다(? 상자 0개면 진짜 1개 + 미믹 1개 무작위 투하). 상대가 밟으면 아이템 소각(빈손 -${MIMIC_TIME_PENALTY_SEC}초) + 내 돌 변환`,
      overclockDesc: '기존 ? 상자 최대 2개 감염 + 연동 가짜 돌 1개 설치(? 상자 0개면 다음 정기 스폰 턴에 진짜 2개+미믹 2개 동시 출현). 함정 발동 시 가짜 돌 실체화'
    },

    // ===================== 하이리스크 하이리턴 신규 공용 8종 =====================
    blood_oath: {
      id: 'blood_oath',
      name: '피의 맹세',
      icon: '🩸',
      tier: 'tactical',
      rarity: 'tactical',
      category: 'defense',
      weight: ITEM_DROP_WEIGHTS.blood_oath,
      freeAction: false,
      needsTarget: true,
      steps: 3,
      prompt: '바칠 내 돌 2개를 고른 뒤, 영구 보호할 내 돌 1개를 고르세요.',
      desc: '내 돌 2개를 스스로 부수는 대신, 선택한 내 돌 1개에 영구 완전 면역(파괴·이동·색 변환·자동 삭제 차단)을 줍니다.',
      overclockDesc: '희생하는 내 돌 1개로 감소 + 영구 면역 대상 2개로 증가'
    },
    last_stand: {
      id: 'last_stand',
      name: '배수의 진',
      icon: '🏰',
      tier: 'rare',
      rarity: 'rare',
      category: 'defense',
      weight: ITEM_DROP_WEIGHTS.last_stand,
      freeAction: true,
      needsTarget: false,
      steps: 0,
      prompt: '배수의 진이 발동되었습니다. 정상 착수를 진행하세요.',
      desc: `내 다른 칸 아이템이 사라지고 1바퀴 동안 제한 시간이 ${LAST_STAND_TIME_LIMIT_SEC}초로 줄지만, ${LAST_STAND_IMMUNITY_TURNS}턴간 내 모든 돌이 밀림·색 변환에 면역이 됩니다. (바로 착수)`,
      overclockDesc: '제한 시간 감소 페널티 삭제 + 면역 지속 9턴으로 증가'
    },
    meteor_sacrifice: {
      id: 'meteor_sacrifice',
      name: '자폭 유성',
      icon: '☄️',
      tier: 'rare',
      rarity: 'rare',
      category: 'attack',
      weight: ITEM_DROP_WEIGHTS.meteor_sacrifice,
      freeAction: false,
      needsTarget: true,
      steps: 1,
      prompt: '자폭시킬 내 돌 1개를 고르세요.',
      desc: '내 돌 1개를 희생해 그 돌 중심 3×3 구역의 모든 돌(면역·방어 포함)과 장판을 전부 날려버립니다.',
      overclockDesc: '폭발 범위 5×5로 확대 + 폭발 직후 바로 1번 더 착수'
    },
    assassinate_pact: {
      id: 'assassinate_pact',
      name: '암살 계약',
      icon: '🗡️',
      tier: 'tactical',
      rarity: 'tactical',
      category: 'attack',
      weight: ITEM_DROP_WEIGHTS.assassinate_pact,
      freeAction: true,
      needsTarget: true,
      steps: 2,
      prompt: '부술 상대 돌 2개를 차례대로 고르세요.',
      desc: '상대 2명에게 각각 아이템을 지급(보유 중이면 등급 상승)하는 대신, 상대 돌 2개를 즉시 부숩니다. (즉시 5목 불가 · 바로 착수)',
      overclockDesc: '상대에게 주는 보상 대상 무작위 1명으로 감소 + 부순 칸 3턴 봉인'
    },
    overdrive_leap: {
      id: 'overdrive_leap',
      name: '과부하 도약',
      icon: '⚡',
      tier: 'rare',
      rarity: 'rare',
      category: 'move',
      weight: ITEM_DROP_WEIGHTS.overdrive_leap,
      freeAction: false,
      needsTarget: true,
      steps: 2,
      prompt: '연속으로 둘 빈칸 2곳을 차례대로 고르세요.',
      desc: '다음 내 차례를 1번 쉬는 대신, 이번 턴에 빈칸 2곳에 연속으로 착수합니다. (즉시 5목 가능)',
      overclockDesc: '다음 차례 휴식 페널티가 사라짐 (순수 2연속 착수)'
    },
    cataclysm_swap: {
      id: 'cataclysm_swap',
      name: '대격변 회오리',
      icon: '🌪️',
      tier: 'tactical',
      rarity: 'tactical',
      category: 'move',
      weight: ITEM_DROP_WEIGHTS.cataclysm_swap,
      freeAction: true,
      needsTarget: true,
      steps: 1,
      prompt: '돌 위치를 뒤섞을 4×4 구역의 중심 칸을 고르세요.',
      desc: '내 돌까지 포함해 선택한 4×4 구역 안의 모든 돌 위치를 무작위로 뒤섞은 뒤 바로 착수합니다. (즉시 5목 가능)',
      overclockDesc: '뒤섞은 뒤 내 돌 1개를 옆 빈칸으로 1칸 추가 이동 후 바로 착수'
    },
    crown_gambit: {
      id: 'crown_gambit',
      name: '왕관 승부',
      icon: '👑',
      tier: 'mythic',
      rarity: 'mythic',
      category: 'chaos',
      weight: ITEM_DROP_WEIGHTS.crown_gambit,
      freeAction: false,
      needsTarget: true,
      steps: 1,
      prompt: '2바퀴 동안 지켜낼 왕관 돌을 둘 빈칸을 고르세요.',
      desc: '왕관 돌을 둡니다. 2바퀴(6턴) 안에 깨지면 깬 상대가 일반 돌 2개를 지정 착수하지만, 살아남으면 시전자가 공용 별돌(★) 2개를 지정 착수하고 이후 4목만 완성해도 승리합니다.',
      overclockDesc: '(신화 등급: 오버클럭 불가)'
    },
    all_in_dice: {
      id: 'all_in_dice',
      name: '올인 주사위',
      icon: '🎲',
      tier: 'tactical',
      rarity: 'tactical',
      category: 'chaos',
      weight: ITEM_DROP_WEIGHTS.all_in_dice,
      freeAction: true,
      needsTarget: false,
      steps: 0,
      prompt: '올인 주사위 결과가 적용되었습니다. 정상 착수를 진행하세요.',
      desc: '50% 확률로 내 돌 2개가 사라지고, 50% 확률로 빈칸 2곳에 내 돌이 동시에 추가 생성됩니다. (즉시 5목 가능 · 바로 착수)',
      overclockDesc: '성공 확률 75%로 상승 + 실패 시 사라지는 돌 1개로 감소'
    }
  };

  function isItemUnlockedAtTurn(type, moveCount = 0) {
    const meta = ITEM_META[type];
    if (!meta) return false;
    const turn = Number.isFinite(moveCount) ? moveCount : 0;
    if (meta.tier === 'mythic') return turn >= MYTHIC_UNLOCK_TURN;
    if (meta.tier === 'rare') return turn >= RARE_UNLOCK_TURN;
    return true;
  }

  function pickWeightedByKey(items, getWeight) {
    let total = 0;
    for (let i = 0; i < items.length; i++) {
      total += Math.max(0, getWeight(items[i]) || 0);
    }
    if (total <= 0) {
      return items[Math.floor(Math.random() * items.length)];
    }
    let roll = Math.random() * total;
    for (let i = 0; i < items.length; i++) {
      roll -= Math.max(0, getWeight(items[i]) || 0);
      if (roll < 0) return items[i];
    }
    return items[items.length - 1];
  }

  function rollDynamicItemType(moveCount = 0, poolTypes = ITEM_TYPES, mapId = 'none') {
    const sourcePool = Array.isArray(poolTypes) && poolTypes.length > 0 ? poolTypes : ITEM_TYPES;
    const unlocked = sourcePool.filter((t) => ITEM_META[t] && isItemUnlockedAtTurn(t, moveCount));
    if (unlocked.length === 0) {
      return sourcePool[Math.floor(Math.random() * sourcePool.length)];
    }

    // Independent mythic tier roll (15+ turns): roll mythic chance first across all 5 mythics equally (2.0% each)
    const allMythicPool = unlocked.filter((t) => ITEM_META[t].tier === 'mythic');
    if (moveCount >= MYTHIC_UNLOCK_TURN && allMythicPool.length > 0 && Math.random() < MYTHIC_CATEGORY_CHANCE) {
      return pickWeightedByKey(
        allMythicPool,
        (t) => ITEM_DROP_WEIGHTS[t] || (ITEM_META[t] && ITEM_META[t].weight) || 1
      );
    }

    const regularUnlocked = unlocked.filter((t) => ITEM_META[t].tier !== 'mythic');
    const activeMapId = mapId && mapId !== 'none' ? mapId : 'none';

    if (activeMapId !== 'none') {
      const mapExclusivePool = regularUnlocked.filter(
        (t) => ITEM_META[t] && ITEM_META[t].exclusiveMap === activeMapId
      );
      if (mapExclusivePool.length > 0 && Math.random() < MAP_EXCLUSIVE_ITEM_CHANCE) {
        return pickWeightedByKey(
          mapExclusivePool,
          (t) => ITEM_DROP_WEIGHTS[t] || (ITEM_META[t] && ITEM_META[t].weight) || 1
        );
      }
    }

    const baseGlobalPool = regularUnlocked.filter((t) => ITEM_META[t] && !ITEM_META[t].exclusiveMap);
    const basePool = baseGlobalPool.length > 0 ? baseGlobalPool : (regularUnlocked.length > 0 ? regularUnlocked : unlocked);

    const phase = getItemPhaseForTurn(moveCount);
    const activeCats = Object.keys(phase.weights).filter((cat) =>
      basePool.some((t) => ITEM_META[t].category === cat)
    );
    const chosenCat = activeCats.length > 0
      ? pickWeightedByKey(activeCats, (cat) => phase.weights[cat])
      : ITEM_META[basePool[0]].category;

    const catItems = basePool.filter((t) => ITEM_META[t].category === chosenCat);
    const finalPool = catItems.length > 0 ? catItems : basePool;
    return pickWeightedByKey(finalPool, (t) => ITEM_DROP_WEIGHTS[t] || (ITEM_META[t] && ITEM_META[t].weight) || 1);
  }

  function rollWeightedItemType(moveCount = 0, mapId = 'none') {
    return rollDynamicItemType(moveCount, ITEM_TYPES, mapId);
  }

  function rollOverclockMutationType(excludeType = null, mapId = 'none') {
    const activeMapId = mapId && mapId !== 'none' ? mapId : 'none';
    const chaosPool = ITEM_TYPES.filter(
      (t) =>
        ITEM_META[t] &&
        ITEM_META[t].category === 'chaos' &&
        ITEM_META[t].tier !== 'mythic' &&
        (!ITEM_META[t].exclusiveMap || ITEM_META[t].exclusiveMap === activeMapId)
    );
    if (chaosPool.length === 0) {
      return ITEM_TYPES[Math.floor(Math.random() * ITEM_TYPES.length)];
    }
    const filtered = chaosPool.length > 1 && excludeType
      ? chaosPool.filter((t) => t !== excludeType)
      : chaosPool;
    const pool = filtered.length > 0 ? filtered : chaosPool;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  const DIRECTIONS = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1]
  ];

  const PLAYER_META = {
    [BLACK]: { id: BLACK, name: '흑돌', short: '흑', colorName: 'black' },
    [WHITE]: { id: WHITE, name: '백돌', short: '백', colorName: 'white' },
    [BLUE]: { id: BLUE, name: '청돌', short: '청', colorName: 'blue' }
  };

  const DIFFICULTY_CONFIG = {
    easy: {
      label: '쉬움',
      depth2p: 1,
      depth3p: 1,
      maxCandidates: 10,
      timeBudgetMs: 120,
      randomness: 0.35
    },
    medium: {
      label: '보통',
      depth2p: 2,
      depth3p: 2,
      maxCandidates: 14,
      timeBudgetMs: 320,
      randomness: 0
    },
    hard: {
      label: '어려움',
      depth2p: 4,
      depth3p: 3,
      maxCandidates: 16,
      timeBudgetMs: 650,
      randomness: 0
    }
  };

  function createGrid(size, fillValue) {
    const grid = new Array(size);
    for (let r = 0; r < size; r++) {
      grid[r] = new Array(size).fill(fillValue);
    }
    return grid;
  }

  function cloneGrid(grid) {
    const copy = new Array(grid.length);
    for (let i = 0; i < grid.length; i++) {
      copy[i] = grid[i].slice();
    }
    return copy;
  }

  class OmokGame {
    constructor(options = {}) {
      this.playerCount = options.playerCount === 2 ? 2 : 3;
      this.renjuRule = Boolean(options.renjuRule);
      this.balanceRules = options.balanceRules !== undefined ? Boolean(options.balanceRules) : true;
      this.traitsEnabled = options.traitsEnabled !== undefined ? Boolean(options.traitsEnabled) : true;
      this.boardSize = this.playerCount === 3 ? BOARD_SIZE_3P : BOARD_SIZE_2P;
      this.playerNames = { [BLACK]: '흑돌', [WHITE]: '백돌', [BLUE]: '청돌' };
      this.reset(options);
    }

    isBalanceActive() {
      return this.playerCount === 3 && this.balanceRules;
    }

    hasTrait(player, traitId) {
      return Boolean(
        this.isBalanceActive() &&
        this.traitsEnabled &&
        this.playerTraits &&
        this.playerTraits[player] === traitId
      );
    }

    getPlayerTrait(player) {
      if (!this.isBalanceActive() || !this.traitsEnabled || !this.playerTraits) return null;
      return this.playerTraits[player] || null;
    }

    _pushTraitEvent(ev) {
      if (!ev) return;
      if (!Array.isArray(this._turnTraitEvents)) this._turnTraitEvents = [];
      this._turnTraitEvents.push(ev);
    }

    _flushTraitEvents() {
      const list = Array.isArray(this._turnTraitEvents) ? this._turnTraitEvents.slice() : [];
      this._turnTraitEvents = [];
      return list;
    }

    _addTraitNextTurnTimeBonus(player, extraSec = 10) {
      if (!this.traitNextTurnBonusSec) {
        this.traitNextTurnBonusSec = { [BLACK]: null, [WHITE]: null, [BLUE]: null };
      }
      const prev = this.traitNextTurnBonusSec[player];
      const nextExtra = (prev && typeof prev.extraSec === 'number' ? prev.extraSec : 0) + extraSec;
      this.traitNextTurnBonusSec[player] = {
        extraSec: nextExtra,
        createdTurn: this.moveCount
      };
    }

    _rollCommonItemType() {
      const activeMapId = this.isMapActive() ? this.mapId : 'none';
      const commonPool = ITEM_TYPES.filter(
        (t) =>
          ITEM_META[t] &&
          ITEM_META[t].tier === 'common' &&
          (!ITEM_META[t].exclusiveMap || ITEM_META[t].exclusiveMap === activeMapId)
      );
      if (commonPool.length === 0) return this.rollItemType();
      return pickWeightedByKey(commonPool, (t) => ITEM_DROP_WEIGHTS[t] || 1);
    }

    _rollRareNonMythicItemType() {
      const activeMapId = this.isMapActive() ? this.mapId : 'none';
      const rarePool = ITEM_TYPES.filter(
        (t) =>
          ITEM_META[t] &&
          ITEM_META[t].tier === 'rare' &&
          (!ITEM_META[t].exclusiveMap || ITEM_META[t].exclusiveMap === activeMapId)
      );
      if (rarePool.length === 0) return this.rollItemType();
      return pickWeightedByKey(rarePool, (t) => ITEM_DROP_WEIGHTS[t] || 1);
    }

    _rollUnlockedNonMythicItemType() {
      const activeMapId = this.isMapActive() ? this.mapId : 'none';
      const mapExclusivePool = activeMapId !== 'none'
        ? ITEM_TYPES.filter(
            (t) =>
              ITEM_META[t] &&
              ITEM_META[t].tier !== 'mythic' &&
              ITEM_META[t].exclusiveMap === activeMapId &&
              isItemUnlockedAtTurn(t, this.moveCount)
          )
        : [];
      if (mapExclusivePool.length > 0 && Math.random() < MAP_EXCLUSIVE_ITEM_CHANCE) {
        return pickWeightedByKey(mapExclusivePool, (t) => ITEM_DROP_WEIGHTS[t] || 1);
      }
      const basePool = ITEM_TYPES.filter(
        (t) =>
          ITEM_META[t] &&
          ITEM_META[t].tier !== 'mythic' &&
          !ITEM_META[t].exclusiveMap &&
          isItemUnlockedAtTurn(t, this.moveCount)
      );
      if (basePool.length > 0) {
        return pickWeightedByKey(basePool, (t) => ITEM_DROP_WEIGHTS[t] || 1);
      }
      return this._rollCommonItemType();
    }

    _grantTraitRewardItem(player, traitId, poolKind = 'unlocked_non_mythic') {
      const tMeta = PASSIVE_TRAIT_META[traitId] || { icon: '✨', name: traitId };
      const hasNormal = Boolean(this.heldItems && this.heldItems[player]);
      const hasOverclock = Boolean(this.overclockItems && this.overclockItems[player]);

      if (!hasNormal || !hasOverclock) {
        const itemType = poolKind === 'common'
          ? this._rollCommonItemType()
          : this._rollUnlockedNonMythicItemType();
        const iMeta = ITEM_META[itemType];
        const targetSlot = !hasNormal ? 'normal' : 'overclock';
        if (targetSlot === 'normal') {
          this.heldItems[player] = { type: itemType, acquiredTurn: this.moveCount };
        } else {
          this.overclockItems[player] = {
            type: itemType,
            acquiredTurn: this.moveCount,
            insertedTurn: this.moveCount,
            mutated: false
          };
        }
        const slotText = targetSlot === 'overclock' ? '⚡오버클럭 슬롯' : '일반 슬롯';
        const summary = `${tMeta.icon} [${tMeta.name}] 보상: [${iMeta ? iMeta.name : itemType} ${iMeta ? iMeta.icon : '🎁'}] → ${slotText} 지급!`;
        this._addLog('item', `${this.formatPlayerTag(player)} ${summary}`, { player });
        this._pushTraitEvent({
          player,
          traitId,
          rewardKind: 'item',
          itemType,
          slot: targetSlot,
          summary
        });
        return { granted: 'item', itemType, slot: targetSlot };
      }

      this._addTraitNextTurnTimeBonus(player, 10);
      const summary = `${tMeta.icon} [${tMeta.name}] 슬롯 만석 → 다음 턴 제한 시간 +10초 보너스!`;
      this._addLog('item', `${this.formatPlayerTag(player)} ${summary}`, { player });
      this._pushTraitEvent({
        player,
        traitId,
        rewardKind: 'time_bonus',
        bonusSec: 10,
        summary
      });
      return { granted: 'time_bonus', bonusSec: 10 };
    }

    _applyStartOfMatchTraits() {
      if (!this.isBalanceActive() || !this.traitsEnabled || !this.playerTraits) return;
      const players = [BLACK, WHITE, BLUE];
      for (let i = 0; i < players.length; i++) {
        const p = players[i];
        const tid = this.playerTraits[p];
        if (!tid || !PASSIVE_TRAIT_META[tid]) continue;
        if (tid === 'starter_pack' && !this.heldItems[p]) {
          const itemType = this._rollCommonItemType();
          const iMeta = ITEM_META[itemType];
          this.heldItems[p] = { type: itemType, acquiredTurn: 0 };
          if (this.traitStates && this.traitStates[p]) {
            this.traitStates[p].starterPackGranted = true;
          }
          const summary = `🎁 [시작 보급] 시작 일반 아이템 [${iMeta ? iMeta.name : itemType} ${iMeta ? iMeta.icon : '🎁'}] 즉시 지급!`;
          this._addLog('item', `${this.formatPlayerTag(p)} ${summary}`, { player: p });
          this._pushTraitEvent({
            player: p,
            traitId: 'starter_pack',
            rewardKind: 'item',
            itemType,
            slot: 'normal',
            summary
          });
        }
      }
    }

    setPlayerTrait(player, traitId) {
      if (!this.isBalanceActive()) return { ok: false, reason: 'not_active' };
      if (player !== BLACK && player !== WHITE && player !== BLUE) {
        return { ok: false, reason: 'invalid_player' };
      }
      const cleanId = traitId && PASSIVE_TRAIT_META[traitId] ? traitId : null;
      if (!this.playerTraits) {
        this.playerTraits = { [BLACK]: null, [WHITE]: null, [BLUE]: null };
      }
      if (!this.traitStates) {
        this.traitStates = {
          [BLACK]: createInitialTraitState(),
          [WHITE]: createInitialTraitState(),
          [BLUE]: createInitialTraitState()
        };
      }
      if (cleanId) {
        this.traitsEnabled = true;
      }
      this.playerTraits[player] = cleanId;
      this.traitStates[player] = createInitialTraitState();

      let grantedStarterItem = null;
      if (cleanId === 'starter_pack' && !this.heldItems[player]) {
        const itemType = this._rollCommonItemType();
        this.heldItems[player] = { type: itemType, acquiredTurn: this.moveCount };
        this.traitStates[player].starterPackGranted = true;
        grantedStarterItem = itemType;
      }

      const meta = cleanId ? PASSIVE_TRAIT_META[cleanId] : null;
      this._addLog(
        'system',
        meta
          ? `🛠️ [마스터 특성 교체] ${this.formatPlayerTag(player)} → ${meta.icon} ${meta.name}`
          : `🛠️ [마스터 특성 해제] ${this.formatPlayerTag(player)} 패시브 특성 없음`,
        { player }
      );
      return { ok: true, player, traitId: cleanId, grantedStarterItem };
    }

    setPlayerNames(namesMap = {}) {
      const prev = this.playerNames || { [BLACK]: '흑돌', [WHITE]: '백돌', [BLUE]: '청돌' };
      this.playerNames = {
        [BLACK]: typeof namesMap[BLACK] === 'string' && namesMap[BLACK].trim() ? namesMap[BLACK].trim() : prev[BLACK],
        [WHITE]: typeof namesMap[WHITE] === 'string' && namesMap[WHITE].trim() ? namesMap[WHITE].trim() : prev[WHITE],
        [BLUE]: typeof namesMap[BLUE] === 'string' && namesMap[BLUE].trim() ? namesMap[BLUE].trim() : prev[BLUE]
      };
    }

    formatPlayerTag(player) {
      const meta = PLAYER_META[player];
      if (!meta) return '시스템';
      const raw = this.playerNames && this.playerNames[player];
      if (!raw || raw === meta.name) {
        return `[${meta.short}]`;
      }
      return `[${meta.short} · ${raw}]`;
    }

    _addLog(kind, text, extra = {}) {
      const entry = {
        id: this.nextLogId++,
        kind: kind || 'move',
        moveNumber: extra.moveNumber !== undefined ? extra.moveNumber : this.moveCount,
        player: extra.player !== undefined ? extra.player : null,
        text,
        ...(extra.fogSelfText ? { fogSelfText: extra.fogSelfText } : {}),
        ...(extra.fogCell ? { fogCell: extra.fogCell } : {}),
        ...(extra.secretOwnerOnly ? { secretOwnerOnly: true } : {})
      };
      this.logs.push(entry);
      if (this.logs.length > 200) {
        this.logs.splice(0, this.logs.length - 200);
      }
      return entry;
    }

    logTimeoutAutoMove(player, r, c) {
      if (this.isInActiveFogZone(r, c)) {
        return this._addLog(
          'system',
          `⏱️ 시간 초과! ${this.formatPlayerTag(player)} 대신 AI가 🌫️ 안개 구역에 착수`,
          {
            player,
            fogSelfText: `⏱️ 시간 초과! ${this.formatPlayerTag(player)} 대신 AI가 ${formatCoord(r, c)} (🌫️ 안개)에 착수`,
            fogCell: { r, c }
          }
        );
      }
      return this._addLog(
        'system',
        `⏱️ 시간 초과! ${this.formatPlayerTag(player)} 대신 AI가 ${formatCoord(r, c)}에 착수`,
        { player }
      );
    }

    reset(options = {}) {
      if (options.playerCount !== undefined) {
        this.playerCount = options.playerCount === 2 ? 2 : 3;
      }
      if (options.renjuRule !== undefined) {
        this.renjuRule = Boolean(options.renjuRule);
      }
      if (options.balanceRules !== undefined) {
        this.balanceRules = Boolean(options.balanceRules);
      }
      if (options.traitsEnabled !== undefined) {
        this.traitsEnabled = Boolean(options.traitsEnabled);
      } else if (this.traitsEnabled === undefined) {
        this.traitsEnabled = true;
      }
      if (options.mapOption !== undefined && MAP_SELECT_IDS.includes(options.mapOption)) {
        this.mapOption = options.mapOption;
      } else if (!this.mapOption) {
        this.mapOption = 'random';
      }
      if (options.playerNames) {
        this.setPlayerNames(options.playerNames);
      } else if (!this.playerNames) {
        this.playerNames = { [BLACK]: '흑돌', [WHITE]: '백돌', [BLUE]: '청돌' };
      }
      this.boardSize = this.playerCount === 3 ? BOARD_SIZE_3P : BOARD_SIZE_2P;

      if (!this.isBalanceActive()) {
        this.mapId = 'none';
      } else if (options.mapId && (options.mapId === 'none' || MAP_CONCEPT_IDS.includes(options.mapId))) {
        this.mapId = options.mapId;
      } else {
        this.mapId = resolveMapId(this.mapOption);
      }

      this.board = createGrid(this.boardSize, EMPTY);
      this.turnPlaced = createGrid(this.boardSize, 0);
      this.currentPlayer = BLACK;
      this.turnDirection = 1;
      this.moveCount = 0;
      this.moveHistory = [];
      this.lastMove = null;
      this.gameOver = false;
      this.winner = null;
      this.winType = null;
      this.winningLine = null;
      this.winningLines = null;
      this.decisionDetail = null;
      this.undoStack = [];
      this.logs = [];
      this.nextLogId = 1;

      this.safeZone = {
        minRow: 0,
        maxRow: this.boardSize - 1,
        minCol: 0,
        maxCol: this.boardSize - 1
      };
      this.finalZone = null;
      this.shrinkCount = 0;
      this.turnsUntilShrink = null;
      this.initialStones = [];
      this.lastShrinkEvent = null;
      this.criticalThreats = [];
      this.criticalThreatLines = [];
      this.defenseObligations = [];
      this.penaltyPlayer = null;

      this.boardItems = [];
      this.nextItemId = 1;
      this.heldItems = { [BLACK]: null, [WHITE]: null, [BLUE]: null };
      this.overclockItems = { [BLACK]: null, [WHITE]: null, [BLUE]: null };
      this.barriers = [];
      this.walls = [];
      this.nextWallId = 1;
      this.stoneImmunities = [];
      this.sanctuaries = [];
      this.ownerZones = [];
      this.bombs = [];
      this.nextBombId = 1;
      this.fakeStones = [];
      this.nextFakeStoneId = 1;
      this.mines = [];
      this.nextMineId = 1;
      this.lightningRods = [];
      this.nextLightningRodId = 1;
      this.lightningRod = null;
      this.thunderClouds = [];
      this.nextThunderCloudId = 1;
      this.anchorStones = [];
      this.nextAnchorId = 1;
      this.smokeZones = [];
      this.nextSmokeZoneId = 1;
      this.fogPeekPlayer = null;
      this.peekedFogStones = [];
      this.timeLocks = [];
      this.nextTimeLockId = 1;
      this.guardianZones = [];
      this.nextGuardianId = 1;
      this.thornStones = [];
      this.nextThornId = 1;
      this.destroyedStoneHistory = [];
      this.chainedGroups = [];
      this.nextChainGroupId = 1;
      this.embers = [];
      this.nextEmberId = 1;
      this.mimicBoxes = [];
      this.nextMimicBoxId = 1;
      this.nextMimicGroupId = 1;
      this.pendingMimicSpawns = [];
      this.nextPendingMimicId = 1;
      this.calamityEffects = [];
      this.nextCalamityId = 1;
      this._turnCombatTriggers = [];
      this.turnTimeBonuses = { [BLACK]: null, [WHITE]: null, [BLUE]: null };
      this.turnTimePenalties = { [BLACK]: null, [WHITE]: null, [BLUE]: null };
      this.traitNextTurnBonusSec = { [BLACK]: null, [WHITE]: null, [BLUE]: null };
      this.playerTraits = { [BLACK]: null, [WHITE]: null, [BLUE]: null };
      this.traitStates = {
        [BLACK]: createInitialTraitState(),
        [WHITE]: createInitialTraitState(),
        [BLUE]: createInitialTraitState()
      };
      this._turnTraitEvents = [];
      this.permanentFullImmunity = [];
      this.lastStandImmunityTurns = { [BLACK]: 0, [WHITE]: 0, [BLUE]: 0 };
      this.lastStandTimePenaltyRounds = { [BLACK]: 0, [WHITE]: 0, [BLUE]: 0 };
      this._lastStandPenaltyStartTurn = { [BLACK]: -1, [WHITE]: -1, [BLUE]: -1 };
      this.skipNextTurnPlayers = { [BLACK]: false, [WHITE]: false, [BLUE]: false };
      this.crownStones = [];
      this.nextCrownStoneId = 1;
      this.crownStone = null;
      this.fourInARowWin = { [BLACK]: false, [WHITE]: false, [BLUE]: false };
      this.pendingBonusPlacements = null;
      this.bonusPlacementQueue = [];
      this._turnCrownEvents = [];
      this.recentUsedItems = [];
      this.matchId = `m_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      this.matchStartedAt = Date.now();
      this.matchStats = {
        itemsUsedTotal: 0,
        itemsUsedByType: {},
        itemsUsedByPlayer: { [BLACK]: 0, [WHITE]: 0, [BLUE]: 0 },
        overclockUsedCount: 0,
        mapTriggersCount: 0
      };
      this.forcedTarget = null;
      this.forcedTargets = [];
      this.pendingItem = null;
      this.lastItemEvent = null;

      this.mutantStones = [];
      this.nextMutantId = 1;
      this.tempStones = [];
      this.nextTempStoneId = 1;
      this.burnedCells = [];
      this.nextFogGhostId = 1;
      this.mapState = {
        forecast: null,
        sootMarks: [],
        fogZone: null,
        fogHiddenStones: [],
        fogGhostStones: [],
        lavaTiles: [],
        turnsUntilNextForecast: null,
        turnsUntilNextTrigger: null
      };
      this.lastMapEvent = null;

      if (this.isBalanceActive()) {
        this._placeInitialCluster();
        if (this.mapId === 'treasure_vault') {
          let vaultJokers = 0;
          for (let j = 0; j < 2; j++) {
            if (this._spawnJokerStone()) vaultJokers++;
          }
          if (vaultJokers > 0) {
            this._addLog('system', `✨ [보물 창고] 초반 공용 별돌(★) ${vaultJokers}개 기본 배치!`);
          }
        }
        for (let k = 0; k < INITIAL_ITEM_SPAWN_COUNT; k++) {
          this._spawnBoardItem(true);
        }
        this.turnsUntilShrink = SHRINK_INTERVAL;
        this._updateMapCountdowns();
        if (this.isMapActive()) {
          const mMeta = MAP_META[this.mapId];
          this._addLog('system', `🗺️ 전장 맵: ${mMeta.icon} ${mMeta.name} (${mMeta.role}) · ${MAP_FORECAST_MOD}턴 예고 / ${MAP_TRIGGER_MOD}턴 발동`);
        }
        if (this.traitsEnabled && !options.deferTraits) {
          if (options.playerTraits && typeof options.playerTraits === 'object') {
            const pColors = [BLACK, WHITE, BLUE];
            for (let ti = 0; ti < pColors.length; ti++) {
              const pc = pColors[ti];
              const tid = options.playerTraits[pc];
              this.playerTraits[pc] = (tid && PASSIVE_TRAIT_META[tid]) ? tid : null;
            }
          } else {
            const drawn = drawRandomTraits(3);
            this.playerTraits[BLACK] = drawn[0] || null;
            this.playerTraits[WHITE] = drawn[1] || null;
            this.playerTraits[BLUE] = drawn[2] || null;
          }
          const traitSummaryParts = [BLACK, WHITE, BLUE]
            .map((pc) => {
              const tm = this.playerTraits[pc] ? PASSIVE_TRAIT_META[this.playerTraits[pc]] : null;
              return tm ? `${PLAYER_META[pc].short}:${tm.icon}${tm.name}` : null;
            })
            .filter(Boolean);
          if (traitSummaryParts.length > 0) {
            this._addLog('system', `🃏 패시브 특성 배정 · ${traitSummaryParts.join(' / ')}`);
          }
          this._applyStartOfMatchTraits();
        }
        this._addLog('system', `3인 대국 시작 (${this.boardSize}×${this.boardSize}) · 초반 중앙 배치 & ${SHRINK_INTERVAL}턴 구역 축소`);
      } else {
        this._addLog('system', `${this.playerCount}인 대국 시작 (${this.boardSize}×${this.boardSize})`);
      }
    }

    _placeInitialCluster() {
      const players = this.getPlayers();
      const span = CLUSTER_MAX - CLUSTER_MIN + 1;

      for (let pIdx = 0; pIdx < players.length; pIdx++) {
        const player = players[pIdx];
        const count = INITIAL_CLUSTER_COUNT;

        for (let k = 0; k < count; k++) {
          for (let attempt = 0; attempt < 100; attempt++) {
            const r = CLUSTER_MIN + Math.floor(Math.random() * span);
            const c = CLUSTER_MIN + Math.floor(Math.random() * span);
            if (this.board[r][c] !== EMPTY) continue;

            this.board[r][c] = player;
            let formsThreeOrMore = false;
            for (let d = 0; d < DIRECTIONS.length; d++) {
              const [dr, dc] = DIRECTIONS[d];
              if (this._countContiguousLength(r, c, dr, dc, player) >= 3) {
                formsThreeOrMore = true;
                break;
              }
            }

            if (formsThreeOrMore) {
              this.board[r][c] = EMPTY;
              continue;
            }

            this.turnPlaced[r][c] = 0;
            this.initialStones.push({ r, c, player });
            break;
          }
        }
      }
    }

    inBounds(r, c) {
      return r >= 0 && r < this.boardSize && c >= 0 && c < this.boardSize;
    }

    isInSafeZone(r, c) {
      if (!this.inBounds(r, c)) return false;
      if (!this.isBalanceActive()) return true;
      return (
        r >= this.safeZone.minRow &&
        r <= this.safeZone.maxRow &&
        c >= this.safeZone.minCol &&
        c <= this.safeZone.maxCol
      );
    }

    canShrinkSafeZone() {
      if (!this.isBalanceActive() || !this.safeZone) return false;
      return (
        this.safeZone.maxRow - this.safeZone.minRow + 1 > FINAL_ZONE_SIZE ||
        this.safeZone.maxCol - this.safeZone.minCol + 1 > FINAL_ZONE_SIZE
      );
    }

    isJoker(r, c) {
      return this.inBounds(r, c) && this.board[r][c] === JOKER;
    }

    _matchesPlayer(cellValue, player) {
      return cellValue === player || (this.isBalanceActive() && cellValue === JOKER);
    }

    _countSafeZoneEmptyCells() {
      let count = 0;
      for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
        for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
          if (this.board[r][c] === EMPTY) count++;
        }
      }
      return count;
    }

    _countSafeZonePlayableEmptyCells() {
      if (!this.safeZone) return 0;
      let count = 0;
      for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
        for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
          if (
            this.board[r][c] === EMPTY &&
            !this.isFogGhostAt(r, c) &&
            !this.isBarrier(r, c) &&
            !this.isBurned(r, c) &&
            !this.isLavaTile(r, c)
          ) {
            count++;
          }
        }
      }
      return count;
    }

    getJokerCountInSafeZone() {
      if (!this.isBalanceActive()) return 0;
      let count = 0;
      for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
        for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
          if (this.board[r][c] === JOKER) count++;
        }
      }
      return count;
    }

    getOldestStonesInSafeZone(limitPerPlayer = OLDEST_REMOVE_COUNT) {
      if (!this.isBalanceActive()) return [];
      const players = this.getPlayers();
      const result = [];

      for (let pIdx = 0; pIdx < players.length; pIdx++) {
        const player = players[pIdx];
        const stones = [];
        for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
          for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
            if (
              this.board[r][c] === player &&
              !this.isMutantStone(r, c) &&
              !this.isTempStone(r, c) &&
              !this.isFakeStone(r, c) &&
              !this.isPermanentOldestExempt(r, c)
            ) {
              stones.push({
                r,
                c,
                player,
                turnPlaced: this.turnPlaced[r][c]
              });
            }
          }
        }
        stones.sort((a, b) => (a.turnPlaced - b.turnPlaced) || ((a.r * this.boardSize + a.c) - (b.r * this.boardSize + b.c)));
        const effLimit = this.hasTrait(player, 'survivor') ? Math.min(limitPerPlayer, 1) : limitPerPlayer;
        for (let i = 0; i < Math.min(effLimit, stones.length); i++) {
          result.push(stones[i]);
        }
      }

      return result;
    }

    getExpiringStones() {
      if (
        !this.isBalanceActive() ||
        this.gameOver ||
        this.turnsUntilShrink === null ||
        this.turnsUntilShrink > EXPIRE_WARNING_TURNS
      ) {
        return [];
      }
      return this.getOldestStonesInSafeZone(OLDEST_REMOVE_COUNT);
    }

    _removeOldestStones() {
      const players = this.getPlayers();
      const survivorSavedPlayers = [];
      for (let i = 0; i < players.length; i++) {
        const p = players[i];
        if (!this.hasTrait(p, 'survivor')) continue;
        let eligible = 0;
        for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow && eligible < 2; r++) {
          for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol && eligible < 2; c++) {
            if (
              this.board[r][c] === p &&
              !this.isMutantStone(r, c) &&
              !this.isTempStone(r, c) &&
              !this.isFakeStone(r, c) &&
              !this.isPermanentOldestExempt(r, c)
            ) {
              eligible += 1;
            }
          }
        }
        if (eligible >= 2) {
          survivorSavedPlayers.push(p);
        }
      }
      const toRemove = this.getOldestStonesInSafeZone(OLDEST_REMOVE_COUNT);
      if (toRemove.length === 0) return toRemove;
      const removedKeys = new Set();
      for (let i = 0; i < toRemove.length; i++) {
        const s = toRemove[i];
        this._recordDestroyedStone(s.r, s.c, s.player);
        this.board[s.r][s.c] = EMPTY;
        this.turnPlaced[s.r][s.c] = 0;
        this._clearCellStoneMetadata(s.r, s.c);
        removedKeys.add(s.r * this.boardSize + s.c);
      }
      for (let i = 0; i < survivorSavedPlayers.length; i++) {
        const sp = survivorSavedPlayers[i];
        const summary = '🛡️ [돌 지키기] 구역 축소 자동 삭제가 2개 → 1개로 경감되었습니다!';
        this._addLog('item', `${this.formatPlayerTag(sp)} ${summary}`, { player: sp });
        this._pushTraitEvent({ player: sp, traitId: 'survivor', summary });
      }
      this._triggerChainCurseForAffected(toRemove, 'destroy', 0);
      return toRemove;
    }

    getBoardItemAt(r, c) {
      for (let i = 0; i < this.boardItems.length; i++) {
        const it = this.boardItems[i];
        if (it.r === r && it.c === c) return it;
      }
      return null;
    }

    isBarrier(r, c) {
      for (let i = 0; i < this.barriers.length; i++) {
        if (this.barriers[i].r === r && this.barriers[i].c === c) return true;
      }
      return false;
    }

    isBarrierForPlayer(r, c, _player) {
      return this.isBarrier(r, c);
    }

    getForcedTargetForPlayer(player = this.currentPlayer) {
      if (this.forcedTargets && this.forcedTargets.length > 0) {
        const found = this.forcedTargets.find((ft) => ft.targetPlayer === player);
        if (found) return found;
      }
      if (this.forcedTarget && this.forcedTarget.targetPlayer === player) {
        return this.forcedTarget;
      }
      return null;
    }

    isForcedTarget(r, c) {
      if (this.forcedTargets && this.forcedTargets.some((ft) => ft.r === r && ft.c === c)) {
        return true;
      }
      return Boolean(this.forcedTarget && this.forcedTarget.r === r && this.forcedTarget.c === c);
    }

    _syncLegacyForcedTarget() {
      if (!this.forcedTargets || this.forcedTargets.length === 0) {
        this.forcedTarget = null;
        return;
      }
      this.forcedTarget = this.getForcedTargetForPlayer(this.currentPlayer) || this.forcedTargets[0] || null;
    }

    _pruneInvalidForcedTargets() {
      if (!this.forcedTargets) {
        this.forcedTargets = [];
      }
      this.forcedTargets = this.forcedTargets.filter(
        (ft) =>
          this.isInSafeZone(ft.r, ft.c) &&
          this.board[ft.r][ft.c] === EMPTY &&
          !this.isBarrier(ft.r, ft.c) &&
          !this.isBurned(ft.r, ft.c)
      );
      this._syncLegacyForcedTarget();
    }

    getGearCenter() {
      if (!this.isBalanceActive() || !this.safeZone) return null;
      const mid = Math.floor((this.boardSize - 1) / 2);
      const pickClosestCenter = (min, max) => {
        const sum = min + max;
        const lo = Math.floor(sum / 2);
        const hi = Math.ceil(sum / 2);
        return Math.abs(lo - mid) <= Math.abs(hi - mid) ? lo : hi;
      };
      return {
        r: pickClosestCenter(this.safeZone.minRow, this.safeZone.maxRow),
        c: pickClosestCenter(this.safeZone.minCol, this.safeZone.maxCol)
      };
    }

    getMutantStoneAt(r, c) {
      for (let i = 0; i < this.mutantStones.length; i++) {
        const m = this.mutantStones[i];
        if (m.r === r && m.c === c) return m;
      }
      return null;
    }

    isMutantStone(r, c) {
      return Boolean(this.getMutantStoneAt(r, c));
    }

    getTempStoneAt(r, c) {
      for (let i = 0; i < this.tempStones.length; i++) {
        const t = this.tempStones[i];
        if (t.r === r && t.c === c) return t;
      }
      return null;
    }

    isTempStone(r, c) {
      return Boolean(this.getTempStoneAt(r, c));
    }

    isMapActive() {
      return this.isBalanceActive() && Boolean(this.mapId && this.mapId !== 'none');
    }

    getOverclockChargeTurns(player = null) {
      const base = this.isMapActive() && this.mapId === 'treasure_vault'
        ? TREASURE_OVERCLOCK_CHARGE_TURNS
        : OVERCLOCK_CHARGE_TURNS;
      if (player && this.hasTrait(player, 'overclock_master')) {
        return Math.max(2, base - 2);
      }
      return base;
    }

    getItemSpawnInterval() {
      return this.isMapActive() && this.mapId === 'treasure_vault'
        ? TREASURE_ITEM_SPAWN_INTERVAL
        : ITEM_SPAWN_INTERVAL;
    }

    getMaxBoardItems() {
      return this.isMapActive() && this.mapId === 'treasure_vault'
        ? TREASURE_MAX_BOARD_ITEMS
        : MAX_BOARD_ITEMS;
    }

    getLavaTileAt(r, c) {
      const tiles = this.mapState && Array.isArray(this.mapState.lavaTiles) ? this.mapState.lavaTiles : [];
      for (let i = 0; i < tiles.length; i++) {
        if (tiles[i].r === r && tiles[i].c === c) return tiles[i];
      }
      return null;
    }

    isLavaTile(r, c) {
      return Boolean(this.getLavaTileAt(r, c));
    }

    getBurnedCellAt(r, c) {
      for (let i = 0; i < this.burnedCells.length; i++) {
        const b = this.burnedCells[i];
        if (b.r === r && b.c === c) return b;
      }
      return null;
    }

    isBurned(r, c) {
      return Boolean(this.getBurnedCellAt(r, c)) || this.isLavaTile(r, c) || Boolean(this.getEmberAt(r, c));
    }

    isLightningRod(r, c) {
      if (!this.lightningRods || this.lightningRods.length === 0) return false;
      for (let i = 0; i < this.lightningRods.length; i++) {
        if (this.lightningRods[i].r === r && this.lightningRods[i].c === c) return true;
      }
      return false;
    }

    getLightningRodAt(r, c) {
      if (!this.lightningRods) return null;
      for (let i = 0; i < this.lightningRods.length; i++) {
        if (this.lightningRods[i].r === r && this.lightningRods[i].c === c) return this.lightningRods[i];
      }
      return null;
    }

    _syncLightningRodCompat() {
      this.lightningRod = (this.lightningRods && this.lightningRods.length > 0)
        ? { ...this.lightningRods[0] }
        : null;
    }

    isAnchorStone(r, c) {
      if (!this.anchorStones || this.anchorStones.length === 0) return false;
      for (let i = 0; i < this.anchorStones.length; i++) {
        if (this.anchorStones[i].r === r && this.anchorStones[i].c === c) return true;
      }
      return false;
    }

    isAnchorProtected(r, c) {
      if (!this.anchorStones || this.anchorStones.length === 0) return false;
      const v = this.board[r] ? this.board[r][c] : EMPTY;
      for (let i = 0; i < this.anchorStones.length; i++) {
        const a = this.anchorStones[i];
        if (!a || a.turnsLeft <= 0) continue;
        if (a.r === r && a.c === c) return true;
        if (
          a.protectAdjacent &&
          v === a.owner &&
          Math.abs(a.r - r) <= 1 &&
          Math.abs(a.c - c) <= 1
        ) {
          return true;
        }
      }
      return false;
    }

    hasActiveSmokeAt(r, c) {
      if (!this.smokeZones || this.smokeZones.length === 0) return false;
      for (let i = 0; i < this.smokeZones.length; i++) {
        const sz = this.smokeZones[i];
        if (sz && sz.turnsLeft > 0 && r >= sz.minRow && r <= sz.maxRow && c >= sz.minCol && c <= sz.maxCol) {
          return true;
        }
      }
      return false;
    }

    hasAnyActiveFogOrSmoke() {
      if (this.isMapActive() && this.mapId === 'fog_forest' && this.mapState && this.mapState.fogZone && this.mapState.fogZone.turnsLeft > 0) {
        return true;
      }
      return Boolean(this.smokeZones && this.smokeZones.some((sz) => sz && sz.turnsLeft > 0));
    }

    _isCellCoveredByAnyFog(r, c) {
      const fz = this.isMapActive() && this.mapId === 'fog_forest' && this.mapState ? this.mapState.fogZone : null;
      if (fz && fz.turnsLeft > 0 && r >= fz.minRow && r <= fz.maxRow && c >= fz.minCol && c <= fz.maxCol) {
        return true;
      }
      return this.hasActiveSmokeAt(r, c);
    }

    isInActiveFogZone(r, c) {
      return this._isCellCoveredByAnyFog(r, c);
    }

    getFogGhostAt(r, c) {
      if (this.gameOver || !this.isBalanceActive() || !this.hasAnyActiveFogOrSmoke()) return null;
      const list = this.mapState && Array.isArray(this.mapState.fogGhostStones)
        ? this.mapState.fogGhostStones
        : [];
      for (let i = 0; i < list.length; i++) {
        const g = list[i];
        if (g && g.r === r && g.c === c) return g;
      }
      return null;
    }

    isFogGhostAt(r, c) {
      return Boolean(this.getFogGhostAt(r, c));
    }

    isFogStoneMaskedFor(entry, viewerPlayer = this.currentPlayer) {
      if (!entry || this.gameOver || !this.isBalanceActive() || !this.hasAnyActiveFogOrSmoke()) {
        return false;
      }
      if (viewerPlayer && this.fogPeekPlayer === viewerPlayer) {
        return false;
      }
      if (
        viewerPlayer &&
        entry.owner === viewerPlayer &&
        typeof entry.placedTurn === 'number' &&
        entry.placedTurn > 0 &&
        this.moveCount === entry.placedTurn
      ) {
        return false;
      }
      return true;
    }

    isStoneHiddenByFogFor(r, c, viewerPlayer = this.currentPlayer) {
      if (!this.isBalanceActive() || !this.hasAnyActiveFogOrSmoke() || this.gameOver) return false;
      if (!this.mapState || !Array.isArray(this.mapState.fogHiddenStones) || this.mapState.fogHiddenStones.length === 0) {
        return false;
      }
      return this.mapState.fogHiddenStones.some(
        (fs) => fs && fs.r === r && fs.c === c && this.isFogStoneMaskedFor(fs, viewerPlayer)
      );
    }

    recordFogHiddenStone(r, c, owner, options = {}) {
      if (!this.isInActiveFogZone(r, c)) return null;
      const isValidPlayer = owner === BLACK || owner === WHITE || owner === BLUE;
      if (!isValidPlayer) return null;
      if (!this.mapState) return null;
      if (!Array.isArray(this.mapState.fogHiddenStones)) this.mapState.fogHiddenStones = [];
      if (Array.isArray(this.mapState.fogGhostStones)) {
        this.mapState.fogGhostStones = this.mapState.fogGhostStones.filter(
          (g) => !(g.r === r && g.c === c)
        );
      }
      const placedTurn = typeof options === 'object' && options && typeof options.placedTurn === 'number'
        ? options.placedTurn
        : this.moveCount;
      this.mapState.fogHiddenStones = this.mapState.fogHiddenStones.filter(
        (item) => !(item.r === r && item.c === c)
      );
      const entry = {
        r,
        c,
        owner,
        placedTurn
      };
      this.mapState.fogHiddenStones.push(entry);
      if (typeof options === 'object' && options && options.spawnGhost && !this.gameOver) {
        this._spawnFogGhostNear(r, c, owner, placedTurn);
      }
      return entry;
    }

    _cloakExistingStonesInArea(minRow, maxRow, minCol, maxCol) {
      if (!this.isBalanceActive() || !this.mapState || !this.safeZone) return [];
      const sz = this.safeZone;
      const r0 = Math.max(sz.minRow, minRow);
      const r1 = Math.min(sz.maxRow, maxRow);
      const c0 = Math.max(sz.minCol, minCol);
      const c1 = Math.min(sz.maxCol, maxCol);
      if (!Array.isArray(this.mapState.fogHiddenStones)) this.mapState.fogHiddenStones = [];
      const existingKeys = new Set(
        this.mapState.fogHiddenStones.filter(Boolean).map((f) => f.r * this.boardSize + f.c)
      );
      const newlyCloaked = [];
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          const v = this.board[r][c];
          if (v !== BLACK && v !== WHITE && v !== BLUE) continue;
          const k = r * this.boardSize + c;
          const wasAlreadyHidden = existingKeys.has(k);
          this.recordFogHiddenStone(r, c, v, { placedTurn: 0 });
          if (!wasAlreadyHidden) {
            newlyCloaked.push({ r, c, stone: v, owner: v });
          }
        }
      }
      return newlyCloaked;
    }

    _spawnFogGhostNear(r, c, owner, placedTurn = this.moveCount) {
      if (this.gameOver || !this.isBalanceActive() || !this.isInActiveFogZone(r, c)) return null;
      if (owner !== BLACK && owner !== WHITE && owner !== BLUE) return null;
      if (!this.mapState) return null;
      if (!Array.isArray(this.mapState.fogGhostStones)) this.mapState.fogGhostStones = [];
      const area = this.getAreaCells(r, c, 5);
      const tier1 = [];
      const tier2 = [];
      const tier3 = [];
      for (let i = 0; i < area.length; i++) {
        const pt = area[i];
        if (pt.r === r && pt.c === c) continue;
        if (!this.isInSafeZone(pt.r, pt.c)) continue;
        if (this.board[pt.r][pt.c] !== EMPTY) continue;
        if (this.isFogGhostAt(pt.r, pt.c)) continue;
        if (this.isBarrier(pt.r, pt.c) || this.isBurned(pt.r, pt.c) || this.isLavaTile(pt.r, pt.c) || this.isForcedTarget(pt.r, pt.c)) {
          continue;
        }
        const inFog = this._isCellCoveredByAnyFog(pt.r, pt.c);
        const hasHiddenObj = Boolean(
          this.getBoardItemAt(pt.r, pt.c) || this.getMineAt(pt.r, pt.c) || this.getMimicBoxAt(pt.r, pt.c)
        );
        if (inFog && !hasHiddenObj) tier1.push(pt);
        else if (inFog) tier2.push(pt);
        else tier3.push(pt);
      }
      const pool = tier1.length > 0 ? tier1 : (tier2.length > 0 ? tier2 : tier3);
      if (pool.length === 0) return null;
      const pick = pool[Math.floor(Math.random() * pool.length)];
      let smokeZoneId = null;
      if (Array.isArray(this.smokeZones)) {
        const activeSz = this.smokeZones.find(
          (z) => z && z.turnsLeft > 0 && r >= z.minRow && r <= z.maxRow && c >= z.minCol && c <= z.maxCol
        );
        if (activeSz) smokeZoneId = activeSz.id;
      }
      const ghost = {
        id: this.nextFogGhostId++,
        r: pick.r,
        c: pick.c,
        owner,
        placedTurn,
        sourceCell: { r, c },
        ...(smokeZoneId !== null ? { smokeZoneId } : {})
      };
      this.mapState.fogGhostStones.push(ghost);
      return ghost;
    }

    _clearAllFogAndGhosts() {
      this.smokeZones = [];
      this.fogPeekPlayer = null;
      if (this.mapState) {
        this.mapState.fogZone = null;
        this.mapState.fogHiddenStones = [];
        this.mapState.fogGhostStones = [];
      }
    }

    _updateMapCountdowns() {
      if (!this.mapState) return;
      if (!this.isMapActive()) {
        this.mapState.turnsUntilNextForecast = null;
        this.mapState.turnsUntilNextTrigger = null;
        return;
      }
      const mod = this.moveCount % MAP_EFFECT_CYCLE;
      const toForecast = (MAP_FORECAST_MOD - mod + MAP_EFFECT_CYCLE) % MAP_EFFECT_CYCLE;
      const toTrigger = (MAP_TRIGGER_MOD - mod + MAP_EFFECT_CYCLE) % MAP_EFFECT_CYCLE;
      this.mapState.turnsUntilNextForecast = toForecast === 0 ? MAP_EFFECT_CYCLE : toForecast;
      this.mapState.turnsUntilNextTrigger = toTrigger === 0 ? MAP_EFFECT_CYCLE : toTrigger;
    }

    getLaserBeamLanes(r, c, axisId, width = 1) {
      if (!this.isInSafeZone(r, c)) return [];
      const axis = LASER_AXES.find((a) => a.id === axisId);
      if (!axis) return [];
      const sz = this.safeZone;
      const halfSpan = width >= 3 ? 1 : 0;
      const lanes = [];

      if (axis.id === 'horizontal') {
        for (let d = -halfSpan; d <= halfSpan; d++) {
          const row = r + d;
          if (row < sz.minRow || row > sz.maxRow) continue;
          const lane = [];
          for (let col = sz.minCol; col <= sz.maxCol; col++) {
            lane.push({ r: row, c: col });
          }
          if (lane.length > 0) lanes.push(lane);
        }
        return lanes;
      }

      if (axis.id === 'vertical') {
        for (let d = -halfSpan; d <= halfSpan; d++) {
          const col = c + d;
          if (col < sz.minCol || col > sz.maxCol) continue;
          const lane = [];
          for (let row = sz.minRow; row <= sz.maxRow; row++) {
            lane.push({ r: row, c: col });
          }
          if (lane.length > 0) lanes.push(lane);
        }
        return lanes;
      }

      if (axis.id === 'diag_down') {
        const baseK = r - c;
        for (let d = -halfSpan; d <= halfSpan; d++) {
          const k = baseK + d;
          const lane = [];
          for (let row = sz.minRow; row <= sz.maxRow; row++) {
            const col = row - k;
            if (col >= sz.minCol && col <= sz.maxCol) {
              lane.push({ r: row, c: col });
            }
          }
          if (lane.length > 0) lanes.push(lane);
        }
        return lanes;
      }

      if (axis.id === 'diag_up') {
        const baseK = r + c;
        for (let d = -halfSpan; d <= halfSpan; d++) {
          const k = baseK + d;
          const lane = [];
          for (let row = sz.minRow; row <= sz.maxRow; row++) {
            const col = k - row;
            if (col >= sz.minCol && col <= sz.maxCol) {
              lane.push({ r: row, c: col });
            }
          }
          if (lane.length > 0) lanes.push(lane);
        }
        return lanes;
      }

      return [];
    }

    getLaserLineCells(r, c, axisId, width = 1) {
      const lanes = this.getLaserBeamLanes(r, c, axisId, width);
      const cells = [];
      for (let i = 0; i < lanes.length; i++) {
        for (let j = 0; j < lanes[i].length; j++) {
          cells.push(lanes[i][j]);
        }
      }
      return cells;
    }

    getAxisFromAnchorToCell(anchor, cell) {
      if (!anchor || !cell) return null;
      const dr = cell.r - anchor.r;
      const dc = cell.c - anchor.c;
      if (dr === 0 && dc === 0) return null;
      if (dr === 0) return 'horizontal';
      if (dc === 0) return 'vertical';
      if (dr === dc) return 'diag_down';
      if (dr === -dc) return 'diag_up';
      return null;
    }

    getItemPhase() {
      return getItemPhaseForTurn(this.moveCount);
    }

    getOverclockStatus(player) {
      const oc = this.overclockItems ? this.overclockItems[player] : null;
      const chargeTurns = this.getOverclockChargeTurns(player);
      const overloadGuarded = this.hasTrait(player, 'overload_guard');
      if (!oc || !oc.type) {
        return {
          empty: true,
          stage: 'empty',
          age: 0,
          chargeTurns,
          overloadGuarded,
          turnsToCharge: chargeTurns,
          turnsToOverload: overloadGuarded ? null : OVERCLOCK_OVERLOAD_TURNS,
          isCharged: false,
          isOverloadWarning: false,
          mutated: false,
          item: null
        };
      }
      const inserted = typeof oc.insertedTurn === 'number' ? oc.insertedTurn : (oc.acquiredTurn || 0);
      const age = Math.max(0, this.moveCount - inserted);
      if (oc.mutated) {
        return {
          empty: false,
          stage: 'mutated',
          age,
          chargeTurns,
          overloadGuarded,
          turnsToCharge: 0,
          turnsToOverload: 0,
          isCharged: false,
          isOverloadWarning: false,
          mutated: true,
          item: oc
        };
      }
      if (age >= chargeTurns) {
        return {
          empty: false,
          stage: 'charged',
          age,
          chargeTurns,
          overloadGuarded,
          turnsToCharge: 0,
          turnsToOverload: overloadGuarded ? null : Math.max(0, OVERCLOCK_OVERLOAD_TURNS - age),
          isCharged: true,
          isOverloadWarning: overloadGuarded
            ? false
            : age >= OVERCLOCK_OVERLOAD_TURNS - Math.max(1, this.getPlayers().length),
          mutated: false,
          item: oc
        };
      }
      return {
        empty: false,
        stage: 'maturing',
        age,
        chargeTurns,
        overloadGuarded,
        turnsToCharge: Math.max(0, chargeTurns - age),
        turnsToOverload: overloadGuarded ? null : Math.max(0, OVERCLOCK_OVERLOAD_TURNS - age),
        isCharged: false,
        isOverloadWarning: false,
        mutated: false,
        item: oc
      };
    }

    getWallAt(r, c) {
      if (!this.walls || this.walls.length === 0) return null;
      for (let i = 0; i < this.walls.length; i++) {
        if (this.walls[i].r === r && this.walls[i].c === c) return this.walls[i];
      }
      return null;
    }

    isWall(r, c) {
      if (this.inBounds(r, c) && this.board[r][c] === WALL) return true;
      return Boolean(this.getWallAt(r, c));
    }

    getFakeStoneAt(r, c) {
      if (!this.fakeStones || this.fakeStones.length === 0) return null;
      for (let i = 0; i < this.fakeStones.length; i++) {
        if (this.fakeStones[i].r === r && this.fakeStones[i].c === c) return this.fakeStones[i];
      }
      return null;
    }

    isFakeStone(r, c) {
      return Boolean(this.getFakeStoneAt(r, c));
    }

    getBombAt(r, c) {
      if (!this.bombs || this.bombs.length === 0) return null;
      for (let i = 0; i < this.bombs.length; i++) {
        if (this.bombs[i].r === r && this.bombs[i].c === c) return this.bombs[i];
      }
      return null;
    }

    isBombStone(r, c) {
      return Boolean(this.getBombAt(r, c));
    }

    getMineAt(r, c, ownerFilter = null) {
      if (!this.mines || this.mines.length === 0) return null;
      for (let i = 0; i < this.mines.length; i++) {
        const m = this.mines[i];
        if (m.r === r && m.c === c) {
          if (ownerFilter === null || m.owner === ownerFilter) return m;
        }
      }
      return null;
    }

    getOpponentMineAt(r, c, player) {
      if (!this.mines || this.mines.length === 0) return null;
      for (let i = 0; i < this.mines.length; i++) {
        const m = this.mines[i];
        if (m.r === r && m.c === c && m.owner !== player) return m;
      }
      return null;
    }

    getSanctuaryAt(r, c) {
      if (!this.sanctuaries || this.sanctuaries.length === 0) return null;
      for (let i = 0; i < this.sanctuaries.length; i++) {
        if (this.sanctuaries[i].r === r && this.sanctuaries[i].c === c) return this.sanctuaries[i];
      }
      return null;
    }

    getOwnerZoneAt(r, c) {
      if (!this.ownerZones || this.ownerZones.length === 0) return null;
      for (let i = 0; i < this.ownerZones.length; i++) {
        if (this.ownerZones[i].r === r && this.ownerZones[i].c === c) return this.ownerZones[i];
      }
      return null;
    }

    isBlockedByOwnerZone(r, c, player) {
      const oz = this.getOwnerZoneAt(r, c);
      return Boolean(oz && oz.owner !== player);
    }

    getAreaCells(r, c, size = 3) {
      const cells = [];
      if (!this.safeZone) return cells;
      const sz = this.safeZone;
      if (size === 4) {
        const startR = Math.max(sz.minRow, Math.min(r - 1, sz.maxRow - 3));
        const startC = Math.max(sz.minCol, Math.min(c - 1, sz.maxCol - 3));
        const endR = Math.min(sz.maxRow, startR + 3);
        const endC = Math.min(sz.maxCol, startC + 3);
        for (let rr = startR; rr <= endR; rr++) {
          for (let cc = startC; cc <= endC; cc++) {
            cells.push({ r: rr, c: cc });
          }
        }
        return cells;
      }
      const half = Math.floor(size / 2);
      for (let dr = -half; dr <= half; dr++) {
        for (let dc = -half; dc <= half; dc++) {
          const rr = r + dr;
          const cc = c + dc;
          if (this.isInSafeZone(rr, cc)) {
            cells.push({ r: rr, c: cc });
          }
        }
      }
      return cells;
    }

    getTurnTimeLimitSec(player = this.currentPlayer) {
      if (
        this.isBalanceActive() &&
        this.lastStandTimePenaltyRounds &&
        this.lastStandTimePenaltyRounds[player] > 0 &&
        this._lastStandPenaltyStartTurn &&
        this.moveCount >= (this._lastStandPenaltyStartTurn[player] || 0)
      ) {
        return LAST_STAND_TIME_LIMIT_SEC;
      }
      let total = TURN_TIME_LIMIT_SEC;
      if (this.hasTrait(player, 'extra_time')) {
        total += 10;
      }
      const traitBonus = this.traitNextTurnBonusSec ? this.traitNextTurnBonusSec[player] : null;
      if (traitBonus && typeof traitBonus.extraSec === 'number' && traitBonus.extraSec > 0) {
        total += traitBonus.extraSec;
      }
      const bonus = this.turnTimeBonuses ? this.turnTimeBonuses[player] : null;
      if (bonus && bonus.roundsLeft > 0 && typeof bonus.extraSec === 'number' && bonus.extraSec !== 0) {
        total += bonus.extraSec;
      }
      const pen = this.turnTimePenalties ? this.turnTimePenalties[player] : null;
      if (pen && typeof pen.penaltySec === 'number' && pen.penaltySec > 0) {
        total -= pen.penaltySec;
      }
      return Math.max(5, total);
    }

    getUnderdogPlayer(caster = this.currentPlayer) {
      const players = this.getPlayers();
      const counts = {};
      for (let i = 0; i < players.length; i++) counts[players[i]] = 0;
      for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
        for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
          const v = this.board[r][c];
          if (counts[v] !== undefined && !this.isFakeStone(r, c)) {
            counts[v] += 1;
          }
        }
      }
      let minCount = Infinity;
      for (let i = 0; i < players.length; i++) {
        if (counts[players[i]] < minCount) minCount = counts[players[i]];
      }
      const tied = players.filter((p) => counts[p] === minCount);
      if (tied.length === 1) return tied[0];
      if (tied.includes(caster)) return caster;
      return tied[0];
    }

    getLastOtherPlayerItem(player) {
      if (!this.recentUsedItems || this.recentUsedItems.length === 0) return null;
      for (let i = this.recentUsedItems.length - 1; i >= 0; i--) {
        const entry = this.recentUsedItems[i];
        if (entry && entry.player !== player && entry.type !== 'copy_item' && ITEM_META[entry.type]) {
          return entry;
        }
      }
      return null;
    }

    _recordUsedItem(player, type, isOverclocked = false) {
      if (!type || !ITEM_META[type]) return;
      if (!this.matchStats) {
        this.matchStats = {
          itemsUsedTotal: 0,
          itemsUsedByType: {},
          itemsUsedByPlayer: { [BLACK]: 0, [WHITE]: 0, [BLUE]: 0 },
          overclockUsedCount: 0,
          mapTriggersCount: 0
        };
      }
      this.matchStats.itemsUsedTotal += 1;
      this.matchStats.itemsUsedByType[type] = (this.matchStats.itemsUsedByType[type] || 0) + 1;
      this.matchStats.itemsUsedByPlayer[player] = (this.matchStats.itemsUsedByPlayer[player] || 0) + 1;
      if (isOverclocked) {
        this.matchStats.overclockUsedCount += 1;
      }

      if (type === 'copy_item') return;
      if (!this.recentUsedItems) this.recentUsedItems = [];
      this.recentUsedItems.push({ player, type, moveCount: this.moveCount });
      if (this.recentUsedItems.length > 30) {
        this.recentUsedItems.splice(0, this.recentUsedItems.length - 30);
      }
    }

    getMatchSummary(extra = {}) {
      const sz = this.safeZone || { minRow: 0, maxRow: this.boardSize - 1, minCol: 0, maxCol: this.boardSize - 1 };
      const stoneCounts = { black: 0, white: 0, blue: 0, joker: 0 };
      for (let r = sz.minRow; r <= sz.maxRow; r++) {
        for (let c = sz.minCol; c <= sz.maxCol; c++) {
          const v = this.board[r][c];
          if (v === BLACK) stoneCounts.black += 1;
          else if (v === WHITE) stoneCounts.white += 1;
          else if (v === BLUE) stoneCounts.blue += 1;
          else if (v === JOKER) stoneCounts.joker += 1;
        }
      }
      const winner = this.winner || null;
      const winnerColor = winner === BLACK ? 'black' : (winner === WHITE ? 'white' : (winner === BLUE ? 'blue' : 'draw'));
      const winnerName = winner ? (PLAYER_META[winner] ? PLAYER_META[winner].short : String(winner)) : '무승부';
      const ms = this.matchStats || {
        itemsUsedTotal: 0,
        itemsUsedByType: {},
        itemsUsedByPlayer: { [BLACK]: 0, [WHITE]: 0, [BLUE]: 0 },
        overclockUsedCount: 0,
        mapTriggersCount: 0
      };
      return {
        id: this.matchId || `m_${Date.now().toString(36)}`,
        recordedAt: new Date().toISOString(),
        source: extra.source || 'local',
        playerCount: this.playerCount,
        balanceRules: Boolean(this.balanceRules),
        difficulty: extra.difficulty || 'medium',
        mapOption: this.mapOption || 'random',
        mapId: this.mapId || 'none',
        winner,
        winnerColor,
        winnerName,
        winType: this.winType || (winner ? 'five' : 'draw'),
        totalTurns: this.moveCount,
        shrinkCount: this.shrinkCount || 0,
        finalZoneSize: `${sz.maxRow - sz.minRow + 1}x${sz.maxCol - sz.minCol + 1}`,
        durationSec: Math.max(0, Math.round((Date.now() - (this.matchStartedAt || Date.now())) / 1000)),
        itemsUsedTotal: ms.itemsUsedTotal || 0,
        overclockUsedCount: ms.overclockUsedCount || 0,
        mapTriggersCount: ms.mapTriggersCount || 0,
        itemsUsedByType: { ...(ms.itemsUsedByType || {}) },
        itemsUsedByPlayer: { ...(ms.itemsUsedByPlayer || {}) },
        boardStoneCounts: stoneCounts,
        traitsEnabled: Boolean(this.traitsEnabled && this.isBalanceActive()),
        playerTraits: this.isBalanceActive() && this.traitsEnabled && this.playerTraits
          ? {
              black: this.playerTraits[BLACK] || null,
              white: this.playerTraits[WHITE] || null,
              blue: this.playerTraits[BLUE] || null
            }
          : null,
        players: extra.players || null
      };
    }

    _pushCombatTrigger(ev) {
      if (!ev) return;
      if (!Array.isArray(this._turnCombatTriggers)) this._turnCombatTriggers = [];
      this._turnCombatTriggers.push(ev);
    }

    _flushCombatTriggers() {
      const list = Array.isArray(this._turnCombatTriggers) ? this._turnCombatTriggers.slice() : [];
      this._turnCombatTriggers = [];
      return list;
    }

    _recordDestroyedStone(r, c, owner, attacker = 0, fromItem = false) {
      if (!this.isBalanceActive()) return;
      if (owner !== BLACK && owner !== WHITE && owner !== BLUE) return;
      if (this.isFakeStone(r, c)) return;
      if (!Array.isArray(this.destroyedStoneHistory)) this.destroyedStoneHistory = [];
      const existing = this.destroyedStoneHistory.find(
        (h) => h && h.r === r && h.c === c && h.owner === owner
      );
      if (existing) {
        existing.turnDestroyed = this.moveCount;
      } else {
        this.destroyedStoneHistory.push({ r, c, owner, turnDestroyed: this.moveCount });
      }
      if (this.destroyedStoneHistory.length > 80) {
        this.destroyedStoneHistory.splice(0, this.destroyedStoneHistory.length - 80);
      }

      if (
        fromItem &&
        attacker &&
        attacker !== owner &&
        this.hasTrait(owner, 'revenge_supply') &&
        this.traitStates &&
        this.traitStates[owner]
      ) {
        const st = this.traitStates[owner];
        st.destroyedByOpponentCount += 1;
        if (st.destroyedByOpponentCount % 3 === 0) {
          st.revengeRewardCount += 1;
          this._grantTraitRewardItem(owner, 'revenge_supply', 'unlocked_non_mythic');
        }
      }
    }

    _computeGuardianArea(r, c) {
      const sz = this.safeZone || { minRow: 0, maxRow: this.boardSize - 1, minCol: 0, maxCol: this.boardSize - 1 };
      const h = Math.min(4, sz.maxRow - sz.minRow + 1);
      const w = Math.min(4, sz.maxCol - sz.minCol + 1);
      let minRow = r - 1;
      if (minRow < sz.minRow) minRow = sz.minRow;
      if (minRow + h - 1 > sz.maxRow) minRow = sz.maxRow - h + 1;
      let minCol = c - 1;
      if (minCol < sz.minCol) minCol = sz.minCol;
      if (minCol + w - 1 > sz.maxCol) minCol = sz.maxCol - w + 1;
      return {
        minRow,
        maxRow: minRow + h - 1,
        minCol,
        maxCol: minCol + w - 1
      };
    }

    getTimeLockAt(r, c) {
      if (!this.timeLocks || this.timeLocks.length === 0) return null;
      for (let i = 0; i < this.timeLocks.length; i++) {
        const tl = this.timeLocks[i];
        if (tl && tl.r === r && tl.c === c) return tl;
      }
      return null;
    }

    isPermanentFullImmune(r, c) {
      if (!this.permanentFullImmunity || this.permanentFullImmunity.length === 0) return false;
      for (let i = 0; i < this.permanentFullImmunity.length; i++) {
        const s = this.permanentFullImmunity[i];
        if (s && s.r === r && s.c === c) return true;
      }
      return false;
    }

    isPermanentOldestExempt(r, c) {
      if (this.isPermanentFullImmune(r, c)) return true;
      if (this.getCrownStoneAt(r, c)) return true;
      const tl = this.getTimeLockAt(r, c);
      return Boolean(tl && tl.permanentOldestExempt);
    }

    _syncCrownStoneCompat() {
      this.crownStone = this.crownStones && this.crownStones.length > 0
        ? { ...this.crownStones[0] }
        : null;
    }

    getCrownStoneAt(r, c) {
      if (!this.crownStones || this.crownStones.length === 0) return null;
      for (let i = 0; i < this.crownStones.length; i++) {
        const cs = this.crownStones[i];
        if (cs && cs.r === r && cs.c === c) return cs;
      }
      return null;
    }

    _pushCrownEvent(ev) {
      if (!ev) return;
      if (!Array.isArray(this._turnCrownEvents)) this._turnCrownEvents = [];
      this._turnCrownEvents.push(ev);
    }

    _flushCrownEvents() {
      const list = Array.isArray(this._turnCrownEvents) ? this._turnCrownEvents.slice() : [];
      this._turnCrownEvents = [];
      return list;
    }

    _enqueueBonusPlacement(entry) {
      if (!entry || !entry.player || entry.remaining <= 0) return;
      if (!Array.isArray(this.bonusPlacementQueue)) this.bonusPlacementQueue = [];
      if (!this.pendingBonusPlacements) {
        this.pendingBonusPlacements = { ...entry };
      } else {
        this.bonusPlacementQueue.push({ ...entry });
      }
    }

    _triggerCrownBroken(cs, attacker = 0, resumeTurnPlayer = null, resumeTurnAfter = false) {
      if (!cs) return null;
      this.crownStones = (this.crownStones || []).filter((item) => item.id !== cs.id);
      this._syncCrownStoneCompat();

      const owner = cs.owner;
      const others = this.getPlayers().filter((p) => p !== owner);
      const effectiveResume = resumeTurnPlayer || this.currentPlayer;
      const rewardRecipients = [];

      if (attacker && attacker !== owner && others.includes(attacker)) {
        rewardRecipients.push({ player: attacker, count: 2 });
        this._enqueueBonusPlacement({
          player: attacker,
          stoneType: 'normal',
          remaining: 2,
          resumeTurnAfter: Boolean(resumeTurnAfter),
          resumeTurnPlayer: effectiveResume,
          reason: 'crown_broken',
          crownOwner: owner
        });
      } else {
        for (let i = 0; i < others.length; i++) {
          rewardRecipients.push({ player: others[i], count: 1 });
          this._enqueueBonusPlacement({
            player: others[i],
            stoneType: 'normal',
            remaining: 1,
            resumeTurnAfter: Boolean(resumeTurnAfter),
            resumeTurnPlayer: effectiveResume,
            reason: 'crown_broken',
            crownOwner: owner
          });
        }
      }

      const ev = {
        kind: 'crown_broken',
        crownOwner: owner,
        attacker: attacker && attacker !== owner ? attacker : 0,
        pos: { r: cs.r, c: cs.c },
        rewardRecipients
      };
      this._pushCrownEvent(ev);
      const recText = rewardRecipients
        .map((rr) => `${this.formatPlayerTag(rr.player)} 일반 돌 ${rr.count}개 지정 착수`)
        .join(', ');
      this._addLog(
        'item',
        `💔 [왕관 파괴!] ${this.formatPlayerTag(owner)}의 왕관 돌(${formatCoord(cs.r, cs.c)})이 깨졌습니다! → ${recText}!`,
        { player: owner }
      );
      return ev;
    }

    _checkCrownIntegrity(attacker = 0, resumeTurnPlayer = null, resumeTurnAfter = false) {
      if (!this.isBalanceActive() || !this.crownStones || this.crownStones.length === 0) return [];
      const broken = [];
      const snap = this.crownStones.slice();
      for (let i = 0; i < snap.length; i++) {
        const cs = snap[i];
        if (!cs) continue;
        const intact =
          !cs.disrupted &&
          this.isInSafeZone(cs.r, cs.c) &&
          this.board[cs.r][cs.c] === cs.owner;
        if (!intact) {
          const effAttacker = cs.disruptedBy === -1 ? 0 : (cs.disruptedBy || attacker || 0);
          const ev = this._triggerCrownBroken(cs, effAttacker, resumeTurnPlayer, resumeTurnAfter);
          if (ev) broken.push(ev);
        }
      }
      return broken;
    }

    _tickCrownStones(upcomingPlayer) {
      if (!this.isBalanceActive() || !this.crownStones || this.crownStones.length === 0) return [];
      const survived = [];
      const kept = [];
      for (let i = 0; i < this.crownStones.length; i++) {
        const cs = this.crownStones[i];
        if (!cs) continue;
        if (cs.disrupted || !this.isInSafeZone(cs.r, cs.c) || this.board[cs.r][cs.c] !== cs.owner) {
          const effAttacker = cs.disruptedBy === -1 ? 0 : (cs.disruptedBy || 0);
          this._triggerCrownBroken(cs, effAttacker, upcomingPlayer, false);
          continue;
        }
        if ((cs.placedTurn || 0) < this.moveCount) {
          cs.turnsRemaining = Math.max(0, (typeof cs.turnsRemaining === 'number' ? cs.turnsRemaining : CROWN_GAMBIT_TURNS) - 1);
        }
        if (cs.turnsRemaining <= 0) {
          cs.turnsRemaining = 0;
          if (!this.fourInARowWin) {
            this.fourInARowWin = { [BLACK]: false, [WHITE]: false, [BLUE]: false };
          }
          this.fourInARowWin[cs.owner] = true;
          this._enqueueBonusPlacement({
            player: cs.owner,
            stoneType: 'joker',
            remaining: 2,
            resumeTurnAfter: upcomingPlayer === cs.owner,
            resumeTurnPlayer: upcomingPlayer,
            reason: 'crown_survived',
            crownOwner: cs.owner
          });
          const ev = {
            kind: 'crown_survived',
            crownOwner: cs.owner,
            pos: { r: cs.r, c: cs.c }
          };
          survived.push(ev);
          this._pushCrownEvent(ev);
          this._addLog(
            'item',
            `👑 [왕관 생존 각성!] ${this.formatPlayerTag(cs.owner)} 왕관 2바퀴 생존! 4목 승리 영구 활성 + 공용 별돌(★) 2개 지정 착수!`,
            { player: cs.owner }
          );
        } else {
          kept.push(cs);
        }
      }
      this.crownStones = kept;
      this._syncCrownStoneCompat();
      return survived;
    }

    getValidBonusPlacementTargets() {
      const bp = this.pendingBonusPlacements;
      if (!bp || !this.isBalanceActive() || this.gameOver) return [];
      const targets = [];
      const savedPlayer = this.currentPlayer;
      this.currentPlayer = bp.player;
      try {
        for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
          for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
            if (
              this.board[r][c] !== EMPTY ||
              this.isBarrier(r, c) ||
              this.isLavaTile(r, c) ||
              this.isBurned(r, c) ||
              this.isBlockedByOwnerZone(r, c, bp.player)
            ) {
              continue;
            }
            if (bp.stoneType !== 'joker' && this.isForbiddenMove(r, c).forbidden) {
              continue;
            }
            targets.push({ r, c });
          }
        }
      } finally {
        this.currentPlayer = savedPlayer;
      }
      return targets;
    }

    applyBonusPlacement(r, c) {
      const bp = this.pendingBonusPlacements;
      if (!bp || this.gameOver || !this.isBalanceActive()) {
        return { ok: false, reason: 'no_bonus_placement' };
      }
      if (!Number.isInteger(r) || !Number.isInteger(c) || !this.isInSafeZone(r, c)) {
        return { ok: false, reason: 'invalid_target' };
      }
      const valid = this.getValidBonusPlacementTargets();
      if (!valid.some((t) => t.r === r && t.c === c)) {
        return { ok: false, reason: 'invalid_target' };
      }

      this.undoStack.push(this.cloneState());
      this._turnCombatTriggers = [];
      this._turnTraitEvents = [];
      this._turnCrownEvents = [];

      const actor = bp.player;
      const stoneVal = bp.stoneType === 'joker' ? JOKER : actor;
      this.board[r][c] = stoneVal;
      this.turnPlaced[r][c] = this.moveCount;
      this._clearDestinationFloor(r, c);
      const bonusPlacedInFog = stoneVal !== JOKER && this.isInActiveFogZone(r, c);
      if (bonusPlacedInFog) {
        this.recordFogHiddenStone(r, c, actor);
      }

      const moveRecord = {
        r,
        c,
        player: actor,
        moveNumber: this.moveCount,
        isBonusPlacement: true,
        stoneType: bp.stoneType
      };
      this.moveHistory.push(moveRecord);
      this.lastMove = moveRecord;

      const labelTxt = bp.stoneType === 'joker' ? '공용 별돌(★)' : '보너스 일반 돌';
      this._addLog(
        'item',
        `👑 ${this.formatPlayerTag(actor)} 왕관 보상 ${labelTxt} ${formatCoord(r, c)} 지정 착수`,
        { player: actor }
      );

      // Immediate win check after every bonus stone placement
      let winPlayer = null;
      let winType = null;
      let winningLine = null;
      let winningLines = null;
      if (stoneVal === JOKER) {
        const playersOrder = [actor].concat(this.getPlayers().filter((p) => p !== actor));
        for (let i = 0; i < playersOrder.length; i++) {
          const p = playersOrder[i];
          const w = this.checkWinAt(r, c, p);
          if (w.won) {
            winPlayer = p;
            winType = w.isFourWin ? 'four' : 'five';
            winningLine = w.line;
            break;
          }
          const df = this.checkDoubleFourAt(r, c, p);
          if (df.won) {
            winPlayer = p;
            winType = 'double_four';
            winningLine = df.stones;
            winningLines = df.lines;
            break;
          }
        }
      } else {
        const w = this.checkWinAt(r, c, actor);
        if (w.won) {
          winPlayer = actor;
          winType = w.isFourWin ? 'four' : 'five';
          winningLine = w.line;
        } else {
          const df = this.checkDoubleFourAt(r, c, actor);
          if (df.won) {
            winPlayer = actor;
            winType = 'double_four';
            winningLine = df.stones;
            winningLines = df.lines;
          }
        }
      }

      if (winPlayer) {
        this.pendingBonusPlacements = null;
        this.bonusPlacementQueue = [];
        this.gameOver = true;
        this._clearAllFogAndGhosts();
        this.winner = winPlayer;
        this.winType = winType;
        this.winningLine = winningLine;
        this.winningLines = winningLines;
        this.decisionDetail = null;
        this.penaltyPlayer = null;
        this.criticalThreats = [];
        this.criticalThreatLines = [];
        this._addLog(
          'system',
          `🏆 ${this.formatPlayerTag(winPlayer)} 보너스 지정 착수로 ${winType === 'four' ? '4목 각성' : (winType === 'double_four' ? '쌍4' : '5목')} 승리!`,
          { player: winPlayer }
        );
        return {
          ok: true,
          isBonusPlacement: true,
          freeAction: false,
          move: moveRecord,
          gameOver: true,
          winner: winPlayer,
          winType,
          winningLine,
          winningLines,
          crownEvents: this._flushCrownEvents(),
          bonusPlacement: { player: actor, stoneType: bp.stoneType, r, c, remainingAfter: 0 }
        };
      }

      if (bonusPlacedInFog) {
        this._spawnFogGhostNear(r, c, actor, this.moveCount);
      }

      bp.remaining -= 1;
      const remainingAfter = bp.remaining;
      const finishedStage = remainingAfter <= 0 || this.getValidBonusPlacementTargets().length === 0;
      if (finishedStage) {
        const resumePlayer = bp.resumeTurnPlayer || this.currentPlayer;
        if (Array.isArray(this.bonusPlacementQueue) && this.bonusPlacementQueue.length > 0) {
          this.pendingBonusPlacements = this.bonusPlacementQueue.shift();
          if (this.getValidBonusPlacementTargets().length === 0) {
            this.pendingBonusPlacements = null;
            this.bonusPlacementQueue = [];
            this.currentPlayer = resumePlayer;
          }
        } else {
          this.pendingBonusPlacements = null;
          this.currentPlayer = resumePlayer;
        }
      }

      return {
        ok: true,
        isBonusPlacement: true,
        freeAction: Boolean(this.pendingBonusPlacements || bp.resumeTurnAfter),
        move: moveRecord,
        gameOver: false,
        winner: null,
        winType: null,
        crownEvents: this._flushCrownEvents(),
        bonusPlacement: {
          player: actor,
          stoneType: bp.stoneType,
          r,
          c,
          remainingAfter: Math.max(0, remainingAfter),
          completed: !this.pendingBonusPlacements
        }
      };
    }

    hasTimeLockMoveConvertImmunity(r, c) {
      const tl = this.getTimeLockAt(r, c);
      return Boolean(tl && tl.timeLockTurns > 0);
    }

    hasDestroyShield(r, c) {
      const tl = this.getTimeLockAt(r, c);
      return Boolean(tl && tl.destroyShieldCount > 0);
    }

    getGuardianZoneAtStone(r, c) {
      if (!this.guardianZones || this.guardianZones.length === 0) return null;
      for (let i = 0; i < this.guardianZones.length; i++) {
        const gz = this.guardianZones[i];
        if (gz && gz.r === r && gz.c === c) return gz;
      }
      return null;
    }

    getGuardianZonesCovering(r, c) {
      if (!this.guardianZones || this.guardianZones.length === 0) return [];
      const out = [];
      for (let i = 0; i < this.guardianZones.length; i++) {
        const gz = this.guardianZones[i];
        if (gz && r >= gz.minRow && r <= gz.maxRow && c >= gz.minCol && c <= gz.maxCol) {
          out.push(gz);
        }
      }
      return out;
    }

    isInsideAnyGuardianZone(r, c, snapshotZones = null) {
      const zones = Array.isArray(snapshotZones) ? snapshotZones : (this.guardianZones || []);
      for (let i = 0; i < zones.length; i++) {
        const gz = zones[i];
        if (gz && r >= gz.minRow && r <= gz.maxRow && c >= gz.minCol && c <= gz.maxCol) {
          return true;
        }
      }
      return false;
    }

    getThornStoneAt(r, c) {
      if (!this.thornStones || this.thornStones.length === 0) return null;
      for (let i = 0; i < this.thornStones.length; i++) {
        const ts = this.thornStones[i];
        if (ts && ts.r === r && ts.c === c && ts.counterCharges > 0) return ts;
      }
      return null;
    }

    getMimicBoxAt(r, c) {
      if (!this.mimicBoxes || this.mimicBoxes.length === 0) return null;
      for (let i = 0; i < this.mimicBoxes.length; i++) {
        const mb = this.mimicBoxes[i];
        if (mb && mb.r === r && mb.c === c) return mb;
      }
      return null;
    }

    getEmberAt(r, c) {
      if (!this.embers || this.embers.length === 0) return null;
      for (let i = 0; i < this.embers.length; i++) {
        const em = this.embers[i];
        if (em && em.r === r && em.c === c) return em;
      }
      return null;
    }

    hasDefenseEffectAt(r, c) {
      if (!this.isInSafeZone(r, c)) return false;
      if (this.isWall(r, c)) return true;
      if (this.isBarrier(r, c)) return true;
      if (this.getSanctuaryAt(r, c)) return true;
      if (this.isShieldStone(r, c)) return true;
      if (this.stoneImmunities && this.stoneImmunities.some((s) => s && s.r === r && s.c === c)) return true;
      if (this.ownerZones && this.ownerZones.some((oz) => oz && oz.kind === 'domain' && oz.r === r && oz.c === c)) return true;
      if (this.getTimeLockAt(r, c)) return true;
      if (this.getGuardianZoneAtStone(r, c)) return true;
      if (this.getThornStoneAt(r, c)) return true;
      if (this.anchorStones && this.anchorStones.some((a) => a && a.r === r && a.c === c)) return true;
      if (this.isLightningRod(r, c)) return true;
      return false;
    }

    _breakDefenseAt(r, c) {
      const brokenKinds = [];
      if (!this.isInSafeZone(r, c)) return brokenKinds;
      if (this.isWall(r, c)) {
        this.board[r][c] = EMPTY;
        this.turnPlaced[r][c] = 0;
        this.walls = (this.walls || []).filter((w) => !(w.r === r && w.c === c));
        brokenKinds.push('wall');
      }
      if (this.isBarrier(r, c)) {
        this.barriers = (this.barriers || []).filter((b) => !(b.r === r && b.c === c));
        brokenKinds.push('barrier');
      }
      if (this.getSanctuaryAt(r, c)) {
        this.sanctuaries = (this.sanctuaries || []).filter((s) => !(s.r === r && s.c === c));
        brokenKinds.push('sanctuary');
      }
      if (this.ownerZones && this.ownerZones.some((oz) => oz && oz.kind === 'domain' && oz.r === r && oz.c === c)) {
        this.ownerZones = this.ownerZones.filter((oz) => !(oz && oz.kind === 'domain' && oz.r === r && oz.c === c));
        brokenKinds.push('domain');
      }
      const hadTempShield = this.tempStones && this.tempStones.some((t) => t.r === r && t.c === c && t.isShield);
      if (hadTempShield) {
        this.tempStones = this.tempStones.filter((t) => !(t.r === r && t.c === c && t.isShield));
        brokenKinds.push('temp_shield');
      }
      if (this.stoneImmunities && this.stoneImmunities.some((s) => s && s.r === r && s.c === c)) {
        this.stoneImmunities = this.stoneImmunities.filter((s) => !(s && s.r === r && s.c === c));
        if (!hadTempShield) brokenKinds.push('immunity');
      }
      if (this.getTimeLockAt(r, c)) {
        this.timeLocks = (this.timeLocks || []).filter((tl) => !(tl.r === r && tl.c === c));
        brokenKinds.push('time_lock');
      }
      if (this.getGuardianZoneAtStone(r, c)) {
        this.guardianZones = (this.guardianZones || []).filter((gz) => !(gz.r === r && gz.c === c));
        brokenKinds.push('guardian_decoy');
      }
      if (this.getThornStoneAt(r, c)) {
        this.thornStones = (this.thornStones || []).filter((ts) => !(ts.r === r && ts.c === c));
        brokenKinds.push('thorn_stone');
      }
      if (this.anchorStones && this.anchorStones.some((a) => a && a.r === r && a.c === c)) {
        this.anchorStones = this.anchorStones.filter((a) => !(a.r === r && a.c === c));
        brokenKinds.push('anchor_stone');
      }
      if (this.isLightningRod(r, c)) {
        this.lightningRods = (this.lightningRods || []).filter((rod) => !(rod.r === r && rod.c === c));
        this._syncLightningRodCompat();
        brokenKinds.push('lightning_rod');
      }
      return brokenKinds;
    }

    _interceptAttackTargets(attacker, candidates, options = {}) {
      const mode = options.mode === 'convert' ? 'convert' : 'destroy';
      const isItemAttack = Boolean(options.isItemAttack);
      let remaining = Array.isArray(candidates) ? candidates.slice() : [];
      const blocked = [];
      const guardianSacrifices = [];
      const thornCounters = [];
      const shieldAbsorbs = [];

      // 1. Guardian Decoy single-event batch sacrifice
      if (this.guardianZones && this.guardianZones.length > 0 && remaining.length > 0) {
        const sacrificedIds = new Set();
        const zonesSnapshot = this.guardianZones.slice();
        for (let zi = 0; zi < zonesSnapshot.length; zi++) {
          const gz = zonesSnapshot[zi];
          if (!gz || sacrificedIds.has(gz.id)) continue;
          if (!this.isInSafeZone(gz.r, gz.c) || this.board[gz.r][gz.c] !== gz.owner) continue;
          if (attacker !== 0 && attacker === gz.owner) continue;

          const protectedHits = remaining.filter(
            (cand) =>
              cand.stone === gz.owner &&
              cand.r >= gz.minRow &&
              cand.r <= gz.maxRow &&
              cand.c >= gz.minCol &&
              cand.c <= gz.maxCol
          );
          if (protectedHits.length === 0) continue;

          sacrificedIds.add(gz.id);
          const protectedKeys = new Set(protectedHits.map((p) => p.r * this.boardSize + p.c));
          remaining = remaining.filter((cand) => !protectedKeys.has(cand.r * this.boardSize + cand.c));
          for (let k = 0; k < protectedHits.length; k++) {
            blocked.push({ ...protectedHits[k], blockedBy: 'guardian_decoy' });
          }

          // Sacrifice ONLY the guardian stone itself
          this._recordDestroyedStone(gz.r, gz.c, gz.owner, attacker, Boolean(options.isItemAttack));
          this.board[gz.r][gz.c] = EMPTY;
          this.turnPlaced[gz.r][gz.c] = 0;
          this._clearCellStoneMetadata(gz.r, gz.c);
          this.guardianZones = (this.guardianZones || []).filter((z) => z.id !== gz.id);

          const sacEv = {
            kind: 'guardian_sacrifice',
            owner: gz.owner,
            attacker,
            guardianPos: { r: gz.r, c: gz.c },
            area: { minRow: gz.minRow, maxRow: gz.maxRow, minCol: gz.minCol, maxCol: gz.maxCol },
            savedCells: protectedHits.map((p) => ({ r: p.r, c: p.c, stone: p.stone }))
          };
          guardianSacrifices.push(sacEv);
          this._pushCombatTrigger(sacEv);
          this._addLog(
            'item',
            `🫧 [수호 대리석 발동] ${this.formatPlayerTag(gz.owner)}의 ${formatCoord(gz.r, gz.c)} 수호 돌이 대신 파괴되어 아군 돌 ${protectedHits.length}개 보호!`,
            { player: gz.owner }
          );
          this._triggerChainCurseForAffected([{ r: gz.r, c: gz.c }], 'destroy', attacker);
        }
      }

      // 2. Thorn Stone counterattack (opponent item attacks only)
      if (isItemAttack && attacker !== 0 && this.thornStones && this.thornStones.length > 0 && remaining.length > 0) {
        const nextRemaining = [];
        for (let i = 0; i < remaining.length; i++) {
          const cand = remaining[i];
          const thorn = this.getThornStoneAt(cand.r, cand.c);
          if (thorn && thorn.owner === cand.stone && thorn.owner !== attacker && thorn.counterCharges > 0) {
            thorn.counterCharges -= 1;
            this.thornStones = (this.thornStones || []).filter((t) => t.id !== thorn.id);
            blocked.push({ ...cand, blockedBy: 'thorn_stone' });

            // Find random normal attacker stones in safeZone to counter-destroy
            const oppStones = [];
            for (let rr = this.safeZone.minRow; rr <= this.safeZone.maxRow; rr++) {
              for (let cc = this.safeZone.minCol; cc <= this.safeZone.maxCol; cc++) {
                if (
                  this.board[rr][cc] === attacker &&
                  !this.isFakeStone(rr, cc) &&
                  !this.isStoneImmuneTo(rr, cc, 'destroy')
                ) {
                  oppStones.push({ r: rr, c: cc, stone: attacker });
                }
              }
            }
            for (let si = oppStones.length - 1; si > 0; si--) {
              const sj = Math.floor(Math.random() * (si + 1));
              const tmp = oppStones[si];
              oppStones[si] = oppStones[sj];
              oppStones[sj] = tmp;
            }
            const destroyGoal = thorn.counterDestroyCount || 1;
            const counterDestroyed = [];
            for (let di = 0; di < oppStones.length && counterDestroyed.length < destroyGoal; di++) {
              const tgt = oppStones[di];
              const tl = this.getTimeLockAt(tgt.r, tgt.c);
              if (tl && tl.owner === attacker && tl.destroyShieldCount > 0) {
                tl.destroyShieldCount -= 1;
                const shEv = { kind: 'time_lock_shield', owner: attacker, attacker: thorn.owner, pos: { r: tgt.r, c: tgt.c } };
                shieldAbsorbs.push(shEv);
                this._pushCombatTrigger(shEv);
                this._addLog(
                  'item',
                  `🕰️ [시간 고정 방어막] ${this.formatPlayerTag(attacker)}의 ${formatCoord(tgt.r, tgt.c)} 돌이 반격 파괴를 방어막으로 막아냈습니다!`,
                  { player: attacker }
                );
                continue;
              }
              this._recordDestroyedStone(tgt.r, tgt.c, attacker, thorn.owner, true);
              this.board[tgt.r][tgt.c] = EMPTY;
              this.turnPlaced[tgt.r][tgt.c] = 0;
              this._clearCellStoneMetadata(tgt.r, tgt.c);
              counterDestroyed.push({ r: tgt.r, c: tgt.c, stone: attacker });
            }

            const thEv = {
              kind: 'thorn_counter',
              owner: thorn.owner,
              attacker,
              thornPos: { r: cand.r, c: cand.c },
              counterDestroyed
            };
            thornCounters.push(thEv);
            this._pushCombatTrigger(thEv);
            this._addLog(
              'item',
              `🛡️ [가시 반격!] ${this.formatPlayerTag(thorn.owner)}의 ${formatCoord(cand.r, cand.c)} 가시 돌이 공격 무효화 · ${this.formatPlayerTag(attacker)} 돌 ${counterDestroyed.length}개 반격 파괴!`,
              { player: thorn.owner }
            );
            if (counterDestroyed.length > 0) {
              this._triggerChainCurseForAffected(counterDestroyed, 'destroy', thorn.owner);
            }
          } else {
            nextRemaining.push(cand);
          }
        }
        remaining = nextRemaining;
      }

      // 3. Time Lock Overclock destroyShieldCount absorption (destroy mode only)
      if (mode === 'destroy' && this.timeLocks && this.timeLocks.length > 0 && remaining.length > 0) {
        const nextRemaining = [];
        for (let i = 0; i < remaining.length; i++) {
          const cand = remaining[i];
          const tl = this.getTimeLockAt(cand.r, cand.c);
          if (tl && tl.owner === cand.stone && tl.destroyShieldCount > 0) {
            tl.destroyShieldCount -= 1;
            blocked.push({ ...cand, blockedBy: 'time_lock_shield' });
            const shEv = {
              kind: 'time_lock_shield',
              owner: tl.owner,
              attacker,
              pos: { r: cand.r, c: cand.c }
            };
            shieldAbsorbs.push(shEv);
            this._pushCombatTrigger(shEv);
            this._addLog(
              'item',
              `🕰️ [시간 고정 방어막] ${this.formatPlayerTag(tl.owner)}의 ${formatCoord(cand.r, cand.c)} 돌이 파괴 1회를 막아냈습니다!`,
              { player: tl.owner }
            );
          } else {
            nextRemaining.push(cand);
          }
        }
        remaining = nextRemaining;
      }

      return {
        surviving: remaining,
        blocked,
        guardianSacrifices,
        thornCounters,
        shieldAbsorbs
      };
    }

    _hasDuplicateChainGroup(candidateCells) {
      if (!Array.isArray(this.chainedGroups) || this.chainedGroups.length === 0) return false;
      if (!Array.isArray(candidateCells) || candidateCells.length < 2) return false;
      const candKeys = candidateCells.map((pt) => pt.r * this.boardSize + pt.c);
      for (let i = 0; i < this.chainedGroups.length; i++) {
        const g = this.chainedGroups[i];
        if (!g || !Array.isArray(g.cells) || g.cells.length < 2) continue;
        const gSet = new Set(g.cells.map((pt) => pt.r * this.boardSize + pt.c));
        if (candKeys.every((k) => gSet.has(k))) {
          return true;
        }
      }
      return false;
    }

    _triggerChainCurseForAffected(affectedCells, cause = 'destroy', actor = 0) {
      if (cause === 'move') return [];
      if (!this.chainedGroups || this.chainedGroups.length === 0) return [];
      if (!Array.isArray(affectedCells) || affectedCells.length === 0) return [];

      const breaks = [];
      let wave = affectedCells.map((pt) => ({ r: pt.r, c: pt.c }));
      let waveCause = cause;
      let guard = 0;
      const sealCreatedTurn = this._inPreIncrementItemAction ? (this.moveCount + 1) : this.moveCount;

      while (wave.length > 0 && this.chainedGroups.length > 0 && guard < 12) {
        guard++;
        const triggerKeySet = new Set(wave.map((pt) => pt.r * this.boardSize + pt.c));
        const triggeredGroups = [];
        const remainingGroups = [];

        for (let i = 0; i < this.chainedGroups.length; i++) {
          const g = this.chainedGroups[i];
          if (!g || !Array.isArray(g.cells) || g.cells.length < 2) continue;
          const hit = g.cells.some((pt) => triggerKeySet.has(pt.r * this.boardSize + pt.c));
          if (hit) triggeredGroups.push(g);
          else remainingGroups.push(g);
        }

        if (triggeredGroups.length === 0) break;
        this.chainedGroups = remainingGroups;

        const nextWave = [];
        for (let gi = 0; gi < triggeredGroups.length; gi++) {
          const g = triggeredGroups[gi];
          const triggersInGroup = g.cells.filter((pt) => triggerKeySet.has(pt.r * this.boardSize + pt.c));
          const targets =
            triggersInGroup.length === 1
              ? g.cells.filter((pt) => !triggerKeySet.has(pt.r * this.boardSize + pt.c))
              : (waveCause === 'destroy'
                  ? g.cells.filter((pt) => !triggerKeySet.has(pt.r * this.boardSize + pt.c))
                  : g.cells.slice());

          // Group linked targets by effective attacker (destroyer if enemy of target, else chain owner)
          const byAttacker = new Map();
          for (let ti = 0; ti < targets.length; ti++) {
            const pt = targets[ti];
            if (!this.isInSafeZone(pt.r, pt.c)) continue;
            const v = this.board[pt.r][pt.c];
            if (v !== BLACK && v !== WHITE && v !== BLUE) continue;
            if (this.isStoneImmuneTo(pt.r, pt.c, 'destroy')) continue;
            const effAttacker = (actor && (actor === BLACK || actor === WHITE || actor === BLUE) && actor !== v)
              ? actor
              : g.owner;
            if (!byAttacker.has(effAttacker)) byAttacker.set(effAttacker, []);
            byAttacker.get(effAttacker).push({ r: pt.r, c: pt.c, stone: v });
          }

          const coDestroyed = [];
          const sealedCells = [];
          const sealIfEmpty = (sr, sc) => {
            if (!g.sealOnBreak) return;
            if (!this.isInSafeZone(sr, sc) || this.board[sr][sc] !== EMPTY) return;
            if (this.isBarrier(sr, sc) || this.getSanctuaryAt(sr, sc)) return;
            this.barriers.push({
              r: sr,
              c: sc,
              owner: g.owner,
              turnsLeft: CHAIN_SEAL_TURNS,
              createdTurn: sealCreatedTurn,
              overclocked: true
            });
            sealedCells.push({ r: sr, c: sc });
          };

          for (const [effAttacker, groupCands] of byAttacker.entries()) {
            const intercepted = this._interceptAttackTargets(effAttacker, groupCands, {
              mode: 'destroy',
              effectType: 'chain_curse',
              isItemAttack: true
            });
            for (let si = 0; si < intercepted.surviving.length; si++) {
              const pt = intercepted.surviving[si];
              if (!this.isInSafeZone(pt.r, pt.c)) continue;
              const v = this.board[pt.r][pt.c];
              if (v !== BLACK && v !== WHITE && v !== BLUE) continue;

              const crownAtPt = this.getCrownStoneAt(pt.r, pt.c);
              this._recordDestroyedStone(pt.r, pt.c, v, effAttacker || g.owner, true);
              this.board[pt.r][pt.c] = EMPTY;
              this.turnPlaced[pt.r][pt.c] = 0;
              this._clearCellStoneMetadata(pt.r, pt.c);
              if (crownAtPt && !crownAtPt.disruptedBy) {
                const crownAtt = effAttacker || g.owner;
                crownAtPt.disruptedBy = crownAtt && crownAtt !== crownAtPt.owner ? crownAtt : -1;
              }
              coDestroyed.push({ r: pt.r, c: pt.c, stone: v });
              nextWave.push({ r: pt.r, c: pt.c });
              sealIfEmpty(pt.r, pt.c);
            }
          }

          if (g.sealOnBreak && coDestroyed.length > 0) {
            for (let ti = 0; ti < triggersInGroup.length; ti++) {
              sealIfEmpty(triggersInGroup[ti].r, triggersInGroup[ti].c);
            }
          }

          if (coDestroyed.length > 0) {
            const ev = {
              kind: 'chain_curse_break',
              owner: g.owner,
              cause: waveCause,
              triggerCells: triggersInGroup.map((p) => ({ r: p.r, c: p.c })),
              coDestroyed,
              sealedCells,
              groupCells: g.cells.map((p) => ({ r: p.r, c: p.c }))
            };
            breaks.push(ev);
            this._pushCombatTrigger(ev);
            this._addLog(
              'item',
              `⛓️ [사슬 저주 발동!] 연결된 돌 ${coDestroyed.length}개 동반 파괴!${sealedCells.length > 0 ? ` (${sealedCells.length}칸 ${CHAIN_SEAL_TURNS}턴 봉인)` : ''}`,
              { player: g.owner }
            );
          }
        }

        wave = nextWave;
        waveCause = 'destroy';
      }

      return breaks;
    }

    _triggerMimicBoxAt(r, c, victimPlayer) {
      if (!this.mimicBoxes || this.mimicBoxes.length === 0) return null;
      const ownIdx = this.mimicBoxes.findIndex((m) => m.r === r && m.c === c && m.owner === victimPlayer);
      if (ownIdx !== -1) {
        this.mimicBoxes.splice(ownIdx, 1);
      }
      const oppIdx = this.mimicBoxes.findIndex((m) => m.r === r && m.c === c && m.owner !== victimPlayer);
      if (oppIdx === -1) return null;

      const mb = this.mimicBoxes[oppIdx];
      this.mimicBoxes.splice(oppIdx, 1);

      let burnedItem = null;
      let timePenaltySec = 0;
      if (this.heldItems && this.heldItems[victimPlayer] && this.heldItems[victimPlayer].type) {
        burnedItem = { ...this.heldItems[victimPlayer] };
        this.heldItems[victimPlayer] = null;
      } else {
        timePenaltySec = MIMIC_TIME_PENALTY_SEC;
        if (!this.turnTimePenalties) {
          this.turnTimePenalties = { [BLACK]: null, [WHITE]: null, [BLUE]: null };
        }
        this.turnTimePenalties[victimPlayer] = {
          penaltySec: MIMIC_TIME_PENALTY_SEC,
          createdTurn: this.moveCount
        };
      }

      // Convert stepped cell into mimic owner's normal stone
      this.board[r][c] = mb.owner;
      this.turnPlaced[r][c] = this.moveCount;
      this.recordFogHiddenStone(r, c, mb.owner);

      // Overclock: materialize linked fake stone into owner's real normal stone
      let materializedFake = null;
      if (mb.groupId && this.fakeStones && this.fakeStones.length > 0) {
        const fkIdx = this.fakeStones.findIndex(
          (f) => f && f.linkedMimicGroupId === mb.groupId && f.owner === mb.owner
        );
        if (fkIdx !== -1) {
          const fk = this.fakeStones[fkIdx];
          this.fakeStones.splice(fkIdx, 1);
          if (this.isInSafeZone(fk.r, fk.c) && this.board[fk.r][fk.c] === mb.owner) {
            materializedFake = { r: fk.r, c: fk.c, owner: mb.owner, id: fk.id };
          }
        }
      }

      // Evaluate immediate 5-in-a-row or double-four win for mimic owner
      let winResult = null;
      const checkPts = [];
      if (materializedFake) checkPts.push({ r: materializedFake.r, c: materializedFake.c });
      checkPts.push({ r, c });
      for (let i = 0; i < checkPts.length && !winResult; i++) {
        const pt = checkPts[i];
        const w5 = this.checkWinAt(pt.r, pt.c, mb.owner);
        if (w5.won) {
          winResult = {
            winner: mb.owner,
            winType: 'five',
            winningLine: w5.line,
            winningLines: null
          };
          break;
        }
        const df = this.checkDoubleFourAt(pt.r, pt.c, mb.owner);
        if (df.won) {
          winResult = {
            winner: mb.owner,
            winType: 'double_four',
            winningLine: df.stones,
            winningLines: df.lines
          };
        }
      }

      const burnedMeta = burnedItem && ITEM_META[burnedItem.type] ? ITEM_META[burnedItem.type] : null;
      const penaltyNote = burnedMeta
        ? `[${burnedMeta.name} ${burnedMeta.icon}] 소각`
        : `빈손 → 다음 턴 -${MIMIC_TIME_PENALTY_SEC}초`;
      const matNote = materializedFake
        ? ` · ✨ 연동 가짜 돌 ${formatCoord(materializedFake.r, materializedFake.c)} 진짜 돌로 실체화!`
        : '';
      this._addLog(
        'item',
        `👾 [미믹 함정 발동!] ${this.formatPlayerTag(victimPlayer)}이(가) ${formatCoord(r, c)} 미믹 상자를 밟음! ${penaltyNote} · ${this.formatPlayerTag(mb.owner)} 돌로 변환!${matNote}`,
        { player: mb.owner }
      );

      return {
        r,
        c,
        mimicOwner: mb.owner,
        victim: victimPlayer,
        burnedItem,
        timePenaltySec,
        materializedFake,
        winResult
      };
    }

    _computeIceSlidePlan(r, c, dir, casterPlayer, overclocked = false) {
      if (!this.isInSafeZone(r, c)) return { ok: false, path: [] };
      const stone = this.board[r][c];
      if (stone !== BLACK && stone !== WHITE && stone !== BLUE) return { ok: false, path: [] };
      if (!overclocked && stone !== casterPlayer) return { ok: false, path: [] };
      if (this.isStoneHiddenByFogFor(r, c, casterPlayer)) return { ok: false, path: [] };
      if (this.isFakeStone(r, c) || this.isStoneImmuneTo(r, c, 'ice_slide')) return { ok: false, path: [] };

      const deltaMap = {
        up: [-1, 0],
        down: [1, 0],
        left: [0, -1],
        right: [0, 1]
      };
      const delta = deltaMap[dir];
      if (!delta) return { ok: false, path: [] };
      const [dr, dc] = delta;

      const path = [{ r, c }];
      let cr = r;
      let cc = c;
      while (true) {
        const nr = cr + dr;
        const nc = cc + dc;
        if (overclocked) {
          if (!this.inBounds(nr, nc)) break;
        } else {
          if (!this.isInSafeZone(nr, nc)) break;
        }
        if (this.board[nr][nc] !== EMPTY) break;
        if (this.isInSafeZone(nr, nc)) {
          if (this.isBarrier(nr, nc) || this.isBurned(nr, nc) || this.isLavaTile(nr, nc)) break;
        }
        cr = nr;
        cc = nc;
        path.push({ r: cr, c: cc });
      }

      if (cr === r && cc === c) return { ok: false, path: [] };

      // Cannot directly cause instant 5-in-a-row or double-four by sliding
      if (this.isInSafeZone(cr, cc)) {
        this.board[r][c] = EMPTY;
        this.board[cr][cc] = stone;
        const wins = this.checkWinAt(cr, cc, stone).won || this.checkDoubleFourAt(cr, cc, stone).won;
        this.board[cr][cc] = EMPTY;
        this.board[r][c] = stone;
        if (wins) return { ok: false, path: [] };
      }

      return {
        ok: true,
        from: { r, c },
        to: { r: cr, c: cc },
        stone,
        dir,
        path,
        exitedSafeZone: !this.isInSafeZone(cr, cc)
      };
    }

    _clearCellStoneMetadata(r, c) {
      this.initialStones = this.initialStones.filter((s) => !(s.r === r && s.c === c));
      this.mutantStones = this.mutantStones.filter((m) => !(m.r === r && m.c === c));
      this.tempStones = this.tempStones.filter((t) => !(t.r === r && t.c === c));
      if (this.bombs && this.bombs.length > 0) {
        this.bombs = this.bombs.filter((b) => !(b.r === r && b.c === c));
      }
      if (this.fakeStones && this.fakeStones.length > 0) {
        this.fakeStones = this.fakeStones.filter((f) => !(f.r === r && f.c === c));
      }
      if (this.permanentFullImmunity && this.permanentFullImmunity.length > 0) {
        this.permanentFullImmunity = this.permanentFullImmunity.filter((s) => !(s.r === r && s.c === c));
      }
      if (this.crownStones && this.crownStones.length > 0) {
        for (let i = 0; i < this.crownStones.length; i++) {
          if (this.crownStones[i].r === r && this.crownStones[i].c === c) {
            this.crownStones[i].disrupted = true;
          }
        }
      }
      if (this.stoneImmunities && this.stoneImmunities.length > 0) {
        this.stoneImmunities = this.stoneImmunities.filter((s) => !(s.r === r && s.c === c));
      }
      if (this.lightningRods && this.lightningRods.length > 0) {
        this.lightningRods = this.lightningRods.filter((rod) => !(rod.r === r && rod.c === c));
        this._syncLightningRodCompat();
      }
      if (this.anchorStones && this.anchorStones.length > 0) {
        this.anchorStones = this.anchorStones.filter((a) => !(a.r === r && a.c === c));
      }
      if (this.timeLocks && this.timeLocks.length > 0) {
        this.timeLocks = this.timeLocks.filter((tl) => !(tl.r === r && tl.c === c));
      }
      if (this.guardianZones && this.guardianZones.length > 0) {
        this.guardianZones = this.guardianZones.filter((gz) => !(gz.r === r && gz.c === c));
      }
      if (this.thornStones && this.thornStones.length > 0) {
        this.thornStones = this.thornStones.filter((ts) => !(ts.r === r && ts.c === c));
      }
      if (this.mapState && Array.isArray(this.mapState.fogHiddenStones) && this.mapState.fogHiddenStones.length > 0) {
        this.mapState.fogHiddenStones = this.mapState.fogHiddenStones.filter((f) => !(f.r === r && f.c === c));
      }
    }

    _moveStoneMetadata(sr, sc, tr, tc) {
      const moveInArr = (arr) => {
        if (!arr) return;
        for (let i = 0; i < arr.length; i++) {
          if (arr[i].r === sr && arr[i].c === sc) {
            arr[i].r = tr;
            arr[i].c = tc;
          }
        }
      };
      moveInArr(this.mutantStones);
      moveInArr(this.tempStones);
      moveInArr(this.initialStones);
      moveInArr(this.bombs);
      moveInArr(this.fakeStones);
      moveInArr(this.permanentFullImmunity);
      if (this.crownStones && this.crownStones.length > 0) {
        for (let i = 0; i < this.crownStones.length; i++) {
          if (this.crownStones[i].r === sr && this.crownStones[i].c === sc) {
            this.crownStones[i].disrupted = true;
          }
        }
      }
      moveInArr(this.stoneImmunities);
      moveInArr(this.lightningRods);
      moveInArr(this.anchorStones);
      moveInArr(this.timeLocks);
      moveInArr(this.thornStones);
      if (this.guardianZones && this.guardianZones.length > 0) {
        for (let i = 0; i < this.guardianZones.length; i++) {
          const gz = this.guardianZones[i];
          if (gz && gz.r === sr && gz.c === sc) {
            gz.r = tr;
            gz.c = tc;
            if (this.isInSafeZone(tr, tc)) {
              const area = this._computeGuardianArea(tr, tc);
              gz.minRow = area.minRow;
              gz.maxRow = area.maxRow;
              gz.minCol = area.minCol;
              gz.maxCol = area.maxCol;
            }
          }
        }
      }
      if (this.chainedGroups && this.chainedGroups.length > 0) {
        for (let i = 0; i < this.chainedGroups.length; i++) {
          moveInArr(this.chainedGroups[i].cells);
        }
      }
      this._syncLightningRodCompat();
      if (this.mapState && this.mapState.fogHiddenStones) {
        moveInArr(this.mapState.fogHiddenStones);
      }
      if (!this.isInSafeZone(tr, tc)) {
        this._clearCellStoneMetadata(tr, tc);
      }
    }

    _swapStoneMetadata(a, b) {
      const swapInArr = (arr) => {
        if (!arr) return;
        for (let i = 0; i < arr.length; i++) {
          const item = arr[i];
          if (item.r === a.r && item.c === a.c) {
            item.r = b.r;
            item.c = b.c;
          } else if (item.r === b.r && item.c === b.c) {
            item.r = a.r;
            item.c = a.c;
          }
        }
      };
      swapInArr(this.mutantStones);
      swapInArr(this.tempStones);
      swapInArr(this.initialStones);
      swapInArr(this.bombs);
      swapInArr(this.fakeStones);
      swapInArr(this.permanentFullImmunity);
      if (this.crownStones && this.crownStones.length > 0) {
        for (let i = 0; i < this.crownStones.length; i++) {
          const cs = this.crownStones[i];
          if ((cs.r === a.r && cs.c === a.c) || (cs.r === b.r && cs.c === b.c)) {
            cs.disrupted = true;
          }
        }
      }
      swapInArr(this.stoneImmunities);
      swapInArr(this.lightningRods);
      swapInArr(this.anchorStones);
      swapInArr(this.timeLocks);
      swapInArr(this.thornStones);
      if (this.guardianZones && this.guardianZones.length > 0) {
        for (let i = 0; i < this.guardianZones.length; i++) {
          const gz = this.guardianZones[i];
          if (!gz) continue;
          let moved = false;
          if (gz.r === a.r && gz.c === a.c) {
            gz.r = b.r;
            gz.c = b.c;
            moved = true;
          } else if (gz.r === b.r && gz.c === b.c) {
            gz.r = a.r;
            gz.c = a.c;
            moved = true;
          }
          if (moved && this.isInSafeZone(gz.r, gz.c)) {
            const area = this._computeGuardianArea(gz.r, gz.c);
            gz.minRow = area.minRow;
            gz.maxRow = area.maxRow;
            gz.minCol = area.minCol;
            gz.maxCol = area.maxCol;
          }
        }
      }
      if (this.chainedGroups && this.chainedGroups.length > 0) {
        for (let i = 0; i < this.chainedGroups.length; i++) {
          swapInArr(this.chainedGroups[i].cells);
        }
      }
      this._syncLightningRodCompat();
      if (this.mapState && this.mapState.fogHiddenStones) {
        swapInArr(this.mapState.fogHiddenStones);
      }
      if (this.mapState && this.mapState.fogGhostStones) {
        swapInArr(this.mapState.fogGhostStones);
      }
    }

    _clearDestinationFloor(r, c) {
      this.boardItems = this.boardItems.filter((it) => !(it.r === r && it.c === c));
      this.barriers = this.barriers.filter((b) => !(b.r === r && b.c === c));
      this.burnedCells = this.burnedCells.filter((b) => !(b.r === r && b.c === c));
      if (this.mimicBoxes && this.mimicBoxes.length > 0) {
        this.mimicBoxes = this.mimicBoxes.filter((mb) => !(mb.r === r && mb.c === c));
      }
      if (this.ownerZones && this.ownerZones.length > 0) {
        this.ownerZones = this.ownerZones.filter((oz) => !(oz.r === r && oz.c === c));
      }
      if (this.forcedTargets && this.forcedTargets.length > 0) {
        this.forcedTargets = this.forcedTargets.filter((ft) => !(ft.r === r && ft.c === c));
        this._syncLegacyForcedTarget();
      }
      if (this.mapState && Array.isArray(this.mapState.fogGhostStones) && this.mapState.fogGhostStones.length > 0) {
        this.mapState.fogGhostStones = this.mapState.fogGhostStones.filter((g) => !(g.r === r && g.c === c));
      }
    }

    _triggerMineAt(r, c, victimPlayer) {
      if (!this.mines || this.mines.length === 0) return null;
      // Clear own mine silently if caster steps on it
      const ownIdx = this.mines.findIndex((m) => m.r === r && m.c === c && m.owner === victimPlayer);
      if (ownIdx !== -1) {
        this.mines.splice(ownIdx, 1);
      }
      const oppIdx = this.mines.findIndex((m) => m.r === r && m.c === c && m.owner !== victimPlayer);
      if (oppIdx === -1) return null;

      const mine = this.mines[oppIdx];
      this.mines.splice(oppIdx, 1);

      const candidates = [];
      if (this.board[r][c] === victimPlayer) {
        candidates.push({ r, c, stone: victimPlayer, isCenter: true });
      }
      const orth = [[0, 1], [0, -1], [1, 0], [-1, 0]];
      for (let k = 0; k < orth.length; k++) {
        const nr = r + orth[k][0];
        const nc = c + orth[k][1];
        if (!this.isInSafeZone(nr, nc)) continue;
        const nv = this.board[nr][nc];
        if ((nv === BLACK || nv === WHITE || nv === BLUE) && !this.isStoneImmuneTo(nr, nc, 'bomb')) {
          candidates.push({ r: nr, c: nc, stone: nv, isCenter: false });
        }
      }

      const intercepted = this._interceptAttackTargets(mine.owner, candidates, {
        mode: 'destroy',
        effectType: 'bomb',
        isItemAttack: true
      });
      const destroyed = [];
      for (let i = 0; i < intercepted.surviving.length; i++) {
        const dt = intercepted.surviving[i];
        this._recordDestroyedStone(dt.r, dt.c, dt.stone, mine.owner, true);
        this.board[dt.r][dt.c] = EMPTY;
        this.turnPlaced[dt.r][dt.c] = 0;
        this._clearCellStoneMetadata(dt.r, dt.c);
        destroyed.push({ r: dt.r, c: dt.c, stone: dt.stone, isCenter: Boolean(dt.isCenter) });
      }
      if (destroyed.length > 0) {
        this._triggerChainCurseForAffected(destroyed, 'destroy', mine.owner);
      }

      const explosion = {
        r,
        c,
        mineOwner: mine.owner,
        victim: victimPlayer,
        destroyed
      };
      this._addLog(
        'item',
        `🧨 [지뢰 폭발!] ${this.formatPlayerTag(victimPlayer)}이(가) ${formatCoord(r, c)} 지뢰를 밟아 돌 ${destroyed.length}개 폭파!`,
        { player: mine.owner }
      );
      return explosion;
    }

    isShieldStone(r, c) {
      if (this.tempStones && this.tempStones.length > 0) {
        for (let i = 0; i < this.tempStones.length; i++) {
          const t = this.tempStones[i];
          if (t.r === r && t.c === c && t.isShield) return true;
        }
      }
      if (!this.stoneImmunities || this.stoneImmunities.length === 0) return false;
      for (let i = 0; i < this.stoneImmunities.length; i++) {
        const s = this.stoneImmunities[i];
        if (s.r === r && s.c === c && (s.kind === 'shield' || s.kind === 'domain_shield')) return true;
      }
      return false;
    }

    hasStoneImmunity(r, c, effectType = 'any') {
      if (this.stoneImmunities && this.stoneImmunities.length > 0) {
        for (let i = 0; i < this.stoneImmunities.length; i++) {
          const s = this.stoneImmunities[i];
          if (s.r === r && s.c === c) {
            if (!s.effects || s.effects.includes('all') || s.effects.includes(effectType)) {
              return true;
            }
          }
        }
      }
      if (this.sanctuaries && this.sanctuaries.length > 0) {
        for (let i = 0; i < this.sanctuaries.length; i++) {
          const san = this.sanctuaries[i];
          if (san.r === r && san.c === c) {
            return true;
          }
        }
      }
      return false;
    }

    isStoneImmuneTo(r, c, effectType = 'any') {
      if (!this.isInSafeZone(r, c)) return true;
      const v = this.board[r][c];
      if (v === EMPTY) return false;
      if (effectType === 'meteor') return false;
      if (this.isPermanentFullImmune(r, c)) return true;
      if (this.isWall(r, c) || this.isShieldStone(r, c)) return true;
      if (
        (v === BLACK || v === WHITE || v === BLUE) &&
        this.lastStandImmunityTurns &&
        this.lastStandImmunityTurns[v] > 0 &&
        (effectType === 'gale' ||
          effectType === 'shockwave' ||
          effectType === 'magnet' ||
          effectType === 'swap' ||
          effectType === 'mirror' ||
          effectType === 'telekinesis' ||
          effectType === 'domain' ||
          effectType === 'ice_slide' ||
          effectType === 'cataclysm' ||
          effectType === 'convert' ||
          effectType === 'infect' ||
          effectType === 'shuffle' ||
          effectType === 'underdog' ||
          effectType === 'enemy_friend' ||
          effectType === 'tricolor')
      ) {
        return true;
      }
      if (effectType === 'lightning' && this.isLightningRod(r, c)) return true;
      if (
        (effectType === 'gale' ||
          effectType === 'shockwave' ||
          effectType === 'magnet' ||
          effectType === 'swap' ||
          effectType === 'mirror' ||
          effectType === 'telekinesis' ||
          effectType === 'domain' ||
          effectType === 'ice_slide' ||
          effectType === 'cataclysm') &&
        this.isAnchorProtected(r, c)
      ) {
        return true;
      }
      if (
        (effectType === 'gale' ||
          effectType === 'shockwave' ||
          effectType === 'magnet' ||
          effectType === 'swap' ||
          effectType === 'mirror' ||
          effectType === 'telekinesis' ||
          effectType === 'domain' ||
          effectType === 'ice_slide' ||
          effectType === 'cataclysm' ||
          effectType === 'convert' ||
          effectType === 'infect' ||
          effectType === 'shuffle' ||
          effectType === 'underdog' ||
          effectType === 'enemy_friend' ||
          effectType === 'tricolor') &&
        this.hasTimeLockMoveConvertImmunity(r, c)
      ) {
        return true;
      }
      if (this.hasStoneImmunity(r, c, effectType)) return true;
      if (v === JOKER) {
        return effectType !== 'shockwave' && effectType !== 'cataclysm';
      }
      if (this.isMutantStone(r, c)) {
        return (
          effectType === 'destroy' ||
          effectType === 'lightning' ||
          effectType === 'bomb' ||
          effectType === 'laser' ||
          effectType === 'convert' ||
          effectType === 'infect' ||
          effectType === 'swap' ||
          effectType === 'magnet' ||
          effectType === 'mirror' ||
          effectType === 'telekinesis' ||
          effectType === 'ice_slide' ||
          effectType === 'tricolor' ||
          effectType === 'shuffle' ||
          effectType === 'underdog' ||
          effectType === 'enemy_friend' ||
          effectType === 'domain'
        );
      }
      return false;
    }

    _spawnPandoraBoxNear(thirdPlayer) {
      if (!this.isBalanceActive() || this.gameOver) return null;
      const zone = this.safeZone;
      const anchors = [];
      for (let r = zone.minRow; r <= zone.maxRow; r++) {
        for (let c = zone.minCol; c <= zone.maxCol; c++) {
          if (this.board[r][c] === thirdPlayer) {
            anchors.push({ r, c });
          }
        }
      }

      const ideal = [];
      const near = [];
      const anyEmpty = [];
      for (let r = zone.minRow; r <= zone.maxRow; r++) {
        for (let c = zone.minCol; c <= zone.maxCol; c++) {
          if (this.board[r][c] !== EMPTY) continue;
          if (this.isBarrier(r, c) || this.isForcedTarget(r, c) || this.isBurned(r, c) || this.getBoardItemAt(r, c)) {
            continue;
          }
          anyEmpty.push({ r, c });
          if (anchors.length > 0) {
            let minD = Infinity;
            for (let a = 0; a < anchors.length; a++) {
              const d = Math.max(Math.abs(r - anchors[a].r), Math.abs(c - anchors[a].c));
              if (d < minD) minD = d;
            }
            if (minD >= 2 && minD <= 3) {
              ideal.push({ r, c });
            } else if (minD >= 1 && minD <= 4) {
              near.push({ r, c });
            }
          }
        }
      }

      const pool = ideal.length > 0 ? ideal : (near.length > 0 ? near : anyEmpty);
      if (pool.length === 0) return null;
      const pick = pool[Math.floor(Math.random() * pool.length)];
      const item = {
        id: this.nextItemId++,
        r: pick.r,
        c: pick.c,
        spawnedAtMove: this.moveCount,
        forcedTiers: ['tactical', 'rare'],
        isPandora: true
      };
      this.boardItems.push(item);
      return { ...item };
    }

    wouldItemCauseInstantFive(r, c, player) {
      return this.checkWinAt(r, c, player).won;
    }

    rollItemType() {
      const activeMapId = this.isMapActive() ? this.mapId : 'none';
      return rollDynamicItemType(this.moveCount, ITEM_TYPES, activeMapId);
    }

    _spawnJokerStone() {
      if (!this.isBalanceActive()) return null;
      const players = this.getPlayers();
      const candidates = [];

      for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
        for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
          if (this.board[r][c] !== EMPTY) continue;
          if (
            this.isBarrier(r, c) ||
            this.isForcedTarget(r, c) ||
            this.isBurned(r, c) ||
            this.getBoardItemAt(r, c) ||
            this.getOwnerZoneAt(r, c)
          ) {
            continue;
          }

          this.board[r][c] = JOKER;
          let causesImmediateWin = false;
          for (let i = 0; i < players.length; i++) {
            const p = players[i];
            if (this.checkWinAt(r, c, p).won || this.checkDoubleFourAt(r, c, p).won) {
              causesImmediateWin = true;
              break;
            }
          }
          this.board[r][c] = EMPTY;

          if (!causesImmediateWin) {
            candidates.push({ r, c });
          }
        }
      }

      if (candidates.length === 0) return null;

      const pick = candidates[Math.floor(Math.random() * candidates.length)];
      this.board[pick.r][pick.c] = JOKER;
      this.turnPlaced[pick.r][pick.c] = this.moveCount;
      return { r: pick.r, c: pick.c };
    }

    _spawnBoardItem(preferCenter = false) {
      if (!this.isBalanceActive() || this.gameOver) return null;
      if (this.boardItems.length >= this.getMaxBoardItems()) return null;

      const zone = this.safeZone;
      const stoneAnchors = [];
      const stonesByPlayer = { [BLACK]: [], [WHITE]: [], [BLUE]: [] };
      for (let r = zone.minRow; r <= zone.maxRow; r++) {
        for (let c = zone.minCol; c <= zone.maxCol; c++) {
          const stone = this.board[r][c];
          if (stone !== EMPTY) {
            const pt = { r, c, player: stone };
            stoneAnchors.push(pt);
            if (stonesByPlayer[stone]) {
              stonesByPlayer[stone].push(pt);
            }
          }
        }
      }

      const activePlayers = [BLACK, WHITE, BLUE].filter((p) => stonesByPlayer[p].length > 0);
      const itemAnchors = [];
      for (let i = 0; i < this.boardItems.length; i++) {
        itemAnchors.push({ r: this.boardItems[i].r, c: this.boardItems[i].c });
      }

      const mid = Math.floor(this.boardSize / 2);
      const candidates = [];
      for (let r = zone.minRow; r <= zone.maxRow; r++) {
        for (let c = zone.minCol; c <= zone.maxCol; c++) {
          if (preferCenter && (Math.abs(r - mid) > 4 || Math.abs(c - mid) > 4)) continue;
          if (this.board[r][c] !== EMPTY) continue;
          if (this.isFogGhostAt(r, c) || this.isBarrier(r, c) || this.isForcedTarget(r, c) || this.isBurned(r, c) || this.getBoardItemAt(r, c) || this.getMimicBoxAt(r, c)) continue;

          let chebDist = Infinity;
          for (let a = 0; a < stoneAnchors.length; a++) {
            const d = Math.max(Math.abs(r - stoneAnchors[a].r), Math.abs(c - stoneAnchors[a].c));
            if (d < chebDist) chebDist = d;
          }

          let minItemDist = Infinity;
          for (let i = 0; i < itemAnchors.length; i++) {
            const d = Math.max(Math.abs(r - itemAnchors[i].r), Math.abs(c - itemAnchors[i].c));
            if (d < minItemDist) minItemDist = d;
          }

          let fairSpread = 0;
          if (activePlayers.length >= 2) {
            let minPlayerDist = Infinity;
            let maxPlayerDist = 0;
            for (let pIdx = 0; pIdx < activePlayers.length; pIdx++) {
              const pStones = stonesByPlayer[activePlayers[pIdx]];
              let pNearest = Infinity;
              for (let sIdx = 0; sIdx < pStones.length; sIdx++) {
                const ed = Math.hypot(r - pStones[sIdx].r, c - pStones[sIdx].c);
                if (ed < pNearest) pNearest = ed;
              }
              if (pNearest < minPlayerDist) minPlayerDist = pNearest;
              if (pNearest > maxPlayerDist) maxPlayerDist = pNearest;
            }
            fairSpread = maxPlayerDist - minPlayerDist;
          }

          const isEdge =
            r === zone.minRow ||
            r === zone.maxRow ||
            c === zone.minCol ||
            c === zone.maxCol;

          candidates.push({
            r,
            c,
            chebDist,
            minItemDist,
            fairSpread,
            isEdge
          });
        }
      }

      if (candidates.length === 0) return null;

      const contestedPool = [];
      const farPool = [];
      if (stoneAnchors.length > 0) {
        for (let i = 0; i < candidates.length; i++) {
          const cand = candidates[i];
          if (cand.chebDist >= 2 && cand.chebDist <= 4) {
            contestedPool.push(cand);
          } else if (cand.chebDist >= 5) {
            farPool.push(cand);
          }
        }
      }

      const weightContested = (cand) =>
        (1 / (1 + cand.fairSpread * 0.75)) *
        (cand.minItemDist >= 2 ? 1 : 0.2) *
        (cand.isEdge ? 0.72 : 1);

      const weightFar = (cand) =>
        (1 / (1 + cand.fairSpread * 0.45)) *
        (cand.minItemDist >= 2 ? 1 : 0.25) *
        (cand.isEdge ? 0.6 : 1);

      const pickWeighted = (list, weightFn) => {
        let total = 0;
        const weights = new Array(list.length);
        for (let i = 0; i < list.length; i++) {
          const w = Math.max(1e-6, weightFn(list[i]));
          weights[i] = w;
          total += w;
        }
        if (total <= 0) return list[Math.floor(Math.random() * list.length)];
        let roll = Math.random() * total;
        for (let i = 0; i < list.length; i++) {
          roll -= weights[i];
          if (roll <= 0) return list[i];
        }
        return list[list.length - 1];
      };

      let pick;
      if (preferCenter) {
        pick = contestedPool.length > 0
          ? pickWeighted(contestedPool, weightContested)
          : pickWeighted(candidates, weightContested);
      } else if (contestedPool.length > 0 && farPool.length > 0) {
        const useContested = Math.random() < 0.7;
        pick = useContested
          ? pickWeighted(contestedPool, weightContested)
          : pickWeighted(farPool, weightFar);
      } else if (contestedPool.length > 0) {
        pick = pickWeighted(contestedPool, weightContested);
      } else if (farPool.length > 0) {
        pick = pickWeighted(farPool, weightFar);
      } else {
        pick = pickWeighted(candidates, weightContested);
      }

      const item = {
        id: this.nextItemId++,
        r: pick.r,
        c: pick.c,
        spawnedAtMove: this.moveCount
      };
      this.boardItems.push(item);
      return { ...item };
    }

    getSectorStoneCounts() {
      const counts = { top: 0, bottom: 0, left: 0, right: 0 };
      const minR = this.safeZone ? this.safeZone.minRow : 0;
      const maxR = this.safeZone ? this.safeZone.maxRow : this.boardSize - 1;
      const minC = this.safeZone ? this.safeZone.minCol : 0;
      const maxC = this.safeZone ? this.safeZone.maxCol : this.boardSize - 1;
      const midR = (minR + maxR) / 2;
      const midC = (minC + maxC) / 2;
      const halfH = Math.max(0.5, (maxR - minR) / 2);
      const halfW = Math.max(0.5, (maxC - minC) / 2);

      for (let r = minR; r <= maxR; r++) {
        for (let c = minC; c <= maxC; c++) {
          if (this.board[r][c] === EMPTY) continue;
          const ny = (r - midR) / halfH;
          const nx = (c - midC) / halfW;
          const absY = Math.abs(ny);
          const absX = Math.abs(nx);
          if (absY < 1e-9 && absX < 1e-9) continue;
          if (Math.abs(absY - absX) < 1e-9) {
            counts[ny < 0 ? 'top' : 'bottom'] += 0.5;
            counts[nx < 0 ? 'left' : 'right'] += 0.5;
          } else if (absY > absX) {
            counts[ny < 0 ? 'top' : 'bottom'] += 1;
          } else {
            counts[nx < 0 ? 'left' : 'right'] += 1;
          }
        }
      }
      return counts;
    }

    getShrinkSideWeights() {
      const counts = this.getSectorStoneCounts();
      const eligibleSides = [];
      if (this.safeZone && this.isBalanceActive()) {
        const height = this.safeZone.maxRow - this.safeZone.minRow + 1;
        const width = this.safeZone.maxCol - this.safeZone.minCol + 1;
        if (height > FINAL_ZONE_SIZE) {
          eligibleSides.push('top', 'bottom');
        }
        if (width > FINAL_ZONE_SIZE) {
          eligibleSides.push('left', 'right');
        }
      }

      const weights = {};
      const probabilities = {};
      if (eligibleSides.length === 0) {
        return { counts, eligibleSides, weights, probabilities };
      }

      let eligibleStoneSum = 0;
      for (const s of eligibleSides) {
        eligibleStoneSum += counts[s];
      }

      let totalWeight = 0;
      for (const s of eligibleSides) {
        const share = eligibleStoneSum > 0 ? counts[s] / eligibleStoneSum : 1 / eligibleSides.length;
        const w = SHRINK_BASE_WEIGHT + SHRINK_DENSITY_BOOST * share;
        weights[s] = w;
        totalWeight += w;
      }

      for (const s of eligibleSides) {
        probabilities[s] = totalWeight > 0 ? weights[s] / totalWeight : 1 / eligibleSides.length;
      }

      return { counts, eligibleSides, weights, probabilities };
    }

    _shrinkSafeZone() {
      if (!this.canShrinkSafeZone()) return null;

      const { eligibleSides, probabilities } = this.getShrinkSideWeights();
      if (eligibleSides.length === 0) return null;

      const prevZone = { ...this.safeZone };
      const prevCenter = this.getGearCenter();
      const roll = Math.random();
      let acc = 0;
      let shrunkSide = eligibleSides[eligibleSides.length - 1];
      for (const side of eligibleSides) {
        acc += probabilities[side];
        if (roll < acc) {
          shrunkSide = side;
          break;
        }
      }

      if (shrunkSide === 'top') this.safeZone.minRow += 1;
      else if (shrunkSide === 'bottom') this.safeZone.maxRow -= 1;
      else if (shrunkSide === 'left') this.safeZone.minCol += 1;
      else if (shrunkSide === 'right') this.safeZone.maxCol -= 1;

      let deactivatedCount = 0;
      for (let r = prevZone.minRow; r <= prevZone.maxRow; r++) {
        for (let c = prevZone.minCol; c <= prevZone.maxCol; c++) {
          if (this.board[r][c] !== EMPTY && !this.isInSafeZone(r, c)) {
            deactivatedCount++;
          }
        }
      }

      this.shrinkCount += 1;
      const removedStones = this._removeOldestStones();

      this.boardItems = this.boardItems.filter((item) => this.isInSafeZone(item.r, item.c));
      this.barriers = this.barriers.filter((b) => this.isInSafeZone(b.r, b.c));
      this.walls = (this.walls || []).filter((w) => this.isInSafeZone(w.r, w.c));
      this.sanctuaries = (this.sanctuaries || []).filter((s) => this.isInSafeZone(s.r, s.c));
      this.ownerZones = (this.ownerZones || []).filter((oz) => this.isInSafeZone(oz.r, oz.c));
      this.bombs = (this.bombs || []).filter((b) => this.isInSafeZone(b.r, b.c));
      this.fakeStones = (this.fakeStones || []).filter((f) => this.isInSafeZone(f.r, f.c));
      this.permanentFullImmunity = (this.permanentFullImmunity || []).filter((s) => this.isInSafeZone(s.r, s.c));
      this.mines = (this.mines || []).filter((m) => this.isInSafeZone(m.r, m.c));
      this.lightningRods = (this.lightningRods || []).filter((rod) => this.isInSafeZone(rod.r, rod.c));
      this._syncLightningRodCompat();
      this.thunderClouds = (this.thunderClouds || []).filter((tc) => this.isInSafeZone(tc.r, tc.c));
      this.anchorStones = (this.anchorStones || []).filter((a) => this.isInSafeZone(a.r, a.c));
      this.timeLocks = (this.timeLocks || []).filter((tl) => this.isInSafeZone(tl.r, tl.c));
      this.thornStones = (this.thornStones || []).filter((ts) => this.isInSafeZone(ts.r, ts.c));
      this.embers = (this.embers || []).filter((em) => this.isInSafeZone(em.r, em.c));
      this.mimicBoxes = (this.mimicBoxes || []).filter((mb) => this.isInSafeZone(mb.r, mb.c));
      if (this.guardianZones && this.guardianZones.length > 0) {
        this.guardianZones = this.guardianZones
          .filter((gz) => gz && this.isInSafeZone(gz.r, gz.c))
          .map((gz) => ({
            ...gz,
            minRow: Math.max(this.safeZone.minRow, gz.minRow),
            maxRow: Math.min(this.safeZone.maxRow, gz.maxRow),
            minCol: Math.max(this.safeZone.minCol, gz.minCol),
            maxCol: Math.min(this.safeZone.maxCol, gz.maxCol)
          }))
          .filter((gz) => gz.minRow <= gz.maxRow && gz.minCol <= gz.maxCol);
      }
      if (this.chainedGroups && this.chainedGroups.length > 0) {
        this.chainedGroups = this.chainedGroups
          .map((g) => ({
            ...g,
            cells: (g.cells || []).filter((pt) => this.isInSafeZone(pt.r, pt.c))
          }))
          .filter((g) => g.cells.length >= 2);
      }
      if (this.smokeZones && this.smokeZones.length > 0) {
        this.smokeZones = this.smokeZones
          .map((z) => ({
            ...z,
            minRow: Math.max(this.safeZone.minRow, z.minRow),
            maxRow: Math.min(this.safeZone.maxRow, z.maxRow),
            minCol: Math.max(this.safeZone.minCol, z.minCol),
            maxCol: Math.min(this.safeZone.maxCol, z.maxCol)
          }))
          .filter((z) => z.minRow <= z.maxRow && z.minCol <= z.maxCol && z.turnsLeft > 0);
      }
      this.tempStones = this.tempStones.filter((t) => this.isInSafeZone(t.r, t.c));
      this.burnedCells = this.burnedCells.filter((b) => this.isInSafeZone(b.r, b.c));
      this.mutantStones = this.mutantStones.filter((m) => this.isInSafeZone(m.r, m.c));
      if (this.stoneImmunities && this.stoneImmunities.length > 0) {
        this.stoneImmunities = this.stoneImmunities.filter((s) => this.isInSafeZone(s.r, s.c));
      }
      if (this.forcedTargets && this.forcedTargets.length > 0) {
        this.forcedTargets = this.forcedTargets.filter((ft) => this.isInSafeZone(ft.r, ft.c));
      }
      if (this.mapState) {
        this.mapState.sootMarks = (this.mapState.sootMarks || []).filter((s) => this.isInSafeZone(s.r, s.c));
        this.mapState.lavaTiles = (this.mapState.lavaTiles || []).filter((l) => this.isInSafeZone(l.r, l.c));
        this.mapState.fogHiddenStones = (this.mapState.fogHiddenStones || []).filter((f) => this.isInSafeZone(f.r, f.c));
        this.mapState.fogGhostStones = (this.mapState.fogGhostStones || []).filter((g) => this.isInSafeZone(g.r, g.c));
      }
      this._syncLegacyForcedTarget();

      const canReusePrevCenter = Boolean(
        prevCenter &&
        prevCenter.r - 1 >= this.safeZone.minRow &&
        prevCenter.r + 1 <= this.safeZone.maxRow &&
        prevCenter.c - 1 >= this.safeZone.minCol &&
        prevCenter.c + 1 <= this.safeZone.maxCol
      );
      const gearRotation = this._rotateCenterGear(canReusePrevCenter ? prevCenter : null);

      const event = {
        shrinkCount: this.shrinkCount,
        shrunkSide,
        safeZone: { ...this.safeZone },
        deactivatedCount,
        removedStones,
        jokerSpawned: null,
        gearRotation
      };
      this.lastShrinkEvent = event;
      return event;
    }

    _rotateCenterGear(overrideCenter = null) {
      const center = overrideCenter || this.getGearCenter();
      if (!center) return null;
      const { r: cr, c: cc } = center;

      const inGear = (r, c) => Math.abs(r - cr) <= 1 && Math.abs(c - cc) <= 1;
      const rotateCoord = (r, c) => {
        const dr = r - cr;
        const dc = c - cc;
        return { r: cr + dc, c: cc - dr };
      };

      const beforeCells = [];
      const rotatedBoard = [];
      const rotatedTurn = [];
      let movedCount = 0;

      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const sr = cr + dr;
          const sc = cc + dc;
          const stone = this.board[sr][sc];
          const tp = this.turnPlaced[sr][sc];
          const temp = this.getTempStoneAt(sr, sc);
          const mutant = this.getMutantStoneAt(sr, sc);

          beforeCells.push({
            r: sr,
            c: sc,
            stone,
            turnPlaced: tp,
            isTemp: Boolean(temp),
            tempTurnsLeft: temp ? temp.turnsLeft : 0,
            isMutant: Boolean(mutant)
          });

          if (stone !== EMPTY) movedCount++;
          const dest = rotateCoord(sr, sc);
          rotatedBoard.push({ r: dest.r, c: dest.c, stone });
          rotatedTurn.push({ r: dest.r, c: dest.c, tp });
        }
      }

      for (let i = 0; i < rotatedBoard.length; i++) {
        const cell = rotatedBoard[i];
        this.board[cell.r][cell.c] = cell.stone;
        this.turnPlaced[cell.r][cell.c] = rotatedTurn[i].tp;
      }

      const syncCoords = (arr) => {
        for (let i = 0; i < arr.length; i++) {
          if (inGear(arr[i].r, arr[i].c)) {
            const dest = rotateCoord(arr[i].r, arr[i].c);
            arr[i].r = dest.r;
            arr[i].c = dest.c;
          }
        }
      };

      syncCoords(this.initialStones);
      syncCoords(this.boardItems);
      syncCoords(this.barriers);
      syncCoords(this.walls || []);
      syncCoords(this.sanctuaries || []);
      syncCoords(this.ownerZones || []);
      syncCoords(this.bombs || []);
      syncCoords(this.fakeStones || []);
      syncCoords(this.permanentFullImmunity || []);
      syncCoords(this.crownStones || []);
      this._syncCrownStoneCompat();
      syncCoords(this.mines || []);
      syncCoords(this.lightningRods || []);
      syncCoords(this.thunderClouds || []);
      syncCoords(this.anchorStones || []);
      syncCoords(this.timeLocks || []);
      syncCoords(this.thornStones || []);
      syncCoords(this.embers || []);
      syncCoords(this.mimicBoxes || []);
      if (this.guardianZones && this.guardianZones.length > 0) {
        for (let i = 0; i < this.guardianZones.length; i++) {
          const gz = this.guardianZones[i];
          if (gz && inGear(gz.r, gz.c)) {
            const dest = rotateCoord(gz.r, gz.c);
            gz.r = dest.r;
            gz.c = dest.c;
            const area = this._computeGuardianArea(gz.r, gz.c);
            gz.minRow = area.minRow;
            gz.maxRow = area.maxRow;
            gz.minCol = area.minCol;
            gz.maxCol = area.maxCol;
          }
        }
      }
      if (this.chainedGroups && this.chainedGroups.length > 0) {
        for (let i = 0; i < this.chainedGroups.length; i++) {
          syncCoords(this.chainedGroups[i].cells || []);
        }
      }
      this._syncLightningRodCompat();
      syncCoords(this.tempStones);
      syncCoords(this.burnedCells);
      syncCoords(this.mutantStones);
      if (this.mapState) {
        syncCoords(this.mapState.sootMarks || []);
        syncCoords(this.mapState.lavaTiles || []);
        syncCoords(this.mapState.fogHiddenStones || []);
        syncCoords(this.mapState.fogGhostStones || []);
      }
      if (this.stoneImmunities && this.stoneImmunities.length > 0) {
        syncCoords(this.stoneImmunities);
      }
      if (this.forcedTargets && this.forcedTargets.length > 0) {
        syncCoords(this.forcedTargets);
      }
      this._syncLegacyForcedTarget();

      return {
        center: { r: cr, c: cc },
        beforeCells,
        movedCount
      };
    }

    _spawnMutantStone() {
      if (!this.isBalanceActive() || this.gameOver) return null;
      const players = this.getPlayers();
      const initialColor = players[Math.floor(Math.random() * players.length)];
      const safeAll = [];
      const safeInit = [];

      for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
        for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
          if (this.board[r][c] !== EMPTY) continue;
          if (this.isBarrier(r, c) || this.isForcedTarget(r, c) || this.isBurned(r, c) || this.getBoardItemAt(r, c)) {
            continue;
          }

          let winsInitial = false;
          let winsAny = false;
          for (let i = 0; i < players.length; i++) {
            const p = players[i];
            this.board[r][c] = p;
            const won = this._wouldCauseInstantWin(r, c, p);
            this.board[r][c] = EMPTY;
            if (won) {
              winsAny = true;
              if (p === initialColor) winsInitial = true;
            }
          }

          if (!winsAny) {
            safeAll.push({ r, c });
          } else if (!winsInitial) {
            safeInit.push({ r, c });
          }
        }
      }

      const pool = safeAll.length > 0 ? safeAll : safeInit;
      if (pool.length === 0) return null;

      const pick = pool[Math.floor(Math.random() * pool.length)];
      this.board[pick.r][pick.c] = initialColor;
      this.turnPlaced[pick.r][pick.c] = 0;
      const mutant = {
        id: this.nextMutantId++,
        r: pick.r,
        c: pick.c,
        color: initialColor,
        spawnedAtMove: this.moveCount
      };
      this.mutantStones.push(mutant);
      return { ...mutant };
    }

    _advanceMutantStones() {
      if (!this.isBalanceActive() || this.mutantStones.length === 0) return [];
      const shifts = [];
      const kept = [];
      for (let i = 0; i < this.mutantStones.length; i++) {
        const m = this.mutantStones[i];
        if (!this.isInSafeZone(m.r, m.c) || this.board[m.r][m.c] !== m.color) {
          continue;
        }
        const from = m.color;
        const to = this.getNextPlayer(from);
        m.color = to;
        this.board[m.r][m.c] = to;
        kept.push(m);
        shifts.push({ id: m.id, r: m.r, c: m.c, from, to });
      }
      this.mutantStones = kept;
      return shifts;
    }

    _tickTempStones() {
      if (!this.isBalanceActive() || this.tempStones.length === 0) return [];
      const expired = [];
      const kept = [];
      for (let i = 0; i < this.tempStones.length; i++) {
        const ts = this.tempStones[i];
        if (!this.isInSafeZone(ts.r, ts.c) || this.board[ts.r][ts.c] !== ts.owner) {
          if (this.stoneImmunities && this.stoneImmunities.length > 0) {
            this.stoneImmunities = this.stoneImmunities.filter(
              (imm) => !(imm.kind === 'shield' && imm.r === ts.r && imm.c === ts.c)
            );
          }
          continue;
        }
        if (ts.createdTurn < this.moveCount) {
          ts.turnsLeft -= 1;
        }
        if (ts.turnsLeft <= 0) {
          if (this.stoneImmunities && this.stoneImmunities.length > 0) {
            this.stoneImmunities = this.stoneImmunities.filter(
              (imm) => !(imm.kind === 'shield' && imm.r === ts.r && imm.c === ts.c)
            );
          }
          if (!ts.isShield) {
            this.board[ts.r][ts.c] = EMPTY;
            this.turnPlaced[ts.r][ts.c] = 0;
            this.burnedCells.push({
              r: ts.r,
              c: ts.c,
              turnsLeft: SHIELD_CRACK_TURNS,
              createdTurn: this.moveCount,
              kind: 'crack'
            });
          }
          expired.push({
            id: ts.id,
            r: ts.r,
            c: ts.c,
            owner: ts.owner,
            isShield: Boolean(ts.isShield),
            keptAsNormal: Boolean(ts.isShield)
          });
        } else {
          kept.push(ts);
        }
      }
      this.tempStones = kept;
      return expired;
    }

    _tickAnchorStones() {
      if (!this.isBalanceActive() || !this.anchorStones || this.anchorStones.length === 0) return;
      const kept = [];
      for (let i = 0; i < this.anchorStones.length; i++) {
        const a = this.anchorStones[i];
        if (!a || !this.isInSafeZone(a.r, a.c) || this.board[a.r][a.c] !== a.owner) {
          continue;
        }
        if ((a.createdTurn || 0) < this.moveCount) {
          a.turnsLeft -= 1;
        }
        if (a.turnsLeft > 0) {
          kept.push(a);
        }
      }
      this.anchorStones = kept;
    }

    _tickTimeLocks() {
      if (!this.isBalanceActive() || !this.timeLocks || this.timeLocks.length === 0) return;
      const kept = [];
      for (let i = 0; i < this.timeLocks.length; i++) {
        const tl = this.timeLocks[i];
        if (!tl || !this.isInSafeZone(tl.r, tl.c) || this.board[tl.r][tl.c] !== tl.owner) {
          continue;
        }
        if ((tl.createdTurn || 0) < this.moveCount && tl.timeLockTurns > 0) {
          tl.timeLockTurns = Math.max(0, tl.timeLockTurns - 1);
        }
        if (tl.permanentOldestExempt || tl.timeLockTurns > 0 || tl.destroyShieldCount > 0) {
          kept.push(tl);
        }
      }
      this.timeLocks = kept;
    }

    _tickGuardianZones() {
      if (!this.isBalanceActive() || !this.guardianZones || this.guardianZones.length === 0) return;
      const kept = [];
      for (let i = 0; i < this.guardianZones.length; i++) {
        const gz = this.guardianZones[i];
        if (!gz || !this.isInSafeZone(gz.r, gz.c) || this.board[gz.r][gz.c] !== gz.owner) {
          continue;
        }
        if ((gz.createdTurn || 0) < this.moveCount) {
          gz.turnsLeft -= 1;
        }
        if (gz.turnsLeft > 0) {
          kept.push(gz);
        }
      }
      this.guardianZones = kept;
    }

    _tickThornStones() {
      if (!this.isBalanceActive() || !this.thornStones || this.thornStones.length === 0) return;
      const kept = [];
      for (let i = 0; i < this.thornStones.length; i++) {
        const ts = this.thornStones[i];
        if (!ts || !this.isInSafeZone(ts.r, ts.c) || this.board[ts.r][ts.c] !== ts.owner || ts.counterCharges <= 0) {
          continue;
        }
        if ((ts.createdTurn || 0) < this.moveCount) {
          ts.turnsLeft -= 1;
        }
        if (ts.turnsLeft > 0) {
          kept.push(ts);
        }
      }
      this.thornStones = kept;
    }

    _tickChainedGroups() {
      if (!this.isBalanceActive() || !this.chainedGroups || this.chainedGroups.length === 0) return;
      const kept = [];
      for (let i = 0; i < this.chainedGroups.length; i++) {
        const g = this.chainedGroups[i];
        if (!g || !Array.isArray(g.cells)) continue;
        const alive = g.cells.filter(
          (pt) =>
            this.isInSafeZone(pt.r, pt.c) &&
            (this.board[pt.r][pt.c] === BLACK || this.board[pt.r][pt.c] === WHITE || this.board[pt.r][pt.c] === BLUE)
        );
        if (alive.length < 2) continue;
        g.cells = alive;
        if ((g.createdTurn || 0) < this.moveCount) {
          g.turnsLeft -= 1;
        }
        if (g.turnsLeft > 0) {
          kept.push(g);
        }
      }
      this.chainedGroups = kept;
    }

    _tickMimicBoxes() {
      if (!this.isBalanceActive() || !this.mimicBoxes || this.mimicBoxes.length === 0) return;
      const kept = [];
      for (let i = 0; i < this.mimicBoxes.length; i++) {
        const mb = this.mimicBoxes[i];
        if (!mb || !this.isInSafeZone(mb.r, mb.c) || this.board[mb.r][mb.c] !== EMPTY) {
          continue;
        }
        if ((mb.createdTurn || 0) < this.moveCount) {
          mb.turnsLeft -= 1;
        }
        if (mb.turnsLeft > 0) {
          kept.push(mb);
        }
      }
      this.mimicBoxes = kept;
    }

    _pruneDestroyedHistory() {
      if (!this.destroyedStoneHistory || this.destroyedStoneHistory.length === 0) return;
      this.destroyedStoneHistory = this.destroyedStoneHistory.filter(
        (h) => h && (this.moveCount - h.turnDestroyed) <= AFTERIMAGE_HISTORY_TURNS + 3
      );
    }

    _findRandomMimicDropCells(player, count = 1, excludeKeys = null, respectSanctuary = true) {
      const zone = this.safeZone;
      const pool = [];
      for (let r = zone.minRow; r <= zone.maxRow; r++) {
        for (let c = zone.minCol; c <= zone.maxCol; c++) {
          const k = r * this.boardSize + c;
          if (excludeKeys && excludeKeys.has(k)) continue;
          if (
            this.board[r][c] !== EMPTY ||
            this.isFogGhostAt(r, c) ||
            this.isBarrier(r, c) ||
            this.isBurned(r, c) ||
            this.isForcedTarget(r, c) ||
            this.getBoardItemAt(r, c) ||
            this.getMimicBoxAt(r, c) ||
            (respectSanctuary && this.getSanctuaryAt(r, c)) ||
            this.isBlockedByOwnerZone(r, c, player)
          ) {
            continue;
          }
          pool.push({ r, c });
        }
      }
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = pool[i];
        pool[i] = pool[j];
        pool[j] = tmp;
      }
      return pool.slice(0, Math.max(0, count));
    }

    _tickEmbers() {
      if (!this.isBalanceActive() || !this.embers || this.embers.length === 0) return [];
      const strikes = [];
      const kept = [];
      const dirs8 = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];

      for (let i = 0; i < this.embers.length; i++) {
        const em = this.embers[i];
        if (!em || !this.isInSafeZone(em.r, em.c)) continue;

        const adjStones = [];
        for (let d = 0; d < dirs8.length; d++) {
          const nr = em.r + dirs8[d][0];
          const nc = em.c + dirs8[d][1];
          if (!this.isInSafeZone(nr, nc)) continue;
          const v = this.board[nr][nc];
          if (
            (v === BLACK || v === WHITE || v === BLUE) &&
            !this.isFakeStone(nr, nc) &&
            !this.isStoneImmuneTo(nr, nc, 'destroy')
          ) {
            adjStones.push({ r: nr, c: nc, stone: v });
          }
        }

        let destroyedTarget = null;
        if (adjStones.length > 0) {
          const pick = adjStones[Math.floor(Math.random() * adjStones.length)];
          const intercepted = this._interceptAttackTargets(em.owner, [pick], {
            mode: 'destroy',
            effectType: 'destroy',
            isItemAttack: true
          });
          if (intercepted.surviving.length > 0) {
            const dt = intercepted.surviving[0];
            this._recordDestroyedStone(dt.r, dt.c, dt.stone, em.owner, true);
            this.board[dt.r][dt.c] = EMPTY;
            this.turnPlaced[dt.r][dt.c] = 0;
            this._clearCellStoneMetadata(dt.r, dt.c);
            destroyedTarget = { r: dt.r, c: dt.c, stone: dt.stone };
            this._triggerChainCurseForAffected([destroyedTarget], 'destroy', em.owner);
          }
        }

        em.turnsLeft -= 1;
        const remaining = Math.max(0, em.turnsLeft);
        if (destroyedTarget) {
          strikes.push({
            id: em.id,
            emberPos: { r: em.r, c: em.c },
            owner: em.owner,
            destroyedTarget,
            overclocked: Boolean(em.overclocked),
            turnsLeft: remaining
          });
          this._addLog(
            'item',
            `🔥 [불씨 연쇄 소각] ${formatCoord(em.r, em.c)} 불씨가 인접 ${this.formatPlayerTag(destroyedTarget.stone)} ${formatCoord(destroyedTarget.r, destroyedTarget.c)} 돌 1개 소각! (남은 ${remaining}턴)`,
            { player: em.owner }
          );
        }

        if (em.turnsLeft > 0) {
          kept.push(em);
        }
      }

      this.embers = kept;
      return strikes;
    }

    _tickCalamityEffects() {
      if (!this.isBalanceActive() || !this.calamityEffects || this.calamityEffects.length === 0) return [];
      const strikes = [];
      const kept = [];
      const sz = this.safeZone;

      for (let i = 0; i < this.calamityEffects.length; i++) {
        const ce = this.calamityEffects[i];
        if (!ce || ce.turnsLeft <= 0) continue;

        const oppStones = [];
        for (let r = sz.minRow; r <= sz.maxRow; r++) {
          for (let c = sz.minCol; c <= sz.maxCol; c++) {
            const v = this.board[r][c];
            if ((v === BLACK || v === WHITE || v === BLUE) && v !== ce.owner && !this.isFakeStone(r, c)) {
              oppStones.push({ r, c, stone: v });
            }
          }
        }

        ce.turnsLeft -= 1;
        const remaining = Math.max(0, ce.turnsLeft);
        if (oppStones.length > 0) {
          const dt = oppStones[Math.floor(Math.random() * oppStones.length)];
          this._recordDestroyedStone(dt.r, dt.c, dt.stone, ce.owner, true);
          this.board[dt.r][dt.c] = EMPTY;
          this.turnPlaced[dt.r][dt.c] = 0;
          this._clearCellStoneMetadata(dt.r, dt.c);
          this._triggerChainCurseForAffected([{ r: dt.r, c: dt.c, stone: dt.stone }], 'destroy', ce.owner);
          strikes.push({
            id: ce.id,
            owner: ce.owner,
            r: dt.r,
            c: dt.c,
            stone: dt.stone,
            turnsLeft: remaining
          });
          this._addLog(
            'item',
            `☄️ [재앙의 심판] 모든 면역·방어 무시 직격! ${this.formatPlayerTag(dt.stone)} ${formatCoord(dt.r, dt.c)} 돌 파괴 (남은 ${remaining}턴)`,
            { player: ce.owner }
          );
        } else {
          this._addLog(
            'item',
            `☄️ [재앙의 심판] 파괴할 상대 실제 돌이 없어 소멸했습니다 (남은 ${remaining}턴)`,
            { player: ce.owner }
          );
        }

        if (ce.turnsLeft > 0) {
          kept.push(ce);
        }
      }

      this.calamityEffects = kept;
      return strikes;
    }

    _executeThunderChainStrike(r, c, owner, maxTargets = 3) {
      if (this.mapState && Array.isArray(this.mapState.sootMarks)) {
        this.mapState.sootMarks.push({ r, c, turnsLeft: 1, createdTurn: this.moveCount });
      }
      const canShock = (rr, cc) => {
        if (!this.isInSafeZone(rr, cc)) return false;
        const v = this.board[rr][cc];
        return (
          (v === BLACK || v === WHITE || v === BLUE) &&
          v !== owner &&
          !this.isStoneImmuneTo(rr, cc, 'lightning') &&
          !this.isStoneImmuneTo(rr, cc, 'destroy')
        );
      };

      const visited = new Set();
      const queue = [];
      const destroyedList = [];
      const chainArcs = [];
      const key = (rr, cc) => rr * this.boardSize + cc;

      const rootProtected =
        this.board[r][c] !== EMPTY &&
        !canShock(r, c);

      if (canShock(r, c)) {
        visited.add(key(r, c));
        queue.push({ r, c });
        destroyedList.push({ r, c, stone: this.board[r][c] });
      } else {
        const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
        for (let i = 0; i < dirs.length && destroyedList.length < maxTargets; i++) {
          const nr = r + dirs[i][0];
          const nc = c + dirs[i][1];
          if (canShock(nr, nc) && !visited.has(key(nr, nc))) {
            visited.add(key(nr, nc));
            queue.push({ r: nr, c: nc });
            destroyedList.push({ r: nr, c: nc, stone: this.board[nr][nc] });
            chainArcs.push({ from: { r, c }, to: { r: nr, c: nc } });
          }
        }
      }

      const dirs4 = [[-1, 0], [1, 0], [0, -1], [0, 1]];
      let qIdx = 0;
      while (qIdx < queue.length && destroyedList.length < maxTargets) {
        const cur = queue[qIdx++];
        for (let i = 0; i < dirs4.length && destroyedList.length < maxTargets; i++) {
          const nr = cur.r + dirs4[i][0];
          const nc = cur.c + dirs4[i][1];
          const k = key(nr, nc);
          if (!visited.has(k) && canShock(nr, nc)) {
            visited.add(k);
            queue.push({ r: nr, c: nc });
            destroyedList.push({ r: nr, c: nc, stone: this.board[nr][nc] });
            chainArcs.push({ from: { r: cur.r, c: cur.c }, to: { r: nr, c: nc } });
          }
        }
      }

      const intercepted = this._interceptAttackTargets(owner, destroyedList, {
        mode: 'destroy',
        effectType: 'lightning',
        isItemAttack: true
      });
      const finalDestroyed = intercepted.surviving;

      for (let i = 0; i < finalDestroyed.length; i++) {
        const dt = finalDestroyed[i];
        this._recordDestroyedStone(dt.r, dt.c, dt.stone, owner, true);
        this.board[dt.r][dt.c] = EMPTY;
        this.turnPlaced[dt.r][dt.c] = 0;
        this._clearCellStoneMetadata(dt.r, dt.c);
        if (this.mapState && Array.isArray(this.mapState.sootMarks) && !(dt.r === r && dt.c === c)) {
          this.mapState.sootMarks.push({ r: dt.r, c: dt.c, turnsLeft: 1, createdTurn: this.moveCount });
        }
      }
      if (finalDestroyed.length > 0) {
        this._triggerChainCurseForAffected(finalDestroyed, 'destroy', owner);
      }

      return {
        destroyedList: finalDestroyed,
        chainArcs,
        destroyedStone: finalDestroyed.length > 0 ? finalDestroyed[0].stone : null,
        protectedStone: (rootProtected || intercepted.blocked.length > 0) && finalDestroyed.length === 0
      };
    }

    _triggerThunderCloudsForPlayer(targetPlayer) {
      if (!this.isBalanceActive() || !this.thunderClouds || this.thunderClouds.length === 0) return [];
      const strikes = [];
      const remaining = [];
      for (let i = 0; i < this.thunderClouds.length; i++) {
        const tc = this.thunderClouds[i];
        if (tc.owner !== targetPlayer) {
          remaining.push(tc);
          continue;
        }
        if (!this.isInSafeZone(tc.r, tc.c)) {
          continue;
        }
        const res = this._executeThunderChainStrike(tc.r, tc.c, tc.owner, 3);
        strikes.push({
          r: tc.r,
          c: tc.c,
          owner: tc.owner,
          destroyedStone: res.destroyedStone,
          destroyedList: res.destroyedList,
          chainArcs: res.chainArcs,
          protectedStone: res.protectedStone
        });
        this._addLog(
          'item',
          res.destroyedList.length > 0
            ? `🌩️ [먹구름 연쇄 낙뢰] ${this.formatPlayerTag(tc.owner)}의 먹구름이 ${formatCoord(tc.r, tc.c)} 낙뢰! 상대 돌 ${res.destroyedList.length}개 연쇄 감전 파괴`
            : (res.protectedStone
                ? `🌩️ [먹구름 낙뢰] ${formatCoord(tc.r, tc.c)} 낙뢰! (면역/고정 돌 보호)`
                : `🌩️ [먹구름 낙뢰] ${formatCoord(tc.r, tc.c)} 빈칸에 낙뢰`),
          { player: tc.owner }
        );
      }
      this.thunderClouds = remaining;
      return strikes;
    }

    _tickStoneImmunities() {
      if (!this.isBalanceActive() || !this.stoneImmunities || this.stoneImmunities.length === 0) return;
      const kept = [];
      for (let i = 0; i < this.stoneImmunities.length; i++) {
        const imm = this.stoneImmunities[i];
        if (!this.isInSafeZone(imm.r, imm.c) || this.board[imm.r][imm.c] === EMPTY) {
          continue;
        }
        if (imm.turnsLeft === null || imm.turnsLeft === undefined) {
          kept.push(imm);
          continue;
        }
        if ((imm.createdTurn || 0) < this.moveCount) {
          imm.turnsLeft -= 1;
        }
        if (imm.turnsLeft > 0) {
          kept.push(imm);
        }
      }
      this.stoneImmunities = kept;
    }

    _tickBurnedCells() {
      if (!this.isBalanceActive() || this.burnedCells.length === 0) return;
      const kept = [];
      for (let i = 0; i < this.burnedCells.length; i++) {
        const bc = this.burnedCells[i];
        if (!this.isInSafeZone(bc.r, bc.c)) continue;
        if (bc.createdTurn < this.moveCount) {
          bc.turnsLeft -= 1;
        }
        if (bc.turnsLeft > 0) {
          kept.push(bc);
        }
      }
      this.burnedCells = kept;
    }

    _tickBarriers() {
      if (!this.isBalanceActive() || this.barriers.length === 0) return;
      const kept = [];
      for (let i = 0; i < this.barriers.length; i++) {
        const b = this.barriers[i];
        if (!this.isInSafeZone(b.r, b.c)) continue;
        if ((b.createdTurn || 0) < this.moveCount) {
          b.turnsLeft = (typeof b.turnsLeft === 'number' ? b.turnsLeft : BARRIER_TURNS) - 1;
        }
        if (b.turnsLeft > 0) {
          kept.push(b);
        }
      }
      this.barriers = kept;
    }

    _tickWalls() {
      if (!this.isBalanceActive() || !this.walls || this.walls.length === 0) return [];
      const expired = [];
      const kept = [];
      for (let i = 0; i < this.walls.length; i++) {
        const w = this.walls[i];
        if (!this.isInSafeZone(w.r, w.c) || this.board[w.r][w.c] !== WALL) {
          continue;
        }
        if ((w.createdTurn || 0) < this.moveCount) {
          w.turnsLeft -= 1;
        }
        if (w.turnsLeft <= 0) {
          this.board[w.r][w.c] = EMPTY;
          this.turnPlaced[w.r][w.c] = 0;
          expired.push({ id: w.id, r: w.r, c: w.c });
        } else {
          kept.push(w);
        }
      }
      this.walls = kept;
      return expired;
    }

    _tickSanctuaries() {
      if (!this.isBalanceActive() || !this.sanctuaries || this.sanctuaries.length === 0) return;
      const kept = [];
      for (let i = 0; i < this.sanctuaries.length; i++) {
        const s = this.sanctuaries[i];
        if (!this.isInSafeZone(s.r, s.c)) continue;
        if ((s.createdTurn || 0) < this.moveCount) {
          s.turnsLeft -= 1;
        }
        if (s.turnsLeft > 0) {
          kept.push(s);
        }
      }
      this.sanctuaries = kept;
    }

    _tickOwnerZones() {
      if (!this.isBalanceActive() || !this.ownerZones || this.ownerZones.length === 0) return;
      const kept = [];
      for (let i = 0; i < this.ownerZones.length; i++) {
        const oz = this.ownerZones[i];
        if (!this.isInSafeZone(oz.r, oz.c) || this.board[oz.r][oz.c] !== EMPTY) continue;
        if ((oz.createdTurn || 0) < this.moveCount) {
          oz.turnsLeft -= 1;
        }
        if (oz.turnsLeft > 0) {
          kept.push(oz);
        }
      }
      this.ownerZones = kept;
    }

    _tickFakeStones() {
      if (!this.isBalanceActive() || !this.fakeStones || this.fakeStones.length === 0) return [];
      const expired = [];
      const kept = [];
      for (let i = 0; i < this.fakeStones.length; i++) {
        const f = this.fakeStones[i];
        if (!this.isInSafeZone(f.r, f.c) || this.board[f.r][f.c] !== f.owner) {
          continue;
        }
        if ((f.createdTurn || 0) < this.moveCount) {
          f.turnsLeft -= 1;
        }
        if (f.turnsLeft <= 0) {
          this.board[f.r][f.c] = EMPTY;
          this.turnPlaced[f.r][f.c] = 0;
          this._clearCellStoneMetadata(f.r, f.c);
          expired.push({ id: f.id, r: f.r, c: f.c, owner: f.owner });
        } else {
          kept.push(f);
        }
      }
      this.fakeStones = kept;
      return expired;
    }

    _tickMines() {
      if (!this.isBalanceActive() || !this.mines || this.mines.length === 0) return;
      const kept = [];
      for (let i = 0; i < this.mines.length; i++) {
        const m = this.mines[i];
        if (!this.isInSafeZone(m.r, m.c) || this.board[m.r][m.c] !== EMPTY) continue;
        if ((m.createdTurn || 0) < this.moveCount) {
          m.turnsLeft -= 1;
        }
        if (m.turnsLeft > 0) {
          kept.push(m);
        }
      }
      this.mines = kept;
    }

    _tickBombs() {
      if (!this.isBalanceActive() || !this.bombs || this.bombs.length === 0) return [];
      const explosions = [];
      const kept = [];
      const exploding = [];
      for (let i = 0; i < this.bombs.length; i++) {
        const b = this.bombs[i];
        if (!this.isInSafeZone(b.r, b.c) || this.board[b.r][b.c] === EMPTY || this.board[b.r][b.c] === WALL || this.board[b.r][b.c] === JOKER) {
          continue;
        }
        if ((b.createdTurn || 0) < this.moveCount) {
          b.turnsLeft -= 1;
        }
        if (b.turnsLeft <= 0) {
          exploding.push(b);
        } else {
          kept.push(b);
        }
      }
      this.bombs = kept;

      for (let i = 0; i < exploding.length; i++) {
        const b = exploding[i];
        const areaSize = b.areaSize || 3;
        const cells = this.getAreaCells(b.r, b.c, areaSize);
        const selfTargets = [];
        const otherTargets = [];
        for (let j = 0; j < cells.length; j++) {
          const pt = cells[j];
          const v = this.board[pt.r][pt.c];
          if (v === EMPTY) continue;
          const isSelf = pt.r === b.r && pt.c === b.c;
          if (isSelf) {
            selfTargets.push({ r: pt.r, c: pt.c, stone: v, isSelf: true });
            continue;
          }
          if (this.isStoneImmuneTo(pt.r, pt.c, 'bomb')) continue;
          otherTargets.push({ r: pt.r, c: pt.c, stone: v, isSelf: false });
        }
        const intercepted = this._interceptAttackTargets(b.owner, otherTargets, {
          mode: 'destroy',
          effectType: 'bomb',
          isItemAttack: true
        });
        const finalTargets = selfTargets.concat(intercepted.surviving);
        const destroyed = [];
        for (let j = 0; j < finalTargets.length; j++) {
          const dt = finalTargets[j];
          if (this.board[dt.r][dt.c] === EMPTY) continue;
          this._recordDestroyedStone(dt.r, dt.c, dt.stone, b.owner, true);
          destroyed.push({ r: dt.r, c: dt.c, stone: dt.stone, isSelf: Boolean(dt.isSelf) });
          this.board[dt.r][dt.c] = EMPTY;
          this.turnPlaced[dt.r][dt.c] = 0;
          this._clearCellStoneMetadata(dt.r, dt.c);
        }
        if (destroyed.length > 0) {
          this._triggerChainCurseForAffected(destroyed, 'destroy', b.owner);
        }
        explosions.push({
          id: b.id,
          center: { r: b.r, c: b.c },
          owner: b.owner,
          areaSize,
          cells,
          destroyed,
          overclocked: Boolean(b.overclocked)
        });
        this._addLog(
          'item',
          `${b.overclocked ? '⚡[강화] ' : ''}💣 [폭탄 자폭] ${formatCoord(b.r, b.c)} ${areaSize}×${areaSize} 영역 폭발 (돌 ${destroyed.length}개 파괴)`,
          { player: b.owner }
        );
      }

      return explosions;
    }

    _tickTurnTimeBonus(player) {
      if (
        this.lastStandTimePenaltyRounds &&
        this.lastStandTimePenaltyRounds[player] > 0 &&
        this._lastStandPenaltyStartTurn &&
        this.moveCount > (this._lastStandPenaltyStartTurn[player] || 0)
      ) {
        this.lastStandTimePenaltyRounds[player] = Math.max(0, this.lastStandTimePenaltyRounds[player] - 1);
        if (this.lastStandTimePenaltyRounds[player] === 0) {
          this._lastStandPenaltyStartTurn[player] = -1;
        }
      }
      if (this.lastStandImmunityTurns) {
        const players = [BLACK, WHITE, BLUE];
        for (let i = 0; i < players.length; i++) {
          const p = players[i];
          if (this.lastStandImmunityTurns[p] > 0) {
            this.lastStandImmunityTurns[p] -= 1;
          }
        }
      }
      if (this.traitNextTurnBonusSec && this.traitNextTurnBonusSec[player]) {
        const tb = this.traitNextTurnBonusSec[player];
        if ((tb.createdTurn || 0) < this.moveCount) {
          this.traitNextTurnBonusSec[player] = null;
        }
      }
      if (this.turnTimePenalties && this.turnTimePenalties[player]) {
        const pen = this.turnTimePenalties[player];
        if ((pen.createdTurn || 0) < this.moveCount) {
          this.turnTimePenalties[player] = null;
        }
      }
      if (!this.turnTimeBonuses || !this.turnTimeBonuses[player]) return;
      const bonus = this.turnTimeBonuses[player];
      if (bonus.roundsLeft > 0) {
        bonus.roundsLeft -= 1;
      }
      if (bonus.roundsLeft <= 0) {
        this.turnTimeBonuses[player] = null;
      }
    }

    _tickOverclockSlots() {
      if (!this.isBalanceActive() || !this.overclockItems) return [];
      const mutations = [];
      const players = [BLACK, WHITE, BLUE];
      for (let i = 0; i < players.length; i++) {
        const p = players[i];
        const oc = this.overclockItems[p];
        if (!oc || !oc.type || oc.mutated) continue;
        if (this.hasTrait(p, 'overload_guard')) continue;
        const inserted = typeof oc.insertedTurn === 'number' ? oc.insertedTurn : (oc.acquiredTurn || 0);
        const age = this.moveCount - inserted;
        if (age >= OVERCLOCK_OVERLOAD_TURNS) {
          const oldMeta = ITEM_META[oc.type];
          const newType = rollOverclockMutationType(oc.type, this.isMapActive() ? this.mapId : 'none');
          const newMeta = ITEM_META[newType];
          this.overclockItems[p] = {
            type: newType,
            acquiredTurn: this.moveCount,
            insertedTurn: this.moveCount,
            mutated: true
          };
          mutations.push({ player: p, fromType: oc.type, toType: newType });
          if (oldMeta && newMeta) {
            this._addLog(
              'item',
              `💥 [과부하 폭주] ${this.formatPlayerTag(p)}의 [${oldMeta.name}] → [${newMeta.name} ${newMeta.icon}] 변이! (기본 상태)`,
              { player: p }
            );
          }
        }
      }
      return mutations;
    }

    _createMapForecast() {
      if (!this.isMapActive()) return null;
      const sz = this.safeZone;
      const triggerTurn = this.moveCount + ((MAP_TRIGGER_MOD - (this.moveCount % MAP_EFFECT_CYCLE) + MAP_EFFECT_CYCLE) % MAP_EFFECT_CYCLE || MAP_EFFECT_CYCLE);

      if (this.mapId === 'lightning_plain') {
        const pool = [];
        for (let r = sz.minRow; r <= sz.maxRow; r++) {
          for (let c = sz.minCol; c <= sz.maxCol; c++) {
            pool.push({ r, c });
          }
        }
        const cells = [];
        while (cells.length < 5 && pool.length > 0) {
          const idx = Math.floor(Math.random() * pool.length);
          cells.push(pool.splice(idx, 1)[0]);
        }
        return {
          type: 'lightning_plain',
          cells,
          createdTurn: this.moveCount,
          triggerTurn
        };
      }

      if (this.mapId === 'gale_canyon') {
        const options = [];
        const fallbackOptions = [];
        const maxStartR = Math.max(sz.minRow, sz.maxRow - 2);
        const maxStartC = Math.max(sz.minCol, sz.maxCol - 2);

        for (let r0 = sz.minRow; r0 <= maxStartR; r0++) {
          const indices = [];
          for (let dr = 0; dr < 3 && r0 + dr <= sz.maxRow; dr++) indices.push(r0 + dr);
          for (const dir of ['left', 'right']) {
            const dc = dir === 'right' ? 1 : -1;
            const cells = [];
            let movableCount = 0;
            for (let ii = 0; ii < indices.length; ii++) {
              const r = indices[ii];
              for (let c = sz.minCol; c <= sz.maxCol; c++) {
                cells.push({ r, c });
                const v = this.board[r][c];
                if (
                  (v === BLACK || v === WHITE || v === BLUE) &&
                  !this.isStoneImmuneTo(r, c, 'gale') &&
                  !this.isStoneImmuneTo(r, c, 'magnet') &&
                  this.inBounds(r, c + dc) &&
                  this.board[r][c + dc] === EMPTY &&
                  !this.isBarrier(r, c + dc) &&
                  !this.isBurned(r, c + dc)
                ) {
                  movableCount++;
                }
              }
            }
            const entry = {
              type: 'gale_canyon',
              axis: 'row',
              index: indices[0],
              endIndex: indices[indices.length - 1],
              indices,
              dir,
              cells,
              createdTurn: this.moveCount,
              triggerTurn
            };
            if (movableCount > 0) options.push(entry);
            fallbackOptions.push(entry);
          }
        }

        for (let c0 = sz.minCol; c0 <= maxStartC; c0++) {
          const indices = [];
          for (let dc = 0; dc < 3 && c0 + dc <= sz.maxCol; dc++) indices.push(c0 + dc);
          for (const dir of ['up', 'down']) {
            const dr = dir === 'down' ? 1 : -1;
            const cells = [];
            let movableCount = 0;
            for (let ii = 0; ii < indices.length; ii++) {
              const c = indices[ii];
              for (let r = sz.minRow; r <= sz.maxRow; r++) {
                cells.push({ r, c });
                const v = this.board[r][c];
                if (
                  (v === BLACK || v === WHITE || v === BLUE) &&
                  !this.isStoneImmuneTo(r, c, 'gale') &&
                  !this.isStoneImmuneTo(r, c, 'magnet') &&
                  this.inBounds(r + dr, c) &&
                  this.board[r + dr][c] === EMPTY &&
                  !this.isBarrier(r + dr, c) &&
                  !this.isBurned(r + dr, c)
                ) {
                  movableCount++;
                }
              }
            }
            const entry = {
              type: 'gale_canyon',
              axis: 'col',
              index: indices[0],
              endIndex: indices[indices.length - 1],
              indices,
              dir,
              cells,
              createdTurn: this.moveCount,
              triggerTurn
            };
            if (movableCount > 0) options.push(entry);
            fallbackOptions.push(entry);
          }
        }
        const pickPool = options.length > 0 ? options : fallbackOptions;
        return pickPool.length > 0 ? pickPool[Math.floor(Math.random() * pickPool.length)] : null;
      }

      if (this.mapId === 'fog_forest') {
        return {
          type: 'fog_forest',
          area: {
            minRow: sz.minRow,
            maxRow: sz.maxRow,
            minCol: sz.minCol,
            maxCol: sz.maxCol
          },
          createdTurn: this.moveCount,
          triggerTurn
        };
      }

      if (this.mapId === 'lava_zone') {
        const fullOptions = [];
        const partialOptions = [];
        const fallbackOptions = [];
        const span = LAVA_ZONE_PATCH_SIZE - 1;
        const maxR0 = Math.max(sz.minRow, sz.maxRow - span);
        const maxC0 = Math.max(sz.minCol, sz.maxCol - span);
        for (let r0 = sz.minRow; r0 <= maxR0; r0++) {
          for (let c0 = sz.minCol; c0 <= maxC0; c0++) {
            const cells = [];
            let emptyCount = 0;
            const maxRow = Math.min(sz.maxRow, r0 + span);
            const maxCol = Math.min(sz.maxCol, c0 + span);
            for (let r = r0; r <= maxRow; r++) {
              for (let c = c0; c <= maxCol; c++) {
                cells.push({ r, c });
                if (
                  this.board[r][c] === EMPTY &&
                  !this.isBarrier(r, c) &&
                  !this.isBurned(r, c) &&
                  !this.isForcedTarget(r, c) &&
                  !this.isLavaTile(r, c)
                ) {
                  emptyCount++;
                }
              }
            }
            const entry = {
              area: { minRow: r0, maxRow, minCol: c0, maxCol },
              cells
            };
            if (emptyCount === cells.length) fullOptions.push(entry);
            else if (emptyCount > 0) partialOptions.push(entry);
            else fallbackOptions.push(entry);
          }
        }
        const shuffleCopy = (arr) => {
          const copy = arr.slice();
          for (let i = copy.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            const tmp = copy[i];
            copy[i] = copy[j];
            copy[j] = tmp;
          }
          return copy;
        };
        const ordered = [
          ...shuffleCopy(fullOptions),
          ...shuffleCopy(partialOptions),
          ...shuffleCopy(fallbackOptions)
        ];
        if (ordered.length === 0) return null;

        const areasOverlap = (a, b) => !(
          a.maxRow < b.minRow || a.minRow > b.maxRow ||
          a.maxCol < b.minCol || a.minCol > b.maxCol
        );
        const areaKey = (a) => `${a.minRow},${a.maxRow},${a.minCol},${a.maxCol}`;

        const chosen = [];
        const chosenKeys = new Set();
        // Pass 1: prefer non-overlapping windows with playable empty cells
        for (let i = 0; i < ordered.length && chosen.length < LAVA_ZONE_PATCH_COUNT; i++) {
          const cand = ordered[i];
          if (chosen.every((ch) => !areasOverlap(ch.area, cand.area))) {
            chosen.push(cand);
            chosenKeys.add(areaKey(cand.area));
          }
        }
        // Pass 2: allow overlap when safeZone is narrowed
        for (let i = 0; i < ordered.length && chosen.length < LAVA_ZONE_PATCH_COUNT; i++) {
          const cand = ordered[i];
          const k = areaKey(cand.area);
          if (!chosenKeys.has(k)) {
            chosen.push(cand);
            chosenKeys.add(k);
          }
        }
        const mergedCells = [];
        const cellKeys = new Set();
        for (let i = 0; i < chosen.length; i++) {
          for (let j = 0; j < chosen[i].cells.length; j++) {
            const pt = chosen[i].cells[j];
            const ck = pt.r * this.boardSize + pt.c;
            if (!cellKeys.has(ck)) {
              cellKeys.add(ck);
              mergedCells.push({ r: pt.r, c: pt.c });
            }
          }
        }
        return {
          type: 'lava_zone',
          area: chosen[0].area,
          areas: chosen.map((ch) => ch.area),
          cells: mergedCells,
          createdTurn: this.moveCount,
          triggerTurn
        };
      }

      if (this.mapId === 'treasure_vault') {
        return {
          type: 'treasure_vault',
          bonusCount: 2,
          createdTurn: this.moveCount,
          triggerTurn
        };
      }

      return null;
    }

    _burnNearestStoneToLava() {
      if (this.gameOver || !this.mapState || !Array.isArray(this.mapState.lavaTiles) || this.mapState.lavaTiles.length === 0) {
        return null;
      }
      const activeLava = this.mapState.lavaTiles.filter((lt) => lt && this.isInSafeZone(lt.r, lt.c));
      if (activeLava.length === 0) return null;

      const sz = this.safeZone;
      const candidates = [];
      for (let r = sz.minRow; r <= sz.maxRow; r++) {
        for (let c = sz.minCol; c <= sz.maxCol; c++) {
          const v = this.board[r][c];
          if (v !== BLACK && v !== WHITE && v !== BLUE) continue;
          if (this.isFakeStone(r, c)) continue;
          if (this.isStoneImmuneTo(r, c, 'destroy')) continue;
          let adjLava = null;
          for (let k = 0; k < activeLava.length; k++) {
            const lt = activeLava[k];
            if (Math.max(Math.abs(r - lt.r), Math.abs(c - lt.c)) === 1) {
              adjLava = { r: lt.r, c: lt.c };
              break;
            }
          }
          if (adjLava) {
            candidates.push({ r, c, stone: v, adjLava });
          }
        }
      }
      if (candidates.length === 0) return null;

      const pick = candidates[Math.floor(Math.random() * candidates.length)];
      const intercepted = this._interceptAttackTargets(0, [pick], {
        mode: 'destroy',
        effectType: 'lava',
        isItemAttack: false
      });
      if (intercepted.blocked.length > 0 && intercepted.surviving.length === 0) {
        this._addLog(
          'system',
          `🛡️ [용암 방어] 용암 열기가 ${formatCoord(pick.r, pick.c)} 돌을 노렸으나 수호 방어에 막혔습니다!`,
          { player: pick.stone }
        );
        return {
          blocked: true,
          r: pick.r,
          c: pick.c,
          stone: pick.stone,
          fromLava: pick.adjLava
        };
      }

      const dt = intercepted.surviving[0];
      if (!dt) return null;
      this._recordDestroyedStone(dt.r, dt.c, dt.stone, 0);
      this.board[dt.r][dt.c] = EMPTY;
      this.turnPlaced[dt.r][dt.c] = 0;
      this._clearCellStoneMetadata(dt.r, dt.c);
      this._triggerChainCurseForAffected([{ r: dt.r, c: dt.c, stone: dt.stone }], 'destroy', 0);
      this._addLog(
        'system',
        `🌋 [용암 소각] 용암 인접 열기로 ${this.formatPlayerTag(dt.stone)} ${formatCoord(dt.r, dt.c)} 돌 1개 소각!`,
        { player: dt.stone }
      );
      return {
        blocked: false,
        r: dt.r,
        c: dt.c,
        stone: dt.stone,
        fromLava: pick.adjLava
      };
    }

    _tickMapEffects(actor) {
      if (!this.mapState) return null;
      if (!this.isBalanceActive()) {
        this._updateMapCountdowns();
        return null;
      }

      // 1. Decay active soot marks, lava tiles, smoke zones & active fog zone
      this.mapState.sootMarks = (this.mapState.sootMarks || [])
        .map((s) => ({
          ...s,
          turnsLeft: (s.createdTurn === undefined || s.createdTurn < this.moveCount) ? s.turnsLeft - 1 : s.turnsLeft
        }))
        .filter((s) => s.turnsLeft > 0 && this.isInSafeZone(s.r, s.c));

      this.mapState.lavaTiles = (this.mapState.lavaTiles || [])
        .map((l) => ({
          ...l,
          turnsLeft: (l.createdTurn === undefined || l.createdTurn < this.moveCount) ? l.turnsLeft - 1 : l.turnsLeft
        }))
        .filter((l) => l.turnsLeft > 0 && this.isInSafeZone(l.r, l.c));

      let fogExpiredNow = false;
      let smokeExpiredNow = false;
      if (this.smokeZones && this.smokeZones.length > 0) {
        const nextSmokes = [];
        for (let i = 0; i < this.smokeZones.length; i++) {
          const sz = this.smokeZones[i];
          if ((sz.createdTurn || 0) < this.moveCount) {
            sz.turnsLeft -= 1;
          }
          if (sz.turnsLeft > 0) {
            nextSmokes.push(sz);
          } else {
            smokeExpiredNow = true;
          }
        }
        this.smokeZones = nextSmokes;
      }

      if (this.mapState.fogZone) {
        this.mapState.fogZone.turnsLeft -= 1;
        if (this.mapState.fogZone.turnsLeft <= 0) {
          this.mapState.fogZone = null;
          fogExpiredNow = true;
        }
      }

      let fogRevealed = [];
      let clearedGhostCount = 0;
      if (fogExpiredNow || smokeExpiredNow) {
        const stillHidden = [];
        const hiddenList = this.mapState.fogHiddenStones || [];
        for (let i = 0; i < hiddenList.length; i++) {
          const item = hiddenList[i];
          if (!this.isInSafeZone(item.r, item.c) || this.board[item.r][item.c] === EMPTY) {
            continue;
          }
          if (this._isCellCoveredByAnyFog(item.r, item.c)) {
            stillHidden.push(item);
          } else {
            fogRevealed.push({ ...item });
          }
        }
        this.mapState.fogHiddenStones = stillHidden;

        const ghostList = this.mapState.fogGhostStones || [];
        if (!this.hasAnyActiveFogOrSmoke()) {
          clearedGhostCount = ghostList.length;
          this.mapState.fogGhostStones = [];
        } else {
          const hasGlobalFog = Boolean(
            this.isMapActive() &&
            this.mapId === 'fog_forest' &&
            this.mapState.fogZone &&
            this.mapState.fogZone.turnsLeft > 0
          );
          const nextGhosts = ghostList.filter((g) => {
            if (!g || !this.isInSafeZone(g.r, g.c)) return false;
            if (hasGlobalFog) return true;
            if (g.smokeZoneId && Array.isArray(this.smokeZones) && this.smokeZones.some((z) => z && z.id === g.smokeZoneId && z.turnsLeft > 0)) {
              return true;
            }
            return this._isCellCoveredByAnyFog(g.r, g.c);
          });
          clearedGhostCount = ghostList.length - nextGhosts.length;
          this.mapState.fogGhostStones = nextGhosts;
        }

        const ghostSuffix = clearedGhostCount > 0 ? ` (유령 분신 ${clearedGhostCount}개 소멸)` : '';
        if (fogExpiredNow) {
          this._addLog(
            'system',
            fogRevealed.length > 0
              ? `🌫️ [안개 숲] 안개가 걷혀 숨겨진 돌 ${fogRevealed.length}개가 일괄 공개되었습니다!${ghostSuffix}`
              : `🌫️ [안개 숲] 전장 전체의 안개가 걷혔습니다.${ghostSuffix}`
          );
        } else if (smokeExpiredNow && (fogRevealed.length > 0 || clearedGhostCount > 0)) {
          this._addLog(
            'item',
            fogRevealed.length > 0
              ? `🌫️ [연막 해제] 연막탄 효과가 사라져 숨겨진 돌 ${fogRevealed.length}개가 공개되었습니다!${ghostSuffix}`
              : `🌫️ [연막 해제] 연막탄 효과가 사라져 유령 분신 ${clearedGhostCount}개가 소멸했습니다.`
          );
        }
      }

      if (!this.isMapActive()) {
        const lavaBurnedStone = this._burnNearestStoneToLava();
        this._updateMapCountdowns();
        if (fogRevealed.length > 0 || clearedGhostCount > 0 || lavaBurnedStone) {
          const smokeClearEv = {
            phase: (fogRevealed.length > 0 || clearedGhostCount > 0) ? 'fog_clear' : 'lava_burn',
            mapId: this.mapId,
            fogRevealed,
            clearedGhostCount,
            lavaBurnedStone
          };
          this.lastMapEvent = smokeClearEv;
          return smokeClearEv;
        }
        return null;
      }

      let mapEvent = null;
      const mod = this.moveCount % MAP_EFFECT_CYCLE;

      if (this.moveCount > 0 && mod === MAP_FORECAST_MOD) {
        const forecast = this._createMapForecast();
        this.mapState.forecast = forecast;
        if (forecast) {
          const mMeta = MAP_META[this.mapId];
          let forecastDesc = '';
          if (this.mapId === 'lightning_plain') {
            forecastDesc = `${forecast.cells.map((pt) => formatCoord(pt.r, pt.c)).join(', ')} ${forecast.cells.length}칸 낙뢰 예고`;
          } else if (this.mapId === 'gale_canyon') {
            const dirLabel = { up: '위(↑)', down: '아래(↓)', left: '왼쪽(←)', right: '오른쪽(→)' }[forecast.dir] || forecast.dir;
            const startIdx = forecast.index;
            const endIdx = typeof forecast.endIndex === 'number' ? forecast.endIndex : startIdx;
            const lineLabel = forecast.axis === 'row'
              ? (startIdx === endIdx ? `${startIdx + 1}행` : `${startIdx + 1}~${endIdx + 1}행`)
              : (startIdx === endIdx ? `${String.fromCharCode(65 + startIdx)}열` : `${String.fromCharCode(65 + startIdx)}~${String.fromCharCode(65 + endIdx)}열`);
            forecastDesc = `${lineLabel} · ${dirLabel} 방향 강풍 예고`;
          } else if (this.mapId === 'fog_forest') {
            const a = forecast.area;
            forecastDesc = `${formatCoord(a.minRow, a.minCol)}~${formatCoord(a.maxRow, a.maxCol)} 전장 전체 안개 예고`;
          } else if (this.mapId === 'lava_zone') {
            const areas = Array.isArray(forecast.areas) && forecast.areas.length > 0
              ? forecast.areas
              : (forecast.area ? [forecast.area] : []);
            const areaLabel = areas.length === 1 ? '3×3 구역 1곳' : `3×3 × ${areas.length}곳`;
            forecastDesc = areas.length > 0
              ? `${areas.map((a) => `${formatCoord(a.minRow, a.minCol)}~${formatCoord(a.maxRow, a.maxCol)}`).join(', ')} (${areaLabel}) 용암 분출 예고`
              : `${forecast.cells.map((pt) => formatCoord(pt.r, pt.c)).join(', ')} 용암 분출 예고`;
          } else if (this.mapId === 'treasure_vault') {
            forecastDesc = '보너스 ? 상자 2개 투하 예고';
          }
          this._addLog('system', `${mMeta.icon} [${mMeta.name} 예고] 3턴 후 발동 · ${forecastDesc}`);
          mapEvent = {
            phase: 'forecast',
            mapId: this.mapId,
            forecast,
            fogRevealed
          };
        }
      } else if (this.moveCount > 0 && mod === MAP_TRIGGER_MOD) {
        const forecast = this.mapState.forecast || this._createMapForecast();
        this.mapState.forecast = null;

        if (this.mapId === 'lightning_plain' && forecast && Array.isArray(forecast.cells)) {
          let strikeCells = forecast.cells.slice();
          let redirectedByRod = null;
          if (this.lightningRods && this.lightningRods.length > 0) {
            const activeRodIdx = this.lightningRods.findIndex(
              (rod) => rod && this.isInSafeZone(rod.r, rod.c) && this.board[rod.r][rod.c] === rod.owner
            );
            if (activeRodIdx !== -1) {
              const rod = this.lightningRods.splice(activeRodIdx, 1)[0];
              this._syncLightningRodCompat();
              redirectedByRod = { ...rod };
              const adjPool = [];
              for (let dr = -1; dr <= 1; dr++) {
                for (let dc = -1; dc <= 1; dc++) {
                  if (dr === 0 && dc === 0) continue;
                  const rr = rod.r + dr;
                  const cc = rod.c + dc;
                  if (this.isInSafeZone(rr, cc)) adjPool.push({ r: rr, c: cc });
                }
              }
              const redirected = [];
              while (redirected.length < 5 && adjPool.length > 0) {
                const pickIdx = Math.floor(Math.random() * adjPool.length);
                redirected.push(adjPool.splice(pickIdx, 1)[0]);
              }
              if (redirected.length < 5) {
                const seen = new Set(redirected.map((pt) => pt.r * this.boardSize + pt.c));
                seen.add(rod.r * this.boardSize + rod.c);
                for (let i = 0; i < forecast.cells.length && redirected.length < 5; i++) {
                  const pt = forecast.cells[i];
                  const k = pt.r * this.boardSize + pt.c;
                  if (!seen.has(k) && this.isInSafeZone(pt.r, pt.c)) {
                    seen.add(k);
                    redirected.push({ r: pt.r, c: pt.c });
                  }
                }
              }
              if (redirected.length > 0) {
                strikeCells = redirected;
              }
            }
          }

          const targets = [];
          const candidates = [];
          const protectedCells = [];
          for (let i = 0; i < strikeCells.length; i++) {
            const pt = strikeCells[i];
            if (!this.isInSafeZone(pt.r, pt.c)) continue;
            targets.push({ r: pt.r, c: pt.c });
            this.mapState.sootMarks.push({ r: pt.r, c: pt.c, turnsLeft: 1, createdTurn: this.moveCount });
            const v = this.board[pt.r][pt.c];
            if (v !== EMPTY) {
              if (
                (v === BLACK || v === WHITE || v === BLUE) &&
                !this.isStoneImmuneTo(pt.r, pt.c, 'lightning') &&
                !this.isStoneImmuneTo(pt.r, pt.c, 'destroy')
              ) {
                candidates.push({ r: pt.r, c: pt.c, stone: v });
              } else {
                protectedCells.push({ r: pt.r, c: pt.c, stone: v });
              }
            }
          }

          const intercepted = this._interceptAttackTargets(0, candidates, {
            mode: 'destroy',
            effectType: 'lightning',
            isItemAttack: false
          });
          for (let i = 0; i < intercepted.blocked.length; i++) {
            const b = intercepted.blocked[i];
            protectedCells.push({ r: b.r, c: b.c, stone: b.stone });
          }
          const destroyed = [];
          for (let i = 0; i < intercepted.surviving.length; i++) {
            const dt = intercepted.surviving[i];
            this._recordDestroyedStone(dt.r, dt.c, dt.stone);
            destroyed.push({ r: dt.r, c: dt.c, stone: dt.stone });
            this.board[dt.r][dt.c] = EMPTY;
            this.turnPlaced[dt.r][dt.c] = 0;
            this._clearCellStoneMetadata(dt.r, dt.c);
          }

          let rodBonusDestroyed = null;
          if (redirectedByRod && redirectedByRod.overclocked) {
            const oppCandidates = [];
            for (let dr = -1; dr <= 1; dr++) {
              for (let dc = -1; dc <= 1; dc++) {
                if (dr === 0 && dc === 0) continue;
                const rr = redirectedByRod.r + dr;
                const cc = redirectedByRod.c + dc;
                if (!this.isInSafeZone(rr, cc)) continue;
                const v = this.board[rr][cc];
                if (
                  (v === BLACK || v === WHITE || v === BLUE) &&
                  v !== redirectedByRod.owner &&
                  !this.isStoneImmuneTo(rr, cc, 'lightning') &&
                  !this.isStoneImmuneTo(rr, cc, 'destroy')
                ) {
                  oppCandidates.push({ r: rr, c: cc, stone: v });
                }
              }
            }
            if (oppCandidates.length > 0) {
              const pick = oppCandidates[Math.floor(Math.random() * oppCandidates.length)];
              const bonusInt = this._interceptAttackTargets(redirectedByRod.owner, [pick], {
                mode: 'destroy',
                effectType: 'lightning',
                isItemAttack: true
              });
              if (bonusInt.surviving.length > 0) {
                const dt = bonusInt.surviving[0];
                this._recordDestroyedStone(dt.r, dt.c, dt.stone, redirectedByRod.owner, true);
                this.board[dt.r][dt.c] = EMPTY;
                this.turnPlaced[dt.r][dt.c] = 0;
                this._clearCellStoneMetadata(dt.r, dt.c);
                this.mapState.sootMarks.push({ r: dt.r, c: dt.c, turnsLeft: 1, createdTurn: this.moveCount });
                targets.push({ r: dt.r, c: dt.c });
                destroyed.push(dt);
                rodBonusDestroyed = dt;
              }
            }
          }
          if (destroyed.length > 0) {
            this._triggerChainCurseForAffected(destroyed, 'destroy', 0);
          }

          const rodNote = redirectedByRod
            ? `⚡ ${formatCoord(redirectedByRod.r, redirectedByRod.c)} 피뢰침 유도! `
            : '';
          const rodBonusNote = rodBonusDestroyed
            ? ` (⚡ 강화 추가 파괴: ${formatCoord(rodBonusDestroyed.r, rodBonusDestroyed.c)})`
            : '';
          this._addLog(
            'system',
            `⚡ [번개 평원] ${rodNote}${targets.map((pt) => formatCoord(pt.r, pt.c)).join(', ')} 낙뢰! 일반 돌 ${destroyed.length}개 파괴${protectedCells.length > 0 ? ` · 면역 ${protectedCells.length}개 유지` : ''}${rodBonusNote}`
          );
          mapEvent = {
            phase: 'trigger',
            mapId: 'lightning_plain',
            targets,
            destroyed,
            protectedCells,
            redirectedByRod,
            rodBonusDestroyed,
            fogRevealed
          };
        } else if (this.mapId === 'gale_canyon' && forecast) {
          const sz = this.safeZone;
          const dr = forecast.dir === 'down' ? 1 : (forecast.dir === 'up' ? -1 : 0);
          const dc = forecast.dir === 'right' ? 1 : (forecast.dir === 'left' ? -1 : 0);
          const ordered = [];
          const indices = Array.isArray(forecast.indices) && forecast.indices.length > 0
            ? forecast.indices
            : [forecast.index];
          if (forecast.axis === 'row') {
            for (let ii = 0; ii < indices.length; ii++) {
              const r = indices[ii];
              if (r < sz.minRow || r > sz.maxRow) continue;
              if (dc > 0) {
                for (let c = sz.maxCol; c >= sz.minCol; c--) ordered.push({ r, c });
              } else {
                for (let c = sz.minCol; c <= sz.maxCol; c++) ordered.push({ r, c });
              }
            }
          } else {
            for (let ii = 0; ii < indices.length; ii++) {
              const c = indices[ii];
              if (c < sz.minCol || c > sz.maxCol) continue;
              if (dr > 0) {
                for (let r = sz.maxRow; r >= sz.minRow; r--) ordered.push({ r, c });
              } else {
                for (let r = sz.minRow; r <= sz.maxRow; r++) ordered.push({ r, c });
              }
            }
          }

          const moved = [];
          for (let i = 0; i < ordered.length; i++) {
            const { r, c } = ordered[i];
            const v = this.board[r][c];
            if (v !== BLACK && v !== WHITE && v !== BLUE) continue;
            if (this.isStoneImmuneTo(r, c, 'gale') || this.isStoneImmuneTo(r, c, 'magnet')) continue;
            let nr = r;
            let nc = c;
            let steps = 0;
            for (let step = 1; step <= 2; step++) {
              const tr = r + dr * step;
              const tc = c + dc * step;
              if (!this.inBounds(tr, tc)) break;
              if (this.board[tr][tc] !== EMPTY || this.isBarrier(tr, tc) || this.isBurned(tr, tc)) break;
              nr = tr;
              nc = tc;
              steps = step;
            }
            if (steps === 0) continue;

            this._clearDestinationFloor(nr, nc);
            this.board[nr][nc] = v;
            this.turnPlaced[nr][nc] = this.turnPlaced[r][c];
            this.board[r][c] = EMPTY;
            this.turnPlaced[r][c] = 0;
            this._moveStoneMetadata(r, c, nr, nc);
            moved.push({ from: { r, c }, to: { r: nr, c: nc }, stone: v, steps });
          }

          if (moved.length > 0) {
            this._triggerChainCurseForAffected(moved.map((m) => m.to), 'move', 0);
          }

          let galeWin = null;
          if (moved.length > 0) {
            const sysWin = this._checkSystemFiveWin(actor);
            if (sysWin) {
              galeWin = { winner: sysWin.winner, winType: 'five', winningLine: sysWin.winningLine, winningLines: null };
            } else {
              const checkedPlayers = this.getPlayers();
              for (let i = 0; i < checkedPlayers.length && !galeWin; i++) {
                const p = checkedPlayers[i];
                for (let mIdx = 0; mIdx < moved.length; mIdx++) {
                  const pt = moved[mIdx].to;
                  if (!this.isInSafeZone(pt.r, pt.c)) continue;
                  if (!this._matchesPlayer(this.board[pt.r][pt.c], p)) continue;
                  const dfRes = this.checkDoubleFourAt(pt.r, pt.c, p);
                  if (dfRes.won) {
                    this.gameOver = true;
                    this.winner = p;
                    this.winType = 'double_four';
                    this.winningLine = dfRes.stones;
                    this.winningLines = dfRes.lines;
                    this.decisionDetail = null;
                    this.penaltyPlayer = null;
                    this.criticalThreats = [];
                    galeWin = { winner: p, winType: 'double_four', winningLine: dfRes.stones, winningLines: dfRes.lines };
                    break;
                  }
                }
              }
            }
          }

          const dirLabel = { up: '위(↑)', down: '아래(↓)', left: '왼쪽(←)', right: '오른쪽(→)' }[forecast.dir] || forecast.dir;
          this._addLog('system', `💨 [강풍 협곡] ${dirLabel} 방향 강풍! 돌 ${moved.length}개 최대 2칸 이동`);
          if (galeWin) {
            this._clearAllFogAndGhosts();
            this._addLog('system', `🏆 강풍 이동으로 ${this.formatPlayerTag(galeWin.winner)} ${galeWin.winType === 'double_four' ? '쌍4' : '5목'} 승리!`, {
              player: galeWin.winner
            });
          }
          mapEvent = {
            phase: 'trigger',
            mapId: 'gale_canyon',
            axis: forecast.axis,
            index: forecast.index,
            dir: forecast.dir,
            cells: forecast.cells || ordered,
            moved,
            galeWin,
            fogRevealed
          };
        } else if (this.mapId === 'fog_forest' && forecast && forecast.area) {
          const area = {
            minRow: Math.max(this.safeZone.minRow, forecast.area.minRow),
            maxRow: Math.min(this.safeZone.maxRow, forecast.area.maxRow),
            minCol: Math.max(this.safeZone.minCol, forecast.area.minCol),
            maxCol: Math.min(this.safeZone.maxCol, forecast.area.maxCol)
          };
          this.mapState.fogZone = {
            ...area,
            turnsLeft: FOG_DURATION_TURNS
          };
          // Keep any stones currently concealed by active smokeZones, reset prior fog_forest stones only if not under smoke
          this.mapState.fogHiddenStones = (this.mapState.fogHiddenStones || []).filter((item) =>
            this.hasActiveSmokeAt(item.r, item.c)
          );
          const cloakedExisting = this._cloakExistingStonesInArea(area.minRow, area.maxRow, area.minCol, area.maxCol);
          this._addLog(
            'system',
            `🌫️ [안개 숲] ${formatCoord(area.minRow, area.minCol)}~${formatCoord(area.maxRow, area.maxCol)} 전장 전체 ${FOG_DURATION_TURNS}턴간 안개 발생! (기존 돌 ${cloakedExisting.length}개 ? 위장 · 착수 시 유령 분신 설치)`
          );
          mapEvent = {
            phase: 'trigger',
            mapId: 'fog_forest',
            area,
            turnsLeft: FOG_DURATION_TURNS,
            cloakedCount: cloakedExisting.length,
            fogRevealed
          };
        } else if (this.mapId === 'lava_zone' && forecast && Array.isArray(forecast.cells)) {
          const spawned = [];
          const blockedByStone = [];
          let guardedByLimit = 0;
          let remainingOpen = this._countSafeZonePlayableEmptyCells();
          for (let i = 0; i < forecast.cells.length; i++) {
            const pt = forecast.cells[i];
            if (!this.isInSafeZone(pt.r, pt.c)) continue;
            if (this.board[pt.r][pt.c] === EMPTY) {
              if (this.isLavaTile(pt.r, pt.c)) continue;
              const wasPlayableOpen = !this.isBarrier(pt.r, pt.c) && !this.isBurned(pt.r, pt.c);
              if (wasPlayableOpen && remainingOpen <= LAVA_ZONE_MIN_OPEN_CELLS) {
                guardedByLimit++;
                continue;
              }
              this.boardItems = this.boardItems.filter((it) => !(it.r === pt.r && it.c === pt.c));
              if (this.forcedTargets && this.forcedTargets.length > 0) {
                this.forcedTargets = this.forcedTargets.filter((ft) => !(ft.r === pt.r && ft.c === pt.c));
                this._syncLegacyForcedTarget();
              }
              this.mapState.lavaTiles.push({
                r: pt.r,
                c: pt.c,
                turnsLeft: LAVA_DURATION_TURNS,
                createdTurn: this.moveCount
              });
              if (wasPlayableOpen) remainingOpen--;
              spawned.push({ r: pt.r, c: pt.c });
            } else {
              blockedByStone.push({ r: pt.r, c: pt.c });
            }
          }
          const areaCount = Array.isArray(forecast.areas) && forecast.areas.length > 0 ? forecast.areas.length : 1;
          const areaLabel = areaCount === 1 ? '3×3 구역 1곳' : `3×3 × ${areaCount}곳`;
          const notes = [];
          if (blockedByStone.length > 0) notes.push(`돌 점유 ${blockedByStone.length}칸 보존`);
          if (guardedByLimit > 0) notes.push(`교착 방지 ${guardedByLimit}칸 제한`);
          this._addLog(
            'system',
            `🌋 [용암 지대] ${areaLabel} 용암 분출! ${spawned.length}칸 ${LAVA_DURATION_TURNS}턴간 착수 차단${notes.length > 0 ? ` (${notes.join(' · ')})` : ''}`
          );
          mapEvent = {
            phase: 'trigger',
            mapId: 'lava_zone',
            areas: Array.isArray(forecast.areas) ? forecast.areas : (forecast.area ? [forecast.area] : []),
            spawned,
            blockedByStone,
            guardedByLimit,
            turnsLeft: LAVA_DURATION_TURNS,
            fogRevealed
          };
        } else if (this.mapId === 'treasure_vault') {
          const bonusItems = [];
          for (let k = 0; k < 2; k++) {
            const spawned = this._spawnBoardItem(false);
            if (!spawned) break;
            bonusItems.push(spawned);
          }
          this._addLog('system', `✨ [보물 창고] 보너스 '?' 아이템 상자 ${bonusItems.length}개 추가 생성!`);
          mapEvent = {
            phase: 'trigger',
            mapId: 'treasure_vault',
            bonusItems,
            fogRevealed
          };
        }
      } else if (fogRevealed.length > 0 || clearedGhostCount > 0) {
        mapEvent = {
          phase: 'fog_clear',
          mapId: this.mapId,
          fogRevealed,
          clearedGhostCount
        };
      }

      if (mapEvent && mapEvent.phase === 'trigger') {
        if (!this.matchStats) {
          this.matchStats = {
            itemsUsedTotal: 0,
            itemsUsedByType: {},
            itemsUsedByPlayer: { [BLACK]: 0, [WHITE]: 0, [BLUE]: 0 },
            overclockUsedCount: 0,
            mapTriggersCount: 0
          };
        }
        this.matchStats.mapTriggersCount = (this.matchStats.mapTriggersCount || 0) + 1;
      }

      const lavaBurnedStone = this._burnNearestStoneToLava();
      if (lavaBurnedStone) {
        if (mapEvent) {
          mapEvent.lavaBurnedStone = lavaBurnedStone;
        } else {
          mapEvent = {
            phase: 'lava_burn',
            mapId: this.mapId,
            lavaBurnedStone,
            fogRevealed
          };
        }
      }

      this._updateMapCountdowns();
      this.lastMapEvent = mapEvent;
      return mapEvent;
    }

    _checkSystemFiveWin(actor) {
      if (!this.isBalanceActive()) return null;
      const players = this.getPlayers();
      const order = [];
      if (players.includes(actor)) order.push(actor);
      let next = this.getNextPlayer(actor);
      while (!order.includes(next) && order.length < players.length) {
        order.push(next);
        next = this.getNextPlayer(next);
      }
      for (let i = 0; i < players.length; i++) {
        if (!order.includes(players[i])) order.push(players[i]);
      }

      for (let i = 0; i < order.length; i++) {
        const p = order[i];
        for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
          for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
            if (!this._matchesPlayer(this.board[r][c], p)) continue;
            const res = this.checkWinAt(r, c, p);
            if (res.won) {
              const wt = res.isFourWin ? 'four' : 'five';
              this.gameOver = true;
              this._clearAllFogAndGhosts();
              this.winner = p;
              this.winType = wt;
              this.winningLine = res.line;
              this.winningLines = null;
              this.decisionDetail = null;
              this.penaltyPlayer = null;
              this.criticalThreats = [];
              return { winner: p, winningLine: res.line, winType: wt };
            }
          }
        }
      }
      return null;
    }

    getPlayers() {
      return this.playerCount === 3 ? [BLACK, WHITE, BLUE] : [BLACK, WHITE];
    }

    getNextPlayer(player = this.currentPlayer) {
      const zeroBased = player - 1;
      const next = ((zeroBased + this.turnDirection) % this.playerCount + this.playerCount) % this.playerCount;
      return next + 1;
    }

    getStarPoints() {
      if (this.boardSize <= 15) {
        return [
          { r: 3, c: 3 },
          { r: 3, c: 11 },
          { r: 7, c: 7 },
          { r: 11, c: 3 },
          { r: 11, c: 11 }
        ];
      }
      const coords = [3, 9, 15];
      const points = [];
      for (let i = 0; i < coords.length; i++) {
        for (let j = 0; j < coords.length; j++) {
          points.push({ r: coords[i], c: coords[j] });
        }
      }
      return points;
    }

    cloneState() {
      const heldClone = {};
      const overclockClone = {};
      const pList = [BLACK, WHITE, BLUE];
      for (let i = 0; i < pList.length; i++) {
        const p = pList[i];
        const h = this.heldItems ? this.heldItems[p] : null;
        heldClone[p] = h ? { ...h } : null;
        const oc = this.overclockItems ? this.overclockItems[p] : null;
        overclockClone[p] = oc ? { ...oc } : null;
      }

      return {
        playerCount: this.playerCount,
        renjuRule: this.renjuRule,
        balanceRules: this.balanceRules,
        boardSize: this.boardSize,
        board: cloneGrid(this.board),
        turnPlaced: cloneGrid(this.turnPlaced),
        currentPlayer: this.currentPlayer,
        turnDirection: this.turnDirection,
        moveCount: this.moveCount,
        moveHistory: this.moveHistory.map((m) => ({
          ...m,
          multiMarkers: Array.isArray(m.multiMarkers) ? m.multiMarkers.map((p) => ({ ...p })) : undefined
        })),
        lastMove: this.lastMove
          ? {
              ...this.lastMove,
              multiMarkers: Array.isArray(this.lastMove.multiMarkers)
                ? this.lastMove.multiMarkers.map((p) => ({ ...p }))
                : undefined
            }
          : null,
        gameOver: this.gameOver,
        winner: this.winner,
        winType: this.winType,
        winningLine: this.winningLine ? this.winningLine.map((p) => ({ ...p })) : null,
        winningLines: this.winningLines
          ? this.winningLines.map((line) => line.map((p) => ({ ...p })))
          : null,
        decisionDetail: this.decisionDetail
          ? {
              reason: this.decisionDetail.reason,
              counts: { ...this.decisionDetail.counts },
              streaks: { ...this.decisionDetail.streaks }
            }
          : null,
        playerNames: { ...(this.playerNames || { [BLACK]: '흑돌', [WHITE]: '백돌', [BLUE]: '청돌' }) },
        logs: this.logs.map((l) => ({ ...l })),
        nextLogId: this.nextLogId,
        safeZone: { ...this.safeZone },
        finalZone: this.finalZone ? { ...this.finalZone } : null,
        shrinkCount: this.shrinkCount,
        turnsUntilShrink: this.turnsUntilShrink,
        initialStones: this.initialStones.map((s) => ({ ...s })),
        criticalThreats: this.criticalThreats.map((t) => ({
          r: t.r,
          c: t.c,
          players: t.players.slice()
        })),
        criticalThreatLines: (this.criticalThreatLines || []).map((ln) => ({
          r1: ln.r1,
          c1: ln.c1,
          r2: ln.r2,
          c2: ln.c2,
          attacker: ln.attacker,
          target: ln.target ? { ...ln.target } : null
        })),
        defenseObligations: this.defenseObligations.map((ob) => ({
          attacker: ob.attacker,
          defender: ob.defender,
          target: { r: ob.target.r, c: ob.target.c },
          breached: ob.breached
        })),
        penaltyPlayer: this.penaltyPlayer,
        boardItems: this.boardItems.map((it) => ({ ...it })),
        nextItemId: this.nextItemId,
        nextFogGhostId: this.nextFogGhostId || 1,
        heldItems: heldClone,
        overclockItems: overclockClone,
        barriers: this.barriers.map((b) => ({ ...b })),
        walls: (this.walls || []).map((w) => ({ ...w })),
        nextWallId: this.nextWallId || 1,
        stoneImmunities: this.stoneImmunities.map((s) => ({ ...s, effects: s.effects ? s.effects.slice() : null })),
        sanctuaries: (this.sanctuaries || []).map((s) => ({ ...s })),
        ownerZones: (this.ownerZones || []).map((oz) => ({ ...oz })),
        bombs: (this.bombs || []).map((b) => ({ ...b })),
        nextBombId: this.nextBombId || 1,
        fakeStones: (this.fakeStones || []).map((f) => ({ ...f })),
        nextFakeStoneId: this.nextFakeStoneId || 1,
        mines: (this.mines || []).map((m) => ({ ...m })),
        nextMineId: this.nextMineId || 1,
        lightningRods: (this.lightningRods || []).map((rod) => ({ ...rod })),
        nextLightningRodId: this.nextLightningRodId || 1,
        lightningRod: this.lightningRod ? { ...this.lightningRod } : null,
        thunderClouds: (this.thunderClouds || []).map((tc) => ({ ...tc })),
        nextThunderCloudId: this.nextThunderCloudId || 1,
        anchorStones: (this.anchorStones || []).map((a) => ({ ...a })),
        nextAnchorId: this.nextAnchorId || 1,
        smokeZones: (this.smokeZones || []).map((sz) => ({ ...sz })),
        nextSmokeZoneId: this.nextSmokeZoneId || 1,
        fogPeekPlayer: this.fogPeekPlayer ?? null,
        peekedFogStones: Array.isArray(this.peekedFogStones) ? this.peekedFogStones.map((f) => ({ ...f })) : [],
        timeLocks: (this.timeLocks || []).map((tl) => ({ ...tl })),
        nextTimeLockId: this.nextTimeLockId || 1,
        guardianZones: (this.guardianZones || []).map((gz) => ({ ...gz })),
        nextGuardianId: this.nextGuardianId || 1,
        thornStones: (this.thornStones || []).map((ts) => ({ ...ts })),
        nextThornId: this.nextThornId || 1,
        destroyedStoneHistory: (this.destroyedStoneHistory || []).map((h) => ({ ...h })),
        chainedGroups: (this.chainedGroups || []).map((g) => ({
          ...g,
          cells: Array.isArray(g.cells) ? g.cells.map((pt) => ({ ...pt })) : []
        })),
        nextChainGroupId: this.nextChainGroupId || 1,
        embers: (this.embers || []).map((em) => ({ ...em })),
        nextEmberId: this.nextEmberId || 1,
        mimicBoxes: (this.mimicBoxes || []).map((mb) => ({ ...mb })),
        nextMimicBoxId: this.nextMimicBoxId || 1,
        nextMimicGroupId: this.nextMimicGroupId || 1,
        pendingMimicSpawns: (this.pendingMimicSpawns || []).map((pm) => ({ ...pm })),
        nextPendingMimicId: this.nextPendingMimicId || 1,
        calamityEffects: (this.calamityEffects || []).map((ce) => ({ ...ce })),
        nextCalamityId: this.nextCalamityId || 1,
        permanentFullImmunity: (this.permanentFullImmunity || []).map((p) => ({ ...p })),
        lastStandImmunityTurns: {
          [BLACK]: this.lastStandImmunityTurns ? (this.lastStandImmunityTurns[BLACK] || 0) : 0,
          [WHITE]: this.lastStandImmunityTurns ? (this.lastStandImmunityTurns[WHITE] || 0) : 0,
          [BLUE]: this.lastStandImmunityTurns ? (this.lastStandImmunityTurns[BLUE] || 0) : 0
        },
        lastStandTimePenaltyRounds: {
          [BLACK]: this.lastStandTimePenaltyRounds ? (this.lastStandTimePenaltyRounds[BLACK] || 0) : 0,
          [WHITE]: this.lastStandTimePenaltyRounds ? (this.lastStandTimePenaltyRounds[WHITE] || 0) : 0,
          [BLUE]: this.lastStandTimePenaltyRounds ? (this.lastStandTimePenaltyRounds[BLUE] || 0) : 0
        },
        _lastStandPenaltyStartTurn: {
          [BLACK]: this._lastStandPenaltyStartTurn ? (this._lastStandPenaltyStartTurn[BLACK] ?? -1) : -1,
          [WHITE]: this._lastStandPenaltyStartTurn ? (this._lastStandPenaltyStartTurn[WHITE] ?? -1) : -1,
          [BLUE]: this._lastStandPenaltyStartTurn ? (this._lastStandPenaltyStartTurn[BLUE] ?? -1) : -1
        },
        skipNextTurnPlayers: {
          [BLACK]: Boolean(this.skipNextTurnPlayers && this.skipNextTurnPlayers[BLACK]),
          [WHITE]: Boolean(this.skipNextTurnPlayers && this.skipNextTurnPlayers[WHITE]),
          [BLUE]: Boolean(this.skipNextTurnPlayers && this.skipNextTurnPlayers[BLUE])
        },
        crownStones: (this.crownStones || []).map((cs) => ({ ...cs })),
        nextCrownStoneId: this.nextCrownStoneId || 1,
        crownStone: this.crownStone ? { ...this.crownStone } : null,
        fourInARowWin: {
          [BLACK]: Boolean(this.fourInARowWin && this.fourInARowWin[BLACK]),
          [WHITE]: Boolean(this.fourInARowWin && this.fourInARowWin[WHITE]),
          [BLUE]: Boolean(this.fourInARowWin && this.fourInARowWin[BLUE])
        },
        pendingBonusPlacements: this.pendingBonusPlacements ? { ...this.pendingBonusPlacements } : null,
        bonusPlacementQueue: (this.bonusPlacementQueue || []).map((b) => ({ ...b })),
        turnTimeBonuses: {
          [BLACK]: this.turnTimeBonuses && this.turnTimeBonuses[BLACK] ? { ...this.turnTimeBonuses[BLACK] } : null,
          [WHITE]: this.turnTimeBonuses && this.turnTimeBonuses[WHITE] ? { ...this.turnTimeBonuses[WHITE] } : null,
          [BLUE]: this.turnTimeBonuses && this.turnTimeBonuses[BLUE] ? { ...this.turnTimeBonuses[BLUE] } : null
        },
        turnTimePenalties: {
          [BLACK]: this.turnTimePenalties && this.turnTimePenalties[BLACK] ? { ...this.turnTimePenalties[BLACK] } : null,
          [WHITE]: this.turnTimePenalties && this.turnTimePenalties[WHITE] ? { ...this.turnTimePenalties[WHITE] } : null,
          [BLUE]: this.turnTimePenalties && this.turnTimePenalties[BLUE] ? { ...this.turnTimePenalties[BLUE] } : null
        },
        traitNextTurnBonusSec: {
          [BLACK]: this.traitNextTurnBonusSec && this.traitNextTurnBonusSec[BLACK] ? { ...this.traitNextTurnBonusSec[BLACK] } : null,
          [WHITE]: this.traitNextTurnBonusSec && this.traitNextTurnBonusSec[WHITE] ? { ...this.traitNextTurnBonusSec[WHITE] } : null,
          [BLUE]: this.traitNextTurnBonusSec && this.traitNextTurnBonusSec[BLUE] ? { ...this.traitNextTurnBonusSec[BLUE] } : null
        },
        traitsEnabled: Boolean(this.traitsEnabled),
        playerTraits: {
          [BLACK]: this.playerTraits ? (this.playerTraits[BLACK] || null) : null,
          [WHITE]: this.playerTraits ? (this.playerTraits[WHITE] || null) : null,
          [BLUE]: this.playerTraits ? (this.playerTraits[BLUE] || null) : null
        },
        traitStates: {
          [BLACK]: this.traitStates && this.traitStates[BLACK] ? { ...this.traitStates[BLACK] } : createInitialTraitState(),
          [WHITE]: this.traitStates && this.traitStates[WHITE] ? { ...this.traitStates[WHITE] } : createInitialTraitState(),
          [BLUE]: this.traitStates && this.traitStates[BLUE] ? { ...this.traitStates[BLUE] } : createInitialTraitState()
        },
        recentUsedItems: (this.recentUsedItems || []).map((entry) => ({ ...entry })),
        matchId: this.matchId,
        matchStartedAt: this.matchStartedAt,
        matchStats: this.matchStats
          ? {
              itemsUsedTotal: this.matchStats.itemsUsedTotal || 0,
              itemsUsedByType: { ...(this.matchStats.itemsUsedByType || {}) },
              itemsUsedByPlayer: { ...(this.matchStats.itemsUsedByPlayer || {}) },
              overclockUsedCount: this.matchStats.overclockUsedCount || 0,
              mapTriggersCount: this.matchStats.mapTriggersCount || 0
            }
          : null,
        forcedTarget: this.forcedTarget ? { ...this.forcedTarget } : null,
        forcedTargets: (this.forcedTargets || []).map((ft) => ({ ...ft })),
        mutantStones: this.mutantStones.map((m) => ({ ...m })),
        nextMutantId: this.nextMutantId,
        tempStones: this.tempStones.map((t) => ({ ...t })),
        nextTempStoneId: this.nextTempStoneId,
        burnedCells: this.burnedCells.map((b) => ({ ...b })),
        mapOption: this.mapOption || 'random',
        mapId: this.mapId || 'none',
        mapState: this.mapState
          ? {
              forecast: this.mapState.forecast ? JSON.parse(JSON.stringify(this.mapState.forecast)) : null,
              sootMarks: (this.mapState.sootMarks || []).map((s) => ({ ...s })),
              fogZone: this.mapState.fogZone ? { ...this.mapState.fogZone } : null,
              fogHiddenStones: (this.mapState.fogHiddenStones || []).map((f) => ({ ...f })),
              fogGhostStones: (this.mapState.fogGhostStones || []).map((g) => ({
                ...g,
                sourceCell: g && g.sourceCell ? { ...g.sourceCell } : null
              })),
              lavaTiles: (this.mapState.lavaTiles || []).map((l) => ({ ...l })),
              turnsUntilNextForecast: this.mapState.turnsUntilNextForecast ?? null,
              turnsUntilNextTrigger: this.mapState.turnsUntilNextTrigger ?? null
            }
          : null,
        lastMapEvent: this.lastMapEvent ? JSON.parse(JSON.stringify(this.lastMapEvent)) : null,
        pendingItem: this.pendingItem
          ? {
              type: this.pendingItem.type,
              player: this.pendingItem.player,
              triggerPos: this.pendingItem.triggerPos ? { ...this.pendingItem.triggerPos } : null,
              step: this.pendingItem.step,
              selectedOwn: this.pendingItem.selectedOwn ? { ...this.pendingItem.selectedOwn } : null,
              selectedAnchor: this.pendingItem.selectedAnchor ? { ...this.pendingItem.selectedAnchor } : null,
              selectedFirstForce: this.pendingItem.selectedFirstForce
                ? { ...this.pendingItem.selectedFirstForce }
                : null,
              selectedFirstCell: this.pendingItem.selectedFirstCell
                ? { ...this.pendingItem.selectedFirstCell }
                : null,
              selectedWallCells: Array.isArray(this.pendingItem.selectedWallCells)
                ? this.pendingItem.selectedWallCells.map((p) => ({ ...p }))
                : [],
              selectedFakeCells: Array.isArray(this.pendingItem.selectedFakeCells)
                ? this.pendingItem.selectedFakeCells.map((p) => ({ ...p }))
                : [],
              isRealStep: Boolean(this.pendingItem.isRealStep),
              selectedCenter: this.pendingItem.selectedCenter
                ? { ...this.pendingItem.selectedCenter }
                : null,
              selectedAxis: this.pendingItem.selectedAxis || null,
              selectedStone: this.pendingItem.selectedStone
                ? { ...this.pendingItem.selectedStone }
                : null,
              selectedTimeLockCells: Array.isArray(this.pendingItem.selectedTimeLockCells)
                ? this.pendingItem.selectedTimeLockCells.map((p) => ({ ...p }))
                : [],
              selectedChainCells: Array.isArray(this.pendingItem.selectedChainCells)
                ? this.pendingItem.selectedChainCells.map((p) => ({ ...p }))
                : [],
              selectedMimicCells: Array.isArray(this.pendingItem.selectedMimicCells)
                ? this.pendingItem.selectedMimicCells.map((p) => ({ ...p }))
                : [],
              isMimicFakeStep: Boolean(this.pendingItem.isMimicFakeStep),
              mimicLatentMode: Boolean(this.pendingItem.mimicLatentMode),
              selectedSlideStone: this.pendingItem.selectedSlideStone
                ? { ...this.pendingItem.selectedSlideStone }
                : null,
              selectedSacrificeCells: Array.isArray(this.pendingItem.selectedSacrificeCells)
                ? this.pendingItem.selectedSacrificeCells.map((p) => ({ ...p }))
                : [],
              selectedProtectCells: Array.isArray(this.pendingItem.selectedProtectCells)
                ? this.pendingItem.selectedProtectCells.map((p) => ({ ...p }))
                : [],
              bloodOathStage: this.pendingItem.bloodOathStage || null,
              selectedAssassinateCells: Array.isArray(this.pendingItem.selectedAssassinateCells)
                ? this.pendingItem.selectedAssassinateCells.map((p) => ({ ...p }))
                : [],
              cataclysmShuffled: Boolean(this.pendingItem.cataclysmShuffled),
              cataclysmAnimatedInStep1: Boolean(this.pendingItem.cataclysmAnimatedInStep1),
              cataclysmCenter: this.pendingItem.cataclysmCenter ? { ...this.pendingItem.cataclysmCenter } : null,
              cataclysmMoves: Array.isArray(this.pendingItem.cataclysmMoves)
                ? this.pendingItem.cataclysmMoves.map((mv) => ({ from: { ...mv.from }, to: { ...mv.to }, stone: mv.stone }))
                : [],
              selectedNudgeStone: this.pendingItem.selectedNudgeStone ? { ...this.pendingItem.selectedNudgeStone } : null,
              telekinesisMoves: Array.isArray(this.pendingItem.telekinesisMoves)
                ? this.pendingItem.telekinesisMoves.map((mv) => ({
                    from: { ...mv.from },
                    to: { ...mv.to },
                    stone: mv.stone
                  }))
                : [],
              validTargets: (this.pendingItem.validTargets || []).map((t) => ({ ...t })),
              stepOptions: Array.isArray(this.pendingItem.stepOptions)
                ? this.pendingItem.stepOptions.map((o) => ({ ...o }))
                : null,
              fromHeld: Boolean(this.pendingItem.fromHeld),
              sourceSlot: this.pendingItem.sourceSlot || 'normal',
              overclocked: Boolean(this.pendingItem.overclocked),
              bonusFreeAction: Boolean(this.pendingItem.bonusFreeAction),
              copiedFrom: this.pendingItem.copiedFrom || null,
              stolenFrom: this.pendingItem.stolenFrom ? { ...this.pendingItem.stolenFrom } : null,
              stolenFallback: Boolean(this.pendingItem.stolenFallback)
            }
          : null,
        lastItemEvent: this.lastItemEvent
          ? {
              ...this.lastItemEvent,
              triggerPos: this.lastItemEvent.triggerPos ? { ...this.lastItemEvent.triggerPos } : null,
              detail: this.lastItemEvent.detail ? JSON.parse(JSON.stringify(this.lastItemEvent.detail)) : null,
              spawnedItem: this.lastItemEvent.spawnedItem ? { ...this.lastItemEvent.spawnedItem } : null
            }
          : null,
        lastShrinkEvent: this.lastShrinkEvent
          ? {
              shrinkCount: this.lastShrinkEvent.shrinkCount,
              shrunkSide: this.lastShrinkEvent.shrunkSide || null,
              safeZone: { ...this.lastShrinkEvent.safeZone },
              deactivatedCount: this.lastShrinkEvent.deactivatedCount,
              removedStones: (this.lastShrinkEvent.removedStones || []).map((s) => ({ ...s })),
              jokerSpawned: this.lastShrinkEvent.jokerSpawned ? { ...this.lastShrinkEvent.jokerSpawned } : null,
              gearRotation: this.lastShrinkEvent.gearRotation
                ? {
                    center: { ...this.lastShrinkEvent.gearRotation.center },
                    movedCount: this.lastShrinkEvent.gearRotation.movedCount,
                    beforeCells: (this.lastShrinkEvent.gearRotation.beforeCells || []).map((cell) => ({ ...cell }))
                  }
                : null
            }
          : null
      };
    }

    restoreState(snapshot) {
      this.playerCount = snapshot.playerCount;
      this.renjuRule = snapshot.renjuRule;
      this.balanceRules = snapshot.balanceRules;
      this.boardSize = snapshot.boardSize;
      this.board = cloneGrid(snapshot.board);
      this.turnPlaced = cloneGrid(snapshot.turnPlaced);
      this.currentPlayer = snapshot.currentPlayer;
      this.turnDirection = snapshot.turnDirection;
      this.moveCount = snapshot.moveCount;
      this.moveHistory = snapshot.moveHistory.map((m) => ({
        ...m,
        multiMarkers: Array.isArray(m.multiMarkers) ? m.multiMarkers.map((p) => ({ ...p })) : undefined
      }));
      this.lastMove = snapshot.lastMove
        ? {
            ...snapshot.lastMove,
            multiMarkers: Array.isArray(snapshot.lastMove.multiMarkers)
              ? snapshot.lastMove.multiMarkers.map((p) => ({ ...p }))
              : undefined
          }
        : null;
      this.gameOver = snapshot.gameOver;
      this.winner = snapshot.winner;
      this.winType = snapshot.winType;
      this.winningLine = snapshot.winningLine ? snapshot.winningLine.map((p) => ({ ...p })) : null;
      this.winningLines = snapshot.winningLines
        ? snapshot.winningLines.map((line) => line.map((p) => ({ ...p })))
        : null;
      this.decisionDetail = snapshot.decisionDetail
        ? {
            reason: snapshot.decisionDetail.reason,
            counts: { ...snapshot.decisionDetail.counts },
            streaks: { ...snapshot.decisionDetail.streaks }
          }
        : null;
      if (snapshot.playerNames) {
        this.setPlayerNames(snapshot.playerNames);
      }
      this.logs = (snapshot.logs || []).map((l) => ({ ...l }));
      this.nextLogId = snapshot.nextLogId || (this.logs.length > 0 ? this.logs[this.logs.length - 1].id + 1 : 1);
      this.safeZone = { ...snapshot.safeZone };
      this.finalZone = snapshot.finalZone ? { ...snapshot.finalZone } : null;
      this.shrinkCount = snapshot.shrinkCount;
      this.turnsUntilShrink = snapshot.turnsUntilShrink;
      this.initialStones = snapshot.initialStones.map((s) => ({ ...s }));
      this.criticalThreats = (snapshot.criticalThreats || []).map((t) => ({
        r: t.r,
        c: t.c,
        players: t.players.slice()
      }));
      this.criticalThreatLines = (snapshot.criticalThreatLines || []).map((ln) => ({
        r1: ln.r1,
        c1: ln.c1,
        r2: ln.r2,
        c2: ln.c2,
        attacker: ln.attacker,
        target: ln.target ? { ...ln.target } : null
      }));
      this.defenseObligations = (snapshot.defenseObligations || []).map((ob) => ({
        attacker: ob.attacker,
        defender: ob.defender,
        target: { r: ob.target.r, c: ob.target.c },
        breached: ob.breached
      }));
      this.penaltyPlayer = snapshot.penaltyPlayer ?? null;
      this.boardItems = (snapshot.boardItems || []).map((it) => ({ ...it }));
      this.nextItemId = snapshot.nextItemId || 1;
      this.nextFogGhostId = snapshot.nextFogGhostId || 1;
      const heldRestored = {};
      const overclockRestored = {};
      const pList = [BLACK, WHITE, BLUE];
      for (let i = 0; i < pList.length; i++) {
        const p = pList[i];
        const h = snapshot.heldItems ? snapshot.heldItems[p] : null;
        heldRestored[p] = h ? { ...h } : null;
        const oc = snapshot.overclockItems ? snapshot.overclockItems[p] : null;
        overclockRestored[p] = oc ? { ...oc } : null;
      }
      this.heldItems = heldRestored;
      this.overclockItems = overclockRestored;
      this.barriers = (snapshot.barriers || []).map((b) => ({ ...b }));
      this.walls = (snapshot.walls || []).map((w) => ({ ...w }));
      this.nextWallId = snapshot.nextWallId || 1;
      this.stoneImmunities = (snapshot.stoneImmunities || []).map((s) => ({
        ...s,
        effects: s.effects ? s.effects.slice() : null
      }));
      this.sanctuaries = (snapshot.sanctuaries || []).map((s) => ({ ...s }));
      this.ownerZones = (snapshot.ownerZones || []).map((oz) => ({ ...oz }));
      this.bombs = (snapshot.bombs || []).map((b) => ({ ...b }));
      this.nextBombId = snapshot.nextBombId || 1;
      this.fakeStones = (snapshot.fakeStones || []).map((f) => ({ ...f }));
      this.nextFakeStoneId = snapshot.nextFakeStoneId || 1;
      this.mines = (snapshot.mines || []).map((m) => ({ ...m }));
      this.nextMineId = snapshot.nextMineId || 1;
      this.lightningRods = (snapshot.lightningRods || []).map((rod) => ({ ...rod }));
      this.nextLightningRodId = snapshot.nextLightningRodId || 1;
      this.lightningRod = snapshot.lightningRod ? { ...snapshot.lightningRod } : null;
      this._syncLightningRodCompat();
      this.thunderClouds = (snapshot.thunderClouds || []).map((tc) => ({ ...tc }));
      this.nextThunderCloudId = snapshot.nextThunderCloudId || 1;
      this.anchorStones = (snapshot.anchorStones || []).map((a) => ({ ...a }));
      this.nextAnchorId = snapshot.nextAnchorId || 1;
      this.smokeZones = (snapshot.smokeZones || []).map((sz) => ({ ...sz }));
      this.nextSmokeZoneId = snapshot.nextSmokeZoneId || 1;
      this.fogPeekPlayer = snapshot.fogPeekPlayer ?? null;
      this.peekedFogStones = Array.isArray(snapshot.peekedFogStones)
        ? snapshot.peekedFogStones.map((f) => ({ ...f }))
        : [];
      this.timeLocks = (snapshot.timeLocks || []).map((tl) => ({ ...tl }));
      this.nextTimeLockId = snapshot.nextTimeLockId || 1;
      this.guardianZones = (snapshot.guardianZones || []).map((gz) => ({ ...gz }));
      this.nextGuardianId = snapshot.nextGuardianId || 1;
      this.thornStones = (snapshot.thornStones || []).map((ts) => ({ ...ts }));
      this.nextThornId = snapshot.nextThornId || 1;
      this.destroyedStoneHistory = (snapshot.destroyedStoneHistory || []).map((h) => ({ ...h }));
      this.chainedGroups = (snapshot.chainedGroups || []).map((g) => ({
        ...g,
        cells: Array.isArray(g.cells) ? g.cells.map((pt) => ({ ...pt })) : []
      }));
      this.nextChainGroupId = snapshot.nextChainGroupId || 1;
      this.embers = (snapshot.embers || []).map((em) => ({ ...em }));
      this.nextEmberId = snapshot.nextEmberId || 1;
      this.mimicBoxes = (snapshot.mimicBoxes || []).map((mb) => ({ ...mb }));
      this.nextMimicBoxId = snapshot.nextMimicBoxId || 1;
      this.nextMimicGroupId = snapshot.nextMimicGroupId || 1;
      this.pendingMimicSpawns = (snapshot.pendingMimicSpawns || []).map((pm) => ({ ...pm }));
      this.nextPendingMimicId = snapshot.nextPendingMimicId || 1;
      this.calamityEffects = (snapshot.calamityEffects || []).map((ce) => ({ ...ce }));
      this.nextCalamityId = snapshot.nextCalamityId || 1;
      this.permanentFullImmunity = (snapshot.permanentFullImmunity || []).map((p) => ({ ...p }));
      this.lastStandImmunityTurns = {
        [BLACK]: snapshot.lastStandImmunityTurns ? (snapshot.lastStandImmunityTurns[BLACK] || 0) : 0,
        [WHITE]: snapshot.lastStandImmunityTurns ? (snapshot.lastStandImmunityTurns[WHITE] || 0) : 0,
        [BLUE]: snapshot.lastStandImmunityTurns ? (snapshot.lastStandImmunityTurns[BLUE] || 0) : 0
      };
      this.lastStandTimePenaltyRounds = {
        [BLACK]: snapshot.lastStandTimePenaltyRounds ? (snapshot.lastStandTimePenaltyRounds[BLACK] || 0) : 0,
        [WHITE]: snapshot.lastStandTimePenaltyRounds ? (snapshot.lastStandTimePenaltyRounds[WHITE] || 0) : 0,
        [BLUE]: snapshot.lastStandTimePenaltyRounds ? (snapshot.lastStandTimePenaltyRounds[BLUE] || 0) : 0
      };
      this._lastStandPenaltyStartTurn = {
        [BLACK]: snapshot._lastStandPenaltyStartTurn ? (snapshot._lastStandPenaltyStartTurn[BLACK] ?? -1) : -1,
        [WHITE]: snapshot._lastStandPenaltyStartTurn ? (snapshot._lastStandPenaltyStartTurn[WHITE] ?? -1) : -1,
        [BLUE]: snapshot._lastStandPenaltyStartTurn ? (snapshot._lastStandPenaltyStartTurn[BLUE] ?? -1) : -1
      };
      this.skipNextTurnPlayers = {
        [BLACK]: Boolean(snapshot.skipNextTurnPlayers && snapshot.skipNextTurnPlayers[BLACK]),
        [WHITE]: Boolean(snapshot.skipNextTurnPlayers && snapshot.skipNextTurnPlayers[WHITE]),
        [BLUE]: Boolean(snapshot.skipNextTurnPlayers && snapshot.skipNextTurnPlayers[BLUE])
      };
      this.crownStones = (snapshot.crownStones || []).map((cs) => ({ ...cs }));
      this.nextCrownStoneId = snapshot.nextCrownStoneId || 1;
      this.crownStone = snapshot.crownStone ? { ...snapshot.crownStone } : null;
      this._syncCrownStoneCompat();
      this.fourInARowWin = {
        [BLACK]: Boolean(snapshot.fourInARowWin && snapshot.fourInARowWin[BLACK]),
        [WHITE]: Boolean(snapshot.fourInARowWin && snapshot.fourInARowWin[WHITE]),
        [BLUE]: Boolean(snapshot.fourInARowWin && snapshot.fourInARowWin[BLUE])
      };
      this.pendingBonusPlacements = snapshot.pendingBonusPlacements ? { ...snapshot.pendingBonusPlacements } : null;
      this.bonusPlacementQueue = (snapshot.bonusPlacementQueue || []).map((b) => ({ ...b }));
      this._turnCrownEvents = [];
      this._turnCombatTriggers = [];
      this.turnTimeBonuses = {
        [BLACK]: snapshot.turnTimeBonuses && snapshot.turnTimeBonuses[BLACK] ? { ...snapshot.turnTimeBonuses[BLACK] } : null,
        [WHITE]: snapshot.turnTimeBonuses && snapshot.turnTimeBonuses[WHITE] ? { ...snapshot.turnTimeBonuses[WHITE] } : null,
        [BLUE]: snapshot.turnTimeBonuses && snapshot.turnTimeBonuses[BLUE] ? { ...snapshot.turnTimeBonuses[BLUE] } : null
      };
      this.turnTimePenalties = {
        [BLACK]: snapshot.turnTimePenalties && snapshot.turnTimePenalties[BLACK] ? { ...snapshot.turnTimePenalties[BLACK] } : null,
        [WHITE]: snapshot.turnTimePenalties && snapshot.turnTimePenalties[WHITE] ? { ...snapshot.turnTimePenalties[WHITE] } : null,
        [BLUE]: snapshot.turnTimePenalties && snapshot.turnTimePenalties[BLUE] ? { ...snapshot.turnTimePenalties[BLUE] } : null
      };
      this.traitNextTurnBonusSec = {
        [BLACK]: snapshot.traitNextTurnBonusSec && snapshot.traitNextTurnBonusSec[BLACK] ? { ...snapshot.traitNextTurnBonusSec[BLACK] } : null,
        [WHITE]: snapshot.traitNextTurnBonusSec && snapshot.traitNextTurnBonusSec[WHITE] ? { ...snapshot.traitNextTurnBonusSec[WHITE] } : null,
        [BLUE]: snapshot.traitNextTurnBonusSec && snapshot.traitNextTurnBonusSec[BLUE] ? { ...snapshot.traitNextTurnBonusSec[BLUE] } : null
      };
      this.traitsEnabled = snapshot.traitsEnabled !== undefined ? Boolean(snapshot.traitsEnabled) : true;
      this.playerTraits = {
        [BLACK]: snapshot.playerTraits ? (snapshot.playerTraits[BLACK] || null) : null,
        [WHITE]: snapshot.playerTraits ? (snapshot.playerTraits[WHITE] || null) : null,
        [BLUE]: snapshot.playerTraits ? (snapshot.playerTraits[BLUE] || null) : null
      };
      this.traitStates = {
        [BLACK]: snapshot.traitStates && snapshot.traitStates[BLACK] ? { ...createInitialTraitState(), ...snapshot.traitStates[BLACK] } : createInitialTraitState(),
        [WHITE]: snapshot.traitStates && snapshot.traitStates[WHITE] ? { ...createInitialTraitState(), ...snapshot.traitStates[WHITE] } : createInitialTraitState(),
        [BLUE]: snapshot.traitStates && snapshot.traitStates[BLUE] ? { ...createInitialTraitState(), ...snapshot.traitStates[BLUE] } : createInitialTraitState()
      };
      this._turnTraitEvents = [];
      this.recentUsedItems = (snapshot.recentUsedItems || []).map((entry) => ({ ...entry }));
      if (snapshot.matchId) this.matchId = snapshot.matchId;
      if (typeof snapshot.matchStartedAt === 'number') this.matchStartedAt = snapshot.matchStartedAt;
      if (snapshot.matchStats) {
        this.matchStats = {
          itemsUsedTotal: snapshot.matchStats.itemsUsedTotal || 0,
          itemsUsedByType: { ...(snapshot.matchStats.itemsUsedByType || {}) },
          itemsUsedByPlayer: { ...(snapshot.matchStats.itemsUsedByPlayer || {}) },
          overclockUsedCount: snapshot.matchStats.overclockUsedCount || 0,
          mapTriggersCount: snapshot.matchStats.mapTriggersCount || 0
        };
      }
      this.forcedTargets = Array.isArray(snapshot.forcedTargets)
        ? snapshot.forcedTargets.map((ft) => ({ ...ft }))
        : (snapshot.forcedTarget ? [{ ...snapshot.forcedTarget }] : []);
      this.forcedTarget = snapshot.forcedTarget ? { ...snapshot.forcedTarget } : null;
      this._syncLegacyForcedTarget();
      this.mutantStones = (snapshot.mutantStones || []).map((m) => ({ ...m }));
      this.nextMutantId = snapshot.nextMutantId || 1;
      this.tempStones = (snapshot.tempStones || []).map((t) => ({ ...t }));
      this.nextTempStoneId = snapshot.nextTempStoneId || 1;
      this.burnedCells = (snapshot.burnedCells || []).map((b) => ({ ...b }));
      this.mapOption = snapshot.mapOption && MAP_SELECT_IDS.includes(snapshot.mapOption) ? snapshot.mapOption : 'random';
      this.mapId = snapshot.mapId || 'none';
      this.mapState = snapshot.mapState
        ? {
            forecast: snapshot.mapState.forecast ? JSON.parse(JSON.stringify(snapshot.mapState.forecast)) : null,
            sootMarks: (snapshot.mapState.sootMarks || []).map((s) => ({ ...s })),
            fogZone: snapshot.mapState.fogZone ? { ...snapshot.mapState.fogZone } : null,
            fogHiddenStones: (snapshot.mapState.fogHiddenStones || []).map((f) => ({ ...f })),
            fogGhostStones: (snapshot.mapState.fogGhostStones || []).map((g) => ({
              ...g,
              sourceCell: g && g.sourceCell ? { ...g.sourceCell } : null
            })),
            lavaTiles: (snapshot.mapState.lavaTiles || []).map((l) => ({ ...l })),
            turnsUntilNextForecast: snapshot.mapState.turnsUntilNextForecast ?? null,
            turnsUntilNextTrigger: snapshot.mapState.turnsUntilNextTrigger ?? null
          }
        : {
            forecast: null,
            sootMarks: [],
            fogZone: null,
            fogHiddenStones: [],
            fogGhostStones: [],
            lavaTiles: [],
            turnsUntilNextForecast: null,
            turnsUntilNextTrigger: null
          };
      this.lastMapEvent = snapshot.lastMapEvent ? JSON.parse(JSON.stringify(snapshot.lastMapEvent)) : null;
      this.pendingItem = snapshot.pendingItem
        ? {
            type: snapshot.pendingItem.type,
            player: snapshot.pendingItem.player,
            triggerPos: snapshot.pendingItem.triggerPos ? { ...snapshot.pendingItem.triggerPos } : null,
            step: snapshot.pendingItem.step,
            selectedOwn: snapshot.pendingItem.selectedOwn ? { ...snapshot.pendingItem.selectedOwn } : null,
            selectedAnchor: snapshot.pendingItem.selectedAnchor ? { ...snapshot.pendingItem.selectedAnchor } : null,
            selectedFirstForce: snapshot.pendingItem.selectedFirstForce
              ? { ...snapshot.pendingItem.selectedFirstForce }
              : null,
            selectedFirstCell: snapshot.pendingItem.selectedFirstCell
              ? { ...snapshot.pendingItem.selectedFirstCell }
              : null,
            selectedWallCells: Array.isArray(snapshot.pendingItem.selectedWallCells)
              ? snapshot.pendingItem.selectedWallCells.map((p) => ({ ...p }))
              : [],
            selectedFakeCells: Array.isArray(snapshot.pendingItem.selectedFakeCells)
              ? snapshot.pendingItem.selectedFakeCells.map((p) => ({ ...p }))
              : [],
            isRealStep: Boolean(snapshot.pendingItem.isRealStep),
            selectedCenter: snapshot.pendingItem.selectedCenter
              ? { ...snapshot.pendingItem.selectedCenter }
              : null,
            selectedAxis: snapshot.pendingItem.selectedAxis || null,
            selectedStone: snapshot.pendingItem.selectedStone
              ? { ...snapshot.pendingItem.selectedStone }
              : null,
            selectedTimeLockCells: Array.isArray(snapshot.pendingItem.selectedTimeLockCells)
              ? snapshot.pendingItem.selectedTimeLockCells.map((p) => ({ ...p }))
              : [],
            selectedChainCells: Array.isArray(snapshot.pendingItem.selectedChainCells)
              ? snapshot.pendingItem.selectedChainCells.map((p) => ({ ...p }))
              : [],
            selectedMimicCells: Array.isArray(snapshot.pendingItem.selectedMimicCells)
              ? snapshot.pendingItem.selectedMimicCells.map((p) => ({ ...p }))
              : [],
            isMimicFakeStep: Boolean(snapshot.pendingItem.isMimicFakeStep),
            mimicLatentMode: Boolean(snapshot.pendingItem.mimicLatentMode),
            selectedSlideStone: snapshot.pendingItem.selectedSlideStone
              ? { ...snapshot.pendingItem.selectedSlideStone }
              : null,
            selectedSacrificeCells: Array.isArray(snapshot.pendingItem.selectedSacrificeCells)
              ? snapshot.pendingItem.selectedSacrificeCells.map((p) => ({ ...p }))
              : [],
            selectedProtectCells: Array.isArray(snapshot.pendingItem.selectedProtectCells)
              ? snapshot.pendingItem.selectedProtectCells.map((p) => ({ ...p }))
              : [],
            bloodOathStage: snapshot.pendingItem.bloodOathStage || null,
            selectedAssassinateCells: Array.isArray(snapshot.pendingItem.selectedAssassinateCells)
              ? snapshot.pendingItem.selectedAssassinateCells.map((p) => ({ ...p }))
              : [],
            cataclysmShuffled: Boolean(snapshot.pendingItem.cataclysmShuffled),
            cataclysmAnimatedInStep1: Boolean(snapshot.pendingItem.cataclysmAnimatedInStep1),
            cataclysmCenter: snapshot.pendingItem.cataclysmCenter ? { ...snapshot.pendingItem.cataclysmCenter } : null,
            cataclysmMoves: Array.isArray(snapshot.pendingItem.cataclysmMoves)
              ? snapshot.pendingItem.cataclysmMoves.map((mv) => ({ from: { ...mv.from }, to: { ...mv.to }, stone: mv.stone }))
              : [],
            selectedNudgeStone: snapshot.pendingItem.selectedNudgeStone ? { ...snapshot.pendingItem.selectedNudgeStone } : null,
            telekinesisMoves: Array.isArray(snapshot.pendingItem.telekinesisMoves)
              ? snapshot.pendingItem.telekinesisMoves.map((mv) => ({
                  from: { ...mv.from },
                  to: { ...mv.to },
                  stone: mv.stone
                }))
              : [],
            validTargets: (snapshot.pendingItem.validTargets || []).map((t) => ({ ...t })),
            stepOptions: Array.isArray(snapshot.pendingItem.stepOptions)
              ? snapshot.pendingItem.stepOptions.map((o) => ({ ...o }))
              : null,
            fromHeld: Boolean(snapshot.pendingItem.fromHeld),
            sourceSlot: snapshot.pendingItem.sourceSlot || 'normal',
            overclocked: Boolean(snapshot.pendingItem.overclocked),
            bonusFreeAction: Boolean(snapshot.pendingItem.bonusFreeAction),
            copiedFrom: snapshot.pendingItem.copiedFrom || null,
            stolenFrom: snapshot.pendingItem.stolenFrom ? { ...snapshot.pendingItem.stolenFrom } : null,
            stolenFallback: Boolean(snapshot.pendingItem.stolenFallback)
          }
        : null;
      this.lastItemEvent = snapshot.lastItemEvent
        ? {
            ...snapshot.lastItemEvent,
            triggerPos: snapshot.lastItemEvent.triggerPos ? { ...snapshot.lastItemEvent.triggerPos } : null,
            detail: snapshot.lastItemEvent.detail ? JSON.parse(JSON.stringify(snapshot.lastItemEvent.detail)) : null,
            spawnedItem: snapshot.lastItemEvent.spawnedItem ? { ...snapshot.lastItemEvent.spawnedItem } : null
          }
        : null;
      this.lastShrinkEvent = snapshot.lastShrinkEvent
        ? {
            shrinkCount: snapshot.lastShrinkEvent.shrinkCount,
            shrunkSide: snapshot.lastShrinkEvent.shrunkSide || null,
            safeZone: { ...snapshot.lastShrinkEvent.safeZone },
            deactivatedCount: snapshot.lastShrinkEvent.deactivatedCount,
            removedStones: (snapshot.lastShrinkEvent.removedStones || []).map((s) => ({ ...s })),
            jokerSpawned: snapshot.lastShrinkEvent.jokerSpawned ? { ...snapshot.lastShrinkEvent.jokerSpawned } : null,
            gearRotation: snapshot.lastShrinkEvent.gearRotation
              ? {
                  center: { ...snapshot.lastShrinkEvent.gearRotation.center },
                  movedCount: snapshot.lastShrinkEvent.gearRotation.movedCount,
                  beforeCells: (snapshot.lastShrinkEvent.gearRotation.beforeCells || []).map((cell) => ({ ...cell }))
                }
              : null
          }
        : null;
    }

    exportState() {
      const state = this.cloneState();
      // Blind zone invariant: never expose hidden finalZone
      delete state.finalZone;
      state.balanceActive = this.isBalanceActive();
      state.itemPhase = this.getItemPhase();
      state.canShrinkFurther = this.canShrinkSafeZone();
      state.expiringStones = this.getExpiringStones();
      state.jokerCount = this.getJokerCountInSafeZone();
      state.mutantCount = this.mutantStones.length;
      state.gearCenter = this.getGearCenter();
      state.canUndo = this.undoStack.length > 0;
      const activeTimerPlayer = this.pendingBonusPlacements
        ? this.pendingBonusPlacements.player
        : (this.pendingItem ? this.pendingItem.player : this.currentPlayer);
      state.turnTimeLimitSec = this.getTurnTimeLimitSec(activeTimerPlayer);
      state.validBonusTargets = this.pendingBonusPlacements ? this.getValidBonusPlacementTargets() : [];
      state.overclockChargeTurns = this.getOverclockChargeTurns(this.currentPlayer);
      state.overclockChargeTurnsByPlayer = {
        [BLACK]: this.getOverclockChargeTurns(BLACK),
        [WHITE]: this.getOverclockChargeTurns(WHITE),
        [BLUE]: this.getOverclockChargeTurns(BLUE)
      };
      return state;
    }

    isRenjuBlackTurn(player = this.currentPlayer) {
      return this.playerCount === 2 && this.renjuRule && player === BLACK;
    }

    _matchesRealPlayer(r, c, player) {
      if (!this.isInSafeZone(r, c)) return false;
      if (this.isFakeStone(r, c)) return false;
      return this._matchesPlayer(this.board[r][c], player);
    }

    _collectLine(r, c, dr, dc, player) {
      if (this.isFakeStone(r, c)) return [];
      const cells = [];
      let rr = r - dr;
      let cc = c - dc;
      while (this._matchesRealPlayer(rr, cc, player)) {
        cells.unshift({ r: rr, c: cc });
        rr -= dr;
        cc -= dc;
      }
      cells.push({ r, c });
      rr = r + dr;
      cc = c + dc;
      while (this._matchesRealPlayer(rr, cc, player)) {
        cells.push({ r: rr, c: cc });
        rr += dr;
        cc += dc;
      }
      return cells;
    }

    _countContiguousLength(r, c, dr, dc, player) {
      if (this.isFakeStone(r, c)) return 0;
      let count = 1;
      let rr = r - dr;
      let cc = c - dc;
      while (this._matchesRealPlayer(rr, cc, player)) {
        count++;
        rr -= dr;
        cc -= dc;
      }
      rr = r + dr;
      cc = c + dc;
      while (this._matchesRealPlayer(rr, cc, player)) {
        count++;
        rr += dr;
        cc += dc;
      }
      return count;
    }

    checkWinAt(r, c, player = this.board[r][c]) {
      if (!this.isInSafeZone(r, c) || player === EMPTY || player === JOKER || player === WALL || this.isFakeStone(r, c)) {
        return { won: false, line: null };
      }
      const exactFiveOnly = this.isRenjuBlackTurn(player);
      const winLen = (!exactFiveOnly && this.isBalanceActive() && this.fourInARowWin && this.fourInARowWin[player])
        ? 4
        : 5;
      for (let d = 0; d < DIRECTIONS.length; d++) {
        const [dr, dc] = DIRECTIONS[d];
        const line = this._collectLine(r, c, dr, dc, player);
        if (exactFiveOnly ? line.length === 5 : line.length >= winLen) {
          return { won: true, line, isFourWin: winLen === 4 && line.length === 4 };
        }
      }
      return { won: false, line: null };
    }

    checkDoubleFourAt(r, c, player = this.board[r][c]) {
      if (
        !this.isBalanceActive() ||
        !this.isInSafeZone(r, c) ||
        player === EMPTY ||
        player === JOKER ||
        player === WALL ||
        this.isFakeStone(r, c)
      ) {
        return { won: false, lines: null, stones: null };
      }

      const threateningLines = [];
      for (let d = 0; d < DIRECTIONS.length; d++) {
        const [dr, dc] = DIRECTIONS[d];
        let completingCell = null;
        let completedLine = null;

        for (let offset = -4; offset <= 4; offset++) {
          if (offset === 0) continue;
          const er = r + dr * offset;
          const ec = c + dc * offset;
          if (!this.isInSafeZone(er, ec) || this.board[er][ec] !== EMPTY) continue;

          this.board[er][ec] = player;
          const len = this._countContiguousLength(r, c, dr, dc, player);
          if (len >= 5) {
            completingCell = { r: er, c: ec };
            completedLine = this._collectLine(r, c, dr, dc, player);
          }
          this.board[er][ec] = EMPTY;
          if (completingCell) break;
        }

        if (completingCell && completedLine) {
          const actualStones = completedLine.filter(
            (pt) => !(pt.r === completingCell.r && pt.c === completingCell.c)
          );
          threateningLines.push(actualStones);
        }
      }

      if (threateningLines.length >= 2) {
        const seen = new Set();
        const mergedStones = [];
        for (let i = 0; i < threateningLines.length; i++) {
          const line = threateningLines[i];
          for (let j = 0; j < line.length; j++) {
            const pt = line[j];
            const key = pt.r * this.boardSize + pt.c;
            if (!seen.has(key)) {
              seen.add(key);
              mergedStones.push(pt);
            }
          }
        }
        return { won: true, lines: threateningLines, stones: mergedStones };
      }

      return { won: false, lines: null, stones: null };
    }

    _countFoursInDirection(r, c, dr, dc) {
      // Assumes this.board[r][c] is already temporarily set to BLACK.
      const completionOffsets = [];
      for (let offset = -4; offset <= 4; offset++) {
        if (offset === 0) continue;
        const rr = r + dr * offset;
        const cc = c + dc * offset;
        if (!this.inBounds(rr, cc) || this.board[rr][cc] !== EMPTY) continue;

        this.board[rr][cc] = BLACK;
        const len = this._countContiguousLength(r, c, dr, dc, BLACK);
        this.board[rr][cc] = EMPTY;

        if (len === 5) {
          completionOffsets.push(offset);
        }
      }

      if (completionOffsets.length <= 1) {
        return completionOffsets.length;
      }

      // If two completion points bound the exact same contiguous 4-stone block (_XXXX_),
      // it is a single Open Four (counts as 1 four, not 2).
      if (completionOffsets.length === 2 && completionOffsets[1] - completionOffsets[0] === 5) {
        let allBlackBetween = true;
        for (let step = completionOffsets[0] + 1; step < completionOffsets[1]; step++) {
          const rr = r + dr * step;
          const cc = c + dc * step;
          if (!this.inBounds(rr, cc) || this.board[rr][cc] !== BLACK) {
            allBlackBetween = false;
            break;
          }
        }
        if (allBlackBetween) {
          return 1;
        }
      }

      return completionOffsets.length;
    }

    _hasOpenThreeInDirection(r, c, dr, dc, depth) {
      // Assumes this.board[r][c] is already temporarily set to BLACK.
      for (let offset = -4; offset <= 4; offset++) {
        if (offset === 0) continue;
        const er = r + dr * offset;
        const ec = c + dc * offset;
        if (!this.inBounds(er, ec) || this.board[er][ec] !== EMPTY) continue;

        this.board[er][ec] = BLACK;
        const block = this._collectLine(r, c, dr, dc, BLACK);
        let formsOpenFour = false;

        if (block.length === 4) {
          // Verify both (r, c) and (er, ec) belong to this 4-stone block
          let containsExtension = false;
          for (let i = 0; i < block.length; i++) {
            if (block[i].r === er && block[i].c === ec) {
              containsExtension = true;
              break;
            }
          }
          if (containsExtension) {
            const leftR = block[0].r - dr;
            const leftC = block[0].c - dc;
            const rightR = block[3].r + dr;
            const rightC = block[3].c + dc;
            const leftOuterR = leftR - dr;
            const leftOuterC = leftC - dc;
            const rightOuterR = rightR + dr;
            const rightOuterC = rightC + dc;

            const leftOpen = this.inBounds(leftR, leftC) && this.board[leftR][leftC] === EMPTY &&
              (!this.inBounds(leftOuterR, leftOuterC) || this.board[leftOuterR][leftOuterC] !== BLACK);
            const rightOpen = this.inBounds(rightR, rightC) && this.board[rightR][rightC] === EMPTY &&
              (!this.inBounds(rightOuterR, rightOuterC) || this.board[rightOuterR][rightOuterC] !== BLACK);

            if (leftOpen && rightOpen) {
              formsOpenFour = true;
            }
          }
        }

        this.board[er][ec] = EMPTY;

        if (formsOpenFour) {
          const extensionCheck = this.isForbiddenMove(er, ec, depth + 1);
          if (!extensionCheck.forbidden) {
            return true;
          }
        }
      }
      return false;
    }

    isForbiddenMove(r, c, depth = 0) {
      if (!this.isRenjuBlackTurn(this.currentPlayer)) {
        return { forbidden: false, reason: null };
      }
      if (!this.inBounds(r, c) || this.board[r][c] !== EMPTY) {
        return { forbidden: false, reason: null };
      }
      if (depth > 4) {
        return { forbidden: false, reason: null };
      }

      this.board[r][c] = BLACK;

      try {
        // Rule 1: Exact 5 in a row beats any forbidden pattern
        let hasExactFive = false;
        let hasOverline = false;
        for (let d = 0; d < DIRECTIONS.length; d++) {
          const [dr, dc] = DIRECTIONS[d];
          const len = this._countContiguousLength(r, c, dr, dc, BLACK);
          if (len === 5) {
            hasExactFive = true;
            break;
          }
          if (len >= 6) {
            hasOverline = true;
          }
        }

        if (hasExactFive) {
          return { forbidden: false, reason: null };
        }
        if (hasOverline) {
          return { forbidden: true, reason: 'overline' };
        }

        // Rule 2: Double-Four (4-4)
        let fourCount = 0;
        for (let d = 0; d < DIRECTIONS.length; d++) {
          const [dr, dc] = DIRECTIONS[d];
          fourCount += this._countFoursInDirection(r, c, dr, dc);
          if (fourCount >= 2) {
            return { forbidden: true, reason: 'double_four' };
          }
        }

        // Rule 3: Double-Three (3-3)
        let openThreeCount = 0;
        for (let d = 0; d < DIRECTIONS.length; d++) {
          const [dr, dc] = DIRECTIONS[d];
          if (this._hasOpenThreeInDirection(r, c, dr, dc, depth)) {
            openThreeCount++;
            if (openThreeCount >= 2) {
              return { forbidden: true, reason: 'double_three' };
            }
          }
        }

        return { forbidden: false, reason: null };
      } finally {
        this.board[r][c] = EMPTY;
      }
    }

    _hasNearbyBlackStones(r, c, radius = 4, minCount = 2) {
      let count = 0;
      const rMin = Math.max(0, r - radius);
      const rMax = Math.min(this.boardSize - 1, r + radius);
      const cMin = Math.max(0, c - radius);
      const cMax = Math.min(this.boardSize - 1, c + radius);
      for (let rr = rMin; rr <= rMax; rr++) {
        for (let cc = cMin; cc <= cMax; cc++) {
          if (this.board[rr][cc] === BLACK) {
            count++;
            if (count >= minCount) return true;
          }
        }
      }
      return false;
    }

    getForbiddenMoves() {
      if (this.gameOver || !this.isRenjuBlackTurn(this.currentPlayer)) {
        return [];
      }
      const forbiddenList = [];
      for (let r = 0; r < this.boardSize; r++) {
        for (let c = 0; c < this.boardSize; c++) {
          if (this.board[r][c] !== EMPTY) continue;
          if (!this._hasNearbyBlackStones(r, c, 4, 2)) continue;
          const check = this.isForbiddenMove(r, c);
          if (check.forbidden) {
            forbiddenList.push({ r, c, reason: check.reason });
          }
        }
      }
      return forbiddenList;
    }

    canPlace(r, c) {
      if (this.gameOver) {
        return { ok: false, reason: 'game_over' };
      }
      if (this.pendingItem) {
        return { ok: false, reason: 'pending_item' };
      }
      if (this.pendingBonusPlacements) {
        return { ok: false, reason: 'pending_bonus_placement' };
      }
      if (!this.inBounds(r, c)) {
        return { ok: false, reason: 'out_of_bounds' };
      }
      if (!this.isInSafeZone(r, c)) {
        return { ok: false, reason: 'outside_safe_zone' };
      }
      if (this.board[r][c] !== EMPTY || this.isFogGhostAt(r, c)) {
        return { ok: false, reason: 'occupied' };
      }
      if (this.isBarrier(r, c)) {
        return { ok: false, reason: 'barrier' };
      }
      if (this.isLavaTile(r, c)) {
        return { ok: false, reason: 'lava' };
      }
      if (this.getEmberAt(r, c)) {
        return { ok: false, reason: 'ember' };
      }
      if (this.isBurned(r, c)) {
        return { ok: false, reason: 'burned' };
      }
      if (this.isBlockedByOwnerZone(r, c, this.currentPlayer)) {
        return { ok: false, reason: 'owner_zone' };
      }
      const myForced = this.getForcedTargetForPlayer(this.currentPlayer);
      if (myForced && (r !== myForced.r || c !== myForced.c)) {
        return { ok: false, reason: 'forced_target' };
      }
      if (
        !myForced &&
        this.forcedTargets &&
        this.forcedTargets.some((ft) => ft.r === r && ft.c === c && ft.targetPlayer !== this.currentPlayer)
      ) {
        return { ok: false, reason: 'reserved_forced_target' };
      }
      const forbidden = this.isForbiddenMove(r, c);
      if (forbidden.forbidden) {
        return { ok: false, reason: `forbidden_${forbidden.reason}` };
      }
      return { ok: true, reason: null };
    }

    _hasAnyLegalMoveFor(player) {
      const savedPlayer = this.currentPlayer;
      this.currentPlayer = player;
      const myForced = this.getForcedTargetForPlayer(player);
      try {
        for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
          for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
            if (this.board[r][c] !== EMPTY || this.isFogGhostAt(r, c)) continue;
            if (this.isBarrier(r, c) || this.isBurned(r, c)) continue;
            if (this.isBlockedByOwnerZone(r, c, player)) continue;
            if (myForced && (r !== myForced.r || c !== myForced.c)) {
              continue;
            }
            if (
              !myForced &&
              this.forcedTargets &&
              this.forcedTargets.some((ft) => ft.r === r && ft.c === c && ft.targetPlayer !== player)
            ) {
              continue;
            }
            if (!this.isForbiddenMove(r, c).forbidden) {
              return true;
            }
          }
        }
        return false;
      } finally {
        this.currentPlayer = savedPlayer;
      }
    }

    findCriticalWinningCells(player) {
      if (!this.isBalanceActive() || this.gameOver) return [];
      const cells = [];
      for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
        for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
          if (this.board[r][c] !== EMPTY) continue;

          // A cell cannot complete a 5-in-a-row unless at least one 8-neighbor matches player
          let hasNeighbor = false;
          const rMin = Math.max(this.safeZone.minRow, r - 1);
          const rMax = Math.min(this.safeZone.maxRow, r + 1);
          const cMin = Math.max(this.safeZone.minCol, c - 1);
          const cMax = Math.min(this.safeZone.maxCol, c + 1);
          for (let rr = rMin; rr <= rMax && !hasNeighbor; rr++) {
            for (let cc = cMin; cc <= cMax; cc++) {
              if (rr === r && cc === c) continue;
              if (this._matchesPlayer(this.board[rr][cc], player)) {
                hasNeighbor = true;
                break;
              }
            }
          }
          if (!hasNeighbor) continue;

          this.board[r][c] = player;
          const won = this.checkWinAt(r, c, player).won;
          this.board[r][c] = EMPTY;

          if (won) {
            cells.push({ r, c });
          }
        }
      }
      return cells;
    }

    refreshCriticalThreats() {
      this.criticalThreats = [];
      this.criticalThreatLines = [];
      return this.criticalThreats;
    }

    _updateDefenseObligationsForMove(_movingPlayer) {
      this.defenseObligations = [];
    }

    _revalidateDefenseObligations() {
      this.defenseObligations = [];
    }

    _computeLongestStreakInSafeZone(player) {
      let maxStreak = 0;
      for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
        for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
          if (this.board[r][c] !== player) continue;
          if (maxStreak < 1) maxStreak = 1;
          for (let d = 0; d < DIRECTIONS.length; d++) {
            const [dr, dc] = DIRECTIONS[d];
            const len = this._countContiguousLength(r, c, dr, dc, player);
            if (len > maxStreak) maxStreak = len;
          }
        }
      }
      return maxStreak;
    }

    _resolveSpaceExhaustion() {
      const players = this.getPlayers();
      const counts = {};
      const streaks = {};

      for (let i = 0; i < players.length; i++) {
        const p = players[i];
        counts[p] = 0;
      }

      for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
        for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
          const v = this.board[r][c];
          if (counts[v] !== undefined) {
            counts[v] += 1;
          }
        }
      }

      for (let i = 0; i < players.length; i++) {
        const p = players[i];
        streaks[p] = this._computeLongestStreakInSafeZone(p);
      }

      // 1. Most surviving stones in safeZone
      let maxCount = -1;
      for (let i = 0; i < players.length; i++) {
        if (counts[players[i]] > maxCount) maxCount = counts[players[i]];
      }
      const topCountPlayers = players.filter((p) => counts[p] === maxCount);

      if (topCountPlayers.length === 1) {
        this.gameOver = true;
        this._clearAllFogAndGhosts();
        this.winner = topCountPlayers[0];
        this.winType = 'decision';
        this.winningLine = null;
        this.winningLines = null;
        this.decisionDetail = { reason: 'stones', counts, streaks };
        return;
      }

      // 2. Longest contiguous streak among tied players
      let maxStreak = -1;
      for (let i = 0; i < topCountPlayers.length; i++) {
        const p = topCountPlayers[i];
        if (streaks[p] > maxStreak) maxStreak = streaks[p];
      }
      const topStreakPlayers = topCountPlayers.filter((p) => streaks[p] === maxStreak);

      if (topStreakPlayers.length === 1) {
        this.gameOver = true;
        this._clearAllFogAndGhosts();
        this.winner = topStreakPlayers[0];
        this.winType = 'decision';
        this.winningLine = null;
        this.winningLines = null;
        this.decisionDetail = { reason: 'streak', counts, streaks };
        return;
      }

      // 3. Complete tie -> Draw
      this.gameOver = true;
      this._clearAllFogAndGhosts();
      this.winner = null;
      this.winType = 'draw';
      this.winningLine = null;
      this.winningLines = null;
      this.decisionDetail = { reason: 'draw', counts, streaks };
    }

    _wouldCauseInstantWin(r, c, player) {
      return this.checkWinAt(r, c, player).won || this.checkDoubleFourAt(r, c, player).won;
    }

    _hasMatchingWithin2(r, c, player) {
      const rMin = Math.max(this.safeZone.minRow, r - 2);
      const rMax = Math.min(this.safeZone.maxRow, r + 2);
      const cMin = Math.max(this.safeZone.minCol, c - 2);
      const cMax = Math.min(this.safeZone.maxCol, c + 2);
      for (let rr = rMin; rr <= rMax; rr++) {
        for (let cc = cMin; cc <= cMax; cc++) {
          if (rr === r && cc === c) continue;
          const v = this.board[rr][cc];
          if (v === player || v === JOKER) {
            return true;
          }
        }
      }
      return false;
    }

    _buildNearbyMatchMasks(players) {
      const n = this.boardSize;
      const masks = {};
      for (let i = 0; i < players.length; i++) {
        masks[players[i]] = new Uint8Array(n * n);
      }
      const minR = this.safeZone.minRow;
      const maxR = this.safeZone.maxRow;
      const minC = this.safeZone.minCol;
      const maxC = this.safeZone.maxCol;

      const markNeighbors = (mask, r, c) => {
        const rrMin = Math.max(minR, r - 2);
        const rrMax = Math.min(maxR, r + 2);
        const ccMin = Math.max(minC, c - 2);
        const ccMax = Math.min(maxC, c + 2);
        for (let rr = rrMin; rr <= rrMax; rr++) {
          const base = rr * n;
          for (let cc = ccMin; cc <= ccMax; cc++) {
            if (rr === r && cc === c) continue;
            mask[base + cc] = 1;
          }
        }
      };

      for (let r = minR; r <= maxR; r++) {
        for (let c = minC; c <= maxC; c++) {
          const v = this.board[r][c];
          if (v === EMPTY) continue;
          if (v === JOKER) {
            for (let i = 0; i < players.length; i++) {
              markNeighbors(masks[players[i]], r, c);
            }
          } else if (masks[v]) {
            markNeighbors(masks[v], r, c);
          }
        }
      }
      return masks;
    }

    getValidSwapPairs(player, fixedOwn = null) {
      if (!this.isBalanceActive()) return [];
      const n = this.boardSize;
      const players = this.getPlayers();
      const ownStones = [];
      const oppStones = [];

      if (fixedOwn) {
        if (!this.isInSafeZone(fixedOwn.r, fixedOwn.c)) return [];
        if (this.board[fixedOwn.r][fixedOwn.c] !== player || this.isStoneImmuneTo(fixedOwn.r, fixedOwn.c, 'swap')) {
          return [];
        }
        ownStones.push({ r: fixedOwn.r, c: fixedOwn.c, player });
      }

      for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
        for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
          const v = this.board[r][c];
          if (v === EMPTY || this.isStoneImmuneTo(r, c, 'swap')) continue;
          if (v === player) {
            if (!fixedOwn) ownStones.push({ r, c, player: v });
          } else {
            if (this.isStoneHiddenByFogFor(r, c, player)) continue;
            oppStones.push({ r, c, player: v });
          }
        }
      }

      if (ownStones.length === 0 || oppStones.length === 0) return [];

      const masks = this._buildNearbyMatchMasks(players);
      const ownPlayerMask = masks[player];
      const pairs = [];

      for (let i = 0; i < ownStones.length; i++) {
        const own = ownStones[i];
        const ownIdx = own.r * n + own.c;
        for (let j = 0; j < oppStones.length; j++) {
          const opp = oppStones[j];
          const oppIdx = opp.r * n + opp.c;
          const checkOpp = masks[opp.player][ownIdx] === 1;
          const checkOwn = ownPlayerMask[oppIdx] === 1;

          if (!checkOpp && !checkOwn) {
            pairs.push({ own: { r: own.r, c: own.c }, opp: { r: opp.r, c: opp.c, player: opp.player } });
            continue;
          }

          this.board[own.r][own.c] = opp.player;
          this.board[opp.r][opp.c] = player;

          const oppWon = checkOpp && this._wouldCauseInstantWin(own.r, own.c, opp.player);
          const ownWon = !oppWon && checkOwn && this._wouldCauseInstantWin(opp.r, opp.c, player);

          this.board[own.r][own.c] = player;
          this.board[opp.r][opp.c] = opp.player;

          if (!oppWon && !ownWon) {
            pairs.push({ own: { r: own.r, c: own.c }, opp: { r: opp.r, c: opp.c, player: opp.player } });
          }
        }
      }
      return pairs;
    }

    getChainInfectAffected(r, c, player, overclocked = false) {
      if (!this.isBalanceActive() || !this.isInSafeZone(r, c)) return [];
      const targetColor = this.board[r][c];
      if (
        targetColor === EMPTY ||
        targetColor === player ||
        targetColor === JOKER ||
        targetColor === WALL ||
        this.isStoneImmuneTo(r, c, 'infect')
      ) {
        return [];
      }
      const maxCount = overclocked ? 8 : 4;
      const dirs = overclocked
        ? [
            [-1, 0], [1, 0], [0, -1], [0, 1],
            [-1, -1], [-1, 1], [1, -1], [1, 1]
          ]
        : [
            [-1, 0], [1, 0], [0, -1], [0, 1]
          ];
      const visited = new Set([r * this.boardSize + c]);
      const queue = [{ r, c }];
      const affected = [];

      while (queue.length > 0 && affected.length < maxCount) {
        const cur = queue.shift();
        affected.push({ r: cur.r, c: cur.c, prevStone: targetColor });
        if (affected.length >= maxCount) break;

        for (let i = 0; i < dirs.length; i++) {
          const nr = cur.r + dirs[i][0];
          const nc = cur.c + dirs[i][1];
          if (!this.isInSafeZone(nr, nc)) continue;
          const key = nr * this.boardSize + nc;
          if (visited.has(key)) continue;
          if (this.board[nr][nc] === targetColor && !this.isStoneImmuneTo(nr, nc, 'infect')) {
            visited.add(key);
            queue.push({ r: nr, c: nc });
          }
        }
      }
      return affected;
    }

    _computeMagnetPlan(originR, originC, radius = 2) {
      if (!this.isInSafeZone(originR, originC) || this.board[originR][originC] !== EMPTY) {
        return [];
      }
      const plan = [];
      const mutations = [];
      const movedDestKeys = new Set();
      const maxDist = Math.max(1, radius);

      try {
        for (let dist = 1; dist <= maxDist; dist++) {
          for (let dr = -dist; dr <= dist; dr++) {
            for (let dc = -dist; dc <= dist; dc++) {
              if (Math.max(Math.abs(dr), Math.abs(dc)) !== dist) continue;
              const sr = originR + dr;
              const sc = originC + dc;
              if (!this.inBounds(sr, sc)) continue;
              const srKey = sr * this.boardSize + sc;
              if (movedDestKeys.has(srKey)) continue;
              const stone = this.board[sr][sc];
              if (stone === EMPTY || stone === JOKER || stone === WALL) continue;
              if (this.isInSafeZone(sr, sc) && this.isStoneImmuneTo(sr, sc, 'magnet')) continue;

              const dirR = Math.sign(originR - sr);
              const dirC = Math.sign(originC - sc);
              const tr = sr + dirR;
              const tc = sc + dirC;
              if (!this.inBounds(tr, tc) || this.board[tr][tc] !== EMPTY) continue;

              this.board[sr][sc] = EMPTY;
              this.board[tr][tc] = stone;
              const wins = this.isInSafeZone(tr, tc) ? this.checkWinAt(tr, tc, stone).won : false;
              if (wins) {
                this.board[tr][tc] = EMPTY;
                this.board[sr][sc] = stone;
                continue;
              }

              mutations.push({ sr, sc, tr, tc, stone });
              movedDestKeys.add(tr * this.boardSize + tc);
              plan.push({
                from: { r: sr, c: sc },
                to: { r: tr, c: tc },
                stone
              });
            }
          }
        }
      } finally {
        for (let i = mutations.length - 1; i >= 0; i--) {
          const m = mutations[i];
          this.board[m.tr][m.tc] = EMPTY;
          this.board[m.sr][m.sc] = m.stone;
        }
      }

      return plan;
    }

    _applyMagnet(originR, originC, radius = 2) {
      const plan = this._computeMagnetPlan(originR, originC, radius);
      const pulled = [];
      for (let i = 0; i < plan.length; i++) {
        const mv = plan[i];
        const sr = mv.from.r;
        const sc = mv.from.c;
        const tr = mv.to.r;
        const tc = mv.to.c;
        const stone = this.board[sr][sc];
        if (stone === EMPTY || this.board[tr][tc] !== EMPTY) continue;

        this.board[tr][tc] = stone;
        this.turnPlaced[tr][tc] = this.turnPlaced[sr][sc];
        this.board[sr][sc] = EMPTY;
        this.turnPlaced[sr][sc] = 0;

        this._moveStoneMetadata(sr, sc, tr, tc);
        this._clearDestinationFloor(tr, tc);
        pulled.push({ from: { r: sr, c: sc }, to: { r: tr, c: tc }, stone });
      }
      if (pulled.length > 0) {
        this._triggerChainCurseForAffected(pulled.map((m) => m.to), 'move', this.currentPlayer);
      }
      return pulled;
    }

    _computeMirrorFlipPlan(cr, cc, axis) {
      if (!this.isInSafeZone(cr, cc)) return { ok: false, pairs: [] };
      const rawPairs = [];
      if (axis === 'horizontal') {
        for (let dr = -2; dr <= 2; dr++) {
          const r = cr + dr;
          for (let dc = 1; dc <= 2; dc++) {
            const c1 = cc - dc;
            const c2 = cc + dc;
            if (this.isInSafeZone(r, c1) && this.isInSafeZone(r, c2)) {
              rawPairs.push({ a: { r, c: c1 }, b: { r, c: c2 } });
            }
          }
        }
      } else if (axis === 'vertical') {
        for (let dc = -2; dc <= 2; dc++) {
          const c = cc + dc;
          for (let dr = 1; dr <= 2; dr++) {
            const r1 = cr - dr;
            const r2 = cr + dr;
            if (this.isInSafeZone(r1, c) && this.isInSafeZone(r2, c)) {
              rawPairs.push({ a: { r: r1, c }, b: { r: r2, c } });
            }
          }
        }
      } else {
        return { ok: false, pairs: [] };
      }

      const pairs = [];
      for (let i = 0; i < rawPairs.length; i++) {
        const { a, b } = rawPairs[i];
        const va = this.board[a.r][a.c];
        const vb = this.board[b.r][b.c];
        if (va === EMPTY && vb === EMPTY) continue;
        if (va !== EMPTY && this.isStoneImmuneTo(a.r, a.c, 'mirror')) continue;
        if (vb !== EMPTY && this.isStoneImmuneTo(b.r, b.c, 'mirror')) continue;
        if (va === vb) continue;
        pairs.push({ a, b, valA: va, valB: vb });
      }
      if (pairs.length === 0) return { ok: false, pairs: [] };

      let causesInstantFive = false;
      for (let i = 0; i < pairs.length; i++) {
        const p = pairs[i];
        this.board[p.a.r][p.a.c] = p.valB;
        this.board[p.b.r][p.b.c] = p.valA;
      }
      try {
        for (let i = 0; i < pairs.length; i++) {
          const p = pairs[i];
          if (p.valB !== EMPTY && p.valB !== JOKER && p.valB !== WALL && this.checkWinAt(p.a.r, p.a.c, p.valB).won) {
            causesInstantFive = true;
            break;
          }
          if (p.valA !== EMPTY && p.valA !== JOKER && p.valA !== WALL && this.checkWinAt(p.b.r, p.b.c, p.valA).won) {
            causesInstantFive = true;
            break;
          }
        }
      } finally {
        for (let i = 0; i < pairs.length; i++) {
          const p = pairs[i];
          this.board[p.a.r][p.a.c] = p.valA;
          this.board[p.b.r][p.b.c] = p.valB;
        }
      }

      return { ok: !causesInstantFive, pairs: causesInstantFive ? [] : pairs };
    }

    _computeGustBlowPlan(cr, cc, dir, width = 1, casterPlayer = null) {
      if (!this.isInSafeZone(cr, cc)) return { ok: false, moves: [], cells: [], axis: 'row', indices: [] };
      const isRow = dir === 'left' || dir === 'right';
      const isCol = dir === 'up' || dir === 'down';
      if (!isRow && !isCol) return { ok: false, moves: [], cells: [], axis: 'row', indices: [] };

      const sz = this.safeZone;
      const dr = dir === 'down' ? 1 : (dir === 'up' ? -1 : 0);
      const dc = dir === 'right' ? 1 : (dir === 'left' ? -1 : 0);
      const halfSpan = width >= 3 ? 1 : 0;
      const indices = [];
      const ordered = [];
      const zoneCells = [];

      if (isRow) {
        for (let d = -halfSpan; d <= halfSpan; d++) {
          const r = cr + d;
          if (r < sz.minRow || r > sz.maxRow) continue;
          indices.push(r);
          for (let c = sz.minCol; c <= sz.maxCol; c++) {
            zoneCells.push({ r, c });
          }
          if (dc > 0) {
            for (let c = sz.maxCol; c >= sz.minCol; c--) ordered.push({ r, c });
          } else {
            for (let c = sz.minCol; c <= sz.maxCol; c++) ordered.push({ r, c });
          }
        }
      } else {
        for (let d = -halfSpan; d <= halfSpan; d++) {
          const c = cc + d;
          if (c < sz.minCol || c > sz.maxCol) continue;
          indices.push(c);
          for (let r = sz.minRow; r <= sz.maxRow; r++) {
            zoneCells.push({ r, c });
          }
          if (dr > 0) {
            for (let r = sz.maxRow; r >= sz.minRow; r--) ordered.push({ r, c });
          } else {
            for (let r = sz.minRow; r <= sz.maxRow; r++) ordered.push({ r, c });
          }
        }
      }

      const moves = [];
      const simMutations = [];
      try {
        for (let i = 0; i < ordered.length; i++) {
          const { r, c } = ordered[i];
          const v = this.board[r][c];
          if (v !== BLACK && v !== WHITE && v !== BLUE) continue;
          if (this.isStoneImmuneTo(r, c, 'gale') || this.isStoneImmuneTo(r, c, 'magnet')) continue;
          const nr = r + dr;
          const nc = c + dc;
          if (!this.inBounds(nr, nc)) continue;
          if (this.board[nr][nc] !== EMPTY || this.isBarrier(nr, nc) || this.isBurned(nr, nc)) continue;

          this.board[nr][nc] = v;
          this.board[r][c] = EMPTY;
          simMutations.push({ from: { r, c }, to: { r: nr, c: nc }, stone: v });
          moves.push({ from: { r, c }, to: { r: nr, c: nc }, stone: v });
        }

        if (moves.length === 0) {
          return { ok: false, moves: [], cells: zoneCells, axis: isRow ? 'row' : 'col', indices };
        }

        // Reject if caster themselves achieves immediate 5-in-a-row directly from this push
        if (casterPlayer) {
          for (let i = 0; i < moves.length; i++) {
            const mv = moves[i];
            if (!this.isInSafeZone(mv.to.r, mv.to.c)) continue;
            if (mv.stone === casterPlayer && this.checkWinAt(mv.to.r, mv.to.c, casterPlayer).won) {
              return { ok: false, moves: [], cells: zoneCells, axis: isRow ? 'row' : 'col', indices };
            }
          }
        }
      } finally {
        for (let i = simMutations.length - 1; i >= 0; i--) {
          const m = simMutations[i];
          this.board[m.to.r][m.to.c] = EMPTY;
          this.board[m.from.r][m.from.c] = m.stone;
        }
      }

      return {
        ok: true,
        moves,
        cells: zoneCells,
        axis: isRow ? 'row' : 'col',
        indices
      };
    }

    _getTelekinesisTargets(movesSoFar = [], selectedStone = null, viewerPlayer = this.currentPlayer) {
      const movedDestKeys = new Set();
      const applied = [];
      try {
        for (let i = 0; i < movesSoFar.length; i++) {
          const mv = movesSoFar[i];
          const val = this.board[mv.from.r][mv.from.c];
          this.board[mv.from.r][mv.from.c] = EMPTY;
          this.board[mv.to.r][mv.to.c] = val;
          applied.push({ from: mv.from, to: mv.to, val });
          movedDestKeys.add(mv.to.r * this.boardSize + mv.to.c);
        }

        if (!selectedStone) {
          const stones = [];
          for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
            for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
              const v = this.board[r][c];
              if (v !== BLACK && v !== WHITE && v !== BLUE) continue;
              const k = r * this.boardSize + c;
              if (movedDestKeys.has(k)) continue;
              if (this.isStoneHiddenByFogFor(r, c, viewerPlayer)) continue;
              if (this.isStoneImmuneTo(r, c, 'telekinesis')) continue;
              stones.push({ r, c, stone: v });
            }
          }
          return stones;
        }

        const stoneVal = this.board[selectedStone.r][selectedStone.c];
        if (stoneVal !== BLACK && stoneVal !== WHITE && stoneVal !== BLUE) return [];
        const dests = [];
        this.board[selectedStone.r][selectedStone.c] = EMPTY;
        try {
          for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
            for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
              if (r === selectedStone.r && c === selectedStone.c) continue;
              if (this.board[r][c] !== EMPTY) continue;
              if (this.isBarrier(r, c) || this.isBurned(r, c) || this.getBoardItemAt(r, c)) continue;
              this.board[r][c] = stoneVal;
              const wins = this.checkWinAt(r, c, stoneVal).won;
              this.board[r][c] = EMPTY;
              if (!wins) {
                dests.push({ r, c });
              }
            }
          }
        } finally {
          this.board[selectedStone.r][selectedStone.c] = stoneVal;
        }
        return dests;
      } finally {
        for (let i = applied.length - 1; i >= 0; i--) {
          const a = applied[i];
          this.board[a.to.r][a.to.c] = EMPTY;
          this.board[a.from.r][a.from.c] = a.val;
        }
      }
    }

    _countCasterLegalEmptyCells(player, excludeCells = []) {
      const excl = new Set(excludeCells.map((p) => p.r * this.boardSize + p.c));
      let count = 0;
      for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
        for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
          if (excl.has(r * this.boardSize + c)) continue;
          if (
            this.board[r][c] === EMPTY &&
            !this.isFogGhostAt(r, c) &&
            !this.isBarrier(r, c) &&
            !this.isBurned(r, c) &&
            !this.isBlockedByOwnerZone(r, c, player) &&
            !this.isForcedTarget(r, c)
          ) {
            count++;
          }
        }
      }
      return count;
    }

    /** Checks whether a single empty cell is a legal real-stone placement for an item (assumes this.currentPlayer is caller or checks via saved player). */
    _isValidRealCellForItem(r, c, player, exclKeySet = null) {
      if (!this.inBounds(r, c) || !this.isInSafeZone(r, c)) return false;
      const k = r * this.boardSize + c;
      if (exclKeySet && exclKeySet.has(k)) return false;
      if (this.board[r][c] !== EMPTY || this.isFogGhostAt(r, c)) return false;
      if (this.isBarrier(r, c) || this.isBurned(r, c)) return false;
      if (this.isBlockedByOwnerZone(r, c, player)) return false;
      const myForced = this.getForcedTargetForPlayer(player);
      if (myForced && (r !== myForced.r || c !== myForced.c)) return false;
      if (
        !myForced &&
        this.forcedTargets &&
        this.forcedTargets.some((ft) => ft.r === r && ft.c === c && ft.targetPlayer !== player)
      ) {
        return false;
      }
      const savedPlayer = this.currentPlayer;
      this.currentPlayer = player;
      try {
        if (this.isForbiddenMove(r, c).forbidden) return false;
      } finally {
        this.currentPlayer = savedPlayer;
      }
      return true;
    }

    /** Returns legal real-stone empty cells (respecting safeZone, obstacles, forcedTargets, and renju rules) for an item step. */
    _getRealPlacementCellsForItem(player, excludeCells = []) {
      const excl = new Set((excludeCells || []).map((p) => p.r * this.boardSize + p.c));
      const cells = [];
      const keySet = new Set();
      const myForced = this.getForcedTargetForPlayer(player);
      const savedPlayer = this.currentPlayer;
      this.currentPlayer = player;
      try {
        for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
          for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
            const k = r * this.boardSize + c;
            if (excl.has(k)) continue;
            if (this.board[r][c] !== EMPTY) continue;
            if (this.isBarrier(r, c) || this.isBurned(r, c)) continue;
            if (this.isBlockedByOwnerZone(r, c, player)) continue;
            if (myForced && (r !== myForced.r || c !== myForced.c)) continue;
            if (
              !myForced &&
              this.forcedTargets &&
              this.forcedTargets.some((ft) => ft.r === r && ft.c === c && ft.targetPlayer !== player)
            ) {
              continue;
            }
            if (this.isForbiddenMove(r, c).forbidden) continue;
            cells.push({ r, c });
            keySet.add(k);
          }
        }
      } finally {
        this.currentPlayer = savedPlayer;
      }
      return { cells, keySet };
    }

    getValidItemTargets(type, player, selectedOwn = null, options = {}) {
      if (!this.isBalanceActive()) return [];
      const isOC = Boolean(options && options.overclocked);

      if (type === 'reverse_turn' || type === 'slot_shift' || type === 'last_stand' || type === 'all_in_dice') {
        return [{ instant: true }];
      }

      if (type === 'destroy_place') {
        const targets = [];
        for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
          for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
            const v = this.board[r][c];
            if (
              v === EMPTY ||
              v === player ||
              v === WALL ||
              v === JOKER ||
              this.isStoneHiddenByFogFor(r, c, player) ||
              this.isStoneImmuneTo(r, c, 'destroy')
            ) {
              continue;
            }
            if (!this._hasMatchingWithin2(r, c, player)) {
              targets.push({ r, c });
              continue;
            }
            this.board[r][c] = player;
            const wins = this.checkWinAt(r, c, player).won;
            this.board[r][c] = v;
            if (!wins) {
              targets.push({ r, c });
            }
          }
        }
        return targets;
      }

      if (type === 'temp_shield') {
        const targets = [];
        for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
          for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
            if (
              this.board[r][c] !== EMPTY ||
              this.isBarrier(r, c) ||
              this.isBurned(r, c) ||
              this.isBlockedByOwnerZone(r, c, player) ||
              this.getBoardItemAt(r, c)
            ) {
              continue;
            }
            if (!this._hasMatchingWithin2(r, c, player)) {
              targets.push({ r, c });
              continue;
            }
            this.board[r][c] = player;
            const wins = this.checkWinAt(r, c, player).won;
            this.board[r][c] = EMPTY;
            if (!wins) {
              targets.push({ r, c });
            }
          }
        }
        return targets;
      }

      if (type === 'stone_wall') {
        const excludeList = [];
        if (options && Array.isArray(options.excludeCells)) {
          for (let i = 0; i < options.excludeCells.length; i++) {
            const ec = options.excludeCells[i];
            if (ec && Number.isInteger(ec.r) && Number.isInteger(ec.c)) excludeList.push(ec);
          }
        } else if (options && options.firstCell) {
          excludeList.push(options.firstCell);
        }
        const excludeKeys = new Set(excludeList.map((pt) => pt.r * this.boardSize + pt.c));
        const isWallCellValid = (r, c) =>
          this.isInSafeZone(r, c) &&
          this.board[r][c] === EMPTY &&
          !this.isFogGhostAt(r, c) &&
          !excludeKeys.has(r * this.boardSize + c) &&
          !this.isBarrier(r, c) &&
          !this.isBurned(r, c) &&
          !this.isForcedTarget(r, c) &&
          !this.getBoardItemAt(r, c) &&
          !this.isBlockedByOwnerZone(r, c, player);

        const targets = [];
        for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
          for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
            if (isWallCellValid(r, c)) targets.push({ r, c });
          }
        }
        const needed = options && options.overclocked ? 3 : 2;
        if (excludeList.length === 0 && targets.length < needed) return [];
        return targets;
      }

      if (type === 'sanctuary') {
        const targets = [];
        const baseLegal = this._countCasterLegalEmptyCells(player);
        for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
          for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
            if (baseLegal >= 1) {
              targets.push({ r, c });
            } else {
              // Cleansing might open blocked cells in 3x3
              const area = this.getAreaCells(r, c, 3);
              const opensCell = area.some(
                (pt) =>
                  (this.board[pt.r][pt.c] === EMPTY &&
                    (this.isBarrier(pt.r, pt.c) ||
                      this.isBurned(pt.r, pt.c) ||
                      this.isBlockedByOwnerZone(pt.r, pt.c, player))) ||
                  this.isFakeStone(pt.r, pt.c)
              );
              if (opensCell) targets.push({ r, c });
            }
          }
        }
        return targets;
      }

      if (type === 'double_place') {
        const minDist = isOC ? 1 : 4;
        const canPlaceCell = (r, c) =>
          this.isInSafeZone(r, c) &&
          this.board[r][c] === EMPTY &&
          !this.isFogGhostAt(r, c) &&
          !this.isBarrier(r, c) &&
          !this.isBurned(r, c) &&
          !this.isBlockedByOwnerZone(r, c, player) &&
          !this.isForcedTarget(r, c) &&
          !this.getBoardItemAt(r, c);

        if (options && options.firstCell) {
          const fc = options.firstCell;
          const secondTargets = [];
          this.board[fc.r][fc.c] = player;
          try {
            for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
              for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
                if (r === fc.r && c === fc.c) continue;
                if (Math.max(Math.abs(r - fc.r), Math.abs(c - fc.c)) < minDist) continue;
                if (!canPlaceCell(r, c)) continue;
                this.board[r][c] = player;
                const wins = this.checkWinAt(r, c, player).won || this.checkWinAt(fc.r, fc.c, player).won;
                this.board[r][c] = EMPTY;
                if (!wins) secondTargets.push({ r, c });
              }
            }
          } finally {
            this.board[fc.r][fc.c] = EMPTY;
          }
          return secondTargets;
        }

        const candidates = [];
        for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
          for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
            if (!canPlaceCell(r, c)) continue;
            this.board[r][c] = player;
            const wins = this.checkWinAt(r, c, player).won;
            this.board[r][c] = EMPTY;
            if (!wins) candidates.push({ r, c });
          }
        }
        if (candidates.length < 2) return [];
        const targets = [];
        for (let i = 0; i < candidates.length; i++) {
          const a = candidates[i];
          let hasPair = false;
          for (let j = 0; j < candidates.length; j++) {
            if (i === j) continue;
            const b = candidates[j];
            if (Math.max(Math.abs(a.r - b.r), Math.abs(a.c - b.c)) >= minDist) {
              hasPair = true;
              break;
            }
          }
          if (hasPair) targets.push(a);
        }
        return targets;
      }

      if (type === 'absolute_domain') {
        const targets = [];
        for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
          for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
            if (this.board[r][c] === player && !this.isFakeStone(r, c)) {
              targets.push({ r, c });
            }
          }
        }
        return targets;
      }

      if (type === 'bomb_stone') {
        const targets = [];
        for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
          for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
            if (
              this.board[r][c] !== EMPTY ||
              this.isBarrier(r, c) ||
              this.isBurned(r, c) ||
              this.isBlockedByOwnerZone(r, c, player) ||
              this.isForcedTarget(r, c) ||
              this.getBoardItemAt(r, c)
            ) {
              continue;
            }
            // bomb_stone ALLOWS instant 5-in-a-row!
            targets.push({ r, c });
          }
        }
        return targets;
      }

      if (type === 'calamity_doom') {
        return [{ instant: true }];
      }

      if (type === 'magnet_pull') {
        const radius = isOC ? 3 : 2;
        const targets = [];
        for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
          for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
            if (this.board[r][c] !== EMPTY) continue;
            const plan = this._computeMagnetPlan(r, c, radius);
            if (plan.length > 0) {
              targets.push({ r, c, count: plan.length });
            }
          }
        }
        return targets;
      }

      if (type === 'telekinesis') {
        const movesSoFar = (options && options.movesSoFar) || [];
        const pickedStone = (options && options.selectedStone) || null;
        return this._getTelekinesisTargets(movesSoFar, pickedStone, player);
      }

      if (type === 'chain_infect') {
        const targets = [];
        for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
          for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
            const v = this.board[r][c];
            if (
              v === EMPTY ||
              v === player ||
              v === JOKER ||
              v === WALL ||
              this.isStoneHiddenByFogFor(r, c, player) ||
              this.isStoneImmuneTo(r, c, 'infect')
            ) {
              continue;
            }
            const affected = this.getChainInfectAffected(r, c, player, isOC);
            if (affected.length === 0) continue;

            for (let i = 0; i < affected.length; i++) {
              this.board[affected[i].r][affected[i].c] = player;
            }
            let wins = false;
            for (let i = 0; i < affected.length; i++) {
              if (this.checkWinAt(affected[i].r, affected[i].c, player).won) {
                wins = true;
                break;
              }
            }
            for (let i = 0; i < affected.length; i++) {
              this.board[affected[i].r][affected[i].c] = affected[i].prevStone;
            }

            if (!wins) {
              targets.push({ r, c, count: affected.length });
            }
          }
        }
        return targets;
      }

      if (type === 'line_laser') {
        const targets = [];
        for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
          for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
            targets.push({ r, c });
          }
        }
        return targets;
      }

      if (type === 'force_target') {
        const targetPlayer = (options && options.targetPlayer) || this.getNextPlayer(player);
        const exclude = options && options.exclude ? options.exclude : null;
        const excludeList = exclude ? [exclude] : [];
        const totalLegalForCaster = this._countCasterLegalEmptyCells(player, excludeList);
        if (totalLegalForCaster < 2) return [];
        const targets = [];
        for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
          for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
            if (
              this.board[r][c] !== EMPTY ||
              this.isBarrier(r, c) ||
              this.isBurned(r, c) ||
              this.isBlockedByOwnerZone(r, c, targetPlayer) ||
              this.isForcedTarget(r, c) ||
              (exclude && exclude.r === r && exclude.c === c)
            ) {
              continue;
            }
            if (!this._hasMatchingWithin2(r, c, targetPlayer)) {
              targets.push({ r, c });
              continue;
            }
            this.board[r][c] = targetPlayer;
            const oppWins = this._wouldCauseInstantWin(r, c, targetPlayer);
            this.board[r][c] = EMPTY;
            if (!oppWins) {
              targets.push({ r, c });
            }
          }
        }
        return targets;
      }

      if (type === 'barrier_3x3') {
        const totalCasterOpen = this._countCasterLegalEmptyCells(player);
        const targets = [];
        for (let cr = this.safeZone.minRow; cr <= this.safeZone.maxRow; cr++) {
          for (let cc = this.safeZone.minCol; cc <= this.safeZone.maxCol; cc++) {
            let sealedNow = 0;
            let sealedNonForced = 0;
            for (let dr = -2; dr <= 2; dr++) {
              for (let dc = -2; dc <= 2; dc++) {
                const rr = cr + dr;
                const cc2 = cc + dc;
                if (
                  this.isInSafeZone(rr, cc2) &&
                  this.board[rr][cc2] === EMPTY &&
                  !this.isFogGhostAt(rr, cc2) &&
                  !this.isBarrier(rr, cc2) &&
                  !this.isBurned(rr, cc2) &&
                  !this.getSanctuaryAt(rr, cc2)
                ) {
                  sealedNow++;
                  if (!this.isForcedTarget(rr, cc2) && !this.isBlockedByOwnerZone(rr, cc2, player)) {
                    sealedNonForced++;
                  }
                }
              }
            }
            if (sealedNow >= 1 && totalCasterOpen - sealedNonForced >= 1) {
              targets.push({ r: cr, c: cc, sealedCount: sealedNow });
            }
          }
        }
        return targets;
      }

      if (type === 'swap') {
        const pairs = this.getValidSwapPairs(player, selectedOwn);
        if (selectedOwn) {
          const seenOpp = new Set();
          const targets = [];
          for (let i = 0; i < pairs.length; i++) {
            const p = pairs[i];
            const k = p.opp.r * this.boardSize + p.opp.c;
            if (!seenOpp.has(k)) {
              seenOpp.add(k);
              targets.push({ r: p.opp.r, c: p.opp.c });
            }
          }
          return targets;
        }
        const seenOwn = new Set();
        const ownTargets = [];
        for (let i = 0; i < pairs.length; i++) {
          const p = pairs[i];
          const k = p.own.r * this.boardSize + p.own.c;
          if (!seenOwn.has(k)) {
            seenOwn.add(k);
            ownTargets.push({ r: p.own.r, c: p.own.c });
          }
        }
        return ownTargets;
      }

      if (type === 'shockwave') {
        const radius = isOC ? 2 : 1;
        const targets = [];
        for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
          for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
            const count = this._getShockwavePushableCount(r, c, radius);
            if (count > 0) {
              targets.push({ r, c, count });
            }
          }
        }
        return targets;
      }

      if (type === 'fake_stone') {
        const excludeList = Array.isArray(options && options.excludeList)
          ? options.excludeList
          : (options && options.exclude ? [options.exclude] : []);
        const exclSet = new Set(excludeList.map((p) => p.r * this.boardSize + p.c));
        const realLegal = this._getRealPlacementCellsForItem(player, excludeList);
        if (realLegal.keySet.size < 1) return [];
        if (options && options.realStep) {
          return realLegal.cells;
        }
        const targets = [];
        for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
          for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
            const k = r * this.boardSize + c;
            if (exclSet.has(k)) continue;
            if (realLegal.keySet.size === 1 && realLegal.keySet.has(k)) continue;
            if (
              this.board[r][c] !== EMPTY ||
              this.isBarrier(r, c) ||
              this.isBurned(r, c) ||
              this.isBlockedByOwnerZone(r, c, player) ||
              this.isForcedTarget(r, c) ||
              this.getBoardItemAt(r, c)
            ) {
              continue;
            }
            targets.push({ r, c });
          }
        }
        return targets;
      }

      if (type === 'landmine') {
        const exclude = options && options.exclude ? options.exclude : null;
        const totalOpen = this._countCasterLegalEmptyCells(player);
        if (totalOpen < 1) return [];
        const targets = [];
        for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
          for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
            if (exclude && exclude.r === r && exclude.c === c) continue;
            if (
              this.board[r][c] !== EMPTY ||
              this.isBarrier(r, c) ||
              this.isBurned(r, c) ||
              this.isForcedTarget(r, c) ||
              this.getSanctuaryAt(r, c) ||
              this.getMineAt(r, c, player)
            ) {
              continue;
            }
            targets.push({ r, c });
          }
        }
        return targets;
      }

      if (type === 'color_shuffle') {
        const areaSize = isOC ? 4 : 3;
        const targets = [];
        for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
          for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
            const area = this.getAreaCells(r, c, areaSize);
            let count = 0;
            for (let i = 0; i < area.length; i++) {
              const pt = area[i];
              const v = this.board[pt.r][pt.c];
              if ((v === BLACK || v === WHITE || v === BLUE) && !this.isStoneImmuneTo(pt.r, pt.c, 'shuffle')) {
                count++;
              }
            }
            if (count > 0) targets.push({ r, c, count });
          }
        }
        return targets;
      }

      if (type === 'drop_joker') {
        const exclude = options && options.exclude ? options.exclude : null;
        const excludeList = exclude ? [exclude] : [];
        const totalOpen = this._countCasterLegalEmptyCells(player, excludeList);
        if (totalOpen < 1) return [];
        const players = this.getPlayers();
        const targets = [];
        for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
          for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
            if (exclude && exclude.r === r && exclude.c === c) continue;
            if (
              this.board[r][c] !== EMPTY ||
              this.isBarrier(r, c) ||
              this.isBurned(r, c) ||
              this.isForcedTarget(r, c) ||
              this.getBoardItemAt(r, c) ||
              this.getOwnerZoneAt(r, c)
            ) {
              continue;
            }
            this.board[r][c] = JOKER;
            let wins = false;
            for (let i = 0; i < players.length; i++) {
              if (this.checkWinAt(r, c, players[i]).won || this.checkDoubleFourAt(r, c, players[i]).won) {
                wins = true;
                break;
              }
            }
            this.board[r][c] = EMPTY;
            if (!wins) targets.push({ r, c });
          }
        }
        return targets;
      }

      if (type === 'enemy_of_enemy') {
        const players = this.getPlayers();
        if (players.length < 3) return [];
        const targets = [];
        for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
          for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
            const v = this.board[r][c];
            if (
              v === EMPTY ||
              v === player ||
              v === JOKER ||
              v === WALL ||
              this.isStoneHiddenByFogFor(r, c, player) ||
              this.isStoneImmuneTo(r, c, 'enemy_friend')
            ) {
              continue;
            }
            const otherOpp = players.find((p) => p !== player && p !== v);
            if (!otherOpp) continue;
            this.board[r][c] = otherOpp;
            const wins = this.checkWinAt(r, c, otherOpp).won;
            this.board[r][c] = v;
            if (!wins) {
              targets.push({ r, c, fromPlayer: v, toPlayer: otherOpp });
            }
          }
        }
        return targets;
      }

      if (type === 'pandora_drop') {
        const players = this.getPlayers();
        const targets = [];
        for (let i = 0; i < players.length; i++) {
          const opp = players[i];
          if (opp === player) continue;
          const hasNormal = Boolean(this.heldItems && this.heldItems[opp] && this.heldItems[opp].type);
          const hasOverclock = Boolean(this.overclockItems && this.overclockItems[opp] && this.overclockItems[opp].type);
          const itemCount = (hasNormal ? 1 : 0) + (hasOverclock ? 1 : 0);
          if (itemCount > 0) {
            targets.push({ targetPlayer: opp, itemCount, hasNormal, hasOverclock });
          }
        }
        return targets;
      }

      if (type === 'copy_item') {
        const last = this.getLastOtherPlayerItem(player);
        if (!last || !last.type) return [];
        const subTargets = this.getValidItemTargets(last.type, player, null, { overclocked: false });
        if (subTargets.length === 0) return [];
        return [{ copiedType: last.type, fromPlayer: last.player }];
      }

      if (type === 'steal_item') {
        const players = this.getPlayers();
        const stealables = [];
        for (let i = 0; i < players.length; i++) {
          const opp = players[i];
          if (opp === player) continue;
          const h = this.heldItems ? this.heldItems[opp] : null;
          if (h && h.type && ITEM_META[h.type]) {
            stealables.push({ targetPlayer: opp, slot: 'normal', type: h.type });
          }
          const oc = this.overclockItems ? this.overclockItems[opp] : null;
          if (oc && oc.type && ITEM_META[oc.type]) {
            stealables.push({ targetPlayer: opp, slot: 'overclock', type: oc.type });
          }
        }
        if (stealables.length > 0) {
          return stealables;
        }
        // Empty-handed fallback: always usable by converting to a random common/tactical item
        return [{ fallbackRandom: true }];
      }

      if (type === 'underdog_strike') {
        const areaSize = isOC ? 4 : 3;
        const underdog = this.getUnderdogPlayer(player);
        const targets = [];
        for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
          for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
            const area = this.getAreaCells(r, c, areaSize);
            let count = 0;
            for (let i = 0; i < area.length; i++) {
              const pt = area[i];
              const v = this.board[pt.r][pt.c];
              if (
                (v === BLACK || v === WHITE || v === BLUE) &&
                v !== underdog &&
                !this.isStoneImmuneTo(pt.r, pt.c, 'underdog')
              ) {
                count++;
              }
            }
            if (count > 0) targets.push({ r, c, count, underdog });
          }
        }
        return targets;
      }

      if (type === 'mirror_flip') {
        const targets = [];
        for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
          for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
            const hOk = this._computeMirrorFlipPlan(r, c, 'horizontal').ok;
            const vOk = this._computeMirrorFlipPlan(r, c, 'vertical').ok;
            if (hOk || vOk) {
              targets.push({ r, c, horizontal: hOk, vertical: vOk });
            }
          }
        }
        return targets;
      }

      if (type === 'tricolor_cycle') {
        let convertible = 0;
        for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
          for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
            const v = this.board[r][c];
            if ((v === BLACK || v === WHITE || v === BLUE) && !this.isStoneImmuneTo(r, c, 'tricolor')) {
              convertible++;
            }
          }
        }
        if (convertible === 0) return [];
        return [{ direction: 'cw' }, { direction: 'ccw' }];
      }

      if (type === 'lightning_rod' || type === 'anchor_stone') {
        const targets = [];
        const savedPlayer = this.currentPlayer;
        this.currentPlayer = player;
        try {
          for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
            for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
              if (
                this.board[r][c] !== EMPTY ||
                this.isBarrier(r, c) ||
                this.isBurned(r, c) ||
                this.isForcedTarget(r, c) ||
                this.getBoardItemAt(r, c) ||
                this.isBlockedByOwnerZone(r, c, player)
              ) {
                continue;
              }
              if (this.isForbiddenMove(r, c).forbidden) continue;
              targets.push({ r, c });
            }
          }
        } finally {
          this.currentPlayer = savedPlayer;
        }
        return targets;
      }

      if (type === 'call_thundercloud') {
        const targets = [];
        for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
          for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
            if (isOC) {
              const v = this.board[r][c];
              if (
                (v === BLACK || v === WHITE || v === BLUE) &&
                v !== player &&
                !this.isStoneImmuneTo(r, c, 'lightning') &&
                !this.isStoneImmuneTo(r, c, 'destroy')
              ) {
                targets.push({ r, c });
              }
            } else {
              const dup = (this.thunderClouds || []).some((tc) => tc.r === r && tc.c === c && tc.owner === player);
              if (!dup) {
                targets.push({ r, c });
              }
            }
          }
        }
        return targets;
      }

      if (type === 'gust_blow') {
        const width = isOC ? 3 : 1;
        const dirs = ['up', 'down', 'left', 'right'];
        const targets = [];
        for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
          for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
            const validDirs = [];
            for (let d = 0; d < dirs.length; d++) {
              if (this._computeGustBlowPlan(r, c, dirs[d], width, player).ok) {
                validDirs.push(dirs[d]);
              }
            }
            if (validDirs.length > 0) {
              targets.push({ r, c, dirs: validDirs });
            }
          }
        }
        return targets;
      }

      if (type === 'smoke_bomb') {
        const areaSize = isOC ? 7 : 5;
        const targets = [];
        for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
          for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
            if (this.getAreaCells(r, c, areaSize).length > 0) {
              targets.push({ r, c });
            }
          }
        }
        return targets;
      }

      if (type === 'fog_peek') {
        if (!this.hasAnyActiveFogOrSmoke()) return [];
        const hidden = (this.mapState && Array.isArray(this.mapState.fogHiddenStones))
          ? this.mapState.fogHiddenStones
          : [];
        const ghosts = (this.mapState && Array.isArray(this.mapState.fogGhostStones))
          ? this.mapState.fogGhostStones
          : [];
        const targets = [];
        const seen = new Set();
        for (let i = 0; i < hidden.length; i++) {
          const fs = hidden[i];
          if (!fs || (fs.owner !== BLACK && fs.owner !== WHITE && fs.owner !== BLUE) || !this.isInSafeZone(fs.r, fs.c)) continue;
          const k = fs.r * this.boardSize + fs.c;
          if (seen.has(k)) continue;
          const v = this.board[fs.r][fs.c];
          if (v === EMPTY) continue;
          if (isOC) {
            if (fs.owner === player || this.isFogGhostAt(fs.r, fs.c)) continue;
            if (v === player || v === JOKER || v === WALL || this.isStoneImmuneTo(fs.r, fs.c, 'convert')) continue;
            this.board[fs.r][fs.c] = player;
            const wins = this._wouldCauseInstantWin(fs.r, fs.c, player);
            this.board[fs.r][fs.c] = v;
            if (wins) continue;
          } else if (!this.isFogStoneMaskedFor(fs, player)) {
            continue;
          }
          seen.add(k);
          targets.push({ r: fs.r, c: fs.c, owner: fs.owner, isGhost: false });
        }
        if (!isOC) {
          for (let i = 0; i < ghosts.length; i++) {
            const gh = ghosts[i];
            if (!gh || !this.isInSafeZone(gh.r, gh.c)) continue;
            if (!this.isFogStoneMaskedFor(gh, player)) continue;
            const k = gh.r * this.boardSize + gh.c;
            if (seen.has(k)) continue;
            seen.add(k);
            targets.push({ r: gh.r, c: gh.c, owner: gh.owner, isGhost: true });
          }
        }
        return targets;
      }

      if (type === 'cool_lava') {
        const lavaList = (this.mapState && Array.isArray(this.mapState.lavaTiles)) ? this.mapState.lavaTiles : [];
        const exclude = options && options.exclude ? options.exclude : null;
        const excludeList = Array.isArray(options && options.excludeList)
          ? options.excludeList
          : (exclude ? [exclude] : []);
        const exclSet = new Set(excludeList.map((pt) => pt.r * this.boardSize + pt.c));
        const targets = [];
        const seen = new Set();
        const savedPlayer = this.currentPlayer;
        this.currentPlayer = player;
        try {
          for (let i = 0; i < lavaList.length; i++) {
            const lt = lavaList[i];
            if (!lt || !this.isInSafeZone(lt.r, lt.c)) continue;
            const k = lt.r * this.boardSize + lt.c;
            if (exclSet.has(k) || seen.has(k)) continue;
            if (this.board[lt.r][lt.c] !== EMPTY || this.isBarrier(lt.r, lt.c) || this.isBlockedByOwnerZone(lt.r, lt.c, player)) {
              continue;
            }
            if (this.isForbiddenMove(lt.r, lt.c).forbidden) continue;
            this.board[lt.r][lt.c] = player;
            const wins = this._wouldCauseInstantWin(lt.r, lt.c, player);
            this.board[lt.r][lt.c] = EMPTY;
            if (!wins) {
              seen.add(k);
              targets.push({ r: lt.r, c: lt.c });
            }
          }
        } finally {
          this.currentPlayer = savedPlayer;
        }
        return targets;
      }

      if (type === 'open_fissure') {
        const targets = [];
        const totalOpen = this._countCasterLegalEmptyCells(player);
        if (totalOpen < 1) return [];
        const sz = this.safeZone;
        for (let r = sz.minRow; r <= sz.maxRow; r++) {
          for (let c = sz.minCol; c <= sz.maxCol; c++) {
            const area = this.getAreaCells(r, c, 3);
            let emptyConvertible = 0;
            let casterBlockedCount = 0;
            let hasMeltOpp = false;
            for (let i = 0; i < area.length; i++) {
              const { r: rr, c: cc } = area[i];
              const v = this.board[rr][cc];
              if (v === EMPTY && !this.isBarrier(rr, cc) && !this.isBurned(rr, cc) && !this.getSanctuaryAt(rr, cc)) {
                emptyConvertible++;
                if (!this.isBlockedByOwnerZone(rr, cc, player) && !this.isForcedTarget(rr, cc)) {
                  casterBlockedCount++;
                }
              } else if (
                isOC &&
                (v === BLACK || v === WHITE || v === BLUE) &&
                v !== player &&
                !this.isStoneImmuneTo(rr, cc, 'destroy') &&
                !this.isStoneHiddenByFogFor(rr, cc, player)
              ) {
                hasMeltOpp = true;
              }
            }
            if ((emptyConvertible >= 1 || hasMeltOpp) && totalOpen - casterBlockedCount >= 1) {
              targets.push({ r, c });
            }
          }
        }
        return targets;
      }

      if (type === 'treasure_magnet') {
        const exclude = options && options.exclude ? options.exclude : null;
        const excludeList = Array.isArray(options && options.excludeList)
          ? options.excludeList
          : (exclude ? [exclude] : []);
        const exclSet = new Set(excludeList.map((pt) => pt.r * this.boardSize + pt.c));
        const targets = [];
        for (let i = 0; i < this.boardItems.length; i++) {
          const it = this.boardItems[i];
          if (!it || !this.isInSafeZone(it.r, it.c)) continue;
          if (exclSet.has(it.r * this.boardSize + it.c)) continue;
          targets.push({ r: it.r, c: it.c, id: it.id });
        }
        return targets;
      }

      if (type === 'golden_duplicator') {
        const srcSlot = options && options.sourceSlot === 'overclock' ? 'overclock' : 'normal';
        const fromOverclock = isOC || srcSlot === 'overclock';
        const oppositeItem = fromOverclock
          ? (this.heldItems ? this.heldItems[player] : null)
          : (this.overclockItems ? this.overclockItems[player] : null);
        if (!oppositeItem || !oppositeItem.type || !ITEM_META[oppositeItem.type]) return [];
        if (ITEM_META[oppositeItem.type].tier === 'mythic') return [];
        return [{ instant: true, sourceType: oppositeItem.type }];
      }

      if (type === 'time_lock') {
        const excludeList = Array.isArray(options && options.excludeList) ? options.excludeList : [];
        const exclSet = new Set(excludeList.map((pt) => pt.r * this.boardSize + pt.c));
        const targets = [];
        for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
          for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
            if (exclSet.has(r * this.boardSize + c)) continue;
            if (this.board[r][c] === player && !this.isFakeStone(r, c)) {
              targets.push({ r, c });
            }
          }
        }
        return targets;
      }

      if (type === 'guardian_decoy' || type === 'thorn_stone') {
        const targets = [];
        const savedPlayer = this.currentPlayer;
        this.currentPlayer = player;
        try {
          for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
            for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
              if (
                this.board[r][c] !== EMPTY ||
                this.isBarrier(r, c) ||
                this.isBurned(r, c) ||
                this.isLavaTile(r, c) ||
                this.isForcedTarget(r, c) ||
                this.getBoardItemAt(r, c) ||
                this.isBlockedByOwnerZone(r, c, player)
              ) {
                continue;
              }
              if (this.isForbiddenMove(r, c).forbidden) continue;
              targets.push({ r, c });
            }
          }
        } finally {
          this.currentPlayer = savedPlayer;
        }
        return targets;
      }

      if (type === 'afterimage_revive') {
        const history = Array.isArray(this.destroyedStoneHistory) ? this.destroyedStoneHistory : [];
        const targets = [];
        const seen = new Set();
        const savedPlayer = this.currentPlayer;
        this.currentPlayer = player;
        try {
          for (let i = history.length - 1; i >= 0; i--) {
            const h = history[i];
            if (!h || h.owner !== player) continue;
            if ((this.moveCount - h.turnDestroyed) > AFTERIMAGE_HISTORY_TURNS) continue;
            if (!this.isInSafeZone(h.r, h.c)) continue;
            const k = h.r * this.boardSize + h.c;
            if (seen.has(k)) continue;
            if (
              this.board[h.r][h.c] !== EMPTY ||
              this.isBarrier(h.r, h.c) ||
              this.isBurned(h.r, h.c) ||
              this.isLavaTile(h.r, h.c) ||
              this.isForcedTarget(h.r, h.c) ||
              this.getBoardItemAt(h.r, h.c) ||
              this.isBlockedByOwnerZone(h.r, h.c, player)
            ) {
              continue;
            }
            if (this.isForbiddenMove(h.r, h.c).forbidden) continue;
            this.board[h.r][h.c] = player;
            const wins = this._wouldCauseInstantWin(h.r, h.c, player);
            this.board[h.r][h.c] = EMPTY;
            if (wins) continue;
            seen.add(k);
            targets.push({ r: h.r, c: h.c, turnDestroyed: h.turnDestroyed });
          }
        } finally {
          this.currentPlayer = savedPlayer;
        }
        return targets;
      }

      if (type === 'shield_breaker') {
        const targets = [];
        for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
          for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
            const direct = !this.isStoneHiddenByFogFor(r, c, player) && this.hasDefenseEffectAt(r, c);
            if (!isOC) {
              if (direct) targets.push({ r, c, direct: true });
            } else {
              const area = this.getAreaCells(r, c, 3);
              if (area.some((pt) => !this.isStoneHiddenByFogFor(pt.r, pt.c, player) && this.hasDefenseEffectAt(pt.r, pt.c))) {
                targets.push({ r, c, direct });
              }
            }
          }
        }
        return targets;
      }

      if (type === 'chain_curse') {
        const excludeList = Array.isArray(options && options.excludeList) ? options.excludeList : [];
        const exclSet = new Set(excludeList.map((pt) => pt.r * this.boardSize + pt.c));
        const maxCells = isOC ? 3 : 2;
        const rawTargets = [];
        for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
          for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
            if (exclSet.has(r * this.boardSize + c)) continue;
            const v = this.board[r][c];
            if (
              (v === BLACK || v === WHITE || v === BLUE) &&
              v !== player &&
              !this.isStoneHiddenByFogFor(r, c, player) &&
              !this.isStoneImmuneTo(r, c, 'destroy')
            ) {
              rawTargets.push({ r, c, stone: v });
            }
          }
        }
        if (excludeList.length === 0) {
          if (rawTargets.length < 2) return [];
          const hasValidCombo = (a) => {
            for (let j = 0; j < rawTargets.length; j++) {
              const b = rawTargets[j];
              if (a.r === b.r && a.c === b.c) continue;
              if (!this._hasDuplicateChainGroup([a, b])) return true;
              if (isOC && rawTargets.length >= 3) {
                for (let k = j + 1; k < rawTargets.length; k++) {
                  const d = rawTargets[k];
                  if ((d.r === a.r && d.c === a.c) || (d.r === b.r && d.c === b.c)) continue;
                  if (!this._hasDuplicateChainGroup([a, b, d])) return true;
                }
              }
            }
            return false;
          };
          return rawTargets.filter(hasValidCombo);
        }
        if (excludeList.length === maxCells - 1) {
          return rawTargets.filter((t) => !this._hasDuplicateChainGroup(excludeList.concat([t])));
        }
        if (excludeList.length === 1 && isOC && rawTargets.length === 1) {
          return rawTargets.filter((t) => !this._hasDuplicateChainGroup(excludeList.concat([t])));
        }
        return rawTargets;
      }

      if (type === 'spreading_ember') {
        const targets = [];
        for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
          for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
            if (
              this.board[r][c] !== EMPTY ||
              this.isFogGhostAt(r, c) ||
              this.isBarrier(r, c) ||
              this.isBurned(r, c) ||
              this.isForcedTarget(r, c) ||
              this.getSanctuaryAt(r, c) ||
              this.getBoardItemAt(r, c) ||
              this.isBlockedByOwnerZone(r, c, player)
            ) {
              continue;
            }
            if (this._countCasterLegalEmptyCells(player, [{ r, c }]) < 1) continue;
            targets.push({ r, c });
          }
        }
        return targets;
      }

      if (type === 'ice_slide') {
        const targets = [];
        const dirs = ['up', 'down', 'left', 'right'];
        for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
          for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
            const v = this.board[r][c];
            if (v !== BLACK && v !== WHITE && v !== BLUE) continue;
            if (!isOC && v !== player) continue;
            if (this.isFakeStone(r, c) || this.isStoneImmuneTo(r, c, 'ice_slide')) continue;
            const validDirs = [];
            for (let di = 0; di < dirs.length; di++) {
              if (this._computeIceSlidePlan(r, c, dirs[di], player, isOC).ok) {
                validDirs.push(dirs[di]);
              }
            }
            if (validDirs.length > 0) {
              targets.push({ r, c, stone: v, dirs: validDirs });
            }
          }
        }
        return targets;
      }

      if (type === 'mimic_box') {
        const excludeList = Array.isArray(options && options.excludeList) ? options.excludeList : [];
        const exclSet = new Set(excludeList.map((pt) => pt.r * this.boardSize + pt.c));
        const isFakeStep = Boolean(options && options.fakeStep);
        if (isFakeStep) {
          const totalOpen = this._countCasterLegalEmptyCells(player);
          if (totalOpen < 2) return [];
          const targets = [];
          for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
            for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
              if (exclSet.has(r * this.boardSize + c)) continue;
              if (
                this.board[r][c] !== EMPTY ||
                this.isFogGhostAt(r, c) ||
                this.isBarrier(r, c) ||
                this.isBurned(r, c) ||
                this.isForcedTarget(r, c) ||
                this.getBoardItemAt(r, c) ||
                this.getMimicBoxAt(r, c) ||
                this.isBlockedByOwnerZone(r, c, player)
              ) {
                continue;
              }
              targets.push({ r, c });
            }
          }
          return targets;
        }
        const targets = [];
        for (let i = 0; i < (this.boardItems || []).length; i++) {
          const it = this.boardItems[i];
          if (!it || !this.isInSafeZone(it.r, it.c)) continue;
          if (exclSet.has(it.r * this.boardSize + it.c)) continue;
          if (this.getSanctuaryAt(it.r, it.c) || this.getMimicBoxAt(it.r, it.c)) continue;
          targets.push({ r: it.r, c: it.c });
        }
        return targets;
      }

      if (type === 'blood_oath') {
        const sacNeed = isOC ? 1 : 2;
        const excludeList = Array.isArray(options && options.excludeList) ? options.excludeList : [];
        const exclSet = new Set(excludeList.map((pt) => pt.r * this.boardSize + pt.c));
        const stage = (options && options.stage) || 'sacrifice';
        const allOwn = [];
        const nonImmuneOwn = [];
        for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
          for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
            if (this.board[r][c] !== player || this.isFakeStone(r, c)) continue;
            if (exclSet.has(r * this.boardSize + c)) continue;
            const pt = { r, c };
            allOwn.push(pt);
            if (!this.isPermanentFullImmune(r, c)) nonImmuneOwn.push(pt);
          }
        }
        if (stage === 'protect') {
          return nonImmuneOwn.length > 0 ? nonImmuneOwn : allOwn;
        }
        const minTotalNeeded = isOC ? 2 : 3;
        if (excludeList.length === 0 && nonImmuneOwn.length < minTotalNeeded) {
          return [];
        }
        return nonImmuneOwn;
      }

      if (type === 'meteor_sacrifice') {
        const targets = [];
        for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
          for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
            if (this.board[r][c] === player && !this.isFakeStone(r, c)) {
              targets.push({ r, c });
            }
          }
        }
        return targets;
      }

      if (type === 'assassinate_pact') {
        const excludeList = Array.isArray(options && options.excludeList) ? options.excludeList : [];
        const exclSet = new Set(excludeList.map((pt) => pt.r * this.boardSize + pt.c));
        const targets = [];
        for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
          for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
            if (exclSet.has(r * this.boardSize + c)) continue;
            const v = this.board[r][c];
            if (
              (v === BLACK || v === WHITE || v === BLUE) &&
              v !== player &&
              !this.isFakeStone(r, c) &&
              !this.isStoneHiddenByFogFor(r, c, player) &&
              !this.isStoneImmuneTo(r, c, 'destroy')
            ) {
              targets.push({ r, c, stone: v });
            }
          }
        }
        return targets;
      }

      if (type === 'overdrive_leap') {
        const firstCell = options && options.firstCell ? options.firstCell : null;
        const canPlaceLeap = (r, c) =>
          this.isInSafeZone(r, c) &&
          this.board[r][c] === EMPTY &&
          !this.isFogGhostAt(r, c) &&
          !this.isBarrier(r, c) &&
          !this.isBurned(r, c) &&
          !this.isLavaTile(r, c) &&
          !this.isBlockedByOwnerZone(r, c, player);

        const targets = [];
        const savedPlayer = this.currentPlayer;
        this.currentPlayer = player;
        try {
          if (firstCell) {
            this.board[firstCell.r][firstCell.c] = player;
            try {
              for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
                for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
                  if (r === firstCell.r && c === firstCell.c) continue;
                  if (!canPlaceLeap(r, c)) continue;
                  if (this.isForbiddenMove(r, c).forbidden) continue;
                  targets.push({ r, c });
                }
              }
            } finally {
              this.board[firstCell.r][firstCell.c] = EMPTY;
            }
            return targets;
          }

          let hasWinningFirst = false;
          for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
            for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
              if (!canPlaceLeap(r, c)) continue;
              if (this.isForbiddenMove(r, c).forbidden) continue;
              if (!hasWinningFirst) {
                this.board[r][c] = player;
                if (this.checkWinAt(r, c, player).won || this.checkDoubleFourAt(r, c, player).won) {
                  hasWinningFirst = true;
                }
                this.board[r][c] = EMPTY;
              }
              targets.push({ r, c });
            }
          }
          if (targets.length < 2 && !hasWinningFirst) return [];
          return targets;
        } finally {
          this.currentPlayer = savedPlayer;
        }
      }

      if (type === 'cataclysm_swap') {
        const nudgeStage = options && options.nudgeStage ? options.nudgeStage : null;
        const dirs4 = [[-1, 0], [1, 0], [0, -1], [0, 1]];
        const canNudgeTo = (nr, nc) =>
          this.isInSafeZone(nr, nc) &&
          this.board[nr][nc] === EMPTY &&
          !this.isBarrier(nr, nc) &&
          !this.isBurned(nr, nc) &&
          !this.isLavaTile(nr, nc) &&
          !this.isBlockedByOwnerZone(nr, nc, player);

        if (nudgeStage === 'dest' && options && options.selectedStone) {
          const st = options.selectedStone;
          const dests = [];
          for (let d = 0; d < dirs4.length; d++) {
            const nr = st.r + dirs4[d][0];
            const nc = st.c + dirs4[d][1];
            if (canNudgeTo(nr, nc)) dests.push({ r: nr, c: nc });
          }
          return dests;
        }

        if (nudgeStage === 'stone') {
          const stones = [];
          for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
            for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
              if (this.board[r][c] !== player || this.isFakeStone(r, c)) continue;
              if (this.isStoneImmuneTo(r, c, 'cataclysm')) continue;
              let hasAdj = false;
              for (let d = 0; d < dirs4.length; d++) {
                if (canNudgeTo(r + dirs4[d][0], c + dirs4[d][1])) {
                  hasAdj = true;
                  break;
                }
              }
              if (hasAdj) stones.push({ r, c });
            }
          }
          return stones;
        }

        const targets = [];
        for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
          for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
            const area = this.getAreaCells(r, c, 4);
            let movable = 0;
            for (let i = 0; i < area.length; i++) {
              const pt = area[i];
              const v = this.board[pt.r][pt.c];
              if (v !== EMPTY && v !== WALL && !this.isStoneImmuneTo(pt.r, pt.c, 'cataclysm')) {
                movable++;
              }
            }
            if (movable >= 2) {
              targets.push({ r, c, count: movable });
            }
          }
        }
        return targets;
      }

      if (type === 'crown_gambit') {
        const targets = [];
        const savedPlayer = this.currentPlayer;
        this.currentPlayer = player;
        try {
          for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
            for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
              if (
                this.board[r][c] !== EMPTY ||
                this.isBarrier(r, c) ||
                this.isBurned(r, c) ||
                this.isLavaTile(r, c) ||
                this.isForcedTarget(r, c) ||
                this.getBoardItemAt(r, c) ||
                this.isBlockedByOwnerZone(r, c, player)
              ) {
                continue;
              }
              if (this.isForbiddenMove(r, c).forbidden) continue;
              targets.push({ r, c });
            }
          }
        } finally {
          this.currentPlayer = savedPlayer;
        }
        return targets;
      }

      return [];
    }

    _computeShockwavePlan(originR, originC, radius = 1) {
      const plan = [];
      const mutations = [];
      const movedDestKeys = new Set();
      const players = this.getPlayers();
      const maxDist = Math.max(1, radius);

      try {
        for (let dist = maxDist; dist >= 1; dist--) {
          for (let dr = -dist; dr <= dist; dr++) {
            for (let dc = -dist; dc <= dist; dc++) {
              if (Math.max(Math.abs(dr), Math.abs(dc)) !== dist) continue;
              const sr = originR + dr;
              const sc = originC + dc;
              if (!this.isInSafeZone(sr, sc)) continue;
              const srKey = sr * this.boardSize + sc;
              if (movedDestKeys.has(srKey)) continue;
              const stone = this.board[sr][sc];
              if (stone === EMPTY) continue;
              if (this.isStoneImmuneTo(sr, sc, 'shockwave')) continue;

              const dirR = Math.sign(dr);
              const dirC = Math.sign(dc);
              const t1r = sr + dirR;
              const t1c = sc + dirC;
              if (!this.inBounds(t1r, t1c)) continue;

              let dest = null;
              if (this.board[t1r][t1c] === EMPTY) {
                dest = { r: t1r, c: t1c, leaped: false };
              } else {
                const t2r = sr + dirR * 2;
                const t2c = sc + dirC * 2;
                if (this.inBounds(t2r, t2c) && this.board[t2r][t2c] === EMPTY) {
                  dest = { r: t2r, c: t2c, leaped: true };
                }
              }
              if (!dest) continue;

              this.board[sr][sc] = EMPTY;
              this.board[dest.r][dest.c] = stone;

              let wins = false;
              if (this.isInSafeZone(dest.r, dest.c)) {
                if (stone === JOKER) {
                  for (let p = 0; p < players.length; p++) {
                    if (this.checkWinAt(dest.r, dest.c, players[p]).won) {
                      wins = true;
                      break;
                    }
                  }
                } else {
                  wins = this.checkWinAt(dest.r, dest.c, stone).won;
                }
              }

              if (wins) {
                this.board[dest.r][dest.c] = EMPTY;
                this.board[sr][sc] = stone;
                continue;
              }

              mutations.push({ sr, sc, tr: dest.r, tc: dest.c, stone });
              movedDestKeys.add(dest.r * this.boardSize + dest.c);
              plan.push({
                from: { r: sr, c: sc },
                to: { r: dest.r, c: dest.c },
                stone,
                leaped: dest.leaped
              });
            }
          }
        }
      } finally {
        for (let i = mutations.length - 1; i >= 0; i--) {
          const m = mutations[i];
          this.board[m.tr][m.tc] = EMPTY;
          this.board[m.sr][m.sc] = m.stone;
        }
      }

      return plan;
    }

    _getShockwavePushableCount(originR, originC, radius = 1) {
      return this._computeShockwavePlan(originR, originC, radius).length;
    }

    _applyShockwave(originR, originC, radius = 1) {
      const plan = this._computeShockwavePlan(originR, originC, radius);
      const pushed = [];
      for (let i = 0; i < plan.length; i++) {
        const mv = plan[i];
        const sr = mv.from.r;
        const sc = mv.from.c;
        const tr = mv.to.r;
        const tc = mv.to.c;
        const stone = this.board[sr][sc];
        if (stone === EMPTY || this.board[tr][tc] !== EMPTY) continue;

        this.board[tr][tc] = stone;
        this.turnPlaced[tr][tc] = this.turnPlaced[sr][sc];
        this.board[sr][sc] = EMPTY;
        this.turnPlaced[sr][sc] = 0;

        this._moveStoneMetadata(sr, sc, tr, tc);
        this._clearDestinationFloor(tr, tc);

        pushed.push({
          from: { r: sr, c: sc },
          to: { r: tr, c: tc },
          stone,
          leaped: Boolean(mv.leaped)
        });
      }
      if (pushed.length > 0) {
        this._triggerChainCurseForAffected(pushed.map((m) => m.to), 'move', this.currentPlayer);
      }
      this._syncLegacyForcedTarget();
      return pushed;
    }

    selectPendingSwapOwn(r, c) {
      if (!this.pendingItem || this.pendingItem.type !== 'swap' || this.gameOver) {
        return { ok: false, reason: 'no_pending_swap' };
      }
      const player = this.pendingItem.player;
      const oppTargets = this.getValidItemTargets('swap', player, { r, c });
      if (oppTargets.length === 0) {
        return { ok: false, reason: 'invalid_swap_own' };
      }
      this.pendingItem.step = 2;
      this.pendingItem.selectedOwn = { r, c };
      this.pendingItem.validTargets = oppTargets;
      return { ok: true, pendingItem: this.pendingItem };
    }

    selectPendingLaserAnchor(r, c) {
      if (!this.pendingItem || this.pendingItem.type !== 'line_laser' || this.gameOver) {
        return { ok: false, reason: 'no_pending_laser' };
      }
      if (!this.isInSafeZone(r, c)) {
        return { ok: false, reason: 'invalid_laser_anchor' };
      }
      const targets = [];
      for (let i = 0; i < LASER_AXES.length; i++) {
        const ax = LASER_AXES[i];
        const line = this.getLaserLineCells(r, c, ax.id, 1);
        for (let j = 0; j < line.length; j++) {
          const pt = line[j];
          if (pt.r === r && pt.c === c) continue;
          targets.push({ r: pt.r, c: pt.c, axis: ax.id });
        }
      }
      this.pendingItem.step = 2;
      this.pendingItem.selectedAnchor = { r, c };
      this.pendingItem.validTargets = targets;
      return { ok: true, pendingItem: this.pendingItem };
    }

    selectPendingForceFirst(r, c) {
      if (!this.pendingItem || this.pendingItem.type !== 'force_target' || this.gameOver) {
        return { ok: false, reason: 'no_pending_force' };
      }
      const player = this.pendingItem.player;
      if (!this.pendingItem.overclocked) {
        return this.applyPendingItem({ r, c });
      }
      const next1 = this.getNextPlayer(player);
      const next2 = this.getNextPlayer(next1);
      const validFirst = this.getValidItemTargets('force_target', player, null, { targetPlayer: next1 });
      if (!validFirst.some((t) => t.r === r && t.c === c)) {
        return { ok: false, reason: 'invalid_target' };
      }
      if (next2 === player) {
        return this.applyPendingItem({ first: { r, c } });
      }
      const secondTargets = this.getValidItemTargets('force_target', player, null, {
        targetPlayer: next2,
        exclude: { r, c }
      });
      if (secondTargets.length === 0) {
        return this.applyPendingItem({ first: { r, c } });
      }
      this.pendingItem.step = 2;
      this.pendingItem.selectedFirstForce = { r, c, targetPlayer: next1 };
      this.pendingItem.validTargets = secondTargets;
      return { ok: true, pendingItem: this.pendingItem };
    }

    selectPendingStep(payload = {}) {
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        return { ok: false, reason: 'invalid_payload' };
      }
      if (!this.pendingItem || this.gameOver) {
        return { ok: false, reason: 'no_pending_item' };
      }
      const pi = this.pendingItem;
      const { type, player } = pi;
      const isOC = Boolean(pi.overclocked);

      if (type === 'swap') {
        return this.selectPendingSwapOwn(payload.r, payload.c);
      }
      if (type === 'line_laser') {
        return this.selectPendingLaserAnchor(payload.r, payload.c);
      }
      if (type === 'force_target') {
        return this.selectPendingForceFirst(payload.r, payload.c);
      }

      if (type === 'stone_wall') {
        const needed = isOC ? 3 : 2;
        const selectedWalls = Array.isArray(pi.selectedWallCells) ? pi.selectedWallCells.slice() : [];
        if (payload.undoWall || Number.isInteger(payload.cancelIndex)) {
          if (selectedWalls.length === 0) return { ok: false, reason: 'no_moves_to_undo' };
          const idx = Number.isInteger(payload.cancelIndex) ? payload.cancelIndex : selectedWalls.length - 1;
          if (idx < 0 || idx >= selectedWalls.length) return { ok: false, reason: 'invalid_target' };
          const nextWalls = selectedWalls.slice(0, idx).concat(selectedWalls.slice(idx + 1));
          pi.selectedWallCells = nextWalls;
          pi.selectedFirstCell = nextWalls[0] || null;
          pi.step = nextWalls.length + 1;
          pi.stepOptions = null;
          pi.validTargets = this.getValidItemTargets('stone_wall', player, null, {
            overclocked: isOC,
            excludeCells: nextWalls
          });
          return { ok: true, pendingItem: pi, undone: true };
        }
        const { r, c } = payload;
        if (!Number.isInteger(r) || !Number.isInteger(c)) return { ok: false, reason: 'invalid_target' };
        const existIdx = selectedWalls.findIndex((p) => p.r === r && p.c === c);
        if (existIdx >= 0) {
          const nextWalls = selectedWalls.slice(0, existIdx).concat(selectedWalls.slice(existIdx + 1));
          pi.selectedWallCells = nextWalls;
          pi.selectedFirstCell = nextWalls[0] || null;
          pi.step = nextWalls.length + 1;
          pi.stepOptions = null;
          pi.validTargets = this.getValidItemTargets('stone_wall', player, null, {
            overclocked: isOC,
            excludeCells: nextWalls
          });
          return { ok: true, pendingItem: pi, deselected: true };
        }
        if (!pi.validTargets.some((t) => t.r === r && t.c === c)) {
          return { ok: false, reason: 'invalid_target' };
        }
        const nextWalls = selectedWalls.concat([{ r, c }]);
        if (nextWalls.length >= needed) {
          return this.applyPendingItem({ cells: nextWalls });
        }
        const nextTargets = this.getValidItemTargets('stone_wall', player, null, {
          overclocked: isOC,
          excludeCells: nextWalls
        });
        if (nextTargets.length === 0) {
          return { ok: false, reason: 'invalid_target' };
        }
        pi.selectedWallCells = nextWalls;
        pi.selectedFirstCell = nextWalls[0];
        pi.step = nextWalls.length + 1;
        pi.stepOptions = null;
        pi.validTargets = nextTargets;
        return { ok: true, pendingItem: pi };
      }

      if (type === 'double_place') {
        const { r, c } = payload;
        if (!Number.isInteger(r) || !Number.isInteger(c)) return { ok: false, reason: 'invalid_target' };
        if (pi.step === 1) {
          if (!pi.validTargets.some((t) => t.r === r && t.c === c)) {
            return { ok: false, reason: 'invalid_target' };
          }
          const secondTargets = this.getValidItemTargets('double_place', player, null, {
            overclocked: isOC,
            firstCell: { r, c }
          });
          if (secondTargets.length === 0) return { ok: false, reason: 'invalid_target' };
          pi.step = 2;
          pi.selectedFirstCell = { r, c };
          pi.validTargets = secondTargets;
          return { ok: true, pendingItem: pi };
        }
        return this.applyPendingItem({ first: pi.selectedFirstCell, second: { r, c } });
      }

      if (type === 'fake_stone') {
        const selectedFakes = Array.isArray(pi.selectedFakeCells) ? pi.selectedFakeCells.slice() : [];
        if (payload && payload.deselect) {
          if (selectedFakes.length === 0) return { ok: false, reason: 'invalid_target' };
          selectedFakes.pop();
          const fakeTargets = this.getValidItemTargets('fake_stone', player, null, {
            overclocked: isOC,
            excludeList: selectedFakes
          });
          if (fakeTargets.length === 0) return { ok: false, reason: 'invalid_target' };
          pi.selectedFakeCells = selectedFakes;
          pi.isRealStep = false;
          pi.step = selectedFakes.length + 1;
          pi.validTargets = fakeTargets;
          return { ok: true, pendingItem: pi };
        }

        const { r, c } = payload;
        if (!Number.isInteger(r) || !Number.isInteger(c)) return { ok: false, reason: 'invalid_target' };

        const existIdx = selectedFakes.findIndex((p) => p.r === r && p.c === c);
        if (existIdx !== -1) {
          selectedFakes.splice(existIdx, 1);
          const fakeTargets = this.getValidItemTargets('fake_stone', player, null, {
            overclocked: isOC,
            excludeList: selectedFakes
          });
          if (fakeTargets.length === 0) return { ok: false, reason: 'invalid_target' };
          pi.selectedFakeCells = selectedFakes;
          pi.isRealStep = false;
          pi.step = selectedFakes.length + 1;
          pi.validTargets = fakeTargets;
          return { ok: true, pendingItem: pi };
        }

        if (pi.isRealStep) {
          if (!pi.validTargets.some((t) => t.r === r && t.c === c)) {
            return { ok: false, reason: 'invalid_target' };
          }
          return this.applyPendingItem({
            fakeCells: selectedFakes,
            realCell: { r, c }
          });
        }

        if (!pi.validTargets.some((t) => t.r === r && t.c === c)) {
          return { ok: false, reason: 'invalid_target' };
        }

        const nextFakes = [...selectedFakes, { r, c }];
        const maxFakes = isOC ? 2 : 1;
        if (nextFakes.length < maxFakes) {
          const nextFakeTargets = this.getValidItemTargets('fake_stone', player, null, {
            overclocked: isOC,
            excludeList: nextFakes
          });
          if (nextFakeTargets.length > 0) {
            pi.selectedFakeCells = nextFakes;
            pi.isRealStep = false;
            pi.step = nextFakes.length + 1;
            pi.validTargets = nextFakeTargets;
            return { ok: true, pendingItem: pi };
          }
        }

        const realTargets = this.getValidItemTargets('fake_stone', player, null, {
          overclocked: isOC,
          realStep: true,
          excludeList: nextFakes
        });
        if (realTargets.length === 0) return { ok: false, reason: 'invalid_target' };
        pi.selectedFakeCells = nextFakes;
        pi.isRealStep = true;
        pi.step = nextFakes.length + 1;
        pi.validTargets = realTargets;
        return { ok: true, pendingItem: pi };
      }

      if (type === 'landmine' || type === 'drop_joker') {
        const { r, c } = payload;
        if (!Number.isInteger(r) || !Number.isInteger(c)) return { ok: false, reason: 'invalid_target' };
        if (type === 'drop_joker') {
          return this.applyPendingItem({ cells: [{ r, c }] });
        }
        if (!isOC) {
          return this.applyPendingItem({ r, c });
        }
        if (pi.step === 1) {
          if (!pi.validTargets.some((t) => t.r === r && t.c === c)) {
            return { ok: false, reason: 'invalid_target' };
          }
          const secondTargets = this.getValidItemTargets(type, player, null, {
            overclocked: true,
            exclude: { r, c }
          });
          if (secondTargets.length === 0) {
            return this.applyPendingItem({ cells: [{ r, c }] });
          }
          pi.step = 2;
          pi.selectedFirstCell = { r, c };
          pi.validTargets = secondTargets;
          return { ok: true, pendingItem: pi };
        }
        return this.applyPendingItem({ cells: [pi.selectedFirstCell, { r, c }] });
      }

      if (type === 'mirror_flip') {
        if (pi.step === 1) {
          const { r, c } = payload;
          const match = pi.validTargets.find((t) => t.r === r && t.c === c);
          if (!match) return { ok: false, reason: 'invalid_target' };
          const opts = [];
          if (match.horizontal) opts.push({ id: 'horizontal', label: '좌우 반전 ↔', axis: 'horizontal' });
          if (match.vertical) opts.push({ id: 'vertical', label: '상하 반전 ↕', axis: 'vertical' });
          pi.step = 2;
          pi.selectedCenter = { r, c };
          pi.stepOptions = opts;
          return { ok: true, pendingItem: pi };
        }
        if (payload.axis && pi.selectedCenter) {
          return this.applyPendingItem({ center: pi.selectedCenter, axis: payload.axis });
        }
        return { ok: false, reason: 'invalid_target' };
      }

      if (type === 'telekinesis') {
        const movesSoFar = Array.isArray(pi.telekinesisMoves) ? pi.telekinesisMoves : [];
        if (payload.finish) {
          if (movesSoFar.length === 0) return { ok: false, reason: 'invalid_target' };
          return this.applyPendingItem({ moves: movesSoFar });
        }
        if (payload.undoMove || Number.isInteger(payload.cancelIndex)) {
          if (movesSoFar.length === 0) {
            if (pi.selectedStone) {
              pi.selectedStone = null;
              pi.step = 1;
              pi.validTargets = this._getTelekinesisTargets(movesSoFar, null);
              return { ok: true, pendingItem: pi, deselected: true };
            }
            return { ok: false, reason: 'no_moves_to_undo' };
          }
          const idx = Number.isInteger(payload.cancelIndex)
            ? payload.cancelIndex
            : movesSoFar.length - 1;
          if (idx < 0 || idx >= movesSoFar.length) {
            return { ok: false, reason: 'invalid_target' };
          }
          const nextMoves = movesSoFar.slice(0, idx).concat(movesSoFar.slice(idx + 1));
          pi.telekinesisMoves = nextMoves;
          pi.selectedStone = null;
          pi.step = 1;
          pi.validTargets = this._getTelekinesisTargets(nextMoves, null);
          return { ok: true, pendingItem: pi, undone: true };
        }
        if (payload.deselect) {
          pi.selectedStone = null;
          pi.step = 1;
          pi.validTargets = this._getTelekinesisTargets(movesSoFar, null);
          return { ok: true, pendingItem: pi, deselected: true };
        }
        const { r, c } = payload;
        if (!Number.isInteger(r) || !Number.isInteger(c)) return { ok: false, reason: 'invalid_target' };
        if (pi.step === 1) {
          // Clicking an already-queued ghost stone destination cancels that queued move
          const cancelIdx = movesSoFar.findIndex((mv) => mv.to.r === r && mv.to.c === c);
          if (cancelIdx !== -1) {
            const nextMoves = movesSoFar.slice(0, cancelIdx).concat(movesSoFar.slice(cancelIdx + 1));
            pi.telekinesisMoves = nextMoves;
            pi.selectedStone = null;
            pi.step = 1;
            pi.validTargets = this._getTelekinesisTargets(nextMoves, null);
            return { ok: true, pendingItem: pi, undone: true };
          }
          const picked = (pi.validTargets || []).find((t) => t.r === r && t.c === c);
          if (!picked) return { ok: false, reason: 'invalid_target' };
          const dests = this._getTelekinesisTargets(movesSoFar, { r, c, stone: picked.stone });
          if (dests.length === 0) return { ok: false, reason: 'invalid_target' };
          pi.step = 2;
          pi.selectedStone = { r, c, stone: picked.stone };
          pi.validTargets = dests;
          return { ok: true, pendingItem: pi };
        }
        if (pi.step === 2 && pi.selectedStone) {
          // Clicking the selected stone again cancels selection
          if (r === pi.selectedStone.r && c === pi.selectedStone.c) {
            pi.selectedStone = null;
            pi.step = 1;
            pi.validTargets = this._getTelekinesisTargets(movesSoFar, null);
            return { ok: true, pendingItem: pi, deselected: true };
          }
          if (!(pi.validTargets || []).some((t) => t.r === r && t.c === c)) {
            // Clicking another movable stone directly switches selection
            const movableStones = this._getTelekinesisTargets(movesSoFar, null);
            const switched = movableStones.find((t) => t.r === r && t.c === c);
            if (switched) {
              const dests = this._getTelekinesisTargets(movesSoFar, { r, c, stone: switched.stone });
              if (dests.length > 0) {
                pi.selectedStone = { r, c, stone: switched.stone };
                pi.validTargets = dests;
                return { ok: true, pendingItem: pi, switched: true };
              }
            }
            return { ok: false, reason: 'invalid_target' };
          }
          const nextMoves = movesSoFar.concat([
            {
              from: { r: pi.selectedStone.r, c: pi.selectedStone.c },
              to: { r, c },
              stone: pi.selectedStone.stone
            }
          ]);
          pi.telekinesisMoves = nextMoves;
          pi.selectedStone = null;
          if (nextMoves.length >= 3) {
            return this.applyPendingItem({ moves: nextMoves });
          }
          const nextStones = this._getTelekinesisTargets(nextMoves, null);
          if (nextStones.length === 0) {
            return this.applyPendingItem({ moves: nextMoves });
          }
          pi.step = 1;
          pi.validTargets = nextStones;
          return { ok: true, pendingItem: pi };
        }
        return { ok: false, reason: 'invalid_target' };
      }

      if (type === 'pandora_drop') {
        let targetPlayer = payload.targetPlayer;
        if (!targetPlayer && Number.isInteger(payload.r) && Number.isInteger(payload.c) && this.isInSafeZone(payload.r, payload.c)) {
          const stoneOwner = this.board[payload.r][payload.c];
          if (stoneOwner !== EMPTY && stoneOwner !== player && stoneOwner !== JOKER && stoneOwner !== WALL) {
            targetPlayer = stoneOwner;
          }
        }
        if (!targetPlayer) return { ok: false, reason: 'invalid_target' };
        return this.applyPendingItem({ targetPlayer });
      }

      if (type === 'tricolor_cycle') {
        if (payload.direction === 'cw' || payload.direction === 'ccw') {
          return this.applyPendingItem({ direction: payload.direction });
        }
        return { ok: false, reason: 'invalid_target' };
      }

      if (type === 'steal_item') {
        const targetPlayer = payload.targetPlayer;
        const slot = payload.slot === 'overclock' ? 'overclock' : 'normal';
        const match = (pi.validTargets || []).find(
          (t) => t.targetPlayer === targetPlayer && t.slot === slot
        );
        if (!match || !match.type) {
          return { ok: false, reason: 'invalid_target' };
        }
        const stolenType = match.type;
        const sourceSlot = pi.sourceSlot === 'overclock' ? 'overclock' : (pi.sourceSlot === 'debug' ? 'debug' : 'normal');
        const stealOverclock = Boolean(pi.overclocked);
        const bonusFree = Boolean(pi.overclocked || pi.bonusFreeAction);
        const stolenFrom = { targetPlayer, slot, type: stolenType };
        // Try activating the stolen item immediately (overclocked steal upgrades the stolen item too)
        this.pendingItem = null;
        const res = this._activateResolvedItem(stolenType, player, sourceSlot, stealOverclock, {
          bonusFreeAction: bonusFree,
          stolenFrom
        });
        if (!res.ok) {
          // Burn opponent's unusable item + consume steal_item cleanly instead of deadlocking
          this.undoStack.push(this.cloneState());
          if (sourceSlot === 'overclock') this.overclockItems[player] = null;
          else if (sourceSlot === 'normal') this.heldItems[player] = null;
          if (slot === 'overclock') this.overclockItems[targetPlayer] = null;
          else this.heldItems[targetPlayer] = null;
          const stolenMeta = ITEM_META[stolenType];
          this._recordUsedItem(player, 'steal_item', bonusFree);
          this._addLog(
            'item',
            `${bonusFree ? '⚡[강화] ' : ''}#${this.moveCount} ${this.formatPlayerTag(player)} [아이템 뺏기 🦝] ${this.formatPlayerTag(targetPlayer)}의 [${stolenMeta ? stolenMeta.name : stolenType}] 강탈 후 대상 없어 소각${bonusFree ? ' (차례 유지)' : ''}`,
            { player }
          );
          const itemEvent = {
            type: 'steal_item',
            player,
            triggerPos: null,
            fizzled: true,
            freeAction: bonusFree,
            sourceSlot,
            overclocked: bonusFree,
            detail: { targetPlayer, slot, stolenType, burned: true },
            spawnedItem: null
          };
          this.lastItemEvent = itemEvent;
          if (bonusFree) {
            return {
              ok: true,
              freeAction: true,
              move: null,
              gameOver: false,
              itemEvent,
              awaitingItemTarget: false
            };
          }
          this.moveCount += 1;
          const moveRecord = { r: -1, c: -1, player, moveNumber: this.moveCount, isItemAction: true };
          this.moveHistory.push(moveRecord);
          this.lastMove = moveRecord;
          return this._finishTurn(player, moveRecord, itemEvent);
        }
        return res;
      }

      if (type === 'slot_shift') {
        return this.applyPendingItem(payload);
      }

      if (type === 'gust_blow') {
        const width = isOC ? 3 : 1;
        const buildAxisOpts = (cr, cc) => {
          const opts = [];
          const hasLeft = this._computeGustBlowPlan(cr, cc, 'left', width, player).ok;
          const hasRight = this._computeGustBlowPlan(cr, cc, 'right', width, player).ok;
          const hasUp = this._computeGustBlowPlan(cr, cc, 'up', width, player).ok;
          const hasDown = this._computeGustBlowPlan(cr, cc, 'down', width, player).ok;
          if (hasLeft || hasRight) {
            opts.push({ id: 'row', axis: 'row', label: '가로 줄 ↔', primary: true });
          }
          if (hasUp || hasDown) {
            opts.push({ id: 'col', axis: 'col', label: '세로 줄 ↕', primary: opts.length === 0 });
          }
          return opts;
        };
        const buildDirOpts = (cr, cc, axis) => {
          const defs = axis === 'row'
            ? [
                { id: 'left', label: '왼쪽으로 ⬅️' },
                { id: 'right', label: '오른쪽으로 ➡️' }
              ]
            : [
                { id: 'up', label: '위쪽으로 ⬆️' },
                { id: 'down', label: '아래쪽으로 ⬇️' }
              ];
          const opts = [];
          for (let i = 0; i < defs.length; i++) {
            if (this._computeGustBlowPlan(cr, cc, defs[i].id, width, player).ok) {
              opts.push({
                id: defs[i].id,
                dir: defs[i].id,
                label: defs[i].label,
                primary: opts.length === 0
              });
            }
          }
          return opts;
        };

        if (pi.step === 1) {
          const { r, c } = payload;
          if (!Number.isInteger(r) || !Number.isInteger(c)) return { ok: false, reason: 'invalid_target' };
          const axisOpts = buildAxisOpts(r, c);
          if (axisOpts.length === 0) return { ok: false, reason: 'invalid_target' };
          pi.step = 2;
          pi.selectedCenter = { r, c };
          pi.selectedAxis = null;
          pi.stepOptions = axisOpts;
          return { ok: true, pendingItem: pi };
        }
        if (pi.step === 2 && pi.selectedCenter) {
          if (payload.dir) {
            return this.applyPendingItem({ center: pi.selectedCenter, dir: payload.dir });
          }
          let chosenAxis = (payload.axis === 'row' || payload.axis === 'col') ? payload.axis : null;
          if (!chosenAxis && Number.isInteger(payload.r) && Number.isInteger(payload.c)) {
            const dr = payload.r - pi.selectedCenter.r;
            const dc = payload.c - pi.selectedCenter.c;
            if (dr !== 0 || dc !== 0) {
              chosenAxis = Math.abs(dr) <= Math.abs(dc) ? 'row' : 'col';
            }
          }
          if (!chosenAxis) return { ok: false, reason: 'invalid_target' };
          const dirOpts = buildDirOpts(pi.selectedCenter.r, pi.selectedCenter.c, chosenAxis);
          if (dirOpts.length === 0) return { ok: false, reason: 'invalid_target' };
          pi.step = 3;
          pi.selectedAxis = chosenAxis;
          pi.stepOptions = dirOpts;
          return { ok: true, pendingItem: pi };
        }
        if (pi.step === 3 && pi.selectedCenter) {
          if (payload.backToAxis) {
            const axisOpts = buildAxisOpts(pi.selectedCenter.r, pi.selectedCenter.c);
            if (axisOpts.length === 0) return { ok: false, reason: 'invalid_target' };
            pi.step = 2;
            pi.selectedAxis = null;
            pi.stepOptions = axisOpts;
            return { ok: true, pendingItem: pi };
          }
          if (!payload.dir) return { ok: false, reason: 'invalid_target' };
          return this.applyPendingItem({ center: pi.selectedCenter, dir: payload.dir });
        }
        return { ok: false, reason: 'invalid_target' };
      }

      if (type === 'cool_lava' || type === 'treasure_magnet') {
        const { r, c } = payload;
        if (!Number.isInteger(r) || !Number.isInteger(c)) return { ok: false, reason: 'invalid_target' };
        if (!isOC) {
          return this.applyPendingItem({ r, c });
        }
        if (pi.step === 1) {
          if (!pi.validTargets.some((t) => t.r === r && t.c === c)) {
            return { ok: false, reason: 'invalid_target' };
          }
          let secondTargets = [];
          if (type === 'cool_lava') {
            this.board[r][c] = player;
            try {
              secondTargets = this.getValidItemTargets('cool_lava', player, null, {
                overclocked: true,
                exclude: { r, c }
              });
            } finally {
              this.board[r][c] = EMPTY;
            }
          } else {
            secondTargets = this.getValidItemTargets('treasure_magnet', player, null, {
              overclocked: true,
              exclude: { r, c }
            });
          }
          if (secondTargets.length === 0) {
            return this.applyPendingItem({ cells: [{ r, c }] });
          }
          pi.step = 2;
          pi.selectedFirstCell = { r, c };
          pi.validTargets = secondTargets;
          return { ok: true, pendingItem: pi };
        }
        return this.applyPendingItem({ cells: [pi.selectedFirstCell, { r, c }] });
      }

      if (type === 'time_lock') {
        const maxCells = isOC ? 3 : 2;
        const selected = Array.isArray(pi.selectedTimeLockCells) ? pi.selectedTimeLockCells.slice() : [];
        if (payload.finish) {
          if (selected.length === 0) return { ok: false, reason: 'invalid_target' };
          return this.applyPendingItem({ cells: selected });
        }
        if (payload.deselect || payload.undoMove) {
          if (selected.length === 0) return { ok: false, reason: 'invalid_target' };
          selected.pop();
          pi.selectedTimeLockCells = selected;
          pi.step = selected.length + 1;
          pi.validTargets = this.getValidItemTargets('time_lock', player, null, { overclocked: isOC, excludeList: selected });
          return { ok: true, pendingItem: pi, deselected: true };
        }
        const { r, c } = payload;
        if (!Number.isInteger(r) || !Number.isInteger(c)) return { ok: false, reason: 'invalid_target' };
        const existIdx = selected.findIndex((p) => p.r === r && p.c === c);
        if (existIdx !== -1) {
          selected.splice(existIdx, 1);
          pi.selectedTimeLockCells = selected;
          pi.step = selected.length + 1;
          pi.validTargets = this.getValidItemTargets('time_lock', player, null, { overclocked: isOC, excludeList: selected });
          return { ok: true, pendingItem: pi, deselected: true };
        }
        if (!pi.validTargets.some((t) => t.r === r && t.c === c)) {
          return { ok: false, reason: 'invalid_target' };
        }
        const nextSelected = selected.concat([{ r, c }]);
        if (nextSelected.length >= maxCells) {
          return this.applyPendingItem({ cells: nextSelected });
        }
        const nextTargets = this.getValidItemTargets('time_lock', player, null, { overclocked: isOC, excludeList: nextSelected });
        if (nextTargets.length === 0) {
          return this.applyPendingItem({ cells: nextSelected });
        }
        pi.selectedTimeLockCells = nextSelected;
        pi.step = nextSelected.length + 1;
        pi.validTargets = nextTargets;
        return { ok: true, pendingItem: pi };
      }

      if (type === 'chain_curse') {
        const maxCells = isOC ? 3 : 2;
        const selected = Array.isArray(pi.selectedChainCells) ? pi.selectedChainCells.slice() : [];
        if (payload.finish) {
          if (selected.length < 2 || this._hasDuplicateChainGroup(selected)) {
            return { ok: false, reason: 'invalid_target' };
          }
          return this.applyPendingItem({ cells: selected });
        }
        if (payload.deselect || payload.undoMove) {
          if (selected.length === 0) return { ok: false, reason: 'invalid_target' };
          selected.pop();
          pi.selectedChainCells = selected;
          pi.step = selected.length + 1;
          pi.validTargets = this.getValidItemTargets('chain_curse', player, null, { overclocked: isOC, excludeList: selected });
          return { ok: true, pendingItem: pi, deselected: true };
        }
        const { r, c } = payload;
        if (!Number.isInteger(r) || !Number.isInteger(c)) return { ok: false, reason: 'invalid_target' };
        const existIdx = selected.findIndex((p) => p.r === r && p.c === c);
        if (existIdx !== -1) {
          selected.splice(existIdx, 1);
          pi.selectedChainCells = selected;
          pi.step = selected.length + 1;
          pi.validTargets = this.getValidItemTargets('chain_curse', player, null, { overclocked: isOC, excludeList: selected });
          return { ok: true, pendingItem: pi, deselected: true };
        }
        if (!pi.validTargets.some((t) => t.r === r && t.c === c)) {
          return { ok: false, reason: 'invalid_target' };
        }
        const nextSelected = selected.concat([{ r, c }]);
        if (nextSelected.length >= maxCells) {
          return this.applyPendingItem({ cells: nextSelected });
        }
        const nextTargets = this.getValidItemTargets('chain_curse', player, null, { overclocked: isOC, excludeList: nextSelected });
        if (nextTargets.length === 0) {
          if (nextSelected.length >= 2) {
            return this.applyPendingItem({ cells: nextSelected });
          }
          return { ok: false, reason: 'invalid_target' };
        }
        pi.selectedChainCells = nextSelected;
        pi.step = nextSelected.length + 1;
        pi.validTargets = nextTargets;
        return { ok: true, pendingItem: pi };
      }

      if (type === 'ice_slide') {
        const dirDefs = [
          { id: 'up', label: '위쪽으로 ⬆️' },
          { id: 'down', label: '아래쪽으로 ⬇️' },
          { id: 'left', label: '왼쪽으로 ⬅️' },
          { id: 'right', label: '오른쪽으로 ➡️' }
        ];
        if (pi.step === 1) {
          const { r, c } = payload;
          if (!Number.isInteger(r) || !Number.isInteger(c)) return { ok: false, reason: 'invalid_target' };
          const match = (pi.validTargets || []).find((t) => t.r === r && t.c === c);
          if (!match) return { ok: false, reason: 'invalid_target' };
          const opts = [];
          for (let i = 0; i < dirDefs.length; i++) {
            const plan = this._computeIceSlidePlan(r, c, dirDefs[i].id, player, isOC);
            if (plan.ok) {
              opts.push({
                id: dirDefs[i].id,
                dir: dirDefs[i].id,
                label: `${dirDefs[i].label} (${plan.path.length - 1}칸${plan.exitedSafeZone ? ' · 밖으로' : ''})`,
                primary: opts.length === 0
              });
            }
          }
          if (opts.length === 0) return { ok: false, reason: 'invalid_target' };
          pi.step = 2;
          pi.selectedSlideStone = { r, c, stone: match.stone };
          pi.stepOptions = opts;
          return { ok: true, pendingItem: pi };
        }
        if (pi.step === 2 && pi.selectedSlideStone) {
          if (payload.deselect) {
            pi.step = 1;
            pi.selectedSlideStone = null;
            pi.stepOptions = null;
            pi.validTargets = this.getValidItemTargets('ice_slide', player, null, { overclocked: isOC });
            return { ok: true, pendingItem: pi, deselected: true };
          }
          if (!payload.dir) return { ok: false, reason: 'invalid_target' };
          return this.applyPendingItem({
            from: { r: pi.selectedSlideStone.r, c: pi.selectedSlideStone.c },
            dir: payload.dir
          });
        }
        return { ok: false, reason: 'invalid_target' };
      }

      if (type === 'mimic_box') {
        const selectedBoxes = Array.isArray(pi.selectedMimicCells) ? pi.selectedMimicCells.slice() : [];
        if (payload.deselect || payload.undoMove) {
          if (selectedBoxes.length === 0) return { ok: false, reason: 'invalid_target' };
          selectedBoxes.pop();
          pi.selectedMimicCells = selectedBoxes;
          pi.isMimicFakeStep = false;
          pi.step = selectedBoxes.length + 1;
          pi.validTargets = this.getValidItemTargets('mimic_box', player, null, { overclocked: isOC, excludeList: selectedBoxes });
          return { ok: true, pendingItem: pi, deselected: true };
        }
        const { r, c } = payload;
        if (!Number.isInteger(r) || !Number.isInteger(c)) return { ok: false, reason: 'invalid_target' };
        if (!isOC) {
          return this.applyPendingItem({ cells: [{ r, c }] });
        }
        const existIdx = selectedBoxes.findIndex((p) => p.r === r && p.c === c);
        if (existIdx !== -1) {
          selectedBoxes.splice(existIdx, 1);
          pi.selectedMimicCells = selectedBoxes;
          pi.isMimicFakeStep = false;
          pi.step = selectedBoxes.length + 1;
          pi.validTargets = this.getValidItemTargets('mimic_box', player, null, { overclocked: true, excludeList: selectedBoxes });
          return { ok: true, pendingItem: pi, deselected: true };
        }
        if (pi.isMimicFakeStep) {
          if (!pi.validTargets.some((t) => t.r === r && t.c === c)) {
            return { ok: false, reason: 'invalid_target' };
          }
          if (pi.mimicLatentMode) {
            return this.applyPendingItem({
              latentAmbush: true,
              fakeCell: { r, c }
            });
          }
          return this.applyPendingItem({
            cells: selectedBoxes,
            fakeCell: { r, c }
          });
        }
        if (!pi.validTargets.some((t) => t.r === r && t.c === c)) {
          return { ok: false, reason: 'invalid_target' };
        }
        const nextBoxes = selectedBoxes.concat([{ r, c }]);
        if (nextBoxes.length < 2) {
          const nextBoxTargets = this.getValidItemTargets('mimic_box', player, null, { overclocked: true, excludeList: nextBoxes });
          if (nextBoxTargets.length > 0) {
            pi.selectedMimicCells = nextBoxes;
            pi.isMimicFakeStep = false;
            pi.step = nextBoxes.length + 1;
            pi.validTargets = nextBoxTargets;
            return { ok: true, pendingItem: pi };
          }
        }
        const fakeTargets = this.getValidItemTargets('mimic_box', player, null, {
          overclocked: true,
          fakeStep: true,
          excludeList: nextBoxes
        });
        if (fakeTargets.length === 0) {
          return this.applyPendingItem({ cells: nextBoxes, fakeCell: null });
        }
        pi.selectedMimicCells = nextBoxes;
        pi.isMimicFakeStep = true;
        pi.step = nextBoxes.length + 1;
        pi.validTargets = fakeTargets;
        return { ok: true, pendingItem: pi };
      }

      if (type === 'blood_oath') {
        const sacNeed = isOC ? 1 : 2;
        const protMax = isOC ? 2 : 1;
        const selectedSac = Array.isArray(pi.selectedSacrificeCells) ? pi.selectedSacrificeCells.slice() : [];
        const selectedProt = Array.isArray(pi.selectedProtectCells) ? pi.selectedProtectCells.slice() : [];

        if (payload.finish && selectedSac.length >= sacNeed && selectedProt.length >= 1) {
          return this.applyPendingItem({
            sacrificeCells: selectedSac,
            protectCells: selectedProt
          });
        }
        if (payload.deselect || payload.undoMove) {
          if (selectedProt.length > 0) {
            selectedProt.pop();
            pi.selectedProtectCells = selectedProt;
            pi.bloodOathStage = 'protect';
            pi.step = selectedSac.length + selectedProt.length + 1;
            pi.stepOptions = null;
            pi.validTargets = this.getValidItemTargets('blood_oath', player, null, {
              overclocked: isOC,
              stage: 'protect',
              excludeList: selectedSac.concat(selectedProt)
            });
            return { ok: true, pendingItem: pi, deselected: true };
          }
          if (selectedSac.length > 0) {
            selectedSac.pop();
            pi.selectedSacrificeCells = selectedSac;
            pi.bloodOathStage = 'sacrifice';
            pi.step = selectedSac.length + 1;
            pi.stepOptions = null;
            pi.validTargets = this.getValidItemTargets('blood_oath', player, null, {
              overclocked: isOC,
              stage: 'sacrifice',
              excludeList: selectedSac
            });
            return { ok: true, pendingItem: pi, deselected: true };
          }
          return { ok: false, reason: 'invalid_target' };
        }

        const { r, c } = payload;
        if (!Number.isInteger(r) || !Number.isInteger(c)) return { ok: false, reason: 'invalid_target' };

        const protIdx = selectedProt.findIndex((p) => p.r === r && p.c === c);
        if (protIdx !== -1) {
          selectedProt.splice(protIdx, 1);
          pi.selectedProtectCells = selectedProt;
          pi.bloodOathStage = 'protect';
          pi.step = selectedSac.length + selectedProt.length + 1;
          pi.stepOptions = selectedProt.length >= 1
            ? [{ id: 'finish_blood_oath', label: `🩸 영구 면역 완료 (${selectedProt.length}개 보호)`, finish: true, primary: true }]
            : null;
          pi.validTargets = this.getValidItemTargets('blood_oath', player, null, {
            overclocked: isOC,
            stage: 'protect',
            excludeList: selectedSac.concat(selectedProt)
          });
          return { ok: true, pendingItem: pi, deselected: true };
        }

        const sacIdx = selectedSac.findIndex((p) => p.r === r && p.c === c);
        if (sacIdx !== -1) {
          selectedSac.splice(sacIdx, 1);
          pi.selectedSacrificeCells = selectedSac;
          pi.selectedProtectCells = [];
          pi.bloodOathStage = 'sacrifice';
          pi.step = selectedSac.length + 1;
          pi.stepOptions = null;
          pi.validTargets = this.getValidItemTargets('blood_oath', player, null, {
            overclocked: isOC,
            stage: 'sacrifice',
            excludeList: selectedSac
          });
          return { ok: true, pendingItem: pi, deselected: true };
        }

        if (!pi.validTargets.some((t) => t.r === r && t.c === c)) {
          return { ok: false, reason: 'invalid_target' };
        }

        if (selectedSac.length < sacNeed) {
          const nextSac = selectedSac.concat([{ r, c }]);
          pi.selectedSacrificeCells = nextSac;
          if (nextSac.length < sacNeed) {
            pi.bloodOathStage = 'sacrifice';
            pi.step = nextSac.length + 1;
            pi.stepOptions = null;
            pi.validTargets = this.getValidItemTargets('blood_oath', player, null, {
              overclocked: isOC,
              stage: 'sacrifice',
              excludeList: nextSac
            });
            return { ok: true, pendingItem: pi };
          }
          pi.bloodOathStage = 'protect';
          pi.step = nextSac.length + 1;
          pi.stepOptions = null;
          pi.validTargets = this.getValidItemTargets('blood_oath', player, null, {
            overclocked: isOC,
            stage: 'protect',
            excludeList: nextSac
          });
          return { ok: true, pendingItem: pi };
        }

        const nextProt = selectedProt.concat([{ r, c }]);
        if (nextProt.length >= protMax) {
          return this.applyPendingItem({
            sacrificeCells: selectedSac,
            protectCells: nextProt
          });
        }
        const remProtTargets = this.getValidItemTargets('blood_oath', player, null, {
          overclocked: isOC,
          stage: 'protect',
          excludeList: selectedSac.concat(nextProt)
        });
        if (remProtTargets.length === 0) {
          return this.applyPendingItem({
            sacrificeCells: selectedSac,
            protectCells: nextProt
          });
        }
        pi.selectedProtectCells = nextProt;
        pi.bloodOathStage = 'protect';
        pi.step = selectedSac.length + nextProt.length + 1;
        pi.validTargets = remProtTargets;
        pi.stepOptions = [
          { id: 'finish_blood_oath', label: `🩸 영구 면역 완료 (${nextProt.length}개 보호)`, finish: true, primary: true }
        ];
        return { ok: true, pendingItem: pi };
      }

      if (type === 'assassinate_pact') {
        const selected = Array.isArray(pi.selectedAssassinateCells) ? pi.selectedAssassinateCells.slice() : [];
        if (payload.finish && selected.length >= 1) {
          return this.applyPendingItem({ cells: selected });
        }
        if (payload.deselect || payload.undoMove) {
          if (selected.length === 0) return { ok: false, reason: 'invalid_target' };
          selected.pop();
          pi.selectedAssassinateCells = selected;
          pi.step = selected.length + 1;
          pi.stepOptions = selected.length >= 1
            ? [{ id: 'finish_assassinate', label: `🗡️ ${selected.length}개 파괴 완료`, finish: true, primary: true }]
            : null;
          pi.validTargets = this.getValidItemTargets('assassinate_pact', player, null, {
            overclocked: isOC,
            excludeList: selected
          });
          return { ok: true, pendingItem: pi, deselected: true };
        }
        const { r, c } = payload;
        if (!Number.isInteger(r) || !Number.isInteger(c)) return { ok: false, reason: 'invalid_target' };
        const existIdx = selected.findIndex((p) => p.r === r && p.c === c);
        if (existIdx !== -1) {
          selected.splice(existIdx, 1);
          pi.selectedAssassinateCells = selected;
          pi.step = selected.length + 1;
          pi.stepOptions = selected.length >= 1
            ? [{ id: 'finish_assassinate', label: `🗡️ ${selected.length}개 파괴 완료`, finish: true, primary: true }]
            : null;
          pi.validTargets = this.getValidItemTargets('assassinate_pact', player, null, {
            overclocked: isOC,
            excludeList: selected
          });
          return { ok: true, pendingItem: pi, deselected: true };
        }
        if (!pi.validTargets.some((t) => t.r === r && t.c === c)) {
          return { ok: false, reason: 'invalid_target' };
        }
        const nextSel = selected.concat([{ r, c }]);
        if (nextSel.length >= 2) {
          return this.applyPendingItem({ cells: nextSel });
        }
        const nextTargets = this.getValidItemTargets('assassinate_pact', player, null, {
          overclocked: isOC,
          excludeList: nextSel
        });
        if (nextTargets.length === 0) {
          return this.applyPendingItem({ cells: nextSel });
        }
        pi.selectedAssassinateCells = nextSel;
        pi.step = 2;
        pi.validTargets = nextTargets;
        pi.stepOptions = [
          { id: 'finish_assassinate', label: '🗡️ 1개만 파괴하고 완료', finish: true, primary: true }
        ];
        return { ok: true, pendingItem: pi };
      }

      if (type === 'overdrive_leap') {
        if (payload.deselect || payload.undoMove) {
          if (!pi.selectedFirstCell) return { ok: false, reason: 'invalid_target' };
          pi.selectedFirstCell = null;
          pi.step = 1;
          pi.validTargets = this.getValidItemTargets('overdrive_leap', player, null, { overclocked: isOC });
          return { ok: true, pendingItem: pi, deselected: true };
        }
        const { r, c } = payload;
        if (!Number.isInteger(r) || !Number.isInteger(c)) return { ok: false, reason: 'invalid_target' };
        if (pi.step === 1 || !pi.selectedFirstCell) {
          if (!pi.validTargets.some((t) => t.r === r && t.c === c)) {
            return { ok: false, reason: 'invalid_target' };
          }
          // Immediate win on 1st placement skips needing 2nd stone!
          const prevV = this.board[r][c];
          this.board[r][c] = player;
          const winsFirst = this.checkWinAt(r, c, player).won || this.checkDoubleFourAt(r, c, player).won;
          this.board[r][c] = prevV;
          if (winsFirst) {
            return this.applyPendingItem({ first: { r, c }, second: null });
          }
          const secondTargets = this.getValidItemTargets('overdrive_leap', player, null, {
            overclocked: isOC,
            firstCell: { r, c }
          });
          if (secondTargets.length === 0) {
            return this.applyPendingItem({ first: { r, c }, second: null });
          }
          pi.selectedFirstCell = { r, c };
          pi.step = 2;
          pi.validTargets = secondTargets;
          return { ok: true, pendingItem: pi };
        }
        if (pi.selectedFirstCell.r === r && pi.selectedFirstCell.c === c) {
          pi.selectedFirstCell = null;
          pi.step = 1;
          pi.validTargets = this.getValidItemTargets('overdrive_leap', player, null, { overclocked: isOC });
          return { ok: true, pendingItem: pi, deselected: true };
        }
        if (!pi.validTargets.some((t) => t.r === r && t.c === c)) {
          return { ok: false, reason: 'invalid_target' };
        }
        return this.applyPendingItem({ first: pi.selectedFirstCell, second: { r, c } });
      }

      if (type === 'cataclysm_swap') {
        if (!isOC) {
          const { r, c } = payload;
          if (!Number.isInteger(r) || !Number.isInteger(c)) return { ok: false, reason: 'invalid_target' };
          return this.applyPendingItem({ step: 1, r, c });
        }
        // Overclocked cataclysm_swap:
        // Step 1 shuffles 4x4 exactly once (non-cancellable) and checks 5-in-a-row / 4-awakening / double-4.
        // Steps 2-3 pick 1 own stone -> orthogonal adjacent empty cell without ever re-running Step 1 shuffle.
        if (!pi.cataclysmShuffled) {
          if (pi.step !== 1) return { ok: false, reason: 'invalid_target' };
          const { r, c } = payload;
          if (!Number.isInteger(r) || !Number.isInteger(c)) return { ok: false, reason: 'invalid_target' };
          if (!pi.validTargets.some((t) => t.r === r && t.c === c)) {
            return { ok: false, reason: 'invalid_target' };
          }
          const snapBefore = this.cloneState();
          const shuffleOut = this._executeCataclysmShuffle(r, c, player);
          if (!shuffleOut.ok) return { ok: false, reason: 'invalid_target' };
          this.undoStack.push(snapBefore);
          if (pi.sourceSlot === 'overclock') this.overclockItems[player] = null;
          else if (pi.sourceSlot === 'normal') this.heldItems[player] = null;
          if (pi.stolenFrom) {
            if (pi.stolenFrom.slot === 'overclock') this.overclockItems[pi.stolenFrom.targetPlayer] = null;
            else this.heldItems[pi.stolenFrom.targetPlayer] = null;
          }
          pi.fromHeld = false;
          pi.cataclysmShuffled = true;
          pi.cataclysmCenter = { r, c };
          pi.cataclysmMoves = shuffleOut.moves;
          pi.cataclysmAnimatedInStep1 = false;

          const catWin = this._checkCataclysmWin(
            player,
            shuffleOut.moves.map((m) => m.to)
          );
          if (catWin) {
            this.pendingItem = null;
            this.moveCount += 1;
            const winMove = { r, c, player, moveNumber: this.moveCount, isItemAction: true, isFreeAction: false };
            this.moveHistory.push(winMove);
            this.lastMove = winMove;
            this._recordUsedItem(player, 'cataclysm_swap', true);
            const itemEvent = {
              type: 'cataclysm_swap',
              player,
              triggerPos: null,
              fizzled: false,
              freeAction: false,
              sourceSlot: pi.sourceSlot,
              overclocked: true,
              detail: {
                center: { r, c },
                areaCells: shuffleOut.areaCells,
                moves: shuffleOut.moves,
                nudgeMove: null,
                count: shuffleOut.moves.length,
                shuffleAnimatedInStep1: false
              },
              spawnedItem: null
            };
            this.lastItemEvent = itemEvent;
            this._addLog(
              'item',
              `⚡[강화] #${this.moveCount} ${this.formatPlayerTag(player)} [대격변 회오리 🌪️] ${formatCoord(r, c)} 4×4 돌 ${shuffleOut.moves.length}개 재배치`,
              { player }
            );
            const wtLabel = catWin.winType === 'double_four' ? '쌍4' : (catWin.winType === 'four' ? '4목 각성' : '5목');
            this._addLog(
              'system',
              `🏆 대격변 회오리로 ${this.formatPlayerTag(catWin.winner)} ${wtLabel} 승리!`,
              { player: catWin.winner }
            );
            return {
              ok: true,
              freeAction: false,
              move: winMove,
              gameOver: true,
              winner: catWin.winner,
              winType: catWin.winType || 'five',
              winningLine: catWin.winningLine,
              winningLines: catWin.winningLines || null,
              decisionDetail: null,
              penaltyPlayer: null,
              shrinkEvent: null,
              itemEvent,
              acquiredItem: null,
              spawnedItem: null,
              spawnedItems: [],
              overclockMutations: [],
              bombExplosions: [],
              mineExplosion: null,
              combatTriggers: this._flushCombatTriggers(),
              traitEvents: this._flushTraitEvents(),
              crownEvents: this._flushCrownEvents(),
              awaitingItemTarget: false
            };
          }

          const nudgeStones = this.getValidItemTargets('cataclysm_swap', player, null, {
            overclocked: true,
            nudgeStage: 'stone'
          });
          if (nudgeStones.length === 0) {
            return this.applyPendingItem({ step: 2, finishNudge: true });
          }
          pi.step = 2;
          pi.cataclysmAnimatedInStep1 = true;
          pi.selectedNudgeStone = null;
          pi.validTargets = nudgeStones;
          pi.stepOptions = [
            { id: 'skip_nudge', label: '🌪️ 추가 이동 건너뛰기 (바로 착수)', finish: true, primary: false }
          ];
          return {
            ok: true,
            pendingItem: pi,
            intermediateMoves: shuffleOut.moves,
            intermediateCenter: { r, c }
          };
        }

        if (payload.finish) {
          return this.applyPendingItem({ step: pi.step, finishNudge: true });
        }
        if (payload.deselect || payload.undoMove) {
          if (pi.step === 3 && pi.selectedNudgeStone) {
            pi.selectedNudgeStone = null;
            pi.step = 2;
            pi.validTargets = this.getValidItemTargets('cataclysm_swap', player, null, {
              overclocked: true,
              nudgeStage: 'stone'
            });
            pi.stepOptions = [
              { id: 'skip_nudge', label: '🌪️ 추가 이동 건너뛰기 (바로 착수)', finish: true, primary: false }
            ];
            return { ok: true, pendingItem: pi, deselected: true };
          }
          return { ok: false, reason: 'invalid_target' };
        }

        const { r, c } = payload;
        if (!Number.isInteger(r) || !Number.isInteger(c)) return { ok: false, reason: 'invalid_target' };
        if (pi.step === 2) {
          if (!pi.validTargets.some((t) => t.r === r && t.c === c)) {
            return { ok: false, reason: 'invalid_target' };
          }
          const dests = this.getValidItemTargets('cataclysm_swap', player, null, {
            overclocked: true,
            nudgeStage: 'dest',
            selectedStone: { r, c }
          });
          if (dests.length === 0) return { ok: false, reason: 'invalid_target' };
          pi.selectedNudgeStone = { r, c };
          pi.step = 3;
          pi.validTargets = dests;
          pi.stepOptions = [
            { id: 'deselect_nudge', label: '↩️ 다른 내 돌 선택', deselect: true },
            { id: 'skip_nudge', label: '🌪️ 추가 이동 건너뛰기 (바로 착수)', finish: true }
          ];
          return { ok: true, pendingItem: pi };
        }
        if (pi.step === 3 && pi.selectedNudgeStone) {
          if (pi.selectedNudgeStone.r === r && pi.selectedNudgeStone.c === c) {
            pi.selectedNudgeStone = null;
            pi.step = 2;
            pi.validTargets = this.getValidItemTargets('cataclysm_swap', player, null, {
              overclocked: true,
              nudgeStage: 'stone'
            });
            pi.stepOptions = [
              { id: 'skip_nudge', label: '🌪️ 추가 이동 건너뛰기 (바로 착수)', finish: true, primary: false }
            ];
            return { ok: true, pendingItem: pi, deselected: true };
          }
          if (!pi.validTargets.some((t) => t.r === r && t.c === c)) {
            return { ok: false, reason: 'invalid_target' };
          }
          return this.applyPendingItem({
            step: 3,
            nudgeFrom: pi.selectedNudgeStone,
            nudgeTo: { r, c }
          });
        }
        return { ok: false, reason: 'invalid_target' };
      }

      return { ok: false, reason: 'unsupported_step' };
    }

    _executeInstantItem(itemType, player, sourceSlot, overclocked, extra = {}) {
      const meta = ITEM_META[itemType];
      if (!meta) return { ok: false, reason: 'unknown_item' };
      const bonusFreeAction = Boolean(extra.bonusFreeAction);
      const stolenFrom = extra.stolenFrom || null;
      const copiedFrom = extra.copiedFrom || null;
      const stolenFallback = Boolean(extra.stolenFallback);
      const snapshotBefore = this.cloneState();

      const consumeSourceAndStolen = () => {
        if (sourceSlot === 'overclock') this.overclockItems[player] = null;
        else if (sourceSlot === 'normal') this.heldItems[player] = null;
        if (stolenFrom) {
          if (stolenFrom.slot === 'overclock') this.overclockItems[stolenFrom.targetPlayer] = null;
          else this.heldItems[stolenFrom.targetPlayer] = null;
        }
      };

      const prefixNote = copiedFrom
        ? '[복사] '
        : (stolenFrom ? '[강탈] ' : (stolenFallback ? '[빈손 변환] ' : ''));
      const ocPrefix = (overclocked || bonusFreeAction) ? '⚡[강화] ' : '';

      if (itemType === 'reverse_turn') {
        this.undoStack.push(snapshotBefore);
        consumeSourceAndStolen();
        this.turnDirection *= -1;
        this.defenseObligations = [];
        let timeBonus = null;
        if (overclocked) {
          const players = this.getPlayers();
          for (let i = 0; i < players.length; i++) {
            const p = players[i];
            this.turnTimeBonuses[p] = {
              extraSec: p === player ? REVERSE_BONUS_SEC : -REVERSE_PENALTY_SEC,
              roundsLeft: REVERSE_BONUS_ROUNDS
            };
          }
          timeBonus = { extraSec: REVERSE_BONUS_SEC, oppExtraSec: -REVERSE_PENALTY_SEC, roundsLeft: REVERSE_BONUS_ROUNDS };
        }
        const dirIcon = this.turnDirection === -1 ? '↺' : '↻';
        const dirLabel = this.turnDirection === -1 ? '역방향' : '순방향';
        const freeMoveNum = this.moveCount;
        this.moveHistory.push({
          r: -1,
          c: -1,
          player,
          moveNumber: freeMoveNum,
          isFreeAction: true
        });
        this._recordUsedItem(player, 'reverse_turn', Boolean(overclocked || bonusFreeAction));
        const bonusTxt = timeBonus ? ` · ${REVERSE_BONUS_ROUNDS}바퀴간 시전자 +${REVERSE_BONUS_SEC}초 / 상대 -${REVERSE_PENALTY_SEC}초` : '';
        this._addLog(
          'item',
          `${ocPrefix}#${freeMoveNum} ${prefixNote}${this.formatPlayerTag(player)} [${meta.name} ${dirIcon}] 사용 → ${dirLabel}으로 순서 변경${bonusTxt} (차례 유지)`,
          { player }
        );
        const itemEvent = {
          type: 'reverse_turn',
          player,
          triggerPos: null,
          fizzled: false,
          freeAction: true,
          sourceSlot,
          overclocked: overclocked || bonusFreeAction,
          detail: { turnDirection: this.turnDirection, timeBonus, copiedFrom, stolenFrom, stolenFallback },
          spawnedItem: null
        };
        this.lastItemEvent = itemEvent;
        return {
          ok: true,
          freeAction: true,
          move: null,
          gameOver: false,
          winner: null,
          winType: null,
          winningLine: null,
          winningLines: null,
          decisionDetail: null,
          penaltyPlayer: null,
          shrinkEvent: null,
          itemEvent,
          spawnedItem: null,
          awaitingItemTarget: false
        };
      }

      if (itemType === 'drop_joker' && !overclocked) {
        const candidates = this.getValidItemTargets('drop_joker', player, null, { overclocked: false });
        if (candidates.length === 0) {
          return { ok: false, reason: 'no_valid_targets' };
        }
        this.undoStack.push(snapshotBefore);
        consumeSourceAndStolen();
        const pick = candidates[Math.floor(Math.random() * candidates.length)];
        this.board[pick.r][pick.c] = JOKER;
        this.turnPlaced[pick.r][pick.c] = this.moveCount;
        this._clearDestinationFloor(pick.r, pick.c);
        this.moveHistory.push({ r: pick.r, c: pick.c, player, moveNumber: this.moveCount, isItemAction: true, isFreeAction: true });
        this._recordUsedItem(player, 'drop_joker', Boolean(overclocked || bonusFreeAction));
        this._addLog(
          'item',
          `${ocPrefix}#${this.moveCount} ${prefixNote}${this.formatPlayerTag(player)} [별돌 추가 투하 🌠] ${formatCoord(pick.r, pick.c)}에 공용 별돌(★) 생성 (차례 유지)`,
          { player }
        );
        const itemEvent = {
          type: 'drop_joker',
          player,
          triggerPos: { r: pick.r, c: pick.c },
          fizzled: false,
          freeAction: true,
          sourceSlot,
          overclocked: bonusFreeAction,
          detail: { cells: [pick], copiedFrom, stolenFrom, stolenFallback },
          spawnedItem: null
        };
        this.lastItemEvent = itemEvent;
        return {
          ok: true,
          freeAction: true,
          move: null,
          gameOver: false,
          winner: null,
          winType: null,
          winningLine: null,
          winningLines: null,
          decisionDetail: null,
          penaltyPlayer: null,
          shrinkEvent: null,
          itemEvent,
          spawnedItem: null,
          awaitingItemTarget: false
        };
      }

      if (itemType === 'slot_shift') {
        this.undoStack.push(snapshotBefore);
        consumeSourceAndStolen();
        const players = this.getPlayers();
        const oldHeld = {};
        for (let i = 0; i < players.length; i++) {
          const p = players[i];
          oldHeld[p] = this.heldItems[p] ? { ...this.heldItems[p] } : null;
        }
        const newHeld = { [BLACK]: null, [WHITE]: null, [BLUE]: null };
        for (let i = 0; i < players.length; i++) {
          const p = players[i];
          const nextP = this.getNextPlayer(p);
          newHeld[nextP] = oldHeld[p];
        }
        this.heldItems = newHeld;

        const isOcShift = Boolean(overclocked || bonusFreeAction);
        const upgrades = [];
        let mythicToPickFrom = null;

        if (isOcShift) {
          const tierOrder = ['common', 'tactical', 'rare', 'mythic'];
          const activeMapId = this.isMapActive() ? this.mapId : 'none';
          const rollNextTierItem = (curType) => {
            const curMeta = ITEM_META[curType];
            if (!curMeta) return null;
            const idx = tierOrder.indexOf(curMeta.tier);
            if (idx < 0 || idx >= tierOrder.length - 1) return null;
            const nextTier = tierOrder[idx + 1];
            const pool = ITEM_TYPES.filter(
              (t) =>
                ITEM_META[t] &&
                ITEM_META[t].tier === nextTier &&
                (!ITEM_META[t].exclusiveMap || ITEM_META[t].exclusiveMap === activeMapId)
            );
            if (pool.length === 0) return null;
            return pool[Math.floor(Math.random() * pool.length)];
          };

          const recHeld = this.heldItems[player];

          if (recHeld && recHeld.type && ITEM_META[recHeld.type]) {
            const heldMeta = ITEM_META[recHeld.type];
            if (heldMeta.tier === 'mythic') {
              mythicToPickFrom = recHeld.type;
            } else {
              const upType = rollNextTierItem(recHeld.type);
              if (upType) {
                upgrades.push({ slot: 'normal', fromType: recHeld.type, toType: upType });
                this.heldItems[player] = {
                  type: upType,
                  acquiredTurn: this.moveCount,
                  fallbackType: null
                };
              }
            }
          }
        }

        if (mythicToPickFrom) {
          const otherMythics = ITEM_TYPES.filter(
            (t) => ITEM_META[t] && ITEM_META[t].tier === 'mythic' && t !== mythicToPickFrom
          );
          const origMeta = ITEM_META[mythicToPickFrom];
          const mythicOpts = otherMythics.map((t) => {
            const mm = ITEM_META[t];
            return {
              id: t,
              label: `${mm.icon} ${mm.name} (신화 변경)`,
              itemType: t,
              primary: true
            };
          });
          mythicOpts.push({
            id: mythicToPickFrom,
            label: `그대로 유지: ${origMeta.icon} ${origMeta.name}`,
            itemType: mythicToPickFrom,
            primary: false
          });
          this.pendingItem = {
            type: 'slot_shift',
            player,
            triggerPos: null,
            step: 2,
            selectedOwn: null,
            selectedAnchor: null,
            selectedFirstForce: null,
            selectedFirstCell: null,
            selectedFakeCells: [],
            isRealStep: false,
            selectedCenter: null,
            selectedStone: null,
            telekinesisMoves: [],
            validTargets: mythicOpts.map((o) => ({ itemType: o.itemType })),
            stepOptions: mythicOpts,
            originalMythicType: mythicToPickFrom,
            slotShiftUpgrades: upgrades,
            slotShiftPrefixNote: prefixNote,
            fromHeld: false,
            sourceSlot,
            overclocked: true,
            bonusFreeAction: Boolean(bonusFreeAction),
            copiedFrom,
            stolenFrom,
            stolenFallback
          };
          return {
            ok: true,
            freeAction: false,
            gameOver: false,
            awaitingItemTarget: true,
            pickedItemType: 'slot_shift',
            sourceSlot,
            overclocked: true,
            pendingItem: this.pendingItem
          };
        }

        const isFree = Boolean(bonusFreeAction) && this._hasAnyLegalMoveFor(player);
        const effMove = isFree ? this.moveCount : this.moveCount + 1;
        this.moveCount = effMove;
        const moveRecord = { r: -1, c: -1, player, moveNumber: effMove, isItemAction: true, isFreeAction: isFree };
        this.moveHistory.push(moveRecord);
        if (!isFree) this.lastMove = moveRecord;
        this._recordUsedItem(player, 'slot_shift', Boolean(isOcShift));
        const dirIcon = this.turnDirection === -1 ? '↺' : '↻';
        const upgradeNote = upgrades.length > 0
          ? ` · 승급(${upgrades.map((u) => `${ITEM_META[u.fromType].name}→${ITEM_META[u.toType].name}`).join(', ')})`
          : '';
        this._addLog(
          'item',
          `${ocPrefix}#${effMove} ${prefixNote}${this.formatPlayerTag(player)} [슬롯 대이동 🎰] 일반 슬롯 ${dirIcon} 한 칸 강제 회전${upgradeNote}${isFree ? ' (차례 유지)' : ''}`,
          { player }
        );
        const itemEvent = {
          type: 'slot_shift',
          player,
          triggerPos: null,
          fizzled: false,
          freeAction: isFree,
          sourceSlot,
          overclocked: isOcShift,
          detail: { turnDirection: this.turnDirection, upgrades, copiedFrom, stolenFrom, stolenFallback },
          spawnedItem: null
        };
        this.lastItemEvent = itemEvent;
        if (isFree) {
          return {
            ok: true,
            freeAction: true,
            move: null,
            gameOver: false,
            winner: null,
            winType: null,
            winningLine: null,
            winningLines: null,
            decisionDetail: null,
            penaltyPlayer: null,
            shrinkEvent: null,
            itemEvent,
            spawnedItem: null,
            awaitingItemTarget: false
          };
        }
        return this._finishTurn(player, moveRecord, itemEvent);
      }

      if (itemType === 'fog_peek') {
        const hiddenTargets = this.getValidItemTargets('fog_peek', player, null, { overclocked: false });
        if (hiddenTargets.length === 0) {
          return { ok: false, reason: 'no_fog_hidden_stones' };
        }
        this.undoStack.push(snapshotBefore);
        consumeSourceAndStolen();
        this.fogPeekPlayer = player;
        this.moveHistory.push({ r: -1, c: -1, player, moveNumber: this.moveCount, isItemAction: true, isFreeAction: true });
        this._recordUsedItem(player, 'fog_peek', Boolean(bonusFreeAction));
        this._addLog(
          'item',
          `${ocPrefix}#${this.moveCount} ${prefixNote}${this.formatPlayerTag(player)} [안개 훔쳐보기 🔭] 이번 턴 안개·연막 속 숨겨진 돌 ${hiddenTargets.length}개 투시 (차례 유지)`,
          { player }
        );
        const itemEvent = {
          type: 'fog_peek',
          player,
          triggerPos: null,
          fizzled: false,
          freeAction: true,
          sourceSlot,
          overclocked: Boolean(bonusFreeAction),
          detail: { hiddenCount: hiddenTargets.length, copiedFrom, stolenFrom, stolenFallback },
          spawnedItem: null
        };
        this.lastItemEvent = itemEvent;
        return {
          ok: true,
          freeAction: true,
          move: null,
          gameOver: false,
          winner: null,
          winType: null,
          winningLine: null,
          winningLines: null,
          decisionDetail: null,
          penaltyPlayer: null,
          shrinkEvent: null,
          itemEvent,
          spawnedItem: null,
          awaitingItemTarget: false
        };
      }

      if (itemType === 'golden_duplicator') {
        const fromOverclockSlot = Boolean(overclocked || sourceSlot === 'overclock');
        const oppositeSlotItem = fromOverclockSlot
          ? (this.heldItems ? this.heldItems[player] : null)
          : (this.overclockItems ? this.overclockItems[player] : null);
        if (!oppositeSlotItem || !oppositeSlotItem.type || !ITEM_META[oppositeSlotItem.type]) {
          return { ok: false, reason: 'no_duplicable_item' };
        }
        const dupMeta = ITEM_META[oppositeSlotItem.type];
        if (dupMeta.tier === 'mythic') {
          return { ok: false, reason: 'no_duplicable_item' };
        }
        const clonedType = oppositeSlotItem.type;
        this.undoStack.push(snapshotBefore);
        consumeSourceAndStolen();

        const isOcChargedClone = Boolean(overclocked);
        let clonedIntoSlot = 'normal';
        if (fromOverclockSlot) {
          clonedIntoSlot = 'overclock';
          const chargeTurns = this.getOverclockChargeTurns(player);
          this.overclockItems[player] = {
            type: clonedType,
            acquiredTurn: this.moveCount,
            insertedTurn: isOcChargedClone ? (this.moveCount - chargeTurns) : this.moveCount,
            mutated: false
          };
        } else {
          clonedIntoSlot = 'normal';
          this.heldItems[player] = {
            type: clonedType,
            acquiredTurn: this.moveCount,
            fallbackType: null
          };
        }

        this.moveHistory.push({ r: -1, c: -1, player, moveNumber: this.moveCount, isItemAction: true, isFreeAction: true });
        this._recordUsedItem(player, 'golden_duplicator', Boolean(overclocked || bonusFreeAction));
        this._addLog(
          'item',
          `${ocPrefix}#${this.moveCount} ${prefixNote}${this.formatPlayerTag(player)} [황금 복제기 🪞] [${dupMeta.name} ${dupMeta.icon}] → ${clonedIntoSlot === 'overclock' ? (isOcChargedClone ? '⚡오버클럭(즉시 강화) 슬롯 복제' : '오버클럭 슬롯 복제') : '일반 슬롯 복제'} (차례 유지)`,
          { player }
        );
        const itemEvent = {
          type: 'golden_duplicator',
          player,
          triggerPos: null,
          fizzled: false,
          freeAction: true,
          sourceSlot,
          overclocked: Boolean(overclocked || bonusFreeAction),
          detail: {
            clonedType,
            clonedIntoSlot,
            instantCharged: isOcChargedClone,
            copiedFrom,
            stolenFrom,
            stolenFallback
          },
          spawnedItem: null
        };
        this.lastItemEvent = itemEvent;
        return {
          ok: true,
          freeAction: true,
          move: null,
          gameOver: false,
          winner: null,
          winType: null,
          winningLine: null,
          winningLines: null,
          decisionDetail: null,
          penaltyPlayer: null,
          shrinkEvent: null,
          itemEvent,
          spawnedItem: null,
          awaitingItemTarget: false
        };
      }

      if (itemType === 'last_stand') {
        this.undoStack.push(snapshotBefore);
        consumeSourceAndStolen();
        const isOcStand = Boolean(overclocked);
        const oppositeSlotKey = sourceSlot === 'overclock' ? 'normal' : 'overclock';
        let sacrificedItem = null;
        if (oppositeSlotKey === 'normal') {
          if (this.heldItems && this.heldItems[player] && this.heldItems[player].type) {
            sacrificedItem = this.heldItems[player].type;
            this.heldItems[player] = null;
          }
        } else if (this.overclockItems && this.overclockItems[player] && this.overclockItems[player].type) {
          sacrificedItem = this.overclockItems[player].type;
          this.overclockItems[player] = null;
        }
        const immTurns = isOcStand ? LAST_STAND_OVERCLOCK_IMMUNITY_TURNS : LAST_STAND_IMMUNITY_TURNS;
        if (!this.lastStandImmunityTurns) {
          this.lastStandImmunityTurns = { [BLACK]: 0, [WHITE]: 0, [BLUE]: 0 };
        }
        this.lastStandImmunityTurns[player] = Math.max(this.lastStandImmunityTurns[player] || 0, immTurns);
        if (!this.lastStandTimePenaltyRounds) {
          this.lastStandTimePenaltyRounds = { [BLACK]: 0, [WHITE]: 0, [BLUE]: 0 };
        }
        if (!this._lastStandPenaltyStartTurn) {
          this._lastStandPenaltyStartTurn = { [BLACK]: -1, [WHITE]: -1, [BLUE]: -1 };
        }
        const timePenaltyApplied = !isOcStand;
        if (timePenaltyApplied) {
          this.lastStandTimePenaltyRounds[player] = 1;
          this._lastStandPenaltyStartTurn[player] = this.moveCount + 1;
        }
        this.moveHistory.push({ r: -1, c: -1, player, moveNumber: this.moveCount, isItemAction: true, isFreeAction: true });
        this._recordUsedItem(player, 'last_stand', Boolean(overclocked || bonusFreeAction));
        const sacMeta = sacrificedItem && ITEM_META[sacrificedItem] ? ITEM_META[sacrificedItem] : null;
        const sacTxt = sacMeta ? ` · 반대 칸 [${sacMeta.name}] 소멸` : ' · 반대 칸 비어 있음';
        const penTxt = timePenaltyApplied ? ` · 다음 차례 1바퀴 ${LAST_STAND_TIME_LIMIT_SEC}초 제한` : ' · 제한시간 페널티 없음';
        this._addLog(
          'item',
          `${ocPrefix}#${this.moveCount} ${prefixNote}${this.formatPlayerTag(player)} [배수의 진 🏰] ${immTurns}턴간 내 모든 돌 밀림·색변환 면역${sacTxt}${penTxt} (차례 유지)`,
          { player }
        );
        const itemEvent = {
          type: 'last_stand',
          player,
          triggerPos: null,
          fizzled: false,
          freeAction: true,
          sourceSlot,
          overclocked: Boolean(overclocked || bonusFreeAction),
          detail: {
            immunityTurns: immTurns,
            sacrificedItem,
            sacrificedSlot: sacrificedItem ? oppositeSlotKey : null,
            timePenaltyApplied,
            copiedFrom,
            stolenFrom,
            stolenFallback
          },
          spawnedItem: null
        };
        this.lastItemEvent = itemEvent;
        return {
          ok: true,
          freeAction: true,
          move: null,
          gameOver: false,
          winner: null,
          winType: null,
          winningLine: null,
          winningLines: null,
          decisionDetail: null,
          penaltyPlayer: null,
          shrinkEvent: null,
          itemEvent,
          spawnedItem: null,
          crownEvents: this._flushCrownEvents(),
          awaitingItemTarget: false
        };
      }

      if (itemType === 'all_in_dice') {
        this.undoStack.push(snapshotBefore);
        consumeSourceAndStolen();
        const isOcDice = Boolean(overclocked);
        const winChance = isOcDice ? ALL_IN_DICE_OVERCLOCK_CHANCE : ALL_IN_DICE_CHANCE;
        const forcedOutcome = extra && typeof extra.forcedDiceSuccess === 'boolean' ? extra.forcedDiceSuccess : null;
        const success = forcedOutcome !== null ? forcedOutcome : (Math.random() < winChance);
        const spawnedCells = [];
        const removedCells = [];
        let instantWin = null;

        if (success) {
          const preferred = [];
          const fallback = [];
          for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
            for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
              if (
                this.board[r][c] !== EMPTY ||
                this.isBarrier(r, c) ||
                this.isBurned(r, c) ||
                this.isLavaTile(r, c) ||
                this.isBlockedByOwnerZone(r, c, player)
              ) {
                continue;
              }
              if (!this.isForcedTarget(r, c) && !this.getBoardItemAt(r, c)) {
                preferred.push({ r, c });
              } else {
                fallback.push({ r, c });
              }
            }
          }
          const shuffleInPlace = (arr) => {
            for (let i = arr.length - 1; i > 0; i--) {
              const j = Math.floor(Math.random() * (i + 1));
              const tmp = arr[i];
              arr[i] = arr[j];
              arr[j] = tmp;
            }
          };
          shuffleInPlace(preferred);
          shuffleInPlace(fallback);
          const pool = preferred.concat(fallback);
          const count = Math.min(2, pool.length);
          for (let i = 0; i < count; i++) {
            const pt = pool[i];
            this.board[pt.r][pt.c] = player;
            this.turnPlaced[pt.r][pt.c] = this.moveCount;
            this._clearDestinationFloor(pt.r, pt.c);
            this.recordFogHiddenStone(pt.r, pt.c, player, { spawnGhost: true });
            spawnedCells.push({ r: pt.r, c: pt.c });
          }
          // Check immediate win (5-in-a-row / 4-in-a-row / double-four)
          const sysWin = this._checkSystemFiveWin(player);
          if (sysWin) {
            instantWin = {
              winner: sysWin.winner,
              winType: sysWin.winType || 'five',
              winningLine: sysWin.winningLine,
              winningLines: null
            };
          } else {
            for (let i = 0; i < spawnedCells.length; i++) {
              const pt = spawnedCells[i];
              const df = this.checkDoubleFourAt(pt.r, pt.c, player);
              if (df.won) {
                this.gameOver = true;
                this._clearAllFogAndGhosts();
                this.winner = player;
                this.winType = 'double_four';
                this.winningLine = df.stones;
                this.winningLines = df.lines;
                this.decisionDetail = null;
                this.penaltyPlayer = null;
                this.criticalThreats = [];
                this.criticalThreatLines = [];
                instantWin = {
                  winner: player,
                  winType: 'double_four',
                  winningLine: df.stones,
                  winningLines: df.lines
                };
                break;
              }
            }
          }
        } else {
          const removeCount = isOcDice ? 1 : 2;
          const ownCandidates = [];
          for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow; r++) {
            for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
              if (
                this.board[r][c] === player &&
                !this.isFakeStone(r, c) &&
                !this.isPermanentFullImmune(r, c)
              ) {
                ownCandidates.push({ r, c });
              }
            }
          }
          for (let i = ownCandidates.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            const tmp = ownCandidates[i];
            ownCandidates[i] = ownCandidates[j];
            ownCandidates[j] = tmp;
          }
          const toDel = ownCandidates.slice(0, Math.min(removeCount, ownCandidates.length));
          for (let i = 0; i < toDel.length; i++) {
            const pt = toDel[i];
            this._recordDestroyedStone(pt.r, pt.c, player, player, false);
            this.board[pt.r][pt.c] = EMPTY;
            this.turnPlaced[pt.r][pt.c] = 0;
            this._clearCellStoneMetadata(pt.r, pt.c);
            removedCells.push({ r: pt.r, c: pt.c, stone: player });
          }
          if (removedCells.length > 0) {
            this._inPreIncrementItemAction = true;
            try {
              this._triggerChainCurseForAffected(removedCells, 'destroy', player);
            } finally {
              this._inPreIncrementItemAction = false;
            }
          }
          // If self-crown (or chain-linked crown) was deleted by dice fail, crown breaks!
          this._checkCrownIntegrity(0, player, true);
        }

        const isFree = !instantWin && this._hasAnyLegalMoveFor(player);
        const effMove = isFree ? this.moveCount : (this.moveCount + 1);
        this.moveCount = effMove;
        const moveRecord = {
          r: spawnedCells[0] ? spawnedCells[0].r : (removedCells[0] ? removedCells[0].r : -1),
          c: spawnedCells[0] ? spawnedCells[0].c : (removedCells[0] ? removedCells[0].c : -1),
          player,
          moveNumber: effMove,
          isItemAction: true,
          isFreeAction: isFree
        };
        this.moveHistory.push(moveRecord);
        if (!isFree) this.lastMove = moveRecord;
        this._recordUsedItem(player, 'all_in_dice', Boolean(overclocked || bonusFreeAction));
        const pct = Math.round(winChance * 100);
        const resultTxt = success
          ? `대성공(${pct}%)! 빈칸에 내 돌 ${spawnedCells.length}개 생성 (${spawnedCells.map((p) => formatCoord(p.r, p.c)).join(', ') || '없음'})`
          : `실패(${100 - pct}%)! 내 돌 ${removedCells.length}개 소멸 (${removedCells.map((p) => formatCoord(p.r, p.c)).join(', ') || '없음'})`;
        this._addLog(
          'item',
          `${ocPrefix}#${effMove} ${prefixNote}${this.formatPlayerTag(player)} [올인 주사위 🎲] ${resultTxt}${isFree ? ' (차례 유지)' : ''}`,
          { player }
        );
        const itemEvent = {
          type: 'all_in_dice',
          player,
          triggerPos: spawnedCells[0] || removedCells[0] || null,
          fizzled: false,
          freeAction: isFree,
          sourceSlot,
          overclocked: Boolean(overclocked || bonusFreeAction),
          detail: {
            success,
            chancePct: pct,
            spawnedCells,
            removedCells,
            copiedFrom,
            stolenFrom,
            stolenFallback
          },
          spawnedItem: null
        };
        this.lastItemEvent = itemEvent;
        const diceCombatTriggers = this._flushCombatTriggers();
        if (instantWin) {
          this._addLog(
            'system',
            `🏆 올인 주사위 대성공으로 ${this.formatPlayerTag(instantWin.winner)} ${instantWin.winType === 'four' ? '4목 각성' : (instantWin.winType === 'double_four' ? '쌍4' : '5목')} 승리!`,
            { player: instantWin.winner }
          );
          return {
            ok: true,
            freeAction: false,
            move: moveRecord,
            gameOver: true,
            winner: instantWin.winner,
            winType: instantWin.winType,
            winningLine: instantWin.winningLine,
            winningLines: instantWin.winningLines,
            decisionDetail: null,
            penaltyPlayer: null,
            shrinkEvent: null,
            itemEvent,
            spawnedItem: null,
            combatTriggers: diceCombatTriggers,
            crownEvents: this._flushCrownEvents(),
            awaitingItemTarget: false
          };
        }
        if (isFree) {
          return {
            ok: true,
            freeAction: true,
            move: null,
            gameOver: false,
            winner: null,
            winType: null,
            winningLine: null,
            winningLines: null,
            decisionDetail: null,
            penaltyPlayer: null,
            shrinkEvent: null,
            itemEvent,
            spawnedItem: null,
            combatTriggers: diceCombatTriggers,
            crownEvents: this._flushCrownEvents(),
            awaitingItemTarget: false
          };
        }
        return this._finishTurn(player, moveRecord, itemEvent, null, {
          combatTriggers: diceCombatTriggers
        });
      }

      if (itemType === 'calamity_doom') {
        this.undoStack.push(snapshotBefore);
        consumeSourceAndStolen();
        if (!this.calamityEffects) this.calamityEffects = [];
        this.calamityEffects.push({
          id: this.nextCalamityId++,
          owner: player,
          turnsLeft: CALAMITY_DOOM_TURNS,
          createdTurn: this.moveCount
        });
        const freeMoveNum = this.moveCount;
        this.moveHistory.push({
          r: -1,
          c: -1,
          player,
          moveNumber: freeMoveNum,
          isItemAction: true,
          isFreeAction: true
        });
        this._recordUsedItem(player, 'calamity_doom', false);
        this._addLog(
          'item',
          `#${freeMoveNum} ${prefixNote}${this.formatPlayerTag(player)} [재앙의 심판 ☄️] 사용 → ${CALAMITY_DOOM_TURNS}턴간 매 턴 모든 면역·방어를 무시하고 무작위 상대 돌 1개 파괴! (차례 유지)`,
          { player }
        );
        const itemEvent = {
          type: 'calamity_doom',
          player,
          triggerPos: null,
          fizzled: false,
          freeAction: true,
          sourceSlot,
          overclocked: Boolean(bonusFreeAction),
          detail: { turnsLeft: CALAMITY_DOOM_TURNS, copiedFrom, stolenFrom, stolenFallback },
          spawnedItem: null
        };
        this.lastItemEvent = itemEvent;
        this._pruneInvalidForcedTargets();
        return {
          ok: true,
          freeAction: true,
          move: null,
          gameOver: false,
          winner: null,
          winType: null,
          winningLine: null,
          winningLines: null,
          decisionDetail: null,
          penaltyPlayer: null,
          shrinkEvent: null,
          itemEvent,
          spawnedItem: null,
          awaitingItemTarget: false
        };
      }

      if (itemType === 'mimic_box') {
        const freeMoveNum = this.moveCount;
        if (extra && extra.mimicDropPair) {
          const dropCells = this._findRandomMimicDropCells(player, 2, null, true);
          if (dropCells.length === 0) {
            return { ok: false, reason: 'no_valid_targets' };
          }
          this.undoStack.push(snapshotBefore);
          consumeSourceAndStolen();
          let spawnedRealBox = null;
          let mimicPt = dropCells[0];
          if (dropCells.length >= 2) {
            spawnedRealBox = {
              id: this.nextItemId++,
              r: dropCells[0].r,
              c: dropCells[0].c,
              spawnedAtMove: freeMoveNum
            };
            this.boardItems.push(spawnedRealBox);
            mimicPt = dropCells[1];
          }
          const groupId = this.nextMimicGroupId++;
          if (!this.mimicBoxes) this.mimicBoxes = [];
          this.mimicBoxes.push({
            id: this.nextMimicBoxId++,
            r: mimicPt.r,
            c: mimicPt.c,
            owner: player,
            turnsLeft: MIMIC_BOX_TURNS,
            groupId,
            linkedFakeId: null,
            overclocked: false,
            createdTurn: freeMoveNum + 1
          });
          this.moveHistory.push({
            r: -1,
            c: -1,
            player,
            moveNumber: freeMoveNum,
            isItemAction: true,
            isFreeAction: true
          });
          this._recordUsedItem(player, 'mimic_box', Boolean(bonusFreeAction));
          this._addLog(
            'item',
            `${ocPrefix}#${freeMoveNum} ${prefixNote}${this.formatPlayerTag(player)} [미믹 상자 👾] 판 위 ? 상자 없음 → 진짜 ? 상자 ${spawnedRealBox ? 1 : 0}개 + 미믹 상자 1개 무작위 투하 (${MIMIC_BOX_TURNS}턴 유지 · 차례 유지)`,
            { player, secretOwnerOnly: true }
          );
          const itemEvent = {
            type: 'mimic_box',
            player,
            triggerPos: null,
            fizzled: false,
            freeAction: true,
            secretCast: true,
            sourceSlot,
            overclocked: Boolean(bonusFreeAction),
            detail: {
              mode: 'drop_pair',
              count: 1,
              spawnedRealBox,
              mimicCells: [mimicPt],
              hasLinkedFake: false,
              turnsLeft: MIMIC_BOX_TURNS,
              copiedFrom,
              stolenFrom,
              stolenFallback
            },
            spawnedItem: spawnedRealBox
          };
          this.lastItemEvent = itemEvent;
          this._pruneInvalidForcedTargets();
          return {
            ok: true,
            freeAction: true,
            move: null,
            gameOver: false,
            winner: null,
            winType: null,
            winningLine: null,
            winningLines: null,
            decisionDetail: null,
            penaltyPlayer: null,
            shrinkEvent: null,
            itemEvent,
            spawnedItem: spawnedRealBox,
            spawnedItems: spawnedRealBox ? [spawnedRealBox] : [],
            awaitingItemTarget: false
          };
        }
        if (extra && extra.mimicLatentMode) {
          this.undoStack.push(snapshotBefore);
          consumeSourceAndStolen();
          const groupId = this.nextMimicGroupId++;
          if (!this.pendingMimicSpawns) this.pendingMimicSpawns = [];
          this.pendingMimicSpawns.push({
            id: this.nextPendingMimicId++,
            owner: player,
            groupId,
            linkedFakeId: null,
            realCount: 2,
            mimicCount: 2,
            createdTurn: freeMoveNum
          });
          this.moveHistory.push({
            r: -1,
            c: -1,
            player,
            moveNumber: freeMoveNum,
            isItemAction: true,
            isFreeAction: true
          });
          this._recordUsedItem(player, 'mimic_box', true);
          this._addLog(
            'item',
            `${ocPrefix}#${freeMoveNum} ${prefixNote}${this.formatPlayerTag(player)} [미믹 상자 👾] 판 위 ? 상자 없음 → 다음 정기 스폰 턴 진짜 2개 + 미믹 2개 동시 투하 예약 (차례 유지)`,
            { player, secretOwnerOnly: true }
          );
          const itemEvent = {
            type: 'mimic_box',
            player,
            triggerPos: null,
            fizzled: false,
            freeAction: true,
            secretCast: true,
            sourceSlot,
            overclocked: true,
            detail: {
              mode: 'latent_ambush',
              count: 2,
              hasLinkedFake: false,
              turnsLeft: MIMIC_BOX_TURNS,
              copiedFrom,
              stolenFrom,
              stolenFallback
            },
            spawnedItem: null
          };
          this.lastItemEvent = itemEvent;
          this._pruneInvalidForcedTargets();
          return {
            ok: true,
            freeAction: true,
            move: null,
            gameOver: false,
            winner: null,
            winType: null,
            winningLine: null,
            winningLines: null,
            decisionDetail: null,
            penaltyPlayer: null,
            shrinkEvent: null,
            itemEvent,
            spawnedItem: null,
            awaitingItemTarget: false
          };
        }
      }

      return { ok: false, reason: 'not_instant' };
    }

    _activateResolvedItem(itemType, player, sourceSlot, overclocked, extra = {}) {
      const meta = ITEM_META[itemType];
      if (!meta) return { ok: false, reason: 'unknown_item' };

      if (
        itemType === 'reverse_turn' ||
        itemType === 'slot_shift' ||
        itemType === 'golden_duplicator' ||
        itemType === 'last_stand' ||
        itemType === 'all_in_dice' ||
        itemType === 'calamity_doom' ||
        (itemType === 'drop_joker' && !overclocked) ||
        (itemType === 'fog_peek' && !overclocked)
      ) {
        return this._executeInstantItem(itemType, player, sourceSlot, overclocked, extra);
      }

      if (itemType === 'mimic_box') {
        const infectTargets = this.getValidItemTargets('mimic_box', player, null, { overclocked, sourceSlot });
        if (infectTargets.length === 0) {
          if (!overclocked) {
            return this._executeInstantItem('mimic_box', player, sourceSlot, false, {
              ...extra,
              mimicDropPair: true
            });
          }
          const fakeTargets = this.getValidItemTargets('mimic_box', player, null, {
            overclocked: true,
            fakeStep: true,
            sourceSlot
          });
          if (fakeTargets.length === 0) {
            return this._executeInstantItem('mimic_box', player, sourceSlot, true, {
              ...extra,
              mimicLatentMode: true
            });
          }
          this.pendingItem = {
            type: 'mimic_box',
            player,
            triggerPos: null,
            step: 1,
            selectedOwn: null,
            selectedAnchor: null,
            selectedFirstForce: null,
            selectedFirstCell: null,
            selectedWallCells: [],
            selectedFakeCells: [],
            selectedTimeLockCells: [],
            selectedChainCells: [],
            selectedMimicCells: [],
            isMimicFakeStep: true,
            mimicLatentMode: true,
            selectedSlideStone: null,
            selectedSacrificeCells: [],
            selectedProtectCells: [],
            bloodOathStage: null,
            selectedAssassinateCells: [],
            cataclysmShuffled: false,
            cataclysmAnimatedInStep1: false,
            cataclysmCenter: null,
            cataclysmMoves: [],
            selectedNudgeStone: null,
            isRealStep: false,
            selectedCenter: null,
            selectedAxis: null,
            selectedStone: null,
            telekinesisMoves: [],
            validTargets: fakeTargets,
            stepOptions: null,
            fromHeld: true,
            sourceSlot,
            overclocked: true,
            bonusFreeAction: Boolean(extra.bonusFreeAction),
            copiedFrom: extra.copiedFrom || null,
            stolenFrom: extra.stolenFrom || null,
            stolenFallback: Boolean(extra.stolenFallback)
          };
          return {
            ok: true,
            freeAction: false,
            gameOver: false,
            awaitingItemTarget: true,
            pickedItemType: 'mimic_box',
            sourceSlot,
            overclocked: true,
            pendingItem: this.pendingItem
          };
        }
      }

      if (itemType === 'copy_item') {
        const last = this.getLastOtherPlayerItem(player);
        if (!last || !last.type) return { ok: false, reason: 'no_valid_targets' };
        const copyOverclocked = Boolean(overclocked);
        return this._activateResolvedItem(last.type, player, sourceSlot, copyOverclocked, {
          ...extra,
          bonusFreeAction: Boolean(overclocked || extra.bonusFreeAction),
          copiedFrom: 'copy_item'
        });
      }

      if (itemType === 'steal_item') {
        const stealTargets = this.getValidItemTargets('steal_item', player, null, { overclocked });
        if (stealTargets.length === 0) return { ok: false, reason: 'no_valid_targets' };
        const upgradeOC = Boolean(overclocked);
        if (stealTargets[0] && stealTargets[0].fallbackRandom) {
          // Opponents empty-handed -> roll a usable random common/tactical item
          const heldObj = sourceSlot === 'overclock'
            ? this.overclockItems[player]
            : (sourceSlot === 'debug' ? null : this.heldItems[player]);
          let chosenType = heldObj && heldObj.fallbackType && ITEM_META[heldObj.fallbackType] ? heldObj.fallbackType : null;
          if (!chosenType || this.getValidItemTargets(chosenType, player, null, { overclocked: upgradeOC }).length === 0) {
            const activeMapId = this.isMapActive() ? this.mapId : 'none';
            const pool = ITEM_TYPES.filter(
              (t) =>
                t !== 'steal_item' &&
                t !== 'copy_item' &&
                ITEM_META[t] &&
                (ITEM_META[t].tier === 'common' || ITEM_META[t].tier === 'tactical') &&
                (!ITEM_META[t].exclusiveMap || ITEM_META[t].exclusiveMap === activeMapId) &&
                this.getValidItemTargets(t, player, null, { overclocked: upgradeOC, sourceSlot }).length > 0
            );
            if (pool.length === 0) return { ok: false, reason: 'no_valid_targets' };
            chosenType = pool[Math.floor(Math.random() * pool.length)];
            if (heldObj) heldObj.fallbackType = chosenType;
          }
          return this._activateResolvedItem(chosenType, player, sourceSlot, upgradeOC, {
            ...extra,
            bonusFreeAction: Boolean(overclocked || extra.bonusFreeAction),
            stolenFallback: true
          });
        }
        const ocUpgradeTag = upgradeOC ? ' (→⚡강화)' : '';
        const stepOptions = stealTargets.map((t) => {
          const tm = ITEM_META[t.type];
          const slotLabel = t.slot === 'overclock' ? '⚡OC' : '일반';
          return {
            id: `${t.targetPlayer}:${t.slot}`,
            label: `${this.formatPlayerTag(t.targetPlayer)} ${slotLabel}: ${tm ? tm.icon + ' ' + tm.name : t.type}${ocUpgradeTag}`,
            targetPlayer: t.targetPlayer,
            slot: t.slot,
            type: t.type
          };
        });
        this.pendingItem = {
          type: 'steal_item',
          player,
          triggerPos: null,
          step: 1,
          selectedOwn: null,
          selectedAnchor: null,
          selectedFirstForce: null,
          selectedFirstCell: null,
          selectedWallCells: [],
          selectedFakeCells: [],
          isRealStep: false,
          selectedCenter: null,
          selectedStone: null,
          telekinesisMoves: [],
          validTargets: stealTargets,
          stepOptions,
          fromHeld: true,
          sourceSlot,
          overclocked,
          bonusFreeAction: Boolean(extra.bonusFreeAction),
          copiedFrom: extra.copiedFrom || null,
          stolenFrom: extra.stolenFrom || null,
          stolenFallback: Boolean(extra.stolenFallback)
        };
        return {
          ok: true,
          freeAction: false,
          gameOver: false,
          awaitingItemTarget: true,
          pickedItemType: 'steal_item',
          sourceSlot,
          overclocked,
          pendingItem: this.pendingItem
        };
      }

      const targets = this.getValidItemTargets(itemType, player, null, { overclocked, sourceSlot });
      if (targets.length === 0) {
        if (itemType === 'fog_peek') return { ok: false, reason: 'no_fog_hidden_stones' };
        if (itemType === 'cool_lava') return { ok: false, reason: 'no_lava_tiles' };
        if (itemType === 'treasure_magnet') return { ok: false, reason: 'no_board_items' };
        if (itemType === 'golden_duplicator') return { ok: false, reason: 'no_duplicable_item' };
        if (itemType === 'afterimage_revive') return { ok: false, reason: 'no_revive_targets' };
        if (itemType === 'shield_breaker') return { ok: false, reason: 'no_defense_targets' };
        if (itemType === 'chain_curse') return { ok: false, reason: 'no_chain_targets' };
        if (itemType === 'ice_slide') return { ok: false, reason: 'no_ice_slide_targets' };
        if (itemType === 'blood_oath' || itemType === 'meteor_sacrifice') return { ok: false, reason: 'not_enough_own_stones' };
        return { ok: false, reason: 'no_valid_targets' };
      }

      if (itemType === 'fog_peek' && overclocked) {
        this.fogPeekPlayer = player;
      }

      let stepOptions = null;
      if (itemType === 'pandora_drop') {
        stepOptions = targets.map((t) => ({
          id: `opp:${t.targetPlayer}`,
          label: `${this.formatPlayerTag(t.targetPlayer)} 소각 (보유 ${t.itemCount}개)`,
          targetPlayer: t.targetPlayer
        }));
      } else if (itemType === 'tricolor_cycle') {
        stepOptions = [
          { id: 'cw', label: '시계 순환 ↻ (흑→백→청)', direction: 'cw' },
          { id: 'ccw', label: '반시계 순환 ↺ (흑→청→백)', direction: 'ccw' }
        ];
      }

      this.pendingItem = {
        type: itemType,
        player,
        triggerPos: null,
        step: 1,
        selectedOwn: null,
        selectedAnchor: null,
        selectedFirstForce: null,
        selectedFirstCell: null,
        selectedWallCells: [],
        selectedFakeCells: [],
        selectedTimeLockCells: [],
        selectedChainCells: [],
        selectedMimicCells: [],
        isMimicFakeStep: false,
        selectedSlideStone: null,
        selectedSacrificeCells: [],
        selectedProtectCells: [],
        bloodOathStage: itemType === 'blood_oath' ? 'sacrifice' : null,
        selectedAssassinateCells: [],
        cataclysmShuffled: false,
        cataclysmAnimatedInStep1: false,
        cataclysmCenter: null,
        cataclysmMoves: [],
        selectedNudgeStone: null,
        isRealStep: false,
        selectedCenter: null,
        selectedAxis: null,
        selectedStone: null,
        telekinesisMoves: [],
        validTargets: targets,
        stepOptions,
        fromHeld: true,
        sourceSlot,
        overclocked,
        bonusFreeAction: Boolean(extra.bonusFreeAction),
        copiedFrom: extra.copiedFrom || null,
        stolenFrom: extra.stolenFrom || null,
        stolenFallback: Boolean(extra.stolenFallback)
      };

      return {
        ok: true,
        freeAction: false,
        gameOver: false,
        awaitingItemTarget: true,
        pickedItemType: itemType,
        sourceSlot,
        overclocked,
        pendingItem: this.pendingItem
      };
    }

    transferHeldToOverclock(player = this.currentPlayer) {
      if (this.gameOver || !this.isBalanceActive()) {
        return { ok: false, reason: 'not_active' };
      }
      if (player !== this.currentPlayer) {
        return { ok: false, reason: 'not_your_turn' };
      }
      if (this.pendingItem) {
        return { ok: false, reason: 'pending_item' };
      }
      if (this.pendingBonusPlacements) {
        return { ok: false, reason: 'pending_bonus_placement' };
      }
      const held = this.heldItems ? this.heldItems[player] : null;
      if (!held || !held.type) {
        return { ok: false, reason: 'no_held_item' };
      }
      if (this.overclockItems && this.overclockItems[player]) {
        return { ok: false, reason: 'overclock_occupied' };
      }
      const meta = ITEM_META[held.type];
      if (!meta) {
        return { ok: false, reason: 'unknown_item' };
      }
      if (meta.tier === 'mythic') {
        return { ok: false, reason: 'mythic_not_allowed' };
      }

      const chargeTurns = this.getOverclockChargeTurns(player);
      const insertedTurn = held.instantOverclock ? (this.moveCount - chargeTurns) : this.moveCount;
      this.undoStack.push(this.cloneState());
      this.overclockItems[player] = {
        type: held.type,
        acquiredTurn: held.acquiredTurn,
        insertedTurn,
        mutated: false
      };
      this.heldItems[player] = null;

      this._addLog(
        'item',
        held.instantOverclock
          ? `⚡ ${this.formatPlayerTag(player)} [${meta.name} ${meta.icon}] 오버클럭 슬롯 투입 (즉시 강화 완료!)`
          : `⚡ ${this.formatPlayerTag(player)} [${meta.name} ${meta.icon}] 오버클럭 슬롯 투입 (반출 불가 · ${chargeTurns}턴 후 강화)`,
        { player }
      );
      return {
        ok: true,
        type: held.type,
        insertedTurn
      };
    }

    activateHeldItem(player = this.currentPlayer, slot = 'normal') {
      if (this.gameOver || !this.isBalanceActive()) {
        return { ok: false, reason: 'not_active' };
      }
      if (player !== this.currentPlayer) {
        return { ok: false, reason: 'not_your_turn' };
      }
      if (this.pendingItem) {
        return { ok: false, reason: 'pending_item' };
      }
      if (this.pendingBonusPlacements) {
        return { ok: false, reason: 'pending_bonus_placement' };
      }
      const sourceSlot = slot === 'overclock' ? 'overclock' : 'normal';
      const held = sourceSlot === 'overclock'
        ? (this.overclockItems ? this.overclockItems[player] : null)
        : (this.heldItems ? this.heldItems[player] : null);
      if (!held || !held.type) {
        return { ok: false, reason: 'no_held_item' };
      }

      const itemType = held.type;
      const meta = ITEM_META[itemType];
      if (!meta) {
        return { ok: false, reason: 'unknown_item' };
      }
      const overclocked =
        meta.tier !== 'mythic' &&
        (sourceSlot === 'overclock' ? this.getOverclockStatus(player).isCharged : Boolean(held.instantOverclock));
      return this._activateResolvedItem(itemType, player, sourceSlot, overclocked);
    }

    activateDebugItem(itemType, player = this.currentPlayer, overclocked = false) {
      if (this.gameOver || !this.isBalanceActive()) {
        return { ok: false, reason: 'not_active' };
      }
      if (player !== this.currentPlayer) {
        return { ok: false, reason: 'not_your_turn' };
      }
      if (this.pendingItem) {
        return { ok: false, reason: 'pending_item' };
      }
      if (this.pendingBonusPlacements) {
        return { ok: false, reason: 'pending_bonus_placement' };
      }
      const meta = ITEM_META[itemType];
      if (!meta) {
        return { ok: false, reason: 'unknown_item' };
      }
      const useOverclock = Boolean(overclocked && meta.tier !== 'mythic');
      return this._activateResolvedItem(itemType, player, 'debug', useOverclock);
    }

    grantDebugHeldItem(itemType, player = this.currentPlayer, slot = 'normal', overclocked = false) {
      if (this.gameOver || !this.isBalanceActive()) {
        return { ok: false, reason: 'not_active' };
      }
      const meta = ITEM_META[itemType];
      if (!meta) {
        return { ok: false, reason: 'unknown_item' };
      }
      const targetSlot = slot === 'overclock' && meta.tier !== 'mythic' ? 'overclock' : 'normal';
      if (targetSlot === 'overclock') {
        const chargeTurns = this.getOverclockChargeTurns(player);
        this.overclockItems[player] = {
          type: itemType,
          acquiredTurn: this.moveCount,
          insertedTurn: overclocked ? (this.moveCount - chargeTurns) : this.moveCount,
          mutated: false
        };
      } else {
        this.heldItems[player] = {
          type: itemType,
          acquiredTurn: this.moveCount,
          fallbackType: null
        };
      }
      this._addLog(
        'item',
        `🛠️ [마스터 지급] ${this.formatPlayerTag(player)} [${meta.name} ${meta.icon}] → ${targetSlot === 'overclock' ? '⚡오버클럭 슬롯' : '일반 슬롯'} 장착`,
        { player }
      );
      return { ok: true, type: itemType, slot: targetSlot };
    }

    cancelPendingItem(player = this.currentPlayer) {
      if (this.gameOver || !this.pendingItem) {
        return { ok: false, reason: 'no_pending_item' };
      }
      if (this.pendingItem.player !== player || !this.pendingItem.fromHeld) {
        return { ok: false, reason: 'cannot_cancel' };
      }
      if (this.pendingItem.type === 'fog_peek' && this.fogPeekPlayer === player) {
        this.fogPeekPlayer = null;
      }
      this.pendingItem = null;
      return { ok: true };
    }

    _rollItemByTier(tierName) {
      const activeMapId = this.isMapActive() ? this.mapId : 'none';
      const pool = ITEM_TYPES.filter(
        (t) =>
          ITEM_META[t] &&
          ITEM_META[t].tier === tierName &&
          (!ITEM_META[t].exclusiveMap || ITEM_META[t].exclusiveMap === activeMapId)
      );
      if (pool.length === 0) return null;
      return pool[Math.floor(Math.random() * pool.length)];
    }

    _grantOrUpgradeOpponentForAssassinate(opp) {
      const tierOrder = ['common', 'tactical', 'rare', 'mythic'];
      const held = this.heldItems ? this.heldItems[opp] : null;
      const oc = this.overclockItems ? this.overclockItems[opp] : null;
      const hasHeld = Boolean(held && held.type && ITEM_META[held.type]);
      const hasOc = Boolean(oc && oc.type && ITEM_META[oc.type]);

      const upgradeType = (curType) => {
        const curMeta = ITEM_META[curType];
        if (!curMeta) return null;
        const idx = tierOrder.indexOf(curMeta.tier);
        if (idx < 0 || idx >= tierOrder.length - 1) return null;
        return this._rollItemByTier(tierOrder[idx + 1]);
      };

      if (hasHeld) {
        const heldMeta = ITEM_META[held.type];
        if (heldMeta.tier !== 'mythic') {
          const nextType = upgradeType(held.type);
          if (nextType) {
            const fromType = held.type;
            this.heldItems[opp] = {
              type: nextType,
              acquiredTurn: this.moveCount,
              fallbackType: null
            };
            return { player: opp, action: 'upgraded', slot: 'normal', fromType, toType: nextType };
          }
        } else if (hasOc && ITEM_META[oc.type].tier !== 'mythic') {
          const nextType = upgradeType(oc.type);
          if (nextType) {
            const fromType = oc.type;
            this.overclockItems[opp] = {
              ...oc,
              type: nextType,
              mutated: false
            };
            return { player: opp, action: 'upgraded', slot: 'overclock', fromType, toType: nextType };
          }
        }
        return { player: opp, action: 'kept_mythic', slot: 'normal', fromType: held.type, toType: held.type };
      }

      if (hasOc) {
        const ocMeta = ITEM_META[oc.type];
        if (ocMeta.tier !== 'mythic') {
          const nextType = upgradeType(oc.type);
          if (nextType) {
            const fromType = oc.type;
            this.overclockItems[opp] = {
              ...oc,
              type: nextType,
              mutated: false
            };
            return { player: opp, action: 'upgraded', slot: 'overclock', fromType, toType: nextType };
          }
        }
        return { player: opp, action: 'kept_mythic', slot: 'overclock', fromType: oc.type, toType: oc.type };
      }

      const commonType = this._rollItemByTier('common') || 'destroy_place';
      this.heldItems[opp] = {
        type: commonType,
        acquiredTurn: this.moveCount,
        fallbackType: null
      };
      return { player: opp, action: 'granted', slot: 'normal', fromType: null, toType: commonType };
    }

    _checkCataclysmWin(actor, movedCells = []) {
      const sysWin = this._checkSystemFiveWin(actor);
      if (sysWin) return sysWin;
      if (!Array.isArray(movedCells) || movedCells.length === 0) return null;
      const players = this.getPlayers();
      const order = [];
      if (players.includes(actor)) order.push(actor);
      let next = this.getNextPlayer(actor);
      while (!order.includes(next) && order.length < players.length) {
        order.push(next);
        next = this.getNextPlayer(next);
      }
      for (let i = 0; i < players.length; i++) {
        if (!order.includes(players[i])) order.push(players[i]);
      }
      for (let i = 0; i < order.length; i++) {
        const p = order[i];
        for (let m = 0; m < movedCells.length; m++) {
          const pt = movedCells[m];
          if (!pt || !this.isInSafeZone(pt.r, pt.c)) continue;
          if (!this._matchesPlayer(this.board[pt.r][pt.c], p)) continue;
          const df = this.checkDoubleFourAt(pt.r, pt.c, p);
          if (df.won) {
            this.gameOver = true;
            this.winner = p;
            this.winType = 'double_four';
            this.winningLine = df.stones;
            this.winningLines = df.lines;
            this.decisionDetail = null;
            this.penaltyPlayer = null;
            this.criticalThreats = [];
            return {
              winner: p,
              winningLine: df.stones,
              winningLines: df.lines,
              winType: 'double_four'
            };
          }
        }
      }
      return null;
    }

    _executeCataclysmShuffle(cr, cc, actor) {
      const areaCells = this.getAreaCells(cr, cc, 4);
      const movable = [];
      for (let i = 0; i < areaCells.length; i++) {
        const pt = areaCells[i];
        const v = this.board[pt.r][pt.c];
        if (v !== EMPTY && v !== WALL && !this.isStoneImmuneTo(pt.r, pt.c, 'cataclysm')) {
          movable.push({ r: pt.r, c: pt.c, stone: v, turnPlaced: this.turnPlaced[pt.r][pt.c] });
        }
      }
      if (movable.length < 2) {
        return { ok: false, reason: 'not_enough_stones' };
      }

      const perm = movable.map((_, idx) => idx);
      for (let attempt = 0; attempt < 6; attempt++) {
        for (let i = perm.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          const tmp = perm[i];
          perm[i] = perm[j];
          perm[j] = tmp;
        }
        if (perm.some((pIdx, idx) => pIdx !== idx)) break;
      }
      if (perm.every((pIdx, idx) => pIdx === idx)) {
        const tmp = perm[0];
        perm[0] = perm[1];
        perm[1] = tmp;
      }

      const coordMap = new Map();
      const keyOf = (r, c) => r * this.boardSize + c;
      const moves = [];
      for (let i = 0; i < movable.length; i++) {
        const src = movable[i];
        const dst = movable[perm[i]];
        coordMap.set(keyOf(src.r, src.c), { r: dst.r, c: dst.c });
        moves.push({
          from: { r: src.r, c: src.c },
          to: { r: dst.r, c: dst.c },
          stone: src.stone
        });
      }

      // Apply board + turnPlaced permutation simultaneously
      for (let i = 0; i < movable.length; i++) {
        const src = movable[i];
        const dst = movable[perm[i]];
        this.board[dst.r][dst.c] = src.stone;
        this.turnPlaced[dst.r][dst.c] = src.turnPlaced;
      }

      const remapList = (arr) => {
        if (!Array.isArray(arr)) return;
        for (let i = 0; i < arr.length; i++) {
          const item = arr[i];
          if (!item || !Number.isInteger(item.r) || !Number.isInteger(item.c)) continue;
          const mapped = coordMap.get(keyOf(item.r, item.c));
          if (mapped) {
            item.r = mapped.r;
            item.c = mapped.c;
          }
        }
      };

      remapList(this.stoneImmunities);
      remapList(this.tempStones);
      remapList(this.bombs);
      remapList(this.fakeStones);
      remapList(this.lightningRods);
      this._syncLightningRodCompat();
      remapList(this.anchorStones);
      remapList(this.timeLocks);
      remapList(this.guardianZones);
      remapList(this.thornStones);
      remapList(this.embers);
      remapList(this.mutantStones);
      if (this.mapState && Array.isArray(this.mapState.fogHiddenStones)) {
        remapList(this.mapState.fogHiddenStones);
      }
      if (this.mapState && Array.isArray(this.mapState.fogGhostStones)) {
        remapList(this.mapState.fogGhostStones);
      }
      if (Array.isArray(this.chainedGroups)) {
        for (let i = 0; i < this.chainedGroups.length; i++) {
          remapList(this.chainedGroups[i].cells);
        }
      }
      if (Array.isArray(this.crownStones)) {
        for (let i = 0; i < this.crownStones.length; i++) {
          const cs = this.crownStones[i];
          const mapped = coordMap.get(keyOf(cs.r, cs.c));
          if (mapped && (mapped.r !== cs.r || mapped.c !== cs.c)) {
            cs.disrupted = true;
            if (!cs.disruptedBy && actor && actor !== cs.owner) {
              cs.disruptedBy = actor;
            }
          }
        }
      }

      const movedTo = moves.filter((m) => m.from.r !== m.to.r || m.from.c !== m.to.c).map((m) => m.to);
      if (movedTo.length > 0) {
        this._triggerChainCurseForAffected(movedTo, 'move', actor);
      }

      return { ok: true, areaCells, moves };
    }

    applyPendingItem(action = {}) {
      if (!action || typeof action !== 'object' || Array.isArray(action)) {
        return { ok: false, reason: 'invalid_payload' };
      }
      if (!this.pendingItem || this.gameOver) {
        return { ok: false, reason: 'no_pending_item' };
      }

      const { type, player, triggerPos } = this.pendingItem;
      const sourceSlot = this.pendingItem.sourceSlot === 'overclock'
        ? 'overclock'
        : (this.pendingItem.sourceSlot === 'debug' ? 'debug' : 'normal');
      const wasOverclocked = Boolean(this.pendingItem.overclocked);
      const bonusFreeAction = Boolean(this.pendingItem.bonusFreeAction);
      const copiedFrom = this.pendingItem.copiedFrom || null;
      const stolenFrom = this.pendingItem.stolenFrom ? { ...this.pendingItem.stolenFrom } : null;
      const stolenFallback = Boolean(this.pendingItem.stolenFallback);
      const wasFromHeld = Boolean(this.pendingItem.fromHeld);
      let isFreeActionItem =
        bonusFreeAction ||
        type === 'barrier_3x3' ||
        type === 'swap' ||
        type === 'sanctuary' ||
        type === 'absolute_domain' ||
        type === 'landmine' ||
        type === 'enemy_of_enemy' ||
        type === 'tricolor_cycle' ||
        type === 'smoke_bomb' ||
        type === 'fog_peek' ||
        type === 'open_fissure' ||
        type === 'treasure_magnet' ||
        type === 'time_lock' ||
        type === 'shield_breaker' ||
        type === 'chain_curse' ||
        type === 'spreading_ember' ||
        type === 'ice_slide' ||
        type === 'telekinesis' ||
        type === 'mimic_box' ||
        type === 'assassinate_pact' ||
        type === 'cataclysm_swap' ||
        (type === 'meteor_sacrifice' && wasOverclocked) ||
        (type === 'afterimage_revive' && wasOverclocked) ||
        (type === 'destroy_place' && wasOverclocked) ||
        (type === 'mirror_flip' && wasOverclocked) ||
        (type === 'call_thundercloud' && wasOverclocked) ||
        (type === 'gust_blow' && wasOverclocked);
      const snapshotBefore = wasFromHeld ? this.cloneState() : null;
      this._turnCombatTriggers = [];
      this._turnTraitEvents = [];
      this._turnCrownEvents = [];
      const effectiveMoveNum = (wasFromHeld && !isFreeActionItem) ? this.moveCount + 1 : this.moveCount;
      const nextMoveNum = this.moveCount + 1;
      let itemEvent = null;
      let instantWinResult = null;
      let mineExplosion = null;
      let mimicTrap = null;
      let pendingPickedBoardItem = null;
      let pendingMagnetPickedItems = null;
      let pendingFakeRealCell = null;
      let acquiredItem = null;
      this._inPreIncrementItemAction = true;
      try {

      if (type === 'destroy_place') {
        const { r, c } = action;
        if (!Number.isInteger(r) || !Number.isInteger(c) || !this.isInSafeZone(r, c)) {
          return { ok: false, reason: 'invalid_target' };
        }
        const v = this.board[r][c];
        if (
          v === EMPTY ||
          v === player ||
          v === WALL ||
          v === JOKER ||
          this.isStoneImmuneTo(r, c, 'destroy') ||
          this.isStoneHiddenByFogFor(r, c, player)
        ) {
          return { ok: false, reason: 'invalid_target' };
        }
        if (this._hasMatchingWithin2(r, c, player)) {
          this.board[r][c] = player;
          const wins = this.checkWinAt(r, c, player).won;
          this.board[r][c] = v;
          if (wins) {
            return { ok: false, reason: 'invalid_target' };
          }
        }
        const intercepted = this._interceptAttackTargets(player, [{ r, c, stone: v }], {
          mode: 'destroy',
          effectType: 'destroy',
          isItemAttack: true
        });
        const blockedByDefense = intercepted.surviving.length === 0;
        if (!blockedByDefense) {
          this._recordDestroyedStone(r, c, v, player, true);
          this.board[r][c] = player;
          this.turnPlaced[r][c] = effectiveMoveNum;
          this._clearCellStoneMetadata(r, c);
          this.recordFogHiddenStone(r, c, player, { spawnGhost: true });
          this._triggerChainCurseForAffected([{ r, c }], 'destroy', player);
        }
        itemEvent = {
          type,
          player,
          triggerPos,
          fizzled: false,
          freeAction: isFreeActionItem,
          detail: { r, c, prevStone: v, blockedByDefense },
          spawnedItem: null
        };
        this._addLog(
          'item',
          blockedByDefense
            ? `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [부수고 두기 💥] ${formatCoord(r, c)} 공격이 상대 방어에 막힘!${isFreeActionItem ? ' (차례 유지)' : ''}`
            : `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [부수고 두기 💥] ${formatCoord(r, c)} 상대 돌 파괴 후 착수${isFreeActionItem ? ' (차례 유지)' : ''}`,
          { player }
        );
      } else if (type === 'shockwave') {
        const { r, c } = action;
        if (!Number.isInteger(r) || !Number.isInteger(c) || !this.isInSafeZone(r, c)) {
          return { ok: false, reason: 'invalid_target' };
        }
        const radius = wasOverclocked ? 2 : 1;
        if (this._getShockwavePushableCount(r, c, radius) <= 0) {
          return { ok: false, reason: 'invalid_target' };
        }
        const pushed = this._applyShockwave(r, c, radius);
        itemEvent = {
          type,
          player,
          triggerPos: { r, c },
          fizzled: pushed.length === 0,
          detail: { center: { r, c }, radius, pushed },
          spawnedItem: null
        };
        const leapCount = pushed.filter((p) => p.leaped).length;
        const leapNote = leapCount > 0 ? ` (도약 ${leapCount}개)` : '';
        this._addLog(
          'item',
          `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [충격파 🌊] ${formatCoord(r, c)} 반경 ${radius}칸 돌 ${pushed.length}개 이동${leapNote}`,
          { player }
        );
      } else if (type === 'temp_shield') {
        const { r, c } = action;
        if (!Number.isInteger(r) || !Number.isInteger(c) || !this.isInSafeZone(r, c)) {
          return { ok: false, reason: 'invalid_target' };
        }
        if (this.board[r][c] !== EMPTY || this.isBarrier(r, c) || this.isBurned(r, c) || this.getBoardItemAt(r, c)) {
          return { ok: false, reason: 'invalid_target' };
        }
        if (this._hasMatchingWithin2(r, c, player)) {
          this.board[r][c] = player;
          const wins = this._wouldCauseInstantWin(r, c, player);
          this.board[r][c] = EMPTY;
          if (wins) {
            return { ok: false, reason: 'invalid_target' };
          }
        }
        const turnsLeft = wasOverclocked ? SHIELD_STONE_OVERCLOCK_TURNS : SHIELD_STONE_TURNS;
        this.board[r][c] = player;
        this.turnPlaced[r][c] = effectiveMoveNum;
        this.recordFogHiddenStone(r, c, player, { spawnGhost: true });
        this.tempStones.push({
          id: this.nextTempStoneId++,
          r,
          c,
          owner: player,
          turnsLeft,
          createdTurn: effectiveMoveNum,
          isShield: true,
          overclocked: wasOverclocked
        });
        if (!this.stoneImmunities) this.stoneImmunities = [];
        this.stoneImmunities.push({
          r,
          c,
          owner: player,
          kind: 'shield',
          effects: ['all'],
          turnsLeft,
          createdTurn: effectiveMoveNum,
          overclocked: wasOverclocked
        });
        if (this.forcedTargets && this.forcedTargets.length > 0) {
          this.forcedTargets = this.forcedTargets.filter((ft) => !(ft.r === r && ft.c === c));
          this._syncLegacyForcedTarget();
        }
        itemEvent = {
          type,
          player,
          triggerPos,
          fizzled: false,
          detail: { r, c, turnsLeft, isShield: true },
          spawnedItem: null
        };
        this._addLog(
          'item',
          `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [방패 돌 🛡️] ${formatCoord(r, c)}에 ${turnsLeft}턴 면역 방패 돌 배치`,
          { player }
        );
      } else if (type === 'chain_infect') {
        const { r, c } = action;
        if (
          !Number.isInteger(r) ||
          !Number.isInteger(c) ||
          !this.isInSafeZone(r, c) ||
          this.isStoneHiddenByFogFor(r, c, player)
        ) {
          return { ok: false, reason: 'invalid_target' };
        }
        const affected = this.getChainInfectAffected(r, c, player, wasOverclocked);
        if (affected.length === 0) {
          return { ok: false, reason: 'invalid_target' };
        }
        const intercepted = this._interceptAttackTargets(
          player,
          affected.map((cell) => ({ r: cell.r, c: cell.c, stone: cell.prevStone })),
          { mode: 'convert', effectType: 'infect', isItemAttack: true }
        );
        const survivingKeys = new Set(intercepted.surviving.map((s) => s.r * this.boardSize + s.c));
        const finalAffected = affected.filter((cell) => survivingKeys.has(cell.r * this.boardSize + cell.c));
        for (let i = 0; i < finalAffected.length; i++) {
          this.board[finalAffected[i].r][finalAffected[i].c] = player;
        }
        let wins = false;
        for (let i = 0; i < finalAffected.length; i++) {
          if (this.checkWinAt(finalAffected[i].r, finalAffected[i].c, player).won) {
            wins = true;
            break;
          }
        }
        if (wins) {
          for (let i = 0; i < finalAffected.length; i++) {
            this.board[finalAffected[i].r][finalAffected[i].c] = finalAffected[i].prevStone;
          }
          return { ok: false, reason: 'invalid_target' };
        }
        const infected = [];
        for (let i = 0; i < finalAffected.length; i++) {
          const cell = finalAffected[i];
          this.turnPlaced[cell.r][cell.c] = effectiveMoveNum;
          const ts = this.getTempStoneAt(cell.r, cell.c);
          if (ts) ts.owner = player;
          const bm = this.getBombAt(cell.r, cell.c);
          if (bm) bm.owner = player;
          const fk = this.getFakeStoneAt(cell.r, cell.c);
          if (fk) fk.owner = player;
          infected.push({ r: cell.r, c: cell.c, prevStone: cell.prevStone });
        }
        if (infected.length > 0) {
          this._triggerChainCurseForAffected(infected, 'convert', player);
        }
        itemEvent = {
          type,
          player,
          triggerPos,
          fizzled: false,
          detail: { center: { r, c }, infected, maxCount: wasOverclocked ? 8 : 4 },
          spawnedItem: null
        };
        this._addLog(
          'item',
          `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [연쇄 흡수 🦠] ${formatCoord(r, c)} 포함 같은 색 돌 ${infected.length}개 흡수`,
          { player }
        );
      } else if (type === 'line_laser') {
        const anchor = action.anchor || this.pendingItem.selectedAnchor;
        if (!anchor || !this.isInSafeZone(anchor.r, anchor.c)) {
          return { ok: false, reason: 'invalid_target' };
        }
        const axis =
          action.axis ||
          (action.r !== undefined && action.c !== undefined
            ? this.getAxisFromAnchorToCell(anchor, { r: action.r, c: action.c })
            : null);
        if (!axis || !LASER_AXES.some((a) => a.id === axis)) {
          return { ok: false, reason: 'invalid_target' };
        }
        const width = wasOverclocked ? 3 : 1;
        const burnTurns = wasOverclocked ? LASER_OVERCLOCK_BURN_TURNS : LASER_BURN_TURNS;
        const lanes = this.getLaserBeamLanes(anchor.r, anchor.c, axis, width);
        const lineCells = this.getLaserLineCells(anchor.r, anchor.c, axis, width);
        if (lineCells.length === 0) {
          return { ok: false, reason: 'invalid_target' };
        }
        // Snapshot active guardianZones before laser resolves so overlapping cells never receive burnedCells
        const guardianZonesSnapshot = (this.guardianZones || []).map((gz) => ({ ...gz }));
        const stoneCandidates = [];
        const seenCandKeys = new Set();
        for (let i = 0; i < lineCells.length; i++) {
          const pt = lineCells[i];
          const k = pt.r * this.boardSize + pt.c;
          if (seenCandKeys.has(k)) continue;
          seenCandKeys.add(k);
          const v = this.board[pt.r][pt.c];
          if (v !== EMPTY && !this.isStoneImmuneTo(pt.r, pt.c, 'laser')) {
            stoneCandidates.push({ r: pt.r, c: pt.c, stone: v });
          }
        }
        const intercepted = this._interceptAttackTargets(player, stoneCandidates, {
          mode: 'destroy',
          effectType: 'laser',
          isItemAttack: true
        });
        const protectedByDefenseKeys = new Set(intercepted.blocked.map((b) => b.r * this.boardSize + b.c));

        const cellKeys = new Set();
        const burnKeys = new Set();
        const evaporated = [];
        for (let i = 0; i < lineCells.length; i++) {
          const pt = lineCells[i];
          const key = pt.r * this.boardSize + pt.c;
          if (cellKeys.has(key)) continue;
          if (protectedByDefenseKeys.has(key)) continue;
          if (this.board[pt.r][pt.c] !== EMPTY && this.isStoneImmuneTo(pt.r, pt.c, 'laser')) {
            continue;
          }
          cellKeys.add(key);
          burnKeys.add(key);
          if (this.board[pt.r][pt.c] !== EMPTY) {
            const st = this.board[pt.r][pt.c];
            this._recordDestroyedStone(pt.r, pt.c, st, player, true);
            evaporated.push({ r: pt.r, c: pt.c, stone: st });
          }
          this.board[pt.r][pt.c] = EMPTY;
          this.turnPlaced[pt.r][pt.c] = 0;
          this._clearCellStoneMetadata(pt.r, pt.c);
        }
        this.mines = (this.mines || []).filter((m) => !cellKeys.has(m.r * this.boardSize + m.c));
        this.ownerZones = (this.ownerZones || []).filter((oz) => !cellKeys.has(oz.r * this.boardSize + oz.c));
        this.boardItems = this.boardItems.filter((it) => !cellKeys.has(it.r * this.boardSize + it.c));
        this.barriers = this.barriers.filter((b) => !cellKeys.has(b.r * this.boardSize + b.c));
        this.burnedCells = this.burnedCells.filter((b) => !cellKeys.has(b.r * this.boardSize + b.c));
        if (this.forcedTargets && this.forcedTargets.length > 0) {
          this.forcedTargets = this.forcedTargets.filter((ft) => !cellKeys.has(ft.r * this.boardSize + ft.c));
          this._syncLegacyForcedTarget();
        }
        if (evaporated.length > 0) {
          this._triggerChainCurseForAffected(evaporated, 'destroy', player);
        }
        for (const pt of lineCells) {
          const k = pt.r * this.boardSize + pt.c;
          if (!burnKeys.has(k)) continue;
          burnKeys.delete(k);
          if (this.getSanctuaryAt(pt.r, pt.c)) continue;
          if (this.isInsideAnyGuardianZone(pt.r, pt.c, guardianZonesSnapshot)) continue;
          this.burnedCells.push({
            r: pt.r,
            c: pt.c,
            turnsLeft: burnTurns,
            createdTurn: effectiveMoveNum,
            kind: 'fire',
            overclocked: wasOverclocked
          });
        }
        const axMeta = LASER_AXES.find((a) => a.id === axis);
        itemEvent = {
          type,
          player,
          triggerPos,
          fizzled: false,
          detail: {
            anchor: { r: anchor.r, c: anchor.c },
            axis,
            width,
            burnTurns,
            lanes,
            cells: lineCells,
            evaporated
          },
          spawnedItem: null
        };
        this._addLog(
          'item',
          `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [직선 레이저 ☄️] ${formatCoord(anchor.r, anchor.c)} ${axMeta ? axMeta.label : axis} ${width}줄 (돌 ${evaporated.length}개 파괴 · ${burnTurns}턴 화염)`,
          { player }
        );
      } else if (type === 'force_target') {
        const next1 = this.getNextPlayer(player);
        const next2 = this.getNextPlayer(next1);
        const isMultiCapable = wasOverclocked && next2 !== player;
        const canAcceptForcedAt = (pt, targetP, excludePt = null) => {
          if (!pt || !Number.isInteger(pt.r) || !Number.isInteger(pt.c) || !this.isInSafeZone(pt.r, pt.c)) {
            return false;
          }
          if (
            this.board[pt.r][pt.c] !== EMPTY ||
            this.isBarrier(pt.r, pt.c) ||
            this.isBurned(pt.r, pt.c) ||
            this.isForcedTarget(pt.r, pt.c)
          ) {
            return false;
          }
          if (excludePt && excludePt.r === pt.r && excludePt.c === pt.c) return false;
          if (!this._hasMatchingWithin2(pt.r, pt.c, targetP)) return true;
          this.board[pt.r][pt.c] = targetP;
          const oppWins = this._wouldCauseInstantWin(pt.r, pt.c, targetP);
          this.board[pt.r][pt.c] = EMPTY;
          return !oppWins;
        };

        let firstPt =
          action.first ||
          (this.pendingItem.selectedFirstForce
            ? { r: this.pendingItem.selectedFirstForce.r, c: this.pendingItem.selectedFirstForce.c }
            : null);
        let secondPt = action.second || null;

        if (!firstPt && Number.isInteger(action.r) && Number.isInteger(action.c)) {
          firstPt = { r: action.r, c: action.c };
        } else if (
          firstPt &&
          !secondPt &&
          this.pendingItem.selectedFirstForce &&
          Number.isInteger(action.r) &&
          Number.isInteger(action.c)
        ) {
          secondPt = { r: action.r, c: action.c };
        }

        if (!canAcceptForcedAt(firstPt, next1)) {
          return { ok: false, reason: 'invalid_target' };
        }

        if (isMultiCapable) {
          if (secondPt) {
            if (!canAcceptForcedAt(secondPt, next2, firstPt)) {
              return { ok: false, reason: 'invalid_target' };
            }
          } else {
            const availSecond = this.getValidItemTargets('force_target', player, null, {
              targetPlayer: next2,
              exclude: firstPt
            });
            if (availSecond.length > 0) {
              return { ok: false, reason: 'second_target_required' };
            }
          }
        }

        let casterOpenAfter = 0;
        for (let r = this.safeZone.minRow; r <= this.safeZone.maxRow && casterOpenAfter === 0; r++) {
          for (let c = this.safeZone.minCol; c <= this.safeZone.maxCol; c++) {
            if (
              this.board[r][c] === EMPTY &&
              !this.isBarrier(r, c) &&
              !this.isBurned(r, c) &&
              !this.isForcedTarget(r, c) &&
              !(r === firstPt.r && c === firstPt.c) &&
              !(secondPt && r === secondPt.r && c === secondPt.c)
            ) {
              casterOpenAfter++;
              break;
            }
          }
        }
        if (isFreeActionItem && casterOpenAfter === 0) {
          return { ok: false, reason: 'invalid_target' };
        }

        const assigned = [];
        const addForcedEntry = (pt, targetP, order) => {
          this.forcedTargets = (this.forcedTargets || []).filter((ft) => ft.targetPlayer !== targetP);
          this.forcedTargets.push({
            r: pt.r,
            c: pt.c,
            targetPlayer: targetP,
            setter: player,
            order,
            overclocked: wasOverclocked
          });
          assigned.push({ r: pt.r, c: pt.c, targetPlayer: targetP, order });
        };

        addForcedEntry(firstPt, next1, 1);
        if (secondPt) {
          addForcedEntry(secondPt, next2, 2);
        }
        this._syncLegacyForcedTarget();

        itemEvent = {
          type,
          player,
          triggerPos,
          fizzled: false,
          freeAction: isFreeActionItem,
          detail: {
            r: assigned[0].r,
            c: assigned[0].c,
            targetPlayer: assigned[0].targetPlayer,
            targets: assigned
          },
          spawnedItem: null
        };
        const targetDesc = assigned
          .map((t) => `${this.formatPlayerTag(t.targetPlayer)}→${formatCoord(t.r, t.c)}`)
          .join(', ');
        this._addLog(
          'item',
          `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [강제 착수 🎯] ${targetDesc} 지정${isFreeActionItem ? ' (차례 유지)' : ''}`,
          { player }
        );
      } else if (type === 'barrier_3x3') {
        const { r, c } = action;
        if (!Number.isInteger(r) || !Number.isInteger(c) || !this.isInSafeZone(r, c)) {
          return { ok: false, reason: 'invalid_target' };
        }
        const toSeal = [];
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const rr = r + dr;
            const cc = c + dc;
            if (
              this.isInSafeZone(rr, cc) &&
              this.board[rr][cc] === EMPTY &&
              !this.isBarrier(rr, cc) &&
              !this.isBurned(rr, cc) &&
              !this.getSanctuaryAt(rr, cc)
            ) {
              toSeal.push({ r: rr, c: cc });
            }
          }
        }
        if (toSeal.length === 0) {
          return { ok: false, reason: 'invalid_target' };
        }
        let hasEscapeOpen = false;
        for (let rr = this.safeZone.minRow; rr <= this.safeZone.maxRow && !hasEscapeOpen; rr++) {
          for (let cc = this.safeZone.minCol; cc <= this.safeZone.maxCol; cc++) {
            if (Math.abs(rr - r) <= 2 && Math.abs(cc - c) <= 2) continue;
            if (
              this.board[rr][cc] === EMPTY &&
              !this.isBarrier(rr, cc) &&
              !this.isBurned(rr, cc) &&
              !this.isForcedTarget(rr, cc)
            ) {
              hasEscapeOpen = true;
              break;
            }
          }
        }
        if (!hasEscapeOpen) {
          return { ok: false, reason: 'invalid_target' };
        }
        const barrierTurns = wasOverclocked ? BARRIER_OVERCLOCK_TURNS : BARRIER_TURNS;
        const sealedKeys = new Set();
        for (let i = 0; i < toSeal.length; i++) {
          sealedKeys.add(toSeal[i].r * this.boardSize + toSeal[i].c);
          this.barriers.push({
            r: toSeal[i].r,
            c: toSeal[i].c,
            owner: player,
            turnsLeft: barrierTurns,
            createdTurn: nextMoveNum,
            overclocked: wasOverclocked
          });
        }
        if (this.forcedTargets && this.forcedTargets.length > 0) {
          this.forcedTargets = this.forcedTargets.filter((ft) => !sealedKeys.has(ft.r * this.boardSize + ft.c));
          this._syncLegacyForcedTarget();
        }
        itemEvent = {
          type,
          player,
          triggerPos,
          fizzled: false,
          freeAction: true,
          detail: { center: { r, c }, count: toSeal.length, cells: toSeal, turnsLeft: barrierTurns },
          spawnedItem: null
        };
        this._addLog(
          'item',
          `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [3×3 봉인 🔒] ${formatCoord(r, c)} 중심 ${toSeal.length}칸 ${barrierTurns}턴 봉인 (차례 유지)`,
          { player }
        );
      } else if (type === 'swap') {
        const own = action.own || this.pendingItem.selectedOwn;
        const opp = action.opp || (action.r !== undefined ? { r: action.r, c: action.c } : null);
        if (
          !own ||
          !opp ||
          !Number.isInteger(own.r) ||
          !Number.isInteger(own.c) ||
          !Number.isInteger(opp.r) ||
          !Number.isInteger(opp.c) ||
          !this.isInSafeZone(own.r, own.c) ||
          !this.isInSafeZone(opp.r, opp.c)
        ) {
          return { ok: false, reason: 'invalid_target' };
        }
        if (this.board[own.r][own.c] !== player || this.isStoneImmuneTo(own.r, own.c, 'swap')) {
          return { ok: false, reason: 'invalid_target' };
        }
        const oppStone = this.board[opp.r][opp.c];
        if (
          oppStone === EMPTY ||
          oppStone === player ||
          this.isStoneImmuneTo(opp.r, opp.c, 'swap') ||
          this.isStoneHiddenByFogFor(opp.r, opp.c, player)
        ) {
          return { ok: false, reason: 'invalid_target' };
        }

        const checkOpp = this._hasMatchingWithin2(own.r, own.c, oppStone);
        const checkOwn = this._hasMatchingWithin2(opp.r, opp.c, player);
        this.board[own.r][own.c] = oppStone;
        this.board[opp.r][opp.c] = player;

        const oppWon = checkOpp && this._wouldCauseInstantWin(own.r, own.c, oppStone);
        const ownWon = !oppWon && checkOwn && this._wouldCauseInstantWin(opp.r, opp.c, player);
        if (oppWon || ownWon) {
          this.board[own.r][own.c] = player;
          this.board[opp.r][opp.c] = oppStone;
          return { ok: false, reason: 'invalid_target' };
        }

        const ownTurn = this.turnPlaced[own.r][own.c];
        const oppTurn = this.turnPlaced[opp.r][opp.c];
        this.turnPlaced[own.r][own.c] = oppTurn;
        this.turnPlaced[opp.r][opp.c] = ownTurn;
        this._swapStoneMetadata(own, opp);
        this._triggerChainCurseForAffected([{ r: own.r, c: own.c }, { r: opp.r, c: opp.c }], 'move', player);

        let protectedPos = null;
        if (wasOverclocked) {
          if (!this.stoneImmunities) this.stoneImmunities = [];
          this.stoneImmunities.push({
            r: opp.r,
            c: opp.c,
            owner: player,
            kind: 'swap_shield',
            effects: ['destroy', 'convert', 'laser', 'infect', 'bomb', 'tricolor', 'shuffle', 'underdog', 'enemy_friend'],
            turnsLeft: SWAP_OVERCLOCK_IMMUNITY_TURNS,
            createdTurn: nextMoveNum,
            overclocked: true
          });
          protectedPos = { r: opp.r, c: opp.c, turnsLeft: SWAP_OVERCLOCK_IMMUNITY_TURNS };
        }

        itemEvent = {
          type,
          player,
          triggerPos,
          fizzled: false,
          freeAction: true,
          detail: {
            own: { r: own.r, c: own.c, player },
            opp: { r: opp.r, c: opp.c, player: oppStone },
            protectedPos
          },
          spawnedItem: null
        };
        const shieldNote = wasOverclocked ? ` (내 돌 ${SWAP_OVERCLOCK_IMMUNITY_TURNS}턴 면역)` : '';
        this._addLog(
          'item',
          `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [자리 바꾸기 🔀] ${formatCoord(own.r, own.c)} ↔ ${formatCoord(opp.r, opp.c)} 교환${shieldNote} (차례 유지)`,
          { player }
        );
      } else if (type === 'stone_wall') {
        const needed = wasOverclocked ? 3 : 2;
        let cells = Array.isArray(action.cells) ? action.cells.slice() : null;
        if (!cells) {
          const first = action.first || this.pendingItem.selectedFirstCell;
          const second = action.second || (Number.isInteger(action.r) && Number.isInteger(action.c) ? { r: action.r, c: action.c } : null);
          if (first && second) cells = [first, second];
        }
        if (!cells || cells.length !== needed) return { ok: false, reason: 'invalid_target' };
        const wallSeen = new Set();
        for (let i = 0; i < cells.length; i++) {
          const pt = cells[i];
          if (!pt || !Number.isInteger(pt.r) || !Number.isInteger(pt.c)) {
            return { ok: false, reason: 'invalid_target' };
          }
          const k = pt.r * this.boardSize + pt.c;
          if (wallSeen.has(k)) return { ok: false, reason: 'invalid_target' };
          wallSeen.add(k);
          if (
            !this.isInSafeZone(pt.r, pt.c) ||
            this.board[pt.r][pt.c] !== EMPTY ||
            this.isBarrier(pt.r, pt.c) ||
            this.isBurned(pt.r, pt.c) ||
            this.isForcedTarget(pt.r, pt.c) ||
            this.getBoardItemAt(pt.r, pt.c) ||
            this.isBlockedByOwnerZone(pt.r, pt.c, player)
          ) {
            return { ok: false, reason: 'invalid_target' };
          }
        }
        const wallTurns = wasOverclocked ? WALL_OVERCLOCK_TURNS : WALL_TURNS;
        const wallCreated = isFreeActionItem ? nextMoveNum : effectiveMoveNum;
        for (let i = 0; i < cells.length; i++) {
          const pt = cells[i];
          this.board[pt.r][pt.c] = WALL;
          this.turnPlaced[pt.r][pt.c] = effectiveMoveNum;
          this._clearDestinationFloor(pt.r, pt.c);
          this.walls.push({
            id: this.nextWallId++,
            r: pt.r,
            c: pt.c,
            owner: player,
            turnsLeft: wallTurns,
            createdTurn: wallCreated,
            overclocked: wasOverclocked
          });
        }
        itemEvent = {
          type,
          player,
          triggerPos: cells[0],
          fizzled: false,
          freeAction: isFreeActionItem,
          detail: { cells, turnsLeft: wallTurns },
          spawnedItem: null
        };
        this._addLog(
          'item',
          `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [돌벽 세우기 🧱] ${cells.map((pt) => formatCoord(pt.r, pt.c)).join('·')} ${wallTurns}턴 바위벽 ${cells.length}칸 설치`,
          { player }
        );
      } else if (type === 'sanctuary') {
        const { r, c } = action;
        if (!Number.isInteger(r) || !Number.isInteger(c) || !this.isInSafeZone(r, c)) {
          return { ok: false, reason: 'invalid_target' };
        }
        const area = this.getAreaCells(r, c, 3);
        const areaKeys = new Set(area.map((pt) => pt.r * this.boardSize + pt.c));
        const turnsLeft = wasOverclocked ? SANCTUARY_OVERCLOCK_TURNS : SANCTUARY_TURNS;

        this.sanctuaries = (this.sanctuaries || []).filter((s) => !areaKeys.has(s.r * this.boardSize + s.c));
        for (let i = 0; i < area.length; i++) {
          this.sanctuaries.push({
            r: area[i].r,
            c: area[i].c,
            owner: player,
            turnsLeft,
            createdTurn: nextMoveNum,
            overclocked: wasOverclocked
          });
        }
        itemEvent = {
          type,
          player,
          triggerPos: { r, c },
          fizzled: false,
          freeAction: true,
          detail: { center: { r, c }, cells: area, turnsLeft, cleansedCount: 0, overclocked: wasOverclocked },
          spawnedItem: null
        };
        this._addLog(
          'item',
          `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [성역 선포 ⛪] ${formatCoord(r, c)} 3×3 구역 ${turnsLeft}턴간 이후 방해 효과 면역 (차례 유지)`,
          { player }
        );
      } else if (type === 'double_place') {
        const first = action.first || this.pendingItem.selectedFirstCell;
        const second = action.second || (Number.isInteger(action.r) && Number.isInteger(action.c) ? { r: action.r, c: action.c } : null);
        if (!first || !second || (first.r === second.r && first.c === second.c)) {
          return { ok: false, reason: 'invalid_target' };
        }
        const minDist = wasOverclocked ? 1 : 4;
        if (Math.max(Math.abs(first.r - second.r), Math.abs(first.c - second.c)) < minDist) {
          return { ok: false, reason: 'invalid_target' };
        }
        const pts = [first, second];
        for (let i = 0; i < pts.length; i++) {
          const pt = pts[i];
          if (
            !this.isInSafeZone(pt.r, pt.c) ||
            this.board[pt.r][pt.c] !== EMPTY ||
            this.isBarrier(pt.r, pt.c) ||
            this.isBurned(pt.r, pt.c) ||
            this.isBlockedByOwnerZone(pt.r, pt.c, player) ||
            this.isForcedTarget(pt.r, pt.c) ||
            this.getBoardItemAt(pt.r, pt.c)
          ) {
            return { ok: false, reason: 'invalid_target' };
          }
        }
        this.board[first.r][first.c] = player;
        this.board[second.r][second.c] = player;
        const wins = this.checkWinAt(first.r, first.c, player).won || this.checkWinAt(second.r, second.c, player).won;
        if (wins) {
          this.board[first.r][first.c] = EMPTY;
          this.board[second.r][second.c] = EMPTY;
          return { ok: false, reason: 'invalid_target' };
        }
        this.turnPlaced[first.r][first.c] = effectiveMoveNum;
        this.turnPlaced[second.r][second.c] = effectiveMoveNum;
        this._clearDestinationFloor(first.r, first.c);
        this._clearDestinationFloor(second.r, second.c);
        this.recordFogHiddenStone(first.r, first.c, player, { spawnGhost: true });
        this.recordFogHiddenStone(second.r, second.c, player, { spawnGhost: true });
        const m1 = this._triggerMineAt(first.r, first.c, player);
        const m2 = this._triggerMineAt(second.r, second.c, player);
        mineExplosion = m1 || m2 || null;
        itemEvent = {
          type,
          player,
          triggerPos: first,
          fizzled: false,
          freeAction: isFreeActionItem,
          detail: { cells: pts, minDist },
          spawnedItem: null
        };
        this._addLog(
          'item',
          `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [두 번 두기 ✌️] ${formatCoord(first.r, first.c)}, ${formatCoord(second.r, second.c)} 연속 착수`,
          { player }
        );
      } else if (type === 'absolute_domain') {
        const { r, c } = action;
        if (!Number.isInteger(r) || !Number.isInteger(c) || !this.isInSafeZone(r, c)) {
          return { ok: false, reason: 'invalid_target' };
        }
        if (this.board[r][c] !== player || this.isFakeStone(r, c)) {
          return { ok: false, reason: 'invalid_target' };
        }
        const area = this.getAreaCells(r, c, 3);
        const oppStones = [];
        for (let i = 0; i < area.length; i++) {
          const pt = area[i];
          const v = this.board[pt.r][pt.c];
          if (
            v !== EMPTY &&
            v !== player &&
            v !== JOKER &&
            v !== WALL &&
            !this.isStoneImmuneTo(pt.r, pt.c, 'domain')
          ) {
            oppStones.push({ r: pt.r, c: pt.c, stone: v });
          }
        }
        const displaced = [];
        const destroyCandidates = [];
        const maxExpel = oppStones.length;
        for (let i = 0; i < maxExpel; i++) {
          const st = oppStones[i];
          const dirR = Math.sign(st.r - r);
          const dirC = Math.sign(st.c - c);
          const tr = st.r + dirR;
          const tc = st.c + dirC;
          let canPush =
            this.inBounds(tr, tc) &&
            this.board[tr][tc] === EMPTY &&
            !this.isBarrier(tr, tc) &&
            !this.isBurned(tr, tc);
          if (canPush && this.isInSafeZone(tr, tc)) {
            this.board[st.r][st.c] = EMPTY;
            this.board[tr][tc] = st.stone;
            const oppWins = this.checkWinAt(tr, tc, st.stone).won;
            this.board[tr][tc] = EMPTY;
            this.board[st.r][st.c] = st.stone;
            if (oppWins) canPush = false;
          }
          if (canPush) {
            this.board[tr][tc] = st.stone;
            this.turnPlaced[tr][tc] = this.turnPlaced[st.r][st.c];
            this.board[st.r][st.c] = EMPTY;
            this.turnPlaced[st.r][st.c] = 0;
            this._moveStoneMetadata(st.r, st.c, tr, tc);
            this._clearDestinationFloor(tr, tc);
            displaced.push({ from: { r: st.r, c: st.c }, to: { r: tr, c: tc }, stone: st.stone });
          } else {
            destroyCandidates.push({ r: st.r, c: st.c, stone: st.stone });
          }
        }
        const destroyed = [];
        if (destroyCandidates.length > 0) {
          const domInt = this._interceptAttackTargets(player, destroyCandidates, {
            mode: 'destroy',
            effectType: 'destroy',
            isItemAttack: true
          });
          for (let i = 0; i < domInt.surviving.length; i++) {
            const st = domInt.surviving[i];
            if (this.board[st.r][st.c] === EMPTY) continue;
            this._recordDestroyedStone(st.r, st.c, st.stone, player, true);
            this.board[st.r][st.c] = EMPTY;
            this.turnPlaced[st.r][st.c] = 0;
            this._clearCellStoneMetadata(st.r, st.c);
            destroyed.push({ r: st.r, c: st.c, stone: st.stone });
          }
        }
        if (displaced.length > 0) {
          this._triggerChainCurseForAffected(displaced.map((d) => d.to), 'move', player);
        }
        if (destroyed.length > 0) {
          this._triggerChainCurseForAffected(destroyed, 'destroy', player);
        }

        const protectedStones = [];
        const domainCells = [];
        if (!this.stoneImmunities) this.stoneImmunities = [];
        if (!this.ownerZones) this.ownerZones = [];
        for (let i = 0; i < area.length; i++) {
          const pt = area[i];
          if (this.board[pt.r][pt.c] === player && !this.isFakeStone(pt.r, pt.c)) {
            const exists = this.stoneImmunities.some(
              (imm) => imm.r === pt.r && imm.c === pt.c && imm.kind === 'domain_shield'
            );
            if (!exists) {
              this.stoneImmunities.push({
                r: pt.r,
                c: pt.c,
                owner: player,
                kind: 'domain_shield',
                effects: ['all'],
                turnsLeft: null,
                createdTurn: nextMoveNum
              });
            }
            protectedStones.push({ r: pt.r, c: pt.c });
          } else if (this.board[pt.r][pt.c] === EMPTY && !this.isBarrier(pt.r, pt.c) && !this.isBurned(pt.r, pt.c)) {
            this.ownerZones = this.ownerZones.filter((oz) => !(oz.r === pt.r && oz.c === pt.c));
            this.ownerZones.push({
              r: pt.r,
              c: pt.c,
              owner: player,
              kind: 'domain',
              turnsLeft: DOMAIN_ZONE_TURNS,
              createdTurn: nextMoveNum
            });
            domainCells.push({ r: pt.r, c: pt.c });
          }
        }

        itemEvent = {
          type,
          player,
          triggerPos: { r, c },
          fizzled: false,
          freeAction: true,
          detail: {
            center: { r, c },
            displaced,
            destroyed,
            protectedStones,
            domainCells,
            turnsLeft: DOMAIN_ZONE_TURNS
          },
          spawnedItem: null
        };
        this._addLog(
          'item',
          `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [절대 영토 👑] ${formatCoord(r, c)} 3×3 영토 선포 (밀어냄 ${displaced.length}·파괴 ${destroyed.length}·영구면역 ${protectedStones.length}·전용칸 ${domainCells.length}) (차례 유지)`,
          { player }
        );
      } else if (type === 'bomb_stone') {
        const { r, c } = action;
        if (
          !Number.isInteger(r) ||
          !Number.isInteger(c) ||
          !this.isInSafeZone(r, c) ||
          this.board[r][c] !== EMPTY ||
          this.isBarrier(r, c) ||
          this.isBurned(r, c) ||
          this.isBlockedByOwnerZone(r, c, player) ||
          this.isForcedTarget(r, c) ||
          this.getBoardItemAt(r, c)
        ) {
          return { ok: false, reason: 'invalid_target' };
        }
        const areaSize = wasOverclocked ? 4 : 3;
        const fuseTurns = wasOverclocked ? BOMB_OVERCLOCK_FUSE_TURNS : BOMB_FUSE_TURNS;
        this.board[r][c] = player;
        this.turnPlaced[r][c] = effectiveMoveNum;
        this._clearDestinationFloor(r, c);
        this.recordFogHiddenStone(r, c, player, { spawnGhost: true });
        mineExplosion = this._triggerMineAt(r, c, player);

        if (!mineExplosion) {
          const winRes = this.checkWinAt(r, c, player);
          if (winRes.won) {
            instantWinResult = { winner: player, winType: 'five', winningLine: winRes.line };
          } else {
            this.bombs.push({
              id: this.nextBombId++,
              r,
              c,
              owner: player,
              turnsLeft: fuseTurns,
              areaSize,
              createdTurn: isFreeActionItem ? nextMoveNum : effectiveMoveNum,
              overclocked: wasOverclocked
            });
          }
        }

        itemEvent = {
          type,
          player,
          triggerPos: { r, c },
          fizzled: false,
          freeAction: isFreeActionItem && !instantWinResult,
          detail: { r, c, turnsLeft: fuseTurns, areaSize },
          spawnedItem: null
        };
        this._addLog(
          'item',
          `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [폭탄 돌 두기 💣] ${formatCoord(r, c)}에 폭탄 돌 착수 (${fuseTurns}턴 뒤 ${areaSize}×${areaSize} 자폭)`,
          { player }
        );
      } else if (type === 'magnet_pull') {
        const { r, c } = action;
        if (!Number.isInteger(r) || !Number.isInteger(c) || !this.isInSafeZone(r, c) || this.board[r][c] !== EMPTY) {
          return { ok: false, reason: 'invalid_target' };
        }
        const radius = wasOverclocked ? 3 : 2;
        if (this._computeMagnetPlan(r, c, radius).length === 0) {
          return { ok: false, reason: 'invalid_target' };
        }
        const pulled = this._applyMagnet(r, c, radius);
        itemEvent = {
          type,
          player,
          triggerPos: { r, c },
          fizzled: pulled.length === 0,
          freeAction: isFreeActionItem,
          detail: { center: { r, c }, radius, pulled },
          spawnedItem: null
        };
        this._addLog(
          'item',
          `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [자석 끌어당기기 🧲] ${formatCoord(r, c)} 반경 ${radius}칸 돌 ${pulled.length}개 흡인`,
          { player }
        );
      } else if (type === 'telekinesis') {
        const moves = Array.isArray(action.moves) && action.moves.length > 0
          ? action.moves
          : (Array.isArray(this.pendingItem.telekinesisMoves) ? this.pendingItem.telekinesisMoves : []);
        if (moves.length === 0 || moves.length > 3) {
          return { ok: false, reason: 'invalid_target' };
        }
        // Validate & apply sequentially on real board (rollback on error)
        const applied = [];
        const movedDestKeys = new Set();
        let validAll = true;
        for (let i = 0; i < moves.length; i++) {
          const mv = moves[i];
          if (!mv || !mv.from || !mv.to) { validAll = false; break; }
          const { r: sr, c: sc } = mv.from;
          const { r: tr, c: tc } = mv.to;
          if (!this.isInSafeZone(sr, sc) || !this.isInSafeZone(tr, tc) || (sr === tr && sc === tc)) {
            validAll = false; break;
          }
          if (movedDestKeys.has(sr * this.boardSize + sc)) { validAll = false; break; }
          const stVal = this.board[sr][sc];
          if (
            (stVal !== BLACK && stVal !== WHITE && stVal !== BLUE) ||
            this.isStoneImmuneTo(sr, sc, 'telekinesis') ||
            this.isStoneHiddenByFogFor(sr, sc, player)
          ) {
            validAll = false; break;
          }
          if (this.board[tr][tc] !== EMPTY || this.isBarrier(tr, tc) || this.isBurned(tr, tc) || this.getBoardItemAt(tr, tc)) {
            validAll = false; break;
          }
          this.board[sr][sc] = EMPTY;
          this.board[tr][tc] = stVal;
          if (this.checkWinAt(tr, tc, stVal).won) {
            this.board[tr][tc] = EMPTY;
            this.board[sr][sc] = stVal;
            validAll = false; break;
          }
          applied.push({ from: { r: sr, c: sc }, to: { r: tr, c: tc }, stone: stVal });
          movedDestKeys.add(tr * this.boardSize + tc);
        }
        if (!validAll || applied.length === 0) {
          for (let i = applied.length - 1; i >= 0; i--) {
            this.board[applied[i].to.r][applied[i].to.c] = EMPTY;
            this.board[applied[i].from.r][applied[i].from.c] = applied[i].stone;
          }
          return { ok: false, reason: 'invalid_target' };
        }
        const immCreated = isFreeActionItem ? nextMoveNum : effectiveMoveNum;
        if (!this.stoneImmunities) this.stoneImmunities = [];
        for (let i = 0; i < applied.length; i++) {
          const mv = applied[i];
          this.turnPlaced[mv.to.r][mv.to.c] = this.turnPlaced[mv.from.r][mv.from.c];
          this.turnPlaced[mv.from.r][mv.from.c] = 0;
          this._moveStoneMetadata(mv.from.r, mv.from.c, mv.to.r, mv.to.c);
          this._clearDestinationFloor(mv.to.r, mv.to.c);
          this.stoneImmunities.push({
            r: mv.to.r,
            c: mv.to.c,
            owner: mv.stone,
            kind: 'telekinesis_shield',
            effects: ['destroy', 'convert', 'laser', 'infect', 'bomb', 'tricolor', 'shuffle', 'underdog', 'enemy_friend'],
            turnsLeft: TELEKINESIS_IMMUNITY_TURNS,
            createdTurn: immCreated
          });
        }
        if (applied.length > 0) {
          this._triggerChainCurseForAffected(applied.map((mv) => mv.to), 'move', player);
        }
        itemEvent = {
          type,
          player,
          triggerPos: applied[0].to,
          fizzled: false,
          freeAction: isFreeActionItem,
          detail: { moves: applied, immunityTurns: TELEKINESIS_IMMUNITY_TURNS },
          spawnedItem: null
        };
        this._addLog(
          'item',
          `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [염동력 재배치 🔮] 돌 ${applied.length}개 순간 이동 (${TELEKINESIS_IMMUNITY_TURNS}턴 파괴·변환 면역 · 차례 유지)`,
          { player }
        );
      } else if (type === 'fake_stone') {
        const rawFakes = Array.isArray(action.fakeCells)
          ? action.fakeCells
          : (Array.isArray(action.cells)
              ? action.cells
              : (Number.isInteger(action.r) && Number.isInteger(action.c) ? [{ r: action.r, c: action.c }] : []));
        const rawReal = action.realCell && Number.isInteger(action.realCell.r) && Number.isInteger(action.realCell.c)
          ? { r: action.realCell.r, c: action.realCell.c }
          : null;
        const maxCells = wasOverclocked ? 2 : 1;
        if (rawFakes.length === 0 || rawFakes.length > maxCells || !rawReal) {
          return { ok: false, reason: 'invalid_target' };
        }
        const seen = new Set();
        const fakeCells = [];
        for (let i = 0; i < rawFakes.length; i++) {
          const pt = rawFakes[i];
          if (!pt || !Number.isInteger(pt.r) || !Number.isInteger(pt.c) || !this.isInSafeZone(pt.r, pt.c)) {
            return { ok: false, reason: 'invalid_target' };
          }
          const k = pt.r * this.boardSize + pt.c;
          if (seen.has(k)) return { ok: false, reason: 'invalid_target' };
          if (
            this.board[pt.r][pt.c] !== EMPTY ||
            this.isBarrier(pt.r, pt.c) ||
            this.isBurned(pt.r, pt.c) ||
            this.isBlockedByOwnerZone(pt.r, pt.c, player) ||
            this.isForcedTarget(pt.r, pt.c) ||
            this.getBoardItemAt(pt.r, pt.c)
          ) {
            return { ok: false, reason: 'invalid_target' };
          }
          seen.add(k);
          fakeCells.push({ r: pt.r, c: pt.c });
        }
        if (!this._isValidRealCellForItem(rawReal.r, rawReal.c, player, seen)) {
          return { ok: false, reason: 'invalid_target' };
        }

        if (this.forcedTargets && this.forcedTargets.length > 0) {
          this.forcedTargets = this.forcedTargets.filter(
            (ft) => ft.targetPlayer !== player && !(ft.r === rawReal.r && ft.c === rawReal.c)
          );
        }
        this._syncLegacyForcedTarget();

        if (this.isBalanceActive()) {
          const pIdx = this.boardItems.findIndex((it) => it.r === rawReal.r && it.c === rawReal.c);
          if (pIdx !== -1) {
            pendingPickedBoardItem = this.boardItems.splice(pIdx, 1)[0];
          }
        }

        // Simultaneous delayed reveal: fake and real share exact same moveNumber & placement instant
        for (let i = 0; i < fakeCells.length; i++) {
          const pt = fakeCells[i];
          this.board[pt.r][pt.c] = player;
          this.turnPlaced[pt.r][pt.c] = effectiveMoveNum;
          this._clearDestinationFloor(pt.r, pt.c);
          this.recordFogHiddenStone(pt.r, pt.c, player);
          this.fakeStones.push({
            id: this.nextFakeStoneId++,
            r: pt.r,
            c: pt.c,
            owner: player,
            turnsLeft: FAKE_STONE_TURNS,
            createdTurn: effectiveMoveNum
          });
        }

        this.board[rawReal.r][rawReal.c] = player;
        this.turnPlaced[rawReal.r][rawReal.c] = effectiveMoveNum;
        this._clearDestinationFloor(rawReal.r, rawReal.c);
        this.recordFogHiddenStone(rawReal.r, rawReal.c, player, { spawnGhost: true });
        pendingFakeRealCell = rawReal;

        mineExplosion = this.isBalanceActive() ? this._triggerMineAt(rawReal.r, rawReal.c, player) : null;
        if (mineExplosion) {
          pendingPickedBoardItem = null;
        } else {
          const winResult = this.checkWinAt(rawReal.r, rawReal.c, player);
          if (winResult.won) {
            instantWinResult = {
              winner: player,
              winType: 'five',
              winningLine: winResult.line,
              winningLines: null,
              logText: `🏆 ${this.formatPlayerTag(player)} 5목 완성 승리!`
            };
            pendingPickedBoardItem = null;
          } else {
            const doubleFourResult = this.checkDoubleFourAt(rawReal.r, rawReal.c, player);
            if (doubleFourResult.won) {
              instantWinResult = {
                winner: player,
                winType: 'double_four',
                winningLine: doubleFourResult.stones,
                winningLines: doubleFourResult.lines,
                logText: `🏆 ${this.formatPlayerTag(player)} 쌍4 승리!`
              };
              pendingPickedBoardItem = null;
            }
          }
        }

        const maskedCells = fakeCells
          .map((p) => ({ r: p.r, c: p.c }))
          .concat([{ r: rawReal.r, c: rawReal.c }]);
        for (let i = maskedCells.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          const tmp = maskedCells[i];
          maskedCells[i] = maskedCells[j];
          maskedCells[j] = tmp;
        }
        const maskedCoordsText = maskedCells.map((p) => formatCoord(p.r, p.c)).join(' · ');

        itemEvent = {
          type,
          player,
          triggerPos: null,
          fizzled: false,
          freeAction: isFreeActionItem,
          detail: {
            count: fakeCells.length,
            turnsLeft: FAKE_STONE_TURNS,
            maskedCells,
            maskedCoordsText
          },
          spawnedItem: null
        };
      } else if (type === 'landmine') {
        const rawCells = Array.isArray(action.cells)
          ? action.cells
          : (Number.isInteger(action.r) && Number.isInteger(action.c) ? [{ r: action.r, c: action.c }] : []);
        const maxCells = wasOverclocked ? 2 : 1;
        if (rawCells.length === 0 || rawCells.length > maxCells) {
          return { ok: false, reason: 'invalid_target' };
        }
        const seen = new Set();
        const cells = [];
        for (let i = 0; i < rawCells.length; i++) {
          const pt = rawCells[i];
          if (!pt || !Number.isInteger(pt.r) || !Number.isInteger(pt.c) || !this.isInSafeZone(pt.r, pt.c)) {
            return { ok: false, reason: 'invalid_target' };
          }
          const k = pt.r * this.boardSize + pt.c;
          if (seen.has(k)) return { ok: false, reason: 'invalid_target' };
          if (
            this.board[pt.r][pt.c] !== EMPTY ||
            this.isBarrier(pt.r, pt.c) ||
            this.isBurned(pt.r, pt.c) ||
            this.isForcedTarget(pt.r, pt.c) ||
            this.getSanctuaryAt(pt.r, pt.c) ||
            this.getMineAt(pt.r, pt.c, player)
          ) {
            return { ok: false, reason: 'invalid_target' };
          }
          seen.add(k);
          cells.push({ r: pt.r, c: pt.c });
        }
        for (let i = 0; i < cells.length; i++) {
          const pt = cells[i];
          this.mines.push({
            id: this.nextMineId++,
            r: pt.r,
            c: pt.c,
            owner: player,
            turnsLeft: LANDMINE_TURNS,
            createdTurn: nextMoveNum
          });
        }
        itemEvent = {
          type,
          player,
          triggerPos: null,
          fizzled: false,
          freeAction: true,
          detail: { count: cells.length, turnsLeft: LANDMINE_TURNS },
          spawnedItem: null
        };
        // Do NOT leak coordinates of hidden landmines in public log
        this._addLog(
          'item',
          `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [지뢰 매설 🧨] 투명 지뢰 ${cells.length}곳 매설 (${LANDMINE_TURNS}턴 유지 · 차례 유지)`,
          { player }
        );
      } else if (type === 'color_shuffle') {
        const { r, c } = action;
        if (!Number.isInteger(r) || !Number.isInteger(c) || !this.isInSafeZone(r, c)) {
          return { ok: false, reason: 'invalid_target' };
        }
        const areaSize = wasOverclocked ? 4 : 3;
        const area = this.getAreaCells(r, c, areaSize);
        const players = this.getPlayers();
        const candidates = [];
        for (let i = 0; i < area.length; i++) {
          const pt = area[i];
          const v = this.board[pt.r][pt.c];
          if ((v === BLACK || v === WHITE || v === BLUE) && !this.isStoneImmuneTo(pt.r, pt.c, 'shuffle')) {
            candidates.push({ r: pt.r, c: pt.c, prevStone: v });
          }
        }
        if (candidates.length === 0) return { ok: false, reason: 'invalid_target' };

        const shInt = this._interceptAttackTargets(
          player,
          candidates.map((c) => ({ r: c.r, c: c.c, stone: c.prevStone })),
          { mode: 'convert', effectType: 'shuffle', isItemAttack: true }
        );
        const shKeys = new Set(shInt.surviving.map((s) => s.r * this.boardSize + s.c));
        const finalCands = candidates.filter((c) => shKeys.has(c.r * this.boardSize + c.c));

        const changed = [];
        for (let i = 0; i < finalCands.length; i++) {
          const item = finalCands[i];
          const others = players.filter((p) => p !== item.prevStone);
          if (others.length === 2 && Math.random() < 0.5) {
            const tmp = others[0];
            others[0] = others[1];
            others[1] = tmp;
          }
          let chosen = item.prevStone;
          for (let j = 0; j < others.length; j++) {
            const nextColor = others[j];
            this.board[item.r][item.c] = nextColor;
            if (!this.checkWinAt(item.r, item.c, nextColor).won) {
              chosen = nextColor;
              break;
            }
          }
          this.board[item.r][item.c] = chosen;
          if (chosen !== item.prevStone) {
            const bm = this.getBombAt(item.r, item.c);
            if (bm) bm.owner = chosen;
            const fk = this.getFakeStoneAt(item.r, item.c);
            if (fk) fk.owner = chosen;
            changed.push({ r: item.r, c: item.c, from: item.prevStone, to: chosen });
          }
        }
        if (changed.length > 0) {
          this._triggerChainCurseForAffected(changed, 'convert', player);
        }
        itemEvent = {
          type,
          player,
          triggerPos: { r, c },
          fizzled: changed.length === 0,
          freeAction: isFreeActionItem,
          detail: { center: { r, c }, areaSize, cells: area, changed },
          spawnedItem: null
        };
        this._addLog(
          'item',
          `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [3×3 색 섞기 🎨] ${formatCoord(r, c)} ${areaSize}×${areaSize} 돌 ${changed.length}개 무작위 색 변환`,
          { player }
        );
      } else if (type === 'drop_joker') {
        // Overclock manual 2-joker placement
        const rawCells = Array.isArray(action.cells)
          ? action.cells
          : (Number.isInteger(action.r) && Number.isInteger(action.c) ? [{ r: action.r, c: action.c }] : []);
        const maxCells = 1;
        if (rawCells.length === 0 || rawCells.length > maxCells) {
          return { ok: false, reason: 'invalid_target' };
        }
        const players = this.getPlayers();
        const seen = new Set();
        const placed = [];
        let okAll = true;
        for (let i = 0; i < rawCells.length; i++) {
          const pt = rawCells[i];
          if (!pt || !Number.isInteger(pt.r) || !Number.isInteger(pt.c) || !this.isInSafeZone(pt.r, pt.c)) {
            okAll = false; break;
          }
          const k = pt.r * this.boardSize + pt.c;
          if (seen.has(k)) { okAll = false; break; }
          if (
            this.board[pt.r][pt.c] !== EMPTY ||
            this.isBarrier(pt.r, pt.c) ||
            this.isBurned(pt.r, pt.c) ||
            this.isForcedTarget(pt.r, pt.c) ||
            this.getBoardItemAt(pt.r, pt.c) ||
            this.getOwnerZoneAt(pt.r, pt.c)
          ) {
            okAll = false; break;
          }
          this.board[pt.r][pt.c] = JOKER;
          let wins = false;
          for (let p = 0; p < players.length; p++) {
            if (this.checkWinAt(pt.r, pt.c, players[p]).won || this.checkDoubleFourAt(pt.r, pt.c, players[p]).won) {
              wins = true; break;
            }
          }
          if (wins) {
            this.board[pt.r][pt.c] = EMPTY;
            okAll = false; break;
          }
          seen.add(k);
          placed.push({ r: pt.r, c: pt.c });
        }
        if (!okAll || placed.length === 0 || (isFreeActionItem && this._countCasterLegalEmptyCells(player) < 1)) {
          for (let i = 0; i < placed.length; i++) {
            this.board[placed[i].r][placed[i].c] = EMPTY;
          }
          return { ok: false, reason: 'invalid_target' };
        }
        for (let i = 0; i < placed.length; i++) {
          this.turnPlaced[placed[i].r][placed[i].c] = effectiveMoveNum;
          this._clearDestinationFloor(placed[i].r, placed[i].c);
        }
        itemEvent = {
          type,
          player,
          triggerPos: placed[0],
          fizzled: false,
          freeAction: isFreeActionItem,
          detail: { cells: placed },
          spawnedItem: null
        };
        this._addLog(
          'item',
          `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [별돌 추가 투하 🌠] ${placed.map((p) => formatCoord(p.r, p.c)).join(', ')}에 공용 별돌(★) ${placed.length}개 생성${isFreeActionItem ? ' (차례 유지)' : ''}`,
          { player }
        );
      } else if (type === 'enemy_of_enemy') {
        const { r, c } = action;
        const players = this.getPlayers();
        if (players.length < 3 || !Number.isInteger(r) || !Number.isInteger(c) || !this.isInSafeZone(r, c)) {
          return { ok: false, reason: 'invalid_target' };
        }
        const fromPlayer = this.board[r][c];
        if (
          fromPlayer === EMPTY ||
          fromPlayer === player ||
          fromPlayer === JOKER ||
          fromPlayer === WALL ||
          this.isStoneImmuneTo(r, c, 'enemy_friend') ||
          this.isStoneHiddenByFogFor(r, c, player)
        ) {
          return { ok: false, reason: 'invalid_target' };
        }
        const toPlayer = players.find((p) => p !== player && p !== fromPlayer);
        if (!toPlayer) return { ok: false, reason: 'invalid_target' };
        this.board[r][c] = toPlayer;
        if (this.checkWinAt(r, c, toPlayer).won) {
          this.board[r][c] = fromPlayer;
          return { ok: false, reason: 'invalid_target' };
        }
        this.board[r][c] = fromPlayer;

        const rawConverts = [{ r, c, stone: fromPlayer }];
        if (wasOverclocked) {
          const adjDirs = [
            [-1, 0], [1, 0], [0, -1], [0, 1],
            [-1, -1], [-1, 1], [1, -1], [1, 1]
          ];
          for (let i = 0; i < adjDirs.length; i++) {
            const nr = r + adjDirs[i][0];
            const nc = c + adjDirs[i][1];
            if (!this.isInSafeZone(nr, nc)) continue;
            if (
              this.board[nr][nc] !== fromPlayer ||
              this.isStoneImmuneTo(nr, nc, 'enemy_friend') ||
              this.isStoneHiddenByFogFor(nr, nc, player)
            ) continue;
            rawConverts.push({ r: nr, c: nc, stone: fromPlayer });
            break;
          }
        }
        const eoeInt = this._interceptAttackTargets(player, rawConverts, {
          mode: 'convert',
          effectType: 'enemy_friend',
          isItemAttack: true
        });
        const converted = [];
        for (let i = 0; i < eoeInt.surviving.length; i++) {
          const pt = eoeInt.surviving[i];
          this.board[pt.r][pt.c] = toPlayer;
          if (this.checkWinAt(pt.r, pt.c, toPlayer).won) {
            this.board[pt.r][pt.c] = fromPlayer;
            continue;
          }
          const bm = this.getBombAt(pt.r, pt.c);
          if (bm) bm.owner = toPlayer;
          const fk = this.getFakeStoneAt(pt.r, pt.c);
          if (fk) fk.owner = toPlayer;
          converted.push({ r: pt.r, c: pt.c, from: fromPlayer, to: toPlayer });
        }
        if (converted.length > 0) {
          this._triggerChainCurseForAffected(converted, 'convert', player);
        }

        itemEvent = {
          type,
          player,
          triggerPos: { r, c },
          fizzled: false,
          freeAction: true,
          detail: { center: { r, c }, fromPlayer, toPlayer, converted },
          spawnedItem: null
        };
        this._addLog(
          'item',
          `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [적의 적은 친구 🤝] ${this.formatPlayerTag(fromPlayer)} 돌 ${converted.length}개 → ${this.formatPlayerTag(toPlayer)} 변환 (차례 유지)`,
          { player }
        );
      } else if (type === 'pandora_drop') {
        const targetPlayer = action.targetPlayer;
        const players = this.getPlayers();
        if (!targetPlayer || targetPlayer === player || !players.includes(targetPlayer)) {
          return { ok: false, reason: 'invalid_target' };
        }
        const burnLimit = wasOverclocked ? 2 : 1;
        const burned = [];
        if (this.heldItems[targetPlayer] && burned.length < burnLimit) {
          burned.push({ slot: 'normal', type: this.heldItems[targetPlayer].type });
          this.heldItems[targetPlayer] = null;
        }
        if (this.overclockItems[targetPlayer] && burned.length < burnLimit) {
          burned.push({ slot: 'overclock', type: this.overclockItems[targetPlayer].type });
          this.overclockItems[targetPlayer] = null;
        }
        if (burned.length === 0) {
          return { ok: false, reason: 'invalid_target' };
        }
        const thirdPlayer = players.find((p) => p !== player && p !== targetPlayer) || player;
        const spawnCount = wasOverclocked ? 2 : 1;
        const spawnedBoxes = [];
        for (let k = 0; k < spawnCount; k++) {
          const box = this._spawnPandoraBoxNear(thirdPlayer);
          if (box) spawnedBoxes.push(box);
        }
        itemEvent = {
          type,
          player,
          triggerPos: spawnedBoxes[0] ? { r: spawnedBoxes[0].r, c: spawnedBoxes[0].c } : null,
          fizzled: false,
          freeAction: isFreeActionItem,
          detail: { targetPlayer, thirdPlayer, burned, spawnedBoxes },
          spawnedItem: spawnedBoxes[0] || null
        };
        this._addLog(
          'item',
          `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [판도라의 투하 📦] ${this.formatPlayerTag(targetPlayer)} 아이템 ${burned.length}개 소각 · ${this.formatPlayerTag(thirdPlayer)} 인근 전술~희귀 ? 상자 ${spawnedBoxes.length}개 투하`,
          { player }
        );
      } else if (type === 'underdog_strike') {
        const { r, c } = action;
        if (!Number.isInteger(r) || !Number.isInteger(c) || !this.isInSafeZone(r, c)) {
          return { ok: false, reason: 'invalid_target' };
        }
        const areaSize = wasOverclocked ? 4 : 3;
        const underdog = this.getUnderdogPlayer(player);
        const area = this.getAreaCells(r, c, areaSize);
        const rawUdCands = [];
        for (let i = 0; i < area.length; i++) {
          const pt = area[i];
          const v = this.board[pt.r][pt.c];
          if (
            (v === BLACK || v === WHITE || v === BLUE) &&
            v !== underdog &&
            !this.isStoneImmuneTo(pt.r, pt.c, 'underdog')
          ) {
            rawUdCands.push({ r: pt.r, c: pt.c, stone: v });
          }
        }
        if (rawUdCands.length === 0) return { ok: false, reason: 'invalid_target' };
        const udInt = this._interceptAttackTargets(player, rawUdCands, {
          mode: 'convert',
          effectType: 'underdog',
          isItemAttack: true
        });
        const changed = [];
        for (let i = 0; i < udInt.surviving.length; i++) {
          const pt = udInt.surviving[i];
          const v = pt.stone;
          this.board[pt.r][pt.c] = underdog;
          if (this.checkWinAt(pt.r, pt.c, underdog).won) {
            this.board[pt.r][pt.c] = v;
            continue;
          }
          const bm = this.getBombAt(pt.r, pt.c);
          if (bm) bm.owner = underdog;
          const fk = this.getFakeStoneAt(pt.r, pt.c);
          if (fk) fk.owner = underdog;
          changed.push({ r: pt.r, c: pt.c, from: v, to: underdog });
        }
        if (changed.length > 0) {
          this._triggerChainCurseForAffected(changed, 'convert', player);
        }
        itemEvent = {
          type,
          player,
          triggerPos: { r, c },
          fizzled: changed.length === 0,
          freeAction: isFreeActionItem,
          detail: { center: { r, c }, areaSize, underdog, cells: area, changed },
          spawnedItem: null
        };
        this._addLog(
          'item',
          `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [약자 지원 폭격 ⚖️] ${formatCoord(r, c)} ${areaSize}×${areaSize} 돌 ${changed.length}개 → ${this.formatPlayerTag(underdog)} 변환`,
          { player }
        );
      } else if (type === 'mirror_flip') {
        const center = action.center || this.pendingItem.selectedCenter;
        const axis = action.axis;
        if (!center || !Number.isInteger(center.r) || !Number.isInteger(center.c)) {
          return { ok: false, reason: 'invalid_target' };
        }
        const plan = this._computeMirrorFlipPlan(center.r, center.c, axis);
        if (!plan.ok || plan.pairs.length === 0) {
          return { ok: false, reason: 'invalid_target' };
        }
        const swapped = [];
        for (let i = 0; i < plan.pairs.length; i++) {
          const p = plan.pairs[i];
          const ta = this.turnPlaced[p.a.r][p.a.c];
          const tb = this.turnPlaced[p.b.r][p.b.c];
          this.board[p.a.r][p.a.c] = p.valB;
          this.board[p.b.r][p.b.c] = p.valA;
          this.turnPlaced[p.a.r][p.a.c] = tb;
          this.turnPlaced[p.b.r][p.b.c] = ta;
          this._swapStoneMetadata(p.a, p.b);
          if (p.valB !== EMPTY) this._clearDestinationFloor(p.a.r, p.a.c);
          if (p.valA !== EMPTY) this._clearDestinationFloor(p.b.r, p.b.c);
          swapped.push({ a: p.a, b: p.b, valA: p.valA, valB: p.valB });
        }
        const mirrorMovedCells = [];
        for (let i = 0; i < swapped.length; i++) {
          if (swapped[i].valB !== EMPTY) mirrorMovedCells.push(swapped[i].a);
          if (swapped[i].valA !== EMPTY) mirrorMovedCells.push(swapped[i].b);
        }
        if (mirrorMovedCells.length > 0) {
          this._triggerChainCurseForAffected(mirrorMovedCells, 'move', player);
        }
        const axisLabel = axis === 'horizontal' ? '좌우 ↔' : '상하 ↕';
        itemEvent = {
          type,
          player,
          triggerPos: center,
          fizzled: false,
          freeAction: isFreeActionItem,
          detail: { center, axis, swapped },
          spawnedItem: null
        };
        this._addLog(
          'item',
          `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [거울 반전 🪞] ${formatCoord(center.r, center.c)} 3×3 ${axisLabel} 대칭 반전${isFreeActionItem ? ' (차례 유지)' : ''}`,
          { player }
        );
      } else if (type === 'tricolor_cycle') {
        const direction = action.direction;
        if (direction !== 'cw' && direction !== 'ccw') {
          return { ok: false, reason: 'invalid_target' };
        }
        const mapColor = (col) => {
          if (direction === 'cw') {
            return col === BLACK ? WHITE : (col === WHITE ? BLUE : BLACK);
          }
          return col === BLACK ? BLUE : (col === BLUE ? WHITE : BLACK);
        };
        const list = [];
        for (let rr = this.safeZone.minRow; rr <= this.safeZone.maxRow; rr++) {
          for (let cc = this.safeZone.minCol; cc <= this.safeZone.maxCol; cc++) {
            const v = this.board[rr][cc];
            if ((v === BLACK || v === WHITE || v === BLUE) && !this.isStoneImmuneTo(rr, cc, 'tricolor')) {
              list.push({ r: rr, c: cc, oldColor: v, newColor: mapColor(v), reverted: false });
            }
          }
        }
        if (list.length === 0) return { ok: false, reason: 'invalid_target' };

        const triInt = this._interceptAttackTargets(
          player,
          list.map((it) => ({ r: it.r, c: it.c, stone: it.oldColor })),
          { mode: 'convert', effectType: 'tricolor', isItemAttack: true }
        );
        const triKeys = new Set(triInt.surviving.map((s) => s.r * this.boardSize + s.c));
        const activeList = list.filter((it) => triKeys.has(it.r * this.boardSize + it.c));

        for (let i = 0; i < activeList.length; i++) {
          this.board[activeList[i].r][activeList[i].c] = activeList[i].newColor;
        }
        // Revert any individual stones causing instant 5-in-a-row
        for (let pass = 0; pass < 4; pass++) {
          let anyReverted = false;
          for (let i = 0; i < activeList.length; i++) {
            if (activeList[i].reverted) continue;
            if (this.checkWinAt(activeList[i].r, activeList[i].c, activeList[i].newColor).won) {
              this.board[activeList[i].r][activeList[i].c] = activeList[i].oldColor;
              activeList[i].reverted = true;
              anyReverted = true;
            }
          }
          if (!anyReverted) break;
        }
        const changed = [];
        for (let i = 0; i < activeList.length; i++) {
          if (activeList[i].reverted) continue;
          const item = activeList[i];
          const bm = this.getBombAt(item.r, item.c);
          if (bm) bm.owner = item.newColor;
          const fk = this.getFakeStoneAt(item.r, item.c);
          if (fk) fk.owner = item.newColor;
          changed.push({ r: item.r, c: item.c, from: item.oldColor, to: item.newColor });
        }
        if (changed.length > 0) {
          this._triggerChainCurseForAffected(changed, 'convert', player);
        }
        const dirText = direction === 'cw' ? '시계 ↻ (흑→백→청)' : '반시계 ↺ (흑→청→백)';
        itemEvent = {
          type,
          player,
          triggerPos: null,
          fizzled: changed.length === 0,
          freeAction: true,
          detail: {
            direction,
            changed,
            changedCount: changed.length,
            keptCount: list.length - changed.length
          },
          spawnedItem: null
        };
        this._addLog(
          'item',
          `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [삼색 윤회 ☯️] ${dirText} 전체 ${changed.length}개 돌 순환 (차례 유지)`,
          { player }
        );
      } else if (type === 'slot_shift') {
        const chosenType = action && action.itemType ? action.itemType : null;
        const chosenMeta = chosenType ? ITEM_META[chosenType] : null;
        if (!chosenMeta || chosenMeta.tier !== 'mythic') {
          return { ok: false, reason: 'invalid_target' };
        }
        const origMythic = this.pendingItem.originalMythicType || null;
        const upgrades = Array.isArray(this.pendingItem.slotShiftUpgrades)
          ? this.pendingItem.slotShiftUpgrades.slice()
          : [];
        const pNote = this.pendingItem.slotShiftPrefixNote || '';
        this.heldItems[player] = {
          type: chosenType,
          acquiredTurn: this.moveCount,
          fallbackType: null
        };
        if (origMythic && chosenType !== origMythic) {
          upgrades.push({ slot: 'normal', fromType: origMythic, toType: chosenType, swappedMythic: true });
        }
        isFreeActionItem = Boolean(bonusFreeAction && this._hasAnyLegalMoveFor(player));
        const effMove = isFreeActionItem ? this.moveCount : this.moveCount + 1;
        this.moveCount = effMove;
        const moveRecord = { r: -1, c: -1, player, moveNumber: effMove, isItemAction: true, isFreeAction: isFreeActionItem };
        this.moveHistory.push(moveRecord);
        if (!isFreeActionItem) this.lastMove = moveRecord;
        this._recordUsedItem(player, 'slot_shift', Boolean(wasOverclocked || bonusFreeAction));
        const dirIcon = this.turnDirection === -1 ? '↺' : '↻';
        const upgradeNote = upgrades.length > 0
          ? ` · 승급/선택(${upgrades.map((u) => `${ITEM_META[u.fromType].name}→${ITEM_META[u.toType].name}`).join(', ')})`
          : '';
        this._addLog(
          'item',
          `⚡[강화] #${effMove} ${pNote}${this.formatPlayerTag(player)} [슬롯 대이동 🎰] 일반 슬롯 ${dirIcon} 한 칸 강제 회전${upgradeNote}${isFreeActionItem ? ' (차례 유지)' : ''}`,
          { player }
        );
        itemEvent = {
          type: 'slot_shift',
          player,
          triggerPos: null,
          fizzled: false,
          freeAction: isFreeActionItem,
          detail: {
            turnDirection: this.turnDirection,
            upgrades,
            chosenMythic: chosenType,
            originalMythic: origMythic,
            copiedFrom,
            stolenFrom,
            stolenFallback
          },
          spawnedItem: null
        };
      } else if (type === 'lightning_rod') {
        const { r, c } = action;
        if (!Number.isInteger(r) || !Number.isInteger(c) || !this.isInSafeZone(r, c)) {
          return { ok: false, reason: 'invalid_target' };
        }
        if (
          this.board[r][c] !== EMPTY ||
          this.isBarrier(r, c) ||
          this.isBurned(r, c) ||
          this.isForcedTarget(r, c) ||
          this.getBoardItemAt(r, c) ||
          this.isBlockedByOwnerZone(r, c, player)
        ) {
          return { ok: false, reason: 'invalid_target' };
        }
        const savedP = this.currentPlayer;
        this.currentPlayer = player;
        const forb = this.isForbiddenMove(r, c).forbidden;
        this.currentPlayer = savedP;
        if (forb) return { ok: false, reason: 'invalid_target' };

        this.board[r][c] = player;
        this.turnPlaced[r][c] = effectiveMoveNum;
        this._clearDestinationFloor(r, c);
        this.recordFogHiddenStone(r, c, player, { spawnGhost: true });
        if (!this.lightningRods) this.lightningRods = [];
        this.lightningRods.push({
          id: this.nextLightningRodId++,
          r,
          c,
          owner: player,
          overclocked: wasOverclocked,
          createdTurn: effectiveMoveNum
        });
        this._syncLightningRodCompat();
        mineExplosion = this._triggerMineAt(r, c, player);
        if (!mineExplosion) {
          const winRes = this.checkWinAt(r, c, player);
          if (winRes.won) {
            instantWinResult = {
              winner: player,
              winType: 'five',
              winningLine: winRes.line,
              winningLines: null,
              logText: `🏆 ${this.formatPlayerTag(player)} 피뢰침 돌 5목 완성 승리!`
            };
          } else {
            const dfRes = this.checkDoubleFourAt(r, c, player);
            if (dfRes.won) {
              instantWinResult = {
                winner: player,
                winType: 'double_four',
                winningLine: dfRes.stones,
                winningLines: dfRes.lines,
                logText: `🏆 ${this.formatPlayerTag(player)} 피뢰침 돌 쌍4 승리!`
              };
            }
          }
        }
        itemEvent = {
          type,
          player,
          triggerPos: { r, c },
          fizzled: false,
          detail: { r, c, overclocked: wasOverclocked },
          spawnedItem: null
        };
        this._addLog(
          'item',
          `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [피뢰침 돌 두기 ⚡] ${formatCoord(r, c)} 배치 (번개 면역 · 낙뢰 유도)`,
          { player }
        );
      } else if (type === 'call_thundercloud') {
        const { r, c } = action;
        if (!Number.isInteger(r) || !Number.isInteger(c) || !this.isInSafeZone(r, c)) {
          return { ok: false, reason: 'invalid_target' };
        }
        if (wasOverclocked) {
          const v = this.board[r][c];
          if (
            v === EMPTY ||
            v === player ||
            v === JOKER ||
            v === WALL ||
            this.isStoneImmuneTo(r, c, 'lightning') ||
            this.isStoneImmuneTo(r, c, 'destroy')
          ) {
            return { ok: false, reason: 'invalid_target' };
          }
          const chainRes = this._executeThunderChainStrike(r, c, player, 4);
          if (chainRes.destroyedList.length === 0) {
            return { ok: false, reason: 'invalid_target' };
          }
          itemEvent = {
            type,
            player,
            triggerPos: { r, c },
            fizzled: false,
            detail: {
              r,
              c,
              instantStrike: true,
              destroyedStone: chainRes.destroyedStone,
              destroyedList: chainRes.destroyedList,
              chainArcs: chainRes.chainArcs
            },
            spawnedItem: null
          };
          this._addLog(
            'item',
            `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [먹구름 부르기 🌩️] ${formatCoord(r, c)} 즉시 연쇄 낙뢰로 상대 돌 ${chainRes.destroyedList.length}개 감전 파괴 (차례 유지)`,
            { player }
          );
        } else {
          if (!this.thunderClouds) this.thunderClouds = [];
          if (this.thunderClouds.some((tc) => tc.r === r && tc.c === c && tc.owner === player)) {
            return { ok: false, reason: 'invalid_target' };
          }
          this.thunderClouds.push({
            id: this.nextThunderCloudId++,
            r,
            c,
            owner: player,
            createdTurn: effectiveMoveNum
          });
          itemEvent = {
            type,
            player,
            triggerPos: { r, c },
            fizzled: false,
            detail: { r, c, instantStrike: false },
            spawnedItem: null
          };
          this._addLog(
            'item',
            `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [먹구름 부르기 🌩️] ${formatCoord(r, c)}에 먹구름 소환 (다음 내 차례 시작 시 낙뢰)`,
            { player }
          );
        }
      } else if (type === 'gust_blow') {
        const center = action.center || this.pendingItem.selectedCenter;
        const dir = action.dir;
        if (!center || !Number.isInteger(center.r) || !Number.isInteger(center.c)) {
          return { ok: false, reason: 'invalid_target' };
        }
        const width = wasOverclocked ? 3 : 1;
        const plan = this._computeGustBlowPlan(center.r, center.c, dir, width, player);
        if (!plan.ok) {
          return { ok: false, reason: 'invalid_target' };
        }
        for (let i = 0; i < plan.moves.length; i++) {
          const mv = plan.moves[i];
          const sr = mv.from.r;
          const sc = mv.from.c;
          const tr = mv.to.r;
          const tc = mv.to.c;
          const stone = this.board[sr][sc];
          if (stone === EMPTY || this.board[tr][tc] !== EMPTY) continue;
          this._clearDestinationFloor(tr, tc);
          this.board[tr][tc] = stone;
          this.turnPlaced[tr][tc] = this.turnPlaced[sr][sc];
          this.board[sr][sc] = EMPTY;
          this.turnPlaced[sr][sc] = 0;
          this._moveStoneMetadata(sr, sc, tr, tc);
        }
        if (plan.moves.length > 0) {
          this._triggerChainCurseForAffected(plan.moves.map((m) => m.to), 'move', player);
        }

        // Check if opponent completed 5-in-a-row or double-four from push (exclude caster self 5-win already barred)
        const checkedPlayers = this.getPlayers();
        for (let piIdx = 0; piIdx < checkedPlayers.length && !instantWinResult; piIdx++) {
          const p = checkedPlayers[piIdx];
          if (p === player) continue;
          for (let mIdx = 0; mIdx < plan.moves.length; mIdx++) {
            const pt = plan.moves[mIdx].to;
            if (!this.isInSafeZone(pt.r, pt.c)) continue;
            if (!this._matchesPlayer(this.board[pt.r][pt.c], p)) continue;
            const fw = this.checkWinAt(pt.r, pt.c, p);
            if (fw.won) {
              instantWinResult = {
                winner: p,
                winType: 'five',
                winningLine: fw.line,
                winningLines: null,
                logText: `🏆 돌풍 이동으로 ${this.formatPlayerTag(p)} 5목 완성 승리!`
              };
              break;
            }
            const dfw = this.checkDoubleFourAt(pt.r, pt.c, p);
            if (dfw.won) {
              instantWinResult = {
                winner: p,
                winType: 'double_four',
                winningLine: dfw.stones,
                winningLines: dfw.lines,
                logText: `🏆 돌풍 이동으로 ${this.formatPlayerTag(p)} 쌍4 승리!`
              };
              break;
            }
          }
        }

        const dirLabel = { up: '위(↑)', down: '아래(↓)', left: '왼쪽(←)', right: '오른쪽(→)' }[dir] || dir;
        itemEvent = {
          type,
          player,
          triggerPos: { r: center.r, c: center.c },
          fizzled: false,
          detail: {
            center,
            dir,
            axis: plan.axis,
            width,
            indices: plan.indices,
            cells: plan.cells,
            moved: plan.moves
          },
          spawnedItem: null
        };
        this._addLog(
          'item',
          `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [돌풍 불어넣기 🌪️] ${width}줄 ${dirLabel} 돌 ${plan.moves.length}개 1칸 이동${wasOverclocked ? ' (차례 유지)' : ''}`,
          { player }
        );
      } else if (type === 'anchor_stone') {
        const { r, c } = action;
        if (!Number.isInteger(r) || !Number.isInteger(c) || !this.isInSafeZone(r, c)) {
          return { ok: false, reason: 'invalid_target' };
        }
        if (
          this.board[r][c] !== EMPTY ||
          this.isBarrier(r, c) ||
          this.isBurned(r, c) ||
          this.isForcedTarget(r, c) ||
          this.getBoardItemAt(r, c) ||
          this.isBlockedByOwnerZone(r, c, player)
        ) {
          return { ok: false, reason: 'invalid_target' };
        }
        const savedP = this.currentPlayer;
        this.currentPlayer = player;
        const forb = this.isForbiddenMove(r, c).forbidden;
        this.currentPlayer = savedP;
        if (forb) return { ok: false, reason: 'invalid_target' };

        const turnsLeft = wasOverclocked ? ANCHOR_STONE_OVERCLOCK_TURNS : ANCHOR_STONE_TURNS;
        this.board[r][c] = player;
        this.turnPlaced[r][c] = effectiveMoveNum;
        this._clearDestinationFloor(r, c);
        this.recordFogHiddenStone(r, c, player, { spawnGhost: true });
        if (!this.anchorStones) this.anchorStones = [];
        this.anchorStones.push({
          id: this.nextAnchorId++,
          r,
          c,
          owner: player,
          turnsLeft,
          protectAdjacent: wasOverclocked,
          overclocked: wasOverclocked,
          createdTurn: effectiveMoveNum
        });
        mineExplosion = this._triggerMineAt(r, c, player);
        if (!mineExplosion) {
          const winRes = this.checkWinAt(r, c, player);
          if (winRes.won) {
            instantWinResult = {
              winner: player,
              winType: 'five',
              winningLine: winRes.line,
              winningLines: null,
              logText: `🏆 ${this.formatPlayerTag(player)} 닻 돌 5목 완성 승리!`
            };
          } else {
            const dfRes = this.checkDoubleFourAt(r, c, player);
            if (dfRes.won) {
              instantWinResult = {
                winner: player,
                winType: 'double_four',
                winningLine: dfRes.stones,
                winningLines: dfRes.lines,
                logText: `🏆 ${this.formatPlayerTag(player)} 닻 돌 쌍4 승리!`
              };
            }
          }
        }
        itemEvent = {
          type,
          player,
          triggerPos: { r, c },
          fizzled: false,
          detail: { r, c, turnsLeft, protectAdjacent: wasOverclocked },
          spawnedItem: null
        };
        this._addLog(
          'item',
          `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [묵직한 닻 돌 ⚓] ${formatCoord(r, c)}에 ${turnsLeft}턴 이동 면역 돌 배치${wasOverclocked ? ' (인접 8칸 내 돌 보호)' : ''}`,
          { player }
        );
      } else if (type === 'smoke_bomb') {
        const { r, c } = action;
        if (!Number.isInteger(r) || !Number.isInteger(c) || !this.isInSafeZone(r, c)) {
          return { ok: false, reason: 'invalid_target' };
        }
        const areaSize = wasOverclocked ? 7 : 5;
        const areaCells = this.getAreaCells(r, c, areaSize);
        if (areaCells.length === 0) return { ok: false, reason: 'invalid_target' };

        let minRow = this.boardSize;
        let maxRow = -1;
        let minCol = this.boardSize;
        let maxCol = -1;
        for (let i = 0; i < areaCells.length; i++) {
          if (areaCells[i].r < minRow) minRow = areaCells[i].r;
          if (areaCells[i].r > maxRow) maxRow = areaCells[i].r;
          if (areaCells[i].c < minCol) minCol = areaCells[i].c;
          if (areaCells[i].c > maxCol) maxCol = areaCells[i].c;
        }
        const turnsLeft = wasOverclocked ? SMOKE_BOMB_OVERCLOCK_TURNS : SMOKE_BOMB_TURNS;
        if (!this.smokeZones) this.smokeZones = [];
        this.smokeZones.push({
          id: this.nextSmokeZoneId++,
          minRow,
          maxRow,
          minCol,
          maxCol,
          turnsLeft,
          createdTurn: nextMoveNum,
          owner: player,
          overclocked: wasOverclocked
        });
        const cloakedStones = this._cloakExistingStonesInArea(minRow, maxRow, minCol, maxCol);
        const cloakedExisting = cloakedStones.length;
        itemEvent = {
          type,
          player,
          triggerPos: { r, c },
          fizzled: false,
          detail: {
            center: { r, c },
            area: { minRow, maxRow, minCol, maxCol },
            areaSize,
            turnsLeft,
            cloakedExisting,
            cloakedStones
          },
          spawnedItem: null
        };
        this._addLog(
          'item',
          `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [연막탄 던지기 🌫️] ${formatCoord(minRow, minCol)}~${formatCoord(maxRow, maxCol)} (${areaSize}×${areaSize}) ${turnsLeft}턴 연막 생성${cloakedExisting > 0 ? ` (기존 돌 ${cloakedExisting}개 ? 위장)` : ''} (차례 유지)`,
          { player }
        );
      } else if (type === 'fog_peek') {
        const { r, c } = action;
        if (!Number.isInteger(r) || !Number.isInteger(c) || !this.isInSafeZone(r, c)) {
          return { ok: false, reason: 'invalid_target' };
        }
        if (this.isFogGhostAt(r, c)) {
          return { ok: false, reason: 'invalid_target' };
        }
        const hiddenList = (this.mapState && Array.isArray(this.mapState.fogHiddenStones))
          ? this.mapState.fogHiddenStones
          : [];
        const hiddenEntry = hiddenList.find((f) => f && f.r === r && f.c === c && f.owner !== player);
        if (!hiddenEntry) return { ok: false, reason: 'invalid_target' };
        const prevOwner = this.board[r][c];
        if (
          prevOwner === EMPTY ||
          prevOwner === player ||
          prevOwner === JOKER ||
          prevOwner === WALL ||
          this.isStoneImmuneTo(r, c, 'convert')
        ) {
          return { ok: false, reason: 'invalid_target' };
        }
        this.board[r][c] = player;
        const wins = this._wouldCauseInstantWin(r, c, player);
        if (wins) {
          this.board[r][c] = prevOwner;
          return { ok: false, reason: 'invalid_target' };
        }
        this.board[r][c] = prevOwner;
        const fpInt = this._interceptAttackTargets(player, [{ r, c, stone: prevOwner }], {
          mode: 'convert',
          effectType: 'convert',
          isItemAttack: true
        });
        const convertedOk = fpInt.surviving.length > 0;
        if (convertedOk) {
          this.board[r][c] = player;
          this.turnPlaced[r][c] = effectiveMoveNum;
          hiddenEntry.owner = player;
          hiddenEntry.placedTurn = effectiveMoveNum;
          const bm = this.getBombAt(r, c);
          if (bm) bm.owner = player;
          const fk = this.getFakeStoneAt(r, c);
          if (fk) fk.owner = player;
          this._triggerChainCurseForAffected([{ r, c }], 'convert', player);
        }
        this.fogPeekPlayer = player;
        itemEvent = {
          type,
          player,
          triggerPos: { r, c },
          fizzled: false,
          detail: { r, c, prevOwner, converted: convertedOk },
          spawnedItem: null
        };
        const selfPeekTxt = `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [안개 훔쳐보기 🔭] 투시한 ${formatCoord(r, c)} 상대 돌 몰래 교체 (차례 유지)`;
        const pubPeekTxt = `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [안개 훔쳐보기 🔭] 안개 속 상대 돌 1개를 몰래 교체! (차례 유지)`;
        this._addLog('item', pubPeekTxt, { player, fogSelfText: selfPeekTxt, fogCell: { r, c } });
      } else if (type === 'cool_lava') {
        const rawCells = Array.isArray(action.cells)
          ? action.cells
          : (Number.isInteger(action.r) && Number.isInteger(action.c) ? [{ r: action.r, c: action.c }] : []);
        const maxCells = wasOverclocked ? 2 : 1;
        if (rawCells.length === 0 || rawCells.length > maxCells) {
          return { ok: false, reason: 'invalid_target' };
        }
        const seen = new Set();
        const placed = [];
        let okAll = true;
        const savedP = this.currentPlayer;
        this.currentPlayer = player;
        try {
          for (let i = 0; i < rawCells.length; i++) {
            const pt = rawCells[i];
            if (!pt || !Number.isInteger(pt.r) || !Number.isInteger(pt.c) || !this.isInSafeZone(pt.r, pt.c)) {
              okAll = false; break;
            }
            const k = pt.r * this.boardSize + pt.c;
            if (seen.has(k) || !this.isLavaTile(pt.r, pt.c)) {
              okAll = false; break;
            }
            if (this.board[pt.r][pt.c] !== EMPTY || this.isBarrier(pt.r, pt.c) || this.isBlockedByOwnerZone(pt.r, pt.c, player)) {
              okAll = false; break;
            }
            if (this.isForbiddenMove(pt.r, pt.c).forbidden) {
              okAll = false; break;
            }
            this.board[pt.r][pt.c] = player;
            if (this._wouldCauseInstantWin(pt.r, pt.c, player)) {
              this.board[pt.r][pt.c] = EMPTY;
              okAll = false; break;
            }
            seen.add(k);
            placed.push({ r: pt.r, c: pt.c });
          }
        } finally {
          this.currentPlayer = savedP;
        }
        if (!okAll || placed.length === 0) {
          for (let i = 0; i < placed.length; i++) {
            this.board[placed[i].r][placed[i].c] = EMPTY;
          }
          return { ok: false, reason: 'invalid_target' };
        }
        const coolKeys = new Set(placed.map((p) => p.r * this.boardSize + p.c));
        if (this.mapState && Array.isArray(this.mapState.lavaTiles)) {
          this.mapState.lavaTiles = this.mapState.lavaTiles.filter((lt) => !coolKeys.has(lt.r * this.boardSize + lt.c));
        }
        for (let i = 0; i < placed.length; i++) {
          const pt = placed[i];
          this.turnPlaced[pt.r][pt.c] = effectiveMoveNum;
          this._clearDestinationFloor(pt.r, pt.c);
          this.recordFogHiddenStone(pt.r, pt.c, player, { spawnGhost: true });
        }
        itemEvent = {
          type,
          player,
          triggerPos: placed[0],
          fizzled: false,
          detail: { cells: placed, r: placed[0].r, c: placed[0].c },
          spawnedItem: null
        };
        this._addLog(
          'item',
          `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [용암 식히기 🪨] ${placed.map((p) => formatCoord(p.r, p.c)).join(', ')} 용암을 식혀 내 돌 ${placed.length}개 배치`,
          { player }
        );
      } else if (type === 'open_fissure') {
        const { r, c } = action;
        if (!Number.isInteger(r) || !Number.isInteger(c) || !this.isInSafeZone(r, c)) {
          return { ok: false, reason: 'invalid_target' };
        }
        const totalOpen = this._countCasterLegalEmptyCells(player);
        if (totalOpen < 1) return { ok: false, reason: 'no_remaining_cell' };
        const lavaTurns = wasOverclocked ? OPEN_FISSURE_OVERCLOCK_TURNS : OPEN_FISSURE_TURNS;
        if (!this.mapState) {
          this.mapState = { forecast: null, sootMarks: [], fogZone: null, fogHiddenStones: [], lavaTiles: [], turnsUntilNextForecast: null, turnsUntilNextTrigger: null };
        }
        if (!Array.isArray(this.mapState.lavaTiles)) this.mapState.lavaTiles = [];

        const area = this.getAreaCells(r, c, 3);
        const emptyTargets = [];
        const meltCandidates = [];
        let casterBlockedCount = 0;
        for (let i = 0; i < area.length; i++) {
          const { r: rr, c: cc } = area[i];
          const v = this.board[rr][cc];
          if (v === EMPTY && !this.isBarrier(rr, cc) && !this.isBurned(rr, cc) && !this.getSanctuaryAt(rr, cc)) {
            emptyTargets.push({ r: rr, c: cc });
            if (!this.isBlockedByOwnerZone(rr, cc, player) && !this.isForcedTarget(rr, cc)) {
              casterBlockedCount++;
            }
          } else if (
            wasOverclocked &&
            (v === BLACK || v === WHITE || v === BLUE) &&
            v !== player &&
            !this.isStoneImmuneTo(rr, cc, 'destroy') &&
            !this.isStoneHiddenByFogFor(rr, cc, player)
          ) {
            meltCandidates.push({ r: rr, c: cc, stone: v });
          }
        }
        if ((emptyTargets.length === 0 && meltCandidates.length === 0) || totalOpen - casterBlockedCount < 1) {
          return { ok: false, reason: 'invalid_target' };
        }

        const spawned = [];
        for (let i = 0; i < emptyTargets.length; i++) {
          const pt = emptyTargets[i];
          this.boardItems = this.boardItems.filter((it) => !(it.r === pt.r && it.c === pt.c));
          if (this.forcedTargets && this.forcedTargets.length > 0) {
            this.forcedTargets = this.forcedTargets.filter((ft) => !(ft.r === pt.r && ft.c === pt.c));
            this._syncLegacyForcedTarget();
          }
          const existing = this.mapState.lavaTiles.find((lt) => lt.r === pt.r && lt.c === pt.c);
          if (existing) {
            existing.turnsLeft = Math.max(existing.turnsLeft || 0, lavaTurns);
            existing.createdTurn = nextMoveNum;
          } else {
            this.mapState.lavaTiles.push({
              r: pt.r,
              c: pt.c,
              turnsLeft: lavaTurns,
              createdTurn: nextMoveNum
            });
          }
          spawned.push({ r: pt.r, c: pt.c });
        }

        let meltedStone = null;
        if (wasOverclocked && meltCandidates.length > 0) {
          const pick = meltCandidates[Math.floor(Math.random() * meltCandidates.length)];
          const meltInt = this._interceptAttackTargets(player, [pick], {
            mode: 'destroy',
            effectType: 'destroy',
            isItemAttack: true
          });
          if (meltInt.surviving.length > 0) {
            this._recordDestroyedStone(pick.r, pick.c, pick.stone, player, true);
            this.board[pick.r][pick.c] = EMPTY;
            this.turnPlaced[pick.r][pick.c] = 0;
            this._clearCellStoneMetadata(pick.r, pick.c);
            this.mapState.lavaTiles.push({
              r: pick.r,
              c: pick.c,
              turnsLeft: lavaTurns,
              createdTurn: nextMoveNum
            });
            meltedStone = pick;
            spawned.push({ r: pick.r, c: pick.c });
            this._triggerChainCurseForAffected([pick], 'destroy', player);
          }
        }

        itemEvent = {
          type,
          player,
          triggerPos: { r, c },
          fizzled: spawned.length === 0,
          detail: { center: { r, c }, areaSize: 3, cells: spawned, meltedStone, turnsLeft: lavaTurns },
          spawnedItem: null
        };
        this._addLog(
          'item',
          `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [용암 틈새 열기 🌋] ${formatCoord(r, c)} 중심 3×3 구역에 ${lavaTurns}턴 용암 ${spawned.length}칸 생성${meltedStone ? ` (상대 돌 ${formatCoord(meltedStone.r, meltedStone.c)} 용해)` : ''} (차례 유지)`,
          { player }
        );
      } else if (type === 'treasure_magnet') {
        const rawCells = Array.isArray(action.cells)
          ? action.cells
          : (Number.isInteger(action.r) && Number.isInteger(action.c) ? [{ r: action.r, c: action.c }] : []);
        const maxBoxes = wasOverclocked ? 2 : 1;
        if (rawCells.length === 0 || rawCells.length > maxBoxes) {
          return { ok: false, reason: 'invalid_target' };
        }
        const seen = new Set();
        const pickedBoxes = [];
        for (let i = 0; i < rawCells.length; i++) {
          const pt = rawCells[i];
          if (!pt || !Number.isInteger(pt.r) || !Number.isInteger(pt.c) || !this.isInSafeZone(pt.r, pt.c)) {
            return { ok: false, reason: 'invalid_target' };
          }
          const k = pt.r * this.boardSize + pt.c;
          if (seen.has(k)) return { ok: false, reason: 'invalid_target' };
          const box = this.getBoardItemAt(pt.r, pt.c);
          if (!box) return { ok: false, reason: 'invalid_target' };
          seen.add(k);
          pickedBoxes.push(box);
        }
        const pickedIds = new Set(pickedBoxes.map((b) => b.id));
        this.boardItems = this.boardItems.filter((it) => !pickedIds.has(it.id));
        pendingMagnetPickedItems = pickedBoxes;
        itemEvent = {
          type,
          player,
          triggerPos: { r: pickedBoxes[0].r, c: pickedBoxes[0].c },
          fizzled: false,
          detail: {
            cells: pickedBoxes.map((b) => ({ r: b.r, c: b.c })),
            count: pickedBoxes.length,
            acquiredItems: []
          },
          spawnedItem: null
        };
      } else if (type === 'time_lock') {
        const rawCells = Array.isArray(action.cells)
          ? action.cells
          : (Array.isArray(this.pendingItem.selectedTimeLockCells) && this.pendingItem.selectedTimeLockCells.length > 0
              ? this.pendingItem.selectedTimeLockCells
              : (Number.isInteger(action.r) && Number.isInteger(action.c) ? [{ r: action.r, c: action.c }] : []));
        const maxCells = wasOverclocked ? 3 : 2;
        if (rawCells.length === 0 || rawCells.length > maxCells) {
          return { ok: false, reason: 'invalid_target' };
        }
        const seen = new Set();
        const cells = [];
        for (let i = 0; i < rawCells.length; i++) {
          const pt = rawCells[i];
          if (!pt || !Number.isInteger(pt.r) || !Number.isInteger(pt.c) || !this.isInSafeZone(pt.r, pt.c)) {
            return { ok: false, reason: 'invalid_target' };
          }
          const k = pt.r * this.boardSize + pt.c;
          if (seen.has(k)) return { ok: false, reason: 'invalid_target' };
          if (this.board[pt.r][pt.c] !== player || this.isFakeStone(pt.r, pt.c)) {
            return { ok: false, reason: 'invalid_target' };
          }
          seen.add(k);
          cells.push({ r: pt.r, c: pt.c });
        }
        if (!this.timeLocks) this.timeLocks = [];
        for (let i = 0; i < cells.length; i++) {
          const pt = cells[i];
          const existing = this.getTimeLockAt(pt.r, pt.c);
          if (existing) {
            existing.permanentOldestExempt = true;
            existing.timeLockTurns = TIME_LOCK_TURNS;
            existing.createdTurn = nextMoveNum;
            if (wasOverclocked) {
              existing.destroyShieldCount = Math.max(1, existing.destroyShieldCount || 0);
              existing.overclocked = true;
            }
          } else {
            this.timeLocks.push({
              id: this.nextTimeLockId++,
              r: pt.r,
              c: pt.c,
              owner: player,
              permanentOldestExempt: true,
              timeLockTurns: TIME_LOCK_TURNS,
              destroyShieldCount: wasOverclocked ? 1 : 0,
              createdTurn: nextMoveNum,
              overclocked: wasOverclocked
            });
          }
        }
        itemEvent = {
          type,
          player,
          triggerPos: cells[0],
          fizzled: false,
          freeAction: true,
          detail: {
            cells,
            timeLockTurns: TIME_LOCK_TURNS,
            destroyShield: wasOverclocked
          },
          spawnedItem: null
        };
        this._addLog(
          'item',
          `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [시간 고정 🕰️] ${cells.map((p) => formatCoord(p.r, p.c)).join(', ')} 영구 삭제 제외 · ${TIME_LOCK_TURNS}턴 이동/변환 면역${wasOverclocked ? ' + 파괴 1회 방어막' : ''} (차례 유지)`,
          { player }
        );
      } else if (type === 'guardian_decoy') {
        const { r, c } = action;
        if (!Number.isInteger(r) || !Number.isInteger(c) || !this.isInSafeZone(r, c)) {
          return { ok: false, reason: 'invalid_target' };
        }
        if (
          this.board[r][c] !== EMPTY ||
          this.isBarrier(r, c) ||
          this.isBurned(r, c) ||
          this.isLavaTile(r, c) ||
          this.isForcedTarget(r, c) ||
          this.getBoardItemAt(r, c) ||
          this.isBlockedByOwnerZone(r, c, player)
        ) {
          return { ok: false, reason: 'invalid_target' };
        }
        const savedP = this.currentPlayer;
        this.currentPlayer = player;
        const forb = this.isForbiddenMove(r, c).forbidden;
        this.currentPlayer = savedP;
        if (forb) return { ok: false, reason: 'invalid_target' };

        const turnsLeft = wasOverclocked ? GUARDIAN_OVERCLOCK_TURNS : GUARDIAN_TURNS;
        const area = this._computeGuardianArea(r, c);
        this.board[r][c] = player;
        this.turnPlaced[r][c] = effectiveMoveNum;
        this._clearDestinationFloor(r, c);
        this.recordFogHiddenStone(r, c, player, { spawnGhost: true });
        mineExplosion = this._triggerMineAt(r, c, player);
        if (!mineExplosion && this.board[r][c] === player) {
          if (!this.guardianZones) this.guardianZones = [];
          this.guardianZones.push({
            id: this.nextGuardianId++,
            r,
            c,
            owner: player,
            minRow: area.minRow,
            maxRow: area.maxRow,
            minCol: area.minCol,
            maxCol: area.maxCol,
            turnsLeft,
            createdTurn: isFreeActionItem ? nextMoveNum : effectiveMoveNum,
            overclocked: wasOverclocked
          });
          const winRes = this.checkWinAt(r, c, player);
          if (winRes.won) {
            instantWinResult = {
              winner: player,
              winType: 'five',
              winningLine: winRes.line,
              winningLines: null,
              logText: `🏆 ${this.formatPlayerTag(player)} 수호 대리석 5목 완성 승리!`
            };
          } else {
            const dfRes = this.checkDoubleFourAt(r, c, player);
            if (dfRes.won) {
              instantWinResult = {
                winner: player,
                winType: 'double_four',
                winningLine: dfRes.stones,
                winningLines: dfRes.lines,
                logText: `🏆 ${this.formatPlayerTag(player)} 수호 대리석 쌍4 승리!`
              };
            }
          }
        }
        itemEvent = {
          type,
          player,
          triggerPos: { r, c },
          fizzled: false,
          detail: { r, c, area, turnsLeft },
          spawnedItem: null
        };
        this._addLog(
          'item',
          `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [수호 대리석 🫧] ${formatCoord(r, c)} 배치 (${formatCoord(area.minRow, area.minCol)}~${formatCoord(area.maxRow, area.maxCol)} 4×4 ${turnsLeft}턴 보호)`,
          { player }
        );
      } else if (type === 'thorn_stone') {
        const { r, c } = action;
        if (!Number.isInteger(r) || !Number.isInteger(c) || !this.isInSafeZone(r, c)) {
          return { ok: false, reason: 'invalid_target' };
        }
        if (
          this.board[r][c] !== EMPTY ||
          this.isBarrier(r, c) ||
          this.isBurned(r, c) ||
          this.isLavaTile(r, c) ||
          this.isForcedTarget(r, c) ||
          this.getBoardItemAt(r, c) ||
          this.isBlockedByOwnerZone(r, c, player)
        ) {
          return { ok: false, reason: 'invalid_target' };
        }
        const savedP = this.currentPlayer;
        this.currentPlayer = player;
        const forb = this.isForbiddenMove(r, c).forbidden;
        this.currentPlayer = savedP;
        if (forb) return { ok: false, reason: 'invalid_target' };

        const turnsLeft = wasOverclocked ? THORN_OVERCLOCK_TURNS : THORN_TURNS;
        const counterDestroyCount = wasOverclocked ? 2 : 1;
        this.board[r][c] = player;
        this.turnPlaced[r][c] = effectiveMoveNum;
        this._clearDestinationFloor(r, c);
        this.recordFogHiddenStone(r, c, player, { spawnGhost: true });
        mineExplosion = this._triggerMineAt(r, c, player);
        if (!mineExplosion && this.board[r][c] === player) {
          if (!this.thornStones) this.thornStones = [];
          this.thornStones.push({
            id: this.nextThornId++,
            r,
            c,
            owner: player,
            turnsLeft,
            counterCharges: 1,
            counterDestroyCount,
            createdTurn: isFreeActionItem ? nextMoveNum : effectiveMoveNum,
            overclocked: wasOverclocked
          });
          const winRes = this.checkWinAt(r, c, player);
          if (winRes.won) {
            instantWinResult = {
              winner: player,
              winType: 'five',
              winningLine: winRes.line,
              winningLines: null,
              logText: `🏆 ${this.formatPlayerTag(player)} 가시 방패 돌 5목 완성 승리!`
            };
          } else {
            const dfRes = this.checkDoubleFourAt(r, c, player);
            if (dfRes.won) {
              instantWinResult = {
                winner: player,
                winType: 'double_four',
                winningLine: dfRes.stones,
                winningLines: dfRes.lines,
                logText: `🏆 ${this.formatPlayerTag(player)} 가시 방패 돌 쌍4 승리!`
              };
            }
          }
        }
        itemEvent = {
          type,
          player,
          triggerPos: { r, c },
          fizzled: false,
          detail: { r, c, turnsLeft, counterDestroyCount },
          spawnedItem: null
        };
        this._addLog(
          'item',
          `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [가시 방패 돌 🛡️] ${formatCoord(r, c)} 배치 (${turnsLeft}턴 · 피격 시 반격 파괴 ${counterDestroyCount}개)`,
          { player }
        );
      } else if (type === 'afterimage_revive') {
        const { r, c } = action;
        if (!Number.isInteger(r) || !Number.isInteger(c) || !this.isInSafeZone(r, c)) {
          return { ok: false, reason: 'invalid_target' };
        }
        const validRevives = this.getValidItemTargets('afterimage_revive', player, null, { overclocked: wasOverclocked });
        if (!validRevives.some((t) => t.r === r && t.c === c)) {
          return { ok: false, reason: 'invalid_target' };
        }
        this.board[r][c] = player;
        this.turnPlaced[r][c] = effectiveMoveNum;
        this._clearDestinationFloor(r, c);
        this.recordFogHiddenStone(r, c, player, { spawnGhost: true });
        this.destroyedStoneHistory = (this.destroyedStoneHistory || []).filter(
          (h) => !(h && h.r === r && h.c === c && h.owner === player)
        );
        if (!this.stoneImmunities) this.stoneImmunities = [];
        this.stoneImmunities.push({
          r,
          c,
          owner: player,
          kind: 'afterimage_shield',
          effects: ['destroy', 'bomb', 'laser', 'lightning'],
          turnsLeft: AFTERIMAGE_IMMUNITY_TURNS,
          createdTurn: isFreeActionItem ? nextMoveNum : effectiveMoveNum,
          overclocked: wasOverclocked
        });
        itemEvent = {
          type,
          player,
          triggerPos: { r, c },
          fizzled: false,
          freeAction: isFreeActionItem,
          detail: { r, c, immunityTurns: AFTERIMAGE_IMMUNITY_TURNS },
          spawnedItem: null
        };
        this._addLog(
          'item',
          `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [잔상 복원 ✨] ${formatCoord(r, c)} 과거 돌 복원 (${AFTERIMAGE_IMMUNITY_TURNS}턴 파괴 면역)${isFreeActionItem ? ' (차례 유지)' : ''}`,
          { player }
        );
      } else if (type === 'shield_breaker') {
        const { r, c } = action;
        if (
          !Number.isInteger(r) ||
          !Number.isInteger(c) ||
          !this.isInSafeZone(r, c) ||
          (!wasOverclocked && this.isStoneHiddenByFogFor(r, c, player))
        ) {
          return { ok: false, reason: 'invalid_target' };
        }
        const areaSize = wasOverclocked ? 3 : 1;
        const targetCells = wasOverclocked ? this.getAreaCells(r, c, 3) : [{ r, c }];
        const brokenCells = [];
        for (let i = 0; i < targetCells.length; i++) {
          const pt = targetCells[i];
          const kinds = this._breakDefenseAt(pt.r, pt.c);
          if (kinds.length > 0) {
            brokenCells.push({ r: pt.r, c: pt.c, kinds });
          }
        }
        if (brokenCells.length === 0) {
          return { ok: false, reason: 'invalid_target' };
        }
        itemEvent = {
          type,
          player,
          triggerPos: { r, c },
          fizzled: false,
          freeAction: true,
          detail: { center: { r, c }, areaSize, brokenCells, brokenCount: brokenCells.length },
          spawnedItem: null
        };
        this._addLog(
          'item',
          `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [파쇄 망치 🔨] ${formatCoord(r, c)}${wasOverclocked ? ' 3×3' : ''} 방어·보호 ${brokenCells.length}칸 파쇄/해제 (차례 유지)`,
          { player }
        );
      } else if (type === 'chain_curse') {
        const rawCells = Array.isArray(action.cells)
          ? action.cells
          : (Array.isArray(this.pendingItem.selectedChainCells) ? this.pendingItem.selectedChainCells : []);
        const maxCells = wasOverclocked ? 3 : 2;
        if (rawCells.length < 2 || rawCells.length > maxCells) {
          return { ok: false, reason: 'invalid_target' };
        }
        const seen = new Set();
        const cells = [];
        for (let i = 0; i < rawCells.length; i++) {
          const pt = rawCells[i];
          if (!pt || !Number.isInteger(pt.r) || !Number.isInteger(pt.c) || !this.isInSafeZone(pt.r, pt.c)) {
            return { ok: false, reason: 'invalid_target' };
          }
          const k = pt.r * this.boardSize + pt.c;
          if (seen.has(k)) return { ok: false, reason: 'invalid_target' };
          const v = this.board[pt.r][pt.c];
          if (
            (v !== BLACK && v !== WHITE && v !== BLUE) ||
            v === player ||
            this.isStoneImmuneTo(pt.r, pt.c, 'destroy') ||
            this.isStoneHiddenByFogFor(pt.r, pt.c, player)
          ) {
            return { ok: false, reason: 'invalid_target' };
          }
          seen.add(k);
          cells.push({ r: pt.r, c: pt.c });
        }
        if (this._hasDuplicateChainGroup(cells)) {
          return { ok: false, reason: 'invalid_target' };
        }
        const hitFakeCells = cells.filter((pt) => this.isFakeStone(pt.r, pt.c));
        if (hitFakeCells.length > 0) {
          for (let i = 0; i < hitFakeCells.length; i++) {
            const fp = hitFakeCells[i];
            this.board[fp.r][fp.c] = EMPTY;
            this.turnPlaced[fp.r][fp.c] = 0;
            this._clearCellStoneMetadata(fp.r, fp.c);
          }
          itemEvent = {
            type,
            player,
            triggerPos: hitFakeCells[0],
            fizzled: true,
            freeAction: true,
            detail: {
              cells,
              turnsLeft: CHAIN_CURSE_TURNS,
              sealOnBreak: wasOverclocked,
              fakeHit: true,
              revealedFakes: hitFakeCells
            },
            spawnedItem: null
          };
          this._addLog(
            'item',
            `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [사슬 저주 ⛓️] 가짜 돌(${hitFakeCells.map((p) => formatCoord(p.r, p.c)).join(', ')})을 묶어 정체 발각·소멸! 사슬이 즉시 끊어졌습니다 (차례 유지)`,
            { player }
          );
        } else {
          if (!this.chainedGroups) this.chainedGroups = [];
          this.chainedGroups.push({
            id: this.nextChainGroupId++,
            owner: player,
            cells,
            turnsLeft: CHAIN_CURSE_TURNS,
            sealOnBreak: wasOverclocked,
            createdTurn: nextMoveNum,
            overclocked: wasOverclocked
          });
          itemEvent = {
            type,
            player,
            triggerPos: cells[0],
            fizzled: false,
            freeAction: true,
            detail: { cells, turnsLeft: CHAIN_CURSE_TURNS, sealOnBreak: wasOverclocked },
            spawnedItem: null
          };
          this._addLog(
            'item',
            `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [사슬 저주 ⛓️] ${cells.map((p) => formatCoord(p.r, p.c)).join('—')} 상대 돌 ${cells.length}개 ${CHAIN_CURSE_TURNS}턴 사슬 연결${wasOverclocked ? ' (+파괴 칸 3턴 봉인)' : ''} (차례 유지)`,
            { player }
          );
        }
      } else if (type === 'spreading_ember') {
        const { r, c } = action;
        if (!Number.isInteger(r) || !Number.isInteger(c) || !this.isInSafeZone(r, c)) {
          return { ok: false, reason: 'invalid_target' };
        }
        if (
          this.board[r][c] !== EMPTY ||
          this.isFogGhostAt(r, c) ||
          this.isBarrier(r, c) ||
          this.isBurned(r, c) ||
          this.isForcedTarget(r, c) ||
          this.getSanctuaryAt(r, c) ||
          this.getBoardItemAt(r, c) ||
          this.isBlockedByOwnerZone(r, c, player) ||
          this._countCasterLegalEmptyCells(player, [{ r, c }]) < 1
        ) {
          return { ok: false, reason: 'invalid_target' };
        }
        const turnsLeft = wasOverclocked ? EMBER_OVERCLOCK_TURNS : EMBER_TURNS;
        if (this.mimicBoxes && this.mimicBoxes.length > 0) {
          this.mimicBoxes = this.mimicBoxes.filter((mb) => !(mb.r === r && mb.c === c));
        }
        if (!this.embers) this.embers = [];
        this.embers.push({
          id: this.nextEmberId++,
          r,
          c,
          owner: player,
          turnsLeft,
          overclocked: wasOverclocked,
          createdTurn: this.moveCount
        });
        itemEvent = {
          type,
          player,
          triggerPos: { r, c },
          fizzled: false,
          freeAction: isFreeActionItem,
          detail: { r, c, turnsLeft, overclocked: wasOverclocked },
          spawnedItem: null
        };
        this._addLog(
          'item',
          `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [번지는 불씨 🔥] ${formatCoord(r, c)}에 ${turnsLeft}턴 불씨 설치 · 착수 차단 및 매 턴 인접 8방향 소각 (차례 유지)`,
          { player }
        );
      } else if (type === 'ice_slide') {
        const from = action.from || this.pendingItem.selectedSlideStone;
        const dir = action.dir;
        if (!from || !Number.isInteger(from.r) || !Number.isInteger(from.c) || !dir) {
          return { ok: false, reason: 'invalid_target' };
        }
        const plan = this._computeIceSlidePlan(from.r, from.c, dir, player, wasOverclocked);
        if (!plan.ok) {
          return { ok: false, reason: 'invalid_target' };
        }
        this._clearDestinationFloor(plan.to.r, plan.to.c);
        this.board[plan.to.r][plan.to.c] = plan.stone;
        this.turnPlaced[plan.to.r][plan.to.c] = this.turnPlaced[plan.from.r][plan.from.c];
        this.board[plan.from.r][plan.from.c] = EMPTY;
        this.turnPlaced[plan.from.r][plan.from.c] = 0;
        this._moveStoneMetadata(plan.from.r, plan.from.c, plan.to.r, plan.to.c);
        this._triggerChainCurseForAffected([plan.to], 'move', player);

        const dirLabel = { up: '위(↑)', down: '아래(↓)', left: '왼쪽(←)', right: '오른쪽(→)' }[dir] || dir;
        itemEvent = {
          type,
          player,
          triggerPos: { r: plan.to.r, c: plan.to.c },
          fizzled: false,
          freeAction: true,
          detail: {
            from: plan.from,
            to: plan.to,
            stone: plan.stone,
            dir: plan.dir,
            path: plan.path,
            exitedSafeZone: plan.exitedSafeZone,
            overclocked: wasOverclocked
          },
          spawnedItem: null
        };
        this._addLog(
          'item',
          `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [빙판 활주 🛷] ${formatCoord(plan.from.r, plan.from.c)} → ${formatCoord(plan.to.r, plan.to.c)} (${dirLabel} ${plan.path.length - 1}칸 활주${plan.exitedSafeZone ? ' · 구역 이탈' : ''}) (차례 유지)`,
          { player }
        );
      } else if (type === 'mimic_box') {
        const fakeCell = wasOverclocked && action.fakeCell && Number.isInteger(action.fakeCell.r) && Number.isInteger(action.fakeCell.c)
          ? { r: action.fakeCell.r, c: action.fakeCell.c }
          : null;
        if (action.latentAmbush && wasOverclocked) {
          if (fakeCell) {
            if (
              !this.isInSafeZone(fakeCell.r, fakeCell.c) ||
              this.board[fakeCell.r][fakeCell.c] !== EMPTY ||
              this.isFogGhostAt(fakeCell.r, fakeCell.c) ||
              this.isBarrier(fakeCell.r, fakeCell.c) ||
              this.isBurned(fakeCell.r, fakeCell.c) ||
              this.isForcedTarget(fakeCell.r, fakeCell.c) ||
              this.getBoardItemAt(fakeCell.r, fakeCell.c) ||
              this.getMimicBoxAt(fakeCell.r, fakeCell.c) ||
              this.isBlockedByOwnerZone(fakeCell.r, fakeCell.c, player) ||
              this._countCasterLegalEmptyCells(player) < 2
            ) {
              return { ok: false, reason: 'invalid_target' };
            }
          }
          const groupId = this.nextMimicGroupId++;
          let linkedFakeId = null;
          if (fakeCell) {
            linkedFakeId = this.nextFakeStoneId++;
            this.board[fakeCell.r][fakeCell.c] = player;
            this.turnPlaced[fakeCell.r][fakeCell.c] = effectiveMoveNum;
            this._clearDestinationFloor(fakeCell.r, fakeCell.c);
            this.recordFogHiddenStone(fakeCell.r, fakeCell.c, player, { spawnGhost: true });
            this.fakeStones.push({
              id: linkedFakeId,
              r: fakeCell.r,
              c: fakeCell.c,
              owner: player,
              turnsLeft: MIMIC_BOX_TURNS + this.getItemSpawnInterval(),
              createdTurn: nextMoveNum,
              linkedMimicGroupId: groupId
            });
          }
          if (!this.pendingMimicSpawns) this.pendingMimicSpawns = [];
          this.pendingMimicSpawns.push({
            id: this.nextPendingMimicId++,
            owner: player,
            groupId,
            linkedFakeId,
            realCount: 2,
            mimicCount: 2,
            createdTurn: effectiveMoveNum
          });
          itemEvent = {
            type,
            player,
            triggerPos: null,
            fizzled: false,
            freeAction: true,
            secretCast: true,
            detail: {
              mode: 'latent_ambush',
              count: 2,
              hasLinkedFake: Boolean(fakeCell),
              turnsLeft: MIMIC_BOX_TURNS,
              cells: [],
              fakeCell
            },
            spawnedItem: null
          };
          this._addLog(
            'item',
            `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [미믹 상자 👾] 판 위 ? 상자 없음 → 다음 정기 스폰 턴 진짜 2개 + 미믹 2개 동시 투하 예약${fakeCell ? ' + 연동 가짜 돌 1개' : ''} (차례 유지)`,
            { player, secretOwnerOnly: true }
          );
        } else {
          const rawCells = Array.isArray(action.cells)
            ? action.cells
            : (Number.isInteger(action.r) && Number.isInteger(action.c) ? [{ r: action.r, c: action.c }] : []);
          const maxBoxes = wasOverclocked ? 2 : 1;
          if (rawCells.length === 0 || rawCells.length > maxBoxes) {
            return { ok: false, reason: 'invalid_target' };
          }
          const seen = new Set();
          const cells = [];
          for (let i = 0; i < rawCells.length; i++) {
            const pt = rawCells[i];
            if (!pt || !Number.isInteger(pt.r) || !Number.isInteger(pt.c) || !this.isInSafeZone(pt.r, pt.c)) {
              return { ok: false, reason: 'invalid_target' };
            }
            const k = pt.r * this.boardSize + pt.c;
            if (seen.has(k)) return { ok: false, reason: 'invalid_target' };
            if (
              !this.getBoardItemAt(pt.r, pt.c) ||
              this.getMimicBoxAt(pt.r, pt.c) ||
              this.getSanctuaryAt(pt.r, pt.c)
            ) {
              return { ok: false, reason: 'invalid_target' };
            }
            seen.add(k);
            cells.push({ r: pt.r, c: pt.c });
          }
          if (fakeCell) {
            const fkKey = fakeCell.r * this.boardSize + fakeCell.c;
            if (
              !this.isInSafeZone(fakeCell.r, fakeCell.c) ||
              seen.has(fkKey) ||
              this.board[fakeCell.r][fakeCell.c] !== EMPTY ||
              this.isFogGhostAt(fakeCell.r, fakeCell.c) ||
              this.isBarrier(fakeCell.r, fakeCell.c) ||
              this.isBurned(fakeCell.r, fakeCell.c) ||
              this.isForcedTarget(fakeCell.r, fakeCell.c) ||
              this.getBoardItemAt(fakeCell.r, fakeCell.c) ||
              this.getMimicBoxAt(fakeCell.r, fakeCell.c) ||
              this.isBlockedByOwnerZone(fakeCell.r, fakeCell.c, player) ||
              this._countCasterLegalEmptyCells(player) < 2
            ) {
              return { ok: false, reason: 'invalid_target' };
            }
          }
          const groupId = this.nextMimicGroupId++;
          let linkedFakeId = null;
          if (fakeCell) {
            linkedFakeId = this.nextFakeStoneId++;
            this.board[fakeCell.r][fakeCell.c] = player;
            this.turnPlaced[fakeCell.r][fakeCell.c] = effectiveMoveNum;
            this._clearDestinationFloor(fakeCell.r, fakeCell.c);
            this.recordFogHiddenStone(fakeCell.r, fakeCell.c, player, { spawnGhost: true });
            this.fakeStones.push({
              id: linkedFakeId,
              r: fakeCell.r,
              c: fakeCell.c,
              owner: player,
              turnsLeft: MIMIC_BOX_TURNS,
              createdTurn: nextMoveNum,
              linkedMimicGroupId: groupId
            });
          }
          if (Array.isArray(this.boardItems) && this.boardItems.length > 0) {
            this.boardItems = this.boardItems.filter((it) => !seen.has(it.r * this.boardSize + it.c));
          }
          if (!this.mimicBoxes) this.mimicBoxes = [];
          for (let i = 0; i < cells.length; i++) {
            this.mimicBoxes.push({
              id: this.nextMimicBoxId++,
              r: cells[i].r,
              c: cells[i].c,
              owner: player,
              turnsLeft: MIMIC_BOX_TURNS,
              groupId,
              linkedFakeId,
              overclocked: wasOverclocked,
              createdTurn: nextMoveNum
            });
          }
          itemEvent = {
            type,
            player,
            triggerPos: null,
            fizzled: false,
            freeAction: true,
            secretCast: true,
            detail: {
              mode: 'infect',
              count: cells.length,
              hasLinkedFake: Boolean(fakeCell),
              turnsLeft: MIMIC_BOX_TURNS,
              cells,
              fakeCell
            },
            spawnedItem: null
          };
          // Never leak mimic box coordinates in public log
          this._addLog(
            'item',
            `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [미믹 상자 👾] 기존 ? 상자 ${cells.length}개 미믹 감염${fakeCell ? ' + 연동 가짜 돌 1개' : ''} (${MIMIC_BOX_TURNS}턴 유지 · 차례 유지)`,
            { player, secretOwnerOnly: true }
          );
        }
      } else if (type === 'blood_oath') {
        const sacNeed = wasOverclocked ? 1 : 2;
        const protMax = wasOverclocked ? 2 : 1;
        const sacCells = Array.isArray(action.sacrificeCells) ? action.sacrificeCells : [];
        const protCells = Array.isArray(action.protectCells) ? action.protectCells : [];
        if (sacCells.length !== sacNeed || protCells.length < 1 || protCells.length > protMax) {
          return { ok: false, reason: 'invalid_target' };
        }
        const usedKeys = new Set();
        for (let i = 0; i < sacCells.length; i++) {
          const pt = sacCells[i];
          if (!pt || !Number.isInteger(pt.r) || !Number.isInteger(pt.c) || !this.isInSafeZone(pt.r, pt.c)) {
            return { ok: false, reason: 'invalid_target' };
          }
          const k = pt.r * this.boardSize + pt.c;
          if (usedKeys.has(k) || this.board[pt.r][pt.c] !== player || this.isFakeStone(pt.r, pt.c) || this.isPermanentFullImmune(pt.r, pt.c)) {
            return { ok: false, reason: 'invalid_target' };
          }
          usedKeys.add(k);
        }
        for (let i = 0; i < protCells.length; i++) {
          const pt = protCells[i];
          if (!pt || !Number.isInteger(pt.r) || !Number.isInteger(pt.c) || !this.isInSafeZone(pt.r, pt.c)) {
            return { ok: false, reason: 'invalid_target' };
          }
          const k = pt.r * this.boardSize + pt.c;
          if (usedKeys.has(k) || this.board[pt.r][pt.c] !== player || this.isFakeStone(pt.r, pt.c)) {
            return { ok: false, reason: 'invalid_target' };
          }
          usedKeys.add(k);
        }
        const sacrificed = [];
        for (let i = 0; i < sacCells.length; i++) {
          const pt = sacCells[i];
          this._recordDestroyedStone(pt.r, pt.c, player, player, false);
          this.board[pt.r][pt.c] = EMPTY;
          this.turnPlaced[pt.r][pt.c] = 0;
          this._clearCellStoneMetadata(pt.r, pt.c);
          sacrificed.push({ r: pt.r, c: pt.c, stone: player });
        }
        if (sacrificed.length > 0) {
          this._triggerChainCurseForAffected(sacrificed, 'destroy', player);
        }
        const protectedList = [];
        if (!Array.isArray(this.permanentFullImmunity)) this.permanentFullImmunity = [];
        for (let i = 0; i < protCells.length; i++) {
          const pt = protCells[i];
          if (!this.isPermanentFullImmune(pt.r, pt.c)) {
            this.permanentFullImmunity.push({
              r: pt.r,
              c: pt.c,
              owner: player,
              grantedTurn: effectiveMoveNum
            });
          }
          protectedList.push({ r: pt.r, c: pt.c });
        }
        itemEvent = {
          type,
          player,
          triggerPos: protectedList[0] || null,
          fizzled: false,
          detail: {
            sacrificed,
            protected: protectedList,
            center: protectedList[0] || null
          },
          spawnedItem: null
        };
        this._addLog(
          'item',
          `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [피의 맹세 🩸] 내 돌 ${sacrificed.map((p) => formatCoord(p.r, p.c)).join(', ')} 희생 → ${protectedList.map((p) => formatCoord(p.r, p.c)).join(', ')} 영구 완전 면역 부여!`,
          { player }
        );
      } else if (type === 'meteor_sacrifice') {
        const { r, c } = action;
        if (!Number.isInteger(r) || !Number.isInteger(c) || !this.isInSafeZone(r, c)) {
          return { ok: false, reason: 'invalid_target' };
        }
        if (this.board[r][c] !== player || this.isFakeStone(r, c)) {
          return { ok: false, reason: 'invalid_target' };
        }
        const areaSize = wasOverclocked ? 5 : 3;
        const area = this.getAreaCells(r, c, areaSize);
        const areaKeys = new Set(area.map((pt) => pt.r * this.boardSize + pt.c));
        const destroyed = [];
        for (let i = 0; i < area.length; i++) {
          const pt = area[i];
          const prev = this.board[pt.r][pt.c];
          if (prev !== EMPTY) {
            if (prev === BLACK || prev === WHITE || prev === BLUE) {
              this._recordDestroyedStone(pt.r, pt.c, prev, player, prev !== player);
            }
            this.board[pt.r][pt.c] = EMPTY;
            this.turnPlaced[pt.r][pt.c] = 0;
            this._clearCellStoneMetadata(pt.r, pt.c);
            destroyed.push({ r: pt.r, c: pt.c, stone: prev });
          }
          // Annihilate ALL floor/zone effects in blast area (including permanentFullImmunity & traps & items)
          this.barriers = (this.barriers || []).filter((b) => !(b.r === pt.r && b.c === pt.c));
          this.burnedCells = (this.burnedCells || []).filter((b) => !(b.r === pt.r && b.c === pt.c));
          this.mines = (this.mines || []).filter((m) => !(m.r === pt.r && m.c === pt.c));
          this.fakeStones = (this.fakeStones || []).filter((f) => !(f.r === pt.r && f.c === pt.c));
          this.sanctuaries = (this.sanctuaries || []).filter((s) => !(s.r === pt.r && s.c === pt.c));
          this.ownerZones = (this.ownerZones || []).filter((oz) => !(oz.r === pt.r && oz.c === pt.c));
          this.mimicBoxes = (this.mimicBoxes || []).filter((mb) => !(mb.r === pt.r && mb.c === pt.c));
          this.embers = (this.embers || []).filter((em) => !(em.r === pt.r && em.c === pt.c));
          this.thunderClouds = (this.thunderClouds || []).filter((tc) => !(tc.r === pt.r && tc.c === pt.c));
          this.forcedTargets = (this.forcedTargets || []).filter((ft) => !(ft.r === pt.r && ft.c === pt.c));
          this.boardItems = (this.boardItems || []).filter((bi) => !(bi.r === pt.r && bi.c === pt.c));
          if (this.mapState && Array.isArray(this.mapState.fogGhostStones)) {
            this.mapState.fogGhostStones = this.mapState.fogGhostStones.filter((g) => !(g.r === pt.r && g.c === pt.c));
          }
          this.walls = (this.walls || []).filter((w) => !(w.r === pt.r && w.c === pt.c));
          this.smokeZones = (this.smokeZones || []).filter((sz) => !(sz.r === pt.r && sz.c === pt.c));
          this.permanentFullImmunity = (this.permanentFullImmunity || []).filter((im) => !(im.r === pt.r && im.c === pt.c));
          if (this.mapState) {
            if (Array.isArray(this.mapState.sootMarks)) {
              this.mapState.sootMarks = this.mapState.sootMarks.filter((sm) => !(sm.r === pt.r && sm.c === pt.c));
            }
          }
        }
        // Mark any crown inside blast zone as disrupted by caster
        if (Array.isArray(this.crownStones)) {
          for (let i = 0; i < this.crownStones.length; i++) {
            const cs = this.crownStones[i];
            if (areaKeys.has(cs.r * this.boardSize + cs.c)) {
              cs.disrupted = true;
              cs.disruptedBy = cs.owner !== player ? player : -1;
            }
          }
        }
        const destroyedPlayerStones = destroyed.filter((d) => d.stone === BLACK || d.stone === WHITE || d.stone === BLUE);
        if (destroyedPlayerStones.length > 0) {
          this._triggerChainCurseForAffected(destroyedPlayerStones, 'destroy', player);
        }
        this._syncLegacyForcedTarget();
        itemEvent = {
          type,
          player,
          triggerPos: { r, c },
          fizzled: false,
          detail: {
            center: { r, c },
            areaSize,
            areaCells: area,
            destroyed
          },
          spawnedItem: null
        };
        this._addLog(
          'item',
          `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [자폭 유성 ☄️] ${formatCoord(r, c)} 자폭 → ${areaSize}×${areaSize} 구역 돌 ${destroyed.length}개 및 모든 장판 완전 소멸!${wasOverclocked ? ' (추가 착수 1회)' : ''}`,
          { player }
        );
      } else if (type === 'assassinate_pact') {
        const rawCells = Array.isArray(action.cells)
          ? action.cells
          : (Number.isInteger(action.r) && Number.isInteger(action.c) ? [{ r: action.r, c: action.c }] : []);
        if (rawCells.length < 1 || rawCells.length > 2) {
          return { ok: false, reason: 'invalid_target' };
        }
        const seen = new Set();
        const targets = [];
        for (let i = 0; i < rawCells.length; i++) {
          const pt = rawCells[i];
          if (!pt || !Number.isInteger(pt.r) || !Number.isInteger(pt.c) || !this.isInSafeZone(pt.r, pt.c)) {
            return { ok: false, reason: 'invalid_target' };
          }
          const k = pt.r * this.boardSize + pt.c;
          if (seen.has(k)) return { ok: false, reason: 'invalid_target' };
          const v = this.board[pt.r][pt.c];
          if (
            (v !== BLACK && v !== WHITE && v !== BLUE) ||
            v === player ||
            this.isFakeStone(pt.r, pt.c) ||
            this.isStoneImmuneTo(pt.r, pt.c, 'destroy') ||
            this.isStoneHiddenByFogFor(pt.r, pt.c, player)
          ) {
            return { ok: false, reason: 'invalid_target' };
          }
          seen.add(k);
          targets.push({ r: pt.r, c: pt.c, stone: v });
        }

        const intercepted = this._interceptAttackTargets(player, targets, {
          mode: 'destroy',
          effectType: 'destroy',
          isItemAttack: true
        });
        const destroyed = [];
        const sealedCells = [];
        for (let i = 0; i < intercepted.surviving.length; i++) {
          const t = intercepted.surviving[i];
          this._recordDestroyedStone(t.r, t.c, t.stone, player, true);
          this.board[t.r][t.c] = EMPTY;
          this.turnPlaced[t.r][t.c] = 0;
          this._clearCellStoneMetadata(t.r, t.c);
          destroyed.push({ r: t.r, c: t.c, stone: t.stone });
          if (wasOverclocked && !this.getSanctuaryAt(t.r, t.c)) {
            this.barriers.push({ r: t.r, c: t.c, turnsLeft: ASSASSINATE_SEAL_TURNS });
            sealedCells.push({ r: t.r, c: t.c });
          }
        }
        if (destroyed.length > 0) {
          this._triggerChainCurseForAffected(destroyed, 'destroy', player);
        }

        // Price: grant or upgrade item for opponent(s)
        const opponents = this.getPlayers().filter((p) => p !== player);
        const rewardTargets = wasOverclocked && opponents.length > 0
          ? [opponents[Math.floor(Math.random() * opponents.length)]]
          : opponents;
        const opponentRewards = [];
        for (let i = 0; i < rewardTargets.length; i++) {
          opponentRewards.push(this._grantOrUpgradeOpponentForAssassinate(rewardTargets[i]));
        }

        const rewardSummary = opponentRewards
          .map((rw) => {
            const pTag = this.formatPlayerTag(rw.player);
            if (rw.action === 'granted') {
              const m = ITEM_META[rw.toType];
              return `${pTag} 신규 [${m ? m.name : rw.toType}]`;
            }
            if (rw.action === 'upgraded') {
              const fm = ITEM_META[rw.fromType];
              const tm = ITEM_META[rw.toType];
              return `${pTag} 승급 [${fm ? fm.name : rw.fromType}→${tm ? tm.name : rw.toType}]`;
            }
            return `${pTag} 신화 유지`;
          })
          .join(', ');

        itemEvent = {
          type,
          player,
          triggerPos: destroyed[0] || targets[0] || null,
          fizzled: false,
          detail: {
            destroyed,
            sealedCells,
            opponentRewards,
            blockedCount: intercepted.blocked.length
          },
          spawnedItem: null
        };
        this._addLog(
          'item',
          `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [암살 계약 🗡️] 상대 돌 ${destroyed.map((p) => formatCoord(p.r, p.c)).join(', ') || '방어됨'} 파괴${sealedCells.length > 0 ? ` + ${ASSASSINATE_SEAL_TURNS}턴 봉인` : ''} · 대가(${rewardSummary}) (차례 유지)`,
          { player }
        );
      } else if (type === 'overdrive_leap') {
        const first = action.first;
        const second = action.second || null;
        if (!first || !Number.isInteger(first.r) || !Number.isInteger(first.c) || !this.isInSafeZone(first.r, first.c)) {
          return { ok: false, reason: 'invalid_target' };
        }
        const isCellLegalLeap = (pt) =>
          pt &&
          Number.isInteger(pt.r) &&
          Number.isInteger(pt.c) &&
          this.isInSafeZone(pt.r, pt.c) &&
          this.board[pt.r][pt.c] === EMPTY &&
          !this.isBarrier(pt.r, pt.c) &&
          !this.isBurned(pt.r, pt.c) &&
          !this.isLavaTile(pt.r, pt.c) &&
          !this.isBlockedByOwnerZone(pt.r, pt.c, player);

        const savedCur = this.currentPlayer;
        this.currentPlayer = player;
        let firstForbidden = false;
        try {
          if (!isCellLegalLeap(first) || this.isForbiddenMove(first.r, first.c).forbidden) {
            firstForbidden = true;
          }
        } finally {
          this.currentPlayer = savedCur;
        }
        if (firstForbidden) return { ok: false, reason: 'invalid_target' };

        const placedCells = [];
        const placeOneLeap = (pt) => {
          const itemIdx = this.boardItems.findIndex((it) => it.r === pt.r && it.c === pt.c);
          let box = null;
          if (itemIdx !== -1) {
            box = this.boardItems[itemIdx];
            this.boardItems.splice(itemIdx, 1);
          }
          this.board[pt.r][pt.c] = player;
          this.turnPlaced[pt.r][pt.c] = effectiveMoveNum;
          this._clearDestinationFloor(pt.r, pt.c);
          this.recordFogHiddenStone(pt.r, pt.c, player);
          placedCells.push({ r: pt.r, c: pt.c });
          if (box && this.isBalanceActive()) {
            const acq = this._grantBoardItemPickup(player, box);
            if (!acquiredItem) acquiredItem = acq.acquiredItem;
          }
          const w = this.checkWinAt(pt.r, pt.c, player);
          if (w.won) {
            const wt = w.isFourWin ? 'four' : 'five';
            return {
              winner: player,
              winType: wt,
              winningLine: w.line,
              winningLines: null,
              logText: `🏆 ${this.formatPlayerTag(player)} 과부하 도약 연속 착수로 ${wt === 'four' ? '4목 각성' : '5목'} 승리!`
            };
          }
          const df = this.checkDoubleFourAt(pt.r, pt.c, player);
          if (df.won) {
            return {
              winner: player,
              winType: 'double_four',
              winningLine: df.stones,
              winningLines: df.lines,
              logText: `🏆 ${this.formatPlayerTag(player)} 과부하 도약 연속 착수로 쌍4 승리!`
            };
          }
          return null;
        };

        instantWinResult = placeOneLeap(first);
        if (!instantWinResult && second) {
          if (second.r === first.r && second.c === first.c) {
            // Undo first placement and reject invalid duplicate
            this.board[first.r][first.c] = EMPTY;
            this.turnPlaced[first.r][first.c] = 0;
            return { ok: false, reason: 'invalid_target' };
          }
          this.currentPlayer = player;
          let secondOk = false;
          try {
            secondOk = isCellLegalLeap(second) && !this.isForbiddenMove(second.r, second.c).forbidden;
          } finally {
            this.currentPlayer = savedCur;
          }
          if (!secondOk) {
            this.board[first.r][first.c] = EMPTY;
            this.turnPlaced[first.r][first.c] = 0;
            return { ok: false, reason: 'invalid_target' };
          }
          instantWinResult = placeOneLeap(second);
        }

        const skipPenaltyApplied = !wasOverclocked && !instantWinResult;
        if (skipPenaltyApplied) {
          if (!this.skipNextTurnPlayers) {
            this.skipNextTurnPlayers = { [BLACK]: false, [WHITE]: false, [BLUE]: false };
          }
          this.skipNextTurnPlayers[player] = true;
        }
        itemEvent = {
          type,
          player,
          triggerPos: placedCells[placedCells.length - 1] || first,
          fizzled: false,
          detail: {
            cells: placedCells,
            first: placedCells[0] || first,
            second: placedCells[1] || null,
            skipPenaltyApplied
          },
          spawnedItem: null
        };
        const coordsTxt = placedCells.map((p) => formatCoord(p.r, p.c)).join(', ');
        this._addLog(
          'item',
          `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [과부하 도약 ⚡] ${coordsTxt} ${placedCells.length}연속 착수!${skipPenaltyApplied ? ' (다음 내 차례 1번 휴식!)' : ' (휴식 페널티 없음!)'}`,
          { player }
        );
      } else if (type === 'cataclysm_swap') {
        const alreadyShuffled = Boolean(this.pendingItem.cataclysmShuffled);
        const shuffleAnimatedInStep1 = Boolean(this.pendingItem.cataclysmAnimatedInStep1);
        let center = this.pendingItem.cataclysmCenter ? { ...this.pendingItem.cataclysmCenter } : null;
        let moves = Array.isArray(this.pendingItem.cataclysmMoves) ? this.pendingItem.cataclysmMoves.slice() : [];
        let areaCells = center ? this.getAreaCells(center.r, center.c, 4) : [];
        let nudgeMove = null;

        if (!alreadyShuffled) {
          const { r, c } = action;
          if (!Number.isInteger(r) || !Number.isInteger(c) || !this.isInSafeZone(r, c)) {
            return { ok: false, reason: 'invalid_target' };
          }
          const shuffleOut = this._executeCataclysmShuffle(r, c, player);
          if (!shuffleOut.ok) return { ok: false, reason: 'invalid_target' };
          center = { r, c };
          moves = shuffleOut.moves;
          areaCells = shuffleOut.areaCells;
          this.pendingItem.cataclysmShuffled = true;
          this.pendingItem.cataclysmCenter = { r, c };
          this.pendingItem.cataclysmMoves = moves.slice();
        } else if (!action.finishNudge && !action.finish && !(action.nudgeFrom && action.nudgeTo)) {
          return { ok: false, reason: 'invalid_target' };
        }

        if (action.nudgeFrom && action.nudgeTo) {
          const nf = action.nudgeFrom;
          const nt = action.nudgeTo;
          const dist = Math.abs(nf.r - nt.r) + Math.abs(nf.c - nt.c);
          if (
            !this.isInSafeZone(nf.r, nf.c) ||
            !this.isInSafeZone(nt.r, nt.c) ||
            dist !== 1 ||
            this.board[nf.r][nf.c] !== player ||
            this.isFakeStone(nf.r, nf.c) ||
            this.isStoneImmuneTo(nf.r, nf.c, 'cataclysm') ||
            this.board[nt.r][nt.c] !== EMPTY ||
            this.isBarrier(nt.r, nt.c) ||
            this.isBurned(nt.r, nt.c) ||
            this.isLavaTile(nt.r, nt.c) ||
            this.isBlockedByOwnerZone(nt.r, nt.c, player)
          ) {
            return { ok: false, reason: 'invalid_target' };
          }
          this.board[nt.r][nt.c] = player;
          this.turnPlaced[nt.r][nt.c] = this.turnPlaced[nf.r][nf.c];
          this.board[nf.r][nf.c] = EMPTY;
          this.turnPlaced[nf.r][nf.c] = 0;
          this._moveStoneMetadata(nf.r, nf.c, nt.r, nt.c);
          this._clearDestinationFloor(nt.r, nt.c);
          nudgeMove = { from: { r: nf.r, c: nf.c }, to: { r: nt.r, c: nt.c }, stone: player };
        }

        const winCheckCells = !alreadyShuffled
          ? moves.map((m) => m.to)
          : (nudgeMove ? [nudgeMove.to] : []);
        const catWin = this._checkCataclysmWin(player, winCheckCells);
        if (catWin) {
          const wtLabel = catWin.winType === 'double_four' ? '쌍4' : (catWin.winType === 'four' ? '4목 각성' : '5목');
          instantWinResult = {
            winner: catWin.winner,
            winType: catWin.winType || 'five',
            winningLine: catWin.winningLine,
            winningLines: catWin.winningLines || null,
            logText: nudgeMove && catWin.winType === 'double_four'
              ? `🏆 대격변 회오리 추가 이동으로 ${this.formatPlayerTag(catWin.winner)} 쌍4 승리!`
              : `🏆 대격변 회오리로 ${this.formatPlayerTag(catWin.winner)} ${wtLabel} 승리!`
          };
        }

        if (!wasFromHeld && alreadyShuffled) {
          this._recordUsedItem(player, 'cataclysm_swap', true);
          if (instantWinResult) {
            this.moveCount += 1;
          }
          const catWinRecord = {
            r: center ? center.r : -1,
            c: center ? center.c : -1,
            player,
            moveNumber: this.moveCount,
            isItemAction: true,
            isFreeAction: !instantWinResult
          };
          this.moveHistory.push(catWinRecord);
          if (instantWinResult) {
            this.lastMove = catWinRecord;
          }
        }

        itemEvent = {
          type,
          player,
          triggerPos: center,
          fizzled: false,
          detail: {
            center,
            areaCells,
            moves,
            nudgeMove,
            count: moves.length,
            shuffleAnimatedInStep1
          },
          spawnedItem: null
        };
        const nudgeTxt = nudgeMove
          ? ` + 내 돌 ${formatCoord(nudgeMove.from.r, nudgeMove.from.c)}→${formatCoord(nudgeMove.to.r, nudgeMove.to.c)} 이동`
          : '';
        this._addLog(
          'item',
          `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [대격변 회오리 🌪️] ${center ? formatCoord(center.r, center.c) : ''} 4×4 돌 ${moves.length}개 위치 무작위 재배치${nudgeTxt}${instantWinResult ? '' : ' (차례 유지)'}`,
          { player }
        );
      } else if (type === 'crown_gambit') {
        const { r, c } = action;
        if (
          !Number.isInteger(r) ||
          !Number.isInteger(c) ||
          !this.isInSafeZone(r, c) ||
          this.board[r][c] !== EMPTY ||
          this.isBarrier(r, c) ||
          this.isBurned(r, c) ||
          this.isLavaTile(r, c) ||
          this.isForcedTarget(r, c) ||
          this.getBoardItemAt(r, c) ||
          this.isBlockedByOwnerZone(r, c, player)
        ) {
          return { ok: false, reason: 'invalid_target' };
        }
        const savedCur = this.currentPlayer;
        this.currentPlayer = player;
        let forb = false;
        try {
          forb = this.isForbiddenMove(r, c).forbidden;
        } finally {
          this.currentPlayer = savedCur;
        }
        if (forb) return { ok: false, reason: 'invalid_target' };

        this.board[r][c] = player;
        this.turnPlaced[r][c] = effectiveMoveNum;

        if (wasFromHeld && sourceSlot === 'normal') {
          this.heldItems[player] = null;
        }
        mimicTrap = this.isBalanceActive() ? this._triggerMimicBoxAt(r, c, player) : null;
        if (mimicTrap) {
          this.turnPlaced[r][c] = effectiveMoveNum;
          if (this.turnTimePenalties && this.turnTimePenalties[player]) {
            this.turnTimePenalties[player].createdTurn = effectiveMoveNum;
          }
          this._clearDestinationFloor(r, c);
          if (mimicTrap.winResult) {
            const wr = mimicTrap.winResult;
            instantWinResult = {
              winner: wr.winner,
              winType: wr.winType,
              winningLine: wr.winningLine,
              winningLines: wr.winningLines || null,
              logText: `🏆 미믹 함정 실체화로 ${this.formatPlayerTag(wr.winner)} ${wr.winType === 'double_four' ? '쌍4' : '5목'} 승리!`
            };
          }
          itemEvent = {
            type,
            player,
            triggerPos: { r, c },
            fizzled: true,
            detail: {
              r,
              c,
              turnsRemaining: CROWN_GAMBIT_TURNS,
              mimicIntercepted: true
            },
            spawnedItem: null
          };
        } else {
          this._clearDestinationFloor(r, c);
          this.recordFogHiddenStone(r, c, player, { spawnGhost: true });

          const crownPlacedTurn = isFreeActionItem ? nextMoveNum : effectiveMoveNum;
          const placedCrown = {
            id: this.nextCrownStoneId++,
            r,
            c,
            owner: player,
            placedTurn: crownPlacedTurn,
            turnsRemaining: CROWN_GAMBIT_TURNS,
            disrupted: false,
            disruptedBy: 0
          };
          if (!Array.isArray(this.crownStones)) this.crownStones = [];
          this.crownStones.push(placedCrown);
          this._syncCrownStoneCompat();

          mineExplosion = this.isBalanceActive() ? this._triggerMineAt(r, c, player) : null;
          if (mineExplosion) {
            const mineAttacker = mineExplosion.mineOwner || -1;
            if (Array.isArray(this.crownStones)) {
              for (let ci = 0; ci < this.crownStones.length; ci++) {
                const cs = this.crownStones[ci];
                if (!cs || cs.disruptedBy) continue;
                const broken = cs.disrupted || !this.isInSafeZone(cs.r, cs.c) || this.board[cs.r][cs.c] !== cs.owner;
                if (broken) {
                  cs.disrupted = true;
                  cs.disruptedBy = mineAttacker && mineAttacker !== cs.owner ? mineAttacker : -1;
                }
              }
            }
          }

          if (this.board[r][c] === player) {
            const w = this.checkWinAt(r, c, player);
            if (w.won) {
              this.crownStones = this.crownStones.filter((item) => item.id !== placedCrown.id);
              this._syncCrownStoneCompat();
              const wt = w.isFourWin ? 'four' : 'five';
              instantWinResult = {
                winner: player,
                winType: wt,
                winningLine: w.line,
                winningLines: null,
                logText: `🏆 ${this.formatPlayerTag(player)} 왕관 돌 착수로 ${wt === 'four' ? '4목 각성' : '5목'} 승리!`
              };
            } else {
              const df = this.checkDoubleFourAt(r, c, player);
              if (df.won) {
                this.crownStones = this.crownStones.filter((item) => item.id !== placedCrown.id);
                this._syncCrownStoneCompat();
                instantWinResult = {
                  winner: player,
                  winType: 'double_four',
                  winningLine: df.stones,
                  winningLines: df.lines,
                  logText: `🏆 ${this.formatPlayerTag(player)} 왕관 돌 착수로 쌍4 승리!`
                };
              }
            }
          }

          itemEvent = {
            type,
            player,
            triggerPos: { r, c },
            fizzled: Boolean(mineExplosion && this.board[r][c] !== player),
            detail: {
              r,
              c,
              turnsRemaining: CROWN_GAMBIT_TURNS
            },
            spawnedItem: null
          };
          if (!mineExplosion || this.board[r][c] === player) {
            this._addLog(
              'item',
              `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [왕관 승부 👑] ${formatCoord(r, c)}에 왕관 돌 배치! (2바퀴·${CROWN_GAMBIT_TURNS}턴 생존 시 4목 각성 + 별돌 2개!)`,
              { player }
            );
          }
        }
      } else if (type === 'steal_item') {
        return this.selectPendingStep(action);
      } else {
        return { ok: false, reason: 'unknown_item' };
      }
      } finally {
        this._inPreIncrementItemAction = false;
      }

      // Safety: if a free-action item left caster with zero legal moves, finish turn instead of softlocking
      if (isFreeActionItem && !instantWinResult && !this._hasAnyLegalMoveFor(player)) {
        isFreeActionItem = false;
      }

      const actionCombatTriggers = this._flushCombatTriggers();
      if (itemEvent) {
        itemEvent.sourceSlot = sourceSlot;
        itemEvent.overclocked = wasOverclocked || bonusFreeAction;
        itemEvent.freeAction = Boolean(isFreeActionItem && !instantWinResult);
        if (copiedFrom) itemEvent.copiedFrom = copiedFrom;
        if (stolenFrom) itemEvent.stolenFrom = stolenFrom;
        if (stolenFallback) itemEvent.stolenFallback = true;
        if (actionCombatTriggers.length > 0 && itemEvent.detail) {
          itemEvent.detail.combatTriggers = actionCombatTriggers;
        }
      }

      if (wasFromHeld) {
        this.undoStack.push(snapshotBefore);
        this.moveCount = instantWinResult ? (this.moveCount + 1) : (isFreeActionItem ? this.moveCount : (this.moveCount + 1));
        if (sourceSlot === 'overclock') {
          this.overclockItems[player] = null;
        } else if (sourceSlot === 'normal') {
          this.heldItems[player] = null;
        }
        if (stolenFrom) {
          if (stolenFrom.slot === 'overclock') this.overclockItems[stolenFrom.targetPlayer] = null;
          else this.heldItems[stolenFrom.targetPlayer] = null;
        }

        if (pendingPickedBoardItem && itemEvent && itemEvent.type === 'fake_stone') {
          let pickupNote = '';
          if (pendingPickedBoardItem && this.isBalanceActive()) {
            const acq = this._grantBoardItemPickup(player, pendingPickedBoardItem);
            acquiredItem = acq.acquiredItem;
            pickupNote = ` · 🎁 [${acq.meta.name} ${acq.meta.icon}] ${acq.slotNote}`;
            itemEvent.detail.acquiredItemName = acq.meta.name;
            itemEvent.detail.acquiredItemIcon = acq.meta.icon;
          }
          // Public log keeps all coordinates shuffled and masked
          this._addLog(
            'item',
            `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [가짜 돌 심기 🎭] ${itemEvent.detail.maskedCoordsText} 동시 배치 (미끼 ${itemEvent.detail.count}개 · ${FAKE_STONE_TURNS}턴 유지)${pickupNote}`,
            { player }
          );
        } else if (pendingFakeRealCell && itemEvent && itemEvent.type === 'fake_stone') {
          this._addLog(
            'item',
            `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [가짜 돌 심기 🎭] ${itemEvent.detail.maskedCoordsText} 동시 배치 (미끼 ${itemEvent.detail.count}개 · ${FAKE_STONE_TURNS}턴 유지)`,
            { player }
          );
        }

        if (pendingMagnetPickedItems && pendingMagnetPickedItems.length > 0 && itemEvent && itemEvent.type === 'treasure_magnet') {
          const acqList = [];
          const acqNames = [];
          for (let i = 0; i < pendingMagnetPickedItems.length; i++) {
            const box = pendingMagnetPickedItems[i];
            const acq = this._grantBoardItemPickup(player, box);
            acqList.push(acq.acquiredItem);
            if (!acquiredItem) acquiredItem = acq.acquiredItem;
            acqNames.push(`${formatCoord(box.r, box.c)}→[${acq.meta.name} ${acq.meta.icon}]`);
          }
          itemEvent.detail.acquiredItems = acqList;
          this._addLog(
            'item',
            `#${effectiveMoveNum} ${this.formatPlayerTag(player)} [보물 자석 🧲] 원격 ? 상자 ${pendingMagnetPickedItems.length}개 획득 (${acqNames.join(', ')}) (차례 유지)`,
            { player }
          );
        }

        this._recordUsedItem(player, type, Boolean(wasOverclocked || bonusFreeAction));
        if ((wasOverclocked || bonusFreeAction) && this.logs.length > 0) {
          const lastLog = this.logs[this.logs.length - 1];
          if (lastLog && lastLog.kind === 'item' && !lastLog.text.includes('⚡[강화]')) {
            lastLog.text = `⚡[강화] ${lastLog.text}`;
          }
        }
        const actCoord = pendingFakeRealCell || (itemEvent && itemEvent.detail
          ? (itemEvent.detail.r !== undefined
              ? { r: itemEvent.detail.r, c: itemEvent.detail.c }
              : (itemEvent.detail.center || itemEvent.detail.anchor || itemEvent.detail.opp || null))
          : null);
        const moveRecord = {
          r: actCoord ? actCoord.r : -1,
          c: actCoord ? actCoord.c : -1,
          player,
          moveNumber: this.moveCount,
          isItemAction: true,
          isFreeAction: isFreeActionItem && !instantWinResult
        };
        if (
          type === 'fake_stone' &&
          itemEvent &&
          itemEvent.detail &&
          Array.isArray(itemEvent.detail.maskedCells)
        ) {
          moveRecord.multiMarkers = itemEvent.detail.maskedCells.map((p) => ({ r: p.r, c: p.c }));
        }
        this.moveHistory.push(moveRecord);
        if (!isFreeActionItem || instantWinResult) {
          this.lastMove = moveRecord;
        }
      }

      this.pendingItem = null;
      this.lastItemEvent = itemEvent;
      const actionTraitEvents = this._flushTraitEvents();

      if (instantWinResult) {
        this.gameOver = true;
        this._clearAllFogAndGhosts();
        this.winner = instantWinResult.winner;
        this.winType = instantWinResult.winType;
        this.winningLine = instantWinResult.winningLine;
        this.winningLines = instantWinResult.winningLines || null;
        this.decisionDetail = null;
        this.penaltyPlayer = null;
        this.criticalThreats = [];
        this.criticalThreatLines = [];
        this._addLog(
          'system',
          instantWinResult.logText || `🏆 ${this.formatPlayerTag(instantWinResult.winner)} 폭탄 돌 5목 완성 승리!`,
          { player: instantWinResult.winner }
        );
        return {
          ok: true,
          freeAction: false,
          move: this.lastMove,
          gameOver: true,
          winner: instantWinResult.winner,
          winType: instantWinResult.winType,
          winningLine: instantWinResult.winningLine,
          winningLines: this.winningLines,
          decisionDetail: null,
          penaltyPlayer: null,
          shrinkEvent: null,
          itemEvent,
          acquiredItem: null,
          spawnedItem: null,
          spawnedItems: [],
          overclockMutations: [],
          bombExplosions: [],
          mineExplosion,
          mimicTrap,
          combatTriggers: actionCombatTriggers,
          traitEvents: actionTraitEvents,
          crownEvents: this._flushCrownEvents(),
          mutantSpawned: null,
          mutantShifts: [],
          expiredTempStones: [],
          awaitingItemTarget: false
        };
      }

      if (isFreeActionItem) {
        this._pruneInvalidForcedTargets();
        this._checkCrownIntegrity(player, player, true);
        return {
          ok: true,
          freeAction: true,
          move: null,
          gameOver: false,
          winner: null,
          winType: null,
          winningLine: null,
          winningLines: null,
          decisionDetail: null,
          penaltyPlayer: null,
          shrinkEvent: null,
          itemEvent,
          acquiredItem,
          spawnedItem: null,
          spawnedItems: [],
          overclockMutations: [],
          bombExplosions: [],
          mineExplosion,
          mimicTrap,
          combatTriggers: actionCombatTriggers,
          traitEvents: actionTraitEvents,
          crownEvents: this._flushCrownEvents(),
          mutantSpawned: null,
          mutantShifts: [],
          expiredTempStones: [],
          awaitingItemTarget: false
        };
      }
      return this._finishTurn(player, this.lastMove, itemEvent, acquiredItem, {
        mineExplosion,
        mimicTrap,
        combatTriggers: actionCombatTriggers,
        traitEvents: actionTraitEvents,
        crownAttacker: player
      });
    }

    _finishTurn(player, moveRecord, itemEvent = null, acquiredItem = null, extraEvents = {}) {
      if (this.forcedTargets && this.forcedTargets.length > 0) {
        this.forcedTargets = this.forcedTargets.filter((ft) => ft.targetPlayer !== player);
        this._syncLegacyForcedTarget();
      }
      let shrinkEvent = null;
      let mapEvent = null;
      let spawnedItem = null;
      let spawnedItems = [];
      let mutantSpawned = null;
      let mutantShifts = [];
      let expiredTempStones = [];
      let overclockMutations = [];
      let bombExplosions = [];
      let thunderCloudStrikes = [];
      let emberStrikes = [];
      let calamityStrikes = [];
      const mineExplosion = extraEvents && extraEvents.mineExplosion ? extraEvents.mineExplosion : null;
      const mimicTrap = extraEvents && extraEvents.mimicTrap ? extraEvents.mimicTrap : null;
      const carriedTriggers = Array.isArray(extraEvents && extraEvents.combatTriggers)
        ? extraEvents.combatTriggers.slice()
        : [];
      const carriedTraitEvents = Array.isArray(extraEvents && extraEvents.traitEvents)
        ? extraEvents.traitEvents.slice()
        : [];
      this.fogPeekPlayer = null;

      if (this.isBalanceActive()) {
        const stampUndecidedCrownDisruptor = (attackerId) => {
          if (!Array.isArray(this.crownStones)) return;
          for (let i = 0; i < this.crownStones.length; i++) {
            const cs = this.crownStones[i];
            if (!cs || cs.disruptedBy) continue;
            const broken = cs.disrupted || !this.isInSafeZone(cs.r, cs.c) || this.board[cs.r][cs.c] !== cs.owner;
            if (broken) {
              cs.disrupted = true;
              cs.disruptedBy = attackerId && attackerId !== cs.owner ? attackerId : -1;
            }
          }
        };

        // Stamp any crown disrupted during the turn's item/move before passive ticks run
        stampUndecidedCrownDisruptor(extraEvents && extraEvents.crownAttacker ? extraEvents.crownAttacker : (itemEvent ? itemEvent.player : 0));

        this.defenseObligations = [];
        this._tickTurnTimeBonus(player);
        expiredTempStones = this._tickTempStones();
        this._tickAnchorStones();
        this._tickTimeLocks();
        this._tickGuardianZones();
        this._tickThornStones();
        this._tickChainedGroups();
        this._tickMimicBoxes();
        this._pruneDestroyedHistory();
        this._tickWalls();
        this._tickSanctuaries();
        this._tickOwnerZones();
        this._tickFakeStones();
        this._tickMines();
        bombExplosions = this._tickBombs();
        if (bombExplosions.length > 0) {
          stampUndecidedCrownDisruptor(bombExplosions[0].owner || -1);
        }
        this._tickBurnedCells();
        this._tickBarriers();
        this._tickStoneImmunities();
        overclockMutations = this._tickOverclockSlots();
        if (expiredTempStones.length > 0) {
          this._addLog(
            'system',
            `🛡️ 방패 돌 ${expiredTempStones.length}개 면역 만료 (일반 돌 유지)`
          );
        }

        const upcomingPlayer = this.getNextPlayer(player);
        thunderCloudStrikes = this._triggerThunderCloudsForPlayer(upcomingPlayer);
        if (thunderCloudStrikes.length > 0) {
          stampUndecidedCrownDisruptor(thunderCloudStrikes[0].owner || -1);
        }
        emberStrikes = this._tickEmbers();
        if (emberStrikes.length > 0) {
          stampUndecidedCrownDisruptor(emberStrikes[0].owner || -1);
        }
        calamityStrikes = this._tickCalamityEffects();
        if (calamityStrikes.length > 0) {
          stampUndecidedCrownDisruptor(calamityStrikes[0].owner || -1);
        }

        mutantShifts = this._advanceMutantStones();
        stampUndecidedCrownDisruptor(-1);

        if (this.canShrinkSafeZone() && this.moveCount % SHRINK_INTERVAL === 0) {
          shrinkEvent = this._shrinkSafeZone();
          stampUndecidedCrownDisruptor(-1);
          if (shrinkEvent) {
            const sideNames = { top: '위쪽', bottom: '아래쪽', left: '왼쪽', right: '오른쪽' };
            const sSz = shrinkEvent.safeZone;
            const zh = sSz.maxRow - sSz.minRow + 1;
            const zw = sSz.maxCol - sSz.minCol + 1;
            const rmCount = shrinkEvent.removedStones ? shrinkEvent.removedStones.length : 0;
            this._addLog(
              'system',
              `🌀 구역 ${shrinkEvent.shrinkCount}회 축소 (${sideNames[shrinkEvent.shrunkSide] || ''} 1줄 → ${zh}×${zw})${shrinkEvent.gearRotation ? ' · 중앙 회전' : ''}${rmCount > 0 ? ` · 오래된 돌 ${rmCount}개 삭제` : ''}`
            );
          }
        }

        if (mutantShifts.length > 0 || (shrinkEvent && shrinkEvent.gearRotation)) {
          const sysWin = this._checkSystemFiveWin(player);
          if (sysWin) {
            this.criticalThreatLines = [];
            this.turnsUntilShrink = this.canShrinkSafeZone()
              ? SHRINK_INTERVAL - (this.moveCount % SHRINK_INTERVAL)
              : null;
            this._updateMapCountdowns();
            this._addLog('system', `🏆 판 변동으로 ${this.formatPlayerTag(sysWin.winner)} ${sysWin.winType === 'four' ? '4목 각성' : '5목 완성'} 승리!`, {
              player: sysWin.winner
            });
            return {
              ok: true,
              move: moveRecord,
              gameOver: true,
              winner: sysWin.winner,
              winType: sysWin.winType || 'five',
              winningLine: sysWin.winningLine,
              winningLines: null,
              decisionDetail: null,
              penaltyPlayer: null,
              shrinkEvent,
              mapEvent: null,
              itemEvent,
              acquiredItem,
              spawnedItem: null,
              mutantSpawned: null,
              mutantShifts,
              expiredTempStones,
              crownEvents: this._flushCrownEvents(),
              awaitingItemTarget: false
            };
          }
        }

        mapEvent = this._tickMapEffects(player);
        stampUndecidedCrownDisruptor(-1);
        if (mapEvent && mapEvent.galeWin) {
          this.criticalThreatLines = [];
          this.turnsUntilShrink = this.canShrinkSafeZone()
            ? SHRINK_INTERVAL - (this.moveCount % SHRINK_INTERVAL)
            : null;
          return {
            ok: true,
            move: moveRecord,
            gameOver: true,
            winner: mapEvent.galeWin.winner,
            winType: mapEvent.galeWin.winType || 'five',
            winningLine: mapEvent.galeWin.winningLine || null,
            winningLines: mapEvent.galeWin.winningLines || null,
            decisionDetail: null,
            penaltyPlayer: null,
            shrinkEvent,
            mapEvent,
            itemEvent,
            acquiredItem,
            spawnedItem: null,
            spawnedItems: [],
            overclockMutations,
            bombExplosions,
            mineExplosion,
            mutantSpawned: null,
            mutantShifts,
            expiredTempStones,
            crownEvents: this._flushCrownEvents(),
            awaitingItemTarget: false
          };
        }

        if (shrinkEvent && JOKER_SPAWN_SHRINKS.includes(shrinkEvent.shrinkCount)) {
          shrinkEvent.jokerSpawned = this._spawnJokerStone();
          if (shrinkEvent.jokerSpawned) {
            this._addLog(
              'system',
              `★ 만능 돌 (${formatCoord(shrinkEvent.jokerSpawned.r, shrinkEvent.jokerSpawned.c)}) 출현!`
            );
          }
        }

        if (this.moveCount > 0 && this.moveCount % MUTANT_SPAWN_INTERVAL === 0) {
          mutantSpawned = this._spawnMutantStone();
          if (mutantSpawned) {
            this._addLog('system', `↻ 색 바뀌는 돌 (${formatCoord(mutantSpawned.r, mutantSpawned.c)}) 출현!`);
          }
        }

        const itemSpawnInterval = this.getItemSpawnInterval();
        if (this.moveCount > 0 && this.moveCount % itemSpawnInterval === 0) {
          for (let k = 0; k < ITEM_SPAWN_BATCH_COUNT; k++) {
            const spawned = this._spawnBoardItem();
            if (!spawned) break;
            spawnedItems.push(spawned);
          }
          if (this.pendingMimicSpawns && this.pendingMimicSpawns.length > 0) {
            const dueAmbushes = this.pendingMimicSpawns.splice(0, this.pendingMimicSpawns.length);
            for (let a = 0; a < dueAmbushes.length; a++) {
              const amb = dueAmbushes[a];
              const realNeeded = Math.max(0, (amb.realCount || 2) - spawnedItems.length);
              const excludeKeys = new Set();
              for (let rIdx = 0; rIdx < realNeeded; rIdx++) {
                const dropReals = this._findRandomMimicDropCells(amb.owner, 1, excludeKeys, false);
                if (dropReals.length === 0) break;
                const rp = dropReals[0];
                excludeKeys.add(rp.r * this.boardSize + rp.c);
                const newReal = { id: this.nextItemId++, r: rp.r, c: rp.c, spawnedAtMove: this.moveCount };
                this.boardItems.push(newReal);
                spawnedItems.push(newReal);
              }
              const dropMimics = this._findRandomMimicDropCells(amb.owner, amb.mimicCount || 2, excludeKeys, true);
              if (!this.mimicBoxes) this.mimicBoxes = [];
              for (let mIdx = 0; mIdx < dropMimics.length; mIdx++) {
                const mp = dropMimics[mIdx];
                this.mimicBoxes.push({
                  id: this.nextMimicBoxId++,
                  r: mp.r,
                  c: mp.c,
                  owner: amb.owner,
                  turnsLeft: MIMIC_BOX_TURNS,
                  groupId: amb.groupId,
                  linkedFakeId: amb.linkedFakeId || null,
                  overclocked: true,
                  createdTurn: this.moveCount
                });
              }
              if (amb.linkedFakeId && Array.isArray(this.fakeStones)) {
                const lf = this.fakeStones.find((f) => f && f.id === amb.linkedFakeId);
                if (lf) lf.turnsLeft = Math.max(lf.turnsLeft, MIMIC_BOX_TURNS);
              }
              this._addLog(
                'item',
                `⚡[강화] [미믹 상자 👾] 정기 스폰 턴 발동! 진짜 ? 상자 ${amb.realCount || 2}개 중첩 + 미믹 상자 ${dropMimics.length}개 동시 출현!`,
                { player: amb.owner, secretOwnerOnly: true }
              );
            }
          }
        }
        if (mapEvent && Array.isArray(mapEvent.bonusItems) && mapEvent.bonusItems.length > 0) {
          for (let k = 0; k < mapEvent.bonusItems.length; k++) {
            spawnedItems.push(mapEvent.bonusItems[k]);
          }
        }
        spawnedItem = spawnedItems[0] || null;
        if (itemEvent && spawnedItem) {
          itemEvent.spawnedItem = spawnedItem;
        }

        this.turnsUntilShrink = this.canShrinkSafeZone()
          ? SHRINK_INTERVAL - (this.moveCount % SHRINK_INTERVAL)
          : null;

        this.criticalThreats = [];
        this.criticalThreatLines = [];
      } else {
        this.turnsUntilShrink = null;
        this._updateMapCountdowns();
      }

      let nextPlayer = this.getNextPlayer(player);
      const skippedTurnPlayers = [];
      if (this.isBalanceActive() && this.skipNextTurnPlayers) {
        let guard = 0;
        while (this.skipNextTurnPlayers[nextPlayer] && guard < this.playerCount) {
          this.skipNextTurnPlayers[nextPlayer] = false;
          skippedTurnPlayers.push(nextPlayer);
          this._addLog(
            'item',
            `⏸️ [과부하 도약 휴식] ${this.formatPlayerTag(nextPlayer)} 이번 차례 자동 휴식! 다음 플레이어로 넘어갑니다.`,
            { player: nextPlayer }
          );
          nextPlayer = this.getNextPlayer(nextPlayer);
          guard++;
        }
      }
      this.currentPlayer = nextPlayer;
      this._pruneInvalidForcedTargets();

      if (this.isBalanceActive()) {
        // Check broken crowns and tick surviving crown countdowns right as nextPlayer's turn begins
        this._checkCrownIntegrity(0, nextPlayer, false);
        this._tickCrownStones(nextPlayer);
        if (this.pendingBonusPlacements && this.getValidBonusPlacementTargets().length === 0) {
          this.pendingBonusPlacements = null;
          this.bonusPlacementQueue = [];
        }
      }

      if (this.isBalanceActive()) {
        if (this._countSafeZoneEmptyCells() === 0) {
          this._resolveSpaceExhaustion();
          this.criticalThreats = [];
          this.criticalThreatLines = [];
          if (this.winner) {
            this._addLog('system', `🏆 빈칸 소진! ${this.formatPlayerTag(this.winner)} 판정승`, {
              player: this.winner
            });
          } else {
            this._addLog('system', '🤝 빈칸이 없어 무승부 종료');
          }
            return {
              ok: true,
              move: moveRecord,
              gameOver: true,
              winner: this.winner,
              winType: this.winType,
              winningLine: null,
              winningLines: null,
              decisionDetail: this.decisionDetail,
              penaltyPlayer: null,
              shrinkEvent,
              mapEvent,
              itemEvent,
              acquiredItem,
              spawnedItem,
              spawnedItems,
              overclockMutations,
              bombExplosions,
              thunderCloudStrikes,
              mineExplosion,
              mutantSpawned,
              mutantShifts,
              expiredTempStones,
              crownEvents: this._flushCrownEvents(),
              skippedTurnPlayers,
              awaitingItemTarget: false
            };
          }
          // Guard against shrink + barrier/burned/lava/ownerZone trapping nextPlayer while empty cells still exist
          if (!this._hasAnyLegalMoveFor(nextPlayer)) {
            this.barriers = [];
            if (!this._hasAnyLegalMoveFor(nextPlayer)) {
              this.ownerZones = [];
              if (!this._hasAnyLegalMoveFor(nextPlayer)) {
                this.burnedCells = [];
                if (!this._hasAnyLegalMoveFor(nextPlayer) && this.mapState) {
                  this.mapState.lavaTiles = [];
                }
                if (!this._hasAnyLegalMoveFor(nextPlayer)) {
                  this.embers = [];
                }
                if (!this._hasAnyLegalMoveFor(nextPlayer) && this.mapState) {
                  this.mapState.fogGhostStones = [];
                }
                if (
                  this.getForcedTargetForPlayer(nextPlayer) &&
                  !this._hasAnyLegalMoveFor(nextPlayer)
                ) {
                  this.forcedTargets = (this.forcedTargets || []).filter((ft) => ft.targetPlayer !== nextPlayer);
                  this._syncLegacyForcedTarget();
                }
              }
            }
          }
        } else if (!this._hasAnyLegalMoveFor(nextPlayer)) {
          this.gameOver = true;
          this.winner = null;
          this.winType = 'draw';
          this.winningLine = null;
          this.winningLines = null;
          this._addLog('system', '🤝 둘 수 있는 빈칸이 없어 무승부 종료');
          return {
            ok: true,
            move: moveRecord,
            gameOver: true,
            winner: null,
            winType: 'draw',
            winningLine: null,
            winningLines: null,
            decisionDetail: null,
            penaltyPlayer: null,
            shrinkEvent,
            mapEvent,
            itemEvent,
            acquiredItem,
            spawnedItem,
            spawnedItems,
            overclockMutations,
            bombExplosions,
            mineExplosion,
            mutantSpawned: null,
            mutantShifts: [],
            expiredTempStones: [],
            crownEvents: this._flushCrownEvents(),
            skippedTurnPlayers,
            awaitingItemTarget: false
          };
        }

          return {
            ok: true,
            move: moveRecord,
            gameOver: false,
            winner: null,
            winType: null,
            winningLine: null,
            winningLines: null,
            decisionDetail: null,
            penaltyPlayer: null,
            shrinkEvent,
            mapEvent,
            itemEvent,
            acquiredItem,
            spawnedItem,
            spawnedItems,
            overclockMutations,
            bombExplosions,
            thunderCloudStrikes,
            emberStrikes,
            calamityStrikes,
            mineExplosion,
            mimicTrap,
            combatTriggers: carriedTriggers.concat(this._flushCombatTriggers()),
            traitEvents: carriedTraitEvents.concat(this._flushTraitEvents()),
            crownEvents: this._flushCrownEvents(),
            skippedTurnPlayers,
            mutantSpawned,
            mutantShifts,
            expiredTempStones,
            awaitingItemTarget: false
          };
        }

    placeStone(r, c, options = {}) {
      const check = this.canPlace(r, c);
      if (!check.ok) {
        return { ok: false, reason: check.reason };
      }

      this.undoStack.push(this.cloneState());
      this._turnCombatTriggers = [];
      this._turnTraitEvents = [];
      this.lastShrinkEvent = null;
      this.lastItemEvent = null;

      const player = this.currentPlayer;
      if (this.forcedTargets && this.forcedTargets.length > 0) {
        this.forcedTargets = this.forcedTargets.filter(
          (ft) => ft.targetPlayer !== player && !(ft.r === r && ft.c === c)
        );
      }
      this._syncLegacyForcedTarget();

      let pickedItem = null;
      if (this.isBalanceActive()) {
        const idx = this.boardItems.findIndex((it) => it.r === r && it.c === c);
        if (idx !== -1) {
          pickedItem = this.boardItems[idx];
          this.boardItems.splice(idx, 1);
        }
      }

      this.moveCount += 1;
      this.board[r][c] = player;
      this.turnPlaced[r][c] = this.moveCount;
      this.recordFogHiddenStone(r, c, player);
      if (this.ownerZones && this.ownerZones.length > 0) {
        this.ownerZones = this.ownerZones.filter((oz) => !(oz.r === r && oz.c === c));
      }

      // Passive Trait #5: speed_striker (<= 10s placement 3x -> random common item, max 2x)
      if (
        this.hasTrait(player, 'speed_striker') &&
        this.traitStates &&
        this.traitStates[player] &&
        options &&
        typeof options.elapsedSec === 'number' &&
        Number.isFinite(options.elapsedSec) &&
        options.elapsedSec >= 0 &&
        options.elapsedSec <= 10
      ) {
        const st = this.traitStates[player];
        if (st.fastRewardCount < 2) {
          st.fastMoveCount += 1;
          if (st.fastMoveCount >= 3) {
            st.fastMoveCount = 0;
            st.fastRewardCount += 1;
            this._grantTraitRewardItem(player, 'speed_striker', 'common');
          }
        }
      }

      const moveRecord = {
        r,
        c,
        player,
        moveNumber: this.moveCount
      };
      this.moveHistory.push(moveRecord);
      this.lastMove = moveRecord;

      const mimicTrap = this.isBalanceActive() ? this._triggerMimicBoxAt(r, c, player) : null;
      if (mimicTrap) {
        if (mimicTrap.winResult) {
          const wr = mimicTrap.winResult;
          this.gameOver = true;
          this._clearAllFogAndGhosts();
          this.winner = wr.winner;
          this.winType = wr.winType;
          this.winningLine = wr.winningLine;
          this.winningLines = wr.winningLines;
          this.decisionDetail = null;
          this.penaltyPlayer = null;
          this.criticalThreats = [];
          this.criticalThreatLines = [];
          this._addLog(
            'system',
            `🏆 미믹 함정 실체화로 ${this.formatPlayerTag(wr.winner)} ${wr.winType === 'double_four' ? '쌍4' : '5목'} 승리!`,
            { player: wr.winner }
          );
          return {
            ok: true,
            move: moveRecord,
            gameOver: true,
            winner: wr.winner,
            winType: wr.winType,
            winningLine: wr.winningLine,
            winningLines: wr.winningLines,
            decisionDetail: null,
            penaltyPlayer: null,
            shrinkEvent: null,
            itemEvent: null,
            acquiredItem: null,
            spawnedItem: null,
            mimicTrap,
            combatTriggers: this._flushCombatTriggers(),
            traitEvents: this._flushTraitEvents(),
            awaitingItemTarget: false
          };
        }
        return this._finishTurn(player, moveRecord, null, null, {
          mimicTrap,
          combatTriggers: this._flushCombatTriggers(),
          traitEvents: this._flushTraitEvents()
        });
      }

      const mineExplosion = this.isBalanceActive() ? this._triggerMineAt(r, c, player) : null;
      if (mineExplosion) {
        return this._finishTurn(player, moveRecord, null, null, {
          mineExplosion,
          combatTriggers: this._flushCombatTriggers(),
          traitEvents: this._flushTraitEvents()
        });
      }

      const winResult = this.checkWinAt(r, c, player);
      if (winResult.won) {
        const wt = winResult.isFourWin ? 'four' : 'five';
        this.gameOver = true;
        this._clearAllFogAndGhosts();
        this.winner = player;
        this.winType = wt;
        this.winningLine = winResult.line;
        this.winningLines = null;
        this.decisionDetail = null;
        this.penaltyPlayer = null;
        this.criticalThreats = [];
        this.criticalThreatLines = [];
        this._addLog('move', `#${this.moveCount} ${this.formatPlayerTag(player)} ${formatCoord(r, c)} 착수`, { player });
        this._addLog('system', `🏆 ${this.formatPlayerTag(player)} ${wt === 'four' ? '4목 각성' : '5목 완성'} 승리!`, { player });
        return {
          ok: true,
          move: moveRecord,
          gameOver: true,
          winner: player,
          winType: wt,
          winningLine: winResult.line,
          winningLines: null,
          decisionDetail: null,
          penaltyPlayer: null,
          shrinkEvent: null,
          itemEvent: null,
          acquiredItem: null,
          spawnedItem: null,
          traitEvents: this._flushTraitEvents(),
          awaitingItemTarget: false
        };
      }

      const doubleFourResult = this.checkDoubleFourAt(r, c, player);
      if (doubleFourResult.won) {
        this.gameOver = true;
        this._clearAllFogAndGhosts();
        this.winner = player;
        this.winType = 'double_four';
        this.winningLine = doubleFourResult.stones;
        this.winningLines = doubleFourResult.lines;
        this.decisionDetail = null;
        this.penaltyPlayer = null;
        this.criticalThreats = [];
        this.criticalThreatLines = [];
        this._addLog('move', `#${this.moveCount} ${this.formatPlayerTag(player)} ${formatCoord(r, c)} 착수`, { player });
        this._addLog('system', `🏆 ${this.formatPlayerTag(player)} 쌍4 승리!`, { player });
        return {
          ok: true,
          move: moveRecord,
          gameOver: true,
          winner: player,
          winType: 'double_four',
          winningLine: doubleFourResult.stones,
          winningLines: doubleFourResult.lines,
          decisionDetail: null,
          penaltyPlayer: null,
          shrinkEvent: null,
          itemEvent: null,
          acquiredItem: null,
          spawnedItem: null,
          traitEvents: this._flushTraitEvents(),
          awaitingItemTarget: false
        };
      }

      const inActiveFog = this.isInActiveFogZone(r, c);
      if (inActiveFog) {
        this._spawnFogGhostNear(r, c, player, this.moveCount);
      }
      if (pickedItem && this.isBalanceActive()) {
        const acq = this._grantBoardItemPickup(player, pickedItem, options);
        const selfTxt = `#${this.moveCount} ${this.formatPlayerTag(player)} ${formatCoord(r, c)} '?' 획득 → [${acq.meta.name} ${acq.meta.icon}] ${acq.slotNote}`;
        const pubTxt = inActiveFog
          ? `#${this.moveCount} ${this.formatPlayerTag(player)} 🌫️ 안개 구역 '?' 획득 → [${acq.meta.name} ${acq.meta.icon}] ${acq.slotNote}`
          : selfTxt;
        this._addLog(
          'item',
          pubTxt,
          inActiveFog ? { player, fogSelfText: selfTxt, fogCell: { r, c } } : { player }
        );
        return this._finishTurn(player, moveRecord, null, acq.acquiredItem, {
          traitEvents: this._flushTraitEvents()
        });
      }

      const selfMoveTxt = `#${this.moveCount} ${this.formatPlayerTag(player)} ${formatCoord(r, c)} 착수`;
      const pubMoveTxt = inActiveFog
        ? `#${this.moveCount} ${this.formatPlayerTag(player)} 🌫️ 안개 구역 어딘가에 착수`
        : selfMoveTxt;
      this._addLog(
        'move',
        pubMoveTxt,
        inActiveFog ? { player, fogSelfText: `${selfMoveTxt} (🌫️ 안개)`, fogCell: { r, c } } : { player }
      );
      return this._finishTurn(player, moveRecord, null, null, {
        traitEvents: this._flushTraitEvents()
      });
    }

    /** Rolls and grants a picked-up board '?' box into normal/overclock slots. */
    _grantBoardItemPickup(player, pickedItem, options = {}) {
      let itemType;
      let triggeredFirstRare = false;
      if (options.forcedItemType && ITEM_TYPES.includes(options.forcedItemType)) {
        itemType = options.forcedItemType;
      } else if (
        this.hasTrait(player, 'first_rare') &&
        this.traitStates &&
        this.traitStates[player] &&
        !this.traitStates[player].firstRareUsed
      ) {
        this.traitStates[player].firstRareUsed = true;
        itemType = this._rollUnlockedNonMythicItemType();
        triggeredFirstRare = true;
      } else if (Array.isArray(pickedItem.forcedTiers) && pickedItem.forcedTiers.length > 0) {
        const activeMapId = this.isMapActive() ? this.mapId : 'none';
        const pandoraPool = ITEM_TYPES.filter(
          (t) =>
            ITEM_META[t] &&
            pickedItem.forcedTiers.includes(ITEM_META[t].tier) &&
            (!ITEM_META[t].exclusiveMap || ITEM_META[t].exclusiveMap === activeMapId)
        );
        itemType = pandoraPool.length > 0
          ? pickWeightedByKey(pandoraPool, (t) => ITEM_DROP_WEIGHTS[t] || 1)
          : this.rollItemType();
      } else {
        itemType = this.rollItemType();
      }
      const meta = ITEM_META[itemType];
      const prevHeld = this.heldItems ? this.heldItems[player] : null;
      const prevOverclock = this.overclockItems ? this.overclockItems[player] : null;
      const isMythic = Boolean(meta && meta.tier === 'mythic');

      let acquiredSlot = 'normal';
      let replaced = false;
      let previousType = null;

      const firstRareNormalInstant = Boolean(triggeredFirstRare && !isMythic && prevOverclock);
      if (isMythic) {
        // Mythic items bypass overclock slot and replace normal slot if occupied
        replaced = Boolean(prevHeld);
        previousType = prevHeld ? prevHeld.type : null;
        this.heldItems[player] = { type: itemType, acquiredTurn: this.moveCount };
      } else if (triggeredFirstRare) {
        if (!prevOverclock) {
          // first_rare grants non-mythic item directly into overclock slot, immediately charged
          acquiredSlot = 'overclock';
          const chargeTurns = this.getOverclockChargeTurns(player);
          this.overclockItems[player] = {
            type: itemType,
            acquiredTurn: this.moveCount,
            insertedTurn: this.moveCount - chargeTurns,
            mutated: false
          };
        } else {
          // Overclock slot occupied -> grant into normal slot with instantOverclock flag
          replaced = Boolean(prevHeld);
          previousType = prevHeld ? prevHeld.type : null;
          this.heldItems[player] = {
            type: itemType,
            acquiredTurn: this.moveCount,
            instantOverclock: true
          };
        }
      } else if (!prevHeld) {
        this.heldItems[player] = { type: itemType, acquiredTurn: this.moveCount };
      } else if (!prevOverclock) {
        // Normal full & overclock empty -> auto-enter overclock slot
        acquiredSlot = 'overclock';
        this.overclockItems[player] = {
          type: itemType,
          acquiredTurn: this.moveCount,
          insertedTurn: this.moveCount,
          mutated: false
        };
      } else {
        // Both slots occupied -> keep locked overclock intact, replace normal slot
        replaced = true;
        previousType = prevHeld.type;
        this.heldItems[player] = { type: itemType, acquiredTurn: this.moveCount };
      }

      if (triggeredFirstRare && meta) {
        const slotDesc = acquiredSlot === 'overclock'
          ? '오버클럭 슬롯에 즉시 강화 완료'
          : '일반 슬롯(즉시 강화 적용)';
        const summary = `💎 [첫 상자 대박] 첫 ? 상자에서 [${meta.name} ${meta.icon}] ${slotDesc} 상태로 획득!`;
        this._addLog('item', `${this.formatPlayerTag(player)} ${summary}`, { player });
        this._pushTraitEvent({
          player,
          traitId: 'first_rare',
          rewardKind: 'item',
          itemType,
          slot: acquiredSlot,
          instantOverclock: firstRareNormalInstant,
          summary
        });
      }

      // Passive Trait #2: treasure_hunter (every 2nd '?' box -> bonus non-mythic item in empty slot, or +10s next turn)
      if (this.hasTrait(player, 'treasure_hunter') && this.traitStates && this.traitStates[player]) {
        this.traitStates[player].boxPickupCount += 1;
        if (this.traitStates[player].boxPickupCount % 2 === 0) {
          this._grantTraitRewardItem(player, 'treasure_hunter', 'unlocked_non_mythic');
        }
      }

      const acquiredItem = {
        player,
        type: itemType,
        slot: acquiredSlot,
        replaced,
        previousType,
        instantOverclock: firstRareNormalInstant
      };
      const prevName = previousType && ITEM_META[previousType] ? ITEM_META[previousType].name : '';
      let slotNote;
      if (triggeredFirstRare && acquiredSlot === 'overclock') {
        slotNote = '💎⚡ 오버클럭 슬롯 지급 (즉시 강화 완료!)';
      } else if (firstRareNormalInstant) {
        slotNote = replaced && prevName
          ? `💎⚡ 즉시 강화 적용 보관 (기존 [${prevName}] 교체)`
          : '💎⚡ 즉시 강화 적용 보관';
      } else {
        slotNote = acquiredSlot === 'overclock'
          ? '⚡오버클럭 슬롯 자동 진입 (반출 불가)'
          : (replaced && prevName ? `보관 (기존 [${prevName}] 교체)` : '보관');
      }
      return { acquiredItem, meta, slotNote };
    }

    undo(steps = 1) {
      if (this.undoStack.length === 0 || steps <= 0) {
        return false;
      }
      const actualSteps = Math.min(steps, this.undoStack.length);
      let snapshot = null;
      for (let i = 0; i < actualSteps; i++) {
        snapshot = this.undoStack.pop();
      }
      if (snapshot) {
        this.restoreState(snapshot);
        return true;
      }
      return false;
    }
  }

  // =========================================================================
  // AI Engine: Pattern Evaluator + Alpha-Beta (2P Minimax / 3P Paranoid)
  // =========================================================================

  const WIN_SCORE = 10000000;

  function createBlindAIView(game) {
    // Expose only publicly visible board state to AI (omit hidden target zone and shrink metadata)
    const blind = Object.create(OmokGame.prototype);
    blind.playerCount = game.playerCount;
    blind.renjuRule = game.renjuRule;
    blind.balanceRules = game.balanceRules;
    blind.boardSize = game.boardSize;
    blind.board = cloneGrid(game.board);
    blind.currentPlayer = game.currentPlayer;
    blind.turnDirection = game.turnDirection;
    blind.moveCount = game.moveCount;
    blind.gameOver = game.gameOver;
    blind.initialStones = game.initialStones
      ? game.initialStones.map((s) => ({ r: s.r, c: s.c, player: s.player }))
      : [];
    blind.barriers = game.barriers ? game.barriers.map((b) => ({ ...b })) : [];
    blind.walls = game.walls ? game.walls.map((w) => ({ ...w })) : [];
    blind.stoneImmunities = game.stoneImmunities
      ? game.stoneImmunities.map((s) => ({ ...s, effects: s.effects ? s.effects.slice() : null }))
      : [];
    blind.sanctuaries = game.sanctuaries ? game.sanctuaries.map((s) => ({ ...s })) : [];
    blind.ownerZones = game.ownerZones ? game.ownerZones.map((oz) => ({ ...oz })) : [];
    blind.bombs = game.bombs ? game.bombs.map((b) => ({ ...b })) : [];
    // Fog of war: AI only knows its own fake stones and mines
      blind.fakeStones = game.fakeStones
        ? game.fakeStones.filter((f) => f.owner === game.currentPlayer).map((f) => ({ ...f }))
        : [];
      blind.mines = game.mines
        ? game.mines.filter((m) => m.owner === game.currentPlayer).map((m) => ({ ...m }))
        : [];
      blind.lightningRods = game.lightningRods ? game.lightningRods.map((rod) => ({ ...rod })) : [];
      blind.lightningRod = blind.lightningRods.length > 0 ? { ...blind.lightningRods[0] } : null;
      blind.thunderClouds = game.thunderClouds ? game.thunderClouds.map((tc) => ({ ...tc })) : [];
      blind.anchorStones = game.anchorStones ? game.anchorStones.map((a) => ({ ...a })) : [];
      blind.timeLocks = game.timeLocks ? game.timeLocks.map((tl) => ({ ...tl })) : [];
      blind.guardianZones = game.guardianZones ? game.guardianZones.map((gz) => ({ ...gz })) : [];
      blind.thornStones = game.thornStones ? game.thornStones.map((ts) => ({ ...ts })) : [];
      blind.destroyedStoneHistory = game.destroyedStoneHistory ? game.destroyedStoneHistory.map((h) => ({ ...h })) : [];
      blind.chainedGroups = game.chainedGroups
        ? game.chainedGroups.map((g) => ({ ...g, cells: Array.isArray(g.cells) ? g.cells.map((pt) => ({ ...pt })) : [] }))
        : [];
      blind.embers = game.embers ? game.embers.map((em) => ({ ...em })) : [];
      blind.mimicBoxes = game.mimicBoxes
        ? game.mimicBoxes.filter((mb) => mb.owner === game.currentPlayer).map((mb) => ({ ...mb }))
        : [];
      blind.pendingMimicSpawns = game.pendingMimicSpawns
        ? game.pendingMimicSpawns.filter((pm) => pm.owner === game.currentPlayer).map((pm) => ({ ...pm }))
        : [];
      blind.calamityEffects = game.calamityEffects
        ? game.calamityEffects.map((ce) => ({ ...ce }))
        : [];
      blind.smokeZones = game.smokeZones ? game.smokeZones.map((sz) => ({ ...sz })) : [];
      blind.fogPeekPlayer = game.fogPeekPlayer ?? null;
    blind.heldItems = {
      [BLACK]: game.heldItems && game.heldItems[BLACK] ? { ...game.heldItems[BLACK] } : null,
      [WHITE]: game.heldItems && game.heldItems[WHITE] ? { ...game.heldItems[WHITE] } : null,
      [BLUE]: game.heldItems && game.heldItems[BLUE] ? { ...game.heldItems[BLUE] } : null
    };
    blind.overclockItems = {
      [BLACK]: game.overclockItems && game.overclockItems[BLACK] ? { ...game.overclockItems[BLACK] } : null,
      [WHITE]: game.overclockItems && game.overclockItems[WHITE] ? { ...game.overclockItems[WHITE] } : null,
      [BLUE]: game.overclockItems && game.overclockItems[BLUE] ? { ...game.overclockItems[BLUE] } : null
    };
    blind.recentUsedItems = game.recentUsedItems ? game.recentUsedItems.map((e) => ({ ...e })) : [];
    blind.forcedTargets = game.forcedTargets
      ? game.forcedTargets.map((ft) => ({ ...ft }))
      : (game.forcedTarget ? [{ ...game.forcedTarget }] : []);
    blind.forcedTarget = game.forcedTarget ? { ...game.forcedTarget } : null;
    blind.boardItems = game.boardItems ? game.boardItems.map((it) => ({ ...it })) : [];
    blind.mutantStones = game.mutantStones ? game.mutantStones.map((m) => ({ ...m })) : [];
    blind.tempStones = game.tempStones ? game.tempStones.map((t) => ({ ...t })) : [];
    blind.burnedCells = game.burnedCells ? game.burnedCells.map((b) => ({ ...b })) : [];
    blind.mapOption = game.mapOption || 'random';
    blind.mapId = game.mapId || 'none';
    blind.traitsEnabled = Boolean(game.traitsEnabled);
    blind.playerTraits = game.playerTraits ? { ...game.playerTraits } : { [BLACK]: null, [WHITE]: null, [BLUE]: null };
    blind.permanentFullImmunity = game.permanentFullImmunity ? game.permanentFullImmunity.map((p) => ({ ...p })) : [];
    blind.lastStandImmunityTurns = game.lastStandImmunityTurns ? { ...game.lastStandImmunityTurns } : { [BLACK]: 0, [WHITE]: 0, [BLUE]: 0 };
    blind.skipNextTurnPlayers = game.skipNextTurnPlayers ? { ...game.skipNextTurnPlayers } : { [BLACK]: false, [WHITE]: false, [BLUE]: false };
    blind.crownStones = game.crownStones ? game.crownStones.map((cs) => ({ ...cs })) : [];
    blind.crownStone = game.crownStone ? { ...game.crownStone } : null;
    blind.fourInARowWin = game.fourInARowWin ? { ...game.fourInARowWin } : { [BLACK]: false, [WHITE]: false, [BLUE]: false };
    blind.pendingBonusPlacements = game.pendingBonusPlacements ? { ...game.pendingBonusPlacements } : null;
    blind.mapState = game.mapState
      ? {
          forecast: game.mapState.forecast ? JSON.parse(JSON.stringify(game.mapState.forecast)) : null,
          sootMarks: (game.mapState.sootMarks || []).map((s) => ({ ...s })),
          fogZone: game.mapState.fogZone ? { ...game.mapState.fogZone } : null,
          fogHiddenStones: [],
          fogGhostStones: [],
          lavaTiles: (game.mapState.lavaTiles || []).map((l) => ({ ...l })),
          turnsUntilNextForecast: game.mapState.turnsUntilNextForecast ?? null,
          turnsUntilNextTrigger: game.mapState.turnsUntilNextTrigger ?? null
        }
      : {
          forecast: null,
          sootMarks: [],
          fogZone: null,
          fogHiddenStones: [],
          fogGhostStones: [],
          lavaTiles: [],
          turnsUntilNextForecast: null,
          turnsUntilNextTrigger: null
        };
    if (
      !game.gameOver &&
      ((blind.mapState.fogZone && blind.mapState.fogZone.turnsLeft > 0) ||
        (Array.isArray(blind.smokeZones) && blind.smokeZones.some((sz) => sz && sz.turnsLeft > 0))) &&
      game.mapState
    ) {
      const canSeeThroughFog = game.fogPeekPlayer === game.currentPlayer;
      const hiddenList = Array.isArray(game.mapState.fogHiddenStones) ? game.mapState.fogHiddenStones : [];
      const ghostList = Array.isArray(game.mapState.fogGhostStones) ? game.mapState.fogGhostStones : [];
      if (canSeeThroughFog) {
        blind.mapState.fogHiddenStones = hiddenList.map((f) => ({ ...f }));
        blind.mapState.fogGhostStones = ghostList.map((g) => ({
          ...g,
          sourceCell: g && g.sourceCell ? { ...g.sourceCell } : null
        }));
      } else {
        const fogMaskSet = new Set();
        const visibleHidden = [];
        for (let i = 0; i < hiddenList.length; i++) {
          const fs = hiddenList[i];
          if (!fs) continue;
          if (game.isFogStoneMaskedFor(fs, game.currentPlayer)) {
            fogMaskSet.add(fs.r * game.boardSize + fs.c);
            if (blind.board[fs.r]) {
              blind.board[fs.r][fs.c] = FOG_STONE;
            }
          } else {
            visibleHidden.push({ ...fs });
          }
        }
        const visibleGhosts = [];
        for (let i = 0; i < ghostList.length; i++) {
          const gh = ghostList[i];
          if (!gh) continue;
          if (game.isFogStoneMaskedFor(gh, game.currentPlayer)) {
            fogMaskSet.add(gh.r * game.boardSize + gh.c);
            if (blind.board[gh.r]) {
              blind.board[gh.r][gh.c] = FOG_STONE;
            }
          } else {
            visibleGhosts.push({
              ...gh,
              sourceCell: gh.sourceCell ? { ...gh.sourceCell } : null
            });
          }
        }
        blind.mapState.fogHiddenStones = visibleHidden;
        blind.mapState.fogGhostStones = visibleGhosts;
        if (fogMaskSet.size > 0) {
          const keepVisibleToAI = (pt) => pt && !fogMaskSet.has(pt.r * game.boardSize + pt.c);
          blind.initialStones = (blind.initialStones || []).filter(keepVisibleToAI);
          blind.stoneImmunities = (blind.stoneImmunities || []).filter(keepVisibleToAI);
          blind.bombs = (blind.bombs || []).filter(keepVisibleToAI);
          blind.mutantStones = (blind.mutantStones || []).filter(keepVisibleToAI);
          blind.tempStones = (blind.tempStones || []).filter(keepVisibleToAI);
          blind.lightningRods = (blind.lightningRods || []).filter(keepVisibleToAI);
          blind.lightningRod = blind.lightningRods.length > 0 ? { ...blind.lightningRods[0] } : null;
          blind.anchorStones = (blind.anchorStones || []).filter(keepVisibleToAI);
          blind.timeLocks = (blind.timeLocks || []).filter(keepVisibleToAI);
          blind.guardianZones = (blind.guardianZones || []).filter(keepVisibleToAI);
          blind.thornStones = (blind.thornStones || []).filter(keepVisibleToAI);
          blind.crownStones = (blind.crownStones || []).filter(keepVisibleToAI);
          blind.crownStone = blind.crownStones.length > 0 ? { ...blind.crownStones[0] } : null;
          blind.fakeStones = (blind.fakeStones || []).filter(keepVisibleToAI);
          blind.permanentFullImmunity = (blind.permanentFullImmunity || []).filter(keepVisibleToAI);
        }
      }
    }
    blind.pendingItem = game.pendingItem
      ? {
          type: game.pendingItem.type,
          player: game.pendingItem.player,
          triggerPos: game.pendingItem.triggerPos ? { ...game.pendingItem.triggerPos } : null,
          step: game.pendingItem.step,
          selectedOwn: game.pendingItem.selectedOwn ? { ...game.pendingItem.selectedOwn } : null,
          selectedAnchor: game.pendingItem.selectedAnchor ? { ...game.pendingItem.selectedAnchor } : null,
          selectedFirstForce: game.pendingItem.selectedFirstForce
            ? { ...game.pendingItem.selectedFirstForce }
            : null,
          selectedFirstCell: game.pendingItem.selectedFirstCell
            ? { ...game.pendingItem.selectedFirstCell }
            : null,
          selectedTimeLockCells: Array.isArray(game.pendingItem.selectedTimeLockCells)
            ? game.pendingItem.selectedTimeLockCells.map((p) => ({ ...p }))
            : [],
          selectedChainCells: Array.isArray(game.pendingItem.selectedChainCells)
            ? game.pendingItem.selectedChainCells.map((p) => ({ ...p }))
            : [],
          selectedMimicCells: Array.isArray(game.pendingItem.selectedMimicCells)
            ? game.pendingItem.selectedMimicCells.map((p) => ({ ...p }))
            : [],
          isMimicFakeStep: Boolean(game.pendingItem.isMimicFakeStep),
          selectedSlideStone: game.pendingItem.selectedSlideStone
            ? { ...game.pendingItem.selectedSlideStone }
            : null,
          selectedSacrificeCells: Array.isArray(game.pendingItem.selectedSacrificeCells)
            ? game.pendingItem.selectedSacrificeCells.map((p) => ({ ...p }))
            : [],
          selectedProtectCells: Array.isArray(game.pendingItem.selectedProtectCells)
            ? game.pendingItem.selectedProtectCells.map((p) => ({ ...p }))
            : [],
          bloodOathStage: game.pendingItem.bloodOathStage || null,
          selectedAssassinateCells: Array.isArray(game.pendingItem.selectedAssassinateCells)
            ? game.pendingItem.selectedAssassinateCells.map((p) => ({ ...p }))
            : [],
          cataclysmShuffled: Boolean(game.pendingItem.cataclysmShuffled),
          cataclysmAnimatedInStep1: Boolean(game.pendingItem.cataclysmAnimatedInStep1),
          cataclysmCenter: game.pendingItem.cataclysmCenter ? { ...game.pendingItem.cataclysmCenter } : null,
          cataclysmMoves: Array.isArray(game.pendingItem.cataclysmMoves)
            ? game.pendingItem.cataclysmMoves.map((mv) => ({ from: { ...mv.from }, to: { ...mv.to }, stone: mv.stone }))
            : [],
          selectedNudgeStone: game.pendingItem.selectedNudgeStone ? { ...game.pendingItem.selectedNudgeStone } : null,
          selectedCenter: game.pendingItem.selectedCenter
            ? { ...game.pendingItem.selectedCenter }
            : null,
          selectedStone: game.pendingItem.selectedStone
            ? { ...game.pendingItem.selectedStone }
            : null,
          telekinesisMoves: Array.isArray(game.pendingItem.telekinesisMoves)
            ? game.pendingItem.telekinesisMoves.map((mv) => ({
                from: { ...mv.from },
                to: { ...mv.to },
                stone: mv.stone
              }))
            : [],
          validTargets: (game.pendingItem.validTargets || []).map((t) => ({ ...t })),
          stepOptions: Array.isArray(game.pendingItem.stepOptions)
            ? game.pendingItem.stepOptions.map((o) => ({ ...o }))
            : null,
          fromHeld: Boolean(game.pendingItem.fromHeld),
          sourceSlot: game.pendingItem.sourceSlot || 'normal',
          overclocked: Boolean(game.pendingItem.overclocked),
          bonusFreeAction: Boolean(game.pendingItem.bonusFreeAction),
          copiedFrom: game.pendingItem.copiedFrom || null,
          stolenFrom: game.pendingItem.stolenFrom ? { ...game.pendingItem.stolenFrom } : null,
          stolenFallback: Boolean(game.pendingItem.stolenFallback)
        }
      : null;
    blind.safeZone = game.safeZone
      ? {
          minRow: game.safeZone.minRow,
          maxRow: game.safeZone.maxRow,
          minCol: game.safeZone.minCol,
          maxCol: game.safeZone.maxCol
        }
      : {
          minRow: 0,
          maxRow: game.boardSize - 1,
          minCol: 0,
          maxCol: game.boardSize - 1
        };
    return blind;
  }

  function getSafeZoneBounds(game) {
    if (game.isBalanceActive && game.isBalanceActive()) {
      return game.safeZone;
    }
    const maxIdx = game.boardSize - 1;
    return { minRow: 0, maxRow: maxIdx, minCol: 0, maxCol: maxIdx };
  }

  function inZone(zone, r, c) {
    return r >= zone.minRow && r <= zone.maxRow && c >= zone.minCol && c <= zone.maxCol;
  }

  function cellMatchesPlayer(cellValue, player, balanceActive) {
    return cellValue === player || (balanceActive && cellValue === JOKER);
  }

  function checkQuickWinAt(board, zone, r, c, player, exactFiveOnly, balanceActive) {
    for (let d = 0; d < DIRECTIONS.length; d++) {
      const [dr, dc] = DIRECTIONS[d];
      let count = 1;
      let rr = r - dr;
      let cc = c - dc;
      while (inZone(zone, rr, cc) && cellMatchesPlayer(board[rr][cc], player, balanceActive)) {
        count++;
        rr -= dr;
        cc -= dc;
      }
      rr = r + dr;
      cc = c + dc;
      while (inZone(zone, rr, cc) && cellMatchesPlayer(board[rr][cc], player, balanceActive)) {
        count++;
        rr += dr;
        cc += dc;
      }
      if (exactFiveOnly ? count === 5 : count >= 5) {
        return true;
      }
    }
    return false;
  }

  function checkQuickDoubleFourAt(board, zone, r, c, player) {
    let fourAxes = 0;
    for (let d = 0; d < DIRECTIONS.length; d++) {
      const [dr, dc] = DIRECTIONS[d];
      let hasThreat = false;
      for (let offset = -4; offset <= 4; offset++) {
        if (offset === 0) continue;
        const er = r + dr * offset;
        const ec = c + dc * offset;
        if (!inZone(zone, er, ec) || board[er][ec] !== EMPTY) continue;

        board[er][ec] = player;
        let count = 1;
        let rr = r - dr;
        let cc = c - dc;
        while (inZone(zone, rr, cc) && cellMatchesPlayer(board[rr][cc], player, true)) {
          count++;
          rr -= dr;
          cc -= dc;
        }
        rr = r + dr;
        cc = c + dc;
        while (inZone(zone, rr, cc) && cellMatchesPlayer(board[rr][cc], player, true)) {
          count++;
          rr += dr;
          cc += dc;
        }
        board[er][ec] = EMPTY;

        if (count >= 5) {
          hasThreat = true;
          break;
        }
      }
      if (hasThreat) {
        fourAxes++;
        if (fourAxes >= 2) return true;
      }
    }
    return false;
  }

  function scorePointForPlayer(board, zone, r, c, player, exactFiveOnly, balanceActive) {
    let score = 0;
    const saved = board[r][c];
    board[r][c] = player;
    let fourThreatAxes = 0;

    for (let d = 0; d < DIRECTIONS.length; d++) {
      const [dr, dc] = DIRECTIONS[d];
      let count = 1;
      let openEnds = 0;

      let rr = r - dr;
      let cc = c - dc;
      while (inZone(zone, rr, cc) && cellMatchesPlayer(board[rr][cc], player, balanceActive)) {
        count++;
        rr -= dr;
        cc -= dc;
      }
      if (inZone(zone, rr, cc) && board[rr][cc] === EMPTY) {
        openEnds++;
      }

      rr = r + dr;
      cc = c + dc;
      while (inZone(zone, rr, cc) && cellMatchesPlayer(board[rr][cc], player, balanceActive)) {
        count++;
        rr += dr;
        cc += dc;
      }
      if (inZone(zone, rr, cc) && board[rr][cc] === EMPTY) {
        openEnds++;
      }

      if (exactFiveOnly ? count === 5 : count >= 5) {
        score += 500000;
      } else if (exactFiveOnly && count >= 6) {
        score -= 1000;
      } else if (count === 4) {
        if (openEnds >= 1) fourThreatAxes++;
        score += openEnds === 2 ? 45000 : (openEnds === 1 ? 6500 : 120);
      } else if (count === 3) {
        score += openEnds === 2 ? 3200 : (openEnds === 1 ? 350 : 30);
      } else if (count === 2) {
        score += openEnds === 2 ? 160 : (openEnds === 1 ? 35 : 5);
      } else {
        score += openEnds === 2 ? 18 : (openEnds === 1 ? 4 : 0);
      }
    }

    if (balanceActive && fourThreatAxes >= 2) {
      score += 420000;
    }

    board[r][c] = saved;
    return score;
  }

  function isLegalCandidate(game, r, c, player) {
    if (!game.isInSafeZone(r, c) || game.board[r][c] !== EMPTY) return false;
    if (game.isBarrier && game.isBarrier(r, c)) return false;
    if (game.isBurned && game.isBurned(r, c)) return false;
    if (game.isBlockedByOwnerZone && game.isBlockedByOwnerZone(r, c, player)) return false;
    if (game.getForcedTargetForPlayer) {
      const myForced = game.getForcedTargetForPlayer(player);
      if (myForced && (r !== myForced.r || c !== myForced.c)) {
        return false;
      }
      if (
        !myForced &&
        game.forcedTargets &&
        game.forcedTargets.some((ft) => ft.r === r && ft.c === c && ft.targetPlayer !== player)
      ) {
        return false;
      }
    } else if (
      game.forcedTarget &&
      game.forcedTarget.targetPlayer === player &&
      (r !== game.forcedTarget.r || c !== game.forcedTarget.c)
    ) {
      return false;
    }
    if (game.playerCount === 2 && game.renjuRule && player === BLACK) {
      const prevPlayer = game.currentPlayer;
      game.currentPlayer = BLACK;
      const forbidden = game.isForbiddenMove(r, c).forbidden;
      game.currentPlayer = prevPlayer;
      if (forbidden) return false;
    }
    return true;
  }

  function getCandidateMoves(game, player, maxCandidates) {
    const size = game.boardSize;
    const zone = getSafeZoneBounds(game);
    const board = game.board;
    const boardCenter = (size - 1) / 2;
    const balanceActive = Boolean(game.isBalanceActive && game.isBalanceActive());
    const centerWeight = balanceActive ? 0.1 : 1.5;
    const players = game.getPlayers();
    const candidates = [];
    const seen = new Uint8Array(size * size);

    for (let r = zone.minRow; r <= zone.maxRow; r++) {
      for (let c = zone.minCol; c <= zone.maxCol; c++) {
        if (board[r][c] === EMPTY) continue;
        const rMin = Math.max(zone.minRow, r - 2);
        const rMax = Math.min(zone.maxRow, r + 2);
        const cMin = Math.max(zone.minCol, c - 2);
        const cMax = Math.min(zone.maxCol, c + 2);
        for (let rr = rMin; rr <= rMax; rr++) {
          for (let cc = cMin; cc <= cMax; cc++) {
            const idx = rr * size + cc;
            if (seen[idx] || board[rr][cc] !== EMPTY) continue;
            seen[idx] = 1;

            if (!isLegalCandidate(game, rr, cc, player)) continue;

            const selfExact = game.playerCount === 2 && game.renjuRule && player === BLACK;
            const attack = scorePointForPlayer(board, zone, rr, cc, player, selfExact, balanceActive);
            let defense = 0;
            for (let p = 0; p < players.length; p++) {
              const opp = players[p];
              if (opp === player) continue;
              const oppExact = game.playerCount === 2 && game.renjuRule && opp === BLACK;
              const dScore = scorePointForPlayer(board, zone, rr, cc, opp, oppExact, balanceActive);
              if (dScore > defense) defense = dScore;
            }
            const centerBonus = (size - Math.abs(rr - boardCenter) - Math.abs(cc - boardCenter)) * centerWeight;
            candidates.push({
              r: rr,
              c: cc,
              heuristic: attack * 1.08 + defense * 0.98 + centerBonus,
              attack,
              defense
            });
          }
        }
      }
    }

    if (candidates.length === 0) {
      const mid = Math.floor(size / 2);
      if (isLegalCandidate(game, mid, mid, player)) {
        return [{ r: mid, c: mid, heuristic: 100, attack: 0, defense: 0 }];
      }
      for (let r = zone.minRow; r <= zone.maxRow; r++) {
        for (let c = zone.minCol; c <= zone.maxCol; c++) {
          if (isLegalCandidate(game, r, c, player)) {
            candidates.push({ r, c, heuristic: 1, attack: 0, defense: 0 });
          }
        }
      }
      // Shuffle legal fallback cells so AI does not favor top-left over other safe cells
      for (let i = candidates.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = candidates[i];
        candidates[i] = candidates[j];
        candidates[j] = tmp;
      }
      if (maxCandidates && candidates.length > maxCandidates) {
        candidates.length = maxCandidates;
      }
      return candidates;
    }

    candidates.sort((a, b) => b.heuristic - a.heuristic);
    if (maxCandidates && candidates.length > maxCandidates) {
      candidates.length = maxCandidates;
    }
    return candidates;
  }

  function findWinningMovesForPlayer(game, player, candidates) {
    const zone = getSafeZoneBounds(game);
    const board = game.board;
    const exactFiveOnly = game.playerCount === 2 && game.renjuRule && player === BLACK;
    const balanceActive = Boolean(game.isBalanceActive && game.isBalanceActive());
    const fiveWins = [];
    const doubleFourWins = [];

    for (let i = 0; i < candidates.length; i++) {
      const { r, c } = candidates[i];
      if (!inZone(zone, r, c) || board[r][c] !== EMPTY) continue;
      if (exactFiveOnly && !isLegalCandidate(game, r, c, player)) continue;
      board[r][c] = player;
      if (checkQuickWinAt(board, zone, r, c, player, exactFiveOnly, balanceActive)) {
        fiveWins.push({ r, c });
      } else if (balanceActive && checkQuickDoubleFourAt(board, zone, r, c, player)) {
        doubleFourWins.push({ r, c });
      }
      board[r][c] = EMPTY;
    }
    return fiveWins.length > 0 ? fiveWins : doubleFourWins;
  }

  function scoreLineSegment(board, startR, startC, dr, dc, len, playerCount, nextTurnPlayer, balanceActive) {
    const scores = new Float64Array(playerCount + 1);

    // Scan contiguous runs and 1-gap windows per player along this line
    for (let player = 1; player <= playerCount; player++) {
      let idx = 0;
      while (idx < len) {
        const r = startR + dr * idx;
        const c = startC + dc * idx;
        if (!cellMatchesPlayer(board[r][c], player, balanceActive)) {
          idx++;
          continue;
        }

        let hasOwnStone = board[r][c] === player;
        let runEnd = idx;
        while (runEnd + 1 < len) {
          const nr = startR + dr * (runEnd + 1);
          const nc = startC + dc * (runEnd + 1);
          const nv = board[nr][nc];
          if (!cellMatchesPlayer(nv, player, balanceActive)) break;
          if (nv === player) hasOwnStone = true;
          runEnd++;
        }

        const runLen = runEnd - idx + 1;

        // Check free span available around the run (stones + empty)
        let leftFree = 0;
        let p = idx - 1;
        while (p >= 0) {
          const pr = startR + dr * p;
          const pc = startC + dc * p;
          const pv = board[pr][pc];
          if (pv !== EMPTY && !cellMatchesPlayer(pv, player, balanceActive)) break;
          leftFree++;
          if (leftFree >= 5) break;
          p--;
        }

        let rightFree = 0;
        p = runEnd + 1;
        while (p < len) {
          const pr = startR + dr * p;
          const pc = startC + dc * p;
          const pv = board[pr][pc];
          if (pv !== EMPTY && !cellMatchesPlayer(pv, player, balanceActive)) break;
          rightFree++;
          if (rightFree >= 5) break;
          p++;
        }

        const openLeft = idx > 0 && board[startR + dr * (idx - 1)][startC + dc * (idx - 1)] === EMPTY;
        const openRight = runEnd + 1 < len && board[startR + dr * (runEnd + 1)][startC + dc * (runEnd + 1)] === EMPTY;
        const openEnds = (openLeft ? 1 : 0) + (openRight ? 1 : 0);
        const turnBoost = player === nextTurnPlayer ? 1.35 : 1.0;

        if (hasOwnStone) {
          if (runLen >= 5) {
            scores[player] += 1000000;
          } else if (runLen + leftFree + rightFree >= 5) {
            if (runLen === 4) {
              if (openEnds === 2) {
                scores[player] += 90000 * turnBoost;
              } else if (openEnds === 1) {
                scores[player] += 12000 * turnBoost;
              }
            } else if (runLen === 3) {
              if (openEnds === 2) {
                scores[player] += 4800 * turnBoost;
              } else if (openEnds === 1) {
                scores[player] += 450;
              }
            } else if (runLen === 2) {
              if (openEnds === 2) {
                scores[player] += 210;
              } else if (openEnds === 1) {
                scores[player] += 35;
              }
            } else if (runLen === 1 && openEnds === 2) {
              scores[player] += 8;
            }
          }
        }

        // Detect single-gap patterns starting right after this run (e.g., XX_X, XXX_X, X_XX, J_XX)
        if (openRight && runEnd + 2 < len) {
          const afterGapR = startR + dr * (runEnd + 2);
          const afterGapC = startC + dc * (runEnd + 2);
          const agVal = board[afterGapR][afterGapC];
          if (cellMatchesPlayer(agVal, player, balanceActive)) {
            let secondHasOwn = agVal === player;
            let secondEnd = runEnd + 2;
            while (secondEnd + 1 < len) {
              const nr = startR + dr * (secondEnd + 1);
              const nc = startC + dc * (secondEnd + 1);
              const nv = board[nr][nc];
              if (!cellMatchesPlayer(nv, player, balanceActive)) break;
              if (nv === player) secondHasOwn = true;
              secondEnd++;
            }
            if (hasOwnStone || secondHasOwn) {
              const secondLen = secondEnd - (runEnd + 2) + 1;
              const totalStones = runLen + secondLen;
              if (totalStones >= 4) {
                scores[player] += 10500 * turnBoost;
              } else if (totalStones === 3) {
                const farRightOpen = secondEnd + 1 < len &&
                  board[startR + dr * (secondEnd + 1)][startC + dc * (secondEnd + 1)] === EMPTY;
                if (openLeft && farRightOpen) {
                  scores[player] += 3400 * turnBoost;
                } else if (openLeft || farRightOpen) {
                  scores[player] += 320;
                }
              }
            }
          }
        }

        idx = runEnd + 1;
      }
    }

    return scores;
  }

  function evaluateBoard(game, rootPlayer, nextTurnPlayer) {
    const zone = getSafeZoneBounds(game);
    const board = game.board;
    const playerCount = game.playerCount;
    const balanceActive = Boolean(game.isBalanceActive && game.isBalanceActive());
    const totals = new Float64Array(playerCount + 1);
    const h = zone.maxRow - zone.minRow + 1;
    const w = zone.maxCol - zone.minCol + 1;

    function addLine(sr, sc, dr, dc, len) {
      if (len < 5) return;
      const lineScores = scoreLineSegment(board, sr, sc, dr, dc, len, playerCount, nextTurnPlayer, balanceActive);
      for (let p = 1; p <= playerCount; p++) {
        totals[p] += lineScores[p];
      }
    }

    // Rows and Columns inside current safeZone
    for (let r = zone.minRow; r <= zone.maxRow; r++) {
      addLine(r, zone.minCol, 0, 1, w);
    }
    for (let c = zone.minCol; c <= zone.maxCol; c++) {
      addLine(zone.minRow, c, 1, 0, h);
    }
    // Main diagonals (\) inside current safeZone
    for (let c = zone.minCol; c <= zone.maxCol - 4; c++) {
      addLine(zone.minRow, c, 1, 1, Math.min(h, zone.maxCol - c + 1));
    }
    for (let r = zone.minRow + 1; r <= zone.maxRow - 4; r++) {
      addLine(r, zone.minCol, 1, 1, Math.min(zone.maxRow - r + 1, w));
    }
    // Anti-diagonals (/) inside current safeZone
    for (let c = zone.minCol + 4; c <= zone.maxCol; c++) {
      addLine(zone.minRow, c, 1, -1, Math.min(h, c - zone.minCol + 1));
    }
    for (let r = zone.minRow + 1; r <= zone.maxRow - 4; r++) {
      addLine(r, zone.maxCol, 1, -1, Math.min(zone.maxRow - r + 1, w));
    }

    // Positional tie-breaker applies only outside 3P balance mode (no safeZone center drift)
    if (!balanceActive) {
      const boardCenter = (game.boardSize - 1) / 2;
      for (let r = zone.minRow; r <= zone.maxRow; r++) {
        for (let c = zone.minCol; c <= zone.maxCol; c++) {
          const p = board[r][c];
          if (p !== EMPTY && p !== JOKER) {
            totals[p] += Math.max(0, 6 - (Math.abs(r - boardCenter) + Math.abs(c - boardCenter)) * 0.4);
          }
        }
      }
    }

    const myScore = totals[rootPlayer];
    if (playerCount === 2) {
      const opp = rootPlayer === BLACK ? WHITE : BLACK;
      return myScore - totals[opp] * 1.05;
    }

    let maxOpp = 0;
    let sumOpp = 0;
    for (let p = 1; p <= 3; p++) {
      if (p === rootPlayer) continue;
      if (totals[p] > maxOpp) maxOpp = totals[p];
      sumOpp += totals[p];
    }
    const minOpp = sumOpp - maxOpp;
    return myScore - maxOpp * 1.08 - minOpp * 0.32;
  }

  function searchAlphaBeta(game, depth, ply, alpha, beta, turnPlayer, rootPlayer, maxCandidates, deadline) {
    if (depth <= 0 || Date.now() >= deadline) {
      return evaluateBoard(game, rootPlayer, turnPlayer);
    }

    const candidates = getCandidateMoves(game, turnPlayer, maxCandidates);
    if (candidates.length === 0) {
      return 0;
    }

    const isMaximizing = turnPlayer === rootPlayer;
    const nextPlayer = game.getNextPlayer(turnPlayer);
    const exactFiveOnly = game.playerCount === 2 && game.renjuRule && turnPlayer === BLACK;
    const balanceActive = Boolean(game.isBalanceActive && game.isBalanceActive());
    const zone = getSafeZoneBounds(game);

    if (isMaximizing) {
      let best = -Infinity;
      for (let i = 0; i < candidates.length; i++) {
        const { r, c } = candidates[i];
        game.board[r][c] = turnPlayer;
        let val;
        if (
          checkQuickWinAt(game.board, zone, r, c, turnPlayer, exactFiveOnly, balanceActive) ||
          (balanceActive && checkQuickDoubleFourAt(game.board, zone, r, c, turnPlayer))
        ) {
          val = WIN_SCORE - ply;
        } else {
          val = searchAlphaBeta(game, depth - 1, ply + 1, alpha, beta, nextPlayer, rootPlayer, maxCandidates, deadline);
        }
        game.board[r][c] = EMPTY;

        if (val > best) best = val;
        if (best > alpha) alpha = best;
        if (alpha >= beta || Date.now() >= deadline) break;
      }
      return best;
    }

    let best = Infinity;
    for (let i = 0; i < candidates.length; i++) {
      const { r, c } = candidates[i];
      game.board[r][c] = turnPlayer;
      let val;
      if (
        checkQuickWinAt(game.board, zone, r, c, turnPlayer, exactFiveOnly, balanceActive) ||
        (balanceActive && checkQuickDoubleFourAt(game.board, zone, r, c, turnPlayer))
      ) {
        val = -WIN_SCORE + ply;
      } else {
        val = searchAlphaBeta(game, depth - 1, ply + 1, alpha, beta, nextPlayer, rootPlayer, maxCandidates, deadline);
      }
      game.board[r][c] = EMPTY;

      if (val < best) best = val;
      if (best < beta) beta = best;
      if (alpha >= beta || Date.now() >= deadline) break;
    }
    return best;
  }

  function pickLegalOnRealGame(realGame, list) {
    if (!Array.isArray(list)) return null;
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      if (m && realGame.canPlace(m.r, m.c).ok) {
        return { r: m.r, c: m.c };
      }
    }
    return null;
  }

  function findAnyLegalMoveOnRealGame(realGame) {
    const sz = realGame.safeZone || { minRow: 0, maxRow: realGame.boardSize - 1, minCol: 0, maxCol: realGame.boardSize - 1 };
    for (let r = sz.minRow; r <= sz.maxRow; r++) {
      for (let c = sz.minCol; c <= sz.maxCol; c++) {
        if (realGame.canPlace(r, c).ok) return { r, c };
      }
    }
    return null;
  }

  function chooseAIMove(game, difficulty = 'medium') {
    if (!game || game.gameOver) return null;

    const blindGame = createBlindAIView(game);
    const config = DIFFICULTY_CONFIG[difficulty] || DIFFICULTY_CONFIG.medium;
    const rootPlayer = blindGame.currentPlayer;
    const size = blindGame.boardSize;

    // Respect forced target immediately if active for rootPlayer
    const rootForced = blindGame.getForcedTargetForPlayer
      ? blindGame.getForcedTargetForPlayer(rootPlayer)
      : (blindGame.forcedTarget && blindGame.forcedTarget.targetPlayer === rootPlayer ? blindGame.forcedTarget : null);
    if (rootForced) {
      if (isLegalCandidate(blindGame, rootForced.r, rootForced.c, rootPlayer) && game.canPlace(rootForced.r, rootForced.c).ok) {
        return { r: rootForced.r, c: rootForced.c };
      }
    }

    if (blindGame.moveCount === 0 && (!blindGame.initialStones || blindGame.initialStones.length === 0)) {
      const mid = Math.floor(size / 2);
      if (blindGame.canPlace(mid, mid).ok && game.canPlace(mid, mid).ok) {
        return { r: mid, c: mid };
      }
    }

    const candidates = getCandidateMoves(blindGame, rootPlayer, config.maxCandidates);
    if (candidates.length === 0) return findAnyLegalMoveOnRealGame(game);

    // 1. Immediate win check
    const immediateWins = findWinningMovesForPlayer(blindGame, rootPlayer, candidates);
    const legalImmediate = pickLegalOnRealGame(game, immediateWins);
    if (legalImmediate) {
      return legalImmediate;
    }

    // 2. Urgent 1-move defense check against opponents
    const players = blindGame.getPlayers();
    const nextOpp = blindGame.getNextPlayer(rootPlayer);
    const urgentBlocks = [];

    // Prioritize immediate next player first, then remaining opponents
    const orderedOpps = [nextOpp];
    for (let i = 0; i < players.length; i++) {
      if (players[i] !== rootPlayer && players[i] !== nextOpp) {
        orderedOpps.push(players[i]);
      }
    }

    for (let i = 0; i < orderedOpps.length; i++) {
      const opp = orderedOpps[i];
      const oppCandidates = getCandidateMoves(blindGame, opp, 24);
      const oppWins = findWinningMovesForPlayer(blindGame, opp, oppCandidates);
      for (let j = 0; j < oppWins.length; j++) {
        const w = oppWins[j];
        if (isLegalCandidate(blindGame, w.r, w.c, rootPlayer)) {
          urgentBlocks.push({ ...w, opp });
        }
      }
      if (urgentBlocks.length > 0 && opp === nextOpp) {
        break;
      }
    }

    // If only 1 critical spot must be blocked, play it immediately
    if (urgentBlocks.length === 1 && game.canPlace(urgentBlocks[0].r, urgentBlocks[0].c).ok) {
      return { r: urgentBlocks[0].r, c: urgentBlocks[0].c };
    }

    let searchPool = candidates;
    if (urgentBlocks.length > 1) {
      // Narrow search to blocking candidates so AI picks the best defensive spot
      const blockSet = new Map();
      for (let i = 0; i < urgentBlocks.length; i++) {
        const b = urgentBlocks[i];
        const key = `${b.r},${b.c}`;
        if (!blockSet.has(key)) {
          const found = candidates.find((c) => c.r === b.r && c.c === b.c);
          blockSet.set(key, found || { r: b.r, c: b.c, heuristic: 500000 });
        }
      }
      searchPool = Array.from(blockSet.values());
    }

    const depth = blindGame.playerCount === 3 ? config.depth3p : config.depth2p;
    const deadline = Date.now() + config.timeBudgetMs;
    const nextPlayer = blindGame.getNextPlayer(rootPlayer);

    const scoredMoves = [];
    let bestScore = -Infinity;

    for (let i = 0; i < searchPool.length; i++) {
      const cand = searchPool[i];
      blindGame.board[cand.r][cand.c] = rootPlayer;
      const val = searchAlphaBeta(
        blindGame,
        Math.max(0, depth - 1),
        1,
        bestScore === -Infinity ? -Infinity : bestScore - 1,
        Infinity,
        nextPlayer,
        rootPlayer,
        config.maxCandidates,
        deadline
      );
      blindGame.board[cand.r][cand.c] = EMPTY;

      const tieNoise = (Math.random() - 0.5) * 2;
      const finalScore = val + tieNoise;
      scoredMoves.push({ r: cand.r, c: cand.c, score: finalScore });
      if (finalScore > bestScore) {
        bestScore = finalScore;
      }
      if (Date.now() >= deadline && i >= 2) {
        break;
      }
    }

    scoredMoves.sort((a, b) => b.score - a.score);

    // Easy difficulty: inject mild variety among top 3 non-blunder moves
    if (config.randomness > 0 && scoredMoves.length > 1 && Math.random() < config.randomness) {
      const topCap = Math.min(3, scoredMoves.length);
      const acceptable = scoredMoves
        .slice(0, topCap)
        .filter((m) => m.score >= scoredMoves[0].score - 1200 && game.canPlace(m.r, m.c).ok);
      if (acceptable.length > 0) {
        const pick = acceptable[Math.floor(Math.random() * acceptable.length)];
        return { r: pick.r, c: pick.c };
      }
    }

    return pickLegalOnRealGame(game, scoredMoves) || findAnyLegalMoveOnRealGame(game);
  }

  function chooseAIItemAction(game, difficulty = 'medium') {
    if (!game || game.gameOver || !game.pendingItem) return null;

    const blindGame = createBlindAIView(game);
    const { type, player } = blindGame.pendingItem;
    const zone = getSafeZoneBounds(blindGame);
    const nextPlayer = blindGame.getNextPlayer(player);
    const players = blindGame.getPlayers();
    const isEasy = difficulty === 'easy';

    if (type === 'destroy_place') {
      const targets = blindGame.getValidItemTargets(type, player);
      if (targets.length === 0) return null;

      const scored = targets.map((t) => {
        const opp = blindGame.board[t.r][t.c];
        const saved = opp;
        blindGame.board[t.r][t.c] = EMPTY;
        const threatRemoved = scorePointForPlayer(blindGame.board, zone, t.r, t.c, opp, false, true);
        const attackGain = scorePointForPlayer(blindGame.board, zone, t.r, t.c, player, false, true);
        blindGame.board[t.r][t.c] = saved;
        return { r: t.r, c: t.c, h: threatRemoved * 1.15 + attackGain };
      });
      scored.sort((a, b) => b.h - a.h);

      if (isEasy) {
        const pick = scored[Math.floor(Math.random() * Math.min(3, scored.length))];
        return { r: pick.r, c: pick.c };
      }

      const topSlice = scored.slice(0, Math.min(6, scored.length));
      let best = topSlice[0];
      let bestEval = -Infinity;
      for (let i = 0; i < topSlice.length; i++) {
        const cand = topSlice[i];
        const prev = blindGame.board[cand.r][cand.c];
        blindGame.board[cand.r][cand.c] = player;
        const val = evaluateBoard(blindGame, player, nextPlayer);
        blindGame.board[cand.r][cand.c] = prev;
        if (val > bestEval) {
          bestEval = val;
          best = cand;
        }
      }
      return { r: best.r, c: best.c };
    }

    if (type === 'force_target') {
      const pickWorstForPlayer = (targetP, excludePt = null) => {
        const targets = blindGame.getValidItemTargets('force_target', player, null, {
          targetPlayer: targetP,
          exclude: excludePt
        });
        if (targets.length === 0) return null;
        const scored = targets.map((t) => {
          const oppGain = scorePointForPlayer(blindGame.board, zone, t.r, t.c, targetP, false, true);
          const selfLoss = scorePointForPlayer(blindGame.board, zone, t.r, t.c, player, false, true);
          return { r: t.r, c: t.c, badness: oppGain + selfLoss * 0.25 };
        });
        scored.sort((a, b) => a.badness - b.badness);
        const cap = isEasy ? Math.min(5, scored.length) : 1;
        const pick = scored[Math.floor(Math.random() * cap)];
        return { r: pick.r, c: pick.c };
      };

      const isOverclocked = Boolean(blindGame.pendingItem.overclocked);
      const next2 = blindGame.getNextPlayer(nextPlayer);
      if (isOverclocked && blindGame.pendingItem.step === 2 && blindGame.pendingItem.selectedFirstForce) {
        return pickWorstForPlayer(next2, blindGame.pendingItem.selectedFirstForce);
      }
      const first = pickWorstForPlayer(nextPlayer, null);
      if (!first) return null;
      if (isOverclocked && next2 !== player) {
        const second = pickWorstForPlayer(next2, first);
        if (second) {
          return { first, second };
        }
        return { first };
      }
      return first;
    }

    if (type === 'barrier_3x3') {
      const targets = blindGame.getValidItemTargets('barrier_3x3', player);
      if (targets.length === 0) return null;

      const scored = targets.map((center) => {
        let value = 0;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const rr = center.r + dr;
            const cc = center.c + dc;
            if (!inZone(zone, rr, cc) || blindGame.board[rr][cc] !== EMPTY || blindGame.isBarrier(rr, cc)) {
              continue;
            }
            let maxOpp = 0;
            for (let p = 0; p < players.length; p++) {
              const op = players[p];
              if (op === player) continue;
              const s = scorePointForPlayer(blindGame.board, zone, rr, cc, op, false, true);
              if (s > maxOpp) maxOpp = s;
            }
            const selfScore = scorePointForPlayer(blindGame.board, zone, rr, cc, player, false, true);
            value += maxOpp * 1.15 - selfScore * 0.35;
          }
        }
        return { r: center.r, c: center.c, value };
      });
      scored.sort((a, b) => b.value - a.value);

      const cap = isEasy ? Math.min(3, scored.length) : 1;
      const pick = scored[Math.floor(Math.random() * cap)];
      return { r: pick.r, c: pick.c };
    }

    if (type === 'swap') {
      const pairs = blindGame.getValidSwapPairs(player);
      if (pairs.length === 0) return null;

      const scored = pairs.map((pair) => {
        const opp = pair.opp.player;
        const ownAtOpp = scorePointForPlayer(blindGame.board, zone, pair.opp.r, pair.opp.c, player, false, true);
        const oppAtOpp = scorePointForPlayer(blindGame.board, zone, pair.opp.r, pair.opp.c, opp, false, true);
        const ownAtOwn = scorePointForPlayer(blindGame.board, zone, pair.own.r, pair.own.c, player, false, true);
        const oppAtOwn = scorePointForPlayer(blindGame.board, zone, pair.own.r, pair.own.c, opp, false, true);
        const h = (ownAtOpp + oppAtOpp) - (ownAtOwn + oppAtOwn);
        return { own: pair.own, opp: { r: pair.opp.r, c: pair.opp.c }, oppPlayer: opp, h };
      });
      scored.sort((a, b) => b.h - a.h);

      if (isEasy) {
        const pick = scored[Math.floor(Math.random() * Math.min(4, scored.length))];
        return { own: pick.own, opp: pick.opp };
      }

      const topSlice = scored.slice(0, Math.min(18, scored.length));
      let best = topSlice[0];
      let bestEval = -Infinity;
      for (let i = 0; i < topSlice.length; i++) {
        const cand = topSlice[i];
        blindGame.board[cand.own.r][cand.own.c] = cand.oppPlayer;
        blindGame.board[cand.opp.r][cand.opp.c] = player;
        const val = evaluateBoard(blindGame, player, nextPlayer);
        blindGame.board[cand.own.r][cand.own.c] = player;
        blindGame.board[cand.opp.r][cand.opp.c] = cand.oppPlayer;
        if (val > bestEval) {
          bestEval = val;
          best = cand;
        }
      }
      return { own: best.own, opp: best.opp };
    }

    if (type === 'temp_shield') {
      const targets = blindGame.getValidItemTargets('temp_shield', player);
      if (targets.length === 0) return null;

      const scored = targets.map((t) => {
        let maxOpp = 0;
        for (let p = 0; p < players.length; p++) {
          const op = players[p];
          if (op === player) continue;
          const s = scorePointForPlayer(blindGame.board, zone, t.r, t.c, op, false, true);
          if (s > maxOpp) maxOpp = s;
        }
        const selfScore = scorePointForPlayer(blindGame.board, zone, t.r, t.c, player, false, true);
        return { r: t.r, c: t.c, h: maxOpp * 1.3 + selfScore * 0.4 };
      });
      scored.sort((a, b) => b.h - a.h);

      if (isEasy) {
        const pick = scored[Math.floor(Math.random() * Math.min(3, scored.length))];
        return { r: pick.r, c: pick.c };
      }

      const topSlice = scored.slice(0, Math.min(6, scored.length));
      let best = topSlice[0];
      let bestEval = -Infinity;
      for (let i = 0; i < topSlice.length; i++) {
        const cand = topSlice[i];
        blindGame.board[cand.r][cand.c] = player;
        const val = evaluateBoard(blindGame, player, nextPlayer);
        blindGame.board[cand.r][cand.c] = EMPTY;
        if (val > bestEval) {
          bestEval = val;
          best = cand;
        }
      }
      return { r: best.r, c: best.c };
    }

    if (type === 'chain_infect') {
      const isOC = Boolean(blindGame.pendingItem.overclocked);
      const targets = blindGame.getValidItemTargets('chain_infect', player, null, { overclocked: isOC });
      if (targets.length === 0) return null;

      const scored = targets.map((t) => {
        const affected = blindGame.getChainInfectAffected(t.r, t.c, player, isOC);
        let oppValue = 0;
        let gainValue = 0;
        for (let i = 0; i < affected.length; i++) {
          const cell = affected[i];
          blindGame.board[cell.r][cell.c] = EMPTY;
          oppValue += scorePointForPlayer(blindGame.board, zone, cell.r, cell.c, cell.prevStone, false, true);
          gainValue += scorePointForPlayer(blindGame.board, zone, cell.r, cell.c, player, false, true);
          blindGame.board[cell.r][cell.c] = cell.prevStone;
        }
        return { r: t.r, c: t.c, affected, h: oppValue * 1.1 + gainValue + affected.length * 120 };
      });
      scored.sort((a, b) => b.h - a.h);

      if (isEasy) {
        const pick = scored[Math.floor(Math.random() * Math.min(3, scored.length))];
        return { r: pick.r, c: pick.c };
      }

      const topSlice = scored.slice(0, Math.min(6, scored.length));
      let best = topSlice[0];
      let bestEval = -Infinity;
      for (let i = 0; i < topSlice.length; i++) {
        const cand = topSlice[i];
        for (let j = 0; j < cand.affected.length; j++) {
          blindGame.board[cand.affected[j].r][cand.affected[j].c] = player;
        }
        const val = evaluateBoard(blindGame, player, nextPlayer);
        for (let j = 0; j < cand.affected.length; j++) {
          blindGame.board[cand.affected[j].r][cand.affected[j].c] = cand.affected[j].prevStone;
        }
        if (val > bestEval) {
          bestEval = val;
          best = cand;
        }
      }
      return { r: best.r, c: best.c };
    }

    if (type === 'line_laser') {
      const width = blindGame.pendingItem.overclocked ? 3 : 1;
      const candidates = [];
      const scoreLine = (anchor, axis) => {
        const rawCells = blindGame.getLaserLineCells(anchor.r, anchor.c, axis, width);
        if (rawCells.length === 0) return null;
        const cells = [];
        const seen = new Set();
        let oppCount = 0;
        let ownCount = 0;
        for (let i = 0; i < rawCells.length; i++) {
          const pt = rawCells[i];
          const k = pt.r * blindGame.boardSize + pt.c;
          if (seen.has(k)) continue;
          seen.add(k);
          const v = blindGame.board[pt.r][pt.c];
          if (v !== EMPTY && blindGame.isStoneImmuneTo(pt.r, pt.c, 'laser')) continue;
          cells.push(pt);
          if (v === EMPTY) continue;
          if (v === player) ownCount += 1;
          else if (v === JOKER) oppCount += 0.5;
          else oppCount += 1;
        }
        if (cells.length === 0) return null;
        return {
          anchor,
          axis,
          cells,
          h: oppCount * 1.4 - ownCount * 1.2 + (oppCount > 0 ? 0.1 : 0)
        };
      };

      if (blindGame.pendingItem.step === 2 && blindGame.pendingItem.selectedAnchor) {
        const anc = blindGame.pendingItem.selectedAnchor;
        for (let i = 0; i < LASER_AXES.length; i++) {
          const entry = scoreLine(anc, LASER_AXES[i].id);
          if (entry) candidates.push(entry);
        }
      } else {
        for (let r = zone.minRow; r <= zone.maxRow; r++) {
          const entry = scoreLine({ r, c: zone.minCol }, 'horizontal');
          if (entry) candidates.push(entry);
        }
        for (let c = zone.minCol; c <= zone.maxCol; c++) {
          const entry = scoreLine({ r: zone.minRow, c }, 'vertical');
          if (entry) candidates.push(entry);
        }
        const seenDiagDown = new Set();
        const seenDiagUp = new Set();
        for (let r = zone.minRow; r <= zone.maxRow; r++) {
          for (let c = zone.minCol; c <= zone.maxCol; c++) {
            if (blindGame.board[r][c] === EMPTY) continue;
            const kDown = r - c;
            if (!seenDiagDown.has(kDown)) {
              seenDiagDown.add(kDown);
              const entry = scoreLine({ r, c }, 'diag_down');
              if (entry) candidates.push(entry);
            }
            const kUp = r + c;
            if (!seenDiagUp.has(kUp)) {
              seenDiagUp.add(kUp);
              const entry = scoreLine({ r, c }, 'diag_up');
              if (entry) candidates.push(entry);
            }
          }
        }
        if (seenDiagDown.size === 0) {
          const entry = scoreLine({ r: zone.minRow, c: zone.minCol }, 'diag_down');
          if (entry) candidates.push(entry);
        }
        if (seenDiagUp.size === 0) {
          const entry = scoreLine({ r: zone.minRow, c: zone.maxCol }, 'diag_up');
          if (entry) candidates.push(entry);
        }
      }

      if (candidates.length === 0) return null;
      candidates.sort((a, b) => b.h - a.h);

      if (isEasy) {
        const pick = candidates[Math.floor(Math.random() * Math.min(3, candidates.length))];
        return { anchor: pick.anchor, axis: pick.axis };
      }

      const topSlice = candidates.slice(0, Math.min(8, candidates.length));
      let best = topSlice[0];
      let bestEval = -Infinity;
      for (let i = 0; i < topSlice.length; i++) {
        const cand = topSlice[i];
        const saved = new Array(cand.cells.length);
        for (let j = 0; j < cand.cells.length; j++) {
          const pt = cand.cells[j];
          saved[j] = blindGame.board[pt.r][pt.c];
          blindGame.board[pt.r][pt.c] = EMPTY;
        }
        const val = evaluateBoard(blindGame, player, nextPlayer);
        for (let j = 0; j < cand.cells.length; j++) {
          const pt = cand.cells[j];
          blindGame.board[pt.r][pt.c] = saved[j];
        }
        if (val > bestEval) {
          bestEval = val;
          best = cand;
        }
      }
      return { anchor: best.anchor, axis: best.axis };
    }

    if (type === 'shockwave') {
      const isOverclocked = Boolean(blindGame.pendingItem.overclocked);
      const radius = isOverclocked ? 2 : 1;
      const targets = blindGame.getValidItemTargets('shockwave', player, null, { overclocked: isOverclocked });
      if (targets.length === 0) return null;

      const scored = targets.map((t) => {
        const plan = blindGame._computeShockwavePlan(t.r, t.c, radius);
        let h = plan.length * 40;
        for (let i = 0; i < plan.length; i++) {
          const mv = plan[i];
          if (mv.stone === JOKER) continue;
          if (mv.stone === player) {
            h -= scorePointForPlayer(blindGame.board, zone, mv.from.r, mv.from.c, player, false, true) * 0.2;
          } else {
            h += scorePointForPlayer(blindGame.board, zone, mv.from.r, mv.from.c, mv.stone, false, true) * 1.1;
          }
          if (mv.leaped) h += 12;
        }
        return { r: t.r, c: t.c, plan, h };
      });
      scored.sort((a, b) => b.h - a.h);

      if (isEasy) {
        const pick = scored[Math.floor(Math.random() * Math.min(3, scored.length))];
        return { r: pick.r, c: pick.c };
      }

      const topSlice = scored.slice(0, Math.min(6, scored.length));
      let best = topSlice[0];
      let bestEval = -Infinity;
      for (let i = 0; i < topSlice.length; i++) {
        const cand = topSlice[i];
        const ops = cand.plan;
        for (let j = 0; j < ops.length; j++) {
          const op = ops[j];
          blindGame.board[op.to.r][op.to.c] = op.stone;
          blindGame.board[op.from.r][op.from.c] = EMPTY;
        }
        const val = evaluateBoard(blindGame, player, nextPlayer);
        for (let j = ops.length - 1; j >= 0; j--) {
          const op = ops[j];
          blindGame.board[op.from.r][op.from.c] = op.stone;
          blindGame.board[op.to.r][op.to.c] = EMPTY;
        }
        if (val > bestEval) {
          bestEval = val;
          best = cand;
        }
      }
      return { r: best.r, c: best.c };
    }

    if (type === 'stone_wall') {
      const isOC = Boolean(blindGame.pendingItem.overclocked);
      const needed = isOC ? 3 : 2;
      const preSelected = Array.isArray(blindGame.pendingItem.selectedWallCells)
        ? blindGame.pendingItem.selectedWallCells.slice()
        : [];
      const targets = blindGame.getValidItemTargets('stone_wall', player, null, {
        overclocked: isOC,
        excludeCells: preSelected
      });
      if (targets.length + preSelected.length < needed) return null;
      const scored = targets.map((pt) => {
        let oppBlock = 0;
        for (let p = 0; p < players.length; p++) {
          const op = players[p];
          if (op === player) continue;
          oppBlock += scorePointForPlayer(blindGame.board, zone, pt.r, pt.c, op, false, true);
        }
        const selfLoss = scorePointForPlayer(blindGame.board, zone, pt.r, pt.c, player, false, true);
        return { r: pt.r, c: pt.c, h: oppBlock * 1.15 - selfLoss * 0.4 };
      });
      scored.sort((a, b) => b.h - a.h);
      const picked = preSelected.map((p) => ({ r: p.r, c: p.c }));
      for (let i = 0; i < scored.length && picked.length < needed; i++) {
        picked.push({ r: scored[i].r, c: scored[i].c });
      }
      return picked.length === needed ? { cells: picked } : null;
    }

    if (type === 'sanctuary') {
      const targets = blindGame.getValidItemTargets('sanctuary', player);
      if (targets.length === 0) return null;
      let best = targets[0];
      let bestVal = -Infinity;
      for (let i = 0; i < targets.length; i++) {
        const pt = targets[i];
        const area = blindGame.getAreaCells(pt.r, pt.c, 3);
        let h = 0;
        for (let j = 0; j < area.length; j++) {
          const c = area[j];
          if (blindGame.board[c.r][c.c] === player) h += 120;
          if (blindGame.isBombStone(c.r, c.c)) h += 160;
        }
        if (h > bestVal) { bestVal = h; best = pt; }
      }
      return { r: best.r, c: best.c };
    }

    if (type === 'double_place') {
      const isOC = Boolean(blindGame.pendingItem.overclocked);
      const firsts = blindGame.pendingItem.step === 2 && blindGame.pendingItem.selectedFirstCell
        ? [blindGame.pendingItem.selectedFirstCell]
        : blindGame.getValidItemTargets('double_place', player, null, { overclocked: isOC });
      if (firsts.length === 0) return null;
      const scoredFirst = firsts.map((t) => {
        const atk = scorePointForPlayer(blindGame.board, zone, t.r, t.c, player, false, true);
        let def = 0;
        for (let p = 0; p < players.length; p++) {
          if (players[p] !== player) {
            def = Math.max(def, scorePointForPlayer(blindGame.board, zone, t.r, t.c, players[p], false, true));
          }
        }
        return { r: t.r, c: t.c, h: atk * 1.1 + def * 0.9 };
      });
      scoredFirst.sort((a, b) => b.h - a.h);
      const topFirst = scoredFirst.slice(0, Math.min(8, scoredFirst.length));
      for (let i = 0; i < topFirst.length; i++) {
        const fc = topFirst[i];
        const seconds = blindGame.getValidItemTargets('double_place', player, null, {
          overclocked: isOC,
          firstCell: { r: fc.r, c: fc.c }
        });
        if (seconds.length === 0) continue;
        let bestS = seconds[0];
        let bestSH = -Infinity;
        for (let j = 0; j < seconds.length; j++) {
          const s = seconds[j];
          const atk = scorePointForPlayer(blindGame.board, zone, s.r, s.c, player, false, true);
          let def = 0;
          for (let p = 0; p < players.length; p++) {
            if (players[p] !== player) {
              def = Math.max(def, scorePointForPlayer(blindGame.board, zone, s.r, s.c, players[p], false, true));
            }
          }
          const h = atk * 1.1 + def * 0.9;
          if (h > bestSH) { bestSH = h; bestS = s; }
        }
        return { first: { r: fc.r, c: fc.c }, second: { r: bestS.r, c: bestS.c } };
      }
      return null;
    }

    if (type === 'absolute_domain') {
      const targets = blindGame.getValidItemTargets('absolute_domain', player);
      if (targets.length === 0) return null;
      let best = targets[0];
      let bestVal = -Infinity;
      for (let i = 0; i < targets.length; i++) {
        const pt = targets[i];
        const area = blindGame.getAreaCells(pt.r, pt.c, 3);
        let h = 0;
        for (let j = 0; j < area.length; j++) {
          const c = area[j];
          const v = blindGame.board[c.r][c.c];
          if (v === player) h += 150;
          else if (v !== EMPTY && v !== JOKER && v !== WALL) h += 240;
          else if (v === EMPTY) h += 40;
        }
        if (h > bestVal) { bestVal = h; best = pt; }
      }
      return { r: best.r, c: best.c };
    }

    if (type === 'bomb_stone') {
      const targets = blindGame.getValidItemTargets('bomb_stone', player);
      if (targets.length === 0) return null;
      const areaSize = blindGame.pendingItem.overclocked ? 4 : 3;
      let best = targets[0];
      let bestVal = -Infinity;
      for (let i = 0; i < targets.length; i++) {
        const pt = targets[i];
        // Instant 5-in-a-row win check (allowed for bomb_stone!)
        blindGame.board[pt.r][pt.c] = player;
        const wins = blindGame.checkWinAt(pt.r, pt.c, player).won;
        blindGame.board[pt.r][pt.c] = EMPTY;
        if (wins) return { r: pt.r, c: pt.c };

        const area = blindGame.getAreaCells(pt.r, pt.c, areaSize);
        let oppCnt = 0;
        let ownCnt = 0;
        for (let j = 0; j < area.length; j++) {
          const c = area[j];
          const v = blindGame.board[c.r][c.c];
          if (v === player) ownCnt++;
          else if (v === BLACK || v === WHITE || v === BLUE) oppCnt++;
        }
        const h = oppCnt * 220 - ownCnt * 140 + scorePointForPlayer(blindGame.board, zone, pt.r, pt.c, player, false, true) * 0.05;
        if (h > bestVal) { bestVal = h; best = pt; }
      }
      return { r: best.r, c: best.c };
    }

    if (type === 'magnet_pull') {
      const isOC = Boolean(blindGame.pendingItem.overclocked);
      const radius = isOC ? 3 : 2;
      const targets = blindGame.getValidItemTargets('magnet_pull', player, null, { overclocked: isOC });
      if (targets.length === 0) return null;
      targets.sort((a, b) => (b.count || 0) - (a.count || 0));
      const topSlice = targets.slice(0, Math.min(8, targets.length));
      let best = topSlice[0];
      let bestEval = -Infinity;
      for (let i = 0; i < topSlice.length; i++) {
        const cand = topSlice[i];
        const plan = blindGame._computeMagnetPlan(cand.r, cand.c, radius);
        for (let j = 0; j < plan.length; j++) {
          blindGame.board[plan[j].to.r][plan[j].to.c] = plan[j].stone;
          blindGame.board[plan[j].from.r][plan[j].from.c] = EMPTY;
        }
        const val = evaluateBoard(blindGame, player, nextPlayer);
        for (let j = plan.length - 1; j >= 0; j--) {
          blindGame.board[plan[j].from.r][plan[j].from.c] = plan[j].stone;
          blindGame.board[plan[j].to.r][plan[j].to.c] = EMPTY;
        }
        if (val > bestEval) { bestEval = val; best = cand; }
      }
      return { r: best.r, c: best.c };
    }

    if (type === 'telekinesis') {
      const moves = Array.isArray(blindGame.pendingItem.telekinesisMoves)
        ? blindGame.pendingItem.telekinesisMoves.slice()
        : [];
      const maxTotal = isEasy ? 2 : 3;
      while (moves.length < maxTotal) {
        const stones = blindGame._getTelekinesisTargets(moves, null);
        if (stones.length === 0) break;
        // Prefer disrupting opponent stones
        const oppStones = stones.filter((s) => s.stone !== player);
        const pool = oppStones.length > 0 ? oppStones : stones;
        const picked = pool[Math.floor(Math.random() * Math.min(4, pool.length))];
        const dests = blindGame._getTelekinesisTargets(moves, picked);
        if (dests.length === 0) break;
        // Pick an edge/distant cell for opponent stones, or strong cell for own stone
        let chosenDest = dests[0];
        if (picked.stone !== player) {
          let bestBad = Infinity;
          const step = Math.max(1, Math.floor(dests.length / 16));
          for (let i = 0; i < dests.length; i += step) {
            const d = dests[i];
            const s = scorePointForPlayer(blindGame.board, zone, d.r, d.c, picked.stone, false, true);
            if (s < bestBad) { bestBad = s; chosenDest = d; }
          }
        } else {
          let bestGood = -Infinity;
          const step = Math.max(1, Math.floor(dests.length / 16));
          for (let i = 0; i < dests.length; i += step) {
            const d = dests[i];
            const s = scorePointForPlayer(blindGame.board, zone, d.r, d.c, player, false, true);
            if (s > bestGood) { bestGood = s; chosenDest = d; }
          }
        }
        moves.push({ from: { r: picked.r, c: picked.c }, to: { r: chosenDest.r, c: chosenDest.c }, stone: picked.stone });
      }
      return moves.length > 0 ? { moves } : null;
    }

    if (type === 'fake_stone') {
      const isOC = Boolean(blindGame.pendingItem.overclocked);
      const maxFakes = isOC ? 2 : 1;
      const fakeCells = Array.isArray(blindGame.pendingItem.selectedFakeCells)
        ? blindGame.pendingItem.selectedFakeCells.map((p) => ({ r: p.r, c: p.c }))
        : [];
      if (!blindGame.pendingItem.isRealStep) {
        while (fakeCells.length < maxFakes) {
          const fakeTargets = blindGame.getValidItemTargets('fake_stone', player, null, {
            overclocked: isOC,
            excludeList: fakeCells
          });
          if (fakeTargets.length === 0) break;
          let bestFake = fakeTargets[0];
          let bestScore = -Infinity;
          for (let i = 0; i < fakeTargets.length; i++) {
            const t = fakeTargets[i];
            let h = scorePointForPlayer(blindGame.board, zone, t.r, t.c, player, false, true) * 0.7;
            for (let p = 0; p < players.length; p++) {
              if (players[p] !== player) {
                h += scorePointForPlayer(blindGame.board, zone, t.r, t.c, players[p], false, true) * 0.6;
              }
            }
            if (h > bestScore) {
              bestScore = h;
              bestFake = { r: t.r, c: t.c };
            }
          }
          fakeCells.push(bestFake);
        }
      }
      if (fakeCells.length === 0) return null;
      const realTargets = blindGame.getValidItemTargets('fake_stone', player, null, {
        overclocked: isOC,
        realStep: true,
        excludeList: fakeCells
      });
      if (realTargets.length === 0) return null;
      let bestReal = realTargets[0];
      let bestRealScore = -Infinity;
      for (let i = 0; i < realTargets.length; i++) {
        const t = realTargets[i];
        let h = scorePointForPlayer(blindGame.board, zone, t.r, t.c, player, false, true);
        for (let p = 0; p < players.length; p++) {
          if (players[p] !== player) {
            h += scorePointForPlayer(blindGame.board, zone, t.r, t.c, players[p], false, true) * 0.85;
          }
        }
        if (h > bestRealScore) {
          bestRealScore = h;
          bestReal = { r: t.r, c: t.c };
        }
      }
      return { fakeCells, realCell: bestReal };
    }

    if (type === 'landmine' || type === 'drop_joker') {
      const isOC = Boolean(blindGame.pendingItem.overclocked);
      const targets = blindGame.getValidItemTargets(type, player, null, { overclocked: isOC });
      if (targets.length === 0) return null;
      const scored = targets.map((t) => {
        let h = scorePointForPlayer(blindGame.board, zone, t.r, t.c, player, false, true) * 0.7;
        for (let p = 0; p < players.length; p++) {
          if (players[p] !== player) {
            h += scorePointForPlayer(blindGame.board, zone, t.r, t.c, players[p], false, true) * (type === 'landmine' ? 1.4 : 0.6);
          }
        }
        return { r: t.r, c: t.c, h };
      });
      scored.sort((a, b) => b.h - a.h);
      const first = blindGame.pendingItem.step === 2 && blindGame.pendingItem.selectedFirstCell
        ? blindGame.pendingItem.selectedFirstCell
        : { r: scored[0].r, c: scored[0].c };
      if (isOC) {
        if (type === 'drop_joker') {
          return { cells: [first] };
        }
        const secondTargets = blindGame.getValidItemTargets(type, player, null, { overclocked: true, exclude: first });
        if (secondTargets.length > 0) {
          const second = secondTargets.find((s) => !(s.r === first.r && s.c === first.c)) || secondTargets[0];
          return { cells: [first, { r: second.r, c: second.c }] };
        }
        return { cells: [first] };
      }
      return first;
    }

    if (type === 'color_shuffle' || type === 'underdog_strike') {
      const isOC = Boolean(blindGame.pendingItem.overclocked);
      const targets = blindGame.getValidItemTargets(type, player, null, { overclocked: isOC });
      if (targets.length === 0) return null;
      const areaSize = isOC ? 4 : 3;
      const underdog = type === 'underdog_strike' ? blindGame.getUnderdogPlayer(player) : null;
      let best = targets[0];
      let bestVal = -Infinity;
      for (let i = 0; i < targets.length; i++) {
        const pt = targets[i];
        const area = blindGame.getAreaCells(pt.r, pt.c, areaSize);
        let oppCnt = 0;
        let ownCnt = 0;
        for (let j = 0; j < area.length; j++) {
          const v = blindGame.board[area[j].r][area[j].c];
          if (v === player) ownCnt++;
          else if (v === BLACK || v === WHITE || v === BLUE) oppCnt++;
        }
        const h = underdog === player ? (oppCnt * 220 + ownCnt * 20) : (oppCnt * 140 - ownCnt * 120);
        if (h > bestVal) { bestVal = h; best = pt; }
      }
      return { r: best.r, c: best.c };
    }

    if (type === 'enemy_of_enemy') {
      const targets = blindGame.getValidItemTargets('enemy_of_enemy', player);
      if (targets.length === 0) return null;
      let best = targets[0];
      let bestVal = -Infinity;
      for (let i = 0; i < targets.length; i++) {
        const t = targets[i];
        const h = scorePointForPlayer(blindGame.board, zone, t.r, t.c, t.fromPlayer, false, true);
        if (h > bestVal) { bestVal = h; best = t; }
      }
      return { r: best.r, c: best.c };
    }

    if (type === 'pandora_drop') {
      const targets = blindGame.getValidItemTargets('pandora_drop', player);
      if (targets.length === 0) return null;
      targets.sort((a, b) => (b.itemCount || 0) - (a.itemCount || 0));
      return { targetPlayer: targets[0].targetPlayer };
    }

    if (type === 'steal_item') {
      const targets = blindGame.getValidItemTargets('steal_item', player);
      if (targets.length === 0) return null;
      const pick = targets.find((t) => t.slot === 'overclock') || targets[0];
      return { targetPlayer: pick.targetPlayer, slot: pick.slot };
    }

    if (type === 'mirror_flip') {
      const targets = blindGame.getValidItemTargets('mirror_flip', player);
      if (targets.length === 0) return null;
      const center = blindGame.pendingItem.step === 2 && blindGame.pendingItem.selectedCenter
        ? blindGame.pendingItem.selectedCenter
        : targets[Math.floor(Math.random() * Math.min(4, targets.length))];
      const axis = blindGame._computeMirrorFlipPlan(center.r, center.c, 'horizontal').ok ? 'horizontal' : 'vertical';
      return { center: { r: center.r, c: center.c }, axis };
    }

    if (type === 'tricolor_cycle') {
      return { direction: Math.random() < 0.5 ? 'cw' : 'ccw' };
    }

    if (type === 'slot_shift') {
      const opts = blindGame.pendingItem && Array.isArray(blindGame.pendingItem.stepOptions)
        ? blindGame.pendingItem.stepOptions
        : [];
      if (opts.length === 0) return null;
      const nonKeep = opts.filter((o) => o.primary);
      const pool = nonKeep.length > 0 ? nonKeep : opts;
      const pick = pool[Math.floor(Math.random() * pool.length)];
      return { itemType: pick.itemType };
    }

    if (type === 'lightning_rod' || type === 'anchor_stone') {
      const targets = blindGame.getValidItemTargets(type, player);
      if (targets.length === 0) return null;
      const scored = targets.map((t) => {
        let h = scorePointForPlayer(blindGame.board, zone, t.r, t.c, player, false, true);
        for (let p = 0; p < players.length; p++) {
          if (players[p] !== player) {
            h += scorePointForPlayer(blindGame.board, zone, t.r, t.c, players[p], false, true) * (type === 'lightning_rod' ? 0.55 : 0.45);
          }
        }
        return { r: t.r, c: t.c, h };
      });
      scored.sort((a, b) => b.h - a.h);
      const cap = isEasy ? Math.min(4, scored.length) : 1;
      const pick = scored[Math.floor(Math.random() * cap)];
      return { r: pick.r, c: pick.c };
    }

    if (type === 'call_thundercloud') {
      const isOC = Boolean(blindGame.pendingItem.overclocked);
      const targets = blindGame.getValidItemTargets(type, player, null, { overclocked: isOC });
      if (targets.length === 0) return null;
      const maxChain = isOC ? 4 : 3;
      const scored = targets.map((t) => {
        const v = blindGame.board[t.r][t.c];
        let h = 0;
        // Estimate chain-lightning cluster size (4-dir connected opponent normal stones)
        const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
        const seen = new Set([t.r * blindGame.boardSize + t.c]);
        const q = [{ r: t.r, c: t.c }];
        let chainCount = 0;
        if (v !== EMPTY && v !== player && v !== JOKER && v !== WALL) {
          chainCount = 1;
          h += scorePointForPlayer(blindGame.board, zone, t.r, t.c, v, false, true) * 1.4;
        } else {
          for (let p = 0; p < players.length; p++) {
            if (players[p] !== player) {
              h += scorePointForPlayer(blindGame.board, zone, t.r, t.c, players[p], false, true) * 0.8;
            }
          }
        }
        let qi = 0;
        while (qi < q.length && chainCount < maxChain) {
          const cur = q[qi++];
          for (let i = 0; i < dirs.length && chainCount < maxChain; i++) {
            const nr = cur.r + dirs[i][0];
            const nc = cur.c + dirs[i][1];
            if (!inZone(zone, nr, nc)) continue;
            const k = nr * blindGame.boardSize + nc;
            if (seen.has(k)) continue;
            const nv = blindGame.board[nr][nc];
            if ((nv === BLACK || nv === WHITE || nv === BLUE) && nv !== player) {
              seen.add(k);
              q.push({ r: nr, c: nc });
              chainCount++;
              h += 28;
            }
          }
        }
        return { r: t.r, c: t.c, h };
      });
      scored.sort((a, b) => b.h - a.h);
      const cap = isEasy ? Math.min(4, scored.length) : 1;
      const pick = scored[Math.floor(Math.random() * cap)];
      return { r: pick.r, c: pick.c };
    }

    if (type === 'gust_blow') {
      const isOC = Boolean(blindGame.pendingItem.overclocked);
      const width = isOC ? 3 : 1;
      const targets = blindGame.getValidItemTargets(type, player, null, { overclocked: isOC });
      if (targets.length === 0) return null;
      if ((blindGame.pendingItem.step === 2 || blindGame.pendingItem.step === 3) && blindGame.pendingItem.selectedCenter) {
        const sc = blindGame.pendingItem.selectedCenter;
        const dirs = blindGame.pendingItem.selectedAxis === 'row'
          ? ['left', 'right']
          : (blindGame.pendingItem.selectedAxis === 'col' ? ['up', 'down'] : ['up', 'down', 'left', 'right']);
        for (let d = 0; d < dirs.length; d++) {
          if (blindGame._computeGustBlowPlan(sc.r, sc.c, dirs[d], width, player).ok) {
            return { center: sc, dir: dirs[d] };
          }
        }
        return null;
      }
      const scored = targets.map((t) => {
        const dList = Array.isArray(t.dirs) && t.dirs.length > 0 ? t.dirs : ['right'];
        let bestDir = dList[0];
        let bestMoved = -1;
        for (let i = 0; i < dList.length; i++) {
          const plan = blindGame._computeGustBlowPlan(t.r, t.c, dList[i], width, player);
          if (plan.ok && plan.moves.length > bestMoved) {
            bestMoved = plan.moves.length;
            bestDir = dList[i];
          }
        }
        return { center: { r: t.r, c: t.c }, dir: bestDir, h: bestMoved };
      });
      scored.sort((a, b) => b.h - a.h);
      const pick = scored[Math.floor(Math.random() * Math.min(3, scored.length))];
      return { center: pick.center, dir: pick.dir };
    }

    if (type === 'smoke_bomb') {
      const isOC = Boolean(blindGame.pendingItem.overclocked);
      const targets = blindGame.getValidItemTargets(type, player, null, { overclocked: isOC });
      if (targets.length === 0) return null;
      const areaSize = isOC ? 7 : 5;
      const scored = targets.map((t) => {
        const area = blindGame.getAreaCells(t.r, t.c, areaSize);
        let h = 0;
        for (let i = 0; i < area.length; i++) {
          h += scorePointForPlayer(blindGame.board, zone, area[i].r, area[i].c, player, false, true);
        }
        return { r: t.r, c: t.c, h };
      });
      scored.sort((a, b) => b.h - a.h);
      const pick = scored[Math.floor(Math.random() * Math.min(3, scored.length))];
      return { r: pick.r, c: pick.c };
    }

    if (type === 'fog_peek') {
      const isOC = Boolean(blindGame.pendingItem.overclocked);
      const targets = blindGame.getValidItemTargets(type, player, null, { overclocked: isOC });
      if (targets.length === 0) return null;
      const scored = targets.map((t) => ({
        r: t.r,
        c: t.c,
        h: scorePointForPlayer(blindGame.board, zone, t.r, t.c, player, false, true) +
           scorePointForPlayer(blindGame.board, zone, t.r, t.c, t.owner || nextPlayer, false, true)
      }));
      scored.sort((a, b) => b.h - a.h);
      return { r: scored[0].r, c: scored[0].c };
    }

    if (type === 'cool_lava') {
      const isOC = Boolean(blindGame.pendingItem.overclocked);
      const targets = blindGame.getValidItemTargets(type, player, null, { overclocked: isOC });
      if (targets.length === 0) return null;
      const scored = targets.map((t) => ({
        r: t.r,
        c: t.c,
        h: scorePointForPlayer(blindGame.board, zone, t.r, t.c, player, false, true)
      }));
      scored.sort((a, b) => b.h - a.h);
      const first = blindGame.pendingItem.step === 2 && blindGame.pendingItem.selectedFirstCell
        ? blindGame.pendingItem.selectedFirstCell
        : { r: scored[0].r, c: scored[0].c };
      if (isOC) {
        const second = scored.find((s) => !(s.r === first.r && s.c === first.c));
        return second ? { cells: [first, { r: second.r, c: second.c }] } : { cells: [first] };
      }
      return first;
    }

    if (type === 'open_fissure') {
      const isOC = Boolean(blindGame.pendingItem.overclocked);
      const targets = blindGame.getValidItemTargets(type, player, null, { overclocked: isOC });
      if (targets.length === 0) return null;
      const scored = targets.map((t) => {
        let oppVal = 0;
        let selfVal = 0;
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const rr = t.r + dr;
            const cc = t.c + dc;
            if (!inZone(zone, rr, cc)) continue;
            for (let p = 0; p < players.length; p++) {
              if (players[p] !== player) {
                oppVal += scorePointForPlayer(blindGame.board, zone, rr, cc, players[p], false, true);
              }
            }
            selfVal += scorePointForPlayer(blindGame.board, zone, rr, cc, player, false, true);
          }
        }
        return { r: t.r, c: t.c, h: oppVal - selfVal * 0.4 };
      });
      scored.sort((a, b) => b.h - a.h);
      const pick = scored[Math.floor(Math.random() * Math.min(3, scored.length))];
      return { r: pick.r, c: pick.c };
    }

    if (type === 'treasure_magnet') {
      const isOC = Boolean(blindGame.pendingItem.overclocked);
      const targets = blindGame.getValidItemTargets(type, player, null, { overclocked: isOC });
      if (targets.length === 0) return null;
      const first = blindGame.pendingItem.step === 2 && blindGame.pendingItem.selectedFirstCell
        ? blindGame.pendingItem.selectedFirstCell
        : { r: targets[0].r, c: targets[0].c };
      if (isOC && targets.length > 1) {
        const second = targets.find((s) => !(s.r === first.r && s.c === first.c));
        return second ? { cells: [first, { r: second.r, c: second.c }] } : { cells: [first] };
      }
      return first;
    }

    if (type === 'time_lock') {
      const isOC = Boolean(blindGame.pendingItem.overclocked);
      const maxPick = isOC ? 3 : 2;
      const targets = blindGame.getValidItemTargets('time_lock', player, null, { overclocked: isOC });
      if (targets.length === 0) return null;
      const scored = targets.map((t) => ({
        r: t.r,
        c: t.c,
        h: scorePointForPlayer(blindGame.board, zone, t.r, t.c, player, false, true) +
           (blindGame.isPermanentOldestExempt(t.r, t.c) ? -25 : 40)
      }));
      scored.sort((a, b) => b.h - a.h);
      return { cells: scored.slice(0, maxPick).map((s) => ({ r: s.r, c: s.c })) };
    }

    if (type === 'guardian_decoy' || type === 'thorn_stone') {
      const targets = blindGame.getValidItemTargets(type, player);
      if (targets.length === 0) return null;
      const scored = targets.map((t) => {
        let h = scorePointForPlayer(blindGame.board, zone, t.r, t.c, player, false, true);
        if (type === 'guardian_decoy') {
          const area = blindGame._computeGuardianArea(t.r, t.c);
          let ownNearby = 0;
          for (let rr = area.minRow; rr <= area.maxRow; rr++) {
            for (let cc = area.minCol; cc <= area.maxCol; cc++) {
              if (blindGame.board[rr][cc] === player) ownNearby++;
            }
          }
          h += ownNearby * 45;
        } else {
          for (let p = 0; p < players.length; p++) {
            if (players[p] !== player) {
              h += scorePointForPlayer(blindGame.board, zone, t.r, t.c, players[p], false, true) * 0.55;
            }
          }
        }
        return { r: t.r, c: t.c, h };
      });
      scored.sort((a, b) => b.h - a.h);
      const pick = scored[Math.floor(Math.random() * (isEasy ? Math.min(4, scored.length) : 1))];
      return { r: pick.r, c: pick.c };
    }

    if (type === 'afterimage_revive') {
      const isOC = Boolean(blindGame.pendingItem.overclocked);
      const targets = blindGame.getValidItemTargets('afterimage_revive', player, null, { overclocked: isOC });
      if (targets.length === 0) return null;
      const scored = targets.map((t) => ({
        r: t.r,
        c: t.c,
        h: scorePointForPlayer(blindGame.board, zone, t.r, t.c, player, false, true)
      }));
      scored.sort((a, b) => b.h - a.h);
      return { r: scored[0].r, c: scored[0].c };
    }

    if (type === 'shield_breaker') {
      const isOC = Boolean(blindGame.pendingItem.overclocked);
      const targets = blindGame.getValidItemTargets('shield_breaker', player, null, { overclocked: isOC });
      if (targets.length === 0) return null;
      const scoreCellDefense = (rr, cc) => {
        let pts = 0;
        const v = blindGame.board[rr][cc];
        if (v === WALL) pts += 60;
        if (blindGame.isBarrier(rr, cc)) pts += 35;
        const san = blindGame.getSanctuaryAt(rr, cc);
        if (san) pts += san.owner === player ? -30 : 45;
        const gz = blindGame.getGuardianZoneAtStone(rr, cc);
        if (gz) pts += gz.owner === player ? -120 : 140;
        const ts = blindGame.getThornStoneAt(rr, cc);
        if (ts) pts += ts.owner === player ? -100 : 130;
        const tl = blindGame.getTimeLockAt(rr, cc);
        if (tl) pts += tl.owner === player ? -90 : 100;
        if (blindGame.isShieldStone(rr, cc)) pts += v === player ? -110 : 120;
        if (blindGame.isLightningRod(rr, cc)) pts += v === player ? -70 : 80;
        if (blindGame.anchorStones && blindGame.anchorStones.some((a) => a.r === rr && a.c === cc)) {
          pts += v === player ? -70 : 80;
        }
        return pts;
      };
      const scored = targets.map((t) => {
        const area = isOC ? blindGame.getAreaCells(t.r, t.c, 3) : [{ r: t.r, c: t.c }];
        let h = 0;
        for (let i = 0; i < area.length; i++) h += scoreCellDefense(area[i].r, area[i].c);
        return { r: t.r, c: t.c, h };
      });
      scored.sort((a, b) => b.h - a.h);
      if (scored[0].h <= 0) return null;
      return { r: scored[0].r, c: scored[0].c };
    }

    if (type === 'chain_curse') {
      const isOC = Boolean(blindGame.pendingItem.overclocked);
      const maxPick = isOC ? 3 : 2;
      const targets = blindGame.getValidItemTargets('chain_curse', player, null, { overclocked: isOC });
      if (targets.length < 2) return null;
      const scored = targets.map((t) => ({
        r: t.r,
        c: t.c,
        h: scorePointForPlayer(blindGame.board, zone, t.r, t.c, t.stone || nextPlayer, false, true)
      }));
      scored.sort((a, b) => b.h - a.h);
      return { cells: scored.slice(0, maxPick).map((s) => ({ r: s.r, c: s.c })) };
    }

    if (type === 'spreading_ember') {
      const targets = blindGame.getValidItemTargets('spreading_ember', player);
      if (targets.length === 0) return null;
      const dirs8 = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
      const scored = targets.map((t) => {
        let oppAdj = 0;
        let ownAdj = 0;
        for (let d = 0; d < dirs8.length; d++) {
          const nr = t.r + dirs8[d][0];
          const nc = t.c + dirs8[d][1];
          if (inZone(zone, nr, nc)) {
            const nv = blindGame.board[nr][nc];
            if (nv === player) ownAdj++;
            else if (nv === BLACK || nv === WHITE || nv === BLUE) oppAdj++;
          }
        }
        const blockScore = scorePointForPlayer(blindGame.board, zone, t.r, t.c, nextPlayer, false, true) * 0.4;
        const h = oppAdj * 140 - ownAdj * 110 + blockScore;
        return { r: t.r, c: t.c, h };
      });
      scored.sort((a, b) => b.h - a.h);
      return { r: scored[0].r, c: scored[0].c };
    }

    if (type === 'ice_slide') {
      const isOC = Boolean(blindGame.pendingItem.overclocked);
      if (blindGame.pendingItem.step === 2 && blindGame.pendingItem.selectedSlideStone) {
        const st = blindGame.pendingItem.selectedSlideStone;
        const dirs = ['up', 'down', 'left', 'right'];
        for (let i = 0; i < dirs.length; i++) {
          if (blindGame._computeIceSlidePlan(st.r, st.c, dirs[i], player, isOC).ok) {
            return { from: { r: st.r, c: st.c }, dir: dirs[i] };
          }
        }
        return null;
      }
      const targets = blindGame.getValidItemTargets('ice_slide', player, null, { overclocked: isOC });
      if (targets.length === 0) return null;
      let best = null;
      let bestScore = -Infinity;
      for (let i = 0; i < targets.length; i++) {
        const t = targets[i];
        const dList = Array.isArray(t.dirs) ? t.dirs : [];
        for (let j = 0; j < dList.length; j++) {
          const plan = blindGame._computeIceSlidePlan(t.r, t.c, dList[j], player, isOC);
          if (!plan.ok) continue;
          let h = 0;
          if (t.stone !== player) {
            h += plan.exitedSafeZone ? 400 : 120;
            h += scorePointForPlayer(blindGame.board, zone, t.r, t.c, t.stone, false, true) * 0.8;
          } else if (!plan.exitedSafeZone) {
            h += scorePointForPlayer(blindGame.board, zone, plan.to.r, plan.to.c, player, false, true) -
                 scorePointForPlayer(blindGame.board, zone, t.r, t.c, player, false, true) * 0.5;
          } else {
            h -= 300;
          }
          if (h > bestScore) {
            bestScore = h;
            best = { from: { r: t.r, c: t.c }, dir: dList[j] };
          }
        }
      }
      return best;
    }

    if (type === 'mimic_box') {
      const isOC = Boolean(blindGame.pendingItem.overclocked);
      if (blindGame.pendingItem.mimicLatentMode) {
        const fakeTargets = blindGame.getValidItemTargets('mimic_box', player, null, {
          overclocked: true,
          fakeStep: true
        });
        let fakeCell = null;
        if (fakeTargets.length > 0) {
          fakeTargets.sort(
            (a, b) =>
              scorePointForPlayer(blindGame.board, zone, b.r, b.c, player, false, true) -
              scorePointForPlayer(blindGame.board, zone, a.r, a.c, player, false, true)
          );
          fakeCell = { r: fakeTargets[0].r, c: fakeTargets[0].c };
        }
        return { latentAmbush: true, fakeCell };
      }
      const targets = blindGame.getValidItemTargets('mimic_box', player, null, { overclocked: isOC });
      if (targets.length === 0) return null;
      const scored = targets.map((t) => {
        let h = 0;
        for (let p = 0; p < players.length; p++) {
          if (players[p] !== player) {
            h += scorePointForPlayer(blindGame.board, zone, t.r, t.c, players[p], false, true) * 1.1;
          }
        }
        h += scorePointForPlayer(blindGame.board, zone, t.r, t.c, player, false, true) * 0.5;
        return { r: t.r, c: t.c, h };
      });
      scored.sort((a, b) => b.h - a.h);
      if (!isOC) {
        return { cells: [{ r: scored[0].r, c: scored[0].c }] };
      }
      const chosenBoxes = scored.slice(0, Math.min(2, scored.length)).map((s) => ({ r: s.r, c: s.c }));
      const fakeTargets = blindGame.getValidItemTargets('mimic_box', player, null, {
        overclocked: true,
        fakeStep: true,
        excludeList: chosenBoxes
      });
      let fakeCell = null;
      if (fakeTargets.length > 0) {
        fakeTargets.sort(
          (a, b) =>
            scorePointForPlayer(blindGame.board, zone, b.r, b.c, player, false, true) -
            scorePointForPlayer(blindGame.board, zone, a.r, a.c, player, false, true)
        );
        fakeCell = { r: fakeTargets[0].r, c: fakeTargets[0].c };
      }
      return { cells: chosenBoxes, fakeCell };
    }

    if (type === 'blood_oath') {
      const isOC = Boolean(blindGame.pendingItem.overclocked);
      const sacNeed = isOC ? 1 : 2;
      const protMax = isOC ? 2 : 1;
      const ownTargets = blindGame.getValidItemTargets('blood_oath', player, null, { overclocked: isOC, stage: 'sacrifice' });
      if (ownTargets.length < (isOC ? 2 : 3)) return null;
      const scored = ownTargets.map((t) => ({
        r: t.r,
        c: t.c,
        h: scorePointForPlayer(blindGame.board, zone, t.r, t.c, player, false, true)
      }));
      scored.sort((a, b) => a.h - b.h);
      const sacrificeCells = scored.slice(0, sacNeed).map((s) => ({ r: s.r, c: s.c }));
      const remaining = scored.slice(sacNeed);
      remaining.sort((a, b) => b.h - a.h);
      const protectCells = remaining.slice(0, Math.min(protMax, remaining.length)).map((s) => ({ r: s.r, c: s.c }));
      if (protectCells.length === 0) return null;
      return { sacrificeCells, protectCells };
    }

    if (type === 'meteor_sacrifice') {
      const isOC = Boolean(blindGame.pendingItem.overclocked);
      const areaSize = isOC ? 5 : 3;
      const targets = blindGame.getValidItemTargets('meteor_sacrifice', player, null, { overclocked: isOC });
      if (targets.length === 0) return null;
      let best = targets[0];
      let bestScore = -Infinity;
      for (let i = 0; i < targets.length; i++) {
        const t = targets[i];
        const area = blindGame.getAreaCells(t.r, t.c, areaSize);
        let h = 0;
        for (let j = 0; j < area.length; j++) {
          const pt = area[j];
          const v = blindGame.board[pt.r][pt.c];
          if (v === player) h -= 120;
          else if (v === BLACK || v === WHITE || v === BLUE) {
            h += 180 + scorePointForPlayer(blindGame.board, zone, pt.r, pt.c, v, false, true) * 0.5;
            if (blindGame.getCrownStoneAt && blindGame.getCrownStoneAt(pt.r, pt.c)) h += 900;
          }
        }
        if (h > bestScore) {
          bestScore = h;
          best = t;
        }
      }
      return { r: best.r, c: best.c };
    }

    if (type === 'assassinate_pact') {
      const isOC = Boolean(blindGame.pendingItem.overclocked);
      const targets = blindGame.getValidItemTargets('assassinate_pact', player, null, { overclocked: isOC });
      if (targets.length === 0) return null;
      const scored = targets.map((t) => {
        let h = scorePointForPlayer(blindGame.board, zone, t.r, t.c, t.stone || nextPlayer, false, true);
        if (blindGame.getCrownStoneAt && blindGame.getCrownStoneAt(t.r, t.c)) h += 1500;
        return { r: t.r, c: t.c, h };
      });
      scored.sort((a, b) => b.h - a.h);
      return { cells: scored.slice(0, Math.min(2, scored.length)).map((s) => ({ r: s.r, c: s.c })) };
    }

    if (type === 'overdrive_leap') {
      const isOC = Boolean(blindGame.pendingItem.overclocked);
      const firstTargets = blindGame.getValidItemTargets('overdrive_leap', player, null, { overclocked: isOC });
      if (firstTargets.length === 0) return null;
      // Check for 1-stone immediate win
      for (let i = 0; i < firstTargets.length; i++) {
        const ft = firstTargets[i];
        blindGame.board[ft.r][ft.c] = player;
        const win1 = blindGame.checkWinAt(ft.r, ft.c, player).won || blindGame.checkDoubleFourAt(ft.r, ft.c, player).won;
        blindGame.board[ft.r][ft.c] = EMPTY;
        if (win1) return { first: { r: ft.r, c: ft.c }, second: null };
      }
      const scored1 = firstTargets.map((t) => {
        let h = scorePointForPlayer(blindGame.board, zone, t.r, t.c, player, false, true) * 1.25;
        for (let p = 0; p < players.length; p++) {
          if (players[p] !== player) {
            h += scorePointForPlayer(blindGame.board, zone, t.r, t.c, players[p], false, true) * 0.75;
          }
        }
        return { r: t.r, c: t.c, h };
      });
      scored1.sort((a, b) => b.h - a.h);
      const top1 = scored1.slice(0, Math.min(8, scored1.length));
      // Check for 2-stone forced win
      for (let i = 0; i < top1.length; i++) {
        const a = top1[i];
        blindGame.board[a.r][a.c] = player;
        const secTargets = blindGame.getValidItemTargets('overdrive_leap', player, null, {
          overclocked: isOC,
          firstCell: { r: a.r, c: a.c }
        });
        for (let j = 0; j < secTargets.length; j++) {
          const b = secTargets[j];
          blindGame.board[b.r][b.c] = player;
          const win2 =
            blindGame.checkWinAt(b.r, b.c, player).won ||
            blindGame.checkWinAt(a.r, a.c, player).won ||
            blindGame.checkDoubleFourAt(b.r, b.c, player).won;
          blindGame.board[b.r][b.c] = EMPTY;
          if (win2) {
            blindGame.board[a.r][a.c] = EMPTY;
            return { first: { r: a.r, c: a.c }, second: { r: b.r, c: b.c } };
          }
        }
        blindGame.board[a.r][a.c] = EMPTY;
      }
      const firstPick = { r: scored1[0].r, c: scored1[0].c };
      const secTargets = blindGame.getValidItemTargets('overdrive_leap', player, null, {
        overclocked: isOC,
        firstCell: firstPick
      });
      if (secTargets.length === 0) return { first: firstPick, second: null };
      blindGame.board[firstPick.r][firstPick.c] = player;
      const scored2 = secTargets.map((t) => ({
        r: t.r,
        c: t.c,
        h: scorePointForPlayer(blindGame.board, zone, t.r, t.c, player, false, true)
      }));
      blindGame.board[firstPick.r][firstPick.c] = EMPTY;
      scored2.sort((a, b) => b.h - a.h);
      return { first: firstPick, second: { r: scored2[0].r, c: scored2[0].c } };
    }

    if (type === 'cataclysm_swap') {
      const isOC = Boolean(blindGame.pendingItem.overclocked);
      if (blindGame.pendingItem.cataclysmShuffled) {
        const nudgeStones = blindGame.getValidItemTargets('cataclysm_swap', player, null, {
          overclocked: true,
          nudgeStage: 'stone'
        });
        if (nudgeStones.length === 0) return { finishNudge: true };
        let bestNudge = null;
        let bestGain = -Infinity;
        for (let i = 0; i < nudgeStones.length; i++) {
          const st = nudgeStones[i];
          const dests = blindGame.getValidItemTargets('cataclysm_swap', player, null, {
            overclocked: true,
            nudgeStage: 'dest',
            selectedStone: st
          });
          const curVal = scorePointForPlayer(blindGame.board, zone, st.r, st.c, player, false, true);
          for (let j = 0; j < dests.length; j++) {
            const dst = dests[j];
            const dstVal = scorePointForPlayer(blindGame.board, zone, dst.r, dst.c, player, false, true);
            const gain = dstVal - curVal * 0.6;
            if (gain > bestGain) {
              bestGain = gain;
              bestNudge = { nudgeFrom: { r: st.r, c: st.c }, nudgeTo: { r: dst.r, c: dst.c } };
            }
          }
        }
        return bestNudge || { finishNudge: true };
      }
      const targets = blindGame.getValidItemTargets('cataclysm_swap', player, null, { overclocked: isOC });
      if (targets.length === 0) return null;
      let best = targets[0];
      let bestScore = -Infinity;
      for (let i = 0; i < targets.length; i++) {
        const t = targets[i];
        const area = blindGame.getAreaCells(t.r, t.c, 4);
        let h = t.count * 25;
        for (let j = 0; j < area.length; j++) {
          const pt = area[j];
          const v = blindGame.board[pt.r][pt.c];
          if ((v === BLACK || v === WHITE || v === BLUE) && v !== player) {
            h += scorePointForPlayer(blindGame.board, zone, pt.r, pt.c, v, false, true) * 0.45;
            if (blindGame.getCrownStoneAt && blindGame.getCrownStoneAt(pt.r, pt.c)) h += 800;
          }
        }
        if (h > bestScore) {
          bestScore = h;
          best = t;
        }
      }
      return { r: best.r, c: best.c };
    }

    if (type === 'crown_gambit') {
      const targets = blindGame.getValidItemTargets('crown_gambit', player, null, { overclocked: false });
      if (targets.length === 0) return null;
      const scored = targets.map((t) => {
        let h = scorePointForPlayer(blindGame.board, zone, t.r, t.c, player, false, true);
        const distCenter =
          Math.abs(t.r - (zone.minRow + zone.maxRow) / 2) +
          Math.abs(t.c - (zone.minCol + zone.maxCol) / 2);
        h -= distCenter * 8;
        return { r: t.r, c: t.c, h };
      });
      scored.sort((a, b) => b.h - a.h);
      return { r: scored[0].r, c: scored[0].c };
    }

    return null;
  }

  function chooseAIBonusPlacement(game, difficulty = 'medium') {
    if (!game || game.gameOver || !game.pendingBonusPlacements) return null;
    const bp = game.pendingBonusPlacements;
    const actor = bp.player;
    const blindGame = createBlindAIView(game);
    blindGame.pendingBonusPlacements = { ...bp };
    const targets = blindGame.getValidBonusPlacementTargets();
    if (targets.length === 0) return null;
    const zone = blindGame.safeZone;
    const players = blindGame.getPlayers();
    const stoneVal = bp.stoneType === 'joker' ? JOKER : actor;

    // 1. Immediate win check first
    for (let i = 0; i < targets.length; i++) {
      const t = targets[i];
      blindGame.board[t.r][t.c] = stoneVal;
      const w = blindGame.checkWinAt(t.r, t.c, actor);
      const df = blindGame.checkDoubleFourAt(t.r, t.c, actor);
      blindGame.board[t.r][t.c] = EMPTY;
      if (w.won || df.won) {
        return { r: t.r, c: t.c };
      }
    }

    // 2. Score cells strategically (avoid giving opponent instant win on joker!)
    const scored = targets.map((t) => {
      let h = scorePointForPlayer(blindGame.board, zone, t.r, t.c, actor, false, true) * 1.4;
      if (stoneVal === JOKER) {
        blindGame.board[t.r][t.c] = JOKER;
        for (let p = 0; p < players.length; p++) {
          const opp = players[p];
          if (opp === actor) continue;
          if (blindGame.checkWinAt(t.r, t.c, opp).won || blindGame.checkDoubleFourAt(t.r, t.c, opp).won) {
            h -= 500000;
          } else {
            h -= scorePointForPlayer(blindGame.board, zone, t.r, t.c, opp, false, true) * 0.45;
          }
        }
        blindGame.board[t.r][t.c] = EMPTY;
      } else {
        for (let p = 0; p < players.length; p++) {
          if (players[p] !== actor) {
            h += scorePointForPlayer(blindGame.board, zone, t.r, t.c, players[p], false, true) * 0.9;
          }
        }
      }
      if (difficulty === 'easy') h += Math.random() * 80;
      return { r: t.r, c: t.c, h };
    });
    scored.sort((a, b) => b.h - a.h);
    return { r: scored[0].r, c: scored[0].c };
  }

  function chooseAIHeldItemSlot(game, player, difficulty = 'medium') {
    if (!game || game.gameOver || !game.isBalanceActive()) return null;
    if (game.currentPlayer !== player || game.pendingItem || game.pendingBonusPlacements) return null;

    const hasUsableTargets = (t, isOcFlag, slotName) => {
      const tList = game.getValidItemTargets(t, player, null, { overclocked: isOcFlag, sourceSlot: slotName });
      if (tList.length > 0) return true;
      if (t === 'mimic_box') {
        return typeof game._findRandomMimicDropCells === 'function'
          ? game._findRandomMimicDropCells(player, 1).length > 0
          : true;
      }
      return false;
    };

    // Never skip a direct 5-in-a-row win for non-free-action items (except bomb_stone/overdrive_leap which can win!)
    const canInstantWin = game.findCriticalWinningCells(player).length > 0;
    const hasUrgentThreat = game.getPlayers().some(
      (p) => p !== player && game.findCriticalWinningCells(p).length > 0
    );

    const isFreeMeta = (t, ocCharged) => {
      const m = ITEM_META[t];
      return Boolean(
        (m && m.freeAction) ||
        t === 'overdrive_leap' ||
        (ocCharged &&
          (t === 'destroy_place' ||
            t === 'meteor_sacrifice' ||
            t === 'slot_shift' ||
            t === 'mirror_flip' ||
            t === 'copy_item' ||
            t === 'steal_item' ||
            t === 'call_thundercloud' ||
            t === 'gust_blow' ||
            t === 'afterimage_revive'))
      );
    };

    const oc = game.overclockItems ? game.overclockItems[player] : null;
    const ocStatus = game.getOverclockStatus ? game.getOverclockStatus(player) : null;
    if (oc && oc.type) {
      const ocCharged = Boolean(ocStatus && ocStatus.isCharged);
      const canUseOc = hasUsableTargets(oc.type, ocCharged, 'overclock');
      const skipDupSelf = oc.type === 'golden_duplicator' && game.heldItems && game.heldItems[player] && game.heldItems[player].type === 'golden_duplicator';
      if (canUseOc && !skipDupSelf) {
        if (ocCharged) {
          if (isFreeMeta(oc.type, true) || !canInstantWin) {
            return { action: 'activate', slot: 'overclock' };
          }
        }
        if ((hasUrgentThreat || (ocStatus && ocStatus.mutated)) && (!canInstantWin || isFreeMeta(oc.type, ocCharged))) {
          return { action: 'activate', slot: 'overclock' };
        }
      }
    }

    const held = game.heldItems ? game.heldItems[player] : null;
    if (!held || !held.type) return null;
    const heldMeta = ITEM_META[held.type];
    const heldAge = game.moveCount - (held.acquiredTurn || 0);
    const heldInstantOc = Boolean(held.instantOverclock && heldMeta && heldMeta.tier !== 'mythic');

    // Strategically transfer non-mythic held item into empty overclock slot if safe
    if (
      !oc &&
      !heldInstantOc &&
      !hasUrgentThreat &&
      !canInstantWin &&
      heldMeta &&
      heldMeta.tier !== 'mythic' &&
      held.type !== 'reverse_turn' &&
      heldAge === 0 &&
      difficulty !== 'easy' &&
      Math.random() < (difficulty === 'hard' ? 0.55 : 0.35)
    ) {
      return { action: 'transfer', slot: 'normal' };
    }

    if (held.type === 'reverse_turn') {
      return (heldInstantOc || heldAge >= 1) ? { action: 'activate', slot: 'normal' } : null;
    }

    if (canInstantWin && !isFreeMeta(held.type, heldInstantOc)) return null;

    if (held.type === 'golden_duplicator' && game.overclockItems && game.overclockItems[player] && game.overclockItems[player].type === 'golden_duplicator') {
      return null;
    }

    if (!hasUsableTargets(held.type, heldInstantOc, 'normal')) return null;

    if (heldInstantOc && (isFreeMeta(held.type, true) || heldAge >= 1)) {
      return { action: 'activate', slot: 'normal' };
    }
    if (heldMeta && heldMeta.tier === 'mythic' && heldAge >= 1) {
      return { action: 'activate', slot: 'normal' };
    }
    if (hasUrgentThreat) return { action: 'activate', slot: 'normal' };
    if (heldAge >= (difficulty === 'hard' ? 3 : 2)) {
      return { action: 'activate', slot: 'normal' };
    }
    return null;
  }

  function shouldAIActivateHeldItem(game, player, difficulty = 'medium') {
    const decision = chooseAIHeldItemSlot(game, player, difficulty);
    return Boolean(decision && decision.action === 'activate');
  }

  return {
    EMPTY,
    BLACK,
    WHITE,
    BLUE,
    JOKER,
    WALL,
    FOG_STONE,
    BOARD_SIZE_2P,
    BOARD_SIZE_3P,
    SHRINK_INTERVAL,
    MAP_EFFECT_CYCLE,
    MAP_FORECAST_MOD,
    MAP_TRIGGER_MOD,
    FOG_DURATION_TURNS,
    LAVA_DURATION_TURNS,
    TREASURE_OVERCLOCK_CHARGE_TURNS,
    TREASURE_ITEM_SPAWN_INTERVAL,
    TREASURE_MAX_BOARD_ITEMS,
    MAP_EXCLUSIVE_ITEM_CHANCE,
    ANCHOR_STONE_TURNS,
    ANCHOR_STONE_OVERCLOCK_TURNS,
    SMOKE_BOMB_TURNS,
    SMOKE_BOMB_OVERCLOCK_TURNS,
    OPEN_FISSURE_TURNS,
    OPEN_FISSURE_OVERCLOCK_TURNS,
    TIME_LOCK_TURNS,
    GUARDIAN_TURNS,
    GUARDIAN_OVERCLOCK_TURNS,
    THORN_TURNS,
    THORN_OVERCLOCK_TURNS,
    AFTERIMAGE_HISTORY_TURNS,
    AFTERIMAGE_IMMUNITY_TURNS,
    CHAIN_CURSE_TURNS,
    CHAIN_SEAL_TURNS,
    EMBER_TURNS,
    EMBER_OVERCLOCK_TURNS,
    MIMIC_BOX_TURNS,
    MIMIC_TIME_PENALTY_SEC,
    LAST_STAND_IMMUNITY_TURNS,
    LAST_STAND_OVERCLOCK_IMMUNITY_TURNS,
    LAST_STAND_TIME_LIMIT_SEC,
    ASSASSINATE_SEAL_TURNS,
    CROWN_GAMBIT_TURNS,
    ALL_IN_DICE_CHANCE,
    ALL_IN_DICE_OVERCLOCK_CHANCE,
    MAP_CONCEPT_IDS,
    MAP_SELECT_IDS,
    MAP_META,
    resolveMapId,
    PASSIVE_TRAIT_IDS,
    PASSIVE_TRAIT_META,
    drawRandomTraits,
    FINAL_ZONE_SIZE,
    CLUSTER_MIN,
    CLUSTER_MAX,
    INITIAL_CLUSTER_COUNT,
    OLDEST_REMOVE_COUNT,
    EXPIRE_WARNING_TURNS,
    JOKER_SPAWN_SHRINKS,
    SHRINK_BASE_WEIGHT,
    SHRINK_DENSITY_BOOST,
    MUTANT_SPAWN_INTERVAL,
    TEMP_SHIELD_ROUNDS,
    SHIELD_STONE_TURNS,
    SHIELD_STONE_OVERCLOCK_TURNS,
    SHIELD_CRACK_TURNS,
    BARRIER_TURNS,
    BARRIER_OVERCLOCK_TURNS,
    WALL_TURNS,
    WALL_OVERCLOCK_TURNS,
    SANCTUARY_TURNS,
    SANCTUARY_OVERCLOCK_TURNS,
    BOMB_FUSE_TURNS,
    BOMB_OVERCLOCK_FUSE_TURNS,
    FAKE_STONE_TURNS,
    LANDMINE_TURNS,
    DOMAIN_ZONE_TURNS,
    CALAMITY_DOOM_TURNS,
    TELEKINESIS_IMMUNITY_TURNS,
    REVERSE_BONUS_SEC,
    REVERSE_PENALTY_SEC,
    REVERSE_BONUS_ROUNDS,
    LAVA_ZONE_PATCH_COUNT,
    LAVA_ZONE_PATCH_SIZE,
    LAVA_ZONE_MIN_OPEN_CELLS,
    LASER_BURN_TURNS,
    LASER_OVERCLOCK_BURN_TURNS,
    SWAP_OVERCLOCK_IMMUNITY_TURNS,
    TURN_TIME_LIMIT_SEC,
    LASER_AXES,
    ITEM_TIERS,
    ITEM_CATEGORIES,
    ITEM_SPAWN_INTERVAL,
    INITIAL_ITEM_SPAWN_COUNT,
    ITEM_SPAWN_BATCH_COUNT,
    MAX_BOARD_ITEMS,
    RARE_UNLOCK_TURN,
    MYTHIC_UNLOCK_TURN,
    MYTHIC_CATEGORY_CHANCE,
    OVERCLOCK_CHARGE_TURNS,
    OVERCLOCK_OVERLOAD_TURNS,
    ITEM_PHASE_CONFIG,
    getItemPhaseForTurn,
    ITEM_TYPES,
    ITEM_DROP_WEIGHTS,
    ITEM_META,
    rollDynamicItemType,
    rollWeightedItemType,
    rollOverclockMutationType,
    formatCoord,
    DIRECTIONS,
    PLAYER_META,
    DIFFICULTY_CONFIG,
    OmokGame,
    createBlindAIView,
    chooseAIMove,
    chooseAIItemAction,
    chooseAIBonusPlacement,
    chooseAIHeldItemSlot,
    shouldAIActivateHeldItem
  };
}));
