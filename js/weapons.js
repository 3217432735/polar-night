/* weapons.js — 武器行为。每个函数签名：(world, weapon, levelData, dt)。不碰 DOM。 */
(function (PN) {
  'use strict';

  PN.WEAPONS = {
    /* 朝最近的敌人射直线弹；count > 1 时扇形散开 */
    projectile(world, w, lv, dt) {
      w.timer -= dt;
      if (w.timer > 0) return;
      const p = world.player, t = world.nearestEnemy(p.x, p.y, lv.range);
      if (!t) { w.timer = 0.1; return; }
      const base = Math.atan2(t.y - p.y, t.x - p.x);
      for (let i = 0; i < lv.count; i++) {
        const a = base + (i - (lv.count - 1) / 2) * lv.spread;
        world.addShot({
          x: p.x, y: p.y, vx: Math.cos(a) * lv.speed, vy: Math.sin(a) * lv.speed,
          r: lv.radius, dmg: lv.dmg, pierce: lv.pierce, life: lv.range / lv.speed, kind: lv.kind, weapon: w.id
        });
      }
      w.timer = lv.cd * world.cooldownScale;
      world.emit({ type: 'shoot', weapon: w.id });
    },

    /* 冰锥绕玩家旋转；每枚冰锥对同一敌人有独立接触冷却 */
    iceRing(world, w, lv, dt) {
      const p = world.player, TAU = Math.PI * 2;
      w.angle = (w.angle || 0) + lv.rot * dt;
      w.iceCd = w.iceCd || {};
      for (const id in w.iceCd) {
        w.iceCd[id] -= dt;
        if (w.iceCd[id] <= 0) delete w.iceCd[id];
      }
      for (let i = 0; i < lv.count; i++) {
        const a = w.angle + i * TAU / lv.count;
        const x = p.x + Math.cos(a) * lv.radius, y = p.y + Math.sin(a) * lv.radius;
        world.grid.query(x, y, lv.spike + world.maxR, e => {
          if (e.dead || w.iceCd[e.id] > 0) return;
          const dx = e.x - x, dy = e.y - y, rr = e.r + lv.spike;
          if (dx * dx + dy * dy > rr * rr) return;
          w.iceCd[e.id] = lv.hitCd;
          world.damageEnemy(e, lv.dmg, dx, dy, w.id);
        });
      }
    },

    /* 朝移动方向挥出扇形火焰，扇形内敌人一次结算一次伤害 */
    torch(world, w, lv, dt) {
      if (w.swing > 0) w.swing = Math.max(0, w.swing - dt);
      w.timer -= dt;
      if (w.timer > 0) return;
      const p = world.player, a = Math.atan2(p.fy, p.fx), half = lv.arc / 2;
      w.timer = lv.cd * world.cooldownScale;
      w.swing = lv.swing; w.swingX = p.x; w.swingY = p.y; w.swingAngle = a;
      world.grid.query(p.x, p.y, lv.radius + world.maxR, e => {
        if (e.dead) return;
        const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy);
        if (d > lv.radius + e.r) return;
        const da = Math.atan2(Math.sin(Math.atan2(dy, dx) - a), Math.cos(Math.atan2(dy, dx) - a));
        if (Math.abs(da) > half) return;
        world.damageEnemy(e, lv.dmg, dx, dy, w.id);
      });
      world.emit({ type: 'swing', weapon: w.id, x: p.x, y: p.y, angle: a, arc: lv.arc, radius: lv.radius });
    },

    /* 雪橇犬各自追踪最近目标，贴身咬击；没有目标时按编队回到玩家身边。 */
    sledDog(world, w, lv, dt) {
      const p = world.player;
      w.dogs = w.dogs || [];
      while (w.dogs.length < lv.count) {
        const i = w.dogs.length, a = Math.PI + i * Math.PI;
        w.dogs.push({ x: p.x + Math.cos(a) * lv.follow, y: p.y + Math.sin(a) * lv.follow, timer: i * lv.delay });
      }
      if (w.dogs.length > lv.count) w.dogs.length = lv.count;

      for (let i = 0; i < w.dogs.length; i++) {
        const d = w.dogs[i], target = world.nearestEnemy(d.x, d.y, lv.range);
        d.timer -= dt;
        let tx = p.x + Math.cos(Math.PI + i * Math.PI) * lv.follow;
        let ty = p.y + Math.sin(Math.PI + i * Math.PI) * lv.follow;
        let reach = -1;
        if (target) {
          tx = target.x; ty = target.y;
          reach = target.r + lv.bite;
        }
        const dx = tx - d.x, dy = ty - d.y, dist = Math.hypot(dx, dy);
        const speed = target && dist <= reach ? 0 : lv.speed;
        if (dist > 0.001 && speed > 0) {
          const move = Math.min(dist, speed * dt);
          d.x += dx / dist * move; d.y += dy / dist * move;
        }
        if (target && dist <= reach && d.timer <= 0) {
          world.damageEnemy(target, lv.dmg, dx, dy, w.id);
          d.timer = lv.cd;
          world.emit({ type: 'bite', x: target.x, y: target.y });
        }
      }
    },

    /* 篝火每轮向光圈内最近的目标发射一簇火星；熄灭后连计时也不推进。 */
    ember(world, w, lv, dt) {
      const f = world.fire;
      if (!f.lit || f.fuel <= 0) return;
      w.timer -= dt;
      if (w.timer > 0) return;
      let target = null, best = lv.range * lv.range;
      world.grid.query(f.x, f.y, lv.range + world.maxR, e => {
        if (e.dead || !PN.Fire.inLight(world, e.x, e.y)) return;
        const dx = e.x - f.x, dy = e.y - f.y, d = dx * dx + dy * dy;
        if (d < best) { best = d; target = e; }
      });
      if (!target) { w.timer = lv.retry; return; }
      const base = Math.atan2(target.y - f.y, target.x - f.x);
      for (let i = 0; i < lv.count; i++) {
        const a = base + (i - (lv.count - 1) / 2) * lv.spread;
        world.addShot({
          x: f.x, y: f.y, vx: Math.cos(a) * lv.speed, vy: Math.sin(a) * lv.speed,
          r: lv.radius, dmg: lv.dmg, pierce: lv.pierce, life: lv.range / lv.speed,
          kind: 'ember', weapon: w.id
        });
      }
      w.timer = lv.cd * world.cooldownScale;
      world.emit({ type: 'shoot', weapon: w.id, x: f.x, y: f.y });
    }
  };
})(globalThis.PN = globalThis.PN || {});
