/**
 * LUMINOSITY STUDIO SUITE — SYNTHESIZED UI AUDIO FEEDBACK
 *
 * Zero-dependency Web Audio API synthesizer with persistent mute state,
 * gesture-based AudioContext unlock, per-cue cooldown & voice cap, and
 * synchronized toggle button bindings.
 */

(function (window) {
  'use strict';

  const SOUND_STORAGE_KEY = 'luminosity:sound_enabled';
  const LEGACY_SOUND_STORAGE_KEY = 'luminosity:audio_enabled';
  const SOUND_UPDATED_AT_KEY = 'luminosity:sound_updated_at';
  const AUDIO_PREFS_KEY = 'audio:prefs';
  const MAX_CONCURRENT_VOICES = 6;
  const DEFAULT_COOLDOWN_MS = 50;

  const SPEAKER_ON_SVG =
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>' +
      '<path d="M15.54 8.46a5 5 0 0 1 0 7.07"/>' +
      '<path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>' +
    '</svg>';

  const SPEAKER_MUTED_SVG =
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>' +
      '<line x1="23" y1="9" x2="17" y2="15"/>' +
      '<line x1="17" y1="9" x2="23" y2="15"/>' +
    '</svg>';

  const CUES = {
    login: {
      cooldownMs: 120,
      notes: [
        { freq: 523.25, endFreq: 523.25, type: 'sine', delay: 0, duration: 0.085, gain: 0.045 },
        { freq: 783.99, endFreq: 783.99, type: 'triangle', delay: 0.045, duration: 0.105, gain: 0.05 }
      ]
    },
    save: {
      cooldownMs: 70,
      notes: [
        { freq: 587.33, endFreq: 880, type: 'sine', delay: 0, duration: 0.11, gain: 0.045 }
      ]
    },
    delete: {
      cooldownMs: 70,
      notes: [
        { freq: 220, endFreq: 146.83, type: 'triangle', delay: 0, duration: 0.095, gain: 0.045 }
      ]
    },
    export: {
      cooldownMs: 80,
      notes: [
        { freq: 659.25, endFreq: 659.25, type: 'sine', delay: 0, duration: 0.05, gain: 0.04 },
        { freq: 987.77, endFreq: 987.77, type: 'sine', delay: 0.055, duration: 0.085, gain: 0.045 }
      ]
    },
    reminder: {
      cooldownMs: 80,
      notes: [
        { freq: 698.46, endFreq: 698.46, type: 'sine', delay: 0, duration: 0.06, gain: 0.04 },
        { freq: 880, endFreq: 880, type: 'sine', delay: 0.06, duration: 0.09, gain: 0.045 }
      ]
    },
    nav: {
      cooldownMs: 50,
      notes: [
        { freq: 440, endFreq: 520, type: 'sine', delay: 0, duration: 0.045, gain: 0.025 }
      ]
    }
  };

  let enabled = true;
  let audioCtx = null;
  let unavailable = false;
  let activeVoices = 0;
  let gestureBound = false;
  let localUpdatedAt = 0;
  let dirtyLocal = false;
  let localMutationEpoch = 0;
  const lastCueAt = Object.create(null);
  const boundButtons = [];

  function safeLSGet(key) {
    try {
      return window.localStorage ? window.localStorage.getItem(key) : null;
    } catch (_) {
      return null;
    }
  }

  function safeLSSet(key, value) {
    try {
      if (window.localStorage) {
        window.localStorage.setItem(key, String(value));
      }
    } catch (_) {
      // Ignore storage failures in restricted contexts
    }
  }

  function parseBoolPref(raw) {
    if (raw === 'true' || raw === '1') return true;
    if (raw === 'false' || raw === '0') return false;
    return null;
  }

  function readStoredEnabled() {
    const primary = parseBoolPref(safeLSGet(SOUND_STORAGE_KEY));
    if (primary !== null) return primary;
    const legacy = parseBoolPref(safeLSGet(LEGACY_SOUND_STORAGE_KEY));
    if (legacy !== null) return legacy;
    return true;
  }

  function hasStoredPreference() {
    return parseBoolPref(safeLSGet(SOUND_STORAGE_KEY)) !== null ||
      parseBoolPref(safeLSGet(LEGACY_SOUND_STORAGE_KEY)) !== null;
  }

  function readStoredUpdatedAt() {
    const parsed = Number(safeLSGet(SOUND_UPDATED_AT_KEY));
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  }

  function nextLocalTimestamp() {
    const now = Date.now();
    localUpdatedAt = now > localUpdatedAt ? now : (localUpdatedAt + 1);
    return localUpdatedAt;
  }

  enabled = readStoredEnabled();
  localUpdatedAt = readStoredUpdatedAt();

  function getAudioCtor() {
    try {
      return window.AudioContext || window.webkitAudioContext || null;
    } catch (_) {
      return null;
    }
  }

  function isSupported() {
    if (unavailable) return false;
    return typeof getAudioCtor() === 'function';
  }

  function ensureContext() {
    if (unavailable) return null;
    if (audioCtx) return audioCtx;

    const Ctor = getAudioCtor();
    if (typeof Ctor !== 'function') {
      unavailable = true;
      return null;
    }

    try {
      audioCtx = new Ctor();
      return audioCtx;
    } catch (_) {
      unavailable = true;
      audioCtx = null;
      return null;
    }
  }

  function unlock() {
    if (!enabled || unavailable) return false;
    const ctx = ensureContext();
    if (!ctx) return false;

    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      try {
        const res = ctx.resume();
        if (res && typeof res.catch === 'function') {
          res.catch(function () {});
        }
      } catch (_) {
        // Ignore blocked autoplay resume before user gesture
      }
    }
    return true;
  }

  function bindUnlockGestures() {
    if (gestureBound) return;
    if (typeof document === 'undefined' || !document || typeof document.addEventListener !== 'function') {
      return;
    }
    gestureBound = true;

    function onFirstGesture() {
      try {
        document.removeEventListener('pointerdown', onFirstGesture, { passive: true });
        document.removeEventListener('keydown', onFirstGesture, { passive: true });
      } catch (_) {
        try {
          document.removeEventListener('pointerdown', onFirstGesture);
          document.removeEventListener('keydown', onFirstGesture);
        } catch (__) {}
      }
      if (enabled) {
        unlock();
      }
    }

    try {
      document.addEventListener('pointerdown', onFirstGesture, { passive: true });
      document.addEventListener('keydown', onFirstGesture, { passive: true });
    } catch (_) {
      // Fallback for non-standard DOM environments
      document.addEventListener('pointerdown', onFirstGesture);
      document.addEventListener('keydown', onFirstGesture);
    }
  }

  function syncToggleButton(btn) {
    if (!btn || typeof btn.setAttribute !== 'function') return;
    const isMobileViewport = typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(max-width: 768px)').matches;
    btn.setAttribute('aria-pressed', enabled ? 'true' : 'false');
    btn.setAttribute(
      'aria-label',
      isMobileViewport ? 'Toggle studio sound effects' : (enabled ? 'Mute UI sounds' : 'Enable UI sounds')
    );
    btn.title = enabled ? 'UI Sounds: On' : 'UI Sounds: Muted';
    if (btn.classList) {
      btn.classList.toggle('is-muted', !enabled);
    }
    btn.innerHTML = enabled ? SPEAKER_ON_SVG : SPEAKER_MUTED_SVG;
  }

  function syncAllToggleButtons() {
    for (let i = boundButtons.length - 1; i >= 0; i--) {
      const btn = boundButtons[i];
      if (!btn || (typeof btn.isConnected === 'boolean' && !btn.isConnected)) {
        boundButtons.splice(i, 1);
        continue;
      }
      syncToggleButton(btn);
    }

    if (typeof document !== 'undefined' && document && typeof document.querySelectorAll === 'function') {
      try {
        const nodes = document.querySelectorAll('[data-sound-toggle], #soundToggleBtn');
        for (let i = 0; i < nodes.length; i++) {
          syncToggleButton(nodes[i]);
        }
      } catch (_) {}
    }
  }

  function dispatchAudioChange(updatedAt) {
    try {
      if (typeof window.dispatchEvent === 'function' && typeof window.CustomEvent === 'function') {
        window.dispatchEvent(new window.CustomEvent('studio:audio-change', {
          detail: {
            enabled: enabled,
            updatedAt: Number(updatedAt) || localUpdatedAt
          }
        }));
      }
    } catch (_) {
      // Ignore event dispatch failures
    }
  }

  function isAuthenticatedSession() {
    try {
      if (window.LuminosityAuth && typeof window.LuminosityAuth.isAuthenticated === 'function') {
        return Boolean(window.LuminosityAuth.isAuthenticated());
      }
      if (window.StudioDB && window.StudioDB.state && window.StudioDB.state.userId) {
        return true;
      }
    } catch (_) {}
    return false;
  }

  function syncToCloud(nextEnabled, timestamp) {
    try {
      if (!isAuthenticatedSession()) return Promise.resolve(false);
      if (window.StudioDB && typeof window.StudioDB.storeSet === 'function') {
        const ts = Number(timestamp) || localUpdatedAt || nextLocalTimestamp();
        const epochAtSend = localMutationEpoch;
        return window.StudioDB.storeSet(AUDIO_PREFS_KEY, JSON.stringify({
          enabled: Boolean(nextEnabled),
          updatedAt: ts
        }))
          .then(function (ok) {
            if (ok && localMutationEpoch === epochAtSend) {
              dirtyLocal = false;
            }
            return Boolean(ok);
          })
          .catch(function () { return false; });
      }
    } catch (_) {}
    return Promise.resolve(false);
  }

  async function syncFromCloud() {
    try {
      if (!isAuthenticatedSession()) return enabled;
      if (!window.StudioDB || typeof window.StudioDB.storeGet !== 'function') return enabled;
      const startEpoch = localMutationEpoch;
      const raw = await window.StudioDB.storeGet(AUDIO_PREFS_KEY);
      if (localMutationEpoch !== startEpoch || dirtyLocal) {
        return enabled;
      }
      if (!raw) {
        if (localUpdatedAt > 0 || hasStoredPreference()) {
          syncToCloud(enabled, localUpdatedAt || nextLocalTimestamp());
        }
        return enabled;
      }
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (!parsed || typeof parsed.enabled !== 'boolean') return enabled;

      const cloudTs = Number(parsed.updatedAt);
      const safeCloudTs = Number.isFinite(cloudTs) && cloudTs > 0 ? cloudTs : 0;
      const hasLocalPref = hasStoredPreference() || localUpdatedAt > 0;

      if (safeCloudTs > localUpdatedAt || (!hasLocalPref && localUpdatedAt === 0)) {
        const effectiveTs = safeCloudTs > 0 ? safeCloudTs : localUpdatedAt;
        localUpdatedAt = effectiveTs;
        if (effectiveTs > 0) {
          safeLSSet(SOUND_UPDATED_AT_KEY, String(effectiveTs));
        }
        dirtyLocal = false;
        if (parsed.enabled !== enabled) {
          enabled = parsed.enabled;
          safeLSSet(SOUND_STORAGE_KEY, enabled ? 'true' : 'false');
          syncAllToggleButtons();
          dispatchAudioChange(effectiveTs);
        }
      } else if (localUpdatedAt > safeCloudTs) {
        syncToCloud(enabled, localUpdatedAt);
      }
    } catch (_) {
      // Non-blocking fallback to local preference
    }
    return enabled;
  }

  function isEnabled() {
    return Boolean(enabled);
  }

  function setEnabled(next) {
    enabled = Boolean(next);
    localMutationEpoch += 1;
    dirtyLocal = true;
    const ts = nextLocalTimestamp();
    safeLSSet(SOUND_STORAGE_KEY, enabled ? 'true' : 'false');
    safeLSSet(SOUND_UPDATED_AT_KEY, String(ts));
    if (enabled) {
      unlock();
    }
    syncAllToggleButtons();
    dispatchAudioChange(ts);
    syncToCloud(enabled, ts);
    return enabled;
  }

  function toggle() {
    return setEnabled(!enabled);
  }

  function scheduleNote(ctx, baseTime, note) {
    if (activeVoices >= MAX_CONCURRENT_VOICES) return false;

    const osc = ctx.createOscillator();
    const gainNode = ctx.createGain();

    const startTime = baseTime + (note.delay || 0);
    const duration = Math.min(0.15, Math.max(0.045, Number(note.duration) || 0.06));
    const endTime = startTime + duration;
    const peakGain = Math.min(0.06, Math.max(0.001, Number(note.gain) || 0.03));
    const attackTime = startTime + Math.min(0.012, duration * 0.25);

    osc.type = note.type || 'sine';
    osc.frequency.setValueAtTime(note.freq, startTime);
    if (note.endFreq && note.endFreq !== note.freq && typeof osc.frequency.exponentialRampToValueAtTime === 'function') {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, note.endFreq), endTime);
    }

    gainNode.gain.setValueAtTime(0.0001, startTime);
    if (typeof gainNode.gain.linearRampToValueAtTime === 'function') {
      gainNode.gain.linearRampToValueAtTime(peakGain, attackTime);
    } else {
      gainNode.gain.setValueAtTime(peakGain, attackTime);
    }

    if (typeof gainNode.gain.exponentialRampToValueAtTime === 'function') {
      gainNode.gain.exponentialRampToValueAtTime(0.0001, endTime);
    } else {
      gainNode.gain.setValueAtTime(0.0001, endTime);
    }

    osc.connect(gainNode);
    gainNode.connect(ctx.destination);

    activeVoices += 1;
    let cleaned = false;
    function cleanup() {
      if (cleaned) return;
      cleaned = true;
      activeVoices = Math.max(0, activeVoices - 1);
      try { osc.disconnect(); } catch (_) {}
      try { gainNode.disconnect(); } catch (_) {}
    }

    osc.onended = cleanup;
    const cleanupTimer = setTimeout(cleanup, Math.ceil(((note.delay || 0) + duration) * 1000) + 80);
    if (cleanupTimer && typeof cleanupTimer.unref === 'function') {
      cleanupTimer.unref();
    }

    osc.start(startTime);
    osc.stop(endTime + 0.01);
    return true;
  }

  function play(cue) {
    if (!enabled || unavailable) return false;
    const def = CUES[cue];
    if (!def || !Array.isArray(def.notes) || def.notes.length === 0) return false;

    const now = Date.now();
    const cooldownMs = Math.max(45, Number(def.cooldownMs) || DEFAULT_COOLDOWN_MS);
    if (lastCueAt[cue] && (now - lastCueAt[cue]) < cooldownMs) {
      return false;
    }

    if (activeVoices >= MAX_CONCURRENT_VOICES) {
      return false;
    }

    const ctx = ensureContext();
    if (!ctx) return false;

    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      try {
        const res = ctx.resume();
        if (res && typeof res.catch === 'function') {
          res.catch(function () {});
        }
      } catch (_) {}
    }

    try {
      const baseTime = Number.isFinite(ctx.currentTime) ? ctx.currentTime : 0;
      let started = 0;
      for (let i = 0; i < def.notes.length; i++) {
        if (scheduleNote(ctx, baseTime, def.notes[i])) {
          started += 1;
        }
      }
      if (started > 0) {
        lastCueAt[cue] = now;
        return true;
      }
      return false;
    } catch (_) {
      return false;
    }
  }

  function resolveElements(target) {
    if (!target) {
      if (typeof document !== 'undefined' && document && typeof document.querySelectorAll === 'function') {
        return Array.prototype.slice.call(document.querySelectorAll('[data-sound-toggle], #soundToggleBtn'));
      }
      return [];
    }
    if (typeof target === 'string') {
      if (typeof document !== 'undefined' && document && typeof document.querySelectorAll === 'function') {
        return Array.prototype.slice.call(document.querySelectorAll(target));
      }
      return [];
    }
    if (typeof target.addEventListener === 'function') {
      return [target];
    }
    if (typeof target.length === 'number') {
      return Array.prototype.slice.call(target);
    }
    return [];
  }

  function bindToggleButton(target) {
    const elements = resolveElements(target);
    for (let i = 0; i < elements.length; i++) {
      const btn = elements[i];
      if (!btn || typeof btn.addEventListener !== 'function') continue;

      if (boundButtons.indexOf(btn) === -1) {
        boundButtons.push(btn);
      }

      const alreadyBound = (btn.dataset && btn.dataset.audioBound === '1') ||
        (typeof btn.getAttribute === 'function' && btn.getAttribute('data-audio-bound') === '1');

      if (!alreadyBound) {
        if (btn.dataset) {
          btn.dataset.audioBound = '1';
        } else if (typeof btn.setAttribute === 'function') {
          btn.setAttribute('data-audio-bound', '1');
        }

        if (btn.tagName === 'BUTTON' && typeof btn.getAttribute === 'function' && !btn.getAttribute('type')) {
          btn.setAttribute('type', 'button');
        }

        btn.addEventListener('click', function () {
          const next = toggle();
          if (next) {
            play('nav');
          }
        });
      }

      syncToggleButton(btn);
    }
    return elements.length;
  }

  if (typeof window.addEventListener === 'function') {
    window.addEventListener('studio:audio-change', function (e) {
      if (e && e.detail && typeof e.detail.updatedAt === 'number' && e.detail.updatedAt > localUpdatedAt) {
        localUpdatedAt = e.detail.updatedAt;
      }
      if (e && e.detail && typeof e.detail.enabled === 'boolean' && e.detail.enabled !== enabled) {
        enabled = e.detail.enabled;
        safeLSSet(SOUND_STORAGE_KEY, enabled ? 'true' : 'false');
      }
      syncAllToggleButtons();
    });

    window.addEventListener('storage', function (e) {
      if (e && (e.key === SOUND_STORAGE_KEY || e.key === LEGACY_SOUND_STORAGE_KEY || e.key === SOUND_UPDATED_AT_KEY)) {
        const storedTs = readStoredUpdatedAt();
        if (storedTs > localUpdatedAt) {
          localUpdatedAt = storedTs;
        }
        const next = readStoredEnabled();
        if (next !== enabled) {
          enabled = next;
          localMutationEpoch += 1;
          syncAllToggleButtons();
          dispatchAudioChange(localUpdatedAt);
        }
      }
    });
  }

  bindUnlockGestures();

  window.LuminosityAudio = {
    SOUND_STORAGE_KEY: SOUND_STORAGE_KEY,
    AUDIO_PREFS_KEY: AUDIO_PREFS_KEY,
    isSupported: isSupported,
    isEnabled: isEnabled,
    setEnabled: setEnabled,
    toggle: toggle,
    play: play,
    unlock: unlock,
    syncFromCloud: syncFromCloud,
    bindToggleButton: bindToggleButton
  };
})(window);
