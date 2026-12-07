/* render.js — 画面。只读 World，绝不修改游戏状态。 */
(function (PN) {
  'use strict';
  const C = PN.C, TAU = Math.PI * 2, TILE = 160;
  const reduce = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const SPRITE_SIZES = {
    keeper: [44], hunter: [44], yeti: [48], wolf: [42], thief: [41], beetle: [63],
    elite: [89], thrower: [44], boss: [152], dog: [32], fire_lit: [104], fire_out: [104],
    logs: [25], gem: [20], chest: [41], snowball: [22, 26, 31], iceshard: [34, 38, 42],
    frostring: [129, 142, 155, 172, 194], ember: [18, 22, 26]
  };
  let cv, ctx, K = 1, vw = 1138, vh = C.VIEW_H, clock = 0;

  function drawSprite(name, x, y, side, opts) {
    return !!(PN.Sprites && PN.Sprites.draw(ctx, name, x, y, side, opts));
  }

  function prewarmSprite(name, rec) {
    if (rec && SPRITE_SIZES[name]) PN.Sprites.prewarm(name, SPRITE_SIZES[name]);
  }

  function tileRand(tx, ty) {
    let s = (((tx + 1) * 73856093) ^ ((ty + 1) * 19349663)) >>> 0 || 1;
    return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
  }

  function tree(x, y, k) {
    if (drawSprite('tree', x, y, 96 * k)) return;
    ctx.fillStyle = '#161d2e'; ctx.fillRect(x - 3 * k, y - 4 * k, 6 * k, 12 * k);
    ctx.fillStyle = '#1b2942';
    ctx.beginPath(); ctx.moveTo(x - 20 * k, y); ctx.lineTo(x, y - 34 * k); ctx.lineTo(x + 20 * k, y); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - 15 * k, y - 20 * k); ctx.lineTo(x, y - 50 * k); ctx.lineTo(x + 15 * k, y - 20 * k); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#4c6187';
    ctx.beginPath(); ctx.moveTo(x - 6 * k, y - 38 * k); ctx.lineTo(x, y - 50 * k); ctx.lineTo(x + 6 * k, y - 38 * k); ctx.closePath(); ctx.fill();
  }

  function drawGround(world, cx, cy) {
    ctx.fillStyle = '#0f1625'; ctx.fillRect(cx - 20, cy - 20, vw + 40, vh + 40);
    const x0 = Math.max(0, cx - 20), y0 = Math.max(0, cy - 20), x1 = Math.min(C.WORLD, cx + vw + 20), y1 = Math.min(C.WORLD, cy + vh + 20);
    if (x1 <= x0 || y1 <= y0) return;
    ctx.fillStyle = '#2b3a56'; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    const n = C.WORLD / TILE, f = world.fire;
    const tx0 = Math.max(0, Math.floor((cx - 60) / TILE)), tx1 = Math.min(n - 1, Math.floor((cx + vw + 60) / TILE));
    const ty0 = Math.max(0, Math.floor((cy - 60) / TILE)), ty1 = Math.min(n - 1, Math.floor((cy + vh + 60) / TILE));
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
      const r = tileRand(tx, ty), bx = tx * TILE, by = ty * TILE;
      ctx.fillStyle = '#344665';
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(bx + r() * TILE, by + r() * TILE, 10 + r() * 16, 4 + r() * 5, 0, 0, TAU); ctx.fill(); }
      if (r() < 0.3) {
        const px = bx + 24 + r() * 112, py = by + 56 + r() * 96, k = 0.8 + r() * 0.5;
        if (Math.hypot(px - f.x, py - f.y) > 220) tree(px, py, k);
      }
    }
    ctx.strokeStyle = 'rgba(238,243,250,.35)'; ctx.lineWidth = 3; ctx.setLineDash([14, 12]);
    ctx.strokeRect(0, 0, C.WORLD, C.WORLD); ctx.setLineDash([]);
  }

  function drawFire(f) {
    const ratio = Math.max(0, Math.min(1, f.fuel / PN.DATA.fire.fuelMax));
    if (f.lit) {
      const glow = f.radius * 0.8, alpha = 0.08 + ratio * 0.28;
      const g = ctx.createRadialGradient(f.x, f.y, 8, f.x, f.y, glow);
      g.addColorStop(0, 'rgba(242,166,90,' + alpha.toFixed(3) + ')');
      g.addColorStop(0.45, 'rgba(242,132,64,' + (alpha * 0.45).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(242,132,64,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(f.x, f.y, glow, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(242,166,90,' + (0.05 + ratio * 0.12).toFixed(3) + ')';
      ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(f.x, f.y, f.radius, 0, TAU); ctx.stroke();
    }
    if (drawSprite(f.lit ? 'fire_lit' : 'fire_out', f.x, f.y, 104)) return;
    ctx.strokeStyle = '#5a3a26'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(f.x - 17, f.y + 9); ctx.lineTo(f.x + 17, f.y - 3); ctx.moveTo(f.x - 17, f.y - 3); ctx.lineTo(f.x + 17, f.y + 9); ctx.stroke();
    if (!f.lit) {
      ctx.fillStyle = '#34251e'; ctx.beginPath(); ctx.arc(f.x, f.y + 1, 4, 0, TAU); ctx.fill();
      return;
    }
    const scale = 0.55 + ratio * 0.45;
    const w = reduce ? 0 : Math.sin(clock * 9) * 1.6, h = reduce ? 0 : Math.sin(clock * 13) * 2;
    ctx.fillStyle = '#e8672e'; ctx.beginPath(); ctx.ellipse(f.x + w, f.y - 10 * scale, 11 * scale, 17 * scale + h, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#f7b84a'; ctx.beginPath(); ctx.ellipse(f.x - w * 0.6, f.y - 7 * scale, 7 * scale, 11 * scale + h * 0.6, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff1c2'; ctx.beginPath(); ctx.ellipse(f.x, f.y - 4 * scale, 3.5 * scale, 5.5 * scale, 0, 0, TAU); ctx.fill();
  }

  function drawEnemies(world, cx, cy) {
    const es = world.enemies, p = world.player, defs = PN.DATA.enemies;
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      if (e.dead) continue;
      if (e.x < cx - 40 || e.x > cx + vw + 40 || e.y < cy - 40 || e.y > cy + vh + 40) continue;
      const d = defs[e.type];
      ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(e.x, e.y + e.r * 0.8, e.r * 0.9, e.r * 0.35, 0, 0, TAU); ctx.fill();
      const art = e.type === 'eliteBeetle' ? 'elite' : e.type === 'titan' ? 'boss' : e.type;
      const sizeK = e.type === 'wolf' ? 4.2 : e.type === 'titan' ? 4 : 3.7;
      const flip = (e.isBoss && e.chargeState === 'charging' ? e.chargeX : p.x - e.x) < 0;
      const hasArt = drawSprite(art, e.x, e.y, e.r * sizeK, { flip, flash: e.flash > 0 });
      if (hasArt) {
        /* 素材本身就是完整敌人，几何绘制仅在加载失败/未完成时兜底。 */
      } else if (e.type === 'titan') {
        ctx.fillStyle = e.flash > 0 ? '#ffffff' : d.color;
        ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, TAU); ctx.fill();
        ctx.fillStyle = '#334e72';
        ctx.beginPath(); ctx.moveTo(e.x - e.r, e.y - e.r * .55); ctx.lineTo(e.x - e.r * 1.45, e.y - e.r * 1.35);
        ctx.lineTo(e.x - e.r * .35, e.y - e.r); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(e.x + e.r, e.y - e.r * .55); ctx.lineTo(e.x + e.r * 1.45, e.y - e.r * 1.35);
        ctx.lineTo(e.x + e.r * .35, e.y - e.r); ctx.closePath(); ctx.fill();
      } else if (e.type === 'wolf') {
        ctx.fillStyle = e.flash > 0 ? '#ffffff' : d.color;
        ctx.beginPath(); ctx.ellipse(e.x, e.y, e.r * 1.25, e.r * .82, 0, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.moveTo(e.x - e.r * .65, e.y - e.r * .5); ctx.lineTo(e.x - e.r * .45, e.y - e.r * 1.25);
        ctx.lineTo(e.x - e.r * .1, e.y - e.r * .7); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(e.x + e.r * .65, e.y - e.r * .5); ctx.lineTo(e.x + e.r * .45, e.y - e.r * 1.25);
        ctx.lineTo(e.x + e.r * .1, e.y - e.r * .7); ctx.closePath(); ctx.fill();
      } else if (e.type === 'beetle' || e.type === 'eliteBeetle') {
        ctx.fillStyle = e.flash > 0 ? '#ffffff' : d.color;
        ctx.beginPath(); ctx.ellipse(e.x, e.y, e.r, e.r * .82, 0, 0, TAU); ctx.fill();
        ctx.strokeStyle = e.type === 'eliteBeetle' ? '#ffd37a' : '#a5d9ef';
        ctx.lineWidth = e.type === 'eliteBeetle' ? 3 : 2;
        ctx.beginPath(); ctx.moveTo(e.x, e.y - e.r * .72); ctx.lineTo(e.x, e.y + e.r * .72); ctx.stroke();
      } else if (e.type === 'thrower') {
        ctx.fillStyle = e.flash > 0 ? '#ffffff' : d.color;
        ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, TAU); ctx.fill();
        ctx.fillStyle = '#344961'; ctx.beginPath(); ctx.moveTo(e.x, e.y - e.r * .95);
        ctx.lineTo(e.x + e.r * .9, e.y + e.r * .65); ctx.lineTo(e.x - e.r * .9, e.y + e.r * .65); ctx.closePath(); ctx.fill();
      } else {
        ctx.fillStyle = e.flash > 0 ? '#ffffff' : d.color;
        ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, TAU); ctx.fill();
      }
      if (e.elite) {
        ctx.strokeStyle = '#ffd37a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 4, 0, TAU); ctx.stroke();
      }
    }
  }

  /* 暗幕之后单独补画眼睛，确保光圈外的敌人仍能凭两点亮光辨认。 */
  function drawEnemyEyes(world, cx, cy) {
    const es = world.enemies, p = world.player, defs = PN.DATA.enemies;
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      if (e.dead) continue;
      if (e.x < cx - 40 || e.x > cx + vw + 40 || e.y < cy - 40 || e.y > cy + vh + 40) continue;
      const d = defs[e.type];
      const a = Math.atan2(p.y - e.y, p.x - e.x), er = e.r * 0.5;
      ctx.fillStyle = d.eye; ctx.shadowColor = d.eye; ctx.shadowBlur = 8; ctx.beginPath();
      ctx.arc(e.x + Math.cos(a - 0.55) * er, e.y + Math.sin(a - 0.55) * er, e.r * 0.17, 0, TAU);
      ctx.arc(e.x + Math.cos(a + 0.55) * er, e.y + Math.sin(a + 0.55) * er, e.r * 0.17, 0, TAU);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
  }

  function drawGems(world) {
    const gems = world.gems;
    for (let i = 0; i < gems.length; i++) {
      const g = gems[i], bob = reduce ? 0 : Math.sin(clock * 5 + g.x * 0.03) * 2;
      ctx.fillStyle = 'rgba(78,187,255,.16)'; ctx.beginPath(); ctx.arc(g.x, g.y, g.r * 2.5, 0, TAU); ctx.fill();
      if (drawSprite('gem', g.x, g.y + bob, g.r * 4)) continue;
      ctx.fillStyle = '#79d4ff'; ctx.beginPath();
      ctx.moveTo(g.x, g.y - g.r - bob); ctx.lineTo(g.x + g.r, g.y - bob);
      ctx.lineTo(g.x, g.y + g.r - bob); ctx.lineTo(g.x - g.r, g.y - bob); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#e1f7ff'; ctx.lineWidth = 1; ctx.stroke();
    }
  }

  function drawWoods(world) {
    const drops = world.woodDrops;
    for (let i = 0; i < drops.length; i++) {
      const d = drops[i], bob = reduce ? 0 : Math.sin(clock * 5 + d.y * 0.02) * 1.5;
      if (drawSprite('logs', d.x, d.y + bob, d.r * 3.6)) continue;
      ctx.save(); ctx.translate(d.x, d.y + bob); ctx.rotate(-0.35);
      ctx.strokeStyle = '#8d5a34'; ctx.lineWidth = d.r * 0.7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-d.r, 0); ctx.lineTo(d.r, 0); ctx.stroke();
      ctx.rotate(0.75); ctx.strokeStyle = '#bd7b45';
      ctx.beginPath(); ctx.moveTo(-d.r * 0.8, 0); ctx.lineTo(d.r * 0.8, 0); ctx.stroke();
      ctx.restore();
    }
  }

  function drawChests(world) {
    const chests = world.chestDrops;
    for (let i = 0; i < chests.length; i++) {
      const c = chests[i], bob = reduce ? 0 : Math.sin(clock * 4 + c.y * .02) * 2;
      ctx.fillStyle = 'rgba(255,192,86,.15)'; ctx.beginPath(); ctx.arc(c.x, c.y, c.r * 2.5, 0, TAU); ctx.fill();
      if (drawSprite('chest', c.x, c.y + bob, c.r * 3.7)) continue;
      ctx.fillStyle = '#9b5d2c'; ctx.fillRect(c.x - c.r, c.y - c.r * .65 + bob, c.r * 2, c.r * 1.25);
      ctx.fillStyle = '#ffd37a'; ctx.fillRect(c.x - c.r, c.y - c.r * .15 + bob, c.r * 2, 3);
      ctx.fillStyle = '#ffe7a1'; ctx.fillRect(c.x - 2, c.y - c.r * .35 + bob, 4, 9);
    }
  }

  function drawDogs(world) {
    const weapons = world.weapons;
    for (let i = 0; i < weapons.length; i++) {
      const w = weapons[i], def = PN.DATA.weapons[w.id];
      if (!def || def.behavior !== 'sledDog' || !w.dogs) continue;
      for (let j = 0; j < w.dogs.length; j++) {
        const d = w.dogs[j];
        ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(d.x, d.y + 6, 9, 3, 0, 0, TAU); ctx.fill();
        if (drawSprite('dog', d.x, d.y + 6, 32, { flip: d.x < world.player.x })) continue;
        ctx.fillStyle = '#d7e5f3'; ctx.beginPath(); ctx.ellipse(d.x, d.y, 10, 6.5, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#8fa9c5'; ctx.beginPath(); ctx.arc(d.x + 7, d.y - 3, 5, 0, TAU); ctx.fill();
        ctx.fillStyle = '#e0564a'; ctx.beginPath(); ctx.arc(d.x + 9, d.y - 4, 1.2, 0, TAU); ctx.fill();
      }
    }
  }

  function drawBossWarnings(world) {
    const es = world.enemies, a = PN.DATA.enemies.titan.abilities;
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      if (!e.isBoss || e.chargeState !== 'warning') continue;
      const ratio = Math.max(0, e.chargeDelay / a.chargeWarn);
      ctx.strokeStyle = 'rgba(255,91,78,' + (0.45 + (1 - ratio) * .5).toFixed(3) + ')';
      ctx.lineWidth = 4; ctx.setLineDash([10, 8]);
      ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 18 + ratio * 24, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  function drawDarkness(world, cx, cy) {
    const f = world.fire, rect = [cx - 20, cy - 20, vw + 40, vh + 40];
    if (!f.lit) {
      ctx.fillStyle = 'rgba(3,7,15,.84)'; ctx.fillRect(...rect);
      return;
    }
    const inner = f.radius * 0.72, g = ctx.createRadialGradient(f.x, f.y, inner, f.x, f.y, f.radius);
    g.addColorStop(0, 'rgba(3,7,15,0)');
    g.addColorStop(0.8, 'rgba(3,7,15,.22)');
    g.addColorStop(1, 'rgba(3,7,15,.84)');
    ctx.fillStyle = g; ctx.fillRect(...rect);
  }

  function drawColdFeedback(world) {
    const p = world.player, ratio = p.cold / PN.DATA.cold.max;
    if (ratio <= 0) return;
    ctx.strokeStyle = 'rgba(151,220,255,' + (0.25 + ratio * 0.55).toFixed(3) + ')';
    ctx.lineWidth = 1.5 + ratio * 2.5;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r + 4 + ratio * 5, 0, TAU); ctx.stroke();
    if (ratio >= 1) {
      ctx.fillStyle = 'rgba(190,235,255,.85)';
      for (let i = 0; i < 6; i++) {
        const a = i * TAU / 6 + clock * 0.3, r = p.r + 9;
        ctx.beginPath(); ctx.arc(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, 1.6, 0, TAU); ctx.fill();
      }
    }
  }

  function drawPlayer(p, character) {
    const role = PN.DATA.meta.characters[character] || PN.DATA.meta.characters.keeper;
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(p.x, p.y + p.r * 0.8, p.r * 0.9, p.r * 0.35, 0, 0, TAU); ctx.fill();
    if (p.inv > 0 && Math.floor(clock * 20) % 2) ctx.globalAlpha = 0.45;
    if (drawSprite(character === 'hunter' ? 'hunter' : 'keeper', p.x, p.y, p.r * 3.7, { flip: p.fx < 0 })) {
      ctx.globalAlpha = 1;
      return;
    }
    ctx.fillStyle = role.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.fill();
    ctx.fillStyle = '#f6d9b8'; ctx.beginPath(); ctx.arc(p.x + p.fx * p.r * 0.35, p.y + p.fy * p.r * 0.35, p.r * 0.58, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#fff6e4'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.stroke();
    ctx.globalAlpha = 1;
  }

  PN.Render = {
    init(canvas) {
      cv = canvas; ctx = cv.getContext('2d');
      if (PN.Sprites) {
        PN.Sprites.onChange(prewarmSprite);
        for (const name in SPRITE_SIZES) prewarmSprite(name, PN.Sprites.get(name));
      }
      return this.resize();
    },

    /* 返回可视区域的逻辑尺寸，交给 World 用来决定敌人在多远处生成 */
    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = Math.max(1, Math.round(window.innerWidth * dpr));
      cv.height = Math.max(1, Math.round(window.innerHeight * dpr));
      K = cv.height / C.VIEW_H; vh = C.VIEW_H; vw = cv.width / K;
      return { w: vw, h: vh };
    },

    onEvent(e) {
      PN.RenderFX.onEvent(e);
    },

    update(dt) {
      clock += dt;
      PN.RenderFX.update(dt);
    },

    draw(world) {
      if (!world) return;
      const p = world.player;
      const cx = p.x - vw / 2 + PN.RenderFX.offsetX();
      const cy = p.y - vh / 2 + PN.RenderFX.offsetY();
      ctx.setTransform(K, 0, 0, K, -cx * K, -cy * K);
      ctx.globalAlpha = 1;
      drawGround(world, cx, cy);
      drawFire(world.fire);
      drawWoods(world);
      drawGems(world);
      drawChests(world);

      const shots = world.shots;
      ctx.lineWidth = 3; ctx.lineCap = 'round';
      for (let i = 0; i < shots.length; i++) {
        const s = shots[i], ember = s.kind === 'ember';
        ctx.strokeStyle = ember ? 'rgba(255,150,67,.65)' : 'rgba(244,249,255,.4)';
        ctx.beginPath(); ctx.moveTo(s.x - s.vx * 0.03, s.y - s.vy * 0.03); ctx.lineTo(s.x, s.y); ctx.stroke();
        const art = ember ? 'ember' : s.weapon === 'snowball' ? 'snowball' : '';
        const rotation = Math.atan2(s.vy, s.vx);
        if (!art || !drawSprite(art, s.x, s.y, s.r * 4.4, { anchor: 'center', rotation })) {
          ctx.fillStyle = ember ? '#ffb04f' : '#f4f9ff';
          ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, TAU); ctx.fill();
        }
      }
      const enemyShots = world.enemyShots;
      for (let i = 0; i < enemyShots.length; i++) {
        const s = enemyShots[i];
        ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(Math.atan2(s.vy, s.vx));
        ctx.fillStyle = 'rgba(155,230,255,.22)'; ctx.fillRect(-s.r * 2, -s.r * 2, s.r * 4, s.r * 4);
        ctx.fillStyle = '#9be6ff'; ctx.fillRect(-s.r, -s.r, s.r * 2, s.r * 2);
        ctx.restore();
      }

      drawEnemies(world, cx, cy);
      PN.RenderFX.drawWeaponFx(ctx, world);
      drawDogs(world);
      drawPlayer(p, world.character);
      PN.RenderFX.drawWorld(ctx);
      drawDarkness(world, cx, cy);
      drawEnemyEyes(world, cx, cy);
      drawBossWarnings(world);
      drawColdFeedback(world);
      PN.RenderFX.drawOverlay(ctx, cx, cy, vw, vh);
    }
  };
})(globalThis.PN = globalThis.PN || {});
