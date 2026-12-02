(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.OmokCodexPresets = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Stone values aligned with engine.js (caster = BLACK)
  const EMPTY = 0;
  const BLACK = 1;
  const WHITE = 2;
  const BLUE = 3;
  const JOKER = 4;
  const WALL = 5;

  function area3x3(cr, cc) {
    const out = [];
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const r = cr + dr;
        const c = cc + dc;
        if (r >= 0 && r < 5 && c >= 0 && c < 5) {
          out.push({ r, c });
        }
      }
    }
    return out;
  }

  function area4x4(topR, leftC) {
    const out = [];
    for (let r = topR; r < topR + 4; r++) {
      for (let c = leftC; c < leftC + 4; c++) {
        if (r >= 0 && r < 5 && c >= 0 && c < 5) {
          out.push({ r, c });
        }
      }
    }
    return out;
  }

  function area5x5(cr, cc) {
    const out = [];
    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        const r = cr + dr;
        const c = cc + dc;
        if (r >= 0 && r < 5 && c >= 0 && c < 5) {
          out.push({ r, c });
        }
      }
    }
    return out;
  }

  function rowCells(r) {
    return [0, 1, 2, 3, 4].map((c) => ({ r, c }));
  }

  function colCells(c) {
    return [0, 1, 2, 3, 4].map((r) => ({ r, c }));
  }

  /**
   * 5×5 도감 실시간 시연 프리셋 (29종 전체).
   * - 모든 좌표 (r, c)는 0..4 이내여야 합니다.
   * - 신화 4종(absolute_domain, calamity_doom, telekinesis, tricolor_cycle)은 overclock: null
   */
  const ITEM_CODEX_PRESETS = {
    // ===================== 방어기 (6종) =====================
    barrier_3x3: {
      initialStones: [
        { r: 0, c: 2, player: BLACK },
        { r: 2, c: 0, player: WHITE },
        { r: 4, c: 2, player: BLUE }
      ],
      initialZones: [],
      cast: {
        kind: 'barrier_3x3',
        target: { r: 2, c: 2 },
        cells: area5x5(2, 2),
        turnsLeft: 6,
        caption: '기본: (2,2) 중심 5×5 빈칸을 6턴간 봉인하고 흑돌 착수'
      },
      overclock: {
        kind: 'barrier_3x3',
        target: { r: 2, c: 2 },
        cells: area5x5(2, 2),
        turnsLeft: 9,
        overclocked: true,
        caption: '⚡ 강화: 이중 골드 프레임 & 9✦ 표기 · 봉인 지속 9턴 연장'
      }
    },

    stone_wall: {
      initialStones: [
        { r: 1, c: 1, player: WHITE },
        { r: 3, c: 3, player: BLUE },
        { r: 1, c: 3, player: BLACK }
      ],
      initialZones: [],
      cast: {
        kind: 'stone_wall',
        target: { r: 2, c: 1 },
        cells: [{ r: 2, c: 1 }, { r: 2, c: 3 }],
        turnsLeft: 9,
        placed: [{ r: 2, c: 1, player: WALL }, { r: 2, c: 3, player: WALL }],
        caption: '기본: 원하는 빈칸 2곳에 모든 효과 면역 중립 돌벽(9턴) 설치'
      },
      overclock: {
        kind: 'stone_wall',
        target: { r: 2, c: 1 },
        cells: [{ r: 2, c: 1 }, { r: 2, c: 3 }, { r: 4, c: 2 }],
        turnsLeft: 15,
        overclocked: true,
        placed: [{ r: 2, c: 1, player: WALL }, { r: 2, c: 3, player: WALL }, { r: 4, c: 2, player: WALL }],
        caption: '⚡ 강화: 원하는 빈칸 3곳 · 골드 베벨 바위벽 15턴 연장'
      }
    },

    temp_shield: {
      initialStones: [
        { r: 1, c: 2, player: WHITE },
        { r: 2, c: 1, player: BLUE },
        { r: 3, c: 2, player: WHITE }
      ],
      initialZones: [],
      cast: {
        kind: 'temp_shield',
        target: { r: 2, c: 2 },
        turnsLeft: 12,
        placed: [{ r: 2, c: 2, player: BLACK, tag: 'shield', turnsLeft: 12 }],
        caption: '기본: (2,2)에 모든 효과 면역 12턴 방패 돌 착수 (만료 후 일반 돌 유지)'
      },
      overclock: {
        kind: 'temp_shield',
        target: { r: 2, c: 2 },
        turnsLeft: 15,
        overclocked: true,
        placed: [{ r: 2, c: 2, player: BLACK, tag: 'shield', turnsLeft: 15, overclocked: true }],
        caption: '⚡ 강화: 이중 골드 실드 링 + 지속 시간 12턴 → 15턴 연장'
      }
    },

    sanctuary: {
      initialStones: [
        { r: 2, c: 2, player: BLACK },
        { r: 2, c: 1, player: WHITE }
      ],
      initialZones: [],
      cast: {
        kind: 'sanctuary',
        target: { r: 2, c: 2 },
        cells: area3x3(2, 2),
        turnsLeft: 3,
        caption: '기본: 3×3 구역에 3턴간 이후 발생하는 모든 방해 효과 면역 성역 (기존 장판 정화 없음)'
      },
      overclock: {
        kind: 'sanctuary',
        target: { r: 2, c: 2 },
        cells: area3x3(2, 2),
        turnsLeft: 6,
        overclocked: true,
        caption: '⚡ 강화: 이중 황금 실선 성역 경계 · 보호 지속 3턴 → 6턴'
      }
    },

    double_place: {
      initialStones: [
        { r: 1, c: 2, player: WHITE },
        { r: 3, c: 1, player: BLUE }
      ],
      initialZones: [],
      cast: {
        kind: 'double_place',
        target: { r: 0, c: 0 },
        cells: [{ r: 0, c: 0 }, { r: 4, c: 4 }],
        placed: [{ r: 0, c: 0, player: BLACK }, { r: 4, c: 4, player: BLACK }],
        minDist: 4,
        caption: '기본: 가로·세로 4칸 이상 간격 (A1, E5) 연속 2수 착수'
      },
      overclock: {
        kind: 'double_place',
        target: { r: 2, c: 1 },
        cells: [{ r: 2, c: 1 }, { r: 2, c: 2 }],
        placed: [{ r: 2, c: 1, player: BLACK }, { r: 2, c: 2, player: BLACK }],
        minDist: 1,
        overclocked: true,
        caption: '⚡ 강화: 최소 간격 4칸 → 1칸 완화! 인접 2곳 골드 점선 브릿지 착수'
      }
    },

    absolute_domain: {
      initialStones: [
        { r: 2, c: 2, player: BLACK },
        { r: 1, c: 2, player: WHITE },
        { r: 2, c: 1, player: BLUE },
        { r: 2, c: 3, player: WHITE },
        { r: 3, c: 2, player: BLUE },
        { r: 1, c: 1, player: WHITE },
        { r: 0, c: 0, player: WALL }
      ],
      initialZones: [],
      cast: {
        kind: 'absolute_domain',
        target: { r: 2, c: 2 },
        cells: area3x3(2, 2),
        moves: [
          { from: { r: 1, c: 2 }, to: { r: 0, c: 2 }, stone: WHITE },
          { from: { r: 2, c: 1 }, to: { r: 2, c: 0 }, stone: BLUE },
          { from: { r: 2, c: 3 }, to: { r: 2, c: 4 }, stone: WHITE },
          { from: { r: 3, c: 2 }, to: { r: 4, c: 2 }, stone: BLUE }
        ],
        destroyed: [{ r: 1, c: 1, stone: WHITE }],
        immuneCells: [{ r: 2, c: 2 }],
        domainCells: [
          { r: 1, c: 1 }, { r: 1, c: 2 }, { r: 1, c: 3 },
          { r: 2, c: 1 }, { r: 2, c: 3 },
          { r: 3, c: 1 }, { r: 3, c: 2 }, { r: 3, c: 3 }
        ],
        turnsLeft: 9,
        caption: '신화: 3×3 상대 돌 전부 축출(막히면 파괴) · 내 돌 면역 + 9턴 전용 구역'
      },
      overclock: null
    },

    // ===================== 공격기 (5종) =====================
    force_target: {
      initialStones: [
        { r: 1, c: 2, player: WHITE },
        { r: 3, c: 2, player: BLUE },
        { r: 2, c: 0, player: BLACK }
      ],
      initialZones: [],
      cast: {
        kind: 'force_target',
        target: { r: 2, c: 2 },
        cells: [{ r: 2, c: 2, order: 1 }],
        caption: '기본: 다음 상대 착수 위치를 (2,2) 1곳 강제 지정 (상대 보유 아이템 사용 가능)'
      },
      overclock: {
        kind: 'force_target',
        target: { r: 1, c: 1 },
        cells: [{ r: 1, c: 1, order: 1 }, { r: 3, c: 3, order: 2 }],
        overclocked: true,
        caption: '⚡ 강화: 다음 상대(1번) + 다다음 상대(2번) 총 2명 강제 지정 (아이템 사용 허용)'
      }
    },

    destroy_place: {
      initialStones: [
        { r: 2, c: 1, player: WHITE },
        { r: 2, c: 2, player: WHITE },
        { r: 2, c: 3, player: WHITE },
        { r: 1, c: 2, player: BLACK }
      ],
      initialZones: [],
      cast: {
        kind: 'destroy_place',
        target: { r: 2, c: 2 },
        destroyed: [{ r: 2, c: 2, stone: WHITE }],
        placed: [{ r: 2, c: 2, player: BLACK }],
        caption: '기본: 상대 백돌(2,2) 파괴 후 즉시 흑돌 착수 (턴 소모)'
      },
      overclock: {
        kind: 'destroy_place',
        target: { r: 2, c: 2 },
        destroyed: [{ r: 2, c: 2, stone: WHITE }],
        placed: [{ r: 2, c: 2, player: BLACK }],
        bonusBracket: { r: 3, c: 2 },
        overclocked: true,
        caption: '⚡ 강화: 파괴·착수 후 턴 소모 제거 · 골드 조준 브래킷으로 1수 추가'
      }
    },

    bomb_stone: {
      initialStones: [
        { r: 1, c: 1, player: WHITE },
        { r: 1, c: 3, player: BLUE },
        { r: 3, c: 2, player: WHITE },
        { r: 0, c: 3, player: BLUE },
        { r: 3, c: 0, player: WHITE }
      ],
      initialZones: [],
      cast: {
        kind: 'bomb_stone',
        target: { r: 2, c: 2 },
        areaSize: 3,
        explosionCells: area3x3(2, 2),
        destroyed: [
          { r: 1, c: 1, stone: WHITE },
          { r: 1, c: 3, stone: BLUE },
          { r: 3, c: 2, stone: WHITE }
        ],
        placed: [{ r: 2, c: 2, player: BLACK, tag: 'bomb', turnsLeft: 5 }],
        caption: '기본: (2,2) 폭탄 돌 착수 · 5턴 뒤 주변 3×3 일반 돌 자폭 파괴'
      },
      overclock: {
        kind: 'bomb_stone',
        target: { r: 2, c: 2 },
        areaSize: 4,
        overclocked: true,
        explosionCells: area4x4(0, 0),
        destroyed: [
          { r: 1, c: 1, stone: WHITE },
          { r: 1, c: 3, stone: BLUE },
          { r: 3, c: 2, stone: WHITE },
          { r: 0, c: 3, stone: BLUE },
          { r: 3, c: 0, stone: WHITE }
        ],
        placed: [{ r: 2, c: 2, player: BLACK, tag: 'bomb', turnsLeft: 3, overclocked: true }],
        caption: '⚡ 강화: 자폭 타이머 5턴 → 3턴 단축 + 파괴 범위 3×3 → 4×4 확대'
      }
    },

    line_laser: {
      initialStones: [
        { r: 1, c: 1, player: WHITE },
        { r: 1, c: 3, player: BLUE },
        { r: 2, c: 1, player: WHITE },
        { r: 2, c: 3, player: BLUE },
        { r: 3, c: 2, player: WHITE }
      ],
      initialZones: [],
      cast: {
        kind: 'line_laser',
        target: { r: 2, c: 2 },
        anchor: { r: 2, c: 2 },
        axis: 'horizontal',
        width: 1,
        lanes: [rowCells(2)],
        destroyed: [{ r: 2, c: 1, stone: WHITE }, { r: 2, c: 3, stone: BLUE }],
        burnCells: rowCells(2),
        burnTurns: 6,
        caption: '기본: 가로 1줄 폭 레이저 발사 + 6턴간 화염 봉인 장판'
      },
      overclock: {
        kind: 'line_laser',
        target: { r: 2, c: 2 },
        anchor: { r: 2, c: 2 },
        axis: 'horizontal',
        width: 3,
        overclocked: true,
        lanes: [rowCells(1), rowCells(2), rowCells(3)],
        destroyed: [
          { r: 1, c: 1, stone: WHITE },
          { r: 1, c: 3, stone: BLUE },
          { r: 2, c: 1, stone: WHITE },
          { r: 2, c: 3, stone: BLUE },
          { r: 3, c: 2, stone: WHITE }
        ],
        burnCells: [...rowCells(1), ...rowCells(2), ...rowCells(3)],
        burnTurns: 9,
        caption: '⚡ 강화: 3줄 폭 백금-골드 코어 빔 + 화염 장판 9턴 연장'
      }
    },

    calamity_doom: {
      initialStones: [
        { r: 1, c: 1, player: BLACK },
        { r: 2, c: 2, player: WHITE, tag: 'shield', turnsLeft: 5 },
        { r: 1, c: 3, player: BLUE },
        { r: 3, c: 2, player: WHITE }
      ],
      initialZones: [
        { r: 2, c: 2, kind: 'sanctuary', turnsLeft: 3 }
      ],
      cast: {
        kind: 'calamity_doom',
        target: { r: 2, c: 2 },
        batonPos: { r: 0, c: 4 },
        destroyed: [{ r: 2, c: 2, stone: WHITE }],
        badgeText: '☄️ 9턴 면역 무시 직격!',
        caption: '신화: 9턴간 매 턴 성역·방패·피의 맹세 등 모든 면역·방어 무시하고 무작위 상대 실제 돌 1개 직격 파괴 (차례 유지)'
      },
      overclock: null
    },

    // ===================== 이동기 (5종) =====================
    shockwave: {
      initialStones: [
        { r: 1, c: 2, player: WHITE },
        { r: 2, c: 1, player: BLUE },
        { r: 2, c: 3, player: WHITE },
        { r: 2, c: 4, player: BLACK },
        { r: 0, c: 0, player: WHITE },
        { r: 4, c: 2, player: BLUE }
      ],
      initialZones: [],
      cast: {
        kind: 'shockwave',
        target: { r: 2, c: 2 },
        radius: 1,
        moves: [
          { from: { r: 1, c: 2 }, to: { r: 0, c: 2 }, stone: WHITE },
          { from: { r: 2, c: 1 }, to: { r: 2, c: 0 }, stone: BLUE }
        ],
        caption: '기본: 인접 8방향 돌을 바깥 1칸으로 밀어냄 (막히면 2칸 도약)'
      },
      overclock: {
        kind: 'shockwave',
        target: { r: 2, c: 2 },
        radius: 2,
        overclocked: true,
        moves: [
          { from: { r: 1, c: 2 }, to: { r: 0, c: 2 }, stone: WHITE },
          { from: { r: 2, c: 1 }, to: { r: 2, c: 0 }, stone: BLUE },
          { from: { r: 2, c: 3 }, to: { r: 2, c: 4 }, stone: WHITE, leaped: true }
        ],
        caption: '⚡ 강화: 작용 반경 인접 2칸 확장 · 라벤더-골드 2겹 파동 + 도약'
      }
    },

    magnet_pull: {
      initialStones: [
        { r: 0, c: 2, player: WHITE },
        { r: 2, c: 0, player: BLUE },
        { r: 4, c: 2, player: BLACK },
        { r: 2, c: 4, player: WHITE },
        { r: 0, c: 0, player: BLUE },
        { r: 4, c: 4, player: WHITE }
      ],
      initialZones: [],
      cast: {
        kind: 'magnet_pull',
        target: { r: 2, c: 2 },
        radius: 2,
        moves: [
          { from: { r: 0, c: 2 }, to: { r: 1, c: 2 }, stone: WHITE },
          { from: { r: 2, c: 0 }, to: { r: 2, c: 1 }, stone: BLUE },
          { from: { r: 4, c: 2 }, to: { r: 3, c: 2 }, stone: BLACK },
          { from: { r: 2, c: 4 }, to: { r: 2, c: 3 }, stone: WHITE }
        ],
        caption: '기본: 반경 2칸 내 일반 돌을 (2,2) 중심으로 1칸씩 흡인'
      },
      overclock: {
        kind: 'magnet_pull',
        target: { r: 2, c: 2 },
        radius: 3,
        overclocked: true,
        moves: [
          { from: { r: 0, c: 2 }, to: { r: 1, c: 2 }, stone: WHITE },
          { from: { r: 2, c: 0 }, to: { r: 2, c: 1 }, stone: BLUE },
          { from: { r: 4, c: 2 }, to: { r: 3, c: 2 }, stone: BLACK },
          { from: { r: 2, c: 4 }, to: { r: 2, c: 3 }, stone: WHITE },
          { from: { r: 0, c: 0 }, to: { r: 1, c: 1 }, stone: BLUE },
          { from: { r: 4, c: 4 }, to: { r: 3, c: 3 }, stone: WHITE }
        ],
        caption: '⚡ 강화: 반경 2칸 → 3칸 이중 골드 흡인 링 · 모서리 돌까지 흡인'
      }
    },

    swap: {
      initialStones: [
        { r: 1, c: 1, player: BLACK },
        { r: 3, c: 3, player: WHITE },
        { r: 1, c: 3, player: BLUE }
      ],
      initialZones: [],
      cast: {
        kind: 'swap',
        target: { r: 3, c: 3 },
        own: { r: 1, c: 1, player: BLACK },
        opp: { r: 3, c: 3, player: WHITE },
        caption: '기본: 흑돌(1,1) ↔ 백돌(3,3) 위치 교환(⇄) 후 정상 착수'
      },
      overclock: {
        kind: 'swap',
        target: { r: 3, c: 3 },
        own: { r: 1, c: 1, player: BLACK },
        opp: { r: 3, c: 3, player: WHITE },
        overclocked: true,
        immuneCells: [{ r: 3, c: 3, overclocked: true }],
        caption: '⚡ 강화: 교환 후 이동한 내 돌(3,3)에 9턴 골드 이상 효과 면역 부여'
      }
    },

    chain_infect: {
      initialStones: [
        { r: 2, c: 2, player: WHITE },
        { r: 1, c: 2, player: WHITE },
        { r: 2, c: 1, player: WHITE },
        { r: 2, c: 3, player: WHITE },
        { r: 1, c: 1, player: WHITE },
        { r: 1, c: 3, player: WHITE },
        { r: 3, c: 1, player: WHITE },
        { r: 3, c: 3, player: WHITE }
      ],
      initialZones: [],
      cast: {
        kind: 'chain_infect',
        target: { r: 2, c: 2 },
        maxCount: 4,
        changes: [
          { r: 2, c: 2, from: WHITE, to: BLACK },
          { r: 1, c: 2, from: WHITE, to: BLACK },
          { r: 2, c: 1, from: WHITE, to: BLACK },
          { r: 2, c: 3, from: WHITE, to: BLACK }
        ],
        caption: '기본: (2,2)와 상하좌우 연결된 백돌 최대 4개 흑색으로 흡수'
      },
      overclock: {
        kind: 'chain_infect',
        target: { r: 2, c: 2 },
        maxCount: 8,
        overclocked: true,
        changes: [
          { r: 2, c: 2, from: WHITE, to: BLACK },
          { r: 1, c: 2, from: WHITE, to: BLACK },
          { r: 2, c: 1, from: WHITE, to: BLACK },
          { r: 2, c: 3, from: WHITE, to: BLACK },
          { r: 1, c: 1, from: WHITE, to: BLACK },
          { r: 1, c: 3, from: WHITE, to: BLACK },
          { r: 3, c: 1, from: WHITE, to: BLACK },
          { r: 3, c: 3, from: WHITE, to: BLACK }
        ],
        caption: '⚡ 강화: 대각선 8방향 연결 포함 최대 8개 동시 골드 스트림 흡수'
      }
    },

    telekinesis: {
      initialStones: [
        { r: 0, c: 1, player: BLACK },
        { r: 1, c: 4, player: WHITE },
        { r: 4, c: 0, player: BLUE }
      ],
      initialZones: [],
      cast: {
        kind: 'telekinesis',
        target: { r: 2, c: 2 },
        batonPos: { r: 0, c: 4 },
        moves: [
          { from: { r: 0, c: 1 }, to: { r: 2, c: 2 }, stone: BLACK },
          { from: { r: 1, c: 4 }, to: { r: 3, c: 3 }, stone: WHITE },
          { from: { r: 4, c: 0 }, to: { r: 1, c: 1 }, stone: BLUE }
        ],
        immuneCells: [
          { r: 2, c: 2 },
          { r: 3, c: 3 },
          { r: 1, c: 1 }
        ],
        caption: '신화: 보드 위 일반 돌 최대 3개 순간 이동 + 3턴 효과 면역 (차례 유지)'
      },
      overclock: null
    },

    // ===================== 변수기 (13종) =====================
    fake_stone: {
      initialStones: [
        { r: 1, c: 1, player: WHITE },
        { r: 3, c: 3, player: BLUE }
      ],
      initialZones: [],
      cast: {
        kind: 'fake_stone',
        target: { r: 2, c: 2 },
        placed: [
          { r: 2, c: 2, player: BLACK },
          { r: 1, c: 3, player: BLACK, tag: 'fake', turnsLeft: 6 }
        ],
        caption: '기본: 가짜 미끼(1,3) 1개 + 진짜 돌(2,2) 동시 배치 · 좌표 비닉'
      },
      overclock: {
        kind: 'fake_stone',
        target: { r: 2, c: 2 },
        overclocked: true,
        placed: [
          { r: 2, c: 2, player: BLACK },
          { r: 1, c: 3, player: BLACK, tag: 'fake', turnsLeft: 6, overclocked: true },
          { r: 3, c: 1, player: BLACK, tag: 'fake', turnsLeft: 6, overclocked: true }
        ],
        caption: '⚡ 강화: 가짜 미끼 2개 + 진짜 돌 1개를 동시 공개 · 골드 미끼 링'
      }
    },

    landmine: {
      initialStones: [
        { r: 1, c: 2, player: BLACK },
        { r: 2, c: 3, player: WHITE }
      ],
      initialZones: [],
      cast: {
        kind: 'landmine',
        target: { r: 2, c: 2 },
        zones: [{ r: 2, c: 2, kind: 'mine', turnsLeft: 9 }],
        explosionCells: [{ r: 2, c: 2 }, { r: 2, c: 3 }],
        destroyed: [{ r: 2, c: 3, stone: WHITE }],
        caption: '기본: (2,2)에 9턴 투명 지뢰 1곳 매설 · 밟은 돌+인접 적 폭파'
      },
      overclock: {
        kind: 'landmine',
        target: { r: 1, c: 1 },
        overclocked: true,
        zones: [
          { r: 1, c: 1, kind: 'mine', turnsLeft: 9, overclocked: true },
          { r: 3, c: 3, kind: 'mine', turnsLeft: 9, overclocked: true }
        ],
        explosionCells: [{ r: 1, c: 1 }, { r: 3, c: 3 }],
        destroyed: [{ r: 2, c: 3, stone: WHITE }],
        caption: '⚡ 강화: 서로 다른 2곳 (1,1)·(3,3)에 투명 지뢰 동시 매설'
      }
    },

    reverse_turn: {
      initialStones: [
        { r: 1, c: 2, player: BLACK },
        { r: 3, c: 1, player: WHITE },
        { r: 3, c: 3, player: BLUE }
      ],
      initialZones: [],
      cast: {
        kind: 'reverse_turn',
        target: { r: 2, c: 2 },
        turnDirection: -1,
        badgeText: '↺ 진행 방향 반전 (흑→청→백)',
        caption: '기본: 턴 소모 없이 3인 진행 순서를 즉시 반시계(↺) 반전'
      },
      overclock: {
        kind: 'reverse_turn',
        target: { r: 2, c: 2 },
        turnDirection: -1,
        overclocked: true,
        badgeText: '⚡ ↺ 반전 +10초 / 상대 -8초 × 5바퀴',
        caption: '⚡ 강화: 반전 직후 5바퀴 동안 내 턴 +10초 / 상대 -8초 적용'
      }
    },

    color_shuffle: {
      initialStones: [
        { r: 1, c: 1, player: BLACK },
        { r: 1, c: 2, player: WHITE },
        { r: 2, c: 2, player: BLUE },
        { r: 3, c: 1, player: BLACK },
        { r: 3, c: 3, player: WHITE },
        { r: 0, c: 0, player: BLUE },
        { r: 0, c: 3, player: WHITE },
        { r: 3, c: 0, player: BLACK }
      ],
      initialZones: [],
      cast: {
        kind: 'color_shuffle',
        target: { r: 2, c: 2 },
        areaSize: 3,
        areaCells: area3x3(2, 2),
        changes: [
          { r: 1, c: 1, from: BLACK, to: WHITE },
          { r: 1, c: 2, from: WHITE, to: BLUE },
          { r: 2, c: 2, from: BLUE, to: BLACK },
          { r: 3, c: 1, from: BLACK, to: BLUE },
          { r: 3, c: 3, from: WHITE, to: BLACK }
        ],
        caption: '기본: 3×3 영역 내 일반 돌을 다른 2색 중 무작위로 변환'
      },
      overclock: {
        kind: 'color_shuffle',
        target: { r: 2, c: 2 },
        areaSize: 4,
        overclocked: true,
        areaCells: area4x4(0, 0),
        changes: [
          { r: 1, c: 1, from: BLACK, to: WHITE },
          { r: 1, c: 2, from: WHITE, to: BLUE },
          { r: 2, c: 2, from: BLUE, to: BLACK },
          { r: 3, c: 1, from: BLACK, to: BLUE },
          { r: 3, c: 3, from: WHITE, to: BLACK },
          { r: 0, c: 0, from: BLUE, to: BLACK },
          { r: 0, c: 3, from: WHITE, to: BLUE },
          { r: 3, c: 0, from: BLACK, to: WHITE }
        ],
        caption: '⚡ 강화: 적용 구역 3×3 → 4×4 골드 점선 프레임 확장 변환'
      }
    },

    drop_joker: {
      initialStones: [
        { r: 1, c: 2, player: BLACK },
        { r: 3, c: 2, player: BLACK },
        { r: 2, c: 1, player: WHITE }
      ],
      initialZones: [],
      cast: {
        kind: 'drop_joker',
        target: { r: 2, c: 2 },
        cells: [{ r: 2, c: 2 }],
        placed: [{ r: 2, c: 2, player: JOKER }],
        caption: '기본: 무작위 빈칸에 무지개 공용 별돌(★) 1개 유성 투하'
      },
      overclock: {
        kind: 'drop_joker',
        target: { r: 2, c: 2 },
        cells: [{ r: 2, c: 2 }],
        placed: [{ r: 2, c: 2, player: JOKER }],
        overclocked: true,
        caption: '⚡ 강화: 원하는 빈칸 1곳 지정 · 골드 유성 궤적 투하 (턴 종료)'
      }
    },

    enemy_of_enemy: {
      initialStones: [
        { r: 2, c: 2, player: WHITE },
        { r: 2, c: 3, player: WHITE },
        { r: 1, c: 1, player: BLACK },
        { r: 3, c: 1, player: BLUE }
      ],
      initialZones: [],
      cast: {
        kind: 'enemy_of_enemy',
        target: { r: 2, c: 2 },
        changes: [{ r: 2, c: 2, from: WHITE, to: BLUE }],
        caption: '기본: 상대 A(백) 돌 1개를 다른 상대 B(청) 색으로 변환'
      },
      overclock: {
        kind: 'enemy_of_enemy',
        target: { r: 2, c: 2 },
        overclocked: true,
        changes: [
          { r: 2, c: 2, from: WHITE, to: BLUE },
          { r: 2, c: 3, from: WHITE, to: BLUE }
        ],
        caption: '⚡ 강화: 인접한 백돌 포함 최대 2개를 청색 동시 변환 + 골드 연결선'
      }
    },

    pandora_drop: {
      initialStones: [
        { r: 2, c: 1, player: BLUE },
        { r: 1, c: 1, player: WHITE },
        { r: 3, c: 1, player: BLACK }
      ],
      initialZones: [],
      cast: {
        kind: 'pandora_drop',
        target: { r: 2, c: 3 },
        cells: [{ r: 2, c: 3 }],
        boxes: [{ r: 2, c: 3, rarity: 'rare' }],
        badgeText: '상대 아이템 1개 소각 · ? 상자 1개 스폰',
        caption: '기본: 상대 아이템 1개 소각 + 제3자 돌 인근에 ? 상자 1개 투하'
      },
      overclock: {
        kind: 'pandora_drop',
        target: { r: 1, c: 3 },
        cells: [{ r: 1, c: 3 }, { r: 3, c: 3 }],
        boxes: [{ r: 1, c: 3, rarity: 'rare' }, { r: 3, c: 3, rarity: 'tactical' }],
        overclocked: true,
        badgeText: '⚡ 아이템 2개 소각 · 2갈래 포물선 투하',
        caption: '⚡ 강화: 상대 아이템 최대 2개 소각 + 2갈래 골드 포물선 ? 상자 2개 투하'
      }
    },

    copy_item: {
      initialStones: [
        { r: 1, c: 3, player: WHITE },
        { r: 3, c: 1, player: BLUE }
      ],
      initialZones: [],
      cast: {
        kind: 'barrier_3x3',
        target: { r: 2, c: 2 },
        cells: area3x3(2, 2),
        turnsLeft: 6,
        badgeText: '📋 직전 [3×3 봉인] 복사 발동',
        caption: '기본: 타인이 직전에 사용한 [3×3 봉인]을 복사해 즉시 발동'
      },
      overclock: {
        kind: 'barrier_3x3',
        target: { r: 2, c: 2 },
        cells: area3x3(2, 2),
        turnsLeft: 9,
        overclocked: true,
        batonPos: { r: 2, c: 2 },
        badgeText: '⚡ [3×3 봉인] 강화 복사 + 착수 1회 추가',
        caption: '⚡ 강화: 복사한 아이템이 오버클럭 강화(9턴)로 발동 + 정상 착수 1회 추가'
      }
    },

    steal_item: {
      initialStones: [
        { r: 2, c: 2, player: WHITE },
        { r: 1, c: 2, player: BLACK },
        { r: 3, c: 3, player: BLUE }
      ],
      initialZones: [],
      cast: {
        kind: 'destroy_place',
        target: { r: 2, c: 2 },
        destroyed: [{ r: 2, c: 2, stone: WHITE }],
        placed: [{ r: 2, c: 2, player: BLACK }],
        badgeText: '🦝 [부수고 두기] 강탈 즉시 발동',
        caption: '기본: 상대 보유 아이템 강탈 후 즉시 사용 (빈손 시 무작위 발동)'
      },
      overclock: {
        kind: 'destroy_place',
        target: { r: 2, c: 2 },
        destroyed: [{ r: 2, c: 2, stone: WHITE }],
        placed: [{ r: 2, c: 2, player: BLACK }],
        bonusBracket: { r: 3, c: 2 },
        overclocked: true,
        badgeText: '⚡ 강탈 강화 발동 + 착수 1회 추가',
        caption: '⚡ 강화: 강탈 아이템을 오버클럭 강화 버전으로 발동 + 정상 착수 1회 추가'
      }
    },

    slot_shift: {
      initialStones: [
        { r: 1, c: 2, player: BLACK },
        { r: 3, c: 1, player: WHITE },
        { r: 3, c: 3, player: BLUE }
      ],
      initialZones: [],
      cast: {
        kind: 'slot_shift',
        target: { r: 2, c: 2 },
        badgeText: '🎰 전체 인벤토리 ↻ 1칸 강제 회전',
        caption: '기본: 세 플레이어의 일반·오버클럭 슬롯 전체 진행 방향 1칸 회전'
      },
      overclock: {
        kind: 'slot_shift',
        target: { r: 2, c: 2 },
        overclocked: true,
        batonPos: { r: 2, c: 2 },
        badgeText: '⚡ 회전 + 내 획득 등급 상승(신화 선택) + 1수 추가',
        caption: '⚡ 강화: 내가 얻은 아이템 등급 상승(신화면 다른 신화 선택) + 착수 1회 추가'
      }
    },

    underdog_strike: {
      initialStones: [
        { r: 1, c: 1, player: BLACK },
        { r: 1, c: 2, player: BLACK },
        { r: 2, c: 2, player: WHITE },
        { r: 3, c: 2, player: WHITE },
        { r: 0, c: 0, player: BLACK },
        { r: 0, c: 3, player: WHITE },
        { r: 4, c: 4, player: BLUE }
      ],
      initialZones: [],
      cast: {
        kind: 'underdog_strike',
        target: { r: 2, c: 2 },
        areaSize: 3,
        areaCells: area3x3(2, 2),
        changes: [
          { r: 1, c: 1, from: BLACK, to: BLUE },
          { r: 1, c: 2, from: BLACK, to: BLUE },
          { r: 2, c: 2, from: WHITE, to: BLUE },
          { r: 3, c: 2, from: WHITE, to: BLUE }
        ],
        caption: '기본: 3×3 내 돌을 가장 돌이 적은 최하위 색(청)으로 일괄 변환'
      },
      overclock: {
        kind: 'underdog_strike',
        target: { r: 2, c: 2 },
        areaSize: 4,
        overclocked: true,
        areaCells: area4x4(0, 0),
        changes: [
          { r: 1, c: 1, from: BLACK, to: BLUE },
          { r: 1, c: 2, from: BLACK, to: BLUE },
          { r: 2, c: 2, from: WHITE, to: BLUE },
          { r: 3, c: 2, from: WHITE, to: BLUE },
          { r: 0, c: 0, from: BLACK, to: BLUE },
          { r: 0, c: 3, from: WHITE, to: BLUE }
        ],
        caption: '⚡ 강화: 적용 구역 3×3 → 4×4 골드 점선 프레임 확장 일괄 변환'
      }
    },

    mirror_flip: {
      initialStones: [
        { r: 1, c: 1, player: BLACK },
        { r: 2, c: 1, player: WHITE },
        { r: 3, c: 3, player: BLUE }
      ],
      initialZones: [],
      cast: {
        kind: 'mirror_flip',
        target: { r: 2, c: 2 },
        axis: 'horizontal',
        moves: [
          { from: { r: 1, c: 1 }, to: { r: 1, c: 3 }, stone: BLACK },
          { from: { r: 2, c: 1 }, to: { r: 2, c: 3 }, stone: WHITE },
          { from: { r: 3, c: 3 }, to: { r: 3, c: 1 }, stone: BLUE }
        ],
        caption: '기본: 5×5 구역 내 일반 돌 위치를 좌우(↔) 대칭 반전'
      },
      overclock: {
        kind: 'mirror_flip',
        target: { r: 2, c: 2 },
        axis: 'horizontal',
        overclocked: true,
        batonPos: { r: 2, c: 2 },
        moves: [
          { from: { r: 1, c: 1 }, to: { r: 1, c: 3 }, stone: BLACK },
          { from: { r: 2, c: 1 }, to: { r: 2, c: 3 }, stone: WHITE },
          { from: { r: 3, c: 3 }, to: { r: 3, c: 1 }, stone: BLUE }
        ],
        caption: '⚡ 강화: 골드 대칭축(5×5) + 반전 직후 정상 착수 1회 추가'
      }
    },

    tricolor_cycle: {
      initialStones: [
        { r: 1, c: 1, player: BLACK },
        { r: 1, c: 3, player: WHITE },
        { r: 2, c: 2, player: BLUE },
        { r: 3, c: 1, player: BLACK },
        { r: 3, c: 3, player: WHITE }
      ],
      initialZones: [],
      cast: {
        kind: 'tricolor_cycle',
        target: { r: 2, c: 2 },
        changes: [
          { r: 1, c: 1, from: BLACK, to: WHITE },
          { r: 1, c: 3, from: WHITE, to: BLUE },
          { r: 2, c: 2, from: BLUE, to: BLACK },
          { r: 3, c: 1, from: BLACK, to: WHITE },
          { r: 3, c: 3, from: WHITE, to: BLUE }
        ],
        caption: '신화: 모든 일반 돌 색을 흑→백→청→흑 1단계 순환 후 정상 착수'
      },
      overclock: null
    },

    // =========================================================================
    // Map-Exclusive Shared Items (10종)
    // =========================================================================
    lightning_rod: {
      initialStones: [
        { r: 1, c: 2, player: WHITE },
        { r: 3, c: 1, player: BLUE },
        { r: 1, c: 1, player: WHITE }
      ],
      initialZones: [],
      cast: {
        kind: 'lightning_rod',
        target: { r: 2, c: 2 },
        placed: [{ r: 2, c: 2, player: BLACK, tag: '⚡피뢰' }],
        immuneCells: [{ r: 2, c: 2 }],
        caption: '번개 평원 전용: 번개 면역 돌 배치 + 다음 낙뢰 최대 5칸을 주변으로 유도'
      },
      overclock: {
        kind: 'lightning_rod',
        target: { r: 2, c: 2 },
        overclocked: true,
        placed: [{ r: 2, c: 2, player: BLACK, tag: '⚡피뢰' }],
        immuneCells: [{ r: 2, c: 2 }],
        destroyed: [{ r: 1, c: 2, stone: WHITE }],
        caption: '⚡ 강화: 낙뢰 유도 후 인접 8칸 내 상대 일반 돌 1개까지 즉시 추가 파괴'
      }
    },

    call_thundercloud: {
      initialStones: [
        { r: 2, c: 2, player: WHITE },
        { r: 1, c: 2, player: BLUE },
        { r: 2, c: 1, player: WHITE },
        { r: 1, c: 1, player: BLUE }
      ],
      initialZones: [],
      cast: {
        kind: 'call_thundercloud',
        target: { r: 2, c: 2 },
        zones: [{ r: 2, c: 2, kind: 'cloud', turnsLeft: 1 }],
        caption: '번개 평원 전용: 먹구름 소환 후 다음 내 차례 시작 시 상하좌우 연결된 상대 돌 최대 3개 연쇄 감전 파괴'
      },
      overclock: {
        kind: 'call_thundercloud',
        target: { r: 2, c: 2 },
        overclocked: true,
        destroyed: [
          { r: 2, c: 2, stone: WHITE },
          { r: 1, c: 2, stone: BLUE },
          { r: 2, c: 1, stone: WHITE },
          { r: 1, c: 1, stone: BLUE }
        ],
        zones: [
          { r: 2, c: 2, kind: 'soot', turnsLeft: 1 },
          { r: 1, c: 2, kind: 'soot', turnsLeft: 1 },
          { r: 2, c: 1, kind: 'soot', turnsLeft: 1 },
          { r: 1, c: 1, kind: 'soot', turnsLeft: 1 }
        ],
        batonPos: { r: 2, c: 3 },
        caption: '⚡ 강화: 즉시 연쇄 낙뢰로 연결된 상대 돌 최대 4개 동시 파괴 뒤 정상 착수 1회 추가'
      }
    },

    gust_blow: {
      initialStones: [
        { r: 2, c: 1, player: WHITE },
        { r: 2, c: 2, player: BLACK },
        { r: 1, c: 2, player: BLUE }
      ],
      initialZones: [],
      cast: {
        kind: 'gust_blow',
        target: { r: 2, c: 2 },
        moves: [
          { from: { r: 2, c: 1 }, to: { r: 2, c: 2 }, stone: WHITE },
          { from: { r: 2, c: 2 }, to: { r: 2, c: 3 }, stone: BLACK }
        ],
        caption: '강풍 협곡 전용: 가로/세로 1줄을 골라 원하는 방향으로 1칸 밀기 (즉시 5목 불가)'
      },
      overclock: {
        kind: 'gust_blow',
        target: { r: 2, c: 2 },
        overclocked: true,
        batonPos: { r: 2, c: 2 },
        moves: [
          { from: { r: 2, c: 1 }, to: { r: 2, c: 2 }, stone: WHITE },
          { from: { r: 2, c: 2 }, to: { r: 2, c: 3 }, stone: BLACK },
          { from: { r: 1, c: 2 }, to: { r: 1, c: 3 }, stone: BLUE }
        ],
        caption: '⚡ 강화: 선택한 줄 양옆 포함 연속 3줄 밀기 + 정상 착수 1회 추가'
      }
    },

    anchor_stone: {
      initialStones: [
        { r: 2, c: 1, player: BLACK },
        { r: 1, c: 2, player: WHITE }
      ],
      initialZones: [],
      cast: {
        kind: 'anchor_stone',
        target: { r: 2, c: 2 },
        placed: [{ r: 2, c: 2, player: BLACK, tag: '⚓9' }],
        immuneCells: [{ r: 2, c: 2 }],
        caption: '강풍 협곡 전용: 강풍·충격파 등 모든 이동 효과에 밀리지 않는 돌 9턴 배치'
      },
      overclock: {
        kind: 'anchor_stone',
        target: { r: 2, c: 2 },
        overclocked: true,
        placed: [{ r: 2, c: 2, player: BLACK, tag: '⚓12' }],
        immuneCells: [{ r: 2, c: 2 }, { r: 2, c: 1 }],
        caption: '⚡ 강화: 지속 시간 12턴 + 인접 8칸 내 내 돌들도 이동 효과 면역 보호'
      }
    },

    smoke_bomb: {
      initialStones: [
        { r: 1, c: 2, player: WHITE },
        { r: 3, c: 2, player: BLUE },
        { r: 2, c: 1, player: WHITE },
        { r: 2, c: 3, player: JOKER }
      ],
      initialZones: [],
      cast: {
        kind: 'smoke_bomb',
        target: { r: 2, c: 2 },
        batonPos: { r: 0, c: 4 },
        zones: [
          { r: 0, c: 0, kind: 'smoke', turnsLeft: 3 }, { r: 0, c: 1, kind: 'smoke', turnsLeft: 3 }, { r: 0, c: 2, kind: 'smoke', turnsLeft: 3 }, { r: 0, c: 3, kind: 'smoke', turnsLeft: 3 }, { r: 0, c: 4, kind: 'smoke', turnsLeft: 3 },
          { r: 1, c: 0, kind: 'smoke', turnsLeft: 3 }, { r: 1, c: 1, kind: 'smoke', turnsLeft: 3 }, { r: 1, c: 2, kind: 'smoke', turnsLeft: 3 }, { r: 1, c: 3, kind: 'smoke', turnsLeft: 3 }, { r: 1, c: 4, kind: 'smoke', turnsLeft: 3 },
          { r: 2, c: 0, kind: 'smoke', turnsLeft: 3 }, { r: 2, c: 1, kind: 'smoke', turnsLeft: 3 }, { r: 2, c: 2, kind: 'smoke', turnsLeft: 3 }, { r: 2, c: 3, kind: 'smoke', turnsLeft: 3 }, { r: 2, c: 4, kind: 'smoke', turnsLeft: 3 },
          { r: 3, c: 0, kind: 'smoke', turnsLeft: 3 }, { r: 3, c: 1, kind: 'smoke', turnsLeft: 3 }, { r: 3, c: 2, kind: 'smoke', turnsLeft: 3 }, { r: 3, c: 3, kind: 'smoke', turnsLeft: 3 }, { r: 3, c: 4, kind: 'smoke', turnsLeft: 3 },
          { r: 4, c: 0, kind: 'smoke', turnsLeft: 3 }, { r: 4, c: 1, kind: 'smoke', turnsLeft: 3 }, { r: 4, c: 2, kind: 'smoke', turnsLeft: 3 }, { r: 4, c: 3, kind: 'smoke', turnsLeft: 3 }, { r: 4, c: 4, kind: 'smoke', turnsLeft: 3 }
        ],
        caption: '안개 숲 전용: 5×5 구역 3턴 연막 · 기존·신규 돌 회색 ? 위장 + 구역 내 착수 시 5×5 유령 분신 설치 후 정상 착수'
      },
      overclock: {
        kind: 'smoke_bomb',
        target: { r: 2, c: 2 },
        overclocked: true,
        batonPos: { r: 0, c: 4 },
        zones: [
          { r: 0, c: 0, kind: 'smoke', turnsLeft: 6 }, { r: 0, c: 1, kind: 'smoke', turnsLeft: 6 }, { r: 0, c: 2, kind: 'smoke', turnsLeft: 6 }, { r: 0, c: 3, kind: 'smoke', turnsLeft: 6 }, { r: 0, c: 4, kind: 'smoke', turnsLeft: 6 },
          { r: 1, c: 0, kind: 'smoke', turnsLeft: 6 }, { r: 1, c: 1, kind: 'smoke', turnsLeft: 6 }, { r: 1, c: 2, kind: 'smoke', turnsLeft: 6 }, { r: 1, c: 3, kind: 'smoke', turnsLeft: 6 }, { r: 1, c: 4, kind: 'smoke', turnsLeft: 6 },
          { r: 2, c: 0, kind: 'smoke', turnsLeft: 6 }, { r: 2, c: 1, kind: 'smoke', turnsLeft: 6 }, { r: 2, c: 2, kind: 'smoke', turnsLeft: 6 }, { r: 2, c: 3, kind: 'smoke', turnsLeft: 6 }, { r: 2, c: 4, kind: 'smoke', turnsLeft: 6 },
          { r: 3, c: 0, kind: 'smoke', turnsLeft: 6 }, { r: 3, c: 1, kind: 'smoke', turnsLeft: 6 }, { r: 3, c: 2, kind: 'smoke', turnsLeft: 6 }, { r: 3, c: 3, kind: 'smoke', turnsLeft: 6 }, { r: 3, c: 4, kind: 'smoke', turnsLeft: 6 },
          { r: 4, c: 0, kind: 'smoke', turnsLeft: 6 }, { r: 4, c: 1, kind: 'smoke', turnsLeft: 6 }, { r: 4, c: 2, kind: 'smoke', turnsLeft: 6 }, { r: 4, c: 3, kind: 'smoke', turnsLeft: 6 }, { r: 4, c: 4, kind: 'smoke', turnsLeft: 6 }
        ],
        caption: '⚡ 강화: 7×7 구역 6턴 유지 · 회색 ? 돌 위장 + 구역 내 착수 시 5×5 유령 분신 설치'
      }
    },

    fog_peek: {
      initialStones: [
        { r: 1, c: 2, player: WHITE },
        { r: 2, c: 2, player: BLUE }
      ],
      initialZones: [
        { r: 1, c: 2, kind: 'smoke', turnsLeft: 3 },
        { r: 2, c: 2, kind: 'smoke', turnsLeft: 3 }
      ],
      cast: {
        kind: 'fog_peek',
        target: { r: 2, c: 2 },
        batonPos: { r: 3, c: 3 },
        placed: [
          { r: 1, c: 2, player: WHITE, tag: '🔭' },
          { r: 2, c: 2, player: BLUE, tag: '🔭' }
        ],
        caption: '안개 숲 전용: 이번 턴 동안 회색 ? 돌의 실제 색과 유령 분신을 내 화면에서만 투시 후 정상 착수'
      },
      overclock: {
        kind: 'fog_peek',
        target: { r: 2, c: 2 },
        overclocked: true,
        batonPos: { r: 3, c: 3 },
        morphed: [{ r: 2, c: 2, from: BLUE, to: BLACK }],
        placed: [{ r: 2, c: 2, player: BLACK, tag: '🔭' }],
        caption: '⚡ 강화: 투시한 상대 실제 돌(유령 제외) 1개를 내 색으로 몰래 교체 후 정상 착수 1회 추가'
      }
    },

    cool_lava: {
      initialStones: [
        { r: 2, c: 1, player: BLACK },
        { r: 1, c: 3, player: WHITE }
      ],
      initialZones: [
        { r: 2, c: 2, kind: 'lava', turnsLeft: 4 },
        { r: 2, c: 3, kind: 'lava', turnsLeft: 4 }
      ],
      cast: {
        kind: 'cool_lava',
        target: { r: 2, c: 2 },
        clearInitialZones: true,
        zones: [{ r: 2, c: 3, kind: 'lava', turnsLeft: 4 }],
        placed: [{ r: 2, c: 2, player: BLACK }],
        caption: '용암 지대 전용: 용암 타일 1곳(유일 제거 수단)을 식혀 내 일반 돌로 전환 (즉시 5목 불가)'
      },
      overclock: {
        kind: 'cool_lava',
        target: { r: 2, c: 2 },
        overclocked: true,
        clearInitialZones: true,
        placed: [
          { r: 2, c: 2, player: BLACK },
          { r: 2, c: 3, player: BLACK }
        ],
        caption: '⚡ 강화: 용암 타일 최대 2곳을 연속으로 식혀 내 일반 돌로 변경'
      }
    },

    open_fissure: {
      initialStones: [
        { r: 1, c: 1, player: WHITE },
        { r: 3, c: 3, player: BLUE }
      ],
      initialZones: [],
      cast: {
        kind: 'open_fissure',
        target: { r: 2, c: 2 },
        batonPos: { r: 0, c: 4 },
        zones: area3x3(2, 2)
          .filter((p) => !(p.r === 1 && p.c === 1) && !(p.r === 3 && p.c === 3))
          .map((p) => ({ r: p.r, c: p.c, kind: 'lava', turnsLeft: 9 })),
        caption: '용암 지대 전용: 3×3 구역 빈칸을 9턴 용암 타일로 만든 뒤 정상 착수'
      },
      overclock: {
        kind: 'open_fissure',
        target: { r: 2, c: 2 },
        overclocked: true,
        batonPos: { r: 0, c: 4 },
        destroyed: [{ r: 1, c: 1, stone: WHITE }],
        zones: area3x3(2, 2)
          .filter((p) => !(p.r === 3 && p.c === 3))
          .map((p) => ({ r: p.r, c: p.c, kind: 'lava', turnsLeft: 12 })),
        caption: '⚡ 강화: 12턴 용암 + 3×3 내 상대 일반 돌 1개까지 녹여 용암 타일로 전환'
      }
    },

    treasure_magnet: {
      initialStones: [
        { r: 2, c: 2, player: BLACK }
      ],
      initialZones: [],
      cast: {
        kind: 'treasure_magnet',
        target: { r: 1, c: 3 },
        batonPos: { r: 3, c: 2 },
        boxes: [{ r: 1, c: 3, special: false }],
        badgeText: '🧲 원격 획득 +1',
        caption: '보물 창고 전용: 판 위 ? 상자 1개를 원격 즉시 획득한 뒤 정상 착수'
      },
      overclock: {
        kind: 'treasure_magnet',
        target: { r: 1, c: 3 },
        overclocked: true,
        batonPos: { r: 3, c: 2 },
        boxes: [{ r: 1, c: 3, special: true }, { r: 3, c: 1, special: false }],
        badgeText: '🧲 원격 획득 +2!',
        caption: '⚡ 강화: 판 위 ? 상자 최대 2개를 원격 획득한 뒤 정상 착수'
      }
    },

    golden_duplicator: {
      initialStones: [
        { r: 2, c: 2, player: BLACK },
        { r: 1, c: 2, player: WHITE }
      ],
      initialZones: [],
      cast: {
        kind: 'golden_duplicator',
        batonPos: { r: 2, c: 3 },
        badgeText: '🪞 반대 슬롯 복제!',
        caption: '보물 창고 전용: 반대 슬롯의 비신화 아이템 복제 (숙성 칸 → 일반 칸) 후 정상 착수'
      },
      overclock: {
        kind: 'golden_duplicator',
        overclocked: true,
        batonPos: { r: 2, c: 3 },
        badgeText: '🪞 즉시 숙성 완료!',
        caption: '⚡ 강화: 일반 칸 아이템을 즉시 숙성 완료된 오버클럭 아이템으로 복제 후 정상 착수'
      }
    },

    // ===================== 신규 공용 아이템 9종 =====================
    time_lock: {
      initialStones: [
        { r: 1, c: 1, player: BLACK },
        { r: 2, c: 2, player: BLACK },
        { r: 3, c: 3, player: BLACK },
        { r: 1, c: 3, player: WHITE }
      ],
      initialZones: [],
      cast: {
        kind: 'time_lock',
        target: { r: 2, c: 2 },
        batonPos: { r: 3, c: 1 },
        placed: [
          { r: 1, c: 1, player: BLACK, tag: 'time_lock', turnsLeft: 9 },
          { r: 2, c: 2, player: BLACK, tag: 'time_lock', turnsLeft: 9 }
        ],
        badgeText: '🕰️ 2개 영구 고정',
        caption: '기본: 내 돌 최대 2개 자동 삭제 영구 제외 + 9턴 이동·변환 면역 후 정상 착수'
      },
      overclock: {
        kind: 'time_lock',
        target: { r: 2, c: 2 },
        overclocked: true,
        batonPos: { r: 3, c: 1 },
        placed: [
          { r: 1, c: 1, player: BLACK, tag: 'time_lock_oc', turnsLeft: 9 },
          { r: 2, c: 2, player: BLACK, tag: 'time_lock_oc', turnsLeft: 9 },
          { r: 3, c: 3, player: BLACK, tag: 'time_lock_oc', turnsLeft: 9 }
        ],
        badgeText: '🕰️⚡ 3개 + 파괴 1회 막음',
        caption: '⚡ 강화: 최대 3개 선택 + 각 돌에 이중 보호막(파괴 1회 방어) 추가 부여'
      }
    },

    guardian_decoy: {
      initialStones: [
        { r: 1, c: 2, player: BLACK },
        { r: 2, c: 1, player: BLACK },
        { r: 0, c: 4, player: WHITE }
      ],
      initialZones: [],
      cast: {
        kind: 'guardian_decoy',
        target: { r: 2, c: 2 },
        placed: [{ r: 2, c: 2, player: BLACK, tag: 'guardian', turnsLeft: 9 }],
        zones: area4x4(1, 1).map((p) => ({ r: p.r, c: p.c, kind: 'guardian', turnsLeft: 9 })),
        badgeText: '🫧 4×4 대리 수호',
        caption: '기본: 9턴간 4×4 보호 구역 생성 · 아군 피격 시 수호 돌만 대신 파괴 + 화염 차단'
      },
      overclock: {
        kind: 'guardian_decoy',
        target: { r: 2, c: 2 },
        overclocked: true,
        placed: [{ r: 2, c: 2, player: BLACK, tag: 'guardian', turnsLeft: 12 }],
        zones: area4x4(1, 1).map((p) => ({ r: p.r, c: p.c, kind: 'guardian', turnsLeft: 12 })),
        badgeText: '🫧⚡ 12턴 보호 연장',
        caption: '⚡ 강화: 수호 돌 및 4×4 보호 영역 지속 시간 9턴 → 12턴으로 연장'
      }
    },

    thorn_stone: {
      initialStones: [
        { r: 1, c: 1, player: WHITE },
        { r: 3, c: 3, player: WHITE },
        { r: 0, c: 3, player: BLUE }
      ],
      initialZones: [],
      cast: {
        kind: 'thorn_stone',
        target: { r: 2, c: 2 },
        placed: [{ r: 2, c: 2, player: BLACK, tag: 'thorn', turnsLeft: 9 }],
        destroyed: [{ r: 1, c: 1, stone: WHITE }],
        badgeText: '🛡️ 가시 반격 1회',
        caption: '기본: 9턴 가시 돌 배치 · 상대 아이템 공격을 1회 막고 공격자 돌 1개 반격 파괴'
      },
      overclock: {
        kind: 'thorn_stone',
        target: { r: 2, c: 2 },
        overclocked: true,
        placed: [{ r: 2, c: 2, player: BLACK, tag: 'thorn', turnsLeft: 12 }],
        destroyed: [{ r: 1, c: 1, stone: WHITE }, { r: 3, c: 3, stone: WHITE }],
        badgeText: '🛡️⚡ 12턴 · 반격 2개!',
        caption: '⚡ 강화: 지속 12턴 연장 + 반격 발동 시 공격자 무작위 일반 돌 2개 파괴'
      }
    },

    afterimage_revive: {
      initialStones: [
        { r: 1, c: 2, player: WHITE },
        { r: 3, c: 2, player: BLUE }
      ],
      initialZones: [{ r: 2, c: 2, kind: 'afterimage', turnsLeft: 6 }],
      cast: {
        kind: 'afterimage_revive',
        target: { r: 2, c: 2 },
        placed: [{ r: 2, c: 2, player: BLACK, tag: 'shield', turnsLeft: 6 }],
        immune: [{ r: 2, c: 2 }],
        badgeText: '✨ 잔상 복원 + 6턴 면역',
        caption: '기본: 최근 6턴 내 사라진 내 돌 흔적 1곳 복원 + 6턴 파괴 면역 (즉시 5목 불가)'
      },
      overclock: {
        kind: 'afterimage_revive',
        target: { r: 2, c: 2 },
        overclocked: true,
        batonPos: { r: 2, c: 3 },
        placed: [{ r: 2, c: 2, player: BLACK, tag: 'shield', turnsLeft: 6 }],
        immune: [{ r: 2, c: 2 }],
        badgeText: '✨⚡ 복원 후 바로 1수!',
        caption: '⚡ 강화: 과거 돌 복원 + 6턴 파괴 면역 직후 정상 착수 1회 추가'
      }
    },

    shield_breaker: {
      initialStones: [
        { r: 2, c: 2, player: WALL },
        { r: 1, c: 2, player: WHITE },
        { r: 3, c: 2, player: BLUE }
      ],
      initialZones: [
        { r: 2, c: 1, kind: 'barrier', turnsLeft: 6 },
        { r: 2, c: 3, kind: 'sanctuary', turnsLeft: 3 }
      ],
      cast: {
        kind: 'shield_breaker',
        target: { r: 2, c: 2 },
        batonPos: { r: 2, c: 2 },
        destroyed: [{ r: 2, c: 2, stone: WALL }],
        badgeText: '🔨 면역 관통 파쇄!',
        caption: '기본: 방패·바위벽·봉인·성역·수호·가시 등 방어 1곳을 무시하고 파쇄 후 착수'
      },
      overclock: {
        kind: 'shield_breaker',
        target: { r: 2, c: 2 },
        overclocked: true,
        batonPos: { r: 2, c: 2 },
        destroyed: [{ r: 2, c: 2, stone: WALL }],
        clearZones: true,
        badgeText: '🔨⚡ 3×3 방어 일괄 해제!',
        caption: '⚡ 강화: 중심 3×3의 모든 방어 오브젝트와 보호·면역 효과를 한 번에 해제 후 착수'
      }
    },

    chain_curse: {
      initialStones: [
        { r: 1, c: 1, player: WHITE },
        { r: 1, c: 3, player: BLUE },
        { r: 3, c: 2, player: WHITE }
      ],
      initialZones: [],
      cast: {
        kind: 'chain_curse',
        target: { r: 1, c: 1 },
        batonPos: { r: 4, c: 2 },
        chainCells: [{ r: 1, c: 1 }, { r: 1, c: 3 }],
        badgeText: '⛓️ 2개 사슬 결속',
        caption: '기본: 상대 돌 2개를 9턴간 사슬로 연결 · 하나가 파괴/이동/변환되면 동반 파괴'
      },
      overclock: {
        kind: 'chain_curse',
        target: { r: 1, c: 1 },
        overclocked: true,
        batonPos: { r: 4, c: 2 },
        chainCells: [{ r: 1, c: 1 }, { r: 1, c: 3 }, { r: 3, c: 2 }],
        zones: [{ r: 1, c: 3, kind: 'barrier', turnsLeft: 3 }, { r: 3, c: 2, kind: 'barrier', turnsLeft: 3 }],
        badgeText: '⛓️⚡ 3개 + 파괴 칸 봉인',
        caption: '⚡ 강화: 최대 3개 사슬 연결 + 동반 파괴된 칸을 3턴간 봉인 후 정상 착수'
      }
    },

    spreading_ember: {
      initialStones: [
        { r: 2, c: 3, player: WHITE },
        { r: 1, c: 2, player: BLUE }
      ],
      initialZones: [],
      cast: {
        kind: 'spreading_ember',
        target: { r: 2, c: 2 },
        batonPos: { r: 0, c: 4 },
        destroyed: [{ r: 2, c: 3, stone: WHITE }],
        zones: [{ r: 2, c: 2, kind: 'ember', turnsLeft: 6 }],
        badgeText: '🔥 6턴 불씨 + 8방향 소각',
        caption: '기본: 빈칸에 6턴 불씨 설치(착수 불가) · 매 턴 인접 8방향 돌 1개씩 소각 (차례 유지)'
      },
      overclock: {
        kind: 'spreading_ember',
        target: { r: 2, c: 2 },
        overclocked: true,
        batonPos: { r: 0, c: 4 },
        destroyed: [{ r: 2, c: 3, stone: WHITE }, { r: 1, c: 2, stone: BLUE }],
        zones: [{ r: 2, c: 2, kind: 'ember', turnsLeft: 9 }],
        badgeText: '🔥⚡ 9턴 불씨 지속!',
        caption: '⚡ 강화: 불씨 유지 시간 6턴 → 9턴 연장 · 매 턴 인접 8방향 소각 (차례 유지)'
      }
    },

    ice_slide: {
      initialStones: [
        { r: 2, c: 0, player: BLACK },
        { r: 2, c: 4, player: WHITE }
      ],
      initialZones: [],
      cast: {
        kind: 'ice_slide',
        target: { r: 2, c: 0 },
        batonPos: { r: 1, c: 2 },
        moves: [{ from: { r: 2, c: 0 }, to: { r: 2, c: 3 }, stone: BLACK }],
        zones: [{ r: 2, c: 0, kind: 'ice', turnsLeft: 1 }, { r: 2, c: 1, kind: 'ice', turnsLeft: 1 }, { r: 2, c: 2, kind: 'ice', turnsLeft: 1 }],
        badgeText: '🛷 직선 빙판 활주',
        caption: '기본: 내 돌 1개를 한 방향으로 막힐 때까지 직선 활주 + 서리 궤적 후 정상 착수'
      },
      overclock: {
        kind: 'ice_slide',
        target: { r: 2, c: 4 },
        overclocked: true,
        batonPos: { r: 1, c: 2 },
        moves: [{ from: { r: 2, c: 4 }, to: { r: 2, c: 1 }, stone: WHITE }],
        zones: [{ r: 2, c: 4, kind: 'ice', turnsLeft: 1 }, { r: 2, c: 3, kind: 'ice', turnsLeft: 1 }, { r: 2, c: 2, kind: 'ice', turnsLeft: 1 }],
        badgeText: '🛷⚡ 상대 돌 + 구역 이탈!',
        caption: '⚡ 강화: 상대 돌도 지정 가능 + 안전지대 경계를 통과해 보드 끝까지 활주'
      }
    },

    mimic_box: {
      initialStones: [
        { r: 1, c: 1, player: BLACK },
        { r: 3, c: 3, player: WHITE }
      ],
      initialZones: [],
      cast: {
        kind: 'mimic_box',
        target: { r: 2, c: 2 },
        batonPos: { r: 1, c: 3 },
        zones: [{ r: 2, c: 2, kind: 'mimic', turnsLeft: 9 }],
        badgeText: '👾 기존 ? 상자 감염',
        caption: '기본: 기존 ? 상자를 미믹으로 비밀 감염(? 0개면 진짜1+미믹1 투하) · 밟으면 아이템 소각(-8초)+내 돌화'
      },
      overclock: {
        kind: 'mimic_box',
        target: { r: 2, c: 2 },
        overclocked: true,
        batonPos: { r: 1, c: 3 },
        zones: [{ r: 2, c: 2, kind: 'mimic', turnsLeft: 9 }, { r: 3, c: 1, kind: 'mimic', turnsLeft: 9 }],
        placed: [{ r: 1, c: 2, player: BLACK, tag: 'fake', turnsLeft: 9 }],
        badgeText: '👾⚡ 상자 2 + 연동 가짜 돌!',
        caption: '⚡ 강화: 기존 ? 최대 2개 감염(? 0개면 다음 스폰 턴 진짜2+미믹2 예약) + 연동 가짜 돌 실체화!'
      }
    },

    // ===================== 하이리스크 하이리턴 공용 아이템 8종 =====================
    blood_oath: {
      initialStones: [
        { r: 1, c: 1, player: BLACK },
        { r: 3, c: 1, player: BLACK },
        { r: 2, c: 2, player: BLACK },
        { r: 2, c: 3, player: BLACK },
        { r: 1, c: 3, player: WHITE }
      ],
      initialZones: [],
      cast: {
        kind: 'blood_oath',
        target: { r: 2, c: 2 },
        destroyed: [
          { r: 1, c: 1, stone: BLACK },
          { r: 3, c: 1, stone: BLACK }
        ],
        placed: [{ r: 2, c: 2, player: BLACK, tag: '면역' }],
        immuneCells: [{ r: 2, c: 2 }],
        badgeText: '🩸 2돌 희생 → 영구 면역!',
        caption: '기본: 내 돌 2개를 희생하고 선택한 내 돌 1개에 영구 완전 면역(파괴·이동·변환·자동삭제 차단) 부여'
      },
      overclock: {
        kind: 'blood_oath',
        target: { r: 2, c: 2 },
        overclocked: true,
        destroyed: [{ r: 1, c: 1, stone: BLACK }],
        placed: [
          { r: 2, c: 2, player: BLACK, tag: '면역' },
          { r: 2, c: 3, player: BLACK, tag: '면역' }
        ],
        immuneCells: [{ r: 2, c: 2 }, { r: 2, c: 3 }],
        badgeText: '🩸⚡ 1돌 희생 → 2돌 면역!',
        caption: '⚡ 강화: 희생 돌 1개로 감소 + 영구 완전 면역 대상 2개로 증가'
      }
    },

    last_stand: {
      initialStones: [
        { r: 1, c: 2, player: BLACK },
        { r: 2, c: 2, player: BLACK },
        { r: 3, c: 2, player: BLACK },
        { r: 2, c: 3, player: WHITE }
      ],
      initialZones: [],
      cast: {
        kind: 'last_stand',
        target: { r: 2, c: 2 },
        batonPos: { r: 2, c: 1 },
        immuneCells: [{ r: 1, c: 2 }, { r: 2, c: 2 }, { r: 3, c: 2 }],
        badgeText: '🏰 6턴 전체 밀림·변환 면역 (다음턴 8초)',
        caption: '기본: 다른 슬롯 아이템 소멸 + 다음 1바퀴 제한시간 8초 압축, 6턴간 내 모든 돌 밀림·색변환 면역 후 착수'
      },
      overclock: {
        kind: 'last_stand',
        target: { r: 2, c: 2 },
        overclocked: true,
        batonPos: { r: 2, c: 1 },
        immuneCells: [{ r: 1, c: 2 }, { r: 2, c: 2 }, { r: 3, c: 2 }],
        badgeText: '🏰⚡ 9턴 면역 · 시간 페널티 없음!',
        caption: '⚡ 강화: 제한 시간 감소 페널티 삭제 + 내 모든 돌 밀림·색변환 면역 9턴으로 증가'
      }
    },

    meteor_sacrifice: {
      initialStones: [
        { r: 2, c: 2, player: BLACK },
        { r: 1, c: 2, player: WHITE },
        { r: 2, c: 3, player: WALL },
        { r: 3, c: 2, player: BLUE },
        { r: 0, c: 2, player: WHITE },
        { r: 4, c: 2, player: BLUE }
      ],
      initialZones: [
        { r: 1, c: 1, kind: 'barrier', turnsLeft: 6 },
        { r: 3, c: 3, kind: 'sanctuary', turnsLeft: 3 }
      ],
      cast: {
        kind: 'meteor_sacrifice',
        target: { r: 2, c: 2 },
        areaSize: 3,
        areaCells: area3x3(2, 2),
        clearInitialZones: true,
        destroyed: [
          { r: 2, c: 2, stone: BLACK },
          { r: 1, c: 2, stone: WHITE },
          { r: 2, c: 3, stone: WALL },
          { r: 3, c: 2, stone: BLUE }
        ],
        badgeText: '☄️ 3×3 면역 관통 대폭발!',
        caption: '기본: 내 돌 1개를 자폭시켜 3×3 구역의 모든 돌(면역·바위벽·방패 포함)과 장판을 전부 소멸'
      },
      overclock: {
        kind: 'meteor_sacrifice',
        target: { r: 2, c: 2 },
        overclocked: true,
        areaSize: 5,
        areaCells: area3x3(2, 2),
        clearInitialZones: true,
        batonPos: { r: 2, c: 2 },
        destroyed: [
          { r: 2, c: 2, stone: BLACK },
          { r: 1, c: 2, stone: WHITE },
          { r: 2, c: 3, stone: WALL },
          { r: 3, c: 2, stone: BLUE },
          { r: 0, c: 2, stone: WHITE },
          { r: 4, c: 2, stone: BLUE }
        ],
        badgeText: '☄️⚡ 5×5 초토화 + 바로 1수!',
        caption: '⚡ 강화: 폭발 범위 5×5로 확대 + 폭발 직후 바로 1번 더 정상 착수'
      }
    },

    assassinate_pact: {
      initialStones: [
        { r: 1, c: 2, player: WHITE },
        { r: 3, c: 2, player: BLUE },
        { r: 2, c: 1, player: BLACK }
      ],
      initialZones: [],
      cast: {
        kind: 'assassinate_pact',
        target: { r: 1, c: 2 },
        batonPos: { r: 2, c: 2 },
        destroyed: [
          { r: 1, c: 2, stone: WHITE },
          { r: 3, c: 2, stone: BLUE }
        ],
        badgeText: '🗡️ 2돌 암살 · 상대 2명 보상',
        caption: '기본: 상대 2명에게 아이템 지급/등급상승 대가로 상대 돌 2개 즉시 파괴 후 착수'
      },
      overclock: {
        kind: 'assassinate_pact',
        target: { r: 1, c: 2 },
        overclocked: true,
        batonPos: { r: 2, c: 2 },
        destroyed: [
          { r: 1, c: 2, stone: WHITE },
          { r: 3, c: 2, stone: BLUE }
        ],
        zones: [
          { r: 1, c: 2, kind: 'barrier', turnsLeft: 3 },
          { r: 3, c: 2, kind: 'barrier', turnsLeft: 3 }
        ],
        badgeText: '🗡️⚡ 보상 1명 + 파괴 칸 3턴 봉인',
        caption: '⚡ 강화: 상대 보상 무작위 1명으로 감소 + 부순 칸 3턴 봉인 후 착수'
      }
    },

    overdrive_leap: {
      initialStones: [
        { r: 2, c: 1, player: BLACK },
        { r: 2, c: 2, player: BLACK },
        { r: 1, c: 3, player: WHITE }
      ],
      initialZones: [],
      cast: {
        kind: 'overdrive_leap',
        target: { r: 2, c: 3 },
        placed: [
          { r: 2, c: 3, player: BLACK },
          { r: 2, c: 4, player: BLACK }
        ],
        badgeText: '⚡ 2연속 착수 (다음 턴 휴식)',
        caption: '기본: 다음 내 차례 1번 휴식 대가로 빈칸 2곳에 연속 착수 (즉시 5목 가능)'
      },
      overclock: {
        kind: 'overdrive_leap',
        target: { r: 2, c: 3 },
        overclocked: true,
        placed: [
          { r: 2, c: 3, player: BLACK },
          { r: 2, c: 4, player: BLACK }
        ],
        badgeText: '⚡ 순수 2연속 착수 (휴식 없음!)',
        caption: '⚡ 강화: 다음 차례 휴식 페널티 삭제 — 순수 2연속 착수 (즉시 5목 가능)'
      }
    },

    cataclysm_swap: {
      initialStones: [
        { r: 1, c: 1, player: BLACK },
        { r: 1, c: 3, player: WHITE },
        { r: 3, c: 1, player: BLUE },
        { r: 3, c: 3, player: JOKER }
      ],
      initialZones: [],
      cast: {
        kind: 'cataclysm_swap',
        target: { r: 2, c: 2 },
        areaSize: 4,
        areaCells: area4x4(0, 0),
        batonPos: { r: 2, c: 2 },
        moves: [
          { from: { r: 1, c: 1 }, to: { r: 3, c: 1 }, stone: BLACK },
          { from: { r: 3, c: 1 }, to: { r: 1, c: 3 }, stone: BLUE },
          { from: { r: 1, c: 3 }, to: { r: 3, c: 3 }, stone: WHITE },
          { from: { r: 3, c: 3 }, to: { r: 1, c: 1 }, stone: JOKER }
        ],
        badgeText: '🌪️ 4×4 무작위 재배치 + 착수',
        caption: '기본: 4×4 구역의 모든 이동 가능 돌 위치를 무작위로 뒤섞은 뒤 바로 착수 (즉시 5목 가능)'
      },
      overclock: {
        kind: 'cataclysm_swap',
        target: { r: 2, c: 2 },
        overclocked: true,
        areaSize: 4,
        areaCells: area4x4(0, 0),
        batonPos: { r: 2, c: 2 },
        moves: [
          { from: { r: 1, c: 1 }, to: { r: 3, c: 2 }, stone: BLACK },
          { from: { r: 3, c: 1 }, to: { r: 1, c: 3 }, stone: BLUE },
          { from: { r: 1, c: 3 }, to: { r: 3, c: 3 }, stone: WHITE },
          { from: { r: 3, c: 3 }, to: { r: 1, c: 1 }, stone: JOKER }
        ],
        badgeText: '🌪️⚡ 재배치 + 내 돌 1칸 이동!',
        caption: '⚡ 강화: 뒤섞은 뒤 내 돌 1개를 옆 빈칸으로 1칸 추가 이동 후 바로 착수'
      }
    },

    crown_gambit: {
      initialStones: [
        { r: 2, c: 1, player: BLACK },
        { r: 1, c: 3, player: WHITE }
      ],
      initialZones: [],
      cast: {
        kind: 'crown_gambit',
        target: { r: 2, c: 2 },
        placed: [
          { r: 2, c: 2, player: BLACK, tag: '👑6' },
          { r: 2, c: 3, player: JOKER },
          { r: 2, c: 4, player: JOKER }
        ],
        badgeText: '👑 6턴 생존 → 4목 각성 + ★×2!',
        caption: '신화: 왕관 돌 배치! 2바퀴(6턴) 생존 시 별돌 2개 지정 착수 + 영구 4목 승리 (깨지면 상대 2돌 보상)'
      },
      overclock: null
    },

    all_in_dice: {
      initialStones: [
        { r: 2, c: 1, player: BLACK },
        { r: 1, c: 3, player: WHITE }
      ],
      initialZones: [],
      cast: {
        kind: 'all_in_dice',
        target: { r: 2, c: 2 },
        batonPos: { r: 3, c: 2 },
        placed: [
          { r: 2, c: 2, player: BLACK },
          { r: 2, c: 3, player: BLACK }
        ],
        badgeText: '🎲 50% 성공(+2돌) / 50% 실패(-2돌)',
        caption: '기본: 50% 확률로 빈칸에 내 돌 2개 생성(즉시 5목 가능), 50% 실패 시 내 돌 2개 소멸 후 착수'
      },
      overclock: {
        kind: 'all_in_dice',
        target: { r: 2, c: 2 },
        overclocked: true,
        batonPos: { r: 3, c: 2 },
        placed: [
          { r: 2, c: 2, player: BLACK },
          { r: 2, c: 3, player: BLACK }
        ],
        badgeText: '🎲⚡ 성공 75% · 실패 -1돌!',
        caption: '⚡ 강화: 성공 확률 75%로 상승 + 실패 시 사라지는 내 돌 1개로 감소 후 착수'
      }
    }
  };

  return ITEM_CODEX_PRESETS;
}));
