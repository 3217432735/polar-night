/* fire.js — 篝火、寒冷、木柴与偷火结算。不碰 DOM。 */
(function (PN) {
  'use strict';

  function sync(world) {
    const f = world.fire, D = PN.DATA.fire;
    f.fuel = PN.clamp(f.fuel, 0, D.fuelMax);
    f.lit = f.fuel > 0;
    f.radius = D.radiusMin + (D.radiusMax - D.radiusMin) * f.fuel / D.fuelMax;
    return f;
  }

  function inLight(world, x, y) {
    const f = world.fire;
    if (!f.lit || f.fuel <= 0) return false;
    const dx = x - f.x, dy = y - f.y;
    return dx * dx + dy * dy <= f.radius * f.radius;
  }

  function dropWood(world, x, y) {
    world.woodDrops.push({ x, y, r: PN.DATA.wood.radius, magnet: false });
  }

  function rollWoodDrop(world, enemy) {
    const def = PN.DATA.enemies[enemy.type];
    if (def.guaranteedWood || world.rand() < PN.DATA.wood.dropChance) {
      dropWood(world, enemy.x, enemy.y);
    }
  }

  function stepWoodDrops(world, dt) {
    const drops = world.woodDrops, p = world.player, speed = PN.DATA.wood.pickupSpeed;
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i];
      let dx = p.x - d.x, dy = p.y - d.y, dist = Math.hypot(dx, dy);
      if (!d.magnet && dist <= p.pickup) d.magnet = true;
      if (d.magnet && dist > p.r + d.r) {
        const move = Math.min(dist - p.r - d.r, speed * dt);
        d.x += dx / dist * move; d.y += dy / dist * move;
        dx = p.x - d.x; dy = p.y - d.y; dist = Math.hypot(dx, dy);
      }
      if (dist <= p.r + d.r) {
        drops.splice(i, 1);
        world.wood++;
        world.emit({ type: 'wood', x: d.x, y: d.y });
      }
    }
  }

  function useWood(world) {
    const f = world.fire, D = PN.DATA.fire, p = world.player;
    if (world.wood <= 0 || f.fuel >= D.fuelMax) return;
    if (Math.hypot(p.x - f.x, p.y - f.y) > D.woodUseRadius) return;
    world.wood--;
    f.fuel += D.woodFuel;
    sync(world);
    world.emit({ type: 'fuel', x: f.x, y: f.y, fuel: f.fuel });
  }

  function hurtPlayer(world, damage, info) {
    const p = world.player, meta = info || {}, feedback = PN.DATA.feedback;
    p.hp = Math.max(0, p.hp - damage);
    if (!meta.cold || p.hurtFxT <= 0) {
      world.emit({
        type: 'hurt', dmg: damage, x: meta.x == null ? p.x : meta.x,
        y: meta.y == null ? p.y : meta.y, source: meta.source || 'hit',
        heavy: !!meta.heavy, cold: !!meta.cold
      });
      if (meta.cold) p.hurtFxT = feedback.coldHurtEvery;
    }
    if (p.hp <= 0 && !world.over) {
      if (world.finish) world.finish('death');
      else {
        world.over = true; world.outcome = world.outcome || 'death';
        if (world.emit) world.emit({ type: 'over', outcome: 'death' });
      }
    }
  }

  function updateCold(world, dt) {
    const D = PN.DATA.cold, p = world.player;
    p.inLight = inLight(world, p.x, p.y);
    if (p.inLight) {
      p.cold = Math.max(0, p.cold - D.recoveryPerSec * dt);
      p.frozen = false;
      return;
    }
    p.cold = Math.min(D.max, p.cold + D.gainPerSec * (1 - (p.coldResist || 0)) * dt);
    if (p.cold < D.max) {
      p.frozen = false;
      return;
    }
    if (!p.frozen) {
      p.frozen = true;
      world.emit({ type: 'frozen' });
    }
    hurtPlayer(world, D.damagePerSec * dt, { cold: true, x: p.x, y: p.y });
  }

  function update(world, dt) {
    const f = world.fire, D = PN.DATA.fire;
    stepWoodDrops(world, dt);
    useWood(world);
    f.fuel -= D.drainPerSec * dt;
    sync(world);
    updateCold(world, dt);
  }

  function stealFuel(world, enemy) {
    const f = world.fire, D = PN.DATA.fire;
    f.fuel = Math.max(0, f.fuel - D.thiefSteal);
    sync(world);
    enemy.stolen = true;
    world.emit({ type: 'steal', x: f.x, y: f.y, dmg: D.thiefSteal });
  }

  PN.Fire = { sync, inLight, dropWood, rollWoodDrop, update, stealFuel, hurtPlayer };
})(globalThis.PN = globalThis.PN || {});
