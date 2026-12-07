/* ui.js — HUD 和开始/结算页。只读 World。 */
(function (PN) {
  'use strict';
  const $ = id => document.getElementById(id);
  const shown = {
    hp: -1, maxHp: -1, xp: -1, next: -1, level: -1, t: -1, k: -1,
    fuel: -1, cold: -1, wood: -1, frozen: false, loadout: '', upgrade: '', boss: ''
  };
  let handlers = null;
  const ICON_ON = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg>';
  const ICON_OFF = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="m16 9.5 5 5m0-5-5 5"/></svg>';

  function fmt(sec) { sec = Math.floor(sec); return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); }
  function gameplayChrome(show) {
    $('hud').hidden = !show;
    $('loadout').hidden = !show;
    if (!show) $('bossHud').hidden = true;
  }

  function paintRoleArt() {
    const nodes = document.querySelectorAll('[data-role-art]');
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i], rec = PN.Sprites && PN.Sprites.get(node.getAttribute('data-role-art'));
      if (rec && rec.image) node.style.backgroundImage = 'url("' + rec.image.src + '")';
    }
  }

  PN.UI = {
    fmt,

    init(h) {
      handlers = h;
      $('btnStart').onclick = h.start;
      $('btnAgain').onclick = h.start;
      $('btnCamp').onclick = h.camp;
      $('btnRestart').onclick = h.restart;
      $('btnSound').onclick = h.sound;
      $('btnPauseSound').onclick = h.sound;
      $('btnPause').onclick = h.pause;
      $('btnResume').onclick = h.resume;
      if (PN.Sprites) PN.Sprites.onChange(paintRoleArt);
    },

    hud(world) {
      if (!world) return;
      const p = world.player, hp = Math.ceil(p.hp), next = world.xpForLevel();
      const t = Math.floor(world.time), k = world.kills;
      if (hp !== shown.hp || p.maxHp !== shown.maxHp) {
        shown.hp = hp; shown.maxHp = p.maxHp;
        $('hpFill').style.width = Math.max(0, hp / p.maxHp * 100) + '%';
        $('hpText').textContent = '生命 ' + hp + ' / ' + p.maxHp;
      }
      if (world.xp !== shown.xp || next !== shown.next || world.level !== shown.level) {
        shown.xp = world.xp; shown.next = next; shown.level = world.level;
        $('xpFill').style.width = Math.max(0, Math.min(100, world.xp / next * 100)) + '%';
        $('level').textContent = 'Lv.' + world.level;
        $('xpText').textContent = world.xp + ' / ' + next;
      }
      if (t !== shown.t) { shown.t = t; $('timer').textContent = fmt(t); }
      if (k !== shown.k) { shown.k = k; $('kills').textContent = k; }
      const fuel = Math.ceil(world.fire.fuel), cold = Math.ceil(p.cold), wood = world.wood;
      if (fuel !== shown.fuel) {
        shown.fuel = fuel;
        $('fireFill').style.width = Math.max(0, Math.min(100, world.fire.fuel)) + '%';
        $('fireText').textContent = world.fire.lit ? '燃料 ' + fuel : '篝火熄灭';
      }
      if (wood !== shown.wood) {
        shown.wood = wood;
        $('woodText').textContent = '木柴 ×' + wood;
      }
      if (cold !== shown.cold || p.frozen !== shown.frozen) {
        shown.cold = cold; shown.frozen = p.frozen;
        $('coldFill').style.width = Math.max(0, Math.min(100, p.cold)) + '%';
        $('coldText').textContent = p.frozen ? '寒冷 100 · 正在掉血' : '寒冷 ' + cold;
      }
      const loadout = world.weapons.map(w => w.id + w.level).join(',') + '|' +
        world.passives.map(v => v.id + v.level).join(',');
      if (loadout !== shown.loadout) {
        shown.loadout = loadout;
        $('loadout').innerHTML = world.weapons.map(w => {
          const d = PN.DATA.weapons[w.id];
          return '<span class="tag weapon">' + d.name + ' Lv.' + w.level + '</span>';
        }).join('') + world.passives.map(v => {
          const d = PN.DATA.passives[v.id];
          return '<span class="tag passive">' + d.short + ' Lv.' + v.level + '</span>';
        }).join('');
      }
      const boss = world.over ? null : world.enemies.find(e => e.isBoss && !e.dead);
      const bossKey = boss ? boss.id + ':' + Math.ceil(boss.hp) : '';
      if (bossKey !== shown.boss) {
        shown.boss = bossKey;
        $('bossHud').hidden = !boss;
        if (boss) {
          $('bossName').textContent = PN.DATA.enemies[boss.type].name;
          $('bossFill').style.width = Math.max(0, boss.hp / boss.maxHp * 100) + '%';
        }
      }
      this.upgrades(world);
    },

    upgrades(world) {
      const open = world.upgrading && world.upgradeOptions.length > 0;
      const key = open ? world.level + ':' + world.upgradeOptions.map(o => o.key + o.level).join('|') : '';
      $('ovUpgrade').hidden = !open;
      if (!open || key === shown.upgrade) return;
      shown.upgrade = key;
      const cards = $('upgradeCards');
      cards.replaceChildren();
      for (const opt of world.upgradeOptions) {
        const b = document.createElement('button'), def = opt.kind === 'weapon' ? PN.DATA.weapons[opt.id] : PN.DATA.passives[opt.id];
        b.type = 'button'; b.className = 'upgrade-card';
        b.setAttribute('aria-label', def.name + ' ' + (opt.isNew ? '新获得' : '升至 ' + opt.level + ' 级'));
        b.innerHTML = '<small>' + (opt.kind === 'weapon' ? '武器' : '被动') + '</small><strong>' +
          def.name + '</strong><em>' + (opt.isNew ? '新获得 · Lv.1' : '升级至 Lv.' + opt.level) + '</em>';
        b.onclick = () => { if (handlers && handlers.choose) handlers.choose(opt.key); };
        cards.appendChild(b);
      }
    },

    showStart(save) {
      const M = PN.DATA.meta, best = save.best;
      $('startCoins').textContent = '金币 ' + save.coins;
      $('startBest').innerHTML =
        '<div><span>最长存活</span><b>' + fmt(best.time) + '</b></div>' +
        '<div><span>最高击杀</span><b>' + best.kills + '</b></div>' +
        '<div><span>通关次数</span><b>' + best.victories + '</b></div>' +
        '<div><span>总击杀</span><b>' + best.totalKills + '</b></div>';

      const roles = $('characterCards');
      roles.replaceChildren();
      for (const id in M.characters) {
        const def = M.characters[id], unlocked = !!save.unlocked[id], selected = save.selectedCharacter === id;
        const price = def.price || 0, missing = Math.max(0, price - save.coins);
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'choice' + (selected ? ' selected' : '');
        b.disabled = !unlocked && missing > 0;
        b.innerHTML = '<span class="role-head"><span class="role-art" data-role-art="' + id +
          '"></span><span class="role-copy"><strong>' + def.name + '</strong><small>生命 ' + def.hp + ' · 移速 ' +
          def.speed + ' · 拾取 ' + def.pickup + '</small><small>' + def.description + '</small></span></span><em>' +
          (selected ? '当前角色' : unlocked ? '选择此角色' : missing > 0 ?
            '解锁需 ' + price + ' 金币 · 还差 ' + missing : '解锁 · ' + price + ' 金币') + '</em>';
        b.onclick = () => {
          if (!handlers) return;
          if (unlocked && handlers.selectCharacter) handlers.selectCharacter(id);
          else if (handlers.unlockCharacter) handlers.unlockCharacter(id);
        };
        roles.appendChild(b);
      }

      const shop = $('shopList');
      shop.replaceChildren();
      for (const id in M.upgrades) {
        const def = M.upgrades[id], level = save.upgrades[id] || 0;
        const price = PN.Progress.upgradePrice(id, level), missing = price == null ? 0 : Math.max(0, price - save.coins);
        const row = document.createElement('div'), info = document.createElement('div');
        row.className = 'shop-item'; info.className = 'shop-info';
        info.innerHTML = '<strong>' + def.name + ' · Lv.' + level + '/' + M.upgradeMaxLevel +
          '</strong><small>' + def.description + '</small>';
        const buy = document.createElement('button');
        buy.type = 'button'; buy.className = 'shop-buy';
        buy.disabled = price == null || missing > 0;
        buy.innerHTML = price == null ? '已满级' : '升级 ' + price + ' 金币' +
          (missing > 0 ? '<small>还差 ' + missing + ' 金币</small>' : '<small>购买后生效</small>');
        buy.onclick = () => { if (handlers && handlers.buyUpgrade) handlers.buyUpgrade(id); };
        row.appendChild(info); row.appendChild(buy); shop.appendChild(row);
      }
      const selected = M.characters[save.selectedCharacter];
      $('startHint').textContent = '当前角色：' + selected.name + ' · 金币会在死亡或通关时结算';
      paintRoleArt();
      gameplayChrome(false);
      $('ovOver').hidden = true; $('ovPause').hidden = true; $('ovStart').hidden = false;
    },

    showOver(s) {
      $('overTag').textContent = s.outcome === 'victory' ? '极夜破晓 · 守火成功' :
        (s.newBestTime ? '新纪录' : '篝火旁倒下了');
      $('overTime').textContent = fmt(s.time);
      $('overInfo').textContent = '击杀 ' + s.kills + ' · 存活 ' + fmt(s.time) +
        ' · 最长存活 ' + fmt(s.best.time) + ' · 最高击杀 ' + s.best.kills;
      $('overReward').textContent = '本局金币 +' + s.earned + ' · 当前金币 ' + s.coins;
      gameplayChrome(false);
      $('ovStart').hidden = true; $('ovPause').hidden = true; $('ovOver').hidden = false;
    },

    hide() {
      gameplayChrome(true);
      $('ovStart').hidden = true; $('ovOver').hidden = true;
      $('ovUpgrade').hidden = true; $('ovPause').hidden = true;
      shown.upgrade = '';
    },

    showPause() { gameplayChrome(true); $('ovPause').hidden = false; },
    hidePause() { $('ovPause').hidden = true; },

    sound(muted) {
      $('btnSound').innerHTML = muted ? ICON_OFF : ICON_ON;
      $('btnSound').setAttribute('aria-pressed', String(!muted));
      $('btnPauseSound').textContent = muted ? '音效：关闭' : '音效：开启';
      $('btnPauseSound').setAttribute('aria-pressed', String(!muted));
    }
  };
})(globalThis.PN = globalThis.PN || {});
