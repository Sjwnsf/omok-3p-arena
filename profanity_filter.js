'use strict';

// =========================================================================
// Profanity & Reserved Nickname Filter (Zero-Dependency)
// 추후 단어 추가 시 아래 배열 상수에 소문자/한글 원형 기준으로 추가합니다.
// =========================================================================

const KOREAN_PROFANITY = [
  '시발', '씨발', '시팔', '씨팔', '시벌', '씨벌', '시바', '씨바', '씨빨', '시빨', '슈발', '쉬발', '쓰발',
  '병신', '븅신', '빙신', '븡신',
  '개새끼', '새끼', '개세끼', '개색기', '개자식', '개년', '개놈', '개같은', '개소리', '개돼지',
  '지랄', '찌랄', '지럴',
  '미친놈', '미친년', '미친새끼', '미친넘', '미친섹기',
  '존나', '졸라', '졷나', '좆', '자위',
  '닥쳐', '닥치', '꺼져', '뒤져', '뒤질', '디져', '디질', '뒈져', '뒈질',
  '느금마', '느금', '니애미', '니애비', '니미', '애미뒤', '애비뒤', '애미창', '엄창', '엠창',
  '호로자식', '호로새끼', '후레자식', '쌍놈', '쌍년', '창녀', '창남', '걸레년', '보빨', '씹',
  '등신', '머저리', '쪼다', '찐따', '허접', '한남', '한녀', '김치녀', '틀딱', '급식충', '장애인새끼',
  'ㅅㅂ', 'ㅆㅂ', 'ㅅㅍ', 'ㅆㅍ', 'ㅂㅅ', 'ㅈㄹ', 'ㅈㄴ', 'ㄴㄱㅁ', 'ㅇㅊ', 'ㅁㅊ', 'ㄱㅅㄲ'
];

// 일반 동사 어미('막아보지', '둬보지', '혼자지' 등) 오탐 방지를 위해
// 직전 원문 문자가 한글 완성형 음절(가-힣)이 아닐 때만 차단하는 짧은 단어 목록
const KOREAN_STANDALONE_PROFANITY = [
  '보지', '자지'
];

const ENGLISH_PROFANITY = [
  'motherfucker', 'bullshit', 'asshole', 'bastard', 'fucking', 'fucker', 'fuck', 'fck', 'fuk',
  'bitch', 'pussy', 'cunt', 'whore', 'slut', 'dick', 'cock', 'nigger', 'nigga', 'faggot', 'retard',
  'stfu', 'kys'
];

// 정상적인 한국어/영어 단어 오탐 방지용 화이트리스트
const SAFE_WORD_WHITELIST = [
  '시발점', '시바견', '시바스', '새끼손가락', '새끼발가락', '새끼고양이', '강아지새끼', '고양이새끼',
  '등신대', '병신년', '병신육갑', '애비뉴', '개새우', '수시발표', '임시발급', '다시발생', '일시발생',
  'classic', 'class', 'pass', 'grass', 'glass', 'assist', 'assume', 'asset', 'assess',
  'document', 'cocktail', 'shiitake', 'button', 'butter', 'assassin', 'compass', 'bypass', 'passage',
  'scunthorpe', 'dickens', 'hancock', 'peacock'
];

// 운영자/시스템 사칭 예약어 (정규화 문자열 포함 검사)
const RESERVED_SUBSTRING_WORDS = [
  '관리자', '운영자', '어드민', '운영진', '총관리', '시스템', '공지사항', '공지',
  'administrator', 'moderator', 'gamemaster', 'official', 'operator', 'admin', 'system'
];

// 짧은 영문 예약어 (sigma, modern 등 일반 영단어 오탐 방지를 위해 토큰 경계/숫자결합만 차단)
const RESERVED_BOUNDARY_WORDS = [
  'gm', 'mod', 'staff', 'root'
];

const ALL_PROFANITY_PATTERNS = [
  ...KOREAN_PROFANITY.map((word) => ({ word, kind: 'ko' })),
  ...KOREAN_STANDALONE_PROFANITY.map((word) => ({ word, kind: 'ko_standalone' })),
  ...ENGLISH_PROFANITY.map((word) => ({ word, kind: 'en' }))
].sort((a, b) => b.word.length - a.word.length);

function isKeepFilterCharCode(code) {
  return (
    (code >= 0xAC00 && code <= 0xD7A3) || // 한글 음절 가-힣
    (code >= 0x3131 && code <= 0x318E) || // 한글 호환 자모 ㄱ-ㅣ
    (code >= 0x61 && code <= 0x7A) ||     // 영문 소문자 a-z
    (code >= 0x41 && code <= 0x5A)        // 영문 대문자 A-Z
  );
}

function isHangulSyllableChar(ch) {
  if (!ch) return false;
  const code = ch.charCodeAt(0);
  return code >= 0xAC00 && code <= 0xD7A3;
}

function isAsciiLetterChar(ch) {
  if (!ch) return false;
  const code = ch.charCodeAt(0);
  return (code >= 0x61 && code <= 0x7A) || (code >= 0x41 && code <= 0x5A);
}

