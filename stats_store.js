'use strict';

const fs = require('fs');
const path = require('path');

const STATS_DIR = path.join(__dirname, 'stats');
const HISTORY_PATH = path.join(STATS_DIR, 'match-history.jsonl');
const SUMMARY_JSON_PATH = path.join(STATS_DIR, 'balance-summary.json');
const SUMMARY_MD_PATH = path.join(STATS_DIR, 'balance-summary.md');

const WIN_TYPE_LABELS = {
  five: '5목 완성',
  double_four: '쌍4(4·4) 승리',
  decision: '판정승',
  draw: '무승부'
};

const COLOR_LABELS = {
  black: '흑돌(P1)',
  white: '백돌(P2)',
  blue: '청돌(P3)',
  draw: '무승부'
};

const MAP_LABELS = {
  none: '기본 맵',
  lightning_plain: '⚡ 번개 평원',
  gale_canyon: '💨 강풍 협곡',
  fog_forest: '🌫️ 안개 숲',
  lava_zone: '🌋 용암 지대',
  treasure_vault: '✨ 보물 창고'
};

const TRAIT_LABELS = {
  overclock_master: '⚙️ 빠른 강화',
  treasure_hunter: '🧲 상자 보너스',
  survivor: '🛡️ 돌 지키기',
  shadow_caster: '🎭 속임수 초반',
  speed_striker: '⚡ 빠른 손',
  starter_pack: '🎁 시작 보급',
  overload_guard: '🔋 폭주 방지',
  first_rare: '💎 첫 상자 대박',
  extra_time: '⏳ 시간 여유',
  revenge_supply: '🔥 반격 보급'
};

function ensureStatsDir() {
  if (!fs.existsSync(STATS_DIR)) {
    fs.mkdirSync(STATS_DIR, { recursive: true });
  }
}

function sanitizePlayersMeta(rawPlayers) {
  if (!rawPlayers || typeof rawPlayers !== 'object' || Array.isArray(rawPlayers)) return null;
  const out = {};
  let hasAny = false;
  for (const colorKey of ['black', 'white', 'blue']) {
    const entry = rawPlayers[colorKey];
    if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
      out[colorKey] = {
        isAI: Boolean(entry.isAI),
        isDisconnectedAI: Boolean(entry.isDisconnectedAI)
      };
      hasAny = true;
    }
  }
  return hasAny ? out : null;
}

