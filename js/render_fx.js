/* render_fx.js — 纯表现层：粒子、飘字、受击红闪与震屏。 */
(function (PN) {
  'use strict';
  const TAU = Math.PI * 2, MAX_PARTS = 420, MAX_TEXTS = 80;
  const reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const parts = [], texts = [];
  let shake = 0, flash = 0;

  function addText(x, y, value, color) {
    if (texts.length >= MAX_TEXTS) texts.shift();
    texts.push({ x, y, value: String(value), color: color || '#fff4d6', life: 0.72, max: 0.72 });
  }

  function burst(e) {
    const def = PN.DATA.enemies[e.enemy];
    const base = e.boss ? 28 : (e.elite ? 16 : 9);
    const count = reduce ? Math.min(4, base) : base;
    const color = def ? def.color : '#dce8f7';
    for (let i = 0; i < count && parts.length < MAX_PARTS; i++) {
      const a = Math.random() * TAU, speed = 45 + Math.random() * (e.boss ? 190 : 125);
      const life = 0.28 + Math.random() * 0.36;
      parts.push({
        x: e.x, y: e.y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
        life, max: life, size: 1.4 + Math.random() * (e.boss ? 4 : 2.6),
        color: i % 4 ? color : '#ffffff'
      });
    }
    if (e.boss) shake = Math.max(shake, reduce ? 3 : 15);
  }

  PN.RenderFX = {
    onEvent(e) {
      if (e.type === 'kill') burst(e);
      if (e.type === 'hit' && (e.boss || e.elite)) {
        addText(e.x, e.y - 10, Math.max(1, Math.round(e.damage || 0)), e.boss ? '#ffd8b0' : '#ffe48e');
      }
      if (e.type === 'hurt') {
        if (!e.cold) addText(e.x, e.y - 18, '-' + Math.max(1, Math.round(e.dmg || 0)), '#ffb0a8');
        flash = Math.max(flash, e.heavy ? 1.25 : (e.cold ? 0.32 : 0.9));
        if (!reduce && !e.cold) shake = Math.max(shake, e.heavy ? 18 : 7);
      }
      /* Boss 环爆：一圈冰屑 + 震屏；二阶段切形态时给一次明显的提示 */
      if (e.type === 'bossNova') {
        if (!reduce) shake = Math.max(shake, 11);
        for (let i = 0; i < 16 && parts.length < MAX_PARTS; i++) {
          const a = Math.random() * TAU, sp = 90 + Math.random() * 190;
          parts.push({ x: e.x, y: e.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.42, max: 0.42, size: 2 + Math.random() * 2.6, color: i % 3 ? '#bfeaff' : '#ffffff' });
        }
      }
      if (e.type === 'bossPhase') {
        if (!reduce) shake = Math.max(shake, 15);
        addText(e.x, e.y - 34, '第二阶段', '#ffd0b0');
      }
    },

    update(dt) {
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.life -= dt;
        if (p.life <= 0) { parts.splice(i, 1); continue; }
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.vx *= 1 - 3.2 * dt; p.vy *= 1 - 3.2 * dt;
      }
      for (let i = texts.length - 1; i >= 0; i--) {
        const t = texts[i];
        t.life -= dt; t.y -= 34 * dt;
        if (t.life <= 0) texts.splice(i, 1);
      }
      shake = Math.max(0, shake - dt * 31);
      flash = Math.max(0, flash - dt * 2.7);
    },

    offsetX() { return shake > 0.05 ? (Math.random() - 0.5) * shake : 0; },
    offsetY() { return shake > 0.05 ? (Math.random() - 0.5) * shake : 0; },

    drawWeaponFx(ctx, world) {
      const p = world.player, weapons = world.weapons, defs = PN.DATA.weapons;
      for (let i = 0; i < weapons.length; i++) {
        const w = weapons[i], def = defs[w.id], lv = def.levels[w.level - 1];
        if (def.behavior === 'iceRing') {
          if (PN.Sprites) {
            PN.Sprites.draw(ctx, 'frostring', p.x, p.y, lv.radius * 2.15, {
              anchor: 'center', alpha: 0.24
            });
          }
          const a0 = w.angle || 0;
          for (let j = 0; j < lv.count; j++) {
            const a = a0 + j * TAU / lv.count;
            const x = p.x + Math.cos(a) * lv.radius, y = p.y + Math.sin(a) * lv.radius;
            if (PN.Sprites && PN.Sprites.draw(ctx, 'iceshard', x, y, lv.spike * 4.2, {
              anchor: 'center', rotation: a + Math.PI / 2
            })) continue;
            ctx.save(); ctx.translate(x, y); ctx.rotate(a);
            ctx.fillStyle = '#9fe4ff'; ctx.beginPath();
            ctx.moveTo(7, 0); ctx.lineTo(-4, -lv.spike * 0.55); ctx.lineTo(-2, 0); ctx.lineTo(-4, lv.spike * 0.55);
            ctx.closePath(); ctx.fill(); ctx.restore();
          }
        } else if (def.behavior === 'torch' && w.swing > 0) {
          const a = w.swingAngle || 0, half = lv.arc / 2, alpha = Math.min(1, w.swing / lv.swing) * 0.3;
          ctx.fillStyle = 'rgba(247,147,62,' + alpha.toFixed(3) + ')';
          ctx.beginPath(); ctx.moveTo(w.swingX || p.x, w.swingY || p.y);
          ctx.arc(w.swingX || p.x, w.swingY || p.y, lv.radius, a - half, a + half); ctx.closePath(); ctx.fill();
        }
      }
    },

    drawWorld(ctx) {
      if (!parts.length) return;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i], a = Math.max(0, p.life / p.max);
        ctx.globalAlpha = a;
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.5 + a * 0.5), 0, TAU); ctx.fill();
      }
      ctx.restore();
    },

    drawOverlay(ctx, cx, cy, vw, vh) {
      for (let i = 0; i < texts.length; i++) {
        const t = texts[i], a = Math.max(0, t.life / t.max);
        ctx.globalAlpha = a;
        ctx.font = '700 18px "Microsoft YaHei UI", "PingFang SC", sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(8,13,25,.85)';
        ctx.strokeText(t.value, t.x, t.y);
        ctx.fillStyle = t.color; ctx.fillText(t.value, t.x, t.y);
      }
      ctx.globalAlpha = 1;
      if (flash > 0) {
        const a = Math.min(0.52, flash * 0.26);
        ctx.fillStyle = 'rgba(210,45,38,' + (a * 0.24).toFixed(3) + ')';
        ctx.fillRect(cx - 20, cy - 20, vw + 40, vh + 40);
        ctx.strokeStyle = 'rgba(255,70,58,' + a.toFixed(3) + ')';
        ctx.lineWidth = 30;
        ctx.strokeRect(cx + 5, cy + 5, vw - 10, vh - 10);
      }
    },

    reset() {
      parts.length = 0; texts.length = 0; shake = 0; flash = 0;
    }
  };
})(globalThis.PN = globalThis.PN || {});
