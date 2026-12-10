/* world.js — 一局游戏的全部状态和规则。不碰 DOM，可在 Node 里跑。
   表现层通过 world.events 得知发生了什么，读完后负责清空。 */
(function (PN) {
  'use strict';
  const C = PN.C;

  class World {
    constructor(opts) {
      opts = opts || {};
      const D = PN.DATA, P = D.player;
      const start = PN.Progress.startStats(opts.save);
      this.rand = PN.rng(opts.seed == null ? 'polar-night' : opts.seed);
      this.viewW = opts.viewW || 1138; this.viewH = opts.viewH || C.VIEW_H;
      this.time = 0; this.kills = 0; this.over = false; this.outcome = null;
      this.paused = false;
      this.uid = 0; this.spawnT = 1; this.dirty = false;
      this.eliteSpawned = false; this.bossSpawned = false;
      this.character = start.character;
      this.fire = { x: C.WORLD / 2, y: C.WORLD / 2, fuel: start.fuel };
      PN.Fire.sync(this);
      this.player = {
        x: C.WORLD / 2, y: C.WORLD / 2 + 70, r: P.radius,
        hp: start.maxHp, maxHp: start.maxHp, speed: start.speed, pickup: start.pickup,
        inv: 0, fx: 0, fy: 1, moving: false, cold: 0, coldResist: start.coldResist,
        inLight: true, frozen: false, hurtFxT: 0
      };
      this.baseStats = {
        maxHp: start.maxHp, speed: start.speed, pickup: start.pickup, coldResist: start.coldResist
      };
      this.input = { x: 0, y: 0 };
      this.enemies = []; this.shots = []; this.enemyShots = [];
      this.gems = []; this.woodDrops = []; this.chestDrops = []; this.events = [];
      this.wood = 0;
      this.weapons = []; this.passives = [];
      this.level = 1; this.xp = 0; this.pendingLevels = 0; this.upgrading = false;
      this.upgradeOptions = []; this.cooldownScale = 1;
      this.baseDamageScale = start.damageScale; this.damageScale = start.damageScale;
      this.grid = new PN.Grid();
      this.maxR = 0;
      for (const k in D.enemies) this.maxR = Math.max(this.maxR, D.enemies[k].radius);
      const charDef = D.meta.characters[this.character] || D.meta.characters.keeper;
      this.excludeWeapons = charDef.excludeWeapons || [];
      this.addWeapon(charDef.startWeapon || 'snowball');
    }

    setView(w, h) { this.viewW = w; this.viewH = h; }

    /* 逻辑层只维护暂停状态，按键、切后台与暂停面板由表现层驱动。 */
    pause() {
      if (this.over || this.upgrading || this.paused) return false;
      this.paused = true;
      return true;
    }

    resume() {
      if (!this.paused) return false;
      this.paused = false;
      return true;
    }

    /* 高频事件落后时丢弃普通反馈，但保留结算、升级等关键事件。 */
    emit(event) {
      const limit = PN.DATA.feedback.eventLimit;
      if (this.events.length < limit) {
        this.events.push(event);
        return;
      }
      if (event.type !== 'hit' && event.type !== 'shoot' && event.type !== 'swing') {
        this.events.shift();
        this.events.push(event);
      }
    }

    /* 移动输入，向量长度会被限制在 1 以内 */
    setInput(x, y) {
      const m = Math.hypot(x, y);
      if (m > 1) { x /= m; y /= m; }
      this.input.x = x; this.input.y = y;
    }

    addWeapon(id) {
      const old = this.weapons.find(w => w.id === id);
      if (old) return old;
      if (!PN.DATA.weapons[id] || this.weapons.length >= PN.DATA.progression.maxWeapons) return null;
      const w = { id, level: 1, timer: 0.4 }; this.weapons.push(w); return w;
    }

    addPassive(id) {
      const old = this.passives.find(v => v.id === id);
      if (old) return old;
      if (!PN.DATA.passives[id] || this.passives.length >= PN.DATA.progression.maxPassives) return null;
      const v = { id, level: 1 }; this.passives.push(v); return v;
    }

    xpForLevel(level) {
      const D = PN.DATA.progression;
      return D.xpBase + (level == null ? this.level : level) * D.xpPerLevel;
    }

    gainXp(amount) {
      this.xp += amount;
      while (this.xp >= this.xpForLevel()) {
        this.xp -= this.xpForLevel();
        this.level++;
        this.pendingLevels++;
      }
      if (!this.upgrading && this.pendingLevels > 0) this.openUpgrade();
    }

    dropGem(x, y, value) {
      if (value <= 0) return;
      this.gems.push({ x, y, value, r: PN.DATA.experienceGem.radius, magnet: false });
    }

    dropWood(x, y) { PN.Fire.dropWood(this, x, y); }
    dropChest(x, y) {
      this.chestDrops.push({ x, y, r: PN.DATA.chest.radius, magnet: false });
    }

    stepGems(dt) { PN.Pickups.gems(this, dt); }
    stepChests(dt) { PN.Pickups.chests(this, dt); }

    rollUpgradeOptions() {
      const D = PN.DATA, G = D.progression, pool = [];
      const ownedWeapons = new Map(this.weapons.map(w => [w.id, w]));
      const ownedPassives = new Map(this.passives.map(v => [v.id, v]));
      for (const id in D.weapons) {
        if (this.excludeWeapons && this.excludeWeapons.indexOf(id) >= 0) continue;   // 角色专属排除（猎手拿不到雪球）
        const def = D.weapons[id], old = ownedWeapons.get(id);
        if (old && old.level < G.maxLevel) {
          pool.push({ key: 'weapon:' + id, kind: 'weapon', id, level: old.level + 1, isNew: false, name: def.name });
        } else if (!old && this.weapons.length < G.maxWeapons) {
          pool.push({ key: 'weapon:' + id, kind: 'weapon', id, level: 1, isNew: true, name: def.name });
        }
      }
      for (const id in D.passives) {
        const def = D.passives[id], old = ownedPassives.get(id);
        if (old && old.level < G.maxLevel) {
          pool.push({ key: 'passive:' + id, kind: 'passive', id, level: old.level + 1, isNew: false, name: def.name });
        } else if (!old && this.passives.length < G.maxPassives) {
          pool.push({ key: 'passive:' + id, kind: 'passive', id, level: 1, isNew: true, name: def.name });
        }
      }
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(this.rand() * (i + 1)), t = pool[i]; pool[i] = pool[j]; pool[j] = t;
      }
      return pool.slice(0, G.choices);
    }

    openUpgrade() {
      while (this.pendingLevels > 0) {
        this.pendingLevels--;
        const options = this.rollUpgradeOptions();
        if (options.length) {
          this.upgradeOptions = options; this.upgrading = true;
          this.emit({ type: 'levelup', level: this.level });
          return;
        }
      }
      this.upgradeOptions = []; this.upgrading = false;
    }

    applyPassive(id) {
      const D = PN.DATA, p = this.player, base = this.baseStats, def = D.passives[id];
      const owned = this.passives.find(v => v.id === id);
      if (!owned || !def) return;
      if (id === 'speed') p.speed = base.speed * (1 + def.per * owned.level);
      if (id === 'maxHp') {
        const next = base.maxHp + def.per * owned.level;
        p.hp += next - p.maxHp; p.maxHp = next;
      }
      if (id === 'cooldown') this.cooldownScale = 1 - def.per * owned.level;
      if (id === 'pickup') p.pickup = base.pickup * (1 + def.per * owned.level);
      if (id === 'damage') this.damageScale = this.baseDamageScale * (1 + def.per * owned.level);
      if (id === 'coldResist') p.coldResist = Math.min(0.75, base.coldResist + def.per * owned.level);
    }

    chooseUpgrade(key) {
      if (!this.upgrading) return false;
      const opt = this.upgradeOptions.find(o => o.key === key);
      if (!opt) return false;
      if (opt.kind === 'weapon') {
        const w = this.addWeapon(opt.id);
        if (!w) return false;
        w.level = opt.level;
      } else {
        const v = this.addPassive(opt.id);
        if (!v) return false;
        v.level = opt.level; this.applyPassive(opt.id);
      }
      this.upgrading = false; this.upgradeOptions = [];
      this.emit({ type: 'upgrade', kind: opt.kind, id: opt.id, level: opt.level });
      if (this.pendingLevels > 0) this.openUpgrade();
      return true;
    }

    addShot(s) { s.hit = []; this.shots.push(s); return s; }
    addEnemyShot(s) { this.enemyShots.push(s); return s; }

    wave() { return PN.Waves.current(this); }

    spawnEnemy(type, x, y, opts) {
      const d = PN.DATA.enemies[type], extra = opts || {};
      const scale = d.isBoss ? 1 : 1 + Math.floor(this.time / 60) * PN.DATA.hpScalePerMin;
      const hpMul = extra.hpMul == null ? (d.hpMul || 1) : extra.hpMul;
      const hp = d.hp * scale * hpMul;
      const e = {
        id: ++this.uid, type, x, y, r: d.radius, hp, maxHp: hp, speed: d.speed, dmg: d.dmg,
        ai: d.ai, flash: 0, dead: false, elite: !!d.elite, shootT: d.projectile ? d.projectile.cd : 0
      };
      if (PN.Boss) PN.Boss.init(this, e, d);
      this.enemies.push(e);
      return e;
    }

    /* 波次生成拆在 waves.js：屏幕外生成、狼群和 5:00/10:00 时间点。 */
    spawnTick(dt) { PN.Waves.tick(this, dt); }

    nearestEnemy(x, y, range) {
      let best = null, bd = range * range;
      const es = this.enemies;
      for (let i = 0; i < es.length; i++) {
        const e = es[i]; if (e.dead) continue;
        const dx = e.x - x, dy = e.y - y, d = dx * dx + dy * dy;
        if (d < bd) { bd = d; best = e; }
      }
      return best;
    }

    /* (kx, ky) 是击退方向 */
    damageEnemy(e, dmg, kx, ky, source) {
      if (e.dead) return;
      const D = PN.DATA.feedback, dealt = dmg * this.damageScale;
      e.hp -= dealt;
      e.flash = D.enemyFlash;
      const m = Math.hypot(kx, ky);
      if (m > 0) {
        const scale = e.isBoss ? D.bossKnockbackScale : (e.elite ? D.eliteKnockbackScale : 1);
        e.x += kx / m * D.enemyKnockback * scale;
        e.y += ky / m * D.enemyKnockback * scale;
      }
      this.emit({
        type: 'hit', x: e.x, y: e.y, enemy: e.type, damage: dealt,
        elite: !!e.elite, boss: !!e.isBoss, source: source || 'hit'
      });
      if (e.hp <= 0) {
        e.dead = true; this.dirty = true; this.kills++;
        const def = PN.DATA.enemies[e.type];
        this.dropGem(e.x, e.y, def.xp);
        PN.Fire.rollWoodDrop(this, e);
        if (def.dropsChest) this.dropChest(e.x, e.y);
        this.emit({ type: 'kill', x: e.x, y: e.y, enemy: e.type, elite: !!e.elite, boss: !!e.isBoss });
        if (def.isBoss) this.finish('victory');
      }
    }

    finish(outcome) {
      if (this.over) return false;
      this.over = true; this.outcome = outcome;
      this.emit({ type: 'over', outcome });
      return true;
    }

    stepShots(dt) {
      const shots = this.shots, reach = this.maxR;
      for (let i = shots.length - 1; i >= 0; i--) {
        const s = shots[i];
        s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt;
        let gone = s.life <= 0;
        if (!gone) this.grid.query(s.x, s.y, s.r + reach, e => {
          if (e.dead || s.hit.indexOf(e.id) >= 0) return;
          const dx = e.x - s.x, dy = e.y - s.y, rr = e.r + s.r;
          if (dx * dx + dy * dy > rr * rr) return;
          s.hit.push(e.id);
          this.damageEnemy(e, s.dmg, s.vx, s.vy, s.weapon || s.kind || 'snowball');
          if (--s.pierce <= 0) { gone = true; return true; }
        });
        if (gone) shots.splice(i, 1);
      }
    }

    stepEnemyShots(dt) {
      const shots = this.enemyShots, p = this.player;
      for (let i = shots.length - 1; i >= 0; i--) {
        const s = shots[i];
        s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt;
        const dx = p.x - s.x, dy = p.y - s.y, rr = p.r + s.r;
        const hit = dx * dx + dy * dy <= rr * rr;
        if (hit && p.inv <= 0) {
          p.inv = PN.DATA.player.iframe;
          PN.Fire.hurtPlayer(this, s.dmg, { x: s.x, y: s.y, source: 'ice' });
        }
        if (hit || s.life <= 0) shots.splice(i, 1);
      }
    }

    step(dt) {
      if (this.over || this.upgrading || this.paused) return;
      const D = PN.DATA, p = this.player, grid = this.grid;
      this.time += dt;

      // 玩家移动
      const ix = this.input.x, iy = this.input.y, im = Math.hypot(ix, iy);
      p.moving = im > 0.01;
      if (p.moving) {
        p.x = PN.clamp(p.x + ix * p.speed * dt, p.r, C.WORLD - p.r);
        p.y = PN.clamp(p.y + iy * p.speed * dt, p.r, C.WORLD - p.r);
        p.fx = ix / im; p.fy = iy / im;
      }
      if (p.inv > 0) p.inv -= dt;
      if (p.hurtFxT > 0) p.hurtFxT -= dt;

      PN.Fire.update(this, dt);
      if (this.over) return;
      this.stepGems(dt);
      this.stepChests(dt);
      if (this.upgrading) return;
      this.spawnTick(dt);

      // 敌人移动 + 互相挤开（用的是上一步的网格，够用）
      const es = this.enemies, reach = this.maxR * 2;
      for (let i = 0; i < es.length; i++) {
        const e = es[i];
        if (e.flash > 0) e.flash -= dt;
        PN.AI[e.ai](this, e, dt);
        grid.query(e.x, e.y, reach, o => {
          if (o === e || o.dead) return;
          const dx = e.x - o.x, dy = e.y - o.y, rr = e.r + o.r, d2 = dx * dx + dy * dy;
          if (d2 >= rr * rr || d2 < 1e-6) return;
          const d = Math.sqrt(d2), push = (rr - d) * 0.25;
          e.x += dx / d * push; e.y += dy / d * push;
        });
      }
      grid.clear();
      for (let i = 0; i < es.length; i++) grid.insert(es[i]);

      // 武器
      for (let i = 0; i < this.weapons.length; i++) {
        const w = this.weapons[i], def = D.weapons[w.id];
        PN.WEAPONS[def.behavior](this, w, def.levels[w.level - 1], dt);
      }
      this.stepShots(dt);
      this.stepEnemyShots(dt);
      if (this.over) return;

      // 接触伤害
      if (p.inv <= 0) grid.query(p.x, p.y, p.r + this.maxR, e => {
        if (e.dead || e.dmg <= 0) return;
        const dx = e.x - p.x, dy = e.y - p.y, rr = e.r + p.r;
        if (dx * dx + dy * dy > rr * rr) return;
        p.inv = D.player.iframe;
        PN.Fire.hurtPlayer(this, e.dmg, {
          x: p.x, y: p.y, source: e.type, heavy: !!e.isBoss && e.chargeState === 'charging'
        });
        return true;
      });

      if (this.dirty) { this.enemies = es.filter(e => !e.dead); this.dirty = false; }
    }
  }

  PN.World = World;
})(globalThis.PN = globalThis.PN || {});
