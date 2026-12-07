/* audio.js — WebAudio 现场合成音效；所有声音都经主增益节点，静音立即生效。 */
(function (PN) {
  'use strict';
  let ctx = null, master = null, muted = true;
  const voices = new Set(), lastPlayed = {};
  try {
    const savedMute = localStorage.getItem('pn_mute');
    if (savedMute != null) muted = savedMute === '1';
  } catch (e) {}

  const THROTTLE = { shoot: 0.035, hit: 0.045, kill: 0.05, hurt: 0.09, bossWarn: 0.15 };

  function stopVoices() {
    for (const osc of voices) {
      try { osc.stop(); } catch (e) {}
    }
    voices.clear();
  }

  function applyMute() {
    if (!ctx || !master) return;
    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(muted ? 0.0001 : 1, now);
    if (muted) {
      stopVoices();
      try { ctx.suspend(); } catch (e) {}
    } else {
      try { ctx.resume(); } catch (e) {}
    }
  }

  function tone(f, dur, o) {
    o = o || {};
    if (muted || !ctx || !master || ctx.state !== 'running') return;
    try {
      const t = ctx.currentTime + (o.at || 0), osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(f, t);
      if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t + dur);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(o.vol || 0.12, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain); gain.connect(master);
      voices.add(osc);
      osc.onended = () => voices.delete(osc);
      osc.start(t); osc.stop(t + dur + 0.03);
    } catch (e) {}
  }

  const SOUNDS = {
    shoot(e) {
      if (e.weapon === 'ember') tone(520, 0.08, { to: 250, type: 'sawtooth', vol: 0.045 });
      else tone(720, 0.06, { to: 390, type: 'triangle', vol: 0.038 });
    },
    torch() {
      tone(180, 0.17, { to: 95, type: 'sawtooth', vol: 0.07 });
      tone(460, 0.1, { to: 210, type: 'triangle', vol: 0.035 });
    },
    hit(e) {
      if (e.source === 'iceRing') {
        tone(1050, 0.09, { to: 720, type: 'triangle', vol: 0.045 });
      } else if (e.source === 'torch') {
        tone(230, 0.08, { to: 120, type: 'sawtooth', vol: 0.045 });
      } else {
        tone(310, 0.055, { to: 185, type: 'square', vol: 0.035 });
      }
    },
    kill() {
      tone(280, 0.11, { to: 100, type: 'triangle', vol: 0.075 });
      tone(520, 0.05, { to: 260, type: 'sine', vol: 0.03, at: 0.025 });
    },
    hurt() { tone(155, 0.2, { to: 62, type: 'sawtooth', vol: 0.115 }); },
    xp() { tone(760, 0.07, { to: 1120, type: 'sine', vol: 0.045 }); },
    wood() { tone(180, 0.08, { to: 130, type: 'square', vol: 0.055 }); },
    levelup() {
      [392, 523, 659].forEach((f, i) => tone(f, 0.2, { type: 'triangle', vol: 0.09, at: i * 0.075 }));
    },
    bossWarn() {
      tone(92, 0.2, { to: 65, type: 'sawtooth', vol: 0.09 });
      tone(92, 0.2, { to: 65, type: 'sawtooth', vol: 0.09, at: 0.24 });
    },
    over() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.32, { vol: 0.14, at: i * 0.17 })); },
    victory() { [262, 330, 392, 523].forEach((f, i) => tone(f, 0.36, { type: 'triangle', vol: 0.14, at: i * 0.15 })); },
    start() { [330, 440, 554].forEach((f, i) => tone(f, 0.16, { type: 'triangle', vol: 0.1, at: i * 0.08 })); }
  };

  PN.Audio = {
    get muted() { return muted; },

    /* 浏览器要求先有一次用户操作才能出声：在点击或按键回调里调用。 */
    unlock() {
      if (muted) return;
      try {
        if (!ctx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return;
          ctx = new AC();
          master = ctx.createGain();
          master.gain.value = 1;
          master.connect(ctx.destination);
        }
        if (ctx.state === 'suspended') ctx.resume();
        applyMute();
      } catch (e) {}
    },

    play(name, detail) {
      detail = detail || {};
      if (muted || !ctx || ctx.state !== 'running') return;
      const key = name + ':' + (detail.weapon || detail.source || '');
      const interval = THROTTLE[name] || 0;
      if (interval && lastPlayed[key] != null && ctx.currentTime - lastPlayed[key] < interval) return;
      lastPlayed[key] = ctx.currentTime;
      const fn = SOUNDS[name];
      if (fn) fn(detail);
    },

    toggle() {
      muted = !muted;
      try { localStorage.setItem('pn_mute', muted ? '1' : '0'); } catch (e) {}
      if (muted) applyMute();
      else {
        this.unlock();
        setTimeout(() => this.play('start'), 60);
      }
      return muted;
    }
  };
})(globalThis.PN = globalThis.PN || {});