function normalizeRecord(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = typeof raw.id === 'string' && raw.id.trim()
    ? raw.id.trim().slice(0, 80)
    : `m_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

  const totalTurns = Math.max(0, Math.round(Number(raw.totalTurns) || 0));
  const playerCount = Number(raw.playerCount) === 2 ? 2 : 3;
  const winner = raw.winner === 1 || raw.winner === 2 || raw.winner === 3 ? raw.winner : null;
  const winnerColor = winner === 1 ? 'black' : (winner === 2 ? 'white' : (winner === 3 ? 'blue' : 'draw'));
  const winTypeRaw = typeof raw.winType === 'string' ? raw.winType : (winner ? 'five' : 'draw');
  const winType = ['five', 'double_four', 'decision', 'draw'].includes(winTypeRaw) ? winTypeRaw : 'five';

  const byType = {};
  if (raw.itemsUsedByType && typeof raw.itemsUsedByType === 'object') {
    for (const [k, v] of Object.entries(raw.itemsUsedByType)) {
      const cnt = Math.max(0, Math.round(Number(v) || 0));
      if (cnt > 0 && typeof k === 'string') {
        byType[k.slice(0, 40)] = cnt;
      }
    }
  }

  let playerTraits = null;
  if (raw.playerTraits && typeof raw.playerTraits === 'object') {
    const cleanTrait = (v) => (typeof v === 'string' && TRAIT_LABELS[v] ? v : null);
    const b = cleanTrait(raw.playerTraits.black ?? raw.playerTraits[1]);
    const w = cleanTrait(raw.playerTraits.white ?? raw.playerTraits[2]);
    const bl = cleanTrait(raw.playerTraits.blue ?? raw.playerTraits[3]);
    if (b || w || bl) {
      playerTraits = { black: b, white: w, blue: bl };
    }
  }

  return {
    id,
    recordedAt: typeof raw.recordedAt === 'string' ? raw.recordedAt : new Date().toISOString(),
    source: ['online', 'local', 'ai', 'watch'].includes(raw.source) ? raw.source : 'local',
    playerCount,
    balanceRules: Boolean(raw.balanceRules),
    traitsEnabled: Boolean(raw.traitsEnabled || playerTraits),
    difficulty: ['easy', 'medium', 'hard'].includes(raw.difficulty) ? raw.difficulty : 'medium',
    mapOption: typeof raw.mapOption === 'string' ? raw.mapOption.slice(0, 32) : 'random',
    mapId: typeof raw.mapId === 'string' ? raw.mapId.slice(0, 32) : 'none',
    winner,
    winnerColor,
    winnerName: COLOR_LABELS[winnerColor] || '무승부',
    winType,
    totalTurns,
    shrinkCount: Math.max(0, Math.round(Number(raw.shrinkCount) || 0)),
    finalZoneSize: typeof raw.finalZoneSize === 'string' ? raw.finalZoneSize.slice(0, 16) : '',
    durationSec: Math.max(0, Math.round(Number(raw.durationSec) || 0)),
    itemsUsedTotal: Math.max(0, Math.round(Number(raw.itemsUsedTotal) || 0)),
    overclockUsedCount: Math.max(0, Math.round(Number(raw.overclockUsedCount) || 0)),
    mapTriggersCount: Math.max(0, Math.round(Number(raw.mapTriggersCount) || 0)),
    itemsUsedByType: byType,
    playerTraits,
    boardStoneCounts: raw.boardStoneCounts && typeof raw.boardStoneCounts === 'object'
      ? {
          black: Math.max(0, Math.round(Number(raw.boardStoneCounts.black) || 0)),
          white: Math.max(0, Math.round(Number(raw.boardStoneCounts.white) || 0)),
          blue: Math.max(0, Math.round(Number(raw.boardStoneCounts.blue) || 0)),
          joker: Math.max(0, Math.round(Number(raw.boardStoneCounts.joker) || 0))
        }
      : null,
    players: sanitizePlayersMeta(raw.players)
  };
}

function readAllRecords() {
  if (!fs.existsSync(HISTORY_PATH)) return [];
  const raw = fs.readFileSync(HISTORY_PATH, 'utf8');
  const lines = raw.split(/\r?\n/);
  const list = [];
  const seen = new Set();
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    try {
      const parsed = normalizeRecord(JSON.parse(line));
      if (parsed && !seen.has(parsed.id)) {
        seen.add(parsed.id);
        list.push(parsed);
      }
    } catch (_err) {
      // Ignore malformed trailing lines safely
    }
  }
  return list;
}

function round1(val) {
  return Math.round(val * 10) / 10;
}

function median(nums) {
  if (!nums || nums.length === 0) return 0;
  const sorted = nums.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return round1((sorted[mid - 1] + sorted[mid]) / 2);
  }
  return sorted[mid];
}

function computeSummary(records) {
  const total = records.length;
  const turns = records.map((r) => r.totalTurns);
  const sumTurns = turns.reduce((acc, v) => acc + v, 0);
  const sumDuration = records.reduce((acc, r) => acc + r.durationSec, 0);
  const sumShrinks = records.reduce((acc, r) => acc + r.shrinkCount, 0);
  const sumItems = records.reduce((acc, r) => acc + r.itemsUsedTotal, 0);
  const sumOverclock = records.reduce((acc, r) => acc + r.overclockUsedCount, 0);

  const byColor = {};
  for (const c of ['black', 'white', 'blue', 'draw']) {
    const sub = records.filter((r) => r.winnerColor === c);
    const subTurns = sub.reduce((a, b) => a + b.totalTurns, 0);
    byColor[c] = {
      count: sub.length,
      ratePct: total > 0 ? round1((sub.length / total) * 100) : 0,
      avgTurns: sub.length > 0 ? round1(subTurns / sub.length) : 0
    };
  }

  const byWinType = {};
  for (const wt of ['five', 'double_four', 'decision', 'draw']) {
    const sub = records.filter((r) => r.winType === wt);
    const subTurns = sub.reduce((a, b) => a + b.totalTurns, 0);
    byWinType[wt] = {
      count: sub.length,
      ratePct: total > 0 ? round1((sub.length / total) * 100) : 0,
      avgTurns: sub.length > 0 ? round1(subTurns / sub.length) : 0
    };
  }

  const bySource = {};
  for (const src of ['online', 'ai', 'local', 'watch']) {
    const sub = records.filter((r) => r.source === src);
    if (sub.length === 0) continue;
    bySource[src] = {
      count: sub.length,
      avgTurns: round1(sub.reduce((a, b) => a + b.totalTurns, 0) / sub.length),
      avgDurationSec: round1(sub.reduce((a, b) => a + b.durationSec, 0) / sub.length)
    };
  }

  const byMap = {};
  for (const r of records) {
    const mid = r.mapId || 'none';
    if (!byMap[mid]) {
      byMap[mid] = { count: 0, sumTurns: 0, sumShrinks: 0, decisionCount: 0 };
    }
    byMap[mid].count += 1;
    byMap[mid].sumTurns += r.totalTurns;
    byMap[mid].sumShrinks += r.shrinkCount;
    if (r.winType === 'decision') byMap[mid].decisionCount += 1;
  }
  for (const [mid, st] of Object.entries(byMap)) {
    byMap[mid] = {
      count: st.count,
      avgTurns: round1(st.sumTurns / st.count),
      avgShrinks: round1(st.sumShrinks / st.count),
      decisionRatePct: round1((st.decisionCount / st.count) * 100)
    };
  }

  const itemTotals = {};
  for (const r of records) {
    if (!r.itemsUsedByType) continue;
    for (const [type, cnt] of Object.entries(r.itemsUsedByType)) {
      itemTotals[type] = (itemTotals[type] || 0) + cnt;
    }
  }
  const topItems = Object.entries(itemTotals)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 15)
    .map(([type, count]) => ({
      type,
      count,
      perMatch: total > 0 ? round1(count / total) : 0
    }));

  const byTraitRaw = {};
  for (const r of records) {
    if (!r.playerTraits) continue;
    for (const colorKey of ['black', 'white', 'blue']) {
      const tid = r.playerTraits[colorKey];
      if (!tid || !TRAIT_LABELS[tid]) continue;
      if (!byTraitRaw[tid]) {
        byTraitRaw[tid] = { appearances: 0, wins: 0, sumTurns: 0 };
      }
      byTraitRaw[tid].appearances += 1;
      byTraitRaw[tid].sumTurns += r.totalTurns;
      if (r.winnerColor === colorKey) {
        byTraitRaw[tid].wins += 1;
      }
    }
  }
  const byTrait = {};
  for (const [tid, st] of Object.entries(byTraitRaw)) {
    byTrait[tid] = {
      appearances: st.appearances,
      wins: st.wins,
      winRatePct: st.appearances > 0 ? round1((st.wins / st.appearances) * 100) : 0,
      avgTurns: st.appearances > 0 ? round1(st.sumTurns / st.appearances) : 0
    };
  }

  return {
    updatedAt: new Date().toISOString(),
    totalMatches: total,
    avgTurns: total > 0 ? round1(sumTurns / total) : 0,
    medianTurns: median(turns),
    minTurns: turns.length > 0 ? Math.min(...turns) : 0,
    maxTurns: turns.length > 0 ? Math.max(...turns) : 0,
    avgDurationSec: total > 0 ? round1(sumDuration / total) : 0,
    avgShrinks: total > 0 ? round1(sumShrinks / total) : 0,
    avgItemsUsed: total > 0 ? round1(sumItems / total) : 0,
    overclockUsageRatePct: sumItems > 0 ? round1((sumOverclock / sumItems) * 100) : 0,
    byColor,
    byWinType,
    bySource,
    byMap,
    byTrait,
    topItems,
    recentMatches: records.slice(-20).reverse()
  };
}

function renderMarkdown(summary) {
  const lines = [];
  lines.push('# 오목 밸런스 전적 리포트 (`Omok/stats/balance-summary.md`)');
  lines.push('');
  lines.push(`- 최근 갱신: \`${summary.updatedAt}\``);
  lines.push(`- 총 기록 대국 수: **${summary.totalMatches}판**`);
  lines.push(`- **전체 평균 턴수: ${summary.avgTurns}턴** (중앙값 ${summary.medianTurns}턴 · 최소 ${summary.minTurns}턴 ~ 최대 ${summary.maxTurns}턴)`);
  lines.push(`- 평균 대국 시간: ${summary.avgDurationSec}초 · 평균 구역 축소: ${summary.avgShrinks}회`);
  lines.push(`- 판당 평균 아이템 사용: ${summary.avgItemsUsed}개 (오버클럭 비중 ${summary.overclockUsageRatePct}%)`);
  lines.push('');

  lines.push('## 1. 돌 색깔별 승률 및 평균 승리 턴수');
  lines.push('| 구분 | 승수 | 비율 | 평균 턴수 |');
  lines.push('|---|---:|---:|---:|');
  for (const c of ['black', 'white', 'blue', 'draw']) {
    const st = summary.byColor[c];
    lines.push(`| ${COLOR_LABELS[c]} | ${st.count} | ${st.ratePct}% | ${st.avgTurns}턴 |`);
  }
  lines.push('');

  lines.push('## 2. 승리 유형별 분포');
  lines.push('| 승리 유형 | 판수 | 비율 | 평균 턴수 |');
  lines.push('|---|---:|---:|---:|');
  for (const wt of ['five', 'double_four', 'decision', 'draw']) {
    const st = summary.byWinType[wt];
    lines.push(`| ${WIN_TYPE_LABELS[wt] || wt} | ${st.count} | ${st.ratePct}% | ${st.avgTurns}턴 |`);
  }
  lines.push('');

  lines.push('## 3. 전장 맵별 평균 턴수 및 축소 지표');
  lines.push('| 전장 맵 | 판수 | 평균 턴수 | 평균 축소 | 판정승 비율 |');
  lines.push('|---|---:|---:|---:|---:|');
  const mapEntries = Object.entries(summary.byMap).sort((a, b) => b[1].count - a[1].count);
  if (mapEntries.length === 0) {
    lines.push('| (기록 없음) | 0 | 0턴 | 0회 | 0% |');
  } else {
    for (const [mid, st] of mapEntries) {
      lines.push(`| ${MAP_LABELS[mid] || mid} | ${st.count} | ${st.avgTurns}턴 | ${st.avgShrinks}회 | ${st.decisionRatePct}% |`);
    }
  }
  lines.push('');

  lines.push('## 4. 모드별 분포');
  lines.push('| 모드 | 판수 | 평균 턴수 | 평균 시간 |');
  lines.push('|---|---:|---:|---:|');
  const srcEntries = Object.entries(summary.bySource);
  if (srcEntries.length === 0) {
    lines.push('| (기록 없음) | 0 | 0턴 | 0초 |');
  } else {
    for (const [src, st] of srcEntries) {
      lines.push(`| ${src} | ${st.count} | ${st.avgTurns}턴 | ${st.avgDurationSec}초 |`);
    }
  }
  lines.push('');

  lines.push('## 5. 아이템 사용 빈도 Top 15');
  lines.push('| 아이템 코드 | 총 사용 횟수 | 판당 평균 |');
  lines.push('|---|---:|---:|');
  if (summary.topItems.length === 0) {
    lines.push('| (기록 없음) | 0 | 0 |');
  } else {
    for (const item of summary.topItems) {
      lines.push(`| \`${item.type}\` | ${item.count} | ${item.perMatch} |`);
    }
  }
  lines.push('');

  lines.push('## 6. 패시브 특성별 등장 횟수 · 승률 · 평균 턴수');
  lines.push('| 패시브 특성 | 등장 횟수 | 승수 | 승률 | 평균 턴수 |');
  lines.push('|---|---:|---:|---:|---:|');
  const traitEntries = Object.entries(summary.byTrait || {}).sort((a, b) => (b[1].appearances - a[1].appearances) || (b[1].winRatePct - a[1].winRatePct));
  if (traitEntries.length === 0) {
    lines.push('| (기록 없음) | 0 | 0 | 0% | 0턴 |');
  } else {
    for (const [tid, st] of traitEntries) {
      lines.push(`| ${TRAIT_LABELS[tid] || tid} | ${st.appearances} | ${st.wins} | ${st.winRatePct}% | ${st.avgTurns}턴 |`);
    }
  }
  lines.push('');

  lines.push('## 7. 최근 20판 상세 내역');
  lines.push('| 시각 | 모드 | 맵 | 승자 | 승리 유형 | 총 턴수 | 축소 | 아이템 | 시간 |');
  lines.push('|---|---|---|---|---|---:|---:|---:|---:|');
  if (summary.recentMatches.length === 0) {
    lines.push('| - | - | - | - | - | 0 | 0 | 0 | 0초 |');
  } else {
    for (const m of summary.recentMatches) {
      const ts = (m.recordedAt || '').replace('T', ' ').slice(0, 19);
      lines.push(
        `| ${ts} | ${m.source} | ${MAP_LABELS[m.mapId] || m.mapId} | ${COLOR_LABELS[m.winnerColor] || m.winnerColor} | ${WIN_TYPE_LABELS[m.winType] || m.winType} | ${m.totalTurns} | ${m.shrinkCount} | ${m.itemsUsedTotal} | ${m.durationSec}초 |`
      );
    }
  }
  lines.push('');
  return lines.join('\n');
}