function maskWhitelistedWords(str) {
  if (!str) return '';
  const lower = str.toLowerCase();
  const chars = str.split('');
  for (let i = 0; i < SAFE_WORD_WHITELIST.length; i++) {
    const safeWord = SAFE_WORD_WHITELIST[i];
    if (!safeWord) continue;
    let from = 0;
    while (from < lower.length) {
      const idx = lower.indexOf(safeWord, from);
      if (idx === -1) break;
      const before = idx > 0 ? lower[idx - 1] : '';
      const after = idx + safeWord.length < lower.length ? lower[idx + safeWord.length] : '';
      const isAsciiSafe = /^[a-z]+$/.test(safeWord);
      if (!isAsciiSafe || (!isAsciiLetterChar(before) && !isAsciiLetterChar(after))) {
        for (let k = idx; k < idx + safeWord.length; k++) {
          chars[k] = '\u0000';
        }
      }
      from = idx + safeWord.length;
    }
  }
  return chars.join('');
}

function normalizeForFilter(text) {
  const raw = String(text || '');
  const masked = maskWhitelistedWords(raw);
  let normalized = '';
  const indexMap = [];
  for (let i = 0; i < masked.length; i++) {
    const ch = masked[i];
    if (ch === '\u0000') continue;
    const code = ch.charCodeAt(0);
    if (isKeepFilterCharCode(code)) {
      normalized += ch.toLowerCase();
      indexMap.push(i);
    }
  }
  return { raw, normalized, indexMap };
}

function findProfanitySpans(text) {
  const { raw, normalized, indexMap } = normalizeForFilter(text);
  if (!normalized) return [];

  const spans = [];
  for (let i = 0; i < ALL_PROFANITY_PATTERNS.length; i++) {
    const entry = ALL_PROFANITY_PATTERNS[i];
    const word = entry.word;
    let from = 0;
    while (from <= normalized.length - word.length) {
      const idx = normalized.indexOf(word, from);
      if (idx === -1) break;

      const origStart = indexMap[idx];
      const origEnd = indexMap[idx + word.length - 1];
      let valid = true;

      if (entry.kind === 'ko_standalone') {
        const prevOrigChar = origStart > 0 ? raw[origStart - 1] : '';
        if (isHangulSyllableChar(prevOrigChar)) {
          valid = false;
        }
      } else if (entry.kind === 'en') {
        const prevOrigChar = origStart > 0 ? raw[origStart - 1] : '';
        const nextOrigChar = origEnd + 1 < raw.length ? raw[origEnd + 1] : '';
        if (isAsciiLetterChar(prevOrigChar) || isAsciiLetterChar(nextOrigChar)) {
          valid = false;
        }
      }

      if (valid) {
        spans.push([origStart, origEnd]);
      }
      from = idx + 1;
    }
  }

  if (spans.length === 0) return [];
  spans.sort((a, b) => a[0] - b[0] || a[1] - b[1]);

  const merged = [spans[0]];
  for (let i = 1; i < spans.length; i++) {
    const prev = merged[merged.length - 1];
    const curr = spans[i];
    if (curr[0] <= prev[1] + 1) {
      if (curr[1] > prev[1]) prev[1] = curr[1];
    } else {
      merged.push(curr);
    }
  }
  return merged;
}

function containsProfanity(text) {
  return findProfanitySpans(text).length > 0;
}

function sanitizeChatText(text) {
  const raw = String(text ?? '');
  if (!raw) return '';
  const spans = findProfanitySpans(raw);
  if (spans.length === 0) return raw;

  let out = raw;
  for (let i = spans.length - 1; i >= 0; i--) {
    const [start, end] = spans[i];
    out = `${out.slice(0, start)}***${out.slice(end + 1)}`;
  }
  return out;
}

function isReservedNickname(name) {
  const raw = String(name || '').replace(/[\u0000-\u001F\u007F]/g, '').trim();
  if (!raw) return false;

  const { normalized } = normalizeForFilter(raw);
  if (!normalized) return false;

  for (let i = 0; i < RESERVED_SUBSTRING_WORDS.length; i++) {
    if (normalized.includes(RESERVED_SUBSTRING_WORDS[i])) {
      return true;
    }
  }

  // 짧은 영문 예약어(gm, mod, staff, root)는 단독 또는 숫자/구분자 결합일 때만 사칭 차단
  const lower = raw.toLowerCase();
  const tokens = lower.split(/[^a-z가-힣ㄱ-ㅎㅏ-ㅣ]+/).filter(Boolean);
  for (let i = 0; i < RESERVED_BOUNDARY_WORDS.length; i++) {
    const rw = RESERVED_BOUNDARY_WORDS[i];
    if (normalized === rw || tokens.includes(rw)) {
      return true;
    }
  }
  return false;
}

function sanitizeNickname(rawName) {
  const cleaned = String(rawName || '').replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 10);
  if (!cleaned) {
    return { nickname: '플레이어', filtered: false, reason: null };
  }
  if (isReservedNickname(cleaned)) {
    return { nickname: '플레이어', filtered: true, reason: 'reserved' };
  }
  if (containsProfanity(cleaned)) {
    return { nickname: '플레이어', filtered: true, reason: 'profanity' };
  }
  return { nickname: cleaned, filtered: false, reason: null };
}

module.exports = {
  KOREAN_PROFANITY,
  KOREAN_STANDALONE_PROFANITY,
  ENGLISH_PROFANITY,
  SAFE_WORD_WHITELIST,
  RESERVED_SUBSTRING_WORDS,
  RESERVED_BOUNDARY_WORDS,
  normalizeForFilter,
  findProfanitySpans,
  containsProfanity,
  sanitizeChatText,
  isReservedNickname,
  sanitizeNickname
};
