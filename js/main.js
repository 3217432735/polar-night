/* main.js — 主循环、状态机、暂停与各表现模块接线。 */
(function (PN) {
  'use strict';
  const STEP = PN.C.STEP, MAX_STEPS = 5;
  let world = null, state = 'ready', last = 0, acc = 0, save = PN.Progress.defaultSave();
  let view = { w: 1138, h: PN.C.VIEW_H };

  function persist() { PN.Storage.write('save', save); }
  function refreshCamp() { PN.UI.showStart(save); }

  function start() {
    PN.Audio.unlock(); PN.Audio.play('start');
    PN.RenderFX.reset();
    world = new PN.World({ seed: Date.now(), viewW: view.w, viewH: view.h, save });
    state = 'playing'; acc = 0; last = 0;
    PN.Input.reset(); PN.UI.hide();
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  }

  function camp() {
    if (state !== 'over') return false;
    state = 'ready'; acc = 0; last = 0;
    world = new PN.World({ seed: 'title', viewW: view.w, viewH: view.h, save });
    refreshCamp();
    return true;
  }

  function selectCharacter(id) {
    if (state !== 'ready' || !PN.Progress.selectCharacter(save, id)) return false;
    persist(); refreshCamp(); return true;
  }

  function unlockCharacter(id) {
    if (state !== 'ready') return false;
    const result = PN.Progress.unlockCharacter(save, id);
    if (result.ok) { persist(); refreshCamp(); }
    return result;
  }

  function buyUpgrade(id) {
    if (state !== 'ready') return false;
    const result = PN.Progress.buyUpgrade(save, id);
    if (result.ok) { persist(); refreshCamp(); }
    return result;
  }

  function choose(key) {
    if (world && world.upgrading) world.chooseUpgrade(key);
  }

  function pause() {
    if (state !== 'playing' || !world || world.upgrading || world.over || !world.pause()) return false;
    last = 0; acc = 0;
    PN.Input.reset();
    PN.UI.showPause();
    return true;
  }

  function resume() {
    if (state !== 'playing' || !world || !world.resume()) return false;
    last = 0; acc = 0;
    PN.UI.hidePause();
    return true;
  }

  function togglePause() {
    if (state !== 'playing' || !world) return false;
    return world.paused ? resume() : pause();
  }

  function toggleSound() {
    PN.UI.sound(PN.Audio.toggle());
  }

  function onOver(outcome) {
    if (state === 'over') return;
    state = 'over';
    PN.UI.hidePause();
    PN.Audio.play(outcome === 'victory' ? 'victory' : 'over');
    const time = world.time, kills = world.kills;
    const reward = PN.Progress.recordRun(save, time, kills, outcome);
    persist();
    const stats = { time, kills, outcome, best: save.best, coins: save.coins, ...reward };
    setTimeout(() => { if (state === 'over') PN.UI.showOver(stats); }, 700);
  }

  /* 把逻辑层产生的事件交给表现层，然后清空。 */
  function consume() {
    const events = world.events;
    for (let i = 0; i < events.length; i++) {
      const e = events[i];
      PN.Render.onEvent(e);
      if (e.type === 'shoot') PN.Audio.play('shoot', e);
      else if (e.type === 'swing') PN.Audio.play('torch', e);
      else if (e.type === 'hit') PN.Audio.play('hit', e);
      else if (e.type === 'kill') PN.Audio.play('kill', e);
      else if (e.type === 'xp') PN.Audio.play('xp', e);
      else if (e.type === 'wood') PN.Audio.play('wood', e);
      else if (e.type === 'levelup') PN.Audio.play('levelup', e);
      else if (e.type === 'bossWarn') PN.Audio.play('bossWarn', e);
      else if (e.type === 'hurt') PN.Audio.play('hurt', e);
      else if (e.type === 'over') onOver(e.outcome || 'death');
    }
    events.length = 0;
  }

  function frame(t) {
    const dt = last ? Math.min(0.1, (t - last) / 1000) : 0;
    last = t;
    if (state === 'playing' && !world.paused) {
      const inp = PN.Input.get();
      world.setInput(inp.x, inp.y);
      acc += dt;
      let n = 0;
      while (acc >= STEP && n < MAX_STEPS && state === 'playing' && !world.paused) {
        world.step(STEP); acc -= STEP; n++; consume();
      }
      if (n >= MAX_STEPS) acc = 0;
    }
    const fxDt = state === 'playing' && world.paused ? 0 : dt;
    PN.Render.update(fxDt);
    PN.Render.draw(world);
    PN.UI.hud(world);
    requestAnimationFrame(frame);
  }

  function resize() {
    view = PN.Render.resize();
    if (world) world.setView(view.w, view.h);
  }

  function boot() {
    view = PN.Render.init(document.getElementById('cv'));
    PN.Input.init(document.getElementById('cv'));
    PN.UI.init({
      start, restart: start, camp, choose, pause, resume, sound: toggleSound,
      selectCharacter, unlockCharacter, buyUpgrade
    });
    PN.UI.sound(PN.Audio.muted);
    save = PN.Progress.normalize(PN.Storage.read('save', null));
    const legacyBest = Number(PN.Storage.read('best', 0)) || 0;
    if (legacyBest > save.best.time) save.best.time = legacyBest;
    persist();
    world = new PN.World({ seed: 'title', viewW: view.w, viewH: view.h, save });
    refreshCamp();

    addEventListener('resize', resize);
    addEventListener('orientationchange', () => setTimeout(resize, 200));
    document.addEventListener('visibilitychange', () => {
      last = 0; PN.Input.reset();
      if (document.hidden) pause();
    });
    addEventListener('keydown', e => {
      const isPause = e.key === 'Escape' || e.key === 'p' || e.key === 'P';
      if (!e.repeat && isPause && state === 'playing') {
        e.preventDefault();
        togglePause();
        return;
      }
      if (e.repeat || (e.key !== 'Enter' && e.key !== ' ')) return;
      const ae = document.activeElement;
      if (ae && ae.tagName === 'BUTTON') return;
      if (state === 'ready' || (state === 'over' && !document.getElementById('ovOver').hidden)) {
        e.preventDefault(); start();
      }
    });
    requestAnimationFrame(frame);
  }

  /* 调试和自动化测试用的入口 */
  PN.app = {
    start, camp, choose, pause, resume, togglePause, buyUpgrade, unlockCharacter, selectCharacter,
    get world() { return world; },
    get state() { return state; },
    get save() { return save; },
    get paused() { return !!(world && world.paused); }
  };

  boot();
})(globalThis.PN = globalThis.PN || {});