function writeSummaryFiles(records) {
  ensureStatsDir();
  const summary = computeSummary(records);
  fs.writeFileSync(SUMMARY_JSON_PATH, JSON.stringify(summary, null, 2), 'utf8');
  fs.writeFileSync(SUMMARY_MD_PATH, renderMarkdown(summary), 'utf8');
  return summary;
}

function recordMatchRecord(rawRecord) {
  const rec = normalizeRecord(rawRecord);
  if (!rec) return { ok: false, reason: 'invalid_record' };

  ensureStatsDir();
  const existing = readAllRecords();
  if (existing.some((item) => item.id === rec.id)) {
    const summary = writeSummaryFiles(existing);
    return { ok: true, duplicate: true, record: rec, summary };
  }

  fs.appendFileSync(HISTORY_PATH, `${JSON.stringify(rec)}\n`, 'utf8');
  existing.push(rec);
  const summary = writeSummaryFiles(existing);
  return { ok: true, duplicate: false, record: rec, summary };
}

function recordMatchBatch(rawList) {
  if (!Array.isArray(rawList)) return { ok: false, reason: 'invalid_batch' };
  ensureStatsDir();
  const existing = readAllRecords();
  const seen = new Set(existing.map((item) => item.id));
  const added = [];

  for (let i = 0; i < rawList.length; i++) {
    const rec = normalizeRecord(rawList[i]);
    if (!rec || seen.has(rec.id)) continue;
    seen.add(rec.id);
    existing.push(rec);
    added.push(rec);
  }

  if (added.length > 0) {
    const chunk = added.map((r) => JSON.stringify(r)).join('\n') + '\n';
    fs.appendFileSync(HISTORY_PATH, chunk, 'utf8');
  }
  const summary = writeSummaryFiles(existing);
  return { ok: true, addedCount: added.length, summary };
}

function getBalanceSummary() {
  const existing = readAllRecords();
  return computeSummary(existing);
}

module.exports = {
  STATS_DIR,
  HISTORY_PATH,
  SUMMARY_JSON_PATH,
  SUMMARY_MD_PATH,
  recordMatchRecord,
  recordMatchBatch,
  getBalanceSummary,
  readAllRecords
};
