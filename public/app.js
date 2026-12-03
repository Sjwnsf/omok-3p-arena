(function () {
  'use strict';

  const {
    EMPTY,
    BLACK,
    WHITE,
    BLUE,
    JOKER,
    WALL,
    FOG_STONE,
    BARRIER_TURNS,
    WALL_TURNS,
    SANCTUARY_TURNS,
    BOMB_FUSE_TURNS,
    BOMB_OVERCLOCK_FUSE_TURNS,
    FAKE_STONE_TURNS,
    LANDMINE_TURNS,
    DOMAIN_ZONE_TURNS,
    CALAMITY_DOOM_TURNS,
    TELEKINESIS_IMMUNITY_TURNS,
    SHIELD_STONE_TURNS,
    LASER_BURN_TURNS,
    EMBER_TURNS,
    TURN_TIME_LIMIT_SEC,
    REVERSE_BONUS_SEC,
    REVERSE_PENALTY_SEC,
    MIMIC_TIME_PENALTY_SEC,
    OPEN_FISSURE_TURNS,
    LAST_STAND_IMMUNITY_TURNS,
    LAST_STAND_TIME_LIMIT_SEC,
    ASSASSINATE_SEAL_TURNS,
    CROWN_GAMBIT_TURNS,
    ITEM_TYPES,
    ITEM_META,
    ITEM_TIERS,
    ITEM_CATEGORIES,
    OVERCLOCK_CHARGE_TURNS,
    OVERCLOCK_OVERLOAD_TURNS,
    TREASURE_OVERCLOCK_CHARGE_TURNS,
    MAP_SELECT_IDS,
    MAP_META,
    PASSIVE_TRAIT_IDS,
    PASSIVE_TRAIT_META,
    drawRandomTraits,
    MYTHIC_UNLOCK_TURN,
    MYTHIC_CATEGORY_CHANCE,
    LASER_AXES,
    PLAYER_META,
    formatCoord,
    OmokGame,
    chooseAIMove,
    chooseAIItemAction,
    chooseAIBonusPlacement,
    chooseAIHeldItemSlot,
    shouldAIActivateHeldItem
  } = window.OmokEngine;

  const ITEM_CODEX_PRESETS = window.OmokCodexPresets || {};

  // =========================================================================
  // Web Audio Synthesizer (Bus: masterGain <- bgmGain + sfxGain, SoundFX + AdaptiveBGM)
  // =========================================================================
  let sharedAudioCtx = null;
  let sharedAudioBus = null;
  const AUDIO_PREFS_STORAGE_KEY = 'omok_audio_prefs_v1';

  function loadStoredAudioPrefs() {
    let muted = false;
    let bgmVolume = 0.7;
    let sfxVolume = 0.85;
    try {
      const raw = window.localStorage.getItem(AUDIO_PREFS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          if (typeof parsed.muted === 'boolean') muted = parsed.muted;
          if (Number.isFinite(Number(parsed.bgmVolume))) {
            bgmVolume = Math.max(0, Math.min(1, Number(parsed.bgmVolume)));
          }
          if (Number.isFinite(Number(parsed.sfxVolume))) {
            sfxVolume = Math.max(0, Math.min(1, Number(parsed.sfxVolume)));
          }
        }
      } else {
        const legacyBgm = window.localStorage.getItem('omok_bgm_enabled');
        if (legacyBgm === 'false' || legacyBgm === '0') {
          bgmVolume = 0;
        }
      }
    } catch (_e) {}
    return { muted, bgmVolume, sfxVolume };
  }

  const initialAudioPrefs = loadStoredAudioPrefs();
  const audioBusState = {
    muted: initialAudioPrefs.muted,
    bgmVolume: initialAudioPrefs.bgmVolume,
    sfxVolume: initialAudioPrefs.sfxVolume
  };

  function saveAudioPrefsToStorage() {
    try {
      window.localStorage.setItem(AUDIO_PREFS_STORAGE_KEY, JSON.stringify({
        muted: Boolean(audioBusState.muted),
        bgmVolume: Number(audioBusState.bgmVolume.toFixed(2)),
        sfxVolume: Number(audioBusState.sfxVolume.toFixed(2))
      }));
      window.localStorage.setItem('omok_bgm_enabled', String(!audioBusState.muted && audioBusState.bgmVolume > 0));
    } catch (_e) {}
  }

  function getSharedAudioContext() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  }

  function applyAudioBusGain(immediate = false) {
    if (!sharedAudioBus || !sharedAudioBus.ctx) return;
    const ctx = sharedAudioBus.ctx;
    const now = ctx.currentTime;
    const masterTarget = audioBusState.muted ? 0.0001 : 1.0;
    const bgmTarget = audioBusState.muted ? 0.0001 : Math.max(0.0001, audioBusState.bgmVolume);
    const sfxTarget = audioBusState.muted ? 0.0001 : Math.max(0.0001, audioBusState.sfxVolume);
    if (immediate) {
      sharedAudioBus.masterGain.gain.setValueAtTime(masterTarget, now);
      sharedAudioBus.bgmGain.gain.setValueAtTime(bgmTarget, now);
      sharedAudioBus.sfxGain.gain.setValueAtTime(sfxTarget, now);
    } else {
      sharedAudioBus.masterGain.gain.setTargetAtTime(masterTarget, now, 0.03);
      sharedAudioBus.bgmGain.gain.setTargetAtTime(bgmTarget, now, 0.04);
      sharedAudioBus.sfxGain.gain.setTargetAtTime(sfxTarget, now, 0.03);
    }
  }

  function getSharedAudioBus() {
    const ctx = getSharedAudioContext();
    if (!ctx) return null;
    if (sharedAudioBus && sharedAudioBus.ctx === ctx) {
      return sharedAudioBus;
    }

    const masterGain = ctx.createGain();
    const bgmGain = ctx.createGain();
    const sfxGain = ctx.createGain();
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-16, ctx.currentTime);
    compressor.knee.setValueAtTime(18, ctx.currentTime);
    compressor.ratio.setValueAtTime(3.5, ctx.currentTime);
    compressor.attack.setValueAtTime(0.008, ctx.currentTime);
    compressor.release.setValueAtTime(0.18, ctx.currentTime);

    bgmGain.connect(masterGain);
    sfxGain.connect(masterGain);
    masterGain.connect(compressor);
    compressor.connect(ctx.destination);

    sharedAudioBus = { ctx, masterGain, bgmGain, sfxGain, compressor };
    applyAudioBusGain(true);
    return sharedAudioBus;
  }

  class SoundFX {
    constructor() {
      this.ctx = null;
      this.bus = null;
      this.enabled = true;
    }

    _ensureContext() {
      if (!this.enabled || audioBusState.muted || audioBusState.sfxVolume <= 0) return null;
      const bus = getSharedAudioBus();
      if (!bus || !bus.ctx) return null;
      this.bus = bus;
      this.ctx = bus.ctx;
      return bus.ctx;
    }

    /** Schedules a single oscillator note with optional frequency glide and exponential decay. */
    _playToneAt(delay, startFreq, endFreq, duration, type = 'sine', peakGain = 0.1, attack = 0.012) {
      const ctx = this._ensureContext();
      if (!ctx || peakGain <= 0) return;
      const start = ctx.currentTime + Math.max(0, delay);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, startFreq), start);
      if (endFreq && endFreq > 0 && endFreq !== startFreq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + Math.max(0.02, duration * 0.9));
      }
      gain.gain.setValueAtTime(0.0008, start);
      gain.gain.linearRampToValueAtTime(peakGain, start + Math.min(attack, duration * 0.35));
      gain.gain.exponentialRampToValueAtTime(0.0008, start + duration);
      osc.connect(gain);
      gain.connect(this.bus ? this.bus.sfxGain : ctx.destination);
      osc.start(start);
      osc.stop(start + duration + 0.025);
    }

    /** Schedules a filtered white-noise burst for percussive, wind, fire, or lock textures. */
    _playFilteredNoise(delay, duration, filterType, startFreq, endFreq, Q = 1.4, peakGain = 0.14, attackSec = null) {
      const ctx = this._ensureContext();
      if (!ctx || peakGain <= 0) return;
      const start = ctx.currentTime + Math.max(0, delay);
      const sampleRate = ctx.sampleRate || 44100;
      const len = Math.max(1, Math.floor(sampleRate * duration));
      const buffer = ctx.createBuffer(1, len, sampleRate);
      const data = buffer.getChannelData(0);
      if (attackSec !== null) {
        for (let i = 0; i < len; i++) {
          data[i] = Math.random() * 2 - 1;
        }
      } else {
        for (let i = 0; i < len; i++) {
          data[i] = (Math.random() * 2 - 1) * (1 - i / len);
        }
      }

      const src = ctx.createBufferSource();
      src.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.setValueAtTime(Math.max(40, startFreq), start);
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), start + Math.max(0.02, duration));
      filter.Q.setValueAtTime(Math.max(0.4, Q), start);

      const gain = ctx.createGain();
      const atk = attackSec !== null
        ? Math.max(0.005, Math.min(attackSec, duration * 0.65))
        : Math.min(0.018, duration * 0.3);
      gain.gain.setValueAtTime(0.0008, start);
      gain.gain.linearRampToValueAtTime(peakGain, start + atk);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + duration);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.bus ? this.bus.sfxGain : ctx.destination);
      src.start(start);
      src.stop(start + duration + 0.025);
    }

    _playNoiseBurst(duration, startFreq, endFreq, peakGain = 0.14) {
      this._playFilteredNoise(0, duration, 'bandpass', startFreq, endFreq, 1.4, peakGain);
    }

    playStone(player, delay = 0) {
      const baseFreq = player === BLACK ? 228 : (player === WHITE ? 332 : 278);
      const clickFreq = player === BLACK ? 980 : (player === WHITE ? 1320 : 1140);
      this._playToneAt(delay, baseFreq * 1.48, baseFreq * 0.52, 0.08, 'triangle', 0.22, 0.004);
      this._playToneAt(delay, clickFreq, clickFreq * 0.36, 0.028, 'sine', 0.085, 0.002);
      if (player === BLUE) {
        this._playToneAt(delay + 0.008, 556, 440, 0.055, 'sine', 0.038, 0.004);
      }
    }

    playLose() {
      const notes = [392.0, 349.23, 329.63, 261.63, 220.0];
      notes.forEach((freq, idx) => {
        const d = idx * 0.105;
        const dur = idx === notes.length - 1 ? 0.58 : 0.24;
        this._playToneAt(d, freq, freq * 0.985, dur, 'triangle', 0.11, 0.014);
        this._playToneAt(d, freq * 0.5, freq * 0.5, dur, 'sine', 0.085, 0.014);
      });
    }

    playDoubleStone(player) {
      this.playStone(player, 0);
      this.playStone(player === BLACK ? BLUE : player, 0.09);
    }

    playStepSelect() {
      this._playToneAt(0, 720, 960, 0.065, 'sine', 0.075, 0.005);
    }

    playForbidden() {
      this._playToneAt(0, 165, 125, 0.16, 'sawtooth', 0.08, 0.006);
    }

    playUndo() {
      this._playToneAt(0, 340, 210, 0.09, 'sine', 0.11, 0.005);
    }

    playGameStart() {
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
        this._playToneAt(idx * 0.055, freq, freq, 0.24, idx % 2 === 0 ? 'triangle' : 'sine', 0.095, 0.01);
      });
    }

    playWin(isDoubleFour = false) {
      const notes = isDoubleFour
        ? [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98]
        : [523.25, 659.25, 783.99, 1046.5, 1318.51];
      notes.forEach((freq, idx) => {
        const d = idx * 0.068;
        this._playToneAt(d, freq, freq, 0.42, 'triangle', 0.14, 0.018);
        this._playToneAt(d, freq * 0.5, freq * 0.5, 0.42, 'sine', 0.11, 0.018);
      });
    }

    playTurnStart() {
      this._playToneAt(0, 660, 660, 0.14, 'sine', 0.085, 0.01);
      this._playToneAt(0.065, 880, 880, 0.14, 'sine', 0.085, 0.01);
    }

    playTimeoutPenalty() {
      this._playToneAt(0, 580, 390, 0.11, 'square', 0.06, 0.006);
      this._playToneAt(0.11, 440, 260, 0.15, 'square', 0.065, 0.006);
    }

    playItemAcquire() {
      [587.33, 739.99, 880, 1174.66].forEach((freq, idx) => {
        this._playToneAt(idx * 0.042, freq, freq, 0.22, 'sine', 0.11, 0.01);
      });
    }

    playDraw() {
      this._playToneAt(0, 440, 440, 0.22, 'sine', 0.1, 0.008);
      this._playToneAt(0.11, 392, 392, 0.22, 'sine', 0.1, 0.008);
    }

    playShrink() {
      this._playToneAt(0, 360, 245, 0.13, 'sawtooth', 0.11, 0.015);
      this._playToneAt(0.14, 320, 190, 0.13, 'sawtooth', 0.11, 0.015);
      this._playToneAt(0, 175, 52, 0.48, 'triangle', 0.19, 0.035);
      this._playNoiseBurst(0.28, 480, 110, 0.085);
    }

    // Falling star glissando ("별이 떨어지는듯한 뾰로롱~ 하는 소리")
    playDropJoker() {
      const starNotes = [2349.32, 1760.0, 1318.51, 987.77, 1318.51, 1760.0, 2093.0];
      starNotes.forEach((freq, idx) => {
        this._playToneAt(idx * 0.042, freq, freq * 1.03, 0.28, 'sine', idx < 4 ? 0.1 : 0.12, 0.006);
      });
      this._playToneAt(0.22, 1567.98, 2637.02, 0.34, 'triangle', 0.065, 0.02);
    }

    playJokerSpawn() {
      this.playDropJoker();
    }

    playItemSpawn() {
      this._playToneAt(0, 783.99, 783.99, 0.2, 'sine', 0.09, 0.012);
      this._playToneAt(0.065, 1046.5, 1046.5, 0.2, 'sine', 0.09, 0.012);
    }

    playItemPickup() {
      [523.25, 659.25, 987.77].forEach((freq, idx) => {
        this._playToneAt(idx * 0.045, freq, freq, 0.18, 'triangle', 0.105, 0.01);
      });
    }

    // Crisp shatter/pop ("터지는듯한 소리" — distinct from bomb's heavy explosion)
    playDestroy() {
      this._playToneAt(0, 235, 52, 0.21, 'sawtooth', 0.19, 0.008);
      this._playToneAt(0.02, 540, 160, 0.13, 'triangle', 0.13, 0.005);
      this._playFilteredNoise(0, 0.22, 'bandpass', 2200, 260, 1.2, 0.19);
    }

    // Massive intense explosion ("부수고 두기의 소리보다 강렬하고 폭발적인 소리" — shared by bomb_stone & landmine)
    playHeavyExplosion() {
      this._playToneAt(0, 112, 22, 0.64, 'sine', 0.3, 0.01);
      this._playToneAt(0, 165, 32, 0.45, 'sawtooth', 0.18, 0.008);
      this._playToneAt(0.075, 90, 25, 0.56, 'triangle', 0.24, 0.012);
      this._playFilteredNoise(0, 0.66, 'lowpass', 1450, 72, 0.9, 0.28);
      this._playFilteredNoise(0.04, 0.38, 'bandpass', 2400, 240, 1.1, 0.18);
    }

    // Bomb stone placement (heavy iron thud + sizzling fuse spark)
    playBombPlant() {
      this._playToneAt(0, 180, 62, 0.14, 'triangle', 0.2, 0.006);
      this._playFilteredNoise(0.03, 0.22, 'bandpass', 4800, 2400, 3.0, 0.085);
    }

    // Landmine stealth arming (muted earth tamp + sharp trip-pin click)
    playLandminePlant() {
      this._playToneAt(0, 155, 78, 0.09, 'sine', 0.14, 0.006);
      this._playFilteredNoise(0, 0.08, 'lowpass', 580, 180, 1.0, 0.09);
      this._playToneAt(0.07, 1780, 1180, 0.045, 'triangle', 0.085, 0.003);
    }

    // Metallic padlock snapping shut ("자물쇠가 잠기는듯한 소리")
    playLock() {
      this._playToneAt(0, 1480, 760, 0.05, 'triangle', 0.13, 0.002);
      this._playFilteredNoise(0, 0.045, 'bandpass', 3200, 1400, 3.6, 0.1);
      this._playToneAt(0.065, 1980, 1120, 0.055, 'triangle', 0.14, 0.002);
      this._playToneAt(0.115, 220, 68, 0.11, 'triangle', 0.18, 0.004);
      this._playFilteredNoise(0.11, 0.08, 'bandpass', 2600, 820, 3.2, 0.13);
    }

    // Solid heavy slate dropping & landing ("단단한 물체가 떨어지거나 생기는 소리")
    playStoneWall() {
      this._playToneAt(0, 128, 34, 0.26, 'triangle', 0.24, 0.005);
      this._playToneAt(0, 340, 88, 0.12, 'sine', 0.16, 0.004);
      this._playFilteredNoise(0, 0.22, 'lowpass', 620, 95, 1.1, 0.16);
      this._playToneAt(0.09, 112, 38, 0.22, 'triangle', 0.18, 0.005);
      this._playFilteredNoise(0.09, 0.16, 'lowpass', 480, 90, 1.1, 0.11);
    }

    // Steel shield clash ("철끼리 부딪히는 소리")
    playMetallicShield() {
      const clangs = [
        [0, 920, 895, 0.36, 0.11],
        [0, 1485, 1455, 0.38, 0.095],
        [0.01, 2390, 2340, 0.34, 0.07],
        [0.035, 1310, 1290, 0.36, 0.08],
        [0.045, 3180, 3090, 0.28, 0.055]
      ];
      clangs.forEach(([d, f1, f2, dur, g]) => {
        this._playToneAt(d, f1, f2, dur, d === 0 ? 'triangle' : 'sine', g, 0.003);
      });
      this._playFilteredNoise(0, 0.09, 'bandpass', 4200, 1600, 2.8, 0.13);
    }

    // Grand brass horn fanfare ("웅장한 나팔같은 소리")
    playSanctuary() {
      const ctx = this._ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(560, now);
      filter.frequency.linearRampToValueAtTime(2400, now + 0.22);
      filter.frequency.exponentialRampToValueAtTime(1150, now + 0.98);
      filter.Q.setValueAtTime(1.1, now);
      filter.connect(this.bus ? this.bus.sfxGain : ctx.destination);

      const scheduleHorn = (delay, freq, dur, peakGain) => {
        const start = now + delay;
        const osc = ctx.createOscillator();
        const sub = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        sub.type = 'triangle';
        osc.frequency.setValueAtTime(freq, start);
        sub.frequency.setValueAtTime(freq * 0.5, start);
        gain.gain.setValueAtTime(0.0008, start);
        gain.gain.linearRampToValueAtTime(peakGain, start + 0.045);
        gain.gain.setValueAtTime(peakGain * 0.85, start + Math.max(0.06, dur * 0.55));
        gain.gain.exponentialRampToValueAtTime(0.0008, start + dur);
        osc.connect(gain);
        sub.connect(gain);
        gain.connect(filter);
        osc.start(start);
        sub.start(start);
        osc.stop(start + dur + 0.03);
        sub.stop(start + dur + 0.03);
      };

      scheduleHorn(0.0, 261.63, 0.18, 0.09);  // C4 pickup
      scheduleHorn(0.11, 392.0, 0.18, 0.1);    // G4 pickup
      scheduleHorn(0.22, 523.25, 0.78, 0.12);  // C5 sustain
      scheduleHorn(0.22, 329.63, 0.78, 0.085); // E4 harmony
      scheduleHorn(0.22, 196.0, 0.82, 0.09);   // G3 bass horn
      scheduleHorn(0.32, 659.25, 0.68, 0.08);  // E5 crown
    }

    // Sweeping blazing fire rush ("불이 퍼지고 지나가는 소리" — line_laser)
    playLaser(isCross = false) {
      this._playFilteredNoise(0, isCross ? 0.68 : 0.54, 'bandpass', 260, 1750, 1.15, isCross ? 0.24 : 0.2);
      this._playFilteredNoise(0.14, isCross ? 0.52 : 0.4, 'bandpass', 1600, 240, 1.0, isCross ? 0.19 : 0.15);
      this._playToneAt(0, 145, 52, isCross ? 0.56 : 0.44, 'sawtooth', 0.11, 0.04);
      this._playFilteredNoise(0.06, 0.34, 'highpass', 2600, 1200, 1.4, 0.07);
    }

    // Kinetic push rush ("밀려나는 듯한 소리")
    playShockwave() {
      this._playToneAt(0, 220, 40, 0.34, 'sawtooth', 0.19, 0.015);
      this._playFilteredNoise(0, 0.32, 'bandpass', 280, 1180, 1.5, 0.17);
      this._playFilteredNoise(0.1, 0.24, 'bandpass', 960, 160, 1.2, 0.14);
    }

    // Magnetic hum & metallic attraction ("자석끼리 반응하여 우웅 하는듯한 소리")
    playMagnet() {
      this._playToneAt(0, 108, 168, 0.42, 'triangle', 0.17, 0.035);
      this._playToneAt(0, 114.5, 176, 0.42, 'sine', 0.15, 0.035);
      this._playToneAt(0.05, 224, 336, 0.34, 'sine', 0.065, 0.04);
      this._playFilteredNoise(0.06, 0.28, 'bandpass', 320, 740, 3.2, 0.06);
      this._playToneAt(0.32, 680, 420, 0.055, 'triangle', 0.11, 0.004);
    }

    // Fluid paint/ink wash ("색칠 되는 소리" — chain_infect & color_shuffle)
    playInfect() {
      this._playFilteredNoise(0, 0.28, 'bandpass', 620, 2250, 1.8, 0.12);
      this._playFilteredNoise(0.12, 0.24, 'bandpass', 1800, 720, 1.6, 0.09);
      [
        [0, 380, 620],
        [0.055, 520, 860],
        [0.11, 660, 1040],
        [0.165, 820, 1280]
      ].forEach(([d, f1, f2]) => {
        this._playToneAt(d, f1, f2, 0.14, 'sine', 0.095, 0.012);
      });
    }

    // Ethereal psychic levitation shimmer ("신비로운 소리" — telekinesis)
    playTelekinesis() {
      this._playToneAt(0, 392.0, 493.88, 0.48, 'sine', 0.11, 0.045);
      this._playToneAt(0, 397.0, 498.5, 0.48, 'sine', 0.095, 0.045);
      this._playToneAt(0.09, 587.33, 739.99, 0.44, 'triangle', 0.075, 0.04);
      this._playToneAt(0.18, 880.0, 1174.66, 0.42, 'sine', 0.07, 0.04);
      this._playFilteredNoise(0.04, 0.36, 'bandpass', 920, 2200, 3.5, 0.045);
    }

    // Serene mystical cosmic triad ("좀 더 신비롭고 아름다운 소리" — tricolor_cycle)
    playTricolorCycle() {
      const chords = [
        { d: 0.0, freqs: [220.0, 329.63, 493.88, 659.25] },
        { d: 0.16, freqs: [246.94, 369.99, 554.37, 739.99] },
        { d: 0.32, freqs: [277.18, 415.30, 622.25, 987.77, 1318.51] }
      ];
      chords.forEach((ch) => {
        ch.freqs.forEach((f, idx) => {
          this._playToneAt(
            ch.d + idx * 0.025,
            f,
            f * 1.005,
            0.62,
            idx % 2 === 0 ? 'sine' : 'triangle',
            idx === 0 ? 0.095 : 0.068,
            0.035
          );
        });
      });
      this._playFilteredNoise(0.08, 0.55, 'bandpass', 1400, 2800, 3.0, 0.032);
    }

    playSwap() {
      this._playToneAt(0, 340, 760, 0.18, 'triangle', 0.13, 0.015);
      this._playToneAt(0.08, 820, 320, 0.18, 'triangle', 0.13, 0.015);
    }

    playMirrorFlip() {
      [659.25, 987.77, 1318.51, 987.77, 659.25].forEach((f, idx) => {
        this._playToneAt(idx * 0.045, f, f, 0.22, 'sine', 0.085, 0.008);
      });
      this._playFilteredNoise(0.04, 0.22, 'bandpass', 1800, 3600, 3.2, 0.045);
    }

    playAbsoluteDomain() {
      this._playToneAt(0, 98, 42, 0.42, 'triangle', 0.22, 0.015);
      [146.83, 220.0, 369.99, 440.0, 587.33].forEach((f, idx) => {
        this._playToneAt(0.04 + idx * 0.03, f, f, 0.72, idx < 2 ? 'triangle' : 'sine', 0.095, 0.025);
      });
      this.playLock();
    }

    playBarrier() {
      this.playLock();
    }

    playForceTarget() {
      this._playToneAt(0, 880, 960, 0.09, 'square', 0.06, 0.006);
      this._playToneAt(0.065, 1174.66, 1318.51, 0.12, 'square', 0.065, 0.006);
    }

    playFakeDeploy(player) {
      this.playDoubleStone(player);
      this._playToneAt(0.14, 1174.66, 1480, 0.16, 'sine', 0.065, 0.008);
      this._playToneAt(0.21, 987.77, 1318.51, 0.18, 'triangle', 0.055, 0.008);
    }

    playPandoraDrop() {
      this._playToneAt(0, 260, 95, 0.2, 'sawtooth', 0.11, 0.01);
      this._playFilteredNoise(0, 0.22, 'bandpass', 1500, 340, 1.5, 0.11);
      [783.99, 1046.5, 1396.91].forEach((f, idx) => {
        this._playToneAt(0.16 + idx * 0.055, f, f, 0.24, 'sine', 0.095, 0.01);
      });
    }

    playSlotShift() {
      [520, 620, 740, 880, 1046.5].forEach((f, idx) => {
        this._playToneAt(idx * 0.045, f, f * 0.92, 0.045, 'triangle', 0.085, 0.004);
      });
      this._playToneAt(0.24, 1318.51, 1318.51, 0.28, 'sine', 0.11, 0.01);
      this._playToneAt(0.27, 1567.98, 1567.98, 0.28, 'sine', 0.095, 0.01);
    }

    playUnderdogRally() {
      [392.0, 493.88, 587.33, 783.99].forEach((f, idx) => {
        this._playToneAt(idx * 0.048, f, f, 0.24, 'triangle', 0.095, 0.012);
      });
      this._playFilteredNoise(0.06, 0.24, 'bandpass', 700, 2100, 1.8, 0.085);
    }

    playSteal() {
      this._playToneAt(0, 390, 980, 0.14, 'triangle', 0.11, 0.008);
      this._playToneAt(0.09, 980, 660, 0.14, 'sine', 0.095, 0.008);
    }

    playCopyMimic() {
      this._playToneAt(0, 740, 740, 0.14, 'sine', 0.1, 0.008);
      this._playToneAt(0.085, 740, 1108.73, 0.2, 'sine', 0.085, 0.008);
    }

    playOverclockInsert() {
      this._playToneAt(0, 330, 660, 0.18, 'triangle', 0.11, 0.015);
      this._playToneAt(0.08, 660, 990, 0.2, 'sine', 0.095, 0.012);
    }

    playOverclockReady() {
      [523.25, 783.99, 1046.5, 1567.98].forEach((f, idx) => {
        this._playToneAt(idx * 0.04, f, f * 1.02, 0.26, idx >= 2 ? 'triangle' : 'sine', 0.095, 0.008);
      });
    }

    playReverse() {
      this._playToneAt(0, 220, 760, 0.28, 'triangle', 0.13, 0.04);
      [587.33, 880, 440, 659.25].forEach((freq, idx) => {
        this._playToneAt(0.04 + idx * 0.055, freq, freq, 0.22, idx % 2 === 0 ? 'triangle' : 'sine', 0.12, 0.012);
      });
      this._playNoiseBurst(0.14, 1800, 420, 0.04);
    }

    playOpponentItemAlert(isOverclocked = false) {
      const notes = isOverclocked ? [783.99, 1046.5, 1318.51] : [659.25, 987.77];
      notes.forEach((freq, idx) => {
        this._playToneAt(idx * 0.06, freq, freq, 0.24, isOverclocked ? 'triangle' : 'sine', isOverclocked ? 0.12 : 0.1, 0.014);
      });
    }

    playStoneExpire() {
      [987.77, 739.99, 554.37, 392.0].forEach((freq, idx) => {
        this._playToneAt(idx * 0.05, freq, freq, 0.22, idx % 2 === 0 ? 'sine' : 'triangle', 0.095, 0.01);
      });
      this._playNoiseBurst(0.18, 1400, 320, 0.045);
    }

    playGearRotate() {
      [180, 230, 145].forEach((freq, idx) => {
        this._playToneAt(idx * 0.065, freq, freq * 0.72, 0.065, 'square', 0.06, 0.008);
      });
    }

    playMutantSpawn() {
      [493.88, 622.25, 739.99, 587.33].forEach((freq, idx) => {
        this._playToneAt(idx * 0.05, freq, freq, 0.22, 'sine', 0.085, 0.012);
      });
    }

    playPersonalAlert() {
      this._playToneAt(0, 620, 620, 0.12, 'triangle', 0.11, 0.01);
      this._playToneAt(0.09, 880, 880, 0.12, 'triangle', 0.11, 0.01);
    }

    playTimerTick(urgent = false) {
      this._playToneAt(0, urgent ? 980 : 760, urgent ? 640 : 520, 0.06, urgent ? 'triangle' : 'sine', urgent ? 0.08 : 0.045, 0.006);
    }

    playMapForecast(mapId) {
      if (mapId === 'lightning_plain') {
        // Distant low thunder rumble + faint static crackle
        this._playFilteredNoise(0, 0.38, 'lowpass', 260, 85, 0.9, 0.075, 0.08);
        this._playFilteredNoise(0.04, 0.10, 'highpass', 3200, 1400, 1.2, 0.032, 0.01);
        this._playToneAt(0.02, 115, 68, 0.24, 'triangle', 0.042, 0.03);
        return;
      }
      if (mapId === 'gale_canyon') {
        // Soft approaching canyon wind swell
        this._playFilteredNoise(0, 0.36, 'bandpass', 280, 820, 2.8, 0.068, 0.14);
        this._playFilteredNoise(0.20, 0.28, 'bandpass', 780, 320, 2.6, 0.048, 0.05);
        this._playToneAt(0.06, 330, 510, 0.30, 'sine', 0.028, 0.08);
        return;
      }
      if (mapId === 'fog_forest') {
        // Whispering mist breath + soft eerie minor interval
        this._playFilteredNoise(0, 0.40, 'lowpass', 540, 210, 1.0, 0.052, 0.14);
        this._playToneAt(0.04, 293.66, 277.18, 0.28, 'sine', 0.036, 0.06);
        this._playToneAt(0.14, 349.23, 329.63, 0.28, 'sine', 0.030, 0.06);
        return;
      }
      if (mapId === 'lava_zone') {
        // Faint underground magma rumble + 2 soft bubbles
        this._playFilteredNoise(0, 0.34, 'lowpass', 300, 105, 1.1, 0.065, 0.09);
        this._playToneAt(0.05, 145, 275, 0.09, 'sine', 0.042, 0.015);
        this._playToneAt(0.17, 175, 330, 0.085, 'sine', 0.038, 0.015);
        return;
      }
      if (mapId === 'treasure_vault') {
        // Soft sparkle preview chime
        this._playToneAt(0, 987.77, 987.77, 0.18, 'sine', 0.048, 0.01);
        this._playToneAt(0.08, 1318.51, 1318.51, 0.22, 'sine', 0.052, 0.01);
        return;
      }
      this.playStepSelect();
    }

    playMapLightning() {
      // Heavy thunderclap impact + 3-stage rolling deep "쿠구궁~" rumble
      this._playFilteredNoise(0, 0.24, 'lowpass', 920, 140, 1.0, 0.26, 0.008);
      this._playToneAt(0, 118, 38, 0.28, 'sine', 0.20, 0.006);
      // Rolling stage 1 ("쿠-")
      this._playFilteredNoise(0.07, 0.62, 'lowpass', 340, 75, 1.1, 0.28, 0.03);
      this._playToneAt(0.08, 78, 34, 0.50, 'triangle', 0.14, 0.02);
      // Rolling stage 2 ("구-")
      this._playFilteredNoise(0.24, 0.78, 'lowpass', 260, 58, 1.2, 0.24, 0.05);
      this._playToneAt(0.26, 64, 28, 0.65, 'sine', 0.13, 0.03);
      // Rolling stage 3 ("궁~")
      this._playFilteredNoise(0.48, 1.05, 'lowpass', 190, 44, 1.0, 0.19, 0.08);
    }

    playMapGale() {
      // Two-stage rushing wind gust + whistling canyon air + low pressure whoosh
      this._playFilteredNoise(0, 0.40, 'bandpass', 240, 1850, 2.3, 0.19, 0.12);
      this._playFilteredNoise(0.24, 0.48, 'bandpass', 1700, 340, 2.1, 0.16, 0.08);
      this._playFilteredNoise(0.04, 0.56, 'lowpass', 240, 110, 0.8, 0.12, 0.12);
      this._playToneAt(0.05, 340, 740, 0.32, 'sine', 0.055, 0.07);
      this._playToneAt(0.32, 710, 290, 0.34, 'sine', 0.042, 0.04);
    }

    playMapFog() {
      // Dense drifting mist air + ethereal mysterious chord
      this._playFilteredNoise(0, 0.74, 'lowpass', 880, 190, 1.0, 0.13, 0.22);
      this._playFilteredNoise(0.06, 0.62, 'bandpass', 580, 300, 1.8, 0.075, 0.18);
      [293.66, 349.23, 440.0, 523.25].forEach((freq, idx) => {
        this._playToneAt(0.04 + idx * 0.07, freq, freq * 0.94, 0.48, idx % 2 === 0 ? 'sine' : 'triangle', 0.062 - idx * 0.006, 0.08);
      });
    }

    playMapLava() {
      // Deep tectonic eruption + sizzling steam + magma bubbles
      this._playFilteredNoise(0, 0.62, 'lowpass', 430, 88, 1.0, 0.20, 0.04);
      this._playToneAt(0, 136, 46, 0.42, 'sawtooth', 0.13, 0.016);
      this._playFilteredNoise(0.05, 0.48, 'bandpass', 1450, 480, 1.6, 0.12, 0.05);
      this._playToneAt(0.08, 165, 355, 0.11, 'sine', 0.075, 0.014);
      this._playToneAt(0.20, 215, 430, 0.10, 'sine', 0.068, 0.014);
      this._playToneAt(0.32, 150, 315, 0.11, 'sine', 0.060, 0.014);
    }

    playMapTreasure() {
      // Sparkling golden arpeggio + high shimmer
      [783.99, 987.77, 1174.66, 1567.98, 1975.53].forEach((freq, idx) => {
        this._playToneAt(idx * 0.052, freq, freq, 0.28, idx % 2 === 0 ? 'sine' : 'triangle', 0.095, 0.008);
      });
      this._playFilteredNoise(0.04, 0.24, 'highpass', 4200, 2600, 1.0, 0.045, 0.03);
    }

    playLightningRod() {
      this._playToneAt(0, 740, 1480, 0.14, 'triangle', 0.095, 0.005);
      this._playToneAt(0.07, 1174.66, 1760, 0.22, 'sine', 0.085, 0.01);
    }

    playThunderCloud() {
      this._playFilteredNoise(0, 0.34, 'bandpass', 520, 180, 1.2, 0.09, 0.04);
      this._playToneAt(0.05, 180, 92, 0.30, 'sawtooth', 0.06, 0.02);
    }

    playGustBlow() {
      this._playFilteredNoise(0, 0.42, 'bandpass', 1400, 380, 1.6, 0.11, 0.03);
      this._playToneAt(0.03, 360, 190, 0.28, 'sine', 0.055, 0.02);
    }

    playAnchorDrop() {
      this._playToneAt(0, 170, 62, 0.28, 'triangle', 0.14, 0.004);
      this._playToneAt(0.06, 320, 220, 0.18, 'sine', 0.08, 0.01);
    }

    playSmokeBomb() {
      // Crisp canister pop followed by sustained "스스스~" pressurized smoke hiss
      this._playToneAt(0, 240, 110, 0.08, 'triangle', 0.055, 0.008);
      this._playFilteredNoise(0.02, 0.95, 'bandpass', 4800, 2200, 1.8, 0.13, 0.06);
      this._playFilteredNoise(0.08, 1.10, 'highpass', 3400, 1600, 1.1, 0.07, 0.09);
      this._playFilteredNoise(0.01, 0.75, 'lowpass', 750, 260, 0.85, 0.05, 0.05);
    }

    playFogPeek() {
      [587.33, 880, 1318.51].forEach((f, idx) => {
        this._playToneAt(idx * 0.06, f, f * 1.04, 0.22, 'sine', 0.07, 0.01);
      });
    }

    playCoolLava() {
      this._playFilteredNoise(0, 0.26, 'bandpass', 2400, 950, 1.4, 0.09, 0.02);
      this._playToneAt(0.05, 392, 587.33, 0.22, 'triangle', 0.085, 0.01);
    }

    playOpenFissure() {
      this._playToneAt(0, 145, 58, 0.34, 'sawtooth', 0.08, 0.01);
      this._playFilteredNoise(0.04, 0.32, 'lowpass', 950, 260, 1.2, 0.10, 0.02);
    }

    playTreasureMagnet() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
        this._playToneAt(idx * 0.045, f, f, 0.20, 'sine', 0.09, 0.008);
      });
    }

    playGoldenDuplicator() {
      [659.25, 830.61, 987.77, 1318.51, 1661.22].forEach((f, idx) => {
        this._playToneAt(idx * 0.045, f, f, 0.24, 'triangle', 0.08, 0.008);
      });
    }

    playTimeLock() {
      this._playToneAt(0, 880, 880, 0.07, 'triangle', 0.09, 0.004);
      this._playToneAt(0.08, 1174.66, 1174.66, 0.08, 'triangle', 0.08, 0.004);
      this._playToneAt(0.16, 1567.98, 1318.51, 0.28, 'sine', 0.085, 0.008);
    }

    playTimeLockShieldBreak() {
      this._playFilteredNoise(0, 0.22, 'highpass', 3600, 1400, 1.4, 0.12, 0.006);
      this._playToneAt(0.01, 1480, 620, 0.18, 'triangle', 0.09, 0.005);
    }

    playGuardianDeploy() {
      [392, 493.88, 587.33, 783.99].forEach((f, idx) => {
        this._playToneAt(idx * 0.04, f, f * 1.02, 0.28, 'sine', 0.075, 0.012);
      });
    }

    playGuardianSacrifice() {
      this._playToneAt(0, 523.25, 220, 0.36, 'sine', 0.12, 0.008);
      this._playToneAt(0.03, 783.99, 392, 0.30, 'triangle', 0.095, 0.008);
      this._playFilteredNoise(0.05, 0.28, 'bandpass', 2400, 800, 1.5, 0.10, 0.01);
    }

    playThornDeploy() {
      this._playToneAt(0, 260, 130, 0.18, 'sawtooth', 0.075, 0.006);
      this._playToneAt(0.06, 620, 420, 0.16, 'triangle', 0.085, 0.005);
    }

    playThornCounter() {
      [0, 0.06, 0.12].forEach((d, idx) => {
        this._playToneAt(d, 980 + idx * 140, 340, 0.12, 'sawtooth', 0.085, 0.004);
      });
      this._playFilteredNoise(0.04, 0.24, 'bandpass', 2800, 900, 1.6, 0.11, 0.008);
    }

    playAfterimageRevive() {
      [440, 554.37, 659.25, 880, 1108.73].forEach((f, idx) => {
        this._playToneAt(idx * 0.05, f, f * 1.03, 0.30, 'sine', 0.075, 0.012);
      });
    }

    playShieldBreaker() {
      this._playToneAt(0, 180, 55, 0.28, 'sawtooth', 0.13, 0.004);
      this._playFilteredNoise(0.01, 0.26, 'bandpass', 2200, 620, 1.3, 0.14, 0.005);
      this._playToneAt(0.05, 740, 240, 0.22, 'triangle', 0.09, 0.005);
    }

    playChainCurse() {
      [0, 0.07, 0.14].forEach((d, idx) => {
        this._playToneAt(d, 660 - idx * 70, 440 - idx * 50, 0.11, 'square', 0.055, 0.004);
      });
      this._playFilteredNoise(0.02, 0.22, 'highpass', 3200, 1800, 1.6, 0.07, 0.008);
    }

    playChainBreak() {
      this._playFilteredNoise(0, 0.30, 'bandpass', 3000, 700, 1.4, 0.14, 0.006);
      this._playToneAt(0.02, 520, 120, 0.32, 'sawtooth', 0.10, 0.005);
      this._playToneAt(0.09, 340, 95, 0.26, 'triangle', 0.095, 0.005);
    }

    playSpreadingEmber() {
      this._playFilteredNoise(0, 0.42, 'bandpass', 1800, 520, 1.3, 0.12, 0.02);
      this._playToneAt(0.02, 260, 115, 0.30, 'sawtooth', 0.075, 0.01);
    }

    playIceSlide() {
      this._playFilteredNoise(0, 0.44, 'highpass', 4600, 1800, 1.6, 0.09, 0.02);
      [1046.5, 1318.51, 1567.98].forEach((f, idx) => {
        this._playToneAt(idx * 0.055, f, f * 1.06, 0.22, 'sine', 0.068, 0.01);
      });
    }

    playMimicDeploy() {
      this._playToneAt(0, 310, 440, 0.12, 'triangle', 0.075, 0.008);
      this._playToneAt(0.11, 466.16, 293.66, 0.16, 'sine', 0.07, 0.008);
    }

    playMimicTrap() {
      this._playToneAt(0, 220, 110, 0.24, 'sawtooth', 0.12, 0.004);
      this._playToneAt(0.07, 587.33, 277.18, 0.28, 'square', 0.075, 0.006);
      this._playFilteredNoise(0.02, 0.25, 'bandpass', 1900, 540, 1.5, 0.12, 0.008);
    }

    playFakeMaterialize() {
      [392, 523.25, 659.25, 1046.5].forEach((f, idx) => {
        this._playToneAt(idx * 0.045, f, f * 1.04, 0.34, 'triangle', 0.095, 0.008);
      });
      this._playFilteredNoise(0.04, 0.26, 'highpass', 3000, 1400, 1.3, 0.08, 0.01);
    }

    playCalamityCast() {
      this._playToneAt(0, 110, 55, 0.45, 'sawtooth', 0.12, 0.015);
      [220, 277.18, 329.63, 440, 659.25].forEach((f, idx) => {
        this._playToneAt(0.04 + idx * 0.045, f, f * 1.02, 0.38, 'triangle', 0.095, 0.01);
      });
      this._playFilteredNoise(0.03, 0.36, 'bandpass', 1400, 420, 1.4, 0.11, 0.012);
    }

    playCalamityStrike() {
      this._playFilteredNoise(0, 0.34, 'bandpass', 2600, 520, 1.3, 0.16, 0.005);
      this._playToneAt(0, 640, 110, 0.28, 'sawtooth', 0.13, 0.004);
      this._playToneAt(0.04, 240, 72, 0.36, 'triangle', 0.11, 0.006);
      this._playToneAt(0.02, 1280, 320, 0.18, 'sine', 0.08, 0.003);
    }

    // 8 High-Risk High-Return Item SFX
    playBloodOath() {
      this._playToneAt(0, 196, 74, 0.28, 'sawtooth', 0.14, 0.006);
      this._playFilteredNoise(0.02, 0.22, 'bandpass', 1800, 380, 1.4, 0.13, 0.008);
      [523.25, 659.25, 987.77].forEach((f, idx) => {
        this._playToneAt(0.14 + idx * 0.05, f, f * 1.02, 0.34, 'triangle', 0.095, 0.01);
      });
    }

    playLastStand() {
      this._playToneAt(0, 130.81, 98.0, 0.56, 'triangle', 0.22, 0.008);
      this._playToneAt(0.04, 261.63, 261.63, 0.48, 'sawtooth', 0.08, 0.018);
      [392.0, 523.25, 783.99].forEach((f, idx) => {
        this._playToneAt(0.08 + idx * 0.045, f, f, 0.42, 'sine', 0.09, 0.012);
      });
      this._playFilteredNoise(0, 0.14, 'bandpass', 3400, 1200, 2.2, 0.11, 0.005);
    }

    playMeteorSacrifice() {
      this._playToneAt(0, 920, 110, 0.24, 'sawtooth', 0.12, 0.008);
      this._playFilteredNoise(0, 0.24, 'bandpass', 2600, 420, 1.3, 0.14, 0.01);
      this._playToneAt(0.16, 110, 22, 0.72, 'sine', 0.32, 0.008);
      this._playToneAt(0.17, 155, 28, 0.54, 'sawtooth', 0.20, 0.008);
      this._playFilteredNoise(0.16, 0.74, 'lowpass', 1650, 68, 0.9, 0.30, 0.01);
    }

    playAssassinatePact() {
      this._playFilteredNoise(0, 0.11, 'highpass', 4200, 1400, 1.6, 0.14, 0.003);
      this._playToneAt(0, 1480, 320, 0.11, 'sawtooth', 0.11, 0.003);
      this._playFilteredNoise(0.11, 0.13, 'highpass', 4600, 1200, 1.6, 0.15, 0.003);
      this._playToneAt(0.11, 1660, 280, 0.12, 'sawtooth', 0.11, 0.003);
      this._playToneAt(0.24, 659.25, 880, 0.20, 'sine', 0.075, 0.008);
    }

    playOverdriveLeap() {
      this._playToneAt(0, 587.33, 880, 0.14, 'sawtooth', 0.11, 0.005);
      this._playToneAt(0.11, 880, 1318.51, 0.16, 'sawtooth', 0.12, 0.005);
      this._playToneAt(0.22, 1174.66, 1760, 0.24, 'triangle', 0.11, 0.008);
      this._playFilteredNoise(0.02, 0.26, 'bandpass', 2400, 900, 2.0, 0.09, 0.006);
    }

    playCataclysmSwap() {
      this._playFilteredNoise(0, 0.52, 'bandpass', 280, 2100, 2.2, 0.17, 0.06);
      this._playFilteredNoise(0.22, 0.42, 'bandpass', 1900, 360, 2.0, 0.14, 0.05);
      [330, 440, 587.33, 493.88, 659.25].forEach((f, idx) => {
        this._playToneAt(idx * 0.065, f, f * 1.15, 0.16, 'triangle', 0.08, 0.008);
      });
    }

    playCrownDeploy() {
      [261.63, 392.0, 523.25, 659.25, 783.99].forEach((f, idx) => {
        this._playToneAt(idx * 0.045, f, f, 0.46, idx < 2 ? 'triangle' : 'sine', 0.10, 0.015);
      });
    }

    playCrownAwaken() {
      [392.0, 523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98].forEach((f, idx) => {
        this._playToneAt(idx * 0.052, f, f * 1.01, 0.56, idx % 2 === 0 ? 'triangle' : 'sine', 0.12, 0.012);
      });
      this._playFilteredNoise(0.08, 0.35, 'highpass', 3800, 2200, 1.2, 0.06, 0.03);
    }

    playCrownBreak() {
      this._playFilteredNoise(0, 0.34, 'bandpass', 3400, 620, 1.4, 0.18, 0.005);
      this._playToneAt(0, 987.77, 293.66, 0.28, 'sawtooth', 0.13, 0.005);
      this._playToneAt(0.12, 622.25, 196.0, 0.34, 'triangle', 0.13, 0.006);
      this._playToneAt(0.24, 440, 220, 0.32, 'square', 0.075, 0.008);
    }

    playDiceRoll(success = true) {
      [0, 0.055, 0.11, 0.165].forEach((d, idx) => {
        this._playToneAt(d, 520 + idx * 120, 380 + idx * 90, 0.045, 'triangle', 0.09, 0.003);
      });
      if (success) {
        [587.33, 739.99, 880, 1174.66, 1479.98].forEach((f, idx) => {
          this._playToneAt(0.22 + idx * 0.048, f, f, 0.32, idx % 2 === 0 ? 'triangle' : 'sine', 0.11, 0.008);
        });
      } else {
        this._playToneAt(0.22, 311.13, 277.18, 0.18, 'sawtooth', 0.11, 0.008);
        this._playToneAt(0.38, 246.94, 146.83, 0.36, 'sawtooth', 0.12, 0.01);
        this._playFilteredNoise(0.24, 0.28, 'bandpass', 1400, 280, 1.3, 0.11, 0.008);
      }
    }
  }

  class AdaptiveBGM {
    constructor() {
      this.ctx = null;
      this.bus = null;
      this.masterFilter = null;
      this.masterGain = null;
      this.lobbyFilter = null;
      this.lobbyGain = null;
      this.noiseBuffer = null;

      this.enabled = true;
      this.unlocked = false;
      this.shouldPlay = false;
      this.mode = 'off'; // 'off' | 'lobby' | 'game'
      this.level = 0;
      this.bpm = 86;
      this.filterHz = 1000;
      this.imminent = false;
      this.finalTurn = false;

      this.timerId = null;
      this.fadeStopId = null;
      this.stepIndex = 0;
      this.nextNoteTime = 0;
    }

    _ensureAudioGraph() {
      const bus = getSharedAudioBus();
      if (!bus || !bus.ctx) return null;
      const ctx = bus.ctx;
      if (this.ctx === ctx && this.masterGain && this.masterFilter && this.lobbyGain && this.lobbyFilter) {
        return ctx;
      }

      this.ctx = ctx;
      this.bus = bus;

      this.masterFilter = ctx.createBiquadFilter();
      this.masterFilter.type = 'lowpass';
      this.masterFilter.frequency.setValueAtTime(this.filterHz, ctx.currentTime);
      this.masterFilter.Q.setValueAtTime(0.85, ctx.currentTime);

      this.masterGain = ctx.createGain();
      this.masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
      this.masterFilter.connect(this.masterGain);
      this.masterGain.connect(bus.bgmGain);

      this.lobbyFilter = ctx.createBiquadFilter();
      this.lobbyFilter.type = 'lowpass';
      this.lobbyFilter.frequency.setValueAtTime(920, ctx.currentTime);
      this.lobbyFilter.Q.setValueAtTime(0.7, ctx.currentTime);

      this.lobbyGain = ctx.createGain();
      this.lobbyGain.gain.setValueAtTime(0.0001, ctx.currentTime);
      this.lobbyFilter.connect(this.lobbyGain);
      this.lobbyGain.connect(bus.bgmGain);

      const bufLen = Math.max(1, Math.floor(ctx.sampleRate * 0.18));
      const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufLen; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
      return ctx;
    }

    unlock() {
      if (this.unlocked && this.ctx && this.ctx.state === 'running') return;
      const ctx = this._ensureAudioGraph();
      if (!ctx) return;
      const markReady = () => {
        this.unlocked = true;
        this._syncPlayback();
      };
      if (ctx.state === 'suspended') {
        ctx.resume().then(markReady).catch(() => {});
      } else {
        markReady();
      }
    }

    setEnabled(enabled) {
      this.enabled = Boolean(enabled);
      if (this.enabled) {
        this._ensureAudioGraph();
      }
      this._syncPlayback();
    }

    setGameState(cfg) {
      if (!cfg) return;
      const nextMode = cfg.mode || (cfg.shouldPlay ? 'game' : 'off');
      const nextShouldPlay = nextMode !== 'off' && cfg.shouldPlay !== false;
      const modeChanged = this.mode !== nextMode;
      const restarting = !this.shouldPlay && nextShouldPlay;
      this.mode = nextShouldPlay ? nextMode : 'off';
      this.shouldPlay = nextShouldPlay;
      this.level = Math.max(0, Math.min(4, cfg.level || 0));
      this.bpm = Math.max(66, Math.min(165, cfg.bpm || (this.mode === 'lobby' ? 72 : 86)));
      this.filterHz = Math.max(700, Math.min(3800, cfg.filterHz || (this.mode === 'lobby' ? 900 : 1000)));
      this.imminent = Boolean(cfg.imminent);
      this.finalTurn = Boolean(cfg.finalTurn);

      if (restarting || modeChanged) {
        this.stepIndex = 0;
        if (this.ctx) {
          this.nextNoteTime = this.ctx.currentTime + 0.06;
        }
      }

      if (this.ctx && this.masterFilter) {
        this.masterFilter.frequency.setTargetAtTime(this.filterHz, this.ctx.currentTime, 0.25);
      }
      this._syncPlayback();
    }

    handleVisibilityChange() {
      this._syncPlayback();
    }

    _syncPlayback() {
      if (this.fadeStopId) {
        clearTimeout(this.fadeStopId);
        this.fadeStopId = null;
      }

      const active =
        this.enabled &&
        !audioBusState.muted &&
        audioBusState.bgmVolume > 0 &&
        this.unlocked &&
        this.shouldPlay &&
        this.mode !== 'off' &&
        !document.hidden;

      if (!active) {
        this._stopScheduler(true);
        return;
      }

      const ctx = this._ensureAudioGraph();
      if (!ctx) return;
      if (ctx.state === 'suspended') {
        ctx.resume().then(() => this._startSchedulerAndFadeIn()).catch(() => {});
      } else {
        this._startSchedulerAndFadeIn();
      }
    }

    _startSchedulerAndFadeIn() {
      const ctx = this.ctx;
      if (!ctx || !this.masterGain || !this.lobbyGain) return;
      if (!this.enabled || audioBusState.muted || audioBusState.bgmVolume <= 0 || !this.unlocked || !this.shouldPlay || document.hidden) return;

      const now = ctx.currentTime;
      if (this.mode === 'lobby') {
        // 부드러운 크로스페이드: 로비 채널 페이드 인, 인게임 채널 페이드 아웃
        this.lobbyGain.gain.setTargetAtTime(0.16, now, 0.32);
        this.masterGain.gain.setTargetAtTime(0.0001, now, 0.26);
      } else if (this.mode === 'game') {
        // 부드러운 크로스페이드: 인게임 채널 페이드 인, 로비 채널 페이드 아웃
        const targetVol = Math.min(0.24, 0.16 + this.level * 0.018);
        this.masterGain.gain.setTargetAtTime(targetVol, now, 0.34);
        this.lobbyGain.gain.setTargetAtTime(0.0001, now, 0.26);
      }

      if (this.timerId === null) {
        this.nextNoteTime = now + 0.06;
        this.timerId = setInterval(() => this._schedulerTick(), 30);
      }
    }

    _stopScheduler(fadeOut) {
      if (this.timerId !== null) {
        clearInterval(this.timerId);
        this.timerId = null;
      }
      if (this.ctx) {
        const now = this.ctx.currentTime;
        [this.masterGain, this.lobbyGain].forEach((g) => {
          if (!g) return;
          if (fadeOut) {
            g.gain.setTargetAtTime(0.0001, now, 0.12);
          } else {
            g.gain.setValueAtTime(0.0001, now);
          }
        });
      }
    }

    _schedulerTick() {
      const ctx = this.ctx;
      if (!ctx || !this.enabled || audioBusState.muted || audioBusState.bgmVolume <= 0 || !this.shouldPlay || this.mode === 'off' || document.hidden) return;
      if (ctx.state !== 'running') return;

      if (ctx.currentTime - this.nextNoteTime > 0.35) {
        this.nextNoteTime = ctx.currentTime + 0.04;
      }

      const lookahead = 0.12;
      while (this.nextNoteTime < ctx.currentTime + lookahead) {
        if (this.mode === 'lobby') {
          this._scheduleLobbyStep(this.stepIndex, this.nextNoteTime);
        } else {
          this._scheduleStep(this.stepIndex, this.nextNoteTime);
        }
        const stepDur = 60 / this.bpm / 4;
        this.nextNoteTime += stepDur;
        this.stepIndex = (this.stepIndex + 1) % 64;
      }
    }

    _playTone(time, freq, duration, type, peakGain, slideFreq = null, targetFilter = null) {
      const ctx = this.ctx;
      const destFilter = targetFilter || this.masterFilter;
      if (!ctx || !destFilter || peakGain <= 0) return;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, time);
      if (slideFreq && slideFreq > 0) {
        osc.frequency.exponentialRampToValueAtTime(slideFreq, time + duration * 0.85);
      }

      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(peakGain, time + Math.min(0.018, duration * 0.25));
      gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);

      osc.connect(gain);
      gain.connect(destFilter);
      osc.start(time);
      osc.stop(time + duration + 0.02);
    }

    _scheduleLobbyStep(step, time) {
      const bar = Math.floor(step / 16);
      const s = step % 16;
      const stepDur = 60 / this.bpm / 4;

      // 잔잔한 로비 대기 코드 진행: Dm9 -> Bbmaj7 -> Fmaj7 -> Asus4
      const lobbyPads = [
        [146.83, 220.0, 261.63, 329.63],
        [116.54, 174.61, 220.0, 293.66],
        [174.61, 261.63, 329.63, 440.0],
        [110.0, 164.81, 220.0, 293.66]
      ];
      const lobbyArps = [
        [293.66, 329.63, 440.0, 523.25],
        [293.66, 349.23, 440.0, 587.33],
        [261.63, 329.63, 440.0, 523.25],
        [220.0, 293.66, 329.63, 440.0]
      ];
      const pad = lobbyPads[bar];
      const arp = lobbyArps[bar];

      if (s === 0) {
        this._playTone(time, pad[0], stepDur * 15.5, 'sine', 0.095, null, this.lobbyFilter);
        this._playTone(time, pad[1], stepDur * 15.5, 'triangle', 0.042, null, this.lobbyFilter);
        this._playTone(time, pad[3], stepDur * 14, 'sine', 0.036, null, this.lobbyFilter);
      }

      if (s === 0 || s === 4 || s === 8 || s === 12 || s === 14) {
        const noteIdx = (Math.floor(s / 2) + bar) % arp.length;
        this._playTone(time, arp[noteIdx], stepDur * 3.8, 'sine', s % 8 === 0 ? 0.055 : 0.04, null, this.lobbyFilter);
      }
      if (s === 6 || s === 10) {
        this._playTone(time, arp[(s + bar) % arp.length] * 1.5, stepDur * 3.0, 'triangle', 0.025, null, this.lobbyFilter);
      }
    }

    _playKick(time, punch) {
      const ctx = this.ctx;
      if (!ctx || !this.masterFilter) return;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(125 + punch * 35, time);
      osc.frequency.exponentialRampToValueAtTime(42, time + 0.11);

      const peak = 0.24 + punch * 0.16;
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(peak, time + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.16);

      osc.connect(gain);
      gain.connect(this.masterFilter);
      osc.start(time);
      osc.stop(time + 0.18);
    }

    _playNoiseHit(time, highpassHz, duration, peakGain) {
      const ctx = this.ctx;
      if (!ctx || !this.masterFilter || !this.noiseBuffer || peakGain <= 0) return;

      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(highpassHz, time);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(peakGain, time + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);

      src.connect(hp);
      hp.connect(gain);
      gain.connect(this.masterFilter);
      src.start(time);
      src.stop(time + duration + 0.015);
    }

    _scheduleStep(step, time) {
      const lvl = this.level;
      const bar = Math.floor(step / 16);
      const s = step % 16;
      const stepDur = 60 / this.bpm / 4;

      // D minor -> Bb/C -> Gm -> A7 (harmonic minor C# in later phases)
      const rootsCalm = [146.83, 130.81, 98.00, 110.00];     // D3, C3, G2, A2
      const rootsTense = [73.42, 116.54, 98.00, 110.00];     // D2, Bb2, G2, A2
      const chordsCalm = [
        [293.66, 349.23, 440.00, 329.63], // Dm9
        [261.63, 329.63, 392.00, 440.00], // C6
        [293.66, 349.23, 392.00, 466.16], // Gm7
        [220.00, 293.66, 329.63, 440.00]  // Asus4/A
      ];
      const chordsTense = [
        [293.66, 349.23, 440.00, 587.33], // Dm
        [233.08, 293.66, 349.23, 466.16], // Bb
        [293.66, 349.23, 466.16, 587.33], // Gm
        [277.18, 329.63, 440.00, 554.37]  // A7 (C#4, E4, A4, C#5)
      ];

      const chord = lvl === 0 ? chordsCalm[bar] : chordsTense[bar];
      const bassBase = lvl === 0 ? rootsCalm[bar] : rootsTense[bar];

      // 1. Sustained warm chord pad at bar start (softer at max urgency so mix stays clean)
      if (s === 0) {
        const padGain = lvl >= 3 ? 0.045 : 0.07;
        const padDur = stepDur * 15;
        this._playTone(time, chord[0], padDur, 'triangle', padGain);
        this._playTone(time, chord[2], padDur, 'sine', padGain * 0.75);
      }

      // 2. Pluck / Harmonic-minor Arpeggio (sparseness shrinks as level rises)
      const arpPattern0 = [0, 3, 6, 10, 12, 14];
      const arpPattern1 = [0, 2, 4, 6, 8, 10, 12, 14];
      const arpPattern2 = [0, 2, 3, 6, 8, 10, 11, 14];
      const arpPatternIdx = (s + bar) % 4;
      const arpFreq = chord[arpPatternIdx];
      if (lvl === 0 && arpPattern0.indexOf(s) !== -1) {
        this._playTone(time, arpFreq, stepDur * 2.1, 'sine', 0.075);
      } else if (lvl === 1 && arpPattern1.indexOf(s) !== -1) {
        this._playTone(time, arpFreq, stepDur * 1.45, 'triangle', 0.072);
      } else if (lvl === 2 && arpPattern2.indexOf(s) !== -1) {
        this._playTone(time, arpFreq, stepDur * 1.15, 'triangle', 0.075);
      } else if (lvl === 3) {
        const up = s % 4 === 3 ? arpFreq * 2 : arpFreq;
        this._playTone(time, up, stepDur * 0.9, 'triangle', s % 2 === 0 ? 0.078 : 0.048);
      } else if (lvl >= 4) {
        const up = s % 2 === 1 ? arpFreq * 2 : arpFreq;
        this._playTone(time, up, stepDur * 0.85, s % 4 === 0 ? 'sawtooth' : 'triangle', s % 2 === 0 ? 0.075 : 0.055);
      }

      // 3. Driving Bass Line
      if (lvl === 0) {
        if (s === 0 || s === 8) {
          this._playTone(time, bassBase * 0.5, stepDur * 6, 'sine', s === 0 ? 0.14 : 0.08);
        }
      } else if (lvl <= 2) {
        if (s % 2 === 0) {
          const bFreq = s % 4 === 2 ? bassBase * 1.5 : bassBase;
          this._playTone(time, bFreq, stepDur * 1.4, 'triangle', lvl === 1 ? 0.12 : 0.145);
        }
      } else {
        // Phase 3-4: 16th-note octave ostinato
        const octMult = s % 2 === 0 ? 1 : 2;
        this._playTone(
          time,
          bassBase * octMult,
          stepDur * 0.92,
          s % 4 === 0 ? 'sawtooth' : 'triangle',
          s % 2 === 0 ? 0.15 : 0.095
        );
      }

      // 4. Drums & Heartbeat Kick
      if (this.imminent && ((this.finalTurn && s % 4 === 0) || (!this.finalTurn && s % 8 === 0))) {
        this._playKick(time, this.finalTurn ? 0.7 : 0.45);
      } else if (lvl === 2 && (s === 0 || s === 4 || s === 8 || s === 12 || s === 14)) {
        this._playKick(time, s % 8 === 0 ? 0.55 : 0.35);
      } else if (lvl === 3 && (s === 0 || s === 4 || s === 8 || s === 10 || s === 12)) {
        this._playKick(time, s % 8 === 0 ? 0.8 : 0.55);
      } else if (lvl >= 4 && (s === 0 || s === 3 || s === 4 || s === 8 || s === 10 || s === 12 || s === 14)) {
        this._playKick(time, s % 4 === 0 ? 0.95 : 0.65);
      }

      // Snare / Rim backbeat
      if (lvl === 1 && (s === 4 || s === 12)) {
        this._playNoiseHit(time, 2200, 0.045, 0.035);
      } else if (lvl >= 2 && (s === 4 || s === 12)) {
        this._playNoiseHit(time, 1400, 0.09, 0.075 + lvl * 0.015);
      }

      // Hi-hats
      if (lvl >= 1 && lvl <= 2 && s % 4 === 2) {
        this._playNoiseHit(time, 5200, 0.035, 0.035);
      } else if (lvl >= 3) {
        const accentHat = s % 2 === 0;
        this._playNoiseHit(time, 5800, accentHat ? 0.04 : 0.025, accentHat ? 0.055 : 0.028);
      }

      // 5. Tension Lead Melody (Phase 2+)
      if (lvl >= 2) {
        const leadBars = [
          { 0: 587.33, 6: 698.46, 8: 659.25, 12: 587.33 }, // D5 F5 E5 D5
          { 0: 466.16, 4: 587.33, 8: 698.46, 12: 523.25 }, // Bb4 D5 F5 C5
          { 0: 587.33, 6: 466.16, 8: 523.25, 12: 440.00 }, // D5 Bb4 C5 A4
          { 0: 440.00, 4: 554.37, 8: 659.25, 12: 554.37 }  // A4 C#5 E5 C#5
        ];
        const note = leadBars[bar][s];
        if (note) {
          this._playTone(
            time,
            note,
            stepDur * 3.2,
            lvl >= 3 ? 'sawtooth' : 'triangle',
            lvl >= 4 ? 0.068 : 0.05
          );
        }
      }
    }
  }

  // =========================================================================
  // DOM Elements
  // =========================================================================
  const dom = {
    canvas: document.getElementById('omokCanvas'),
    boardFrame: document.getElementById('boardFrame'),
    myTurnTab: document.getElementById('myTurnTab'),
    myTurnTabDot: document.getElementById('myTurnTabDot'),
    myTurnTabText: document.getElementById('myTurnTabText'),
    boardMetaBadge: document.getElementById('boardMetaBadge'),
    returnLobbyBtn: document.getElementById('returnLobbyBtn'),
    mobileSoundQuickBtn: document.getElementById('mobileSoundQuickBtn'),
    mobileCodexQuickBtn: document.getElementById('mobileCodexQuickBtn'),
    audioMenuBtn: document.getElementById('audioMenuBtn'),
    lobbyAudioBtn: document.getElementById('lobbyAudioBtn'),
    audioPopover: document.getElementById('audioPopover'),
    audioMuteToggleBtn: document.getElementById('audioMuteToggleBtn'),
    bgmVolumeSlider: document.getElementById('bgmVolumeSlider'),
    bgmVolumeValue: document.getElementById('bgmVolumeValue'),
    sfxVolumeSlider: document.getElementById('sfxVolumeSlider'),
    sfxVolumeValue: document.getElementById('sfxVolumeValue'),
    undoBtn: document.getElementById('undoBtn'),
    newGameBtn: document.getElementById('newGameBtn'),
    mobileActionInfoBar: document.getElementById('mobileActionInfoBar'),

    resultBanner: document.getElementById('resultBanner'),
    resultStoneBadge: document.getElementById('resultStoneBadge'),
    resultTitle: document.getElementById('resultTitle'),
    resultSubtitle: document.getElementById('resultSubtitle'),
    copyResultBtn: document.getElementById('copyResultBtn'),
    playAgainBtn: document.getElementById('playAgainBtn'),
    closeBannerBtn: document.getElementById('closeBannerBtn'),

    statusCard: document.getElementById('statusCard'),
    phaseBadge: document.getElementById('phaseBadge'),
    turnStoneBadge: document.getElementById('turnStoneBadge'),
    turnStatusText: document.getElementById('turnStatusText'),
    myTurnStatusTag: document.getElementById('myTurnStatusTag'),
    turnSubText: document.getElementById('turnSubText'),
    moveCountBadge: document.getElementById('moveCountBadge'),
    turnTimerBox: document.getElementById('turnTimerBox'),
    turnTimerLabel: document.getElementById('turnTimerLabel'),
    turnTimerText: document.getElementById('turnTimerText'),
    turnTimerFill: document.getElementById('turnTimerFill'),

    turnOrderCard: document.getElementById('turnOrderCard'),
    turnCycleDirBadge: document.getElementById('turnCycleDirBadge'),
    turnCycleSvg: document.getElementById('turnCycleSvg'),
    turnCycleCenterIcon: document.getElementById('turnCycleCenterIcon'),
    cycleArrowsForward: document.getElementById('cycleArrowsForward'),
    cycleArrowsReverse: document.getElementById('cycleArrowsReverse'),
    cycleArrowF12: document.getElementById('cycleArrowF12'),
    cycleArrowF23: document.getElementById('cycleArrowF23'),
    cycleArrowF31: document.getElementById('cycleArrowF31'),
    cycleArrowR13: document.getElementById('cycleArrowR13'),
    cycleArrowR32: document.getElementById('cycleArrowR32'),
    cycleArrowR21: document.getElementById('cycleArrowR21'),
    cycleNode1: document.getElementById('cycleNode1'),
    cycleNode2: document.getElementById('cycleNode2'),
    cycleNode3: document.getElementById('cycleNode3'),
    cycleRole1: document.getElementById('cycleRole1'),
    cycleRole2: document.getElementById('cycleRole2'),
    cycleRole3: document.getElementById('cycleRole3'),

    reverseTurnOverlay: document.getElementById('reverseTurnOverlay'),
    reverseOverlayIcon: document.getElementById('reverseOverlayIcon'),
    reverseOverlayTitle: document.getElementById('reverseOverlayTitle'),
    reverseOverlayOrder: document.getElementById('reverseOverlayOrder'),

    balanceHud: document.getElementById('balanceHud'),
    hudMapBadge: document.getElementById('hudMapBadge'),
    hudMapCountdown: document.getElementById('hudMapCountdown'),
    hudShrinkCountdown: document.getElementById('hudShrinkCountdown'),
    hudTurnOrder: document.getElementById('hudTurnOrder'),
    hudJokerBadge: document.getElementById('hudJokerBadge'),
    hudMutantBadge: document.getElementById('hudMutantBadge'),

    boardActionSlot: document.getElementById('boardActionSlot'),
    boardActionIdle: document.getElementById('boardActionIdle'),
    boardActionIdleText: document.getElementById('boardActionIdleText'),
    globalItemBanner: document.getElementById('globalItemBanner'),
    globalItemPlayerBadge: document.getElementById('globalItemPlayerBadge'),
    globalItemIcon: document.getElementById('globalItemIcon'),
    globalItemTitle: document.getElementById('globalItemTitle'),
    globalItemSummary: document.getElementById('globalItemSummary'),
    globalBannerGauge: document.getElementById('globalBannerGauge'),

    boardCenterPopup: document.getElementById('boardCenterPopup'),
    closeBoardCenterPopupBtn: document.getElementById('closeBoardCenterPopupBtn'),
    boardCenterPopupTitle: document.getElementById('boardCenterPopupTitle'),
    boardCenterPopupSubtitle: document.getElementById('boardCenterPopupSubtitle'),

    personalAlertBanner: document.getElementById('personalAlertBanner'),
    personalAlertIcon: document.getElementById('personalAlertIcon'),
    personalAlertText: document.getElementById('personalAlertText'),

    nicknameOverlay: document.getElementById('nicknameOverlay'),
    nicknameForm: document.getElementById('nicknameForm'),
    nicknameInput: document.getElementById('nicknameInput'),
    joinGameBtn: document.getElementById('joinGameBtn'),
    joinErrorText: document.getElementById('joinErrorText'),

    onlineLobbyCard: document.getElementById('onlineLobbyCard'),
    onlineConnBadge: document.getElementById('onlineConnBadge'),
    onlineRoomCodeBadge: document.getElementById('onlineRoomCodeBadge'),
    onlineRoomVisBadge: document.getElementById('onlineRoomVisBadge'),
    onlineCopyInviteBtn: document.getElementById('onlineCopyInviteBtn'),
    onlineSlot1: document.getElementById('onlineSlot1'),
    onlineSlot2: document.getElementById('onlineSlot2'),
    onlineSlot3: document.getElementById('onlineSlot3'),
    onlineSpectatorCount: document.getElementById('onlineSpectatorCount'),
    onlineMapSelect: document.getElementById('onlineMapSelect'),
    onlineTraitToggle: document.getElementById('onlineTraitToggle'),
    onlineStartBtn: document.getElementById('onlineStartBtn'),
    onlineRematchBtn: document.getElementById('onlineRematchBtn'),
    onlineLeaveRoomBtn: document.getElementById('onlineLeaveRoomBtn'),
    onlineLobbyHint: document.getElementById('onlineLobbyHint'),

    onlineWaitingOverlay: document.getElementById('onlineWaitingOverlay'),
    waitingOverlayBadge: document.getElementById('waitingOverlayBadge'),
    waitingOverlayTitle: document.getElementById('waitingOverlayTitle'),
    waitingOverlayRoomCode: document.getElementById('waitingOverlayRoomCode'),
    waitingOverlayRoomVis: document.getElementById('waitingOverlayRoomVis'),
    waitingOverlayCount: document.getElementById('waitingOverlayCount'),
    waitingOverlaySlot1: document.getElementById('waitingOverlaySlot1'),
    waitingOverlaySlot2: document.getElementById('waitingOverlaySlot2'),
    waitingOverlaySlot3: document.getElementById('waitingOverlaySlot3'),
    waitingOverlayHint: document.getElementById('waitingOverlayHint'),
    waitingOverlayCopyBtn: document.getElementById('waitingOverlayCopyBtn'),
    waitingOverlayStartBtn: document.getElementById('waitingOverlayStartBtn'),
    waitingOverlayLeaveBtn: document.getElementById('waitingOverlayLeaveBtn'),

    startLobbyOverlay: document.getElementById('startLobbyOverlay'),
    lobbyNicknameInput: document.getElementById('lobbyNicknameInput'),
    lobbyMapSelect: document.getElementById('lobbyMapSelect'),
    lobbyCodexBtn: document.getElementById('lobbyCodexBtn'),
    lobbyRulesBtn: document.getElementById('lobbyRulesBtn'),
    lobbyAiDifficulty: document.getElementById('lobbyAiDifficulty'),
    lobbyPlayAiBtn: document.getElementById('lobbyPlayAiBtn'),
    lobbyPlayLocalBtn: document.getElementById('lobbyPlayLocalBtn'),
    lobbyOnlineCard: document.getElementById('lobbyOnlineCard'),
    lobbyOnlineConnBadge: document.getElementById('lobbyOnlineConnBadge'),
    lobbyOnlineError: document.getElementById('lobbyOnlineError'),
    lobbyVisPublicBtn: document.getElementById('lobbyVisPublicBtn'),
    lobbyVisPrivateBtn: document.getElementById('lobbyVisPrivateBtn'),
    lobbyCreateRoomBtn: document.getElementById('lobbyCreateRoomBtn'),
    lobbyRoomCodeInput: document.getElementById('lobbyRoomCodeInput'),
    lobbyJoinRoomBtn: document.getElementById('lobbyJoinRoomBtn'),
    lobbyQuickJoinBtn: document.getElementById('lobbyQuickJoinBtn'),
    lobbyRefreshRoomsBtn: document.getElementById('lobbyRefreshRoomsBtn'),
    lobbyPublicRoomList: document.getElementById('lobbyPublicRoomList'),
    lobbyWaitingCountBadge: document.getElementById('lobbyWaitingCountBadge'),
    lobbyStatTotal: document.getElementById('lobbyStatTotal'),
    lobbyStatWins: document.getElementById('lobbyStatWins'),
    lobbyStatRate: document.getElementById('lobbyStatRate'),
    openTermsBtn: document.getElementById('openTermsBtn'),
    openPrivacyBtn: document.getElementById('openPrivacyBtn'),
    lobbyVersionBadgeBtn: document.getElementById('lobbyVersionBadgeBtn'),

    legalModalOverlay: document.getElementById('legalModalOverlay'),
    legalModalTitle: document.getElementById('legalModalTitle'),
    closeLegalModalBtn: document.getElementById('closeLegalModalBtn'),
    legalTabTerms: document.getElementById('legalTabTerms'),
    legalTabPrivacy: document.getElementById('legalTabPrivacy'),
    legalBodyTerms: document.getElementById('legalBodyTerms'),
    legalBodyPrivacy: document.getElementById('legalBodyPrivacy'),

    patchNotesOverlay: document.getElementById('patchNotesOverlay'),
    patchNotesTitle: document.getElementById('patchNotesTitle'),
    patchNotesSubtitle: document.getElementById('patchNotesSubtitle'),
    patchNotesBody: document.getElementById('patchNotesBody'),
    closePatchNotesBtn: document.getElementById('closePatchNotesBtn'),

    gameRulesOverlay: document.getElementById('gameRulesOverlay'),
    closeRulesBtn: document.getElementById('closeRulesBtn'),

    openGuideModalBtn: document.getElementById('openGuideModalBtn'),
    guideModal: document.getElementById('guideModal'),
    closeGuideModalBtn: document.getElementById('closeGuideModalBtn'),
    closeGuideModalFooterBtn: document.getElementById('closeGuideModalFooterBtn'),

    heldItemCard: document.getElementById('heldItemCard'),
    heldItemSlot1: document.getElementById('heldItemSlot1'),
    heldItemSlot2: document.getElementById('heldItemSlot2'),
    heldItemSlot3: document.getElementById('heldItemSlot3'),
    myHeldItemBox: document.getElementById('myHeldItemBox'),
    myHeldCategoryTag: document.getElementById('myHeldCategoryTag'),
    myHeldMapBadge: document.getElementById('myHeldMapBadge'),
    myHeldTierTag: document.getElementById('myHeldTierTag'),
    myHeldItemIcon: document.getElementById('myHeldItemIcon'),
    myHeldItemName: document.getElementById('myHeldItemName'),
    myHeldItemDesc: document.getElementById('myHeldItemDesc'),
    myHeldExtraInfo: document.getElementById('myHeldExtraInfo'),
    useHeldItemBtn: document.getElementById('useHeldItemBtn'),
    toOverclockBtn: document.getElementById('toOverclockBtn'),
    overclockSlotBox: document.getElementById('overclockSlotBox'),
    overclockItemIcon: document.getElementById('overclockItemIcon'),
    overclockCategoryTag: document.getElementById('overclockCategoryTag'),
    overclockMapBadge: document.getElementById('overclockMapBadge'),
    overclockStatusPill: document.getElementById('overclockStatusPill'),
    overclockItemName: document.getElementById('overclockItemName'),
    overclockItemDesc: document.getElementById('overclockItemDesc'),
    overclockProgressWrap: document.getElementById('overclockProgressWrap'),
    overclockProgressFill: document.getElementById('overclockProgressFill'),
    overclockExtraInfo: document.getElementById('overclockExtraInfo'),
    useOverclockItemBtn: document.getElementById('useOverclockItemBtn'),
    inventoryFieldSummary: document.getElementById('inventoryFieldSummary'),
    inventoryFieldList: document.getElementById('inventoryFieldList'),

    gameLogPanel: document.getElementById('gameLogPanel'),
    gameLogHeader: document.getElementById('gameLogHeader'),
    logTabBtn: document.getElementById('logTabBtn'),
    chatTabBtn: document.getElementById('chatTabBtn'),
    chatUnreadBadge: document.getElementById('chatUnreadBadge'),
    toggleGameLogBtn: document.getElementById('toggleGameLogBtn'),
    gameLogCount: document.getElementById('gameLogCount'),
    gameLogList: document.getElementById('gameLogList'),
    chatPane: document.getElementById('chatPane'),
    chatMuteToggleBtn: document.getElementById('chatMuteToggleBtn'),
    chatMuteStatusText: document.getElementById('chatMuteStatusText'),
    chatMessageList: document.getElementById('chatMessageList'),
    chatQuickBar: document.getElementById('chatQuickBar'),
    chatQuickPopup: document.getElementById('chatQuickPopup'),
    closeChatQuickPopupBtn: document.getElementById('closeChatQuickPopupBtn'),
    chatQuickPopupGrid: document.getElementById('chatQuickPopupGrid'),
    chatQuickPopupBtn: document.getElementById('chatQuickPopupBtn'),
    chatEmoteSoonBtn: document.getElementById('chatEmoteSoonBtn'),
    chatPresetToggleBtn: document.getElementById('chatPresetToggleBtn'),
    chatPresetEditor: document.getElementById('chatPresetEditor'),
    saveChatPresetsBtn: document.getElementById('saveChatPresetsBtn'),
    chatPresetInput1: document.getElementById('chatPresetInput1'),
    chatPresetInput2: document.getElementById('chatPresetInput2'),
    chatPresetInput3: document.getElementById('chatPresetInput3'),
    chatForm: document.getElementById('chatForm'),
    chatInput: document.getElementById('chatInput'),
    chatSendBtn: document.getElementById('chatSendBtn'),

    itemPromptBanner: document.getElementById('itemPromptBanner'),
    itemPromptIcon: document.getElementById('itemPromptIcon'),
    itemPromptTitle: document.getElementById('itemPromptTitle'),
    itemPromptDesc: document.getElementById('itemPromptDesc'),
    itemPromptActions: document.getElementById('itemPromptActions'),
    cancelItemBtn: document.getElementById('cancelItemBtn'),
    itemChoiceOverlay: document.getElementById('itemChoiceOverlay'),
    itemChoiceCard: document.getElementById('itemChoiceCard'),
    itemChoiceIcon: document.getElementById('itemChoiceIcon'),
    itemChoiceTitle: document.getElementById('itemChoiceTitle'),
    itemChoiceDesc: document.getElementById('itemChoiceDesc'),
    itemChoiceOptions: document.getElementById('itemChoiceOptions'),
    cancelChoiceItemBtn: document.getElementById('cancelChoiceItemBtn'),
    cardDrawOverlay: document.getElementById('cardDrawOverlay'),
    cardDrawBadge: document.getElementById('cardDrawBadge'),
    cardDrawTitle: document.getElementById('cardDrawTitle'),
    cardDrawSubtitle: document.getElementById('cardDrawSubtitle'),
    cardDrawRoster: document.getElementById('cardDrawRoster'),
    cardDrawCards: document.getElementById('cardDrawCards'),
    cardDrawHint: document.getElementById('cardDrawHint'),
    cardDrawSkipBtn: document.getElementById('cardDrawSkipBtn'),
    openItemCodexBtn: document.getElementById('openItemCodexBtn'),
    itemCodexOverlay: document.getElementById('itemCodexOverlay'),
    closeItemCodexBtn: document.getElementById('closeItemCodexBtn'),
    codexPreviewCanvas: document.getElementById('codexPreviewCanvas'),
    codexStageBadge: document.getElementById('codexStageBadge'),
    codexLoopProgressFill: document.getElementById('codexLoopProgressFill'),
    codexPreviewCaption: document.getElementById('codexPreviewCaption'),
    codexItemIcon: document.getElementById('codexItemIcon'),
    codexItemName: document.getElementById('codexItemName'),
    codexItemCategory: document.getElementById('codexItemCategory'),
    codexItemMapBadge: document.getElementById('codexItemMapBadge'),
    codexItemTier: document.getElementById('codexItemTier'),
    codexItemActionCost: document.getElementById('codexItemActionCost'),
    codexModeNormalBtn: document.getElementById('codexModeNormalBtn'),
    codexModeOverclockBtn: document.getElementById('codexModeOverclockBtn'),
    codexMythicNotice: document.getElementById('codexMythicNotice'),
    codexItemDesc: document.getElementById('codexItemDesc'),
    codexOverclockBox: document.getElementById('codexOverclockBox'),
    codexItemOverclockDesc: document.getElementById('codexItemOverclockDesc'),
    codexCategoryTabs: document.getElementById('codexCategoryTabs'),
    codexItemGrid: document.getElementById('codexItemGrid'),
    settingsAccordion: document.getElementById('settingsAccordion'),

    scoreboard: document.getElementById('scoreboard'),
    resetScoreBtn: document.getElementById('resetScoreBtn'),
    scoreboardGrid: document.getElementById('scoreboardGrid'),
    scoreCardBlack: document.getElementById('scoreCardBlack'),
    roleBlack: document.getElementById('roleBlack'),
    scoreBlack: document.getElementById('scoreBlack'),
    traitBadgeBlack: document.getElementById('traitBadgeBlack'),
    statusFlagsBlack: document.getElementById('statusFlagsBlack'),
    scoreBubbleBlack: document.getElementById('scoreBubbleBlack'),
    scoreCardWhite: document.getElementById('scoreCardWhite'),
    roleWhite: document.getElementById('roleWhite'),
    scoreWhite: document.getElementById('scoreWhite'),
    traitBadgeWhite: document.getElementById('traitBadgeWhite'),
    statusFlagsWhite: document.getElementById('statusFlagsWhite'),
    scoreBubbleWhite: document.getElementById('scoreBubbleWhite'),
    scoreCardBlue: document.getElementById('scoreCardBlue'),
    roleBlue: document.getElementById('roleBlue'),
    scoreBlue: document.getElementById('scoreBlue'),
    traitBadgeBlue: document.getElementById('traitBadgeBlue'),
    statusFlagsBlue: document.getElementById('statusFlagsBlue'),
    scoreBubbleBlue: document.getElementById('scoreBubbleBlue'),
    traitTooltipPopover: document.getElementById('traitTooltipPopover'),
    traitTooltipTitle: document.getElementById('traitTooltipTitle'),
    traitTooltipOwner: document.getElementById('traitTooltipOwner'),
    traitTooltipDesc: document.getElementById('traitTooltipDesc'),
    traitTooltipProgress: document.getElementById('traitTooltipProgress'),

    watchControls: document.getElementById('watchControls'),
    pauseWatchBtn: document.getElementById('pauseWatchBtn'),
    stepWatchBtn: document.getElementById('stepWatchBtn'),

    modeSelect: document.getElementById('modeSelect'),
    mapSelectRow: document.getElementById('mapSelectRow'),
    mapSelect: document.getElementById('mapSelect'),
    playerOrderRow: document.getElementById('playerOrderRow'),
    playerOrderSelect: document.getElementById('playerOrderSelect'),
    playerOrderOpt3: document.getElementById('playerOrderOpt3'),
    difficultyRow: document.getElementById('difficultyRow'),
    difficultySelect: document.getElementById('difficultySelect'),
    speedRow: document.getElementById('speedRow'),
    speedSelect: document.getElementById('speedSelect'),
    balanceRow: document.getElementById('balanceRow'),
    balanceToggle: document.getElementById('balanceToggle'),
    traitModeRow: document.getElementById('traitModeRow'),
    traitModeToggle: document.getElementById('traitModeToggle'),
    renjuRow: document.getElementById('renjuRow'),
    renjuToggle: document.getElementById('renjuToggle'),
    moveNumberToggle: document.getElementById('moveNumberToggle'),
    soundToggle: document.getElementById('soundToggle'),
    bgmToggle: document.getElementById('bgmToggle'),
    reduceMotionToggle: document.getElementById('reduceMotionToggle'),

    masterControlBtn: document.getElementById('masterControlBtn'),
    masterControlPanel: document.getElementById('masterControlPanel'),
    closeMasterControlBtn: document.getElementById('closeMasterControlBtn'),
    masterModeToggle: document.getElementById('masterModeToggle'),
    masterModeStateBadge: document.getElementById('masterModeStateBadge'),
    masterStatsStatusPill: document.getElementById('masterStatsStatusPill'),
    masterTimerStatusPill: document.getElementById('masterTimerStatusPill'),
    masterActivePlayerText: document.getElementById('masterActivePlayerText'),
    masterTraitPlayerText: document.getElementById('masterTraitPlayerText'),
    masterTraitSelect: document.getElementById('masterTraitSelect'),
    masterApplyTraitBtn: document.getElementById('masterApplyTraitBtn'),
    masterTraitDesc: document.getElementById('masterTraitDesc'),
    masterItemSelect: document.getElementById('masterItemSelect'),
    masterItemDesc: document.getElementById('masterItemDesc'),
    masterOverclockToggle: document.getElementById('masterOverclockToggle'),
    masterUseItemBtn: document.getElementById('masterUseItemBtn'),
    masterEquipItemBtn: document.getElementById('masterEquipItemBtn')
  };

  // =========================================================================
  // Application State
  // =========================================================================
  const MODE_META = {
    online3: { label: '온라인 멀티 (3인)', playerCount: 3, hasAI: false, isOnline: true },
    ai3_watch: { label: '3인 AI 관전', playerCount: 3, hasAI: true },
    ai3: { label: '3인 AI 대전', playerCount: 3, hasAI: true },
    pvp3: { label: '3인 로컬 대전', playerCount: 3, hasAI: false },
    ai: { label: '2인 AI 대전', playerCount: 2, hasAI: true },
    pvp: { label: '2인 로컬 대전', playerCount: 2, hasAI: false }
  };

  const DEFAULT_PAGE_TITLE = '3인 아이템 오목 아레나 | 실시간 온라인 비대칭 오목 게임';
  const DEFAULT_TURN_MS = (TURN_TIME_LIMIT_SEC || 20) * 1000;

  const PLAYER_THEME_COLORS = {
    [BLACK]: { solid: '#262932', rgba: (a) => `rgba(38, 41, 50, ${a})` },
    [WHITE]: { solid: '#64748B', rgba: (a) => `rgba(100, 116, 139, ${a})` },
    [BLUE]: { solid: '#4C8EDA', rgba: (a) => `rgba(76, 142, 218, ${a})` }
  };

  const ITEM_VFX_REGISTRY = {
    defense: { stroke: (a) => `rgba(43, 108, 176, ${a})`, fill: (a) => `rgba(237, 245, 255, ${a})`, accent: '#2B6CB0' },
    attack: { stroke: (a) => `rgba(214, 69, 69, ${a})`, fill: (a) => `rgba(255, 240, 240, ${a})`, accent: '#D64545' },
    move: { stroke: (a) => `rgba(110, 71, 201, ${a})`, fill: (a) => `rgba(244, 239, 254, ${a})`, accent: '#6E47C9' },
    chaos: { stroke: (a) => `rgba(201, 106, 27, ${a})`, fill: (a) => `rgba(255, 246, 234, ${a})`, accent: '#C96A1B' }
  };

  function getItemCategoryVfx(type) {
    const meta = ITEM_META[type];
    const cat = meta && meta.category ? meta.category : 'chaos';
    return ITEM_VFX_REGISTRY[cat] || ITEM_VFX_REGISTRY.chaos;
  }

  const SHRINK_SIDE_LABELS = {
    top: '위쪽',
    bottom: '아래쪽',
    left: '왼쪽',
    right: '오른쪽'
  };

  const canAutoOnline =
    (window.location.protocol === 'http:' || window.location.protocol === 'https:') &&
    typeof window.io === 'function';
  if (canAutoOnline) {
    dom.modeSelect.value = 'online3';
  }

  let savedBgmEnabled = !audioBusState.muted && audioBusState.bgmVolume > 0;
  let savedLogCollapsed = false;
  let savedReduceMotion = false;
  let savedChatMuted = false;
  try {
    const rawLogCol = window.localStorage.getItem('omok_log_collapsed_v1');
    if (rawLogCol === 'true' || rawLogCol === '1') savedLogCollapsed = true;
    const rawReduceMotion = window.localStorage.getItem('omok_reduce_motion_v1');
    if (rawReduceMotion === 'true' || rawReduceMotion === '1') savedReduceMotion = true;
    const rawChatMuted = window.localStorage.getItem('omok_chat_muted_v1');
    if (rawChatMuted === 'true' || rawChatMuted === '1') savedChatMuted = true;
  } catch (_e) {}
  if (dom.reduceMotionToggle) {
    dom.reduceMotionToggle.checked = savedReduceMotion;
  }
  if (dom.soundToggle) {
    dom.soundToggle.checked = !audioBusState.muted && audioBusState.sfxVolume > 0;
  }
  if (dom.bgmToggle) {
    dom.bgmToggle.checked = savedBgmEnabled;
  }

  let savedChatPresets = ['한 수 잘 배웁니다!', '그건 못 참지 ㅋㅋ', '막을 수 있을까?'];
  try {
    const rawPresets = window.localStorage.getItem('omok_chat_presets_v1');
    if (rawPresets) {
      const parsed = JSON.parse(rawPresets);
      if (Array.isArray(parsed) && parsed.length === 3) {
        savedChatPresets = parsed.map((s) => String(s || '').trim().slice(0, 24));
      }
    }
  } catch (_e) {}

  const CHAT_QUICK_PHRASES = [
    '안녕하세요!',
    '잘 부탁해요!',
    '좋은 수네요 👍',
    '오, 예상 밖인데요?',
    '큰일 났다...',
    '저기 막아주세요!',
    '이번 턴은 제가 막을게요',
    '아이템 타이밍 완벽!',
    '오버클럭 각이다 ⚡',
    '잠시만요, 수읽기 중...',
    '역전 기회 왔다!',
    '아슬아슬했다 휴...',
    '대박 한 수네요!',
    '제발 거기만은...',
    '명승부였어요!',
    '한 판 더 해요!'
  ];

  const state = {
    mode: dom.modeSelect.value || 'ai3_watch',
    mapOption: (dom.mapSelect && dom.mapSelect.value) || 'random',
    humanOrder: Number(dom.playerOrderSelect.value) || 1,
    difficulty: dom.difficultySelect.value || 'medium',
    speedMs: Number(dom.speedSelect.value) || 700,
    balanceRules: dom.balanceToggle.checked,
    traitsEnabled: dom.traitModeToggle ? dom.traitModeToggle.checked : true,
    renjuRule: dom.renjuToggle.checked,
    showMoveNumbers: dom.moveNumberToggle.checked,
    soundEnabled: !audioBusState.muted && audioBusState.sfxVolume > 0,
    bgmEnabled: savedBgmEnabled,
    reduceMotion: savedReduceMotion,
    isGameLogCollapsed: savedLogCollapsed,
    rightPanelTab: 'log',
    chatMessages: [],
    chatUnreadCount: 0,
    chatMuted: savedChatMuted,
    chatPresets: savedChatPresets,
    isEditingChatPresets: false,
    isQuickPopupOpen: false,
    lastChatSentAt: 0,
    quickCooldownTimerId: null,
    scoreBubbleTimers: {
      [BLACK]: null,
      [WHITE]: null,
      [BLUE]: null
    },

    isWatchPaused: false,
    bannerDismissed: false,
    localPlayerLabels: {
      [BLACK]: 'P1',
      [WHITE]: 'P2',
      [BLUE]: 'P3'
    },
    cardDraw: null,
    scores: {
      [BLACK]: 0,
      [WHITE]: 0,
      [BLUE]: 0
    },
    lastScoredWinner: null,
    recordedMatchIds: new Set(),
    masterControl: {
      enabled: false,
      panelOpen: false
    },
    masterControlUsedInMatch: false,

    turnToken: 0,
    aiTimerId: null,
    isAIThinking: false,
    wasMyLocalAITurn: false,

    hoverCell: null,
    touchPreviewCell: null,
    lastCanvasPointerType: 'mouse',
    mobileSelectedSlot: null,
    mobileInspectedTrait: null,
    alkkagiSlingshot: null,
    noticeText: '',
    noticeTimeoutId: null,
    isPending: false,
    globalBannerTimeoutId: null,
    globalBannerActive: false,
    lastShrinkWarnKey: '',
    reverseOverlayTimeoutId: null,
    turnFlashUntil: 0,
    turnFlashTimeoutId: null,
    lastRenderedLogSig: '',
    lastAlertSoundKey: '',
    lastNotifiedOverclockKey: '',

    // 20s Turn Timer State
    turnDeadlineMs: null,
    turnDurationMs: DEFAULT_TURN_MS,
    turnTimerIntervalId: null,
    lastTimerTickSec: null,
    localTimerTurnKey: '',
    localTurnStartedAt: Date.now(),
    localTurnTrackKey: '',
    openTraitTooltipPlayer: null,
    localTimeoutBusy: false,
    serverClockOffsetMs: 0,
    isProduction: false,
    configLoaded: false,
    personalStats: { totalMatches: 0, wins: 0 },
    lastRecordedStatsMatchKey: '',
    startLobbyOpen: true,
    lobbyCreateIsPublic: true,
    prefilledRoomCode: '',

    online: {
      socket: null,
      connected: false,
      joined: false,
      nickname: '',
      myColor: null,
      isHost: false,
      roomCode: '',
      isPublic: true,
      publicRooms: [],
      waitingPublicCount: 0,
      maxWaitingPublicRooms: 20,
      pendingAction: null,
      room: null,
      personalAlerts: { forced: null, defense: null },
      lastProcessedSeq: 0,
      wasMyOnlineTurn: false,
      cardDraw: null,
      lastCardDrawStage: ''
    },

    // Canvas layout & animations
    cssSize: 600,
    dpr: window.devicePixelRatio || 1,
    padding: 36,
    cellSize: 28,
    woodCanvas: null,
    woodKey: '',
    hazardCanvas: null,
    hazardKey: '',
    stoneSprites: null,
    spriteKey: '',
    boardVersion: 0,
    cachedVersion: -1,
    cachedMetaKey: '',
    cachedExpiringMap: new Map(),
    cachedFourWinThreats: { cells: [], lines: [], playersWithThreat: new Set() },
    cachedForbiddenList: [],
    cachedForbiddenSet: new Set(),
    lastRenderTime: 0,
    forceRender: true,
    stoneAnim: null, // { r, c, startTime, duration }
    multiStoneAnims: [], // [{ r, c, startTime, duration }]
    rippleAnims: [], // [{ r, c, player, startTime, duration }]
    convertWaveAnims: [], // [{ r, c, category, startTime, duration }]
    stoneMoveAnims: [], // [{ kind, center, radius, axis, moves, startTime, flyDuration, duration }]
    colorMorphAnims: [], // [{ r, c, from, to, startTime, morphDuration, duration }]
    colorAreaAnims: [], // [{ cells, startTime, duration }]
    explosionAnims: [], // [{ kind, center, cells, areaSize, startTime, duration }]
    destroyedStoneAnims: [], // [{ r, c, stone, startTime, shatterDuration, duration }]
    calamityStrikeAnims: [], // [{ r, c, owner, stone, startTime, duration }]
    deployAnims: [], // [{ kind, player, r, c, radius, areaSize, cells, stoneVal, extra, startTime, duration }]
    jokerAnims: [],  // [{ r, c, startTime, duration }]
    mutantAnims: [], // [{ r, c, startTime, duration }]
    itemAnims: new Map(), // id -> { startTime, duration }
    shockwaveAnim: null,  // { r, c, radius, startTime, duration }
    swapAnim: null,       // { own, opp, startTime, flyDuration, duration }
    destroyAnim: null,    // { r, c, prevStone, startTime, duration }
    barrierAnim: null,    // { cells, startTime, duration }
    reverseAnim: null,    // { turnDirection, startTime, duration }
    particles: [],        // [{ x, y, vx, vy, r, color, startTime, duration, shape?, rot?, vrot?, w?, h? }]
    itemShockwaves: [],   // [{ r, c, color, overclocked, startTime, duration }]
    boardShakeUntil: 0,
    boardShakeDuration: 120,
    boardShakeAmp: 0,
    gearAnim: null,       // { center, beforeCells, startTime, duration }
    laserAnim: null,      // { cells, anchor, startTime, duration }
    infectAnim: null,     // { center, infected, maxCount, overclocked, startTime, duration }
    overclockFlashUntil: 0,
    overclockPulseAnims: [], // [{ r, c, category, startTime, duration }]
    overclockBaton: null,    // { player, itemType, mode: 'aim_bracket'|'baton_ring', anchor, moveCountAtSet, startTime }
    hoverLaserAxis: null,
    hoverGustAxis: null,
    hoverGustDir: null,
    hoverIceDir: null,
    shrinkFlashUntil: 0,
    lastShrunkSide: null,
    mapVfxAnims: [], // [{ mapId, dir, area, targets, cells, startTime, duration }]
    fogRevealAnims: [], // [{ r, c, startTime, duration }]
    smokeCloakAnims: [], // [{ r, c, stone, owner, startTime, duration }]
    iceTrailAnims: [], // [{ path, overclocked, startTime, duration }]
    fakeMaterializeAnims: [], // [{ r, c, owner, startTime, duration }]
    combatVfxAnims: [], // [{ kind, ... , startTime, duration }]
    slashAnims: [], // [{ r, c, startTime, duration }]
    dicePillarAnims: [], // [{ r, c, success, startTime, duration }]
    centerCalloutAnim: null, // { text, subtext, theme, startTime, duration }
    boardCenterPopupTimeoutId: null,
    boardCenterPopupShownAt: 0,
    boardCenterPopupQueue: [],
    animFrameId: null,
    codex: {
      isOpen: false,
      selectedId: 'barrier_3x3',
      categoryFilter: 'all',
      isOverclock: false,
      cssSize: 220,
      dpr: 1,
      padding: 20,
      cellSize: 45,
      woodCanvas: null,
      woodKey: '',
      stoneSprites: null,
      spriteKey: '',
      loopStart: 0,
      triggeredCycle: -1,
      board: Array.from({ length: 5 }, () => Array(5).fill(EMPTY)),
      zones: [],
      placedMarkers: [],
      immuneMarkers: [],
      boxMarkers: [],
      badgeText: '',
      captionText: '',
      bonusBracket: null,
      batonPos: null,
      vfx: {
        colorAreaAnims: [],
        colorMorphAnims: [],
        convertWaveAnims: [],
        stoneMoveAnims: [],
        deployAnims: [],
        explosionAnims: [],
        destroyedStoneAnims: [],
        overclockPulseAnims: [],
        swapAnim: null,
        shockwaveAnim: null,
        destroyAnim: null,
        barrierAnim: null,
        laserAnim: null,
        calamityStrikeAnims: [],
        infectAnim: null,
        reverseAnim: null,
        overclockFlashUntil: 0
      }
    }
  };

  const soundFX = new SoundFX();
  soundFX.enabled = state.soundEnabled;

  const bgm = new AdaptiveBGM();
  bgm.setEnabled(state.bgmEnabled);

  function syncAudioUI() {
    const sfxActive = !audioBusState.muted && audioBusState.sfxVolume > 0;
    const bgmActive = !audioBusState.muted && audioBusState.bgmVolume > 0;
    const allMuted = audioBusState.muted || (!sfxActive && !bgmActive);

    state.soundEnabled = sfxActive;
    state.bgmEnabled = bgmActive;
    soundFX.enabled = sfxActive;
    bgm.enabled = bgmActive;

    if (dom.soundToggle) dom.soundToggle.checked = sfxActive;
    if (dom.bgmToggle) dom.bgmToggle.checked = bgmActive;

    if (dom.mobileSoundQuickBtn) {
      dom.mobileSoundQuickBtn.classList.toggle('is-muted', !sfxActive);
      dom.mobileSoundQuickBtn.textContent = sfxActive ? '🔊 효과음' : '🔇 음소거';
      dom.mobileSoundQuickBtn.setAttribute('aria-pressed', String(sfxActive));
    }

    if (dom.audioMenuBtn) {
      dom.audioMenuBtn.classList.toggle('is-muted', allMuted);
      dom.audioMenuBtn.textContent = allMuted ? '🔇' : '🔊';
      dom.audioMenuBtn.setAttribute('aria-pressed', String(!allMuted));
    }

    if (dom.lobbyAudioBtn) {
      dom.lobbyAudioBtn.classList.toggle('is-muted', allMuted);
      dom.lobbyAudioBtn.textContent = allMuted ? '🔇 음소거' : '🔊 사운드';
      dom.lobbyAudioBtn.setAttribute('aria-pressed', String(!allMuted));
    }

    if (dom.audioMuteToggleBtn) {
      dom.audioMuteToggleBtn.classList.toggle('is-muted', audioBusState.muted);
      dom.audioMuteToggleBtn.textContent = audioBusState.muted ? '🔇 음소거 해제' : '🔊 전체 음소거';
      dom.audioMuteToggleBtn.setAttribute('aria-pressed', String(audioBusState.muted));
    }

    if (dom.bgmVolumeSlider) {
      const bgmPct = Math.round(audioBusState.bgmVolume * 100);
      dom.bgmVolumeSlider.value = String(bgmPct);
      if (dom.bgmVolumeValue) dom.bgmVolumeValue.textContent = `${bgmPct}%`;
    }

    if (dom.sfxVolumeSlider) {
      const sfxPct = Math.round(audioBusState.sfxVolume * 100);
      dom.sfxVolumeSlider.value = String(sfxPct);
      if (dom.sfxVolumeValue) dom.sfxVolumeValue.textContent = `${sfxPct}%`;
    }
  }

  function applyAudioSettingsChange() {
    saveAudioPrefsToStorage();
    applyAudioBusGain();
    syncAudioUI();
    bgm.setEnabled(!audioBusState.muted && audioBusState.bgmVolume > 0);
    if (!audioBusState.muted) {
      bgm.unlock();
    }
    syncBgmWithGameState();
  }

  function setAudioMuted(muted) {
    audioBusState.muted = Boolean(muted);
    applyAudioSettingsChange();
  }

  function setBgmVolume(vol) {
    const clamped = Math.max(0, Math.min(1, Number(vol) || 0));
    audioBusState.bgmVolume = clamped;
    if (clamped > 0 && audioBusState.muted) {
      audioBusState.muted = false;
    }
    applyAudioSettingsChange();
  }

  function setSfxVolume(vol) {
    const clamped = Math.max(0, Math.min(1, Number(vol) || 0));
    audioBusState.sfxVolume = clamped;
    if (clamped > 0 && audioBusState.muted) {
      audioBusState.muted = false;
    }
    applyAudioSettingsChange();
  }

  let activeAudioPopoverAnchor = null;

  function positionAudioPopover(anchorEl) {
    if (!dom.audioPopover || !anchorEl) return;
    const rect = anchorEl.getBoundingClientRect();
    const popRect = dom.audioPopover.getBoundingClientRect();
    const popW = popRect.width || 268;
    const popH = popRect.height || 148;
    let left = rect.right - popW;
    left = Math.max(12, Math.min(window.innerWidth - popW - 12, left));
    let top = rect.bottom + 8;
    if (top + popH > window.innerHeight - 12) {
      top = Math.max(12, rect.top - popH - 8);
    }
    dom.audioPopover.style.left = `${Math.round(left)}px`;
    dom.audioPopover.style.top = `${Math.round(top)}px`;
  }

  function openAudioPopover(anchorEl) {
    if (!dom.audioPopover) return;
    syncAudioUI();
    activeAudioPopoverAnchor = anchorEl || dom.audioMenuBtn || dom.lobbyAudioBtn;
    dom.audioPopover.classList.remove('hidden');
    if (dom.audioMenuBtn) dom.audioMenuBtn.setAttribute('aria-expanded', 'true');
    if (dom.lobbyAudioBtn) dom.lobbyAudioBtn.setAttribute('aria-expanded', 'true');
    positionAudioPopover(activeAudioPopoverAnchor);
    bgm.unlock();
  }

  function closeAudioPopover() {
    if (!dom.audioPopover) return;
    dom.audioPopover.classList.add('hidden');
    activeAudioPopoverAnchor = null;
    if (dom.audioMenuBtn) dom.audioMenuBtn.setAttribute('aria-expanded', 'false');
    if (dom.lobbyAudioBtn) dom.lobbyAudioBtn.setAttribute('aria-expanded', 'false');
  }

  function toggleAudioPopover(anchorEl) {
    if (!dom.audioPopover) return;
    const isHidden = dom.audioPopover.classList.contains('hidden');
    if (isHidden || (anchorEl && activeAudioPopoverAnchor !== anchorEl)) {
      openAudioPopover(anchorEl);
    } else {
      closeAudioPopover();
    }
  }

  function computeBgmIntensity() {
    const onlineWaiting =
      isOnlineMode() && (!state.online.room || state.online.room.phase === 'waiting');
    if (state.startLobbyOpen || onlineWaiting) {
      return { shouldPlay: true, mode: 'lobby', level: 0, bpm: 72, filterHz: 900, imminent: false, finalTurn: false };
    }
    if (game.gameOver) {
      return { shouldPlay: false, mode: 'off', level: 0, bpm: 86, filterHz: 950, imminent: false, finalTurn: false };
    }

    if (game.isBalanceActive()) {
      const shrinks = game.shrinkCount || 0;
      const tShrink = game.turnsUntilShrink;
      let level = 0;
      let baseBpm = 86;
      if (shrinks >= 7 || tShrink === null) {
        level = 4;
        baseBpm = 144;
      } else if (shrinks >= 5) {
        level = 3;
        baseBpm = 130;
      } else if (shrinks >= 3) {
        level = 2;
        baseBpm = 116;
      } else if (shrinks >= 1) {
        level = 1;
        baseBpm = 102;
      }

      const imminent = tShrink !== null && tShrink <= 3;
      const finalTurn = tShrink === 1;
      const bpm = baseBpm + (imminent ? (finalTurn ? 10 : 6) : 0);
      const filterHz = Math.min(
        3600,
        950 + shrinks * 330 + Math.min(320, (game.moveCount || 0) * 10) + (imminent ? 420 : 0)
      );
      return { shouldPlay: true, mode: 'game', level, bpm, filterHz, imminent, finalTurn };
    }

    const mc = game.moveCount || 0;
    const level = mc >= 35 ? 2 : (mc >= 15 ? 1 : 0);
    const bpm = [86, 102, 116][level];
    const filterHz = Math.min(3200, 950 + mc * 32);
    return { shouldPlay: true, mode: 'game', level, bpm, filterHz, imminent: false, finalTurn: false };
  }

  function syncBgmWithGameState() {
    bgm.setGameState(computeBgmIntensity());
  }

  function setBgmEnabled(enabled) {
    const nextEnabled = Boolean(enabled);
    if (nextEnabled) {
      if (audioBusState.muted) audioBusState.muted = false;
      if (audioBusState.bgmVolume <= 0) audioBusState.bgmVolume = 0.7;
    } else {
      audioBusState.bgmVolume = 0;
    }
    applyAudioSettingsChange();
  }

  const game = new OmokGame({
    playerCount: MODE_META[state.mode].playerCount,
    renjuRule: state.renjuRule,
    balanceRules: state.balanceRules
  });

  // =========================================================================
  // Helpers: Roles, viewerColor & Turn Ownership
  // =========================================================================
  function getPlayerCount() {
    return MODE_META[state.mode].playerCount;
  }

  function isOnlineMode() {
    return Boolean(MODE_META[state.mode] && MODE_META[state.mode].isOnline);
  }

  function isWatchMode() {
    return state.mode === 'ai3_watch';
  }

  function isAIMode() {
    return state.mode === 'ai3' || state.mode === 'ai';
  }

  function getViewerColor() {
    if (isOnlineMode()) {
      return state.online.myColor;
    }
    if (isAIMode()) {
      return state.humanOrder;
    }
    if (isWatchMode()) {
      return null;
    }
    return game.pendingItem ? game.pendingItem.player : game.currentPlayer;
  }

  function hasActiveFogOrSmokeOnClient() {
    if (!game || game.gameOver) return false;
    const ms = game.mapState;
    const smokeList = Array.isArray(game.smokeZones)
      ? game.smokeZones
      : (ms && Array.isArray(ms.smokeZones) ? ms.smokeZones : []);
    const hasFog = Boolean(ms && ms.fogZone && ms.fogZone.turnsLeft > 0);
    const hasSmoke = smokeList.some((sz) => sz && sz.turnsLeft > 0);
    return hasFog || hasSmoke;
  }

  function isFogCellHiddenForViewer(r, c) {
    if (!hasActiveFogOrSmokeOnClient()) return false;
    const viewerColor = getViewerColor();
    if (isOnlineMode()) {
      return Boolean(game.board && game.board[r] && game.board[r][c] === FOG_STONE);
    }
    const ms = game.mapState;
    const hidden = ms && Array.isArray(ms.fogHiddenStones) ? ms.fogHiddenStones : [];
    const ghosts = ms && Array.isArray(ms.fogGhostStones) ? ms.fogGhostStones : [];
    const hiddenEntry = hidden.find((f) => f && f.r === r && f.c === c);
    const ghostEntry = ghosts.find((g) => g && g.r === r && g.c === c);
    if (!hiddenEntry && !ghostEntry) return false;
    if (viewerColor && game.fogPeekPlayer === viewerColor) return true;
    if (ghostEntry) return true;
    if (
      (isAIMode() || state.mode === 'pvp3') &&
      viewerColor &&
      hiddenEntry &&
      hiddenEntry.owner === viewerColor &&
      typeof hiddenEntry.placedTurn === 'number' &&
      hiddenEntry.placedTurn > 0 &&
      game.moveCount === hiddenEntry.placedTurn
    ) {
      return false;
    }
    return true;
  }

  function isMyFogStoneCell(r, c) {
    if (!hasActiveFogOrSmokeOnClient()) return false;
    const viewerColor = getViewerColor();
    if (!viewerColor || (!isOnlineMode() && !isAIMode() && state.mode !== 'pvp3')) return false;
    const ms = game.mapState;
    if (!ms || !Array.isArray(ms.fogHiddenStones) || ms.fogHiddenStones.length === 0) return false;
    return ms.fogHiddenStones.some(
      (f) =>
        f &&
        f.r === r &&
        f.c === c &&
        f.owner === viewerColor &&
        typeof f.placedTurn === 'number' &&
        f.placedTurn > 0 &&
        game.moveCount === f.placedTurn
    );
  }

  function getVisibleFogGhostAt(r, c) {
    if (!hasActiveFogOrSmokeOnClient()) return null;
    const viewerColor = getViewerColor();
    if (!viewerColor) return null;
    if (game.fogPeekPlayer === viewerColor) {
      if (isOnlineMode()) {
        const list = Array.isArray(game.peekedFogStones) ? game.peekedFogStones : [];
        return list.find((f) => f && f.r === r && f.c === c && f.isGhost) || null;
      }
      const ghosts = game.mapState && Array.isArray(game.mapState.fogGhostStones)
        ? game.mapState.fogGhostStones
        : [];
      return ghosts.find((g) => g && g.r === r && g.c === c) || null;
    }
    const ghosts = game.mapState && Array.isArray(game.mapState.fogGhostStones)
      ? game.mapState.fogGhostStones
      : [];
    const g = ghosts.find((item) => item && item.r === r && item.c === c);
    if (
      g &&
      (isOnlineMode() || isAIMode() || state.mode === 'pvp3') &&
      g.owner === viewerColor &&
      typeof g.placedTurn === 'number' &&
      g.placedTurn > 0 &&
      game.moveCount === g.placedTurn
    ) {
      return g;
    }
    return null;
  }

  function getPeekedFogStoneAt(r, c) {
    if (!hasActiveFogOrSmokeOnClient()) return null;
    const viewerColor = getViewerColor();
    if (!viewerColor || game.fogPeekPlayer !== viewerColor) return null;
    if (isOnlineMode()) {
      const list = Array.isArray(game.peekedFogStones) ? game.peekedFogStones : [];
      return list.find((f) => f && f.r === r && f.c === c) || null;
    }
    const ms = game.mapState;
    const ghosts = ms && Array.isArray(ms.fogGhostStones) ? ms.fogGhostStones : [];
    const g = ghosts.find((item) => item && item.r === r && item.c === c);
    if (g) return { r: g.r, c: g.c, owner: g.owner, isGhost: true };
    const hidden = ms && Array.isArray(ms.fogHiddenStones) ? ms.fogHiddenStones : [];
    const entry = hidden.find((f) => f && f.r === r && f.c === c);
    return entry ? { r: entry.r, c: entry.c, owner: entry.owner, isGhost: false } : null;
  }

  function getPlayerNickname(player) {
    if (isOnlineMode() && state.online.room && state.online.room.slots[player]) {
      return state.online.room.slots[player].nickname;
    }
    if (isAIMode()) {
      return player === state.humanOrder ? '나' : `AI ${player}`;
    }
    if (isWatchMode()) {
      return `AI ${player}`;
    }
    const baseName = PLAYER_META[player] ? PLAYER_META[player].name : `P${player}`;
    const seatLabel = state.localPlayerLabels && state.localPlayerLabels[player];
    return seatLabel ? `${baseName} (${seatLabel})` : baseName;
  }

  function isAIPlayer(player) {
    if (isOnlineMode()) {
      const slot = state.online.room && state.online.room.slots ? state.online.room.slots[player] : null;
      return Boolean(slot && slot.isAI);
    }
    if (isWatchMode()) return true;
    if (isAIMode()) return player !== state.humanOrder;
    return false;
  }

  function getActiveTurnPlayer() {
    if (game.pendingBonusPlacements) return game.pendingBonusPlacements.player;
    if (game.pendingItem) return game.pendingItem.player;
    return game.currentPlayer;
  }

  function isHumanTurn() {
    if (!isOnlineMode() && state.cardDraw && state.cardDraw.active) return false;
    if (isOnlineMode()) {
      if (state.isPending) return false;
      if (!state.online.joined || !state.online.myColor) return false;
      if (!state.online.room || state.online.room.phase !== 'playing') return false;
      if (game.gameOver) return false;
      return getActiveTurnPlayer() === state.online.myColor;
    }
    if (game.gameOver) return false;
    return !isAIPlayer(getActiveTurnPlayer());
  }

  function isMyDedicatedTurn() {
    if (game.gameOver) return false;
    if (!isOnlineMode() && state.cardDraw && state.cardDraw.active) return false;
    const activePlayer = getActiveTurnPlayer();
    if (isOnlineMode()) {
      return Boolean(
        state.online.joined &&
        state.online.myColor &&
        state.online.room &&
        state.online.room.phase === 'playing' &&
        activePlayer === state.online.myColor
      );
    }
    if (isAIMode()) {
      return activePlayer === state.humanOrder;
    }
    return false;
  }

  function getPlayerRoleLabel(player) {
    if (isOnlineMode()) {
      const slot = state.online.room && state.online.room.slots ? state.online.room.slots[player] : null;
      if (!slot) return '대기 중';
      return slot.isAI ? slot.nickname : (player === state.online.myColor ? `${slot.nickname} (나)` : slot.nickname);
    }
    if (isWatchMode()) return `AI ${player}`;
    if (isAIMode()) return player === state.humanOrder ? '나' : 'AI';
    return (state.localPlayerLabels && state.localPlayerLabels[player]) || `P${player}`;
  }

  function getUndoSteps() {
    if (isOnlineMode()) return 0;
    if (game.undoStack.length === 0) return 0;
    if (isAIMode()) {
      const idx = (() => {
        for (let i = game.moveHistory.length - 1; i >= 0; i--) {
          if (game.moveHistory[i].player === state.humanOrder) return i;
        }
        return -1;
      })();
      if (idx === -1) return 0;
      return game.moveHistory.length - idx;
    }
    return 1;
  }

  function clearAITimer() {
    if (state.aiTimerId !== null) {
      clearTimeout(state.aiTimerId);
      state.aiTimerId = null;
    }
    state.isAIThinking = false;
  }

  function getOrCreateOnlineClientId() {
    const key = 'omok_client_id_v1';
    try {
      let id = localStorage.getItem(key);
      if (id && typeof id === 'string' && id.trim().length >= 8) {
        return id.trim().slice(0, 64);
      }
      id = `cli_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(key, id);
      return id;
    } catch (_err) {
      if (!state.online.fallbackClientId) {
        state.online.fallbackClientId = `cli_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      }
      return state.online.fallbackClientId;
    }
  }

  function showTransientNotice(text) {
    state.noticeText = text;
    if (state.noticeTimeoutId !== null) {
      clearTimeout(state.noticeTimeoutId);
    }
    state.noticeTimeoutId = setTimeout(() => {
      state.noticeText = '';
      state.noticeTimeoutId = null;
      updateUI();
    }, 4500);
    updateUI();
  }

  const BOARD_CENTER_POPUP_DURATION_MS = 5000;

  function hideBoardCenterPopup() {
    if (state.boardCenterPopupTimeoutId !== null) {
      clearTimeout(state.boardCenterPopupTimeoutId);
      state.boardCenterPopupTimeoutId = null;
    }
    state.boardCenterPopupQueue = [];
    state.boardCenterPopupShownAt = 0;
    if (dom.boardCenterPopup) {
      dom.boardCenterPopup.classList.add('hidden');
      dom.boardCenterPopup.classList.remove('theme-gold', 'theme-danger', 'theme-tactical');
    }
  }

  function _displayBoardCenterPopupNow(entry) {
    if (!dom.boardCenterPopup || !entry) return;
    if (state.boardCenterPopupTimeoutId !== null) {
      clearTimeout(state.boardCenterPopupTimeoutId);
      state.boardCenterPopupTimeoutId = null;
    }
    const resolvedTheme =
      entry.theme === 'gold' || entry.theme === 'danger' || entry.theme === 'tactical'
        ? entry.theme
        : 'tactical';
    const dur = typeof entry.duration === 'number' && entry.duration > 0
      ? entry.duration
      : BOARD_CENTER_POPUP_DURATION_MS;

    dom.boardCenterPopup.classList.remove('hidden', 'theme-gold', 'theme-danger', 'theme-tactical');
    dom.boardCenterPopup.classList.add(`theme-${resolvedTheme}`);
    if (dom.boardCenterPopupTitle) dom.boardCenterPopupTitle.textContent = entry.title || '';
    if (dom.boardCenterPopupSubtitle) {
      dom.boardCenterPopupSubtitle.textContent = entry.subtitle || '';
      dom.boardCenterPopupSubtitle.classList.toggle('hidden', !entry.subtitle);
    }
    dom.boardCenterPopup.classList.add('hidden');
    void dom.boardCenterPopup.offsetWidth;
    dom.boardCenterPopup.classList.remove('hidden');
    state.boardCenterPopupShownAt = performance.now();

    state.boardCenterPopupTimeoutId = setTimeout(() => {
      state.boardCenterPopupTimeoutId = null;
      if (state.boardCenterPopupQueue.length > 0) {
        const nextEntry = state.boardCenterPopupQueue.shift();
        _displayBoardCenterPopupNow(nextEntry);
        return;
      }
      if (dom.boardCenterPopup) {
        dom.boardCenterPopup.classList.add('hidden');
        dom.boardCenterPopup.classList.remove('theme-gold', 'theme-danger', 'theme-tactical');
      }
    }, dur);
  }

  function showBoardCenterPopup(title, subtitle = '', theme = 'tactical', options = {}) {
    if (!title || !dom.boardCenterPopup) return false;
    const isMasterTest = !isOnlineMode() && Boolean(state.masterControl && state.masterControl.enabled);
    const forceShow = Boolean(options && options.forceShow);
    const actor = options && (options.actor === BLACK || options.actor === WHITE || options.actor === BLUE)
      ? options.actor
      : null;
    const myPlayer = getViewerColor();

    if (!forceShow && !isMasterTest && actor !== null && myPlayer !== null && actor === myPlayer) {
      return false;
    }

    const entry = {
      title,
      subtitle,
      theme: theme === 'gold' || theme === 'danger' || theme === 'tactical' ? theme : 'tactical',
      duration: (options && options.duration) || BOARD_CENTER_POPUP_DURATION_MS
    };

    const now = performance.now();
    if (state.boardCenterPopupTimeoutId !== null && now - state.boardCenterPopupShownAt <= 150) {
      const dup = state.boardCenterPopupQueue.some(
        (q) => q.title === entry.title && q.subtitle === entry.subtitle
      );
      if (!dup && state.boardCenterPopupQueue.length < 2) {
        state.boardCenterPopupQueue.push(entry);
      }
      return true;
    }

    state.boardCenterPopupQueue = [];
    _displayBoardCenterPopupNow(entry);
    return true;
  }

  function syncBoardActionSlot() {
    if (!dom.boardActionSlot) return;
    const promptVisible = Boolean(dom.itemPromptBanner && !dom.itemPromptBanner.classList.contains('hidden'));
    const personalVisible = Boolean(!promptVisible && dom.personalAlertBanner && !dom.personalAlertBanner.classList.contains('hidden'));
    const bannerVisible = Boolean(!promptVisible && !personalVisible && state.globalBannerActive && dom.globalItemBanner);

    if (dom.personalAlertBanner && promptVisible) {
      dom.personalAlertBanner.classList.add('hidden');
    }
    if (dom.globalItemBanner) {
      dom.globalItemBanner.classList.toggle('hidden', !bannerVisible);
    }
    if (dom.boardActionIdle) {
      const idleVisible = !promptVisible && !personalVisible && !bannerVisible;
      dom.boardActionIdle.classList.toggle('hidden', !idleVisible);
      if (idleVisible && dom.boardActionIdleText) {
        if (game.gameOver) {
          dom.boardActionIdleText.textContent = '대국이 종료되었습니다. 다시 하기로 새 판을 시작하세요.';
        } else if (isWatchMode()) {
          dom.boardActionIdleText.textContent = state.isWatchPaused ? 'AI 관전이 일시정지되었습니다.' : 'AI 대국 관전 중...';
        } else if (isMyDedicatedTurn()) {
          dom.boardActionIdleText.textContent = '내 차례 · 원하는 교차점에 착수하거나 보유 아이템을 사용하세요.';
        } else if (isAIPlayer(getActiveTurnPlayer())) {
          dom.boardActionIdleText.textContent = `${getPlayerNickname(getActiveTurnPlayer())} AI가 다음 수를 계산 중입니다...`;
        } else {
          dom.boardActionIdleText.textContent = `${getPlayerNickname(getActiveTurnPlayer())}님 차례 대기 중...`;
        }
      }
    }
  }

  function maybeNotifyShrinkWarning(hasImportantBanner = false) {
    if (!game || typeof game.isBalanceActive !== 'function' || !game.isBalanceActive() || game.gameOver) return;
    if (game.turnsUntilShrink !== 3 && game.turnsUntilShrink !== 1) return;
    const warnKey = `${game.shrinkCount}:${game.turnsUntilShrink}`;
    if (state.lastShrinkWarnKey === warnKey) return;
    state.lastShrinkWarnKey = warnKey;
    if (hasImportantBanner) return;
    showGlobalItemBanner({
      theme: 'shrink',
      kind: 'shrink',
      icon: '⚠️',
      title: game.turnsUntilShrink === 1 ? '구역 축소 임박!' : '구역 축소 경고',
      summary: game.turnsUntilShrink === 1
        ? '다음 턴 구역 축소 및 오래된 돌 삭제가 진행됩니다!'
        : `구역 축소까지 ${game.turnsUntilShrink}턴 남았습니다.`
    });
  }

  function showGlobalItemBanner(banner) {
    if (!banner || !dom.globalItemBanner) return;

    if (banner.kind === 'activating') {
      if (banner.actor) {
        const viewerNow = getViewerColor();
        const isOtherPlayer = viewerNow !== banner.actor || isAIPlayer(banner.actor);
        if (isOtherPlayer) {
          soundFX.playOpponentItemAlert(Boolean(banner.overclocked));
        }
      }
      return;
    }

    if (state.globalBannerTimeoutId !== null) {
      clearTimeout(state.globalBannerTimeoutId);
      state.globalBannerTimeoutId = null;
    }

    const theme = banner.theme || (
      banner.kind === 'shrink'
        ? 'shrink'
        : (banner.kind === 'map'
            ? 'map'
            : (banner.kind === 'warn'
                ? 'warn'
                : (banner.kind === 'expire'
                    ? 'expire'
                    : (banner.kind === 'trait'
                        ? 'trait'
                        : (banner.itemType === 'reverse_turn' ? 'reverse' : 'item')))))
    );
    dom.globalItemBanner.classList.remove(
      'theme-shrink',
      'theme-warn',
      'theme-map',
      'theme-reverse',
      'theme-item',
      'theme-expire',
      'theme-trait',
      'theme-overdrive',
      'actor-black',
      'actor-white',
      'actor-blue',
      'is-alert-pulse'
    );
    dom.globalItemBanner.classList.add(`theme-${theme}`);
    if (banner.actor && PLAYER_META[banner.actor]) {
      dom.globalItemBanner.classList.add(`actor-${PLAYER_META[banner.actor].colorName}`);
    }
    dom.globalItemBanner.classList.toggle('is-overclocked', Boolean(banner.overclocked));

    let titleText = '';
    if (!banner.actor) {
      if (dom.globalItemPlayerBadge) dom.globalItemPlayerBadge.classList.add('hidden');
      dom.globalItemIcon.textContent = banner.icon || banner.itemIcon || '🌀';
      titleText = banner.title || '';
      dom.globalItemTitle.textContent = titleText;
      dom.globalItemSummary.textContent = banner.summary || '';
    } else {
      const pMeta = PLAYER_META[banner.actor];
      if (!pMeta) return;
      if (dom.globalItemPlayerBadge) dom.globalItemPlayerBadge.classList.remove('hidden');
      setStoneBadgeClass(dom.globalItemPlayerBadge, pMeta.colorName);
      dom.globalItemIcon.textContent = banner.itemIcon || '✨';
      const ocBadgePrefix = banner.overclocked ? '⚡ ' : '';
      if (banner.title) {
        titleText = banner.title;
      } else if (banner.kind === 'trait') {
        titleText = `[${pMeta.short} · ${banner.actorName}] ${banner.itemName} 발동`;
      } else if (banner.kind === 'acquired') {
        titleText = banner.slot === 'overclock'
          ? `⚡ [${pMeta.short}] ${banner.itemName} 오버클럭 보관`
          : `[${pMeta.short}] ${banner.itemName} 획득`;
      } else {
        titleText = `${ocBadgePrefix}[${pMeta.short}] ${banner.itemName} 발동`;
      }
      dom.globalItemTitle.textContent = titleText;
      dom.globalItemSummary.textContent = banner.summary || '';
    }
    dom.globalItemBanner.title = [titleText, banner.summary || ''].filter(Boolean).join(' · ');

    state.globalBannerActive = true;
    dom.globalItemBanner.classList.add('hidden');
    void dom.globalItemBanner.offsetWidth;
    syncBoardActionSlot();
    dom.globalItemBanner.classList.add('is-alert-pulse');

    if (dom.globalBannerGauge) {
      dom.globalBannerGauge.classList.remove('is-running');
      void dom.globalBannerGauge.offsetWidth;
      dom.globalBannerGauge.classList.add('is-running');
    }

    state.globalBannerTimeoutId = setTimeout(() => {
      state.globalBannerTimeoutId = null;
      state.globalBannerActive = false;
      if (dom.globalItemBanner) {
        dom.globalItemBanner.classList.add('hidden');
        dom.globalItemBanner.classList.remove('is-overclocked', 'is-alert-pulse', 'actor-black', 'actor-white', 'actor-blue');
      }
      if (dom.globalBannerGauge) {
        dom.globalBannerGauge.classList.remove('is-running');
      }
      syncBoardActionSlot();
    }, 2500);
  }

  function hideGlobalItemBanner() {
    if (state.globalBannerTimeoutId !== null) {
      clearTimeout(state.globalBannerTimeoutId);
      state.globalBannerTimeoutId = null;
    }
    state.globalBannerActive = false;
    if (dom.globalItemBanner) {
      dom.globalItemBanner.classList.add('hidden');
      dom.globalItemBanner.classList.remove('is-overclocked', 'is-alert-pulse', 'actor-black', 'actor-white', 'actor-blue');
    }
    if (dom.globalBannerGauge) {
      dom.globalBannerGauge.classList.remove('is-running');
    }
    syncBoardActionSlot();
  }

  function triggerTurnDirectionFlash() {
    state.turnFlashUntil = performance.now() + 2500;
    if (state.turnFlashTimeoutId !== null) {
      clearTimeout(state.turnFlashTimeoutId);
    }
    state.turnFlashTimeoutId = setTimeout(() => {
      state.turnFlashTimeoutId = null;
      updateUI();
    }, 2520);
  }

  function showReverseTurnOverlay(turnDirection) {
    if (!dom.reverseTurnOverlay) return;
    if (state.reverseOverlayTimeoutId !== null) {
      clearTimeout(state.reverseOverlayTimeoutId);
      state.reverseOverlayTimeoutId = null;
    }
    const isReverse = turnDirection === -1;
    if (dom.reverseOverlayIcon) {
      dom.reverseOverlayIcon.textContent = isReverse ? '↺' : '↻';
    }
    if (dom.reverseOverlayTitle) {
      dom.reverseOverlayTitle.textContent = isReverse ? '역방향 전환!' : '순방향 복귀!';
    }
    if (dom.reverseOverlayOrder) {
      dom.reverseOverlayOrder.textContent = isReverse ? '흑 → 청 → 백 → 흑' : '흑 → 백 → 청 → 흑';
    }

    dom.reverseTurnOverlay.classList.add('hidden');
    dom.reverseTurnOverlay.classList.remove('is-reverse', 'is-forward');
    void dom.reverseTurnOverlay.offsetWidth;
    dom.reverseTurnOverlay.classList.add(isReverse ? 'is-reverse' : 'is-forward');
    dom.reverseTurnOverlay.classList.remove('hidden');

    state.reverseOverlayTimeoutId = setTimeout(() => {
      state.reverseOverlayTimeoutId = null;
      if (dom.reverseTurnOverlay) {
        dom.reverseTurnOverlay.classList.add('hidden');
      }
    }, 1750);
  }

  function hideReverseTurnOverlay() {
    if (state.reverseOverlayTimeoutId !== null) {
      clearTimeout(state.reverseOverlayTimeoutId);
      state.reverseOverlayTimeoutId = null;
    }
    if (dom.reverseTurnOverlay) {
      dom.reverseTurnOverlay.classList.add('hidden');
      dom.reverseTurnOverlay.classList.remove('is-reverse', 'is-forward');
    }
  }

  function updateTurnCycleDiagram(viewerColor = getViewerColor()) {
    if (!dom.turnOrderCard) return;
    const showCycle = getPlayerCount() === 3;
    dom.turnOrderCard.classList.toggle('hidden', !showCycle);
    if (!showCycle) return;

    const isReverse = game.turnDirection === -1;
    const activePlayer = getActiveTurnPlayer();
    const isFlashing = performance.now() < state.turnFlashUntil;

    dom.turnOrderCard.classList.toggle('is-reverse', isReverse);
    dom.turnOrderCard.classList.toggle('is-reversing', isFlashing);

    if (dom.turnCycleDirBadge) {
      dom.turnCycleDirBadge.textContent = isReverse ? '반시계 방향 ↺' : '시계 방향 ↻';
      dom.turnCycleDirBadge.className = isReverse
        ? 'turn-cycle-dir-badge is-reverse'
        : 'turn-cycle-dir-badge is-forward';
    }

    if (dom.turnCycleCenterIcon) {
      dom.turnCycleCenterIcon.textContent = isReverse ? '↺' : '↻';
    }

    if (dom.cycleArrowsForward) {
      dom.cycleArrowsForward.classList.toggle('hidden', isReverse);
    }
    if (dom.cycleArrowsReverse) {
      dom.cycleArrowsReverse.classList.toggle('hidden', !isReverse);
    }

    const nodeEls = { [BLACK]: dom.cycleNode1, [WHITE]: dom.cycleNode2, [BLUE]: dom.cycleNode3 };
    const roleEls = { [BLACK]: dom.cycleRole1, [WHITE]: dom.cycleRole2, [BLUE]: dom.cycleRole3 };
    const showMyTag = isAIMode() || isOnlineMode();
    [BLACK, WHITE, BLUE].forEach((c) => {
      const nodeEl = nodeEls[c];
      if (nodeEl) {
        nodeEl.classList.toggle('is-active', !game.gameOver && activePlayer === c);
      }
      const roleEl = roleEls[c];
      if (roleEl) {
        roleEl.textContent = showMyTag && viewerColor === c ? '나' : '';
      }
    });

    const arrowSpecs = isReverse
      ? [
          { el: dom.cycleArrowR13, from: BLACK, marker: 'url(#cycleArrowReverse)' },
          { el: dom.cycleArrowR32, from: BLUE, marker: 'url(#cycleArrowReverse)' },
          { el: dom.cycleArrowR21, from: WHITE, marker: 'url(#cycleArrowReverse)' }
        ]
      : [
          { el: dom.cycleArrowF12, from: BLACK, marker: 'url(#cycleArrowForward)' },
          { el: dom.cycleArrowF23, from: WHITE, marker: 'url(#cycleArrowForward)' },
          { el: dom.cycleArrowF31, from: BLUE, marker: 'url(#cycleArrowForward)' }
        ];
    arrowSpecs.forEach((spec) => {
      if (!spec.el) return;
      const isNext = !game.gameOver && spec.from === activePlayer;
      spec.el.classList.toggle('is-next', isNext);
      spec.el.setAttribute('marker-end', isNext ? spec.marker : 'url(#cycleArrowMuted)');
    });
  }

  function buildLocalGlobalBanner(actor, res, pickedType = null) {
    if (!res) return null;
    const actorName = getPlayerNickname(actor);
    const activePickedType = pickedType || res.pickedItemType;

    if (res.acquiredItem && res.acquiredItem.type && !(res.itemEvent && res.itemEvent.type === 'fake_stone')) {
      const meta = ITEM_META[res.acquiredItem.type];
      if (!meta) return null;
      const prevName = res.acquiredItem.previousType && ITEM_META[res.acquiredItem.previousType]
        ? ITEM_META[res.acquiredItem.previousType].name
        : '';
      let summary = `${meta.icon} ${meta.name} 아이템을 보관했습니다! (내 차례에 [사용] 버튼으로 발동)`;
      if (res.acquiredItem.instantOverclock) {
        summary = `💎⚡ [첫 상자 대박] 오버클럭 슬롯이 차 있어 일반 슬롯에 [${meta.name}] (즉시 강화 적용) 보관!`;
      } else if (res.acquiredItem.slot === 'overclock') {
        summary = `⚡ [${meta.name}] 아이템이 오버클럭 슬롯에 진입했습니다! (${OVERCLOCK_CHARGE_TURNS}턴 후 강화)`;
      } else if (res.acquiredItem.replaced && prevName) {
        summary = `기존 [${prevName}] 대신 [${meta.name}] 아이템을 보관했습니다! (원하는 차례에 사용)`;
      }
      return {
        actor,
        actorName,
        itemType: res.acquiredItem.type,
        itemName: meta.name,
        itemIcon: meta.icon,
        kind: 'acquired',
        slot: res.acquiredItem.slot || 'normal',
        summary
      };
    }

    if (res.awaitingItemTarget && activePickedType) {
      if (activePickedType !== 'mimic_box' || actor === getViewerColor()) {
        const isOther = getViewerColor() !== actor || isAIPlayer(actor);
        if (isOther) {
          const isActivatingOc = Boolean(res.overclocked || (res.pendingItem && res.pendingItem.bonusFreeAction));
          soundFX.playOpponentItemAlert(isActivatingOc);
        }
      }
      return null;
    }

    if (res.itemEvent) {
      const ie = res.itemEvent;
      const meta = ITEM_META[ie.type];
      if (!meta) return null;

      if (ie.fizzled) {
        return {
          actor,
          actorName,
          itemType: ie.type,
          itemName: meta.name,
          itemIcon: meta.icon,
          kind: 'used',
          summary: '사용 가능한 대상이 없어 취소되었습니다.'
        };
      }

      let summary = meta.desc;
      if (ie.type === 'reverse_turn') {
        const isRev = ie.detail && ie.detail.turnDirection === -1;
        const penSec = Math.abs(
          (ie.detail && ie.detail.timeBonus && ie.detail.timeBonus.oppExtraSec) || REVERSE_PENALTY_SEC || 8
        );
        const bonusNote = ie.detail && ie.detail.timeBonus
          ? ` (+${ie.detail.timeBonus.extraSec}초 / 상대 -${penSec}초 · ${ie.detail.timeBonus.roundsLeft}바퀴)`
          : '';
        summary = isRev
          ? `차례를 쓰지 않고 진행 순서가 역방향(↺)으로 반전되었습니다!${bonusNote}`
          : `차례를 쓰지 않고 진행 순서가 순방향(↻)으로 반전되었습니다!${bonusNote}`;
      } else if (ie.type === 'shockwave') {
        const d = ie.detail || {};
        const cnt = d.pushed ? d.pushed.length : 0;
        const rad = d.radius || 1;
        const leapNote = d.pushed && d.pushed.some((p) => p.leaped) ? ' (장애물 도약 포함)' : '';
        const cLabel = d.center ? `${formatCoord(d.center.r, d.center.c)} ` : '';
        summary = `${cLabel}반경 ${rad}칸 충격파! 돌 ${cnt}개 이동${leapNote}!`;
      } else if (ie.type === 'destroy_place' && ie.detail) {
        const d = ie.detail;
        const freeNote = ie.freeAction ? ' (턴 유지 · 추가 착수!)' : '';
        summary = `${formatCoord(d.r, d.c)} 상대 돌을 부수고 내 돌을 두었습니다!${freeNote}`;
      } else if (ie.type === 'temp_shield' && ie.detail) {
        const d = ie.detail;
        const tLeft = d.turnsLeft || SHIELD_STONE_TURNS;
        summary = `${formatCoord(d.r, d.c)}에 ${tLeft}턴간 모든 아이템에 면역인 방패 돌을 두었습니다!`;
      } else if (ie.type === 'chain_infect') {
        const cnt = ie.detail && ie.detail.infected ? ie.detail.infected.length : 0;
        summary = `연결된 같은 색 상대 돌 ${cnt}개를 내 색으로 흡수했습니다!`;
      } else if (ie.type === 'line_laser') {
        const d = ie.detail || {};
        const ax = LASER_AXES.find((a) => a.id === d.axis);
        const cnt = d.evaporated ? d.evaporated.length : 0;
        const width = d.width || 1;
        const bTurns = d.burnTurns || LASER_BURN_TURNS;
        const anc = d.anchor ? `${formatCoord(d.anchor.r, d.anchor.c)} ` : '';
        summary = `${anc}${ax ? ax.label : ''} ${width}줄 직선 레이저! 돌 ${cnt}개 파괴 & ${bTurns}턴 화염 구역!`;
      } else if (ie.type === 'force_target' && ie.detail) {
        const d = ie.detail;
        const targets = Array.isArray(d.targets) && d.targets.length > 0
          ? d.targets
          : [{ r: d.r, c: d.c, targetPlayer: d.targetPlayer }];
        const desc = targets
          .map((t) => `${getPlayerNickname(t.targetPlayer)}(${formatCoord(t.r, t.c)})`)
          .join(' · ');
        summary = `${desc} 다음 수를 강제 지정!${ie.freeAction ? ' (이어서 착수)' : ''}`;
      } else if (ie.type === 'barrier_3x3') {
        const d = ie.detail || {};
        const cnt = d.count || 0;
        const tLeft = d.turnsLeft || BARRIER_TURNS;
        summary = `차례 소모 없이 ${d.center ? formatCoord(d.center.r, d.center.c) + ' 주변 5×5 ' : '5×5 '}빈칸 ${cnt}곳을 ${tLeft}턴 봉인! 이어서 착수합니다.`;
      } else if (ie.type === 'swap' && ie.detail) {
        const d = ie.detail;
        const shieldNote = d.protectedPos ? ` (내 돌 ${d.protectedPos.turnsLeft}턴 면역)` : '';
        summary = `차례 소모 없이 ${formatCoord(d.own.r, d.own.c)} ↔ ${formatCoord(d.opp.r, d.opp.c)} 교환${shieldNote}! 이어서 착수합니다.`;
      } else if (ie.type === 'stone_wall' && ie.detail) {
        const d = ie.detail;
        const coords = (d.cells || []).map((p) => formatCoord(p.r, p.c)).join('·');
        summary = `${coords}에 ${d.turnsLeft || WALL_TURNS}턴간 중립 돌벽을 세웠습니다!`;
      } else if (ie.type === 'sanctuary' && ie.detail) {
        const d = ie.detail;
        summary = `${d.center ? formatCoord(d.center.r, d.center.c) + ' ' : ''}3×3 성역 선포! ${d.turnsLeft || SANCTUARY_TURNS}턴간 이후 방해 효과 면역 (차례 유지)`;
      } else if (ie.type === 'double_place' && ie.detail) {
        const coords = (ie.detail.cells || []).map((p) => formatCoord(p.r, p.c)).join(', ');
        summary = `${coords}에 내 돌 2개를 연속 착수했습니다!`;
      } else if (ie.type === 'absolute_domain' && ie.detail) {
        const d = ie.detail;
        const exp = (d.displaced ? d.displaced.length : 0) + (d.destroyed ? d.destroyed.length : 0);
        summary = `[신화] 절대 영토 선포! 상대 돌 ${exp}개 축출 · 내 돌 영구 면역 · ${d.turnsLeft || DOMAIN_ZONE_TURNS}턴 전용 구역 (차례 유지)`;
      } else if (ie.type === 'bomb_stone' && ie.detail) {
        const d = ie.detail;
        summary = `${formatCoord(d.r, d.c)}에 폭탄 돌 착수! ${d.turnsLeft || BOMB_FUSE_TURNS}턴 뒤 ${d.areaSize || 3}×${d.areaSize || 3} 자폭!`;
      } else if (ie.type === 'calamity_doom') {
        const d = ie.detail || {};
        summary = `[신화] 재앙의 심판 강림! ${d.turnsLeft || CALAMITY_DOOM_TURNS}턴간 매 턴 모든 방어를 무시하고 상대 돌 1개 직격 파괴! (차례 유지)`;
      } else if (ie.type === 'magnet_pull' && ie.detail) {
        const d = ie.detail;
        const cnt = d.pulled ? d.pulled.length : 0;
        summary = `${d.center ? formatCoord(d.center.r, d.center.c) + ' ' : ''}반경 ${d.radius || 2}칸 자석 흡인! 돌 ${cnt}개를 당겼습니다!`;
      } else if (ie.type === 'telekinesis' && ie.detail) {
        const d = ie.detail;
        const cnt = d.moves ? d.moves.length : 0;
        summary = `[신화] 염동력 재배치! 돌 ${cnt}개 순간 이동 (${d.immunityTurns || TELEKINESIS_IMMUNITY_TURNS}턴 파괴·변환 면역 · 차례 유지)`;
      } else if (ie.type === 'fake_stone' && ie.detail) {
        const d = ie.detail;
        const coordsLabel = d.maskedCoordsText ? `${d.maskedCoordsText} ` : '';
        const acqNote = d.acquiredItemName ? ` · 🎁 [${d.acquiredItemName}] 동시 획득!` : '';
        summary = `${coordsLabel}동시 배치! (미끼 ${d.count || 1}개 포함 · ${d.turnsLeft || FAKE_STONE_TURNS}턴 유지)${acqNote}`;
      } else if (ie.type === 'landmine' && ie.detail) {
        const d = ie.detail;
        summary = `어딘가에 투명 지뢰 ${d.count || 1}곳을 매설했습니다! (${d.turnsLeft || LANDMINE_TURNS}턴 유지 · 차례 유지)`;
      } else if (ie.type === 'color_shuffle' && ie.detail) {
        const d = ie.detail;
        const cnt = d.changed ? d.changed.length : 0;
        summary = `${d.center ? formatCoord(d.center.r, d.center.c) + ' ' : ''}${d.areaSize || 3}×${d.areaSize || 3} 색 섞기! 돌 ${cnt}개 색상 무작위 변환!`;
      } else if (ie.type === 'drop_joker' && ie.detail) {
        const d = ie.detail;
        const coords = (d.cells || []).map((p) => formatCoord(p.r, p.c)).join(', ');
        summary = `${coords}에 중립 공용 별돌(★) ${(d.cells || []).length || 1}개 추가 투하!${ie.freeAction ? ' (차례 유지)' : ''}`;
      } else if (ie.type === 'enemy_of_enemy' && ie.detail) {
        const d = ie.detail;
        const cnt = d.converted ? d.converted.length : 1;
        summary = `${getPlayerNickname(d.fromPlayer)} 돌 ${cnt}개를 ${getPlayerNickname(d.toPlayer)} 색으로 변환! (차례 유지)`;
      } else if (ie.type === 'pandora_drop' && ie.detail) {
        const d = ie.detail;
        const bCnt = d.burned ? d.burned.length : 1;
        const sCnt = d.spawnedBoxes ? d.spawnedBoxes.length : 1;
        summary = `${getPlayerNickname(d.targetPlayer)} 아이템 ${bCnt}개 소각 · ${getPlayerNickname(d.thirdPlayer)} 인근 전술~희귀 ? 상자 ${sCnt}개 투하!`;
      } else if (ie.type === 'slot_shift') {
        const d = ie.detail || {};
        const ups = Array.isArray(d.upgrades) ? d.upgrades : [];
        const upText = ups.length > 0
          ? ` · 승급: ${ups.map((u) => `${ITEM_META[u.fromType] ? ITEM_META[u.fromType].name : u.fromType}→${ITEM_META[u.toType] ? ITEM_META[u.toType].name : u.toType}`).join(', ')}`
          : '';
        summary = `세 플레이어의 일반 슬롯이 진행 방향으로 강제 회전!${upText}${ie.freeAction ? ' (차례 유지)' : ''}`;
      } else if (ie.type === 'underdog_strike' && ie.detail) {
        const d = ie.detail;
        const cnt = d.changed ? d.changed.length : 0;
        summary = `${d.center ? formatCoord(d.center.r, d.center.c) + ' ' : ''}${d.areaSize || 3}×${d.areaSize || 3} 돌 ${cnt}개를 최하위 ${getPlayerNickname(d.underdog)} 색으로 지원!`;
      } else if (ie.type === 'mirror_flip' && ie.detail) {
        const d = ie.detail;
        const ax = d.axis === 'horizontal' ? '좌우 ↔' : '상하 ↕';
        summary = `${d.center ? formatCoord(d.center.r, d.center.c) + ' ' : ''}5×5 ${ax} 거울 반전!${ie.freeAction ? ' (차례 유지)' : ''}`;
      } else if (ie.type === 'tricolor_cycle' && ie.detail) {
        const d = ie.detail;
        const dir = d.direction === 'cw' ? '시계 ↻' : '반시계 ↺';
        summary = `[신화] 삼색 윤회 (${dir})! 안전지대 돌 ${d.changedCount || 0}개 색상 순환! (차례 유지)`;
      } else if (ie.type === 'lightning_rod' && ie.detail) {
        const d = ie.detail;
        const ocStr = d.overclocked ? ' (⚡ 낙뢰 시 인접 상대 돌 추가 파괴)' : '';
        summary = `${formatCoord(d.r, d.c)}에 ⚡ 피뢰침 돌 설치! 다음 번개 최대 5칸 유도${ocStr}`;
      } else if (ie.type === 'call_thundercloud' && ie.detail) {
        const d = ie.detail;
        const cnt = Array.isArray(d.destroyedList) ? d.destroyedList.length : (d.destroyedStone ? 1 : 0);
        if (d.instantStrike || ie.overclocked) {
          summary = `⚡ [오버클럭] ${formatCoord(d.r, d.c)} 즉시 연쇄 낙뢰! 상대 돌 ${cnt}개 감전 파괴 (차례 유지)`;
        } else {
          summary = `${formatCoord(d.r, d.c)} 상공에 🌩️ 먹구름 소환! 다음 내 차례 시작 시 연결 돌 최대 3개 연쇄 감전`;
        }
      } else if (ie.type === 'gust_blow' && ie.detail) {
        const d = ie.detail;
        const dirKo = { up: '위 ↑', down: '아래 ↓', left: '왼쪽 ←', right: '오른쪽 →' }[d.dir] || d.dir;
        const cnt = d.moved ? d.moved.length : 0;
        summary = `${d.width === 3 ? '3줄 ' : '1줄 '}🌪️ 돌풍(${dirKo})! 돌 ${cnt}개 이동!${ie.freeAction ? ' (차례 유지)' : ''}`;
      } else if (ie.type === 'anchor_stone' && ie.detail) {
        const d = ie.detail;
        const adj = d.protectAdjacent ? ' + 인접 내 돌 보호' : '';
        summary = `${formatCoord(d.r, d.c)}에 ⚓ 닻 돌 설치 (${d.turnsLeft || ANCHOR_STONE_TURNS}턴 이동 면역${adj})!`;
      } else if (ie.type === 'smoke_bomb' && ie.detail) {
        const d = ie.detail;
        const cloaked = d.cloakedExisting ? ` · 기존 돌 ${d.cloakedExisting}개 ? 위장` : '';
        summary = `${d.area ? formatCoord(d.area.minRow, d.area.minCol) + '~' + formatCoord(d.area.maxRow, d.area.maxCol) + ' ' : ''}${d.areaSize || 5}×${d.areaSize || 5} 🌫️ 연막탄 (${d.turnsLeft || SMOKE_BOMB_TURNS}턴${cloaked} · 착수 시 유령 분신) · 이어서 착수!`;
      } else if (ie.type === 'fog_peek') {
        const d = ie.detail || {};
        if (d.converted) {
          summary = `🔭 회색 ? 돌 투시 + ⚡ 오버클럭으로 상대 실제 돌 1개를 내 색으로 은밀 교체! (차례 유지)`;
        } else {
          summary = `🔭 이번 턴 동안 모든 회색 ? 돌의 실제 색과 유령 분신 여부를 투시합니다! (차례 유지)`;
        }
      } else if (ie.type === 'cool_lava' && ie.detail) {
        const d = ie.detail;
        const cnt = d.cells ? d.cells.length : 1;
        summary = `🪨 용암 타일 ${cnt}곳을 식혀 내 일반 돌로 전환했습니다!`;
      } else if (ie.type === 'open_fissure' && ie.detail) {
        const d = ie.detail;
        const meltNote = d.meltedStone ? ' + 상대 돌 1개 용암화' : '';
        summary = `${d.center ? formatCoord(d.center.r, d.center.c) + ' ' : ''}중심 3×3 🌋 용암 틈새 개방 (${d.turnsLeft || OPEN_FISSURE_TURNS}턴${meltNote}) · 이어서 착수!`;
      } else if (ie.type === 'treasure_magnet' && ie.detail) {
        const d = ie.detail;
        const cnt = d.count || (d.cells ? d.cells.length : 1);
        summary = `🧲 보물 자석으로 판 위 ? 상자 ${cnt}개 원격 즉시 획득! (차례 유지)`;
      } else if (ie.type === 'golden_duplicator' && ie.detail) {
        const d = ie.detail;
        const cMeta = ITEM_META[d.clonedType];
        const cName = cMeta ? `${cMeta.icon} ${cMeta.name}` : d.clonedType;
        summary = d.instantCharged
          ? `🪞⚡ 황금 복제기 강화! [${cName}]을(를) 즉시 숙성 완료 오버클럭으로 복제! (차례 유지)`
          : `🪞 황금 복제기로 [${cName}] 복제 완료! (차례 유지)`;
      } else if (ie.type === 'time_lock' && ie.detail) {
        const d = ie.detail;
        const cnt = Array.isArray(d.cells) ? d.cells.length : 1;
        summary = `🕰️ 내 돌 ${cnt}개 자동 삭제 영구 제외 · ${d.timeLockTurns || 9}턴 이동/변환 면역${d.destroyShield ? ' + 파괴 1회 방어막' : ''}! (차례 유지)`;
      } else if (ie.type === 'guardian_decoy' && ie.detail) {
        const d = ie.detail;
        summary = `🫧 ${formatCoord(d.r, d.c)}에 수호 대리석 & ${d.turnsLeft || 9}턴 4×4 보호 영역 생성! (화염 장판 차단)`;
      } else if (ie.type === 'thorn_stone' && ie.detail) {
        const d = ie.detail;
        summary = `🛡️ ${formatCoord(d.r, d.c)}에 ${d.turnsLeft || 9}턴 가시 방패 돌 배치! (피격 시 반격 파괴 ${d.counterDestroyCount || 1}개)`;
      } else if (ie.type === 'afterimage_revive' && ie.detail) {
        const d = ie.detail;
        summary = `✨ ${formatCoord(d.r, d.c)} 과거 돌 복원 + ${d.immunityTurns || 6}턴 파괴 면역!${ie.freeAction ? ' (이어서 착수)' : ''}`;
      } else if (ie.type === 'shield_breaker' && ie.detail) {
        const d = ie.detail;
        summary = `🔨 ${d.center ? formatCoord(d.center.r, d.center.c) + ' ' : ''}${d.areaSize === 3 ? '3×3 ' : ''}방어·보호 ${d.brokenCount || 1}칸 파쇄/해제! (차례 유지)`;
      } else if (ie.type === 'chain_curse' && ie.detail) {
        const d = ie.detail;
        if (d.fakeHit) {
          summary = '⛓️ 가짜 돌을 묶어 정체가 발각·소멸하며 사슬 저주가 즉시 끊어졌습니다! (차례 유지)';
        } else {
          const cnt = Array.isArray(d.cells) ? d.cells.length : 2;
          summary = `⛓️ 상대 돌 ${cnt}개를 ${d.turnsLeft || 9}턴간 사슬 연결!${d.sealOnBreak ? ' (+파괴 칸 3턴 봉인)' : ''} (차례 유지)`;
        }
      } else if (ie.type === 'spreading_ember' && ie.detail) {
        const d = ie.detail;
        summary = `🔥 ${formatCoord(d.r, d.c)}에 ${d.turnsLeft || EMBER_TURNS}턴 불씨 설치! 착수 차단 · 매 턴 인접 8방향 소각 (차례 유지)`;
      } else if (ie.type === 'ice_slide' && ie.detail) {
        const d = ie.detail;
        const steps = Array.isArray(d.path) ? Math.max(1, d.path.length - 1) : 1;
        summary = `🛷 ${d.from ? formatCoord(d.from.r, d.from.c) : ''} → ${d.to ? formatCoord(d.to.r, d.to.c) : ''} (${steps}칸 빙판 활주${d.exitedSafeZone ? ' · 구역 이탈' : ''})! (차례 유지)`;
      } else if (ie.type === 'mimic_box' && ie.detail) {
        if (actor !== getViewerColor()) {
          return null;
        }
        const d = ie.detail;
        if (d.mode === 'drop_pair') {
          summary = `👾 판 위 ? 상자 없음 → 진짜 + 미믹 상자 비밀 투하! (차례 유지)`;
        } else if (d.mode === 'latent_ambush') {
          summary = `👾 다음 정기 스폰 턴 진짜 2개 + 미믹 2개 동시 출현 예약${d.hasLinkedFake ? ' + 연동 가짜 돌 1개' : ''}! (차례 유지)`;
        } else {
          summary = `👾 기존 ? 상자 ${d.count || 1}개를 미믹으로 비밀 감염${d.hasLinkedFake ? ' + 연동 가짜 돌 1개' : ''}! (차례 유지)`;
        }
      } else if (ie.type === 'blood_oath' && ie.detail) {
        const d = ie.detail;
        const sacCnt = Array.isArray(d.sacrificed) ? d.sacrificed.length : 2;
        const protCoords = (d.protected || []).map((p) => formatCoord(p.r, p.c)).join(', ');
        summary = `🩸 내 돌 ${sacCnt}개를 희생해 ${protCoords}에 영구 완전 면역을 부여했습니다!`;
      } else if (ie.type === 'last_stand' && ie.detail) {
        const d = ie.detail;
        const penTxt = d.timePenaltyApplied ? ` · 다음 차례 1바퀴 ${LAST_STAND_TIME_LIMIT_SEC || 8}초 제한` : ' · 시간 페널티 없음';
        summary = `🏰 ${d.immunityTurns || LAST_STAND_IMMUNITY_TURNS || 6}턴간 내 모든 돌 밀림·색변환 면역${penTxt}! (차례 유지)`;
      } else if (ie.type === 'meteor_sacrifice' && ie.detail) {
        const d = ie.detail;
        const cnt = Array.isArray(d.destroyed) ? d.destroyed.length : 1;
        summary = `☄️ ${d.center ? formatCoord(d.center.r, d.center.c) + ' ' : ''}${d.areaSize || 3}×${d.areaSize || 3} 자폭 유성! 면역·방어 포함 돌 ${cnt}개와 모든 장판 완전 소멸!${ie.freeAction ? ' (추가 착수 1회!)' : ''}`;
      } else if (ie.type === 'assassinate_pact' && ie.detail) {
        const d = ie.detail;
        const dCnt = Array.isArray(d.destroyed) ? d.destroyed.length : 0;
        const rws = Array.isArray(d.opponentRewards) ? d.opponentRewards : [];
        const rwTxt = rws.map((rw) => {
          const nm = getPlayerNickname(rw.player);
          if (rw.action === 'granted') return `${nm} 신규지급`;
          if (rw.action === 'upgraded') return `${nm} 등급상승`;
          return `${nm} 신화유지`;
        }).join(', ');
        const sealTxt = Array.isArray(d.sealedCells) && d.sealedCells.length > 0 ? ` + ${ASSASSINATE_SEAL_TURNS || 3}턴 봉인` : '';
        summary = `🗡️ 상대 돌 ${dCnt}개 즉시 암살${sealTxt}! (대가: ${rwTxt || '없음'}) (차례 유지)`;
      } else if (ie.type === 'overdrive_leap' && ie.detail) {
        const d = ie.detail;
        if (d.skipPenaltyApplied) {
          summary = `⚡ ${actorName} 과부하 도약! 이번 턴 2번 연속 착수 대신 다음 차례를 1번 쉽니다!`;
        } else {
          summary = `⚡ ${actorName} 강화 과부하 도약! 휴식 페널티 없이 빈칸 2곳에 연속 착수했습니다!`;
        }
        return {
          actor,
          actorName,
          itemType: ie.type,
          itemName: meta.name,
          itemIcon: meta.icon,
          kind: 'used',
          theme: 'overdrive',
          title: d.skipPenaltyApplied
            ? `⚡ ${actorName} 과부하 도약! (다음 차례 1번 휴식!)`
            : `⚡ ${actorName} [강화] 과부하 도약!`,
          sourceSlot: ie.sourceSlot || 'normal',
          overclocked: Boolean(ie.overclocked),
          summary
        };
      } else if (ie.type === 'cataclysm_swap' && ie.detail) {
        const d = ie.detail;
        const nudgeTxt = d.nudgeMove ? ' + 내 돌 1칸 추가 이동' : '';
        summary = `🌪️ ${d.center ? formatCoord(d.center.r, d.center.c) + ' ' : ''}4×4 구역 돌 ${d.count || 0}개 무작위 재배치${nudgeTxt}! (차례 유지)`;
      } else if (ie.type === 'crown_gambit' && ie.detail) {
        const d = ie.detail;
        summary = `👑 [신화] ${formatCoord(d.r, d.c)} 왕관 돌 출현! ${d.turnsRemaining || CROWN_GAMBIT_TURNS || 6}턴 생존 시 4목 각성 + 별돌 2개! (파괴 시 상대 2수 보상)`;
      } else if (ie.type === 'all_in_dice' && ie.detail) {
        const d = ie.detail;
        const cnt = d.success
          ? (Array.isArray(d.spawnedCells) ? d.spawnedCells.length : 0)
          : (Array.isArray(d.removedCells) ? d.removedCells.length : 0);
        summary = d.success
          ? `🎲 올인 주사위 대성공(${d.chancePct || 50}%)! 빈칸에 내 돌 ${cnt}개 추가 생성! (차례 유지)`
          : `🎲 올인 주사위 실패! 내 돌 ${cnt}개가 사라졌습니다... (차례 유지)`;
      }

      return {
        actor,
        actorName,
        itemType: ie.type,
        itemName: meta.name,
        itemIcon: meta.icon,
        kind: 'used',
        sourceSlot: ie.sourceSlot || 'normal',
        overclocked: Boolean(ie.overclocked),
        summary
      };
    }

    if (Array.isArray(res.crownEvents) && res.crownEvents.length > 0) {
      const ce = res.crownEvents[0];
      if (ce.kind === 'crown_survived') {
        const nm = getPlayerNickname(ce.crownOwner);
        return {
          actor: ce.crownOwner,
          actorName: nm,
          itemType: 'crown_gambit',
          itemName: '왕관 생존 각성',
          itemIcon: '👑',
          kind: 'used',
          theme: 'overdrive',
          title: `👑 ${nm} 왕관 2바퀴 생존 각성!`,
          summary: `${nm}님 4목 승리 영구 활성! 공용 별돌(★) 2개를 직접 지정 착수합니다!`
        };
      }
      if (ce.kind === 'crown_broken') {
        const ownerNm = getPlayerNickname(ce.crownOwner);
        const recTxt = (ce.rewardRecipients || [])
          .map((rr) => `${getPlayerNickname(rr.player)} 일반 돌 ${rr.count}개`)
          .join(', ');
        return {
          actor: ce.attacker || ce.crownOwner,
          actorName: ce.attacker ? getPlayerNickname(ce.attacker) : ownerNm,
          itemType: 'crown_gambit',
          itemName: '왕관 파괴 보상',
          itemIcon: '💔',
          kind: 'used',
          theme: 'overdrive',
          title: `💔 ${ownerNm}의 왕관 돌 파괴!`,
          summary: `왕관 승부 실패! 보상 지정 착수 발동 → ${recTxt}!`
        };
      }
    }

    if (Array.isArray(res.skippedTurnPlayers) && res.skippedTurnPlayers.length > 0) {
      const skp = res.skippedTurnPlayers[0];
      const skName = getPlayerNickname(skp);
      return {
        actor: skp,
        actorName: skName,
        itemType: 'overdrive_leap',
        itemName: '과부하 도약 휴식',
        itemIcon: '⏸️',
        kind: 'used',
        theme: 'overdrive',
        title: `⏸️ ${skName} 이번 차례 휴식!`,
        summary: `과부하 도약 페널티로 ${skName}님의 차례가 자동으로 건너뛰어집니다.`
      };
    }

    if (Array.isArray(res.traitEvents) && res.traitEvents.length > 0 && PASSIVE_TRAIT_META) {
      const te = res.traitEvents[0];
      const tMeta = te ? PASSIVE_TRAIT_META[te.traitId] : null;
      if (tMeta) {
        const tePlayer = te.player || actor;
        return {
          actor: tePlayer,
          actorName: getPlayerNickname(tePlayer),
          itemType: te.traitId,
          itemName: tMeta.name,
          itemIcon: tMeta.icon,
          kind: 'trait',
          theme: 'trait',
          title: `${tMeta.icon} ${getPlayerNickname(tePlayer)} · ${tMeta.name} 발동!`,
          summary: te.summary || tMeta.desc
        };
      }
    }

    return null;
  }

  function applyGameLogCollapseUI() {
    const collapsed = Boolean(state.isGameLogCollapsed);
    if (dom.gameLogPanel) {
      dom.gameLogPanel.classList.toggle('is-collapsed', collapsed);
    }
    if (dom.gameLogHeader) {
      dom.gameLogHeader.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    }
    if (dom.toggleGameLogBtn) {
      dom.toggleGameLogBtn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
      dom.toggleGameLogBtn.setAttribute('aria-label', collapsed ? '실시간 대국 기록 펼치기' : '실시간 대국 기록 접기');
      dom.toggleGameLogBtn.textContent = collapsed ? '펼치기 ▸' : '접기 ▾';
    }
  }

  function toggleGameLogPanel() {
    state.isGameLogCollapsed = !state.isGameLogCollapsed;
    try {
      window.localStorage.setItem('omok_log_collapsed_v1', state.isGameLogCollapsed ? 'true' : 'false');
    } catch (_e) {}
    applyGameLogCollapseUI();
    if (state.isGameLogCollapsed) {
      soundFX.playUndo();
    } else {
      soundFX.playStepSelect();
    }
  }

  function applyRightPanelTabUI() {
    const tab = state.rightPanelTab === 'chat' ? 'chat' : 'log';
    if (dom.logTabBtn) {
      dom.logTabBtn.classList.toggle('is-active', tab === 'log');
      dom.logTabBtn.setAttribute('aria-selected', String(tab === 'log'));
    }
    if (dom.chatTabBtn) {
      dom.chatTabBtn.classList.toggle('is-active', tab === 'chat');
      dom.chatTabBtn.setAttribute('aria-selected', String(tab === 'chat'));
    }
    if (dom.gameLogList) {
      dom.gameLogList.classList.toggle('hidden', tab !== 'log');
    }
    if (dom.chatPane) {
      dom.chatPane.classList.toggle('hidden', tab !== 'chat');
    }
    if (dom.chatUnreadBadge) {
      const showUnread = !state.chatMuted && state.chatUnreadCount > 0 && (tab !== 'chat' || state.isGameLogCollapsed);
      dom.chatUnreadBadge.textContent = state.chatUnreadCount > 99 ? '99+' : String(state.chatUnreadCount);
      dom.chatUnreadBadge.classList.toggle('hidden', !showUnread);
    }
  }

  function applyChatMuteUI() {
    const muted = Boolean(state.chatMuted);
    if (dom.chatMuteToggleBtn) {
      dom.chatMuteToggleBtn.classList.toggle('is-muted', muted);
      dom.chatMuteToggleBtn.setAttribute('aria-pressed', String(muted));
      dom.chatMuteToggleBtn.textContent = muted ? '🔊 채팅 켜기' : '🔇 채팅 끄기';
    }
    if (dom.chatMuteStatusText) {
      dom.chatMuteStatusText.textContent = muted ? '🔇 채팅 숨김 중' : '💬 실시간 채팅';
    }
    if (muted) {
      state.chatUnreadCount = 0;
      const bubbles = [dom.scoreBubbleBlack, dom.scoreBubbleWhite, dom.scoreBubbleBlue];
      for (let i = 0; i < bubbles.length; i++) {
        if (bubbles[i]) {
          bubbles[i].classList.add('hidden');
          bubbles[i].classList.remove('is-pop');
        }
      }
      for (const c of [BLACK, WHITE, BLUE]) {
        if (state.scoreBubbleTimers[c]) {
          window.clearTimeout(state.scoreBubbleTimers[c]);
          state.scoreBubbleTimers[c] = null;
        }
      }
    }
    applyRightPanelTabUI();
    renderChatMessages();
  }

  function switchRightPanelTab(tab) {
    state.rightPanelTab = tab === 'chat' ? 'chat' : 'log';
    if (state.isGameLogCollapsed) {
      state.isGameLogCollapsed = false;
      try {
        window.localStorage.setItem('omok_log_collapsed_v1', 'false');
      } catch (_e) {}
      applyGameLogCollapseUI();
    }
    if (state.rightPanelTab === 'chat') {
      state.chatUnreadCount = 0;
    }
    applyRightPanelTabUI();
    if (state.rightPanelTab === 'chat' && dom.chatMessageList) {
      dom.chatMessageList.scrollTop = dom.chatMessageList.scrollHeight;
    } else if (state.rightPanelTab === 'log' && dom.gameLogList) {
      dom.gameLogList.scrollTop = dom.gameLogList.scrollHeight;
    }
    soundFX.playStepSelect();
  }

  function formatChatTime(ts) {
    const d = new Date(ts || Date.now());
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  function renderChatMessages() {
    if (!dom.chatMessageList) return;
    const msgs = state.chatMessages || [];
    dom.chatMessageList.innerHTML = '';
    if (state.chatMuted) {
      const mutedEl = document.createElement('li');
      mutedEl.className = 'chat-empty-hint chat-muted-hint';
      mutedEl.textContent = '채팅이 숨김 상태입니다.';
      dom.chatMessageList.appendChild(mutedEl);
      return;
    }
    if (msgs.length === 0) {
      const emptyEl = document.createElement('li');
      emptyEl.className = 'chat-empty-hint';
      emptyEl.textContent = '아직 대화가 없습니다. 아래 빠른 버튼이나 메시지로 인사를 건네보세요!';
      dom.chatMessageList.appendChild(emptyEl);
      return;
    }
    const frag = document.createDocumentFragment();
    for (let i = 0; i < msgs.length; i++) {
      const m = msgs[i];
      const li = document.createElement('li');
      li.className = m.kind === 'emote' ? 'chat-msg-row is-emote' : 'chat-msg-row';

      const senderSpan = document.createElement('span');
      senderSpan.className = 'chat-msg-sender';
      if (m.senderColor === BLACK || m.senderColor === WHITE || m.senderColor === BLUE) {
        const dot = document.createElement('span');
        const cls = m.senderColor === BLACK ? 'stone-black' : (m.senderColor === WHITE ? 'stone-white' : 'stone-blue');
        dot.className = `stone-dot ${cls}`;
        senderSpan.appendChild(dot);
      } else if (m.isSpectator) {
        const spec = document.createElement('span');
        spec.className = 'chat-spec-tag';
        spec.textContent = '관전';
        senderSpan.appendChild(spec);
      }
      const nameTxt = document.createElement('span');
      nameTxt.textContent = m.senderName || '플레이어';
      senderSpan.appendChild(nameTxt);

      const textSpan = document.createElement('span');
      textSpan.className = 'chat-msg-text';
      textSpan.textContent = m.text;

      const timeSpan = document.createElement('span');
      timeSpan.className = 'chat-msg-time';
      timeSpan.textContent = formatChatTime(m.ts);

      li.appendChild(senderSpan);
      li.appendChild(textSpan);
      li.appendChild(timeSpan);
      frag.appendChild(li);
    }
    dom.chatMessageList.appendChild(frag);
    dom.chatMessageList.scrollTop = dom.chatMessageList.scrollHeight;
  }

  function setChatQuickPopupOpen(open) {
    state.isQuickPopupOpen = Boolean(open);
    if (dom.chatQuickPopup) {
      dom.chatQuickPopup.classList.toggle('hidden', !state.isQuickPopupOpen);
    }
    if (dom.chatQuickPopupBtn) {
      dom.chatQuickPopupBtn.classList.toggle('is-open', state.isQuickPopupOpen);
      dom.chatQuickPopupBtn.setAttribute('aria-expanded', String(state.isQuickPopupOpen));
    }
    if (state.isQuickPopupOpen && state.isEditingChatPresets) {
      state.isEditingChatPresets = false;
      if (dom.chatPresetEditor) dom.chatPresetEditor.classList.add('hidden');
      if (dom.chatPresetToggleBtn) dom.chatPresetToggleBtn.setAttribute('aria-expanded', 'false');
    }
  }

  const CHAT_SEND_COOLDOWN_MS = 1000;

  function startQuickPopupCooldownUI(selectedBtn) {
    if (!dom.chatQuickPopupGrid) return;
    if (state.quickCooldownTimerId) {
      window.clearTimeout(state.quickCooldownTimerId);
      state.quickCooldownTimerId = null;
    }
    const btns = dom.chatQuickPopupGrid.querySelectorAll('.chat-quick-popup-btn');
    for (let i = 0; i < btns.length; i++) {
      btns[i].classList.remove('is-cooling-selected');
    }
    dom.chatQuickPopupGrid.classList.add('is-cooldown');
    if (selectedBtn) {
      void selectedBtn.offsetWidth;
      selectedBtn.classList.add('is-cooling-selected');
    }
    state.quickCooldownTimerId = window.setTimeout(() => {
      if (dom.chatQuickPopupGrid) {
        dom.chatQuickPopupGrid.classList.remove('is-cooldown');
        const allBtns = dom.chatQuickPopupGrid.querySelectorAll('.chat-quick-popup-btn');
        for (let i = 0; i < allBtns.length; i++) {
          allBtns[i].classList.remove('is-cooling-selected');
        }
      }
      state.quickCooldownTimerId = null;
    }, CHAT_SEND_COOLDOWN_MS);
  }

  function renderChatQuickPopup() {
    if (!dom.chatQuickPopupGrid) return;
    dom.chatQuickPopupGrid.innerHTML = '';
    for (let i = 0; i < CHAT_QUICK_PHRASES.length; i++) {
      const phrase = CHAT_QUICK_PHRASES[i];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chat-quick-popup-btn';
      btn.title = phrase;
      const labelSpan = document.createElement('span');
      labelSpan.className = 'chat-quick-popup-btn-label';
      labelSpan.textContent = phrase;
      btn.appendChild(labelSpan);
      btn.addEventListener('click', () => {
        if (sendChatMessage(phrase, 'emote')) {
          startQuickPopupCooldownUI(btn);
        }
      });
      dom.chatQuickPopupGrid.appendChild(btn);
    }
  }

  function renderChatQuickBar() {
    if (dom.chatQuickBar) {
      dom.chatQuickBar.innerHTML = '';
      const customList = (state.chatPresets || []).map((s) => String(s || '').trim()).filter(Boolean);
      for (let i = 0; i < customList.length; i++) {
        const phrase = customList[i];
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'chat-quick-btn is-custom';
        btn.textContent = `💬 ${phrase}`;
        btn.title = '내 상용구 빠른 전송';
        btn.addEventListener('click', () => sendChatMessage(phrase, 'text'));
        dom.chatQuickBar.appendChild(btn);
      }
    }
    renderChatQuickPopup();
  }

  function showScoreboardChatBubble(color, text, kind = 'text') {
    const bubbleMap = {
      [BLACK]: dom.scoreBubbleBlack,
      [WHITE]: dom.scoreBubbleWhite,
      [BLUE]: dom.scoreBubbleBlue
    };
    const bubbleEl = bubbleMap[color];
    if (!bubbleEl || !text) return;
    if (state.scoreBubbleTimers[color]) {
      window.clearTimeout(state.scoreBubbleTimers[color]);
      state.scoreBubbleTimers[color] = null;
    }
    bubbleEl.textContent = text;
    bubbleEl.title = text;
    bubbleEl.classList.toggle('is-emote', kind === 'emote');
    bubbleEl.classList.remove('hidden', 'is-pop');
    void bubbleEl.offsetWidth;
    bubbleEl.classList.add('is-pop');
    state.scoreBubbleTimers[color] = window.setTimeout(() => {
      bubbleEl.classList.add('hidden');
      bubbleEl.classList.remove('is-pop');
      state.scoreBubbleTimers[color] = null;
    }, 5500);
  }

  function pushIncomingChatMessage(msg) {
    if (!msg || !msg.text) return;
    state.chatMessages.push(msg);
    if (state.chatMessages.length > 80) {
      state.chatMessages.splice(0, state.chatMessages.length - 80);
    }
    if (!state.chatMuted) {
      if (state.rightPanelTab !== 'chat' || state.isGameLogCollapsed) {
        state.chatUnreadCount += 1;
      }
      if (msg.senderColor === BLACK || msg.senderColor === WHITE || msg.senderColor === BLUE) {
        showScoreboardChatBubble(msg.senderColor, msg.text, msg.kind);
      }
    }
    applyRightPanelTabUI();
    renderChatMessages();
  }

  function sendChatMessage(rawText, kind = 'text') {
    const text = String(rawText || '').trim().replace(/\s+/g, ' ').slice(0, 160);
    if (!text) return false;
    const now = Date.now();
    if (now - state.lastChatSentAt < CHAT_SEND_COOLDOWN_MS) {
      return false;
    }
    if (isOnlineMode()) {
      if (!state.online.socket || !state.online.joined) {
        showTransientNotice('온라인 방 입장 후 채팅할 수 있습니다.');
        return false;
      }
      state.lastChatSentAt = now;
      state.online.socket.emit('chat_message', { text, kind });
      return true;
    }
    state.lastChatSentAt = now;
    const myColor = getViewerColor() || game.currentPlayer || BLACK;
    const pMeta = PLAYER_META[myColor];
    pushIncomingChatMessage({
      id: Date.now(),
      senderColor: myColor,
      senderName: pMeta ? pMeta.short : '나',
      isSpectator: false,
      kind,
      text,
      ts: Date.now()
    });
    return true;
  }

  function renderInventoryFieldSummary(inspectColor) {
    if (!dom.inventoryFieldSummary || !dom.inventoryFieldList) return;
    if (!game || !game.isBalanceActive()) {
      dom.inventoryFieldSummary.classList.add('hidden');
      return;
    }
    dom.inventoryFieldSummary.classList.remove('hidden');

    const chips = [];
    const addChip = (label, cls = '') => chips.push({ label, cls });

    const boxCnt = Array.isArray(game.boardItems) ? game.boardItems.length : 0;
    addChip(`🎁 판 위 상자 ${boxCnt}개`);

    const myBombs = (game.bombs || []).filter((b) => b.owner === inspectColor);
    if (myBombs.length > 0) {
      const minT = Math.min(...myBombs.map((b) => b.turnsLeft || 1));
      addChip(`💣 내 폭탄 ${myBombs.length} (${minT}턴)`, 'is-highlight');
    }

    const myMines = (game.mines || []).filter((m) => m.owner === inspectColor);
    if (myMines.length > 0) {
      addChip(`🧨 내 지뢰 ${myMines.length}곳`, 'is-stealth');
    }

    const myFakes = (game.fakeStones || []).filter((f) => f.owner === inspectColor);
    if (myFakes.length > 0) {
      const minF = Math.min(...myFakes.map((f) => f.turnsLeft || 1));
      addChip(`🎭 가짜 돌 ${myFakes.length} (${minF}턴)`, 'is-stealth');
    }

    const myShields = (game.tempStones || []).filter((t) => t.owner === inspectColor && t.isShield).length;
    const myImm = (game.stoneImmunities || []).filter(
      (s) => game.board[s.r] && game.board[s.r][s.c] === inspectColor
    ).length;
    if (myShields + myImm > 0) {
      addChip(`🛡️ 보호 돌 ${myShields + myImm}개`, 'is-highlight');
    }

    const bonus = game.turnTimeBonuses ? game.turnTimeBonuses[inspectColor] : null;
    if (bonus && bonus.roundsLeft > 0) {
      addChip(`⏱️ 제한시간 +${bonus.extraSec}초`, 'is-highlight');
    }

    const myPermImm = (game.permanentFullImmunity || []).filter(
      (p) => game.board[p.r] && game.board[p.r][p.c] === inspectColor
    ).length;
    if (myPermImm > 0) {
      addChip(`🩸 영구 면역 ${myPermImm}개`, 'is-highlight');
    }

    const lsTurns = game.lastStandImmunityTurns ? (game.lastStandImmunityTurns[inspectColor] || 0) : 0;
    if (lsTurns > 0) {
      addChip(`🏰 전체 면역 ${lsTurns}턴`, 'is-highlight');
    }

    if (game.skipNextTurnPlayers && game.skipNextTurnPlayers[inspectColor]) {
      addChip('⏸️ 다음 턴 휴식', 'is-stealth');
    }

    if (game.fourInARowWin && game.fourInARowWin[inspectColor]) {
      addChip('👑 4목 승리 활성', 'is-highlight');
    } else if (Array.isArray(game.crownStones)) {
      const myCrown = game.crownStones.find((cs) => cs && cs.owner === inspectColor);
      if (myCrown) {
        addChip(`👑 왕관 돌 (${myCrown.turnsRemaining}턴)`, 'is-highlight');
      }
    }

    const sig = `${inspectColor}_${chips.map((c) => `${c.label}:${c.cls}`).join('|')}`;
    if (dom.inventoryFieldList.dataset.sig === sig) return;
    dom.inventoryFieldList.dataset.sig = sig;

    const frag = document.createDocumentFragment();
    for (let i = 0; i < chips.length; i++) {
      const span = document.createElement('span');
      span.className = chips[i].cls ? `field-stat-chip ${chips[i].cls}` : 'field-stat-chip';
      span.textContent = chips[i].label;
      frag.appendChild(span);
    }
    dom.inventoryFieldList.innerHTML = '';
    dom.inventoryFieldList.appendChild(frag);
  }

  function renderGameLogs() {
    if (!dom.gameLogList || !dom.gameLogCount) return;
    const logs = Array.isArray(game.logs) ? game.logs : [];
    const lastId = logs.length > 0 ? logs[logs.length - 1].id : 0;
    const viewerColor = getViewerColor();
    const sig = `${logs.length}_${lastId}_${isOnlineMode() ? 'on' : 'loc'}_${game.gameOver ? 1 : 0}_${viewerColor || 0}`;
    if (sig === state.lastRenderedLogSig) return;
    state.lastRenderedLogSig = sig;

    dom.gameLogCount.textContent = `${logs.length}건`;
    const frag = document.createDocumentFragment();
    let visibleCount = 0;
    for (let i = 0; i < logs.length; i++) {
      const entry = logs[i];
      if (!isOnlineMode() && entry && entry.secretOwnerOnly && !game.gameOver) {
        if (!viewerColor || entry.player !== viewerColor) continue;
      }
      visibleCount++;
      const li = document.createElement('li');
      const kind = entry && entry.kind ? entry.kind : 'move';
      let txt = entry && entry.text ? entry.text : '';
      if (entry && entry.fogSelfText && !isOnlineMode()) {
        const isPeeker = Boolean(viewerColor && game.fogPeekPlayer === viewerColor);
        const canSeeSelfCoord = Boolean(
          game.gameOver ||
          isPeeker ||
          (isAIMode() && viewerColor && entry.player === viewerColor && (!hasActiveFogOrSmokeOnClient() || game.moveCount === entry.moveNumber))
        );
        if (canSeeSelfCoord) {
          txt = entry.fogSelfText;
        }
      }
      const isOverclockLog = txt.includes('⚡[강화]');
      li.className = isOverclockLog ? `log-item-row log-${kind} log-overclock` : `log-item-row log-${kind}`;
      li.textContent = txt;
      frag.appendChild(li);
    }
    dom.gameLogCount.textContent = `${visibleCount}건`;
    dom.gameLogList.innerHTML = '';
    dom.gameLogList.appendChild(frag);
    dom.gameLogList.scrollTop = dom.gameLogList.scrollHeight;
  }

  function evaluatePersonalAlerts() {
    if (!dom.personalAlertBanner) return;
    const viewerColor = getViewerColor();

    let forcedText = null;

    if (isOnlineMode()) {
      if (state.online.joined && state.online.personalAlerts) {
        forcedText = state.online.personalAlerts.forced || null;
      }
    } else if (
      game.isBalanceActive() &&
      !game.gameOver &&
      viewerColor &&
      !isAIPlayer(viewerColor) &&
      game.currentPlayer === viewerColor &&
      !game.pendingItem
    ) {
      const myForced = game.getForcedTargetForPlayer
        ? game.getForcedTargetForPlayer(viewerColor)
        : (game.forcedTarget && game.forcedTarget.targetPlayer === viewerColor ? game.forcedTarget : null);
      if (myForced) {
        forcedText = '강제착수 아이템에 걸렸습니다! 빛나는 위치에만 둘 수 있습니다';
      }
    }

    if (!forcedText) {
      dom.personalAlertBanner.classList.add('hidden');
      dom.personalAlertBanner.classList.remove('alert-forced');
      state.lastAlertSoundKey = '';
      syncBoardActionSlot();
      return;
    }

    dom.personalAlertBanner.classList.remove('hidden', 'alert-forced');
    dom.personalAlertBanner.classList.add('alert-forced');
    dom.personalAlertIcon.textContent = '⚠️';
    dom.personalAlertText.textContent = forcedText;
    syncBoardActionSlot();

    const alertKey = `${game.moveCount}_${game.currentPlayer}_${game.turnDirection}_${viewerColor}_F`;
    if (state.lastAlertSoundKey !== alertKey) {
      state.lastAlertSoundKey = alertKey;
      soundFX.playPersonalAlert();
    }
  }

  // =========================================================================
  // Canvas Offscreen Caches, Sprites & Single-Loop Render Scheduler
  // =========================================================================
  function bumpBoardVersion() {
    state.boardVersion += 1;
  }

  function hasMotionAnimation(now) {
    return Boolean(
      state.stoneAnim ||
      state.multiStoneAnims.length > 0 ||
      state.rippleAnims.length > 0 ||
      state.convertWaveAnims.length > 0 ||
      state.stoneMoveAnims.length > 0 ||
      state.colorMorphAnims.length > 0 ||
      state.colorAreaAnims.length > 0 ||
      state.explosionAnims.length > 0 ||
      state.destroyedStoneAnims.length > 0 ||
      state.calamityStrikeAnims.length > 0 ||
      state.deployAnims.length > 0 ||
      state.gearAnim ||
      state.jokerAnims.length > 0 ||
      state.mutantAnims.length > 0 ||
      state.itemAnims.size > 0 ||
      state.shockwaveAnim ||
      state.swapAnim ||
      state.destroyAnim ||
      state.barrierAnim ||
      state.reverseAnim ||
      state.particles.length > 0 ||
      state.itemShockwaves.length > 0 ||
      now < state.boardShakeUntil ||
      state.laserAnim ||
      state.infectAnim ||
      now < state.shrinkFlashUntil ||
      now < state.overclockFlashUntil ||
      state.overclockPulseAnims.length > 0 ||
      state.mapVfxAnims.length > 0 ||
      state.iceTrailAnims.length > 0 ||
      state.fakeMaterializeAnims.length > 0 ||
      state.combatVfxAnims.length > 0 ||
      state.smokeCloakAnims.length > 0 ||
      state.fogRevealAnims.length > 0 ||
      Boolean(state.overclockBaton) ||
      Boolean(state.codex && state.codex.isOpen) ||
      Boolean(!state.reduceMotion && !state.startLobbyOpen && game && !game.gameOver && game.lastMove) ||
      Boolean(
        game &&
        typeof game.isBalanceActive === 'function' &&
        game.isBalanceActive() &&
        !game.gameOver &&
        game.safeZone &&
        (
          game.safeZone.minRow > 0 ||
          game.safeZone.maxRow < game.boardSize - 1 ||
          game.safeZone.minCol > 0 ||
          game.safeZone.maxCol < game.boardSize - 1 ||
          (game.turnsUntilShrink !== null && game.turnsUntilShrink <= 3)
        )
      )
    );
  }

  function spawnBurstParticles(r, c, colors, count = 14, speedMult = 1) {
    if (!Number.isInteger(r) || !Number.isInteger(c)) return;
    const pt = gridToPixel(r, c);
    const now = performance.now();
    const cell = state.cellSize || 28;
    for (let i = 0; i < count; i++) {
      if (state.particles.length >= 60) {
        state.particles.shift();
      }
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      const spd = cell * (1.2 + Math.random() * 2.2) * speedMult;
      state.particles.push({
        x: pt.x,
        y: pt.y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - cell * 0.35,
        r: Math.max(2, cell * (0.07 + Math.random() * 0.08)),
        color: colors[i % colors.length],
        startTime: now,
        duration: 420 + Math.random() * 240
      });
    }
  }

  function spawnWinConfetti(line) {
    if (!Array.isArray(line) || line.length === 0) return;
    const now = performance.now();
    const cell = state.cellSize || 28;
    const palette = ['#ffd447', '#ff6b6b', '#4cc9f0', '#80ed99', '#f72585'];
    for (let i = 0; i < 28; i++) {
      if (state.particles.length >= 60) {
        state.particles.shift();
      }
      const anchor = line[i % line.length];
      const pt = gridToPixel(anchor.r, anchor.c);
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
      const spd = cell * (1.6 + Math.random() * 3.0);
      state.particles.push({
        x: pt.x + (Math.random() - 0.5) * cell * 0.4,
        y: pt.y + (Math.random() - 0.5) * cell * 0.4,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        r: Math.max(2.4, cell * (0.08 + Math.random() * 0.08)),
        color: palette[i % palette.length],
        startTime: now,
        duration: 750 + Math.random() * 320
      });
    }
  }

  function triggerBoardShake(ampPx, durationMs) {
    if (state.reduceMotion) return;
    const now = performance.now();
    const dur = Math.max(60, durationMs || 120);
    if (now >= (state.boardShakeUntil || 0)) {
      state.boardShakeAmp = ampPx;
      state.boardShakeDuration = dur;
    } else {
      state.boardShakeAmp = Math.max(state.boardShakeAmp || 0, ampPx);
      state.boardShakeDuration = Math.max(state.boardShakeDuration || 120, dur);
    }
    state.boardShakeUntil = Math.max(state.boardShakeUntil || 0, now + dur);
  }

  function spawnItemShockwave(r, c, colorHex, overclocked = false) {
    if (!Number.isInteger(r) || !Number.isInteger(c)) return;
    if (state.reduceMotion) return;
    if (state.itemShockwaves.length >= 12) {
      state.itemShockwaves.shift();
    }
    state.itemShockwaves.push({
      r,
      c,
      color: colorHex || '#F59E0B',
      overclocked: Boolean(overclocked),
      startTime: performance.now(),
      duration: overclocked ? 560 : 440
    });
  }

  function spawnItemFragmentParticles(r, c, colors, count = 10, speedMult = 1) {
    if (!Number.isInteger(r) || !Number.isInteger(c)) return;
    if (state.reduceMotion) return;
    const pt = gridToPixel(r, c);
    const now = performance.now();
    const cell = state.cellSize || 28;
    const palette = Array.isArray(colors) && colors.length > 0 ? colors : ['#F59E0B', '#FDE68A', '#FFFFFF'];
    for (let i = 0; i < count; i++) {
      if (state.particles.length >= 72) {
        state.particles.shift();
      }
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.42;
      const spd = cell * (1.8 + Math.random() * 2.6) * speedMult;
      const size = Math.max(2.2, cell * (0.09 + Math.random() * 0.08));
      state.particles.push({
        x: pt.x,
        y: pt.y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - cell * 0.25,
        r: size,
        w: size * 1.45,
        h: size * 0.65,
        rot: angle + (Math.random() - 0.5) * 0.8,
        vrot: (Math.random() - 0.5) * 14,
        shape: 'shard',
        color: palette[i % palette.length],
        startTime: now,
        duration: 280 + Math.random() * 140
      });
    }
  }

  function renderItemShockwavesLayer(rc, list) {
    if (!Array.isArray(list) || list.length === 0) {
      return { list: [], keepAnimating: false };
    }
    const { ctx, cell, now } = rc;
    const alive = [];
    ctx.save();
    for (let i = 0; i < list.length; i++) {
      const sw = list[i];
      const elapsed = now - sw.startTime;
      if (elapsed >= sw.duration) continue;
      alive.push(sw);
      const t = Math.max(0, Math.min(1, elapsed / sw.duration));
      const easeOut = 1 - Math.pow(1 - t, 3);
      const pt = gridToPixel(sw.r, sw.c);
      const maxRadius = cell * (sw.overclocked ? 2.6 : 1.95);
      const radius = cell * 0.28 + maxRadius * easeOut;
      const alpha = Math.max(0, 0.82 * Math.pow(1 - t, 1.35));

      ctx.globalAlpha = alpha;
      ctx.strokeStyle = sw.color || '#F59E0B';
      ctx.lineWidth = Math.max(1.4, cell * (sw.overclocked ? 0.11 : 0.085) * (1 - 0.55 * t));
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
      ctx.stroke();

      if (t < 0.72) {
        const innerT = t / 0.72;
        const innerRad = cell * 0.18 + maxRadius * 0.58 * (1 - Math.pow(1 - innerT, 2));
        ctx.globalAlpha = Math.max(0, 0.48 * (1 - innerT));
        ctx.lineWidth = Math.max(1.0, cell * 0.048);
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, innerRad, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
    return { list: alive, keepAnimating: alive.length > 0 };
  }

  function cancelRenderLoop() {
    if (state.animFrameId !== null) {
      cancelAnimationFrame(state.animFrameId);
      state.animFrameId = null;
    }
  }

  function renderFrame(now) {
    state.animFrameId = null;
    if (!hasMotionAnimation(now) && !state.forceRender && now - state.lastRenderTime < 32) {
      state.animFrameId = requestAnimationFrame(renderFrame);
      return;
    }
    state.forceRender = false;
    state.lastRenderTime = now;
    const keepAnimating = renderBoard(now);
    const keepCodex = renderCodexPreview(now);
    if ((keepAnimating || keepCodex) && state.animFrameId === null) {
      state.animFrameId = requestAnimationFrame(renderFrame);
    }
  }

  function requestRender(immediate = false) {
    state.forceRender = true;
    if (immediate) {
      cancelRenderLoop();
      const now = performance.now();
      const needBoard = renderBoard(now);
      const needCodex = renderCodexPreview(now);
      if ((needBoard || needCodex) && state.animFrameId === null) {
        state.animFrameId = requestAnimationFrame(renderFrame);
      }
      return;
    }
    if (state.animFrameId === null) {
      state.animFrameId = requestAnimationFrame(renderFrame);
    }
  }

  const MAP_THEMES = {
    none: {
      bg: '#F2EFE9',
      grid: '#D5D0C5',
      border: '#BDB6A7',
      coord: '#8A8478',
      star: '#8C8577'
    },
    lightning_plain: {
      bg: '#ECEFF4',
      grid: '#CCD4E0',
      border: '#A9B6C9',
      coord: '#6D7A8E',
      star: '#6E7C91'
    },
    gale_canyon: {
      bg: '#F5EEE2',
      grid: '#DDD0BC',
      border: '#C5B398',
      coord: '#8C7A62',
      star: '#8F7B60'
    },
    fog_forest: {
      bg: '#EAF4EE',
      grid: '#C4DACC',
      border: '#9EC2AD',
      coord: '#5F8470',
      star: '#628773'
    },
    lava_zone: {
      bg: '#F7ECE7',
      grid: '#E1C8BE',
      border: '#CAA496',
      coord: '#966A5D',
      star: '#986B5E'
    },
    treasure_vault: {
      bg: '#F9F5E3',
      grid: '#E2D8B4',
      border: '#CCB97E',
      coord: '#8C7A46',
      star: '#917C42'
    }
  };

  function getActiveMapId() {
    if (!game || !game.isBalanceActive || !game.isBalanceActive()) return 'none';
    const id = game.mapId || 'none';
    return MAP_THEMES[id] ? id : 'none';
  }

  function getActiveMapTheme() {
    return MAP_THEMES[getActiveMapId()] || MAP_THEMES.none;
  }

  function buildBoardBaseCanvas(cssSize, dpr, boardSize, pad, cell, starPoints, options = {}) {
    const offscreen = document.createElement('canvas');
    offscreen.width = Math.max(1, Math.floor(cssSize * dpr));
    offscreen.height = Math.max(1, Math.floor(cssSize * dpr));
    const ctx = offscreen.getContext('2d');
    ctx.scale(dpr, dpr);

    const transparentBg = Boolean(options && options.transparentBg);
    const gridColor = (options && options.grid) || '#D5D0C5';
    const borderColor = (options && options.border) || '#BDB6A7';
    const coordColor = (options && options.coord) || '#8A8478';
    const starColor = (options && options.star) || '#8C8577';

    if (!transparentBg) {
      // Standalone mini-board preview keeps solid base
      ctx.fillStyle = (options && options.bg) || '#F2EFE9';
      ctx.fillRect(0, 0, cssSize, cssSize);
    }

    // Crisp 1px Hairline Grid Lines
    const endPos = pad + (boardSize - 1) * cell;
    ctx.strokeStyle = gridColor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < boardSize; i++) {
      const pos = pad + i * cell;
      ctx.moveTo(pad, pos);
      ctx.lineTo(endPos, pos);
      ctx.moveTo(pos, pad);
      ctx.lineTo(pos, endPos);
    }
    ctx.stroke();

    // Subtle Outer Grid Frame Border
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(pad, pad, (boardSize - 1) * cell, (boardSize - 1) * cell);

    // Coordinates (A..O and 1..15) with tabular numerals feel
    const coordFontSize = Math.max(9, Math.round(cell * 0.32));
    ctx.font = `600 ${coordFontSize}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
    ctx.fillStyle = coordColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < boardSize; i++) {
      const pos = pad + i * cell;
      const colLabel = String.fromCharCode(65 + i);
      const rowLabel = String(i + 1);
      ctx.fillText(colLabel, pos, pad * 0.48);
      ctx.fillText(colLabel, pos, cssSize - pad * 0.48);
      ctx.fillText(rowLabel, pad * 0.48, pos);
      ctx.fillText(rowLabel, cssSize - pad * 0.48, pos);
    }

    // Minimalist Star Points (화점)
    const starRadius = Math.max(2.4, cell * 0.095);
    ctx.fillStyle = starColor;
    ctx.beginPath();
    for (let i = 0; i < starPoints.length; i++) {
      const sx = pad + starPoints[i].c * cell;
      const sy = pad + starPoints[i].r * cell;
      ctx.moveTo(sx + starRadius, sy);
      ctx.arc(sx, sy, starRadius, 0, Math.PI * 2);
    }
    ctx.fill();

    return offscreen;
  }

  function buildHazardCanvas(cssSize, dpr, sz, n, pad, cell) {
    const offscreen = document.createElement('canvas');
    offscreen.width = Math.max(1, Math.floor(cssSize * dpr));
    offscreen.height = Math.max(1, Math.floor(cssSize * dpr));
    const ctx = offscreen.getContext('2d');
    ctx.scale(dpr, dpr);

    const safeLeft = sz.minCol === 0 ? 0 : pad + (sz.minCol - 0.5) * cell;
    const safeRight = sz.maxCol === n - 1 ? cssSize : pad + (sz.maxCol + 0.5) * cell;
    const safeTop = sz.minRow === 0 ? 0 : pad + (sz.minRow - 0.5) * cell;
    const safeBottom = sz.maxRow === n - 1 ? cssSize : pad + (sz.maxRow + 0.5) * cell;
    const inset = Math.max(2, cell * 0.08);

    // 1. Dark crimson smoke tint + diagonal danger warning hatching inside clipped outer zone
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, cssSize, cssSize);
    ctx.rect(safeLeft, safeTop, safeRight - safeLeft, safeBottom - safeTop);
    ctx.clip('evenodd');

    ctx.fillStyle = 'rgba(64, 24, 28, 0.32)';
    ctx.fillRect(0, 0, cssSize, cssSize);
    ctx.fillStyle = 'rgba(185, 28, 28, 0.15)';
    ctx.fillRect(0, 0, cssSize, cssSize);

    // 45-degree diagonal warning stripe hatch
    const step = Math.max(11, cell * 0.44);
    ctx.beginPath();
    for (let x = -cssSize; x < cssSize * 2; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x + cssSize, cssSize);
    }
    ctx.strokeStyle = 'rgba(220, 38, 38, 0.25)';
    ctx.lineWidth = Math.max(2.2, cell * 0.10);
    ctx.stroke();

    ctx.beginPath();
    for (let x = -cssSize + step * 0.5; x < cssSize * 2; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x + cssSize, cssSize);
    }
    ctx.strokeStyle = 'rgba(127, 29, 29, 0.14)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Inner-edge danger gradient barrier bands spilling outward from safeZone boundary
    const glowBand = cell * 0.68;
    if (sz.minRow > 0) {
      const gTop = ctx.createLinearGradient(0, safeTop, 0, Math.max(0, safeTop - glowBand));
      gTop.addColorStop(0, 'rgba(220, 38, 38, 0.36)');
      gTop.addColorStop(1, 'rgba(220, 38, 38, 0)');
      ctx.fillStyle = gTop;
      ctx.fillRect(0, safeTop - glowBand, cssSize, glowBand);
    }
    if (sz.maxRow < n - 1) {
      const gBot = ctx.createLinearGradient(0, safeBottom, 0, Math.min(cssSize, safeBottom + glowBand));
      gBot.addColorStop(0, 'rgba(220, 38, 38, 0.36)');
      gBot.addColorStop(1, 'rgba(220, 38, 38, 0)');
      ctx.fillStyle = gBot;
      ctx.fillRect(0, safeBottom, cssSize, glowBand);
    }
    if (sz.minCol > 0) {
      const gLeft = ctx.createLinearGradient(safeLeft, 0, Math.max(0, safeLeft - glowBand), 0);
      gLeft.addColorStop(0, 'rgba(220, 38, 38, 0.36)');
      gLeft.addColorStop(1, 'rgba(220, 38, 38, 0)');
      ctx.fillStyle = gLeft;
      ctx.fillRect(safeLeft - glowBand, 0, glowBand, cssSize);
    }
    if (sz.maxCol < n - 1) {
      const gRight = ctx.createLinearGradient(safeRight, 0, Math.min(cssSize, safeRight + glowBand), 0);
      gRight.addColorStop(0, 'rgba(220, 38, 38, 0.36)');
      gRight.addColorStop(1, 'rgba(220, 38, 38, 0)');
      ctx.fillStyle = gRight;
      ctx.fillRect(safeRight, 0, glowBand, cssSize);
    }
    ctx.restore();

    // 2. Crisp deep-crimson outer perimeter + bright coral inner rim
    const strokeSides = (offsetPx) => {
      ctx.beginPath();
      if (sz.minRow > 0) {
        ctx.moveTo(safeLeft, safeTop + offsetPx);
        ctx.lineTo(safeRight, safeTop + offsetPx);
      }
      if (sz.maxRow < n - 1) {
        ctx.moveTo(safeLeft, safeBottom - offsetPx);
        ctx.lineTo(safeRight, safeBottom - offsetPx);
      }
      if (sz.minCol > 0) {
        ctx.moveTo(safeLeft + offsetPx, safeTop);
        ctx.lineTo(safeLeft + offsetPx, safeBottom);
      }
      if (sz.maxCol < n - 1) {
        ctx.moveTo(safeRight - offsetPx, safeTop);
        ctx.lineTo(safeRight - offsetPx, safeBottom);
      }
      ctx.stroke();
    };

    ctx.strokeStyle = 'rgba(185, 28, 28, 0.94)';
    ctx.lineWidth = Math.max(2.8, cell * 0.105);
    strokeSides(0);

    ctx.strokeStyle = 'rgba(248, 113, 113, 0.85)';
    ctx.lineWidth = Math.max(1.2, cell * 0.045);
    strokeSides(inset);

    return offscreen;
  }

  function drawStoneBodyToCtx(ctx, cx, cy, radius, player, includeShadow = true) {
    if (includeShadow) {
      // 2층 접지 오프셋 원 (shadowBlur/shadowColor 미사용)
      ctx.beginPath();
      ctx.arc(cx + radius * 0.11, cy + radius * 0.15, radius * 1.02, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(20, 24, 34, 0.16)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(cx + radius * 0.05, cy + radius * 0.08, radius * 0.96, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(15, 18, 28, 0.22)';
      ctx.fill();
    }

    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);

    const grad = ctx.createRadialGradient(
      cx - radius * 0.32,
      cy - radius * 0.34,
      radius * 0.06,
      cx + radius * 0.06,
      cy + radius * 0.08,
      radius * 1.06
    );

    if (player === BLACK) {
      // 입체감 있는 매트 차콜 흑돌 4단계 그라데이션
      grad.addColorStop(0, '#636B7E');
      grad.addColorStop(0.26, '#373C49');
      grad.addColorStop(0.68, '#21242D');
      grad.addColorStop(1, '#111318');
    } else if (player === WHITE) {
      // 펄 화이트 백돌 4단계 그라데이션
      grad.addColorStop(0, '#FFFFFF');
      grad.addColorStop(0.52, '#F9FAFC');
      grad.addColorStop(0.84, '#E5EAF2');
      grad.addColorStop(1, '#C7D0DD');
    } else if (player === BLUE) {
      // 코발트 블루 청돌 4단계 그라데이션
      grad.addColorStop(0, '#AED4FF');
      grad.addColorStop(0.34, '#5A9BE6');
      grad.addColorStop(0.76, '#3B7AC4');
      grad.addColorStop(1, '#245594');
    } else if (player === FOG_STONE) {
      // Fog Forest Masked Unknown Stone ('?')
      grad.addColorStop(0, '#CBD5E1');
      grad.addColorStop(0.5, '#94A3B8');
      grad.addColorStop(1, '#64748B');
    }

    ctx.fillStyle = grad;
    ctx.fill();

    ctx.lineWidth = player === WHITE ? Math.max(1.1, radius * 0.075) : (player === FOG_STONE ? Math.max(1.4, radius * 0.085) : Math.max(0.8, radius * 0.055));
    if (player === BLACK) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    } else if (player === WHITE) {
      ctx.strokeStyle = '#C4CDD8';
    } else if (player === FOG_STONE) {
      ctx.strokeStyle = 'rgba(51, 65, 85, 0.85)';
    } else {
      ctx.strokeStyle = 'rgba(36, 85, 148, 0.48)';
    }
    ctx.stroke();

    if (player === BLACK || player === WHITE || player === BLUE) {
      // 좌상단 하이라이트 스페큘러 + 우하단 반사 림
      ctx.beginPath();
      ctx.ellipse(
        cx - radius * 0.31,
        cy - radius * 0.33,
        Math.max(1.2, radius * 0.2),
        Math.max(0.9, radius * 0.12),
        -Math.PI / 4,
        0,
        Math.PI * 2
      );
      ctx.fillStyle = player === WHITE
        ? 'rgba(255, 255, 255, 0.85)'
        : (player === BLUE ? 'rgba(224, 242, 254, 0.46)' : 'rgba(255, 255, 255, 0.2)');
      ctx.fill();

      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(1, radius * 0.88), Math.PI * 0.15, Math.PI * 0.42);
      ctx.strokeStyle = player === WHITE
        ? 'rgba(255, 255, 255, 0.65)'
        : (player === BLUE ? 'rgba(147, 197, 253, 0.32)' : 'rgba(148, 163, 184, 0.22)');
      ctx.lineWidth = Math.max(0.8, radius * 0.055);
      ctx.stroke();
    }

    if (player === FOG_STONE) {
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 0.78, 0, Math.PI * 2);
      ctx.setLineDash([Math.max(2, radius * 0.22), Math.max(2, radius * 0.16)]);
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.72)';
      ctx.lineWidth = Math.max(1.1, radius * 0.075);
      ctx.stroke();
      ctx.setLineDash([]);

      const qFont = Math.max(10, Math.round(radius * 0.96));
      ctx.font = `900 ${qFont}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText('?', cx, cy + 0.5);
    }
  }

  function drawFogGhostStone(ctx, cx, cy, radius, cell, owner, isPeekMode = false) {
    drawStone(ctx, cx, cy, radius, owner || FOG_STONE, 0.44, 1);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 1.07, 0, Math.PI * 2);
    ctx.setLineDash([Math.max(3, cell * 0.11), Math.max(2, cell * 0.08)]);
    ctx.strokeStyle = isPeekMode ? 'rgba(13, 148, 136, 0.94)' : 'rgba(124, 58, 237, 0.90)';
    ctx.lineWidth = Math.max(1.7, cell * 0.07);
    ctx.stroke();
    ctx.setLineDash([]);

    const gFont = Math.max(8, Math.round(cell * 0.28));
    ctx.font = `700 ${gFont}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = isPeekMode ? '#0F766E' : '#6D28D9';
    ctx.fillText('👻', cx, cy + 0.5);

    if (isPeekMode) {
      ctx.font = `700 ${Math.max(7, Math.round(cell * 0.21))}px system-ui, sans-serif`;
      ctx.fillText('🔭', cx + radius * 0.60, cy - radius * 0.60);
    }
    ctx.restore();
  }

  function drawJokerBodyToCtx(ctx, cx, cy, radius, includeShadow = true) {
    if (includeShadow) {
      ctx.beginPath();
      ctx.arc(cx + radius * 0.08, cy + radius * 0.12, radius * 0.98, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(59, 30, 120, 0.22)';
      ctx.fill();

      // Tiny cyan transmitted caustic hint beneath glass sphere
      ctx.beginPath();
      ctx.arc(cx + radius * 0.14, cy + radius * 0.18, radius * 0.34, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
      ctx.fill();
    }

    // 1. Prismatic Rainbow Outer Ring (6-stop glass rim)
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    const outerGrad = ctx.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
    outerGrad.addColorStop(0, '#FB7185');
    outerGrad.addColorStop(0.2, '#FBBF24');
    outerGrad.addColorStop(0.4, '#34D399');
    outerGrad.addColorStop(0.62, '#38BDF8');
    outerGrad.addColorStop(0.82, '#A855F7');
    outerGrad.addColorStop(1, '#F472B6');
    ctx.fillStyle = outerGrad;
    ctx.fill();

    // 2. Translucent Glass Marble Interior with Multi-Point Rainbow Refraction
    const innerR = radius * 0.88;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
    ctx.clip();

    // Spherical glass depth base
    const baseGrad = ctx.createRadialGradient(
      cx - innerR * 0.32,
      cy - innerR * 0.34,
      innerR * 0.06,
      cx + innerR * 0.12,
      cy + innerR * 0.15,
      innerR * 1.15
    );
    baseGrad.addColorStop(0, '#FFFFFF');
    baseGrad.addColorStop(0.35, 'rgba(224, 242, 254, 0.92)');
    baseGrad.addColorStop(0.75, 'rgba(129, 140, 248, 0.82)');
    baseGrad.addColorStop(1, '#4338CA');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(cx - innerR, cy - innerR, innerR * 2, innerR * 2);

    // Upper-left rose-coral refraction bloom
    const roseGrad = ctx.createRadialGradient(
      cx - innerR * 0.42,
      cy - innerR * 0.25,
      0,
      cx - innerR * 0.42,
      cy - innerR * 0.25,
      innerR * 0.85
    );
    roseGrad.addColorStop(0, 'rgba(251, 113, 133, 0.56)');
    roseGrad.addColorStop(1, 'rgba(251, 113, 133, 0)');
    ctx.fillStyle = roseGrad;
    ctx.fillRect(cx - innerR, cy - innerR, innerR * 2, innerR * 2);

    // Upper-right mint-cyan refraction bloom
    const cyanGrad = ctx.createRadialGradient(
      cx + innerR * 0.44,
      cy - innerR * 0.28,
      0,
      cx + innerR * 0.44,
      cy - innerR * 0.28,
      innerR * 0.85
    );
    cyanGrad.addColorStop(0, 'rgba(45, 212, 191, 0.54)');
    cyanGrad.addColorStop(1, 'rgba(45, 212, 191, 0)');
    ctx.fillStyle = cyanGrad;
    ctx.fillRect(cx - innerR, cy - innerR, innerR * 2, innerR * 2);

    // Lower warm amber-violet caustic pool
    const lowerGrad = ctx.createRadialGradient(
      cx + innerR * 0.10,
      cy + innerR * 0.48,
      0,
      cx + innerR * 0.10,
      cy + innerR * 0.48,
      innerR * 0.90
    );
    lowerGrad.addColorStop(0, 'rgba(251, 191, 36, 0.44)');
    lowerGrad.addColorStop(0.55, 'rgba(168, 85, 247, 0.42)');
    lowerGrad.addColorStop(1, 'rgba(168, 85, 247, 0)');
    ctx.fillStyle = lowerGrad;
    ctx.fillRect(cx - innerR, cy - innerR, innerR * 2, innerR * 2);

    // Bottom internal caustic crescent arc
    ctx.beginPath();
    ctx.arc(cx, cy, innerR * 0.72, Math.PI * 0.16, Math.PI * 0.84);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.68)';
    ctx.lineWidth = Math.max(1.3, radius * 0.11);
    ctx.lineCap = 'round';
    ctx.stroke();

    // Glossy glass marble elliptical specular highlight (upper-left)
    ctx.save();
    ctx.translate(cx - radius * 0.28, cy - radius * 0.30);
    ctx.rotate(-0.65);
    ctx.beginPath();
    ctx.ellipse(0, 0, radius * 0.24, radius * 0.12, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.fill();
    ctx.restore();

    // Secondary crisp sparkle dot
    ctx.beginPath();
    ctx.arc(cx - radius * 0.44, cy - radius * 0.10, radius * 0.065, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.fill();
    ctx.restore();

    // 3. Double Crystal Rim (Inner white gloss + crisp outer prism violet edge)
    ctx.beginPath();
    ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
    ctx.lineWidth = Math.max(1.2, radius * 0.075);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.90)';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.lineWidth = Math.max(0.9, radius * 0.05);
    ctx.strokeStyle = 'rgba(124, 58, 237, 0.55)';
    ctx.stroke();

    // 4. Crisp White Star Symbol (★) framed with deep indigo contrast stroke
    const starFont = Math.max(11, Math.round(radius * 1.12));
    ctx.font = `800 ${starFont}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(1.8, radius * 0.13);
    ctx.strokeStyle = 'rgba(49, 46, 129, 0.86)';
    ctx.strokeText('★', cx, cy + 0.8);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('★', cx, cy + 0.8);
  }

  function buildStoneSprites(radius, dpr) {
    const margin = Math.max(4, Math.ceil(radius * 0.35));
    const logicalSize = Math.ceil(radius * 2 + margin * 2);
    const center = logicalSize / 2;
    const pixelSize = Math.max(1, Math.ceil(logicalSize * dpr));

    const sprites = { logicalSize, center, radius };
    const stoneTypes = [BLACK, WHITE, BLUE, JOKER, FOG_STONE];
    for (let i = 0; i < stoneTypes.length; i++) {
      const p = stoneTypes[i];
      const offscreen = document.createElement('canvas');
      offscreen.width = pixelSize;
      offscreen.height = pixelSize;
      const sctx = offscreen.getContext('2d');
      sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (p === JOKER) {
        drawJokerBodyToCtx(sctx, center, center, radius, true);
      } else {
        drawStoneBodyToCtx(sctx, center, center, radius, p, true);
      }
      sprites[p] = offscreen;
    }
    return sprites;
  }

  function resizeCanvas() {
    const rect = dom.canvas.getBoundingClientRect();
    const cssSize = Math.max(240, Math.floor(Math.min(rect.width, rect.height) || rect.width || 560));
    const dpr = Math.min(window.devicePixelRatio || 1, 3);

    if (dom.boardFrame) {
      const frameWidth = Math.round(dom.boardFrame.getBoundingClientRect().width || 0);
      const boardStageEl = dom.boardFrame.closest('.board-stage');
      if (boardStageEl && frameWidth >= 240) {
        boardStageEl.style.setProperty('--board-frame-width', `${frameWidth}px`);
      }
    }

    state.cssSize = cssSize;
    state.dpr = dpr;
    dom.canvas.width = Math.floor(cssSize * dpr);
    dom.canvas.height = Math.floor(cssSize * dpr);

    const padding = Math.max(26, Math.round(cssSize * 0.062));
    state.padding = padding;
    state.cellSize = (cssSize - padding * 2) / (game.boardSize - 1);

    const activeMapId = getActiveMapId();
    const theme = getActiveMapTheme();
    const woodKey = `${cssSize}_${dpr}_${game.boardSize}_${activeMapId}`;
    if (state.woodKey !== woodKey) {
      state.woodCanvas = buildBoardBaseCanvas(
        cssSize,
        dpr,
        game.boardSize,
        padding,
        state.cellSize,
        game.getStarPoints(),
        { ...theme, transparentBg: true }
      );
      state.woodKey = woodKey;
      state.hazardKey = '';
    }

    const stoneRadius = state.cellSize * 0.44;
    const spriteKey = `${stoneRadius.toFixed(2)}_${dpr}`;
    if (state.spriteKey !== spriteKey) {
      state.stoneSprites = buildStoneSprites(stoneRadius, dpr);
      state.spriteKey = spriteKey;
    }

    requestRender(true);
  }

  function gridToPixel(r, c) {
    return {
      x: state.padding + c * state.cellSize,
      y: state.padding + r * state.cellSize
    };
  }

  function pixelToGrid(offsetX, offsetY) {
    const c = Math.round((offsetX - state.padding) / state.cellSize);
    const r = Math.round((offsetY - state.padding) / state.cellSize);
    if (!game.inBounds(r, c)) return null;

    const { x, y } = gridToPixel(r, c);
    const dist = Math.hypot(offsetX - x, offsetY - y);
    if (dist > state.cellSize * 0.48) return null;
    return { r, c };
  }

  // =========================================================================
  // Canvas Rendering
  // =========================================================================
  function drawJokerStone(ctx, x, y, radius, alpha = 1, scale = 1, dropOffsetY = 0, spritesOverride = null) {
    const sprites = spritesOverride || state.stoneSprites;
    if (dropOffsetY === 0 && sprites && sprites[JOKER] && Math.abs(sprites.radius - radius) < 0.05) {
      const drawSize = sprites.logicalSize * scale;
      const half = drawSize / 2;
      if (alpha !== 1) {
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.drawImage(sprites[JOKER], x - half, y - half, drawSize, drawSize);
        ctx.restore();
      } else {
        ctx.drawImage(sprites[JOKER], x - half, y - half, drawSize, drawSize);
      }
      return;
    }

    ctx.save();
    ctx.globalAlpha = alpha;

    // Grounded drop shadow
    ctx.beginPath();
    const shadowScale = Math.max(0.55, 1 + dropOffsetY / (radius * 4));
    ctx.arc(x + radius * 0.1, y + radius * 0.14, radius * 0.98 * shadowScale, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(20, 10, 4, ${0.36 * shadowScale})`;
    ctx.fill();

    ctx.translate(x, y + dropOffsetY);
    ctx.scale(scale, scale);
    drawJokerBodyToCtx(ctx, 0, 0, radius, false);
    ctx.restore();
  }

  function drawStone(ctx, x, y, radius, player, alpha = 1, scale = 1, spritesOverride = null) {
    const sprites = spritesOverride || state.stoneSprites;
    if (sprites && sprites[player] && Math.abs(sprites.radius - radius) < 0.05) {
      const drawSize = sprites.logicalSize * scale;
      const half = drawSize / 2;
      if (alpha !== 1) {
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.drawImage(sprites[player], x - half, y - half, drawSize, drawSize);
        ctx.restore();
      } else {
        ctx.drawImage(sprites[player], x - half, y - half, drawSize, drawSize);
      }
      return;
    }

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    drawStoneBodyToCtx(ctx, 0, 0, radius, player, true);
    ctx.restore();
  }

  const STONE_SWATCH = {
    [BLACK]: { base: '#262932', hi: '#4E5362', edge: '#181A20', dot: '#262932', ring: 'rgba(38, 41, 50, 0.92)' },
    [WHITE]: { base: '#F4F6FA', hi: '#FFFFFF', edge: '#CBD2D9', dot: '#FFFFFF', ring: 'rgba(100, 116, 139, 0.92)' },
    [BLUE]: { base: '#4C8EDA', hi: '#85B8F0', edge: '#316EB5', dot: '#4C8EDA', ring: 'rgba(43, 108, 176, 0.92)' },
    [JOKER]: { base: '#A855F7', hi: '#E0F2FE', edge: '#4F46E5', dot: '#EC4899', ring: 'rgba(168, 85, 247, 0.92)' },
    [WALL]: { base: '#64748B', hi: '#94A3B8', edge: '#334155', dot: '#64748B', ring: 'rgba(51, 65, 85, 0.92)' },
    [FOG_STONE]: { base: '#94A3B8', hi: '#CBD5E1', edge: '#64748B', dot: '#94A3B8', ring: 'rgba(100, 116, 139, 0.92)' }
  };

  function drawMapEdgeVignette(ctx, size, colorRgb, maxAlpha, thicknessRatio = 0.16) {
    const band = size * thicknessRatio;
    const gTop = ctx.createLinearGradient(0, 0, 0, band);
    gTop.addColorStop(0, `rgba(${colorRgb}, ${maxAlpha})`);
    gTop.addColorStop(1, `rgba(${colorRgb}, 0)`);
    ctx.fillStyle = gTop;
    ctx.fillRect(0, 0, size, band);

    const gBot = ctx.createLinearGradient(0, size, 0, size - band);
    gBot.addColorStop(0, `rgba(${colorRgb}, ${maxAlpha})`);
    gBot.addColorStop(1, `rgba(${colorRgb}, 0)`);
    ctx.fillStyle = gBot;
    ctx.fillRect(0, size - band, size, band);

    const gLeft = ctx.createLinearGradient(0, 0, band, 0);
    gLeft.addColorStop(0, `rgba(${colorRgb}, ${maxAlpha})`);
    gLeft.addColorStop(1, `rgba(${colorRgb}, 0)`);
    ctx.fillStyle = gLeft;
    ctx.fillRect(0, 0, band, size);

    const gRight = ctx.createLinearGradient(size, 0, size - band, 0);
    gRight.addColorStop(0, `rgba(${colorRgb}, ${maxAlpha})`);
    gRight.addColorStop(1, `rgba(${colorRgb}, 0)`);
    ctx.fillStyle = gRight;
    ctx.fillRect(size - band, 0, band, size);
  }

  function computeMapImpactEnvelope(elapsed, duration) {
    // 0.15s flash-in -> 0.35s hold peak -> remainder smooth fade-out
    const rampUp = 150;
    const peakEnd = Math.min(duration * 0.62, 500);
    if (elapsed < rampUp) {
      return Math.min(1, elapsed / rampUp);
    }
    if (elapsed <= peakEnd) {
      return 1;
    }
    const fadeSpan = Math.max(1, duration - peakEnd);
    return Math.max(0, 1 - (elapsed - peakEnd) / fadeSpan);
  }

  function drawMapBackgroundVfx(ctx, now, size, pad, cell) {
    if (!state.mapVfxAnims || state.mapVfxAnims.length === 0) return false;
    const active = [];
    for (let i = 0; i < state.mapVfxAnims.length; i++) {
      const anim = state.mapVfxAnims[i];
      if (now - anim.startTime < anim.duration) {
        active.push(anim);
      }
    }
    state.mapVfxAnims = active;
    if (active.length === 0 || state.reduceMotion) return false;

    for (let i = 0; i < active.length; i++) {
      const anim = active[i];
      const elapsed = now - anim.startTime;
      const t = Math.min(1, elapsed / anim.duration);
      const env = computeMapImpactEnvelope(elapsed, anim.duration);

      ctx.save();
      if (anim.mapId === 'lightning_plain') {
        const tintAlpha = Math.min(0.32, 0.28 * env);
        drawMapEdgeVignette(ctx, size, '30, 41, 59', tintAlpha, 0.22);
        if (elapsed < 160) {
          ctx.fillStyle = `rgba(186, 230, 253, ${(0.24 * (1 - elapsed / 160)).toFixed(3)})`;
          ctx.fillRect(0, 0, size, size);
        }
        const targets = anim.targets || [];
        for (let k = 0; k < targets.length; k++) {
          const tp = gridToPixel(targets[k].r, targets[k].c);
          const boltAlpha = Math.max(0, env);
          ctx.beginPath();
          ctx.arc(tp.x, tp.y, cell * (0.45 + 0.65 * Math.min(1, t * 2.2)), 0, Math.PI * 2);
          ctx.fillStyle = `rgba(56, 189, 248, ${(0.26 * boltAlpha).toFixed(3)})`;
          ctx.fill();

          const seedOffset = ((k * 37) % 19) - 9;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(tp.x + seedOffset * 1.6, 0);
          ctx.lineTo(tp.x - cell * 0.42, tp.y * 0.34);
          ctx.lineTo(tp.x + cell * 0.36, tp.y * 0.66);
          ctx.lineTo(tp.x, tp.y);
          ctx.strokeStyle = `rgba(56, 189, 248, ${(0.78 * boltAlpha).toFixed(3)})`;
          ctx.lineWidth = Math.max(5, cell * 0.22);
          ctx.stroke();

          ctx.strokeStyle = `rgba(255, 255, 255, ${(0.92 * boltAlpha).toFixed(3)})`;
          ctx.lineWidth = Math.max(2, cell * 0.08);
          ctx.stroke();
        }
      } else if (anim.mapId === 'gale_canyon') {
        const bgAlpha = Math.min(0.26, 0.22 * env);
        ctx.fillStyle = `rgba(254, 243, 199, ${bgAlpha.toFixed(3)})`;
        ctx.fillRect(0, 0, size, size);

        const dir = anim.dir || 'right';
        const isHoriz = dir === 'left' || dir === 'right';
        const sign = (dir === 'right' || dir === 'down') ? 1 : -1;
        ctx.lineCap = 'round';
        for (let s = 0; s < 14; s++) {
          const laneFrac = (s + 0.5) / 14;
          const travel = ((t * 1.45 + (s % 4) * 0.14) % 1.25);
          const span = size * 0.34;
          const head = sign > 0 ? (travel * (size + span) - span * 0.2) : (size - travel * (size + span) + span * 0.2);
          const tail = head - sign * span;
          const lineAlpha = (0.34 * env).toFixed(3);
          ctx.strokeStyle = `rgba(255, 255, 255, ${lineAlpha})`;
          ctx.lineWidth = Math.max(2, cell * (0.09 + (s % 3) * 0.03));
          ctx.beginPath();
          if (isHoriz) {
            const y = pad * 0.6 + laneFrac * (size - pad * 1.2);
            ctx.moveTo(tail, y);
            ctx.lineTo(head, y);
          } else {
            const x = pad * 0.6 + laneFrac * (size - pad * 1.2);
            ctx.moveTo(x, tail);
            ctx.lineTo(x, head);
          }
          ctx.stroke();
        }
      } else if (anim.mapId === 'gust_blow') {
        const dir = anim.dir || 'right';
        const isHoriz = dir === 'left' || dir === 'right';
        const sign = (dir === 'right' || dir === 'down') ? 1 : -1;
        const indices = Array.isArray(anim.indices) && anim.indices.length > 0 ? anim.indices : [7];
        const minIdx = Math.min(...indices);
        const maxIdx = Math.max(...indices);
        const sz = game.safeZone || { minRow: 0, maxRow: 14, minCol: 0, maxCol: 14 };
        const pStart = isHoriz ? gridToPixel(minIdx, sz.minCol) : gridToPixel(sz.minRow, minIdx);
        const pEnd = isHoriz ? gridToPixel(maxIdx, sz.maxCol) : gridToPixel(sz.maxRow, maxIdx);
        const rx = Math.min(pStart.x, pEnd.x) - cell * 0.48;
        const ry = Math.min(pStart.y, pEnd.y) - cell * 0.48;
        const rw = Math.abs(pEnd.x - pStart.x) + cell * 0.96;
        const rh = Math.abs(pEnd.y - pStart.y) + cell * 0.96;

        // Corridor wind wash
        ctx.fillStyle = anim.overclocked
          ? `rgba(254, 243, 199, ${(0.24 * env).toFixed(3)})`
          : `rgba(186, 230, 253, ${(0.28 * env).toFixed(3)})`;
        ctx.fillRect(rx, ry, rw, rh);

        ctx.save();
        ctx.beginPath();
        ctx.rect(rx, ry, rw, rh);
        ctx.clip();
        ctx.lineCap = 'round';
        const streakCount = Math.max(6, indices.length * 4);
        const travelSpan = isHoriz ? rw : rh;
        const originAxis = isHoriz ? rx : ry;
        const crossOrigin = isHoriz ? ry : rx;
        const crossSpan = isHoriz ? rh : rw;

        for (let s = 0; s < streakCount; s++) {
          const laneFrac = (s + 0.5) / streakCount;
          const phase = ((t * 1.55 + (s % 5) * 0.16) % 1.28);
          const len = travelSpan * (0.28 + (s % 3) * 0.08);
          const head = sign > 0
            ? (originAxis + phase * (travelSpan + len) - len * 0.25)
            : (originAxis + travelSpan - phase * (travelSpan + len) + len * 0.25);
          const tail = head - sign * len;
          const mid = (head + tail) * 0.5;
          const baseCross = crossOrigin + laneFrac * crossSpan;
          const wave = Math.sin(t * 14 + s * 1.7) * cell * 0.16;

          ctx.strokeStyle = anim.overclocked && s % 3 === 0
            ? `rgba(245, 158, 11, ${(0.62 * env).toFixed(3)})`
            : (s % 2 === 0 ? `rgba(255, 255, 255, ${(0.80 * env).toFixed(3)})` : `rgba(14, 165, 233, ${(0.62 * env).toFixed(3)})`);
          ctx.lineWidth = Math.max(1.8, cell * (0.065 + (s % 3) * 0.025));
          ctx.beginPath();
          if (isHoriz) {
            ctx.moveTo(tail, baseCross - wave * 0.4);
            ctx.quadraticCurveTo(mid, baseCross + wave, head, baseCross);
          } else {
            ctx.moveTo(baseCross - wave * 0.4, tail);
            ctx.quadraticCurveTo(baseCross + wave, mid, baseCross, head);
          }
          ctx.stroke();

          // Small curl at the tip of every third wind stream
          if (s % 3 === 1) {
            const curlR = cell * 0.16;
            ctx.beginPath();
            if (isHoriz) {
              ctx.arc(head, baseCross - curlR * 0.9, curlR, sign > 0 ? Math.PI * 0.5 : -Math.PI * 1.5, sign > 0 ? -Math.PI * 0.85 : Math.PI * 0.2, sign < 0);
            } else {
              ctx.arc(baseCross + curlR * 0.9, head, curlR, sign > 0 ? Math.PI : 0, sign > 0 ? -Math.PI * 0.35 : Math.PI * 1.35, sign < 0);
            }
            ctx.lineWidth = Math.max(1.3, cell * 0.05);
            ctx.stroke();
          }
        }

        // Gliding directional chevrons
        const chevCount = 5;
        const chevSize = cell * 0.24;
        ctx.strokeStyle = anim.overclocked
          ? `rgba(217, 119, 6, ${(0.72 * env).toFixed(3)})`
          : `rgba(2, 132, 199, ${(0.74 * env).toFixed(3)})`;
        ctx.lineWidth = Math.max(2, cell * 0.08);
        for (let ci = 0; ci < chevCount; ci++) {
          const cProg = ((t * 1.3 + ci / chevCount) % 1.0);
          const posAlong = sign > 0 ? (originAxis + cProg * travelSpan) : (originAxis + travelSpan - cProg * travelSpan);
          const posCross = crossOrigin + crossSpan * 0.5;
          ctx.beginPath();
          if (isHoriz) {
            ctx.moveTo(posAlong - sign * chevSize, posCross - chevSize);
            ctx.lineTo(posAlong, posCross);
            ctx.lineTo(posAlong - sign * chevSize, posCross + chevSize);
          } else {
            ctx.moveTo(posCross - chevSize, posAlong - sign * chevSize);
            ctx.lineTo(posCross, posAlong);
            ctx.lineTo(posCross + chevSize, posAlong - sign * chevSize);
          }
          ctx.stroke();
        }
        ctx.restore();
      } else if (anim.mapId === 'thunder_chain' && Array.isArray(anim.arcs)) {
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (let i = 0; i < anim.arcs.length; i++) {
          const arc = anim.arcs[i];
          if (!arc || !arc.from || !arc.to) continue;
          const p1 = gridToPixel(arc.from.r, arc.from.c);
          const p2 = gridToPixel(arc.to.r, arc.to.c);
          const mx = (p1.x + p2.x) * 0.5;
          const my = (p1.y + p2.y) * 0.5;
          const dx = p2.x - p1.x;
          const dy = p2.y - p1.y;
          const dist = Math.hypot(dx, dy) || 1;
          const nx = -dy / dist;
          const ny = dx / dist;
          const jit = Math.sin(now * 0.045 + i * 2.1) * cell * 0.16;

          ctx.strokeStyle = `rgba(37, 99, 235, ${(0.82 * env).toFixed(3)})`;
          ctx.lineWidth = Math.max(3.2, cell * 0.14);
          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(mx + nx * jit, my + ny * jit);
          ctx.lineTo(p2.x, p2.y);
          ctx.stroke();

          ctx.strokeStyle = `rgba(254, 240, 138, ${(0.95 * env).toFixed(3)})`;
          ctx.lineWidth = Math.max(1.5, cell * 0.06);
          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(mx + nx * jit, my + ny * jit);
          ctx.lineTo(p2.x, p2.y);
          ctx.stroke();
        }
      } else if (anim.mapId === 'fog_forest') {
        const waveAlpha = Math.min(0.32, 0.28 * env);
        drawMapEdgeVignette(ctx, size, '52, 211, 153', waveAlpha, 0.12 + 0.28 * t);
        if (anim.area) {
          const tl = gridToPixel(anim.area.minRow, anim.area.minCol);
          const br = gridToPixel(anim.area.maxRow, anim.area.maxCol);
          const cx = (tl.x + br.x) * 0.5;
          const cy = (tl.y + br.y) * 0.5;
          const rad = Math.max(cell * 2.5, size * (0.55 - 0.35 * Math.min(1, t * 1.15)));
          const fGrad = ctx.createRadialGradient(cx, cy, cell * 0.6, cx, cy, rad);
          fGrad.addColorStop(0, `rgba(110, 231, 183, ${(0.28 * env).toFixed(3)})`);
          fGrad.addColorStop(1, 'rgba(110, 231, 183, 0)');
          ctx.fillStyle = fGrad;
          ctx.fillRect(0, 0, size, size);
        }
      } else if (anim.mapId === 'lava_zone') {
        const heatAlpha = Math.min(0.34, 0.31 * env);
        drawMapEdgeVignette(ctx, size, '239, 68, 68', heatAlpha, 0.18 + 0.05 * Math.sin(now * 0.025));
        const spawned = anim.spawned || [];
        for (let k = 0; k < spawned.length; k++) {
          const lp = gridToPixel(spawned[k].r, spawned[k].c);
          ctx.beginPath();
          ctx.arc(lp.x, lp.y, cell * (0.42 + 0.35 * env), 0, Math.PI * 2);
          ctx.fillStyle = `rgba(249, 115, 22, ${(0.28 * env).toFixed(3)})`;
          ctx.fill();
        }
      } else if (anim.mapId === 'treasure_vault') {
        const sweepPos = -size * 0.3 + t * size * 1.6;
        const bandW = size * 0.28;
        const gGold = ctx.createLinearGradient(sweepPos, 0, sweepPos + bandW, size);
        gGold.addColorStop(0, 'rgba(253, 224, 71, 0)');
        gGold.addColorStop(0.5, `rgba(251, 191, 36, ${(0.28 * env).toFixed(3)})`);
        gGold.addColorStop(1, 'rgba(253, 224, 71, 0)');
        ctx.fillStyle = gGold;
        ctx.fillRect(0, 0, size, size);

        const bonus = anim.bonusItems || [];
        for (let k = 0; k < bonus.length; k++) {
          const bp = gridToPixel(bonus[k].r, bonus[k].c);
          ctx.beginPath();
          ctx.arc(bp.x, bp.y, cell * (0.35 + 0.8 * t), 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(245, 158, 11, ${(0.72 * (1 - t)).toFixed(3)})`;
          ctx.lineWidth = Math.max(2, cell * 0.08);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    return true;
  }

  function drawMapBoardOverlays(ctx, now, pad, cell, n) {
    if (!game || !game.isBalanceActive || !game.isBalanceActive() || !game.mapState) return false;
    const ms = game.mapState;
    const smokeZonesList = Array.isArray(game.smokeZones)
      ? game.smokeZones
      : (Array.isArray(ms.smokeZones) ? ms.smokeZones : []);
    const thunderCloudsList = Array.isArray(game.thunderClouds)
      ? game.thunderClouds
      : (Array.isArray(ms.thunderClouds) ? ms.thunderClouds : []);
    const hasCustomOverlays = Boolean(
      (Array.isArray(ms.sootMarks) && ms.sootMarks.length > 0) ||
      (Array.isArray(ms.lavaTiles) && ms.lavaTiles.length > 0) ||
      smokeZonesList.some((z) => z && z.turnsLeft > 0) ||
      thunderCloudsList.length > 0
    );
    if ((!game.isMapActive || !game.isMapActive()) && !hasCustomOverlays) return false;
    let needsPulse = false;
    const pulse = 0.5 + 0.5 * Math.sin(now * 0.008);

    // 1. Lightning soot marks (1 turn subtle charred circles)
    if (Array.isArray(ms.sootMarks) && ms.sootMarks.length > 0) {
      for (let i = 0; i < ms.sootMarks.length; i++) {
        const sm = ms.sootMarks[i];
        if (!game.isInSafeZone(sm.r, sm.c)) continue;
        const pt = gridToPixel(sm.r, sm.c);
        ctx.save();
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, cell * 0.42, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(71, 85, 105, 0.18)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(100, 116, 139, 0.36)';
        ctx.lineWidth = 1;
        ctx.setLineDash([Math.max(2, cell * 0.1), Math.max(2, cell * 0.08)]);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
    }

    // 2. Active Lava Tiles (muted coral/terracotta tiles, turnsLeft countdown)
    if (Array.isArray(ms.lavaTiles) && ms.lavaTiles.length > 0) {
      const boxSize = cell * 0.82;
      const halfBox = boxSize / 2;
      const iconFont = Math.max(8, Math.round(cell * 0.30));
      for (let i = 0; i < ms.lavaTiles.length; i++) {
        const lt = ms.lavaTiles[i];
        if (!game.isInSafeZone(lt.r, lt.c)) continue;
        const pt = gridToPixel(lt.r, lt.c);
        ctx.save();
        ctx.fillStyle = 'rgba(234, 88, 12, 0.24)';
        ctx.strokeStyle = 'rgba(194, 65, 12, 0.72)';
        ctx.lineWidth = Math.max(1.4, cell * 0.055);
        ctx.fillRect(pt.x - halfBox, pt.y - halfBox, boxSize, boxSize);
        ctx.strokeRect(pt.x - halfBox, pt.y - halfBox, boxSize, boxSize);

        ctx.beginPath();
        ctx.moveTo(pt.x - halfBox * 0.65, pt.y - halfBox * 0.4);
        ctx.lineTo(pt.x - cell * 0.04, pt.y + cell * 0.04);
        ctx.lineTo(pt.x + halfBox * 0.62, pt.y - halfBox * 0.25);
        ctx.strokeStyle = 'rgba(154, 52, 18, 0.48)';
        ctx.lineWidth = Math.max(1.1, cell * 0.04);
        ctx.stroke();

        ctx.font = `800 ${iconFont}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#9A3412';
        ctx.fillText(`🌋${lt.turnsLeft}`, pt.x, pt.y + 0.5);
        ctx.restore();
      }
    }

    // 3. Active Fog Forest Full-Zone (dense concealing mist veil + dashed emerald rim)
    if (ms.fogZone && ms.fogZone.turnsLeft > 0) {
      const fz = ms.fogZone;
      const tl = gridToPixel(fz.minRow, fz.minCol);
      const br = gridToPixel(fz.maxRow, fz.maxCol);
      const left = tl.x - cell * 0.48;
      const top = tl.y - cell * 0.48;
      const w = br.x - tl.x + cell * 0.96;
      const h = br.y - tl.y + cell * 0.96;

      ctx.save();
      ctx.fillStyle = 'rgba(186, 230, 213, 0.32)';
      ctx.fillRect(left, top, w, h);

      // Clipped drifting mist cloud puffs to convey blind concealment without obscuring grid coords
      ctx.save();
      ctx.beginPath();
      ctx.rect(left, top, w, h);
      ctx.clip();
      needsPulse = true;
      const drift = Math.sin(now * 0.0014) * cell * 0.22;
      const puffs = [
        [0.18, 0.22, 0.30], [0.52, 0.18, 0.34], [0.84, 0.24, 0.29],
        [0.24, 0.54, 0.35], [0.60, 0.50, 0.36], [0.82, 0.62, 0.30],
        [0.18, 0.84, 0.31], [0.50, 0.80, 0.34], [0.84, 0.85, 0.28]
      ];
      for (let pi = 0; pi < puffs.length; pi++) {
        const [fx, fy, fr] = puffs[pi];
        const px = left + w * fx + (pi % 2 === 0 ? drift : -drift * 0.7);
        const py = top + h * fy;
        const rad = Math.min(w, h) * fr;
        const cg = ctx.createRadialGradient(px, py, rad * 0.12, px, py, rad);
        cg.addColorStop(0, 'rgba(240, 253, 244, 0.52)');
        cg.addColorStop(0.65, 'rgba(209, 250, 229, 0.26)');
        cg.addColorStop(1, 'rgba(209, 250, 229, 0)');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(px, py, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      ctx.setLineDash([Math.max(5, cell * 0.2), Math.max(4, cell * 0.14)]);
      ctx.strokeStyle = 'rgba(5, 150, 105, 0.84)';
      ctx.lineWidth = Math.max(2.0, cell * 0.072);
      ctx.strokeRect(left, top, w, h);
      ctx.setLineDash([]);

      const badgeText = `🌫️ 비공개 안개 · ${fz.turnsLeft}턴`;
      const bFont = Math.max(9, Math.round(cell * 0.28));
      ctx.font = `800 ${bFont}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
      const bw = ctx.measureText(badgeText).width + 12;
      const bh = Math.max(16, bFont + 6);
      ctx.fillStyle = 'rgba(236, 253, 245, 0.94)';
      ctx.fillRect(left + 4, top + 4, bw, bh);
      ctx.strokeStyle = 'rgba(5, 150, 105, 0.78)';
      ctx.lineWidth = 1;
      ctx.strokeRect(left + 4, top + 4, bw, bh);
      ctx.fillStyle = '#065F46';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(badgeText, left + 10, top + 4 + bh * 0.52);
      ctx.restore();
    }

    // 3b. Smoke Bomb Zones (3x3 / 4x4 blindfolding zones)
    if (smokeZonesList.length > 0) {
      for (let i = 0; i < smokeZonesList.length; i++) {
        const sz = smokeZonesList[i];
        if (!sz || sz.turnsLeft <= 0) continue;
        const tl = gridToPixel(sz.minRow, sz.minCol);
        const br = gridToPixel(sz.maxRow, sz.maxCol);
        const left = tl.x - cell * 0.46;
        const top = tl.y - cell * 0.46;
        const w = br.x - tl.x + cell * 0.92;
        const h = br.y - tl.y + cell * 0.92;

        ctx.save();
        ctx.fillStyle = sz.overclocked ? 'rgba(100, 116, 139, 0.30)' : 'rgba(148, 163, 184, 0.28)';
        ctx.fillRect(left, top, w, h);
        ctx.setLineDash([Math.max(4, cell * 0.16), Math.max(3, cell * 0.10)]);
        ctx.strokeStyle = sz.overclocked ? 'rgba(212, 160, 23, 0.85)' : 'rgba(71, 85, 105, 0.72)';
        ctx.lineWidth = Math.max(1.5, cell * 0.055);
        ctx.strokeRect(left, top, w, h);
        ctx.setLineDash([]);

        const tagText = `🌫️ 연막 ${sz.turnsLeft}T`;
        const bFont = Math.max(8, Math.round(cell * 0.24));
        ctx.font = `800 ${bFont}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
        const bw = ctx.measureText(tagText).width + 10;
        const bh = bFont + 7;
        ctx.fillStyle = 'rgba(241, 245, 249, 0.92)';
        ctx.fillRect(left + 3, top + 3, bw, bh);
        ctx.strokeStyle = sz.overclocked ? '#D4A017' : 'rgba(71, 85, 105, 0.65)';
        ctx.lineWidth = 1;
        ctx.strokeRect(left + 3, top + 3, bw, bh);
        ctx.fillStyle = '#334155';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(tagText, left + 8, top + 3 + bh * 0.52);
        ctx.restore();
      }
    }

    // 4. Map Effect Forecasts (3 turns ahead; lightning_plain renders above stones in drawMapAerialOverlays)
    const fc = ms.forecast;
    if (fc && fc.type !== 'lightning_plain') {
      needsPulse = true;
      ctx.save();
      if (fc.type === 'gale_canyon' && Array.isArray(fc.cells) && fc.cells.length > 0) {
        const first = fc.cells[0];
        const last = fc.cells[fc.cells.length - 1];
        const p1 = gridToPixel(first.r, first.c);
        const p2 = gridToPixel(last.r, last.c);
        const left = Math.min(p1.x, p2.x) - cell * 0.46;
        const top = Math.min(p1.y, p2.y) - cell * 0.46;
        const w = Math.abs(p2.x - p1.x) + cell * 0.92;
        const h = Math.abs(p2.y - p1.y) + cell * 0.92;
        ctx.fillStyle = `rgba(217, 119, 6, ${(0.09 + 0.07 * pulse).toFixed(3)})`;
        ctx.fillRect(left, top, w, h);
        ctx.setLineDash([Math.max(4, cell * 0.18), Math.max(3, cell * 0.12)]);
        ctx.strokeStyle = `rgba(180, 83, 9, ${(0.58 + 0.32 * pulse).toFixed(3)})`;
        ctx.lineWidth = Math.max(1.6, cell * 0.06);
        ctx.strokeRect(left, top, w, h);
        ctx.setLineDash([]);

        const arrowChar = { up: '↑', down: '↓', left: '←', right: '→' }[fc.dir] || '→';
        const aFont = Math.max(10, Math.round(cell * 0.36));
        ctx.font = `800 ${aFont}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(146, 64, 14, 0.82)';
        for (let i = 0; i < fc.cells.length; i += 2) {
          const ap = gridToPixel(fc.cells[i].r, fc.cells[i].c);
          ctx.fillText(arrowChar, ap.x, ap.y);
        }
      } else if (fc.type === 'fog_forest' && fc.area) {
        const tl = gridToPixel(fc.area.minRow, fc.area.minCol);
        const br = gridToPixel(fc.area.maxRow, fc.area.maxCol);
        const left = tl.x - cell * 0.48;
        const top = tl.y - cell * 0.48;
        const w = br.x - tl.x + cell * 0.96;
        const h = br.y - tl.y + cell * 0.96;
        ctx.fillStyle = 'rgba(52, 211, 153, 0.08)';
        ctx.fillRect(left, top, w, h);
        ctx.setLineDash([Math.max(5, cell * 0.18), Math.max(4, cell * 0.14)]);
        ctx.strokeStyle = `rgba(5, 150, 105, ${(0.52 + 0.34 * pulse).toFixed(3)})`;
        ctx.lineWidth = Math.max(1.8, cell * 0.065);
        ctx.strokeRect(left, top, w, h);
        ctx.setLineDash([]);
      } else if (fc.type === 'lava_zone' && Array.isArray(fc.cells)) {
        const areas = Array.isArray(fc.areas) && fc.areas.length > 0 ? fc.areas : (fc.area ? [fc.area] : []);
        for (let aIdx = 0; aIdx < areas.length; aIdx++) {
          const ar = areas[aIdx];
          if (!ar) continue;
          const tl = gridToPixel(ar.minRow, ar.minCol);
          const br = gridToPixel(ar.maxRow, ar.maxCol);
          const left = tl.x - cell * 0.48;
          const top = tl.y - cell * 0.48;
          const w = br.x - tl.x + cell * 0.96;
          const h = br.y - tl.y + cell * 0.96;
          ctx.fillStyle = `rgba(239, 68, 68, ${(0.08 + 0.06 * pulse).toFixed(3)})`;
          ctx.fillRect(left, top, w, h);
          ctx.setLineDash([Math.max(4, cell * 0.16), Math.max(3, cell * 0.11)]);
          ctx.strokeStyle = `rgba(220, 38, 38, ${(0.55 + 0.35 * pulse).toFixed(3)})`;
          ctx.lineWidth = Math.max(1.8, cell * 0.065);
          ctx.strokeRect(left, top, w, h);
          ctx.setLineDash([]);
        }
        const vFont = Math.max(9, Math.round(cell * 0.32));
        for (let i = 0; i < fc.cells.length; i++) {
          const pt = gridToPixel(fc.cells[i].r, fc.cells[i].c);
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, cell * 0.42, 0, Math.PI * 2);
          ctx.setLineDash([Math.max(3, cell * 0.12), Math.max(2, cell * 0.08)]);
          ctx.strokeStyle = `rgba(220, 38, 38, ${(0.55 + 0.35 * pulse).toFixed(3)})`;
          ctx.lineWidth = Math.max(1.8, cell * 0.07);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.font = `800 ${vFont}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = 'rgba(185, 28, 28, 0.82)';
          ctx.fillText('🌋', pt.x, pt.y + 0.5);
        }
      } else if (fc.type === 'treasure_vault') {
        const sz = game.safeZone;
        const tl = gridToPixel(sz.minRow, sz.minCol);
        const br = gridToPixel(sz.maxRow, sz.maxCol);
        ctx.setLineDash([Math.max(6, cell * 0.22), Math.max(5, cell * 0.16)]);
        ctx.strokeStyle = `rgba(217, 119, 6, ${(0.32 + 0.28 * pulse).toFixed(3)})`;
        ctx.lineWidth = Math.max(1.5, cell * 0.05);
        ctx.strokeRect(tl.x - cell * 0.44, tl.y - cell * 0.44, br.x - tl.x + cell * 0.88, br.y - tl.y + cell * 0.88);
        ctx.setLineDash([]);
      }
      ctx.restore();
    }

    return needsPulse;
  }

  function drawMapAerialOverlays(ctx, now, pad, cell, n) {
    if (!game || !game.isBalanceActive || !game.isBalanceActive() || !game.mapState) return false;
    const ms = game.mapState;
    const thunderCloudsList = Array.isArray(game.thunderClouds)
      ? game.thunderClouds
      : (Array.isArray(ms.thunderClouds) ? ms.thunderClouds : []);
    const fc = ms.forecast;
    const hasLightningForecast = Boolean(fc && fc.type === 'lightning_plain' && Array.isArray(fc.cells) && fc.cells.length > 0);
    if (thunderCloudsList.length === 0 && !hasLightningForecast) return false;

    const pulse = 0.5 + 0.5 * Math.sin(now * 0.008);

    // 1. Lightning Plain Forecast (above stones so occupied cells remain unmistakably visible)
    if (hasLightningForecast) {
      const fFontEmpty = Math.max(9, Math.round(cell * 0.34));
      const fFontStone = Math.max(9, Math.round(cell * 0.32));
      for (let i = 0; i < fc.cells.length; i++) {
        const fcCell = fc.cells[i];
        if (!fcCell || !game.isInSafeZone(fcCell.r, fcCell.c)) continue;
        const pt = gridToPixel(fcCell.r, fcCell.c);
        const hasStone = game.board[fcCell.r][fcCell.c] !== EMPTY && !isFogCellHiddenForViewer(fcCell.r, fcCell.c);

        ctx.save();
        if (hasStone) {
          // High-contrast outer warning halo around existing stone
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, cell * 0.47, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(254, 240, 138, ${(0.70 + 0.28 * pulse).toFixed(3)})`;
          ctx.lineWidth = Math.max(2.4, cell * 0.095);
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(pt.x, pt.y, cell * 0.47, 0, Math.PI * 2);
          ctx.setLineDash([Math.max(3, cell * 0.13), Math.max(2.5, cell * 0.10)]);
          ctx.strokeStyle = `rgba(37, 99, 235, ${(0.78 + 0.22 * pulse).toFixed(3)})`;
          ctx.lineWidth = Math.max(1.8, cell * 0.07);
          ctx.stroke();
          ctx.setLineDash([]);

          // Center translucent badge so lightning target pops against black, white, blue, joker, and mutant stones
          const badgeR = cell * 0.25;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, badgeR, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(15, 23, 42, ${(0.78 + 0.12 * pulse).toFixed(3)})`;
          ctx.fill();
          ctx.strokeStyle = '#FDE047';
          ctx.lineWidth = Math.max(1.4, cell * 0.05);
          ctx.stroke();

          ctx.font = `800 ${fFontStone}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#FDE047';
          ctx.fillText('⚡', pt.x, pt.y + 0.5);
        } else {
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, cell * 0.42, 0, Math.PI * 2);
          ctx.setLineDash([Math.max(3, cell * 0.13), Math.max(2, cell * 0.09)]);
          ctx.strokeStyle = `rgba(37, 99, 235, ${(0.55 + 0.35 * pulse).toFixed(3)})`;
          ctx.lineWidth = Math.max(1.8, cell * 0.07);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.font = `800 ${fFontEmpty}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = 'rgba(29, 78, 216, 0.85)';
          ctx.fillText('⚡', pt.x, pt.y + 0.5);
        }
        ctx.restore();
      }
    }

    // 2. Pending Thunderclouds (call_thundercloud hovering above stones)
    if (thunderCloudsList.length > 0) {
      for (let i = 0; i < thunderCloudsList.length; i++) {
        const tc = thunderCloudsList[i];
        if (!tc || !game.isInSafeZone(tc.r, tc.c)) continue;
        const pt = gridToPixel(tc.r, tc.c);
        const ownerMeta = PLAYER_META[tc.owner];
        ctx.save();
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, cell * 0.44, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(15, 23, 42, ${(0.36 + 0.12 * pulse).toFixed(3)})`;
        ctx.fill();
        ctx.setLineDash([Math.max(3, cell * 0.12), Math.max(2, cell * 0.08)]);
        ctx.strokeStyle = 'rgba(248, 250, 252, 0.86)';
        ctx.lineWidth = Math.max(1.6, cell * 0.06);
        ctx.stroke();
        ctx.setLineDash([]);

        const cFont = Math.max(11, Math.round(cell * 0.42));
        ctx.font = `700 ${cFont}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#F8FAFC';
        ctx.fillText('🌩️', pt.x, pt.y - cell * 0.13);

        const oFont = Math.max(8, Math.round(cell * 0.22));
        ctx.font = `800 ${oFont}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
        ctx.fillStyle = '#FEF08A';
        ctx.fillText(`${ownerMeta ? ownerMeta.short : ''}⚡`, pt.x, pt.y + cell * 0.23);
        ctx.restore();
      }
    }

    return true;
  }

  function drawMoveTrailVector(ctx, x1, y1, x2, y2, strokeColor, alpha, cell, curveSign = 0) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy);
    if (dist < 2) return;

    const nx = -dy / dist;
    const ny = dx / dist;
    const bend = curveSign !== 0 ? Math.min(cell * 1.4, Math.max(cell * 0.45, dist * 0.22)) * curveSign : 0;
    const cpx = (x1 + x2) * 0.5 + nx * bend;
    const cpy = (y1 + y2) * 0.5 + ny * bend;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    if (bend !== 0) {
      ctx.quadraticCurveTo(cpx, cpy, x2, y2);
    } else {
      ctx.lineTo(x2, y2);
    }
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = Math.max(2.2, cell * 0.085);
    ctx.stroke();

    // Arrowhead at destination tangent
    const tx = bend !== 0 ? (x2 - cpx) : dx;
    const ty = bend !== 0 ? (y2 - cpy) : dy;
    const tLen = Math.max(1, Math.hypot(tx, ty));
    const ux = tx / tLen;
    const uy = ty / tLen;
    const px = -uy;
    const py = ux;
    const aLen = Math.max(6, cell * 0.24);
    const aWing = Math.max(3.5, cell * 0.14);
    const tipX = x2 - ux * (cell * 0.22);
    const tipY = y2 - uy * (cell * 0.22);
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(tipX - ux * aLen + px * aWing, tipY - uy * aLen + py * aWing);
    ctx.lineTo(tipX - ux * aLen - px * aWing, tipY - uy * aLen - py * aWing);
    ctx.closePath();
    ctx.fillStyle = strokeColor;
    ctx.fill();
    ctx.restore();
  }

  function drawColorMorphGradientStone(ctx, x, y, radius, fromPlayer, toPlayer, prog, cell) {
    const fromSw = STONE_SWATCH[fromPlayer] || STONE_SWATCH[BLACK];
    const toSw = STONE_SWATCH[toPlayer] || STONE_SWATCH[WHITE];
    const t = Math.max(0, Math.min(1, prog));
    const sweep = 1 - Math.pow(1 - t, 2);
    const popScale = 1 + Math.sin(t * Math.PI) * 0.14;
    const sr = radius * popScale;

    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, sr, 0, Math.PI * 2);
    ctx.clip();

    // Linear gradient sweeping diagonally from new color (to) over old color (from)
    const grad = ctx.createLinearGradient(x - sr, y - sr, x + sr, y + sr);
    const bandMid = Math.max(0.05, Math.min(0.95, sweep));
    const bandLo = Math.max(0, bandMid - 0.22);
    const bandHi = Math.min(1, bandMid + 0.22);
    grad.addColorStop(0, toSw.hi);
    if (bandLo > 0.01) grad.addColorStop(bandLo, toSw.base);
    grad.addColorStop(bandMid, '#FDE68A'); // Iridescent transition seam
    if (bandHi < 0.99) grad.addColorStop(bandHi, fromSw.base);
    grad.addColorStop(1, fromSw.edge);
    ctx.fillStyle = grad;
    ctx.fillRect(x - sr - 1, y - sr - 1, sr * 2 + 2, sr * 2 + 2);

    // Subtle specular 3D highlight on top-left so stone volume stays clear
    const gloss = ctx.createRadialGradient(x - sr * 0.3, y - sr * 0.3, sr * 0.05, x, y, sr);
    gloss.addColorStop(0, 'rgba(255, 255, 255, 0.35)');
    gloss.addColorStop(0.55, 'rgba(255, 255, 255, 0)');
    gloss.addColorStop(1, 'rgba(15, 23, 42, 0.18)');
    ctx.fillStyle = gloss;
    ctx.fillRect(x - sr - 1, y - sr - 1, sr * 2 + 2, sr * 2 + 2);
    ctx.restore();

    // Crisp stone contour
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, sr, 0, Math.PI * 2);
    ctx.strokeStyle = toSw.ring;
    ctx.lineWidth = Math.max(1.5, cell * 0.065);
    ctx.stroke();
    ctx.restore();
  }

  function drawGearBrackets(ctx, left, top, size, arm, strokeStyle, lineWidth) {
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    // Top-left
    ctx.moveTo(left, top + arm); ctx.lineTo(left, top); ctx.lineTo(left + arm, top);
    // Top-right
    ctx.moveTo(left + size - arm, top); ctx.lineTo(left + size, top); ctx.lineTo(left + size, top + arm);
    // Bottom-right
    ctx.moveTo(left + size, top + size - arm); ctx.lineTo(left + size, top + size); ctx.lineTo(left + size - arm, top + size);
    // Bottom-left
    ctx.moveTo(left + arm, top + size); ctx.lineTo(left, top + size); ctx.lineTo(left, top + size - arm);
    ctx.stroke();
  }

  function drawOverclockSparkStar(ctx, x, y, radius, alpha = 1) {
    if (radius <= 0.5 || alpha <= 0.01) return;
    const inner = radius * 0.34;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.beginPath();
    ctx.moveTo(x, y - radius);
    ctx.lineTo(x + inner, y - inner);
    ctx.lineTo(x + radius, y);
    ctx.lineTo(x + inner, y + inner);
    ctx.lineTo(x, y + radius);
    ctx.lineTo(x - inner, y + inner);
    ctx.lineTo(x - radius, y);
    ctx.lineTo(x - inner, y - inner);
    ctx.closePath();
    ctx.fillStyle = '#FFFBEB';
    ctx.fill();
    ctx.strokeStyle = '#D4A017';
    ctx.lineWidth = Math.max(1, radius * 0.22);
    ctx.stroke();
    ctx.restore();
  }

  function drawCoralGoldTargetBrackets(ctx, cx, cy, halfBox, cell, alpha = 1) {
    const a = Math.max(0, Math.min(1, alpha));
    const outerHalf = halfBox * 1.12;
    const innerHalf = halfBox * 0.96;
    const outerArm = Math.max(3.5, cell * 0.16);
    const innerArm = Math.max(2.8, cell * 0.13);
    ctx.save();
    drawGearBrackets(
      ctx,
      cx - outerHalf,
      cy - outerHalf,
      outerHalf * 2,
      outerArm,
      `rgba(212, 160, 23, ${(0.95 * a).toFixed(3)})`,
      Math.max(1.7, cell * 0.065)
    );
    drawGearBrackets(
      ctx,
      cx - innerHalf,
      cy - innerHalf,
      innerHalf * 2,
      innerArm,
      `rgba(225, 29, 72, ${(0.94 * a).toFixed(3)})`,
      Math.max(1.4, cell * 0.052)
    );
    ctx.restore();
  }

  function drawGoldAimBrackets(ctx, cx, cy, halfBox, cell, pulse = 1, showPlusOne = false) {
    const outerHalf = halfBox * (1.06 + 0.06 * pulse);
    const innerHalf = halfBox * 0.90;
    const outerArm = Math.max(4, cell * 0.18);
    const innerArm = Math.max(3, cell * 0.13);
    ctx.save();
    drawGearBrackets(
      ctx,
      cx - outerHalf,
      cy - outerHalf,
      outerHalf * 2,
      outerArm,
      `rgba(212, 160, 23, ${(0.88 + 0.12 * pulse).toFixed(3)})`,
      Math.max(2.1, cell * 0.08)
    );
    drawGearBrackets(
      ctx,
      cx - innerHalf,
      cy - innerHalf,
      innerHalf * 2,
      innerArm,
      `rgba(253, 224, 71, ${(0.82 + 0.16 * pulse).toFixed(3)})`,
      Math.max(1.3, cell * 0.048)
    );
    if (showPlusOne) {
      const pW = Math.max(22, cell * 0.72);
      const pH = Math.max(11, cell * 0.34);
      const px = cx - pW * 0.5;
      const py = cy - outerHalf - pH * 0.72;
      ctx.fillStyle = '#FFFBEB';
      ctx.strokeStyle = '#D4A017';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(px, py, pW, pH, pH * 0.5);
      ctx.fill();
      ctx.stroke();
      ctx.font = `800 ${Math.max(7, Math.round(cell * 0.22))}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#B45309';
      ctx.fillText('⚡+1', cx, py + pH * 0.5 + 0.4);
    }
    ctx.restore();
  }

  function drawBatonRing(ctx, cx, cy, radius, cell, now, showBadge = true) {
    const rot = now * 0.0032;
    const pulse = 0.5 + 0.5 * Math.sin(now * 0.01);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius * (1.14 + 0.05 * pulse), 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(212, 160, 23, ${(0.84 + 0.14 * pulse).toFixed(3)})`;
    ctx.lineWidth = Math.max(2.1, cell * 0.08);
    ctx.stroke();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.98, 0, Math.PI * 2);
    ctx.setLineDash([Math.max(3, cell * 0.12), Math.max(2.5, cell * 0.09)]);
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.96)';
    ctx.lineWidth = Math.max(1.4, cell * 0.052);
    ctx.stroke();
    ctx.setLineDash([]);
    const orbR = Math.max(2.3, cell * 0.085);
    ctx.beginPath();
    ctx.arc(radius * 1.14, 0, orbR, 0, Math.PI * 2);
    ctx.arc(-radius * 1.14, 0, orbR, 0, Math.PI * 2);
    ctx.fillStyle = '#FEF08A';
    ctx.strokeStyle = '#B45309';
    ctx.lineWidth = 1;
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    if (showBadge) {
      const pW = Math.max(22, cell * 0.72);
      const pH = Math.max(11, cell * 0.34);
      const px = cx - pW * 0.5;
      const py = cy - radius * 1.18 - pH * 0.72;
      ctx.fillStyle = '#FFFBEB';
      ctx.strokeStyle = '#D4A017';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(px, py, pW, pH, pH * 0.5);
      ctx.fill();
      ctx.stroke();
      ctx.font = `800 ${Math.max(7, Math.round(cell * 0.22))}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#B45309';
      ctx.fillText('⚡+1', cx, py + pH * 0.5 + 0.4);
    }
    ctx.restore();
  }

  function drawCenterGearEmblem(ctx, cx, cy, cell) {
    const r = Math.max(6.5, cell * 0.27);
    const arrowLen = Math.max(3.6, cell * 0.125);
    const arrowWing = Math.max(2.3, cell * 0.085);

    ctx.save();
    ctx.strokeStyle = 'rgba(201, 106, 27, 0.75)';
    ctx.fillStyle = 'rgba(201, 106, 27, 0.88)';
    ctx.lineWidth = Math.max(1.5, cell * 0.055);
    ctx.lineCap = 'round';

    const pairs = [
      [-Math.PI * 0.86, -Math.PI * 0.24],
      [Math.PI * 0.14, Math.PI * 0.76]
    ];

    for (let i = 0; i < pairs.length; i++) {
      const startAngle = pairs[i][0];
      const endAngle = pairs[i][1];
      ctx.beginPath();
      ctx.arc(cx, cy, r, startAngle, endAngle);
      ctx.stroke();

      const tx = cx + r * Math.cos(endAngle);
      const ty = cy + r * Math.sin(endAngle);
      const ux = -Math.sin(endAngle);
      const uy = Math.cos(endAngle);
      const nx = Math.cos(endAngle);
      const ny = Math.sin(endAngle);

      ctx.beginPath();
      ctx.moveTo(tx + ux * arrowLen * 0.62, ty + uy * arrowLen * 0.62);
      ctx.lineTo(tx - ux * arrowLen * 0.38 + nx * arrowWing, ty - uy * arrowLen * 0.38 + ny * arrowWing);
      ctx.lineTo(tx - ux * arrowLen * 0.38 - nx * arrowWing, ty - uy * arrowLen * 0.38 - ny * arrowWing);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function computeFourWinThreatsForViewer(n, viewerColor) {
    const emptyRes = { cells: [], lines: [], playersWithThreat: new Set() };
    if (!game || !game.isBalanceActive || !game.isBalanceActive() || game.gameOver || !game.fourInARowWin) {
      return emptyRes;
    }
    const players = game.getPlayers ? game.getPlayers() : [];
    const awakenedPlayers = players.filter(
      (p) => Boolean(game.fourInARowWin[p]) && !(game.isRenjuBlackTurn && game.isRenjuBlackTurn(p))
    );
    if (awakenedPlayers.length === 0) return emptyRes;

    // Exclude ONLY viewer's own fake stones so opponent fake stones never leak via warning omission
    const ownFakeKeySet = new Set();
    if (viewerColor && Array.isArray(game.fakeStones)) {
      for (let i = 0; i < game.fakeStones.length; i++) {
        const fs = game.fakeStones[i];
        if (fs && fs.owner === viewerColor) {
          ownFakeKeySet.add(fs.r * n + fs.c);
        }
      }
    }

    const onlineNow = isOnlineMode();
    const getVisibleCellValue = (r, c) => {
      if (!onlineNow && (isFogCellHiddenForViewer(r, c) || (game.isFogGhostAt && game.isFogGhostAt(r, c)))) {
        return FOG_STONE;
      }
      return game.board[r][c];
    };

    const visibleMatchesPlayer = (r, c, p) => {
      if (!game.isInSafeZone(r, c)) return false;
      const v = getVisibleCellValue(r, c);
      if (v !== p && v !== JOKER) return false;
      if (v === p && ownFakeKeySet.has(r * n + c)) return false;
      return true;
    };

    const sz = game.safeZone || { minRow: 0, maxRow: n - 1, minCol: 0, maxCol: n - 1 };
    const cellMap = new Map();
    const lines = [];
    const lineSeen = new Set();
    const playersWithThreat = new Set();
    const threatDirs = [[0, 1], [1, 0], [1, 1], [1, -1]];

    for (let r = sz.minRow; r <= sz.maxRow; r++) {
      for (let c = sz.minCol; c <= sz.maxCol; c++) {
        if (getVisibleCellValue(r, c) !== EMPTY) continue;
        // Skip only publicly visible blocked tiles; never filter secret mines/mimics
        if (
          (game.isBarrier && game.isBarrier(r, c)) ||
          (game.isBurned && game.isBurned(r, c)) ||
          (game.isLavaTile && game.isLavaTile(r, c))
        ) {
          continue;
        }
        for (let pi = 0; pi < awakenedPlayers.length; pi++) {
          const p = awakenedPlayers[pi];
          if (game.isBlockedByOwnerZone && game.isBlockedByOwnerZone(r, c, p)) continue;

          for (let d = 0; d < threatDirs.length; d++) {
            const dr = threatDirs[d][0];
            const dc = threatDirs[d][1];
            const negCells = [];
            let rr = r - dr;
            let cc = c - dc;
            while (visibleMatchesPlayer(rr, cc, p)) {
              negCells.push({ r: rr, c: cc });
              rr -= dr;
              cc -= dc;
            }
            const posCells = [];
            rr = r + dr;
            cc = c + dc;
            while (visibleMatchesPlayer(rr, cc, p)) {
              posCells.push({ r: rr, c: cc });
              rr += dr;
              cc += dc;
            }
            if (negCells.length + posCells.length >= 3) {
              const key = r * n + c;
              let entry = cellMap.get(key);
              if (!entry) {
                entry = { r, c, players: [] };
                cellMap.set(key, entry);
              }
              if (!entry.players.includes(p)) {
                entry.players.push(p);
              }
              playersWithThreat.add(p);

              const from = negCells.length > 0 ? negCells[negCells.length - 1] : { r, c };
              const to = posCells.length > 0 ? posCells[posCells.length - 1] : { r, c };
              const lKey = `${p}:${d}:${from.r},${from.c}:${to.r},${to.c}`;
              if (!lineSeen.has(lKey)) {
                lineSeen.add(lKey);
                lines.push({ player: p, from, to });
              }
            }
          }
        }
      }
    }

    return {
      cells: Array.from(cellMap.values()),
      lines,
      playersWithThreat
    };
  }

  function syncBoardMetaCache(n) {
    const viewerColor = getViewerColor();
    const metaKey = `${state.boardVersion}|${viewerColor || 0}|${game.gameOver ? 1 : 0}`;
    if (state.cachedMetaKey === metaKey) return;
    state.cachedMetaKey = metaKey;
    state.cachedVersion = state.boardVersion;

    const expMap = new Map();
    if (game.isBalanceActive() && !game.gameOver) {
      const expiringList = game.getExpiringStones();
      for (let i = 0; i < expiringList.length; i++) {
        const es = expiringList[i];
        expMap.set(es.r * n + es.c, es);
      }
    }
    state.cachedExpiringMap = expMap;

    const fList = [];
    const fSet = new Set();
    if (!game.gameOver && game.isRenjuBlackTurn(game.currentPlayer)) {
      const list = game.getForbiddenMoves();
      for (let i = 0; i < list.length; i++) {
        fList.push(list[i]);
        fSet.add(list[i].r * n + list[i].c);
      }
    }
    state.cachedForbiddenList = fList;
    state.cachedForbiddenSet = fSet;
    state.cachedFourWinThreats = computeFourWinThreatsForViewer(n, viewerColor);
  }

  // =========================================================================
  // Shared VFX Layer Renderers (Used by 15x15 Board & 5x5 Item Codex Preview)
  // =========================================================================
  function renderColorAreaLayer(rc, list) {
    if (!Array.isArray(list) || list.length === 0) return { list: [], keepAnimating: false };
    const { ctx, now, cell, gridToPixel } = rc;
    const alive = [];
    let keepAnimating = false;
    for (let i = 0; i < list.length; i++) {
      const ca = list[i];
      const elapsed = now - ca.startTime;
      if (elapsed >= ca.duration) continue;
      alive.push(ca);
      keepAnimating = true;
      if (elapsed < 0) continue;
      const prog = elapsed / ca.duration;
      const fade = Math.sin(Math.min(1, prog) * Math.PI);
      const isOcArea = Boolean(ca.overclocked || ca.areaSize === 4);
      const cells = ca.cells || [];
      if (cells.length === 0) continue;
      let minR = cells[0].r;
      let maxR = cells[0].r;
      let minC = cells[0].c;
      let maxC = cells[0].c;
      for (let j = 1; j < cells.length; j++) {
        if (cells[j].r < minR) minR = cells[j].r;
        if (cells[j].r > maxR) maxR = cells[j].r;
        if (cells[j].c < minC) minC = cells[j].c;
        if (cells[j].c > maxC) maxC = cells[j].c;
      }
      const pad = cell * 0.46;
      const tl = gridToPixel(minR, minC);
      const br = gridToPixel(maxR, maxC);
      const x0 = tl.x - pad;
      const y0 = tl.y - pad;
      const w = (br.x - tl.x) + pad * 2;
      const h = (br.y - tl.y) + pad * 2;
      const sweep = Math.min(1, elapsed / (ca.duration * 0.72));
      ctx.save();
      const grad = ctx.createLinearGradient(x0, y0, x0 + w, y0 + h);
      const band = Math.min(0.85, Math.max(0.15, sweep));
      grad.addColorStop(0, `rgba(244, 114, 182, ${(0.08 * fade).toFixed(3)})`);
      grad.addColorStop(Math.max(0.02, band - 0.14), isOcArea ? `rgba(245, 158, 11, ${(0.22 * fade).toFixed(3)})` : `rgba(167, 139, 250, ${(0.18 * fade).toFixed(3)})`);
      grad.addColorStop(band, `rgba(253, 224, 71, ${((isOcArea ? 0.44 : 0.34) * fade).toFixed(3)})`);
      grad.addColorStop(Math.min(0.98, band + 0.14), `rgba(96, 165, 250, ${(0.20 * fade).toFixed(3)})`);
      grad.addColorStop(1, `rgba(192, 132, 252, ${(0.08 * fade).toFixed(3)})`);
      ctx.fillStyle = grad;
      ctx.fillRect(x0, y0, w, h);
      if (isOcArea) {
        ctx.lineDashOffset = -(now * 0.025);
        ctx.strokeStyle = `rgba(212, 160, 23, ${(0.96 * (1 - prog * 0.75)).toFixed(3)})`;
        ctx.lineWidth = Math.max(2.3, cell * 0.09);
        ctx.setLineDash([Math.max(5, cell * 0.18), Math.max(3, cell * 0.10)]);
        ctx.strokeRect(x0, y0, w, h);
        ctx.strokeStyle = `rgba(253, 224, 71, ${(0.82 * (1 - prog * 0.75)).toFixed(3)})`;
        ctx.lineWidth = Math.max(1.3, cell * 0.048);
        ctx.strokeRect(x0 + 3, y0 + 3, w - 6, h - 6);
        ctx.setLineDash([]);
        ctx.lineDashOffset = 0;

        const tagW = Math.max(30, cell * 0.96);
        const tagH = Math.max(12, cell * 0.36);
        ctx.globalAlpha = Math.max(0, 1 - prog * 0.85);
        ctx.fillStyle = '#FFFBEB';
        ctx.strokeStyle = '#D4A017';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(x0 + 3, y0 - tagH * 0.5, tagW, tagH, tagH * 0.45);
        ctx.fill();
        ctx.stroke();
        ctx.font = `800 ${Math.max(7, Math.round(cell * 0.22))}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#B45309';
        ctx.fillText(`⚡${ca.areaSize || 4}×${ca.areaSize || 4}`, x0 + 3 + tagW * 0.5, y0 + 0.4);
      } else {
        ctx.strokeStyle = `rgba(139, 92, 246, ${(0.82 * (1 - prog)).toFixed(3)})`;
        ctx.lineWidth = Math.max(2.0, cell * 0.085);
        ctx.setLineDash([Math.max(5, cell * 0.18), Math.max(3, cell * 0.10)]);
        ctx.strokeRect(x0, y0, w, h);
        ctx.setLineDash([]);
      }
      ctx.restore();
    }
    return { list: alive, keepAnimating };
  }

  function renderColorMorphLayer(rc, list, hideSets = null) {
    if (!Array.isArray(list) || list.length === 0) return { list: [], keepAnimating: false };
    const { ctx, now, cell, stoneRadius, n, gridToPixel, board, isInActiveBounds } = rc;
    const activeGearHideSet = hideSets && hideSets.gear ? hideSets.gear : null;
    const activeSwapHideSet = hideSets && hideSets.swap ? hideSets.swap : null;
    const activeMoveHideSet = hideSets && hideSets.move ? hideSets.move : null;
    const alive = [];
    let keepAnimating = false;
    for (let i = 0; i < list.length; i++) {
      const cm = list[i];
      const elapsed = now - cm.startTime;
      if (elapsed >= cm.duration) continue;
      if (!isInActiveBounds(cm.r, cm.c) || !board[cm.r] || board[cm.r][cm.c] !== cm.to) continue;
      alive.push(cm);
      keepAnimating = true;
      if (elapsed < 0) continue;
      const key = cm.r * n + cm.c;
      if (
        (activeGearHideSet && activeGearHideSet.has(key)) ||
        (activeSwapHideSet && activeSwapHideSet.has(key)) ||
        (activeMoveHideSet && activeMoveHideSet.has(key))
      ) {
        continue;
      }
      const pt = gridToPixel(cm.r, cm.c);
      const morphDur = cm.morphDuration || 950;
      const prog = elapsed / cm.duration;
      const remain = 1 - prog;
      const fromSw = STONE_SWATCH[cm.from] || STONE_SWATCH[BLACK];
      const toSw = STONE_SWATCH[cm.to] || STONE_SWATCH[WHITE];

      if (elapsed < morphDur) {
        const mRaw = elapsed / morphDur;
        const mEase = mRaw < 0.5
          ? 4 * mRaw * mRaw * mRaw
          : 1 - Math.pow(-2 * mRaw + 2, 3) / 2;
        const popScale = 1 + 0.10 * Math.sin(mRaw * Math.PI);
        drawColorMorphGradientStone(ctx, pt.x, pt.y, stoneRadius * popScale, cm.from, cm.to, mEase, cell);
      }

      const pulse = 0.5 + 0.5 * Math.sin(now * 0.016 + i);
      ctx.save();
      ctx.globalAlpha = Math.min(1, remain * 1.35);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, stoneRadius * (1.16 + 0.14 * pulse), 0, Math.PI * 2);
      ctx.strokeStyle = toSw.ring || '#7C3AED';
      ctx.lineWidth = Math.max(2.0, cell * 0.08);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(pt.x, pt.y, stoneRadius * 1.04, 0, Math.PI * 2);
      ctx.strokeStyle = fromSw.dot || '#94A3B8';
      ctx.lineWidth = Math.max(1.2, cell * 0.045);
      ctx.setLineDash([Math.max(3, cell * 0.10), Math.max(2, cell * 0.08)]);
      ctx.stroke();
      ctx.setLineDash([]);

      const pillW = Math.max(22, cell * 0.78);
      const pillH = Math.max(11, cell * 0.34);
      const pillX = pt.x - pillW * 0.5;
      const pillY = Math.max(cell * 0.18, pt.y - stoneRadius * 1.18 - pillH * 0.5);
      const dotR = Math.max(2.6, cell * 0.095);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.strokeStyle = 'rgba(71, 85, 105, 0.65)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(pillX, pillY, pillW, pillH, pillH * 0.5);
      ctx.fill();
      ctx.stroke();

      const cy = pillY + pillH * 0.5;
      ctx.beginPath();
      ctx.arc(pt.x - pillW * 0.25, cy, dotR, 0, Math.PI * 2);
      ctx.fillStyle = fromSw.dot || fromSw.base;
      ctx.fill();
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.5)';
      ctx.lineWidth = 0.8;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(pt.x + pillW * 0.25, cy, dotR, 0, Math.PI * 2);
      ctx.fillStyle = toSw.dot || toSw.base;
      ctx.fill();
      ctx.stroke();

      ctx.font = `800 ${Math.max(8, Math.round(cell * 0.22))}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#334155';
      ctx.fillText('→', pt.x, cy + 0.3);
      ctx.restore();
    }
    return { list: alive, keepAnimating };
  }

  function renderConvertWaveLayer(rc, list) {
    if (!Array.isArray(list) || list.length === 0) return { list: [], keepAnimating: false };
    const { ctx, now, cell, stoneRadius, gridToPixel } = rc;
    const alive = [];
    let keepAnimating = false;
    for (let i = 0; i < list.length; i++) {
      const cw = list[i];
      const elapsed = now - cw.startTime;
      if (elapsed >= cw.duration) continue;
      alive.push(cw);
      keepAnimating = true;
      if (elapsed < 0) continue;
      const prog = elapsed / cw.duration;
      const remain = 1 - prog;
      const sparkle = 0.6 + 0.4 * Math.sin(now * 0.012 + i);
      const waveCycle = (elapsed % 850) / 850;
      const pt = gridToPixel(cw.r, cw.c);
      const catVfx = ITEM_VFX_REGISTRY[cw.category] || ITEM_VFX_REGISTRY.chaos;
      ctx.save();
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, stoneRadius * (1.02 + waveCycle * 0.55), 0, Math.PI * 2);
      ctx.strokeStyle = catVfx.stroke((1 - waveCycle) * remain * 0.85 * sparkle);
      ctx.lineWidth = Math.max(1.6, cell * 0.07);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(pt.x, pt.y, stoneRadius * 1.08, 0, Math.PI * 2);
      ctx.strokeStyle = catVfx.stroke(remain * 0.55 * sparkle);
      ctx.lineWidth = Math.max(1.2, cell * 0.05);
      ctx.stroke();
      ctx.restore();
    }
    return { list: alive, keepAnimating };
  }

  function renderSwapEffect(rc, anim) {
    if (!anim) return { anim: null, keepAnimating: false };
    const { ctx, now, cell, stoneRadius, gridToPixel, sprites } = rc;
    const elapsed = now - anim.startTime;
    const totalDur = anim.duration || 3500;
    const flyDur = anim.flyDuration || 650;
    if (elapsed >= totalDur) return { anim: null, keepAnimating: false };
    if (elapsed < 0) return { anim, keepAnimating: true };

    const moveVfx = ITEM_VFX_REGISTRY.move;
    const isOcSwap = Boolean(anim.overclocked);
    const { own, opp } = anim;
    const pOwn = gridToPixel(own.r, own.c);
    const pOpp = gridToPixel(opp.r, opp.c);
    const midX = (pOwn.x + pOpp.x) * 0.5;
    const midY = (pOwn.y + pOpp.y) * 0.5;
    const dx = pOpp.x - pOwn.x;
    const dy = pOpp.y - pOwn.y;
    const dist = Math.max(1, Math.hypot(dx, dy));
    const nx = -dy / dist;
    const ny = dx / dist;
    const arcOffset = Math.min(cell * 2.2, Math.max(cell * 0.85, dist * 0.24));

    const remainRatio = elapsed < flyDur ? 1 : 1 - (elapsed - flyDur) / (totalDur - flyDur);
    const pulse = 0.65 + 0.35 * (0.5 + 0.5 * Math.sin(now * 0.01));
    const cpx = midX + nx * arcOffset * 0.85;
    const cpy = midY + ny * arcOffset * 0.85;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pOwn.x, pOwn.y);
    ctx.quadraticCurveTo(cpx, cpy, pOpp.x, pOpp.y);
    ctx.strokeStyle = isOcSwap
      ? `rgba(212, 160, 23, ${(0.34 * remainRatio * pulse).toFixed(3)})`
      : moveVfx.stroke(0.28 * remainRatio * pulse);
    ctx.lineWidth = Math.max(5, cell * 0.22);
    ctx.lineCap = 'round';
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(pOwn.x, pOwn.y);
    ctx.quadraticCurveTo(cpx, cpy, pOpp.x, pOpp.y);
    ctx.strokeStyle = moveVfx.stroke(0.92 * remainRatio * pulse);
    ctx.lineWidth = Math.max(2, cell * 0.085);
    ctx.stroke();

    const drawTip = (endPt, tangentX, tangentY) => {
      const tLen = Math.max(1, Math.hypot(tangentX, tangentY));
      const ux = tangentX / tLen;
      const uy = tangentY / tLen;
      const px = -uy;
      const py = ux;
      const aLen = Math.max(7, cell * 0.28);
      const aWing = Math.max(4, cell * 0.16);
      const tipX = endPt.x - ux * (stoneRadius * 0.9);
      const tipY = endPt.y - uy * (stoneRadius * 0.9);
      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(tipX - ux * aLen + px * aWing, tipY - uy * aLen + py * aWing);
      ctx.lineTo(tipX - ux * aLen - px * aWing, tipY - uy * aLen - py * aWing);
      ctx.closePath();
      ctx.fillStyle = isOcSwap ? `rgba(212, 160, 23, ${(0.95 * remainRatio).toFixed(3)})` : moveVfx.stroke(0.95 * remainRatio);
      ctx.fill();
    };
    drawTip(pOpp, pOpp.x - cpx, pOpp.y - cpy);
    drawTip(pOwn, pOwn.x - cpx, pOwn.y - cpy);

    [pOwn, pOpp].forEach((pt, idx) => {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, stoneRadius * 1.18, 0, Math.PI * 2);
      ctx.strokeStyle = idx === 0
        ? moveVfx.stroke(0.92 * remainRatio * pulse)
        : (isOcSwap ? `rgba(212, 160, 23, ${(0.96 * remainRatio * pulse).toFixed(3)})` : `rgba(43, 108, 176, ${0.92 * remainRatio * pulse})`);
      ctx.lineWidth = Math.max(2, cell * 0.085);
      ctx.stroke();
    });

    const bx = 0.25 * pOwn.x + 0.5 * cpx + 0.25 * pOpp.x;
    const by = 0.25 * pOwn.y + 0.5 * cpy + 0.25 * pOpp.y;
    const badgeR = Math.max(9, cell * 0.34);
    ctx.beginPath();
    ctx.arc(bx, by, badgeR, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 255, 255, ${0.95 * remainRatio})`;
    ctx.fill();
    ctx.strokeStyle = isOcSwap ? `rgba(212, 160, 23, ${(0.94 * remainRatio).toFixed(3)})` : moveVfx.stroke(0.9 * remainRatio);
    ctx.lineWidth = Math.max(1.5, cell * 0.065);
    ctx.stroke();

    ctx.font = `800 ${Math.max(10, Math.round(cell * 0.36))}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = `rgba(110, 71, 201, ${remainRatio})`;
    ctx.fillText('⇄', bx, by + 0.5);
    ctx.restore();

    if (elapsed < flyDur) {
      const t = elapsed / flyDur;
      const ease = 1 - Math.pow(1 - t, 3);
      const u = 1 - ease;
      const drawArcStone = (fromPt, toPt, sign, playerVal, isProtectedCasterStone) => {
        const acpx = midX + nx * arcOffset * sign;
        const acpy = midY + ny * arcOffset * sign;
        const sx = u * u * fromPt.x + 2 * u * ease * acpx + ease * ease * toPt.x;
        const sy = u * u * fromPt.y + 2 * u * ease * acpy + ease * ease * toPt.y;
        const airScale = 1 + Math.sin(t * Math.PI) * 0.22;
        drawStone(ctx, sx, sy, stoneRadius, playerVal, 0.96, airScale, sprites);
        ctx.save();
        ctx.beginPath();
        ctx.arc(sx, sy, stoneRadius * airScale * 1.06, 0, Math.PI * 2);
        ctx.strokeStyle = (isOcSwap && isProtectedCasterStone) ? 'rgba(212, 160, 23, 0.96)' : moveVfx.stroke(0.92);
        ctx.lineWidth = Math.max(1.8, cell * 0.08);
        ctx.stroke();
        ctx.restore();
      };
      drawArcStone(pOwn, pOpp, 1, own.player, true);
      drawArcStone(pOpp, pOwn, -1, opp.player, false);
    }
    return { anim, keepAnimating: true };
  }

  function renderShockwaveEffect(rc, anim) {
    if (!anim) return { anim: null, keepAnimating: false };
    const { ctx, now, cell, gridToPixel } = rc;
    const elapsed = now - anim.startTime;
    if (elapsed >= anim.duration) return { anim: null, keepAnimating: false };
    if (elapsed < 0) return { anim, keepAnimating: true };
    const moveVfx = ITEM_VFX_REGISTRY.move;
    const prog = elapsed / anim.duration;
    const pt = gridToPixel(anim.r, anim.c);
    const shockR = anim.radius || 1;
    const isOcShock = Boolean(shockR >= 2 || anim.overclocked);

    ctx.save();
    if (isOcShock) {
      const p1 = prog;
      const p2 = Math.max(0, (prog - 0.14) / 0.86);
      const f1 = 1 - p1;
      const f2 = 1 - p2;

      ctx.beginPath();
      ctx.arc(pt.x, pt.y, cell * (0.45 + p1 * 2.55), 0, Math.PI * 2);
      ctx.strokeStyle = moveVfx.stroke(0.76 * f1);
      ctx.lineWidth = Math.max(3.2, cell * 0.18 * f1);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(pt.x, pt.y, cell * (0.45 + p1 * 2.55), 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(212, 160, 23, ${(0.95 * f1).toFixed(3)})`;
      ctx.lineWidth = Math.max(1.8, cell * 0.075 * f1);
      ctx.stroke();

      if (p2 > 0) {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, cell * (0.30 + p2 * 2.10), 0, Math.PI * 2);
        ctx.strokeStyle = moveVfx.stroke(0.88 * f2);
        ctx.lineWidth = Math.max(2.0, cell * 0.095 * f2);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(pt.x, pt.y, cell * (0.24 + p2 * 1.85), 0, Math.PI * 2);
        ctx.setLineDash([Math.max(4, cell * 0.14), Math.max(3, cell * 0.09)]);
        ctx.strokeStyle = `rgba(250, 204, 21, ${(0.92 * f2).toFixed(3)})`;
        ctx.lineWidth = Math.max(1.4, cell * 0.055 * f2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    } else {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, cell * (0.45 + prog * 2.3), 0, Math.PI * 2);
      ctx.strokeStyle = moveVfx.stroke((1 - prog) * 0.88);
      ctx.lineWidth = Math.max(2, cell * 0.11 * (1 - prog));
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(pt.x, pt.y, cell * (0.25 + prog * 1.55), 0, Math.PI * 2);
      ctx.strokeStyle = moveVfx.stroke((1 - prog) * 0.72);
      ctx.lineWidth = Math.max(1.4, cell * 0.065 * (1 - prog));
      ctx.stroke();
    }
    ctx.restore();
    return { anim, keepAnimating: true };
  }

  function renderDestroyEffect(rc, anim) {
    if (!anim) return { anim: null, keepAnimating: false };
    const { ctx, now, cell, gridToPixel } = rc;
    const elapsed = now - anim.startTime;
    if (elapsed >= anim.duration) return { anim: null, keepAnimating: false };
    if (elapsed < 0) return { anim, keepAnimating: true };
    const atkVfx = ITEM_VFX_REGISTRY.attack;
    const prog = elapsed / anim.duration;
    const fade = 1 - prog;
    const pt = gridToPixel(anim.r, anim.c);
    ctx.save();
    if (anim.overclocked) {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, cell * (0.38 + prog * 1.55), 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(212, 160, 23, ${(0.94 * fade).toFixed(3)})`;
      ctx.lineWidth = Math.max(2.2, cell * 0.11 * fade);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, cell * (0.3 + prog * 1.35), 0, Math.PI * 2);
    ctx.strokeStyle = atkVfx.stroke(0.95 * fade);
    ctx.lineWidth = Math.max(2.2, cell * 0.12 * fade);
    ctx.stroke();

    const xr = cell * (0.42 + prog * 0.3);
    ctx.strokeStyle = `rgba(214, 69, 69, ${0.85 * fade})`;
    ctx.lineWidth = Math.max(2, cell * 0.08 * fade);
    ctx.beginPath();
    ctx.moveTo(pt.x - xr, pt.y - xr); ctx.lineTo(pt.x + xr, pt.y + xr);
    ctx.moveTo(pt.x + xr, pt.y - xr); ctx.lineTo(pt.x - xr, pt.y + xr);
    ctx.stroke();
    ctx.restore();
    return { anim, keepAnimating: true };
  }

  function renderBarrierEffect(rc, anim) {
    if (!anim) return { anim: null, keepAnimating: false };
    const { ctx, now, cell, gridToPixel } = rc;
    const elapsed = now - anim.startTime;
    if (elapsed >= anim.duration) return { anim: null, keepAnimating: false };
    if (elapsed < 0) return { anim, keepAnimating: true };
    const defVfx = ITEM_VFX_REGISTRY.defense;
    const prog = elapsed / anim.duration;
    const fade = 1 - prog;
    const bCells = anim.cells || [];
    const box = cell * (0.78 + 0.16 * (1 - prog));
    const isOcBarrier = Boolean(anim.overclocked);
    ctx.save();
    ctx.fillStyle = isOcBarrier ? `rgba(254, 243, 199, ${(0.72 * fade).toFixed(3)})` : defVfx.fill(0.75 * fade);
    ctx.strokeStyle = isOcBarrier ? `rgba(212, 160, 23, ${(0.96 * fade).toFixed(3)})` : defVfx.stroke(0.95 * fade);
    ctx.lineWidth = Math.max(1.8, cell * 0.08 * fade);
    for (let i = 0; i < bCells.length; i++) {
      const pt = gridToPixel(bCells[i].r, bCells[i].c);
      ctx.fillRect(pt.x - box / 2, pt.y - box / 2, box, box);
      ctx.strokeRect(pt.x - box / 2, pt.y - box / 2, box, box);
      if (isOcBarrier) {
        const innerB = box * 0.78;
        ctx.strokeStyle = `rgba(245, 190, 50, ${(0.92 * fade).toFixed(3)})`;
        ctx.lineWidth = Math.max(1.2, cell * 0.045 * fade);
        ctx.strokeRect(pt.x - innerB / 2, pt.y - innerB / 2, innerB, innerB);
        ctx.strokeStyle = `rgba(212, 160, 23, ${(0.96 * fade).toFixed(3)})`;
        ctx.lineWidth = Math.max(1.8, cell * 0.08 * fade);
      }
    }
    ctx.restore();
    return { anim, keepAnimating: true };
  }

  function renderLaserEffect(rc, anim) {
    if (!anim) return { anim: null, keepAnimating: false };
    const { ctx, now, cell, gridToPixel } = rc;
    const elapsed = now - anim.startTime;
    const chargeMs = 110;
    if (elapsed >= anim.duration) return { anim: null, keepAnimating: false };
    if (elapsed < 0) return { anim, keepAnimating: true };
    const atkVfx = ITEM_VFX_REGISTRY.attack;
    const isWide = (anim.width || 1) >= 3 || Boolean(anim.overclocked);
    const lanes = Array.isArray(anim.lanes) && anim.lanes.length > 0
      ? anim.lanes
      : (anim.cells && anim.cells.length > 0 ? [anim.cells] : []);
    if (elapsed < chargeMs && anim.anchor) {
      const cProg = elapsed / chargeMs;
      const aPt = gridToPixel(anim.anchor.r, anim.anchor.c);
      ctx.save();
      ctx.beginPath();
      ctx.arc(aPt.x, aPt.y, cell * (1.2 - 0.85 * cProg), 0, Math.PI * 2);
      ctx.strokeStyle = isWide ? '#D4A017' : atkVfx.stroke(0.95);
      ctx.lineWidth = Math.max(2.2, cell * 0.11);
      ctx.stroke();
      if (isWide) {
        ctx.beginPath();
        ctx.arc(aPt.x, aPt.y, cell * (0.85 - 0.55 * cProg), 0, Math.PI * 2);
        ctx.strokeStyle = '#FFFDF5';
        ctx.lineWidth = Math.max(1.6, cell * 0.065);
        ctx.stroke();
      }
      ctx.restore();
    } else if (lanes.length > 0) {
      const beamProg = Math.min(1, (elapsed - chargeMs) / Math.max(1, anim.duration - chargeMs));
      const fade = 1 - beamProg;
      ctx.save();
      ctx.lineCap = 'round';
      for (let li = 0; li < lanes.length; li++) {
        const lane = lanes[li];
        if (!lane || lane.length === 0) continue;
        const pFirst = gridToPixel(lane[0].r, lane[0].c);
        const pLast = gridToPixel(lane[lane.length - 1].r, lane[lane.length - 1].c);

        if (isWide) {
          ctx.beginPath();
          ctx.moveTo(pFirst.x, pFirst.y);
          ctx.lineTo(pLast.x, pLast.y);
          ctx.strokeStyle = `rgba(212, 160, 23, ${(0.56 * fade).toFixed(3)})`;
          ctx.lineWidth = cell * (1.08 * (0.55 + 0.45 * fade));
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(pFirst.x, pFirst.y);
          ctx.lineTo(pLast.x, pLast.y);
          ctx.strokeStyle = `rgba(251, 191, 36, ${(0.86 * fade).toFixed(3)})`;
          ctx.lineWidth = Math.max(3.8, cell * 0.54 * fade);
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(pFirst.x, pFirst.y);
          ctx.lineTo(pLast.x, pLast.y);
          ctx.strokeStyle = `rgba(255, 253, 245, ${(0.99 * fade).toFixed(3)})`;
          ctx.lineWidth = Math.max(2.6, cell * 0.28 * fade);
          ctx.stroke();

          for (let eIdx = 0; eIdx < 4; eIdx++) {
            const u = ((beamProg * 1.4) + (eIdx * 0.24) + li * 0.11) % 1;
            const ex = pFirst.x + (pLast.x - pFirst.x) * u + Math.sin(now * 0.02 + eIdx + li) * cell * 0.14;
            const ey = pFirst.y + (pLast.y - pFirst.y) * u + Math.cos(now * 0.02 + eIdx + li) * cell * 0.14;
            ctx.beginPath();
            ctx.arc(ex, ey, Math.max(1.8, cell * 0.08 * fade), 0, Math.PI * 2);
            ctx.fillStyle = eIdx % 2 === 0 ? `rgba(254, 240, 138, ${fade.toFixed(3)})` : `rgba(245, 158, 11, ${fade.toFixed(3)})`;
            ctx.fill();
          }
        } else {
          ctx.beginPath();
          ctx.moveTo(pFirst.x, pFirst.y);
          ctx.lineTo(pLast.x, pLast.y);
          ctx.strokeStyle = atkVfx.stroke(0.55 * fade);
          ctx.lineWidth = cell * (1.05 * (0.55 + 0.45 * fade));
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(pFirst.x, pFirst.y);
          ctx.lineTo(pLast.x, pLast.y);
          ctx.strokeStyle = `rgba(255, 255, 255, ${0.96 * fade})`;
          ctx.lineWidth = Math.max(2.5, cell * 0.34 * fade);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
    return { anim, keepAnimating: true };
  }

  function renderInfectEffect(rc, anim) {
    if (!anim) return { anim: null, keepAnimating: false };
    const { ctx, now, cell, stoneRadius, gridToPixel } = rc;
    const elapsed = now - anim.startTime;
    if (elapsed >= anim.duration) return { anim: null, keepAnimating: false };
    if (elapsed < 0) return { anim, keepAnimating: true };
    const atkVfx = ITEM_VFX_REGISTRY.attack;
    const prog = elapsed / anim.duration;
    const fade = 1 - prog;
    const isOcInfect = Boolean(anim.overclocked || (anim.maxCount || 4) >= 8);
    const cPt = gridToPixel(anim.center.r, anim.center.c);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cPt.x, cPt.y, cell * (0.4 + prog * 1.9), 0, Math.PI * 2);
    ctx.strokeStyle = isOcInfect ? `rgba(212, 160, 23, ${(0.92 * fade).toFixed(3)})` : atkVfx.stroke(0.85 * fade);
    ctx.lineWidth = Math.max(2, cell * 0.11 * fade);
    ctx.stroke();

    const infList = anim.infected || [];
    if (infList.length > 0) {
      if (isOcInfect) {
        ctx.lineCap = 'round';
        ctx.beginPath();
        for (let i = 0; i < infList.length; i++) {
          const iPt = gridToPixel(infList[i].r, infList[i].c);
          ctx.moveTo(cPt.x, cPt.y);
          ctx.lineTo(iPt.x, iPt.y);
        }
        ctx.strokeStyle = `rgba(139, 92, 246, ${(0.48 * fade).toFixed(3)})`;
        ctx.lineWidth = Math.max(3.2, cell * 0.14 * fade);
        ctx.stroke();

        ctx.beginPath();
        for (let i = 0; i < infList.length; i++) {
          const iPt = gridToPixel(infList[i].r, infList[i].c);
          ctx.moveTo(cPt.x, cPt.y);
          ctx.lineTo(iPt.x, iPt.y);
        }
        ctx.strokeStyle = `rgba(250, 204, 21, ${(0.95 * fade).toFixed(3)})`;
        ctx.lineWidth = Math.max(1.7, cell * 0.068 * fade);
        ctx.stroke();

        const pulseT = Math.min(1, prog * 1.45);
        for (let i = 0; i < infList.length; i++) {
          const iPt = gridToPixel(infList[i].r, infList[i].c);
          const bx = cPt.x + (iPt.x - cPt.x) * pulseT;
          const by = cPt.y + (iPt.y - cPt.y) * pulseT;
          ctx.beginPath();
          ctx.arc(bx, by, Math.max(2.3, cell * 0.10 * fade), 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255, 251, 235, ${fade.toFixed(3)})`;
          ctx.fill();
          ctx.strokeStyle = `rgba(212, 160, 23, ${fade.toFixed(3)})`;
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
      } else {
        ctx.beginPath();
        for (let i = 0; i < infList.length; i++) {
          const iPt = gridToPixel(infList[i].r, infList[i].c);
          ctx.moveTo(cPt.x, cPt.y);
          ctx.lineTo(iPt.x, iPt.y);
        }
        ctx.strokeStyle = atkVfx.stroke(0.65 * fade);
        ctx.lineWidth = Math.max(1.5, cell * 0.06 * fade);
        ctx.stroke();
      }

      const rInf = stoneRadius * (1.0 + 0.38 * prog);
      ctx.beginPath();
      for (let i = 0; i < infList.length; i++) {
        const iPt = gridToPixel(infList[i].r, infList[i].c);
        ctx.moveTo(iPt.x + rInf, iPt.y);
        ctx.arc(iPt.x, iPt.y, rInf, 0, Math.PI * 2);
      }
      ctx.strokeStyle = isOcInfect ? `rgba(212, 160, 23, ${(0.94 * fade).toFixed(3)})` : atkVfx.stroke(0.9 * fade);
      ctx.lineWidth = Math.max(1.8, cell * 0.085 * fade);
      ctx.stroke();
    }
    ctx.restore();
    return { anim, keepAnimating: true };
  }

  function renderReverseEffect(rc, anim) {
    if (!anim) return { anim: null, keepAnimating: false };
    const { ctx, now, cell, size } = rc;
    const elapsed = now - anim.startTime;
    if (elapsed >= anim.duration) return { anim: null, keepAnimating: false };
    if (elapsed < 0) return { anim, keepAnimating: true };
    const prog = elapsed / anim.duration;
    const eased = 1 - Math.pow(1 - prog, 2);
    const alpha = (1 - prog) * 0.72;
    const isRev = anim.turnDirection === -1;
    const vfx = isRev ? ITEM_VFX_REGISTRY.chaos : ITEM_VFX_REGISTRY.defense;
    const midX = size * 0.5;
    const midY = size * 0.5;
    const maxR = size * 0.46;

    ctx.save();
    if (anim.overclocked) {
      ctx.beginPath();
      ctx.arc(midX, midY, Math.max(24, maxR * 1.06 * eased), 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(212, 160, 23, ${(alpha * 0.92).toFixed(3)})`;
      ctx.lineWidth = Math.max(2.4, cell * 0.16 * (1 - prog * 0.4));
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(midX, midY, Math.max(20, maxR * eased), 0, Math.PI * 2);
    ctx.strokeStyle = vfx.stroke(alpha * 0.7);
    ctx.lineWidth = Math.max(2, cell * 0.14 * (1 - prog * 0.5));
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(midX, midY, Math.max(12, maxR * 0.72 * eased), 0, Math.PI * 2);
    ctx.strokeStyle = vfx.stroke(alpha * 0.45);
    ctx.lineWidth = Math.max(1.5, cell * 0.08);
    ctx.stroke();
    ctx.restore();
    return { anim, keepAnimating: true };
  }

  function renderStoneMoveLayer(rc, list) {
    if (!Array.isArray(list) || list.length === 0) return { list: [], keepAnimating: false };
    const { ctx, now, cell, stoneRadius, gridToPixel, sprites } = rc;
    const alive = [];
    let keepAnimating = false;
    for (let i = 0; i < list.length; i++) {
      const ma = list[i];
      const elapsed = now - ma.startTime;
      const totalDur = ma.duration || 2000;
      if (elapsed >= totalDur) continue;
      alive.push(ma);
      keepAnimating = true;
      if (elapsed < 0) continue;

      const flyDur = ma.flyDuration || 580;
      const inFlight = elapsed < flyDur;
      const sProg = inFlight ? Math.min(1, elapsed / flyDur) : 1;
      const ease = ma.kind === 'magnet_pull'
        ? 1 - Math.pow(1 - sProg, 2.2)
        : (sProg < 0.5 ? 4 * sProg * sProg * sProg : 1 - Math.pow(-2 * sProg + 2, 3) / 2);
      const afterAlpha = inFlight ? 1 : Math.max(0, 1 - (elapsed - flyDur) / Math.max(1, totalDur - flyDur));

      const trailColor = ma.kind === 'magnet_pull'
        ? (ma.overclocked || (ma.radius || 2) >= 3 ? '#D4A017' : '#7C3AED')
        : (ma.kind === 'telekinesis'
            ? '#8B5CF6'
            : (ma.kind === 'mirror_flip'
                ? (ma.overclocked ? '#D4A017' : '#0284C7')
                : (ma.kind === 'absolute_domain'
                    ? '#DB2777'
                    : (ma.kind === 'gale' ? '#D97706' : '#EA580C'))));

      if (ma.kind === 'magnet_pull' && ma.center) {
        const cPt = gridToPixel(ma.center.r, ma.center.c);
        const isOcMagnet = Boolean(ma.overclocked || (ma.radius || 2) >= 3);
        const maxPullR = cell * ((ma.radius || 2) + 0.55);
        ctx.save();
        if (isOcMagnet) {
          ctx.beginPath();
          ctx.arc(cPt.x, cPt.y, maxPullR, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(212, 160, 23, ${(0.52 * afterAlpha).toFixed(3)})`;
          ctx.lineWidth = Math.max(1.6, cell * 0.06);
          ctx.stroke();

          for (let ring = 0; ring < 2; ring++) {
            const phase = ((elapsed * 0.0024) + ring * 0.5) % 1;
            const ringR = maxPullR * (1 - phase * 0.84);
            ctx.beginPath();
            ctx.arc(cPt.x, cPt.y, ringR, 0, Math.PI * 2);
            ctx.strokeStyle = ring === 0
              ? `rgba(212, 160, 23, ${(0.88 * (1 - phase * 0.65) * afterAlpha).toFixed(3)})`
              : `rgba(250, 204, 21, ${(0.82 * (1 - phase * 0.65) * afterAlpha).toFixed(3)})`;
            ctx.lineWidth = Math.max(2.0, cell * 0.082);
            ctx.setLineDash([Math.max(4, cell * 0.14), Math.max(3, cell * 0.09)]);
            ctx.stroke();
          }
        } else {
          for (let ring = 0; ring < 2; ring++) {
            const phase = ((elapsed * 0.0022) + ring * 0.5) % 1;
            const ringR = maxPullR * (1 - phase * 0.82);
            ctx.beginPath();
            ctx.arc(cPt.x, cPt.y, ringR, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(124, 58, 237, ${(0.55 * (1 - phase) * afterAlpha).toFixed(3)})`;
            ctx.lineWidth = Math.max(1.8, cell * 0.075);
            ctx.setLineDash([Math.max(4, cell * 0.14), Math.max(3, cell * 0.10)]);
            ctx.stroke();
          }
        }
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(cPt.x, cPt.y, cell * 0.28, 0, Math.PI * 2);
        ctx.fillStyle = isOcMagnet
          ? `rgba(212, 160, 23, ${(0.42 * afterAlpha).toFixed(3)})`
          : `rgba(124, 58, 237, ${(0.35 * afterAlpha).toFixed(3)})`;
        ctx.fill();
        ctx.restore();
      } else if (ma.kind === 'mirror_flip' && ma.center) {
        const cPt = gridToPixel(ma.center.r, ma.center.c);
        const span = cell * 2.65;
        ctx.save();
        ctx.strokeStyle = ma.overclocked
          ? `rgba(212, 160, 23, ${(0.95 * afterAlpha).toFixed(3)})`
          : `rgba(14, 165, 233, ${(0.92 * afterAlpha).toFixed(3)})`;
        ctx.lineWidth = Math.max(2.4, cell * 0.095);
        ctx.setLineDash([Math.max(5, cell * 0.18), Math.max(3, cell * 0.10)]);
        ctx.beginPath();
        if (ma.axis === 'horizontal') {
          ctx.moveTo(cPt.x, cPt.y - span);
          ctx.lineTo(cPt.x, cPt.y + span);
        } else {
          ctx.moveTo(cPt.x - span, cPt.y);
          ctx.lineTo(cPt.x + span, cPt.y);
        }
        ctx.stroke();
        ctx.setLineDash([]);
        if (ma.overclocked) {
          drawOverclockSparkStar(ctx, cPt.x, cPt.y, cell * 0.26, afterAlpha);
        }
        ctx.restore();
      }

      const moves = ma.moves || [];
      for (let j = 0; j < moves.length; j++) {
        const mv = moves[j];
        if (!mv || !mv.from || !mv.to) continue;
        const fPt = gridToPixel(mv.from.r, mv.from.c);
        const tPt = gridToPixel(mv.to.r, mv.to.c);
        const curveSign = ma.kind === 'telekinesis'
          ? (j % 2 === 0 ? 1 : -1) * 0.85
          : (ma.kind === 'mirror_flip' ? (j % 2 === 0 ? 0.6 : -0.6) : 0);

        const dx = tPt.x - fPt.x;
        const dy = tPt.y - fPt.y;
        const dist = Math.hypot(dx, dy) || 1;
        const bulge = Math.min(cell * 1.4, dist * 0.24) * curveSign;
        const ctrlX = (fPt.x + tPt.x) * 0.5 + (-dy / dist) * bulge;
        const ctrlY = (fPt.y + tPt.y) * 0.5 + (dx / dist) * bulge;
        const omt = 1 - ease;
        const hopOffset = mv.leaped ? -Math.sin(sProg * Math.PI) * cell * 0.45 : 0;
        const curX = omt * omt * fPt.x + 2 * omt * ease * ctrlX + ease * ease * tPt.x;
        const curY = omt * omt * fPt.y + 2 * omt * ease * ctrlY + ease * ease * tPt.y + hopOffset;

        ctx.save();
        ctx.globalAlpha = afterAlpha * 0.85;
        ctx.beginPath();
        ctx.arc(fPt.x, fPt.y, stoneRadius * 0.84, 0, Math.PI * 2);
        ctx.strokeStyle = trailColor;
        ctx.lineWidth = Math.max(1.5, cell * 0.06);
        ctx.setLineDash([Math.max(3, cell * 0.11), Math.max(2, cell * 0.08)]);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        drawMoveTrailVector(
          ctx,
          fPt.x,
          fPt.y,
          inFlight ? curX : tPt.x,
          inFlight ? curY : tPt.y,
          trailColor,
          (inFlight ? 0.92 : 0.72) * afterAlpha,
          cell,
          curveSign
        );

        ctx.save();
        ctx.globalAlpha = afterAlpha * (inFlight ? 0.45 : 0.78);
        ctx.beginPath();
        ctx.arc(tPt.x, tPt.y, stoneRadius * (inFlight ? 0.96 : 1.18 + 0.18 * (1 - afterAlpha)), 0, Math.PI * 2);
        ctx.strokeStyle = trailColor;
        ctx.lineWidth = Math.max(1.8, cell * 0.075);
        ctx.stroke();
        ctx.restore();

        if (inFlight && mv.stone !== undefined && mv.stone !== EMPTY) {
          const flyScale = 1 + Math.sin(sProg * Math.PI) * (mv.leaped ? 0.24 : 0.16);
          if (mv.stone === JOKER) {
            drawJokerStone(ctx, curX, curY, stoneRadius, 1, flyScale, 0, sprites);
          } else if (mv.stone === WALL) {
            const wSize = cell * 0.82 * flyScale;
            ctx.save();
            ctx.fillStyle = '#7A828E';
            ctx.strokeStyle = '#334155';
            ctx.lineWidth = Math.max(1.8, cell * 0.07);
            ctx.fillRect(curX - wSize * 0.5, curY - wSize * 0.5, wSize, wSize);
            ctx.strokeRect(curX - wSize * 0.5, curY - wSize * 0.5, wSize, wSize);
            ctx.restore();
          } else {
            drawStone(ctx, curX, curY, stoneRadius, mv.stone, 1, flyScale, sprites);
          }
        }
      }
    }
    return { list: alive, keepAnimating };
  }

  function renderDeployLayer(rc, list) {
    if (!Array.isArray(list) || list.length === 0) return { list: [], keepAnimating: false };
    const { ctx, now, cell, stoneRadius, size, gridToPixel } = rc;
    const alive = [];
    let keepAnimating = false;
    for (let i = 0; i < list.length; i++) {
      const da = list[i];
      const elapsed = now - da.startTime;
      if (elapsed >= da.duration) continue;
      alive.push(da);
      keepAnimating = true;
      if (elapsed < 0) continue;
      const prog = elapsed / da.duration;
      const fade = 1 - prog;
      const cells = da.cells || [];

      if (da.kind === 'double_place' && cells.length >= 2) {
        const p1 = gridToPixel(cells[0].r, cells[0].c);
        const p2 = gridToPixel(cells[1].r, cells[1].c);
        const isOcDouble = Boolean(da.overclocked);
        ctx.save();
        if (isOcDouble) {
          ctx.strokeStyle = `rgba(212, 160, 23, ${(0.36 * fade).toFixed(3)})`;
          ctx.lineWidth = Math.max(5.0, cell * 0.22);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.stroke();
        }
        ctx.strokeStyle = isOcDouble
          ? `rgba(212, 160, 23, ${(0.96 * fade).toFixed(3)})`
          : `rgba(217, 119, 6, ${(0.88 * fade).toFixed(3)})`;
        ctx.lineWidth = Math.max(2.3, cell * 0.092);
        ctx.setLineDash([Math.max(5, cell * 0.18), Math.max(3, cell * 0.10)]);
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
        ctx.setLineDash([]);
        if (isOcDouble) {
          drawOverclockSparkStar(ctx, (p1.x + p2.x) * 0.5, (p1.y + p2.y) * 0.5, cell * 0.24, fade);
        }
        for (let k = 0; k < 2; k++) {
          const pk = k === 0 ? p1 : p2;
          ctx.beginPath();
          ctx.arc(pk.x, pk.y, cell * (0.36 + prog * 0.55), 0, Math.PI * 2);
          ctx.strokeStyle = isOcDouble
            ? `rgba(212, 160, 23, ${(0.92 * fade).toFixed(3)})`
            : `rgba(245, 158, 11, ${(0.85 * fade).toFixed(3)})`;
          ctx.lineWidth = Math.max(2, cell * 0.08);
          ctx.stroke();
        }
        ctx.restore();
      } else if (da.kind === 'enemy_of_enemy' && cells.length >= 2) {
        const p1 = gridToPixel(cells[0].r, cells[0].c);
        const p2 = gridToPixel(cells[1].r, cells[1].c);
        ctx.save();
        ctx.lineCap = 'round';
        ctx.strokeStyle = `rgba(212, 160, 23, ${(0.34 * fade).toFixed(3)})`;
        ctx.lineWidth = Math.max(5.5, cell * 0.24);
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();

        ctx.strokeStyle = `rgba(212, 160, 23, ${(0.96 * fade).toFixed(3)})`;
        ctx.lineWidth = Math.max(2.2, cell * 0.09);
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();

        const sparkT = Math.min(1, prog * 1.45);
        const spX = p1.x + (p2.x - p1.x) * sparkT;
        const spY = p1.y + (p2.y - p1.y) * sparkT;
        ctx.beginPath();
        ctx.arc(spX, spY, Math.max(2.4, cell * 0.10 * fade), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 251, 235, ${fade.toFixed(3)})`;
        ctx.fill();
        ctx.strokeStyle = `rgba(212, 160, 23, ${fade.toFixed(3)})`;
        ctx.lineWidth = 1.2;
        ctx.stroke();

        drawOverclockSparkStar(ctx, (p1.x + p2.x) * 0.5, (p1.y + p2.y) * 0.5, cell * 0.23, fade);

        for (let k = 0; k < 2; k++) {
          const pk = k === 0 ? p1 : p2;
          ctx.beginPath();
          ctx.arc(pk.x, pk.y, stoneRadius * (1.12 + prog * 0.28), 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(212, 160, 23, ${(0.92 * fade).toFixed(3)})`;
          ctx.lineWidth = Math.max(2.0, cell * 0.08);
          ctx.stroke();
        }
        ctx.restore();
      } else if (da.kind === 'drop_joker' && cells.length > 0) {
        const dropProg = Math.min(1, elapsed / Math.min(520, da.duration * 0.55));
        const isOcMeteor = Boolean(da.overclocked || cells.length >= 2);
        if (isOcMeteor && cells.length >= 2) {
          const j1 = gridToPixel(cells[0].r, cells[0].c);
          const j2 = gridToPixel(cells[1].r, cells[1].c);
          ctx.save();
          ctx.strokeStyle = `rgba(212, 160, 23, ${(0.55 * fade).toFixed(3)})`;
          ctx.lineWidth = Math.max(1.5, cell * 0.055);
          ctx.setLineDash([Math.max(4, cell * 0.14), Math.max(3, cell * 0.10)]);
          ctx.beginPath();
          ctx.moveTo(j1.x, j1.y);
          ctx.lineTo(j2.x, j2.y);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }
        for (let k = 0; k < cells.length; k++) {
          const targetPt = gridToPixel(cells[k].r, cells[k].c);
          const sx = targetPt.x + cell * 2.4 * (1 - dropProg);
          const sy = targetPt.y - cell * 3.2 * (1 - dropProg);
          ctx.save();
          ctx.lineCap = 'round';
          const meteorGrad = ctx.createLinearGradient(sx, sy, targetPt.x, targetPt.y);
          meteorGrad.addColorStop(0, `rgba(251, 113, 133, ${(0.9 * (1 - dropProg * 0.6)).toFixed(3)})`);
          meteorGrad.addColorStop(0.35, `rgba(251, 191, 36, ${(0.9 * (1 - dropProg * 0.6)).toFixed(3)})`);
          meteorGrad.addColorStop(0.7, `rgba(56, 189, 248, ${(0.9 * (1 - dropProg * 0.6)).toFixed(3)})`);
          meteorGrad.addColorStop(1, `rgba(168, 85, 247, ${(0.92 * (1 - dropProg * 0.5)).toFixed(3)})`);
          ctx.strokeStyle = meteorGrad;
          ctx.lineWidth = Math.max(2.6, cell * 0.11);
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(targetPt.x, targetPt.y);
          ctx.stroke();

          if (isOcMeteor) {
            const off = cell * 0.13;
            const goldGrad = ctx.createLinearGradient(sx - off, sy - off, targetPt.x - off, targetPt.y - off);
            goldGrad.addColorStop(0, `rgba(254, 240, 138, ${(0.95 * (1 - dropProg * 0.45)).toFixed(3)})`);
            goldGrad.addColorStop(1, `rgba(212, 160, 23, ${(0.96 * (1 - dropProg * 0.35)).toFixed(3)})`);
            ctx.strokeStyle = goldGrad;
            ctx.lineWidth = Math.max(2.2, cell * 0.088);
            ctx.beginPath();
            ctx.moveTo(sx - off, sy - off);
            ctx.lineTo(targetPt.x - off, targetPt.y - off);
            ctx.stroke();

            const headX = sx + (targetPt.x - sx) * dropProg;
            const headY = sy + (targetPt.y - sy) * dropProg;
            drawOverclockSparkStar(ctx, headX, headY, cell * 0.24, Math.max(0.25, 1 - dropProg * 0.5));
          }

          ctx.beginPath();
          ctx.arc(targetPt.x, targetPt.y, cell * (0.28 + prog * 0.95), 0, Math.PI * 2);
          ctx.strokeStyle = isOcMeteor
            ? `rgba(212, 160, 23, ${(0.95 * fade).toFixed(3)})`
            : `rgba(168, 85, 247, ${(0.92 * fade).toFixed(3)})`;
          ctx.lineWidth = Math.max(2.2, cell * 0.085);
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(targetPt.x, targetPt.y, cell * (0.18 + prog * 0.65), 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(56, 189, 248, ${(0.88 * fade).toFixed(3)})`;
          ctx.lineWidth = Math.max(1.5, cell * 0.06);
          ctx.stroke();
          ctx.restore();
        }
      } else if (da.kind === 'bomb_stone') {
        const bPt = gridToPixel(da.r, da.c);
        const areaS = da.areaSize || 3;
        const isOcBombAnim = Boolean(da.overclocked || areaS >= 4);
        const halfSpan = ((areaS - 1) * 0.5 + 0.46) * cell;
        ctx.save();
        ctx.fillStyle = `rgba(239, 68, 68, ${(0.18 * fade).toFixed(3)})`;
        ctx.fillRect(bPt.x - halfSpan, bPt.y - halfSpan, halfSpan * 2, halfSpan * 2);
        ctx.setLineDash([Math.max(4, cell * 0.15), Math.max(3, cell * 0.10)]);
        if (isOcBombAnim) {
          ctx.strokeStyle = `rgba(212, 160, 23, ${(0.94 * fade).toFixed(3)})`;
          ctx.lineWidth = Math.max(2.2, cell * 0.088);
          ctx.strokeRect(bPt.x - halfSpan - 2, bPt.y - halfSpan - 2, halfSpan * 2 + 4, halfSpan * 2 + 4);
        }
        ctx.strokeStyle = `rgba(220, 38, 38, ${(0.88 * fade).toFixed(3)})`;
        ctx.lineWidth = Math.max(2, cell * 0.08);
        ctx.strokeRect(bPt.x - halfSpan, bPt.y - halfSpan, halfSpan * 2, halfSpan * 2);
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(bPt.x, bPt.y, cell * (0.95 - prog * 0.5), 0, Math.PI * 2);
        ctx.strokeStyle = isOcBombAnim ? `rgba(212, 160, 23, ${(0.95 * fade).toFixed(3)})` : `rgba(220, 38, 38, ${(0.88 * fade).toFixed(3)})`;
        ctx.stroke();
        ctx.restore();
      } else if (da.kind === 'force_target') {
        const lockScale = 1.65 - Math.min(1, prog * 1.45) * 0.75;
        const isOcForce = Boolean(da.overclocked);
        ctx.save();
        ctx.strokeStyle = isOcForce
          ? `rgba(212, 160, 23, ${(0.95 * fade).toFixed(3)})`
          : `rgba(219, 39, 119, ${(0.92 * fade).toFixed(3)})`;
        ctx.lineWidth = Math.max(2.2, cell * 0.085);
        for (let k = 0; k < cells.length; k++) {
          const pt = gridToPixel(cells[k].r, cells[k].c);
          const rLock = cell * 0.46 * lockScale;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, rLock, 0, Math.PI * 2);
          ctx.moveTo(pt.x - rLock * 1.25, pt.y);
          ctx.lineTo(pt.x - rLock * 0.55, pt.y);
          ctx.moveTo(pt.x + rLock * 0.55, pt.y);
          ctx.lineTo(pt.x + rLock * 1.25, pt.y);
          ctx.moveTo(pt.x, pt.y - rLock * 1.25);
          ctx.lineTo(pt.x, pt.y - rLock * 0.55);
          ctx.moveTo(pt.x, pt.y + rLock * 0.55);
          ctx.lineTo(pt.x, pt.y + rLock * 1.25);
          ctx.stroke();
          if (isOcForce) {
            drawCoralGoldTargetBrackets(ctx, pt.x, pt.y, cell * 0.48 * lockScale, cell, fade);
            ctx.font = `800 ${Math.max(9, Math.round(cell * 0.30))}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = `rgba(184, 46, 46, ${fade.toFixed(3)})`;
            ctx.fillText(String(cells[k].order || (k + 1)), pt.x, pt.y + 0.5);
          }
        }
        ctx.restore();
      } else if (da.kind === 'temp_shield') {
        const pt = gridToPixel(da.r, da.c);
        const hexR = cell * (0.58 - prog * 0.14);
        const isOcShield = Boolean(da.overclocked);
        ctx.save();
        const traceHex = (radHex) => {
          ctx.beginPath();
          for (let v = 0; v < 6; v++) {
            const ang = (Math.PI / 3) * v - Math.PI / 6;
            const hx = pt.x + Math.cos(ang) * radHex;
            const hy = pt.y + Math.sin(ang) * radHex;
            if (v === 0) ctx.moveTo(hx, hy);
            else ctx.lineTo(hx, hy);
          }
          ctx.closePath();
        };
        traceHex(hexR);
        ctx.fillStyle = isOcShield ? `rgba(254, 243, 199, ${(0.28 * fade).toFixed(3)})` : `rgba(56, 189, 248, ${(0.22 * fade).toFixed(3)})`;
        ctx.strokeStyle = isOcShield ? `rgba(212, 160, 23, ${(0.96 * fade).toFixed(3)})` : `rgba(2, 132, 199, ${(0.94 * fade).toFixed(3)})`;
        ctx.lineWidth = Math.max(2.2, cell * 0.09);
        ctx.fill();
        ctx.stroke();
        if (isOcShield) {
          traceHex(hexR * 0.78);
          ctx.strokeStyle = `rgba(250, 204, 21, ${(0.95 * fade).toFixed(3)})`;
          ctx.lineWidth = Math.max(1.5, cell * 0.055);
          ctx.stroke();
        }
        ctx.restore();
      } else if (da.kind === 'sanctuary') {
        const isOcSan = Boolean(da.overclocked);
        const cPt = (da.r !== undefined && da.c !== undefined)
          ? gridToPixel(da.r, da.c)
          : (cells.length > 0 ? gridToPixel(cells[0].r, cells[0].c) : null);
        ctx.save();
        if (cells.length > 0) {
          let minR = cells[0].r;
          let maxR = cells[0].r;
          let minC = cells[0].c;
          let maxC = cells[0].c;
          for (let k = 0; k < cells.length; k++) {
            const pt = gridToPixel(cells[k].r, cells[k].c);
            if (cells[k].r < minR) minR = cells[k].r;
            if (cells[k].r > maxR) maxR = cells[k].r;
            if (cells[k].c < minC) minC = cells[k].c;
            if (cells[k].c > maxC) maxC = cells[k].c;
            const tilePad = cell * 0.46;
            ctx.fillStyle = isOcSan ? `rgba(254, 249, 195, ${(0.24 * fade).toFixed(3)})` : `rgba(16, 185, 129, ${(0.26 * fade).toFixed(3)})`;
            ctx.strokeStyle = isOcSan ? `rgba(212, 160, 23, ${(0.72 * fade).toFixed(3)})` : `rgba(5, 150, 105, ${(0.68 * fade).toFixed(3)})`;
            ctx.lineWidth = Math.max(1.4, cell * 0.05);
            ctx.fillRect(pt.x - tilePad, pt.y - tilePad, tilePad * 2, tilePad * 2);
            ctx.strokeRect(pt.x - tilePad, pt.y - tilePad, tilePad * 2, tilePad * 2);
          }
          const tl = gridToPixel(minR, minC);
          const br = gridToPixel(maxR, maxC);
          const pad3 = cell * 0.48;
          const x0 = tl.x - pad3;
          const y0 = tl.y - pad3;
          const x1 = br.x + pad3;
          const y1 = br.y + pad3;
          if (isOcSan) {
            ctx.setLineDash([]);
            ctx.strokeStyle = `rgba(212, 160, 23, ${(0.96 * fade).toFixed(3)})`;
            ctx.lineWidth = Math.max(2.3, cell * 0.085);
            ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
            ctx.strokeStyle = `rgba(245, 190, 50, ${(0.92 * fade).toFixed(3)})`;
            ctx.lineWidth = Math.max(1.4, cell * 0.05);
            ctx.strokeRect(x0 + 3.5, y0 + 3.5, (x1 - x0) - 7, (y1 - y0) - 7);
          } else {
            const arm = cell * 0.42;
            ctx.strokeStyle = `rgba(217, 119, 6, ${(0.95 * fade).toFixed(3)})`;
            ctx.lineWidth = Math.max(2.6, cell * 0.095);
            ctx.beginPath();
            ctx.moveTo(x0, y0 + arm); ctx.lineTo(x0, y0); ctx.lineTo(x0 + arm, y0);
            ctx.moveTo(x1 - arm, y0); ctx.lineTo(x1, y0); ctx.lineTo(x1, y0 + arm);
            ctx.moveTo(x0, y1 - arm); ctx.lineTo(x0, y1); ctx.lineTo(x0 + arm, y1);
            ctx.moveTo(x1 - arm, y1); ctx.lineTo(x1, y1); ctx.lineTo(x1, y1 - arm);
            ctx.stroke();
          }
        }
        if (cPt) {
          const auraR = cell * (1.2 + Math.min(1, prog * 1.4) * 1.25);
          const grad = ctx.createRadialGradient(cPt.x, cPt.y, cell * 0.12, cPt.x, cPt.y, auraR);
          grad.addColorStop(0, `rgba(254, 243, 199, ${(0.72 * fade).toFixed(3)})`);
          grad.addColorStop(0.45, `rgba(52, 211, 153, ${(0.34 * fade).toFixed(3)})`);
          grad.addColorStop(1, 'rgba(16, 185, 129, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(cPt.x, cPt.y, auraR, 0, Math.PI * 2);
          ctx.fill();

          const rayLen = cell * (0.85 + prog * 1.35);
          ctx.strokeStyle = `rgba(251, 191, 36, ${(0.82 * fade).toFixed(3)})`;
          ctx.lineWidth = Math.max(2.4, cell * 0.11 * fade);
          ctx.beginPath();
          ctx.moveTo(cPt.x - rayLen, cPt.y); ctx.lineTo(cPt.x + rayLen, cPt.y);
          ctx.moveTo(cPt.x, cPt.y - rayLen); ctx.lineTo(cPt.x, cPt.y + rayLen);
          ctx.stroke();

          const sealR = cell * (0.95 + 0.35 * Math.sin(Math.min(1, prog * 1.3) * Math.PI * 0.5));
          for (let sq = 0; sq < 2; sq++) {
            ctx.save();
            ctx.translate(cPt.x, cPt.y);
            ctx.rotate((sq === 0 ? 1 : -1) * prog * 0.85 + (sq * Math.PI) / 4);
            ctx.strokeStyle = sq === 0
              ? `rgba(217, 119, 6, ${(0.92 * fade).toFixed(3)})`
              : `rgba(16, 185, 129, ${(0.88 * fade).toFixed(3)})`;
            ctx.lineWidth = Math.max(2.0, cell * 0.075);
            ctx.strokeRect(-sealR, -sealR, sealR * 2, sealR * 2);
            ctx.restore();
          }

          ctx.beginPath();
          ctx.arc(cPt.x, cPt.y, cell * (0.45 + prog * 2.05), 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(245, 158, 11, ${(0.92 * fade).toFixed(3)})`;
          ctx.lineWidth = Math.max(2.6, cell * 0.11 * fade);
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(cPt.x, cPt.y, cell * (0.28 + prog * 1.45), 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(16, 185, 129, ${(0.88 * fade).toFixed(3)})`;
          ctx.lineWidth = Math.max(2.0, cell * 0.08 * fade);
          ctx.stroke();
        }
        ctx.restore();
      } else if (da.kind === 'absolute_domain' || da.kind === 'barrier_zone' || da.kind === 'stone_wall') {
        const isOcDeploy = Boolean(da.overclocked && da.kind !== 'absolute_domain');
        const colRgb = isOcDeploy
          ? '212, 160, 23'
          : (da.kind === 'absolute_domain'
              ? '190, 24, 93'
              : (da.kind === 'barrier_zone' ? '14, 165, 233' : '100, 116, 139'));
        ctx.save();
        ctx.fillStyle = `rgba(${colRgb}, ${(0.24 * fade).toFixed(3)})`;
        ctx.strokeStyle = `rgba(${colRgb}, ${(0.94 * fade).toFixed(3)})`;
        ctx.lineWidth = Math.max(2.0, cell * 0.082);
        const box = cell * (0.86 + 0.12 * Math.sin(prog * Math.PI));
        for (let k = 0; k < cells.length; k++) {
          const pt = gridToPixel(cells[k].r, cells[k].c);
          ctx.fillRect(pt.x - box * 0.5, pt.y - box * 0.5, box, box);
          ctx.strokeRect(pt.x - box * 0.5, pt.y - box * 0.5, box, box);
          if (isOcDeploy) {
            const inB = box * 0.78;
            ctx.strokeStyle = `rgba(250, 204, 21, ${(0.88 * fade).toFixed(3)})`;
            ctx.lineWidth = Math.max(1.2, cell * 0.044);
            ctx.strokeRect(pt.x - inB * 0.5, pt.y - inB * 0.5, inB, inB);
            ctx.strokeStyle = `rgba(${colRgb}, ${(0.94 * fade).toFixed(3)})`;
            ctx.lineWidth = Math.max(2.0, cell * 0.082);
          }
        }
        if (da.r !== undefined && da.c !== undefined) {
          const cPt = gridToPixel(da.r, da.c);
          ctx.beginPath();
          ctx.arc(cPt.x, cPt.y, cell * (0.45 + prog * 1.45), 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      } else if (da.kind === 'pandora_drop') {
        ctx.save();
        const isOcPandora = Boolean(da.overclocked || cells.length >= 2);
        if (isOcPandora && cells.length > 0) {
          const pts = cells.map((c) => gridToPixel(c.r, c.c));
          const avgX = pts.reduce((acc, p) => acc + p.x, 0) / pts.length;
          const minY = Math.min(...pts.map((p) => p.y));
          const apexY = Math.max(cell * 0.35, minY - cell * 2.5);
          const dropT = Math.min(1, elapsed / Math.min(620, da.duration * 0.55));
          const omt = 1 - dropT;
          drawOverclockSparkStar(ctx, avgX, apexY, cell * 0.24, fade);
          for (let k = 0; k < pts.length; k++) {
            const target = pts[k];
            const archDir = pts.length === 1 ? 1 : (target.x >= avgX ? 1 : -1);
            const ctrlX = (avgX + target.x) * 0.5 + archDir * cell * 0.55;
            const ctrlY = apexY - cell * 0.42;

            ctx.beginPath();
            ctx.moveTo(avgX, apexY);
            ctx.quadraticCurveTo(ctrlX, ctrlY, target.x, target.y);
            ctx.strokeStyle = `rgba(212, 160, 23, ${(0.30 * fade).toFixed(3)})`;
            ctx.lineWidth = Math.max(4.5, cell * 0.18);
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(avgX, apexY);
            ctx.quadraticCurveTo(ctrlX, ctrlY, target.x, target.y);
            ctx.strokeStyle = `rgba(245, 158, 11, ${(0.94 * fade).toFixed(3)})`;
            ctx.lineWidth = Math.max(2.0, cell * 0.08);
            ctx.setLineDash([Math.max(4, cell * 0.15), Math.max(3, cell * 0.09)]);
            ctx.stroke();
            ctx.setLineDash([]);

            if (dropT < 1) {
              const bx = omt * omt * avgX + 2 * omt * dropT * ctrlX + dropT * dropT * target.x;
              const by = omt * omt * apexY + 2 * omt * dropT * ctrlY + dropT * dropT * target.y;
              ctx.beginPath();
              ctx.arc(bx, by, Math.max(3.2, cell * 0.14), 0, Math.PI * 2);
              ctx.fillStyle = '#FEF08A';
              ctx.fill();
              ctx.strokeStyle = '#D4A017';
              ctx.lineWidth = 1.4;
              ctx.stroke();
            }
          }
        }
        for (let k = 0; k < cells.length; k++) {
          const pt = gridToPixel(cells[k].r, cells[k].c);
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, cell * (0.35 + prog * 1.15), 0, Math.PI * 2);
          ctx.strokeStyle = isOcPandora
            ? `rgba(212, 160, 23, ${(0.94 * fade).toFixed(3)})`
            : `rgba(217, 119, 6, ${(0.90 * fade).toFixed(3)})`;
          ctx.lineWidth = Math.max(2.2, cell * 0.085);
          ctx.stroke();
        }
        ctx.restore();
      } else if (da.kind === 'slot_shift') {
        const mid = size * 0.5;
        ctx.save();
        if (da.overclocked) {
          ctx.beginPath();
          ctx.arc(mid, mid, cell * (1.05 + prog * 4.2), 0, Math.PI * 1.7);
          ctx.strokeStyle = `rgba(212, 160, 23, ${(0.84 * fade).toFixed(3)})`;
          ctx.lineWidth = Math.max(2.6, cell * 0.12);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(mid, mid, cell * (0.8 + prog * 3.8), 0, Math.PI * 1.5);
        ctx.strokeStyle = `rgba(124, 58, 237, ${(0.68 * fade).toFixed(3)})`;
        ctx.lineWidth = Math.max(2.5, cell * 0.11);
        ctx.stroke();
        ctx.restore();
      }
    }
    return { list: alive, keepAnimating };
  }

  function renderCalamityStrikeLayer(rc, list) {
    if (!Array.isArray(list) || list.length === 0) return { list: [], keepAnimating: false };
    const { ctx, now, cell, gridToPixel } = rc;
    const alive = [];
    let keepAnimating = false;
    for (let i = 0; i < list.length; i++) {
      const cs = list[i];
      const elapsed = now - cs.startTime;
      if (elapsed >= cs.duration) continue;
      alive.push(cs);
      keepAnimating = true;
      if (elapsed < 0) continue;
      const prog = elapsed / cs.duration;
      const fade = 1 - prog;
      const cPt = gridToPixel(cs.r, cs.c);

      // Meteor dive & sky-to-stone jagged lightning strike (zero shadowBlur/shadowColor)
      const skyFrac = Math.min(1, prog / 0.28);
      const trailFade = Math.max(0, 1 - Math.max(0, prog - 0.15) / 0.55);
      const meteorStartX = cPt.x + cell * 2.1;
      const meteorStartY = cPt.y - cell * 4.4;
      const curMX = meteorStartX + (cPt.x - meteorStartX) * skyFrac;
      const curMY = meteorStartY + (cPt.y - meteorStartY) * skyFrac;

      ctx.save();
      if (trailFade > 0.02) {
        // Meteor diagonal plasma streak
        ctx.lineCap = 'round';
        ctx.strokeStyle = `rgba(220, 38, 38, ${(0.55 * trailFade).toFixed(3)})`;
        ctx.lineWidth = Math.max(4, cell * 0.44 * trailFade);
        ctx.beginPath();
        ctx.moveTo(meteorStartX, meteorStartY);
        ctx.lineTo(curMX, curMY);
        ctx.stroke();

        ctx.strokeStyle = `rgba(250, 204, 21, ${(0.88 * trailFade).toFixed(3)})`;
        ctx.lineWidth = Math.max(2, cell * 0.18 * trailFade);
        ctx.beginPath();
        ctx.moveTo(meteorStartX + (curMX - meteorStartX) * 0.25, meteorStartY + (curMY - meteorStartY) * 0.25);
        ctx.lineTo(curMX, curMY);
        ctx.stroke();

        // Sky jagged lightning bolt into impact
        const boltTopX = cPt.x - cell * 1.15;
        const boltTopY = cPt.y - cell * 4.2;
        const pts = [
          { x: boltTopX, y: boltTopY },
          { x: boltTopX + cell * 0.48, y: boltTopY + cell * 1.05 },
          { x: boltTopX + cell * 0.10, y: boltTopY + cell * 1.95 },
          { x: boltTopX + cell * 0.78, y: boltTopY + cell * 3.05 },
          { x: cPt.x, y: cPt.y }
        ];
        ctx.strokeStyle = `rgba(168, 85, 247, ${(0.72 * trailFade).toFixed(3)})`;
        ctx.lineWidth = Math.max(3.5, cell * 0.26 * trailFade);
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k].x, pts[k].y);
        ctx.stroke();

        ctx.strokeStyle = `rgba(254, 249, 195, ${(0.98 * trailFade).toFixed(3)})`;
        ctx.lineWidth = Math.max(1.8, cell * 0.09 * trailFade);
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k].x, pts[k].y);
        ctx.stroke();
      }

      // Impact radial core flash
      const flashR = cell * (0.45 + Math.min(1, prog * 2.2) * 1.45);
      const grad = ctx.createRadialGradient(cPt.x, cPt.y, cell * 0.04, cPt.x, cPt.y, flashR);
      grad.addColorStop(0, `rgba(255, 255, 255, ${(0.96 * fade).toFixed(3)})`);
      grad.addColorStop(0.28, `rgba(253, 224, 71, ${(0.86 * fade).toFixed(3)})`);
      grad.addColorStop(0.62, `rgba(239, 68, 68, ${(0.54 * fade).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(168, 85, 247, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cPt.x, cPt.y, flashR, 0, Math.PI * 2);
      ctx.fill();

      // 12 radial sunburst flash beams
      const rayInner = cell * (0.16 + prog * 0.55);
      const rayOuter = cell * (0.65 + prog * 1.85);
      ctx.lineCap = 'round';
      ctx.strokeStyle = `rgba(254, 240, 138, ${(0.90 * fade).toFixed(3)})`;
      ctx.lineWidth = Math.max(1.5, cell * 0.065 * fade);
      ctx.beginPath();
      for (let k = 0; k < 12; k++) {
        const ang = (k * Math.PI) / 6 + (i * 0.3);
        ctx.moveTo(cPt.x + Math.cos(ang) * rayInner, cPt.y + Math.sin(ang) * rayInner);
        ctx.lineTo(cPt.x + Math.cos(ang) * rayOuter, cPt.y + Math.sin(ang) * rayOuter);
      }
      ctx.stroke();

      // Triple expanding shockwave rings (crimson -> gold -> violet)
      const rings = [
        { scale: 2.35, color: `rgba(220, 38, 38, ${(0.92 * fade).toFixed(3)})`, lw: 0.12 },
        { scale: 1.65, color: `rgba(250, 204, 21, ${(0.90 * fade).toFixed(3)})`, lw: 0.09 },
        { scale: 1.05, color: `rgba(168, 85, 247, ${(0.82 * fade).toFixed(3)})`, lw: 0.075 }
      ];
      for (let rIdx = 0; rIdx < rings.length; rIdx++) {
        const rg = rings[rIdx];
        ctx.beginPath();
        ctx.arc(cPt.x, cPt.y, cell * (0.28 + prog * rg.scale), 0, Math.PI * 2);
        ctx.strokeStyle = rg.color;
        ctx.lineWidth = Math.max(1.5, cell * rg.lw * fade);
        ctx.stroke();
      }
      ctx.restore();
    }
    return { list: alive, keepAnimating };
  }

  function renderExplosionLayer(rc, list) {
    if (!Array.isArray(list) || list.length === 0) return { list: [], keepAnimating: false };
    const { ctx, now, cell, gridToPixel } = rc;
    const alive = [];
    let keepAnimating = false;
    for (let i = 0; i < list.length; i++) {
      const ex = list[i];
      const elapsed = now - ex.startTime;
      if (elapsed >= ex.duration) continue;
      alive.push(ex);
      keepAnimating = true;
      if (elapsed < 0) continue;
      const prog = elapsed / ex.duration;
      const fade = 1 - prog;
      const cPt = gridToPixel(ex.center.r, ex.center.c);
      const cells = ex.cells || [ex.center];
      const pad = cell * 0.45;

      ctx.save();
      ctx.fillStyle = `rgba(239, 68, 68, ${(0.34 * fade).toFixed(3)})`;
      for (let k = 0; k < cells.length; k++) {
        const cp = gridToPixel(cells[k].r, cells[k].c);
        ctx.fillRect(cp.x - pad, cp.y - pad, pad * 2, pad * 2);
      }

      const blastR = Math.max(cell * 0.6, cell * ((ex.areaSize ? ex.areaSize * 0.65 : 1.55) * Math.min(1, prog * 1.5)));
      const grad = ctx.createRadialGradient(cPt.x, cPt.y, cell * 0.08, cPt.x, cPt.y, blastR);
      grad.addColorStop(0, `rgba(254, 249, 195, ${(0.95 * fade).toFixed(3)})`);
      grad.addColorStop(0.45, `rgba(249, 115, 22, ${(0.78 * fade).toFixed(3)})`);
      grad.addColorStop(0.82, `rgba(220, 38, 38, ${(0.45 * fade).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(220, 38, 38, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cPt.x, cPt.y, blastR, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.arc(cPt.x, cPt.y, cell * (0.45 + prog * (ex.areaSize ? ex.areaSize * 0.85 : 2.1)), 0, Math.PI * 2);
      ctx.strokeStyle = ex.overclocked
        ? `rgba(212, 160, 23, ${(0.94 * fade).toFixed(3)})`
        : `rgba(220, 38, 38, ${(0.92 * fade).toFixed(3)})`;
      ctx.lineWidth = Math.max(2.4, cell * 0.13 * fade);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cPt.x, cPt.y, cell * (0.25 + prog * (ex.areaSize ? ex.areaSize * 0.55 : 1.35)), 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(245, 158, 11, ${(0.85 * fade).toFixed(3)})`;
      ctx.lineWidth = Math.max(1.8, cell * 0.08 * fade);
      ctx.stroke();
      ctx.restore();
    }
    return { list: alive, keepAnimating };
  }

  function renderDestroyedStoneLayer(rc, list) {
    if (!Array.isArray(list) || list.length === 0) return { list: [], keepAnimating: false };
    const { ctx, now, cell, stoneRadius, gridToPixel, sprites } = rc;
    const alive = [];
    let keepAnimating = false;
    for (let i = 0; i < list.length; i++) {
      const ds = list[i];
      const elapsed = now - ds.startTime;
      if (elapsed >= ds.duration) continue;
      alive.push(ds);
      keepAnimating = true;
      if (elapsed < 0) continue;

      const pt = gridToPixel(ds.r, ds.c);
      const shatterDur = ds.shatterDuration || 760;
      const sw = STONE_SWATCH[ds.stone] || STONE_SWATCH[BLACK];

      if (elapsed < shatterDur) {
        const sp = elapsed / shatterDur;
        const jitter = (1 - sp) * cell * 0.08 * Math.sin(elapsed * 0.095 + i);
        const shrinkScale = Math.max(0.18, 1 - sp * 0.78);
        const alpha = 1 - sp * 0.85;
        const gx = pt.x + jitter;
        const gy = pt.y - jitter * 0.6;

        if (ds.stone === JOKER) {
          drawJokerStone(ctx, gx, gy, stoneRadius, alpha, shrinkScale, 0, sprites);
        } else if (ds.stone === WALL) {
          const wSize = cell * 0.82 * shrinkScale;
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.fillStyle = '#7A828E';
          ctx.strokeStyle = '#334155';
          ctx.fillRect(gx - wSize * 0.5, gy - wSize * 0.5, wSize, wSize);
          ctx.strokeRect(gx - wSize * 0.5, gy - wSize * 0.5, wSize, wSize);
          ctx.restore();
        } else if (ds.stone && ds.stone !== EMPTY) {
          drawStone(ctx, gx, gy, stoneRadius, ds.stone, alpha, shrinkScale, sprites);
        }

        ctx.save();
        ctx.globalAlpha = 1 - sp * 0.65;
        const xr = stoneRadius * (0.55 + sp * 0.35);
        ctx.strokeStyle = '#DC2626';
        ctx.lineWidth = Math.max(2.2, cell * 0.09);
        ctx.beginPath();
        ctx.moveTo(gx - xr, gy - xr); ctx.lineTo(gx + xr, gy + xr);
        ctx.moveTo(gx + xr, gy - xr); ctx.lineTo(gx - xr, gy + xr);
        ctx.stroke();

        const shardDist = cell * (0.2 + sp * 0.78);
        const shardSize = Math.max(3, cell * 0.14 * (1 - sp * 0.55));
        const angles = [-2.35, -0.78, 0.78, 2.35];
        for (let aIdx = 0; aIdx < angles.length; aIdx++) {
          const ang = angles[aIdx] + sp * 0.45;
          const sx = pt.x + Math.cos(ang) * shardDist;
          const sy = pt.y + Math.sin(ang) * shardDist;
          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(ang + sp * 2.8);
          ctx.fillStyle = sw.base;
          ctx.strokeStyle = sw.edge;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(0, -shardSize);
          ctx.lineTo(shardSize * 0.85, shardSize * 0.7);
          ctx.lineTo(-shardSize * 0.85, shardSize * 0.5);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
        ctx.restore();
      } else {
        const cp = (elapsed - shatterDur) / Math.max(1, ds.duration - shatterDur);
        const cFade = 1 - cp;
        ctx.save();
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, stoneRadius * 0.72, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(220, 38, 38, ${(0.62 * cFade).toFixed(3)})`;
        ctx.lineWidth = Math.max(1.5, cell * 0.06);
        ctx.setLineDash([Math.max(3, cell * 0.10), Math.max(2, cell * 0.08)]);
        ctx.stroke();
        ctx.setLineDash([]);
        const xr = cell * 0.22;
        ctx.strokeStyle = `rgba(185, 28, 28, ${(0.72 * cFade).toFixed(3)})`;
        ctx.lineWidth = Math.max(1.8, cell * 0.065);
        ctx.beginPath();
        ctx.moveTo(pt.x - xr, pt.y - xr); ctx.lineTo(pt.x + xr, pt.y + xr);
        ctx.moveTo(pt.x + xr, pt.y - xr); ctx.lineTo(pt.x - xr, pt.y + xr);
        ctx.stroke();
        ctx.restore();
      }
    }
    return { list: alive, keepAnimating };
  }

  function renderOverclockPulseLayer(rc, list) {
    if (!Array.isArray(list) || list.length === 0) return { list: [], keepAnimating: false };
    const { ctx, now, cell, gridToPixel } = rc;
    const alive = [];
    let keepAnimating = false;
    for (let i = 0; i < list.length; i++) {
      const op = list[i];
      const elapsed = now - op.startTime;
      if (elapsed >= op.duration) continue;
      alive.push(op);
      keepAnimating = true;
      if (elapsed < 0) continue;
      const prog = elapsed / op.duration;
      const easeOut = 1 - Math.pow(1 - prog, 2.2);
      const fade = 1 - prog;
      const pt = gridToPixel(op.r, op.c);
      const catVfx = ITEM_VFX_REGISTRY[op.category] || ITEM_VFX_REGISTRY.chaos;

      ctx.save();
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, cell * (0.35 + easeOut * 1.95), 0, Math.PI * 2);
      ctx.strokeStyle = catVfx.stroke(0.90 * fade);
      ctx.lineWidth = Math.max(2.6, cell * 0.125 * fade);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(pt.x, pt.y, cell * (0.22 + easeOut * 1.48), 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(212, 160, 23, ${(0.96 * fade).toFixed(3)})`;
      ctx.lineWidth = Math.max(2.2, cell * 0.095 * fade);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(pt.x, pt.y, cell * (0.14 + easeOut * 1.05), 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(253, 230, 138, ${(0.92 * fade).toFixed(3)})`;
      ctx.lineWidth = Math.max(1.4, cell * 0.055 * fade);
      ctx.stroke();

      const sparkDist = cell * (0.32 + easeOut * 1.75);
      const sparkRad = Math.max(4.0, cell * 0.24 * (1 - prog * 0.35));
      for (let k = 0; k < 4; k++) {
        const ang = k * (Math.PI / 2) + prog * 0.32;
        const sx = pt.x + Math.cos(ang) * sparkDist;
        const sy = pt.y + Math.sin(ang) * sparkDist;
        drawOverclockSparkStar(ctx, sx, sy, sparkRad, fade);
      }
      ctx.restore();
    }
    return { list: alive, keepAnimating };
  }

  function renderOverclockFlashEffect(rc, flashUntil) {
    const { ctx, now, size } = rc;
    if (!flashUntil || now >= flashUntil) return false;
    const ratio = Math.max(0, Math.min(1, (flashUntil - now) / 600));
    const sweep = 1 - ratio;
    ctx.save();
    ctx.strokeStyle = `rgba(246, 211, 101, ${(0.30 * ratio).toFixed(3)})`;
    ctx.lineWidth = 4.5;
    ctx.strokeRect(2.25, 2.25, Math.max(0, size - 4.5), Math.max(0, size - 4.5));

    ctx.strokeStyle = `rgba(247, 215, 116, ${(0.98 * ratio).toFixed(3)})`;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(0.75, 0.75, Math.max(0, size - 1.5), Math.max(0, size - 1.5));

    const glintLen = size * 0.24;
    const travel = (size - glintLen) * sweep;
    ctx.lineCap = 'round';
    ctx.strokeStyle = `rgba(255, 251, 235, ${(0.96 * ratio).toFixed(3)})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(travel, 0.75);
    ctx.lineTo(travel + glintLen, 0.75);
    ctx.moveTo(size - 0.75, travel);
    ctx.lineTo(size - 0.75, travel + glintLen);
    ctx.moveTo(size - travel, size - 0.75);
    ctx.lineTo(size - travel - glintLen, size - 0.75);
    ctx.moveTo(0.75, size - travel);
    ctx.lineTo(0.75, size - travel - glintLen);
    ctx.stroke();
    ctx.restore();
    return true;
  }

  function isMobileViewport() {
    return typeof window !== 'undefined' && window.innerWidth <= 900;
  }

  function isMobileTouchUX() {
    if (typeof window === 'undefined') return false;
    if (window.innerWidth <= 900) return true;
    if (state.lastCanvasPointerType === 'touch') return true;
    return Boolean(typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches);
  }

  function isAlkkagiAimingState() {
    return Boolean(isHumanTurn() && !game.gameOver && game.pendingItem && game.pendingItem.type === 'alkkagi_flick');
  }

  function formatCellCoord(r, c) {
    if (!Number.isInteger(r) || !Number.isInteger(c)) return '-';
    const colLabel = String.fromCharCode(65 + c);
    const rowLabel = String(game.boardSize - r);
    return `${colLabel}${rowLabel}`;
  }

  function clearTouchPreview(skipRender = false) {
    const hadAny = Boolean(state.touchPreviewCell || state.alkkagiSlingshot);
    state.touchPreviewCell = null;
    state.alkkagiSlingshot = null;
    if (state.lastCanvasPointerType === 'touch') {
      state.hoverCell = null;
    }
    if (typeof updateMobileActionInfoBar === 'function') {
      updateMobileActionInfoBar();
    }
    if (hadAny && !skipRender) {
      requestRender();
    }
  }

  function updateSoundQuickButtons() {
    syncAudioUI();
  }

  function drawAlkkagiSlingshotGuide(ctx, now, cell, size) {
    const ss = state.alkkagiSlingshot;
    if (!ss || !ss.active || !isAlkkagiAimingState()) return false;
    const origin = ss.originCell
      ? gridToPixel(ss.originCell.r, ss.originCell.c)
      : { x: ss.startX, y: ss.startY };
    const power = Math.max(0, Math.min(1, ss.powerRatio || 0));
    const angle = ss.angleRad || 0;
    const guideLen = Math.max(cell * 1.1, cell * (1.2 + power * 4.4));
    const endX = origin.x + Math.cos(angle) * guideLen;
    const endY = origin.y + Math.sin(angle) * guideLen;
    const clampedEndX = Math.max(8, Math.min(size - 8, endX));
    const clampedEndY = Math.max(8, Math.min(size - 8, endY));

    const gaugeColor = power >= 0.72
      ? '#DC2626'
      : (power >= 0.38 ? '#EA580C' : '#16A34A');

    ctx.save();
    // 1. Pull handle line (finger drag tail)
    ctx.beginPath();
    ctx.moveTo(origin.x, origin.y);
    ctx.lineTo(ss.curX, ss.curY);
    ctx.strokeStyle = 'rgba(100, 116, 139, 0.55)';
    ctx.lineWidth = Math.max(1.6, cell * 0.06);
    ctx.setLineDash([4, 3]);
    ctx.stroke();
    ctx.setLineDash([]);

    // 2. Aiming trajectory guideline + arrowhead
    if (power >= 0.04) {
      ctx.beginPath();
      ctx.moveTo(origin.x, origin.y);
      ctx.lineTo(clampedEndX, clampedEndY);
      ctx.strokeStyle = gaugeColor;
      ctx.lineWidth = Math.max(2.6, cell * 0.11);
      ctx.lineCap = 'round';
      ctx.setLineDash([Math.max(5, cell * 0.2), Math.max(4, cell * 0.14)]);
      ctx.stroke();
      ctx.setLineDash([]);

      const headLen = Math.max(7, cell * 0.34);
      const a1 = angle + Math.PI * 0.82;
      const a2 = angle - Math.PI * 0.82;
      ctx.beginPath();
      ctx.moveTo(clampedEndX, clampedEndY);
      ctx.lineTo(clampedEndX + Math.cos(a1) * headLen, clampedEndY + Math.sin(a1) * headLen);
      ctx.moveTo(clampedEndX, clampedEndY);
      ctx.lineTo(clampedEndX + Math.cos(a2) * headLen, clampedEndY + Math.sin(a2) * headLen);
      ctx.strokeStyle = gaugeColor;
      ctx.lineWidth = Math.max(2.6, cell * 0.11);
      ctx.stroke();
    }

    // 3. Radial power gauge around origin
    const gaugeR = cell * 0.62;
    ctx.beginPath();
    ctx.arc(origin.x, origin.y, gaugeR, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.18)';
    ctx.lineWidth = Math.max(3, cell * 0.13);
    ctx.stroke();

    if (power > 0.01) {
      ctx.beginPath();
      ctx.arc(origin.x, origin.y, gaugeR, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * power);
      ctx.strokeStyle = gaugeColor;
      ctx.lineWidth = Math.max(3.4, cell * 0.14);
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    // 4. Power % badge
    const pct = Math.round(power * 100);
    const labelY = Math.max(18, origin.y - gaugeR - cell * 0.42);
    ctx.font = `800 ${Math.max(10, Math.round(cell * 0.34))}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = gaugeColor;
    ctx.fillText(`힘 ${pct}%`, origin.x, labelY);
    ctx.restore();
    return true;
  }

  function renderBoard(now = performance.now()) {
    const ctx = dom.canvas.getContext('2d');
    const size = state.cssSize;
    const dpr = state.dpr;
    const n = game.boardSize;
    const pad = state.padding;
    const cell = state.cellSize;
    const activePreviewCell = state.touchPreviewCell || state.hoverCell;
    const viewerColor = getViewerColor();
    const myViewerForced = game.getForcedTargetForPlayer
      ? game.getForcedTargetForPlayer(viewerColor)
      : (game.forcedTarget && game.forcedTarget.targetPlayer === viewerColor ? game.forcedTarget : null);
    const isForcedViewer = Boolean(
      viewerColor &&
      !isAIPlayer(viewerColor) &&
      game.isBalanceActive() &&
      !game.gameOver &&
      !game.pendingItem &&
      game.currentPlayer === viewerColor &&
      myViewerForced &&
      game.isInSafeZone(myViewerForced.r, myViewerForced.c)
    );
    const isItemCaster = Boolean(
      isHumanTurn() &&
      game.isBalanceActive() &&
      !game.gameOver &&
      game.pendingItem &&
      viewerColor === game.pendingItem.player &&
      !isAIPlayer(game.pendingItem.player)
    );

    if (
      state.overclockBaton &&
      (game.gameOver ||
        game.currentPlayer !== state.overclockBaton.player ||
        game.moveCount !== state.overclockBaton.moveCountAtSet)
    ) {
      state.overclockBaton = null;
    }

    syncBoardMetaCache(n);

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 1. Pastel Map Background -> 2. Impact Background VFX -> 3. Crisp Grid Lines & Star Points
    let keepAnimating = false;
    if (now < state.boardShakeUntil && !state.reduceMotion) {
      keepAnimating = true;
      const shakeDur = Math.max(60, state.boardShakeDuration || 120);
      const remainRatio = Math.max(0, Math.min(1, (state.boardShakeUntil - now) / shakeDur));
      const amp = (state.boardShakeAmp || 3.4) * remainRatio * remainRatio;
      ctx.translate(
        Math.sin(now * 0.16) * amp,
        Math.cos(now * 0.21) * amp
      );
    } else if (state.boardShakeAmp) {
      state.boardShakeAmp = 0;
    }

    const activeMapId = getActiveMapId();
    const activeTheme = getActiveMapTheme();
    const expectedWoodKey = `${size}_${dpr}_${n}_${activeMapId}`;
    if (state.woodKey !== expectedWoodKey) {
      state.woodCanvas = buildBoardBaseCanvas(
        size,
        dpr,
        n,
        pad,
        cell,
        game.getStarPoints(),
        { ...activeTheme, transparentBg: true }
      );
      state.woodKey = expectedWoodKey;
      state.hazardKey = '';
    }

    // Layer 1: Map Pastel Base Background
    ctx.fillStyle = activeTheme.bg;
    ctx.fillRect(0, 0, size, size);

    // Layer 2: Impact-then-fade Map Background VFX & Edge Vignetting (behind grid lines & stones)
    if (drawMapBackgroundVfx(ctx, now, size, pad, cell)) {
      keepAnimating = true;
    }

    // Layer 3: Crisp Omok Grid Lines, Frame, Coordinates & Star Points
    if (state.woodCanvas) {
      ctx.drawImage(state.woodCanvas, 0, 0, size, size);
    }

    // Layer 4 (Map Overlays): Dashed Forecasts, Soot Marks, Fog Zone, Lava Tiles
    if (drawMapBoardOverlays(ctx, now, pad, cell, n)) {
      keepAnimating = true;
    }

    // 4.5 Blind Magnetic Outer Zone Shade + Flowing Danger Boundary (cached offscreen + zero shadowBlur)
    if (game.isBalanceActive()) {
      const sz = game.safeZone;
      const hasShrunk =
        sz.minRow > 0 || sz.maxRow < n - 1 || sz.minCol > 0 || sz.maxCol < n - 1;
      const safeLeft = sz.minCol === 0 ? 0 : pad + (sz.minCol - 0.5) * cell;
      const safeRight = sz.maxCol === n - 1 ? size : pad + (sz.maxCol + 0.5) * cell;
      const safeTop = sz.minRow === 0 ? 0 : pad + (sz.minRow - 0.5) * cell;
      const safeBottom = sz.maxRow === n - 1 ? size : pad + (sz.maxRow + 0.5) * cell;

      if (hasShrunk) {
        const hazardKey = `${size}_${dpr}_${sz.minRow}_${sz.maxRow}_${sz.minCol}_${sz.maxCol}`;
        if (state.hazardKey !== hazardKey) {
          state.hazardCanvas = buildHazardCanvas(size, dpr, sz, n, pad, cell);
          state.hazardKey = hazardKey;
        }
        if (state.hazardCanvas) {
          ctx.drawImage(state.hazardCanvas, 0, 0, size, size);
        }

        // Subtle flowing electric barrier dashes along shrunk walls
        keepAnimating = true;
        const pulse = 0.5 + 0.5 * Math.sin(now * 0.008);
        ctx.save();
        ctx.setLineDash([Math.max(6, cell * 0.24), Math.max(5, cell * 0.18)]);
        ctx.lineDashOffset = -(now * 0.028) % 28;
        ctx.strokeStyle = `rgba(254, 202, 202, ${(0.48 + 0.38 * pulse).toFixed(3)})`;
        ctx.lineWidth = Math.max(1.5, cell * 0.055);
        ctx.beginPath();
        if (sz.minRow > 0) {
          ctx.moveTo(safeLeft, safeTop);
          ctx.lineTo(safeRight, safeTop);
        }
        if (sz.maxRow < n - 1) {
          ctx.moveTo(safeLeft, safeBottom);
          ctx.lineTo(safeRight, safeBottom);
        }
        if (sz.minCol > 0) {
          ctx.moveTo(safeLeft, safeTop);
          ctx.lineTo(safeLeft, safeBottom);
        }
        if (sz.maxCol < n - 1) {
          ctx.moveTo(safeRight, safeTop);
          ctx.lineTo(safeRight, safeBottom);
        }
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        if (now < state.shrinkFlashUntil) {
          keepAnimating = true;
          const flashRatio = Math.max(0, Math.min(1, (state.shrinkFlashUntil - now) / 950));

          ctx.save();
          ctx.beginPath();
          ctx.rect(0, 0, size, size);
          ctx.rect(safeLeft, safeTop, safeRight - safeLeft, safeBottom - safeTop);
          ctx.clip('evenodd');
          ctx.fillStyle = `rgba(220, 38, 38, ${(0.36 * flashRatio).toFixed(3)})`;
          ctx.fillRect(0, 0, size, size);
          ctx.restore();

          if (state.lastShrunkSide) {
            ctx.save();
            ctx.lineCap = 'round';
            ctx.beginPath();
            if (state.lastShrunkSide === 'top' && sz.minRow > 0) {
              ctx.moveTo(safeLeft, safeTop);
              ctx.lineTo(safeRight, safeTop);
            } else if (state.lastShrunkSide === 'bottom' && sz.maxRow < n - 1) {
              ctx.moveTo(safeLeft, safeBottom);
              ctx.lineTo(safeRight, safeBottom);
            } else if (state.lastShrunkSide === 'left' && sz.minCol > 0) {
              ctx.moveTo(safeLeft, safeTop);
              ctx.lineTo(safeLeft, safeBottom);
            } else if (state.lastShrunkSide === 'right' && sz.maxCol < n - 1) {
              ctx.moveTo(safeRight, safeTop);
              ctx.lineTo(safeRight, safeBottom);
            }
            ctx.strokeStyle = `rgba(220, 38, 38, ${(0.52 * flashRatio).toFixed(3)})`;
            ctx.lineWidth = Math.max(8, cell * 0.36);
            ctx.stroke();

            ctx.strokeStyle = `rgba(251, 146, 60, ${(0.88 * flashRatio).toFixed(3)})`;
            ctx.lineWidth = Math.max(4, cell * 0.18);
            ctx.stroke();

            ctx.strokeStyle = `rgba(254, 249, 195, ${(0.96 * flashRatio).toFixed(3)})`;
            ctx.lineWidth = Math.max(1.8, cell * 0.07);
            ctx.stroke();
            ctx.restore();
          }
        }
      }

      // Imminent shrink warning perimeter pulse (when turnsUntilShrink <= 3)
      if (!game.gameOver && game.turnsUntilShrink !== null && game.turnsUntilShrink <= 3) {
        keepAnimating = true;
        const urgent = game.turnsUntilShrink === 1;
        const warnPulse = 0.5 + 0.5 * Math.sin(now * (urgent ? 0.016 : 0.008));
        const warnLeft = pad + (sz.minCol - 0.48) * cell;
        const warnRight = pad + (sz.maxCol + 0.48) * cell;
        const warnTop = pad + (sz.minRow - 0.48) * cell;
        const warnBottom = pad + (sz.maxRow + 0.48) * cell;
        ctx.save();
        ctx.strokeStyle = urgent
          ? `rgba(220, 38, 38, ${(0.42 + 0.44 * warnPulse).toFixed(3)})`
          : `rgba(234, 88, 12, ${(0.28 + 0.32 * warnPulse).toFixed(3)})`;
        ctx.lineWidth = Math.max(urgent ? 2.4 : 1.7, cell * (urgent ? 0.09 : 0.06));
        ctx.setLineDash([Math.max(5, cell * 0.2), Math.max(4, cell * 0.14)]);
        ctx.strokeRect(warnLeft, warnTop, warnRight - warnLeft, warnBottom - warnTop);
        ctx.setLineDash([]);
        ctx.restore();
      }
    }

    // 4.6 Central 3x3 Rotating Gear Guide
    const isGearAnimActive = Boolean(
      state.gearAnim && now - state.gearAnim.startTime < state.gearAnim.duration
    );
    if (game.isBalanceActive() && !isGearAnimActive) {
      const gc = game.getGearCenter();
      if (gc) {
        const cPt = gridToPixel(gc.r, gc.c);
        const halfGear = cell * 1.5;
        const gLeft = cPt.x - halfGear;
        const gTop = cPt.y - halfGear;
        const gSize = cell * 3;
        const arm = Math.max(5, cell * 0.34);

        ctx.save();
        ctx.fillStyle = 'rgba(245, 176, 65, 0.08)';
        ctx.fillRect(gLeft, gTop, gSize, gSize);

        ctx.strokeStyle = 'rgba(201, 106, 27, 0.42)';
        ctx.lineWidth = Math.max(1.3, cell * 0.055);
        ctx.setLineDash([Math.max(3, cell * 0.14), Math.max(3, cell * 0.12)]);
        ctx.strokeRect(gLeft, gTop, gSize, gSize);
        ctx.setLineDash([]);

        drawGearBrackets(
          ctx,
          gLeft,
          gTop,
          gSize,
          arm,
          'rgba(201, 106, 27, 0.78)',
          Math.max(1.8, cell * 0.075)
        );

        // Subtle center gear emblem when center cell is empty
        if (game.board[gc.r][gc.c] === EMPTY) {
          drawCenterGearEmblem(ctx, cPt.x, cPt.y, cell);
        }
        ctx.restore();
      }
    }

    // 4.65 Burned Cells (화염 장판 코랄 레드 / 방패 돌 균열 잔해 슬레이트)
    if (game.isBalanceActive() && game.burnedCells && game.burnedCells.length > 0) {
      keepAnimating = true;
      const flicker = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(now * 0.014));
      const boxSize = cell * 0.84;
      const halfBox = boxSize / 2;
      const fFont = Math.max(9, Math.round(cell * 0.34));
      const tFont = Math.max(8, Math.round(cell * 0.27));

      for (let i = 0; i < game.burnedCells.length; i++) {
        const bc = game.burnedCells[i];
        if (!game.isInSafeZone(bc.r, bc.c)) continue;
        const pt = gridToPixel(bc.r, bc.c);

        ctx.save();
        if (bc.kind === 'crack') {
          ctx.fillStyle = 'rgba(236, 242, 249, 0.90)';
          ctx.strokeStyle = 'rgba(71, 85, 105, 0.78)';
          ctx.lineWidth = Math.max(1.5, cell * 0.06);
          ctx.fillRect(pt.x - halfBox, pt.y - halfBox, boxSize, boxSize);
          ctx.strokeRect(pt.x - halfBox, pt.y - halfBox, boxSize, boxSize);

          // Cracked fracture lines
          ctx.beginPath();
          ctx.moveTo(pt.x - halfBox * 0.7, pt.y - halfBox * 0.65);
          ctx.lineTo(pt.x - cell * 0.05, pt.y - cell * 0.08);
          ctx.lineTo(pt.x + halfBox * 0.58, pt.y + halfBox * 0.55);
          ctx.moveTo(pt.x + halfBox * 0.55, pt.y - halfBox * 0.58);
          ctx.lineTo(pt.x + cell * 0.03, pt.y - cell * 0.02);
          ctx.lineTo(pt.x - halfBox * 0.52, pt.y + halfBox * 0.52);
          ctx.strokeStyle = 'rgba(71, 85, 105, 0.52)';
          ctx.lineWidth = Math.max(1.2, cell * 0.045);
          ctx.stroke();

          const cFont = Math.max(8, Math.round(cell * 0.24));
          ctx.font = `700 ${cFont}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#334155';
          ctx.fillText('균열', pt.x, pt.y - cell * 0.05);

          ctx.font = `800 ${tFont}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
          ctx.fillStyle = '#1E293B';
          ctx.fillText(String(bc.turnsLeft), pt.x + cell * 0.24, pt.y + cell * 0.24);
          ctx.restore();
          continue;
        }

        ctx.fillStyle = bc.overclocked
          ? `rgba(255, 245, 230, ${0.74 + 0.2 * flicker})`
          : `rgba(255, 240, 240, ${0.72 + 0.22 * flicker})`;
        ctx.strokeStyle = `rgba(214, 69, 69, ${0.65 + 0.3 * flicker})`;
        ctx.lineWidth = Math.max(1.5, cell * 0.065);
        ctx.fillRect(pt.x - halfBox, pt.y - halfBox, boxSize, boxSize);
        ctx.strokeRect(pt.x - halfBox, pt.y - halfBox, boxSize, boxSize);

        if (bc.overclocked) {
          const innerHalf = halfBox * 0.84;
          ctx.strokeStyle = `rgba(212, 160, 23, ${0.58 + 0.3 * flicker})`;
          ctx.lineWidth = Math.max(1.1, cell * 0.04);
          ctx.strokeRect(pt.x - innerHalf, pt.y - innerHalf, innerHalf * 2, innerHalf * 2);
        }

        // Flickering pastel coral flame dots inside cell
        const emberOffset = Math.sin(now * 0.018 + i * 1.7) * (cell * 0.08);
        ctx.beginPath();
        ctx.arc(pt.x - cell * 0.16, pt.y - cell * 0.18 + emberOffset, Math.max(1.5, cell * 0.055), 0, Math.PI * 2);
        ctx.arc(pt.x + cell * 0.18, pt.y - cell * 0.12 - emberOffset, Math.max(1.4, cell * 0.048), 0, Math.PI * 2);
        ctx.fillStyle = bc.overclocked
          ? `rgba(212, 160, 23, ${0.65 * flicker})`
          : `rgba(214, 69, 69, ${0.55 * flicker})`;
        ctx.fill();

        ctx.font = `700 ${fFont}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#D64545';
        ctx.fillText('🔥', pt.x, pt.y - cell * 0.04);

        ctx.font = `800 ${tFont}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
        ctx.fillStyle = '#B82E2E';
        ctx.fillText(String(bc.turnsLeft), pt.x + cell * 0.24, pt.y + cell * 0.24);
        ctx.restore();
      }
    }

    // 4.7 Barriers (3x3 봉인 - 파스텔 스카이블루 / 오버클럭 골드 프레임) & Forced Targets (강제 착수)
    if (game.isBalanceActive() && !game.gameOver) {
      if (game.barriers && game.barriers.length > 0) {
        const boxSize = cell * 0.80;
        const halfBox = boxSize / 2;
        const bFont = Math.max(8, Math.round(cell * 0.26));
        const tFont = Math.max(7, Math.round(cell * 0.24));

        for (let i = 0; i < game.barriers.length; i++) {
          const b = game.barriers[i];
          if (!game.isInSafeZone(b.r, b.c)) continue;
          const pt = gridToPixel(b.r, b.c);

          ctx.save();
          ctx.fillStyle = b.overclocked ? 'rgba(255, 250, 235, 0.92)' : 'rgba(237, 245, 255, 0.88)';
          ctx.strokeStyle = b.overclocked ? 'rgba(212, 160, 23, 0.96)' : 'rgba(43, 108, 176, 0.78)';
          ctx.lineWidth = Math.max(b.overclocked ? 1.8 : 1.4, cell * (b.overclocked ? 0.068 : 0.06));
          ctx.fillRect(pt.x - halfBox, pt.y - halfBox, boxSize, boxSize);
          ctx.strokeRect(pt.x - halfBox, pt.y - halfBox, boxSize, boxSize);

          if (b.overclocked) {
            const gHalf = halfBox * 0.80;
            ctx.strokeStyle = 'rgba(245, 190, 50, 0.95)';
            ctx.lineWidth = Math.max(1.2, cell * 0.044);
            ctx.strokeRect(pt.x - gHalf, pt.y - gHalf, gHalf * 2, gHalf * 2);
          }

          ctx.font = `700 ${bFont}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = b.overclocked ? '#92400E' : '#2B6CB0';
          ctx.fillText('봉인', pt.x, pt.y - (typeof b.turnsLeft === 'number' ? cell * 0.06 : 0));

          if (typeof b.turnsLeft === 'number') {
            ctx.font = `800 ${tFont}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
            ctx.fillStyle = b.overclocked ? '#B45309' : '#1E4E8C';
            ctx.fillText(b.overclocked ? `${b.turnsLeft}✦` : String(b.turnsLeft), pt.x + cell * 0.21, pt.y + cell * 0.24);
          }
          ctx.restore();
        }
      }

      // 4.7b Sanctuaries (성역 선포 보호 구역 · 오버클럭 이중 황금 실선)
      if (game.sanctuaries && game.sanctuaries.length > 0) {
        const boxSize = cell * 0.90;
        const halfBox = boxSize / 2;
        const innerSize = cell * 0.76;
        const halfInner = innerSize / 2;
        const tFont = Math.max(7, Math.round(cell * 0.21));
        for (let i = 0; i < game.sanctuaries.length; i++) {
          const san = game.sanctuaries[i];
          if (!game.isInSafeZone(san.r, san.c)) continue;
          const pt = gridToPixel(san.r, san.c);
          ctx.save();
          ctx.setLineDash([]);
          ctx.fillStyle = san.overclocked ? 'rgba(254, 249, 195, 0.44)' : 'rgba(209, 250, 229, 0.42)';
          ctx.strokeStyle = san.overclocked ? 'rgba(212, 160, 23, 0.95)' : 'rgba(16, 185, 129, 0.72)';
          ctx.lineWidth = Math.max(san.overclocked ? 1.8 : 1.3, cell * (san.overclocked ? 0.064 : 0.05));
          ctx.fillRect(pt.x - halfBox, pt.y - halfBox, boxSize, boxSize);
          ctx.strokeRect(pt.x - halfBox, pt.y - halfBox, boxSize, boxSize);
          ctx.strokeStyle = san.overclocked ? 'rgba(245, 178, 35, 0.94)' : 'rgba(245, 158, 11, 0.45)';
          ctx.lineWidth = san.overclocked ? Math.max(1.25, cell * 0.044) : 1;
          ctx.strokeRect(pt.x - halfInner, pt.y - halfInner, innerSize, innerSize);
          if (typeof san.turnsLeft === 'number') {
            ctx.font = `800 ${tFont}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
            ctx.textAlign = 'right';
            ctx.textBaseline = 'bottom';
            ctx.fillStyle = san.overclocked ? '#B45309' : '#0F766E';
            ctx.fillText(san.overclocked ? `⛪${san.turnsLeft}✦` : `⛪${san.turnsLeft}`, pt.x + halfBox - 2, pt.y + halfBox - 1);
          }
          ctx.restore();
        }
      }

      // 4.7c Owner Exclusive Zones (절대 영토 / 십자 섬멸포 전용 착수 구역)
      if (game.ownerZones && game.ownerZones.length > 0) {
        const boxSize = cell * 0.84;
        const halfBox = boxSize / 2;
        const innerSize = cell * 0.7;
        const halfInner = innerSize / 2;
        const oFont = Math.max(7, Math.round(cell * 0.22));
        const OWNER_ZONE_THEME = {
          [BLACK]: {
            fill: 'rgba(51, 65, 85, 0.24)',
            stroke: 'rgba(15, 23, 42, 0.88)',
            text: '#0F172A'
          },
          [WHITE]: {
            fill: 'rgba(255, 255, 255, 0.86)',
            stroke: 'rgba(71, 85, 105, 0.92)',
            text: '#334155'
          },
          [BLUE]: {
            fill: 'rgba(191, 219, 254, 0.76)',
            stroke: 'rgba(37, 99, 235, 0.9)',
            text: '#1D4ED8'
          }
        };
        for (let i = 0; i < game.ownerZones.length; i++) {
          const oz = game.ownerZones[i];
          if (!game.isInSafeZone(oz.r, oz.c) || game.board[oz.r][oz.c] !== EMPTY) continue;
          const pt = gridToPixel(oz.r, oz.c);
          const pMeta = PLAYER_META[oz.owner];
          const theme = OWNER_ZONE_THEME[oz.owner] || OWNER_ZONE_THEME[BLACK];
          ctx.save();
          ctx.fillStyle = theme.fill;
          ctx.strokeStyle = theme.stroke;
          ctx.lineWidth = Math.max(1.5, cell * 0.06);
          ctx.setLineDash([Math.max(3, cell * 0.12), Math.max(2, cell * 0.08)]);
          ctx.fillRect(pt.x - halfBox, pt.y - halfBox, boxSize, boxSize);
          ctx.strokeRect(pt.x - halfBox, pt.y - halfBox, boxSize, boxSize);
          ctx.setLineDash([]);
          ctx.font = `800 ${oFont}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = theme.text;
          ctx.fillText(`${pMeta ? pMeta.short : ''}전용`, pt.x, pt.y - cell * 0.08);
          ctx.fillText(String(oz.turnsLeft), pt.x, pt.y + cell * 0.18);
          ctx.restore();
        }
      }

      // 4.7d Landmines (Owner-only visible transparent mines)
      if (game.mines && game.mines.length > 0 && viewerColor) {
        const mR = cell * 0.34;
        const mFont = Math.max(8, Math.round(cell * 0.26));
        for (let i = 0; i < game.mines.length; i++) {
          const m = game.mines[i];
          if (m.owner !== viewerColor || !game.isInSafeZone(m.r, m.c) || game.board[m.r][m.c] !== EMPTY) continue;
          const pt = gridToPixel(m.r, m.c);
          ctx.save();
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, mR, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(201, 106, 27, 0.18)';
          ctx.fill();
          ctx.setLineDash([3, 3]);
          ctx.strokeStyle = 'rgba(201, 106, 27, 0.85)';
          ctx.lineWidth = Math.max(1.4, cell * 0.055);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.font = `700 ${mFont}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#9A4A0A';
          ctx.fillText(`🧨${m.turnsLeft}`, pt.x, pt.y + 0.5);
          ctx.restore();
        }
      }

      // 4.7e Imminent Bomb Blast Zone Preview (turnsLeft <= 1)
      if (game.bombs && game.bombs.length > 0) {
        const imminentBombs = game.bombs.filter((b) => game.isInSafeZone(b.r, b.c) && b.turnsLeft <= 1);
        if (imminentBombs.length > 0) {
          keepAnimating = true;
          const pulse = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(now * 0.014));
          const warnPad = cell * 0.46;
          for (let i = 0; i < imminentBombs.length; i++) {
            const b = imminentBombs[i];
            const cells = typeof game.getAreaCells === 'function'
              ? game.getAreaCells(b.r, b.c, b.areaSize || 3)
              : [];
            if (cells.length === 0) continue;
            ctx.save();
            ctx.fillStyle = `rgba(239, 68, 68, ${(0.13 + 0.11 * pulse).toFixed(3)})`;
            let minR = cells[0].r;
            let maxR = cells[0].r;
            let minC = cells[0].c;
            let maxC = cells[0].c;
            for (let j = 0; j < cells.length; j++) {
              const cellItem = cells[j];
              if (cellItem.r < minR) minR = cellItem.r;
              if (cellItem.r > maxR) maxR = cellItem.r;
              if (cellItem.c < minC) minC = cellItem.c;
              if (cellItem.c > maxC) maxC = cellItem.c;
              const cellPt = gridToPixel(cellItem.r, cellItem.c);
              ctx.fillRect(cellPt.x - warnPad, cellPt.y - warnPad, warnPad * 2, warnPad * 2);
            }
            const tl = gridToPixel(minR, minC);
            const br = gridToPixel(maxR, maxC);
            const isOcBomb = Boolean(b.overclocked || (b.areaSize || 3) >= 4);
            const bx0 = tl.x - warnPad;
            const by0 = tl.y - warnPad;
            const bw = (br.x - tl.x) + warnPad * 2;
            const bh = (br.y - tl.y) + warnPad * 2;
            ctx.setLineDash([Math.max(4, cell * 0.16), Math.max(3, cell * 0.1)]);
            ctx.lineDashOffset = -(now * 0.025);
            if (isOcBomb) {
              ctx.strokeStyle = `rgba(212, 160, 23, ${(0.82 + 0.18 * pulse).toFixed(3)})`;
              ctx.lineWidth = Math.max(2.4, cell * 0.085);
              ctx.strokeRect(bx0 - 1.5, by0 - 1.5, bw + 3, bh + 3);
            }
            ctx.strokeStyle = `rgba(220, 38, 38, ${(0.62 + 0.32 * pulse).toFixed(3)})`;
            ctx.lineWidth = Math.max(1.8, cell * 0.068);
            ctx.strokeRect(bx0, by0, bw, bh);
            ctx.setLineDash([]);
            ctx.lineDashOffset = 0;
            if (isOcBomb) {
              const pW = Math.max(28, cell * 0.96);
              const pH = Math.max(12, cell * 0.36);
              ctx.fillStyle = '#FFFBEB';
              ctx.strokeStyle = '#D4A017';
              ctx.lineWidth = 1.2;
              ctx.beginPath();
              ctx.roundRect(bx0 + 2, by0 - pH * 0.52, pW, pH, pH * 0.45);
              ctx.fill();
              ctx.stroke();
              ctx.font = `800 ${Math.max(7, Math.round(cell * 0.22))}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillStyle = '#B45309';
              ctx.fillText(`⚡${b.areaSize || 4}×${b.areaSize || 4}`, bx0 + 2 + pW * 0.5, by0 + 0.5);
            }
            ctx.restore();
          }
        }
      }

      const activeForcedList = (Array.isArray(game.forcedTargets) && game.forcedTargets.length > 0)
        ? game.forcedTargets.filter((ft) => game.isInSafeZone(ft.r, ft.c))
        : (game.forcedTarget && game.isInSafeZone(game.forcedTarget.r, game.forcedTarget.c) ? [game.forcedTarget] : []);

      if (activeForcedList.length > 0) {
        keepAnimating = true;
        const pulse = 0.65 + 0.35 * (0.5 + 0.5 * Math.sin(now * 0.011));
        const ringR = cell * 0.4;
        const ftFont = Math.max(8, Math.round(cell * 0.28));

        if (isForcedViewer && myViewerForced) {
          const pt = gridToPixel(myViewerForced.r, myViewerForced.c);
          const sz = game.safeZone;
          const szLeft = sz.minCol === 0 ? 0 : pad + (sz.minCol - 0.5) * cell;
          const szRight = sz.maxCol === n - 1 ? size : pad + (sz.maxCol + 0.5) * cell;
          const szTop = sz.minRow === 0 ? 0 : pad + (sz.minRow - 0.5) * cell;
          const szBottom = sz.maxRow === n - 1 ? size : pad + (sz.maxRow + 0.5) * cell;

          ctx.save();
          ctx.beginPath();
          ctx.rect(szLeft, szTop, szRight - szLeft, szBottom - szTop);
          ctx.moveTo(pt.x + cell * 0.52, pt.y);
          ctx.arc(pt.x, pt.y, cell * 0.52, 0, Math.PI * 2);
          ctx.clip('evenodd');
          ctx.fillStyle = 'rgba(10, 6, 4, 0.54)';
          ctx.fillRect(szLeft, szTop, szRight - szLeft, szBottom - szTop);
          ctx.restore();

          ctx.save();
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, ringR * (1.28 + (1 - pulse) * 0.28), 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(255, 212, 72, ${0.95 * pulse})`;
          ctx.lineWidth = Math.max(2.4, cell * 0.11);
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(pt.x, pt.y, ringR * 0.94, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255, 58, 92, ${0.28 * pulse})`;
          ctx.fill();
          ctx.strokeStyle = `rgba(255, 64, 92, ${0.98 * pulse})`;
          ctx.lineWidth = Math.max(2, cell * 0.09);
          ctx.stroke();

          if (myViewerForced.overclocked) {
            drawCoralGoldTargetBrackets(ctx, pt.x, pt.y, cell * 0.48, cell, pulse);
          }

          ctx.font = `800 ${myViewerForced.overclocked ? Math.max(7, Math.round(cell * 0.23)) : ftFont}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#fff5d6';
          ctx.fillText(myViewerForced.overclocked ? `${myViewerForced.order || 1}지목` : '지목', pt.x, pt.y + 0.5);
          ctx.restore();
        }

        for (let fi = 0; fi < activeForcedList.length; fi++) {
          const ft = activeForcedList[fi];
          if (isForcedViewer && myViewerForced && ft.r === myViewerForced.r && ft.c === myViewerForced.c) {
            continue;
          }
          const pt = gridToPixel(ft.r, ft.c);
          const pMeta = PLAYER_META[ft.targetPlayer];
          const label = ft.overclocked ? String(ft.order || (fi + 1)) : (pMeta ? pMeta.short : '지목');
          ctx.save();
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, ringR * 0.84, 0, Math.PI * 2);
          ctx.fillStyle = ft.overclocked
            ? `rgba(212, 160, 23, ${0.24 * pulse})`
            : `rgba(214, 69, 69, ${0.16 * pulse})`;
          ctx.fill();
          ctx.strokeStyle = ft.overclocked
            ? `rgba(212, 160, 23, ${0.95 * pulse})`
            : `rgba(214, 69, 69, ${0.75 * pulse})`;
          ctx.lineWidth = Math.max(1.6, cell * 0.065);
          ctx.stroke();

          if (ft.overclocked) {
            drawCoralGoldTargetBrackets(ctx, pt.x, pt.y, ringR * 0.98, cell, pulse);
          }

          ctx.font = `800 ${Math.max(8, Math.round(cell * 0.26))}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = ft.overclocked ? '#9A3412' : '#B82E2E';
          ctx.fillText(label, pt.x, pt.y + 0.5);
          ctx.restore();
        }
      }
    }

    // 4.8 Special Board Items (?) with 80% semi-transparent gold circle & 420ms sky-drop
    if (game.isBalanceActive() && game.boardItems && game.boardItems.length > 0) {
      const qFont = Math.max(11, Math.round(cell * 0.48));
      const itemR = cell * 0.37;

      for (let i = 0; i < game.boardItems.length; i++) {
        const item = game.boardItems[i];
        if (!game.isInSafeZone(item.r, item.c)) continue;
        const pt = gridToPixel(item.r, item.c);

        let dropOffsetY = 0;
        let itemScale = 1;
        const anim = state.itemAnims.get(item.id);
        if (anim) {
          const elapsed = now - anim.startTime;
          if (elapsed < anim.duration) {
            keepAnimating = true;
            const prog = elapsed / anim.duration;
            const easeOut = 1 - Math.pow(1 - prog, 3);
            dropOffsetY = -cell * 2.0 * (1 - easeOut);
            itemScale = 1.18 - 0.18 * easeOut;
          } else {
            state.itemAnims.delete(item.id);
          }
        }

        ctx.save();
        // Grounded shadow
        ctx.beginPath();
        const shadowScale = Math.max(0.55, 1 + dropOffsetY / (cell * 4));
        ctx.arc(pt.x + itemR * 0.08, pt.y + itemR * 0.14, itemR * 0.96 * shadowScale, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(25, 12, 0, ${0.28 * shadowScale})`;
        ctx.fill();

        ctx.translate(pt.x, pt.y + dropOffsetY);
        ctx.scale(itemScale, itemScale);

        ctx.beginPath();
        ctx.arc(0, 0, itemR, 0, Math.PI * 2);
        ctx.fillStyle = item.isPandora ? 'rgba(139, 92, 246, 0.88)' : 'rgba(245, 176, 65, 0.85)';
        ctx.fill();
        ctx.lineWidth = Math.max(1.5, cell * 0.065);
        ctx.strokeStyle = '#FFFFFF';
        ctx.stroke();

        ctx.font = `800 ${qFont}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText('?', 0, 1);
        ctx.restore();
      }
    }

    // 4.8b Guardian 4x4 Protection Zones, Spreading Embers & Mimic Boxes (Ground Layer)
    if (game.isBalanceActive()) {
      if (Array.isArray(game.guardianZones) && game.guardianZones.length > 0) {
        const gPulse = 0.5 + 0.5 * Math.sin(now * 0.005);
        for (let i = 0; i < game.guardianZones.length; i++) {
          const gz = game.guardianZones[i];
          if (!gz || !game.isInSafeZone(gz.r, gz.c)) continue;
          const tl = gridToPixel(gz.minRow, gz.minCol);
          const br = gridToPixel(gz.maxRow, gz.maxCol);
          const padHalf = cell * 0.46;
          const rx = tl.x - padHalf;
          const ry = tl.y - padHalf;
          const rw = (br.x - tl.x) + padHalf * 2;
          const rh = (br.y - tl.y) + padHalf * 2;
          const pTheme = PLAYER_THEME_COLORS[gz.owner] || PLAYER_THEME_COLORS[BLACK];
          ctx.save();
          ctx.fillStyle = gz.overclocked
            ? `rgba(212, 160, 23, ${(0.08 + 0.04 * gPulse).toFixed(3)})`
            : `rgba(56, 189, 248, ${(0.09 + 0.04 * gPulse).toFixed(3)})`;
          ctx.fillRect(rx, ry, rw, rh);
          ctx.setLineDash([Math.max(4, cell * 0.16), Math.max(3, cell * 0.11)]);
          ctx.strokeStyle = gz.overclocked
            ? `rgba(212, 160, 23, ${(0.72 + 0.22 * gPulse).toFixed(3)})`
            : pTheme.rgba(0.58 + 0.22 * gPulse);
          ctx.lineWidth = Math.max(1.8, cell * 0.068);
          ctx.strokeRect(rx, ry, rw, rh);
          ctx.setLineDash([]);
          ctx.restore();
        }
      }

      if (Array.isArray(game.embers) && game.embers.length > 0) {
        keepAnimating = true;
        const flick = 0.5 + 0.5 * Math.sin(now * 0.018);
        for (let i = 0; i < game.embers.length; i++) {
          const em = game.embers[i];
          if (!em || !game.isInSafeZone(em.r, em.c)) continue;
          const pt = gridToPixel(em.r, em.c);
          const eR = cell * (0.34 + 0.04 * flick);
          ctx.save();
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, eR, 0, Math.PI * 2);
          ctx.fillStyle = em.overclocked
            ? `rgba(234, 88, 12, ${(0.28 + 0.14 * flick).toFixed(3)})`
            : `rgba(249, 115, 22, ${(0.24 + 0.12 * flick).toFixed(3)})`;
          ctx.fill();
          ctx.strokeStyle = em.overclocked ? '#D4A017' : '#EA580C';
          ctx.lineWidth = Math.max(1.5, cell * 0.06);
          ctx.stroke();

          for (let k = 0; k < 4; k++) {
            const ang = now * 0.004 + k * (Math.PI / 2);
            const fx = pt.x + Math.cos(ang) * cell * 0.24;
            const fy = pt.y + Math.sin(ang) * cell * 0.20 - Math.abs(Math.sin(now * 0.01 + k)) * cell * 0.10;
            ctx.beginPath();
            ctx.arc(fx, fy, Math.max(1.8, cell * 0.07), 0, Math.PI * 2);
            ctx.fillStyle = k % 2 === 0 ? '#FDE047' : '#FB923C';
            ctx.fill();
          }

          ctx.font = `800 ${Math.max(8, Math.round(cell * 0.27))}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#9A3412';
          ctx.fillText(`🔥${em.turnsLeft}`, pt.x, pt.y + 0.5);
          ctx.restore();
        }
      }

      if (Array.isArray(game.mimicBoxes) && game.mimicBoxes.length > 0) {
        const qFont = Math.max(11, Math.round(cell * 0.46));
        const itemR = cell * 0.37;
        for (let i = 0; i < game.mimicBoxes.length; i++) {
          const mb = game.mimicBoxes[i];
          if (!mb || !game.isInSafeZone(mb.r, mb.c)) continue;
          const pt = gridToPixel(mb.r, mb.c);
          const isOwnerView = Boolean(viewerColor && mb.owner === viewerColor);
          ctx.save();
          ctx.beginPath();
          ctx.arc(pt.x + itemR * 0.08, pt.y + itemR * 0.14, itemR * 0.96, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(25, 12, 0, 0.28)';
          ctx.fill();

          ctx.beginPath();
          ctx.arc(pt.x, pt.y, itemR, 0, Math.PI * 2);
          if (isOwnerView) {
            ctx.fillStyle = mb.overclocked ? 'rgba(124, 58, 237, 0.88)' : 'rgba(147, 51, 234, 0.84)';
            ctx.fill();
            ctx.lineWidth = Math.max(2.0, cell * 0.08);
            ctx.strokeStyle = mb.overclocked ? '#FDE047' : '#E9D5FF';
            ctx.stroke();

            ctx.font = `800 ${Math.max(9, Math.round(cell * 0.34))}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = '#FFFFFF';
            ctx.fillText('👾', pt.x, pt.y - cell * 0.04);

            const tFont = Math.max(7, Math.round(cell * 0.21));
            ctx.font = `800 ${tFont}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
            ctx.fillStyle = '#FEF08A';
            ctx.fillText(String(mb.turnsLeft), pt.x + itemR * 0.65, pt.y + itemR * 0.65);
          } else {
            // Indistinguishable standard '?' box for non-owners in local mode
            ctx.fillStyle = 'rgba(245, 176, 65, 0.85)';
            ctx.fill();
            ctx.lineWidth = Math.max(1.5, cell * 0.065);
            ctx.strokeStyle = '#FFFFFF';
            ctx.stroke();
            ctx.font = `800 ${qFont}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = '#FFFFFF';
            ctx.fillText('?', pt.x, pt.y + 1);
          }
          ctx.restore();
        }
      }
    }

    // 4.8c Ice Slide Frost Trail Tiles (iceTrailAnims)
    if (Array.isArray(state.iceTrailAnims) && state.iceTrailAnims.length > 0) {
      const nextIce = [];
      for (let i = 0; i < state.iceTrailAnims.length; i++) {
        const it = state.iceTrailAnims[i];
        const elapsed = now - it.startTime;
        if (elapsed >= it.duration) continue;
        keepAnimating = true;
        nextIce.push(it);
        const prog = Math.max(0, Math.min(1, elapsed / it.duration));
        const alpha = prog < 0.2 ? (prog / 0.2) : Math.pow(1 - (prog - 0.2) / 0.8, 1.5);
        const path = Array.isArray(it.path) ? it.path : [];
        const tileBox = cell * 0.82;
        ctx.save();
        for (let k = 0; k < path.length; k++) {
          const pp = gridToPixel(path[k].r, path[k].c);
          ctx.fillStyle = it.overclocked
            ? `rgba(125, 211, 252, ${(0.38 * alpha).toFixed(3)})`
            : `rgba(186, 230, 253, ${(0.42 * alpha).toFixed(3)})`;
          ctx.fillRect(pp.x - tileBox / 2, pp.y - tileBox / 2, tileBox, tileBox);
          ctx.strokeStyle = it.overclocked
            ? `rgba(212, 160, 23, ${(0.65 * alpha).toFixed(3)})`
            : `rgba(56, 189, 248, ${(0.72 * alpha).toFixed(3)})`;
          ctx.lineWidth = Math.max(1.2, cell * 0.05);
          ctx.strokeRect(pp.x - tileBox / 2, pp.y - tileBox / 2, tileBox, tileBox);
          // Frost crystal cross glint
          const cR = cell * 0.14;
          ctx.beginPath();
          ctx.moveTo(pp.x - cR, pp.y);
          ctx.lineTo(pp.x + cR, pp.y);
          ctx.moveTo(pp.x, pp.y - cR);
          ctx.lineTo(pp.x, pp.y + cR);
          ctx.strokeStyle = `rgba(255, 255, 255, ${(0.88 * alpha).toFixed(3)})`;
          ctx.lineWidth = Math.max(1.1, cell * 0.04);
          ctx.stroke();
        }
        ctx.restore();
      }
      state.iceTrailAnims = nextIce;
    }

    // 5. 2P Renju Forbidden Markers (Red X, batched via cachedForbiddenList)
    if (state.cachedForbiddenList.length > 0) {
      const forbiddenList = state.cachedForbiddenList;
      const markR = cell * 0.24;
      ctx.strokeStyle = 'rgba(214, 38, 32, 0.88)';
      ctx.lineWidth = Math.max(1.8, cell * 0.08);
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i < forbiddenList.length; i++) {
        const pt = gridToPixel(forbiddenList[i].r, forbiddenList[i].c);
        ctx.moveTo(pt.x - markR, pt.y - markR);
        ctx.lineTo(pt.x + markR, pt.y + markR);
        ctx.moveTo(pt.x + markR, pt.y - markR);
        ctx.lineTo(pt.x - markR, pt.y + markR);
      }
      ctx.stroke();
    }

    // 6. Hover Preview (Placement or Item Previews)
    const stoneRadius = cell * 0.44;
    if (
      isItemCaster &&
      game.pendingItem.type === 'gust_blow' &&
      (game.pendingItem.step === 2 || game.pendingItem.step === 3) &&
      game.pendingItem.selectedCenter
    ) {
      const pi = game.pendingItem;
      const sc = pi.selectedCenter;
      const sz = game.safeZone;
      const validAxes = new Set(
        Array.isArray(pi.stepOptions) && pi.step === 2
          ? pi.stepOptions.map((o) => o.axis).filter(Boolean)
          : ['row', 'col']
      );
      let activeAxis = null;
      if (pi.step === 3 && (pi.selectedAxis === 'row' || pi.selectedAxis === 'col')) {
        activeAxis = pi.selectedAxis;
      } else if (state.hoverGustAxis && validAxes.has(state.hoverGustAxis)) {
        activeAxis = state.hoverGustAxis;
      } else if (activePreviewCell && (activePreviewCell.r !== sc.r || activePreviewCell.c !== sc.c)) {
        const snap = Math.abs(activePreviewCell.r - sc.r) <= Math.abs(activePreviewCell.c - sc.c) ? 'row' : 'col';
        if (validAxes.has(snap)) activeAxis = snap;
      }

      const halfW = pi.overclocked ? 1 : 0;
      const drawCorridor = (axis, highlighted, previewDir) => {
        const minIdx = Math.max(axis === 'row' ? sz.minRow : sz.minCol, (axis === 'row' ? sc.r : sc.c) - halfW);
        const maxIdx = Math.min(axis === 'row' ? sz.maxRow : sz.maxCol, (axis === 'row' ? sc.r : sc.c) + halfW);
        const pFirst = axis === 'row' ? gridToPixel(minIdx, sz.minCol) : gridToPixel(sz.minRow, minIdx);
        const pLast = axis === 'row' ? gridToPixel(maxIdx, sz.maxCol) : gridToPixel(sz.maxRow, maxIdx);
        const rx = Math.min(pFirst.x, pLast.x) - cell * 0.46;
        const ry = Math.min(pFirst.y, pLast.y) - cell * 0.46;
        const rw = Math.abs(pLast.x - pFirst.x) + cell * 0.92;
        const rh = Math.abs(pLast.y - pFirst.y) + cell * 0.92;

        ctx.save();
        if (highlighted) {
          keepAnimating = true;
          ctx.fillStyle = pi.overclocked ? 'rgba(254, 243, 199, 0.34)' : 'rgba(186, 230, 253, 0.38)';
          ctx.fillRect(rx, ry, rw, rh);
          ctx.strokeStyle = pi.overclocked ? 'rgba(212, 160, 23, 0.94)' : 'rgba(2, 132, 199, 0.88)';
          ctx.lineWidth = Math.max(2, cell * 0.075);
          ctx.strokeRect(rx, ry, rw, rh);

          // Flowing preview wind streaks along the corridor
          const dir = previewDir || (axis === 'row' ? 'right' : 'down');
          const sign = (dir === 'right' || dir === 'down') ? 1 : -1;
          const isHoriz = axis === 'row';
          ctx.beginPath();
          ctx.rect(rx, ry, rw, rh);
          ctx.clip();
          const tLoop = (now % 900) / 900;
          const span = isHoriz ? rw : rh;
          const startPos = isHoriz ? rx : ry;
          const crossStart = isHoriz ? ry : rx;
          const crossSize = isHoriz ? rh : rw;
          ctx.lineCap = 'round';
          for (let k = 0; k < 5; k++) {
            const p = ((tLoop + k * 0.2) % 1.0);
            const cur = sign > 0 ? (startPos + p * span) : (startPos + span - p * span);
            const cross = crossStart + ((k + 0.5) / 5) * crossSize;
            const len = cell * 0.85;
            ctx.strokeStyle = pi.overclocked ? 'rgba(217, 119, 6, 0.70)' : 'rgba(2, 132, 199, 0.70)';
            ctx.lineWidth = Math.max(1.6, cell * 0.06);
            ctx.beginPath();
            if (isHoriz) {
              ctx.moveTo(cur - sign * len, cross);
              ctx.lineTo(cur, cross);
              if (previewDir) {
                const aS = cell * 0.16;
                ctx.moveTo(cur - sign * aS, cross - aS);
                ctx.lineTo(cur, cross);
                ctx.lineTo(cur - sign * aS, cross + aS);
              }
            } else {
              ctx.moveTo(cross, cur - sign * len);
              ctx.lineTo(cross, cur);
              if (previewDir) {
                const aS = cell * 0.16;
                ctx.moveTo(cross - aS, cur - sign * aS);
                ctx.lineTo(cross, cur);
                ctx.lineTo(cross + aS, cur - sign * aS);
              }
            }
            ctx.stroke();
          }
        } else {
          ctx.setLineDash([Math.max(4, cell * 0.14), Math.max(4, cell * 0.14)]);
          ctx.strokeStyle = pi.overclocked ? 'rgba(212, 160, 23, 0.36)' : 'rgba(14, 165, 233, 0.34)';
          ctx.lineWidth = Math.max(1.5, cell * 0.055);
          ctx.strokeRect(rx, ry, rw, rh);
          ctx.setLineDash([]);
        }
        ctx.restore();
      };

      if (activeAxis) {
        drawCorridor(activeAxis, true, pi.step === 3 ? state.hoverGustDir : null);
      } else {
        if (validAxes.has('row')) drawCorridor('row', false, null);
        if (validAxes.has('col')) drawCorridor('col', false, null);
      }
    }

    if (
      isItemCaster &&
      game.pendingItem.type === 'line_laser' &&
      game.pendingItem.step === 2 &&
      game.pendingItem.selectedAnchor
    ) {
      const pi = game.pendingItem;
      const activeAxis =
        state.hoverLaserAxis ||
        (activePreviewCell ? game.getAxisFromAnchorToCell(pi.selectedAnchor, activePreviewCell) : null);
      if (activeAxis) {
        const laserWidth = pi.overclocked ? 3 : 1;
        const previewLanes = game.getLaserBeamLanes
          ? game.getLaserBeamLanes(pi.selectedAnchor.r, pi.selectedAnchor.c, activeAxis, laserWidth)
          : [game.getLaserLineCells(pi.selectedAnchor.r, pi.selectedAnchor.c, activeAxis, laserWidth)];
        if (previewLanes.length > 0) {
          keepAnimating = true;
          ctx.save();
          ctx.lineCap = 'round';
          for (let li = 0; li < previewLanes.length; li++) {
            const lane = previewLanes[li];
            if (!lane || lane.length === 0) continue;
            const pFirst = gridToPixel(lane[0].r, lane[0].c);
            const pLast = gridToPixel(lane[lane.length - 1].r, lane[lane.length - 1].c);

            ctx.beginPath();
            ctx.moveTo(pFirst.x, pFirst.y);
            ctx.lineTo(pLast.x, pLast.y);
            ctx.strokeStyle = pi.overclocked ? 'rgba(212, 160, 23, 0.36)' : 'rgba(255, 86, 52, 0.34)';
            ctx.lineWidth = cell * 0.72;
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(pFirst.x, pFirst.y);
            ctx.lineTo(pLast.x, pLast.y);
            ctx.strokeStyle = pi.overclocked ? 'rgba(255, 240, 178, 0.94)' : 'rgba(255, 196, 120, 0.9)';
            ctx.lineWidth = Math.max(2, cell * 0.12);
            ctx.stroke();
          }
          ctx.restore();
        }
      } else {
        // Subtle 4-axis selectable crosshair guide around selected anchor
        ctx.save();
        ctx.setLineDash([Math.max(4, cell * 0.14), Math.max(4, cell * 0.14)]);
        ctx.strokeStyle = pi.overclocked ? 'rgba(212, 160, 23, 0.34)' : 'rgba(220, 38, 38, 0.28)';
        ctx.lineWidth = Math.max(1.5, cell * 0.055);
        for (let ai = 0; ai < LASER_AXES.length; ai++) {
          const lane = game.getLaserLineCells(pi.selectedAnchor.r, pi.selectedAnchor.c, LASER_AXES[ai].id, 1);
          if (!lane || lane.length < 2) continue;
          const pFirst = gridToPixel(lane[0].r, lane[0].c);
          const pLast = gridToPixel(lane[lane.length - 1].r, lane[lane.length - 1].c);
          ctx.beginPath();
          ctx.moveTo(pFirst.x, pFirst.y);
          ctx.lineTo(pLast.x, pLast.y);
          ctx.stroke();
        }
        ctx.setLineDash([]);
        ctx.restore();
      }
    }

    if (activePreviewCell && isHumanTurn()) {
      const { r, c } = activePreviewCell;
      const drawHoverBrackets = (pt, bracketColor, radiusFrac = 0.44) => {
        const bh = cell * radiusFrac;
        const arm = Math.max(4, cell * 0.16);
        ctx.save();
        ctx.strokeStyle = bracketColor;
        ctx.lineWidth = Math.max(1.6, cell * 0.065);
        drawGearBrackets(ctx, pt.x - bh, pt.y - bh, bh * 2, arm, bracketColor, Math.max(1.6, cell * 0.065));
        ctx.restore();
      };

      if (game.pendingItem) {
        if (isItemCaster) {
          const pi = game.pendingItem;
          const catVfx = getItemCategoryVfx(pi.type);
          const isHoverValid = Array.isArray(pi.validTargets) && pi.validTargets.some((t) => t.r === r && t.c === c);
          const drawZonePreview = (areaCells, opts = {}) => {
            if (!Array.isArray(areaCells) || areaCells.length === 0) return;
            const accent = opts.accent || (pi.overclocked ? '#D4A017' : catVfx.accent);
            const outerStroke = opts.outerStroke || (pi.overclocked ? 'rgba(212, 160, 23, 0.96)' : catVfx.stroke(0.95));
            const cellFill = opts.cellFill || (pi.overclocked ? 'rgba(254, 243, 199, 0.34)' : catVfx.fill(0.36));
            const cellStroke = opts.cellStroke || (pi.overclocked ? 'rgba(212, 160, 23, 0.72)' : catVfx.stroke(0.68));
            const boxFrac = opts.boxFrac || 0.86;
            const dashed = opts.dashed !== false;
            const doubleGold = Boolean(opts.doubleGold && pi.overclocked);
            const showCellRects = opts.showCellRects !== false;
            const showCornerTicks = opts.showCornerTicks !== false;

            let minAR = areaCells[0].r;
            let maxAR = areaCells[0].r;
            let minAC = areaCells[0].c;
            let maxAC = areaCells[0].c;
            ctx.save();
            for (let i = 0; i < areaCells.length; i++) {
              const ac = areaCells[i];
              if (ac.r < minAR) minAR = ac.r;
              if (ac.r > maxAR) maxAR = ac.r;
              if (ac.c < minAC) minAC = ac.c;
              if (ac.c > maxAC) maxAC = ac.c;
              if (showCellRects) {
                const pt = gridToPixel(ac.r, ac.c);
                const box = cell * boxFrac;
                ctx.fillStyle = cellFill;
                ctx.strokeStyle = cellStroke;
                ctx.lineWidth = 1.2;
                ctx.fillRect(pt.x - box / 2, pt.y - box / 2, box, box);
                ctx.strokeRect(pt.x - box / 2, pt.y - box / 2, box, box);
              }
            }
            const tl = gridToPixel(minAR, minAC);
            const br = gridToPixel(maxAR, maxAC);
            const padBox = cell * 0.48;
            const bx0 = tl.x - padBox;
            const by0 = tl.y - padBox;
            const bw = (br.x - tl.x) + padBox * 2;
            const bh = (br.y - tl.y) + padBox * 2;

            ctx.setLineDash([]);
            ctx.strokeStyle = 'rgba(15, 23, 42, 0.34)';
            ctx.lineWidth = Math.max(3.6, cell * 0.13);
            ctx.strokeRect(bx0, by0, bw, bh);

            ctx.strokeStyle = outerStroke;
            ctx.lineWidth = Math.max(2.2, cell * 0.082);
            if (dashed) {
              ctx.setLineDash([Math.max(5, cell * 0.18), Math.max(3, cell * 0.10)]);
            }
            ctx.strokeRect(bx0, by0, bw, bh);
            ctx.setLineDash([]);

            if (doubleGold) {
              ctx.strokeStyle = 'rgba(245, 190, 50, 0.94)';
              ctx.lineWidth = Math.max(1.3, cell * 0.048);
              ctx.strokeRect(bx0 + 3, by0 + 3, Math.max(0, bw - 6), Math.max(0, bh - 6));
            }
            if (showCornerTicks) {
              const arm = Math.max(6, cell * 0.24);
              ctx.strokeStyle = accent;
              ctx.lineWidth = Math.max(2.6, cell * 0.095);
              ctx.beginPath();
              ctx.moveTo(bx0, by0 + arm); ctx.lineTo(bx0, by0); ctx.lineTo(bx0 + arm, by0);
              ctx.moveTo(bx0 + bw - arm, by0); ctx.lineTo(bx0 + bw, by0); ctx.lineTo(bx0 + bw, by0 + arm);
              ctx.moveTo(bx0, by0 + bh - arm); ctx.lineTo(bx0, by0 + bh); ctx.lineTo(bx0 + arm, by0 + bh);
              ctx.moveTo(bx0 + bw - arm, by0 + bh); ctx.lineTo(bx0 + bw, by0 + bh); ctx.lineTo(bx0 + bw, by0 + bh - arm);
              ctx.stroke();
            }
            ctx.restore();
          };
          if (pi.type === 'barrier_3x3' && isHoverValid) {
            const ptCenter = gridToPixel(r, c);
            const barrierArea = game.getAreaCells ? game.getAreaCells(r, c, 5) : [];
            drawZonePreview(barrierArea, {
              showCellRects: false,
              dashed: true,
              doubleGold: true
            });
            ctx.save();
            for (let i = 0; i < barrierArea.length; i++) {
              const rr = barrierArea[i].r;
              const cc = barrierArea[i].c;
              if (
                game.board[rr][cc] !== EMPTY ||
                game.isBarrier(rr, cc) ||
                game.isBurned(rr, cc) ||
                (game.getSanctuaryAt && game.getSanctuaryAt(rr, cc))
              ) {
                continue;
              }
              const pt = gridToPixel(rr, cc);
              const box = cell * 0.80;
              ctx.fillStyle = pi.overclocked ? 'rgba(255, 250, 235, 0.88)' : catVfx.fill(0.75);
              ctx.strokeStyle = pi.overclocked ? 'rgba(212, 160, 23, 0.94)' : catVfx.stroke(0.92);
              ctx.lineWidth = 1.4;
              ctx.fillRect(pt.x - box / 2, pt.y - box / 2, box, box);
              ctx.strokeRect(pt.x - box / 2, pt.y - box / 2, box, box);
              if (pi.overclocked) {
                const inBox = box * 0.8;
                ctx.strokeStyle = 'rgba(245, 190, 50, 0.9)';
                ctx.lineWidth = 1.1;
                ctx.strokeRect(pt.x - inBox / 2, pt.y - inBox / 2, inBox, inBox);
              }
            }
            ctx.restore();
            drawHoverBrackets(ptCenter, pi.overclocked ? '#D4A017' : catVfx.accent, 0.46);
          } else if (pi.type === 'cataclysm_swap' && (isHoverValid || (!pi.cataclysmShuffled && game.isInSafeZone(r, c)))) {
            const ptCenter = gridToPixel(r, c);
            if (!pi.cataclysmShuffled) {
              const areaCells = game.getAreaCells ? game.getAreaCells(r, c, 4) : [];
              if (!isHoverValid) {
                drawZonePreview(areaCells, {
                  accent: '#EF4444',
                  outerStroke: 'rgba(239, 68, 68, 0.72)',
                  cellFill: 'rgba(239, 68, 68, 0.10)',
                  cellStroke: 'rgba(239, 68, 68, 0.35)',
                  dashed: true
                });
                drawHoverBrackets(ptCenter, 'rgba(239, 68, 68, 0.85)', 0.44);
              } else {
              drawZonePreview(areaCells, {
                accent: pi.overclocked ? '#D4A017' : '#7C3AED',
                outerStroke: pi.overclocked ? 'rgba(212, 160, 23, 0.96)' : 'rgba(124, 58, 237, 0.96)',
                cellFill: pi.overclocked ? 'rgba(254, 243, 199, 0.30)' : 'rgba(124, 58, 237, 0.16)',
                cellStroke: pi.overclocked ? 'rgba(212, 160, 23, 0.72)' : 'rgba(124, 58, 237, 0.56)',
                dashed: false,
                doubleGold: true
              });
              ctx.save();
              for (let i = 0; i < areaCells.length; i++) {
                const ac = areaCells[i];
                const v = game.board[ac.r][ac.c];
                if (
                  v !== EMPTY &&
                  v !== WALL &&
                  !(game.isStoneImmuneTo && game.isStoneImmuneTo(ac.r, ac.c, 'cataclysm'))
                ) {
                  const sPt = gridToPixel(ac.r, ac.c);
                  ctx.beginPath();
                  ctx.arc(sPt.x, sPt.y, stoneRadius * 1.08, 0, Math.PI * 2);
                  ctx.strokeStyle = pi.overclocked ? 'rgba(212, 160, 23, 0.92)' : 'rgba(124, 58, 237, 0.88)';
                  ctx.lineWidth = Math.max(1.8, cell * 0.07);
                  ctx.stroke();
                }
              }
              ctx.restore();
              drawHoverBrackets(ptCenter, pi.overclocked ? '#D4A017' : '#7C3AED', 0.48);
              }
            } else if (pi.step === 2) {
              ctx.save();
              ctx.beginPath();
              ctx.arc(ptCenter.x, ptCenter.y, stoneRadius * 1.14, 0, Math.PI * 2);
              ctx.strokeStyle = '#7C3AED';
              ctx.lineWidth = Math.max(2.2, cell * 0.085);
              ctx.stroke();
              const dests = game.getValidItemTargets
                ? game.getValidItemTargets('cataclysm_swap', pi.player, null, {
                    overclocked: true,
                    nudgeStage: 'dest',
                    selectedStone: { r, c }
                  })
                : [];
              for (let i = 0; i < dests.length; i++) {
                const dPt = gridToPixel(dests[i].r, dests[i].c);
                ctx.beginPath();
                ctx.arc(dPt.x, dPt.y, cell * 0.16, 0, Math.PI * 2);
                ctx.fillStyle = 'rgba(212, 160, 23, 0.88)';
                ctx.fill();
              }
              ctx.restore();
              drawHoverBrackets(ptCenter, '#7C3AED');
            } else if (pi.step === 3 && pi.selectedNudgeStone) {
              const sPt = gridToPixel(pi.selectedNudgeStone.r, pi.selectedNudgeStone.c);
              ctx.save();
              ctx.setLineDash([4, 3]);
              ctx.strokeStyle = 'rgba(212, 160, 23, 0.95)';
              ctx.lineWidth = Math.max(2.2, cell * 0.085);
              ctx.beginPath();
              ctx.moveTo(sPt.x, sPt.y);
              ctx.lineTo(ptCenter.x, ptCenter.y);
              ctx.stroke();
              ctx.setLineDash([]);
              ctx.restore();
              drawStone(ctx, ptCenter.x, ptCenter.y, stoneRadius, pi.player, 0.52, 1);
              drawHoverBrackets(ptCenter, '#D4A017');
            }
          } else if (pi.type === 'meteor_sacrifice' && isHoverValid) {
            const ptCenter = gridToPixel(r, c);
            const areaSize = pi.overclocked ? 5 : 3;
            const areaCells = game.getAreaCells ? game.getAreaCells(r, c, areaSize) : [{ r, c }];
            drawZonePreview(areaCells, {
              accent: pi.overclocked ? '#D4A017' : '#DC2626',
              outerStroke: pi.overclocked ? 'rgba(212, 160, 23, 0.96)' : 'rgba(220, 38, 38, 0.94)',
              cellFill: pi.overclocked ? 'rgba(254, 243, 199, 0.28)' : 'rgba(220, 38, 38, 0.20)',
              cellStroke: pi.overclocked ? 'rgba(212, 160, 23, 0.72)' : 'rgba(220, 38, 38, 0.55)',
              dashed: true,
              doubleGold: true
            });
            drawHoverBrackets(ptCenter, pi.overclocked ? '#D4A017' : '#DC2626', 0.48);
          } else if (pi.type === 'temp_shield' && isHoverValid) {
            const pt = gridToPixel(r, c);
            if (pi.overclocked) {
              const areaCells = game.getAreaCells ? game.getAreaCells(r, c, 3) : [{ r, c }];
              drawZonePreview(areaCells, {
                accent: '#D4A017',
                outerStroke: 'rgba(212, 160, 23, 0.96)',
                cellFill: 'rgba(254, 243, 199, 0.28)',
                cellStroke: 'rgba(212, 160, 23, 0.70)',
                dashed: true,
                doubleGold: true
              });
            }
            drawStone(ctx, pt.x, pt.y, stoneRadius, pi.player, 0.45, 1);
            ctx.save();
            if (pi.overclocked) {
              ctx.beginPath();
              ctx.arc(pt.x, pt.y, stoneRadius * 1.12, 0, Math.PI * 2);
              ctx.strokeStyle = 'rgba(212, 160, 23, 0.95)';
              ctx.lineWidth = Math.max(1.8, cell * 0.07);
              ctx.stroke();
            }
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, stoneRadius * 0.94, 0, Math.PI * 2);
            ctx.setLineDash([Math.max(3, cell * 0.12), Math.max(2, cell * 0.08)]);
            ctx.strokeStyle = pi.overclocked ? 'rgba(250, 204, 21, 0.96)' : catVfx.stroke(0.95);
            ctx.lineWidth = Math.max(1.6, cell * 0.07);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.restore();
            drawHoverBrackets(pt, pi.overclocked ? '#D4A017' : catVfx.accent);
          } else if (pi.type === 'chain_infect' && isHoverValid) {
            const affected = game.getChainInfectAffected(r, c, pi.player, Boolean(pi.overclocked));
            const centerPt = gridToPixel(r, c);
            ctx.save();
            ctx.strokeStyle = pi.overclocked ? 'rgba(212, 160, 23, 0.85)' : catVfx.stroke(0.68);
            ctx.lineWidth = Math.max(1.6, cell * 0.065);
            if (!pi.overclocked) ctx.setLineDash([4, 3]);
            for (let i = 0; i < affected.length; i++) {
              const pt = gridToPixel(affected[i].r, affected[i].c);
              if (affected[i].r !== r || affected[i].c !== c) {
                ctx.beginPath();
                ctx.moveTo(centerPt.x, centerPt.y);
                ctx.lineTo(pt.x, pt.y);
                ctx.stroke();
              }
            }
            ctx.setLineDash([]);
            for (let i = 0; i < affected.length; i++) {
              const pt = gridToPixel(affected[i].r, affected[i].c);
              ctx.beginPath();
              ctx.arc(pt.x, pt.y, stoneRadius * 1.06, 0, Math.PI * 2);
              ctx.fillStyle = pi.overclocked ? 'rgba(254, 243, 199, 0.45)' : catVfx.fill(0.55);
              ctx.fill();
              ctx.strokeStyle = pi.overclocked ? 'rgba(212, 160, 23, 0.96)' : catVfx.stroke(0.95);
              ctx.lineWidth = Math.max(2, cell * 0.085);
              ctx.stroke();
            }
            ctx.restore();
            drawHoverBrackets(centerPt, pi.overclocked ? '#D4A017' : catVfx.accent);
          } else if (pi.type === 'line_laser' && pi.step === 1 && game.isInSafeZone(r, c)) {
            const pt = gridToPixel(r, c);
            const crossR = cell * 0.44;
            ctx.save();
            ctx.strokeStyle = pi.overclocked ? 'rgba(212, 160, 23, 0.95)' : catVfx.stroke(0.92);
            ctx.lineWidth = Math.max(2, cell * 0.08);
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, crossR * 0.8, 0, Math.PI * 2);
            ctx.moveTo(pt.x - crossR, pt.y); ctx.lineTo(pt.x + crossR, pt.y);
            ctx.moveTo(pt.x, pt.y - crossR); ctx.lineTo(pt.x, pt.y + crossR);
            ctx.stroke();
            ctx.restore();
            drawHoverBrackets(pt, pi.overclocked ? '#D4A017' : catVfx.accent);
          } else if (pi.type === 'gust_blow' && pi.step === 1 && isHoverValid) {
            const pt = gridToPixel(r, c);
            const crossR = cell * 0.44;
            ctx.save();
            ctx.strokeStyle = pi.overclocked ? 'rgba(212, 160, 23, 0.95)' : 'rgba(2, 132, 199, 0.92)';
            ctx.lineWidth = Math.max(2, cell * 0.08);
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, crossR * 0.8, 0, Math.PI * 2);
            ctx.moveTo(pt.x - crossR, pt.y); ctx.lineTo(pt.x + crossR, pt.y);
            ctx.moveTo(pt.x, pt.y - crossR); ctx.lineTo(pt.x, pt.y + crossR);
            ctx.stroke();
            ctx.restore();
            drawHoverBrackets(pt, pi.overclocked ? '#D4A017' : catVfx.accent);
          } else if (pi.type === 'destroy_place' && isHoverValid) {
            const pt = gridToPixel(r, c);
            drawStone(ctx, pt.x, pt.y, stoneRadius, pi.player, 0.5, 1);
            const xr = stoneRadius * 0.92;
            ctx.save();
            ctx.strokeStyle = pi.overclocked ? '#D4A017' : catVfx.stroke(0.95);
            ctx.lineWidth = Math.max(2.2, cell * 0.09);
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, stoneRadius * 1.1, 0, Math.PI * 2);
            ctx.moveTo(pt.x - xr * 0.65, pt.y - xr * 0.65); ctx.lineTo(pt.x + xr * 0.65, pt.y + xr * 0.65);
            ctx.moveTo(pt.x + xr * 0.65, pt.y - xr * 0.65); ctx.lineTo(pt.x - xr * 0.65, pt.y + xr * 0.65);
            ctx.stroke();
            ctx.restore();
            if (pi.overclocked) {
              drawGoldAimBrackets(ctx, pt.x, pt.y, cell * 0.48, cell, 1, false);
            } else {
              drawHoverBrackets(pt, catVfx.accent);
            }
          } else if (pi.type === 'swap' && isHoverValid) {
            const pt = gridToPixel(r, c);
            ctx.save();
            if (pi.step === 2 && pi.selectedOwn) {
              const ownPt = gridToPixel(pi.selectedOwn.r, pi.selectedOwn.c);
              ctx.setLineDash([5, 4]);
              ctx.strokeStyle = pi.overclocked ? 'rgba(212, 160, 23, 0.92)' : catVfx.stroke(0.88);
              ctx.lineWidth = Math.max(2, cell * 0.08);
              ctx.beginPath();
              ctx.moveTo(ownPt.x, ownPt.y);
              ctx.lineTo(pt.x, pt.y);
              ctx.stroke();
              ctx.setLineDash([]);

              ctx.beginPath();
              ctx.arc(ownPt.x, ownPt.y, stoneRadius * 1.14, 0, Math.PI * 2);
              ctx.strokeStyle = pi.overclocked ? 'rgba(212, 160, 23, 0.95)' : catVfx.stroke(0.95);
              ctx.stroke();
            }
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, stoneRadius * 1.12, 0, Math.PI * 2);
            ctx.fillStyle = pi.overclocked ? 'rgba(254, 243, 199, 0.46)' : catVfx.fill(0.5);
            ctx.fill();
            ctx.strokeStyle = pi.overclocked ? 'rgba(212, 160, 23, 0.96)' : catVfx.stroke(0.95);
            ctx.lineWidth = Math.max(2.2, cell * 0.09);
            ctx.stroke();
            ctx.restore();
            drawHoverBrackets(pt, pi.overclocked ? '#D4A017' : catVfx.accent);
          } else if (pi.type === 'force_target' && isHoverValid) {
            const pt = gridToPixel(r, c);
            ctx.save();
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, cell * 0.42, 0, Math.PI * 2);
            ctx.fillStyle = pi.overclocked ? 'rgba(254, 243, 199, 0.72)' : catVfx.fill(0.65);
            ctx.fill();
            ctx.strokeStyle = pi.overclocked ? '#D4A017' : catVfx.stroke(0.95);
            ctx.lineWidth = Math.max(2, cell * 0.09);
            ctx.stroke();
            if (pi.overclocked) {
              ctx.font = `800 ${Math.max(10, Math.round(cell * 0.34))}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillStyle = '#B82E2E';
              ctx.fillText(pi.step === 2 ? '2' : '1', pt.x, pt.y + 0.5);
            }
            ctx.restore();
            if (pi.overclocked) {
              drawCoralGoldTargetBrackets(ctx, pt.x, pt.y, cell * 0.46, cell, 1);
            } else {
              drawHoverBrackets(pt, catVfx.accent);
            }
          } else if (pi.type === 'shockwave' && isHoverValid) {
            const pt = gridToPixel(r, c);
            const shockR = pi.overclocked ? 2 : 1;
            const plan = game._computeShockwavePlan
              ? game._computeShockwavePlan(r, c, shockR)
              : [];
            ctx.save();
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, cell * (shockR === 2 ? 2.38 : 1.38), 0, Math.PI * 2);
            ctx.fillStyle = catVfx.fill(0.40);
            ctx.fill();
            ctx.strokeStyle = catVfx.stroke(0.85);
            ctx.lineWidth = Math.max(1.8, cell * 0.07);
            ctx.stroke();

            if (pi.overclocked) {
              ctx.beginPath();
              ctx.arc(pt.x, pt.y, cell * 2.48, 0, Math.PI * 2);
              ctx.strokeStyle = 'rgba(212, 160, 23, 0.90)';
              ctx.lineWidth = Math.max(1.5, cell * 0.055);
              ctx.stroke();
            }

            for (let i = 0; i < plan.length; i++) {
              const mv = plan[i];
              const sPt = gridToPixel(mv.from.r, mv.from.c);
              const tPt = gridToPixel(mv.to.r, mv.to.c);
              ctx.save();
              ctx.beginPath();
              if (mv.leaped) {
                ctx.setLineDash([4, 3]);
              }
              ctx.moveTo(sPt.x, sPt.y);
              ctx.lineTo(tPt.x, tPt.y);
              ctx.strokeStyle = mv.leaped ? 'rgba(212, 160, 23, 0.95)' : catVfx.stroke(0.95);
              ctx.lineWidth = Math.max(2, cell * 0.08);
              ctx.stroke();
              ctx.setLineDash([]);

              ctx.beginPath();
              ctx.arc(tPt.x, tPt.y, cell * 0.16, 0, Math.PI * 2);
              ctx.fillStyle = mv.leaped ? '#D4A017' : catVfx.stroke(0.92);
              ctx.fill();
              ctx.restore();
            }
            ctx.restore();
            drawHoverBrackets(pt, pi.overclocked ? '#D4A017' : catVfx.accent);
          } else if (
            (pi.type === 'sanctuary' ||
              pi.type === 'color_shuffle' ||
              pi.type === 'underdog_strike' ||
              pi.type === 'absolute_domain' ||
              pi.type === 'mirror_flip') &&
            isHoverValid
          ) {
            const areaSize =
              pi.type === 'mirror_flip'
                ? 5
                : ((pi.type === 'color_shuffle' || pi.type === 'underdog_strike') && pi.overclocked ? 4 : 3);
            const areaCells = game.getAreaCells ? game.getAreaCells(r, c, areaSize) : [];
            const ptCenter = gridToPixel(r, c);
            drawZonePreview(areaCells, {
              dashed: pi.type !== 'sanctuary',
              doubleGold: pi.type === 'sanctuary'
            });
            drawHoverBrackets(ptCenter, pi.overclocked ? '#D4A017' : catVfx.accent, 0.48);
          } else if (pi.type === 'bomb_stone' && isHoverValid) {
            const areaSize = pi.overclocked ? 4 : 3;
            const areaCells = game.getAreaCells ? game.getAreaCells(r, c, areaSize) : [];
            const ptCenter = gridToPixel(r, c);
            drawZonePreview(areaCells, {
              accent: pi.overclocked ? '#D4A017' : '#D64545',
              outerStroke: pi.overclocked ? 'rgba(212, 160, 23, 0.96)' : 'rgba(214, 69, 69, 0.90)',
              cellFill: 'rgba(214, 69, 69, 0.14)',
              cellStroke: pi.overclocked ? 'rgba(212, 160, 23, 0.56)' : 'rgba(214, 69, 69, 0.45)',
              boxFrac: 0.84,
              dashed: true
            });
            drawStone(ctx, ptCenter.x, ptCenter.y, stoneRadius, pi.player, 0.55, 1);
            drawHoverBrackets(ptCenter, pi.overclocked ? '#D4A017' : catVfx.accent);
          } else if (pi.type === 'magnet_pull' && isHoverValid) {
            const pt = gridToPixel(r, c);
            const rad = pi.overclocked ? 3 : 2;
            const plan = game._computeMagnetPlan ? game._computeMagnetPlan(r, c, rad) : [];
            ctx.save();
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, cell * (rad + 0.35), 0, Math.PI * 2);
            ctx.fillStyle = pi.overclocked ? 'rgba(254, 243, 199, 0.24)' : catVfx.fill(0.28);
            ctx.fill();
            ctx.strokeStyle = pi.overclocked ? 'rgba(212, 160, 23, 0.94)' : catVfx.stroke(0.8);
            ctx.lineWidth = Math.max(1.8, cell * 0.072);
            ctx.stroke();
            if (pi.overclocked) {
              ctx.beginPath();
              ctx.arc(pt.x, pt.y, cell * 2.15, 0, Math.PI * 2);
              ctx.setLineDash([Math.max(4, cell * 0.14), Math.max(3, cell * 0.10)]);
              ctx.strokeStyle = 'rgba(250, 204, 21, 0.90)';
              ctx.lineWidth = Math.max(1.4, cell * 0.052);
              ctx.stroke();
              ctx.setLineDash([]);
            }
            for (let i = 0; i < plan.length; i++) {
              const mv = plan[i];
              const sPt = gridToPixel(mv.from.r, mv.from.c);
              const tPt = gridToPixel(mv.to.r, mv.to.c);
              ctx.beginPath();
              ctx.moveTo(sPt.x, sPt.y);
              ctx.lineTo(tPt.x, tPt.y);
              ctx.strokeStyle = pi.overclocked ? 'rgba(212, 160, 23, 0.95)' : catVfx.stroke(0.95);
              ctx.lineWidth = Math.max(2, cell * 0.08);
              ctx.stroke();
              ctx.beginPath();
              ctx.arc(tPt.x, tPt.y, cell * 0.14, 0, Math.PI * 2);
              ctx.fillStyle = pi.overclocked ? '#D4A017' : catVfx.accent;
              ctx.fill();
            }
            ctx.restore();
            drawHoverBrackets(pt, pi.overclocked ? '#D4A017' : catVfx.accent);
          } else if (pi.type === 'fake_stone' && isHoverValid) {
            const pt = gridToPixel(r, c);
            if (!pi.isRealStep) {
              drawStone(ctx, pt.x, pt.y, stoneRadius, pi.player, 0.44, 1);
              ctx.save();
              ctx.beginPath();
              ctx.arc(pt.x, pt.y, stoneRadius * 1.06, 0, Math.PI * 2);
              ctx.setLineDash([Math.max(3, cell * 0.11), Math.max(2, cell * 0.08)]);
              ctx.strokeStyle = 'rgba(201, 106, 27, 0.92)';
              ctx.lineWidth = Math.max(1.8, cell * 0.075);
              ctx.stroke();
              ctx.setLineDash([]);
              const pFont = Math.max(7, Math.round(cell * 0.21));
              ctx.font = `800 ${pFont}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillStyle = pi.player === WHITE ? '#9A4A0A' : '#FFF7ED';
              ctx.fillText('미끼', pt.x, pt.y + 0.5);
              ctx.restore();
              drawHoverBrackets(pt, '#C96A1B');
            } else {
              drawStone(ctx, pt.x, pt.y, stoneRadius, pi.player, 0.60, 1);
              ctx.save();
              ctx.beginPath();
              ctx.arc(pt.x, pt.y, stoneRadius * 1.06, 0, Math.PI * 2);
              ctx.strokeStyle = 'rgba(46, 160, 67, 0.92)';
              ctx.lineWidth = Math.max(2, cell * 0.08);
              ctx.stroke();
              ctx.restore();
              drawHoverBrackets(pt, '#2EA043');
            }
          } else if (
            (pi.type === 'stone_wall' ||
              pi.type === 'double_place' ||
              pi.type === 'landmine' ||
              pi.type === 'drop_joker' ||
              pi.type === 'enemy_of_enemy' ||
              pi.type === 'telekinesis' ||
              pi.type === 'lightning_rod' ||
              pi.type === 'anchor_stone' ||
              pi.type === 'call_thundercloud' ||
              pi.type === 'smoke_bomb' ||
              pi.type === 'open_fissure' ||
              pi.type === 'cool_lava' ||
              pi.type === 'treasure_magnet' ||
              pi.type === 'fog_peek' ||
              pi.type === 'time_lock' ||
              pi.type === 'guardian_decoy' ||
              pi.type === 'thorn_stone' ||
              pi.type === 'afterimage_revive' ||
              pi.type === 'shield_breaker' ||
              pi.type === 'chain_curse' ||
              pi.type === 'spreading_ember' ||
              pi.type === 'ice_slide' ||
              pi.type === 'mimic_box') &&
            isHoverValid
          ) {
            const pt = gridToPixel(r, c);
            if (pi.type === 'double_place') {
              drawStone(ctx, pt.x, pt.y, stoneRadius, pi.player, 0.48, 1);
              if (pi.overclocked && pi.step === 2 && pi.selectedFirstCell) {
                const fp = gridToPixel(pi.selectedFirstCell.r, pi.selectedFirstCell.c);
                ctx.save();
                ctx.strokeStyle = 'rgba(212, 160, 23, 0.95)';
                ctx.lineWidth = Math.max(2.2, cell * 0.085);
                ctx.setLineDash([Math.max(4, cell * 0.14), Math.max(3, cell * 0.09)]);
                ctx.beginPath();
                ctx.moveTo(fp.x, fp.y);
                ctx.lineTo(pt.x, pt.y);
                ctx.stroke();
                ctx.setLineDash([]);
                ctx.restore();
              }
            } else if (pi.type === 'drop_joker') {
              drawJokerStone(ctx, pt.x, pt.y, stoneRadius, 0.55, 1, 0);
            } else if (pi.type === 'stone_wall') {
              const b = cell * 0.78;
              ctx.save();
              ctx.fillStyle = 'rgba(100, 116, 139, 0.55)';
              ctx.strokeStyle = pi.overclocked ? '#D4A017' : '#334155';
              ctx.lineWidth = pi.overclocked ? 2.2 : 1.6;
              ctx.fillRect(pt.x - b / 2, pt.y - b / 2, b, b);
              ctx.strokeRect(pt.x - b / 2, pt.y - b / 2, b, b);
              ctx.restore();
            } else if (pi.type === 'telekinesis' && pi.step === 2 && pi.selectedStone) {
              const sPt = gridToPixel(pi.selectedStone.r, pi.selectedStone.c);
              ctx.save();
              ctx.setLineDash([4, 3]);
              ctx.strokeStyle = catVfx.stroke(0.9);
              ctx.lineWidth = Math.max(2, cell * 0.075);
              ctx.beginPath();
              ctx.moveTo(sPt.x, sPt.y);
              ctx.lineTo(pt.x, pt.y);
              ctx.stroke();
              ctx.setLineDash([]);
              ctx.restore();
              drawStone(ctx, pt.x, pt.y, stoneRadius, pi.selectedStone.stone, 0.45, 1);
            } else if (pi.type === 'lightning_rod' || pi.type === 'anchor_stone' || pi.type === 'cool_lava') {
              drawStone(ctx, pt.x, pt.y, stoneRadius, pi.player, 0.52, 1);
            } else if (pi.type === 'smoke_bomb') {
              const areaSize = pi.overclocked ? 7 : 5;
              const areaCells = game.getAreaCells ? game.getAreaCells(r, c, areaSize) : [];
              drawZonePreview(areaCells, {
                accent: pi.overclocked ? '#D4A017' : '#475569',
                outerStroke: pi.overclocked ? 'rgba(212, 160, 23, 0.96)' : 'rgba(71, 85, 105, 0.92)',
                cellFill: pi.overclocked ? 'rgba(100, 116, 139, 0.34)' : 'rgba(148, 163, 184, 0.30)',
                cellStroke: pi.overclocked ? 'rgba(212, 160, 23, 0.72)' : 'rgba(71, 85, 105, 0.65)',
                boxFrac: 0.84,
                dashed: true
              });
            } else if (pi.type === 'open_fissure') {
              const fissureCells = [];
              for (let dr = -1; dr <= 1; dr++) {
                for (let dc = -1; dc <= 1; dc++) {
                  const rr = r + dr;
                  const cc = c + dc;
                  if (game.isInSafeZone(rr, cc)) fissureCells.push({ r: rr, c: cc });
                }
              }
              drawZonePreview(fissureCells, {
                accent: pi.overclocked ? '#D4A017' : '#C2410C',
                outerStroke: pi.overclocked ? 'rgba(212, 160, 23, 0.96)' : '#C2410C',
                cellFill: 'rgba(234, 88, 12, 0.24)',
                cellStroke: pi.overclocked ? 'rgba(212, 160, 23, 0.82)' : '#C2410C',
                boxFrac: 0.84,
                dashed: false
              });
            } else if (pi.type === 'call_thundercloud') {
              ctx.save();
              ctx.beginPath();
              ctx.arc(pt.x, pt.y, cell * 0.44, 0, Math.PI * 2);
              ctx.fillStyle = pi.overclocked ? 'rgba(37, 99, 235, 0.24)' : 'rgba(51, 65, 85, 0.24)';
              ctx.fill();
              ctx.strokeStyle = pi.overclocked ? '#D4A017' : '#334155';
              ctx.lineWidth = 1.8;
              ctx.stroke();
              ctx.restore();
            } else if (pi.type === 'guardian_decoy') {
              drawStone(ctx, pt.x, pt.y, stoneRadius, pi.player, 0.54, 1);
              if (game._computeGuardianArea) {
                const ga = game._computeGuardianArea(r, c);
                const tl = gridToPixel(ga.minRow, ga.minCol);
                const br = gridToPixel(ga.maxRow, ga.maxCol);
                const padHalf = cell * 0.45;
                ctx.save();
                ctx.fillStyle = pi.overclocked ? 'rgba(212, 160, 23, 0.14)' : 'rgba(56, 189, 248, 0.16)';
                ctx.fillRect(tl.x - padHalf, tl.y - padHalf, (br.x - tl.x) + padHalf * 2, (br.y - tl.y) + padHalf * 2);
                ctx.setLineDash([5, 3]);
                ctx.strokeStyle = pi.overclocked ? '#D4A017' : '#0284C7';
                ctx.lineWidth = 1.8;
                ctx.strokeRect(tl.x - padHalf, tl.y - padHalf, (br.x - tl.x) + padHalf * 2, (br.y - tl.y) + padHalf * 2);
                ctx.setLineDash([]);
                ctx.restore();
              }
            } else if (pi.type === 'thorn_stone' || pi.type === 'afterimage_revive') {
              drawStone(ctx, pt.x, pt.y, stoneRadius, pi.player, 0.56, 1);
            } else if (pi.type === 'shield_breaker' && pi.overclocked) {
              const areaCells = game.getAreaCells ? game.getAreaCells(r, c, 3) : [{ r, c }];
              drawZonePreview(areaCells, {
                accent: '#D4A017',
                outerStroke: '#D4A017',
                cellFill: 'rgba(239, 68, 68, 0.22)',
                cellStroke: '#D4A017',
                boxFrac: 0.84,
                dashed: true
              });
            } else if (pi.type === 'mimic_box') {
              if (pi.isMimicFakeStep) {
                drawStone(ctx, pt.x, pt.y, stoneRadius, pi.player, 0.45, 1);
              } else {
                ctx.save();
                ctx.beginPath();
                ctx.arc(pt.x, pt.y, cell * 0.36, 0, Math.PI * 2);
                ctx.fillStyle = 'rgba(147, 51, 234, 0.52)';
                ctx.fill();
                ctx.strokeStyle = pi.overclocked ? '#FDE047' : '#E9D5FF';
                ctx.lineWidth = 1.8;
                ctx.stroke();
                ctx.restore();
              }
            }
            drawHoverBrackets(pt, pi.overclocked ? '#D4A017' : catVfx.accent);
          }
        }
      } else {
        const myCurForced = game.getForcedTargetForPlayer
          ? game.getForcedTargetForPlayer(game.currentPlayer)
          : (game.forcedTarget && game.forcedTarget.targetPlayer === game.currentPlayer ? game.forcedTarget : null);
        const forcedOk = myCurForced
          ? (r === myCurForced.r && c === myCurForced.c)
          : !(game.isForcedTarget && game.isForcedTarget(r, c));
        if (
          forcedOk &&
          game.isInSafeZone(r, c) &&
          (game.board[r][c] === EMPTY || (!isOnlineMode() && isFogCellHiddenForViewer(r, c))) &&
          !game.isBarrier(r, c) &&
          !(game.isLavaTile && game.isLavaTile(r, c)) &&
          !game.isBurned(r, c) &&
          !(game.isBlockedByOwnerZone && game.isBlockedByOwnerZone(r, c, game.currentPlayer)) &&
          !state.cachedForbiddenSet.has(r * n + c)
        ) {
          const pt = gridToPixel(r, c);
          const pTheme = PLAYER_THEME_COLORS[game.currentPlayer] || PLAYER_THEME_COLORS[BLACK];
          const activeBaton =
            state.overclockBaton &&
            state.overclockBaton.player === game.currentPlayer &&
            state.overclockBaton.moveCountAtSet === game.moveCount
              ? state.overclockBaton
              : null;

          // Subtle Crosshair Guide + Corner Aiming Brackets ([ ] or Gold Baton/Aim)
          ctx.save();
          ctx.strokeStyle = activeBaton ? 'rgba(212, 160, 23, 0.34)' : pTheme.rgba(0.20);
          ctx.lineWidth = activeBaton ? 1.4 : 1;
          ctx.beginPath();
          ctx.moveTo(pt.x - cell * 1.1, pt.y);
          ctx.lineTo(pt.x + cell * 1.1, pt.y);
          ctx.moveTo(pt.x, pt.y - cell * 1.1);
          ctx.lineTo(pt.x, pt.y + cell * 1.1);
          ctx.stroke();
          ctx.restore();

          drawStone(ctx, pt.x, pt.y, stoneRadius, game.currentPlayer, 0.40, 1);
          if (activeBaton) {
            keepAnimating = true;
            if (activeBaton.mode === 'aim_bracket') {
              drawGoldAimBrackets(ctx, pt.x, pt.y, cell * 0.48, cell, 0.5 + 0.5 * Math.sin(now * 0.012), true);
            } else {
              drawBatonRing(ctx, pt.x, pt.y, stoneRadius, cell, now, true);
            }
          } else {
            drawHoverBrackets(pt, pTheme.rgba(0.82), 0.47);
          }
        }
      }
      if (state.touchPreviewCell && state.touchPreviewCell.r === r && state.touchPreviewCell.c === c) {
        keepAnimating = true;
        const tPt = gridToPixel(r, c);
        const tPulse = 0.55 + 0.45 * Math.sin(now * 0.014);
        ctx.save();
        ctx.beginPath();
        ctx.arc(tPt.x, tPt.y, cell * 0.52, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(37, 99, 235, ${(0.55 + 0.40 * tPulse).toFixed(3)})`;
        ctx.lineWidth = Math.max(2.2, cell * 0.09);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(tPt.x, tPt.y, cell * 0.62, 0, Math.PI * 2);
        ctx.setLineDash([Math.max(4, cell * 0.14), Math.max(3, cell * 0.10)]);
        ctx.strokeStyle = 'rgba(29, 78, 216, 0.88)';
        ctx.lineWidth = Math.max(1.5, cell * 0.06);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
    }

    if (drawAlkkagiSlingshotGuide(ctx, now, cell, size)) {
      keepAnimating = true;
    }

    // 6.2 Pending Multi-Step Selection & Persistent Overclock Follow-up Baton Highlights
    if (
      !game.pendingItem &&
      !game.gameOver &&
      state.overclockBaton &&
      state.overclockBaton.player === game.currentPlayer &&
      state.overclockBaton.moveCountAtSet === game.moveCount &&
      state.overclockBaton.anchor &&
      game.isInSafeZone(state.overclockBaton.anchor.r, state.overclockBaton.anchor.c)
    ) {
      keepAnimating = true;
      const bPt = gridToPixel(state.overclockBaton.anchor.r, state.overclockBaton.anchor.c);
      const bPulse = 0.5 + 0.5 * Math.sin(now * 0.011);
      if (state.overclockBaton.mode === 'aim_bracket') {
        drawGoldAimBrackets(ctx, bPt.x, bPt.y, cell * 0.50, cell, bPulse, true);
      } else {
        drawBatonRing(ctx, bPt.x, bPt.y, stoneRadius * 1.04, cell, now, true);
      }
    }

    if (isItemCaster && game.pendingItem) {
      const pi = game.pendingItem;
      const catVfx = getItemCategoryVfx(pi.type);
      if (pi.selectedFirstForce) {
        keepAnimating = true;
        const f1p = gridToPixel(pi.selectedFirstForce.r, pi.selectedFirstForce.c);
        const fPulse = 0.72 + 0.28 * Math.sin(now * 0.011);
        ctx.save();
        ctx.beginPath();
        ctx.arc(f1p.x, f1p.y, cell * 0.40, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(254, 243, 199, 0.78)';
        ctx.fill();
        ctx.strokeStyle = '#D4A017';
        ctx.lineWidth = Math.max(1.8, cell * 0.075);
        ctx.stroke();
        drawCoralGoldTargetBrackets(ctx, f1p.x, f1p.y, cell * 0.46, cell, fPulse);
        ctx.font = `800 ${Math.max(9, Math.round(cell * 0.30))}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#B82E2E';
        ctx.fillText('1', f1p.x, f1p.y + 0.5);
        ctx.restore();
      }
      if (pi.type === 'fake_stone' && Array.isArray(pi.selectedFakeCells) && pi.selectedFakeCells.length > 0) {
        const badgeR = Math.max(5.5, cell * 0.19);
        const badgeFont = Math.max(8, Math.round(badgeR * 1.25));
        for (let i = 0; i < pi.selectedFakeCells.length; i++) {
          const fk = pi.selectedFakeCells[i];
          const fp = gridToPixel(fk.r, fk.c);
          drawStone(ctx, fp.x, fp.y, stoneRadius, pi.player, 0.62, 1);
          ctx.save();
          ctx.beginPath();
          ctx.arc(fp.x, fp.y, stoneRadius * 1.07, 0, Math.PI * 2);
          ctx.setLineDash([Math.max(3, cell * 0.11), Math.max(2, cell * 0.08)]);
          ctx.strokeStyle = 'rgba(201, 106, 27, 0.96)';
          ctx.lineWidth = Math.max(1.9, cell * 0.075);
          ctx.stroke();
          ctx.setLineDash([]);
          const fFont = Math.max(7, Math.round(cell * 0.21));
          ctx.font = `800 ${fFont}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = pi.player === WHITE ? '#9A4A0A' : '#FFF7ED';
          ctx.fillText('미끼', fp.x, fp.y + 0.5);

          const bx = fp.x + stoneRadius * 0.68;
          const by = fp.y - stoneRadius * 0.68;
          ctx.beginPath();
          ctx.arc(bx, by, badgeR, 0, Math.PI * 2);
          ctx.fillStyle = '#DC2626';
          ctx.fill();
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.font = `800 ${badgeFont}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText('✕', bx, by + 0.5);
          ctx.restore();
        }
      }
      if (pi.type === 'stone_wall' && Array.isArray(pi.selectedWallCells) && pi.selectedWallCells.length > 0) {
        for (let i = 0; i < pi.selectedWallCells.length; i++) {
          const wk = pi.selectedWallCells[i];
          const wp = gridToPixel(wk.r, wk.c);
          ctx.save();
          ctx.beginPath();
          ctx.arc(wp.x, wp.y, cell * 0.44, 0, Math.PI * 2);
          ctx.fillStyle = catVfx.fill(0.55);
          ctx.fill();
          ctx.strokeStyle = catVfx.accent;
          ctx.lineWidth = Math.max(2, cell * 0.08);
          ctx.stroke();
          ctx.font = `800 ${Math.max(9, Math.round(cell * 0.30))}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = catVfx.accent;
          ctx.fillText(String(i + 1), wp.x, wp.y + 0.5);
          ctx.restore();
        }
      } else if (pi.type === 'time_lock' && Array.isArray(pi.selectedTimeLockCells) && pi.selectedTimeLockCells.length > 0) {
        for (let i = 0; i < pi.selectedTimeLockCells.length; i++) {
          const tk = pi.selectedTimeLockCells[i];
          const tp = gridToPixel(tk.r, tk.c);
          ctx.save();
          ctx.beginPath();
          ctx.arc(tp.x, tp.y, stoneRadius * 1.15, 0, Math.PI * 2);
          ctx.strokeStyle = pi.overclocked ? '#D4A017' : '#0EA5E9';
          ctx.lineWidth = Math.max(2.4, cell * 0.09);
          ctx.stroke();
          ctx.font = `800 ${Math.max(9, Math.round(cell * 0.28))}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#0284C7';
          ctx.fillText(`🕰️${i + 1}`, tp.x, tp.y - stoneRadius * 0.9);
          ctx.restore();
        }
      } else if (pi.type === 'chain_curse' && Array.isArray(pi.selectedChainCells) && pi.selectedChainCells.length > 0) {
        for (let i = 0; i < pi.selectedChainCells.length; i++) {
          const ck = pi.selectedChainCells[i];
          const cp = gridToPixel(ck.r, ck.c);
          ctx.save();
          ctx.beginPath();
          ctx.arc(cp.x, cp.y, stoneRadius * 1.15, 0, Math.PI * 2);
          ctx.strokeStyle = pi.overclocked ? '#D4A017' : '#DC2626';
          ctx.lineWidth = Math.max(2.4, cell * 0.09);
          ctx.stroke();
          ctx.font = `800 ${Math.max(9, Math.round(cell * 0.28))}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#DC2626';
          ctx.fillText(`⛓️${i + 1}`, cp.x, cp.y - stoneRadius * 0.9);
          ctx.restore();
        }
      } else if (pi.type === 'mimic_box' && Array.isArray(pi.selectedMimicCells) && pi.selectedMimicCells.length > 0) {
        for (let i = 0; i < pi.selectedMimicCells.length; i++) {
          const mk = pi.selectedMimicCells[i];
          const mp = gridToPixel(mk.r, mk.c);
          ctx.save();
          ctx.beginPath();
          ctx.arc(mp.x, mp.y, cell * 0.37, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(147, 51, 234, 0.72)';
          ctx.fill();
          ctx.strokeStyle = '#FDE047';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.font = `800 ${Math.max(9, Math.round(cell * 0.28))}px system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText(`👾${i + 1}`, mp.x, mp.y + 0.5);
          ctx.restore();
        }
      } else if (pi.type === 'blood_oath') {
        const sacList = Array.isArray(pi.selectedSacrificeCells) ? pi.selectedSacrificeCells : [];
        const protList = Array.isArray(pi.selectedProtectCells) ? pi.selectedProtectCells : [];
        for (let i = 0; i < sacList.length; i++) {
          const sp = gridToPixel(sacList[i].r, sacList[i].c);
          ctx.save();
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, stoneRadius * 1.15, 0, Math.PI * 2);
          ctx.strokeStyle = '#DC2626';
          ctx.lineWidth = Math.max(2.5, cell * 0.09);
          ctx.stroke();
          ctx.font = `900 ${Math.max(9, Math.round(cell * 0.28))}px system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#DC2626';
          ctx.fillText(`🩸${i + 1}`, sp.x, sp.y - stoneRadius * 0.9);
          ctx.restore();
        }
        for (let i = 0; i < protList.length; i++) {
          const pp = gridToPixel(protList[i].r, protList[i].c);
          ctx.save();
          ctx.beginPath();
          ctx.arc(pp.x, pp.y, stoneRadius * 1.18, 0, Math.PI * 2);
          ctx.strokeStyle = '#FACC15';
          ctx.lineWidth = Math.max(2.6, cell * 0.095);
          ctx.stroke();
          ctx.font = `900 ${Math.max(9, Math.round(cell * 0.27))}px system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#B91C1C';
          ctx.fillText('면역', pp.x, pp.y - stoneRadius * 0.9);
          ctx.restore();
        }
      } else if (pi.type === 'assassinate_pact' && Array.isArray(pi.selectedAssassinateCells) && pi.selectedAssassinateCells.length > 0) {
        for (let i = 0; i < pi.selectedAssassinateCells.length; i++) {
          const ak = pi.selectedAssassinateCells[i];
          const ap = gridToPixel(ak.r, ak.c);
          ctx.save();
          ctx.beginPath();
          ctx.arc(ap.x, ap.y, stoneRadius * 1.16, 0, Math.PI * 2);
          ctx.strokeStyle = '#B91C1C';
          ctx.lineWidth = Math.max(2.5, cell * 0.09);
          ctx.stroke();
          ctx.font = `800 ${Math.max(9, Math.round(cell * 0.28))}px system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#DC2626';
          ctx.fillText(`🗡️${i + 1}`, ap.x, ap.y - stoneRadius * 0.9);
          ctx.restore();
        }
      } else if (pi.type === 'cataclysm_swap' && pi.selectedNudgeStone) {
        const np = gridToPixel(pi.selectedNudgeStone.r, pi.selectedNudgeStone.c);
        ctx.save();
        ctx.beginPath();
        ctx.arc(np.x, np.y, stoneRadius * 1.16, 0, Math.PI * 2);
        ctx.strokeStyle = '#7C3AED';
        ctx.lineWidth = Math.max(2.6, cell * 0.095);
        ctx.stroke();
        ctx.restore();
      } else if (pi.selectedFirstCell) {
        const fp = gridToPixel(pi.selectedFirstCell.r, pi.selectedFirstCell.c);
        ctx.save();
        ctx.beginPath();
        ctx.arc(fp.x, fp.y, cell * 0.44, 0, Math.PI * 2);
        ctx.fillStyle = catVfx.fill(0.55);
        ctx.fill();
        ctx.strokeStyle = catVfx.accent;
        ctx.lineWidth = Math.max(2, cell * 0.08);
        ctx.stroke();
        ctx.font = `800 ${Math.max(9, Math.round(cell * 0.30))}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = catVfx.accent;
        ctx.fillText('1', fp.x, fp.y + 0.5);
        ctx.restore();
      }
      if (pi.selectedCenter) {
        const cAreaSize = pi.type === 'mirror_flip' ? 5 : 3;
        const area = game.getAreaCells ? game.getAreaCells(pi.selectedCenter.r, pi.selectedCenter.c, cAreaSize) : [];
        if (area.length > 0) {
          let minCR = area[0].r;
          let maxCR = area[0].r;
          let minCC = area[0].c;
          let maxCC = area[0].c;
          ctx.save();
          for (let i = 0; i < area.length; i++) {
            const ac = area[i];
            if (ac.r < minCR) minCR = ac.r;
            if (ac.r > maxCR) maxCR = ac.r;
            if (ac.c < minCC) minCC = ac.c;
            if (ac.c > maxCC) maxCC = ac.c;
            const ap = gridToPixel(ac.r, ac.c);
            const b = cell * 0.86;
            ctx.fillStyle = catVfx.fill(0.35);
            ctx.strokeStyle = catVfx.stroke(0.75);
            ctx.lineWidth = 1.4;
            ctx.fillRect(ap.x - b / 2, ap.y - b / 2, b, b);
            ctx.strokeRect(ap.x - b / 2, ap.y - b / 2, b, b);
          }
          const tl = gridToPixel(minCR, minCC);
          const br = gridToPixel(maxCR, maxCC);
          const padBox = cell * 0.48;
          ctx.strokeStyle = pi.overclocked ? 'rgba(212, 160, 23, 0.96)' : catVfx.stroke(0.95);
          ctx.lineWidth = Math.max(2.2, cell * 0.082);
          ctx.setLineDash([Math.max(5, cell * 0.16), Math.max(3, cell * 0.10)]);
          ctx.strokeRect(tl.x - padBox, tl.y - padBox, (br.x - tl.x) + padBox * 2, (br.y - tl.y) + padBox * 2);
          ctx.setLineDash([]);
          ctx.restore();
        }
      }
      if (pi.selectedStone) {
        keepAnimating = true;
        const sp = gridToPixel(pi.selectedStone.r, pi.selectedStone.c);
        const sPulse = 0.5 + 0.5 * Math.sin(now * 0.012);
        ctx.save();
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, stoneRadius * (1.16 + 0.10 * sPulse), 0, Math.PI * 2);
        ctx.strokeStyle = catVfx.accent;
        ctx.lineWidth = Math.max(2.6, cell * 0.10);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, stoneRadius * 0.98, 0, Math.PI * 2);
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = Math.max(1.3, cell * 0.045);
        ctx.setLineDash([Math.max(3, cell * 0.10), Math.max(2, cell * 0.08)]);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
      if (Array.isArray(pi.telekinesisMoves) && pi.telekinesisMoves.length > 0) {
        ctx.save();
        const badgeR = Math.max(5.5, cell * 0.19);
        const badgeFont = Math.max(8, Math.round(badgeR * 1.25));
        for (let i = 0; i < pi.telekinesisMoves.length; i++) {
          const mv = pi.telekinesisMoves[i];
          const fromP = gridToPixel(mv.from.r, mv.from.c);
          const toP = gridToPixel(mv.to.r, mv.to.c);
          ctx.setLineDash([4, 3]);
          ctx.strokeStyle = catVfx.stroke(0.92);
          ctx.lineWidth = Math.max(2, cell * 0.075);
          ctx.beginPath();
          ctx.moveTo(fromP.x, fromP.y);
          ctx.lineTo(toP.x, toP.y);
          ctx.stroke();
          ctx.setLineDash([]);
          drawStone(ctx, toP.x, toP.y, stoneRadius, mv.stone, 0.58, 1);
          ctx.beginPath();
          ctx.arc(toP.x, toP.y, stoneRadius * 1.04, 0, Math.PI * 2);
          ctx.strokeStyle = catVfx.accent;
          ctx.lineWidth = 2;
          ctx.stroke();

          // Click-to-cancel red X badge at top-right of queued destination
          const bx = toP.x + stoneRadius * 0.68;
          const by = toP.y - stoneRadius * 0.68;
          ctx.beginPath();
          ctx.arc(bx, by, badgeR, 0, Math.PI * 2);
          ctx.fillStyle = '#DC2626';
          ctx.fill();
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.font = `800 ${badgeFont}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText('✕', bx, by + 0.5);
        }
        ctx.restore();
      }
    }

    // 6.5 Placement Ripples (Pastel Ring Expanding Along Board Floor)
    if (state.rippleAnims.length > 0) {
      keepAnimating = true;
      const aliveRipples = [];
      for (let i = 0; i < state.rippleAnims.length; i++) {
        const rp = state.rippleAnims[i];
        const elapsed = now - rp.startTime;
        if (elapsed >= rp.duration) continue;
        aliveRipples.push(rp);
        const prog = elapsed / rp.duration;
        const fade = 1 - prog;
        const pt = gridToPixel(rp.r, rp.c);
        const pTheme = PLAYER_THEME_COLORS[rp.player] || PLAYER_THEME_COLORS[BLACK];
        ctx.save();
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, stoneRadius * (0.9 + prog * 1.45), 0, Math.PI * 2);
        ctx.strokeStyle = pTheme.rgba(0.55 * fade);
        ctx.lineWidth = Math.max(1.5, cell * 0.075 * fade);
        ctx.stroke();
        ctx.restore();
      }
      state.rippleAnims = aliveRipples;
    }

    // 7. Placed Stones + Rotating Gear + Temp Shields + Mutant Stones + Expiring Warnings + Joker Sky-Drop
    let activeGearHideSet = null;
    if (state.gearAnim) {
      const gElapsed = now - state.gearAnim.startTime;
      if (gElapsed < state.gearAnim.duration) {
        keepAnimating = true;
        const gProg = gElapsed / state.gearAnim.duration;
        const easeOut = 1 - Math.pow(1 - gProg, 3);
        const angle = easeOut * (Math.PI / 2);
        const { center, beforeCells } = state.gearAnim;
        const centerPt = gridToPixel(center.r, center.c);

        activeGearHideSet = new Set();
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            activeGearHideSet.add((center.r + dr) * n + (center.c + dc));
          }
        }

        ctx.save();
        ctx.translate(centerPt.x, centerPt.y);
        ctx.rotate(angle);
        const gearBox = cell * 3;
        const gHalf = gearBox / 2;
        const arm = Math.max(5, cell * 0.34);
        ctx.fillStyle = 'rgba(222, 176, 82, 0.16)';
        ctx.fillRect(-gHalf, -gHalf, gearBox, gearBox);
        ctx.strokeStyle = 'rgba(255, 212, 110, 0.72)';
        ctx.lineWidth = Math.max(1.6, cell * 0.07);
        ctx.setLineDash([Math.max(3, cell * 0.14), Math.max(3, cell * 0.12)]);
        ctx.strokeRect(-gHalf, -gHalf, gearBox, gearBox);
        ctx.setLineDash([]);
        drawGearBrackets(
          ctx,
          -gHalf,
          -gHalf,
          gearBox,
          arm,
          'rgba(255, 224, 134, 0.92)',
          Math.max(2.2, cell * 0.085)
        );

        for (let i = 0; i < beforeCells.length; i++) {
          const bc = beforeCells[i];
          if (bc.stone === EMPTY) continue;
          const lx = (bc.c - center.c) * cell;
          const ly = (bc.r - center.r) * cell;
          if (bc.stone === JOKER) {
            drawJokerStone(ctx, lx, ly, stoneRadius, 1, 1, 0);
          } else if (bc.stone === WALL) {
            const wBox = cell * 0.80;
            ctx.fillStyle = '#64748B';
            ctx.fillRect(lx - wBox / 2, ly - wBox / 2, wBox, wBox);
            ctx.strokeStyle = '#334155';
            ctx.lineWidth = 1.6;
            ctx.strokeRect(lx - wBox / 2, ly - wBox / 2, wBox, wBox);
          } else {
            const alpha = bc.isTemp ? 0.56 : 1;
            drawStone(ctx, lx, ly, stoneRadius, bc.stone, alpha, 1);
            if (bc.isMutant) {
              ctx.beginPath();
              ctx.arc(lx, ly, stoneRadius * 1.02, 0, Math.PI * 2);
              ctx.strokeStyle = 'rgba(217, 107, 255, 0.9)';
              ctx.lineWidth = Math.max(1.8, cell * 0.08);
              ctx.stroke();
            }
            if (bc.isTemp) {
              ctx.beginPath();
              ctx.arc(lx, ly, stoneRadius * 0.96, 0, Math.PI * 2);
              ctx.strokeStyle = 'rgba(92, 225, 230, 0.9)';
              ctx.lineWidth = Math.max(1.8, cell * 0.08);
              ctx.stroke();
            }
          }
        }
        ctx.restore();
      } else {
        state.gearAnim = null;
      }
    }

    const expiringMap = state.cachedExpiringMap;
    if (expiringMap.size > 0) {
      keepAnimating = true;
    }

    const mutantMap = new Map();
    if (game.isBalanceActive() && game.mutantStones && game.mutantStones.length > 0) {
      keepAnimating = true;
      for (let i = 0; i < game.mutantStones.length; i++) {
        const m = game.mutantStones[i];
        mutantMap.set(m.r * n + m.c, m);
      }
    }

    const tempMap = new Map();
    if (game.isBalanceActive() && game.tempStones && game.tempStones.length > 0) {
      for (let i = 0; i < game.tempStones.length; i++) {
        const ts = game.tempStones[i];
        tempMap.set(ts.r * n + ts.c, ts);
      }
    }

    const swapShieldMap = new Map();
    const domainShieldMap = new Map();
    const teleShieldMap = new Map();
    const afterimageShieldMap = new Map();
    if (game.isBalanceActive() && game.stoneImmunities && game.stoneImmunities.length > 0) {
      for (let i = 0; i < game.stoneImmunities.length; i++) {
        const imm = game.stoneImmunities[i];
        const k = imm.r * n + imm.c;
        if (imm.kind === 'swap_shield') swapShieldMap.set(k, imm);
        else if (imm.kind === 'domain_shield') domainShieldMap.set(k, imm);
        else if (imm.kind === 'telekinesis_shield') teleShieldMap.set(k, imm);
        else if (imm.kind === 'afterimage_shield') afterimageShieldMap.set(k, imm);
      }
    }

    const timeLockMap = new Map();
    const guardianStoneMap = new Map();
    const thornStoneMap = new Map();
    if (game.isBalanceActive()) {
      if (Array.isArray(game.timeLocks)) {
        for (let i = 0; i < game.timeLocks.length; i++) {
          const tl = game.timeLocks[i];
          if (tl) timeLockMap.set(tl.r * n + tl.c, tl);
        }
      }
      if (Array.isArray(game.guardianZones)) {
        for (let i = 0; i < game.guardianZones.length; i++) {
          const gz = game.guardianZones[i];
          if (gz && gz.turnsLeft > 0) guardianStoneMap.set(gz.r * n + gz.c, gz);
        }
      }
      if (Array.isArray(game.thornStones)) {
        for (let i = 0; i < game.thornStones.length; i++) {
          const ts = game.thornStones[i];
          if (ts && ts.turnsLeft > 0 && ts.counterCharges > 0) thornStoneMap.set(ts.r * n + ts.c, ts);
        }
      }
    }

    const lightningRodMap = new Map();
    const anchorMap = new Map();
    const anchorProtectedSet = new Set();
    if (game.isBalanceActive()) {
      const rods = Array.isArray(game.lightningRods)
        ? game.lightningRods
        : (game.mapState && Array.isArray(game.mapState.lightningRods) ? game.mapState.lightningRods : []);
      for (let i = 0; i < rods.length; i++) {
        lightningRodMap.set(rods[i].r * n + rods[i].c, rods[i]);
      }
      const anchors = Array.isArray(game.anchorStones)
        ? game.anchorStones
        : (game.mapState && Array.isArray(game.mapState.anchorStones) ? game.mapState.anchorStones : []);
      for (let i = 0; i < anchors.length; i++) {
        const an = anchors[i];
        if (!an || an.turnsLeft <= 0) continue;
        anchorMap.set(an.r * n + an.c, an);
        if (an.protectAdjacent) {
          for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
              if (dr === 0 && dc === 0) continue;
              const nr = an.r + dr;
              const nc = an.c + dc;
              if (game.isInSafeZone(nr, nc) && game.board[nr][nc] === an.owner) {
                anchorProtectedSet.add(nr * n + nc);
              }
            }
          }
        }
      }
    }

    const wallMap = new Map();
    if (game.isBalanceActive() && game.walls && game.walls.length > 0) {
      for (let i = 0; i < game.walls.length; i++) {
        wallMap.set(game.walls[i].r * n + game.walls[i].c, game.walls[i]);
      }
    }

    const bombMap = new Map();
    if (game.isBalanceActive() && game.bombs && game.bombs.length > 0) {
      for (let i = 0; i < game.bombs.length; i++) {
        bombMap.set(game.bombs[i].r * n + game.bombs[i].c, game.bombs[i]);
      }
    }

    const fakeMap = new Map();
    if (game.isBalanceActive() && game.fakeStones && game.fakeStones.length > 0) {
      for (let i = 0; i < game.fakeStones.length; i++) {
        fakeMap.set(game.fakeStones[i].r * n + game.fakeStones[i].c, game.fakeStones[i]);
      }
    }

    const permFullImmMap = new Map();
    if (game.isBalanceActive() && Array.isArray(game.permanentFullImmunity)) {
      for (let i = 0; i < game.permanentFullImmunity.length; i++) {
        const piImm = game.permanentFullImmunity[i];
        if (piImm) permFullImmMap.set(piImm.r * n + piImm.c, piImm);
      }
    }

    const crownStoneMap = new Map();
    if (game.isBalanceActive() && Array.isArray(game.crownStones)) {
      for (let i = 0; i < game.crownStones.length; i++) {
        const cs = game.crownStones[i];
        if (cs) crownStoneMap.set(cs.r * n + cs.c, cs);
      }
    }

    const lavaHeatCandidateSet = new Set();
    if (
      !game.gameOver &&
      game.mapState &&
      Array.isArray(game.mapState.lavaTiles) &&
      game.mapState.lavaTiles.length > 0 &&
      game.safeZone
    ) {
      const lsz = game.safeZone;
      const lViewer = getViewerColor();
      const lOnlineNow = isOnlineMode();
      const activeLava = [];
      for (let i = 0; i < game.mapState.lavaTiles.length; i++) {
        const lt = game.mapState.lavaTiles[i];
        if (!lt) continue;
        if (lt.r >= lsz.minRow && lt.r <= lsz.maxRow && lt.c >= lsz.minCol && lt.c <= lsz.maxCol) {
          activeLava.push(lt);
        }
      }
      if (activeLava.length > 0) {
        const hasDestroyImmunityOnClient = (rr, cc) => {
          if (typeof game.isStoneImmuneTo === 'function') {
            return game.isStoneImmuneTo(rr, cc, 'destroy');
          }
          const k = rr * n + cc;
          if (permFullImmMap.has(k) || wallMap.has(k) || domainShieldMap.has(k) || mutantMap.has(k)) {
            return true;
          }
          const temp = tempMap.get(k);
          if (temp && temp.isShield) return true;
          if (Array.isArray(game.stoneImmunities)) {
            for (let j = 0; j < game.stoneImmunities.length; j++) {
              const s = game.stoneImmunities[j];
              if (s && s.r === rr && s.c === cc) {
                if (s.kind === 'shield' || s.kind === 'domain_shield') return true;
                if (!s.effects || s.effects.includes('all') || s.effects.includes('destroy')) return true;
              }
            }
          }
          if (Array.isArray(game.sanctuaries)) {
            for (let j = 0; j < game.sanctuaries.length; j++) {
              const san = game.sanctuaries[j];
              if (san && san.r === rr && san.c === cc) return true;
            }
          }
          return false;
        };

        for (let i = 0; i < activeLava.length; i++) {
          const lt = activeLava[i];
          for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
              if (dr === 0 && dc === 0) continue;
              const nr = lt.r + dr;
              const nc = lt.c + dc;
              if (nr < lsz.minRow || nr > lsz.maxRow || nc < lsz.minCol || nc > lsz.maxCol) continue;
              const k = nr * n + nc;
              if (lavaHeatCandidateSet.has(k)) continue;
              const v = game.board[nr] && game.board[nr][nc];
              if (v !== BLACK && v !== WHITE && v !== BLUE) continue;
              if (lOnlineNow ? v === FOG_STONE : isFogCellHiddenForViewer(nr, nc)) continue;
              const fk = fakeMap.get(k);
              if (fk && lViewer && fk.owner === lViewer) continue;
              if (hasDestroyImmunityOnClient(nr, nc)) continue;
              lavaHeatCandidateSet.add(k);
            }
          }
        }
      }
    }

    // Highlight valid targets during pendingBonusPlacements (Crown reward placement)
    if (game.isBalanceActive() && !game.gameOver && game.pendingBonusPlacements && isHumanTurn()) {
      const bp = game.pendingBonusPlacements;
      const bTargets = isOnlineMode()
        ? (Array.isArray(game.validBonusTargets) ? game.validBonusTargets : [])
        : (typeof game.getValidBonusPlacementTargets === 'function' ? game.getValidBonusPlacementTargets() : []);
      if (bTargets.length > 0) {
        keepAnimating = true;
        const bPulse = 0.5 + 0.5 * Math.sin(now * 0.0085);
        const isJokerBonus = bp.stoneType === 'joker';
        ctx.save();
        for (let i = 0; i < bTargets.length; i++) {
          const bt = bTargets[i];
          const bPt = gridToPixel(bt.r, bt.c);
          ctx.beginPath();
          ctx.arc(bPt.x, bPt.y, cell * (0.20 + 0.05 * bPulse), 0, Math.PI * 2);
          ctx.fillStyle = isJokerBonus
            ? `rgba(234, 179, 8, ${(0.28 + 0.20 * bPulse).toFixed(3)})`
            : `rgba(14, 165, 233, ${(0.26 + 0.20 * bPulse).toFixed(3)})`;
          ctx.fill();
          ctx.strokeStyle = isJokerBonus ? '#CA8A04' : '#0284C7';
          ctx.lineWidth = Math.max(1.3, cell * 0.048);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    const activeJokerAnims = [];
    const jokerAnimMap = new Map();
    for (let i = 0; i < state.jokerAnims.length; i++) {
      const ja = state.jokerAnims[i];
      const elapsed = now - ja.startTime;
      if (elapsed < ja.duration) {
        keepAnimating = true;
        activeJokerAnims.push(ja);
        jokerAnimMap.set(ja.r * n + ja.c, elapsed / ja.duration);
      }
    }
    state.jokerAnims = activeJokerAnims;

    const activeMutantAnims = [];
    const mutantAnimMap = new Map();
    for (let i = 0; i < state.mutantAnims.length; i++) {
      const ma = state.mutantAnims[i];
      const elapsed = now - ma.startTime;
      if (elapsed < ma.duration) {
        keepAnimating = true;
        activeMutantAnims.push(ma);
        mutantAnimMap.set(ma.r * n + ma.c, elapsed / ma.duration);
      }
    }
    state.mutantAnims = activeMutantAnims;

    const activeMultiStoneAnims = [];
    const multiStoneAnimMap = new Map();
    for (let i = 0; i < state.multiStoneAnims.length; i++) {
      const msa = state.multiStoneAnims[i];
      const elapsed = now - msa.startTime;
      if (elapsed < msa.duration) {
        keepAnimating = true;
        activeMultiStoneAnims.push(msa);
        multiStoneAnimMap.set(msa.r * n + msa.c, elapsed / msa.duration);
      }
    }
    state.multiStoneAnims = activeMultiStoneAnims;

    const activeFogRevealAnims = [];
    const fogRevealMap = new Map();
    for (let i = 0; i < state.fogRevealAnims.length; i++) {
      const fra = state.fogRevealAnims[i];
      const elapsed = now - fra.startTime;
      if (elapsed < fra.duration) {
        keepAnimating = true;
        activeFogRevealAnims.push(fra);
        fogRevealMap.set(fra.r * n + fra.c, Math.max(0, Math.min(1, elapsed / fra.duration)));
      }
    }
    state.fogRevealAnims = activeFogRevealAnims;

    let activeSwapHideSet = null;
    if (state.swapAnim) {
      const swElapsed = now - state.swapAnim.startTime;
      if (swElapsed < (state.swapAnim.flyDuration || 650)) {
        keepAnimating = true;
        activeSwapHideSet = new Set([
          state.swapAnim.own.r * n + state.swapAnim.own.c,
          state.swapAnim.opp.r * n + state.swapAnim.opp.c
        ]);
      }
    }

    let activeMoveHideSet = null;
    if (state.stoneMoveAnims.length > 0) {
      for (let i = 0; i < state.stoneMoveAnims.length; i++) {
        const ma = state.stoneMoveAnims[i];
        const flyDur = ma.flyDuration || 580;
        if (now - ma.startTime < flyDur && Array.isArray(ma.moves) && ma.moves.length > 0) {
          keepAnimating = true;
          if (!activeMoveHideSet) activeMoveHideSet = new Set();
          for (let j = 0; j < ma.moves.length; j++) {
            const mv = ma.moves[j];
            if (mv && mv.to) {
              activeMoveHideSet.add(mv.to.r * n + mv.to.c);
            }
          }
        }
      }
    }

    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const stone = game.board[r][c];
        if (stone === EMPTY) {
          if (!isOnlineMode() && hasActiveFogOrSmokeOnClient() && game.isFogGhostAt && game.isFogGhostAt(r, c)) {
            const gPt = gridToPixel(r, c);
            const gInactive = game.isBalanceActive() && !game.isInSafeZone(r, c);
            const gAlpha = gInactive ? 0.35 : 1;
            const peekEmptyEntry = getPeekedFogStoneAt(r, c);
            const visGhost = (peekEmptyEntry && peekEmptyEntry.isGhost) ? peekEmptyEntry : getVisibleFogGhostAt(r, c);
            if (visGhost) {
              drawFogGhostStone(ctx, gPt.x, gPt.y, stoneRadius, cell, visGhost.owner, Boolean(peekEmptyEntry));
            } else {
              drawStone(ctx, gPt.x, gPt.y, stoneRadius, FOG_STONE, gAlpha, 1);
            }
          }
          continue;
        }
        if (activeGearHideSet && activeGearHideSet.has(r * n + c)) continue;
        if (activeSwapHideSet && activeSwapHideSet.has(r * n + c)) continue;
        if (activeMoveHideSet && activeMoveHideSet.has(r * n + c)) continue;

        const pt = gridToPixel(r, c);
        const isInactive = game.isBalanceActive() && !game.isInSafeZone(r, c);
        const fogRevProg = fogRevealMap.get(r * n + c);
        const fogFadeAlpha = fogRevProg !== undefined
          ? 0.05 + 0.95 * (1 - Math.pow(1 - fogRevProg, 2.2))
          : 1;
        const stoneAlpha = (isInactive ? 0.35 : 1) * fogFadeAlpha;

        if (stone === FOG_STONE || (!isOnlineMode() && isFogCellHiddenForViewer(r, c))) {
          // Masked gray '?' stone: reveal actual color/ghost only on caster placement turn or during fog_peek
          const peekEntry = getPeekedFogStoneAt(r, c);
          if (peekEntry && peekEntry.owner) {
            if (peekEntry.isGhost) {
              drawFogGhostStone(ctx, pt.x, pt.y, stoneRadius, cell, peekEntry.owner, true);
            } else {
              drawStone(ctx, pt.x, pt.y, stoneRadius, peekEntry.owner, Math.min(stoneAlpha, 0.86), 1);
              ctx.save();
              ctx.beginPath();
              ctx.arc(pt.x, pt.y, stoneRadius * 1.08, 0, Math.PI * 2);
              ctx.setLineDash([Math.max(3, cell * 0.11), Math.max(2, cell * 0.08)]);
              ctx.strokeStyle = '#0D9488';
              ctx.lineWidth = Math.max(1.7, cell * 0.07);
              ctx.stroke();
              ctx.setLineDash([]);
              ctx.font = `700 ${Math.max(8, Math.round(cell * 0.24))}px system-ui, sans-serif`;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillStyle = '#0F766E';
              ctx.fillText('🔭', pt.x + stoneRadius * 0.55, pt.y - stoneRadius * 0.55);
              ctx.restore();
            }
          } else {
            const visGhost = getVisibleFogGhostAt(r, c);
            if (visGhost) {
              drawFogGhostStone(ctx, pt.x, pt.y, stoneRadius, cell, visGhost.owner, false);
            } else {
              drawStone(ctx, pt.x, pt.y, stoneRadius, FOG_STONE, stoneAlpha, 1);
            }
          }
          continue;
        }

        if (stone === WALL) {
          const wInfo = wallMap.get(r * n + c);
          const isOcWall = Boolean(wInfo && wInfo.overclocked);
          const wSize = cell * 0.82;
          const wHalf = wSize / 2;
          ctx.save();
          ctx.globalAlpha = stoneAlpha;
          ctx.fillStyle = isOcWall ? '#64707D' : '#7A828E';
          ctx.fillRect(pt.x - wHalf, pt.y - wHalf, wSize, wSize);
          if (isOcWall) {
            const goldRim = ctx.createLinearGradient(pt.x - wHalf, pt.y - wHalf, pt.x + wHalf, pt.y + wHalf);
            goldRim.addColorStop(0, '#FEF08A');
            goldRim.addColorStop(0.38, '#D4A017');
            goldRim.addColorStop(0.72, '#92400E');
            goldRim.addColorStop(1, '#F6D365');
            ctx.strokeStyle = goldRim;
            ctx.lineWidth = Math.max(2.3, cell * 0.088);
            ctx.strokeRect(pt.x - wHalf, pt.y - wHalf, wSize, wSize);

            const bevelInset = Math.max(2.1, cell * 0.08);
            ctx.strokeStyle = 'rgba(254, 243, 199, 0.82)';
            ctx.lineWidth = 1;
            ctx.strokeRect(pt.x - wHalf + bevelInset, pt.y - wHalf + bevelInset, wSize - bevelInset * 2, wSize - bevelInset * 2);
          } else {
            ctx.strokeStyle = '#334155';
            ctx.lineWidth = Math.max(1.8, cell * 0.07);
            ctx.strokeRect(pt.x - wHalf, pt.y - wHalf, wSize, wSize);
          }
          // Brick line detail
          ctx.strokeStyle = isOcWall ? 'rgba(253, 230, 138, 0.55)' : 'rgba(226, 232, 240, 0.45)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(pt.x - wHalf + 2, pt.y);
          ctx.lineTo(pt.x + wHalf - 2, pt.y);
          ctx.moveTo(pt.x, pt.y - wHalf + 2);
          ctx.lineTo(pt.x, pt.y);
          ctx.stroke();
          ctx.font = `800 ${Math.max(8, Math.round(cell * 0.28))}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = isOcWall ? '#FEF08A' : '#F8FAFC';
          ctx.fillText(wInfo && typeof wInfo.turnsLeft === 'number' ? `벽${wInfo.turnsLeft}` : '벽', pt.x, pt.y + 0.5);
          ctx.restore();
          continue;
        }

        if (stone === JOKER) {
          let dropOffsetY = 0;
          let jokerScale = 1;
          const jProg = jokerAnimMap.get(r * n + c);
          if (jProg !== undefined) {
            const easeOut = 1 - Math.pow(1 - jProg, 3);
            dropOffsetY = -cell * 2.1 * (1 - easeOut);
            jokerScale = 1.15 - 0.15 * easeOut;

            if (jProg > 0.45) {
              const ringP = (jProg - 0.45) / 0.55;
              ctx.save();
              ctx.beginPath();
              ctx.arc(pt.x, pt.y, stoneRadius * (1 + ringP * 1.1), 0, Math.PI * 2);
              ctx.strokeStyle = `rgba(255, 215, 95, ${(1 - ringP) * 0.85})`;
              ctx.lineWidth = Math.max(1.5, cell * 0.08);
              ctx.stroke();
              ctx.restore();
            }
          }
          drawJokerStone(ctx, pt.x, pt.y, stoneRadius, stoneAlpha, jokerScale, dropOffsetY);
          continue;
        }

        let scale = 1;
        if (state.stoneAnim && state.stoneAnim.r === r && state.stoneAnim.c === c) {
          const elapsed = now - state.stoneAnim.startTime;
          const progress = Math.min(1, elapsed / state.stoneAnim.duration);
          if (progress < 1) {
            keepAnimating = true;
            // Smooth drop-in settle curve
            const easeOut = 1 - Math.pow(1 - progress, 3);
            scale = 1.24 - 0.24 * easeOut;
          } else {
            state.stoneAnim = null;
          }
        } else {
          const multiProg = multiStoneAnimMap.get(r * n + c);
          if (multiProg !== undefined) {
            const easeOut = 1 - Math.pow(1 - multiProg, 3);
            scale = 1.24 - 0.24 * easeOut;
          }
        }

        const tempInfo = !isInactive ? tempMap.get(r * n + c) : null;
        const mutantInfo = !isInactive ? mutantMap.get(r * n + c) : null;

        if (tempInfo) {
          drawStone(ctx, pt.x, pt.y, stoneRadius, stone, isInactive ? 0.35 : 0.96, scale);
          ctx.save();
          // Metallic Shield Outer Rim (+ Double Gold Shield Rings when Overclocked)
          if (tempInfo.overclocked) {
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, stoneRadius * 1.15, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(212, 160, 23, 0.96)';
            ctx.lineWidth = Math.max(1.9, cell * 0.072);
            ctx.stroke();
          }

          ctx.beginPath();
          ctx.arc(pt.x, pt.y, stoneRadius * 1.03, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(43, 108, 176, 0.92)';
          ctx.lineWidth = Math.max(2.0, cell * 0.08);
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(pt.x, pt.y, stoneRadius * (tempInfo.overclocked ? 0.90 : 0.88), 0, Math.PI * 2);
          ctx.setLineDash([Math.max(2.5, cell * 0.1), Math.max(2, cell * 0.08)]);
          ctx.strokeStyle = tempInfo.overclocked ? 'rgba(250, 204, 21, 0.96)' : 'rgba(133, 184, 240, 0.92)';
          ctx.lineWidth = Math.max(1.3, cell * 0.048);
          ctx.stroke();
          ctx.setLineDash([]);

          const showCountdown =
            (tempInfo.isShield || viewerColor === tempInfo.owner) &&
            typeof tempInfo.turnsLeft === 'number';
          const tFont = Math.max(9, Math.round(stoneRadius * (showCountdown ? 0.86 : 0.78)));
          ctx.font = `800 ${tFont}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = tempInfo.overclocked ? (stone === WHITE ? '#92400E' : '#FEF08A') : (stone === WHITE ? '#2B6CB0' : '#EDF5FF');
          ctx.fillText(showCountdown ? String(tempInfo.turnsLeft) : '🛡️', pt.x, pt.y + 0.5);
          ctx.restore();
          continue;
        }

        if (mutantInfo) {
          let mDropY = 0;
          let mScale = 1;
          const mProg = mutantAnimMap.get(r * n + c);
          if (mProg !== undefined) {
            const easeOut = 1 - Math.pow(1 - mProg, 3);
            mDropY = -cell * 1.8 * (1 - easeOut);
            mScale = 1.15 - 0.15 * easeOut;
          }
          drawStone(ctx, pt.x, pt.y + mDropY, stoneRadius, stone, stoneAlpha, scale * mScale);

          const mPulse = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(now * 0.009));
          ctx.save();
          ctx.beginPath();
          ctx.arc(pt.x, pt.y + mDropY, stoneRadius * 1.02, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(217, 107, 255, ${0.55 + 0.4 * mPulse})`;
          ctx.lineWidth = Math.max(2, cell * 0.09);
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(pt.x, pt.y + mDropY, stoneRadius * 0.86, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(56, 242, 216, ${0.45 + 0.35 * (1 - mPulse)})`;
          ctx.lineWidth = Math.max(1.2, cell * 0.05);
          ctx.stroke();

          const mFont = Math.max(10, Math.round(stoneRadius * 0.92));
          ctx.font = `800 ${mFont}px system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = stone === WHITE ? '#6b1894' : '#f7d9ff';
          ctx.fillText('↻', pt.x, pt.y + mDropY + 0.5);
          ctx.restore();
          continue;
        }

        drawStone(ctx, pt.x, pt.y, stoneRadius, stone, stoneAlpha, scale);

        const swapImmInfo = !isInactive ? swapShieldMap.get(r * n + c) : null;
        if (swapImmInfo) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, stoneRadius * 1.14, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(212, 160, 23, 0.96)';
          ctx.lineWidth = Math.max(2.1, cell * 0.088);
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(pt.x, pt.y, stoneRadius * 0.96, 0, Math.PI * 2);
          ctx.setLineDash([Math.max(2.5, cell * 0.09), Math.max(2, cell * 0.07)]);
          ctx.strokeStyle = 'rgba(253, 224, 71, 0.96)';
          ctx.lineWidth = Math.max(1.3, cell * 0.048);
          ctx.stroke();
          ctx.setLineDash([]);

          if (typeof swapImmInfo.turnsLeft === 'number') {
            const bR = Math.max(5.5, cell * 0.19);
            const bx = pt.x + stoneRadius * 0.68;
            const by = pt.y - stoneRadius * 0.68;
            ctx.beginPath();
            ctx.arc(bx, by, bR, 0, Math.PI * 2);
            ctx.fillStyle = '#FFFBEB';
            ctx.fill();
            ctx.strokeStyle = '#D4A017';
            ctx.lineWidth = 1.2;
            ctx.stroke();

            ctx.font = `800 ${Math.max(7, Math.round(cell * 0.22))}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = '#B45309';
            ctx.fillText(String(swapImmInfo.turnsLeft), bx, by + 0.5);
          }
          ctx.restore();
        }

        const domainImmInfo = !isInactive ? domainShieldMap.get(r * n + c) : null;
        if (domainImmInfo) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, stoneRadius * 1.11, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(184, 50, 86, 0.90)';
          ctx.lineWidth = Math.max(2.0, cell * 0.08);
          ctx.stroke();
          const bR = Math.max(5.5, cell * 0.19);
          const bx = pt.x - stoneRadius * 0.68;
          const by = pt.y - stoneRadius * 0.68;
          ctx.beginPath();
          ctx.arc(bx, by, bR, 0, Math.PI * 2);
          ctx.fillStyle = '#FDF2F4';
          ctx.fill();
          ctx.strokeStyle = '#B83256';
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.font = `800 ${Math.max(7, Math.round(cell * 0.22))}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#B83256';
          ctx.fillText('∞', bx, by + 0.5);
          ctx.restore();
        }

        const teleImmInfo = !isInactive ? teleShieldMap.get(r * n + c) : null;
        if (teleImmInfo) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, stoneRadius * 1.10, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(110, 71, 201, 0.88)';
          ctx.lineWidth = Math.max(1.8, cell * 0.075);
          ctx.stroke();
          if (typeof teleImmInfo.turnsLeft === 'number') {
            const bR = Math.max(5.5, cell * 0.18);
            const bx = pt.x + stoneRadius * 0.68;
            const by = pt.y + stoneRadius * 0.68;
            ctx.beginPath();
            ctx.arc(bx, by, bR, 0, Math.PI * 2);
            ctx.fillStyle = '#F4EFFE';
            ctx.fill();
            ctx.strokeStyle = '#6E47C9';
            ctx.lineWidth = 1.1;
            ctx.stroke();
            ctx.font = `800 ${Math.max(7, Math.round(cell * 0.21))}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = '#5B21B6';
            ctx.fillText(String(teleImmInfo.turnsLeft), bx, by + 0.5);
          }
          ctx.restore();
        }

        const bombInfo = !isInactive ? bombMap.get(r * n + c) : null;
        if (bombInfo) {
          keepAnimating = true;
          const pulse = 0.5 + 0.5 * Math.sin(now * 0.015);
          const urgent = bombInfo.turnsLeft <= 1;
          const isOcBomb = Boolean(bombInfo.overclocked || (bombInfo.areaSize || 3) >= 4);
          ctx.save();
          if (isOcBomb) {
            ctx.save();
            ctx.translate(pt.x, pt.y);
            ctx.rotate(now * 0.0028);
            const goldRingR = stoneRadius * 1.19;
            ctx.beginPath();
            ctx.arc(0, 0, goldRingR, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(212, 160, 23, 0.96)';
            ctx.lineWidth = Math.max(1.8, cell * 0.068);
            ctx.setLineDash([Math.max(3.5, cell * 0.13), Math.max(2.5, cell * 0.09)]);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.beginPath();
            for (let t = 0; t < 4; t++) {
              const ang = (Math.PI / 2) * t;
              ctx.moveTo(Math.cos(ang) * (goldRingR - cell * 0.05), Math.sin(ang) * (goldRingR - cell * 0.05));
              ctx.lineTo(Math.cos(ang) * (goldRingR + cell * 0.08), Math.sin(ang) * (goldRingR + cell * 0.08));
            }
            ctx.strokeStyle = '#FEF08A';
            ctx.lineWidth = Math.max(1.4, cell * 0.05);
            ctx.stroke();
            ctx.restore();
          }

          ctx.beginPath();
          ctx.arc(pt.x, pt.y, stoneRadius * (1.03 + (urgent ? 0.12 : 0.06) * pulse), 0, Math.PI * 2);
          ctx.strokeStyle = urgent
            ? `rgba(220, 38, 38, ${(0.72 + 0.28 * pulse).toFixed(3)})`
            : `rgba(234, 88, 12, ${(0.60 + 0.32 * pulse).toFixed(3)})`;
          ctx.lineWidth = Math.max(urgent ? 2.5 : 2.0, cell * (urgent ? 0.09 : 0.075));
          ctx.setLineDash([Math.max(3, cell * 0.12), Math.max(2, cell * 0.08)]);
          ctx.stroke();
          ctx.setLineDash([]);
          const bFont = Math.max(8, Math.round(stoneRadius * 0.82));
          ctx.font = `800 ${bFont}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = stone === WHITE ? '#B82E2E' : '#FFE4E6';
          ctx.fillText(`💣${bombInfo.turnsLeft}`, pt.x, pt.y + 0.5);
          ctx.restore();
        }

        const fakeInfo = !isInactive ? fakeMap.get(r * n + c) : null;
        if (fakeInfo && viewerColor && fakeInfo.owner === viewerColor) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, stoneRadius * 1.06, 0, Math.PI * 2);
          ctx.setLineDash([Math.max(3, cell * 0.11), Math.max(2, cell * 0.08)]);
          ctx.strokeStyle = 'rgba(201, 106, 27, 0.92)';
          ctx.lineWidth = Math.max(1.8, cell * 0.075);
          ctx.stroke();
          ctx.setLineDash([]);
          const fFont = Math.max(7, Math.round(cell * 0.22));
          ctx.font = `800 ${fFont}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = stone === WHITE ? '#9A4A0A' : '#FFF7ED';
          ctx.fillText(`가짜${fakeInfo.turnsLeft}`, pt.x, pt.y + 0.5);
          ctx.restore();
        }

        const rodInfo = !isInactive ? lightningRodMap.get(r * n + c) : null;
        if (rodInfo) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, stoneRadius * 1.12, 0, Math.PI * 2);
          ctx.strokeStyle = rodInfo.overclocked ? '#D4A017' : '#2563EB';
          ctx.lineWidth = Math.max(2.0, cell * 0.08);
          ctx.stroke();
          const bR = Math.max(5.5, cell * 0.20);
          const bx = pt.x + stoneRadius * 0.68;
          const by = pt.y - stoneRadius * 0.68;
          ctx.beginPath();
          ctx.arc(bx, by, bR, 0, Math.PI * 2);
          ctx.fillStyle = '#EFF6FF';
          ctx.fill();
          ctx.strokeStyle = rodInfo.overclocked ? '#D4A017' : '#2563EB';
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.font = `800 ${Math.max(7, Math.round(cell * 0.21))}px system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#1D4ED8';
          ctx.fillText('⚡', bx, by + 0.5);
          ctx.restore();
        }

        const anchorInfo = !isInactive ? anchorMap.get(r * n + c) : null;
        if (anchorInfo) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, stoneRadius * 1.12, 0, Math.PI * 2);
          ctx.strokeStyle = anchorInfo.protectAdjacent ? '#D4A017' : '#0284C7';
          ctx.lineWidth = Math.max(2.1, cell * 0.085);
          ctx.stroke();
          const bR = Math.max(6, cell * 0.21);
          const bx = pt.x + stoneRadius * 0.68;
          const by = pt.y + stoneRadius * 0.68;
          ctx.beginPath();
          ctx.arc(bx, by, bR, 0, Math.PI * 2);
          ctx.fillStyle = '#F0F9FF';
          ctx.fill();
          ctx.strokeStyle = anchorInfo.protectAdjacent ? '#D4A017' : '#0284C7';
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.font = `800 ${Math.max(7, Math.round(cell * 0.20))}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#0369A1';
          ctx.fillText(`⚓${anchorInfo.turnsLeft}`, bx, by + 0.5);
          ctx.restore();
        } else if (!isInactive && anchorProtectedSet.has(r * n + c)) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, stoneRadius * 1.08, 0, Math.PI * 2);
          ctx.setLineDash([Math.max(3, cell * 0.10), Math.max(2, cell * 0.07)]);
          ctx.strokeStyle = 'rgba(212, 160, 23, 0.88)';
          ctx.lineWidth = Math.max(1.5, cell * 0.06);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }

        // 9-Item Persistent Stone Badges: time_lock (oldest-exempt + OC destroyShield), guardian_decoy, thorn_stone, afterimage_shield
        const tlInfo = !isInactive ? timeLockMap.get(r * n + c) : null;
        if (tlInfo) {
          ctx.save();
          // 1) Separate OC double-border destroy shield ring (destroyShieldCount > 0)
          if (tlInfo.destroyShieldCount > 0) {
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, stoneRadius * 1.18, 0, Math.PI * 2);
            ctx.strokeStyle = '#D4A017';
            ctx.lineWidth = Math.max(1.8, cell * 0.07);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, stoneRadius * 1.07, 0, Math.PI * 2);
            ctx.strokeStyle = '#38BDF8';
            ctx.lineWidth = Math.max(1.5, cell * 0.058);
            ctx.stroke();
          } else if (tlInfo.timeLockTurns > 0) {
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, stoneRadius * 1.09, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(14, 165, 233, 0.85)';
            ctx.lineWidth = Math.max(1.6, cell * 0.062);
            ctx.stroke();
          }
          // 2) Permanent oldest-removal exemption clock/lock mini badge
          if (tlInfo.permanentOldestExempt) {
            const bR = Math.max(5.5, cell * 0.19);
            const bx = pt.x - stoneRadius * 0.68;
            const by = pt.y - stoneRadius * 0.68;
            ctx.beginPath();
            ctx.arc(bx, by, bR, 0, Math.PI * 2);
            ctx.fillStyle = '#0F172A';
            ctx.fill();
            ctx.strokeStyle = tlInfo.destroyShieldCount > 0 ? '#FDE047' : '#38BDF8';
            ctx.lineWidth = 1.25;
            ctx.stroke();
            ctx.font = `800 ${Math.max(7, Math.round(cell * 0.20))}px system-ui, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = '#F8FAFC';
            ctx.fillText('🕰️', bx, by + 0.5);
          }
          ctx.restore();
        }

        const gzInfo = !isInactive ? guardianStoneMap.get(r * n + c) : null;
        if (gzInfo) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, stoneRadius * 1.14, 0, Math.PI * 2);
          ctx.strokeStyle = gzInfo.overclocked ? '#D4A017' : '#0EA5E9';
          ctx.lineWidth = Math.max(2.2, cell * 0.085);
          ctx.stroke();
          const bR = Math.max(6, cell * 0.21);
          const bx = pt.x + stoneRadius * 0.68;
          const by = pt.y - stoneRadius * 0.68;
          ctx.beginPath();
          ctx.arc(bx, by, bR, 0, Math.PI * 2);
          ctx.fillStyle = '#E0F2FE';
          ctx.fill();
          ctx.strokeStyle = gzInfo.overclocked ? '#D4A017' : '#0284C7';
          ctx.lineWidth = 1.25;
          ctx.stroke();
          ctx.font = `800 ${Math.max(7, Math.round(cell * 0.20))}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#0369A1';
          ctx.fillText(`🫧${gzInfo.turnsLeft}`, bx, by + 0.5);
          ctx.restore();
        }

        const thornInfo = !isInactive ? thornStoneMap.get(r * n + c) : null;
        if (thornInfo) {
          ctx.save();
          const spikes = 12;
          const innerR = stoneRadius * 0.98;
          const outerR = stoneRadius * 1.24;
          ctx.beginPath();
          for (let si = 0; si < spikes * 2; si++) {
            const ang = (si * Math.PI) / spikes;
            const rr = si % 2 === 0 ? outerR : innerR;
            const sx = pt.x + Math.cos(ang) * rr;
            const sy = pt.y + Math.sin(ang) * rr;
            if (si === 0) ctx.moveTo(sx, sy);
            else ctx.lineTo(sx, sy);
          }
          ctx.closePath();
          ctx.strokeStyle = thornInfo.overclocked ? '#D4A017' : '#E11D48';
          ctx.lineWidth = Math.max(1.8, cell * 0.068);
          ctx.stroke();
          const bR = Math.max(5.8, cell * 0.20);
          const bx = pt.x - stoneRadius * 0.68;
          const by = pt.y + stoneRadius * 0.68;
          ctx.beginPath();
          ctx.arc(bx, by, bR, 0, Math.PI * 2);
          ctx.fillStyle = '#FFF1F2';
          ctx.fill();
          ctx.strokeStyle = thornInfo.overclocked ? '#D4A017' : '#E11D48';
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.font = `800 ${Math.max(7, Math.round(cell * 0.20))}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#BE123C';
          ctx.fillText(`🛡️${thornInfo.turnsLeft}`, bx, by + 0.5);
          ctx.restore();
        }

        const aiShield = !isInactive ? afterimageShieldMap.get(r * n + c) : null;
        if (aiShield) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, stoneRadius * 1.12, 0, Math.PI * 2);
          ctx.setLineDash([Math.max(3, cell * 0.12), Math.max(2, cell * 0.08)]);
          ctx.strokeStyle = '#38BDF8';
          ctx.lineWidth = Math.max(1.9, cell * 0.072);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }

        // High-Risk Item #1: blood_oath Permanent Full Immunity — vivid red-gold double ring + "면역" shield badge
        const permImmInfo = !isInactive ? permFullImmMap.get(r * n + c) : null;
        if (permImmInfo) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, stoneRadius * 1.20, 0, Math.PI * 2);
          ctx.strokeStyle = '#DC2626';
          ctx.lineWidth = Math.max(2.2, cell * 0.082);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, stoneRadius * 1.07, 0, Math.PI * 2);
          ctx.strokeStyle = '#FACC15';
          ctx.lineWidth = Math.max(1.8, cell * 0.068);
          ctx.stroke();

          const pw = Math.max(22, cell * 0.72);
          const ph = Math.max(11, cell * 0.34);
          const px = pt.x - pw / 2;
          const py = pt.y - stoneRadius * 1.18 - ph * 0.45;
          ctx.beginPath();
          if (typeof ctx.roundRect === 'function') {
            ctx.roundRect(px, py, pw, ph, ph / 2);
          } else {
            ctx.rect(px, py, pw, ph);
          }
          ctx.fillStyle = '#991B1B';
          ctx.fill();
          ctx.strokeStyle = '#FDE047';
          ctx.lineWidth = 1.25;
          ctx.stroke();
          ctx.font = `900 ${Math.max(7.5, Math.round(cell * 0.22))}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#FEF08A';
          ctx.fillText('면역', pt.x, py + ph / 2 + 0.5);
          ctx.restore();
        }

        // High-Risk Item #2: last_stand Global Move/Convert Immunity — silver-teal fortress ring + "면역" mini badge
        const lsImmTurns = !isInactive &&
          game.lastStandImmunityTurns &&
          (stone === BLACK || stone === WHITE || stone === BLUE)
          ? (game.lastStandImmunityTurns[stone] || 0)
          : 0;
        if (lsImmTurns > 0) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, stoneRadius * 1.13, 0, Math.PI * 2);
          ctx.strokeStyle = '#0D9488';
          ctx.lineWidth = Math.max(2.0, cell * 0.075);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, stoneRadius * 1.03, 0, Math.PI * 2);
          ctx.setLineDash([Math.max(2.5, cell * 0.10), Math.max(2, cell * 0.07)]);
          ctx.strokeStyle = '#E2E8F0';
          ctx.lineWidth = Math.max(1.3, cell * 0.048);
          ctx.stroke();
          ctx.setLineDash([]);
          if (!permImmInfo) {
            const lw = Math.max(20, cell * 0.64);
            const lh = Math.max(10, cell * 0.30);
            const lx = pt.x - lw / 2;
            const ly = pt.y + stoneRadius * 0.72;
            ctx.beginPath();
            if (typeof ctx.roundRect === 'function') {
              ctx.roundRect(lx, ly, lw, lh, lh / 2);
            } else {
              ctx.rect(lx, ly, lw, lh);
            }
            ctx.fillStyle = '#0F766E';
            ctx.fill();
            ctx.strokeStyle = '#CCFBF1';
            ctx.lineWidth = 1.1;
            ctx.stroke();
            ctx.font = `800 ${Math.max(7, Math.round(cell * 0.20))}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = '#F0FDFA';
            ctx.fillText('면역', pt.x, ly + lh / 2 + 0.5);
          }
          ctx.restore();
        }

        // High-Risk Item #7: crown_gambit — golden crown icon + countdown ring (6->1)
        const crownInfo = !isInactive ? crownStoneMap.get(r * n + c) : null;
        if (crownInfo) {
          keepAnimating = true;
          const cPulse = 0.5 + 0.5 * Math.sin(now * 0.01);
          const ratio = Math.max(0, Math.min(1, (crownInfo.turnsRemaining || 0) / (CROWN_GAMBIT_TURNS || 6)));
          ctx.save();
          // Outer pulsing golden halo
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, stoneRadius * (1.22 + 0.06 * cPulse), 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(234, 179, 8, ${(0.55 + 0.40 * cPulse).toFixed(3)})`;
          ctx.lineWidth = Math.max(2.0, cell * 0.075);
          ctx.stroke();
          // Countdown progress arc
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, stoneRadius * 1.12, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
          ctx.strokeStyle = '#FEF08A';
          ctx.lineWidth = Math.max(2.6, cell * 0.095);
          ctx.lineCap = 'round';
          ctx.stroke();
          // Crown badge at top-center
          ctx.font = `900 ${Math.max(9, Math.round(cell * 0.34))}px system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#FACC15';
          ctx.fillText('👑', pt.x, pt.y - stoneRadius * 0.95);
          // Remaining turns badge at bottom-right
          const cbR = Math.max(6.2, cell * 0.22);
          const cbx = pt.x + stoneRadius * 0.72;
          const cby = pt.y + stoneRadius * 0.72;
          ctx.beginPath();
          ctx.arc(cbx, cby, cbR, 0, Math.PI * 2);
          ctx.fillStyle = '#713F12';
          ctx.fill();
          ctx.strokeStyle = '#FDE047';
          ctx.lineWidth = 1.4;
          ctx.stroke();
          ctx.font = `900 ${Math.max(8, Math.round(cell * 0.24))}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
          ctx.fillStyle = '#FEF08A';
          ctx.fillText(String(crownInfo.turnsRemaining), cbx, cby + 0.5);
          ctx.restore();
        }

        // Expiring oldest stone warning overlay: 3 turns before crack ring -> 1 turn before ⌛
        const expiringInfo = !isInactive ? expiringMap.get(r * n + c) : null;
        if (expiringInfo) {
          const isFinalTurn = game.turnsUntilShrink === 1;
          const speed = isFinalTurn ? 0.015 : 0.007;
          const pulse = 0.5 + 0.5 * (0.5 + 0.5 * Math.sin(now * speed));

          ctx.save();
          if (viewerColor && stone === viewerColor) {
            const ownerColor = stone === WHITE
              ? 'rgba(100, 116, 139, 0.85)'
              : (stone === BLUE ? 'rgba(43, 108, 176, 0.9)' : 'rgba(38, 41, 50, 0.88)');
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, stoneRadius * 1.14, 0, Math.PI * 2);
            ctx.strokeStyle = ownerColor;
            ctx.lineWidth = Math.max(2.2, cell * 0.09);
            ctx.stroke();
          }

          // Crack ring (균열 링)
          const crackColor = isFinalTurn
            ? `rgba(214, 69, 69, ${pulse})`
            : `rgba(201, 106, 27, ${pulse})`;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, stoneRadius * 0.98, 0, Math.PI * 2);
          ctx.setLineDash([Math.max(3, cell * 0.11), Math.max(2, cell * 0.08)]);
          ctx.strokeStyle = crackColor;
          ctx.lineWidth = Math.max(1.8, cell * 0.08);
          ctx.stroke();
          ctx.setLineDash([]);

          // Small radial crack notches
          ctx.strokeStyle = crackColor;
          ctx.lineWidth = Math.max(1.2, cell * 0.05);
          ctx.beginPath();
          for (let k = 0; k < 6; k++) {
            const ang = (k * Math.PI) / 3 + 0.35;
            const x1 = pt.x + Math.cos(ang) * stoneRadius * 0.72;
            const y1 = pt.y + Math.sin(ang) * stoneRadius * 0.72;
            const xMid = pt.x + Math.cos(ang + 0.14) * stoneRadius * 0.90;
            const yMid = pt.y + Math.sin(ang + 0.14) * stoneRadius * 0.90;
            const x2 = pt.x + Math.cos(ang - 0.06) * stoneRadius * 1.09;
            const y2 = pt.y + Math.sin(ang - 0.06) * stoneRadius * 1.09;
            ctx.moveTo(x1, y1);
            ctx.lineTo(xMid, yMid);
            ctx.lineTo(x2, y2);
          }
          ctx.stroke();

          if (isFinalTurn) {
            const badgeR = stoneRadius * 0.52;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, badgeR, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(255, 240, 240, ${0.88 * pulse})`;
            ctx.fill();
            ctx.strokeStyle = '#D64545';
            ctx.lineWidth = 1.2;
            ctx.stroke();

            const hgFont = Math.max(10, Math.round(stoneRadius * 0.82));
            ctx.font = `700 ${hgFont}px system-ui, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = '#D64545';
            ctx.fillText('⌛', pt.x, pt.y + 0.5);
          }
          ctx.restore();
        }

        // Lava adjacent 1-cell heat warning overlay (용암 인접 8방향 1칸 소각 후보)
        if (!isInactive && lavaHeatCandidateSet.has(r * n + c)) {
          const heatPulse = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(now * 0.009));
          keepAnimating = true;
          ctx.save();
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, stoneRadius * 1.07, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(239, 68, 68, ${heatPulse})`;
          ctx.lineWidth = Math.max(2.0, cell * 0.085);
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(pt.x, pt.y, stoneRadius * 0.94, 0, Math.PI * 2);
          ctx.setLineDash([Math.max(2.5, cell * 0.09), Math.max(2, cell * 0.07)]);
          ctx.strokeStyle = `rgba(251, 146, 60, ${0.88 * heatPulse})`;
          ctx.lineWidth = Math.max(1.4, cell * 0.055);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }

        // Move number (or ★ for initial cluster) / Latest Stone Diamond (◆) Point
        const isLastRaw = game.lastMove && (
          Array.isArray(game.lastMove.multiMarkers) && game.lastMove.multiMarkers.length > 0
            ? game.lastMove.multiMarkers.some((m) => m.r === r && m.c === c)
            : (game.lastMove.r === r && game.lastMove.c === c)
        );
        const isLast = Boolean(isLastRaw && (isOnlineMode() || !isFogCellHiddenForViewer(r, c)));
        ctx.save();
        ctx.globalAlpha = stoneAlpha;
        if (state.showMoveNumbers && !(expiringInfo && game.turnsUntilShrink === 1)) {
          const num = game.turnPlaced[r][c];
          const label = num === 0 ? '★' : String(num);
          const numFont = Math.max(9, Math.round(stoneRadius * (num >= 100 ? 0.68 : 0.82)));
          ctx.font = `700 ${numFont}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = stone === WHITE ? '#1E2028' : '#FFFFFF';
          ctx.fillText(label, pt.x, pt.y + 0.5);

          if (isLast) {
            const pulse = state.reduceMotion ? 0.5 : (0.5 + 0.5 * Math.sin(now * 0.0055));
            const innerColor = stone === WHITE ? '#D97706' : '#FCD34D';
            const outerAlpha = 0.28 + (1 - pulse) * 0.36;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, stoneRadius * (1.03 + pulse * 0.16), 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(245, 158, 11, ${outerAlpha.toFixed(3)})`;
            ctx.lineWidth = Math.max(1.4, stoneRadius * 0.085);
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(pt.x, pt.y, stoneRadius * (0.82 + (1 - pulse) * 0.06), 0, Math.PI * 2);
            ctx.strokeStyle = innerColor;
            ctx.lineWidth = Math.max(1.7, stoneRadius * 0.12);
            ctx.stroke();
          }
        } else if (isLast && !(expiringInfo && game.turnsUntilShrink === 1)) {
          const pulse = state.reduceMotion ? 0.5 : (0.5 + 0.5 * Math.sin(now * 0.0055));
          const innerColor = stone === WHITE ? '#D97706' : '#FCD34D';
          const outerAlpha = 0.3 + (1 - pulse) * 0.38;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, stoneRadius * (1.03 + pulse * 0.16), 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(245, 158, 11, ${outerAlpha.toFixed(3)})`;
          ctx.lineWidth = Math.max(1.4, stoneRadius * 0.085);
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(pt.x, pt.y, stoneRadius * (0.82 + (1 - pulse) * 0.06), 0, Math.PI * 2);
          ctx.strokeStyle = innerColor;
          ctx.lineWidth = Math.max(1.7, stoneRadius * 0.115);
          ctx.stroke();

          const dR = Math.max(3, stoneRadius * 0.24);
          ctx.beginPath();
          ctx.moveTo(pt.x, pt.y - dR);
          ctx.lineTo(pt.x + dR, pt.y);
          ctx.lineTo(pt.x, pt.y + dR);
          ctx.lineTo(pt.x - dR, pt.y);
          ctx.closePath();
          ctx.fillStyle = stone === WHITE ? '#2B6CB0' : '#FFFFFF';
          ctx.fill();
        }
        if (isLast && !state.reduceMotion && !game.gameOver) {
          keepAnimating = true;
        }
        ctx.restore();

        if (fogRevProg !== undefined && fogRevProg < 1) {
          const mistFade = 1 - fogRevProg;
          ctx.save();
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, stoneRadius * (1.02 + fogRevProg * 0.42), 0, Math.PI * 2);
          ctx.fillStyle = `rgba(209, 250, 229, ${(0.48 * mistFade).toFixed(3)})`;
          ctx.fill();
          ctx.strokeStyle = `rgba(16, 185, 129, ${(0.65 * mistFade).toFixed(3)})`;
          ctx.lineWidth = Math.max(1.4, cell * 0.055);
          ctx.stroke();
          ctx.restore();
        }

        if (!isInactive && isMyFogStoneCell(r, c)) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, stoneRadius * 1.12, 0, Math.PI * 2);
          ctx.setLineDash([Math.max(2.5, cell * 0.1), Math.max(2, cell * 0.08)]);
          ctx.strokeStyle = 'rgba(5, 150, 105, 0.90)';
          ctx.lineWidth = Math.max(1.6, cell * 0.065);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }
      }
    }

    // 7.5b Smoke Bomb Cloaking Fade-Out Layer (existing stones dissolving smoothly into smoke)
    if (Array.isArray(state.smokeCloakAnims) && state.smokeCloakAnims.length > 0) {
      const nextCloaks = [];
      for (let i = 0; i < state.smokeCloakAnims.length; i++) {
        const sc = state.smokeCloakAnims[i];
        const elapsed = now - sc.startTime;
        if (elapsed >= sc.duration) continue;
        keepAnimating = true;
        nextCloaks.push(sc);
        const prog = Math.max(0, Math.min(1, elapsed / sc.duration));
        const fadeAlpha = Math.pow(1 - prog, 1.8);
        const pt = gridToPixel(sc.r, sc.c);
        if (sc.stone === WALL) {
          const wSize = cell * 0.82;
          const wHalf = wSize / 2;
          ctx.save();
          ctx.globalAlpha = fadeAlpha;
          ctx.fillStyle = '#7A828E';
          ctx.fillRect(pt.x - wHalf, pt.y - wHalf, wSize, wSize);
          ctx.strokeStyle = '#334155';
          ctx.lineWidth = Math.max(1.4, cell * 0.06);
          ctx.strokeRect(pt.x - wHalf, pt.y - wHalf, wSize, wSize);
          ctx.restore();
        } else if (sc.stone === JOKER) {
          drawJokerStone(ctx, pt.x, pt.y, stoneRadius, fadeAlpha, 1 - prog * 0.08, 0);
        } else if (sc.stone === BLACK || sc.stone === WHITE || sc.stone === BLUE) {
          drawStone(ctx, pt.x, pt.y, stoneRadius, sc.stone, fadeAlpha, 1 - prog * 0.06);
        }
        // Soft enveloping smoke mist puff around dissolving stone (no shadowBlur)
        const mistAlpha = Math.sin(prog * Math.PI);
        if (mistAlpha > 0.01) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, stoneRadius * (0.95 + prog * 0.52), 0, Math.PI * 2);
          ctx.fillStyle = `rgba(203, 213, 225, ${(0.52 * mistAlpha).toFixed(3)})`;
          ctx.fill();
          ctx.strokeStyle = `rgba(148, 163, 184, ${(0.62 * mistAlpha).toFixed(3)})`;
          ctx.lineWidth = Math.max(1.3, cell * 0.05);
          ctx.stroke();
          ctx.restore();
        }
      }
      state.smokeCloakAnims = nextCloaks;
    }

    if (drawMapAerialOverlays(ctx, now, pad, cell, n)) {
      keepAnimating = true;
    }

    // 7.5c Persistent Chain Curse Links & Shackle Rings (chainedGroups)
    if (game.isBalanceActive() && Array.isArray(game.chainedGroups) && game.chainedGroups.length > 0) {
      keepAnimating = true;
      const cPulse = 0.65 + 0.35 * Math.sin(now * 0.008);
      for (let gi = 0; gi < game.chainedGroups.length; gi++) {
        const g = game.chainedGroups[gi];
        if (!g || !Array.isArray(g.cells) || g.cells.length < 2) continue;
        const pts = g.cells.map((pt) => gridToPixel(pt.r, pt.c));
        ctx.save();
        // Draw chain link connectors between each adjacent pair (and loop if 3)
        for (let piIdx = 0; piIdx < pts.length; piIdx++) {
          const pA = pts[piIdx];
          const pB = pts[(piIdx + 1) % pts.length];
          if (pts.length === 2 && piIdx === 1) break;
          ctx.beginPath();
          ctx.moveTo(pA.x, pA.y);
          ctx.lineTo(pB.x, pB.y);
          ctx.strokeStyle = g.sealOnBreak ? `rgba(212, 160, 23, ${(0.82 * cPulse).toFixed(3)})` : `rgba(185, 28, 28, ${(0.78 * cPulse).toFixed(3)})`;
          ctx.lineWidth = Math.max(3.2, cell * 0.12);
          ctx.setLineDash([Math.max(6, cell * 0.22), Math.max(4, cell * 0.14)]);
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(pA.x, pA.y);
          ctx.lineTo(pB.x, pB.y);
          ctx.strokeStyle = 'rgba(241, 245, 249, 0.92)';
          ctx.lineWidth = Math.max(1.3, cell * 0.045);
          ctx.setLineDash([Math.max(3, cell * 0.11), Math.max(7, cell * 0.25)]);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        // Shackle ring around every chained stone
        for (let si = 0; si < pts.length; si++) {
          const sp = pts[si];
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, stoneRadius * 1.13, 0, Math.PI * 2);
          ctx.setLineDash([Math.max(4, cell * 0.14), Math.max(2.5, cell * 0.09)]);
          ctx.strokeStyle = g.sealOnBreak ? '#D4A017' : '#DC2626';
          ctx.lineWidth = Math.max(2.2, cell * 0.085);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.restore();
      }
    }

    // 7.5d Fake-to-Real Materialization Transform VFX (mimic_box OC)
    if (Array.isArray(state.fakeMaterializeAnims) && state.fakeMaterializeAnims.length > 0) {
      const nextMat = [];
      for (let i = 0; i < state.fakeMaterializeAnims.length; i++) {
        const fm = state.fakeMaterializeAnims[i];
        const elapsed = now - fm.startTime;
        if (elapsed >= fm.duration) continue;
        keepAnimating = true;
        nextMat.push(fm);
        const prog = Math.max(0, Math.min(1, elapsed / fm.duration));
        const ease = 1 - Math.pow(1 - prog, 3);
        const pt = gridToPixel(fm.r, fm.c);
        const alphaSnap = 0.4 + 0.6 * ease;
        const scaleSnap = prog < 0.35 ? (1 + 0.26 * Math.sin((prog / 0.35) * Math.PI)) : 1;
        drawStone(ctx, pt.x, pt.y, stoneRadius, fm.owner, alphaSnap, scaleSnap);

        ctx.save();
        // Expanding golden-violet reality snap ring
        const ringR = stoneRadius * (0.9 + ease * 2.1);
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, ringR, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(212, 160, 23, ${(0.95 * (1 - prog)).toFixed(3)})`;
        ctx.lineWidth = Math.max(2.4, cell * 0.11 * (1 - prog * 0.6));
        ctx.stroke();

        const ringR2 = stoneRadius * (0.7 + ease * 1.45);
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, ringR2, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(168, 85, 247, ${(0.88 * (1 - prog)).toFixed(3)})`;
        ctx.lineWidth = Math.max(1.8, cell * 0.075 * (1 - prog * 0.5));
        ctx.stroke();

        // Central bright flash burst
        if (prog < 0.45) {
          const fAlpha = Math.sin((prog / 0.45) * Math.PI);
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, stoneRadius * (1.1 + prog * 0.5), 0, Math.PI * 2);
          ctx.fillStyle = `rgba(254, 249, 195, ${(0.72 * fAlpha).toFixed(3)})`;
          ctx.fill();
        }
        ctx.restore();
      }
      state.fakeMaterializeAnims = nextMat;
    }

    // 7.5e Dedicated Combat Reaction VFX (time_lock_shield, guardian_sacrifice, thorn_counter, chain_curse_break, shield_breaker)
    if (Array.isArray(state.combatVfxAnims) && state.combatVfxAnims.length > 0) {
      const nextCv = [];
      for (let i = 0; i < state.combatVfxAnims.length; i++) {
        const cv = state.combatVfxAnims[i];
        const elapsed = now - cv.startTime;
        if (elapsed >= cv.duration) continue;
        keepAnimating = true;
        nextCv.push(cv);
        const prog = Math.max(0, Math.min(1, elapsed / cv.duration));
        const fade = 1 - prog;
        ctx.save();
        if (cv.kind === 'time_lock_shield' && cv.pos) {
          const pt = gridToPixel(cv.pos.r, cv.pos.c);
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, stoneRadius * (1.05 + prog * 1.15), 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(56, 189, 248, ${(0.95 * fade).toFixed(3)})`;
          ctx.lineWidth = Math.max(2.6, cell * 0.11 * fade);
          ctx.stroke();
          for (let k = 0; k < 6; k++) {
            const ang = (k * Math.PI) / 3 + prog * 0.5;
            const d0 = stoneRadius * (0.95 + prog * 0.8);
            const d1 = stoneRadius * (1.2 + prog * 1.25);
            ctx.beginPath();
            ctx.moveTo(pt.x + Math.cos(ang) * d0, pt.y + Math.sin(ang) * d0);
            ctx.lineTo(pt.x + Math.cos(ang) * d1, pt.y + Math.sin(ang) * d1);
            ctx.strokeStyle = `rgba(254, 240, 138, ${(0.92 * fade).toFixed(3)})`;
            ctx.lineWidth = Math.max(1.8, cell * 0.065);
            ctx.stroke();
          }
        } else if (cv.kind === 'guardian_sacrifice' && cv.guardianPos) {
          const gPt = gridToPixel(cv.guardianPos.r, cv.guardianPos.c);
          if (cv.area) {
            const tl = gridToPixel(cv.area.minRow, cv.area.minCol);
            const br = gridToPixel(cv.area.maxRow, cv.area.maxCol);
            const ph = cell * 0.48;
            ctx.fillStyle = `rgba(56, 189, 248, ${(0.28 * fade).toFixed(3)})`;
            ctx.fillRect(tl.x - ph, tl.y - ph, (br.x - tl.x) + ph * 2, (br.y - tl.y) + ph * 2);
            ctx.strokeStyle = `rgba(2, 132, 199, ${(0.95 * fade).toFixed(3)})`;
            ctx.lineWidth = Math.max(2.4, cell * 0.09);
            ctx.strokeRect(tl.x - ph, tl.y - ph, (br.x - tl.x) + ph * 2, (br.y - tl.y) + ph * 2);
          }
          const saved = Array.isArray(cv.savedCells) ? cv.savedCells : [];
          for (let k = 0; k < saved.length; k++) {
            const sp = gridToPixel(saved[k].r, saved[k].c);
            ctx.beginPath();
            ctx.moveTo(sp.x, sp.y);
            ctx.lineTo(gPt.x, gPt.y);
            ctx.strokeStyle = `rgba(125, 211, 252, ${(0.88 * fade).toFixed(3)})`;
            ctx.lineWidth = Math.max(2.2, cell * 0.085);
            ctx.stroke();
          }
          ctx.beginPath();
          ctx.arc(gPt.x, gPt.y, cell * (0.4 + prog * 1.45), 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(56, 189, 248, ${(0.95 * fade).toFixed(3)})`;
          ctx.lineWidth = Math.max(3, cell * 0.12 * fade);
          ctx.stroke();
        } else if (cv.kind === 'thorn_counter' && cv.thornPos) {
          const tPt = gridToPixel(cv.thornPos.r, cv.thornPos.c);
          const hits = Array.isArray(cv.counterDestroyed) ? cv.counterDestroyed : [];
          for (let k = 0; k < hits.length; k++) {
            const hPt = gridToPixel(hits[k].r, hits[k].c);
            const curX = tPt.x + (hPt.x - tPt.x) * Math.min(1, prog * 1.8);
            const curY = tPt.y + (hPt.y - tPt.y) * Math.min(1, prog * 1.8);
            ctx.beginPath();
            ctx.moveTo(tPt.x, tPt.y);
            ctx.lineTo(curX, curY);
            ctx.strokeStyle = `rgba(225, 29, 72, ${(0.92 * fade).toFixed(3)})`;
            ctx.lineWidth = Math.max(2.8, cell * 0.10);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(hPt.x, hPt.y, cell * (0.25 + prog * 0.75), 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(251, 113, 133, ${(0.9 * fade).toFixed(3)})`;
            ctx.lineWidth = Math.max(2, cell * 0.08 * fade);
            ctx.stroke();
          }
        } else if (cv.kind === 'chain_curse_break') {
          const gCells = Array.isArray(cv.groupCells) ? cv.groupCells : [];
          for (let k = 0; k < gCells.length; k++) {
            const cp = gridToPixel(gCells[k].r, gCells[k].c);
            ctx.beginPath();
            ctx.arc(cp.x, cp.y, stoneRadius * (1.0 + prog * 1.3), 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(220, 38, 38, ${(0.95 * fade).toFixed(3)})`;
            ctx.lineWidth = Math.max(2.5, cell * 0.10 * fade);
            ctx.stroke();
          }
        } else if (cv.kind === 'shield_breaker' && cv.center) {
          const cPt = gridToPixel(cv.center.r, cv.center.c);
          const rad = cell * ((cv.areaSize === 3 ? 1.8 : 0.75) * (0.35 + 0.75 * prog));
          ctx.beginPath();
          ctx.arc(cPt.x, cPt.y, rad, 0, Math.PI * 2);
          ctx.strokeStyle = cv.overclocked
            ? `rgba(212, 160, 23, ${(0.95 * fade).toFixed(3)})`
            : `rgba(239, 68, 68, ${(0.95 * fade).toFixed(3)})`;
          ctx.lineWidth = Math.max(3, cell * 0.12 * fade);
          ctx.stroke();
          const bCells = Array.isArray(cv.brokenCells) ? cv.brokenCells : [];
          for (let k = 0; k < bCells.length; k++) {
            const bp = gridToPixel(bCells[k].r, bCells[k].c);
            const cr = cell * 0.34;
            ctx.beginPath();
            ctx.moveTo(bp.x - cr, bp.y - cr);
            ctx.lineTo(bp.x + cr, bp.y + cr);
            ctx.moveTo(bp.x + cr, bp.y - cr);
            ctx.lineTo(bp.x - cr, bp.y + cr);
            ctx.strokeStyle = `rgba(254, 240, 138, ${(0.95 * fade).toFixed(3)})`;
            ctx.lineWidth = Math.max(2.2, cell * 0.08);
            ctx.stroke();
          }
        }
        ctx.restore();
      }
      state.combatVfxAnims = nextCv;
    }

    // 7.5f Awakened 4-in-a-Row 1-Move Threat Warning (Board Marker & Guide Line, zero shadowBlur)
    const fourThreats = state.cachedFourWinThreats;
    if (!game.gameOver && fourThreats && Array.isArray(fourThreats.cells) && fourThreats.cells.length > 0) {
      keepAnimating = true;
      const tPulse = 0.5 + 0.5 * Math.sin(now * 0.0095);
      const tLines = Array.isArray(fourThreats.lines) ? fourThreats.lines : [];
      if (tLines.length > 0) {
        ctx.save();
        ctx.lineCap = 'round';
        for (let i = 0; i < tLines.length; i++) {
          const ln = tLines[i];
          if (!ln || !ln.from || !ln.to || (ln.from.r === ln.to.r && ln.from.c === ln.to.c)) continue;
          const p1 = gridToPixel(ln.from.r, ln.from.c);
          const p2 = gridToPixel(ln.to.r, ln.to.c);
          ctx.setLineDash([Math.max(5, cell * 0.18), Math.max(4, cell * 0.14)]);
          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.strokeStyle = `rgba(220, 38, 38, ${(0.20 + 0.14 * tPulse).toFixed(3)})`;
          ctx.lineWidth = Math.max(4.5, cell * 0.20);
          ctx.stroke();

          ctx.strokeStyle = `rgba(239, 68, 68, ${(0.62 + 0.24 * tPulse).toFixed(3)})`;
          ctx.lineWidth = Math.max(1.8, cell * 0.075);
          ctx.stroke();
        }
        ctx.setLineDash([]);
        ctx.restore();
      }

      const ownerFillMap = {
        [BLACK]: '#1E293B',
        [WHITE]: '#FFFFFF',
        [BLUE]: '#2563EB'
      };
      ctx.save();
      for (let i = 0; i < fourThreats.cells.length; i++) {
        const tc = fourThreats.cells[i];
        const pt = gridToPixel(tc.r, tc.c);
        const outerR = cell * (0.37 + 0.05 * tPulse);
        const innerR = cell * 0.28;

        ctx.beginPath();
        ctx.arc(pt.x, pt.y, innerR, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(220, 38, 38, ${(0.16 + 0.14 * tPulse).toFixed(3)})`;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(pt.x, pt.y, outerR, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(220, 38, 38, ${(0.76 + 0.22 * tPulse).toFixed(3)})`;
        ctx.lineWidth = Math.max(2.1, cell * 0.085);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(pt.x, pt.y, innerR, 0, Math.PI * 2);
        ctx.setLineDash([Math.max(3, cell * 0.10), Math.max(2, cell * 0.07)]);
        ctx.strokeStyle = `rgba(234, 179, 8, ${(0.82 + 0.16 * tPulse).toFixed(3)})`;
        ctx.lineWidth = Math.max(1.4, cell * 0.052);
        ctx.stroke();
        ctx.setLineDash([]);

        const lblFont = Math.max(9, Math.round(cell * 0.34));
        ctx.font = `900 ${lblFont}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.strokeStyle = '#991B1B';
        ctx.lineWidth = Math.max(2.2, cell * 0.09);
        ctx.strokeText('4!', pt.x, pt.y + 0.5);
        ctx.fillStyle = '#FEF08A';
        ctx.fillText('4!', pt.x, pt.y + 0.5);

        const owners = Array.isArray(tc.players) ? tc.players.slice(0, 3) : [];
        const dotR = Math.max(3.0, cell * 0.105);
        for (let oi = 0; oi < owners.length; oi++) {
          const op = owners[oi];
          const dx = pt.x + cell * 0.28 - oi * (dotR * 1.65);
          const dy = pt.y - cell * 0.28;
          ctx.beginPath();
          ctx.arc(dx, dy, dotR, 0, Math.PI * 2);
          ctx.fillStyle = ownerFillMap[op] || '#1E293B';
          ctx.fill();
          ctx.strokeStyle = op === WHITE ? '#64748B' : '#FEF08A';
          ctx.lineWidth = Math.max(1.0, cell * 0.036);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // 7.6 Pending Item Target Highlights & Effects (Caster only)
    if (isItemCaster) {
      keepAnimating = true;
      const pulse = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(now * 0.01));
      const pi = game.pendingItem;

      if (pi.type === 'swap' && pi.selectedOwn) {
        const ownPt = gridToPixel(pi.selectedOwn.r, pi.selectedOwn.c);
        ctx.save();
        ctx.beginPath();
        ctx.arc(ownPt.x, ownPt.y, stoneRadius * 1.12, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(72, 232, 255, 0.95)';
        ctx.lineWidth = Math.max(2.6, cell * 0.12);
        ctx.stroke();
        ctx.restore();
      }

      if (pi.type === 'force_target' && pi.step === 2 && pi.selectedFirstForce) {
        const firstPt = gridToPixel(pi.selectedFirstForce.r, pi.selectedFirstForce.c);
        ctx.save();
        ctx.beginPath();
        ctx.arc(firstPt.x, firstPt.y, cell * 0.40, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(254, 243, 199, 0.72)';
        ctx.fill();
        ctx.strokeStyle = '#D4A017';
        ctx.lineWidth = Math.max(2.2, cell * 0.1);
        ctx.stroke();
        ctx.font = `800 ${Math.max(9, Math.round(cell * 0.30))}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#B82E2E';
        ctx.fillText('1', firstPt.x, firstPt.y + 0.5);
        ctx.restore();
      }

      if (pi.type === 'line_laser') {
        if (pi.step === 1) {
          const sz = game.safeZone;
          const szLeft = pad + (sz.minCol - 0.42) * cell;
          const szTop = pad + (sz.minRow - 0.42) * cell;
          const szW = (sz.maxCol - sz.minCol + 0.84) * cell;
          const szH = (sz.maxRow - sz.minRow + 0.84) * cell;
          ctx.save();
          ctx.strokeStyle = `rgba(255, 138, 101, ${0.48 * pulse})`;
          ctx.lineWidth = Math.max(1.8, cell * 0.08);
          ctx.setLineDash([6, 4]);
          ctx.strokeRect(szLeft, szTop, szW, szH);
          ctx.restore();
        } else if (pi.selectedAnchor) {
          const ancPt = gridToPixel(pi.selectedAnchor.r, pi.selectedAnchor.c);
          const laserWidth = pi.overclocked ? 3 : 1;
          ctx.save();
          ctx.strokeStyle = pi.overclocked
            ? `rgba(212, 160, 23, ${0.38 + 0.25 * pulse})`
            : `rgba(255, 138, 101, ${0.32 + 0.25 * pulse})`;
          ctx.lineWidth = Math.max(1.4, cell * 0.06);
          ctx.setLineDash([4, 4]);
          for (let i = 0; i < LASER_AXES.length; i++) {
            const lanes = game.getLaserBeamLanes
              ? game.getLaserBeamLanes(pi.selectedAnchor.r, pi.selectedAnchor.c, LASER_AXES[i].id, laserWidth)
              : [game.getLaserLineCells(pi.selectedAnchor.r, pi.selectedAnchor.c, LASER_AXES[i].id, laserWidth)];
            for (let li = 0; li < lanes.length; li++) {
              const cells = lanes[li];
              if (cells && cells.length >= 2) {
                const p1 = gridToPixel(cells[0].r, cells[0].c);
                const p2 = gridToPixel(cells[cells.length - 1].r, cells[cells.length - 1].c);
                ctx.beginPath();
                ctx.moveTo(p1.x, p1.y);
                ctx.lineTo(p2.x, p2.y);
                ctx.stroke();
              }
            }
          }
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.arc(ancPt.x, ancPt.y, cell * 0.44, 0, Math.PI * 2);
          ctx.strokeStyle = pi.overclocked ? 'rgba(212, 160, 23, 0.96)' : 'rgba(255, 160, 110, 0.96)';
          ctx.lineWidth = Math.max(2.6, cell * 0.12);
          ctx.stroke();
          ctx.restore();
        }
      } else if (pi.type === 'gust_blow' && (pi.step === 2 || pi.step === 3)) {
        if (pi.selectedCenter) {
          const gPt = gridToPixel(pi.selectedCenter.r, pi.selectedCenter.c);
          ctx.save();
          ctx.beginPath();
          ctx.arc(gPt.x, gPt.y, cell * 0.44, 0, Math.PI * 2);
          ctx.strokeStyle = pi.overclocked ? 'rgba(212, 160, 23, 0.96)' : 'rgba(2, 132, 199, 0.95)';
          ctx.lineWidth = Math.max(2.6, cell * 0.12);
          ctx.stroke();
          ctx.restore();
        }
      } else if (pi.type === 'afterimage_revive' && Array.isArray(pi.validTargets) && pi.validTargets.length > 0) {
        // Render translucent ghost stones + clickable highlight rings for all eligible past positions
        for (let i = 0; i < pi.validTargets.length; i++) {
          const t = pi.validTargets[i];
          if (!t || !Number.isInteger(t.r) || !Number.isInteger(t.c)) continue;
          const pt = gridToPixel(t.r, t.c);
          drawStone(ctx, pt.x, pt.y, stoneRadius, pi.player, 0.42, 0.96);
          ctx.save();
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, stoneRadius * (1.06 + 0.07 * pulse), 0, Math.PI * 2);
          ctx.setLineDash([Math.max(3, cell * 0.12), Math.max(2, cell * 0.08)]);
          ctx.strokeStyle = pi.overclocked
            ? `rgba(212, 160, 23, ${(0.72 + 0.28 * pulse).toFixed(3)})`
            : `rgba(56, 189, 248, ${(0.72 + 0.28 * pulse).toFixed(3)})`;
          ctx.lineWidth = Math.max(2.0, cell * 0.08);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.font = `800 ${Math.max(9, Math.round(cell * 0.28))}px system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#E0F2FE';
          ctx.fillText('✨', pt.x, pt.y + 0.5);
          ctx.restore();
        }
      } else if (pi.type === 'ice_slide' && pi.step === 2 && pi.selectedSlideStone) {
        const sPt = gridToPixel(pi.selectedSlideStone.r, pi.selectedSlideStone.c);
        ctx.save();
        ctx.beginPath();
        ctx.arc(sPt.x, sPt.y, stoneRadius * 1.15, 0, Math.PI * 2);
        ctx.strokeStyle = pi.overclocked ? '#D4A017' : '#38BDF8';
        ctx.lineWidth = Math.max(2.6, cell * 0.11);
        ctx.stroke();
        if (state.hoverIceDir && game._computeIceSlidePlan) {
          const plan = game._computeIceSlidePlan(
            pi.selectedSlideStone.r,
            pi.selectedSlideStone.c,
            state.hoverIceDir,
            pi.player,
            Boolean(pi.overclocked)
          );
          if (plan && plan.ok && Array.isArray(plan.path)) {
            const box = cell * 0.80;
            for (let k = 1; k < plan.path.length; k++) {
              const pp = gridToPixel(plan.path[k].r, plan.path[k].c);
              ctx.fillStyle = k === plan.path.length - 1 ? 'rgba(56, 189, 248, 0.36)' : 'rgba(186, 230, 253, 0.28)';
              ctx.fillRect(pp.x - box / 2, pp.y - box / 2, box, box);
              ctx.strokeStyle = pi.overclocked ? '#D4A017' : '#0284C7';
              ctx.lineWidth = 1.4;
              ctx.strokeRect(pp.x - box / 2, pp.y - box / 2, box, box);
            }
          }
        }
        ctx.restore();
      } else if (pi.validTargets.length > 0) {
        const targetColor = pi.type === 'force_target'
          ? `rgba(255, 110, 212, ${pulse})`
          : (pi.type === 'barrier_3x3' || pi.type === 'temp_shield'
              ? `rgba(84, 224, 245, ${pulse})`
              : (pi.type === 'chain_infect'
                  ? `rgba(130, 255, 110, ${pulse})`
                  : `rgba(255, 214, 72, ${pulse})`));

        const isDenseTargets = pi.validTargets.length > 80;
        const markerR = isDenseTargets ? Math.max(3.5, cell * 0.16) : cell * 0.36;
        ctx.save();
        ctx.strokeStyle = targetColor;
        ctx.lineWidth = isDenseTargets ? Math.max(1.5, cell * 0.06) : Math.max(2, cell * 0.08);
        ctx.beginPath();
        for (let i = 0; i < pi.validTargets.length; i++) {
          const t = pi.validTargets[i];
          if (!t || !Number.isInteger(t.r) || !Number.isInteger(t.c)) continue;
          const pt = gridToPixel(t.r, t.c);
          ctx.moveTo(pt.x + markerR, pt.y);
          ctx.arc(pt.x, pt.y, markerR, 0, Math.PI * 2);
        }
        ctx.stroke();
        ctx.restore();
      }
    }

    // 7.6.4 Area Color Sweep & Stone Gradient Color Morph + 7.7 Shared VFX Layers
    const mainRc = {
      ctx,
      now,
      cell,
      stoneRadius,
      size,
      n,
      gridToPixel,
      sprites: state.stoneSprites,
      board: game.board,
      isInActiveBounds: (rr, cc) => game.isInSafeZone(rr, cc),
      safeZone: game.safeZone
    };

    const caRes = renderColorAreaLayer(mainRc, state.colorAreaAnims);
    state.colorAreaAnims = caRes.list;
    if (caRes.keepAnimating) keepAnimating = true;

    const cmRes = renderColorMorphLayer(mainRc, state.colorMorphAnims, {
      gear: activeGearHideSet,
      swap: activeSwapHideSet,
      move: activeMoveHideSet
    });
    state.colorMorphAnims = cmRes.list;
    if (cmRes.keepAnimating) keepAnimating = true;

    const cwRes = renderConvertWaveLayer(mainRc, state.convertWaveAnims);
    state.convertWaveAnims = cwRes.list;
    if (cwRes.keepAnimating) keepAnimating = true;

    const swRes = renderSwapEffect(mainRc, state.swapAnim);
    state.swapAnim = swRes.anim;
    if (swRes.keepAnimating) keepAnimating = true;

    const shRes = renderShockwaveEffect(mainRc, state.shockwaveAnim);
    state.shockwaveAnim = shRes.anim;
    if (shRes.keepAnimating) keepAnimating = true;

    const dsRes = renderDestroyEffect(mainRc, state.destroyAnim);
    state.destroyAnim = dsRes.anim;
    if (dsRes.keepAnimating) keepAnimating = true;

    const brRes = renderBarrierEffect(mainRc, state.barrierAnim);
    state.barrierAnim = brRes.anim;
    if (brRes.keepAnimating) keepAnimating = true;

    const lsRes = renderLaserEffect(mainRc, state.laserAnim);
    state.laserAnim = lsRes.anim;
    if (lsRes.keepAnimating) keepAnimating = true;

    const inRes = renderInfectEffect(mainRc, state.infectAnim);
    state.infectAnim = inRes.anim;
    if (inRes.keepAnimating) keepAnimating = true;

    const rvRes = renderReverseEffect(mainRc, state.reverseAnim);
    state.reverseAnim = rvRes.anim;
    if (rvRes.keepAnimating) keepAnimating = true;

    const mvRes = renderStoneMoveLayer(mainRc, state.stoneMoveAnims);
    state.stoneMoveAnims = mvRes.list;
    if (mvRes.keepAnimating) keepAnimating = true;

    const dpRes = renderDeployLayer(mainRc, state.deployAnims);
    state.deployAnims = dpRes.list;
    if (dpRes.keepAnimating) keepAnimating = true;

    const exRes = renderExplosionLayer(mainRc, state.explosionAnims);
    state.explosionAnims = exRes.list;
    if (exRes.keepAnimating) keepAnimating = true;

    const calRes = renderCalamityStrikeLayer(mainRc, state.calamityStrikeAnims);
    state.calamityStrikeAnims = calRes.list;
    if (calRes.keepAnimating) keepAnimating = true;

    const shatRes = renderDestroyedStoneLayer(mainRc, state.destroyedStoneAnims);
    state.destroyedStoneAnims = shatRes.list;
    if (shatRes.keepAnimating) keepAnimating = true;

    const itemSwRes = renderItemShockwavesLayer(mainRc, state.itemShockwaves);
    state.itemShockwaves = itemSwRes.list;
    if (itemSwRes.keepAnimating) keepAnimating = true;

    if (state.particles.length > 0) {
      keepAnimating = true;
      const alive = [];
      ctx.save();
      for (let i = 0; i < state.particles.length; i++) {
        const pt = state.particles[i];
        const elapsed = now - pt.startTime;
        if (elapsed >= pt.duration) continue;
        alive.push(pt);
        const t = elapsed / pt.duration;
        const sec = elapsed / 1000;
        const px = pt.x + pt.vx * sec;
        const py = pt.y + pt.vy * sec + 0.5 * 140 * sec * sec;
        ctx.globalAlpha = Math.max(0, 1 - t);
        ctx.fillStyle = pt.color;
        if (pt.shape === 'shard') {
          const rot = (pt.rot || 0) + (pt.vrot || 0) * sec;
          const sw = (pt.w || pt.r * 1.4) * (1 - 0.35 * t);
          const sh = (pt.h || pt.r * 0.65) * (1 - 0.35 * t);
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(rot);
          ctx.beginPath();
          ctx.moveTo(-sw, 0);
          ctx.lineTo(0, -sh);
          ctx.lineTo(sw, 0);
          ctx.lineTo(0, sh);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        } else {
          ctx.beginPath();
          ctx.arc(px, py, pt.r * (1 - 0.35 * t), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
      state.particles = alive;
    }

    // 8. Winning Line(s) Highlight (2-pass halo stroke, zero shadowBlur)
    const linesToDraw = (game.winningLines && game.winningLines.length > 0)
      ? game.winningLines
      : (game.winningLine && game.winningLine.length >= 2 ? [game.winningLine] : []);

    if (game.gameOver && linesToDraw.length > 0) {
      ctx.save();
      ctx.lineCap = 'round';
      for (let lIdx = 0; lIdx < linesToDraw.length; lIdx++) {
        const line = linesToDraw[lIdx];
        if (!line || line.length < 2) continue;
        const firstPt = gridToPixel(line[0].r, line[0].c);
        const lastPt = gridToPixel(line[line.length - 1].r, line[line.length - 1].c);

        ctx.beginPath();
        ctx.moveTo(firstPt.x, firstPt.y);
        ctx.lineTo(lastPt.x, lastPt.y);
        ctx.strokeStyle = 'rgba(255, 196, 56, 0.34)';
        ctx.lineWidth = Math.max(6, cell * 0.30);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255, 224, 120, 0.92)';
        ctx.lineWidth = Math.max(3, cell * 0.15);
        ctx.stroke();

        const winRingR = stoneRadius * 0.96;
        ctx.beginPath();
        for (let i = 0; i < line.length; i++) {
          const pt = gridToPixel(line[i].r, line[i].c);
          ctx.moveTo(pt.x + winRingR, pt.y);
          ctx.arc(pt.x, pt.y, winRingR, 0, Math.PI * 2);
        }
        ctx.strokeStyle = '#ffe078';
        ctx.lineWidth = Math.max(2, cell * 0.08);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 8.5 Overclock Common Activation Burst & 8.6 Outer Light Flash (Shared)
    const opRes = renderOverclockPulseLayer(mainRc, state.overclockPulseAnims);
    state.overclockPulseAnims = opRes.list;
    if (opRes.keepAnimating) keepAnimating = true;

    if (renderOverclockFlashEffect(mainRc, state.overclockFlashUntil)) {
      keepAnimating = true;
    }

    // 8.7 High-Risk Item Slash VFX (assassinate_pact)
    if (Array.isArray(state.slashAnims) && state.slashAnims.length > 0) {
      const nextSlashes = [];
      for (let i = 0; i < state.slashAnims.length; i++) {
        const sa = state.slashAnims[i];
        const elapsed = now - sa.startTime;
        if (elapsed >= sa.duration) continue;
        keepAnimating = true;
        nextSlashes.push(sa);
        const t = Math.max(0, Math.min(1, elapsed / sa.duration));
        const alpha = 1 - Math.pow(t, 1.8);
        const sPt = gridToPixel(sa.r, sa.c);
        const span = cell * (0.78 + 0.35 * t);
        ctx.save();
        ctx.strokeStyle = `rgba(220, 38, 38, ${alpha.toFixed(3)})`;
        ctx.lineWidth = Math.max(3.2, cell * 0.13) * (1 - 0.45 * t);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(sPt.x - span, sPt.y - span * 0.85);
        ctx.lineTo(sPt.x + span, sPt.y + span * 0.85);
        ctx.moveTo(sPt.x + span * 0.85, sPt.y - span);
        ctx.lineTo(sPt.x - span * 0.85, sPt.y + span);
        ctx.stroke();
        ctx.strokeStyle = `rgba(254, 240, 138, ${(alpha * 0.88).toFixed(3)})`;
        ctx.lineWidth = Math.max(1.4, cell * 0.05);
        ctx.stroke();
        ctx.restore();
      }
      state.slashAnims = nextSlashes;
    }

    // 8.8 All-In Dice Gold Pillar / Red Burst VFX
    if (Array.isArray(state.dicePillarAnims) && state.dicePillarAnims.length > 0) {
      const nextPillars = [];
      for (let i = 0; i < state.dicePillarAnims.length; i++) {
        const dp = state.dicePillarAnims[i];
        const elapsed = now - dp.startTime;
        if (elapsed >= dp.duration) continue;
        keepAnimating = true;
        nextPillars.push(dp);
        const t = Math.max(0, Math.min(1, elapsed / dp.duration));
        const alpha = 1 - Math.pow(t, 1.5);
        const dPt = gridToPixel(dp.r, dp.c);
        ctx.save();
        if (dp.success) {
          const w = cell * (0.72 + 0.25 * (1 - t));
          const h = cell * (3.6 * (1 - t * 0.25));
          const grad = ctx.createLinearGradient(dPt.x, dPt.y - h, dPt.x, dPt.y + cell * 0.45);
          grad.addColorStop(0, 'rgba(254, 240, 138, 0)');
          grad.addColorStop(0.55, `rgba(250, 204, 21, ${(0.52 * alpha).toFixed(3)})`);
          grad.addColorStop(1, `rgba(254, 249, 195, ${(0.82 * alpha).toFixed(3)})`);
          ctx.fillStyle = grad;
          ctx.fillRect(dPt.x - w / 2, dPt.y - h, w, h + cell * 0.45);
          ctx.beginPath();
          ctx.arc(dPt.x, dPt.y, stoneRadius * (1.1 + 0.85 * t), 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(234, 179, 8, ${alpha.toFixed(3)})`;
          ctx.lineWidth = Math.max(2.2, cell * 0.08);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(dPt.x, dPt.y, stoneRadius * (0.7 + 1.35 * t), 0, Math.PI * 2);
          ctx.fillStyle = `rgba(220, 38, 38, ${(0.28 * alpha).toFixed(3)})`;
          ctx.fill();
          ctx.strokeStyle = `rgba(185, 28, 28, ${alpha.toFixed(3)})`;
          ctx.lineWidth = Math.max(2.4, cell * 0.09);
          ctx.stroke();
        }
        ctx.restore();
      }
      state.dicePillarAnims = nextPillars;
    }

    // 8.9 Center-Board High-Visibility Callout Popup (Overdrive Leap / Crown Gambit / All-In Dice)
    if (state.centerCalloutAnim) {
      const ca = state.centerCalloutAnim;
      const elapsed = now - ca.startTime;
      if (elapsed >= ca.duration) {
        state.centerCalloutAnim = null;
      } else {
        keepAnimating = true;
        const t = elapsed / ca.duration;
        const enter = Math.min(1, elapsed / 180);
        const exit = t > 0.78 ? Math.max(0, 1 - (t - 0.78) / 0.22) : 1;
        const alpha = enter * exit;
        const scale = 0.88 + 0.12 * (1 - Math.pow(1 - enter, 3));
        const cx = size / 2;
        const cy = size * 0.46 - t * 10;

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(cx, cy);
        ctx.scale(scale, scale);

        const isRed = ca.theme === 'danger';
        const isGold = ca.theme === 'gold';
        const boxW = Math.min(size * 0.86, Math.max(260, size * 0.72));
        const boxH = ca.subtext ? 64 : 44;
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') {
          ctx.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, 14);
        } else {
          ctx.rect(-boxW / 2, -boxH / 2, boxW, boxH);
        }
        ctx.fillStyle = isRed
          ? 'rgba(127, 29, 29, 0.94)'
          : (isGold ? 'rgba(113, 63, 18, 0.95)' : 'rgba(15, 23, 42, 0.94)');
        ctx.fill();
        ctx.strokeStyle = isRed ? '#FDE047' : (isGold ? '#FACC15' : '#F59E0B');
        ctx.lineWidth = 3;
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `900 ${Math.max(14, Math.round(size * 0.032))}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
        ctx.fillStyle = '#FEF08A';
        ctx.fillText(ca.text || '', 0, ca.subtext ? -10 : 0);

        if (ca.subtext) {
          ctx.font = `700 ${Math.max(11, Math.round(size * 0.022))}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText(ca.subtext, 0, 14);
        }
        ctx.restore();
      }
    }

    ctx.restore();

    return keepAnimating;
  }

  function triggerStoneAnimation(r, c, player = null) {
    if (!Number.isInteger(r) || !Number.isInteger(c) || r < 0 || c < 0) return;
    if (game && !game.gameOver && isFogCellHiddenForViewer(r, c)) return;
    const now = performance.now();
    state.stoneAnim = {
      r,
      c,
      startTime: now,
      duration: 145
    };
    const resolvedPlayer =
      player === BLACK || player === WHITE || player === BLUE
        ? player
        : (game.board[r] ? game.board[r][c] : null);
    if (resolvedPlayer === BLACK || resolvedPlayer === WHITE || resolvedPlayer === BLUE) {
      state.rippleAnims.push({
        r,
        c,
        player: resolvedPlayer,
        startTime: now,
        duration: 520
      });
      if (state.rippleAnims.length > 8) {
        state.rippleAnims.shift();
      }
    }
    requestRender();
  }

  function triggerMultiStoneAnimations(cells, player = null) {
    if (!Array.isArray(cells) || cells.length === 0) return;
    const now = performance.now();
    for (let i = 0; i < cells.length; i++) {
      const pt = cells[i];
      if (!pt || !Number.isInteger(pt.r) || !Number.isInteger(pt.c) || pt.r < 0 || pt.c < 0) continue;
      state.multiStoneAnims.push({
        r: pt.r,
        c: pt.c,
        startTime: now,
        duration: 145
      });
      const resolvedPlayer =
        player === BLACK || player === WHITE || player === BLUE
          ? player
          : (game.board[pt.r] ? game.board[pt.r][pt.c] : null);
      if (resolvedPlayer === BLACK || resolvedPlayer === WHITE || resolvedPlayer === BLUE) {
        state.rippleAnims.push({
          r: pt.r,
          c: pt.c,
          player: resolvedPlayer,
          startTime: now,
          duration: 520
        });
      }
    }
    if (state.multiStoneAnims.length > 24) {
      state.multiStoneAnims = state.multiStoneAnims.slice(-24);
    }
    if (state.rippleAnims.length > 12) {
      state.rippleAnims = state.rippleAnims.slice(-12);
    }
    requestRender();
  }

  // =========================================================================
  // UI Synchronization, Phase Badge & 20s Turn Timer
  // =========================================================================
  function setStoneBadgeClass(el, colorName) {
    el.className = `stone-badge stone-${colorName}`;
  }

  function updatePhaseBadge() {
    if (!dom.phaseBadge) return;
    const online = isOnlineMode();
    if (online && (!state.online.room || state.online.room.phase === 'waiting')) {
      dom.phaseBadge.className = 'phase-badge phase-1';
      dom.phaseBadge.textContent = '1페이즈: 초반 포석';
      return;
    }

    let phaseNum = 1;
    let phaseText = '1페이즈: 초반 포석';
    if (game.isBalanceActive() && typeof game.getItemPhase === 'function') {
      const p = game.getItemPhase();
      phaseNum = p.id;
      phaseText = p.label;
    } else if (game.isBalanceActive()) {
      if (game.shrinkCount >= 3 || game.turnsUntilShrink === null || game.moveCount >= 36) {
        phaseNum = 3;
        phaseText = '3페이즈: 후반 결전';
      } else if (game.shrinkCount >= 1 || game.moveCount >= 12) {
        phaseNum = 2;
        phaseText = '2페이즈: 중반 변수';
      }
    } else {
      if (game.moveCount >= 40) {
        phaseNum = 3;
        phaseText = '3페이즈: 후반 결전';
      } else if (game.moveCount >= 16) {
        phaseNum = 2;
        phaseText = '2페이즈: 중반 변수';
      }
    }

    dom.phaseBadge.className = `phase-badge phase-${phaseNum}`;
    dom.phaseBadge.textContent = phaseText;
  }

  function stopTurnTimer() {
    if (state.turnTimerIntervalId !== null) {
      clearInterval(state.turnTimerIntervalId);
      state.turnTimerIntervalId = null;
    }
    state.turnDeadlineMs = null;
    state.lastTimerTickSec = null;
    state.localTimerTurnKey = '';
  }

  function ensureTurnTimerInterval() {
    if (state.turnTimerIntervalId !== null) return;
    state.turnTimerIntervalId = setInterval(() => {
      updateTurnTimerDisplay();
    }, 100);
  }

  function handleLocalTimeoutMove() {
    if (isOnlineMode() || game.gameOver || state.localTimeoutBusy) return;
    if (state.masterControl && state.masterControl.enabled) return;
    const activePlayer = getActiveTurnPlayer();
    if (isAIPlayer(activePlayer)) return;

    state.localTimeoutBusy = true;
    try {
      stopTurnTimer();
      state.turnToken += 1;
      clearAITimer();
      state.hoverCell = null;
      state.hoverLaserAxis = null;
      state.hoverGustAxis = null;
      state.hoverGustDir = null;

      if (game.pendingBonusPlacements) {
        let pick = chooseAIBonusPlacement ? chooseAIBonusPlacement(game, state.difficulty || 'medium') : null;
        if (!pick && typeof game.getValidBonusPlacementTargets === 'function') {
          const valid = game.getValidBonusPlacementTargets();
          pick = valid.length > 0 ? valid[0] : null;
        }
        if (pick) {
          commitBonusPlacement(pick.r, pick.c);
          if (!game.gameOver) {
            showTransientNotice('⏱️ 제한 시간 초과! AI가 보너스 지정 착수를 대신 처리했습니다.');
          }
          return;
        }
      }

      if (game.pendingItem && game.pendingItem.fromHeld) {
        game.cancelPendingItem(activePlayer);
      }

      if (game.pendingItem) {
        let action = chooseAIItemAction(game, state.difficulty || 'medium');
        if (!action) {
          if (game.pendingItem.type === 'swap') {
            const pairs = game.getValidSwapPairs(game.pendingItem.player);
            action = pairs.length > 0 ? { own: pairs[0].own, opp: { r: pairs[0].opp.r, c: pairs[0].opp.c } } : null;
          } else if (game.pendingItem.type === 'line_laser') {
            const anchor = game.pendingItem.selectedAnchor || { r: game.safeZone.minRow, c: game.safeZone.minCol };
            action = { anchor, axis: 'horizontal' };
          } else if (game.pendingItem.type === 'cataclysm_swap' && game.pendingItem.cataclysmShuffled) {
            action = { finishNudge: true };
          } else if (game.pendingItem.validTargets && game.pendingItem.validTargets.length > 0) {
            action = game.pendingItem.validTargets[0];
          }
        }
        if (action) {
          commitPendingItem(action);
          if (!game.gameOver) {
            showTransientNotice(`⏱️ 제한 시간(${TURN_TIME_LIMIT_SEC}초) 초과! AI가 이번 턴을 대신 처리했습니다.`);
          }
          return;
        }
      }

      let move = chooseAIMove(game, state.difficulty || 'medium');
      if (!move) {
        outer: for (let r = game.safeZone.minRow; r <= game.safeZone.maxRow; r++) {
          for (let c = game.safeZone.minCol; c <= game.safeZone.maxCol; c++) {
            if (game.canPlace(r, c).ok) {
              move = { r, c };
              break outer;
            }
          }
        }
      }

      if (!move) {
        updateUI();
        return;
      }

      const result = game.placeStone(move.r, move.c);
      if (!result.ok) {
        updateUI();
        return;
      }

      game.logTimeoutAutoMove(activePlayer, move.r, move.c);
      bumpBoardVersion();
      state.noticeText = '';
      soundFX.playTimeoutPenalty();
      triggerStoneAnimation(move.r, move.c, activePlayer);
      handleTurnResolution(result, activePlayer, true);
      if (!result.gameOver) {
        showTransientNotice(`⏱️ 제한 시간(${TURN_TIME_LIMIT_SEC}초) 초과! AI가 ${formatCoord(move.r, move.c)}에 대신 두었습니다.`);
      }
    } finally {
      state.localTimeoutBusy = false;
    }
  }

  function updateTurnTimerDisplay() {
    if (!dom.turnTimerBox || !dom.turnTimerLabel || !dom.turnTimerText || !dom.turnTimerFill) {
      return;
    }

    const online = isOnlineMode();
    const onlinePlaying = Boolean(online && state.online.room && state.online.room.phase === 'playing');
    const activePlayer = getActiveTurnPlayer();
    const turnColorClass = activePlayer === BLACK
      ? 'turn-black'
      : (activePlayer === WHITE ? 'turn-white' : (activePlayer === BLUE ? 'turn-blue' : ''));

    if (game.gameOver) {
      dom.turnTimerBox.className = 'turn-timer-box board-turn-timer is-inactive';
      dom.turnTimerLabel.textContent = '대국 종료';
      dom.turnTimerText.textContent = '0.0s';
      dom.turnTimerFill.className = 'turn-timer-fill is-safe';
      dom.turnTimerFill.style.width = '0%';
      return;
    }

    if (online && !onlinePlaying) {
      const isCardDrawOnline = Boolean(state.online.room && state.online.room.phase === 'card_draw');
      dom.turnTimerBox.className = 'turn-timer-box board-turn-timer is-inactive';
      dom.turnTimerLabel.textContent = isCardDrawOnline ? '선공 정하기' : '대기 중';
      dom.turnTimerText.textContent = isCardDrawOnline ? '--.-s' : `${(DEFAULT_TURN_MS / 1000).toFixed(1)}s`;
      dom.turnTimerFill.className = 'turn-timer-fill is-safe';
      dom.turnTimerFill.style.width = '100%';
      return;
    }

    if (!online && state.cardDraw && state.cardDraw.active) {
      dom.turnTimerBox.className = 'turn-timer-box board-turn-timer is-inactive';
      dom.turnTimerLabel.textContent = '선공 정하기';
      dom.turnTimerText.textContent = '--.-s';
      dom.turnTimerFill.className = 'turn-timer-fill is-safe';
      dom.turnTimerFill.style.width = '100%';
      return;
    }

    if (!online && state.masterControl && state.masterControl.enabled) {
      dom.turnTimerBox.className = 'turn-timer-box board-turn-timer is-master';
      dom.turnTimerLabel.textContent = '테스트 모드 (무제한)';
      dom.turnTimerText.textContent = '∞';
      dom.turnTimerFill.className = 'turn-timer-fill is-master';
      dom.turnTimerFill.style.width = '100%';
      return;
    }

    if (!online && isWatchMode()) {
      dom.turnTimerBox.className = 'turn-timer-box board-turn-timer is-inactive';
      dom.turnTimerLabel.textContent = state.isWatchPaused ? '일시정지' : 'AI 관전';
      dom.turnTimerText.textContent = '--.-s';
      dom.turnTimerFill.className = 'turn-timer-fill is-safe';
      dom.turnTimerFill.style.width = '100%';
      return;
    }

    if (!online && isAIPlayer(activePlayer)) {
      dom.turnTimerBox.className = 'turn-timer-box board-turn-timer is-inactive';
      dom.turnTimerLabel.textContent = 'AI 사고 중';
      dom.turnTimerText.textContent = '--.-s';
      dom.turnTimerFill.className = 'turn-timer-fill is-safe';
      dom.turnTimerFill.style.width = '100%';
      return;
    }

    if (online && (!state.turnDeadlineMs || isAIPlayer(activePlayer))) {
      dom.turnTimerBox.className = 'turn-timer-box board-turn-timer is-inactive';
      dom.turnTimerLabel.textContent = isAIPlayer(activePlayer) ? 'AI 사고 중' : '제한 시간';
      dom.turnTimerText.textContent = '--.-s';
      dom.turnTimerFill.className = 'turn-timer-fill is-safe';
      dom.turnTimerFill.style.width = '100%';
      return;
    }

    if (!state.turnDeadlineMs) {
      dom.turnTimerBox.className = 'turn-timer-box board-turn-timer is-inactive';
      dom.turnTimerLabel.textContent = '제한 시간';
      dom.turnTimerText.textContent = `${(DEFAULT_TURN_MS / 1000).toFixed(1)}s`;
      dom.turnTimerFill.className = 'turn-timer-fill is-safe';
      dom.turnTimerFill.style.width = '100%';
      return;
    }

    const totalMs = Math.max(1000, state.turnDurationMs || DEFAULT_TURN_MS);
    const effectiveNow = online ? (Date.now() + state.serverClockOffsetMs) : Date.now();
    const remainingMs = Math.max(0, state.turnDeadlineMs - effectiveNow);
    const remainingSec = remainingMs / 1000;
    const pct = Math.max(0, Math.min(100, (remainingMs / totalMs) * 100));

    const isUrgent = remainingSec <= 5;
    const isWarn = !isUrgent && pct <= 50;
    const activeTimeBonus = game && game.turnTimeBonuses ? game.turnTimeBonuses[activePlayer] : null;
    const hasGoldBonus = Boolean(activeTimeBonus && activeTimeBonus.roundsLeft > 0);
    const hasExtraTimeTrait = Boolean(game && game.hasTrait && game.hasTrait(activePlayer, 'extra_time'));
    const oneShotTraitBonus = game && game.traitNextTurnBonusSec ? game.traitNextTurnBonusSec[activePlayer] : null;
    const hasOneShotTraitBonus = Boolean(oneShotTraitBonus && oneShotTraitBonus.extraSec > 0);

    dom.turnTimerBox.className = isUrgent
      ? 'turn-timer-box board-turn-timer is-urgent'
      : (isWarn ? 'turn-timer-box board-turn-timer is-warn' : 'turn-timer-box board-turn-timer');
    if (hasGoldBonus || hasOneShotTraitBonus) {
      dom.turnTimerBox.classList.add('is-gold-bonus');
    }
    const suffixParts = [];
    const hasLastStandPenalty = Boolean(
      game &&
      game.lastStandTimePenaltyRounds &&
      game.lastStandTimePenaltyRounds[activePlayer] > 0 &&
      game._lastStandPenaltyStartTurn &&
      game.moveCount >= (game._lastStandPenaltyStartTurn[activePlayer] || 0)
    );
    if (hasLastStandPenalty) suffixParts.push(`🏰${LAST_STAND_TIME_LIMIT_SEC || 8}s 제한`);
    if (hasExtraTimeTrait && !hasLastStandPenalty) suffixParts.push('⏳+10s');
    if (hasOneShotTraitBonus && !hasLastStandPenalty) suffixParts.push(`🎁+${oneShotTraitBonus.extraSec}s`);
    if (hasGoldBonus && !hasLastStandPenalty) {
      suffixParts.push(`${activeTimeBonus.extraSec >= 0 ? `⚡+${activeTimeBonus.extraSec}s` : `⏳${activeTimeBonus.extraSec}s`} (${activeTimeBonus.roundsLeft}바퀴)`);
    }
    const bonusSuffix = suffixParts.length > 0 ? ` ${suffixParts.join(' ')}` : '';
    if (online) {
      dom.turnTimerLabel.textContent = (isMyDedicatedTurn() ? '내 제한 시간' : '상대 제한 시간') + bonusSuffix;
    } else if (isAIMode()) {
      dom.turnTimerLabel.textContent = `내 제한 시간${bonusSuffix}`;
    } else {
      dom.turnTimerLabel.textContent = `남은 턴 시간${bonusSuffix}`;
    }
    dom.turnTimerText.textContent = `${remainingSec.toFixed(1)}s`;
    dom.turnTimerFill.className = isUrgent
      ? 'turn-timer-fill is-urgent'
      : (isWarn ? 'turn-timer-fill is-warn' : (hasGoldBonus ? 'turn-timer-fill is-gold' : `turn-timer-fill is-safe${turnColorClass ? ` ${turnColorClass}` : ''}`));
    dom.turnTimerFill.style.width = `${pct.toFixed(1)}%`;

    const ceilSec = Math.ceil(remainingSec);
    if (remainingMs > 0 && ceilSec >= 1 && ceilSec <= 5 && ceilSec !== state.lastTimerTickSec) {
      state.lastTimerTickSec = ceilSec;
      const shouldPlayTick = online ? isMyDedicatedTurn() : isHumanTurn();
      if (shouldPlayTick) {
        soundFX.playTimerTick(ceilSec <= 3);
      }
    }

    if (!online && remainingMs <= 0 && !state.localTimeoutBusy) {
      handleLocalTimeoutMove();
    }
  }

  function syncTurnTimer() {
    const online = isOnlineMode();
    if (
      game.gameOver ||
      state.startLobbyOpen ||
      (!online && state.cardDraw && state.cardDraw.active)
    ) {
      if (state.turnTimerIntervalId !== null) {
        clearInterval(state.turnTimerIntervalId);
        state.turnTimerIntervalId = null;
      }
      state.lastTimerTickSec = null;
      if (!online) {
        state.turnDeadlineMs = null;
        state.localTimerTurnKey = '';
      }
      updateTurnTimerDisplay();
      return;
    }

    if (online) {
      if (state.turnDeadlineMs && state.online.room && state.online.room.phase === 'playing') {
        ensureTurnTimerInterval();
      } else {
        if (state.turnTimerIntervalId !== null) {
          clearInterval(state.turnTimerIntervalId);
          state.turnTimerIntervalId = null;
        }
        state.lastTimerTickSec = null;
      }
      updateTurnTimerDisplay();
      return;
    }

    const activePlayer = getActiveTurnPlayer();
    const bpSig = game.pendingBonusPlacements
      ? `bp:${game.pendingBonusPlacements.player}:${game.pendingBonusPlacements.remaining}`
      : '';
    const trackKey = `${state.mode}:${state.turnToken}:${game.moveCount}:${activePlayer}:${bpSig}`;
    if (trackKey !== state.localTurnTrackKey) {
      state.localTurnTrackKey = trackKey;
      state.localTurnStartedAt = Date.now();
    }
    if ((state.masterControl && state.masterControl.enabled) || isWatchMode() || isAIPlayer(activePlayer)) {
      if (state.turnTimerIntervalId !== null) {
        clearInterval(state.turnTimerIntervalId);
        state.turnTimerIntervalId = null;
      }
      state.turnDeadlineMs = null;
      state.lastTimerTickSec = null;
      state.localTimerTurnKey = '';
      updateTurnTimerDisplay();
      return;
    }

    const turnKey = trackKey;
    const targetDurationMs = (game.getTurnTimeLimitSec ? game.getTurnTimeLimitSec(activePlayer) : TURN_TIME_LIMIT_SEC) * 1000;
    if (turnKey !== state.localTimerTurnKey || !state.turnDeadlineMs) {
      state.localTimerTurnKey = turnKey;
      state.localTurnStartedAt = Date.now();
      state.turnDurationMs = targetDurationMs;
      state.turnDeadlineMs = Date.now() + targetDurationMs;
      state.lastTimerTickSec = null;
    } else if (targetDurationMs > state.turnDurationMs) {
      const extraMs = targetDurationMs - state.turnDurationMs;
      state.turnDeadlineMs += extraMs;
      state.turnDurationMs = targetDurationMs;
    }
    ensureTurnTimerInterval();
    updateTurnTimerDisplay();
  }

  function updateUI() {
    const modeMeta = MODE_META[state.mode];
    const pCount = modeMeta.playerCount;
    const online = isOnlineMode();
    const viewerColor = getViewerColor();

    // Header meta badge
    const ruleTag = pCount === 2
      ? (state.renjuRule ? ' · 렌주 룰' : ' · 자유 룰')
      : (game.isBalanceActive() ? ' · 특수 규칙' : '');
    const masterTag = !online && (state.masterControl.enabled || state.masterControlUsedInMatch)
      ? ' · 🛠️ 테스트(미기록)'
      : '';
    dom.boardMetaBadge.textContent = `${modeMeta.label} · ${game.boardSize}×${game.boardSize}${ruleTag}${masterTag}`;
    if (typeof syncMasterControlUI === 'function') syncMasterControlUI();

    // Settings visibility & online host permissions
    dom.playerOrderRow.classList.toggle('hidden', !isAIMode());
    dom.playerOrderOpt3.classList.toggle('hidden', pCount === 2);
    if (pCount === 2 && state.humanOrder > 2) {
      state.humanOrder = 1;
      dom.playerOrderSelect.value = '1';
    }

    dom.difficultyRow.classList.toggle('hidden', !modeMeta.hasAI && !online);
    dom.difficultySelect.disabled = online && (!state.online.joined || !state.online.isHost);
    dom.speedRow.classList.toggle('hidden', !modeMeta.hasAI);
    dom.balanceRow.classList.toggle('hidden', pCount !== 3 || online);
    if (dom.traitModeRow && dom.traitModeToggle) {
      dom.traitModeRow.classList.toggle('hidden', pCount !== 3 || online || !state.balanceRules);
      dom.traitModeToggle.checked = Boolean(state.traitsEnabled);
    }
    dom.renjuRow.classList.toggle('hidden', pCount !== 2 || online);
    dom.watchControls.classList.toggle('hidden', !isWatchMode());

    if (dom.mapSelectRow && dom.mapSelect) {
      dom.mapSelectRow.classList.toggle('hidden', pCount !== 3 && !online);
      const effectiveOption = online && state.online.room && state.online.room.mapOption
        ? state.online.room.mapOption
        : state.mapOption;
      if (dom.mapSelect.value !== effectiveOption) {
        dom.mapSelect.value = effectiveOption;
      }
      dom.mapSelect.disabled = online && (!state.online.joined || !state.online.isHost);
    }
    if (dom.onlineMapSelect) {
      const onlineOption = state.online.room && state.online.room.mapOption
        ? state.online.room.mapOption
        : state.mapOption;
      if (dom.onlineMapSelect.value !== onlineOption) {
        dom.onlineMapSelect.value = onlineOption;
      }
      dom.onlineMapSelect.disabled = !state.online.joined || !state.online.isHost || Boolean(state.online.room && state.online.room.phase === 'card_draw');
    }
    if (dom.onlineTraitToggle) {
      const onlineTraitsOn = state.online.room && state.online.room.traitsEnabled !== undefined
        ? Boolean(state.online.room.traitsEnabled)
        : Boolean(state.traitsEnabled);
      dom.onlineTraitToggle.checked = onlineTraitsOn;
      dom.onlineTraitToggle.disabled = !state.online.joined || !state.online.isHost || Boolean(state.online.room && state.online.room.phase === 'card_draw');
    }

    dom.newGameBtn.disabled = online && (!state.online.joined || !state.online.isHost);
    dom.resetScoreBtn.disabled = online && (!state.online.joined || !state.online.isHost);
    dom.playAgainBtn.disabled = online && (!state.online.joined || !state.online.isHost);

    // Online Lobby & Nickname Overlay
    if (dom.nicknameOverlay) {
      const showOverlay = online && !state.online.joined && !state.startLobbyOpen;
      dom.nicknameOverlay.classList.toggle('hidden', !showOverlay);
      if (showOverlay && dom.nicknameInput && !dom.nicknameInput.value) {
        try {
          const savedNick = localStorage.getItem('omok_nickname') || '';
          if (savedNick) dom.nicknameInput.value = savedNick.slice(0, 10);
        } catch (_err) {}
      }
    }
    if (dom.onlineLobbyCard) {
      dom.onlineLobbyCard.classList.toggle('hidden', !online);
      if (online) {
        const r = state.online.room;
        const activeCode = (r && r.code) || state.online.roomCode || '';
        const isVisPublic = r && r.isPublic !== undefined ? Boolean(r.isPublic) : Boolean(state.online.isPublic);
        if (dom.onlineRoomCodeBadge) {
          dom.onlineRoomCodeBadge.textContent = activeCode ? `방 코드 · ${activeCode}` : '방 코드 · -----';
        }
        if (dom.onlineRoomVisBadge) {
          dom.onlineRoomVisBadge.textContent = isVisPublic ? '🌐 공개' : '🔒 비공개';
          dom.onlineRoomVisBadge.classList.toggle('is-private', !isVisPublic);
        }
        if (dom.onlineCopyInviteBtn) {
          dom.onlineCopyInviteBtn.disabled = !activeCode;
        }
        if (!state.online.connected) {
          dom.onlineConnBadge.textContent = '연결 대기';
        } else if (!state.online.joined) {
          dom.onlineConnBadge.textContent = '입장 필요';
        } else if (state.online.myColor === null) {
          dom.onlineConnBadge.textContent = '관전 중';
        } else {
          dom.onlineConnBadge.textContent = '연결됨';
        }

        const slotEls = { [BLACK]: dom.onlineSlot1, [WHITE]: dom.onlineSlot2, [BLUE]: dom.onlineSlot3 };
        [BLACK, WHITE, BLUE].forEach((c) => {
          const el = slotEls[c];
          if (!el) return;
          const slot = r && r.slots ? r.slots[c] : null;
          if (slot) {
            el.textContent = slot.color === state.online.myColor ? `${slot.nickname} (나)` : slot.nickname;
          } else {
            el.textContent = '빈 자리';
          }
        });

        dom.onlineSpectatorCount.textContent = `관전자 ${r ? (r.spectatorCount || 0) : 0}명`;
        if (!state.online.connected) {
          dom.onlineLobbyHint.textContent = '서버 연결 중...';
        } else if (!state.online.joined) {
          dom.onlineLobbyHint.textContent = '닉네임 입력 후 입장하세요';
        } else if (!r || r.phase === 'waiting') {
          if (r && r.humanCount >= 2) {
            dom.onlineLobbyHint.textContent = state.online.isHost
              ? '지금 게임을 시작할 수 있습니다!'
              : '호스트(1번 흑)의 시작 대기 중';
          } else {
            dom.onlineLobbyHint.textContent = '최소 2명 입장 시 시작 가능 (1자리 AI 충원)';
          }
        } else if (r.phase === 'card_draw') {
          dom.onlineLobbyHint.textContent = '카드 뽑기로 돌 색 · 선공 결정 중';
        } else if (r.phase === 'playing') {
          dom.onlineLobbyHint.textContent = '실시간 대국 진행 중';
        } else {
          dom.onlineLobbyHint.textContent = '대국 종료 · 호스트가 재대국 가능';
        }

        const canShowStart = Boolean(state.online.joined && state.online.isHost && (!r || r.phase === 'waiting'));
        dom.onlineStartBtn.classList.toggle('hidden', !canShowStart);
        dom.onlineStartBtn.disabled = !r || r.humanCount < 2;

        const canShowRematch = Boolean(
          state.online.joined &&
          state.online.isHost &&
          r &&
          (r.phase === 'playing' || r.phase === 'finished')
        );
        dom.onlineRematchBtn.classList.toggle('hidden', !canShowRematch);
      }
    }

    if (dom.returnLobbyBtn) {
      const inOnlineRoom = Boolean(online && state.online.joined);
      dom.returnLobbyBtn.classList.toggle('is-leave-room', inOnlineRoom);
      dom.returnLobbyBtn.textContent = inOnlineRoom ? '🚪 방 나가기' : '🏠 로비';
      dom.returnLobbyBtn.title = inOnlineRoom ? '현재 방을 나가고 로비로 돌아가기' : '첫 화면 로비로 돌아가기';
    }

    if (dom.onlineWaitingOverlay) {
      const r = state.online.room;
      const showWaitingOverlay = Boolean(
        online &&
        state.online.joined &&
        !state.startLobbyOpen &&
        (!r || r.phase === 'waiting')
      );
      dom.onlineWaitingOverlay.classList.toggle('hidden', !showWaitingOverlay);
      if (showWaitingOverlay) {
        const activeCode = (r && r.code) || state.online.roomCode || '';
        const isVisPublic = r && r.isPublic !== undefined ? Boolean(r.isPublic) : Boolean(state.online.isPublic);
        const humanCount = r ? (r.humanCount || 0) : 1;
        const canStart = Boolean(state.online.isHost && humanCount >= 2);

        if (dom.waitingOverlayBadge) {
          dom.waitingOverlayBadge.textContent = humanCount >= 2
            ? '✅ 대국 시작 가능!'
            : '⏳ 플레이어 입장 대기 중...';
          dom.waitingOverlayBadge.classList.toggle('is-ready', humanCount >= 2);
        }
        if (dom.waitingOverlayTitle) {
          dom.waitingOverlayTitle.textContent = humanCount >= 2
            ? (state.online.isHost ? '게임을 시작할 준비가 되었습니다!' : '방장의 게임 시작 대기 중')
            : '플레이어 입장 대기 중';
        }
        if (dom.waitingOverlayCount) {
          dom.waitingOverlayCount.textContent = `${humanCount} / 3명`;
        }
        if (dom.waitingOverlayRoomCode) {
          dom.waitingOverlayRoomCode.textContent = activeCode ? `방 코드 · ${activeCode}` : '방 코드 · -----';
        }
        if (dom.waitingOverlayRoomVis) {
          dom.waitingOverlayRoomVis.textContent = isVisPublic ? '🌐 공개방' : '🔒 비공개방';
          dom.waitingOverlayRoomVis.classList.toggle('is-private', !isVisPublic);
        }

        const waitSlotEls = {
          [BLACK]: dom.waitingOverlaySlot1,
          [WHITE]: dom.waitingOverlaySlot2,
          [BLUE]: dom.waitingOverlaySlot3
        };
        [BLACK, WHITE, BLUE].forEach((c) => {
          const el = waitSlotEls[c];
          if (!el) return;
          const slot = r && r.slots ? r.slots[c] : null;
          const chip = el.closest('.waiting-slot-chip');
          if (slot) {
            el.textContent = slot.color === state.online.myColor ? `${slot.nickname} (나)` : slot.nickname;
            if (chip) chip.classList.add('is-filled');
          } else {
            el.textContent = '대기 중';
            if (chip) chip.classList.remove('is-filled');
          }
        });

        if (dom.waitingOverlayHint) {
          if (humanCount >= 2) {
            dom.waitingOverlayHint.textContent = state.online.isHost
              ? (humanCount < 3 ? '지금 시작하면 빈 1자리는 AI 봇으로 채워집니다.' : '3명이 모두 모였습니다! 게임을 시작하세요.')
              : '방장이 [게임 시작]을 누르면 돌 색·패시브 카드 뽑기가 시작됩니다.';
          } else {
            dom.waitingOverlayHint.textContent = '최소 2명 입장 시 시작할 수 있습니다. 초대 링크를 공유하거나 공개방 합류를 기다리세요.';
          }
        }
        if (dom.waitingOverlayCopyBtn) {
          dom.waitingOverlayCopyBtn.disabled = !activeCode;
        }
        if (dom.waitingOverlayStartBtn) {
          dom.waitingOverlayStartBtn.classList.toggle('hidden', !state.online.isHost);
          dom.waitingOverlayStartBtn.disabled = !canStart;
        }
      }
    }

    // Balance HUD (Single-Row Compact HUD)
    const balanceActive = game.isBalanceActive();
    dom.balanceHud.classList.toggle('hidden', !balanceActive);
    if (balanceActive) {
      if (dom.hudMapBadge && dom.hudMapCountdown) {
        const mId = game.mapId || 'none';
        const mMeta = (MAP_META && MAP_META[mId]) || (MAP_META && MAP_META.none);
        dom.hudMapBadge.classList.remove('hidden');
        dom.hudMapBadge.className = `hud-badge hud-badge-map${mId !== 'none' ? ` map-${mId}` : ''}`;
        dom.hudMapBadge.textContent = mMeta ? `${mMeta.icon} ${mMeta.name}` : '🪵 기본 맵';

        const ms = game.mapState || null;
        if (mId === 'none' || !ms) {
          dom.hudMapCountdown.classList.add('hidden');
        } else {
          dom.hudMapCountdown.classList.remove('hidden', 'is-forecast', 'is-active-fog');
          if (ms.fogZone && ms.fogZone.turnsLeft > 0) {
            dom.hudMapCountdown.classList.add('is-active-fog');
            dom.hudMapCountdown.textContent = `🌫️ ${ms.fogZone.turnsLeft}턴`;
          } else if (ms.forecast && typeof ms.turnsUntilNextTrigger === 'number') {
            dom.hudMapCountdown.classList.add('is-forecast');
            dom.hudMapCountdown.textContent = `발동 ${ms.turnsUntilNextTrigger}턴`;
          } else if (typeof ms.turnsUntilNextForecast === 'number') {
            dom.hudMapCountdown.textContent = `예고 ${ms.turnsUntilNextForecast}턴`;
          } else {
            dom.hudMapCountdown.classList.add('hidden');
          }
        }
      }
      const sz = game.safeZone;
      const zw = sz.maxCol - sz.minCol + 1;
      const zh = sz.maxRow - sz.minRow + 1;

      if (dom.hudShrinkCountdown) {
        dom.hudShrinkCountdown.title = `남은 구역 ${zh}×${zw} · 누적 축소 ${game.shrinkCount}회`;
        if (game.turnsUntilShrink === null) {
          dom.hudShrinkCountdown.textContent = `축소 완료 (${zh}×${zw})`;
          dom.hudShrinkCountdown.className = 'hud-badge hud-badge-locked tabular-nums';
        } else if (game.turnsUntilShrink === 1) {
          dom.hudShrinkCountdown.textContent = '🔥 축소 1턴!';
          dom.hudShrinkCountdown.className = 'hud-badge hud-badge-danger tabular-nums';
        } else if (game.turnsUntilShrink <= 3) {
          dom.hudShrinkCountdown.textContent = `⚠️ 축소 ${game.turnsUntilShrink}턴`;
          dom.hudShrinkCountdown.className = 'hud-badge hud-badge-warn tabular-nums';
        } else {
          dom.hudShrinkCountdown.textContent = `축소 ${game.turnsUntilShrink}턴`;
          dom.hudShrinkCountdown.className = 'hud-badge tabular-nums';
        }
      }

      const isReverse = game.turnDirection === -1;
      const isFlashing = performance.now() < state.turnFlashUntil;
      if (dom.hudTurnOrder) {
        dom.hudTurnOrder.textContent = isReverse ? '↺ 흑 → 청 → 백' : '↻ 흑 → 백 → 청';
        dom.hudTurnOrder.className = isReverse ? 'hud-badge hud-badge-reverse' : 'hud-badge';
        dom.hudTurnOrder.classList.toggle('hud-turn-flash', isFlashing);
      }

      const jokerCount = game.getJokerCountInSafeZone();
      if (dom.hudJokerBadge) {
        dom.hudJokerBadge.classList.remove('hidden');
        dom.hudJokerBadge.classList.toggle('is-zero', jokerCount === 0);
        dom.hudJokerBadge.textContent = `★ 별돌 ${jokerCount}`;
      }

      const mutantCount = game.mutantStones ? game.mutantStones.length : 0;
      if (dom.hudMutantBadge) {
        dom.hudMutantBadge.classList.toggle('hidden', mutantCount === 0);
        if (mutantCount > 0) {
          dom.hudMutantBadge.textContent = `↻ ${mutantCount}`;
          dom.hudMutantBadge.title = `색변화 돌 ${mutantCount}개`;
        }
      }
    }

    updateTurnCycleDiagram(viewerColor);

    // Held Item Card (1-Slot Storage + Direct Activate)
    if (dom.heldItemCard) {
      dom.heldItemCard.classList.toggle('hidden', !balanceActive);
      if (balanceActive) {
        const heldMap = game.heldItems || {};
        const overclockMap = game.overclockItems || {};
        const slotEls = { [BLACK]: dom.heldItemSlot1, [WHITE]: dom.heldItemSlot2, [BLUE]: dom.heldItemSlot3 };
        [BLACK, WHITE, BLUE].forEach((c) => {
          const el = slotEls[c];
          if (!el) return;
          const h = heldMap[c];
          const oc = overclockMap[c];
          const hMeta = h && h.type ? ITEM_META[h.type] : null;
          const ocMeta = oc && oc.type ? ITEM_META[oc.type] : null;
          if (hMeta && ocMeta) {
            el.textContent = `${hMeta.icon}${hMeta.name}+⚡${ocMeta.icon}`;
          } else if (hMeta) {
            el.textContent = `${hMeta.icon} ${hMeta.name}`;
          } else if (ocMeta) {
            el.textContent = `⚡ ${ocMeta.icon} ${ocMeta.name}`;
          } else {
            el.textContent = '없음';
          }
          if (el.parentElement) {
            el.parentElement.classList.toggle('is-filled', Boolean(hMeta || ocMeta));
          }
        });

        const inspectColor = viewerColor || game.currentPlayer;
        const chargeTurns = typeof game.getOverclockChargeTurns === 'function'
          ? game.getOverclockChargeTurns(inspectColor)
          : OVERCLOCK_CHARGE_TURNS;
        const MAP_BADGE_LABELS = {
          lightning_plain: '⚡ 번개 평원',
          gale_canyon: '💨 강풍 협곡',
          fog_forest: '🌫️ 안개 숲',
          lava_zone: '🌋 용암 지대',
          treasure_vault: '✨ 보물 창고'
        };
        const applyMapBadgeEl = (el, meta) => {
          if (!el) return;
          const mId = meta && meta.exclusiveMap ? meta.exclusiveMap : '';
          if (mId && MAP_BADGE_LABELS[mId]) {
            el.className = `item-map-badge map-${mId}`;
            el.textContent = `${MAP_BADGE_LABELS[mId]} 전용`;
          } else {
            el.className = 'item-map-badge hidden';
            el.textContent = '맵 전용';
          }
        };
        const myHeld = heldMap[inspectColor];
        const myMeta = myHeld && myHeld.type ? ITEM_META[myHeld.type] : null;
        const myCatMeta = myMeta && myMeta.category && ITEM_CATEGORIES
          ? ITEM_CATEGORIES[myMeta.category]
          : null;
        const ocStatus = typeof game.getOverclockStatus === 'function'
          ? game.getOverclockStatus(inspectColor)
          : { empty: true, stage: 'empty', age: 0, chargeTurns, overloadGuarded: false, turnsToCharge: chargeTurns, turnsToOverload: OVERCLOCK_OVERLOAD_TURNS, isCharged: false, isOverloadWarning: false, mutated: false, item: null };
        const ocItem = ocStatus.item || overclockMap[inspectColor] || null;
        const ocMeta = ocItem && ocItem.type ? ITEM_META[ocItem.type] : null;
        const ocCatMeta = ocMeta && ocMeta.category && ITEM_CATEGORIES
          ? ITEM_CATEGORIES[ocMeta.category]
          : null;

        const isMyActiveTurn = Boolean(
          isHumanTurn() &&
          !game.pendingItem &&
          !game.pendingBonusPlacements &&
          viewerColor === game.currentPlayer &&
          !isAIPlayer(game.currentPlayer)
        );
        const isCancelableNormal = Boolean(
          game.pendingItem &&
          game.pendingItem.fromHeld &&
          (game.pendingItem.sourceSlot || 'normal') === 'normal' &&
          viewerColor === game.pendingItem.player &&
          isHumanTurn()
        );
        const isCancelableOverclock = Boolean(
          game.pendingItem &&
          game.pendingItem.fromHeld &&
          game.pendingItem.sourceSlot === 'overclock' &&
          viewerColor === game.pendingItem.player &&
          isHumanTurn()
        );

        if (dom.myHeldItemBox) {
          dom.myHeldItemBox.classList.toggle('has-item', Boolean(myMeta));
          dom.myHeldItemBox.classList.toggle('is-casting', isCancelableNormal);
        }
        if (dom.myHeldCategoryTag) {
          if (myCatMeta) {
            dom.myHeldCategoryTag.className = `cat-badge cat-badge-${myCatMeta.id}`;
            dom.myHeldCategoryTag.textContent = myCatMeta.label;
          } else {
            dom.myHeldCategoryTag.className = 'cat-badge hidden';
            dom.myHeldCategoryTag.textContent = '분류';
          }
        }
        applyMapBadgeEl(dom.myHeldMapBadge, myMeta);
        if (dom.myHeldTierTag) {
          const myTierMeta = myMeta && myMeta.tier ? ITEM_TIERS[myMeta.tier] : null;
          if (myTierMeta) {
            dom.myHeldTierTag.className = `item-tier-tag item-tier-${myTierMeta.id}`;
            dom.myHeldTierTag.textContent = myTierMeta.label;
          } else {
            dom.myHeldTierTag.className = 'item-tier-tag hidden';
            dom.myHeldTierTag.textContent = '일반';
          }
        }
        if (dom.myHeldItemIcon) {
          dom.myHeldItemIcon.textContent = myMeta ? myMeta.icon : '🎒';
        }
        const isInstantOc = Boolean(myHeld && myHeld.instantOverclock && myMeta && myMeta.tier !== 'mythic');
        if (dom.myHeldItemName) {
          dom.myHeldItemName.textContent = myMeta
            ? (isInstantOc ? `💎⚡ ${myMeta.name}` : `${myMeta.name}`)
            : '비어 있음';
        }
        if (dom.myHeldItemDesc) {
          dom.myHeldItemDesc.textContent = myMeta
            ? myMeta.desc
            : '? 칸 착수 시 획득';
          dom.myHeldItemDesc.title = myMeta
            ? `${myMeta.desc}${myMeta.overclockDesc ? ` (강화: ${myMeta.overclockDesc})` : ''}`
            : '판 위의 ? 칸에 두면 일반 → 오버클럭 순으로 보관됩니다.';
        }
        if (dom.myHeldExtraInfo) {
          if (!myMeta) {
            dom.myHeldExtraInfo.classList.add('hidden');
            dom.myHeldExtraInfo.textContent = '';
          } else {
            dom.myHeldExtraInfo.classList.remove('hidden');
            if (isInstantOc) {
              const turnCostText = (myMeta.freeAction || myMeta.overclockFreeAction) ? '✨ 무료 행동' : '♟️ 턴 소모';
              dom.myHeldExtraInfo.textContent = `${turnCostText} · ⚡ 즉시 강화`;
            } else {
              const turnCostText = myMeta.freeAction ? '✨ 무료 행동' : '♟️ 턴 소모';
              const ocNote = myMeta.tier === 'mythic' ? ' · 👑 신화' : '';
              dom.myHeldExtraInfo.textContent = `${turnCostText}${ocNote}`;
            }
          }
        }
        if (dom.useHeldItemBtn) {
          if (isCancelableNormal) {
            dom.useHeldItemBtn.disabled = false;
            dom.useHeldItemBtn.textContent = '사용 취소';
            dom.useHeldItemBtn.className = 'btn btn-cancel-item btn-sm';
          } else {
            dom.useHeldItemBtn.disabled = !(myMeta && isMyActiveTurn);
            dom.useHeldItemBtn.textContent = isInstantOc ? '⚡ 강화 사용' : '사용';
            dom.useHeldItemBtn.className = 'btn btn-primary btn-sm';
          }
        }
        if (dom.toOverclockBtn) {
          const canShowTransfer = Boolean(
            myMeta &&
            myMeta.tier !== 'mythic' &&
            !isInstantOc &&
            ocStatus.empty &&
            !isCancelableNormal &&
            !isCancelableOverclock
          );
          dom.toOverclockBtn.classList.toggle('hidden', !canShowTransfer);
          dom.toOverclockBtn.disabled = !(canShowTransfer && isMyActiveTurn);
        }

        if (dom.overclockSlotBox) {
          dom.overclockSlotBox.classList.toggle('is-standby', !ocMeta);
          dom.overclockSlotBox.classList.toggle('is-maturing', Boolean(ocMeta && ocStatus.stage === 'maturing'));
          dom.overclockSlotBox.classList.toggle('is-charged', Boolean(ocMeta && ocStatus.isCharged && !ocStatus.isOverloadWarning));
          dom.overclockSlotBox.classList.toggle('is-overload', Boolean(ocMeta && ocStatus.isOverloadWarning));
          dom.overclockSlotBox.classList.toggle('is-mutated', Boolean(ocMeta && ocStatus.mutated));
          dom.overclockSlotBox.classList.toggle('is-casting', isCancelableOverclock);
        }
        if (dom.overclockCategoryTag) {
          if (ocCatMeta) {
            dom.overclockCategoryTag.className = `cat-badge cat-badge-${ocCatMeta.id}`;
            dom.overclockCategoryTag.textContent = ocCatMeta.label;
          } else {
            dom.overclockCategoryTag.className = 'cat-badge hidden';
            dom.overclockCategoryTag.textContent = '분류';
          }
        }
        applyMapBadgeEl(dom.overclockMapBadge, ocMeta);
        if (dom.overclockStatusPill) {
          if (!ocMeta) {
            dom.overclockStatusPill.className = 'overclock-status-pill';
            dom.overclockStatusPill.textContent = ocStatus.overloadGuarded ? '🔋 폭주 방지' : '비어 있음';
          } else if (ocStatus.mutated) {
            dom.overclockStatusPill.className = 'overclock-status-pill is-mutated';
            dom.overclockStatusPill.textContent = '과부하 변이';
          } else if (ocStatus.overloadGuarded && ocStatus.isCharged) {
            dom.overclockStatusPill.className = 'overclock-status-pill is-charged';
            dom.overclockStatusPill.textContent = '⚡ 활성 · 🔋 폭주 방지';
          } else if (ocStatus.isOverloadWarning) {
            dom.overclockStatusPill.className = 'overclock-status-pill is-overload';
            dom.overclockStatusPill.textContent = `⚠️ ${ocStatus.turnsToOverload}턴 뒤 폭주!`;
          } else if (ocStatus.isCharged) {
            dom.overclockStatusPill.className = 'overclock-status-pill is-charged';
            dom.overclockStatusPill.textContent = `⚡ 활성 (${ocStatus.turnsToOverload}턴 뒤 폭주)`;
          } else {
            dom.overclockStatusPill.className = 'overclock-status-pill';
            dom.overclockStatusPill.textContent = ocStatus.overloadGuarded
              ? `숙성 ${ocStatus.age}/${chargeTurns}턴 · 🔋`
              : `숙성 ${ocStatus.age}/${chargeTurns}턴`;
          }
        }
        if (dom.overclockItemIcon) {
          dom.overclockItemIcon.textContent = ocMeta ? ocMeta.icon : '⚡';
        }
        if (dom.overclockItemName) {
          dom.overclockItemName.textContent = ocMeta ? ocMeta.name : '비어 있음';
        }
        if (dom.overclockItemDesc) {
          if (!ocMeta) {
            dom.overclockItemDesc.textContent = ocStatus.overloadGuarded
              ? `⚡ 숙성 · ${chargeTurns}턴 강화 (폭주 면역)`
              : `⚡ 숙성 · ${chargeTurns}턴 강화 / ${OVERCLOCK_OVERLOAD_TURNS}턴 과부하`;
            dom.overclockItemDesc.title = '';
          } else {
            const mainDesc = ocStatus.isCharged && ocMeta.overclockDesc ? ocMeta.overclockDesc : ocMeta.desc;
            dom.overclockItemDesc.textContent = mainDesc;
            dom.overclockItemDesc.title = `${ocMeta.desc}${ocMeta.overclockDesc ? ` / 강화: ${ocMeta.overclockDesc}` : ''}`;
          }
        }
        if (dom.overclockProgressWrap && dom.overclockProgressFill) {
          if (!ocMeta) {
            dom.overclockProgressWrap.classList.add('hidden');
          } else {
            dom.overclockProgressWrap.classList.remove('hidden');
            const pct = ocStatus.isCharged
              ? (ocStatus.overloadGuarded ? 100 : Math.max(15, Math.min(100, Math.round((ocStatus.age / OVERCLOCK_OVERLOAD_TURNS) * 100))))
              : Math.max(6, Math.min(100, Math.round((ocStatus.age / chargeTurns) * 100)));
            dom.overclockProgressFill.style.width = `${pct}%`;
            dom.overclockProgressFill.classList.toggle('is-charged', Boolean(ocStatus.isCharged && !ocStatus.isOverloadWarning));
            dom.overclockProgressFill.classList.toggle('is-overload', Boolean(ocStatus.isOverloadWarning));
          }
        }
        if (dom.overclockExtraInfo) {
          if (ocMeta && !ocStatus.isCharged && !ocStatus.mutated && ocMeta.overclockDesc) {
            dom.overclockExtraInfo.classList.remove('hidden');
            dom.overclockExtraInfo.textContent = `⚡ 강화: ${ocMeta.overclockDesc}`;
            dom.overclockExtraInfo.title = ocMeta.overclockDesc;
          } else {
            dom.overclockExtraInfo.classList.add('hidden');
            dom.overclockExtraInfo.textContent = '';
            dom.overclockExtraInfo.title = '';
          }
        }
        if (dom.useOverclockItemBtn) {
          dom.useOverclockItemBtn.classList.toggle('hidden', !ocMeta && !isCancelableOverclock);
          if (isCancelableOverclock) {
            dom.useOverclockItemBtn.disabled = false;
            dom.useOverclockItemBtn.textContent = '사용 취소';
            dom.useOverclockItemBtn.className = 'btn btn-cancel-item btn-sm';
          } else if (ocMeta) {
            dom.useOverclockItemBtn.disabled = !isMyActiveTurn;
            dom.useOverclockItemBtn.textContent = ocStatus.isCharged ? '⚡ 강화' : '사용';
            dom.useOverclockItemBtn.className = ocStatus.isCharged
              ? 'btn btn-overclock-use btn-sm'
              : 'btn btn-primary btn-sm';
          }
        }
        renderInventoryFieldSummary(inspectColor);
      }
    }

    // Pending Bonus Placement Prompt Banner (Crown Gambit reward/penalty)
    if (game.isBalanceActive() && !game.gameOver && game.pendingBonusPlacements) {
      const bp = game.pendingBonusPlacements;
      const bpMeta = PLAYER_META[bp.player] || PLAYER_META[BLACK];
      const isBonusActor = viewerColor === bp.player && !isAIPlayer(bp.player);
      const bpNick = getPlayerNickname(bp.player);
      if (dom.itemChoiceOverlay) dom.itemChoiceOverlay.classList.add('hidden');
      if (dom.itemChoiceOptions) dom.itemChoiceOptions.innerHTML = '';
      dom.itemPromptBanner.classList.remove(
        'hidden',
        'has-actions',
        'has-choices',
        'item-prompt-cat-defense',
        'item-prompt-cat-attack',
        'item-prompt-cat-move',
        'item-prompt-cat-chaos'
      );
      dom.itemPromptBanner.classList.add('item-prompt-cat-chaos');
      dom.itemPromptIcon.textContent = bp.stoneType === 'joker' ? '👑' : '💎';
      dom.itemPromptTitle.textContent = bp.stoneType === 'joker'
        ? `${bpMeta.name} (${bpNick}) · 왕관 생존 별돌 지정 착수 (남은 ${bp.remaining}개)`
        : `${bpMeta.name} (${bpNick}) · 왕관 파괴 보상 지정 착수 (남은 ${bp.remaining}개)`;
      dom.itemPromptDesc.textContent = isBonusActor
        ? (bp.stoneType === 'joker'
            ? `👑 4목 승리 각성! 안전지대 빈칸을 클릭해 공용 별돌(★)을 직접 놓으세요. (남은 ${bp.remaining}개)`
            : `💔 왕관 파괴 보상! 안전지대 빈칸을 클릭해 내 일반 돌을 직접 놓으세요. (남은 ${bp.remaining}개)`)
        : `${bpNick}님이 왕관 보상 돌(${bp.stoneType === 'joker' ? '공용 별돌 ★' : '일반 돌'})을 지정 착수하고 있습니다... (남은 ${bp.remaining}개)`;
      dom.itemPromptActions.classList.add('hidden');
      dom.itemPromptActions.innerHTML = '';
      if (dom.cancelItemBtn) dom.cancelItemBtn.classList.add('hidden');
    } else if (game.isBalanceActive() && !game.gameOver && game.pendingItem) {
      const pi = game.pendingItem;
      const meta = ITEM_META[pi.type];
      const pMeta = PLAYER_META[pi.player];
      const tierMeta = meta && meta.tier ? ITEM_TIERS[meta.tier] : null;
      const catMeta = meta && meta.category && ITEM_CATEGORIES ? ITEM_CATEGORIES[meta.category] : null;
      const isCaster = viewerColor === pi.player && !isAIPlayer(pi.player);
      const actorNickname = getPlayerNickname(pi.player);
      const useCenterChoiceModal = Boolean(
        isCaster &&
        (
          pi.type === 'tricolor_cycle' ||
          pi.type === 'steal_item' ||
          pi.type === 'slot_shift' ||
          (pi.type === 'gust_blow' && pi.step === 3) ||
          (pi.type === 'ice_slide' && pi.step === 2)
        )
      );

      const setPromptTitle = (baseText) => {
        dom.itemPromptTitle.textContent = baseText;
        if (catMeta) {
          const catTag = document.createElement('span');
          catTag.className = `cat-badge cat-badge-${catMeta.id}`;
          catTag.textContent = catMeta.label;
          dom.itemPromptTitle.appendChild(catTag);
        }
        if (meta && meta.exclusiveMap) {
          const mapNames = {
            lightning_plain: '⚡ 번개 평원',
            gale_canyon: '💨 강풍 협곡',
            fog_forest: '🌫️ 안개 숲',
            lava_zone: '🌋 용암 지대',
            treasure_vault: '✨ 보물 창고'
          };
          if (mapNames[meta.exclusiveMap]) {
            const mTag = document.createElement('span');
            mTag.className = `item-map-badge map-${meta.exclusiveMap}`;
            mTag.textContent = `${mapNames[meta.exclusiveMap]} 전용`;
            dom.itemPromptTitle.appendChild(mTag);
          }
        }
        if (tierMeta) {
          const tag = document.createElement('span');
          tag.className = `item-tier-tag item-tier-${tierMeta.id}`;
          tag.textContent = tierMeta.label;
          dom.itemPromptTitle.appendChild(tag);
        }
      };

      let showLaserButtons = false;
      let optionButtons = [];
      let promptTitleStr = `${pMeta.name} · ${meta.name}`;
      let promptDescStr = meta.desc;

      if (!isCaster) {
        promptTitleStr = `${pMeta.name} (${actorNickname}) · ${meta.name}`;
        promptDescStr = `${actorNickname}님이 아이템 대상을 고르고 있습니다...`;
      } else if (pi.type === 'swap') {
        if (pi.step === 1) {
          promptTitleStr = `${pMeta.name} · ${meta.name} (1/2단계)`;
          promptDescStr = '자리를 바꿀 내 돌 1개를 고르세요.';
        } else {
          promptTitleStr = `${pMeta.name} · ${meta.name} (2/2단계)`;
          promptDescStr = '서로 바꿀 상대 돌 1개를 고르세요. (내 돌 다시 고르기 가능)';
        }
      } else if (pi.type === 'line_laser') {
        if (pi.step === 1) {
          promptTitleStr = `${pMeta.name} · ${meta.name} (1/2단계)`;
          promptDescStr = '지울 줄의 기준 칸 1곳을 보드에서 클릭하세요.';
        } else {
          promptTitleStr = `${pMeta.name} · ${meta.name} (2/2단계 · 방향 선택)`;
          promptDescStr = '아래 방향 버튼을 누르거나 보드 위 축 칸을 클릭하세요.';
          showLaserButtons = Boolean(pi.selectedAnchor);
        }
      } else if (pi.type === 'force_target' && pi.overclocked) {
        if (pi.step === 1) {
          promptTitleStr = `${pMeta.name} · ${meta.name} (1/2단계)`;
          promptDescStr = '다음 상대가 둘 첫 번째 강제 위치를 고르세요.';
        } else {
          promptTitleStr = `${pMeta.name} · ${meta.name} (2/2단계)`;
          promptDescStr = '다다음 상대가 둘 두 번째 강제 위치를 고르세요.';
        }
      } else if (pi.type === 'stone_wall') {
        const wallSel = Array.isArray(pi.selectedWallCells) ? pi.selectedWallCells : [];
        const needWalls = pi.overclocked ? 3 : 2;
        const stepIdx = Math.min(needWalls, wallSel.length + 1);
        promptTitleStr = `${pMeta.name} · ${meta.name} (${stepIdx}/${needWalls}단계)`;
        promptDescStr = wallSel.length === 0
          ? `돌벽을 세울 빈칸 ${needWalls}곳 중 첫 번째 칸을 자유롭게 선택하세요.`
          : `돌벽을 세울 ${stepIdx}번째 빈칸을 선택하세요. (선택됨: ${wallSel.map((p) => formatCoord(p.r, p.c)).join(', ')} · 재클릭 시 취소)`;
        if (wallSel.length > 0) {
          const lastW = wallSel[wallSel.length - 1];
          optionButtons = [{
            label: `↩ 직전 선택 취소 (${formatCoord(lastW.r, lastW.c)})`,
            undo: true,
            onClick: () => commitPendingStep({ undoWall: true })
          }];
        }
      } else if (pi.type === 'double_place') {
        const minD = pi.overclocked ? 1 : 4;
        if (pi.step === 1) {
          promptTitleStr = `${pMeta.name} · ${meta.name} (1/2단계)`;
          promptDescStr = `첫 번째 착수 위치를 고르세요. (두 돌 최소 간격 ${minD}칸)`;
        } else {
          promptTitleStr = `${pMeta.name} · ${meta.name} (2/2단계)`;
          promptDescStr = `첫 돌과 ${minD}칸 이상 떨어진 두 번째 착수 위치를 고르세요.`;
        }
      } else if (pi.type === 'fake_stone') {
        const queuedFakes = Array.isArray(pi.selectedFakeCells) ? pi.selectedFakeCells : [];
        const queuedCoords = queuedFakes.map((p) => formatCoord(p.r, p.c)).join(', ');
        const needFakes = pi.overclocked ? 2 : 1;
        const totalSteps = pi.isRealStep ? (queuedFakes.length + 1) : (needFakes + 1);
        const curStep = Math.min(totalSteps, Math.max(1, Number(pi.step) || 1));
        if (pi.isRealStep) {
          promptTitleStr = `${pMeta.name} · ${meta.name} (${curStep}/${totalSteps}단계 · 진짜 돌 착수)`;
          promptDescStr = `마지막으로 내 진짜 돌을 둘 칸을 선택하세요. (선택 시 미끼 [${queuedCoords}]와 동시 공개!)`;
          if (queuedFakes.length > 0) {
            optionButtons.push({
              label: '↩ 가짜 돌 다시 고르기',
              undo: true,
              onClick: () => commitPendingStep({ deselect: true })
            });
          }
        } else {
          promptTitleStr = `${pMeta.name} · ${meta.name} (${curStep}/${totalSteps}단계 · 가짜 돌 ${queuedFakes.length + 1}/${needFakes})`;
          promptDescStr = queuedFakes.length === 0
            ? `상대를 속일 가짜(미끼) 돌 ${needFakes > 1 ? '첫 번째 ' : ''}위치를 보드에서 선택하세요. (지금은 보드에 공개되지 않습니다)`
            : `두 번째 가짜(미끼) 돌 위치를 선택하세요. (${queuedCoords} 미끼 예약됨 · 재클릭 시 취소)`;
          if (queuedFakes.length > 0) {
            const lastFk = queuedFakes[queuedFakes.length - 1];
            optionButtons.push({
              label: `↩ 직전 선택 취소 (${formatCoord(lastFk.r, lastFk.c)})`,
              undo: true,
              onClick: () => commitPendingStep({ deselect: true })
            });
          }
        }
      } else if (pi.type === 'landmine' && pi.overclocked) {
        if (pi.step === 1) {
          promptTitleStr = `${pMeta.name} · ${meta.name} (1/2단계)`;
          promptDescStr = '첫 번째 설치 위치를 보드에서 선택하세요.';
        } else {
          promptTitleStr = `${pMeta.name} · ${meta.name} (2/2단계)`;
          promptDescStr = '두 번째 설치 위치를 보드에서 선택하세요.';
        }
      } else if (pi.type === 'drop_joker' && pi.overclocked) {
        promptTitleStr = `${pMeta.name} · ${meta.name} (과부하 · 위치 지정)`;
        promptDescStr = '공용 별돌(★) 1개를 투하할 빈칸을 보드에서 선택하세요. (투하 후 턴 종료)';
      } else if (pi.type === 'mirror_flip') {
        if (pi.step === 1) {
          promptTitleStr = `${pMeta.name} · ${meta.name} (1/2단계)`;
          promptDescStr = '좌우/상하 대칭 반전할 5×5 중심 칸을 선택하세요.';
        } else {
          promptTitleStr = `${pMeta.name} · ${meta.name} (2/2단계 · 반전 축 선택)`;
          promptDescStr = '아래 버튼에서 반전 축을 고르거나 5×5 영역 좌우/상하 칸을 클릭하세요.';
          const mirrorOpts = Array.isArray(pi.stepOptions) && pi.stepOptions.length > 0
            ? pi.stepOptions
            : [
                { id: 'horizontal', label: '좌우 반전 ↔', axis: 'horizontal' },
                { id: 'vertical', label: '상하 반전 ↕', axis: 'vertical' }
              ];
          optionButtons = mirrorOpts.map((opt, idx) => ({
            label: opt.label,
            primary: idx === 0,
            onClick: () => commitPendingStep({ axis: opt.axis })
          }));
        }
      } else if (pi.type === 'telekinesis') {
        const movedCount = Array.isArray(pi.telekinesisMoves) ? pi.telekinesisMoves.length : 0;
        if (pi.step === 1) {
          promptTitleStr = `${pMeta.name} · ${meta.name} (${movedCount}/3 이동 대기)`;
          promptDescStr = movedCount > 0
            ? '추가로 이동할 돌을 고르거나 [재배치 완료]를 누르세요. (예정된 유령 돌 클릭 시 해당 이동 취소)'
            : '순간 이동시킬 일반 돌(피아 무관)을 선택하세요. (최대 3개 · 차례 유지)';
          if (movedCount > 0) {
            const lastMv = pi.telekinesisMoves[movedCount - 1];
            optionButtons.push({
              label: `✓ 재배치 완료 (${movedCount}/3)`,
              primary: true,
              onClick: () => commitPendingStep({ finish: true })
            });
            optionButtons.push({
              label: `⏪ 직전 이동 취소 (${formatCoord(lastMv.from.r, lastMv.from.c)}→${formatCoord(lastMv.to.r, lastMv.to.c)})`,
              undo: true,
              onClick: () => commitPendingStep({ undoMove: true })
            });
          }
        } else {
          promptTitleStr = `${pMeta.name} · ${meta.name} (목적지 선택 · ${movedCount + 1}/3)`;
          promptDescStr = '목적지 빈칸을 클릭하세요. (선택한 돌 다시 클릭 또는 아래 버튼으로 취소 가능)';
          if (pi.selectedStone) {
            optionButtons.push({
              label: `↩ 돌 선택 취소 (${formatCoord(pi.selectedStone.r, pi.selectedStone.c)})`,
              undo: true,
              onClick: () => commitPendingStep({ deselect: true })
            });
          }
          if (movedCount > 0) {
            optionButtons.push({
              label: `⏪ 직전 이동 취소 (${movedCount}/4)`,
              undo: true,
              onClick: () => commitPendingStep({ undoMove: true })
            });
          }
        }
      } else if (pi.type === 'pandora_drop') {
        promptTitleStr = `${pMeta.name} · ${meta.name} (대상 선택)`;
        promptDescStr = '아이템을 소각할 상대를 아래에서 고르세요. (해당 상대 돌 클릭 가능)';
        const pandoraOpts = Array.isArray(pi.stepOptions) && pi.stepOptions.length > 0
          ? pi.stepOptions
          : (Array.isArray(pi.validTargets)
              ? Array.from(new Set(pi.validTargets.map((t) => t.targetPlayer).filter(Boolean))).map((tp) => ({
                  targetPlayer: tp,
                  label: `${PLAYER_META[tp] ? PLAYER_META[tp].name : tp} 아이템 소각`
                }))
              : []);
        optionButtons = pandoraOpts.map((opt) => ({
          label: opt.label,
          primary: true,
          onClick: () => commitPendingStep({ targetPlayer: opt.targetPlayer })
        }));
      } else if (pi.type === 'steal_item') {
        promptTitleStr = pi.overclocked ? `⚡ ${meta.name} · 오버클럭 강탈 선택` : `${meta.name} · 강탈할 아이템 선택`;
        promptDescStr = pi.overclocked
          ? '강탈한 아이템(일반/오버클럭 무관)을 ⚡오버클럭 강화 성능으로 즉시 발동하고, 추가로 1수를 더 둡니다.'
          : '강탈해 즉시 사용할 상대 아이템 카드를 선택하세요.';
        const ocTag = pi.overclocked ? ' (→⚡강화)' : '';
        const stealOpts = Array.isArray(pi.stepOptions) && pi.stepOptions.length > 0
          ? pi.stepOptions
          : (Array.isArray(pi.validTargets)
              ? pi.validTargets.map((t) => {
                  const tm = ITEM_META[t.type];
                  const slotLbl = t.slot === 'overclock' ? '⚡OC' : '일반';
                  const pLbl = PLAYER_META[t.targetPlayer] ? PLAYER_META[t.targetPlayer].name : t.targetPlayer;
                  return {
                    label: `${pLbl} ${slotLbl}: ${tm ? tm.icon + ' ' + tm.name : t.type}${ocTag}`,
                    targetPlayer: t.targetPlayer,
                    slot: t.slot
                  };
                })
              : []);
        optionButtons = stealOpts.map((opt, idx) => ({
          label: opt.label,
          primary: idx === 0,
          onClick: () => commitPendingStep({ targetPlayer: opt.targetPlayer, slot: opt.slot })
        }));
      } else if (pi.type === 'tricolor_cycle') {
        promptTitleStr = `${meta.name} · 색 순환 방향 선택`;
        promptDescStr = '안전지대 안의 모든 일반 돌 색상이 선택한 방향으로 한 칸씩 바뀝니다.';
        const triOpts = Array.isArray(pi.stepOptions) && pi.stepOptions.length > 0
          ? pi.stepOptions
          : [
              { id: 'cw', label: '시계 순환 ↻ (흑→백→청)', direction: 'cw' },
              { id: 'ccw', label: '반시계 순환 ↺ (흑→청→백)', direction: 'ccw' }
            ];
        optionButtons = triOpts.map((opt) => ({
          label: opt.label,
          direction: opt.direction,
          primary: opt.direction === 'cw',
          onClick: () => commitPendingStep({ direction: opt.direction })
        }));
      } else if (pi.type === 'slot_shift') {
        promptTitleStr = `⚡ ${meta.name} · 신화 등급 선택`;
        const origMeta = pi.originalMythicType && ITEM_META[pi.originalMythicType]
          ? ITEM_META[pi.originalMythicType]
          : null;
        promptDescStr = origMeta
          ? `회전으로 신화 아이템(${origMeta.icon} ${origMeta.name})을 획득했습니다! 다른 신화 아이템으로 교체하거나 그대로 유지할 수 있습니다.`
          : '회전으로 신화 아이템을 획득했습니다! 원하는 신화 아이템을 선택하세요.';
        const shiftOpts = Array.isArray(pi.stepOptions) ? pi.stepOptions : [];
        optionButtons = shiftOpts.map((opt) => ({
          label: opt.label,
          primary: Boolean(opt.primary),
          onClick: () => commitPendingStep({ itemType: opt.itemType })
        }));
      } else if (pi.type === 'gust_blow') {
        if (pi.step === 1) {
          promptTitleStr = `${pMeta.name} · ${meta.name} (1/3단계 · 기준 칸)`;
          promptDescStr = pi.overclocked
            ? '돌풍(3줄 너비)의 중심 기준 칸을 안전지대에서 선택하세요.'
            : '돌풍(가로/세로 1줄)을 불어넣을 기준 칸을 안전지대에서 선택하세요.';
        } else if (pi.step === 2) {
          promptTitleStr = `${pMeta.name} · ${meta.name} (2/3단계 · 각도 선택)`;
          promptDescStr = pi.overclocked
            ? '보드에서 가로/세로 각도를 클릭하거나 아래 버튼을 선택하세요. (선택 축 양옆 3줄 이동 후 추가 착수)'
            : '보드에서 밀어낼 가로/세로 줄 각도를 클릭하거나 아래 각도 버튼을 선택하세요.';
          const axisOpts = Array.isArray(pi.stepOptions) && pi.stepOptions.length > 0
            ? pi.stepOptions
            : [
                { id: 'row', axis: 'row', label: '가로 줄 ↔' },
                { id: 'col', axis: 'col', label: '세로 줄 ↕' }
              ];
          optionButtons = axisOpts.map((opt, idx) => ({
            label: opt.label,
            primary: idx === 0,
            onMouseEnter: () => {
              state.hoverGustAxis = opt.axis;
              requestRender();
            },
            onMouseLeave: () => {
              state.hoverGustAxis = null;
              requestRender();
            },
            onClick: () => {
              state.hoverGustAxis = null;
              commitPendingStep({ axis: opt.axis });
            }
          }));
        } else {
          const axisName = pi.selectedAxis === 'col' ? '세로 줄 ↕' : '가로 줄 ↔';
          promptTitleStr = `${pMeta.name} · ${meta.name} (3/3단계 · ${axisName} 방향)`;
          promptDescStr = pi.overclocked
            ? `선택한 ${axisName} 양옆 3줄을 어느 방향으로 밀어낼지 고르세요. (이동 후 추가 착수!)`
            : `선택한 ${axisName}의 일반 돌을 어느 방향으로 1칸 밀어낼지 고르세요. (경계 밖 밀어내기 가능)`;
          const dirOpts = Array.isArray(pi.stepOptions) && pi.stepOptions.length > 0
            ? pi.stepOptions
            : (pi.selectedAxis === 'col'
                ? [{ dir: 'up', label: '위쪽으로 ⬆️' }, { dir: 'down', label: '아래쪽으로 ⬇️' }]
                : [{ dir: 'left', label: '왼쪽으로 ⬅️' }, { dir: 'right', label: '오른쪽으로 ➡️' }]);
          optionButtons = dirOpts.map((opt, idx) => ({
            label: opt.label,
            primary: idx === 0,
            onMouseEnter: () => {
              state.hoverGustDir = opt.dir;
              requestRender();
            },
            onMouseLeave: () => {
              state.hoverGustDir = null;
              requestRender();
            },
            onClick: () => {
              state.hoverGustDir = null;
              commitPendingStep({ dir: opt.dir });
            }
          }));
          optionButtons.push({
            label: '↩ 각도 다시 정하기',
            undo: true,
            onClick: () => {
              state.hoverGustDir = null;
              commitPendingStep({ backToAxis: true });
            }
          });
        }
      } else if (pi.type === 'cool_lava' && pi.overclocked) {
        const isStep2 = pi.step === 2 || Boolean(pi.selectedFirstCell);
        promptTitleStr = `${pMeta.name} · ${meta.name} (${isStep2 ? 2 : 1}/2단계)`;
        promptDescStr = !isStep2
          ? '식혀서 내 돌로 바꿀 첫 번째 용암 타일을 클릭하세요. (최대 2곳)'
          : '식힐 두 번째 용암 타일을 클릭하세요.';
      } else if (pi.type === 'treasure_magnet' && pi.overclocked) {
        const isStep2 = pi.step === 2 || Boolean(pi.selectedFirstCell);
        promptTitleStr = `${pMeta.name} · ${meta.name} (${isStep2 ? 2 : 1}/2단계)`;
        promptDescStr = !isStep2
          ? '원격으로 즉시 획득할 첫 번째 ? 상자를 클릭하세요. (최대 2개)'
          : '원격 획득할 두 번째 ? 상자를 클릭하세요.';
      } else if (pi.type === 'fog_peek' && pi.overclocked) {
        promptTitleStr = `${pMeta.name} · ${meta.name} (오버클럭 · 은밀 교체)`;
        promptDescStr = '투시로 보이는 상대 실제 돌(유령 분신 👻 제외) 1개를 클릭하면 내 색으로 몰래 교체한 뒤 정상 착수합니다.';
      } else if (pi.type === 'lightning_rod') {
        promptTitleStr = `${pMeta.name} · ${meta.name}`;
        promptDescStr = pi.overclocked
          ? '번개에 안 부서지는 피뢰침 돌을 둘 빈칸을 선택하세요. (낙뢰 유도 후 인접 상대 돌 1개 추가 파괴!)'
          : '번개에 안 부서지며 다음 낙뢰 최대 5칸을 끌어당기는 피뢰침 돌을 둘 빈칸을 선택하세요.';
      } else if (pi.type === 'call_thundercloud') {
        promptTitleStr = `${pMeta.name} · ${meta.name}`;
        promptDescStr = pi.overclocked
          ? '즉시 연쇄 낙뢰를 내려 연결된 상대 일반 돌 최대 4개를 파괴할 칸을 선택하세요. (이어서 정상 착수)'
          : '다음 내 차례 시작 시 대상 칸과 상하좌우로 연결된 상대 일반 돌 최대 3개를 연쇄 감전시킬 먹구름을 띄우세요.';
      } else if (pi.type === 'anchor_stone') {
        promptTitleStr = `${pMeta.name} · ${meta.name}`;
        promptDescStr = pi.overclocked
          ? '12턴간 절대 밀리지 않으며 인접 8칸 내 돌도 보호하는 닻 돌을 둘 빈칸을 선택하세요.'
          : '9턴간 강풍·충격파·자리바꾸기 등에 절대 밀리지 않는 닻 돌을 둘 빈칸을 선택하세요.';
      } else if (pi.type === 'smoke_bomb') {
        promptTitleStr = `${pMeta.name} · ${meta.name}`;
        promptDescStr = pi.overclocked
          ? '7×7 구역(6턴 확대 · ? 돌 위장 + 착수 시 유령 분신)에 연막을 뿌릴 중심 칸을 선택하세요. (이어서 착수)'
          : '5×5 구역(3턴 · ? 돌 위장 + 착수 시 5×5 유령 분신)에 연막을 뿌릴 중심 칸을 선택하세요. (이어서 착수)';
      } else if (pi.type === 'open_fissure') {
        promptTitleStr = `${pMeta.name} · ${meta.name}`;
        promptDescStr = pi.overclocked
          ? '12턴 용암 타일 + 상대 돌 1개 용암화가 일어날 3×3 구역 중심 칸을 선택하세요. (이어서 착수)'
          : '빈칸을 9턴 용암 타일로 만들 3×3 구역 중심 칸을 선택하세요. (이어서 착수)';
      } else if (pi.type === 'time_lock') {
        const tlSel = Array.isArray(pi.selectedTimeLockCells) ? pi.selectedTimeLockCells : [];
        const maxCnt = pi.overclocked ? 3 : 2;
        promptTitleStr = `${pMeta.name} · ${meta.name} (${tlSel.length}/${maxCnt})`;
        promptDescStr = '지킬 내 돌을 고르세요. (최대 2개 / 강화 3개)';
        if (tlSel.length > 0) {
          optionButtons.push({
            label: `✓ 시간 고정 적용 (${tlSel.length}/${maxCnt})`,
            primary: true,
            onClick: () => commitPendingStep({ finish: true })
          });
          optionButtons.push({
            label: '↩ 직전 선택 취소',
            undo: true,
            onClick: () => commitPendingStep({ deselect: true })
          });
        }
      } else if (pi.type === 'guardian_decoy') {
        promptTitleStr = `${pMeta.name} · ${meta.name}`;
        promptDescStr = '보호 구역을 만들 빈칸을 고르세요.';
      } else if (pi.type === 'thorn_stone') {
        promptTitleStr = `${pMeta.name} · ${meta.name}`;
        promptDescStr = '가시 돌을 둘 빈칸을 고르세요.';
      } else if (pi.type === 'afterimage_revive') {
        promptTitleStr = `${pMeta.name} · ${meta.name}`;
        promptDescStr = '되살릴 반투명 자리를 고르세요.';
      } else if (pi.type === 'shield_breaker') {
        promptTitleStr = `${pMeta.name} · ${meta.name}`;
        promptDescStr = '부술 방어·보호 칸을 고르세요.';
      } else if (pi.type === 'chain_curse') {
        const chSel = Array.isArray(pi.selectedChainCells) ? pi.selectedChainCells : [];
        const maxCnt = pi.overclocked ? 3 : 2;
        promptTitleStr = `${pMeta.name} · ${meta.name} (${chSel.length}/${maxCnt})`;
        promptDescStr = '묶을 상대 돌을 고르세요. (2개 / 강화 3개)';
        if (chSel.length >= 2) {
          optionButtons.push({
            label: `✓ 사슬 저주 묶기 (${chSel.length}/${maxCnt})`,
            primary: true,
            onClick: () => commitPendingStep({ finish: true })
          });
        }
        if (chSel.length > 0) {
          optionButtons.push({
            label: '↩ 직전 선택 취소',
            undo: true,
            onClick: () => commitPendingStep({ deselect: true })
          });
        }
      } else if (pi.type === 'spreading_ember') {
        const emTurns = pi.overclocked ? 9 : EMBER_TURNS;
        promptTitleStr = `${pMeta.name} · ${meta.name}`;
        promptDescStr = `불씨를 설치할 빈칸을 고르세요. (${emTurns}턴 착수 불가 · 매 턴 인접 8방향 소각 · 차례 유지)`;
      } else if (pi.type === 'ice_slide') {
        if (pi.step === 1) {
          promptTitleStr = `${pMeta.name} · ${meta.name} (1/2단계)`;
          promptDescStr = '미끄러뜨릴 돌을 고른 뒤 방향을 선택하세요.';
        } else {
          promptTitleStr = `${pMeta.name} · ${meta.name} (2/2단계 · 방향 선택)`;
          promptDescStr = '미끄러뜨릴 돌을 고른 뒤 방향을 선택하세요.';
          const iceOpts = Array.isArray(pi.stepOptions) ? pi.stepOptions : [];
          optionButtons = iceOpts.map((opt, idx) => ({
            label: opt.label,
            primary: idx === 0,
            onMouseEnter: () => {
              state.hoverIceDir = opt.dir;
              requestRender();
            },
            onMouseLeave: () => {
              state.hoverIceDir = null;
              requestRender();
            },
            onClick: () => {
              state.hoverIceDir = null;
              commitPendingStep({ dir: opt.dir });
            }
          }));
          optionButtons.push({
            label: '↩ 돌 다시 고르기',
            undo: true,
            onClick: () => {
              state.hoverIceDir = null;
              commitPendingStep({ deselect: true });
            }
          });
        }
      } else if (pi.type === 'mimic_box') {
        const mbSel = Array.isArray(pi.selectedMimicCells) ? pi.selectedMimicCells : [];
        if (pi.mimicLatentMode) {
          promptTitleStr = `${pMeta.name} · ${meta.name} (잠복 예약 · 연동 가짜 돌)`;
          promptDescStr = '판 위 ? 상자가 0개입니다! 연동 가짜 돌 위치를 고르면 다음 정기 스폰 턴에 진짜 2개 + 미믹 2개가 출현합니다.';
        } else if (pi.overclocked) {
          promptTitleStr = pi.isMimicFakeStep
            ? `${pMeta.name} · ${meta.name} (연동 가짜 돌 선택)`
            : `${pMeta.name} · ${meta.name} (${mbSel.length + 1}/2 ? 상자 감염)`;
          promptDescStr = pi.isMimicFakeStep
            ? '함정 발동 시 실체화할 연동 가짜 돌 위치를 고르세요.'
            : '미믹으로 감염시킬 기존 ? 상자를 고르세요. (강화: 최대 2개 → 가짜 돌 1개)';
          if (mbSel.length > 0 && !pi.isMimicFakeStep) {
            optionButtons.push({
              label: '↩ 직전 선택 취소',
              undo: true,
              onClick: () => commitPendingStep({ deselect: true })
            });
          }
        } else {
          promptTitleStr = `${pMeta.name} · ${meta.name}`;
          promptDescStr = '미믹으로 비밀 감염시킬 판 위 ? 상자를 고르세요.';
        }
      } else if (pi.type === 'blood_oath') {
        const sacNeed = pi.overclocked ? 1 : 2;
        const protMax = pi.overclocked ? 2 : 1;
        const sacSel = Array.isArray(pi.selectedSacrificeCells) ? pi.selectedSacrificeCells : [];
        const protSel = Array.isArray(pi.selectedProtectCells) ? pi.selectedProtectCells : [];
        if (sacSel.length < sacNeed) {
          promptTitleStr = `${pMeta.name} · ${meta.name} (희생 ${sacSel.length}/${sacNeed})`;
          promptDescStr = `바칠 내 돌 ${sacNeed}개를 고른 뒤, 영구 보호할 내 돌 ${protMax}개를 고르세요.`;
        } else {
          promptTitleStr = `${pMeta.name} · ${meta.name} (영구 보호 ${protSel.length}/${protMax})`;
          promptDescStr = `영구 완전 면역을 부여할 내 돌을 고르세요. (최대 ${protMax}개)`;
          if (protSel.length >= 1) {
            optionButtons.push({
              label: `🩸 영구 면역 완료 (${protSel.length}개 보호)`,
              primary: true,
              onClick: () => commitPendingStep({ finish: true })
            });
          }
        }
        if (sacSel.length > 0 || protSel.length > 0) {
          optionButtons.push({
            label: '↩ 직전 선택 취소',
            undo: true,
            onClick: () => commitPendingStep({ deselect: true })
          });
        }
      } else if (pi.type === 'meteor_sacrifice') {
        promptTitleStr = `${pMeta.name} · ${meta.name}${pi.overclocked ? ' (⚡5×5 + 1수 추가)' : ' (3×3)'}`;
        promptDescStr = '자폭시킬 내 돌 1개를 고르세요.';
      } else if (pi.type === 'assassinate_pact') {
        const aSel = Array.isArray(pi.selectedAssassinateCells) ? pi.selectedAssassinateCells : [];
        promptTitleStr = `${pMeta.name} · ${meta.name} (${aSel.length}/2)`;
        promptDescStr = '부술 상대 돌 2개를 차례대로 고르세요.';
        if (aSel.length >= 1) {
          optionButtons.push({
            label: `🗡️ ${aSel.length}개만 파괴하고 완료`,
            primary: true,
            onClick: () => commitPendingStep({ finish: true })
          });
          optionButtons.push({
            label: '↩ 직전 선택 취소',
            undo: true,
            onClick: () => commitPendingStep({ deselect: true })
          });
        }
      } else if (pi.type === 'overdrive_leap') {
        promptTitleStr = pi.selectedFirstCell
          ? `${pMeta.name} · ${meta.name} (2/2단계)`
          : `${pMeta.name} · ${meta.name} (1/2단계)`;
        promptDescStr = pi.overclocked
          ? '⚡ 강화: 휴식 페널티 없이 연속으로 둘 빈칸 2곳을 고르세요. (즉시 5목 가능)'
          : '연속으로 둘 빈칸 2곳을 차례대로 고르세요. (다음 차례 1번 휴식 · 즉시 5목 가능)';
        if (pi.selectedFirstCell) {
          optionButtons.push({
            label: '↩ 1번째 칸 다시 고르기',
            undo: true,
            onClick: () => commitPendingStep({ deselect: true })
          });
        }
      } else if (pi.type === 'cataclysm_swap') {
        if (!pi.cataclysmShuffled) {
          promptTitleStr = `${pMeta.name} · ${meta.name}${pi.overclocked ? ' (1/3단계 · 4×4 뒤섞기)' : ''}`;
          promptDescStr = '돌 위치를 뒤섞을 4×4 구역의 중심 칸을 고르세요.';
        } else if (pi.step === 2) {
          promptTitleStr = `${pMeta.name} · ${meta.name} (2/3단계 · ⚡추가 이동 돌 선택)`;
          promptDescStr = '옆 빈칸으로 1칸 옮길 내 돌 1개를 고르거나 건너뛰고 바로 착수하세요.';
          optionButtons.push({
            label: '🌪️ 추가 이동 건너뛰기 (바로 착수)',
            primary: false,
            onClick: () => commitPendingStep({ finish: true })
          });
        } else {
          promptTitleStr = `${pMeta.name} · ${meta.name} (3/3단계 · 이동할 빈칸 선택)`;
          promptDescStr = '선택한 내 돌을 옮길 상하좌우 인접 빈칸 1곳을 고르세요.';
          optionButtons.push({
            label: '↩ 다른 내 돌 선택',
            undo: true,
            onClick: () => commitPendingStep({ deselect: true })
          });
          optionButtons.push({
            label: '🌪️ 추가 이동 건너뛰기 (바로 착수)',
            primary: false,
            onClick: () => commitPendingStep({ finish: true })
          });
        }
      } else if (pi.type === 'crown_gambit') {
        promptTitleStr = `${pMeta.name} · ${meta.name} (👑 신화)`;
        promptDescStr = '2바퀴 동안 지켜낼 왕관 돌을 둘 빈칸을 고르세요.';
      }

      const showCancelBtn = Boolean(isCaster && pi.fromHeld && dom.cancelItemBtn);

      if (useCenterChoiceModal && dom.itemChoiceOverlay) {
        dom.itemPromptBanner.classList.add('hidden');
        dom.itemPromptActions.classList.add('hidden');
        dom.itemPromptActions.innerHTML = '';
        if (dom.cancelItemBtn) dom.cancelItemBtn.classList.add('hidden');

        dom.itemChoiceOverlay.classList.remove('hidden');
        if (dom.itemChoiceCard) {
          dom.itemChoiceCard.classList.remove(
            'item-prompt-cat-defense',
            'item-prompt-cat-attack',
            'item-prompt-cat-move',
            'item-prompt-cat-chaos'
          );
          if (catMeta) {
            dom.itemChoiceCard.classList.add(`item-prompt-cat-${catMeta.id}`);
          }
        }
        if (dom.itemChoiceIcon) dom.itemChoiceIcon.textContent = meta ? meta.icon : '✨';
        if (dom.itemChoiceTitle) {
          dom.itemChoiceTitle.textContent = promptTitleStr;
          if (catMeta) {
            const catTag = document.createElement('span');
            catTag.className = `cat-badge cat-badge-${catMeta.id}`;
            catTag.textContent = catMeta.label;
            dom.itemChoiceTitle.appendChild(catTag);
          }
          if (tierMeta) {
            const tag = document.createElement('span');
            tag.className = `item-tier-tag item-tier-${tierMeta.id}`;
            tag.textContent = tierMeta.label;
            dom.itemChoiceTitle.appendChild(tag);
          }
        }
        if (dom.itemChoiceDesc) dom.itemChoiceDesc.textContent = promptDescStr;
        if (dom.cancelChoiceItemBtn) {
          dom.cancelChoiceItemBtn.classList.toggle('hidden', !showCancelBtn);
        }
        if (dom.itemChoiceOptions) {
          dom.itemChoiceOptions.innerHTML = '';
          for (let i = 0; i < optionButtons.length; i++) {
            const ob = optionButtons[i];
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = ob.undo
              ? 'item-choice-btn is-undo'
              : (ob.primary ? 'item-choice-btn is-primary' : 'item-choice-btn');
            const labelSpan = document.createElement('span');
            labelSpan.textContent = ob.label;
            btn.appendChild(labelSpan);

            if (pi.type === 'tricolor_cycle') {
              const row = document.createElement('div');
              row.className = 'tricolor-preview-row';
              const seq = ob.direction === 'ccw'
                ? [
                    { cls: 'is-black', txt: '흑' },
                    { cls: 'is-blue', txt: '청' },
                    { cls: 'is-white', txt: '백' }
                  ]
                : [
                    { cls: 'is-black', txt: '흑' },
                    { cls: 'is-white', txt: '백' },
                    { cls: 'is-blue', txt: '청' }
                  ];
              for (let s = 0; s < seq.length; s++) {
                const dot = document.createElement('span');
                dot.className = `tricolor-dot ${seq[s].cls}`;
                row.appendChild(dot);
                const lbl = document.createElement('span');
                lbl.textContent = seq[s].txt;
                row.appendChild(lbl);
                if (s < seq.length - 1) {
                  const arr = document.createElement('span');
                  arr.className = 'tricolor-arrow';
                  arr.textContent = '→';
                  row.appendChild(arr);
                }
              }
              btn.appendChild(row);
            }

            if (typeof ob.onMouseEnter === 'function') {
              btn.addEventListener('mouseenter', ob.onMouseEnter);
            }
            if (typeof ob.onMouseLeave === 'function') {
              btn.addEventListener('mouseleave', ob.onMouseLeave);
            }
            btn.addEventListener('click', (ev) => {
              ev.stopPropagation();
              ob.onClick();
            });
            dom.itemChoiceOptions.appendChild(btn);
          }
        }
      } else {
        if (dom.itemChoiceOverlay) {
          dom.itemChoiceOverlay.classList.add('hidden');
        }
        if (dom.itemChoiceOptions) {
          dom.itemChoiceOptions.innerHTML = '';
        }

        dom.itemPromptBanner.classList.remove(
          'hidden',
          'has-choices',
          'item-prompt-cat-defense',
          'item-prompt-cat-attack',
          'item-prompt-cat-move',
          'item-prompt-cat-chaos'
        );
        if (catMeta) {
          dom.itemPromptBanner.classList.add(`item-prompt-cat-${catMeta.id}`);
        }
        dom.itemPromptIcon.textContent = meta ? meta.icon : '✨';
        setPromptTitle(promptTitleStr);
        dom.itemPromptDesc.textContent = promptDescStr;
        dom.itemPromptBanner.title = `${promptTitleStr} — ${promptDescStr}`;

        if (dom.cancelItemBtn) {
          dom.cancelItemBtn.classList.toggle('hidden', !showCancelBtn);
        }

        const hasChoices = Boolean(isCaster && (showLaserButtons || optionButtons.length > 0));
        dom.itemPromptBanner.classList.toggle('has-choices', hasChoices);

        if (isCaster && showLaserButtons) {
          dom.itemPromptBanner.classList.add('has-actions');
          dom.itemPromptActions.classList.remove('hidden');
          dom.itemPromptActions.innerHTML = '';
          for (let i = 0; i < LASER_AXES.length; i++) {
            const ax = LASER_AXES[i];
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'laser-dir-btn';
            btn.textContent = ax.label;
            btn.addEventListener('mouseenter', () => {
              state.hoverLaserAxis = ax.id;
              requestRender();
            });
            btn.addEventListener('mouseleave', () => {
              state.hoverLaserAxis = null;
              requestRender();
            });
            btn.addEventListener('click', (ev) => {
              ev.stopPropagation();
              state.hoverLaserAxis = null;
              commitPendingItem({ anchor: pi.selectedAnchor, axis: ax.id });
            });
            dom.itemPromptActions.appendChild(btn);
          }
        } else if (isCaster && optionButtons.length > 0) {
          dom.itemPromptBanner.classList.add('has-actions');
          dom.itemPromptActions.classList.remove('hidden');
          dom.itemPromptActions.innerHTML = '';
          for (let i = 0; i < optionButtons.length; i++) {
            const ob = optionButtons[i];
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = ob.undo
              ? 'item-option-btn is-undo'
              : (ob.primary ? 'item-option-btn is-primary' : 'item-option-btn');
            btn.textContent = ob.label;
            if (typeof ob.onMouseEnter === 'function') {
              btn.addEventListener('mouseenter', ob.onMouseEnter);
            }
            if (typeof ob.onMouseLeave === 'function') {
              btn.addEventListener('mouseleave', ob.onMouseLeave);
            }
            btn.addEventListener('click', (ev) => {
              ev.stopPropagation();
              ob.onClick();
            });
            dom.itemPromptActions.appendChild(btn);
          }
        } else {
          dom.itemPromptBanner.classList.toggle('has-actions', showCancelBtn);
          dom.itemPromptActions.classList.add('hidden');
          dom.itemPromptActions.innerHTML = '';
        }
      }
    } else {
      if (dom.itemChoiceOverlay) {
        dom.itemChoiceOverlay.classList.add('hidden');
      }
      if (dom.itemChoiceOptions) {
        dom.itemChoiceOptions.innerHTML = '';
      }
      dom.itemPromptBanner.classList.add('hidden');
      dom.itemPromptBanner.classList.remove(
        'has-actions',
        'has-choices',
        'item-prompt-cat-defense',
        'item-prompt-cat-attack',
        'item-prompt-cat-move',
        'item-prompt-cat-chaos'
      );
      dom.itemPromptActions.classList.add('hidden');
      dom.itemPromptActions.innerHTML = '';
      if (dom.cancelItemBtn) dom.cancelItemBtn.classList.add('hidden');
    }

    // Watch controls
    if (isWatchMode()) {
      dom.pauseWatchBtn.textContent = state.isWatchPaused ? '재개' : '일시정지';
      dom.pauseWatchBtn.disabled = game.gameOver;
      dom.stepWatchBtn.disabled = game.gameOver;
    }

    // Undo button
    dom.undoBtn.disabled = getUndoSteps() === 0;

    // Scoreboard layout (2P vs 3P)
    dom.scoreCardBlue.classList.toggle('hidden', pCount === 2);
    dom.scoreboardGrid.classList.toggle('grid-2p', pCount === 2);

    dom.roleBlack.textContent = getPlayerRoleLabel(BLACK);
    dom.roleWhite.textContent = getPlayerRoleLabel(WHITE);
    dom.roleBlue.textContent = getPlayerRoleLabel(BLUE);

    dom.scoreBlack.textContent = String(state.scores[BLACK]);
    dom.scoreWhite.textContent = String(state.scores[WHITE]);
    dom.scoreBlue.textContent = String(state.scores[BLUE]);
    dom.scoreBlack.classList.toggle('is-negative', state.scores[BLACK] < 0);
    dom.scoreWhite.classList.toggle('is-negative', state.scores[WHITE] < 0);
    dom.scoreBlue.classList.toggle('is-negative', state.scores[BLUE] < 0);

    const activePlayable = !online || (state.online.room && state.online.room.phase === 'playing');
    const activeTurnP = getActiveTurnPlayer();
    dom.scoreCardBlack.classList.toggle('is-active', activePlayable && !game.gameOver && activeTurnP === BLACK);
    dom.scoreCardWhite.classList.toggle('is-active', activePlayable && !game.gameOver && activeTurnP === WHITE);
    dom.scoreCardBlue.classList.toggle('is-active', activePlayable && !game.gameOver && activeTurnP === BLUE);

    // Scoreboard Compact Status Flags (Last Stand Immunity / Overdrive Skip / Crown 4-in-a-Row)
    if (game && game.boardSize) {
      syncBoardMetaCache(game.boardSize);
    }
    const scoreCardEls = {
      [BLACK]: dom.scoreCardBlack,
      [WHITE]: dom.scoreCardWhite,
      [BLUE]: dom.scoreCardBlue
    };
    const statusFlagEls = {
      [BLACK]: dom.statusFlagsBlack,
      [WHITE]: dom.statusFlagsWhite,
      [BLUE]: dom.statusFlagsBlue
    };
    const fourThreatPlayers =
      state.cachedFourWinThreats && state.cachedFourWinThreats.playersWithThreat
        ? state.cachedFourWinThreats.playersWithThreat
        : null;
    [BLACK, WHITE, BLUE].forEach((c) => {
      const box = statusFlagEls[c];
      const cardEl = scoreCardEls[c];
      const isRenjuRestricted = Boolean(game.isRenjuBlackTurn && game.isRenjuBlackTurn(c));
      const hasFourWin = Boolean(game.isBalanceActive() && game.fourInARowWin && game.fourInARowWin[c] && !isRenjuRestricted);
      const hasFourThreat = Boolean(hasFourWin && !game.gameOver && fourThreatPlayers && fourThreatPlayers.has(c));
      if (cardEl) {
        cardEl.classList.toggle('is-four-win', hasFourWin);
        cardEl.classList.toggle('is-four-threat', hasFourThreat);
      }
      if (!box) return;
      const pills = [];
      if (game.isBalanceActive() && !game.gameOver) {
        const lsTurns = game.lastStandImmunityTurns ? (game.lastStandImmunityTurns[c] || 0) : 0;
        if (lsTurns > 0) {
          pills.push({ cls: 'flag-last-stand', text: `🏰 면역 (${lsTurns}턴)` });
        }
        if (game.skipNextTurnPlayers && game.skipNextTurnPlayers[c]) {
          pills.push({ cls: 'flag-skip-turn', text: '⏸️ 다음 턴 휴식' });
        }
        if (hasFourThreat) {
          pills.push({ cls: 'flag-crown-four-alert', text: '⚠️ 4목 1수 남음!' });
        } else if (hasFourWin) {
          pills.push({ cls: 'flag-crown-four', text: '👑 4목 승리 활성' });
        }
      } else if (hasFourWin) {
        pills.push({ cls: 'flag-crown-four', text: '👑 4목 승리 활성' });
      }
      const fSig = pills.map((p) => `${p.cls}:${p.text}`).join('|');
      if (box.dataset.sig !== fSig) {
        box.dataset.sig = fSig;
        box.innerHTML = '';
        for (let i = 0; i < pills.length; i++) {
          const sp = document.createElement('span');
          sp.className = `score-status-pill ${pills[i].cls}`;
          sp.textContent = pills[i].text;
          box.appendChild(sp);
        }
      }
      box.classList.toggle('hidden', pills.length === 0);
    });

    // Scoreboard Passive Trait Badges
    const isCardDrawNow = Boolean(
      (online && state.online.room && state.online.room.phase === 'card_draw') ||
      (!online && state.cardDraw && state.cardDraw.active)
    );
    const showTraitsInScoreboard = Boolean(
      game.isBalanceActive() &&
      game.traitsEnabled &&
      !isCardDrawNow &&
      (!online || (state.online.room && state.online.room.phase !== 'waiting'))
    );
    const traitBadgeEls = {
      [BLACK]: dom.traitBadgeBlack,
      [WHITE]: dom.traitBadgeWhite,
      [BLUE]: dom.traitBadgeBlue
    };
    [BLACK, WHITE, BLUE].forEach((c) => {
      const el = traitBadgeEls[c];
      if (!el) return;
      const tid = showTraitsInScoreboard && game.playerTraits ? game.playerTraits[c] : null;
      const tMeta = tid && PASSIVE_TRAIT_META ? PASSIVE_TRAIT_META[tid] : null;
      if (tMeta) {
        el.textContent = `${tMeta.icon} ${tMeta.name}`;
        el.classList.remove('hidden');
        el.dataset.traitId = tid;
      } else {
        el.textContent = '';
        el.classList.add('hidden');
        el.dataset.traitId = '';
      }
    });
    if (state.openTraitTooltipPlayer && typeof refreshTraitTooltipContent === 'function') {
      refreshTraitTooltipContent(state.openTraitTooltipPlayer);
    }

    // Status Card
    updatePhaseBadge();
    const myTurnNow = isMyDedicatedTurn();
    dom.moveCountBadge.textContent = `${game.moveCount}수`;
    if (online && (!state.online.room || state.online.room.phase === 'waiting')) {
      setStoneBadgeClass(dom.turnStoneBadge, 'black');
      dom.turnStatusText.textContent = '온라인 대기실';
      dom.turnSubText.textContent = state.noticeText
        || (!state.online.joined
          ? '닉네임을 입력해 방에 입장하세요.'
          : '호스트가 게임을 시작하기를 기다리고 있습니다.');
    } else if (
      (online && state.online.room && state.online.room.phase === 'card_draw') ||
      (!online && state.cardDraw && state.cardDraw.active)
    ) {
      setStoneBadgeClass(dom.turnStoneBadge, 'black');
      dom.turnStatusText.textContent = '선공 카드 뽑기';
      dom.turnSubText.textContent = '뽑은 돌 색에 따라 흑 → 백 → 청 순서로 시작합니다.';
    } else if (game.gameOver) {
      if (game.winType === 'draw' || !game.winner) {
        setStoneBadgeClass(dom.turnStoneBadge, 'draw');
        dom.turnStatusText.textContent = '무승부';
        dom.turnSubText.textContent = game.decisionDetail
          ? '남은 칸 소진 · 전 항목 동률 무승부'
          : '둘 수 있는 빈칸이 없어 비겼습니다.';
      } else {
        const wMeta = PLAYER_META[game.winner];
        setStoneBadgeClass(dom.turnStoneBadge, wMeta.colorName);
        const roleSuffix = online
          ? ` (${getPlayerRoleLabel(game.winner)})`
          : (isAIMode()
              ? (game.winner === state.humanOrder ? ' (나)' : ' (AI)')
              : (isWatchMode() ? ` (AI ${game.winner})` : ''));

        if (game.winType === 'four') {
          dom.turnStatusText.textContent = `${wMeta.name}${roleSuffix} 4목 각성 승리!`;
          dom.turnSubText.textContent = `${game.moveCount}수 만에 👑 왕관 4목 각성으로 승리했습니다.`;
        } else if (game.winType === 'double_four') {
          dom.turnStatusText.textContent = `${wMeta.name}${roleSuffix} 쌍4 승리!`;
          dom.turnSubText.textContent = `${game.moveCount}수 만에 두 줄 동시 4목을 만들었습니다.`;
        } else if (game.winType === 'decision' && game.decisionDetail) {
          dom.turnStatusText.textContent = `${wMeta.name}${roleSuffix} 판정승!`;
          const d = game.decisionDetail;
          if (d.reason === 'stones') {
            dom.turnSubText.textContent = `남은 돌 우세 (흑 ${d.counts[BLACK]} · 백 ${d.counts[WHITE]} · 청 ${d.counts[BLUE]})`;
          } else {
            dom.turnSubText.textContent = `최장 연속 우세 (흑 ${d.streaks[BLACK]} · 백 ${d.streaks[WHITE]} · 청 ${d.streaks[BLUE]})`;
          }
        } else {
          dom.turnStatusText.textContent = `${wMeta.name}${roleSuffix} 승리!`;
          dom.turnSubText.textContent = `${game.moveCount}수 만에 5목을 완성했습니다.`;
        }
      }
    } else {
      const dispPlayer = getActiveTurnPlayer();
      const cMeta = PLAYER_META[dispPlayer];
      setStoneBadgeClass(dom.turnStoneBadge, cMeta.colorName);
      const roleLabel = getPlayerRoleLabel(dispPlayer);
      dom.turnStatusText.textContent = myTurnNow
        ? `⚡ 내 차례! · ${cMeta.name}`
        : `${cMeta.name} (${roleLabel}) 차례`;

      if (state.noticeText) {
        dom.turnSubText.textContent = state.noticeText;
      } else if (game.pendingBonusPlacements) {
        const bp = game.pendingBonusPlacements;
        const isActor = viewerColor === bp.player && !isAIPlayer(bp.player);
        dom.turnSubText.textContent = isActor
          ? (bp.stoneType === 'joker'
              ? `👑 왕관 생존 보상! 공용 별돌(★) ${bp.remaining}개를 보드에서 지정 착수하세요.`
              : `💔 왕관 파괴 보상! 보너스 돌 ${bp.remaining}개를 보드에서 지정 착수하세요.`)
          : `${getPlayerNickname(bp.player)}님이 왕관 보상 돌을 지정 착수하고 있습니다...`;
      } else if (game.pendingItem) {
        const pi = game.pendingItem;
        const meta = ITEM_META[pi.type];
        const isCaster = viewerColor === pi.player && !isAIPlayer(pi.player);
        dom.turnSubText.textContent = isCaster
          ? `'${meta.name}' 대상을 보드에서 선택하세요.`
          : `${getPlayerNickname(pi.player)}님이 아이템 대상을 고르고 있습니다...`;
      } else if (isWatchMode() && state.isWatchPaused) {
        dom.turnSubText.textContent = '관전이 일시정지되었습니다.';
      } else if (isAIPlayer(game.currentPlayer)) {
        dom.turnSubText.textContent = 'AI가 다음 수를 계산하고 있습니다...';
      } else if (
        game.getForcedTargetForPlayer
          ? game.getForcedTargetForPlayer(game.currentPlayer)
          : (game.forcedTarget && game.forcedTarget.targetPlayer === game.currentPlayer)
      ) {
        const isForcedSelf = viewerColor === game.currentPlayer && !isAIPlayer(game.currentPlayer);
        dom.turnSubText.textContent = isForcedSelf
          ? "자리가 지정되었습니다! 지정 칸에 착수하거나 보유 아이템을 사용할 수 있습니다."
          : `${getPlayerNickname(game.currentPlayer)}님이 지정된 자리에 두는 중입니다...`;
      } else if (online && !isHumanTurn()) {
        dom.turnSubText.textContent = `${getPlayerNickname(game.currentPlayer)}님이 수를 두는 중입니다...`;
      } else if (game.isRenjuBlackTurn(game.currentPlayer)) {
        dom.turnSubText.textContent = '흑돌 금수(✕)를 피해 두세요.';
      } else {
        dom.turnSubText.textContent = '원하는 교차점을 클릭하거나 보관 아이템을 쓰세요.';
      }
    }

    // Dedicated My-Turn Highlights & Tab Title
    if (dom.boardFrame) {
      dom.boardFrame.classList.toggle('is-my-turn', myTurnNow);
    }
    if (dom.statusCard) {
      dom.statusCard.classList.toggle('is-my-turn', myTurnNow);
    }
    if (dom.myTurnStatusTag) {
      dom.myTurnStatusTag.classList.toggle('hidden', !myTurnNow);
    }
    if (dom.myTurnTab) {
      dom.myTurnTab.classList.toggle('hidden', !myTurnNow);
      if (myTurnNow) {
        const activePlayer = getActiveTurnPlayer();
        const activeMeta = PLAYER_META[activePlayer] || PLAYER_META[BLACK];
        if (dom.myTurnTabDot) {
          dom.myTurnTabDot.className = `my-turn-tab-dot stone-dot stone-${activeMeta.colorName}`;
        }
        if (dom.myTurnTabText) {
          if (game.pendingBonusPlacements) {
            dom.myTurnTabText.textContent = game.pendingBonusPlacements.stoneType === 'joker'
              ? `👑 왕관 별돌 지정! (${game.pendingBonusPlacements.remaining}개)`
              : `💎 왕관 보상 지정! (${game.pendingBonusPlacements.remaining}개)`;
          } else if (game.pendingItem) {
            dom.myTurnTabText.textContent = '🎯 내 차례 · 아이템 대상 선택!';
          } else if (
            game.getForcedTargetForPlayer
              ? game.getForcedTargetForPlayer(activePlayer)
              : (game.forcedTarget && game.forcedTarget.targetPlayer === activePlayer)
          ) {
            dom.myTurnTabText.textContent = '🚨 내 차례 · 지정 칸에 착수!';
          } else {
            dom.myTurnTabText.textContent = `⚡ 내 차례! (${activeMeta.name})`;
          }
        }
      }
    }
    document.title = myTurnNow ? '⚡ [내 차례] 3인 아이템 오목 아레나' : DEFAULT_PAGE_TITLE;

    // Canvas cursor
    dom.canvas.classList.toggle('is-disabled', !isHumanTurn());

    // Result Banner
    if (game.gameOver && !state.bannerDismissed) {
      dom.resultBanner.classList.remove('hidden');
      if (game.winType === 'draw' || !game.winner) {
        setStoneBadgeClass(dom.resultStoneBadge, 'draw');
        dom.resultTitle.textContent = '무승부!';
        dom.resultSubtitle.textContent = game.decisionDetail
          ? `${game.moveCount}수 · 빈칸 소진 동률`
          : `${game.moveCount}수 대국 종료`;
      } else {
        const wMeta = PLAYER_META[game.winner];
        setStoneBadgeClass(dom.resultStoneBadge, wMeta.colorName);
        const roleText = getPlayerRoleLabel(game.winner);

        if (game.winType === 'four') {
          dom.resultTitle.textContent = `${wMeta.name} (${roleText}) 4목 각성 승리!`;
          dom.resultSubtitle.textContent = `${game.moveCount}수 · 👑 왕관 4목 각성`;
        } else if (game.winType === 'double_four') {
          dom.resultTitle.textContent = `${wMeta.name} (${roleText}) 쌍4 승리!`;
          dom.resultSubtitle.textContent = `${game.moveCount}수 · 두 줄 동시 4목`;
        } else if (game.winType === 'decision') {
          dom.resultTitle.textContent = `${wMeta.name} (${roleText}) 판정승!`;
          const reasonLabel = game.decisionDetail && game.decisionDetail.reason === 'stones'
            ? '남은 돌 우세'
            : '최장 연속 우세';
          dom.resultSubtitle.textContent = `${game.moveCount}수 · ${reasonLabel}`;
        } else {
          dom.resultTitle.textContent = `${wMeta.name} (${roleText}) 승리!`;
          dom.resultSubtitle.textContent = `${game.moveCount}수 · 5목 완성`;
        }
      }
    } else {
      dom.resultBanner.classList.add('hidden');
    }

    renderGameLogs();
    evaluatePersonalAlerts();
    syncBoardActionSlot();
    syncBgmWithGameState();
    syncTurnTimer();
    updateSoundQuickButtons();
    updateMobileActionInfoBar();
  }

  function updateMobileActionInfoBar() {
    const bar = dom.mobileActionInfoBar;
    if (dom.canvas) {
      dom.canvas.classList.toggle('is-slingshot-aiming', isAlkkagiAimingState());
    }
    if (dom.myHeldItemBox) {
      dom.myHeldItemBox.classList.toggle('is-mobile-selected', state.mobileSelectedSlot === 'normal');
    }
    if (dom.overclockSlotBox) {
      dom.overclockSlotBox.classList.toggle('is-mobile-selected', state.mobileSelectedSlot === 'overclock');
    }
    if (!bar) return;

    const viewerColor = getViewerColor() || game.currentPlayer;
    const isMyActiveTurn = Boolean(
      isHumanTurn() &&
      !game.gameOver &&
      !game.pendingItem &&
      !game.pendingBonusPlacements &&
      viewerColor === game.currentPlayer &&
      !isAIPlayer(game.currentPlayer)
    );
    const hasTouchPreview = Boolean(state.touchPreviewCell && isHumanTurn() && !game.gameOver);
    const slingshotAiming = isAlkkagiAimingState();
    const hasMobileInspection = Boolean(state.mobileSelectedSlot || state.mobileInspectedTrait);
    const showIdleBar = Boolean(isMobileViewport() && !game.gameOver);

    if (!slingshotAiming && !hasTouchPreview && !hasMobileInspection && !showIdleBar) {
      bar.className = 'mobile-action-info-bar hidden';
      bar.innerHTML = '';
      return;
    }

    bar.className = 'mobile-action-info-bar';
    bar.innerHTML = '';

    const makeBtn = (text, cls, onClick, disabled = false) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = cls;
      btn.textContent = text;
      btn.disabled = Boolean(disabled);
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        onClick();
      });
      return btn;
    };

    // 1. Slingshot aiming (alkkagi_flick)
    if (slingshotAiming) {
      bar.classList.add('is-slingshot');
      const ss = state.alkkagiSlingshot;
      const head = document.createElement('div');
      head.className = 'mobile-info-head';
      const title = document.createElement('strong');
      title.className = 'mobile-info-title';
      if (ss && ss.active) {
        const deg = Math.round(((ss.angleRad || 0) * 180) / Math.PI);
        const pct = Math.round((ss.powerRatio || 0) * 100);
        title.textContent = `🎯 알까기 조준 중 · 각도 ${deg}° · 힘 ${pct}%`;
      } else {
        title.textContent = '🎯 알까기 발사 조준';
      }
      head.appendChild(title);

      const desc = document.createElement('p');
      desc.className = 'mobile-info-desc';
      desc.textContent = (ss && ss.active)
        ? '원하는 방향 반대쪽으로 당긴 뒤 손을 떼면 발사됩니다.'
        : '발사할 돌을 터치해 반대 방향으로 드래그하세요 (각도·힘 게이지 표시).';

      const actions = document.createElement('div');
      actions.className = 'mobile-info-actions';
      actions.appendChild(makeBtn('✕ 사용 취소', 'btn btn-cancel-item btn-sm', () => cancelPendingItemAction()));

      bar.appendChild(head);
      bar.appendChild(desc);
      bar.appendChild(actions);
      return;
    }

    // 2. Two-stage touch preview cell
    if (hasTouchPreview) {
      bar.classList.add('is-preview');
      const cell = state.touchPreviewCell;
      const coord = formatCellCoord(cell.r, cell.c);
      const piMeta = game.pendingItem && ITEM_META[game.pendingItem.type] ? ITEM_META[game.pendingItem.type] : null;
      const head = document.createElement('div');
      head.className = 'mobile-info-head';
      const title = document.createElement('strong');
      title.className = 'mobile-info-title';
      title.textContent = piMeta
        ? `📍 ${coord} 선택됨 · ${piMeta.icon} ${piMeta.name}`
        : `📍 ${coord} 착수 미리보기`;
      head.appendChild(title);

      const desc = document.createElement('p');
      desc.className = 'mobile-info-desc';
      desc.textContent = '같은 칸을 한 번 더 터치하면 확정됩니다. 다른 칸을 터치하면 위치만 이동합니다.';

      const actions = document.createElement('div');
      actions.className = 'mobile-info-actions';
      actions.appendChild(
        makeBtn(piMeta ? '✓ 대상 확정' : '✓ 한 번 더 터치/확정', 'btn btn-primary btn-sm', () => {
          const picked = state.touchPreviewCell ? { r: state.touchPreviewCell.r, c: state.touchPreviewCell.c } : null;
          clearTouchPreview(true);
          if (picked) handleBoardClick(picked, null);
        })
      );
      actions.appendChild(
        makeBtn('✕ 해제', 'btn btn-secondary btn-sm', () => clearTouchPreview())
      );

      bar.appendChild(head);
      bar.appendChild(desc);
      bar.appendChild(actions);
      return;
    }

    // 3. Mobile tapped item slot details
    if (state.mobileSelectedSlot) {
      const slot = state.mobileSelectedSlot === 'overclock' ? 'overclock' : 'normal';
      const heldMap = game.heldItems || {};
      const ocMap = game.overclockItems || {};
      const itemObj = slot === 'overclock' ? ocMap[viewerColor] : heldMap[viewerColor];
      const meta = itemObj && itemObj.type ? ITEM_META[itemObj.type] : null;
      const ocStatus = typeof game.getOverclockStatus === 'function'
        ? game.getOverclockStatus(viewerColor)
        : { empty: true, isCharged: false, mutated: false, turnsToCharge: OVERCLOCK_CHARGE_TURNS };
      const isCancelable = Boolean(
        game.pendingItem &&
        game.pendingItem.fromHeld &&
        (game.pendingItem.sourceSlot || 'normal') === slot &&
        viewerColor === game.pendingItem.player &&
        isHumanTurn()
      );

      bar.classList.add('is-item');
      const head = document.createElement('div');
      head.className = 'mobile-info-head';
      const title = document.createElement('strong');
      title.className = 'mobile-info-title';

      if (!meta) {
        title.textContent = slot === 'overclock' ? '⚡ [오버클럭 슬롯] 비어 있음' : '🎒 [일반 슬롯] 비어 있음';
        head.appendChild(title);
        const desc = document.createElement('p');
        desc.className = 'mobile-info-desc';
        desc.textContent = slot === 'overclock'
          ? '일반 슬롯 아이템을 ⚡ 숙성으로 투입하면 5턴 뒤 오버클럭 강화됩니다.'
          : '판 위 ? 상자에 착수하면 아이템이 일반 슬롯에 보관됩니다.';
        const actions = document.createElement('div');
        actions.className = 'mobile-info-actions';
        actions.appendChild(makeBtn('닫기', 'btn btn-secondary btn-sm', () => {
          state.mobileSelectedSlot = null;
          updateMobileActionInfoBar();
        }));
        bar.appendChild(head);
        bar.appendChild(desc);
        bar.appendChild(actions);
        return;
      }

      const isInstantOc = Boolean(slot === 'normal' && itemObj.instantOverclock && meta.tier !== 'mythic');
      const isOcReady = Boolean((slot === 'overclock' && ocStatus.isCharged && !ocStatus.mutated) || isInstantOc);
      const isFreeTurn = Boolean(isOcReady ? (meta.freeAction || meta.overclockFreeAction) : meta.freeAction);
      title.textContent = `${meta.icon} ${meta.name}`;
      const costBadge = document.createElement('span');
      costBadge.className = `mobile-info-cost-badge${isFreeTurn ? ' is-free' : ''}`;
      costBadge.textContent = isFreeTurn ? '0턴 · 차례 유지' : '1턴 소모';
      head.appendChild(title);
      head.appendChild(costBadge);

      const desc = document.createElement('p');
      desc.className = 'mobile-info-desc';
      desc.textContent = `기본 효과: ${meta.desc}`;

      bar.appendChild(head);
      bar.appendChild(desc);

      if (meta.tier !== 'mythic' && meta.overclockDesc) {
        const ocLine = document.createElement('p');
        ocLine.className = 'mobile-info-oc';
        const ocPrefix = slot === 'overclock'
          ? (ocStatus.mutated
              ? '과부하 변이(강화 해제) · '
              : (ocStatus.isCharged ? '⚡ 강화 준비 완료: ' : `⚡ 숙성 중(${ocStatus.turnsToCharge}턴 후 강화): `))
          : (isInstantOc ? '⚡ 즉시 강화 적용: ' : '⚡ 오버클럭 시: ');
        ocLine.textContent = `${ocPrefix}${meta.overclockDesc}`;
        bar.appendChild(ocLine);
      }

      const actions = document.createElement('div');
      actions.className = 'mobile-info-actions';
      if (isCancelable) {
        actions.appendChild(makeBtn('✕ 사용 취소', 'btn btn-cancel-item btn-sm', () => cancelPendingItemAction()));
      } else {
        const useLabel = isInstantOc
          ? '⚡ 강화 사용'
          : (slot === 'overclock' && ocStatus.isCharged ? '⚡ 강화 사용' : '▶ 사용');
        actions.appendChild(makeBtn(useLabel, slot === 'overclock' && ocStatus.isCharged ? 'btn btn-overclock-use btn-sm' : 'btn btn-primary btn-sm', () => {
          state.mobileSelectedSlot = null;
          activateHeldItemAction(slot);
        }, !isMyActiveTurn));

        if (slot === 'normal' && meta.tier !== 'mythic' && !isInstantOc && ocStatus.empty) {
          actions.appendChild(makeBtn('⚡ 숙성 투입', 'btn btn-overclock-transfer btn-sm', () => {
            state.mobileSelectedSlot = null;
            transferHeldToOverclockAction();
          }, !isMyActiveTurn));
        }
      }
      actions.appendChild(makeBtn('닫기', 'btn btn-secondary btn-sm', () => {
        state.mobileSelectedSlot = null;
        updateMobileActionInfoBar();
      }));
      bar.appendChild(actions);
      return;
    }

    // 4. Mobile tapped passive trait details
    if (state.mobileInspectedTrait) {
      const p = state.mobileInspectedTrait;
      const tid = game.playerTraits ? game.playerTraits[p] : null;
      const tMeta = tid && PASSIVE_TRAIT_META ? PASSIVE_TRAIT_META[tid] : null;
      if (tMeta && game.traitsEnabled && game.isBalanceActive()) {
        const pMeta = PLAYER_META[p];
        bar.classList.add('is-trait');
        const head = document.createElement('div');
        head.className = 'mobile-info-head';
        const title = document.createElement('strong');
        title.className = 'mobile-info-title';
        title.textContent = `${tMeta.icon} ${tMeta.name}`;
        const ownerTag = document.createElement('span');
        ownerTag.className = 'mobile-info-cost-badge';
        ownerTag.textContent = `${pMeta ? pMeta.short : ''} · ${getTraitProgressText(p, tid)}`;
        head.appendChild(title);
        head.appendChild(ownerTag);

        const desc = document.createElement('p');
        desc.className = 'mobile-info-desc';
        desc.textContent = tMeta.desc;

        const actions = document.createElement('div');
        actions.className = 'mobile-info-actions';
        actions.appendChild(makeBtn('닫기', 'btn btn-secondary btn-sm', () => {
          state.mobileInspectedTrait = null;
          updateMobileActionInfoBar();
        }));
        bar.appendChild(head);
        bar.appendChild(desc);
        bar.appendChild(actions);
        return;
      }
      state.mobileInspectedTrait = null;
    }

    // 5. Idle compact passive summary & touch hint
    const myTid = (game.traitsEnabled && game.isBalanceActive() && game.playerTraits)
      ? game.playerTraits[viewerColor]
      : null;
    const myTraitMeta = myTid && PASSIVE_TRAIT_META ? PASSIVE_TRAIT_META[myTid] : null;
    if (!myTraitMeta && !isHumanTurn()) {
      bar.className = 'mobile-action-info-bar hidden';
      return;
    }

    const row = document.createElement('div');
    row.className = 'mobile-passive-summary-row';
    if (myTraitMeta) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'mobile-quick-trait-chip';
      chip.textContent = `🃏 내 패시브: ${myTraitMeta.icon} ${myTraitMeta.name}`;
      chip.addEventListener('click', (ev) => {
        ev.stopPropagation();
        state.mobileInspectedTrait = viewerColor;
        state.mobileSelectedSlot = null;
        updateMobileActionInfoBar();
      });
      row.appendChild(chip);
    }
    const hint = document.createElement('span');
    hint.className = 'mobile-info-desc';
    hint.textContent = isHumanTurn()
      ? '터치: 1번 탭 미리보기 → 2번 탭 확정 · 슬롯 탭 시 효과 확인'
      : '상대/AI 차례 진행 중';
    row.appendChild(hint);
    bar.appendChild(row);
  }

  // =========================================================================
  // Game Flow: Moves, AI Scheduling, Undo, Reset
  // =========================================================================
  function getStoneParticleColors(stone) {
    if (stone === BLACK) return ['#262932', '#4A5568', '#F5B041'];
    if (stone === WHITE) return ['#FFFFFF', '#CBD2D9', '#94A3B8'];
    if (stone === BLUE) return ['#4C8EDA', '#90CDF4', '#EDF5FF'];
    if (stone === JOKER) return ['#FB7185', '#FBBF24', '#34D399', '#38BDF8', '#A855F7', '#FFFFFF'];
    return ['#D64545', '#C96A1B', '#FDE68A'];
  }

  function pushDestroyedStones(list, cause, now) {
    if (!Array.isArray(list) || list.length === 0) return;
    for (let i = 0; i < list.length; i++) {
      const ds = list[i];
      if (!ds || !Number.isInteger(ds.r) || !Number.isInteger(ds.c) || !ds.stone) continue;
      state.destroyedStoneAnims.push({
        r: ds.r,
        c: ds.c,
        stone: ds.stone,
        cause,
        startTime: now,
        shatterDuration: 760,
        duration: 1950
      });
    }
    if (state.destroyedStoneAnims.length > 64) {
      state.destroyedStoneAnims = state.destroyedStoneAnims.slice(-64);
    }
  }

  function pushColorMorphs(list, now, fallbackTo = null) {
    if (!Array.isArray(list) || list.length === 0) return;
    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      if (!item || !Number.isInteger(item.r) || !Number.isInteger(item.c)) continue;
      const fromColor = item.from !== undefined ? item.from : item.prevStone;
      const toColor = item.to !== undefined ? item.to : fallbackTo;
      if (!fromColor || !toColor || fromColor === toColor) continue;
      state.colorMorphAnims.push({
        r: item.r,
        c: item.c,
        from: fromColor,
        to: toColor,
        startTime: now,
        morphDuration: 960,
        duration: 2450
      });
    }
    if (state.colorMorphAnims.length > 120) {
      state.colorMorphAnims = state.colorMorphAnims.slice(-120);
    }
  }

  function queueTurnResolutionVFX(src, now = performance.now()) {
    if (!src) return;
    if (Array.isArray(src.mutantShifts) && src.mutantShifts.length > 0) {
      pushColorMorphs(src.mutantShifts, now);
    }
    if (Array.isArray(src.bombExplosions) && src.bombExplosions.length > 0) {
      for (let i = 0; i < src.bombExplosions.length; i++) {
        const ex = src.bombExplosions[i];
        if (!ex || !ex.center) continue;
        state.explosionAnims.push({
          kind: 'bomb',
          center: ex.center,
          cells: Array.isArray(ex.cells) && ex.cells.length > 0 ? ex.cells : [ex.center],
          areaSize: ex.areaSize || 3,
          overclocked: Boolean(ex.overclocked),
          startTime: now,
          duration: 980
        });
        pushDestroyedStones(ex.destroyed, 'bomb', now);
      }
      if (state.explosionAnims.length > 16) {
        state.explosionAnims = state.explosionAnims.slice(-16);
      }
    }
    if (src.mineExplosion) {
      const mx = src.mineExplosion;
      const mineCells = Array.isArray(mx.destroyed) && mx.destroyed.length > 0
        ? mx.destroyed.map((d) => ({ r: d.r, c: d.c }))
        : [{ r: mx.r, c: mx.c }];
      state.explosionAnims.push({
        kind: 'mine',
        center: { r: mx.r, c: mx.c },
        cells: mineCells,
        areaSize: 2,
        overclocked: false,
        startTime: now,
        duration: 920
      });
      pushDestroyedStones(mx.destroyed, 'mine', now);
      if (state.explosionAnims.length > 16) {
        state.explosionAnims = state.explosionAnims.slice(-16);
      }
    }
  }

  function playPromptOpenSound(res) {
    const pi = res && res.pendingItem ? res.pendingItem : null;
    if (pi && pi.stolenFrom) {
      soundFX.playSteal();
    } else if (pi && pi.copiedFrom) {
      soundFX.playCopyMimic();
    } else {
      soundFX.playItemPickup();
    }
  }

  function notifyOverclockReadySoundIfNeeded() {
    if (!game || game.gameOver || !game.isBalanceActive() || !game.overclockItems) return;
    const p = isOnlineMode() ? state.online.myColor : game.currentPlayer;
    if (!p) return;
    const oc = game.overclockItems[p];
    if (!oc) return;
    const st = game.getOverclockStatus(p);
    if (!st || !st.isCharged || st.isMutated) return;
    const key = `${p}_${oc.insertedTurn}_${oc.type}`;
    if (state.lastNotifiedOverclockKey !== key) {
      state.lastNotifiedOverclockKey = key;
      setTimeout(() => {
        if (!game.gameOver) {
          soundFX.playOverclockReady();
        }
      }, 220);
    }
  }

  function maybeShowItemCenterPopup(ie) {
    if (!ie || !ie.type) return false;
    const d = ie.detail || {};
    const isOc = Boolean(ie.overclocked);
    const actor = ie.player;

    // 심리전 보안상 절대 제외 3종 (복사·강탈 경로 포함)
    if (ie.type === 'fake_stone' || ie.type === 'fog_peek' || ie.type === 'mimic_box') {
      return false;
    }

    const isStealBurn = Boolean(ie.type === 'steal_item' && d.burned);
    if (ie.fizzled && !isStealBurn) {
      return false;
    }

    // 예외 1: all_in_dice는 시전자 본인에게도 결과 표시
    if (ie.type === 'all_in_dice') {
      return d.success
        ? showBoardCenterPopup('🎲 올인 주사위 대성공!', '빈칸에 내 돌 2개 즉시 생성! (차례 유지)', 'gold', { actor, forceShow: true })
        : showBoardCenterPopup('💀 올인 주사위 실패!', '내 돌 2개(강화 1개) 소멸! (차례 유지)', 'danger', { actor, forceShow: true });
    }

    // copy_item / steal_item 발동 시 전용 팝업 우선 표시
    const copiedFrom = ie.copiedFrom || d.copiedFrom || null;
    const stolenFrom = ie.stolenFrom || d.stolenFrom || null;
    if (isStealBurn) {
      const tName = getPlayerNickname(d.targetPlayer);
      const sName = (ITEM_META[d.stolenType] && ITEM_META[d.stolenType].name) || d.stolenType || '아이템';
      return showBoardCenterPopup('🦝 아이템 강탈!', `${tName}의 [${sName}]을 빼앗아 즉시 발동합니다!`, 'danger', { actor });
    }
    if (stolenFrom && stolenFrom.type) {
      const tName = getPlayerNickname(stolenFrom.targetPlayer);
      const sName = (ITEM_META[stolenFrom.type] && ITEM_META[stolenFrom.type].name) || stolenFrom.type;
      return showBoardCenterPopup('🦝 아이템 강탈!', `${tName}의 [${sName}]을 빼앗아 즉시 발동합니다!`, 'danger', { actor });
    }
    if (copiedFrom === 'copy_item') {
      const cName = (ITEM_META[ie.type] && ITEM_META[ie.type].name) || ie.type;
      return showBoardCenterPopup('📋 아이템 복사 발동!', `직전 사용된 [${cName}] 효과를 그대로 복사 발동!`, 'tactical', { actor });
    }

    const actorName = getPlayerNickname(actor);
    switch (ie.type) {
      // ① 신화 등급 5종
      case 'absolute_domain':
        return showBoardCenterPopup('👑 절대 영토 선포!', '3×3 상대 돌 추방 · 9턴간 전용 면역 영토 생성!', 'gold', { actor });
      case 'calamity_doom':
        return showBoardCenterPopup(
          '☄️ 재앙의 심판 강림!',
          '9턴 동안 매 턴 모든 면역·방어를 무시하고 무작위 상대 돌 1개를 파괴합니다!',
          'gold',
          { actor }
        );
      case 'telekinesis':
        return showBoardCenterPopup('🔮 염동력 재배치!', '전장의 돌 최대 3개 순간 이동 · 3턴간 효과 면역! (차례 유지)', 'gold', { actor });
      case 'tricolor_cycle':
        return showBoardCenterPopup('☯️ 삼색 윤회 발동!', '안전지대 모든 일반 돌 색이 1단계 순환합니다! (차례 유지)', 'gold', { actor });
      case 'crown_gambit':
        return showBoardCenterPopup('👑 왕관 승부 선언!', '2바퀴(6턴) 생존 시 4목 승리 · 파괴 시 상대 2돌 지정 착수!', 'gold', { actor });

      // ② 하이리스크 · 하이리턴 공용
      case 'blood_oath':
        return showBoardCenterPopup('🩸 피의 맹세 완성!', '내 돌을 바쳐 선택한 돌 1개(강화 2개)에 영구 완전 면역 부여!', 'tactical', { actor });
      case 'last_stand':
        return showBoardCenterPopup(
          '🏰 배수의 진 발동!',
          (d.timePenaltyApplied === false || isOc)
            ? '페널티 없이 9턴간 내 모든 돌 밀림·변환 면역!'
            : '6턴간 밀림·변환 면역 · 다음 턴 제한 시간 10초 압축!',
          'tactical',
          { actor }
        );
      case 'meteor_sacrifice':
        return showBoardCenterPopup(
          '☄️ 자폭 유성 낙하!',
          isOc
            ? '5×5 구역 전면 초토화 · 바로 1번 더 착수!'
            : '내 돌을 희생해 3×3 구역의 모든 돌과 장판 소멸!',
          'danger',
          { actor }
        );
      case 'assassinate_pact':
        return showBoardCenterPopup(
          '🗡️ 암살 계약 체결!',
          isOc
            ? '상대 돌 파괴 + 3턴 봉인 · 보상 대상 1명으로 축소!'
            : '상대 돌 파괴 · 대가로 상대 2명 아이템 지급/등급 상승!',
          'danger',
          { actor }
        );
      case 'overdrive_leap':
        return (d.skipPenaltyApplied || !isOc)
          ? showBoardCenterPopup(
              '⚡ 과부하 도약! 2연속 착수',
              `이번 턴 2번 착수 대신 ${actorName} 다음 차례 1회 휴식!`,
              'gold',
              { actor }
            )
          : showBoardCenterPopup(
              '⚡ [강화] 과부하 도약!',
              '휴식 페널티 없이 이번 턴 빈칸 2곳 연속 착수!',
              'gold',
              { actor }
            );
      case 'cataclysm_swap':
        return showBoardCenterPopup(
          '🌪️ 대격변 회오리!',
          isOc
            ? '4×4 뒤섞기 완료 · 내 돌 1칸 이동 후 바로 착수!'
            : '4×4 구역 돌 위치 무작위 뒤섞기 완료! (차례 유지)',
          'tactical',
          { actor }
        );

      // ③ 지연 발동형 중 강화 즉시 낙뢰 예외 1종
      case 'call_thundercloud':
        if (d.instantStrike || isOc) {
          return showBoardCenterPopup(
            '🌩️ 먹구름 연쇄 낙뢰!',
            '연결된 상대 돌 최대 3개(강화 4개+추가 착수) 연쇄 감전 파괴!',
            'danger',
            { actor }
          );
        }
        return false;

      // ④ 턴 · 슬롯 · 대형 판세 변동
      case 'force_target': {
        const tgts = Array.isArray(d.targets) && d.targets.length > 0
          ? d.targets
          : (d.targetPlayer ? [{ targetPlayer: d.targetPlayer }] : []);
        const tgtNames = tgts.map((t) => getPlayerNickname(t.targetPlayer)).filter(Boolean).join('·') || '상대';
        return showBoardCenterPopup(
          '🎯 강제 착수 지정!',
          `${tgtNames}은(는) 다음 차례에 지정된 칸에만 착수해야 합니다!`,
          'danger',
          { actor }
        );
      }
      case 'line_laser':
        return showBoardCenterPopup(
          '☄️ 직선 레이저 발사!',
          '1줄(강화 3줄) 일반 돌 파괴 · 6턴(강화 9턴) 화염 장판 생성!',
          'danger',
          { actor }
        );
      case 'double_place':
        return showBoardCenterPopup(
          '✌️ 두 번 두기 발동!',
          `${actorName}가 이번 턴에 돌 2개를 연속 착수했습니다!`,
          'tactical',
          { actor }
        );
      case 'afterimage_revive':
        return showBoardCenterPopup(
          '✨ 잔상 복원 성공!',
          '사라진 내 돌이 6턴 파괴 면역 상태로 되살아났습니다! (강화: +1착수)',
          'tactical',
          { actor }
        );
      case 'shield_breaker':
        return showBoardCenterPopup(
          '🔨 파쇄 망치 강타!',
          '지정 칸(강화 3×3)의 방어물과 면역을 관통 해제했습니다!',
          'danger',
          { actor }
        );
      case 'chain_infect': {
        const cnt = Array.isArray(d.infected) ? d.infected.length : 0;
        return showBoardCenterPopup(
          '🦠 연쇄 흡수 발동!',
          `연결된 상대 돌 ${cnt}개를 ${actorName} 색으로 한꺼번에 흡수!`,
          'danger',
          { actor }
        );
      }
      case 'reverse_turn':
        return showBoardCenterPopup(
          '🔄 진행 순서 반전!',
          isOc
            ? `방향 반전 + 5바퀴간 시전자 +${REVERSE_BONUS_SEC || 10}초 / 상대 -${REVERSE_PENALTY_SEC || 8}초!`
            : '3인 턴 진행 방향이 반대로 바뀝니다!',
          'tactical',
          { actor }
        );
      case 'pandora_drop':
        return showBoardCenterPopup(
          '📦 판도라의 투하!',
          `${getPlayerNickname(d.targetPlayer)} 아이템 소각 · 제3자 주변에 ? 상자 추가 투하!`,
          'tactical',
          { actor }
        );
      case 'slot_shift':
        return showBoardCenterPopup(
          '🎰 슬롯 대이동!',
          isOc
            ? `전원 슬롯 회전 + ${actorName} 획득 아이템 등급 상승!`
            : '모든 플레이어의 일반 아이템이 진행 방향으로 1칸 회전!',
          'tactical',
          { actor }
        );
      case 'underdog_strike':
        return showBoardCenterPopup(
          '⚖️ 약자 지원 폭격!',
          `3×3(강화 4×4) 일반 돌을 꼴찌(${getPlayerNickname(d.underdog)}) 색으로 일괄 변환!`,
          'gold',
          { actor }
        );
      case 'mirror_flip':
        return showBoardCenterPopup(
          '🪞 거울 반전 발동!',
          '5×5 구역 돌 배치가 대칭 반전되었습니다! (강화: +1착수)',
          'tactical',
          { actor }
        );
      case 'smoke_bomb':
        return showBoardCenterPopup(
          '🌫️ 연막탄 투척!',
          '5×5 3턴(강화 7×7 6턴) 완전 암전 연막이 펼쳐집니다!',
          'tactical',
          { actor }
        );
      case 'golden_duplicator':
        return showBoardCenterPopup(
          '🪞 황금 복제기 발동!',
          (d.instantCharged || isOc)
            ? '일반 아이템을 강화 완료 상태로 오버클럭 슬롯에 복제!'
            : '반대 슬롯 아이템 복제 완료! (차례 유지)',
          'gold',
          { actor }
        );
      default:
        return false;
    }
  }

  function triggerDelayedHazardCenterPopups(src) {
    if (!src) return;
    if (Array.isArray(src.thunderCloudStrikes) && src.thunderCloudStrikes.length > 0) {
      showBoardCenterPopup(
        '🌩️ 먹구름 연쇄 낙뢰!',
        '연결된 상대 돌 최대 3개(강화 4개+추가 착수) 연쇄 감전 파괴!',
        'danger',
        { actor: src.thunderCloudStrikes[0].owner, forceShow: true }
      );
    }
    if (Array.isArray(src.bombExplosions) && src.bombExplosions.length > 0) {
      showBoardCenterPopup(
        '💣 폭탄 돌 자폭!',
        '3×3(강화 4×4) 구역의 일반 돌이 한꺼번에 폭파되었습니다!',
        'danger',
        { actor: src.bombExplosions[0].owner, forceShow: true }
      );
    }
    if (src.mineExplosion) {
      const mx = src.mineExplosion;
      showBoardCenterPopup(
        '🧨 투명 지뢰 폭발!',
        `${getPlayerNickname(mx.victim)}가 지뢰를 밟아 주변 상하좌우 돌까지 함께 폭파!`,
        'danger',
        { actor: mx.mineOwner, forceShow: true }
      );
    }
  }

  function triggerItemVFXAndSound(ie) {
    const isStealBurn = Boolean(
      ie &&
      ie.type === 'steal_item' &&
      ie.detail &&
      ie.detail.burned
    );
    const isStealBurnOC = Boolean(isStealBurn && ie.overclocked && ie.freeAction);
    if (!ie || (ie.fizzled && !isStealBurn)) return false;
    const now = performance.now();
    const d = ie.detail || {};
    const isOc = Boolean(ie.overclocked);
    const popupShown = maybeShowItemCenterPopup(ie);

    const szCenter = game && game.safeZone
      ? {
          r: Math.floor((game.safeZone.minRow + game.safeZone.maxRow) / 2),
          c: Math.floor((game.safeZone.minCol + game.safeZone.maxCol) / 2)
        }
      : { r: 7, c: 7 };
    const focalPos =
      d.center ||
      (Number.isInteger(d.r) && Number.isInteger(d.c) ? { r: d.r, c: d.c } : null) ||
      d.anchor ||
      d.opp ||
      (Array.isArray(d.cells) && d.cells[0]) ||
      (Array.isArray(d.targets) && d.targets[0]) ||
      (Array.isArray(d.converted) && d.converted[0]) ||
      (Array.isArray(d.spawnedBoxes) && d.spawnedBoxes[0]) ||
      (Array.isArray(d.maskedCells) && d.maskedCells[0]) ||
      ie.triggerPos ||
      szCenter;

    if (focalPos && Number.isInteger(focalPos.r) && Number.isInteger(focalPos.c)) {
      const catVfx = getItemCategoryVfx(ie.type);
      const swColor = isOc ? '#D4A017' : catVfx.accent;
      spawnItemShockwave(focalPos.r, focalPos.c, swColor, isOc);
      spawnItemFragmentParticles(
        focalPos.r,
        focalPos.c,
        isOc ? ['#D4A017', '#FDE68A', catVfx.accent, '#FFFFFF'] : [catVfx.accent, '#FDE68A', '#FFFFFF'],
        isOc ? 12 : 9,
        isOc ? 1.15 : 0.95
      );
    }

    if (
      ie.type === 'destroy_place' ||
      ie.type === 'bomb_stone' ||
      ie.type === 'landmine' ||
      ie.type === 'line_laser' ||
      ie.type === 'shield_breaker' ||
      ie.type === 'meteor_sacrifice' ||
      ie.type === 'assassinate_pact' ||
      ie.type === 'absolute_domain' ||
      ie.type === 'open_fissure' ||
      ie.type === 'calamity_doom'
    ) {
      triggerBoardShake(isOc ? 4.4 : 3.2, 120);
    }

    if (isOc) {
      state.overclockFlashUntil = now + 600;
      if (focalPos && Number.isInteger(focalPos.r) && Number.isInteger(focalPos.c)) {
        const cat = (ITEM_META[ie.type] && ITEM_META[ie.type].category) || 'chaos';
        state.overclockPulseAnims.push({
          r: focalPos.r,
          c: focalPos.c,
          category: cat,
          startTime: now,
          duration: 760
        });
        if (state.overclockPulseAnims.length > 8) {
          state.overclockPulseAnims = state.overclockPulseAnims.slice(-8);
        }
      }

      if (ie.freeAction) {
        if (ie.type === 'destroy_place' && !ie.copiedFrom && !ie.stolenFrom && !ie.stolenFallback) {
          state.overclockBaton = {
            player: ie.player,
            itemType: 'destroy_place',
            mode: 'aim_bracket',
            anchor: Number.isInteger(d.r) && Number.isInteger(d.c) ? { r: d.r, c: d.c } : focalPos,
            moveCountAtSet: game.moveCount,
            startTime: now
          };
        } else if (
          ie.type === 'slot_shift' ||
          ie.type === 'mirror_flip' ||
          ie.type === 'steal_item' ||
          ie.copiedFrom === 'copy_item' ||
          Boolean(ie.stolenFrom) ||
          Boolean(ie.stolenFallback)
        ) {
          state.overclockBaton = {
            player: ie.player,
            itemType: ie.type,
            mode: 'baton_ring',
            anchor: focalPos,
            moveCountAtSet: game.moveCount,
            startTime: now
          };
        }
      }
    }

    if (isStealBurn) {
      soundFX.playSteal();
      return true;
    }

    if (ie.stolenFrom) {
      soundFX.playSteal();
    } else if (ie.copiedFrom) {
      soundFX.playCopyMimic();
    }

    if (ie.type === 'reverse_turn') {
      const nextDir = d.turnDirection !== undefined ? d.turnDirection : game.turnDirection;
      state.reverseAnim = {
        turnDirection: nextDir,
        overclocked: isOc,
        startTime: now,
        duration: isOc ? 860 : 720
      };
      if (!popupShown) {
        showReverseTurnOverlay(nextDir);
      }
      triggerBoardShake(3.2, 160);
      soundFX.playReverse();
      triggerTurnDirectionFlash();
      return true;
    }

    if (ie.type === 'shockwave') {
      const cPos = d.center || ie.triggerPos;
      if (cPos) {
        state.shockwaveAnim = {
          r: cPos.r,
          c: cPos.c,
          radius: d.radius || 1,
          overclocked: isOc,
          pushed: [],
          startTime: now,
          duration: isOc ? 680 : 520
        };
        if (isOc) {
          spawnBurstParticles(cPos.r, cPos.c, ['#D4A017', '#FDE68A', '#8B5CF6'], 12, 0.95);
        }
      }
      if (Array.isArray(d.pushed) && d.pushed.length > 0) {
        state.stoneMoveAnims.push({
          kind: 'shockwave',
          center: cPos,
          radius: d.radius || 1,
          overclocked: isOc,
          moves: d.pushed,
          startTime: now,
          flyDuration: 520,
          duration: 1950
        });
      }
      triggerBoardShake(4, 150);
      soundFX.playShockwave();
      return true;
    }

    if (ie.type === 'destroy_place') {
      if (d.r !== undefined && d.c !== undefined) {
        state.destroyAnim = {
          r: d.r,
          c: d.c,
          prevStone: d.prevStone,
          overclocked: isOc,
          startTime: now,
          duration: isOc ? 680 : 540
        };
        if (d.prevStone) {
          pushDestroyedStones([{ r: d.r, c: d.c, stone: d.prevStone }], 'destroy_place', now);
        }
        const destroyColors = isOc
          ? [...getStoneParticleColors(d.prevStone), '#D4A017', '#FDE68A', getItemCategoryVfx('destroy_place').accent]
          : [...getStoneParticleColors(d.prevStone), getItemCategoryVfx('destroy_place').accent];
        spawnBurstParticles(d.r, d.c, destroyColors, isOc ? 18 : 16, 1.15);
      }
      triggerBoardShake(isOc ? 4.2 : 3.2, 120);
      soundFX.playDestroy();
      return true;
    }

    if (ie.type === 'swap') {
      if (d.own && d.opp) {
        state.swapAnim = {
          own: d.own,
          opp: d.opp,
          overclocked: isOc,
          protectedPos: d.protectedPos || null,
          startTime: now,
          flyDuration: 650,
          duration: 3500
        };
      }
      soundFX.playSwap();
      return true;
    }

    if (ie.type === 'barrier_3x3') {
      if (d.cells) {
        state.barrierAnim = { cells: d.cells, overclocked: isOc, startTime: now, duration: isOc ? 1150 : 950 };
        state.deployAnims.push({
          kind: 'barrier_zone',
          player: ie.player,
          r: d.center ? d.center.r : undefined,
          c: d.center ? d.center.c : undefined,
          cells: d.cells,
          overclocked: isOc,
          startTime: now,
          duration: isOc ? 1250 : 1050
        });
      }
      soundFX.playLock();
      return true;
    }

    if (ie.type === 'force_target') {
      const fTargets = Array.isArray(d.targets) && d.targets.length > 0
        ? d.targets
        : (d.r !== undefined && d.c !== undefined ? [{ r: d.r, c: d.c }] : []);
      if (fTargets.length > 0) {
        state.deployAnims.push({
          kind: 'force_target',
          player: ie.player,
          cells: fTargets,
          overclocked: isOc,
          startTime: now,
          duration: isOc ? 1280 : 1050
        });
      }
      const pColors = isOc
        ? ['#D4A017', '#FDE68A', getItemCategoryVfx('force_target').accent]
        : [getItemCategoryVfx('force_target').accent, '#F5B041'];
      for (let i = 0; i < fTargets.length; i++) {
        spawnBurstParticles(fTargets[i].r, fTargets[i].c, pColors, 10, 0.75);
      }
      soundFX.playForceTarget();
      return true;
    }

    if (ie.type === 'chain_infect') {
      const cPos = d.center || ie.triggerPos;
      const infected = d.infected || [];
      if (cPos) {
        state.infectAnim = {
          center: cPos,
          infected,
          maxCount: d.maxCount || (isOc ? 8 : 4),
          overclocked: isOc,
          startTime: now,
          duration: isOc ? 1150 : 720
        };
        pushColorMorphs(infected, now, ie.player);
        state.convertWaveAnims.push({
          r: cPos.r,
          c: cPos.c,
          category: 'chaos',
          startTime: now,
          duration: 2500
        });
        for (let i = 0; i < infected.length; i++) {
          state.convertWaveAnims.push({
            r: infected[i].r,
            c: infected[i].c,
            category: 'chaos',
            startTime: now,
            duration: 2500
          });
        }
        if (state.convertWaveAnims.length > 48) {
          state.convertWaveAnims = state.convertWaveAnims.slice(-48);
        }
        const infColors = isOc ? ['#D4A017', '#FDE68A', '#8B5CF6', '#C96A1B'] : ['#C96A1B', '#F5B041', '#6E47C9'];
        spawnBurstParticles(cPos.r, cPos.c, infColors, isOc ? 16 : 12, 0.95);
      }
      soundFX.playInfect();
      return true;
    }

    if (ie.type === 'line_laser') {
      const isWideLaser = (d.width || 1) >= 3 || isOc;
      state.laserAnim = {
        anchor: d.anchor || null,
        cells: d.cells || [],
        lanes: d.lanes || (d.cells ? [d.cells] : []),
        width: d.width || 1,
        overclocked: isOc,
        startTime: now,
        duration: isWideLaser ? 920 : 760
      };
      const evap = d.evaporated || [];
      pushDestroyedStones(evap, 'line_laser', now);
      const laserColors = isWideLaser
        ? ['#FFFBEB', '#FDE68A', '#F59E0B', '#D4A017']
        : [getItemCategoryVfx('line_laser').accent, '#FF8F6B', '#FDE68A'];
      for (let i = 0; i < Math.min(10, evap.length); i++) {
        spawnBurstParticles(evap[i].r, evap[i].c, laserColors, 6, 1.1);
      }
      if (isWideLaser && Array.isArray(d.cells) && d.cells.length > 0) {
        const sampleCount = Math.min(12, d.cells.length);
        const step = Math.max(1, Math.floor(d.cells.length / sampleCount));
        for (let i = 0; i < d.cells.length && i / step < sampleCount; i += step) {
          spawnBurstParticles(d.cells[i].r, d.cells[i].c, laserColors, 4, 0.88);
        }
      }
      triggerBoardShake(5.5, 200);
      soundFX.playLaser(false);
      return true;
    }

    if (ie.type === 'temp_shield') {
      if (d.r !== undefined && d.c !== undefined) {
        state.deployAnims.push({
          kind: 'temp_shield',
          player: ie.player,
          r: d.r,
          c: d.c,
          cells: [{ r: d.r, c: d.c }],
          overclocked: isOc,
          startTime: now,
          duration: isOc ? 1150 : 980
        });
        const shieldColors = isOc
          ? ['#D4A017', '#FDE68A', getItemCategoryVfx('temp_shield').accent, '#EDF5FF']
          : [getItemCategoryVfx('temp_shield').accent, '#90CDF4', '#EDF5FF'];
        spawnBurstParticles(d.r, d.c, shieldColors, isOc ? 12 : 8, 0.75);
      }
      soundFX.playMetallicShield();
      return true;
    }

    if (ie.type === 'calamity_doom') {
      triggerBoardShake(4.2, 220);
      soundFX.playCalamityCast();
      return true;
    }

    if (ie.type === 'magnet_pull') {
      const cPos = d.center || ie.triggerPos;
      if (Array.isArray(d.pulled) && d.pulled.length > 0) {
        state.stoneMoveAnims.push({
          kind: 'magnet_pull',
          center: cPos,
          radius: d.radius || 2,
          overclocked: isOc,
          moves: d.pulled,
          startTime: now,
          flyDuration: 620,
          duration: isOc ? 2350 : 2100
        });
      }
      if (cPos) {
        const magColors = isOc ? ['#D4A017', '#FDE68A', '#8B5CF6', '#F4EFFE'] : ['#6E47C9', '#A78BFA', '#F4EFFE'];
        spawnBurstParticles(cPos.r, cPos.c, magColors, isOc ? 15 : 12, 0.9);
      }
      triggerBoardShake(2.8, 120);
      soundFX.playMagnet();
      return true;
    }

    if (ie.type === 'telekinesis') {
      if (Array.isArray(d.moves) && d.moves.length > 0) {
        state.stoneMoveAnims.push({
          kind: 'telekinesis',
          center: d.moves[0].to || ie.triggerPos,
          moves: d.moves,
          startTime: now,
          flyDuration: 660,
          duration: 2200
        });
        for (let i = 0; i < d.moves.length; i++) {
          const mv = d.moves[i];
          if (mv && mv.to) {
            spawnBurstParticles(mv.to.r, mv.to.c, ['#8B5CF6', '#C4B5FD', '#F5F3FF'], 6, 0.75);
          }
        }
      }
      soundFX.playTelekinesis();
      return true;
    }

    if (ie.type === 'mirror_flip') {
      const swappedList = Array.isArray(d.swapped) ? d.swapped : [];
      const mMoves = [];
      for (let i = 0; i < swappedList.length; i++) {
        const sp = swappedList[i];
        if (!sp) continue;
        if (sp.valA !== undefined && sp.valA !== EMPTY) {
          mMoves.push({ from: sp.a, to: sp.b, stone: sp.valA });
        }
        if (sp.valB !== undefined && sp.valB !== EMPTY) {
          mMoves.push({ from: sp.b, to: sp.a, stone: sp.valB });
        }
      }
      if (mMoves.length > 0 || d.center) {
        state.stoneMoveAnims.push({
          kind: 'mirror_flip',
          center: d.center || ie.triggerPos,
          axis: d.axis || 'horizontal',
          overclocked: isOc,
          moves: mMoves,
          startTime: now,
          flyDuration: 620,
          duration: isOc ? 2300 : 2100
        });
      }
      soundFX.playMirrorFlip();
      return true;
    }

    if (ie.type === 'absolute_domain') {
      const cPos = d.center || ie.triggerPos;
      if (Array.isArray(d.displaced) && d.displaced.length > 0) {
        state.stoneMoveAnims.push({
          kind: 'absolute_domain',
          center: cPos,
          moves: d.displaced,
          startTime: now,
          flyDuration: 580,
          duration: 2050
        });
      }
      pushDestroyedStones(d.destroyed, 'absolute_domain', now);
      const areaCells = (cPos && typeof game.getAreaCells === 'function')
        ? game.getAreaCells(cPos.r, cPos.c, 3)
        : (d.domainCells || []);
      state.deployAnims.push({
        kind: 'absolute_domain',
        player: ie.player,
        r: cPos ? cPos.r : undefined,
        c: cPos ? cPos.c : undefined,
        cells: areaCells,
        startTime: now,
        duration: 1100
      });
      if (cPos) {
        spawnBurstParticles(cPos.r, cPos.c, ['#DB2777', '#F472B6', '#FDE68A'], 14, 0.95);
      }
      triggerBoardShake(3.6, 140);
      soundFX.playAbsoluteDomain();
      return true;
    }

    if (ie.type === 'sanctuary') {
      if (d.center) {
        state.deployAnims.push({
          kind: 'sanctuary',
          player: ie.player,
          r: d.center.r,
          c: d.center.c,
          cells: d.cells || [],
          overclocked: isOc,
          startTime: now,
          duration: isOc ? 2100 : 1900
        });
        spawnBurstParticles(d.center.r, d.center.c, ['#F59E0B', '#FDE68A', '#10B981', '#A7F3D0'], 22, 1.15);
      }
      triggerBoardShake(3.0, 180);
      soundFX.playSanctuary();
      return true;
    }

    if (ie.type === 'stone_wall') {
      const wCells = d.cells || [];
      if (wCells.length > 0) {
        state.deployAnims.push({
          kind: 'stone_wall',
          player: ie.player,
          cells: wCells,
          overclocked: isOc,
          startTime: now,
          duration: isOc ? 1150 : 950
        });
        const wColors = isOc ? ['#D4A017', '#FEF08A', '#CBD5E1'] : ['#64748B', '#CBD5E1', '#F8FAFC'];
        for (let i = 0; i < wCells.length; i++) {
          spawnBurstParticles(wCells[i].r, wCells[i].c, wColors, isOc ? 9 : 7, 0.75);
        }
      }
      soundFX.playStoneWall();
      return true;
    }

    if (ie.type === 'bomb_stone') {
      if (d.r !== undefined && d.c !== undefined) {
        triggerStoneAnimation(d.r, d.c, ie.player);
        state.deployAnims.push({
          kind: 'bomb_stone',
          player: ie.player,
          r: d.r,
          c: d.c,
          areaSize: d.areaSize || 3,
          overclocked: isOc,
          startTime: now,
          duration: isOc ? 1450 : 1250
        });
        const bColors = isOc ? ['#D4A017', '#FDE68A', '#DC2626', '#F97316'] : ['#DC2626', '#F97316', '#FDE68A'];
        spawnBurstParticles(d.r, d.c, bColors, isOc ? 12 : 9, 0.85);
      }
      soundFX.playBombPlant();
      return true;
    }

    if (ie.type === 'double_place') {
      if (Array.isArray(d.cells) && d.cells.length > 0) {
        triggerMultiStoneAnimations(d.cells, ie.player);
        for (let i = 0; i < d.cells.length; i++) {
          spawnBurstParticles(d.cells[i].r, d.cells[i].c, ['#D4A017', '#F59E0B', '#FDE68A'], isOc ? 9 : 6, 0.75);
        }
        state.deployAnims.push({
          kind: 'double_place',
          player: ie.player,
          cells: d.cells,
          minDist: d.minDist || 4,
          overclocked: isOc,
          startTime: now,
          duration: isOc ? 1750 : 1300
        });
      }
      soundFX.playDoubleStone(ie.player);
      return true;
    }

    if (ie.type === 'fake_stone') {
      const mCells = Array.isArray(d.maskedCells) ? d.maskedCells : [];
      if (mCells.length > 0) {
        triggerMultiStoneAnimations(mCells, ie.player);
        for (let i = 0; i < mCells.length; i++) {
          spawnBurstParticles(mCells[i].r, mCells[i].c, ['#C96A1B', '#F5B041', '#E2E8F0'], 6, 0.7);
        }
      }
      soundFX.playFakeDeploy(ie.player);
      return true;
    }

    if (ie.type === 'landmine') {
      soundFX.playLandminePlant();
      return true;
    }

    if (ie.type === 'color_shuffle' || ie.type === 'underdog_strike') {
      const areaCells = Array.isArray(d.cells) && d.cells.length > 0
        ? d.cells
        : (Array.isArray(d.changed) ? d.changed : []);
      if (areaCells.length > 0) {
        state.colorAreaAnims.push({
          cells: areaCells,
          areaSize: d.areaSize || (isOc ? 4 : 3),
          overclocked: isOc,
          startTime: now,
          duration: isOc ? 1850 : 1650
        });
      }
      pushColorMorphs(d.changed, now);
      if (Array.isArray(d.changed)) {
        for (let i = 0; i < d.changed.length; i++) {
          state.convertWaveAnims.push({
            r: d.changed[i].r,
            c: d.changed[i].c,
            category: 'chaos',
            startTime: now,
            duration: 2450
          });
        }
      }
      if (d.center) {
        const caColors = isOc ? ['#D4A017', '#FDE68A', '#C96A1B', '#8B5CF6'] : ['#C96A1B', '#F5B041', '#8B5CF6'];
        spawnBurstParticles(d.center.r, d.center.c, caColors, isOc ? 16 : 12, 0.95);
      }
      if (ie.type === 'underdog_strike') {
        soundFX.playUnderdogRally();
      } else {
        soundFX.playInfect();
      }
      return true;
    }

    if (ie.type === 'enemy_of_enemy') {
      const conv = d.converted || [];
      if (conv.length >= 2) {
        state.deployAnims.push({
          kind: 'enemy_of_enemy',
          player: ie.player,
          cells: conv.map((x) => ({ r: x.r, c: x.c })),
          overclocked: isOc,
          startTime: now,
          duration: 2200
        });
      }
      if (conv.length > 0) {
        state.colorAreaAnims.push({
          cells: conv,
          overclocked: isOc,
          startTime: now,
          duration: 1550
        });
      }
      pushColorMorphs(conv, now);
      for (let i = 0; i < conv.length; i++) {
        state.convertWaveAnims.push({
          r: conv[i].r,
          c: conv[i].c,
          category: 'chaos',
          startTime: now,
          duration: 2450
        });
      }
      if (d.center) {
        spawnBurstParticles(d.center.r, d.center.c, ['#D4A017', '#C96A1B', '#F5B041', '#6E47C9'], 12, 0.9);
      }
      soundFX.playInfect();
      return true;
    }

    if (ie.type === 'tricolor_cycle') {
      pushColorMorphs(d.changed, now);
      soundFX.playTricolorCycle();
      return true;
    }

    if (ie.type === 'drop_joker') {
      const cells = d.cells || [];
      if (cells.length > 0) {
        state.deployAnims.push({
          kind: 'drop_joker',
          player: ie.player,
          cells,
          overclocked: isOc,
          startTime: now,
          duration: isOc ? 1300 : 980
        });
      }
      const jColors = isOc ? ['#D4A017', '#FDE68A', ...getStoneParticleColors(JOKER)] : getStoneParticleColors(JOKER);
      for (let i = 0; i < cells.length; i++) {
        state.jokerAnims.push({ r: cells[i].r, c: cells[i].c, startTime: now, duration: 540 });
        spawnBurstParticles(cells[i].r, cells[i].c, jColors, isOc ? 14 : 12, 0.95);
      }
      soundFX.playDropJoker();
      return true;
    }

    if (ie.type === 'pandora_drop') {
      const boxes = d.spawnedBoxes || [];
      if (boxes.length > 0) {
        state.deployAnims.push({
          kind: 'pandora_drop',
          player: ie.player,
          cells: boxes.map((b) => ({ r: b.r, c: b.c })),
          overclocked: isOc,
          startTime: now,
          duration: isOc ? 1450 : 1080
        });
      }
      for (let i = 0; i < boxes.length; i++) {
        state.itemAnims.set(boxes[i].id, { startTime: now, duration: 520 });
        spawnBurstParticles(boxes[i].r, boxes[i].c, ['#D4A017', '#D97706', '#FDE68A'], isOc ? 11 : 8, 0.85);
      }
      soundFX.playPandoraDrop();
      return true;
    }

    if (ie.type === 'slot_shift') {
      state.deployAnims.push({
        kind: 'slot_shift',
        player: ie.player,
        overclocked: isOc,
        startTime: now,
        duration: isOc ? 1250 : 950
      });
      soundFX.playSlotShift();
      return true;
    }

    if (ie.type === 'lightning_rod') {
      if (d.r !== undefined && d.c !== undefined) {
        triggerStoneAnimation(d.r, d.c, ie.player);
        spawnBurstParticles(d.r, d.c, isOc ? ['#D4A017', '#60A5FA', '#EFF6FF'] : ['#2563EB', '#60A5FA', '#DBEAFE'], 12, 0.9);
      }
      soundFX.playLightningRod();
      return true;
    }

    if (ie.type === 'call_thundercloud') {
      const dList = Array.isArray(d.destroyedList) && d.destroyedList.length > 0
        ? d.destroyedList
        : (d.destroyedStone && d.r !== undefined && d.c !== undefined ? [{ r: d.r, c: d.c, stone: d.destroyedStone }] : []);
      if (dList.length > 0) {
        pushDestroyedStones(dList, 'lightning', now);
        for (let i = 0; i < dList.length; i++) {
          spawnBurstParticles(dList[i].r, dList[i].c, ['#2563EB', '#FDE047', '#F8FAFC'], 14, 1.08);
        }
        if (Array.isArray(d.chainArcs) && d.chainArcs.length > 0) {
          state.mapVfxAnims.push({
            mapId: 'thunder_chain',
            arcs: d.chainArcs,
            overclocked: isOc,
            startTime: now,
            duration: 580
          });
        }
        triggerBoardShake(4.2, 160);
        soundFX.playMapLightning();
        return true;
      }
      if (d.r !== undefined && d.c !== undefined) {
        spawnBurstParticles(d.r, d.c, ['#475569', '#94A3B8', '#60A5FA'], 10, 0.85);
      }
      soundFX.playThunderCloud();
      return true;
    }

    if (ie.type === 'gust_blow') {
      const movedRaw = Array.isArray(d.moved) ? d.moved : [];
      const movedList = movedRaw.map((mv) => (
        mv && mv.stone !== undefined
          ? mv
          : { ...mv, stone: (mv.to && game.board[mv.to.r] ? game.board[mv.to.r][mv.to.c] : ie.player) }
      ));
      if (movedList.length > 0) {
        state.stoneMoveAnims.push({
          kind: 'gale',
          dir: d.dir,
          moves: movedList,
          overclocked: isOc,
          startTime: now,
          flyDuration: 560,
          duration: 1850
        });
      }
      const gustIndices = Array.isArray(d.indices) && d.indices.length > 0
        ? d.indices
        : (d.center ? [d.axis === 'row' || d.dir === 'left' || d.dir === 'right' ? d.center.r : d.center.c] : []);
      state.mapVfxAnims.push({
        mapId: 'gust_blow',
        dir: d.dir || 'right',
        axis: d.axis || (d.dir === 'up' || d.dir === 'down' ? 'col' : 'row'),
        indices: gustIndices,
        width: d.width || (isOc ? 3 : 1),
        overclocked: isOc,
        startTime: now,
        duration: 860
      });
      if (Array.isArray(d.cells)) {
        for (let i = 0; i < d.cells.length; i += 2) {
          spawnBurstParticles(
            d.cells[i].r,
            d.cells[i].c,
            isOc ? ['#D4A017', '#7DD3FC', '#F8FAFC'] : ['#0EA5E9', '#BAE6FD', '#FFFFFF'],
            2,
            0.75
          );
        }
      }
      if (d.center) {
        spawnBurstParticles(d.center.r, d.center.c, ['#0284C7', '#7DD3FC', '#F8FAFC'], isOc ? 14 : 10, 0.95);
      }
      triggerBoardShake(2.8, 120);
      soundFX.playGustBlow();
      return true;
    }

    if (ie.type === 'anchor_stone') {
      if (d.r !== undefined && d.c !== undefined) {
        triggerStoneAnimation(d.r, d.c, ie.player);
        spawnBurstParticles(d.r, d.c, isOc ? ['#D4A017', '#0284C7', '#E0F2FE'] : ['#0284C7', '#38BDF8', '#E0F2FE'], 12, 0.9);
      }
      triggerBoardShake(3.0, 120);
      soundFX.playAnchorDrop();
      return true;
    }

    if (ie.type === 'smoke_bomb') {
      if (d.center) {
        const area = d.area || null;
        if (area) {
          for (let rr = area.minRow; rr <= area.maxRow; rr++) {
            for (let cc = area.minCol; cc <= area.maxCol; cc++) {
              if ((rr + cc) % 2 === 0) {
                spawnBurstParticles(rr, cc, ['#94A3B8', '#CBD5E1', '#F1F5F9'], 2, 0.65);
              }
            }
          }
        }
        spawnBurstParticles(d.center.r, d.center.c, ['#64748B', '#CBD5E1', '#F8FAFC'], isOc ? 20 : 16, 1.15);
      }
      const cloakedList = Array.isArray(d.cloakedStones) ? d.cloakedStones : [];
      if (cloakedList.length > 0 && !game.gameOver) {
        for (let i = 0; i < cloakedList.length; i++) {
          const cs = cloakedList[i];
          if (!cs) continue;
          state.smokeCloakAnims.push({
            r: cs.r,
            c: cs.c,
            stone: cs.stone,
            owner: cs.owner,
            startTime: now,
            duration: 840
          });
        }
        if (state.smokeCloakAnims.length > 64) {
          state.smokeCloakAnims = state.smokeCloakAnims.slice(-64);
        }
      }
      soundFX.playSmokeBomb();
      return true;
    }

    if (ie.type === 'fog_peek') {
      if (d.converted && Number.isInteger(d.r) && Number.isInteger(d.c)) {
        spawnBurstParticles(d.r, d.c, ['#D4A017', '#10B981', '#A7F3D0'], 10, 0.85);
      }
      soundFX.playFogPeek();
      return true;
    }

    if (ie.type === 'cool_lava') {
      const cooledCells = Array.isArray(d.cells) ? d.cells : [];
      if (cooledCells.length > 0) {
        triggerMultiStoneAnimations(cooledCells, ie.player);
        for (let i = 0; i < cooledCells.length; i++) {
          spawnBurstParticles(cooledCells[i].r, cooledCells[i].c, ['#38BDF8', '#CBD5E1', '#EA580C'], 10, 0.85);
        }
      }
      soundFX.playCoolLava();
      return true;
    }

    if (ie.type === 'open_fissure') {
      if (d.meltedStone) {
        pushDestroyedStones([d.meltedStone], 'lava', now);
      }
      const fCells = Array.isArray(d.cells) ? d.cells : [];
      for (let i = 0; i < fCells.length; i++) {
        spawnBurstParticles(fCells[i].r, fCells[i].c, ['#EA580C', '#F97316', '#FDE047'], 9, 0.85);
      }
      triggerBoardShake(3.2, 140);
      soundFX.playOpenFissure();
      return true;
    }

    if (ie.type === 'treasure_magnet') {
      const picked = Array.isArray(d.cells) ? d.cells : [];
      for (let i = 0; i < picked.length; i++) {
        spawnBurstParticles(picked[i].r, picked[i].c, ['#F59E0B', '#FDE047', '#FEF3C7'], 12, 0.95);
      }
      soundFX.playTreasureMagnet();
      return true;
    }

    if (ie.type === 'golden_duplicator') {
      soundFX.playGoldenDuplicator();
      return true;
    }

    if (ie.type === 'time_lock') {
      const cells = Array.isArray(d.cells) ? d.cells : [];
      for (let i = 0; i < cells.length; i++) {
        spawnBurstParticles(cells[i].r, cells[i].c, isOc ? ['#D4A017', '#38BDF8', '#E0F2FE'] : ['#0EA5E9', '#7DD3FC', '#F0F9FF'], 10, 0.85);
      }
      soundFX.playTimeLock();
      return true;
    }

    if (ie.type === 'guardian_decoy') {
      if (d.r !== undefined && d.c !== undefined) {
        triggerStoneAnimation(d.r, d.c, ie.player);
        spawnBurstParticles(d.r, d.c, isOc ? ['#D4A017', '#38BDF8', '#E0F2FE'] : ['#0EA5E9', '#7DD3FC', '#F0F9FF'], 14, 0.95);
      }
      soundFX.playGuardianDeploy();
      return true;
    }

    if (ie.type === 'thorn_stone') {
      if (d.r !== undefined && d.c !== undefined) {
        triggerStoneAnimation(d.r, d.c, ie.player);
        spawnBurstParticles(d.r, d.c, isOc ? ['#D4A017', '#E11D48', '#FDA4AF'] : ['#E11D48', '#FB7185', '#FFE4E6'], 12, 0.9);
      }
      soundFX.playThornDeploy();
      return true;
    }

    if (ie.type === 'afterimage_revive') {
      if (d.r !== undefined && d.c !== undefined) {
        triggerStoneAnimation(d.r, d.c, ie.player);
        spawnBurstParticles(d.r, d.c, isOc ? ['#D4A017', '#38BDF8', '#FEF08A'] : ['#38BDF8', '#BAE6FD', '#FFFFFF'], 14, 0.95);
      }
      soundFX.playAfterimageRevive();
      return true;
    }

    if (ie.type === 'shield_breaker') {
      const bCells = Array.isArray(d.brokenCells) ? d.brokenCells : [];
      state.combatVfxAnims.push({
        kind: 'shield_breaker',
        center: d.center || ie.triggerPos,
        areaSize: d.areaSize || 1,
        brokenCells: bCells,
        overclocked: isOc,
        startTime: now,
        duration: 720
      });
      for (let i = 0; i < bCells.length; i++) {
        spawnBurstParticles(bCells[i].r, bCells[i].c, isOc ? ['#D4A017', '#EF4444', '#FEF08A'] : ['#EF4444', '#FB923C', '#FEF08A'], 12, 1.0);
      }
      triggerBoardShake(3.6, 140);
      soundFX.playShieldBreaker();
      return true;
    }

    if (ie.type === 'chain_curse') {
      const cells = Array.isArray(d.cells) ? d.cells : [];
      for (let i = 0; i < cells.length; i++) {
        spawnBurstParticles(cells[i].r, cells[i].c, isOc ? ['#D4A017', '#DC2626', '#FCA5A5'] : ['#DC2626', '#94A3B8', '#FEE2E2'], 10, 0.85);
      }
      soundFX.playChainCurse();
      return true;
    }

    if (ie.type === 'spreading_ember') {
      if (d.r !== undefined && d.c !== undefined) {
        spawnBurstParticles(d.r, d.c, ['#EA580C', '#F97316', '#FDE047'], 16, 1.05);
        triggerBoardShake(2.4, 110);
      }
      soundFX.playSpreadingEmber();
      return true;
    }

    if (ie.type === 'ice_slide') {
      const path = Array.isArray(d.path) ? d.path : [];
      if (d.from && d.to) {
        state.stoneMoveAnims.push({
          kind: 'ice',
          dir: d.dir,
          moves: [{ from: d.from, to: d.to, stone: d.stone || ie.player }],
          overclocked: isOc,
          startTime: now,
          flyDuration: 520,
          duration: 1350
        });
      }
      if (path.length > 0) {
        state.iceTrailAnims.push({
          path,
          overclocked: isOc,
          startTime: now,
          duration: 1250
        });
        for (let i = 0; i < path.length; i++) {
          spawnBurstParticles(path[i].r, path[i].c, isOc ? ['#D4A017', '#7DD3FC', '#FFFFFF'] : ['#38BDF8', '#BAE6FD', '#FFFFFF'], 4, 0.72);
        }
      }
      soundFX.playIceSlide();
      return true;
    }

    if (ie.type === 'mimic_box') {
      if (ie.player === getViewerColor()) {
        soundFX.playMimicDeploy();
      }
      return true;
    }

    if (ie.type === 'blood_oath') {
      const sacs = Array.isArray(d.sacrificed) ? d.sacrificed : [];
      const prots = Array.isArray(d.protected) ? d.protected : [];
      if (sacs.length > 0) {
        pushDestroyedStones(sacs, 'destroy', now);
        for (let i = 0; i < sacs.length; i++) {
          spawnBurstParticles(sacs[i].r, sacs[i].c, ['#DC2626', '#991B1B', '#FCA5A5'], 16, 1.1);
        }
      }
      for (let i = 0; i < prots.length; i++) {
        spawnBurstParticles(prots[i].r, prots[i].c, ['#DC2626', '#FACC15', '#FEF08A'], 16, 1.0);
      }
      triggerBoardShake(3.2, 130);
      soundFX.playBloodOath();
      return true;
    }

    if (ie.type === 'last_stand') {
      for (let r = game.safeZone.minRow; r <= game.safeZone.maxRow; r++) {
        for (let c = game.safeZone.minCol; c <= game.safeZone.maxCol; c++) {
          if (game.board[r][c] === ie.player) {
            spawnBurstParticles(r, c, ['#0D9488', '#5EEAD4', '#E2E8F0'], 5, 0.72);
          }
        }
      }
      soundFX.playLastStand();
      return true;
    }

    if (ie.type === 'meteor_sacrifice') {
      const cPos = d.center || ie.triggerPos;
      if (cPos) {
        state.explosionAnims.push({
          kind: 'bomb',
          center: cPos,
          cells: Array.isArray(d.areaCells) && d.areaCells.length > 0 ? d.areaCells : [cPos],
          areaSize: d.areaSize || 3,
          overclocked: isOc,
          startTime: now,
          duration: 1120
        });
        spawnBurstParticles(cPos.r, cPos.c, ['#DC2626', '#EA580C', '#FACC15', '#FFFFFF'], 28, 1.45);
      }
      if (Array.isArray(d.destroyed) && d.destroyed.length > 0) {
        pushDestroyedStones(d.destroyed, 'bomb', now);
      }
      triggerBoardShake(isOc ? 7.5 : 5.8, 240);
      soundFX.playMeteorSacrifice();
      return true;
    }

    if (ie.type === 'assassinate_pact') {
      const destroyed = Array.isArray(d.destroyed) ? d.destroyed : [];
      if (destroyed.length > 0) {
        pushDestroyedStones(destroyed, 'destroy', now);
        for (let i = 0; i < destroyed.length; i++) {
          state.slashAnims.push({ r: destroyed[i].r, c: destroyed[i].c, startTime: now + i * 95, duration: 540 });
          spawnBurstParticles(destroyed[i].r, destroyed[i].c, ['#DC2626', '#1F2937', '#FDE047'], 16, 1.15);
        }
      }
      triggerBoardShake(3.8, 140);
      soundFX.playAssassinatePact();
      return true;
    }

    if (ie.type === 'overdrive_leap') {
      const cells = Array.isArray(d.cells) ? d.cells : [];
      if (cells.length > 0) {
        triggerMultiStoneAnimations(cells, ie.player);
        for (let i = 0; i < cells.length; i++) {
          spawnBurstParticles(cells[i].r, cells[i].c, ['#FACC15', '#DC2626', '#FEF08A'], 14, 1.05);
        }
      }
      triggerBoardShake(4.0, 150);
      soundFX.playOverdriveLeap();
      return true;
    }

    if (ie.type === 'cataclysm_swap') {
      const alreadyAnimatedShuffle = Boolean(d.shuffleAnimatedInStep1);
      const animMoves = [];
      if (!alreadyAnimatedShuffle && Array.isArray(d.moves)) {
        animMoves.push(...d.moves);
      }
      if (d.nudgeMove) {
        animMoves.push(d.nudgeMove);
      }
      if (animMoves.length > 0) {
        state.stoneMoveAnims.push({
          kind: 'telekinesis',
          center: alreadyAnimatedShuffle && d.nudgeMove ? d.nudgeMove.to : (d.center || ie.triggerPos),
          overclocked: isOc,
          moves: animMoves,
          startTime: now,
          flyDuration: alreadyAnimatedShuffle ? 380 : 620,
          duration: alreadyAnimatedShuffle ? 1100 : 1850
        });
      }
      if (!alreadyAnimatedShuffle) {
        if (d.center) {
          spawnBurstParticles(d.center.r, d.center.c, ['#7C3AED', '#A78BFA', '#FDE047'], 20, 1.15);
        }
        triggerBoardShake(3.8, 160);
        soundFX.playCataclysmSwap();
      } else if (d.nudgeMove && d.nudgeMove.to) {
        spawnBurstParticles(d.nudgeMove.to.r, d.nudgeMove.to.c, ['#A78BFA', '#FDE047'], 10, 0.85);
        soundFX.playStepSelect();
      } else {
        soundFX.playStepSelect();
      }
      return true;
    }

    if (ie.type === 'crown_gambit') {
      if (Number.isInteger(d.r) && Number.isInteger(d.c)) {
        triggerStoneAnimation(d.r, d.c, ie.player);
        spawnBurstParticles(d.r, d.c, ['#FACC15', '#FEF08A', '#D97706'], 18, 1.1);
      }
      soundFX.playCrownDeploy();
      return true;
    }

    if (ie.type === 'all_in_dice') {
      const ok = Boolean(d.success);
      if (ok) {
        const sc = Array.isArray(d.spawnedCells) ? d.spawnedCells : [];
        triggerMultiStoneAnimations(sc, ie.player);
        for (let i = 0; i < sc.length; i++) {
          state.dicePillarAnims.push({ r: sc[i].r, c: sc[i].c, success: true, startTime: now, duration: 1150 });
          spawnBurstParticles(sc[i].r, sc[i].c, ['#FACC15', '#FEF08A', '#FFFFFF'], 16, 1.1);
        }
      } else {
        const rc = Array.isArray(d.removedCells) ? d.removedCells : [];
        pushDestroyedStones(rc, 'destroy', now);
        for (let i = 0; i < rc.length; i++) {
          state.dicePillarAnims.push({ r: rc[i].r, c: rc[i].c, success: false, startTime: now, duration: 920 });
          spawnBurstParticles(rc[i].r, rc[i].c, ['#DC2626', '#991B1B', '#FCA5A5'], 16, 1.1);
        }
        triggerBoardShake(3.6, 140);
      }
      soundFX.playDiceRoll(ok);
      return true;
    }

    soundFX.playItemPickup();
    return true;
  }

  function processSpecialCombatEvents(src, notices = null, globalBanner = null, isOnline = false) {
    if (!src) return false;
    const now = performance.now();
    let played = false;

    const triggers = Array.isArray(src.combatTriggers)
      ? src.combatTriggers
      : (src.itemEvent && src.itemEvent.detail && Array.isArray(src.itemEvent.detail.combatTriggers)
          ? src.itemEvent.detail.combatTriggers
          : []);

    for (let i = 0; i < triggers.length; i++) {
      const tr = triggers[i];
      if (!tr || !tr.kind) continue;
      if (tr.kind === 'time_lock_shield' && tr.pos) {
        state.combatVfxAnims.push({ kind: 'time_lock_shield', pos: tr.pos, startTime: now, duration: 760 });
        spawnBurstParticles(tr.pos.r, tr.pos.c, ['#38BDF8', '#FEF08A', '#FFFFFF'], 12, 0.9);
        soundFX.playTimeLockShieldBreak();
        played = true;
        showBoardCenterPopup(
          '🕰️ 시간 고정 방어막 발동!',
          '보호막을 소모해 파괴 공격을 1회 막아냈습니다!',
          'tactical',
          { actor: tr.owner, forceShow: true }
        );
        if (notices) notices.push(`🕰️ ${formatCoord(tr.pos.r, tr.pos.c)} 시간 고정 방어막 소모!`);
      } else if (tr.kind === 'guardian_sacrifice' && tr.guardianPos) {
        state.combatVfxAnims.push({
          kind: 'guardian_sacrifice',
          guardianPos: tr.guardianPos,
          area: tr.area || null,
          savedCells: tr.savedCells || [],
          startTime: now,
          duration: 920
        });
        pushDestroyedStones([{ r: tr.guardianPos.r, c: tr.guardianPos.c, stone: tr.owner }], 'expire', now);
        spawnBurstParticles(tr.guardianPos.r, tr.guardianPos.c, ['#38BDF8', '#E0F2FE', '#D4A017'], 16, 1.05);
        soundFX.playGuardianSacrifice();
        played = true;
        showBoardCenterPopup(
          '🫧 수호 대리석 대신 파괴!',
          `4×4 보호 구역 안의 아군 돌 ${(tr.savedCells || []).length}개를 지켜냈습니다!`,
          'tactical',
          { actor: tr.owner, forceShow: true }
        );
        const gMsg = `🫧 ${formatCoord(tr.guardianPos.r, tr.guardianPos.c)} 수호 대리석 대리 파괴! 아군 돌 ${(tr.savedCells || []).length}개 보호!`;
        if (notices) notices.push(gMsg);
        if (isOnline) showTransientNotice(gMsg);
      } else if (tr.kind === 'thorn_counter' && tr.thornPos) {
        state.combatVfxAnims.push({
          kind: 'thorn_counter',
          thornPos: tr.thornPos,
          counterDestroyed: tr.counterDestroyed || [],
          startTime: now,
          duration: 860
        });
        if (Array.isArray(tr.counterDestroyed) && tr.counterDestroyed.length > 0) {
          pushDestroyedStones(tr.counterDestroyed, 'destroy', now);
          for (let k = 0; k < tr.counterDestroyed.length; k++) {
            spawnBurstParticles(tr.counterDestroyed[k].r, tr.counterDestroyed[k].c, ['#E11D48', '#FDA4AF', '#FDE047'], 12, 1.0);
          }
        }
        triggerBoardShake(3.6, 140);
        soundFX.playThornCounter();
        played = true;
        showBoardCenterPopup(
          '🛡️ 가시 방패 반격!',
          `공격을 막아내고 ${getPlayerNickname(tr.attacker)} 돌 1개(강화 2개) 반격 파괴!`,
          'danger',
          { actor: tr.owner, forceShow: true }
        );
        const tMsg = `🛡️ ${formatCoord(tr.thornPos.r, tr.thornPos.c)} 가시 반격! 상대 돌 ${(tr.counterDestroyed || []).length}개 파괴!`;
        if (notices) notices.push(tMsg);
        if (isOnline) showTransientNotice(tMsg);
      } else if (tr.kind === 'chain_curse_break') {
        state.combatVfxAnims.push({
          kind: 'chain_curse_break',
          groupCells: tr.groupCells || [],
          coDestroyed: tr.coDestroyed || [],
          startTime: now,
          duration: 840
        });
        if (Array.isArray(tr.coDestroyed) && tr.coDestroyed.length > 0) {
          pushDestroyedStones(tr.coDestroyed, 'destroy', now);
          for (let k = 0; k < tr.coDestroyed.length; k++) {
            spawnBurstParticles(tr.coDestroyed[k].r, tr.coDestroyed[k].c, ['#DC2626', '#94A3B8', '#FEF08A'], 12, 1.0);
          }
        }
        triggerBoardShake(3.8, 150);
        soundFX.playChainBreak();
        played = true;
        showBoardCenterPopup(
          '⛓️ 사슬 저주 동반 파괴!',
          `사슬로 묶인 돌 ${(tr.coDestroyed || []).length}개가 함께 부서졌습니다! (강화: 3턴 봉인)`,
          'danger',
          { actor: tr.owner, forceShow: true }
        );
        const cMsg = `⛓️ 사슬 저주 발동! 연결된 돌 ${(tr.coDestroyed || []).length}개 동반 파괴!`;
        if (notices) notices.push(cMsg);
        if (isOnline) showTransientNotice(cMsg);
      }
    }

    if (Array.isArray(src.emberStrikes) && src.emberStrikes.length > 0) {
      let emberPopupShown = false;
      for (let i = 0; i < src.emberStrikes.length; i++) {
        const es = src.emberStrikes[i];
        if (es && es.destroyedTarget) {
          pushDestroyedStones([es.destroyedTarget], 'fire', now);
          spawnBurstParticles(es.destroyedTarget.r, es.destroyedTarget.c, ['#EA580C', '#F97316', '#FDE047'], 14, 1.0);
          if (!emberPopupShown) {
            emberPopupShown = true;
            showBoardCenterPopup(
              '🔥 불씨 확산 소각!',
              '잔류 불씨가 인접 8방향 돌 1개를 소각했습니다!',
              'danger',
              { actor: es.owner, forceShow: true }
            );
          }
          const eMsg = `🔥 ${formatCoord(es.emberPos.r, es.emberPos.c)} 불씨 소각! ${formatCoord(es.destroyedTarget.r, es.destroyedTarget.c)} 파괴!`;
          if (notices) notices.push(eMsg);
          if (isOnline) showTransientNotice(eMsg);
        }
      }
      soundFX.playSpreadingEmber();
      played = true;
    }

    if (Array.isArray(src.calamityStrikes) && src.calamityStrikes.length > 0) {
      for (let i = 0; i < src.calamityStrikes.length; i++) {
        const cs = src.calamityStrikes[i];
        if (!cs || !Number.isInteger(cs.r) || !Number.isInteger(cs.c)) continue;
        state.calamityStrikeAnims.push({
          r: cs.r,
          c: cs.c,
          owner: cs.owner,
          stone: cs.stone,
          startTime: now + i * 110,
          duration: 1150
        });
        pushDestroyedStones([{ r: cs.r, c: cs.c, stone: cs.stone }], 'calamity', now);
        spawnBurstParticles(cs.r, cs.c, ['#EF4444', '#FACC15', '#A855F7', '#FEF08A'], 24, 1.35);
        const cMsg = `☄️ 재앙의 심판 직격! ${formatCoord(cs.r, cs.c)} 돌 파괴! (남은 ${cs.turnsLeft ?? 0}턴)`;
        if (notices) notices.push(cMsg);
        if (isOnline) showTransientNotice(cMsg);
      }
      triggerBoardShake(4.8, 190);
      soundFX.playCalamityStrike();
      played = true;
    }

    if (src.mimicTrap) {
      const mt = src.mimicTrap;
      spawnBurstParticles(mt.r, mt.c, ['#9333EA', '#E9D5FF', '#FDE047'], 16, 1.1);
      triggerBoardShake(4.0, 150);
      soundFX.playMimicTrap();
      played = true;
      if (mt.materializedFake) {
        state.fakeMaterializeAnims.push({
          r: mt.materializedFake.r,
          c: mt.materializedFake.c,
          owner: mt.materializedFake.owner,
          startTime: now,
          duration: 1050
        });
        spawnBurstParticles(mt.materializedFake.r, mt.materializedFake.c, ['#D4A017', '#A855F7', '#FEF08A'], 18, 1.15);
        setTimeout(() => soundFX.playFakeMaterialize(), 120);
        showBoardCenterPopup(
          '👾 미믹 발동 + 가짜 돌 실체화!',
          '함정 발동과 함께 숨겨둔 가짜 돌이 진짜 돌로 변했습니다!',
          'danger',
          { actor: mt.mimicOwner, forceShow: true }
        );
      } else {
        const penSec = mt.timePenaltySec || MIMIC_TIME_PENALTY_SEC || 8;
        showBoardCenterPopup(
          '👾 미믹 함정 발동!',
          `${getPlayerNickname(mt.victim)} 아이템 소각(빈손 시 -${penSec}초) · ${getPlayerNickname(mt.mimicOwner)} 돌로 변환!`,
          'danger',
          { actor: mt.mimicOwner, forceShow: true }
        );
      }
      const penTxt = mt.burnedItem && ITEM_META[mt.burnedItem.type]
        ? `[${ITEM_META[mt.burnedItem.type].name}] 소각`
        : `빈손 → 다음 턴 -${mt.timePenaltySec || MIMIC_TIME_PENALTY_SEC || 8}초`;
      const matTxt = mt.materializedFake
        ? ` · ✨ 가짜 돌 ${formatCoord(mt.materializedFake.r, mt.materializedFake.c)} 실체화!`
        : '';
      const mtDesc = `${formatCoord(mt.r, mt.c)} 미믹 상자 발동! ${penTxt}${matTxt}`;
      if (notices) notices.push(`👾 ${mtDesc}`);
      if (isOnline) showTransientNotice(`👾 ${mtDesc}`);
      if (!src.shrinkEvent && !globalBanner) {
        showGlobalItemBanner({ theme: 'shrink', kind: 'shrink', icon: '👾', title: '👾 미믹 함정 발동!', summary: mtDesc });
      }
    }

    if (Array.isArray(src.crownEvents) && src.crownEvents.length > 0) {
      for (let i = 0; i < src.crownEvents.length; i++) {
        const ce = src.crownEvents[i];
        if (!ce) continue;
        if (ce.kind === 'crown_survived') {
          const nm = getPlayerNickname(ce.crownOwner);
          if (ce.pos) {
            spawnBurstParticles(ce.pos.r, ce.pos.c, ['#FACC15', '#FEF08A', '#FFFFFF'], 24, 1.25);
          }
          showBoardCenterPopup(
            '👑 왕관 각성! 4목 승리 활성',
            `${nm} 공용 별돌(★) 2개 지정 착수 · 이후 4목 완성 시 승리!`,
            'gold',
            { actor: ce.crownOwner, forceShow: true }
          );
          soundFX.playCrownAwaken();
          played = true;
          const msg = `👑 ${nm} 왕관 생존 각성! 4목 승리 활성 + 별돌(★) 2개 지정 착수!`;
          if (notices) notices.push(msg);
          if (isOnline) showTransientNotice(msg);
        } else if (ce.kind === 'crown_broken') {
          const ownerNm = getPlayerNickname(ce.crownOwner);
          if (ce.pos) {
            spawnBurstParticles(ce.pos.r, ce.pos.c, ['#DC2626', '#FACC15', '#FCA5A5'], 22, 1.25);
          }
          const recTxt = (ce.rewardRecipients || [])
            .map((rr) => `${getPlayerNickname(rr.player)} ${rr.count}수`)
            .join(', ');
          const breakerName = ce.attacker
            ? getPlayerNickname(ce.attacker)
            : ((ce.rewardRecipients || []).map((rr) => getPlayerNickname(rr.player)).join('·') || '상대');
          const breakDesc = ce.attacker
            ? `${breakerName}에게 일반 돌 2개 지정 착수권 지급!`
            : `${breakerName}에게 일반 돌 1개씩 지정 착수권 지급!`;
          showBoardCenterPopup(
            '💔 왕관 붕괴!',
            breakDesc,
            'danger',
            { actor: ce.attacker || ce.crownOwner, forceShow: true }
          );
          triggerBoardShake(4.8, 180);
          soundFX.playCrownBreak();
          played = true;
          const msg = `💔 ${ownerNm}의 왕관 돌 파괴! 보상 지정 착수 → ${recTxt}!`;
          if (notices) notices.push(msg);
          if (isOnline) showTransientNotice(msg);
        }
      }
    }

    if (Array.isArray(src.skippedTurnPlayers) && src.skippedTurnPlayers.length > 0) {
      const skNames = src.skippedTurnPlayers.map((p) => getPlayerNickname(p)).join(', ');
      if (!state.centerCalloutAnim) {
        state.centerCalloutAnim = {
          text: `⏸️ ${skNames} 차례 휴식!`,
          subtext: '과부하 도약 페널티로 이번 차례가 건너뛰어집니다.',
          theme: 'danger',
          startTime: now,
          duration: 1900
        };
      }
      const sMsg = `⏸️ ${skNames} 과부하 도약 페널티로 이번 차례 휴식!`;
      if (notices) notices.push(sMsg);
      if (isOnline) showTransientNotice(sMsg);
    }

    if (src.bonusPlacement && Number.isInteger(src.bonusPlacement.r) && Number.isInteger(src.bonusPlacement.c)) {
      const bp = src.bonusPlacement;
      triggerStoneAnimation(bp.r, bp.c, bp.stoneType === 'joker' ? JOKER : bp.player);
      spawnBurstParticles(bp.r, bp.c, bp.stoneType === 'joker' ? ['#FACC15', '#38BDF8', '#FFFFFF'] : ['#38BDF8', '#FEF08A'], 12, 0.9);
      if (bp.stoneType === 'joker') soundFX.playDropJoker();
      else soundFX.playStone(bp.player);
      played = true;
    }

    return played;
  }

  function handleShrinkAndExpireFeedback(se, expiredTempStones, now = performance.now()) {
    let playedSound = false;
    const noticeParts = [];
    const expList = Array.isArray(expiredTempStones) ? expiredTempStones : [];

    if (expList.length > 0) {
      pushDestroyedStones(
        expList.map((t) => ({ r: t.r, c: t.c, stone: t.owner })),
        'expire',
        now
      );
      for (let i = 0; i < expList.length; i++) {
        spawnBurstParticles(expList[i].r, expList[i].c, ['#38BDF8', '#EA580C', '#FDBA74'], 8, 0.8);
      }
    }

    if (se) {
      state.shrinkFlashUntil = now + 950;
      state.lastShrunkSide = se.shrunkSide || null;
      const sideLabel = se.shrunkSide ? (SHRINK_SIDE_LABELS[se.shrunkSide] || '') : '';
      const sideNote = sideLabel ? `${sideLabel} 1줄` : '';
      const sz = se.safeZone;
      const zw = sz.maxCol - sz.minCol + 1;
      const zh = sz.maxRow - sz.minRow + 1;

      if (se.gearRotation) {
        state.gearAnim = {
          center: se.gearRotation.center,
          beforeCells: se.gearRotation.beforeCells,
          startTime: now,
          duration: 480
        };
      }

      if (se.jokerSpawned) {
        state.jokerAnims.push({
          r: se.jokerSpawned.r,
          c: se.jokerSpawned.c,
          startTime: now,
          duration: 540
        });
        spawnBurstParticles(
          se.jokerSpawned.r,
          se.jokerSpawned.c,
          getStoneParticleColors(JOKER),
          14,
          1.0
        );
      }

      const removedList = Array.isArray(se.removedStones) ? se.removedStones : [];
      if (removedList.length > 0) {
        pushDestroyedStones(
          removedList.map((s) => ({ r: s.r, c: s.c, stone: s.player })),
          'expire',
          now
        );
        for (let i = 0; i < removedList.length; i++) {
          const rs = removedList[i];
          spawnBurstParticles(rs.r, rs.c, [...getStoneParticleColors(rs.player), '#EA580C'], 8, 0.85);
        }
      }

      triggerBoardShake(4.2, 200);
      soundFX.playShrink();
      playedSound = true;
      if (se.gearRotation) {
        setTimeout(() => soundFX.playGearRotate(), 150);
      }
      if (removedList.length > 0 || expList.length > 0) {
        setTimeout(() => soundFX.playStoneExpire(), 190);
      }
      if (se.jokerSpawned) {
        setTimeout(() => soundFX.playJokerSpawn(), 270);
      }

      const title = `자기장 축소! (${sideNote ? `${sideNote} · ` : ''}${zh}×${zw})`;
      const summaryParts = [];
      if (se.gearRotation) summaryParts.push('중앙 3×3 회전');
      if (removedList.length > 0) summaryParts.push(`⏳ 오래된 돌 ${removedList.length}개 소멸`);
      if (se.jokerSpawned) summaryParts.push(`★ 프리즘 별돌(${formatCoord(se.jokerSpawned.r, se.jokerSpawned.c)}) 출현`);
      if (expList.length > 0) summaryParts.push(`🛡️ 방패 돌 ${expList.length}개 소멸`);
      const summary = summaryParts.join(' · ') || '안전지대 밖 돌이 비활성화되었습니다.';

      showGlobalItemBanner({
        theme: 'shrink',
        kind: 'shrink',
        icon: '🌀',
        title,
        summary
      });

      const noticeLine = se.jokerSpawned
        ? `구역 축소(${sideNote ? `${sideNote} · ` : ''}${zh}×${zw}) · 중앙 회전 & 만능 돌(★) 등장!`
        : `구역 축소${sideNote ? `(${sideNote})` : ''}! ${zh}×${zw}${se.gearRotation ? ' · 중앙 회전' : ''}${removedList.length > 0 ? ` · 오래된 돌 ${removedList.length}개 삭제` : ''}`;
      noticeParts.push(noticeLine);
    } else if (expList.length > 0) {
      soundFX.playStoneExpire();
      playedSound = true;
      const title = `🛡️ 방패 돌 ${expList.length}개 소멸!`;
      const summary = '지속 시간 만료로 소멸하며 3턴간 균열 잔해가 남습니다.';
      showGlobalItemBanner({
        theme: 'expire',
        kind: 'expire',
        icon: '⏳',
        title,
        summary
      });
      noticeParts.push(`🛡️ 방패 돌 ${expList.length}개 소멸 (3턴간 균열 잔해 생성)`);
    }

    return { playedSound, noticeParts };
  }

  function handleMapEventFeedback(me, now = performance.now()) {
    let playedSound = false;
    const noticeParts = [];
    if (!me) return { playedSound, noticeParts };

    const fogRev = Array.isArray(me.fogRevealed) ? me.fogRevealed : [];
    const clearedGhosts = me.clearedGhostCount || 0;
    if ((fogRev.length > 0 || clearedGhosts > 0) && me.phase !== 'trigger') {
      soundFX.playOverclockReady();
      playedSound = true;
      for (let i = 0; i < fogRev.length; i++) {
        state.fogRevealAnims.push({
          r: fogRev[i].r,
          c: fogRev[i].c,
          startTime: now,
          duration: 880
        });
        spawnBurstParticles(fogRev[i].r, fogRev[i].c, ['#10B981', '#A7F3D0', '#F8FAFC'], 8, 0.85);
      }
      requestRender();
      const ghostTxt = clearedGhosts > 0 ? ` · 유령 ${clearedGhosts}개 소멸` : '';
      noticeParts.push(`🌫️ 안개 해제 · 돌 ${fogRev.length}개 공개${ghostTxt}`);
    }

    if (me.phase === 'forecast') {
      const mMeta = (MAP_META && MAP_META[me.mapId]) || { icon: '🗺️', name: '전장 맵' };
      const fc = me.forecast;
      let desc = '3턴 후 맵 효과가 발동됩니다!';
      if (fc && fc.type === 'lightning_plain' && Array.isArray(fc.cells)) {
        desc = `${fc.cells.map((pt) => formatCoord(pt.r, pt.c)).join(', ')} ${fc.cells.length}칸 낙뢰 예고 (3턴 뒤)`;
      } else if (fc && fc.type === 'gale_canyon') {
        const dirLabel = { up: '위(↑)', down: '아래(↓)', left: '왼쪽(←)', right: '오른쪽(→)' }[fc.dir] || fc.dir;
        const startIdx = fc.index;
        const endIdx = typeof fc.endIndex === 'number' ? fc.endIndex : startIdx;
        const lineLabel = fc.axis === 'row'
          ? (startIdx === endIdx ? `${startIdx + 1}행` : `${startIdx + 1}~${endIdx + 1}행`)
          : (startIdx === endIdx ? `${String.fromCharCode(65 + startIdx)}열` : `${String.fromCharCode(65 + startIdx)}~${String.fromCharCode(65 + endIdx)}열`);
        desc = `${lineLabel} ${dirLabel} 방향 강풍 예고 (3턴 뒤)`;
      } else if (fc && fc.type === 'fog_forest' && fc.area) {
        desc = `${formatCoord(fc.area.minRow, fc.area.minCol)}~${formatCoord(fc.area.maxRow, fc.area.maxCol)} 전장 전체 안개 예고 (3턴 뒤)`;
      } else if (fc && fc.type === 'lava_zone' && Array.isArray(fc.cells)) {
        const areas = Array.isArray(fc.areas) && fc.areas.length > 0 ? fc.areas : (fc.area ? [fc.area] : []);
        const areaLabel = areas.length === 1 ? '3×3 구역 1곳' : `3×3 × ${areas.length}곳`;
        desc = areas.length > 0
          ? `${areaLabel}(${areas.map((a) => `${formatCoord(a.minRow, a.minCol)}~${formatCoord(a.maxRow, a.maxCol)}`).join(', ')}) 용암 분출 예고 (3턴 뒤)`
          : `${fc.cells.map((pt) => formatCoord(pt.r, pt.c)).join(', ')} 용암 분출 예고 (3턴 뒤)`;
      } else if (fc && fc.type === 'treasure_vault') {
        desc = '보너스 ? 상자 2개 투하 예고 (3턴 뒤)';
      }
      soundFX.playMapForecast(me.mapId);
      playedSound = true;
      noticeParts.push(`${mMeta.icon} ${desc}`);
      showGlobalItemBanner({
        theme: 'map',
        kind: 'map',
        icon: mMeta.icon,
        title: `${mMeta.name} 예고!`,
        summary: desc
      });
      if (me.lavaBurnedStone && Number.isInteger(me.lavaBurnedStone.r) && Number.isInteger(me.lavaBurnedStone.c)) {
        const lb = me.lavaBurnedStone;
        if (lb.blocked) {
          spawnBurstParticles(lb.r, lb.c, ['#38BDF8', '#E0F2FE', '#F97316'], 10, 0.85);
          noticeParts.push(`🛡️ 용암 소각 방어 (${formatCoord(lb.r, lb.c)})`);
        } else {
          pushDestroyedStones([lb], 'lava', now);
          spawnBurstParticles(lb.r, lb.c, ['#EF4444', '#F97316', '#FEF08A'], 14, 1.0);
          triggerBoardShake(2.8, 130);
          noticeParts.push(`🌋 용암 소각: ${formatCoord(lb.r, lb.c)} 돌 파괴!`);
        }
      }
      return { playedSound, noticeParts };
    }

    if (me.phase === 'trigger') {
      const durMap = {
        lightning_plain: 900,
        gale_canyon: 700,
        fog_forest: 800,
        lava_zone: 850,
        treasure_vault: 800
      };
      state.mapVfxAnims.push({
        mapId: me.mapId,
        targets: me.targets || [],
        dir: me.dir || 'right',
        area: me.area || null,
        spawned: me.spawned || [],
        bonusItems: me.bonusItems || [],
        startTime: now,
        duration: durMap[me.mapId] || 850
      });
      triggerBoardShake(2.5, 200);

      if (me.mapId === 'lightning_plain') {
        soundFX.playMapLightning();
        playedSound = true;
        if (me.redirectedByRod) {
          showBoardCenterPopup(
            '⚡ 피뢰침 낙뢰 유도!',
            '낙뢰를 피뢰침 주변으로 끌어당겼습니다! (강화: 상대 돌 추가 파괴)',
            'gold',
            { actor: me.redirectedByRod.owner, forceShow: true }
          );
        }
        const destroyed = Array.isArray(me.destroyed) ? me.destroyed : [];
        if (destroyed.length > 0) {
          pushDestroyedStones(destroyed, 'destroy', now);
          for (let i = 0; i < destroyed.length; i++) {
            spawnBurstParticles(destroyed[i].r, destroyed[i].c, ['#38BDF8', '#E0F2FE', '#64748B'], 12, 1.1);
          }
        }
        const prot = Array.isArray(me.protectedCells) ? me.protectedCells.length : 0;
        const msg = `일반 돌 ${destroyed.length}개 파괴${prot > 0 ? ` · 면역 돌 ${prot}개 유지` : ''}`;
        noticeParts.push(`⚡ 번개 평원 · ${msg}`);
      } else if (me.mapId === 'gale_canyon') {
        soundFX.playMapGale();
        playedSound = true;
        const moved = Array.isArray(me.moved) ? me.moved : [];
        if (moved.length > 0) {
          state.stoneMoveAnims.push({
            kind: 'gale',
            axis: me.axis,
            moves: moved.map((mv) => ({ from: mv.from, to: mv.to, stone: mv.stone })),
            startTime: now,
            flyDuration: 520,
            duration: 950
          });
          for (let i = 0; i < moved.length; i++) {
            const mv = moved[i];
            if (mv && mv.to) {
              spawnBurstParticles(mv.to.r, mv.to.c, ['#F59E0B', '#FDE68A', '#FFFBEB'], 6, 0.7);
            }
          }
        }
        const dirLabel = { up: '위(↑)', down: '아래(↓)', left: '왼쪽(←)', right: '오른쪽(→)' }[me.dir] || me.dir;
        const msg = `${dirLabel} 강풍으로 돌 ${moved.length}개 최대 2칸 이동!`;
        noticeParts.push(`💨 ${msg}`);
      } else if (me.mapId === 'fog_forest') {
        soundFX.playMapFog();
        playedSound = true;
        const fogTurns = me.turnsLeft || 6;
        noticeParts.push(`🌫️ 전장 전체 ${fogTurns}턴 안개 생성`);
      } else if (me.mapId === 'lava_zone') {
        soundFX.playMapLava();
        playedSound = true;
        const cnt = Array.isArray(me.spawned) ? me.spawned.length : 0;
        noticeParts.push(`🌋 3×3 구역 용암 ${cnt}칸 생성`);
      } else if (me.mapId === 'treasure_vault') {
        soundFX.playMapTreasure();
        playedSound = true;
        const bonus = Array.isArray(me.bonusItems) ? me.bonusItems : [];
        for (let i = 0; i < bonus.length; i++) {
          state.itemAnims.set(bonus[i].id, { startTime: now, duration: 480 });
          spawnBurstParticles(bonus[i].r, bonus[i].c, ['#FBBF24', '#FDE047', '#FFFFFF'], 10, 0.9);
        }
        noticeParts.push(`✨ 보너스 상자 ${bonus.length}개`);
      }
      if (noticeParts.length > 0) {
        const mMeta = (MAP_META && MAP_META[me.mapId]) || { icon: '🗺️', name: '전장 이벤트' };
        showGlobalItemBanner({
          theme: 'map',
          kind: 'map',
          icon: mMeta.icon,
          title: `${mMeta.name} 발동!`,
          summary: noticeParts[noticeParts.length - 1]
        });
      }
    }

    if (me.lavaBurnedStone && Number.isInteger(me.lavaBurnedStone.r) && Number.isInteger(me.lavaBurnedStone.c)) {
      const lb = me.lavaBurnedStone;
      if (lb.blocked) {
        spawnBurstParticles(lb.r, lb.c, ['#38BDF8', '#E0F2FE', '#F97316'], 10, 0.85);
        noticeParts.push(`🛡️ 용암 소각 방어 (${formatCoord(lb.r, lb.c)})`);
      } else {
        pushDestroyedStones([lb], 'lava', now);
        spawnBurstParticles(lb.r, lb.c, ['#EF4444', '#F97316', '#FEF08A'], 14, 1.0);
        triggerBoardShake(2.8, 130);
        noticeParts.push(`🌋 용암 소각: ${formatCoord(lb.r, lb.c)} 돌 파괴!`);
      }
      if (!playedSound) {
        soundFX.playMapLava();
        playedSound = true;
      }
    }

    return { playedSound, noticeParts };
  }

  const MATCH_HISTORY_LS_KEY = 'omok_match_history_v1';
  const PENDING_STATS_LS_KEY = 'omok_pending_stats_v1';

  function getMatchStatsEndpoint() {
    if (typeof window !== 'undefined' && window.location && window.location.protocol === 'file:') {
      return 'http://localhost:3000/api/match-stats';
    }
    return '/api/match-stats';
  }

  function appendLocalStorageMatch(key, record, maxLen = 500) {
    try {
      const raw = localStorage.getItem(key);
      const arr = raw ? JSON.parse(raw) : [];
      const list = Array.isArray(arr) ? arr : [];
      if (list.some((item) => item && item.id === record.id)) return;
      list.push(record);
      if (list.length > maxLen) {
        list.splice(0, list.length - maxLen);
      }
      localStorage.setItem(key, JSON.stringify(list));
    } catch (_err) {}
  }

  async function flushPendingMatchStats() {
    if (state.isProduction || typeof fetch !== 'function') return;
    let pending = [];
    try {
      const raw = localStorage.getItem(PENDING_STATS_LS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) pending = parsed;
    } catch (_err) {
      return;
    }
    if (pending.length === 0) return;

    try {
      const resp = await fetch(getMatchStatsEndpoint(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ records: pending })
      });
      if (resp && resp.ok) {
        localStorage.removeItem(PENDING_STATS_LS_KEY);
      }
    } catch (_err) {
      // Server offline; keep queued in localStorage for future sync
    }
  }

  async function recordLocalMatchIfNeeded() {
    if (isOnlineMode() || !game || !game.gameOver || typeof game.getMatchSummary !== 'function') return;
    const matchId = game.matchId || `m_local_${game.moveCount}`;
    if (state.recordedMatchIds && state.recordedMatchIds.has(matchId)) return;
    if (state.recordedMatchIds) state.recordedMatchIds.add(matchId);

    const source = isWatchMode() ? 'watch' : (isAIMode() ? 'ai' : 'local');
    const summary = game.getMatchSummary({
      source,
      difficulty: state.difficulty || 'medium'
    });

    appendLocalStorageMatch(MATCH_HISTORY_LS_KEY, summary, 500);
    if (state.isProduction) {
      return;
    }
    if (typeof fetch !== 'function') {
      appendLocalStorageMatch(PENDING_STATS_LS_KEY, summary, 200);
      return;
    }

    try {
      const resp = await fetch(getMatchStatsEndpoint(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ record: summary })
      });
      if (!resp || !resp.ok) {
        appendLocalStorageMatch(PENDING_STATS_LS_KEY, summary, 200);
      } else {
        flushPendingMatchStats();
      }
    } catch (_err) {
      appendLocalStorageMatch(PENDING_STATS_LS_KEY, summary, 200);
    }
  }

  function handleTurnResolution(result, playerBeforeMove, isPlacement) {
    if (isPlacement || result.gameOver) {
      state.overclockBaton = null;
    }
    const spawnedList = result.spawnedItems && result.spawnedItems.length > 0
      ? result.spawnedItems
      : (result.spawnedItem ? [result.spawnedItem] : []);
    if (spawnedList.length > 0) {
      for (let i = 0; i < spawnedList.length; i++) {
        state.itemAnims.set(spawnedList[i].id, {
          startTime: performance.now(),
          duration: 420
        });
      }
      if (!result.shrinkEvent && !result.itemEvent && !result.acquiredItem) {
        soundFX.playItemSpawn();
      }
    }

    const globalBanner = buildLocalGlobalBanner(playerBeforeMove, result, result.pickedItemType);
    if (globalBanner) {
      showGlobalItemBanner(globalBanner);
    }

    const mapFeedback = result.mapEvent ? handleMapEventFeedback(result.mapEvent) : { playedSound: false, noticeParts: [] };
    maybeNotifyShrinkWarning(Boolean(globalBanner || (mapFeedback.noticeParts && mapFeedback.noticeParts.length > 0)));

    if (result.gameOver) {
      const isTestMatch = Boolean(
        (state.masterControl && state.masterControl.enabled) ||
        state.masterControlUsedInMatch
      );
      if (result.winner) {
        if (!isTestMatch) {
          state.scores[result.winner] += 1;
          state.lastScoredWinner = result.winner;
        } else {
          state.lastScoredWinner = null;
        }
        const isHumanLoss = Boolean(
          MODE_META[state.mode] &&
          MODE_META[state.mode].hasAI &&
          !isWatchMode() &&
          result.winner !== state.humanOrder
        );
        if (isHumanLoss) {
          soundFX.playLose();
        } else {
          soundFX.playWin(result.winType === 'double_four');
        }
        const winLine = (game.winningLines && game.winningLines[0]) || game.winningLine;
        spawnWinConfetti(winLine);
      } else {
        state.lastScoredWinner = null;
        soundFX.playDraw();
      }
      state.bannerDismissed = false;
      if (!isTestMatch) {
        recordLocalMatchIfNeeded();
        if (typeof recordPersonalStatsOnGameOver === 'function' && !isWatchMode()) {
          recordPersonalStatsOnGameOver({
            winner: result.winner || null,
            mode: state.mode,
            matchKey: `local:${state.turnToken}:${game.moveCount}`
          });
        }
      }
    } else if (result.awaitingItemTarget) {
      playPromptOpenSound(result);
    } else {
      const notices = [...(mapFeedback.noticeParts || [])];
      let playedSound = Boolean(mapFeedback.playedSound);

      if (Array.isArray(result.traitEvents) && result.traitEvents.length > 0 && PASSIVE_TRAIT_META) {
        for (let i = 0; i < result.traitEvents.length; i++) {
          const te = result.traitEvents[i];
          const tMeta = te ? PASSIVE_TRAIT_META[te.traitId] : null;
          if (!tMeta) continue;
          notices.push(te.summary || `${tMeta.icon} ${tMeta.name} 발동!`);
          if (i === 0 && !globalBanner && !result.shrinkEvent) {
            const tp = te.player || playerBeforeMove;
            showGlobalItemBanner({
              actor: tp,
              actorName: getPlayerNickname(tp),
              itemType: te.traitId,
              itemName: tMeta.name,
              itemIcon: tMeta.icon,
              kind: 'trait',
              theme: 'trait',
              title: `${tMeta.icon} ${getPlayerNickname(tp)} · ${tMeta.name} 발동!`,
              summary: te.summary || tMeta.desc
            });
          }
        }
      }

      if (result.overclockMutations && result.overclockMutations.length > 0) {
        soundFX.playMutantSpawn();
        playedSound = true;
        for (let i = 0; i < result.overclockMutations.length; i++) {
          const mut = result.overclockMutations[i];
          const toMeta = ITEM_META[mut.toType];
          const pName = getPlayerNickname(mut.player);
          if (toMeta) {
            const mutSummary = `${pName} 과부하 폭주 → ${toMeta.icon} ${toMeta.name} 변이!`;
            notices.push(`💥 ${mutSummary}`);
            if (i === 0 && !globalBanner && !result.shrinkEvent) {
              showGlobalItemBanner({ theme: 'expire', kind: 'expire', icon: '💥⚡', title: '⚡ 오버클럭 폭주 변이!', summary: mutSummary });
            }
          }
        }
      }

      if (result.acquiredItem && result.acquiredItem.type) {
        const acqMeta = ITEM_META[result.acquiredItem.type];
        soundFX.playItemAcquire();
        playedSound = true;
        if (acqMeta) {
          if (result.acquiredItem.instantOverclock) {
            notices.push(`💎⚡ ${acqMeta.icon} ${acqMeta.name} 즉시 강화 상태로 보관 완료!`);
          } else if (result.acquiredItem.slot === 'overclock') {
            notices.push(`⚡ ${acqMeta.icon} ${acqMeta.name} 오버클럭 슬롯 진입!`);
          } else {
            notices.push(`${acqMeta.icon} ${acqMeta.name} 보관 완료!`);
          }
        }
      }

      if (result.itemEvent) {
        const ie = result.itemEvent;
        const meta = ITEM_META[ie.type];
        const isStealBurn = Boolean(ie.type === 'steal_item' && ie.detail && ie.detail.burned);
        const isStealBurnOC = Boolean(isStealBurn && ie.overclocked && ie.freeAction);
        if (ie.fizzled && !isStealBurn) {
          notices.push(`${meta.icon} ${meta.name} 사용할 대상 없음`);
        } else {
          playedSound = triggerItemVFXAndSound(ie) || playedSound;
          if (isStealBurnOC) {
            notices.push('⚡ [오버클럭] 🦝 상대 아이템 소각! (차례 유지 · 추가 착수)');
          } else if (isStealBurn) {
            notices.push('🦝 상대 아이템 소각!');
          } else if (ie.type === 'reverse_turn') {
            notices.push('🔄 순서 뒤집기! 진행 순서가 반대로 바뀝니다.');
          } else if (ie.type === 'shockwave') {
            const cnt = ie.detail && ie.detail.pushed ? ie.detail.pushed.length : 0;
            const rad = ie.detail && ie.detail.radius ? ie.detail.radius : 1;
            const leapNote = ie.detail && ie.detail.pushed && ie.detail.pushed.some((p) => p.leaped) ? ' (도약 포함)' : '';
            notices.push(`🌊 충격파(반경 ${rad}칸)! 돌 ${cnt}개 이동${leapNote}`);
          } else if (ie.type === 'line_laser') {
            const d = ie.detail || {};
            const evapCount = d.evaporated ? d.evaporated.length : 0;
            const width = d.width || 1;
            const bTurns = d.burnTurns || LASER_BURN_TURNS;
            notices.push(
              evapCount > 0
                ? `☄️ ${width}줄 직선 레이저! (돌 ${evapCount}개 파괴 · ${bTurns}턴 화염)`
                : `☄️ ${width}줄 직선 레이저 발사! (${bTurns}턴 화염)`
            );
          } else if (ie.type === 'chain_infect') {
            const infCount = ie.detail && ie.detail.infected ? ie.detail.infected.length : 0;
            notices.push(`🦠 연쇄 물들이기 ${infCount}개 변환!`);
          } else if (ie.type === 'swap' && ie.detail && ie.detail.own && ie.detail.opp) {
            const shieldNote = ie.detail.protectedPos ? ` (내 돌 ${ie.detail.protectedPos.turnsLeft}턴 면역)` : '';
            notices.push(`🔀 자리 바꾸기 (${formatCoord(ie.detail.own.r, ie.detail.own.c)} ↔ ${formatCoord(ie.detail.opp.r, ie.detail.opp.c)})${shieldNote} · 이어서 착수!`);
          } else if (ie.type === 'barrier_3x3') {
            const bTurns = (ie.detail && ie.detail.turnsLeft) || BARRIER_TURNS;
            notices.push(`🔒 3×3 구역 ${bTurns}턴 봉인! 이어서 돌을 두세요.`);
          } else if (ie.type === 'temp_shield') {
            const sTurns = (ie.detail && ie.detail.turnsLeft) || SHIELD_STONE_TURNS;
            notices.push(`🛡️ 방패 돌 배치! (${sTurns}턴 면역 · 본인 5목 허용)`);
          } else if (ie.type === 'fake_stone') {
            const d = ie.detail || {};
            const cText = d.maskedCoordsText ? `${d.maskedCoordsText} ` : '';
            notices.push(`🎭 ${cText}동시 배치! (미끼 ${d.count || 1}개 포함 · 좌표 비닉)`);
          } else if (ie.type === 'force_target') {
            const cnt = ie.detail && Array.isArray(ie.detail.targets) ? ie.detail.targets.length : 1;
            notices.push(`🎯 강제 착수 ${cnt}곳 지정! 이어서 돌을 두세요.`);
          } else {
            notices.push(`${meta.icon} ${meta.name} 사용!`);
          }
        }
      }

      if (result.shrinkEvent || (result.expiredTempStones && result.expiredTempStones.length > 0)) {
        const fb = handleShrinkAndExpireFeedback(result.shrinkEvent, result.expiredTempStones);
        if (fb.playedSound) playedSound = true;
        if (fb.noticeParts.length > 0) notices.push(...fb.noticeParts);
      }

      if (result.mutantSpawned) {
        state.mutantAnims.push({
          r: result.mutantSpawned.r,
          c: result.mutantSpawned.c,
          startTime: performance.now(),
          duration: 440
        });
        if (!playedSound) {
          soundFX.playMutantSpawn();
          playedSound = true;
        } else {
          setTimeout(() => soundFX.playMutantSpawn(), 180);
        }
        notices.push('색 바뀌는 돌(↻) 출현!');
      }

      queueTurnResolutionVFX(result);

      if (Array.isArray(result.thunderCloudStrikes) && result.thunderCloudStrikes.length > 0) {
        const tcNow = performance.now();
        for (let i = 0; i < result.thunderCloudStrikes.length; i++) {
          const st = result.thunderCloudStrikes[i];
          const dList = Array.isArray(st.destroyedList) && st.destroyedList.length > 0
            ? st.destroyedList
            : (st.destroyedStone ? [{ r: st.r, c: st.c, stone: st.destroyedStone }] : []);
          if (dList.length > 0) {
            pushDestroyedStones(dList, 'lightning', tcNow);
            for (let j = 0; j < dList.length; j++) {
              spawnBurstParticles(dList[j].r, dList[j].c, ['#2563EB', '#FDE047', '#F8FAFC'], 14, 1.05);
            }
          } else {
            spawnBurstParticles(st.r, st.c, ['#2563EB', '#FDE047', '#F8FAFC'], 12, 0.95);
          }
          if (Array.isArray(st.chainArcs) && st.chainArcs.length > 0) {
            state.mapVfxAnims.push({
              mapId: 'thunder_chain',
              arcs: st.chainArcs,
              overclocked: false,
              startTime: tcNow,
              duration: 580
            });
          }
          notices.push(
            dList.length > 0
              ? `🌩️ ${formatCoord(st.r, st.c)} 먹구름 연쇄 낙뢰! 돌 ${dList.length}개 감전 파괴!`
              : `🌩️ ${formatCoord(st.r, st.c)} 먹구름 낙뢰 발동!`
          );
        }
        triggerBoardShake(4.2, 160);
        soundFX.playMapLightning();
        playedSound = true;
      }

      if (result.bombExplosions && result.bombExplosions.length > 0) {
        for (let i = 0; i < result.bombExplosions.length; i++) {
          const ex = result.bombExplosions[i];
          if (ex.center) {
            spawnBurstParticles(ex.center.r, ex.center.c, ['#D64545', '#F59E0B', '#FDE68A'], 18, 1.25);
          }
          notices.push(`💣 ${formatCoord(ex.center.r, ex.center.c)} 폭탄 ${ex.areaSize}×${ex.areaSize} 자폭! (돌 ${ex.destroyed.length}개 파괴)`);
        }
        const firstEx = result.bombExplosions[0];
        if (!result.shrinkEvent && firstEx && firstEx.center) {
          const bTitle = '💣 폭탄 돌 자폭!';
          const bSummary = `${formatCoord(firstEx.center.r, firstEx.center.c)} ${firstEx.areaSize}×${firstEx.areaSize} 범위 돌 ${firstEx.destroyed.length}개 파괴!`;
          if (!globalBanner) {
            showGlobalItemBanner({ theme: 'shrink', kind: 'shrink', icon: '💣', title: bTitle, summary: bSummary });
          }
        }
        triggerBoardShake(5.0, 180);
        soundFX.playHeavyExplosion();
        playedSound = true;
      }

      if (result.mineExplosion) {
        const mx = result.mineExplosion;
        spawnBurstParticles(mx.r, mx.c, ['#C96A1B', '#D64545', '#FDE68A'], 16, 1.15);
        triggerBoardShake(4.2, 160);
        soundFX.playHeavyExplosion();
        playedSound = true;
        const mMsg = `${formatCoord(mx.r, mx.c)} 투명 지뢰가 터져 돌 ${mx.destroyed ? mx.destroyed.length : 1}개가 폭파되었습니다!`;
        if (!result.shrinkEvent && !globalBanner) {
          showGlobalItemBanner({ theme: 'shrink', kind: 'shrink', icon: '🧨', title: '🧨 투명 지뢰 폭발!', summary: mMsg });
        }
        notices.push(`🧨 ${formatCoord(mx.r, mx.c)} 투명 지뢰 폭발! 돌 ${mx.destroyed ? mx.destroyed.length : 1}개 폭파!`);
      }

      triggerDelayedHazardCenterPopups(result);

      if (processSpecialCombatEvents(result, notices, globalBanner, false)) {
        playedSound = true;
      }

      if (!playedSound) {
        if (result.spawnedItem) {
          soundFX.playItemSpawn();
        } else if (isPlacement) {
          soundFX.playStone(playerBeforeMove);
        }
      }

      if (notices.length > 0) {
        showTransientNotice(notices.join(' · '));
      }
      notifyOverclockReadySoundIfNeeded();
    }

    const prevWasMyLocalTurn = Boolean(state.wasMyLocalAITurn);
    const nowIsMyLocalTurn = !isOnlineMode() && isMyDedicatedTurn();
    state.wasMyLocalAITurn = nowIsMyLocalTurn;
    if (
      isAIMode() &&
      !result.gameOver &&
      !prevWasMyLocalTurn &&
      nowIsMyLocalTurn &&
      playerBeforeMove !== state.humanOrder
    ) {
      setTimeout(() => {
        if (!game.gameOver && !isOnlineMode() && isMyDedicatedTurn()) {
          soundFX.playTurnStart();
        }
      }, 180);
    }

    updateUI();
    requestRender();
    scheduleAITurnIfNeeded();
  }

  let pendingFallbackTimerId = null;

  function setPendingOnlineAction(active) {
    if (pendingFallbackTimerId !== null) {
      clearTimeout(pendingFallbackTimerId);
      pendingFallbackTimerId = null;
    }
    state.isPending = Boolean(active);
    if (state.isPending) {
      pendingFallbackTimerId = setTimeout(() => {
        pendingFallbackTimerId = null;
        if (state.isPending) {
          state.isPending = false;
          updateUI();
        }
      }, 5000);
    }
  }

  function disconnectOnlineSocket() {
    stopTurnTimer();
    setPendingOnlineAction(false);
    if (state.online.socket) {
      try {
        state.online.socket.disconnect();
      } catch (_err) {}
      state.online.socket = null;
    }
    state.online.connected = false;
    state.online.joined = false;
    state.online.myColor = null;
    state.online.isHost = false;
    state.online.roomCode = '';
    state.online.isPublic = true;
    state.online.pendingAction = null;
    state.online.room = null;
    state.online.personalAlerts = { forced: null, defense: null };
    state.online.lastProcessedSeq = 0;
    state.online.wasMyOnlineTurn = false;
    if (typeof syncLobbyOnlineConnectionUI === 'function') syncLobbyOnlineConnectionUI();
  }

  function clearTransientBoardAnims() {
    state.stoneAnim = null;
    state.multiStoneAnims = [];
    state.rippleAnims = [];
    state.convertWaveAnims = [];
    state.stoneMoveAnims = [];
    state.colorMorphAnims = [];
    state.colorAreaAnims = [];
    state.explosionAnims = [];
    state.destroyedStoneAnims = [];
    state.calamityStrikeAnims = [];
    state.deployAnims = [];
    state.jokerAnims = [];
    state.mutantAnims = [];
    state.itemAnims.clear();
    state.shockwaveAnim = null;
    state.swapAnim = null;
    state.destroyAnim = null;
    state.barrierAnim = null;
    state.reverseAnim = null;
    state.particles = [];
    state.itemShockwaves = [];
    state.boardShakeUntil = 0;
    state.boardShakeDuration = 120;
    state.boardShakeAmp = 0;
    state.gearAnim = null;
    state.laserAnim = null;
    state.infectAnim = null;
    state.overclockFlashUntil = 0;
    state.overclockPulseAnims = [];
    state.overclockBaton = null;
    state.hoverLaserAxis = null;
    state.hoverGustAxis = null;
    state.hoverGustDir = null;
    state.hoverIceDir = null;
    state.shrinkFlashUntil = 0;
    state.lastShrunkSide = null;
    state.mapVfxAnims = [];
    state.fogRevealAnims = [];
    state.smokeCloakAnims = [];
    state.iceTrailAnims = [];
    state.fakeMaterializeAnims = [];
    state.combatVfxAnims = [];
    state.slashAnims = [];
    state.dicePillarAnims = [];
    state.centerCalloutAnim = null;
    state.lastShrinkWarnKey = '';
    hideGlobalItemBanner();
    hideBoardCenterPopup();
  }

  function applyServerState(payload) {
    if (!payload) return;
    setPendingOnlineAction(false);
    const prevWasMyTurn = Boolean(state.online.wasMyOnlineTurn);

    state.online.myColor = payload.viewerColor !== undefined ? payload.viewerColor : null;
    state.online.isHost = Boolean(payload.isHost);
    state.online.room = payload.room || null;
    state.online.personalAlerts = payload.personalAlerts || { forced: null, defense: null };

    if (payload.room) {
      if (typeof payload.room.serverNow === 'number') {
        state.serverClockOffsetMs = payload.room.serverNow - Date.now();
      }
      const nextDeadline = typeof payload.room.turnDeadline === 'number'
        ? payload.room.turnDeadline
        : null;
      if (nextDeadline !== state.turnDeadlineMs) {
        state.lastTimerTickSec = null;
      }
      state.turnDeadlineMs = nextDeadline;
      state.turnDurationMs =
        typeof payload.room.turnDurationMs === 'number' && payload.room.turnDurationMs > 0
          ? payload.room.turnDurationMs
          : DEFAULT_TURN_MS;
    } else {
      state.turnDeadlineMs = null;
      state.turnDurationMs = DEFAULT_TURN_MS;
      state.lastTimerTickSec = null;
    }

    if (payload.room && payload.room.scores) {
      state.scores[BLACK] = payload.room.scores[BLACK] || 0;
      state.scores[WHITE] = payload.room.scores[WHITE] || 0;
      state.scores[BLUE] = payload.room.scores[BLUE] || 0;
    }
    if (payload.room && payload.room.difficulty) {
      state.difficulty = payload.room.difficulty;
      dom.difficultySelect.value = payload.room.difficulty;
    }
    if (payload.room && payload.room.mapOption && MAP_SELECT_IDS && MAP_SELECT_IDS.includes(payload.room.mapOption)) {
      state.mapOption = payload.room.mapOption;
    }
    if (payload.room && payload.room.traitsEnabled !== undefined) {
      state.traitsEnabled = Boolean(payload.room.traitsEnabled);
    }

    state.online.cardDraw = (payload.room && payload.room.phase === 'card_draw')
      ? (payload.room.cardDraw || null)
      : null;

    if (payload.gameState) {
      const prevBoardSize = game.boardSize;
      game.restoreState(payload.gameState);
      if (game.boardSize !== prevBoardSize) {
        resizeCanvas();
      }
      bumpBoardVersion();
    }

    const nowIsMyTurn = Boolean(
      state.online.joined &&
      state.online.myColor &&
      state.online.room &&
      state.online.room.phase === 'playing' &&
      !game.gameOver &&
      !game.pendingItem &&
      game.currentPlayer === state.online.myColor
    );
    state.online.wasMyOnlineTurn = nowIsMyTurn;

    const ev = payload.lastEvent;
    if (ev && typeof ev.seq === 'number' && ev.seq > state.online.lastProcessedSeq) {
      state.online.lastProcessedSeq = ev.seq;

      if (ev.type === 'card_draw_start') {
        clearTransientBoardAnims();
        state.hoverCell = null;
        state.touchPreviewCell = null;
        state.alkkagiSlingshot = null;
        state.mobileSelectedSlot = null;
        state.noticeText = '';
        state.bannerDismissed = true;
        hideGlobalItemBanner();
        hideReverseTurnOverlay();
        soundFX.playStepSelect();
      } else if (ev.type === 'card_draw_pick') {
        soundFX.playStepSelect();
      } else if (ev.type === 'card_draw_reveal') {
        soundFX.playOverclockReady();
      } else if (ev.type === 'game_start' || ev.type === 'back_to_lobby') {
        clearTransientBoardAnims();
        state.hoverCell = null;
        state.touchPreviewCell = null;
        state.alkkagiSlingshot = null;
        state.mobileSelectedSlot = null;
        state.mobileInspectedTrait = null;
        state.noticeText = '';
        state.bannerDismissed = false;
        state.lastAlertSoundKey = '';
        state.lastNotifiedOverclockKey = '';
        state.online.wasMyOnlineTurn = nowIsMyTurn;
        hideGlobalItemBanner();
        hideReverseTurnOverlay();
        if (ev.type === 'game_start') {
          soundFX.playGameStart();
        }
      } else if (ev.type === 'player_reclaim') {
        showTransientNotice(`🔄 ${ev.nickname || '플레이어'}님이 재접속하여 플레이에 복귀했습니다.`);
      } else if (ev.type === 'leave') {
        if (ev.hostChanged && ev.newHostNickname) {
          showTransientNotice(`👑 방장 권한이 ${ev.newHostNickname}님에게 자동 위임되었습니다.`);
        }
      } else if (ev.type === 'item_cancel') {
        hideGlobalItemBanner();
        soundFX.playUndo();
      } else if (ev.type === 'item_transfer') {
        soundFX.playOverclockInsert();
      } else if (ev.type === 'item_step') {
        if (Array.isArray(ev.intermediateMoves) && ev.intermediateMoves.length > 0) {
          const now = performance.now();
          state.stoneMoveAnims.push({
            kind: 'telekinesis',
            center: ev.intermediateCenter || null,
            overclocked: true,
            moves: ev.intermediateMoves,
            startTime: now,
            flyDuration: 620,
            duration: 1850
          });
          if (ev.intermediateCenter) {
            spawnBurstParticles(ev.intermediateCenter.r, ev.intermediateCenter.c, ['#7C3AED', '#A78BFA', '#FDE047'], 18, 1.1);
          }
          triggerBoardShake(3.6, 150);
          soundFX.playCataclysmSwap();
        } else {
          if (ev.globalItemBanner) showGlobalItemBanner(ev.globalItemBanner);
          soundFX.playStepSelect();
        }
      } else if (ev.type === 'move' || ev.type === 'item_apply' || ev.type === 'item_activate') {
        if (ev.isPlacement || ev.gameOver) {
          state.overclockBaton = null;
        }
        const spawnedList = ev.spawnedItems && ev.spawnedItems.length > 0
          ? ev.spawnedItems
          : (ev.spawnedItem ? [ev.spawnedItem] : []);
        for (let i = 0; i < spawnedList.length; i++) {
          state.itemAnims.set(spawnedList[i].id, {
            startTime: performance.now(),
            duration: 420
          });
        }
        if (ev.globalItemBanner) {
          showGlobalItemBanner(ev.globalItemBanner);
        }

        if (ev.isPlacement && ev.move && ev.move.r >= 0 && ev.move.c >= 0 && !ev.move.fogHidden) {
          triggerStoneAnimation(ev.move.r, ev.move.c, ev.actor);
        } else if (
          ev.itemEvent &&
          ev.itemEvent.detail &&
          (ev.itemEvent.type === 'destroy_place' ||
            ev.itemEvent.type === 'temp_shield')
        ) {
          triggerStoneAnimation(ev.itemEvent.detail.r, ev.itemEvent.detail.c, ev.actor);
        }

        let playedSound = false;
        if (Array.isArray(ev.traitEvents) && ev.traitEvents.length > 0 && PASSIVE_TRAIT_META) {
          const te = ev.traitEvents[0];
          const tMeta = te ? PASSIVE_TRAIT_META[te.traitId] : null;
          if (tMeta) {
            showTransientNotice(te.summary || `${tMeta.icon} ${tMeta.name} 발동!`);
            if (!ev.globalItemBanner && !ev.shrinkEvent) {
              const tp = te.player || ev.actor;
              showGlobalItemBanner({
                actor: tp,
                actorName: getPlayerNickname(tp),
                itemType: te.traitId,
                itemName: tMeta.name,
                itemIcon: tMeta.icon,
                kind: 'trait',
                theme: 'trait',
                title: `${tMeta.icon} ${getPlayerNickname(tp)} · ${tMeta.name} 발동!`,
                summary: te.summary || tMeta.desc
              });
            }
          }
        }
        if (ev.overclockMutations && ev.overclockMutations.length > 0) {
          soundFX.playMutantSpawn();
          playedSound = true;
          const mut = ev.overclockMutations[0];
          const toMeta = ITEM_META[mut.toType];
          if (toMeta) {
            const mutSummary = `${getPlayerNickname(mut.player)} 과부하 폭주 → ${toMeta.icon} ${toMeta.name} 변이!`;
            showTransientNotice(`💥 ${mutSummary}`);
            if (!ev.globalItemBanner && !ev.shrinkEvent) {
              showGlobalItemBanner({ theme: 'expire', kind: 'expire', icon: '💥⚡', title: '⚡ 오버클럭 폭주 변이!', summary: mutSummary });
            }
          }
        }
        if (ev.acquiredItem && ev.acquiredItem.type) {
          soundFX.playItemAcquire();
          playedSound = true;
        }
        const isEvStealBurn = Boolean(
          ev.itemEvent &&
          ev.itemEvent.type === 'steal_item' &&
          ev.itemEvent.detail &&
          ev.itemEvent.detail.burned
        );
        if (ev.itemEvent && (!ev.itemEvent.fizzled || isEvStealBurn)) {
          playedSound = triggerItemVFXAndSound(ev.itemEvent) || playedSound;
        }
        queueTurnResolutionVFX(ev);

        if (Array.isArray(ev.thunderCloudStrikes) && ev.thunderCloudStrikes.length > 0) {
          const tcNow = performance.now();
          for (let i = 0; i < ev.thunderCloudStrikes.length; i++) {
            const st = ev.thunderCloudStrikes[i];
            const dList = Array.isArray(st.destroyedList) && st.destroyedList.length > 0
              ? st.destroyedList
              : (st.destroyedStone ? [{ r: st.r, c: st.c, stone: st.destroyedStone }] : []);
            if (dList.length > 0) {
              pushDestroyedStones(dList, 'lightning', tcNow);
              for (let j = 0; j < dList.length; j++) {
                spawnBurstParticles(dList[j].r, dList[j].c, ['#2563EB', '#FDE047', '#F8FAFC'], 14, 1.05);
              }
            } else {
              spawnBurstParticles(st.r, st.c, ['#2563EB', '#FDE047', '#F8FAFC'], 12, 0.95);
            }
            if (Array.isArray(st.chainArcs) && st.chainArcs.length > 0) {
              state.mapVfxAnims.push({
                mapId: 'thunder_chain',
                arcs: st.chainArcs,
                overclocked: false,
                startTime: tcNow,
                duration: 580
              });
            }
            showTransientNotice(
              dList.length > 0
                ? `🌩️ ${formatCoord(st.r, st.c)} 먹구름 연쇄 낙뢰! 돌 ${dList.length}개 감전 파괴!`
                : `🌩️ ${formatCoord(st.r, st.c)} 먹구름 낙뢰 발동!`
            );
          }
          triggerBoardShake(4.2, 160);
          soundFX.playMapLightning();
          playedSound = true;
        }

        if (ev.bombExplosions && ev.bombExplosions.length > 0) {
          for (let i = 0; i < ev.bombExplosions.length; i++) {
            const ex = ev.bombExplosions[i];
            if (ex.center) {
              spawnBurstParticles(ex.center.r, ex.center.c, ['#D64545', '#F59E0B', '#FDE68A'], 18, 1.25);
            }
          }
          triggerBoardShake(5.0, 180);
          soundFX.playHeavyExplosion();
          playedSound = true;
          const firstEx = ev.bombExplosions[0];
          const bTitle = '💣 폭탄 돌 자폭!';
          const bDesc = `${formatCoord(firstEx.center.r, firstEx.center.c)} ${firstEx.areaSize}×${firstEx.areaSize} 범위 돌 ${firstEx.destroyed.length}개 파괴!`;
          showTransientNotice(`💣 ${formatCoord(firstEx.center.r, firstEx.center.c)} 폭탄 자폭! 돌 ${firstEx.destroyed.length}개 파괴!`);
          if (!ev.shrinkEvent && !ev.globalItemBanner) {
            showGlobalItemBanner({ theme: 'shrink', kind: 'shrink', icon: '💣', title: bTitle, summary: bDesc });
          }
        }
        if (ev.mineExplosion) {
          const mx = ev.mineExplosion;
          spawnBurstParticles(mx.r, mx.c, ['#C96A1B', '#D64545', '#FDE68A'], 16, 1.15);
          triggerBoardShake(4.2, 160);
          soundFX.playHeavyExplosion();
          playedSound = true;
          const mDesc = `${formatCoord(mx.r, mx.c)} 투명 지뢰 폭발! 돌 ${mx.destroyed ? mx.destroyed.length : 1}개 폭파!`;
          showTransientNotice(`🧨 ${mDesc}`);
          if (!ev.shrinkEvent && !ev.globalItemBanner) {
            showGlobalItemBanner({ theme: 'shrink', kind: 'shrink', icon: '🧨', title: '🧨 투명 지뢰 폭발!', summary: mDesc });
          }
        }

        triggerDelayedHazardCenterPopups(ev);

        if (processSpecialCombatEvents(ev, null, ev.globalItemBanner, true)) {
          playedSound = true;
        }

        if (ev.shrinkEvent || (ev.expiredTempStones && ev.expiredTempStones.length > 0)) {
          const fb = handleShrinkAndExpireFeedback(ev.shrinkEvent, ev.expiredTempStones);
          if (fb.playedSound) playedSound = true;
        }
        if (ev.mapEvent) {
          const mfb = handleMapEventFeedback(ev.mapEvent);
          if (mfb.playedSound) playedSound = true;
        }

        if (ev.mutantSpawned) {
          state.mutantAnims.push({
            r: ev.mutantSpawned.r,
            c: ev.mutantSpawned.c,
            startTime: performance.now(),
            duration: 440
          });
          if (!playedSound) {
            soundFX.playMutantSpawn();
            playedSound = true;
          } else {
            setTimeout(() => soundFX.playMutantSpawn(), 180);
          }
        }

        if (ev.timeoutAiReplaced && ev.timeoutAiReplaced.nickname) {
          showTransientNotice(`🤖 ${ev.timeoutAiReplaced.nickname}님 연속 2회 시간 초과로 AI 봇 자동 대행으로 전환되었습니다.`);
        }

        if (ev.gameOver) {
          state.bannerDismissed = false;
          if (typeof recordPersonalStatsOnGameOver === 'function' && state.online.myColor !== null) {
            recordPersonalStatsOnGameOver({
              winner: ev.winner || null,
              mode: 'online3',
              matchKey: `online:${state.online.roomCode || 'room'}:${ev.seq}`
            });
          }
          if (ev.winner) {
            const isOnlineLoss = state.online.myColor !== null && ev.winner !== state.online.myColor;
            if (isOnlineLoss) {
              soundFX.playLose();
            } else {
              soundFX.playWin(ev.winType === 'double_four');
            }
            const winLine = (game.winningLines && game.winningLines[0]) || game.winningLine;
            spawnWinConfetti(winLine);
          } else {
            soundFX.playDraw();
          }
        } else if (ev.awaitingItemTarget) {
          playPromptOpenSound({ pendingItem: game.pendingItem });
        } else if (!playedSound) {
          const lastLogEntry = Array.isArray(game.logs) && game.logs.length > 0 ? game.logs[game.logs.length - 1] : null;
          if (lastLogEntry && typeof lastLogEntry.text === 'string' && lastLogEntry.text.includes('시간 초과!')) {
            soundFX.playTimeoutPenalty();
          } else if (ev.spawnedItem) {
            soundFX.playItemSpawn();
          } else if (ev.isPlacement) {
            soundFX.playStone(ev.actor);
          }
        }

        if (!ev.gameOver && !ev.awaitingItemTarget) {
          notifyOverclockReadySoundIfNeeded();
          maybeNotifyShrinkWarning(Boolean(ev.globalItemBanner || ev.shrinkEvent || ev.mapEvent || (Array.isArray(ev.traitEvents) && ev.traitEvents.length > 0)));
        }

        if (!ev.gameOver && !prevWasMyTurn && nowIsMyTurn && ev.actor !== state.online.myColor) {
          setTimeout(() => {
            if (!game.gameOver && state.online.wasMyOnlineTurn) {
              soundFX.playTurnStart();
            }
          }, 180);
        }
      }
    }

    syncCardDrawOverlay();
    updateUI();
    requestRender();
  }

  function connectOnlineSocket() {
    if (typeof window.io !== 'function') {
      state.online.pendingAction = null;
      if (typeof syncLobbyOnlineConnectionUI === 'function') syncLobbyOnlineConnectionUI();
      if (typeof setLobbyOnlineError === 'function') {
        setLobbyOnlineError('Socket.IO 클라이언트를 불러오지 못했습니다. node server.js(http://localhost:3000)로 접속하세요.');
      }
      if (dom.joinErrorText) {
        dom.joinErrorText.textContent = 'Socket.IO 클라이언트를 불러오지 못했습니다. node server.js(http://localhost:3000)로 접속하세요.';
        dom.joinErrorText.classList.remove('hidden');
      }
      return;
    }

    if (state.online.socket) {
      if (!state.online.socket.connected) {
        state.online.socket.connect();
      } else if (state.startLobbyOpen) {
        state.online.socket.emit('list_rooms');
      }
      if (typeof syncLobbyOnlineConnectionUI === 'function') syncLobbyOnlineConnectionUI();
      updateUI();
      return;
    }

    const sock = window.io();
    state.online.socket = sock;

    sock.on('connect', () => {
      state.online.connected = true;
      state.online.joined = false;
      state.online.myColor = null;
      state.online.isHost = false;
      setPendingOnlineAction(false);
      if (typeof syncLobbyOnlineConnectionUI === 'function') syncLobbyOnlineConnectionUI();
      sock.emit('list_rooms');
      if (state.online.pendingAction) {
        const pending = state.online.pendingAction;
        state.online.pendingAction = null;
        sock.emit(pending.event, pending.payload);
      }
      updateUI();
    });

    sock.on('disconnect', () => {
      state.online.connected = false;
      state.online.joined = false;
      state.online.myColor = null;
      state.online.isHost = false;
      state.online.roomCode = '';
      stopTurnTimer();
      setPendingOnlineAction(false);
      if (typeof syncLobbyOnlineConnectionUI === 'function') syncLobbyOnlineConnectionUI();
      updateUI();
    });

    sock.on('rooms_update', (data = {}) => {
      state.online.publicRooms = Array.isArray(data.rooms) ? data.rooms : [];
      if (typeof data.waitingPublicCount === 'number') {
        state.online.waitingPublicCount = data.waitingPublicCount;
      }
      if (typeof data.maxWaitingPublicRooms === 'number' && data.maxWaitingPublicRooms > 0) {
        state.online.maxWaitingPublicRooms = data.maxWaitingPublicRooms;
      }
      if (typeof renderLobbyPublicRooms === 'function') {
        renderLobbyPublicRooms();
      }
    });

    sock.on('room_expired', (data = {}) => {
      const msg = data.message || '대기 상태로 10분 이상 게임이 시작되지 않아 방이 자동 정리되었습니다.';
      state.online.joined = false;
      state.online.roomCode = '';
      state.online.isPublic = true;
      state.online.myColor = null;
      state.online.isHost = false;
      state.online.room = null;
      state.online.lastProcessedSeq = 0;
      state.online.wasMyOnlineTurn = false;
      stopTurnTimer();
      setPendingOnlineAction(false);
      if (typeof openStartLobby === 'function') {
        openStartLobby();
      }
      if (typeof setLobbyOnlineError === 'function') {
        setLobbyOnlineError(msg);
      }
      showTransientNotice(msg);
    });

    sock.on('left_room', () => {
      state.online.joined = false;
      state.online.roomCode = '';
      state.online.isPublic = true;
      state.online.myColor = null;
      state.online.isHost = false;
      state.online.room = null;
      state.online.lastProcessedSeq = 0;
      state.online.wasMyOnlineTurn = false;
      stopTurnTimer();
      setPendingOnlineAction(false);
      updateUI();
    });

    sock.on('join_accepted', (data = {}) => {
      state.online.joined = true;
      state.online.nickname = data.nickname || state.online.nickname;
      state.online.myColor = data.assignedColor !== undefined ? data.assignedColor : null;
      state.online.roomCode = data.roomCode || state.online.roomCode || '';
      state.online.isPublic = data.isPublic !== undefined ? Boolean(data.isPublic) : true;
      state.mode = 'online3';
      if (dom.modeSelect) dom.modeSelect.value = 'online3';
      setPendingOnlineAction(false);
      if (typeof setLobbyOnlineError === 'function') setLobbyOnlineError('');
      if (dom.joinErrorText) dom.joinErrorText.classList.add('hidden');
      try {
        if (state.online.nickname) localStorage.setItem('omok_nickname', state.online.nickname);
      } catch (_err) {}
      if (Array.isArray(data.chatHistory)) {
        state.chatMessages = data.chatHistory.slice(-80);
        state.chatUnreadCount = 0;
        applyRightPanelTabUI();
        renderChatMessages();
      }
      if (typeof closeStartLobby === 'function' && state.startLobbyOpen) {
        closeStartLobby();
      }
      if (data.reclaimed) {
        showTransientNotice('🔄 AI 대리를 해제하고 내 자리로 복귀했습니다!');
      } else if (data.nicknameNotice) {
        showTransientNotice(data.nicknameNotice);
      }
      resizeCanvas();
      updateUI();
      requestRender();
    });

    sock.on('chat_message', (msg) => {
      if (!isOnlineMode()) return;
      pushIncomingChatMessage(msg);
    });

    sock.on('state_update', (payload) => {
      if (!isOnlineMode()) return;
      applyServerState(payload);
    });

    sock.on('action_error', (err = {}) => {
      setPendingOnlineAction(false);
      soundFX.playForbidden();
      const msg = err.message || '요청을 처리할 수 없습니다.';
      if (state.startLobbyOpen && typeof setLobbyOnlineError === 'function') {
        setLobbyOnlineError(msg);
      } else if (!state.online.joined && dom.joinErrorText) {
        dom.joinErrorText.textContent = msg;
        dom.joinErrorText.classList.remove('hidden');
      } else {
        showTransientNotice(msg);
      }
    });
  }

  function emitOnlineRematch() {
    if (!isOnlineMode() || !state.online.socket || !state.online.joined) return;
    if (!state.online.isHost) {
      soundFX.playForbidden();
      showTransientNotice('호스트만 재대국을 시작할 수 있습니다.');
      return;
    }
    state.online.socket.emit('restart_online_game');
  }

  function commitMove(r, c) {
    state.touchPreviewCell = null;
    state.alkkagiSlingshot = null;
    if (isOnlineMode()) {
      if (!isHumanTurn() || !state.online.socket) return { ok: false, reason: 'not_your_turn' };
      setPendingOnlineAction(true);
      state.hoverCell = null;
      state.noticeText = '';
      state.online.socket.emit('place_stone', { r, c });
      updateUI();
      return { ok: true, pending: true };
    }

    const playerBeforeMove = game.currentPlayer;
    const elapsedSec = typeof state.localTurnStartedAt === 'number'
      ? Math.max(0, (Date.now() - state.localTurnStartedAt) / 1000)
      : null;
    const result = game.placeStone(r, c, { elapsedSec });
    if (!result.ok) {
      return result;
    }

    bumpBoardVersion();
    state.hoverCell = null;
    state.touchPreviewCell = null;
    state.alkkagiSlingshot = null;
    state.mobileSelectedSlot = null;
    state.mobileInspectedTrait = null;
    state.noticeText = '';
    if (game.gameOver || !isFogCellHiddenForViewer(r, c)) {
      triggerStoneAnimation(r, c, playerBeforeMove);
    }
    handleTurnResolution(result, playerBeforeMove, true);
    return result;
  }

  function commitBonusPlacement(r, c) {
    if (!game.pendingBonusPlacements) return { ok: false, reason: 'no_bonus_placement' };
    state.touchPreviewCell = null;
    if (isOnlineMode()) {
      if (!isHumanTurn() || !state.online.socket) return { ok: false, reason: 'not_your_turn' };
      setPendingOnlineAction(true);
      state.hoverCell = null;
      state.noticeText = '';
      state.online.socket.emit('place_bonus_stone', { r, c });
      updateUI();
      return { ok: true, pending: true };
    }
    const actor = game.pendingBonusPlacements.player;
    const result = game.applyBonusPlacement(r, c);
    if (!result.ok) {
      soundFX.playForbidden();
      showTransientNotice('안전지대 내 유효한 빈칸을 선택하세요.');
      return result;
    }
    bumpBoardVersion();
    state.hoverCell = null;
    state.touchPreviewCell = null;
    state.alkkagiSlingshot = null;
    state.mobileSelectedSlot = null;
    state.mobileInspectedTrait = null;
    state.noticeText = '';
    handleTurnResolution(result, actor, false);
    return result;
  }

  function commitPendingStep(payload) {
    if (!game.pendingItem) return { ok: false, reason: 'no_pending_item' };
    state.touchPreviewCell = null;

    if (isOnlineMode()) {
      if (!isHumanTurn() || !state.online.socket) return { ok: false, reason: 'not_caster' };
      setPendingOnlineAction(true);
      state.hoverCell = null;
      state.hoverLaserAxis = null;
      state.hoverGustAxis = null;
      state.hoverGustDir = null;
      state.noticeText = '';
      state.online.socket.emit('select_item_step', payload);
      updateUI();
      return { ok: true, pending: true };
    }

    const actor = game.pendingItem.player;
    const prevFakeLen = Array.isArray(game.pendingItem.selectedFakeCells) ? game.pendingItem.selectedFakeCells.length : 0;
    const prevTeleLen = Array.isArray(game.pendingItem.telekinesisMoves) ? game.pendingItem.telekinesisMoves.length : 0;
    const res = game.selectPendingStep(payload);
    if (!res.ok) {
      soundFX.playForbidden();
      showTransientNotice('유효한 대상 또는 옵션을 선택하세요.');
      return res;
    }

    bumpBoardVersion();
    state.hoverCell = null;
    state.hoverLaserAxis = null;
    state.noticeText = '';
    if (res.awaitingItemTarget === false || res.itemEvent || res.gameOver) {
      handleTurnResolution(res, actor, false);
    } else {
      if (Array.isArray(res.intermediateMoves) && res.intermediateMoves.length > 0) {
        const now = performance.now();
        state.stoneMoveAnims.push({
          kind: 'telekinesis',
          center: res.intermediateCenter || null,
          overclocked: true,
          moves: res.intermediateMoves,
          startTime: now,
          flyDuration: 620,
          duration: 1850
        });
        if (res.intermediateCenter) {
          spawnBurstParticles(res.intermediateCenter.r, res.intermediateCenter.c, ['#7C3AED', '#A78BFA', '#FDE047'], 18, 1.1);
        }
        triggerBoardShake(3.6, 150);
        soundFX.playCataclysmSwap();
      } else if (res.pickedItemType) {
        const banner = buildLocalGlobalBanner(actor, res, res.pickedItemType);
        if (banner) showGlobalItemBanner(banner);
        playPromptOpenSound(res);
      } else {
        const nextPi = res.pendingItem;
        const nextFakeLen = nextPi && Array.isArray(nextPi.selectedFakeCells) ? nextPi.selectedFakeCells.length : 0;
        const nextTeleLen = nextPi && Array.isArray(nextPi.telekinesisMoves) ? nextPi.telekinesisMoves.length : 0;
        const rewound =
          Boolean(payload && (payload.deselect || payload.undoMove || payload.backToAxis)) ||
          nextFakeLen < prevFakeLen ||
          nextTeleLen < prevTeleLen;
        if (rewound) {
          soundFX.playUndo();
        } else {
          soundFX.playStepSelect();
        }
      }
      updateUI();
      requestRender();
    }
    return res;
  }

  function commitPendingItem(action) {
    if (!game.pendingItem) return { ok: false, reason: 'no_pending_item' };
    state.touchPreviewCell = null;
    state.alkkagiSlingshot = null;

    if (isOnlineMode()) {
      if (!isHumanTurn() || !state.online.socket) return { ok: false, reason: 'not_caster' };
      setPendingOnlineAction(true);
      state.hoverCell = null;
      state.hoverLaserAxis = null;
      state.hoverGustAxis = null;
      state.hoverGustDir = null;
      state.noticeText = '';
      state.online.socket.emit('apply_item', action);
      updateUI();
      return { ok: true, pending: true };
    }

    const actor = game.pendingItem.player;
    const result = game.applyPendingItem(action);
    if (!result.ok) {
      return result;
    }

    bumpBoardVersion();
    state.hoverCell = null;
    state.hoverLaserAxis = null;
    state.noticeText = '';
    if (result.awaitingItemTarget) {
      const banner = buildLocalGlobalBanner(actor, result, result.pickedItemType);
      if (banner) showGlobalItemBanner(banner);
      playPromptOpenSound(result);
      updateUI();
      requestRender();
      scheduleAITurnIfNeeded();
      return result;
    }
    if (
      result.itemEvent &&
      result.itemEvent.detail &&
      (result.itemEvent.type === 'destroy_place' ||
        result.itemEvent.type === 'temp_shield' ||
        result.itemEvent.type === 'bomb_stone')
    ) {
      triggerStoneAnimation(result.itemEvent.detail.r, result.itemEvent.detail.c, actor);
    }
    handleTurnResolution(result, actor, false);
    return result;
  }

  function activateHeldItemAction(slot = 'normal') {
    if (!isHumanTurn() || game.pendingItem || game.pendingBonusPlacements) return;
    state.touchPreviewCell = null;
    state.alkkagiSlingshot = null;
    state.mobileSelectedSlot = null;
    const sourceSlot = slot === 'overclock' ? 'overclock' : 'normal';
    if (isOnlineMode()) {
      if (!state.online.socket) return;
      setPendingOnlineAction(true);
      state.online.socket.emit('activate_held_item', { slot: sourceSlot });
      updateUI();
      return;
    }

    const activePlayer = game.currentPlayer;
    const res = game.activateHeldItem(activePlayer, sourceSlot);
    if (!res.ok) {
      soundFX.playForbidden();
      const msgMap = {
        no_held_item: sourceSlot === 'overclock' ? '오버클럭 슬롯에 보관 중인 아이템이 없습니다.' : '보관 중인 아이템이 없습니다.',
        no_valid_targets: '지금은 사용할 수 있는 대상 칸이 없습니다.',
        no_fog_hidden_stones: '현재 안개·연막 속에 숨겨진 상대 돌이 없습니다.',
        no_lava_tiles: '현재 판 위에 식힐 용암 타일이 없습니다.',
        no_board_items: '현재 판 위에 획득할 ? 상자가 없습니다.',
        no_duplicable_item: '반대 슬롯에 복제할 수 있는 비신화 아이템이 없습니다.',
        no_revive_targets: '최근 6턴 이내에 사라져 되살릴 수 있는 내 돌 흔적이 없습니다.',
        no_defense_targets: '현재 판 위에 파쇄할 방어·보호 효과가 없습니다.',
        no_chain_targets: '사슬로 묶을 상대 일반 돌이 2개 이상 필요합니다.',
        no_ice_slide_targets: '미끄러뜨릴 수 있는 돌이 없습니다.',
        not_enough_own_stones: '안전지대 내 조건을 충족하는 내 일반 돌이 부족합니다.',
        pending_bonus_placement: '보너스 지정 착수를 먼저 완료해야 합니다.'
      };
      showTransientNotice(msgMap[res.reason] || '아이템을 사용할 수 없습니다.');
      return;
    }

    bumpBoardVersion();
    if (!res.awaitingItemTarget) {
      handleTurnResolution(res, activePlayer, false);
      return;
    }
    const banner = buildLocalGlobalBanner(activePlayer, res, res.pickedItemType);
    if (banner) showGlobalItemBanner(banner);
    playPromptOpenSound(res);
    updateUI();
    requestRender();
  }

  function transferHeldToOverclockAction() {
    if (!isHumanTurn() || game.pendingItem || game.pendingBonusPlacements) return;
    if (isOnlineMode()) {
      if (!state.online.socket) return;
      setPendingOnlineAction(true);
      state.online.socket.emit('transfer_to_overclock');
      updateUI();
      return;
    }

    const activePlayer = game.currentPlayer;
    const res = game.transferHeldToOverclock(activePlayer);
    if (!res.ok) {
      soundFX.playForbidden();
      const msgMap = {
        no_held_item: '일반 슬롯에 보관 중인 아이템이 없습니다.',
        overclock_occupied: '오버클럭 슬롯에 이미 아이템이 있어 교체/반출할 수 없습니다.',
        mythic_not_allowed: '신화 등급 아이템은 오버클럭 슬롯에 투입할 수 없습니다.'
      };
      showTransientNotice(msgMap[res.reason] || '오버클럭 슬롯에 투입할 수 없습니다.');
      return;
    }

    soundFX.playOverclockInsert();
    bumpBoardVersion();
    const meta = ITEM_META[res.type];
    showTransientNotice(
      meta
        ? `⚡ ${meta.icon} ${meta.name} 오버클럭 슬롯 투입! (반출 불가 · ${OVERCLOCK_CHARGE_TURNS}턴 후 강화)`
        : '⚡ 오버클럭 슬롯에 투입했습니다!'
    );
    updateUI();
    requestRender();
  }

  function cancelPendingItemAction() {
    if (!game.pendingItem || !isHumanTurn()) return;
    state.touchPreviewCell = null;
    state.alkkagiSlingshot = null;
    state.mobileSelectedSlot = null;
    if (isOnlineMode()) {
      if (!state.online.socket) return;
      setPendingOnlineAction(true);
      state.hoverCell = null;
      state.hoverLaserAxis = null;
      state.hoverGustAxis = null;
      state.hoverGustDir = null;
      state.online.socket.emit('cancel_pending_item');
      updateUI();
      return;
    }

    const res = game.cancelPendingItem(game.pendingItem.player);
    if (res.ok) {
      state.hoverCell = null;
      state.hoverLaserAxis = null;
      state.hoverGustAxis = null;
      state.hoverGustDir = null;
      hideGlobalItemBanner();
      soundFX.playUndo();
      updateUI();
      requestRender();
    }
  }

  function executeAIMoveNow(token) {
    if (isOnlineMode()) return;
    if (token !== state.turnToken) return;
    if (game.gameOver) {
      state.isAIThinking = false;
      return;
    }

    if (game.pendingBonusPlacements) {
      if (!isAIPlayer(game.pendingBonusPlacements.player)) {
        state.isAIThinking = false;
        return;
      }
      let pick = chooseAIBonusPlacement ? chooseAIBonusPlacement(game, state.difficulty) : null;
      if (token !== state.turnToken) return;
      state.isAIThinking = false;
      if (!pick && typeof game.getValidBonusPlacementTargets === 'function') {
        const valid = game.getValidBonusPlacementTargets();
        pick = valid.length > 0 ? valid[0] : null;
      }
      if (pick) {
        commitBonusPlacement(pick.r, pick.c);
      } else {
        updateUI();
      }
      return;
    }

    if (game.pendingItem) {
      if (!isAIPlayer(game.pendingItem.player)) {
        state.isAIThinking = false;
        return;
      }
      const curPending = game.pendingItem;
      let action = chooseAIItemAction(game, state.difficulty);
      if (token !== state.turnToken) return;
      state.isAIThinking = false;

      if (!action) {
        if (curPending.type === 'swap') {
          const pairs = game.getValidSwapPairs(curPending.player);
          action = pairs.length > 0 ? { own: pairs[0].own, opp: { r: pairs[0].opp.r, c: pairs[0].opp.c } } : null;
        } else if (curPending.type === 'line_laser') {
          const anchor = curPending.selectedAnchor || { r: game.safeZone.minRow, c: game.safeZone.minCol };
          action = { anchor, axis: 'horizontal' };
        } else if (curPending.type === 'force_target' && curPending.overclocked) {
          const targets = curPending.validTargets || [];
          const actorP = curPending.player;
          if (curPending.step === 2) {
            action = targets[0] || null;
          } else if (targets.length > 0) {
            const first = targets[0];
            const next2 = game.getNextPlayer(game.getNextPlayer(actorP));
            const secList = next2 !== actorP
              ? game.getValidItemTargets('force_target', actorP, null, { targetPlayer: next2, exclude: first })
              : [];
            action = secList.length > 0 ? { first, second: secList[0] } : { first };
          }
        } else if (curPending.type === 'cataclysm_swap' && curPending.cataclysmShuffled) {
          action = { finishNudge: true };
        } else if (curPending.validTargets && curPending.validTargets.length > 0) {
          action = curPending.validTargets[0];
        }
      }
      if (action) {
        if (curPending.type === 'cataclysm_swap' && curPending.overclocked && !curPending.cataclysmShuffled) {
          const stepped = commitPendingStep(action);
          if (stepped && stepped.ok) {
            if (!game.gameOver && game.pendingItem) {
              scheduleAITurnIfNeeded();
            }
            return;
          }
        }
        const applied = commitPendingItem(action);
        if (!applied || !applied.ok) {
          if (game.pendingItem && game.pendingItem.fromHeld) {
            game.cancelPendingItem(game.pendingItem.player);
            updateUI();
            scheduleAITurnIfNeeded();
          }
        }
      } else {
        if (game.pendingItem && game.pendingItem.fromHeld) {
          game.cancelPendingItem(game.pendingItem.player);
          scheduleAITurnIfNeeded();
        }
        updateUI();
      }
      return;
    }

    if (!isAIPlayer(game.currentPlayer)) {
      state.isAIThinking = false;
      return;
    }

    const aiDecision = chooseAIHeldItemSlot
      ? chooseAIHeldItemSlot(game, game.currentPlayer, state.difficulty)
      : (shouldAIActivateHeldItem(game, game.currentPlayer, state.difficulty) ? { action: 'activate', slot: 'normal' } : null);
    if (aiDecision && aiDecision.action === 'transfer') {
      const actor = game.currentPlayer;
      const trRes = game.transferHeldToOverclock(actor);
      if (trRes.ok) {
        soundFX.playOverclockInsert();
        bumpBoardVersion();
        const meta = ITEM_META[trRes.type];
        if (meta) {
          showTransientNotice(`⚡ ${getPlayerNickname(actor)}님이 ${meta.name}을(를) 오버클럭 슬롯에 투입했습니다!`);
        }
        updateUI();
        requestRender();
        scheduleAITurnIfNeeded();
        return;
      }
    }
    if (aiDecision && aiDecision.action === 'activate') {
      const actor = game.currentPlayer;
      const actRes = game.activateHeldItem(actor, aiDecision.slot);
      if (actRes.ok) {
        bumpBoardVersion();
        if (!actRes.awaitingItemTarget) {
          state.isAIThinking = false;
          handleTurnResolution(actRes, actor, false);
          return;
        }
        const banner = buildLocalGlobalBanner(actor, actRes, actRes.pickedItemType);
        if (banner) showGlobalItemBanner(banner);
        playPromptOpenSound(actRes);
        state.isAIThinking = false;
        updateUI();
        requestRender();
        scheduleAITurnIfNeeded();
        return;
      }
    }

    const move = chooseAIMove(game, state.difficulty);
    if (token !== state.turnToken) return;

    state.isAIThinking = false;
    if (!move) {
      updateUI();
      return;
    }

    commitMove(move.r, move.c);
  }

  const CARD_STONE_LABELS = {
    [BLACK]: { name: '흑돌', cls: 'stone-black', order: '1번 선공' },
    [WHITE]: { name: '백돌', cls: 'stone-white', order: '2번 순서' },
    [BLUE]: { name: '청돌', cls: 'stone-blue', order: '3번 후공' }
  };

  function shuffleCardColors(list) {
    const arr = [...list];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function cancelLocalCardDraw() {
    if (state.cardDraw) {
      if (state.cardDraw.aiTimerId) {
        clearTimeout(state.cardDraw.aiTimerId);
      }
      if (state.cardDraw.autoStartTimerId) {
        clearTimeout(state.cardDraw.autoStartTimerId);
      }
      state.cardDraw = null;
    }
    state.lastRenderedCardDrawSig = '';
    if (!isOnlineMode() && dom.cardDrawOverlay) {
      dom.cardDrawOverlay.classList.add('hidden');
    }
  }

  function syncCardDrawOverlay() {
    if (!dom.cardDrawOverlay || !dom.cardDrawCards || !dom.cardDrawRoster) return;
    const online = isOnlineMode();
    const draw = online ? state.online.cardDraw : state.cardDraw;
    const active = Boolean(draw && (online ? (state.online.room && state.online.room.phase === 'card_draw') : draw.active));
    if (!active) {
      dom.cardDrawOverlay.classList.add('hidden');
      state.lastRenderedCardDrawSig = '';
      state.online.lastCardDrawStage = '';
      return;
    }

    dom.cardDrawOverlay.classList.remove('hidden');
    const pCount = draw.playerCount || 3;
    const isRevealed = draw.stage === 'revealed';
    const orderText = pCount === 2 ? '흑 → 백' : '흑 → 백 → 청';
    const traitsOn = Boolean(draw.traitsEnabled && pCount === 3 && (online || state.balanceRules));

    let currentPicker = null;
    let myParticipant = null;
    if (online) {
      myParticipant = draw.participants.find((p) => p.id === draw.myParticipantId) || null;
    } else if (!isRevealed) {
      currentPicker = draw.participants[draw.currentPickerIdx] || null;
    }

    if (dom.cardDrawBadge) {
      dom.cardDrawBadge.textContent = traitsOn ? '🃏 선공 · 패시브 특성 결정' : '🃏 선공 · 돌 색 결정';
    }
    if (dom.cardDrawTitle) {
      if (isRevealed) {
        dom.cardDrawTitle.textContent = traitsOn
          ? '돌 색 · 순서 및 패시브 특성 결정 완료!'
          : '돌 색 및 선공 순서 결정 완료!';
      } else if (online) {
        dom.cardDrawTitle.textContent = myParticipant && !myParticipant.picked
          ? (traitsOn ? '원하는 카드 1장을 뽑아 순서와 특성을 확인하세요!' : '원하는 카드 1장을 선택하세요!')
          : (myParticipant ? '다른 플레이어의 선택을 기다리는 중...' : '카드 뽑기 관전 중...');
      } else if (currentPicker) {
        dom.cardDrawTitle.textContent = (isAIMode() && currentPicker.isSelf)
          ? (traitsOn ? '원하는 카드 1장을 뽑아 순서와 특성을 확인하세요!' : '원하는 카드 1장을 선택하세요!')
          : `${currentPicker.label}님, 카드 1장을 선택하세요!`;
      }
    }
    if (dom.cardDrawSubtitle) {
      dom.cardDrawSubtitle.textContent = traitsOn
        ? `뽑은 카드의 돌 색(${orderText})과 상시 패시브 특성이 동시에 배정됩니다.`
        : `뽑은 돌 색에 따라 ${orderText} 순서로 대국이 진행됩니다.`;
    }
    if (dom.cardDrawHint) {
      if (isRevealed) {
        dom.cardDrawHint.textContent = online
          ? '결과 확인 후 잠시 뒤 대국이 시작됩니다...'
          : '잠시 후 대국이 시작됩니다 (또는 바로 시작 클릭)';
      } else {
        dom.cardDrawHint.textContent = online
          ? '남은 카드 중 1장을 클릭하세요 (미선택 시 자동 배정)'
          : (traitsOn ? '뒷면 카드 1장을 클릭해 돌 색과 패시브 특성을 뽑으세요' : '뒷면 카드 1장을 클릭해 돌 색을 뽑으세요');
      }
    }
    if (dom.cardDrawSkipBtn) {
      dom.cardDrawSkipBtn.classList.toggle('hidden', online || !isRevealed);
    }

    const pickedKey = online
      ? draw.pickedBy.map((pb) => (pb ? pb.id : 0)).join(',')
      : draw.claims.map((c) => c || 0).join(',');
    const revealKey = isRevealed
      ? (online ? draw.revealedColors.join(',') : draw.deck.join(','))
      : 'hidden';
    const revealTraitKey = isRevealed && traitsOn
      ? (online ? (draw.revealedTraits || []).join(',') : (draw.traitDeck || []).join(','))
      : 'notrait';
    const pickerKey = online ? (draw.myParticipantId || 0) : (draw.currentPickerIdx || 0);
    const sig = `${online ? 'on' : 'loc'}|${draw.stage}|${pCount}|${traitsOn ? 't1' : 't0'}|${pickedKey}|${revealKey}|${revealTraitKey}|${pickerKey}`;
    if (sig === state.lastRenderedCardDrawSig) return;
    const prevStage = state.lastRenderedCardDrawSig.split('|')[1] || '';
    state.lastRenderedCardDrawSig = sig;

    dom.cardDrawRoster.innerHTML = '';
    for (let i = 0; i < draw.participants.length; i++) {
      const p = draw.participants[i];
      const chip = document.createElement('span');
      const isPicked = online ? Boolean(p.picked) : p.pickedCardIdx !== null;
      const isSelf = online ? (p.id === draw.myParticipantId) : Boolean(p.isSelf);
      const isActivePicker = !isRevealed && !online && currentPicker && currentPicker.id === p.id;
      chip.className = 'card-draw-chip'
        + (isPicked ? ' is-picked' : '')
        + (isSelf ? ' is-self' : '')
        + (isActivePicker ? ' is-active-picker' : '');

      const label = online ? p.nickname : p.label;
      if (isRevealed && p.drawnColor) {
        const sMeta = CARD_STONE_LABELS[p.drawnColor] || CARD_STONE_LABELS[BLACK];
        const dot = document.createElement('span');
        dot.className = `stone-dot ${sMeta.cls}`;
        chip.appendChild(dot);
        const txt = document.createElement('span');
        const tMeta = traitsOn && p.drawnTrait && PASSIVE_TRAIT_META ? PASSIVE_TRAIT_META[p.drawnTrait] : null;
        txt.textContent = tMeta
          ? `${label}: ${sMeta.name} · ${tMeta.icon}${tMeta.name}`
          : `${label}: ${sMeta.name}`;
        chip.appendChild(txt);
      } else {
        chip.textContent = isPicked ? `${label} ✓` : `${label} 대기`;
      }
      dom.cardDrawRoster.appendChild(chip);
    }

    dom.cardDrawCards.className = (pCount === 2 ? 'card-draw-cards cols-2' : 'card-draw-cards')
      + (traitsOn ? ' has-traits' : '');
    dom.cardDrawCards.innerHTML = '';

    const canUserPickOnline = Boolean(online && !isRevealed && myParticipant && !myParticipant.picked);
    const canUserPickLocal = Boolean(!online && !isRevealed && currentPicker && currentPicker.isHuman);
    const flipNow = isRevealed && prevStage === 'picking';

    for (let i = 0; i < pCount; i++) {
      const claimedInfo = online ? draw.pickedBy[i] : (draw.claims[i] ? draw.participants.find((p) => p.id === draw.claims[i]) : null);
      const isClaimed = Boolean(claimedInfo);
      const isMyClaim = Boolean(
        claimedInfo && (online ? claimedInfo.id === draw.myParticipantId : claimedInfo.isSelf)
      );
      const canClick = !isClaimed && (canUserPickOnline || canUserPickLocal);

      const cardBtn = document.createElement('button');
      cardBtn.type = 'button';
      cardBtn.className = 'draw-card'
        + (canClick ? ' is-selectable' : '')
        + (isClaimed ? ' is-claimed' : '')
        + (isMyClaim ? ' is-my-claim' : '')
        + (isRevealed && !flipNow ? ' is-flipped' : '');
      cardBtn.disabled = !canClick;

      const inner = document.createElement('div');
      inner.className = 'draw-card-inner';

      const front = document.createElement('div');
      front.className = 'draw-card-face is-front';
      const numEl = document.createElement('span');
      numEl.className = 'draw-card-num';
      numEl.textContent = `CARD ${i + 1}`;
      const embEl = document.createElement('div');
      embEl.className = 'draw-card-emblem';
      embEl.textContent = isClaimed ? '✓' : '?';
      const tagEl = document.createElement('span');
      tagEl.className = 'draw-card-claim-tag';
      tagEl.textContent = isClaimed
        ? `${online ? claimedInfo.nickname : claimedInfo.label} 선택`
        : (canClick ? '클릭하여 선택' : '대기 중');
      front.appendChild(numEl);
      front.appendChild(embEl);
      front.appendChild(tagEl);

      const back = document.createElement('div');
      const revealedColor = isRevealed ? (online ? draw.revealedColors[i] : draw.deck[i]) : null;
      const revealedTrait = isRevealed && traitsOn
        ? (online ? (draw.revealedTraits && draw.revealedTraits[i]) : (draw.traitDeck && draw.traitDeck[i]))
        : null;
      const sMeta = revealedColor ? (CARD_STONE_LABELS[revealedColor] || CARD_STONE_LABELS[BLACK]) : CARD_STONE_LABELS[BLACK];
      back.className = `draw-card-face is-back${revealedColor ? ` stone-color-${revealedColor}` : ''}`;

      if (revealedColor) {
        const stoneEl = document.createElement('div');
        stoneEl.className = `draw-card-stone-lg ${sMeta.cls}`;
        const nameEl = document.createElement('div');
        nameEl.className = 'draw-card-stone-name';
        nameEl.textContent = sMeta.name;
        const ordEl = document.createElement('div');
        ordEl.className = 'draw-card-order-sub';
        ordEl.textContent = pCount === 2 && revealedColor === WHITE ? '2번 후공' : sMeta.order;
        back.appendChild(stoneEl);
        back.appendChild(nameEl);
        back.appendChild(ordEl);

        if (revealedTrait && PASSIVE_TRAIT_META && PASSIVE_TRAIT_META[revealedTrait]) {
          const tMeta = PASSIVE_TRAIT_META[revealedTrait];
          const tBox = document.createElement('div');
          tBox.className = 'draw-card-trait-box';
          const tName = document.createElement('div');
          tName.className = 'draw-card-trait-name';
          tName.textContent = `${tMeta.icon} ${tMeta.name}`;
          const tDesc = document.createElement('div');
          tDesc.className = 'draw-card-trait-desc';
          tDesc.textContent = tMeta.desc;
          tBox.appendChild(tName);
          tBox.appendChild(tDesc);
          back.appendChild(tBox);
        }

        const ownerEl = document.createElement('div');
        ownerEl.className = 'draw-card-owner-tag';
        ownerEl.textContent = claimedInfo ? (online ? claimedInfo.nickname : claimedInfo.label) : '';
        back.appendChild(ownerEl);
      }

      inner.appendChild(front);
      inner.appendChild(back);
      cardBtn.appendChild(inner);

      if (canClick) {
        cardBtn.addEventListener('click', () => {
          if (online) {
            if (state.online.socket) {
              state.online.socket.emit('pick_draw_card', { cardIdx: i });
            }
          } else {
            handleLocalCardClick(i);
          }
        });
      }

      dom.cardDrawCards.appendChild(cardBtn);
    }

    if (flipNow) {
      setTimeout(() => {
        if (!dom.cardDrawCards) return;
        const els = dom.cardDrawCards.querySelectorAll('.draw-card');
        for (let i = 0; i < els.length; i++) {
          els[i].classList.add('is-flipped');
        }
      }, 30);
    }
  }

  function finalizeLocalCardDrawStart() {
    const cd = state.cardDraw;
    if (!cd || !cd.active) return;
    const playSfx = cd.playSfx;
    const traitsEnabled = Boolean(cd.traitsEnabled);
    const assignedTraits = cd.assignedTraits ? { ...cd.assignedTraits } : null;
    cancelLocalCardDraw();

    game.reset({
      playerCount: getPlayerCount(),
      renjuRule: state.renjuRule,
      balanceRules: state.balanceRules,
      traitsEnabled,
      playerTraits: traitsEnabled ? assignedTraits : null,
      mapOption: state.mapOption,
      playerNames: {
        [BLACK]: getPlayerNickname(BLACK),
        [WHITE]: getPlayerNickname(WHITE),
        [BLUE]: getPlayerNickname(BLUE)
      }
    });
    bumpBoardVersion();
    resizeCanvas();
    state.wasMyLocalAITurn = isMyDedicatedTurn();
    updateUI();
    requestRender();
    if (playSfx) {
      soundFX.playGameStart();
    }
    scheduleAITurnIfNeeded();
  }

  function revealLocalCardDraw() {
    const cd = state.cardDraw;
    if (!cd || !cd.active || cd.stage === 'revealed') return;
    if (cd.aiTimerId) {
      clearTimeout(cd.aiTimerId);
      cd.aiTimerId = null;
    }

    const openIndices = [];
    for (let i = 0; i < cd.claims.length; i++) {
      if (cd.claims[i] === null) openIndices.push(i);
    }
    const shuffledOpen = shuffleCardColors(openIndices);
    for (let i = 0; i < cd.participants.length; i++) {
      const p = cd.participants[i];
      if (p.pickedCardIdx === null && shuffledOpen.length > 0) {
        const idx = shuffledOpen.shift();
        p.pickedCardIdx = idx;
        cd.claims[idx] = p.id;
      }
    }

    cd.stage = 'revealed';
    const nextScores = { [BLACK]: 0, [WHITE]: 0, [BLUE]: 0 };
    const nextLabels = { [BLACK]: 'P1', [WHITE]: 'P2', [BLUE]: 'P3' };
    const assignedTraits = { [BLACK]: null, [WHITE]: null, [BLUE]: null };
    for (let i = 0; i < cd.participants.length; i++) {
      const p = cd.participants[i];
      const drawnColor = cd.deck[p.pickedCardIdx];
      const drawnTrait = cd.traitsEnabled && Array.isArray(cd.traitDeck)
        ? (cd.traitDeck[p.pickedCardIdx] || null)
        : null;
      p.drawnColor = drawnColor;
      p.drawnTrait = drawnTrait;
      assignedTraits[drawnColor] = drawnTrait;
      nextScores[drawnColor] = p.prevScore || 0;
      nextLabels[drawnColor] = p.seatLabel || `P${drawnColor}`;
      if (p.isSelf) {
        state.humanOrder = drawnColor;
        if (dom.playerOrderSelect) {
          dom.playerOrderSelect.value = String(drawnColor);
        }
      }
    }
    cd.assignedTraits = assignedTraits;
    state.scores = nextScores;
    state.localPlayerLabels = nextLabels;

    soundFX.playOverclockReady();
    syncCardDrawOverlay();
    updateUI();

    cd.autoStartTimerId = setTimeout(() => {
      if (state.cardDraw === cd) {
        finalizeLocalCardDrawStart();
      }
    }, cd.traitsEnabled ? 2400 : 1850);
  }

  function handleLocalCardClick(cardIdx) {
    const cd = state.cardDraw;
    if (!cd || !cd.active || cd.stage !== 'picking') return;
    if (cardIdx < 0 || cardIdx >= cd.claims.length || cd.claims[cardIdx] !== null) return;
    const picker = cd.participants[cd.currentPickerIdx];
    if (!picker || !picker.isHuman || picker.pickedCardIdx !== null) return;

    picker.pickedCardIdx = cardIdx;
    cd.claims[cardIdx] = picker.id;
    soundFX.playStepSelect();

    let nextIdx = -1;
    for (let i = 0; i < cd.participants.length; i++) {
      if (cd.participants[i].isHuman && cd.participants[i].pickedCardIdx === null) {
        nextIdx = i;
        break;
      }
    }
    if (nextIdx !== -1) {
      cd.currentPickerIdx = nextIdx;
      syncCardDrawOverlay();
      return;
    }

    syncCardDrawOverlay();
    const hasUnpickedAI = cd.participants.some((p) => !p.isHuman && p.pickedCardIdx === null);
    if (hasUnpickedAI) {
      cd.aiTimerId = setTimeout(() => {
        if (state.cardDraw === cd) {
          revealLocalCardDraw();
        }
      }, 360);
    } else {
      revealLocalCardDraw();
    }
  }

  function startLocalCardDraw(playSfx = true) {
    const pCount = getPlayerCount();
    const colors = pCount === 2 ? [BLACK, WHITE] : [BLACK, WHITE, BLUE];
    const participants = [];

    if (isAIMode()) {
      const humanColor = colors.includes(state.humanOrder) ? state.humanOrder : BLACK;
      participants.push({
        id: 1,
        label: '나',
        seatLabel: '나',
        isHuman: true,
        isSelf: true,
        prevColor: humanColor,
        prevScore: state.scores[humanColor] || 0,
        pickedCardIdx: null,
        drawnColor: null
      });
      let aiNum = 1;
      for (let i = 0; i < colors.length; i++) {
        const c = colors[i];
        if (c === humanColor) continue;
        participants.push({
          id: participants.length + 1,
          label: pCount === 2 ? 'AI' : `AI ${aiNum++}`,
          seatLabel: 'AI',
          isHuman: false,
          isSelf: false,
          prevColor: c,
          prevScore: state.scores[c] || 0,
          pickedCardIdx: null,
          drawnColor: null
        });
      }
    } else {
      for (let i = 0; i < colors.length; i++) {
        const c = colors[i];
        const seatLabel = (state.localPlayerLabels && state.localPlayerLabels[c]) || `P${c}`;
        participants.push({
          id: i + 1,
          label: seatLabel,
          seatLabel,
          isHuman: true,
          isSelf: i === 0,
          prevColor: c,
          prevScore: state.scores[c] || 0,
          pickedCardIdx: null,
          drawnColor: null
        });
      }
      participants.sort((a, b) => a.label.localeCompare(b.label, 'ko'));
      participants.forEach((p, idx) => {
        p.id = idx + 1;
        p.isSelf = idx === 0;
      });
    }

    const traitsEnabled = Boolean(pCount === 3 && state.balanceRules && state.traitsEnabled);
    state.cardDraw = {
      active: true,
      playerCount: pCount,
      traitsEnabled,
      stage: 'picking',
      deck: shuffleCardColors(colors),
      traitDeck: traitsEnabled && typeof drawRandomTraits === 'function' ? drawRandomTraits(3) : new Array(pCount).fill(null),
      assignedTraits: null,
      participants,
      claims: new Array(pCount).fill(null),
      currentPickerIdx: 0,
      playSfx,
      aiTimerId: null,
      autoStartTimerId: null
    };

    game.reset({
      playerCount: pCount,
      renjuRule: state.renjuRule,
      balanceRules: state.balanceRules,
      traitsEnabled,
      deferTraits: true,
      mapOption: state.mapOption,
      playerNames: {
        [BLACK]: getPlayerNickname(BLACK),
        [WHITE]: getPlayerNickname(WHITE),
        [BLUE]: getPlayerNickname(BLUE)
      }
    });
    bumpBoardVersion();
    resizeCanvas();
    syncCardDrawOverlay();
    updateUI();
    requestRender();
  }

  function scheduleAITurnIfNeeded() {
    clearAITimer();
    if (isOnlineMode()) return;
    if (state.cardDraw && state.cardDraw.active) return;
    if (game.gameOver) return;
    const activePlayer = getActiveTurnPlayer();
    if (!isAIPlayer(activePlayer)) return;
    if (isWatchMode() && state.isWatchPaused) return;

    const token = state.turnToken;
    state.isAIThinking = true;
    const delay = isWatchMode()
      ? state.speedMs
      : Math.max(220, Math.round(state.speedMs * 0.65));

    state.aiTimerId = setTimeout(() => {
      state.aiTimerId = null;
      executeAIMoveNow(token);
    }, delay);
  }

  function startNewGame(playSfx = true, options = {}) {
    state.turnToken += 1;
    clearAITimer();
    stopTurnTimer();
    cancelLocalCardDraw();

    state.hoverCell = null;
    state.touchPreviewCell = null;
    state.alkkagiSlingshot = null;
    state.mobileSelectedSlot = null;
    state.mobileInspectedTrait = null;
    state.noticeText = '';
    state.bannerDismissed = false;
    state.lastScoredWinner = null;
    if (isOnlineMode()) {
      state.masterControl.enabled = false;
      state.masterControl.panelOpen = false;
      state.masterControlUsedInMatch = false;
    } else {
      state.masterControlUsedInMatch = Boolean(state.masterControl && state.masterControl.enabled);
    }
    clearTransientBoardAnims();
    state.hazardKey = '';
    state.lastRenderedLogSig = '';
    state.lastAlertSoundKey = '';
    state.lastNotifiedOverclockKey = '';
    setPendingOnlineAction(false);
    hideGlobalItemBanner();
    hideReverseTurnOverlay();
    cancelRenderLoop();

    if (isOnlineMode()) {
      state.online.cardDraw = null;
      state.online.lastCardDrawStage = '';
      state.online.wasMyOnlineTurn = false;
      state.wasMyLocalAITurn = false;
      game.reset({
        playerCount: 3,
        renjuRule: false,
        balanceRules: true,
        playerNames: { [BLACK]: '흑돌', [WHITE]: '백돌', [BLUE]: '청돌' }
      });
      bumpBoardVersion();
      connectOnlineSocket();
      syncCardDrawOverlay();
      resizeCanvas();
      updateUI();
      requestRender();
      return;
    }

    disconnectOnlineSocket();

    if (isWatchMode()) {
      state.isWatchPaused = false;
    }

    if (!isWatchMode() && !options.skipCardDraw) {
      startLocalCardDraw(playSfx);
      return;
    }

    game.reset({
      playerCount: getPlayerCount(),
      renjuRule: state.renjuRule,
      balanceRules: state.balanceRules,
      traitsEnabled: Boolean(state.traitsEnabled),
      mapOption: state.mapOption,
      playerNames: {
        [BLACK]: getPlayerNickname(BLACK),
        [WHITE]: getPlayerNickname(WHITE),
        [BLUE]: getPlayerNickname(BLUE)
      }
    });
    bumpBoardVersion();

    resizeCanvas();
    state.wasMyLocalAITurn = isMyDedicatedTurn();
    updateUI();
    if (playSfx) {
      soundFX.playGameStart();
    }
    scheduleAITurnIfNeeded();
  }

  function undoMove() {
    if (isOnlineMode()) return;
    const steps = getUndoSteps();
    if (steps <= 0) return;

    state.turnToken += 1;
    clearAITimer();
    stopTurnTimer();

    if (game.gameOver) {
      if (state.lastScoredWinner) {
        state.scores[state.lastScoredWinner] -= 1;
        state.lastScoredWinner = null;
      }
    }

    if (isWatchMode()) {
      state.isWatchPaused = true;
    }

    const undone = game.undo(steps);
    if (undone) {
      bumpBoardVersion();
      hideGlobalItemBanner();
      hideReverseTurnOverlay();
      state.bannerDismissed = true;
      clearTransientBoardAnims();
      state.noticeText = '';
      state.hoverCell = null;
      state.touchPreviewCell = null;
      state.alkkagiSlingshot = null;
      state.mobileSelectedSlot = null;
      state.lastAlertSoundKey = '';
      state.wasMyLocalAITurn = isMyDedicatedTurn();
      soundFX.playUndo();
      updateUI();
      requestRender();
      if (!isWatchMode()) {
        scheduleAITurnIfNeeded();
      }
    }
  }

  function toggleWatchPause() {
    if (!isWatchMode() || game.gameOver) return;
    state.turnToken += 1;
    clearAITimer();
    state.isWatchPaused = !state.isWatchPaused;
    updateUI();
    if (!state.isWatchPaused) {
      scheduleAITurnIfNeeded();
    }
  }

  function stepWatchMove() {
    if (!isWatchMode() || game.gameOver) return;
    state.turnToken += 1;
    clearAITimer();
    state.isWatchPaused = true;
    const token = state.turnToken;
    executeAIMoveNow(token);
  }

  // =========================================================================
  // Event Bindings
  // =========================================================================
  function getCanvasLocalCoords(clientX, clientY) {
    const rect = dom.canvas.getBoundingClientRect();
    return {
      x: clientX - rect.left,
      y: clientY - rect.top
    };
  }

  dom.canvas.addEventListener('pointerdown', (e) => {
    state.lastCanvasPointerType = e.pointerType || 'mouse';
  });

  dom.canvas.addEventListener('touchstart', (e) => {
    state.lastCanvasPointerType = 'touch';
    if (!isAlkkagiAimingState() || !e.touches || e.touches.length === 0) return;
    e.preventDefault();
    const touch = e.touches[0];
    const { x, y } = getCanvasLocalCoords(touch.clientX, touch.clientY);
    const cell = pixelToGrid(x, y);
    const originCell = cell || null;
    const startPt = originCell ? gridToPixel(originCell.r, originCell.c) : { x, y };
    state.touchPreviewCell = null;
    state.alkkagiSlingshot = {
      active: true,
      startX: startPt.x,
      startY: startPt.y,
      curX: x,
      curY: y,
      originCell,
      angleRad: 0,
      powerRatio: 0
    };
    updateMobileActionInfoBar();
    requestRender();
  }, { passive: false });

  dom.canvas.addEventListener('touchmove', (e) => {
    if (!isAlkkagiAimingState() || !state.alkkagiSlingshot || !state.alkkagiSlingshot.active) return;
    if (!e.touches || e.touches.length === 0) return;
    e.preventDefault();
    const touch = e.touches[0];
    const { x, y } = getCanvasLocalCoords(touch.clientX, touch.clientY);
    const ss = state.alkkagiSlingshot;
    const dx = ss.startX - x;
    const dy = ss.startY - y;
    const maxPull = Math.max(60, state.cellSize * 4.2);
    const dist = Math.hypot(dx, dy);
    ss.curX = x;
    ss.curY = y;
    ss.powerRatio = Math.min(1, dist / maxPull);
    if (dist > 2) {
      ss.angleRad = Math.atan2(dy, dx);
    }
    updateMobileActionInfoBar();
    requestRender();
  }, { passive: false });

  const finishTouchSlingshot = (e) => {
    const ss = state.alkkagiSlingshot;
    if (!ss || !ss.active) return;
    if (e && e.cancelable) e.preventDefault();
    state.alkkagiSlingshot = null;
    if (isAlkkagiAimingState() && ss.powerRatio >= 0.08) {
      const originCell = ss.originCell || null;
      const res = commitPendingItem({
        r: originCell ? originCell.r : undefined,
        c: originCell ? originCell.c : undefined,
        angle: ss.angleRad,
        power: Number(ss.powerRatio.toFixed(3))
      });
      if (!res || !res.ok) {
        soundFX.playForbidden();
        showTransientNotice('발사할 수 있는 유효한 대상을 조준하세요.');
      }
    } else if (isAlkkagiAimingState()) {
      showTransientNotice('조준 강도가 약해 발사가 취소되었습니다. 반대 방향으로 당겨 주세요.');
    }
    updateMobileActionInfoBar();
    requestRender();
  };

  dom.canvas.addEventListener('touchend', finishTouchSlingshot, { passive: false });
  dom.canvas.addEventListener('touchcancel', () => {
    if (state.alkkagiSlingshot) {
      state.alkkagiSlingshot = null;
      updateMobileActionInfoBar();
      requestRender();
    }
  });

  dom.canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    if (!isHumanTurn()) {
      if (state.hoverCell) {
        state.hoverCell = null;
        requestRender();
      }
      return;
    }
    const { x, y } = getCanvasLocalCoords(e.clientX, e.clientY);
    const cell = pixelToGrid(x, y);
    const changed =
      (cell === null && state.hoverCell !== null) ||
      (cell !== null && (state.hoverCell === null || state.hoverCell.r !== cell.r || state.hoverCell.c !== cell.c));

    if (changed) {
      state.hoverCell = cell;
      requestRender();
    }
  });

  dom.canvas.addEventListener('pointerleave', () => {
    if (state.hoverCell && !state.touchPreviewCell) {
      state.hoverCell = null;
      requestRender();
    } else if (state.hoverCell) {
      state.hoverCell = null;
    }
  });

  function handleBoardClick(cell, _e = null) {
    if (!isHumanTurn() || !cell) return;
    const viewerColor = getViewerColor();
    if (game.pendingBonusPlacements) {
      if (isOnlineMode()) {
        const validB = Array.isArray(game.validBonusTargets) ? game.validBonusTargets : [];
        if (validB.length > 0 && !validB.some((t) => t.r === cell.r && t.c === cell.c)) {
          soundFX.playForbidden();
          showTransientNotice('강조 표시된 안전지대 빈칸을 선택하세요.');
          return;
        }
      }
      commitBonusPlacement(cell.r, cell.c);
      return;
    }

    const myForcedClick = game.getForcedTargetForPlayer
      ? game.getForcedTargetForPlayer(viewerColor)
      : (game.forcedTarget && game.forcedTarget.targetPlayer === viewerColor ? game.forcedTarget : null);
    if (
      !game.pendingItem &&
      myForcedClick &&
      game.currentPlayer === viewerColor &&
      (cell.r !== myForcedClick.r || cell.c !== myForcedClick.c)
    ) {
      soundFX.playForbidden();
      showTransientNotice("강제 지목('지목') 위치에만 착수할 수 있습니다.");
      return;
    }

    if (game.pendingItem) {
      const pi = game.pendingItem;
      if (pi.type === 'force_target' && pi.overclocked && pi.step === 1) {
        if (isOnlineMode()) {
          const okTarget = Array.isArray(pi.validTargets) && pi.validTargets.some((t) => t.r === cell.r && t.c === cell.c);
          if (!okTarget) {
            soundFX.playForbidden();
            showTransientNotice('다음 상대가 둘 유효한 강제 착수 빈칸을 선택하세요.');
          } else if (state.online.socket) {
            setPendingOnlineAction(true);
            state.online.socket.emit('select_force_first', { r: cell.r, c: cell.c });
            updateUI();
          }
          return;
        }
        const actorP = pi.player;
        const sel = game.selectPendingForceFirst(cell.r, cell.c);
        if (!sel.ok) {
          soundFX.playForbidden();
          showTransientNotice('다음 상대가 둘 유효한 강제 착수 빈칸을 선택하세요.');
        } else if (sel.awaitingItemTarget === false || sel.itemEvent || sel.gameOver) {
          bumpBoardVersion();
          handleTurnResolution(sel, actorP, false);
        } else {
          bumpBoardVersion();
          soundFX.playStone(actorP);
          updateUI();
          requestRender();
        }
        return;
      }

      if (pi.type === 'swap') {
        if (pi.step === 1) {
          if (isOnlineMode()) {
            const okTarget = Array.isArray(pi.validTargets) && pi.validTargets.some((t) => t.r === cell.r && t.c === cell.c);
            if (!okTarget) {
              soundFX.playForbidden();
              showTransientNotice('교환 가능한 내 돌을 선택하세요.');
            } else if (state.online.socket) {
              setPendingOnlineAction(true);
              state.online.socket.emit('select_swap_own', { r: cell.r, c: cell.c });
              updateUI();
            }
            return;
          }
          const sel = game.selectPendingSwapOwn(cell.r, cell.c);
          if (!sel.ok) {
            soundFX.playForbidden();
            showTransientNotice('교환 가능한 내 돌을 선택하세요.');
          } else {
            bumpBoardVersion();
            soundFX.playStone(pi.player);
            updateUI();
            requestRender();
          }
          return;
        }
        // Step 2: allow switching own stone or picking opponent stone
        if (game.board[cell.r][cell.c] === pi.player) {
          if (isOnlineMode()) {
            if (state.online.socket) {
              setPendingOnlineAction(true);
              state.online.socket.emit('select_swap_own', { r: cell.r, c: cell.c });
              updateUI();
            }
            return;
          }
          const resel = game.selectPendingSwapOwn(cell.r, cell.c);
          if (resel.ok) {
            bumpBoardVersion();
            soundFX.playStone(pi.player);
            updateUI();
            requestRender();
            return;
          }
        }
        if (isOnlineMode()) {
          const okTarget = Array.isArray(pi.validTargets) && pi.validTargets.some((t) => t.r === cell.r && t.c === cell.c);
          if (!okTarget) {
            soundFX.playForbidden();
            showTransientNotice('유효한 상대 돌을 선택하세요.');
            return;
          }
        }
        const res = commitPendingItem({ r: cell.r, c: cell.c });
        if (!res.ok) {
          soundFX.playForbidden();
          showTransientNotice('유효한 상대 돌을 선택하세요.');
        }
        return;
      }

      if (pi.type === 'line_laser') {
        if (pi.step === 1) {
          if (isOnlineMode()) {
            if (!game.isInSafeZone(cell.r, cell.c)) {
              soundFX.playForbidden();
              showTransientNotice('안전지대 내 기준 타일을 선택하세요.');
            } else if (state.online.socket) {
              setPendingOnlineAction(true);
              state.online.socket.emit('select_laser_anchor', { r: cell.r, c: cell.c });
              updateUI();
            }
            return;
          }
          const sel = game.selectPendingLaserAnchor(cell.r, cell.c);
          if (!sel.ok) {
            soundFX.playForbidden();
            showTransientNotice('안전지대 내 기준 타일을 선택하세요.');
          } else {
            bumpBoardVersion();
            state.hoverLaserAxis = null;
            soundFX.playStone(pi.player);
            updateUI();
            requestRender();
          }
          return;
        }
        const axis = game.getAxisFromAnchorToCell(pi.selectedAnchor, cell);
        if (axis) {
          const res = commitPendingItem({ anchor: pi.selectedAnchor, axis });
          if (!res.ok) {
            soundFX.playForbidden();
            showTransientNotice('유효한 레이저 방향을 선택하세요.');
          }
          return;
        }
        // Re-select anchor if user clicked outside the 4 axes
        if (isOnlineMode()) {
          if (game.isInSafeZone(cell.r, cell.c) && state.online.socket) {
            setPendingOnlineAction(true);
            state.hoverLaserAxis = null;
            state.online.socket.emit('select_laser_anchor', { r: cell.r, c: cell.c });
            updateUI();
          } else {
            soundFX.playForbidden();
            showTransientNotice('안전지대 내 방향 축 위 칸이나 방향 버튼을 선택하세요.');
          }
          return;
        }
        const resel = game.selectPendingLaserAnchor(cell.r, cell.c);
        if (resel.ok) {
          bumpBoardVersion();
          state.hoverLaserAxis = null;
          soundFX.playStone(pi.player);
          updateUI();
          requestRender();
        } else {
          soundFX.playForbidden();
          showTransientNotice('안전지대 내 방향 축 위 칸이나 방향 버튼을 선택하세요.');
        }
        return;
      }

      if (
        pi.type === 'stone_wall' ||
        pi.type === 'double_place' ||
        pi.type === 'telekinesis' ||
        pi.type === 'pandora_drop' ||
        pi.type === 'fake_stone' ||
        pi.type === 'time_lock' ||
        pi.type === 'chain_curse' ||
        pi.type === 'blood_oath' ||
        pi.type === 'assassinate_pact' ||
        pi.type === 'overdrive_leap' ||
        (pi.type === 'cataclysm_swap' && pi.overclocked) ||
        (pi.type === 'ice_slide' && pi.step === 1) ||
        (pi.type === 'mimic_box' && pi.overclocked) ||
        (pi.type === 'mirror_flip' && pi.step === 1) ||
        (pi.type === 'gust_blow' && pi.step === 1) ||
        (pi.type === 'cool_lava' && pi.overclocked) ||
        (pi.type === 'treasure_magnet' && pi.overclocked) ||
        ((pi.type === 'landmine' || pi.type === 'drop_joker') && pi.overclocked)
      ) {
        commitPendingStep({ r: cell.r, c: cell.c });
        return;
      }

      if (pi.type === 'ice_slide' && pi.step === 2) {
        showTransientNotice('방향 선택 창에서 미끄러뜨릴 방향 버튼을 선택하세요.');
        return;
      }

      if (pi.type === 'gust_blow' && pi.step === 2) {
        if (pi.selectedCenter) {
          const dr = cell.r - pi.selectedCenter.r;
          const dc = cell.c - pi.selectedCenter.c;
          if (dr === 0 && dc === 0) {
            soundFX.playForbidden();
            showTransientNotice('기준 칸 외의 가로 또는 세로 방향 칸을 클릭해 각도를 정하세요.');
            return;
          }
          const axis = Math.abs(dr) <= Math.abs(dc) ? 'row' : 'col';
          const validAxes = Array.isArray(pi.stepOptions) ? pi.stepOptions.map((o) => o.axis) : ['row', 'col'];
          if (!validAxes.includes(axis)) {
            soundFX.playForbidden();
            showTransientNotice('해당 각도 방향으로는 밀 수 있는 돌이 없습니다.');
            return;
          }
          commitPendingStep({ axis });
          return;
        }
        showTransientNotice('상단 배너에서 가로/세로 각도 버튼을 선택하세요.');
        return;
      }

      if (pi.type === 'gust_blow' && pi.step === 3) {
        showTransientNotice('방향 선택 창에서 밀어낼 방향 버튼을 선택하세요.');
        return;
      }

      if (pi.type === 'mirror_flip' && pi.step === 2) {
        if (pi.selectedCenter) {
          const dr = Math.abs(cell.r - pi.selectedCenter.r);
          const dc = Math.abs(cell.c - pi.selectedCenter.c);
          if (dr === 0 && dc >= 1 && dc <= 2) {
            commitPendingStep({ axis: 'horizontal' });
            return;
          }
          if (dc === 0 && dr >= 1 && dr <= 2) {
            commitPendingStep({ axis: 'vertical' });
            return;
          }
        }
        showTransientNotice('상단 배너에서 [좌우 반전 ↔] 또는 [상하 반전 ↕] 버튼을 선택하세요.');
        return;
      }

      if (pi.type === 'steal_item' || pi.type === 'tricolor_cycle') {
        showTransientNotice('상단 프롬프트 배너의 선택 버튼을 클릭하세요.');
        return;
      }

      if (isOnlineMode()) {
        const okTarget = Array.isArray(pi.validTargets) && pi.validTargets.some((t) => t.r === cell.r && t.c === cell.c);
        if (!okTarget) {
          soundFX.playForbidden();
          showTransientNotice('강조 표시된 유효 대상 칸을 선택하세요.');
          return;
        }
      }
      const res = commitPendingItem({ r: cell.r, c: cell.c });
      if (!res.ok) {
        soundFX.playForbidden();
        showTransientNotice('강조 표시된 유효 대상 칸을 선택하세요.');
      }
      return;
    }

    if (isOnlineMode()) {
      if (!game.isInSafeZone(cell.r, cell.c)) {
        soundFX.playForbidden();
        showTransientNotice('남은 구역 밖에는 둘 수 없습니다.');
        return;
      }
      if (game.isBarrier(cell.r, cell.c)) {
        soundFX.playForbidden();
        showTransientNotice('봉인된 칸에는 둘 수 없습니다.');
        return;
      }
      if (game.isLavaTile && game.isLavaTile(cell.r, cell.c)) {
        soundFX.playForbidden();
        showTransientNotice('🌋 용암 타일에는 둘 수 없습니다.');
        return;
      }
      if (game.isBurned(cell.r, cell.c)) {
        soundFX.playForbidden();
        showTransientNotice('불길 구역에는 둘 수 없습니다.');
        return;
      }
      if (game.isBlockedByOwnerZone && game.isBlockedByOwnerZone(cell.r, cell.c, game.currentPlayer)) {
        soundFX.playForbidden();
        showTransientNotice('상대 전용 착수 구역에는 둘 수 없습니다.');
        return;
      }
      if (game.board[cell.r][cell.c] !== EMPTY && !isFogCellHiddenForViewer(cell.r, cell.c)) {
        return;
      }
    }

    const result = commitMove(cell.r, cell.c);
    if (!result.ok && result.reason === 'occupied') {
      soundFX.playForbidden();
      showTransientNotice(
        hasActiveFogOrSmokeOnClient()
          ? '🌫️ 이미 돌(또는 유령 분신)이 점유한 칸입니다! 다른 빈칸을 선택하세요.'
          : '이미 돌이 놓인 자리입니다.'
      );
    } else if (!result.ok && result.reason === 'fog_occupied') {
      soundFX.playForbidden();
      showTransientNotice('🌫️ 안개 속에 이미 돌이 있어 둘 수 없습니다! 다른 빈칸을 선택하세요.');
    } else if (!result.ok && result.reason === 'outside_safe_zone') {
      soundFX.playForbidden();
      showTransientNotice('남은 구역 밖에는 둘 수 없습니다.');
    } else if (!result.ok && result.reason === 'barrier') {
      soundFX.playForbidden();
      showTransientNotice('봉인된 칸에는 둘 수 없습니다.');
    } else if (!result.ok && result.reason === 'lava') {
      soundFX.playForbidden();
      showTransientNotice('🌋 용암 타일에는 둘 수 없습니다.');
    } else if (!result.ok && result.reason === 'ember') {
      soundFX.playForbidden();
      showTransientNotice('🔥 불씨 위에는 둘 수 없습니다.');
    } else if (!result.ok && result.reason === 'burned') {
      soundFX.playForbidden();
      showTransientNotice('불길 구역에는 둘 수 없습니다.');
    } else if (!result.ok && result.reason === 'owner_zone') {
      soundFX.playForbidden();
      showTransientNotice('상대 전용 착수 구역에는 둘 수 없습니다.');
    } else if (!result.ok && result.reason === 'reserved_forced_target') {
      soundFX.playForbidden();
      showTransientNotice('다른 플레이어에게 강제 지정된 칸에는 둘 수 없습니다.');
    } else if (!result.ok && result.reason === 'forced_target') {
      soundFX.playForbidden();
      showTransientNotice("지정된 자리('지목')에만 둘 수 있습니다.");
    } else if (!result.ok && result.reason && result.reason.startsWith('forbidden_')) {
      soundFX.playForbidden();
      const labels = {
        forbidden_overline: '6목 이상 둘 수 없는 자리입니다.',
        forbidden_double_four: '쌍4(4-4) 금지 자리입니다.',
        forbidden_double_three: '쌍3(3-3) 금지 자리입니다.'
      };
      showTransientNotice(labels[result.reason] || '둘 수 없는 금수 자리입니다.');
    }
  }

  dom.canvas.addEventListener('click', (e) => {
    if (!isHumanTurn()) return;
    if (isAlkkagiAimingState()) return;
    const { x, y } = getCanvasLocalCoords(e.clientX, e.clientY);
    const cell = pixelToGrid(x, y);
    if (!cell) {
      if (state.touchPreviewCell) clearTouchPreview();
      return;
    }

    const pointerType = (e && e.pointerType) || state.lastCanvasPointerType || 'mouse';
    if (pointerType === 'touch') {
      if (state.touchPreviewCell && state.touchPreviewCell.r === cell.r && state.touchPreviewCell.c === cell.c) {
        clearTouchPreview(true);
        handleBoardClick(cell, e);
      } else {
        state.touchPreviewCell = { r: cell.r, c: cell.c };
        state.hoverCell = { r: cell.r, c: cell.c };
        state.mobileSelectedSlot = null;
        state.mobileInspectedTrait = null;
        soundFX.playStepSelect();
        updateMobileActionInfoBar();
        requestRender();
      }
      return;
    }

    clearTouchPreview(true);
    handleBoardClick(cell, e);
  });

  document.addEventListener('pointerdown', (e) => {
    if (!state.touchPreviewCell) return;
    const t = e.target;
    if (t && t.closest && (t.closest('#omokCanvas') || t.closest('#mobileActionInfoBar'))) {
      return;
    }
    clearTouchPreview();
  });

  if (dom.nicknameForm) {
    dom.nicknameForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!isOnlineMode()) return;
      const raw = (dom.nicknameInput ? dom.nicknameInput.value : '').trim().slice(0, 10);
      if (!raw) {
        if (dom.joinErrorText) {
          dom.joinErrorText.textContent = '닉네임을 1자 이상 입력하세요.';
          dom.joinErrorText.classList.remove('hidden');
        }
        if (dom.nicknameInput) dom.nicknameInput.focus();
        return;
      }

      try {
        localStorage.setItem('omok_nickname', raw);
      } catch (_err) {}

      if (dom.joinErrorText) dom.joinErrorText.classList.add('hidden');
      connectOnlineSocket();
      if (!state.online.socket) return;

      const clientId = getOrCreateOnlineClientId();
      if (state.online.socket.connected) {
        state.online.socket.emit('join_game', { nickname: raw, clientId });
      } else {
        if (dom.joinErrorText) {
          dom.joinErrorText.textContent = '서버에 연결 중입니다... 연결 완료 후 자동 입장됩니다.';
          dom.joinErrorText.classList.remove('hidden');
        }
        state.online.socket.once('connect', () => {
          if (isOnlineMode() && !state.online.joined) {
            state.online.socket.emit('join_game', { nickname: raw, clientId });
          }
        });
      }
    });
  }

  function emitStartOnlineGame() {
    if (!isOnlineMode() || !state.online.socket || !state.online.isHost) return;
    state.online.socket.emit('start_online_game');
  }

  if (dom.onlineStartBtn) {
    dom.onlineStartBtn.addEventListener('click', () => emitStartOnlineGame());
  }
  if (dom.waitingOverlayStartBtn) {
    dom.waitingOverlayStartBtn.addEventListener('click', () => emitStartOnlineGame());
  }

  if (dom.onlineRematchBtn) {
    dom.onlineRematchBtn.addEventListener('click', () => emitOnlineRematch());
  }

  dom.undoBtn.addEventListener('click', () => undoMove());
  dom.newGameBtn.addEventListener('click', () => {
    if (isOnlineMode()) {
      emitOnlineRematch();
    } else {
      startNewGame();
    }
  });
  dom.playAgainBtn.addEventListener('click', () => {
    if (isOnlineMode()) {
      emitOnlineRematch();
    } else {
      startNewGame();
    }
  });

  if (dom.useHeldItemBtn) {
    dom.useHeldItemBtn.addEventListener('click', () => {
      if (
        game.pendingItem &&
        game.pendingItem.fromHeld &&
        (game.pendingItem.sourceSlot || 'normal') === 'normal' &&
        isHumanTurn()
      ) {
        cancelPendingItemAction();
      } else {
        activateHeldItemAction('normal');
      }
    });
  }

  if (dom.toOverclockBtn) {
    dom.toOverclockBtn.addEventListener('click', () => {
      transferHeldToOverclockAction();
    });
  }

  if (dom.useOverclockItemBtn) {
    dom.useOverclockItemBtn.addEventListener('click', () => {
      if (
        game.pendingItem &&
        game.pendingItem.fromHeld &&
        game.pendingItem.sourceSlot === 'overclock' &&
        isHumanTurn()
      ) {
        cancelPendingItemAction();
      } else {
        activateHeldItemAction('overclock');
      }
    });
  }

  const bindMobileSlotTap = (boxEl, slot) => {
    if (!boxEl) return;
    boxEl.addEventListener('click', (e) => {
      if (e.target && e.target.closest && e.target.closest('button')) return;
      if (!isMobileTouchUX()) return;
      const viewerColor = getViewerColor() || game.currentPlayer;
      const isCancelable = Boolean(
        game.pendingItem &&
        game.pendingItem.fromHeld &&
        (game.pendingItem.sourceSlot || 'normal') === slot &&
        viewerColor === game.pendingItem.player &&
        isHumanTurn()
      );
      if (isCancelable) {
        cancelPendingItemAction();
        return;
      }
      const heldMap = game.heldItems || {};
      const ocMap = game.overclockItems || {};
      const hasItem = Boolean(slot === 'overclock' ? ocMap[viewerColor] : heldMap[viewerColor]);
      const isMyActiveTurn = Boolean(
        isHumanTurn() &&
        !game.pendingItem &&
        !game.pendingBonusPlacements &&
        viewerColor === game.currentPlayer &&
        !isAIPlayer(game.currentPlayer)
      );
      if (state.mobileSelectedSlot === slot && hasItem && isMyActiveTurn) {
        activateHeldItemAction(slot);
        return;
      }
      state.mobileSelectedSlot = slot;
      state.mobileInspectedTrait = null;
      state.touchPreviewCell = null;
      soundFX.playStepSelect();
      updateMobileActionInfoBar();
      requestRender();
    });
  };
  bindMobileSlotTap(dom.myHeldItemBox, 'normal');
  bindMobileSlotTap(dom.overclockSlotBox, 'overclock');

  if (dom.cancelItemBtn) {
    dom.cancelItemBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      cancelPendingItemAction();
    });
  }
  if (dom.cancelChoiceItemBtn) {
    dom.cancelChoiceItemBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      cancelPendingItemAction();
    });
  }
  if (dom.closeBoardCenterPopupBtn) {
    dom.closeBoardCenterPopupBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      hideBoardCenterPopup();
    });
  }

  // =========================================================================
  // 29-Item Codex Modal & 5x5 Real-Time VFX Preview Engine
  // =========================================================================
  const CODEX_LOOP_MS = 2500;
  const CODEX_CAST_DELAY_MS = 420;

  function codexGridToPixel(r, c) {
    return {
      x: state.codex.padding + c * state.codex.cellSize,
      y: state.codex.padding + r * state.codex.cellSize
    };
  }

  function ensureCodexCanvasResources() {
    const cx = state.codex;
    const canvas = dom.codexPreviewCanvas;
    if (!canvas) return false;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const cssSize = 220;
    const targetW = Math.floor(cssSize * dpr);
    const targetH = Math.floor(cssSize * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    cx.cssSize = cssSize;
    cx.dpr = dpr;
    cx.padding = 22;
    cx.cellSize = (cssSize - cx.padding * 2) / 4;

    const woodKey = `codex_${cssSize}_${dpr}`;
    if (cx.woodKey !== woodKey) {
      cx.woodCanvas = buildBoardBaseCanvas(cssSize, dpr, 5, cx.padding, cx.cellSize, [{ r: 2, c: 2 }]);
      cx.woodKey = woodKey;
    }

    const stoneRadius = cx.cellSize * 0.41;
    const spriteKey = `codex_${stoneRadius.toFixed(2)}_${dpr}`;
    if (cx.spriteKey !== spriteKey) {
      cx.stoneSprites = buildStoneSprites(stoneRadius, dpr);
      cx.spriteKey = spriteKey;
    }
    return true;
  }

  function getCodexPreset(itemId) {
    return ITEM_CODEX_PRESETS[itemId] || ITEM_CODEX_PRESETS.barrier_3x3 || null;
  }

  function getCodexActiveSpec() {
    const preset = getCodexPreset(state.codex.selectedId);
    if (!preset) return null;
    const meta = ITEM_META[state.codex.selectedId];
    const allowOc = Boolean(meta && meta.tier !== 'mythic' && preset.overclock);
    return state.codex.isOverclock && allowOc ? preset.overclock : preset.cast;
  }

  function clearCodexVfx(cx) {
    cx.vfx = {
      colorAreaAnims: [],
      colorMorphAnims: [],
      convertWaveAnims: [],
      stoneMoveAnims: [],
      deployAnims: [],
      explosionAnims: [],
      destroyedStoneAnims: [],
      overclockPulseAnims: [],
      swapAnim: null,
      shockwaveAnim: null,
      destroyAnim: null,
      barrierAnim: null,
      laserAnim: null,
      calamityStrikeAnims: [],
      infectAnim: null,
      reverseAnim: null,
      overclockFlashUntil: 0
    };
  }

  function resetCodexCycle(cycleIdx) {
    const cx = state.codex;
    const preset = getCodexPreset(cx.selectedId);
    const b = Array.from({ length: 5 }, () => Array(5).fill(EMPTY));
    const placedMarkers = [];
    if (preset && Array.isArray(preset.initialStones)) {
      for (let i = 0; i < preset.initialStones.length; i++) {
        const s = preset.initialStones[i];
        if (s.r >= 0 && s.r < 5 && s.c >= 0 && s.c < 5) {
          b[s.r][s.c] = s.player;
          if (s.tag) {
            placedMarkers.push({ r: s.r, c: s.c, player: s.player, tag: s.tag, turnsLeft: s.turnsLeft, overclocked: Boolean(s.overclocked) });
          }
        }
      }
    }
    cx.board = b;
    cx.zones = preset && Array.isArray(preset.initialZones) ? preset.initialZones.map((z) => ({ ...z })) : [];
    cx.placedMarkers = placedMarkers;
    cx.immuneMarkers = [];
    cx.boxMarkers = [];
    cx.chainCells = [];
    cx.bonusBracket = null;
    cx.batonPos = null;
    cx.pendingExplosionSpec = null;
    cx.pendingExplosionAt = 0;
    const spec = getCodexActiveSpec();
    cx.badgeText = '';
    cx.captionText = spec && spec.caption ? spec.caption : '';
    cx.triggeredCycle = -1;
    cx.currentCycleIdx = cycleIdx;
    clearCodexVfx(cx);
  }

  function triggerCodexDemoAt(now, cycleIdx) {
    const cx = state.codex;
    const meta = ITEM_META[cx.selectedId];
    const spec = getCodexActiveSpec();
    if (!meta || !spec) return;

    cx.triggeredCycle = cycleIdx;
    const isOc = Boolean(spec.overclocked);
    const vfx = cx.vfx;

    if (spec.clearInitialZones) {
      cx.zones = [];
    }
    if (spec.badgeText) {
      cx.badgeText = spec.badgeText;
    } else if (isOc) {
      cx.badgeText = '⚡ 오버클럭 발동!';
    }
    if (spec.bonusBracket) {
      cx.bonusBracket = { ...spec.bonusBracket };
    }
    if (spec.batonPos) {
      cx.batonPos = { ...spec.batonPos };
    }

    const pushZone = (r, c, kind, turnsLeft, extraOc = false) => {
      cx.zones = cx.zones.filter((z) => !(z.r === r && z.c === c));
      cx.zones.push({ r, c, kind, turnsLeft, overclocked: extraOc });
    };

    const delayFuse = spec.kind === 'bomb_stone' || spec.kind === 'landmine';

    if (!delayFuse && Array.isArray(spec.destroyed)) {
      for (let i = 0; i < spec.destroyed.length; i++) {
        const d = spec.destroyed[i];
        if (d.r >= 0 && d.r < 5 && d.c >= 0 && d.c < 5) {
          cx.board[d.r][d.c] = EMPTY;
          vfx.destroyedStoneAnims.push({
            r: d.r,
            c: d.c,
            stone: d.stone,
            startTime: now,
            shatterDuration: 760,
            duration: 1900
          });
        }
      }
    }

    if (Array.isArray(spec.placed)) {
      for (let i = 0; i < spec.placed.length; i++) {
        const p = spec.placed[i];
        if (p.r >= 0 && p.r < 5 && p.c >= 0 && p.c < 5) {
          cx.board[p.r][p.c] = p.player;
          if (p.tag) {
            cx.placedMarkers = cx.placedMarkers.filter((m) => !(m.r === p.r && m.c === p.c));
            cx.placedMarkers.push({ ...p });
          }
        }
      }
    }

    if (spec.clearZones) {
      cx.zones = [];
    }
    if (Array.isArray(spec.chainCells)) {
      cx.chainCells = spec.chainCells.map((p) => ({ r: p.r, c: p.c }));
    } else {
      cx.chainCells = [];
    }
    if (Array.isArray(spec.immune)) {
      for (let i = 0; i < spec.immune.length; i++) {
        cx.immuneMarkers.push({ ...spec.immune[i], overclocked: isOc });
      }
    }
    if (Array.isArray(spec.immuneCells)) {
      for (let i = 0; i < spec.immuneCells.length; i++) {
        cx.immuneMarkers.push({ ...spec.immuneCells[i] });
      }
    }

    if (Array.isArray(spec.boxes)) {
      for (let i = 0; i < spec.boxes.length; i++) {
        cx.boxMarkers.push({ ...spec.boxes[i] });
      }
    }

    if (Array.isArray(spec.areaCells)) {
      vfx.colorAreaAnims.push({
        cells: spec.areaCells,
        areaSize: spec.areaSize || 3,
        overclocked: isOc,
        startTime: now,
        duration: isOc ? 1850 : 1650
      });
    }

    if (Array.isArray(spec.changes)) {
      const cat = meta.category || 'chaos';
      for (let i = 0; i < spec.changes.length; i++) {
        const ch = spec.changes[i];
        if (ch.r >= 0 && ch.r < 5 && ch.c >= 0 && ch.c < 5) {
          cx.board[ch.r][ch.c] = ch.to;
          vfx.colorMorphAnims.push({
            r: ch.r,
            c: ch.c,
            from: ch.from,
            to: ch.to,
            startTime: now,
            morphDuration: 920,
            duration: 1950
          });
          vfx.convertWaveAnims.push({
            r: ch.r,
            c: ch.c,
            category: cat,
            startTime: now,
            duration: 1950
          });
        }
      }
    }

    if (Array.isArray(spec.moves) && spec.moves.length > 0) {
      for (let i = 0; i < spec.moves.length; i++) {
        const mv = spec.moves[i];
        cx.board[mv.from.r][mv.from.c] = EMPTY;
      }
      for (let i = 0; i < spec.moves.length; i++) {
        const mv = spec.moves[i];
        cx.board[mv.to.r][mv.to.c] = mv.stone;
      }
      vfx.stoneMoveAnims.push({
        kind: spec.kind,
        center: spec.target,
        radius: spec.radius,
        axis: spec.axis,
        moves: spec.moves,
        overclocked: isOc,
        startTime: now,
        flyDuration: 580,
        duration: 1950
      });
    }

    if (spec.kind === 'barrier_3x3') {
      const cells = spec.cells || [];
      for (let i = 0; i < cells.length; i++) {
        if (cx.board[cells[i].r][cells[i].c] === EMPTY) {
          pushZone(cells[i].r, cells[i].c, 'barrier', spec.turnsLeft || 6, isOc);
        }
      }
      vfx.barrierAnim = { cells, overclocked: isOc, startTime: now, duration: 700 };
    } else if (spec.kind === 'stone_wall') {
      vfx.deployAnims.push({
        kind: 'stone_wall',
        player: BLACK,
        cells: spec.cells || [],
        overclocked: isOc,
        startTime: now,
        duration: isOc ? 1550 : 1200
      });
    } else if (spec.kind === 'temp_shield') {
      vfx.deployAnims.push({
        kind: 'temp_shield',
        player: BLACK,
        r: spec.target.r,
        c: spec.target.c,
        overclocked: isOc,
        startTime: now,
        duration: isOc ? 1750 : 1350
      });
    } else if (spec.kind === 'sanctuary') {
      const cells = spec.cells || [];
      for (let i = 0; i < cells.length; i++) {
        pushZone(cells[i].r, cells[i].c, 'sanctuary', spec.turnsLeft || 3, isOc);
      }
      vfx.deployAnims.push({
        kind: 'sanctuary',
        player: BLACK,
        r: spec.target.r,
        c: spec.target.c,
        cells,
        overclocked: isOc,
        startTime: now,
        duration: 1900
      });
    } else if (spec.kind === 'double_place') {
      vfx.deployAnims.push({
        kind: 'double_place',
        player: BLACK,
        cells: spec.cells || [],
        minDist: spec.minDist || 4,
        overclocked: isOc,
        startTime: now,
        duration: isOc ? 1750 : 1300
      });
    } else if (spec.kind === 'absolute_domain') {
      const domCells = spec.domainCells || [];
      for (let i = 0; i < domCells.length; i++) {
        pushZone(domCells[i].r, domCells[i].c, 'domain', spec.turnsLeft || 9, false);
      }
      vfx.deployAnims.push({
        kind: 'absolute_domain',
        player: BLACK,
        r: spec.target.r,
        c: spec.target.c,
        cells: domCells,
        overclocked: false,
        startTime: now,
        duration: 1650
      });
    } else if (spec.kind === 'force_target') {
      const fCells = spec.cells || [];
      for (let i = 0; i < fCells.length; i++) {
        pushZone(fCells[i].r, fCells[i].c, 'forced', fCells[i].order || (i + 1), isOc);
      }
      vfx.deployAnims.push({
        kind: 'force_target',
        player: BLACK,
        cells: fCells,
        overclocked: isOc,
        startTime: now,
        duration: 1550
      });
    } else if (spec.kind === 'destroy_place') {
      vfx.destroyAnim = {
        r: spec.target.r,
        c: spec.target.c,
        prevStone: WHITE,
        overclocked: isOc,
        startTime: now,
        duration: 750
      };
    } else if (spec.kind === 'bomb_stone') {
      vfx.deployAnims.push({
        kind: 'bomb_stone',
        player: BLACK,
        r: spec.target.r,
        c: spec.target.c,
        areaSize: spec.areaSize || 3,
        overclocked: isOc,
        startTime: now,
        duration: 850
      });
      cx.pendingExplosionSpec = {
        kind: 'bomb',
        center: spec.target,
        cells: spec.explosionCells || [],
        areaSize: spec.areaSize || 3,
        destroyed: spec.destroyed || [],
        overclocked: isOc,
        removeBombAtCenter: true
      };
      cx.pendingExplosionAt = now + 720;
    } else if (spec.kind === 'line_laser') {
      const burns = spec.burnCells || [];
      for (let i = 0; i < burns.length; i++) {
        pushZone(burns[i].r, burns[i].c, 'fire', spec.burnTurns || 6, isOc);
      }
      vfx.laserAnim = {
        anchor: spec.anchor,
        axis: spec.axis,
        width: spec.width || 1,
        lanes: spec.lanes || [],
        cells: burns,
        overclocked: isOc,
        startTime: now,
        duration: 1100
      };
    } else if (spec.kind === 'calamity_doom') {
      const targetPt = spec.target || { r: 2, c: 2 };
      vfx.calamityStrikeAnims.push({
        r: targetPt.r,
        c: targetPt.c,
        owner: BLACK,
        stone: WHITE,
        startTime: now,
        duration: 1150
      });
    } else if (spec.kind === 'shockwave') {
      vfx.shockwaveAnim = {
        r: spec.target.r,
        c: spec.target.c,
        radius: spec.radius || 1,
        overclocked: isOc,
        startTime: now,
        duration: isOc ? 980 : 720
      };
    } else if (spec.kind === 'swap') {
      const { own, opp } = spec;
      cx.board[own.r][own.c] = opp.player;
      cx.board[opp.r][opp.c] = own.player;
      vfx.swapAnim = {
        own,
        opp,
        overclocked: isOc,
        startTime: now,
        flyDuration: 620,
        duration: 1950
      };
    } else if (spec.kind === 'chain_infect') {
      vfx.infectAnim = {
        center: spec.target,
        infected: spec.changes || [],
        maxCount: spec.maxCount || 4,
        overclocked: isOc,
        startTime: now,
        duration: isOc ? 1200 : 950
      };
    } else if (spec.kind === 'landmine') {
      const zList = spec.zones || [];
      for (let i = 0; i < zList.length; i++) {
        pushZone(zList[i].r, zList[i].c, 'mine', zList[i].turnsLeft || 9, isOc);
      }
      cx.pendingExplosionSpec = {
        kind: 'mine',
        center: spec.target,
        cells: spec.explosionCells || [],
        areaSize: 2,
        destroyed: spec.destroyed || [],
        overclocked: isOc,
        removeBombAtCenter: false
      };
      cx.pendingExplosionAt = now + 520;
    } else if (spec.kind === 'reverse_turn') {
      vfx.reverseAnim = {
        turnDirection: spec.turnDirection || -1,
        overclocked: isOc,
        startTime: now,
        duration: 1200
      };
    } else if (spec.kind === 'drop_joker') {
      vfx.deployAnims.push({
        kind: 'drop_joker',
        player: BLACK,
        cells: spec.cells || [],
        overclocked: isOc,
        startTime: now,
        duration: isOc ? 1300 : 980
      });
    } else if (spec.kind === 'enemy_of_enemy' && isOc && Array.isArray(spec.changes) && spec.changes.length >= 2) {
      vfx.deployAnims.push({
        kind: 'enemy_of_enemy',
        player: BLACK,
        cells: spec.changes.map((x) => ({ r: x.r, c: x.c })),
        overclocked: true,
        startTime: now,
        duration: 1900
      });
    } else if (spec.kind === 'pandora_drop') {
      vfx.deployAnims.push({
        kind: 'pandora_drop',
        player: BLACK,
        cells: spec.cells || [],
        overclocked: isOc,
        startTime: now,
        duration: isOc ? 1450 : 1080
      });
    } else if (spec.kind === 'meteor_sacrifice') {
      vfx.explosionAnims.push({
        kind: 'bomb',
        center: spec.target || { r: 2, c: 2 },
        cells: spec.areaCells || [],
        areaSize: spec.areaSize || 3,
        overclocked: isOc,
        startTime: now,
        duration: 1150
      });
    } else if (spec.kind === 'slot_shift') {
      vfx.deployAnims.push({
        kind: 'slot_shift',
        player: BLACK,
        overclocked: isOc,
        startTime: now,
        duration: isOc ? 1250 : 950
      });
    } else if (Array.isArray(spec.zones) && spec.zones.length > 0) {
      for (let i = 0; i < spec.zones.length; i++) {
        const sz = spec.zones[i];
        pushZone(sz.r, sz.c, sz.kind, sz.turnsLeft || 3, isOc);
      }
    }

    if (isOc && spec.target) {
      vfx.overclockFlashUntil = now + 600;
      vfx.overclockPulseAnims.push({
        r: spec.target.r,
        c: spec.target.c,
        category: meta.category || 'chaos',
        startTime: now,
        duration: 760
      });
    }
  }

  function renderCodexPreview(now = performance.now()) {
    const cx = state.codex;
    if (!cx || !cx.isOpen || !dom.codexPreviewCanvas) return false;
    if (!ensureCodexCanvasResources()) return false;

    const canvas = dom.codexPreviewCanvas;
    const ctx = canvas.getContext('2d');
    const size = cx.cssSize;
    const dpr = cx.dpr;
    const cell = cx.cellSize;
    const stoneRadius = cell * 0.41;

    if (!cx.loopStart) cx.loopStart = now;
    const elapsedLoop = Math.max(0, now - cx.loopStart);
    const cycleIdx = Math.floor(elapsedLoop / CODEX_LOOP_MS);
    const phaseMs = elapsedLoop % CODEX_LOOP_MS;

    if (cx.currentCycleIdx !== cycleIdx) {
      resetCodexCycle(cycleIdx);
    }
    if (phaseMs >= CODEX_CAST_DELAY_MS && cx.triggeredCycle !== cycleIdx) {
      triggerCodexDemoAt(now, cycleIdx);
    }
    if (cx.pendingExplosionSpec && now >= cx.pendingExplosionAt) {
      const pEx = cx.pendingExplosionSpec;
      cx.pendingExplosionSpec = null;
      if (pEx.removeBombAtCenter && cx.board[pEx.center.r]) {
        cx.board[pEx.center.r][pEx.center.c] = EMPTY;
        cx.placedMarkers = cx.placedMarkers.filter((m) => !(m.r === pEx.center.r && m.c === pEx.center.c));
      }
      for (let i = 0; i < pEx.destroyed.length; i++) {
        const d = pEx.destroyed[i];
        if (d.r >= 0 && d.r < 5 && d.c >= 0 && d.c < 5) {
          cx.board[d.r][d.c] = EMPTY;
          cx.vfx.destroyedStoneAnims.push({
            r: d.r,
            c: d.c,
            stone: d.stone,
            startTime: now,
            shatterDuration: 720,
            duration: 1300
          });
        }
      }
      cx.vfx.explosionAnims.push({
        kind: pEx.kind,
        center: pEx.center,
        cells: pEx.cells,
        areaSize: pEx.areaSize,
        overclocked: pEx.overclocked,
        startTime: now,
        duration: 980
      });
    }

    const spec = getCodexActiveSpec();
    const isOc = Boolean(spec && spec.overclocked);

    if (dom.codexLoopProgressFill) {
      dom.codexLoopProgressFill.style.width = `${Math.min(100, (phaseMs / CODEX_LOOP_MS) * 100).toFixed(1)}%`;
      dom.codexLoopProgressFill.classList.toggle('is-oc', isOc);
    }
    if (dom.codexStageBadge) {
      if (phaseMs < CODEX_CAST_DELAY_MS) {
        dom.codexStageBadge.textContent = isOc ? '⚡ 강화 조준' : '대상 조준';
      } else {
        dom.codexStageBadge.textContent = cx.badgeText || (isOc ? '⚡ 오버클럭 발동' : '효과 발동 중');
      }
      dom.codexStageBadge.classList.toggle('is-oc', isOc);
    }

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.beginPath();
    ctx.rect(0, 0, size, size);
    ctx.clip();

    if (cx.woodCanvas) {
      ctx.drawImage(cx.woodCanvas, 0, 0, size, size);
    } else {
      ctx.fillStyle = '#F2EFE9';
      ctx.fillRect(0, 0, size, size);
    }

    // 1. Zones (봉인 · 화염 · 십자화염 · 성역 · 전용구역 · 지뢰 · 강제착수)
    const padBox = cell * 0.43;
    for (let i = 0; i < cx.zones.length; i++) {
      const z = cx.zones[i];
      const pt = codexGridToPixel(z.r, z.c);
      ctx.save();
      if (z.kind === 'barrier') {
        ctx.fillStyle = z.overclocked ? 'rgba(254, 243, 199, 0.56)' : 'rgba(224, 242, 254, 0.65)';
        ctx.strokeStyle = z.overclocked ? '#D4A017' : '#0284C7';
        ctx.lineWidth = z.overclocked ? 2 : 1.4;
        ctx.fillRect(pt.x - padBox, pt.y - padBox, padBox * 2, padBox * 2);
        ctx.strokeRect(pt.x - padBox, pt.y - padBox, padBox * 2, padBox * 2);
        if (z.overclocked) {
          ctx.strokeStyle = 'rgba(245, 190, 50, 0.9)';
          ctx.lineWidth = 1;
          ctx.strokeRect(pt.x - padBox * 0.78, pt.y - padBox * 0.78, padBox * 1.56, padBox * 1.56);
        }
        ctx.font = `800 ${Math.max(8, Math.round(cell * 0.25))}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = z.overclocked ? '#92400E' : '#0369A1';
        ctx.fillText(z.overclocked ? `${z.turnsLeft}✦` : `🔒${z.turnsLeft}`, pt.x, pt.y);
      } else if (z.kind === 'fire') {
        ctx.fillStyle = 'rgba(239, 68, 68, 0.24)';
        ctx.strokeStyle = 'rgba(220, 38, 38, 0.78)';
        ctx.lineWidth = 1.4;
        ctx.fillRect(pt.x - padBox, pt.y - padBox, padBox * 2, padBox * 2);
        ctx.strokeRect(pt.x - padBox, pt.y - padBox, padBox * 2, padBox * 2);
        ctx.font = `700 ${Math.max(8, Math.round(cell * 0.26))}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#B91C1C';
        ctx.fillText(`🔥${z.turnsLeft}`, pt.x, pt.y);
      } else if (z.kind === 'sanctuary') {
        ctx.fillStyle = z.overclocked ? 'rgba(254, 249, 195, 0.30)' : 'rgba(16, 185, 129, 0.22)';
        ctx.strokeStyle = z.overclocked ? 'rgba(212, 160, 23, 0.86)' : 'rgba(5, 150, 105, 0.75)';
        ctx.lineWidth = 1.4;
        ctx.fillRect(pt.x - padBox, pt.y - padBox, padBox * 2, padBox * 2);
        ctx.strokeRect(pt.x - padBox, pt.y - padBox, padBox * 2, padBox * 2);
      } else if (z.kind === 'domain') {
        ctx.fillStyle = 'rgba(236, 72, 153, 0.18)';
        ctx.strokeStyle = 'rgba(190, 24, 93, 0.82)';
        ctx.lineWidth = 1.4;
        ctx.fillRect(pt.x - padBox, pt.y - padBox, padBox * 2, padBox * 2);
        ctx.strokeRect(pt.x - padBox, pt.y - padBox, padBox * 2, padBox * 2);
        ctx.font = `800 ${Math.max(7, Math.round(cell * 0.22))}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#9D174D';
        ctx.fillText(`👑${z.turnsLeft}`, pt.x, pt.y);
      } else if (z.kind === 'mine') {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, stoneRadius * 0.78, 0, Math.PI * 2);
        ctx.fillStyle = z.overclocked ? 'rgba(212, 160, 23, 0.24)' : 'rgba(201, 106, 27, 0.20)';
        ctx.fill();
        ctx.setLineDash([3, 2]);
        ctx.strokeStyle = z.overclocked ? '#D4A017' : '#C96A1B';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.font = `700 ${Math.max(8, Math.round(cell * 0.28))}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#9A3412';
        ctx.fillText('🧨', pt.x, pt.y);
      } else if (z.kind === 'forced') {
        if (z.overclocked) {
          drawCoralGoldTargetBrackets(ctx, pt.x, pt.y, cell * 0.36, cell, 0.95);
        } else {
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, cell * 0.34, 0, Math.PI * 2);
          ctx.strokeStyle = '#DB2777';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        ctx.font = `800 ${Math.max(8, Math.round(cell * 0.26))}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#BE185D';
        ctx.fillText(z.overclocked ? String(z.turnsLeft) : '🎯', pt.x, pt.y);
      } else if (z.kind === 'cloud') {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, cell * 0.38, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(51, 65, 85, 0.26)';
        ctx.fill();
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.font = `700 ${Math.max(10, Math.round(cell * 0.36))}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#0F172A';
        ctx.fillText('🌩️', pt.x, pt.y + 0.5);
      } else if (z.kind === 'soot') {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, cell * 0.36, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(71, 85, 105, 0.22)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(100, 116, 139, 0.65)';
        ctx.lineWidth = 1.3;
        ctx.stroke();
      } else if (z.kind === 'smoke') {
        ctx.fillStyle = z.overclocked ? 'rgba(100, 116, 139, 0.38)' : 'rgba(148, 163, 184, 0.34)';
        ctx.strokeStyle = z.overclocked ? '#D4A017' : 'rgba(71, 85, 105, 0.72)';
        ctx.lineWidth = 1.4;
        ctx.fillRect(pt.x - padBox, pt.y - padBox, padBox * 2, padBox * 2);
        ctx.strokeRect(pt.x - padBox, pt.y - padBox, padBox * 2, padBox * 2);
        ctx.font = `700 ${Math.max(8, Math.round(cell * 0.24))}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#334155';
        ctx.fillText('🌫️', pt.x, pt.y + 0.5);
      } else if (z.kind === 'lava') {
        ctx.fillStyle = 'rgba(234, 88, 12, 0.28)';
        ctx.strokeStyle = z.overclocked ? '#D4A017' : '#C2410C';
        ctx.lineWidth = 1.5;
        ctx.fillRect(pt.x - padBox, pt.y - padBox, padBox * 2, padBox * 2);
        ctx.strokeRect(pt.x - padBox, pt.y - padBox, padBox * 2, padBox * 2);
        ctx.font = `800 ${Math.max(8, Math.round(cell * 0.25))}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#9A3412';
        ctx.fillText(`🌋${z.turnsLeft}`, pt.x, pt.y + 0.5);
      } else if (z.kind === 'guardian') {
        ctx.fillStyle = z.overclocked ? 'rgba(212, 160, 23, 0.16)' : 'rgba(56, 189, 248, 0.16)';
        ctx.strokeStyle = z.overclocked ? '#D4A017' : 'rgba(2, 132, 199, 0.65)';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([3, 2]);
        ctx.fillRect(pt.x - padBox, pt.y - padBox, padBox * 2, padBox * 2);
        ctx.strokeRect(pt.x - padBox, pt.y - padBox, padBox * 2, padBox * 2);
        ctx.setLineDash([]);
      } else if (z.kind === 'afterimage') {
        drawStone(ctx, pt.x, pt.y, stoneRadius, BLACK, 0.42, 0.96, cx.stoneSprites);
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, stoneRadius * 1.08, 0, Math.PI * 2);
        ctx.setLineDash([3, 2]);
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (z.kind === 'ember') {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, cell * 0.34, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(249, 115, 22, 0.28)';
        ctx.fill();
        ctx.strokeStyle = z.overclocked ? '#D4A017' : '#EA580C';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.font = `800 ${Math.max(8, Math.round(cell * 0.26))}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#9A3412';
        ctx.fillText(`🔥${z.turnsLeft}`, pt.x, pt.y + 0.5);
      } else if (z.kind === 'ice') {
        ctx.fillStyle = 'rgba(186, 230, 253, 0.48)';
        ctx.strokeStyle = z.overclocked ? '#D4A017' : '#38BDF8';
        ctx.lineWidth = 1.3;
        ctx.fillRect(pt.x - padBox, pt.y - padBox, padBox * 2, padBox * 2);
        ctx.strokeRect(pt.x - padBox, pt.y - padBox, padBox * 2, padBox * 2);
      } else if (z.kind === 'mimic') {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, cell * 0.34, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(147, 51, 234, 0.86)';
        ctx.fill();
        ctx.strokeStyle = z.overclocked ? '#FDE047' : '#E9D5FF';
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.font = `800 ${Math.max(9, Math.round(cell * 0.32))}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText('👾', pt.x, pt.y + 0.5);
      }
      ctx.restore();
    }

    // Pandora ? Boxes
    for (let i = 0; i < cx.boxMarkers.length; i++) {
      const bm = cx.boxMarkers[i];
      const pt = codexGridToPixel(bm.r, bm.c);
      const bRad = cell * 0.32;
      ctx.save();
      ctx.fillStyle = bm.rarity === 'rare' ? '#EDE9FE' : '#FEF3C7';
      ctx.strokeStyle = bm.rarity === 'rare' ? '#7C3AED' : '#D97706';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(pt.x - bRad, pt.y - bRad, bRad * 2, bRad * 2, 5);
      ctx.fill();
      ctx.stroke();
      ctx.font = `800 ${Math.max(10, Math.round(cell * 0.34))}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = bm.rarity === 'rare' ? '#5B21B6' : '#92400E';
      ctx.fillText('?', pt.x, pt.y + 0.5);
      ctx.restore();
    }

    // Compute in-flight hide sets so moving stones don't duplicate
    let codexSwapHideSet = null;
    if (cx.vfx.swapAnim && now - cx.vfx.swapAnim.startTime < (cx.vfx.swapAnim.flyDuration || 620)) {
      codexSwapHideSet = new Set([
        cx.vfx.swapAnim.own.r * 5 + cx.vfx.swapAnim.own.c,
        cx.vfx.swapAnim.opp.r * 5 + cx.vfx.swapAnim.opp.c
      ]);
    }
    let codexMoveHideSet = null;
    for (let i = 0; i < cx.vfx.stoneMoveAnims.length; i++) {
      const ma = cx.vfx.stoneMoveAnims[i];
      if (now - ma.startTime < (ma.flyDuration || 580) && Array.isArray(ma.moves)) {
        if (!codexMoveHideSet) codexMoveHideSet = new Set();
        for (let j = 0; j < ma.moves.length; j++) {
          codexMoveHideSet.add(ma.moves[j].to.r * 5 + ma.moves[j].to.c);
        }
      }
    }

    // 2. Stones & Walls
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 5; c++) {
        const val = cx.board[r][c];
        if (val === EMPTY) continue;
        const key = r * 5 + c;
        if ((codexSwapHideSet && codexSwapHideSet.has(key)) || (codexMoveHideSet && codexMoveHideSet.has(key))) {
          continue;
        }
        const pt = codexGridToPixel(r, c);
        if (val === WALL) {
          const wSize = cell * 0.78;
          const wHalf = wSize * 0.5;
          ctx.save();
          ctx.fillStyle = isOc ? '#64707D' : '#7A828E';
          ctx.fillRect(pt.x - wHalf, pt.y - wHalf, wSize, wSize);
          ctx.strokeStyle = isOc ? '#D4A017' : '#334155';
          ctx.lineWidth = isOc ? 2.2 : 1.6;
          ctx.strokeRect(pt.x - wHalf, pt.y - wHalf, wSize, wSize);
          ctx.font = `800 ${Math.max(8, Math.round(cell * 0.25))}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = isOc ? '#FEF08A' : '#F8FAFC';
          ctx.fillText('벽', pt.x, pt.y + 0.5);
          ctx.restore();
          continue;
        }
        if (val === JOKER) {
          drawJokerStone(ctx, pt.x, pt.y, stoneRadius, 1, 1, 0, cx.stoneSprites);
          continue;
        }
        drawStone(ctx, pt.x, pt.y, stoneRadius, val, 1, 1, cx.stoneSprites);

        const mk = cx.placedMarkers.find((m) => m.r === r && m.c === c);
        if (mk && mk.tag === 'shield') {
          ctx.save();
          if (mk.overclocked) {
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, stoneRadius * 1.15, 0, Math.PI * 2);
            ctx.strokeStyle = '#D4A017';
            ctx.lineWidth = 1.8;
            ctx.stroke();
          }
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, stoneRadius * 1.03, 0, Math.PI * 2);
          ctx.strokeStyle = '#2B6CB0';
          ctx.lineWidth = 1.8;
          ctx.stroke();
          ctx.font = `800 ${Math.max(8, Math.round(stoneRadius * 0.8))}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = mk.overclocked ? '#FEF08A' : '#EDF5FF';
          ctx.fillText(String(mk.turnsLeft || 9), pt.x, pt.y + 0.5);
          ctx.restore();
        } else if (mk && mk.tag === 'bomb') {
          ctx.save();
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, stoneRadius * 1.08, 0, Math.PI * 2);
          ctx.setLineDash([4, 2]);
          ctx.strokeStyle = mk.overclocked ? '#D4A017' : '#EA580C';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.font = `800 ${Math.max(8, Math.round(stoneRadius * 0.72))}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#FFE4E6';
          ctx.fillText(`💣${mk.turnsLeft || 3}`, pt.x, pt.y + 0.5);
          ctx.restore();
        } else if (mk && mk.tag === 'fake') {
          ctx.save();
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, stoneRadius * 1.08, 0, Math.PI * 2);
          ctx.setLineDash([4, 2]);
          ctx.strokeStyle = mk.overclocked ? '#D4A017' : '#C96A1B';
          ctx.lineWidth = 1.8;
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.font = `800 ${Math.max(7, Math.round(cell * 0.2))}px "Pretendard Variable", Pretendard, system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#FFF7ED';
          ctx.fillText('가짜', pt.x, pt.y + 0.5);
          ctx.restore();
        } else if (mk && (mk.tag === 'time_lock' || mk.tag === 'time_lock_oc')) {
          ctx.save();
          if (mk.tag === 'time_lock_oc') {
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, stoneRadius * 1.18, 0, Math.PI * 2);
            ctx.strokeStyle = '#D4A017';
            ctx.lineWidth = 1.8;
            ctx.stroke();
          }
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, stoneRadius * 1.05, 0, Math.PI * 2);
          ctx.strokeStyle = '#38BDF8';
          ctx.lineWidth = 1.6;
          ctx.stroke();
          ctx.font = `800 ${Math.max(8, Math.round(cell * 0.24))}px system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#F8FAFC';
          ctx.fillText('🕰️', pt.x, pt.y + 0.5);
          ctx.restore();
        } else if (mk && mk.tag === 'guardian') {
          ctx.save();
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, stoneRadius * 1.12, 0, Math.PI * 2);
          ctx.strokeStyle = isOc ? '#D4A017' : '#0EA5E9';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.font = `800 ${Math.max(8, Math.round(cell * 0.24))}px system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#E0F2FE';
          ctx.fillText(`🫧${mk.turnsLeft || 9}`, pt.x, pt.y + 0.5);
          ctx.restore();
        } else if (mk && mk.tag === 'thorn') {
          ctx.save();
          const spikes = 10;
          ctx.beginPath();
          for (let si = 0; si < spikes * 2; si++) {
            const ang = (si * Math.PI) / spikes;
            const rr = si % 2 === 0 ? stoneRadius * 1.24 : stoneRadius * 0.98;
            const sx = pt.x + Math.cos(ang) * rr;
            const sy = pt.y + Math.sin(ang) * rr;
            if (si === 0) ctx.moveTo(sx, sy);
            else ctx.lineTo(sx, sy);
          }
          ctx.closePath();
          ctx.strokeStyle = isOc ? '#D4A017' : '#E11D48';
          ctx.lineWidth = 1.7;
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    if (Array.isArray(cx.chainCells) && cx.chainCells.length >= 2) {
      const cPts = cx.chainCells.map((p) => codexGridToPixel(p.r, p.c));
      ctx.save();
      for (let i = 0; i < cPts.length; i++) {
        const pA = cPts[i];
        const pB = cPts[(i + 1) % cPts.length];
        if (cPts.length === 2 && i === 1) break;
        ctx.beginPath();
        ctx.moveTo(pA.x, pA.y);
        ctx.lineTo(pB.x, pB.y);
        ctx.strokeStyle = isOc ? '#D4A017' : '#DC2626';
        ctx.lineWidth = 3;
        ctx.setLineDash([5, 3]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      for (let i = 0; i < cPts.length; i++) {
        ctx.beginPath();
        ctx.arc(cPts[i].x, cPts[i].y, stoneRadius * 1.12, 0, Math.PI * 2);
        ctx.strokeStyle = isOc ? '#D4A017' : '#DC2626';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.restore();
    }

    // Immunity rings (Swap OC / Telekinesis / Absolute Domain)
    for (let i = 0; i < cx.immuneMarkers.length; i++) {
      const im = cx.immuneMarkers[i];
      if (cx.board[im.r][im.c] === EMPTY) continue;
      const pt = codexGridToPixel(im.r, im.c);
      ctx.save();
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, stoneRadius * 1.15, 0, Math.PI * 2);
      ctx.strokeStyle = im.overclocked ? '#D4A017' : '#0EA5E9';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    // Pre-cast target reticle during 0..420ms
    if (phaseMs < CODEX_CAST_DELAY_MS && spec && spec.target) {
      const tp = codexGridToPixel(spec.target.r, spec.target.c);
      const pulse = 0.55 + 0.45 * Math.sin(now * 0.015);
      ctx.save();
      ctx.beginPath();
      ctx.arc(tp.x, tp.y, cell * (0.36 + 0.06 * pulse), 0, Math.PI * 2);
      ctx.strokeStyle = isOc ? `rgba(212, 160, 23, ${(0.88 * pulse).toFixed(3)})` : `rgba(37, 99, 235, ${(0.85 * pulse).toFixed(3)})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // 3. Shared VFX Layers
    const codexRc = {
      ctx,
      now,
      cell,
      stoneRadius,
      size,
      n: 5,
      gridToPixel: codexGridToPixel,
      sprites: cx.stoneSprites,
      board: cx.board,
      isInActiveBounds: (rr, cc) => rr >= 0 && rr < 5 && cc >= 0 && cc < 5,
      safeZone: { minRow: 0, maxRow: 4, minCol: 0, maxCol: 4 }
    };

    cx.vfx.colorAreaAnims = renderColorAreaLayer(codexRc, cx.vfx.colorAreaAnims).list;
    cx.vfx.colorMorphAnims = renderColorMorphLayer(codexRc, cx.vfx.colorMorphAnims, {
      swap: codexSwapHideSet,
      move: codexMoveHideSet
    }).list;
    cx.vfx.convertWaveAnims = renderConvertWaveLayer(codexRc, cx.vfx.convertWaveAnims).list;
    cx.vfx.swapAnim = renderSwapEffect(codexRc, cx.vfx.swapAnim).anim;
    cx.vfx.shockwaveAnim = renderShockwaveEffect(codexRc, cx.vfx.shockwaveAnim).anim;
    cx.vfx.destroyAnim = renderDestroyEffect(codexRc, cx.vfx.destroyAnim).anim;
    cx.vfx.barrierAnim = renderBarrierEffect(codexRc, cx.vfx.barrierAnim).anim;
    cx.vfx.laserAnim = renderLaserEffect(codexRc, cx.vfx.laserAnim).anim;
    cx.vfx.infectAnim = renderInfectEffect(codexRc, cx.vfx.infectAnim).anim;
    cx.vfx.reverseAnim = renderReverseEffect(codexRc, cx.vfx.reverseAnim).anim;
    cx.vfx.stoneMoveAnims = renderStoneMoveLayer(codexRc, cx.vfx.stoneMoveAnims).list;
    cx.vfx.deployAnims = renderDeployLayer(codexRc, cx.vfx.deployAnims).list;
    cx.vfx.explosionAnims = renderExplosionLayer(codexRc, cx.vfx.explosionAnims).list;
    cx.vfx.calamityStrikeAnims = renderCalamityStrikeLayer(codexRc, cx.vfx.calamityStrikeAnims).list;
    cx.vfx.destroyedStoneAnims = renderDestroyedStoneLayer(codexRc, cx.vfx.destroyedStoneAnims).list;
    cx.vfx.overclockPulseAnims = renderOverclockPulseLayer(codexRc, cx.vfx.overclockPulseAnims).list;

    if (cx.bonusBracket) {
      const bp = codexGridToPixel(cx.bonusBracket.r, cx.bonusBracket.c);
      const pulse = 0.5 + 0.5 * Math.sin(now * 0.012);
      drawGoldAimBrackets(ctx, bp.x, bp.y, cell * 0.44, cell, pulse, true);
    }
    if (cx.batonPos) {
      const bt = codexGridToPixel(cx.batonPos.r, cx.batonPos.c);
      drawBatonRing(ctx, bt.x, bt.y, stoneRadius, cell, now, true);
    }

    renderOverclockFlashEffect(codexRc, cx.vfx.overclockFlashUntil);
    ctx.restore();
    return true;
  }

  function renderCodexModalDetails() {
    const cx = state.codex;
    const meta = ITEM_META[cx.selectedId];
    if (!meta) return;
    const preset = getCodexPreset(cx.selectedId);
    const catMeta = ITEM_CATEGORIES[meta.category];
    const tierMeta = ITEM_TIERS[meta.tier];
    const isMythic = meta.tier === 'mythic' || !(preset && preset.overclock);

    if (isMythic && cx.isOverclock) {
      cx.isOverclock = false;
    }

    if (dom.codexItemIcon) dom.codexItemIcon.textContent = meta.icon;
    if (dom.codexItemName) dom.codexItemName.textContent = meta.name;

    if (dom.codexItemCategory && catMeta) {
      dom.codexItemCategory.textContent = catMeta.label;
      dom.codexItemCategory.className = `cat-badge cat-badge-${catMeta.id}`;
    }
    if (dom.codexItemMapBadge) {
      const mId = meta.exclusiveMap || '';
      const mapBadgeNames = {
        lightning_plain: '⚡ 번개 평원',
        gale_canyon: '💨 강풍 협곡',
        fog_forest: '🌫️ 안개 숲',
        lava_zone: '🌋 용암 지대',
        treasure_vault: '✨ 보물 창고'
      };
      if (mId && mapBadgeNames[mId]) {
        dom.codexItemMapBadge.textContent = `${mapBadgeNames[mId]} 전용`;
        dom.codexItemMapBadge.className = `item-map-badge map-${mId}`;
      } else {
        dom.codexItemMapBadge.textContent = '맵 전용';
        dom.codexItemMapBadge.className = 'item-map-badge hidden';
      }
    }
    if (dom.codexItemTier && tierMeta) {
      dom.codexItemTier.textContent = tierMeta.label;
      dom.codexItemTier.className = `item-tier-tag item-tier-${tierMeta.id}`;
    }
    if (dom.codexItemActionCost) {
      dom.codexItemActionCost.textContent = meta.freeAction ? '차례 유지 (0턴)' : '턴 1회 소모';
    }

    if (dom.codexItemDesc) {
      dom.codexItemDesc.textContent = meta.desc || '';
    }
    if (dom.codexOverclockBox) {
      dom.codexOverclockBox.classList.toggle('is-disabled', isMythic);
    }
    if (dom.codexItemOverclockDesc) {
      dom.codexItemOverclockDesc.textContent = isMythic
        ? '신화 등급 아이템은 완성형 성능으로 오버클럭 슬롯 투입이 불가합니다.'
        : (meta.overclockDesc || '강화 효과 없음');
    }

    if (dom.codexModeNormalBtn) {
      dom.codexModeNormalBtn.classList.toggle('is-active', !cx.isOverclock);
      dom.codexModeNormalBtn.setAttribute('aria-pressed', String(!cx.isOverclock));
    }
    if (dom.codexModeOverclockBtn) {
      dom.codexModeOverclockBtn.disabled = isMythic;
      dom.codexModeOverclockBtn.classList.toggle('is-oc-active', !isMythic && cx.isOverclock);
      dom.codexModeOverclockBtn.setAttribute('aria-pressed', String(!isMythic && cx.isOverclock));
    }
    if (dom.codexMythicNotice) {
      dom.codexMythicNotice.classList.toggle('hidden', !isMythic);
    }

    const spec = getCodexActiveSpec();
    if (dom.codexPreviewCaption) {
      dom.codexPreviewCaption.textContent = spec && spec.caption ? spec.caption : '';
    }
  }

  function renderCodexItemGrid() {
    if (!dom.codexItemGrid) return;
    const filter = state.codex.categoryFilter || 'all';
    const list = ITEM_TYPES.filter((id) => {
      const m = ITEM_META[id];
      if (!m) return false;
      if (filter === 'all') return true;
      if (filter === 'map_exclusive') return Boolean(m.exclusiveMap);
      return m.category === filter;
    });
    const mapShortLabel = {
      lightning_plain: '⚡번개',
      gale_canyon: '💨강풍',
      fog_forest: '🌫️안개',
      lava_zone: '🌋용암',
      treasure_vault: '✨보물'
    };
    dom.codexItemGrid.innerHTML = '';
    for (let i = 0; i < list.length; i++) {
      const id = list[i];
      const meta = ITEM_META[id];
      const tierMeta = ITEM_TIERS[meta.tier];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = id === state.codex.selectedId ? 'codex-item-chip is-selected' : 'codex-item-chip';
      btn.dataset.itemId = id;
      btn.setAttribute('role', 'option');
      btn.setAttribute('aria-selected', String(id === state.codex.selectedId));

      const iconSpan = document.createElement('span');
      iconSpan.className = 'codex-item-chip-icon';
      iconSpan.textContent = meta.icon;
      btn.appendChild(iconSpan);

      const metaCol = document.createElement('div');
      metaCol.className = 'codex-item-chip-meta';
      const nameEl = document.createElement('span');
      nameEl.className = 'codex-item-chip-name';
      nameEl.textContent = meta.name;
      const tierEl = document.createElement('span');
      tierEl.className = 'codex-item-chip-tier';
      tierEl.textContent = meta.exclusiveMap && mapShortLabel[meta.exclusiveMap]
        ? `${tierMeta ? tierMeta.label : meta.tier} · ${mapShortLabel[meta.exclusiveMap]}`
        : (tierMeta ? tierMeta.label : meta.tier);
      metaCol.appendChild(nameEl);
      metaCol.appendChild(tierEl);
      btn.appendChild(metaCol);

      btn.addEventListener('click', () => selectCodexItem(id));
      dom.codexItemGrid.appendChild(btn);
    }
  }

  function selectCodexItem(itemId) {
    if (!ITEM_META[itemId]) return;
    state.codex.selectedId = itemId;
    const preset = getCodexPreset(itemId);
    if (ITEM_META[itemId].tier === 'mythic' || !(preset && preset.overclock)) {
      state.codex.isOverclock = false;
    }
    state.codex.loopStart = performance.now();
    state.codex.currentCycleIdx = -1;
    resetCodexCycle(0);
    renderCodexModalDetails();
    renderCodexItemGrid();
    requestRender();
  }

  function setCodexMode(isOc) {
    const preset = getCodexPreset(state.codex.selectedId);
    const meta = ITEM_META[state.codex.selectedId];
    if (isOc && (meta.tier === 'mythic' || !(preset && preset.overclock))) return;
    state.codex.isOverclock = Boolean(isOc);
    state.codex.loopStart = performance.now();
    state.codex.currentCycleIdx = -1;
    resetCodexCycle(0);
    renderCodexModalDetails();
    requestRender();
  }

  function setCodexCategory(cat) {
    state.codex.categoryFilter = cat || 'all';
    if (dom.codexCategoryTabs) {
      const tabs = dom.codexCategoryTabs.querySelectorAll('.codex-tab-btn');
      for (let i = 0; i < tabs.length; i++) {
        const active = tabs[i].dataset.cat === state.codex.categoryFilter;
        tabs[i].classList.toggle('is-active', active);
        tabs[i].setAttribute('aria-selected', String(active));
      }
    }
    renderCodexItemGrid();
  }

  function openItemCodex(initialItemId = null) {
    if (!dom.itemCodexOverlay) return;
    const myColor = getViewerColor() || game.currentPlayer;
    const myHeld = game.heldItems && game.heldItems[myColor];
    const myOc = game.overclockItems && game.overclockItems[myColor];
    const pickId = (initialItemId && ITEM_META[initialItemId])
      ? initialItemId
      : (myHeld && ITEM_META[myHeld.type]
          ? myHeld.type
          : (myOc && ITEM_META[myOc.type] ? myOc.type : state.codex.selectedId || ITEM_TYPES[0]));

    state.codex.isOpen = true;
    state.codex.selectedId = pickId;
    const preset = getCodexPreset(pickId);
    state.codex.isOverclock = Boolean(!initialItemId && !myHeld && myOc && preset && preset.overclock);
    state.codex.loopStart = performance.now();
    state.codex.currentCycleIdx = -1;
    ensureCodexCanvasResources();
    resetCodexCycle(0);
    renderCodexModalDetails();
    setCodexCategory('all');
    dom.itemCodexOverlay.classList.remove('hidden');
    requestRender(true);
  }

  function closeItemCodex() {
    if (!dom.itemCodexOverlay) return;
    state.codex.isOpen = false;
    dom.itemCodexOverlay.classList.add('hidden');
  }

  if (dom.openItemCodexBtn) {
    dom.openItemCodexBtn.addEventListener('click', () => openItemCodex());
  }
  if (dom.mobileCodexQuickBtn) {
    dom.mobileCodexQuickBtn.addEventListener('click', () => openItemCodex());
  }
  if (dom.closeItemCodexBtn) {
    dom.closeItemCodexBtn.addEventListener('click', () => closeItemCodex());
  }
  if (dom.itemCodexOverlay) {
    dom.itemCodexOverlay.addEventListener('click', (e) => {
      if (e.target === dom.itemCodexOverlay) {
        closeItemCodex();
      }
    });
  }
  if (dom.codexModeNormalBtn) {
    dom.codexModeNormalBtn.addEventListener('click', () => setCodexMode(false));
  }
  if (dom.codexModeOverclockBtn) {
    dom.codexModeOverclockBtn.addEventListener('click', () => setCodexMode(true));
  }
  if (dom.codexCategoryTabs) {
    dom.codexCategoryTabs.addEventListener('click', (e) => {
      const btn = e.target.closest('.codex-tab-btn');
      if (!btn || !btn.dataset.cat) return;
      setCodexCategory(btn.dataset.cat);
    });
  }

  dom.closeBannerBtn.addEventListener('click', () => {
    state.bannerDismissed = true;
    updateUI();
  });

  dom.resetScoreBtn.addEventListener('click', () => {
    if (isOnlineMode()) {
      if (state.online.socket && state.online.isHost) {
        state.online.socket.emit('reset_online_scores');
      }
      return;
    }
    state.scores[BLACK] = 0;
    state.scores[WHITE] = 0;
    state.scores[BLUE] = 0;
    state.lastScoredWinner = null;
    updateUI();
  });

  if (dom.toggleGameLogBtn) {
    dom.toggleGameLogBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleGameLogPanel();
    });
  }
  if (dom.logTabBtn) {
    dom.logTabBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      switchRightPanelTab('log');
    });
  }
  if (dom.chatTabBtn) {
    dom.chatTabBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      switchRightPanelTab('chat');
    });
  }
  if (dom.chatMuteToggleBtn) {
    dom.chatMuteToggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      state.chatMuted = !state.chatMuted;
      try {
        window.localStorage.setItem('omok_chat_muted_v1', String(state.chatMuted));
      } catch (_e) {}
      applyChatMuteUI();
      soundFX.playStepSelect();
    });
  }
  if (dom.chatQuickPopupBtn) {
    dom.chatQuickPopupBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      setChatQuickPopupOpen(!state.isQuickPopupOpen);
    });
  }
  if (dom.chatEmoteSoonBtn) {
    dom.chatEmoteSoonBtn.addEventListener('click', () => {
      showTransientNotice('😊 감정표현 기능은 추후 업데이트로 추가 예정입니다.');
    });
  }
  if (dom.closeChatQuickPopupBtn) {
    dom.closeChatQuickPopupBtn.addEventListener('click', () => {
      setChatQuickPopupOpen(false);
    });
  }
  document.addEventListener('click', (e) => {
    if (!state.isQuickPopupOpen) return;
    const target = e.target;
    if (dom.chatQuickPopup && dom.chatQuickPopup.contains(target)) return;
    if (dom.chatQuickPopupBtn && dom.chatQuickPopupBtn.contains(target)) return;
    setChatQuickPopupOpen(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.isQuickPopupOpen) {
      setChatQuickPopupOpen(false);
    }
  });
  if (dom.chatForm) {
    dom.chatForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!dom.chatInput) return;
      const sent = sendChatMessage(dom.chatInput.value, 'text');
      if (sent) dom.chatInput.value = '';
    });
  }
  if (dom.chatPresetToggleBtn && dom.chatPresetEditor) {
    dom.chatPresetToggleBtn.addEventListener('click', () => {
      state.isEditingChatPresets = !state.isEditingChatPresets;
      dom.chatPresetEditor.classList.toggle('hidden', !state.isEditingChatPresets);
      dom.chatPresetToggleBtn.setAttribute('aria-expanded', String(state.isEditingChatPresets));
      if (state.isEditingChatPresets) {
        setChatQuickPopupOpen(false);
        if (dom.chatPresetInput1) dom.chatPresetInput1.value = state.chatPresets[0] || '';
        if (dom.chatPresetInput2) dom.chatPresetInput2.value = state.chatPresets[1] || '';
        if (dom.chatPresetInput3) dom.chatPresetInput3.value = state.chatPresets[2] || '';
      }
    });
  }
  if (dom.saveChatPresetsBtn) {
    dom.saveChatPresetsBtn.addEventListener('click', () => {
      state.chatPresets = [
        dom.chatPresetInput1 ? dom.chatPresetInput1.value.trim().slice(0, 24) : '',
        dom.chatPresetInput2 ? dom.chatPresetInput2.value.trim().slice(0, 24) : '',
        dom.chatPresetInput3 ? dom.chatPresetInput3.value.trim().slice(0, 24) : ''
      ];
      try {
        window.localStorage.setItem('omok_chat_presets_v1', JSON.stringify(state.chatPresets));
      } catch (_e) {}
      state.isEditingChatPresets = false;
      if (dom.chatPresetEditor) dom.chatPresetEditor.classList.add('hidden');
      if (dom.chatPresetToggleBtn) dom.chatPresetToggleBtn.setAttribute('aria-expanded', 'false');
      renderChatQuickBar();
      showTransientNotice('짧은 대화 상용구가 저장되었습니다.');
    });
  }
  if (dom.gameLogHeader) {
    dom.gameLogHeader.addEventListener('click', () => toggleGameLogPanel());
    dom.gameLogHeader.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggleGameLogPanel();
      }
    });
  }

  dom.pauseWatchBtn.addEventListener('click', () => toggleWatchPause());
  dom.stepWatchBtn.addEventListener('click', () => stepWatchMove());

  dom.modeSelect.addEventListener('change', (e) => {
    state.mode = e.target.value;
    state.localPlayerLabels = { [BLACK]: 'P1', [WHITE]: 'P2', [BLUE]: 'P3' };
    e.target.blur();
    startNewGame();
  });

  dom.playerOrderSelect.addEventListener('change', (e) => {
    state.humanOrder = Number(e.target.value) || 1;
    e.target.blur();
    startNewGame(true, { skipCardDraw: true });
  });

  if (dom.cardDrawSkipBtn) {
    dom.cardDrawSkipBtn.addEventListener('click', () => {
      if (!isOnlineMode() && state.cardDraw && state.cardDraw.stage === 'revealed') {
        finalizeLocalCardDrawStart();
      }
    });
  }

  function applyMapOptionSelection(nextMapOption) {
    if (!MAP_SELECT_IDS || !MAP_SELECT_IDS.includes(nextMapOption)) return;
    state.mapOption = nextMapOption;
    if (dom.mapSelect) dom.mapSelect.value = nextMapOption;
    if (dom.onlineMapSelect) dom.onlineMapSelect.value = nextMapOption;
    if (dom.lobbyMapSelect) dom.lobbyMapSelect.value = nextMapOption;
    if (isOnlineMode()) {
      if (state.online.socket && state.online.isHost) {
        state.online.socket.emit('set_online_map', { mapOption: nextMapOption });
      }
      return;
    }
    if (getPlayerCount() === 3 && state.balanceRules) {
      startNewGame();
    } else {
      updateUI();
    }
  }

  if (dom.mapSelect) {
    dom.mapSelect.addEventListener('change', (e) => {
      applyMapOptionSelection(e.target.value);
      e.target.blur();
    });
  }
  if (dom.onlineMapSelect) {
    dom.onlineMapSelect.addEventListener('change', (e) => {
      applyMapOptionSelection(e.target.value);
      e.target.blur();
    });
  }
  if (dom.reduceMotionToggle) {
    dom.reduceMotionToggle.addEventListener('change', (e) => {
      state.reduceMotion = e.target.checked;
      try {
        window.localStorage.setItem('omok_reduce_motion_v1', state.reduceMotion ? 'true' : 'false');
      } catch (_err) {}
      if (state.reduceMotion) {
        state.boardShakeUntil = 0;
        state.boardShakeAmp = 0;
      }
      e.target.blur();
      requestRender();
    });
  }

  dom.difficultySelect.addEventListener('change', (e) => {
    state.difficulty = e.target.value;
    e.target.blur();
    if (isOnlineMode() && state.online.socket && state.online.isHost) {
      state.online.socket.emit('set_online_difficulty', { difficulty: state.difficulty });
    }
  });

  dom.speedSelect.addEventListener('change', (e) => {
    state.speedMs = Number(e.target.value) || 700;
    e.target.blur();
  });

  dom.balanceToggle.addEventListener('change', (e) => {
    state.balanceRules = e.target.checked;
    e.target.blur();
    if (getPlayerCount() === 3 && !isOnlineMode()) {
      startNewGame();
    } else {
      updateUI();
    }
  });

  if (dom.traitModeToggle) {
    dom.traitModeToggle.addEventListener('change', (e) => {
      state.traitsEnabled = e.target.checked;
      e.target.blur();
      if (getPlayerCount() === 3 && state.balanceRules && !isOnlineMode()) {
        startNewGame();
      } else {
        updateUI();
      }
    });
  }

  if (dom.onlineTraitToggle) {
    dom.onlineTraitToggle.addEventListener('change', (e) => {
      const enabled = Boolean(e.target.checked);
      state.traitsEnabled = enabled;
      e.target.blur();
      if (isOnlineMode() && state.online.socket && state.online.isHost) {
        state.online.socket.emit('set_online_trait_mode', { enabled });
      }
    });
  }

  // Scoreboard Passive Trait Tooltip (Desktop hover + Mobile tap)
  function getTraitProgressText(player, traitId) {
    if (!game || !traitId) return '';
    const st = (game.traitStates && game.traitStates[player]) || {};
    switch (traitId) {
      case 'overclock_master': {
        const turns = typeof game.getOverclockChargeTurns === 'function' ? game.getOverclockChargeTurns(player) : 7;
        return `현재 강화 숙성 필요 턴: ${turns}턴`;
      }
      case 'treasure_hunter': {
        const total = st.boxPickupCount || 0;
        return `상자 ${total % 2}/2 · 누적 ${total}회`;
      }
      case 'survivor':
        return '구역 축소 삭제 상한: 1개 적용 중';
      case 'speed_striker':
        return `빠른 착수 ${st.fastMoveCount || 0}/3 · 보상 ${st.fastRewardCount || 0}/2`;
      case 'starter_pack':
        return st.starterPackGranted ? '시작 보급 지급 완료' : '시작 시 일반 아이템 지급';
      case 'overload_guard':
        return `강화 슬롯 ${OVERCLOCK_OVERLOAD_TURNS || 10}턴 과부하 폭주 면역 적용 중`;
      case 'first_rare':
        return st.firstRareUsed ? '첫 상자 대박 발동 완료' : '첫 상자 대기';
      case 'extra_time': {
        const sec = typeof game.getTurnTimeLimitSec === 'function' ? game.getTurnTimeLimitSec(player) : 30;
        return `현재 턴 제한 시간: ${sec}초`;
      }
      case 'revenge_supply': {
        const hits = st.destroyedByOpponentCount || 0;
        return `피격 ${hits % 3}/3 · 보상 ${st.revengeRewardCount || 0}회 (무제한)`;
      }
      default:
        return '상시 적용';
    }
  }

  function refreshTraitTooltipContent(player) {
    if (!dom.traitTooltipPopover || !game || !game.playerTraits) return false;
    const tid = game.playerTraits[player];
    const tMeta = tid && PASSIVE_TRAIT_META ? PASSIVE_TRAIT_META[tid] : null;
    if (!tMeta || !game.traitsEnabled || !game.isBalanceActive()) {
      hideTraitTooltip();
      return false;
    }
    const pMeta = PLAYER_META[player];
    if (dom.traitTooltipTitle) dom.traitTooltipTitle.textContent = `${tMeta.icon} ${tMeta.name}`;
    if (dom.traitTooltipOwner) dom.traitTooltipOwner.textContent = pMeta ? `${pMeta.short} (${getPlayerNickname(player)})` : '';
    if (dom.traitTooltipDesc) dom.traitTooltipDesc.textContent = tMeta.desc;
    if (dom.traitTooltipProgress) dom.traitTooltipProgress.textContent = getTraitProgressText(player, tid);
    return true;
  }

  function hideTraitTooltip() {
    state.openTraitTooltipPlayer = null;
    if (dom.traitTooltipPopover) {
      dom.traitTooltipPopover.classList.add('hidden');
    }
    [dom.traitBadgeBlack, dom.traitBadgeWhite, dom.traitBadgeBlue].forEach((el) => {
      if (el) el.classList.remove('is-tooltip-open');
    });
  }

  function showTraitTooltipForPlayer(player, anchorEl) {
    if (!dom.traitTooltipPopover || !anchorEl) return;
    if (!refreshTraitTooltipContent(player)) return;
    state.openTraitTooltipPlayer = player;
    [dom.traitBadgeBlack, dom.traitBadgeWhite, dom.traitBadgeBlue].forEach((el) => {
      if (el) el.classList.toggle('is-tooltip-open', el === anchorEl);
    });
    dom.traitTooltipPopover.classList.remove('hidden');
    const rect = anchorEl.getBoundingClientRect();
    const popRect = dom.traitTooltipPopover.getBoundingClientRect();
    let left = rect.right + 8;
    if (left + popRect.width > window.innerWidth - 10) {
      left = Math.max(10, rect.left - popRect.width - 8);
    }
    let top = rect.top + (rect.height - popRect.height) / 2;
    top = Math.max(10, Math.min(window.innerHeight - popRect.height - 10, top));
    dom.traitTooltipPopover.style.left = `${Math.round(left)}px`;
    dom.traitTooltipPopover.style.top = `${Math.round(top)}px`;
  }

  [
    { player: BLACK, el: dom.traitBadgeBlack },
    { player: WHITE, el: dom.traitBadgeWhite },
    { player: BLUE, el: dom.traitBadgeBlue }
  ].forEach(({ player, el }) => {
    if (!el) return;
    el.addEventListener('mouseenter', () => showTraitTooltipForPlayer(player, el));
    el.addEventListener('mouseleave', () => hideTraitTooltip());
    el.addEventListener('focus', () => showTraitTooltipForPlayer(player, el));
    el.addEventListener('blur', () => hideTraitTooltip());
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      if (isMobileTouchUX()) {
        hideTraitTooltip();
        state.mobileInspectedTrait = state.mobileInspectedTrait === player ? null : player;
        state.mobileSelectedSlot = null;
        soundFX.playStepSelect();
        updateMobileActionInfoBar();
        return;
      }
      if (state.openTraitTooltipPlayer === player) {
        hideTraitTooltip();
      } else {
        showTraitTooltipForPlayer(player, el);
      }
    });
  });

  document.addEventListener('click', (e) => {
    if (!state.openTraitTooltipPlayer) return;
    const t = e.target;
    if (t && t.closest && t.closest('.score-trait-badge')) return;
    hideTraitTooltip();
  });

  dom.renjuToggle.addEventListener('change', (e) => {
    state.renjuRule = e.target.checked;
    e.target.blur();
    if (getPlayerCount() === 2) {
      startNewGame();
    } else {
      updateUI();
    }
  });

  dom.moveNumberToggle.addEventListener('change', (e) => {
    state.showMoveNumbers = e.target.checked;
    e.target.blur();
    requestRender();
  });

  dom.soundToggle.addEventListener('change', (e) => {
    const on = Boolean(e.target.checked);
    if (on) {
      if (audioBusState.muted) audioBusState.muted = false;
      if (audioBusState.sfxVolume <= 0) audioBusState.sfxVolume = 0.85;
    } else {
      audioBusState.sfxVolume = 0;
    }
    applyAudioSettingsChange();
    e.target.blur();
  });

  if (dom.mobileSoundQuickBtn) {
    dom.mobileSoundQuickBtn.addEventListener('click', (e) => {
      const nextSfxOn = audioBusState.muted || audioBusState.sfxVolume <= 0;
      if (nextSfxOn) {
        audioBusState.muted = false;
        if (audioBusState.sfxVolume <= 0) audioBusState.sfxVolume = 0.85;
      } else {
        audioBusState.sfxVolume = 0;
      }
      applyAudioSettingsChange();
      e.currentTarget.blur();
    });
  }

  if (dom.bgmToggle) {
    dom.bgmToggle.addEventListener('change', (e) => {
      setBgmEnabled(e.target.checked);
      e.target.blur();
    });
  }

  if (dom.audioMenuBtn) {
    dom.audioMenuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleAudioPopover(e.currentTarget);
      e.currentTarget.blur();
    });
  }

  if (dom.lobbyAudioBtn) {
    dom.lobbyAudioBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleAudioPopover(e.currentTarget);
      e.currentTarget.blur();
    });
  }

  if (dom.audioMuteToggleBtn) {
    dom.audioMuteToggleBtn.addEventListener('click', (e) => {
      setAudioMuted(!audioBusState.muted);
      e.currentTarget.blur();
    });
  }

  if (dom.bgmVolumeSlider) {
    dom.bgmVolumeSlider.addEventListener('input', (e) => {
      setBgmVolume((Number(e.target.value) || 0) / 100);
    });
  }

  if (dom.sfxVolumeSlider) {
    dom.sfxVolumeSlider.addEventListener('input', (e) => {
      setSfxVolume((Number(e.target.value) || 0) / 100);
    });
  }

  document.addEventListener('pointerdown', (e) => {
    if (!dom.audioPopover || dom.audioPopover.classList.contains('hidden')) return;
    const t = e.target;
    if (t && t.closest && t.closest('#audioPopover, #audioMenuBtn, #lobbyAudioBtn')) return;
    closeAudioPopover();
  });

  const unlockBgmOnce = () => {
    getSharedAudioBus();
    bgm.unlock();
    syncBgmWithGameState();
  };
  document.addEventListener('pointerdown', unlockBgmOnce, { passive: true });
  document.addEventListener('touchstart', unlockBgmOnce, { passive: true });
  document.addEventListener('keydown', unlockBgmOnce, { passive: true });
  document.addEventListener('visibilitychange', () => bgm.handleVisibilityChange());

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') {
      if (dom.audioPopover && !dom.audioPopover.classList.contains('hidden')) {
        e.preventDefault();
        closeAudioPopover();
        return;
      }
      if (dom.guideModal && !dom.guideModal.classList.contains('hidden')) {
        e.preventDefault();
        if (typeof closeGuideModal === 'function') closeGuideModal();
        return;
      }
      if (dom.patchNotesOverlay && !dom.patchNotesOverlay.classList.contains('hidden')) {
        e.preventDefault();
        if (typeof closePatchNotesModal === 'function') closePatchNotesModal();
        return;
      }
      if (dom.legalModalOverlay && !dom.legalModalOverlay.classList.contains('hidden')) {
        e.preventDefault();
        if (typeof closeLegalModal === 'function') closeLegalModal();
        return;
      }
      if (dom.gameRulesOverlay && !dom.gameRulesOverlay.classList.contains('hidden')) {
        e.preventDefault();
        if (typeof closeGameRules === 'function') closeGameRules();
        return;
      }
      if (state.codex && state.codex.isOpen) {
        e.preventDefault();
        closeItemCodex();
        return;
      }
    }

    if (
      state.startLobbyOpen ||
      (dom.guideModal && !dom.guideModal.classList.contains('hidden')) ||
      (dom.gameRulesOverlay && !dom.gameRulesOverlay.classList.contains('hidden')) ||
      (dom.legalModalOverlay && !dom.legalModalOverlay.classList.contains('hidden')) ||
      (dom.patchNotesOverlay && !dom.patchNotesOverlay.classList.contains('hidden'))
    ) {
      return;
    }

    const active = document.activeElement;
    if (active && ['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName)) {
      return;
    }

    if (e.key === 'Escape') {
      if (game.pendingItem && game.pendingItem.fromHeld && isHumanTurn()) {
        e.preventDefault();
        cancelPendingItemAction();
        return;
      }
      if (dom.globalItemBanner && !dom.globalItemBanner.classList.contains('hidden')) {
        e.preventDefault();
        hideGlobalItemBanner();
        return;
      }
    }

    const key = e.key.toLowerCase();
    if (key === 'z') {
      if (isOnlineMode()) return;
      e.preventDefault();
      undoMove();
    } else if (key === 'r') {
      e.preventDefault();
      if (isOnlineMode()) {
        if (state.online.isHost && state.online.room && state.online.room.phase !== 'waiting') {
          emitOnlineRematch();
        }
      } else {
        startNewGame();
      }
    } else if (e.code === 'Space' && isWatchMode()) {
      e.preventDefault();
      toggleWatchPause();
    }
  });

  if (typeof ResizeObserver !== 'undefined') {
    const observer = new ResizeObserver(() => resizeCanvas());
    observer.observe(dom.canvas);
  }
  window.addEventListener('resize', () => {
    resizeCanvas();
    updateMobileActionInfoBar();
  });
  window.addEventListener('orientationchange', () => {
    setTimeout(() => {
      resizeCanvas();
      updateMobileActionInfoBar();
    }, 120);
  });
  if (window.visualViewport && typeof window.visualViewport.addEventListener === 'function') {
    window.visualViewport.addEventListener('resize', () => resizeCanvas());
  }

  // =========================================================================
  // Master Control (Offline Test Mode & Arbitrary Item Trigger)
  // =========================================================================
  function populateMasterTraitList() {
    if (!dom.masterTraitSelect || !Array.isArray(PASSIVE_TRAIT_IDS) || !PASSIVE_TRAIT_META) return;
    if (dom.masterTraitSelect.options.length > 0) return;

    const noneOpt = document.createElement('option');
    noneOpt.value = '';
    noneOpt.textContent = '없음 (패시브 해제)';
    dom.masterTraitSelect.appendChild(noneOpt);

    for (let i = 0; i < PASSIVE_TRAIT_IDS.length; i++) {
      const tid = PASSIVE_TRAIT_IDS[i];
      const meta = PASSIVE_TRAIT_META[tid];
      if (!meta) continue;
      const opt = document.createElement('option');
      opt.value = tid;
      opt.textContent = `${meta.icon} ${meta.name}`;
      dom.masterTraitSelect.appendChild(opt);
    }
  }

  function updateMasterSelectedTraitPreview() {
    if (!dom.masterTraitSelect || !dom.masterTraitDesc) return;
    const tid = dom.masterTraitSelect.value;
    const meta = tid && PASSIVE_TRAIT_META ? PASSIVE_TRAIT_META[tid] : null;
    dom.masterTraitDesc.textContent = meta
      ? meta.desc
      : '현재 플레이어의 패시브 특성을 해제합니다.';
  }

  function applyMasterSelectedTrait() {
    if (state.isProduction || isOnlineMode()) return;
    if (!state.masterControl.enabled) {
      setMasterModeEnabled(true, false);
    }
    if (!game || game.gameOver || !game.isBalanceActive()) {
      soundFX.playForbidden();
      showTransientNotice('3인 특수 규칙 대국 진행 중에만 패시브 특성을 교체할 수 있습니다.');
      return;
    }
    if (state.cardDraw && state.cardDraw.active) {
      soundFX.playForbidden();
      showTransientNotice('카드 뽑기 완료 후 특성을 교체할 수 있습니다.');
      return;
    }
    const activePlayer = game.pendingItem ? game.pendingItem.player : game.currentPlayer;
    const tid = dom.masterTraitSelect ? (dom.masterTraitSelect.value || null) : null;
    const res = game.setPlayerTrait(activePlayer, tid);
    if (!res || !res.ok) {
      soundFX.playForbidden();
      showTransientNotice('패시브 특성을 교체할 수 없습니다.');
      return;
    }
    const meta = tid && PASSIVE_TRAIT_META ? PASSIVE_TRAIT_META[tid] : null;
    soundFX.playStepSelect();
    syncTurnTimer();
    updateUI();
    requestRender();
    showTransientNotice(
      meta
        ? `🛠️ ${PLAYER_META[activePlayer].short} 패시브 → ${meta.icon} ${meta.name} 적용!`
        : `🛠️ ${PLAYER_META[activePlayer].short} 패시브 해제 완료`
    );
  }

  function populateMasterItemList() {
    if (!dom.masterItemSelect || !Array.isArray(ITEM_TYPES)) return;
    if (dom.masterItemSelect.options.length > 0) return;

    const tierOrder = { common: 0, tactical: 1, rare: 2, mythic: 3 };
    const tierNames = { common: '일반', tactical: '전술', rare: '희귀', mythic: '신화' };
    const sorted = ITEM_TYPES.slice().sort((a, b) => {
      const ma = ITEM_META[a] || {};
      const mb = ITEM_META[b] || {};
      const ta = tierOrder[ma.tier] ?? 9;
      const tb = tierOrder[mb.tier] ?? 9;
      if (ta !== tb) return ta - tb;
      return String(ma.name || a).localeCompare(String(mb.name || b), 'ko');
    });

    for (let i = 0; i < sorted.length; i++) {
      const type = sorted[i];
      const meta = ITEM_META[type];
      if (!meta) continue;
      const opt = document.createElement('option');
      opt.value = type;
      const mapSuffix = meta.exclusiveMap ? ' [맵 전용]' : '';
      opt.textContent = `[${tierNames[meta.tier] || '기타'}] ${meta.icon || '🎁'} ${meta.name}${mapSuffix}`;
      dom.masterItemSelect.appendChild(opt);
    }
    if (dom.masterItemSelect.options.length > 0 && !dom.masterItemSelect.value) {
      dom.masterItemSelect.selectedIndex = 0;
    }
  }

  function updateMasterSelectedItemPreview() {
    if (!dom.masterItemSelect || !dom.masterItemDesc) return;
    const type = dom.masterItemSelect.value;
    const meta = ITEM_META[type];
    if (!meta) {
      dom.masterItemDesc.textContent = '아이템을 선택하면 효과가 여기에 표시됩니다.';
      return;
    }
    const useOc = Boolean(dom.masterOverclockToggle && dom.masterOverclockToggle.checked && meta.tier !== 'mythic');
    if (dom.masterOverclockToggle) {
      const isMythic = meta.tier === 'mythic';
      dom.masterOverclockToggle.disabled = isMythic;
      const ocRow = dom.masterOverclockToggle.closest('.master-oc-row');
      if (ocRow) ocRow.classList.toggle('is-disabled', isMythic);
    }
    if (useOc && meta.overclockDesc) {
      dom.masterItemDesc.textContent = `${meta.desc} ⚡ 강화: ${meta.overclockDesc}`;
    } else {
      dom.masterItemDesc.textContent = meta.desc || '';
    }
  }

  function syncMasterControlUI() {
    if (!dom.masterControlBtn || !dom.masterControlPanel) return;
    const online = isOnlineMode();
    const isProd = Boolean(state.isProduction);
    const hideMaster = online || isProd || !state.configLoaded;
    if ((online || isProd) && (state.masterControl.enabled || state.masterControl.panelOpen)) {
      state.masterControl.enabled = false;
      state.masterControl.panelOpen = false;
    }

    const enabled = !hideMaster && Boolean(state.masterControl.enabled);
    const panelOpen = !hideMaster && Boolean(state.masterControl.panelOpen);

    dom.masterControlBtn.classList.toggle('hidden', hideMaster);
    dom.masterControlBtn.classList.toggle('is-active', enabled);
    dom.masterControlBtn.textContent = enabled ? '🛠️ 마스터 ON' : '🛠️ 마스터';

    dom.masterControlPanel.classList.toggle('hidden', !panelOpen);
    if (dom.masterModeToggle) {
      dom.masterModeToggle.checked = enabled;
      const box = dom.masterModeToggle.closest('.master-toggle-box');
      if (box) box.classList.toggle('is-on', enabled);
    }
    if (dom.masterModeStateBadge) {
      dom.masterModeStateBadge.textContent = enabled ? 'ON' : 'OFF';
      dom.masterModeStateBadge.classList.toggle('is-on', enabled);
    }
    if (dom.masterStatsStatusPill) {
      const unrecorded = enabled || state.masterControlUsedInMatch;
      dom.masterStatsStatusPill.textContent = unrecorded ? '📊 전적: 미기록' : '📊 전적: 정상 기록';
      dom.masterStatsStatusPill.classList.toggle('is-on', unrecorded);
    }
    if (dom.masterTimerStatusPill) {
      dom.masterTimerStatusPill.textContent = enabled ? '⏱️ 제한: 무제한 (∞)' : `⏱️ 제한: ${TURN_TIME_LIMIT_SEC}초`;
      dom.masterTimerStatusPill.classList.toggle('is-on', enabled);
    }
    if (dom.masterActivePlayerText && game) {
      const p = game.pendingItem ? game.pendingItem.player : game.currentPlayer;
      const pMeta = PLAYER_META[p];
      dom.masterActivePlayerText.textContent = pMeta ? `${pMeta.short} 차례` : '대기 중';
      if (dom.masterTraitPlayerText) {
        dom.masterTraitPlayerText.textContent = pMeta ? `${pMeta.short} 차례` : '대기 중';
      }
      if (dom.masterTraitSelect && document.activeElement !== dom.masterTraitSelect) {
        const currentTid = game.playerTraits ? (game.playerTraits[p] || '') : '';
        if (dom.masterTraitSelect.value !== currentTid) {
          dom.masterTraitSelect.value = currentTid;
        }
      }
    }

    const canUseItems = Boolean(!online && game && !game.gameOver && game.isBalanceActive() && !(state.cardDraw && state.cardDraw.active));
    if (dom.masterUseItemBtn) dom.masterUseItemBtn.disabled = !canUseItems;
    if (dom.masterEquipItemBtn) dom.masterEquipItemBtn.disabled = !canUseItems;
    if (dom.masterTraitSelect) dom.masterTraitSelect.disabled = !canUseItems;
    if (dom.masterApplyTraitBtn) dom.masterApplyTraitBtn.disabled = !canUseItems;
    updateMasterSelectedTraitPreview();
    updateMasterSelectedItemPreview();
  }

  function setMasterModeEnabled(nextEnabled, showFeedback = true) {
    if (state.isProduction || isOnlineMode()) {
      state.masterControl.enabled = false;
      state.masterControl.panelOpen = false;
      if (showFeedback) {
        soundFX.playForbidden();
        showTransientNotice(state.isProduction ? '프로덕션 서버에서는 마스터 컨트롤이 비활성화됩니다.' : '온라인 대전에서는 마스터 컨트롤을 사용할 수 없습니다.');
      }
      updateUI();
      return;
    }

    state.masterControl.enabled = Boolean(nextEnabled);
    if (state.masterControl.enabled) {
      state.masterControlUsedInMatch = true;
      soundFX.playOverclockReady();
      if (showFeedback) {
        showTransientNotice('🛠️ 마스터 테스트 모드 활성화! (전적 미기록 · 시간 무제한)');
      }
    } else {
      soundFX.playStepSelect();
      if (showFeedback) {
        showTransientNotice(
          state.masterControlUsedInMatch
            ? '마스터 테스트 모드 해제 (이 판은 테스트 사용으로 전적에 남지 않습니다)'
            : '마스터 테스트 모드를 해제했습니다.'
        );
      }
    }
    syncTurnTimer();
    updateUI();
  }

  function triggerMasterSelectedItem(mode = 'use') {
    if (state.isProduction || isOnlineMode()) return;
    if (!state.masterControl.enabled) {
      setMasterModeEnabled(true, false);
    }
    if (!game || game.gameOver) {
      soundFX.playForbidden();
      showTransientNotice('대국 진행 중에만 아이템을 사용할 수 있습니다.');
      return;
    }
    if (!game.isBalanceActive()) {
      soundFX.playForbidden();
      showTransientNotice('3인 특수 규칙이 켜진 대국에서만 아이템을 사용할 수 있습니다.');
      return;
    }
    if (state.cardDraw && state.cardDraw.active) {
      soundFX.playForbidden();
      showTransientNotice('카드 뽑기 완료 후 사용할 수 있습니다.');
      return;
    }
    const itemType = dom.masterItemSelect ? dom.masterItemSelect.value : '';
    const meta = ITEM_META[itemType];
    if (!meta) return;
    const useOverclock = Boolean(dom.masterOverclockToggle && dom.masterOverclockToggle.checked && meta.tier !== 'mythic');
    const activePlayer = game.currentPlayer;

    if (game.pendingItem && game.pendingItem.fromHeld) {
      game.cancelPendingItem(game.pendingItem.player);
    }

    if (mode === 'equip') {
      const slot = useOverclock ? 'overclock' : 'normal';
      const res = game.grantDebugHeldItem(itemType, activePlayer, slot, useOverclock);
      if (!res.ok) {
        soundFX.playForbidden();
        showTransientNotice('아이템을 장착할 수 없습니다.');
        return;
      }
      soundFX.playItemAcquire();
      updateUI();
      requestRender();
      showTransientNotice(`🛠️ ${PLAYER_META[activePlayer].short}에게 [${meta.name}] 장착 완료!`);
      return;
    }

    const res = game.activateDebugItem(itemType, activePlayer, useOverclock);
    if (!res.ok) {
      soundFX.playForbidden();
      const masterErrMap = {
        no_valid_targets: `[${meta.name}] 지금 보드에서 사용할 수 있는 대상이 없습니다.`,
        no_fog_hidden_stones: `[${meta.name}] 현재 안개·연막 속에 숨겨진 상대 돌이 없습니다.`,
        no_lava_tiles: `[${meta.name}] 현재 판 위에 식힐 용암 타일이 없습니다.`,
        no_board_items: `[${meta.name}] 현재 판 위에 획득할 ? 상자가 없습니다.`,
        no_duplicable_item: `[${meta.name}] 반대 슬롯에 복제할 비신화 아이템이 없습니다.`,
        no_revive_targets: `[${meta.name}] 최근 6턴 내 사라진 내 돌 흔적이 없습니다.`,
        no_defense_targets: `[${meta.name}] 파쇄할 방어 오브젝트나 보호 효과가 없습니다.`,
        no_chain_targets: `[${meta.name}] 사슬로 묶을 상대 일반 돌이 2개 이상 필요합니다.`,
        no_ice_slide_targets: `[${meta.name}] 미끄러뜨릴 수 있는 돌이 없습니다.`,
        not_enough_own_stones: `[${meta.name}] 안전지대 내 조건을 충족하는 내 일반 돌이 부족합니다.`,
        pending_bonus_placement: `[${meta.name}] 보너스 지정 착수를 먼저 완료해야 합니다.`
      };
      const msg = masterErrMap[res.reason] || '아이템을 발동할 수 없습니다.';
      showTransientNotice(msg);
      return;
    }

    bumpBoardVersion();
    if (!res.awaitingItemTarget) {
      handleTurnResolution(res, activePlayer, false);
      return;
    }
    const banner = buildLocalGlobalBanner(activePlayer, res, res.pickedItemType);
    if (banner) showGlobalItemBanner(banner);
    playPromptOpenSound(res);
    updateUI();
    requestRender();
  }

  if (dom.masterControlBtn) {
    dom.masterControlBtn.addEventListener('click', (e) => {
      e.currentTarget.blur();
      if (state.isProduction) {
        soundFX.playForbidden();
        showTransientNotice('프로덕션 환경에서는 테스트/디버그 패널을 사용할 수 없습니다.');
        return;
      }
      if (isOnlineMode()) {
        soundFX.playForbidden();
        showTransientNotice('온라인 대전에서는 마스터 컨트롤을 사용할 수 없습니다.');
        return;
      }
      state.masterControl.panelOpen = !state.masterControl.panelOpen;
      if (state.masterControl.panelOpen && !state.masterControl.enabled) {
        setMasterModeEnabled(true, true);
      } else {
        syncMasterControlUI();
      }
    });
  }

  if (dom.closeMasterControlBtn) {
    dom.closeMasterControlBtn.addEventListener('click', () => {
      state.masterControl.panelOpen = false;
      syncMasterControlUI();
    });
  }

  if (dom.masterModeToggle) {
    dom.masterModeToggle.addEventListener('change', (e) => {
      setMasterModeEnabled(e.target.checked, true);
    });
  }

  if (dom.masterItemSelect) {
    dom.masterItemSelect.addEventListener('change', () => {
      updateMasterSelectedItemPreview();
    });
    dom.masterItemSelect.addEventListener('dblclick', () => {
      triggerMasterSelectedItem('use');
    });
  }

  if (dom.masterOverclockToggle) {
    dom.masterOverclockToggle.addEventListener('change', () => {
      updateMasterSelectedItemPreview();
    });
  }

  if (dom.masterUseItemBtn) {
    dom.masterUseItemBtn.addEventListener('click', () => {
      triggerMasterSelectedItem('use');
    });
  }

  if (dom.masterEquipItemBtn) {
    dom.masterEquipItemBtn.addEventListener('click', () => {
      triggerMasterSelectedItem('equip');
    });
  }

  if (dom.masterTraitSelect) {
    dom.masterTraitSelect.addEventListener('change', () => {
      updateMasterSelectedTraitPreview();
    });
  }

  if (dom.masterApplyTraitBtn) {
    dom.masterApplyTraitBtn.addEventListener('click', () => {
      applyMasterSelectedTrait();
    });
  }

  // =========================================================================
  // First-Screen 3-Mode Lobby, Rules Modal & Local Turn Handoff
  // =========================================================================
  function normalizeLobbyRoomCode(raw) {
    return String(raw || '')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 5);
  }

  function parseRoomCodeFromUrl() {
    try {
      const params = new URLSearchParams(window.location.search || '');
      return normalizeLobbyRoomCode(params.get('room') || '');
    } catch (_err) {
      return '';
    }
  }

  function openGameRules() {
    if (!dom.gameRulesOverlay) return;
    dom.gameRulesOverlay.classList.remove('hidden');
  }

  function closeGameRules() {
    if (!dom.gameRulesOverlay) return;
    dom.gameRulesOverlay.classList.add('hidden');
  }

  function setLobbyOnlineError(msg) {
    if (!dom.lobbyOnlineError) return;
    const clean = String(msg || '').trim();
    if (!clean) {
      dom.lobbyOnlineError.textContent = '';
      dom.lobbyOnlineError.classList.add('hidden');
      return;
    }
    dom.lobbyOnlineError.textContent = clean;
    dom.lobbyOnlineError.classList.remove('hidden');
  }

  function syncLobbyOnlineConnectionUI() {
    if (!dom.lobbyOnlineConnBadge) return;
    dom.lobbyOnlineConnBadge.classList.remove('is-connected', 'is-offline');
    if (typeof window.io !== 'function') {
      dom.lobbyOnlineConnBadge.textContent = '오프라인';
      dom.lobbyOnlineConnBadge.classList.add('is-offline');
      return;
    }
    if (state.online.connected) {
      dom.lobbyOnlineConnBadge.textContent = '서버 연결됨';
      dom.lobbyOnlineConnBadge.classList.add('is-connected');
    } else {
      dom.lobbyOnlineConnBadge.textContent = '연결 중...';
    }
  }

  function renderLobbyPublicRooms() {
    if (dom.lobbyWaitingCountBadge) {
      const cur = Number(state.online.waitingPublicCount) || 0;
      const max = Number(state.online.maxWaitingPublicRooms) || 20;
      dom.lobbyWaitingCountBadge.textContent = `대기 공개방 ${cur} / ${max}`;
      dom.lobbyWaitingCountBadge.classList.toggle('is-full', cur >= max);
    }
    if (!dom.lobbyPublicRoomList) return;
    const list = Array.isArray(state.online.publicRooms) ? state.online.publicRooms : [];
    dom.lobbyPublicRoomList.innerHTML = '';

    if (list.length === 0) {
      const emptyEl = document.createElement('div');
      emptyEl.className = 'lobby-room-empty';
      emptyEl.textContent = state.online.connected
        ? '현재 열려 있는 공개방이 없습니다. 새 방을 만들어 보세요!'
        : '서버에 연결되면 공개방 목록이 표시됩니다.';
      dom.lobbyPublicRoomList.appendChild(emptyEl);
      return;
    }

    for (let i = 0; i < list.length; i++) {
      const r = list[i];
      if (!r || !r.publicId) continue;
      const item = document.createElement('div');
      item.className = 'lobby-room-item';

      const info = document.createElement('div');
      info.className = 'lobby-room-item-info';

      const top = document.createElement('div');
      top.className = 'lobby-room-item-top';

      const hostSpan = document.createElement('span');
      hostSpan.className = 'lobby-room-host';
      hostSpan.textContent = r.title || '공개 대기방';

      top.appendChild(hostSpan);

      const mMeta = (MAP_META && MAP_META[r.mapType]) || (MAP_META && MAP_META.random);
      const mapLabel = r.mapType === 'random'
        ? '🎲 무작위'
        : (mMeta ? `${mMeta.icon} ${mMeta.name}` : '🪵 기본');

      const sub = document.createElement('div');
      sub.className = 'lobby-room-item-sub';
      sub.textContent = `${r.playerCount || 0}/${r.maxPlayers || 3}명 · ${mapLabel} · 대기 중`;

      info.appendChild(top);
      info.appendChild(sub);

      const joinBtn = document.createElement('button');
      joinBtn.type = 'button';
      joinBtn.className = 'btn btn-secondary lobby-room-enter-btn';
      joinBtn.textContent = '입장';
      joinBtn.addEventListener('click', () => emitJoinPublicRoomFromLobby(r.publicId));

      item.appendChild(info);
      item.appendChild(joinBtn);
      dom.lobbyPublicRoomList.appendChild(item);
    }
  }

  function getEffectiveLobbyNickname() {
    const raw = dom.lobbyNicknameInput ? dom.lobbyNicknameInput.value.trim().slice(0, 10) : '';
    const clean = raw || '플레이어';
    try {
      window.localStorage.setItem('omok_nickname', clean);
    } catch (_err) {}
    return clean;
  }

  function syncSharedMapFromLobby(nextMap) {
    if (!MAP_SELECT_IDS || !MAP_SELECT_IDS.includes(nextMap)) return;
    state.mapOption = nextMap;
    if (dom.lobbyMapSelect) dom.lobbyMapSelect.value = nextMap;
    if (dom.mapSelect) dom.mapSelect.value = nextMap;
    if (dom.onlineMapSelect) dom.onlineMapSelect.value = nextMap;
  }

  function openStartLobby(options = {}) {
    state.turnToken += 1;
    clearAITimer();
    stopTurnTimer();
    cancelLocalCardDraw();
    hideGlobalItemBanner();
    hideReverseTurnOverlay();
    state.isWatchPaused = true;

    if (state.online.socket && state.online.joined) {
      try {
        state.online.socket.emit('leave_room');
      } catch (_err) {}
    }
    state.online.joined = false;
    state.online.roomCode = '';
    state.online.isPublic = true;
    state.online.myColor = null;
    state.online.isHost = false;
    state.online.room = null;
    state.online.lastProcessedSeq = 0;
    state.online.wasMyOnlineTurn = false;
    state.online.pendingAction = null;

    state.startLobbyOpen = true;
    setLobbyOnlineError('');
    if (dom.startLobbyOverlay) {
      dom.startLobbyOverlay.classList.remove('hidden');
    }

    if (dom.lobbyNicknameInput && !dom.lobbyNicknameInput.value) {
      try {
        const savedNick = window.localStorage.getItem('omok_nickname') || '';
        if (savedNick) dom.lobbyNicknameInput.value = savedNick.slice(0, 10);
      } catch (_err) {}
    }
    if (dom.lobbyMapSelect) dom.lobbyMapSelect.value = state.mapOption || 'random';
    if (dom.lobbyAiDifficulty) dom.lobbyAiDifficulty.value = state.difficulty || 'medium';

    if (canAutoOnline) {
      connectOnlineSocket();
      if (state.online.socket && state.online.socket.connected) {
        state.online.socket.emit('list_rooms');
      }
    }
    syncLobbyOnlineConnectionUI();
    renderLobbyPublicRooms();
    closeAudioPopover();
    updateUI();
    syncBgmWithGameState();

    if (options.isInitial && state.prefilledRoomCode && dom.lobbyRoomCodeInput) {
      setTimeout(() => {
        try {
          dom.lobbyRoomCodeInput.focus();
        } catch (_err) {}
      }, 60);
    }
  }

  function closeStartLobby() {
    state.startLobbyOpen = false;
    setLobbyOnlineError('');
    if (dom.startLobbyOverlay) {
      dom.startLobbyOverlay.classList.add('hidden');
    }
    if (dom.lobbyOnlineCard) {
      dom.lobbyOnlineCard.classList.remove('is-room-prefilled');
    }
    closeAudioPopover();
    syncBgmWithGameState();
  }

  function launchAi3FromLobby() {
    closeStartLobby();
    state.mode = 'ai3';
    if (dom.modeSelect) dom.modeSelect.value = 'ai3';
    state.humanOrder = BLACK;
    if (dom.playerOrderSelect) dom.playerOrderSelect.value = '1';
    state.balanceRules = true;
    if (dom.balanceToggle) dom.balanceToggle.checked = true;
    if (dom.lobbyAiDifficulty) {
      state.difficulty = dom.lobbyAiDifficulty.value || 'medium';
      if (dom.difficultySelect) dom.difficultySelect.value = state.difficulty;
    }
    if (dom.lobbyMapSelect) {
      syncSharedMapFromLobby(dom.lobbyMapSelect.value);
    }
    state.scores = { [BLACK]: 0, [WHITE]: 0, [BLUE]: 0 };
    startNewGame(true, { skipCardDraw: true });
  }

  function launchLocal3FromLobby() {
    closeStartLobby();
    state.mode = 'pvp3';
    if (dom.modeSelect) dom.modeSelect.value = 'pvp3';
    state.balanceRules = true;
    if (dom.balanceToggle) dom.balanceToggle.checked = true;
    state.localPlayerLabels = { [BLACK]: '흑돌 P1', [WHITE]: '백돌 P2', [BLUE]: '청돌 P3' };
    if (dom.lobbyMapSelect) {
      syncSharedMapFromLobby(dom.lobbyMapSelect.value);
    }
    state.scores = { [BLACK]: 0, [WHITE]: 0, [BLUE]: 0 };
    startNewGame(true, { skipCardDraw: true });
  }

  function dispatchOnlineRoomAction(eventName, payload) {
    if (!canAutoOnline) {
      setLobbyOnlineError('온라인 대전은 node server.js 서버 주소로 접속한 상태에서 이용할 수 있습니다.');
      return;
    }
    setLobbyOnlineError('');
    setPendingOnlineAction(true);
    if (!state.online.socket || !state.online.connected) {
      state.online.pendingAction = { event: eventName, payload };
      connectOnlineSocket();
      return;
    }
    state.online.pendingAction = null;
    state.online.socket.emit(eventName, payload);
  }

  function emitCreateRoomFromLobby() {
    const nickname = getEffectiveLobbyNickname();
    const mapOption = dom.lobbyMapSelect ? dom.lobbyMapSelect.value : state.mapOption;
    syncSharedMapFromLobby(mapOption);
    const difficulty = dom.lobbyAiDifficulty ? dom.lobbyAiDifficulty.value : state.difficulty;
    dispatchOnlineRoomAction('create_room', {
      nickname,
      clientId: getOrCreateOnlineClientId(),
      isPublic: Boolean(state.lobbyCreateIsPublic),
      mapOption,
      difficulty,
      traitsEnabled: Boolean(state.traitsEnabled)
    });
  }

  function emitJoinRoomFromLobby(rawCode) {
    const code = normalizeLobbyRoomCode(rawCode !== undefined ? rawCode : (dom.lobbyRoomCodeInput ? dom.lobbyRoomCodeInput.value : ''));
    if (dom.lobbyRoomCodeInput && dom.lobbyRoomCodeInput.value !== code) {
      dom.lobbyRoomCodeInput.value = code;
    }
    if (!code || code.length !== 5) {
      setLobbyOnlineError('5자리 방 코드를 정확히 입력하세요.');
      if (dom.lobbyRoomCodeInput) dom.lobbyRoomCodeInput.focus();
      return;
    }
    const nickname = getEffectiveLobbyNickname();
    dispatchOnlineRoomAction('join_room', {
      roomCode: code,
      nickname,
      clientId: getOrCreateOnlineClientId()
    });
  }

  function emitJoinPublicRoomFromLobby(publicId) {
    const pid = String(publicId || '').trim();
    if (!pid) {
      setLobbyOnlineError('입장할 수 없는 공개방입니다.');
      return;
    }
    const nickname = getEffectiveLobbyNickname();
    dispatchOnlineRoomAction('joinPublicRoom', {
      publicId: pid,
      nickname,
      clientId: getOrCreateOnlineClientId()
    });
  }

  function emitQuickJoinFromLobby() {
    const nickname = getEffectiveLobbyNickname();
    const mapOption = dom.lobbyMapSelect ? dom.lobbyMapSelect.value : state.mapOption;
    syncSharedMapFromLobby(mapOption);
    const difficulty = dom.lobbyAiDifficulty ? dom.lobbyAiDifficulty.value : state.difficulty;
    dispatchOnlineRoomAction('quick_join', {
      nickname,
      clientId: getOrCreateOnlineClientId(),
      mapOption,
      difficulty,
      traitsEnabled: Boolean(state.traitsEnabled)
    });
  }

  if (dom.returnLobbyBtn) {
    dom.returnLobbyBtn.addEventListener('click', () => openStartLobby());
  }
  if (dom.onlineLeaveRoomBtn) {
    dom.onlineLeaveRoomBtn.addEventListener('click', () => openStartLobby());
  }
  if (dom.waitingOverlayLeaveBtn) {
    dom.waitingOverlayLeaveBtn.addEventListener('click', () => openStartLobby());
  }
  // =========================================================================
  // Personal Stats (localStorage), Result Copy & Legal Modal
  // =========================================================================
  const PERSONAL_STATS_LS_KEY = 'omok_personal_stats_v1';

  function loadPersonalStats() {
    try {
      const raw = window.localStorage.getItem(PERSONAL_STATS_LS_KEY);
      if (!raw) return { totalMatches: 0, wins: 0 };
      const parsed = JSON.parse(raw);
      return {
        totalMatches: Math.max(0, Number(parsed && parsed.totalMatches) || 0),
        wins: Math.max(0, Number(parsed && parsed.wins) || 0)
      };
    } catch (_err) {
      return { totalMatches: 0, wins: 0 };
    }
  }

  function savePersonalStats(stats) {
    try {
      window.localStorage.setItem(PERSONAL_STATS_LS_KEY, JSON.stringify({
        totalMatches: Math.max(0, Number(stats && stats.totalMatches) || 0),
        wins: Math.max(0, Number(stats && stats.wins) || 0)
      }));
    } catch (_err) {}
  }

  function renderLobbyPersonalStats() {
    const s = state.personalStats || { totalMatches: 0, wins: 0 };
    const total = Math.max(0, Number(s.totalMatches) || 0);
    const wins = Math.max(0, Number(s.wins) || 0);
    const rate = total > 0 ? Math.round((wins / total) * 100) : 0;
    if (dom.lobbyStatTotal) dom.lobbyStatTotal.textContent = String(total);
    if (dom.lobbyStatWins) dom.lobbyStatWins.textContent = String(wins);
    if (dom.lobbyStatRate) dom.lobbyStatRate.textContent = `${rate}%`;
  }

  function recordPersonalStatsOnGameOver({ winner, mode, matchKey }) {
    if (!matchKey || state.lastRecordedStatsMatchKey === matchKey) return;
    state.lastRecordedStatsMatchKey = matchKey;
    const stats = loadPersonalStats();
    stats.totalMatches += 1;
    if (mode === 'online3') {
      if (winner && state.online.myColor && winner === state.online.myColor) {
        stats.wins += 1;
      }
    } else if (mode === 'ai3' || mode === 'ai') {
      if (winner && winner === state.humanOrder) {
        stats.wins += 1;
      }
    }
    state.personalStats = stats;
    savePersonalStats(stats);
    renderLobbyPersonalStats();
  }

  function copyTextWithFallback(text, onSuccess, onFallback) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(text)
        .then(() => { if (onSuccess) onSuccess(); })
        .catch(() => {
          try {
            const ta = document.createElement('textarea');
            ta.value = text;
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            const ok = document.execCommand('copy');
            document.body.removeChild(ta);
            if (ok && onSuccess) onSuccess();
            else if (onFallback) onFallback();
          } catch (_err) {
            if (onFallback) onFallback();
          }
        });
      return;
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      if (ok && onSuccess) onSuccess();
      else if (onFallback) onFallback();
    } catch (_err) {
      if (onFallback) onFallback();
    }
  }

  function buildMatchResultCopyText() {
    const modeLabel = (MODE_META[state.mode] && MODE_META[state.mode].label) || state.mode;
    const mapId = game.mapId || state.mapOption || 'none';
    const mMeta = (MAP_META && MAP_META[mapId]) || { icon: '🪵', name: '기본 맵' };
    const title = dom.resultTitle ? dom.resultTitle.textContent : '대국 종료';
    const sub = dom.resultSubtitle ? dom.resultSubtitle.textContent : '';
    const s = state.personalStats || { totalMatches: 0, wins: 0 };
    const rate = s.totalMatches > 0 ? Math.round((s.wins / s.totalMatches) * 100) : 0;
    return [
      `[오목 3P Arena 대국 결과]`,
      `- 모드: ${modeLabel} (${mMeta.icon} ${mMeta.name})`,
      `- 결과: ${title}${sub ? ` (${sub})` : ''} · 총 ${game.moveCount || 0}수`,
      `- 내 누적 전적: ${s.totalMatches}판 ${s.wins}승 (승률 ${rate}%)`
    ].join('\n');
  }

  function setLegalModalTab(tab = 'terms') {
    const isTerms = tab !== 'privacy';
    if (dom.legalModalTitle) {
      dom.legalModalTitle.textContent = isTerms ? '⚖️ 이용약관' : '🔒 개인정보처리방침';
    }
    if (dom.legalTabTerms) {
      dom.legalTabTerms.classList.toggle('is-active', isTerms);
      dom.legalTabTerms.setAttribute('aria-selected', String(isTerms));
    }
    if (dom.legalTabPrivacy) {
      dom.legalTabPrivacy.classList.toggle('is-active', !isTerms);
      dom.legalTabPrivacy.setAttribute('aria-selected', String(!isTerms));
    }
    if (dom.legalBodyTerms) dom.legalBodyTerms.classList.toggle('hidden', !isTerms);
    if (dom.legalBodyPrivacy) dom.legalBodyPrivacy.classList.toggle('hidden', isTerms);
  }

  function openLegalModal(tab = 'terms') {
    if (!dom.legalModalOverlay) return;
    setLegalModalTab(tab);
    dom.legalModalOverlay.classList.remove('hidden');
  }

  function closeLegalModal() {
    if (!dom.legalModalOverlay) return;
    dom.legalModalOverlay.classList.add('hidden');
  }

  async function fetchVersionData() {
    if (typeof window.fetch !== 'function') return null;
    const resp = await window.fetch('/version.json?t=' + Date.now(), { cache: 'no-store' });
    if (!resp || !resp.ok) {
      throw new Error('Failed to load version.json');
    }
    return resp.json();
  }

  function renderPatchNotesContent(data) {
    const versionText = data && typeof data.version === 'string' && data.version.trim()
      ? data.version.trim()
      : 'v1.0.0';
    const updatedAt = data && typeof data.updatedAt === 'string' ? data.updatedAt.trim() : '';

    if (dom.lobbyVersionBadgeBtn) {
      dom.lobbyVersionBadgeBtn.textContent = versionText;
    }
    if (dom.patchNotesSubtitle) {
      dom.patchNotesSubtitle.textContent = updatedAt
        ? `현재 버전 ${versionText} · 최근 업데이트 ${updatedAt}`
        : `현재 버전 ${versionText}`;
    }
    if (!dom.patchNotesBody) return;
    dom.patchNotesBody.innerHTML = '';

    const notes = data && Array.isArray(data.notes) ? data.notes : [];
    if (notes.length === 0) {
      const emptyEl = document.createElement('p');
      emptyEl.className = 'patch-notes-empty';
      emptyEl.textContent = '등록된 패치노트가 없습니다.';
      dom.patchNotesBody.appendChild(emptyEl);
      return;
    }

    const frag = document.createDocumentFragment();
    for (let i = 0; i < notes.length; i++) {
      const note = notes[i];
      if (!note || typeof note !== 'object') continue;

      const entry = document.createElement('article');
      entry.className = 'patch-note-entry';

      const head = document.createElement('div');
      head.className = 'patch-note-head';

      const verBadge = document.createElement('span');
      verBadge.className = 'patch-note-ver tabular-nums';
      verBadge.textContent = typeof note.version === 'string' && note.version.trim()
        ? note.version.trim()
        : versionText;
      head.appendChild(verBadge);

      if (typeof note.date === 'string' && note.date.trim()) {
        const dateEl = document.createElement('span');
        dateEl.className = 'patch-note-date tabular-nums';
        dateEl.textContent = note.date.trim();
        head.appendChild(dateEl);
      }

      entry.appendChild(head);

      const titleEl = document.createElement('h3');
      titleEl.className = 'patch-note-title';
      titleEl.textContent = typeof note.title === 'string' && note.title.trim()
        ? note.title.trim()
        : '업데이트 내역';
      entry.appendChild(titleEl);

      const changes = Array.isArray(note.changes) ? note.changes : [];
      if (changes.length > 0) {
        const ul = document.createElement('ul');
        ul.className = 'patch-note-changes';
        for (let j = 0; j < changes.length; j++) {
          const itemText = String(changes[j] ?? '').trim();
          if (!itemText) continue;
          const li = document.createElement('li');
          li.textContent = itemText;
          ul.appendChild(li);
        }
        entry.appendChild(ul);
      }

      frag.appendChild(entry);
    }
    dom.patchNotesBody.appendChild(frag);
  }

  async function openPatchNotesModal() {
    if (!dom.patchNotesOverlay) return;
    if (dom.patchNotesBody) {
      dom.patchNotesBody.innerHTML = '';
      const loadingEl = document.createElement('p');
      loadingEl.className = 'patch-notes-empty';
      loadingEl.textContent = '패치노트를 불러오는 중...';
      dom.patchNotesBody.appendChild(loadingEl);
    }
    dom.patchNotesOverlay.classList.remove('hidden');

    try {
      const data = await fetchVersionData();
      renderPatchNotesContent(data);
    } catch (_err) {
      if (dom.patchNotesBody) {
        dom.patchNotesBody.innerHTML = '';
        const errEl = document.createElement('p');
        errEl.className = 'patch-notes-empty is-error';
        errEl.textContent = '패치노트를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.';
        dom.patchNotesBody.appendChild(errEl);
      }
    }
  }

  function closePatchNotesModal() {
    if (!dom.patchNotesOverlay) return;
    dom.patchNotesOverlay.classList.add('hidden');
  }

  if (dom.copyResultBtn) {
    dom.copyResultBtn.addEventListener('click', () => {
      const summaryText = buildMatchResultCopyText();
      copyTextWithFallback(
        summaryText,
        () => showTransientNotice('📋 대국 결과가 클립보드에 복사되었습니다!'),
        () => showTransientNotice('결과 복사를 지원하지 않는 환경입니다.')
      );
    });
  }
  if (dom.openTermsBtn) {
    dom.openTermsBtn.addEventListener('click', () => openLegalModal('terms'));
  }
  if (dom.openPrivacyBtn) {
    dom.openPrivacyBtn.addEventListener('click', () => openLegalModal('privacy'));
  }
  if (dom.legalTabTerms) {
    dom.legalTabTerms.addEventListener('click', () => setLegalModalTab('terms'));
  }
  if (dom.legalTabPrivacy) {
    dom.legalTabPrivacy.addEventListener('click', () => setLegalModalTab('privacy'));
  }
  if (dom.closeLegalModalBtn) {
    dom.closeLegalModalBtn.addEventListener('click', () => closeLegalModal());
  }
  if (dom.legalModalOverlay) {
    dom.legalModalOverlay.addEventListener('click', (e) => {
      if (e.target === dom.legalModalOverlay) closeLegalModal();
    });
  }
  function openGuideModal() {
    if (!dom.guideModal) return;
    closeAudioPopover();
    dom.guideModal.classList.remove('hidden');
  }

  function closeGuideModal() {
    if (!dom.guideModal) return;
    dom.guideModal.classList.add('hidden');
  }

  if (dom.openGuideModalBtn) {
    dom.openGuideModalBtn.addEventListener('click', (e) => {
      openGuideModal();
      e.currentTarget.blur();
    });
  }
  if (dom.closeGuideModalBtn) {
    dom.closeGuideModalBtn.addEventListener('click', () => closeGuideModal());
  }
  if (dom.closeGuideModalFooterBtn) {
    dom.closeGuideModalFooterBtn.addEventListener('click', () => closeGuideModal());
  }
  if (dom.guideModal) {
    dom.guideModal.addEventListener('click', (e) => {
      if (e.target === dom.guideModal) closeGuideModal();
    });
  }

  if (dom.lobbyVersionBadgeBtn) {
    dom.lobbyVersionBadgeBtn.addEventListener('click', () => openPatchNotesModal());
  }
  if (dom.closePatchNotesBtn) {
    dom.closePatchNotesBtn.addEventListener('click', () => closePatchNotesModal());
  }
  if (dom.patchNotesOverlay) {
    dom.patchNotesOverlay.addEventListener('click', (e) => {
      if (e.target === dom.patchNotesOverlay) closePatchNotesModal();
    });
  }

  function copyCurrentRoomInviteLink() {
    const code = (state.online.room && state.online.room.code) || state.online.roomCode || '';
    if (!code) return;
    const basePath = window.location.pathname === '/' ? '' : window.location.pathname;
    const inviteUrl = `${window.location.origin}${basePath}?room=${code}`;
    copyTextWithFallback(
      inviteUrl,
      () => showTransientNotice(`🔗 초대 링크 복사 완료! (${code})`),
      () => showTransientNotice(`방 코드: ${code} (?room=${code})`)
    );
  }

  if (dom.onlineCopyInviteBtn) {
    dom.onlineCopyInviteBtn.addEventListener('click', () => copyCurrentRoomInviteLink());
  }
  if (dom.waitingOverlayCopyBtn) {
    dom.waitingOverlayCopyBtn.addEventListener('click', () => copyCurrentRoomInviteLink());
  }
  if (dom.lobbyCodexBtn) {
    dom.lobbyCodexBtn.addEventListener('click', () => openItemCodex());
  }
  if (dom.lobbyRulesBtn) {
    dom.lobbyRulesBtn.addEventListener('click', () => openGameRules());
  }
  if (dom.closeRulesBtn) {
    dom.closeRulesBtn.addEventListener('click', () => closeGameRules());
  }
  if (dom.gameRulesOverlay) {
    dom.gameRulesOverlay.addEventListener('click', (e) => {
      if (e.target === dom.gameRulesOverlay) closeGameRules();
    });
  }
  if (dom.lobbyMapSelect) {
    dom.lobbyMapSelect.addEventListener('change', (e) => syncSharedMapFromLobby(e.target.value));
  }
  if (dom.lobbyAiDifficulty) {
    dom.lobbyAiDifficulty.addEventListener('change', (e) => {
      state.difficulty = e.target.value || 'medium';
      if (dom.difficultySelect) dom.difficultySelect.value = state.difficulty;
    });
  }
  if (dom.lobbyPlayAiBtn) {
    dom.lobbyPlayAiBtn.addEventListener('click', () => launchAi3FromLobby());
  }
  if (dom.lobbyPlayLocalBtn) {
    dom.lobbyPlayLocalBtn.addEventListener('click', () => launchLocal3FromLobby());
  }
  if (dom.lobbyVisPublicBtn && dom.lobbyVisPrivateBtn) {
    const setLobbyVis = (isPub) => {
      state.lobbyCreateIsPublic = Boolean(isPub);
      dom.lobbyVisPublicBtn.classList.toggle('is-active', state.lobbyCreateIsPublic);
      dom.lobbyVisPublicBtn.setAttribute('aria-pressed', String(state.lobbyCreateIsPublic));
      dom.lobbyVisPrivateBtn.classList.toggle('is-active', !state.lobbyCreateIsPublic);
      dom.lobbyVisPrivateBtn.setAttribute('aria-pressed', String(!state.lobbyCreateIsPublic));
    };
    dom.lobbyVisPublicBtn.addEventListener('click', () => setLobbyVis(true));
    dom.lobbyVisPrivateBtn.addEventListener('click', () => setLobbyVis(false));
  }
  if (dom.lobbyCreateRoomBtn) {
    dom.lobbyCreateRoomBtn.addEventListener('click', () => emitCreateRoomFromLobby());
  }
  if (dom.lobbyRoomCodeInput) {
    dom.lobbyRoomCodeInput.addEventListener('input', (e) => {
      const cleaned = normalizeLobbyRoomCode(e.target.value);
      if (e.target.value !== cleaned) e.target.value = cleaned;
      if (dom.lobbyOnlineError && !dom.lobbyOnlineError.classList.contains('hidden')) {
        setLobbyOnlineError('');
      }
    });
    dom.lobbyRoomCodeInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        emitJoinRoomFromLobby();
      }
    });
  }
  if (dom.lobbyJoinRoomBtn) {
    dom.lobbyJoinRoomBtn.addEventListener('click', () => emitJoinRoomFromLobby());
  }
  if (dom.lobbyQuickJoinBtn) {
    dom.lobbyQuickJoinBtn.addEventListener('click', () => emitQuickJoinFromLobby());
  }
  if (dom.lobbyRefreshRoomsBtn) {
    dom.lobbyRefreshRoomsBtn.addEventListener('click', () => {
      if (!canAutoOnline) return;
      connectOnlineSocket();
      if (state.online.socket && state.online.socket.connected) {
        state.online.socket.emit('list_rooms');
      }
    });
  }

  // =========================================================================
  // Init
  // =========================================================================
  populateMasterTraitList();
  populateMasterItemList();
  applyGameLogCollapseUI();
  applyRightPanelTabUI();
  renderChatQuickBar();
  applyChatMuteUI();
  syncAudioUI();

  state.personalStats = loadPersonalStats();
  renderLobbyPersonalStats();

  if (canAutoOnline && typeof window.fetch === 'function') {
    window.fetch('/api/config')
      .then((res) => (res && res.ok ? res.json() : null))
      .then((cfg) => {
        if (cfg && typeof cfg.isProduction === 'boolean') {
          state.isProduction = cfg.isProduction;
          state.configLoaded = true;
          if (cfg.isProduction) {
            state.masterControl.enabled = false;
            state.masterControl.panelOpen = false;
          } else {
            flushPendingMatchStats();
          }
          syncMasterControlUI();
        }
      })
      .catch(() => {});

    fetchVersionData()
      .then((verData) => {
        if (verData && typeof verData.version === 'string' && verData.version.trim() && dom.lobbyVersionBadgeBtn) {
          dom.lobbyVersionBadgeBtn.textContent = verData.version.trim();
        }
      })
      .catch(() => {});
  } else {
    state.configLoaded = true;
    syncMasterControlUI();
    flushPendingMatchStats();
  }

  const initialRoomCode = parseRoomCodeFromUrl();
  if (initialRoomCode) {
    state.prefilledRoomCode = initialRoomCode;
    state.mode = 'online3';
    if (dom.modeSelect) dom.modeSelect.value = 'online3';
    if (dom.lobbyRoomCodeInput) dom.lobbyRoomCodeInput.value = initialRoomCode;
    if (dom.lobbyOnlineCard) dom.lobbyOnlineCard.classList.add('is-room-prefilled');
  }
  game.reset({
    playerCount: 3,
    renjuRule: state.renjuRule,
    balanceRules: true,
    traitsEnabled: Boolean(state.traitsEnabled),
    mapOption: state.mapOption,
    playerNames: { [BLACK]: '흑돌', [WHITE]: '백돌', [BLUE]: '청돌' }
  });
  bumpBoardVersion();
  resizeCanvas();
  openStartLobby({ isInitial: true });
}());
