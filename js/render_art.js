/* render_art.js — 手绘弹道美术：猎手的箭、敌人的冰棱弹幕。只画，不碰游戏状态。 */
(function (PN) {
  'use strict';
  const TAU = Math.PI * 2;

  /* 猎弓的箭：木质箭杆 + 深色描边 + 白色箭镞 + 莓红尾羽 + 渐隐风痕 */
  function arrow(ctx, s, clock, reduce) {
    const ang = Math.atan2(s.vy, s.vx), L = 13 + s.r * 4.2;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(ang);
    const trail = ctx.createLinearGradient(-L * 1.9, 0, -L * 0.45, 0);
    trail.addColorStop(0, 'rgba(180,230,255,0)');
    trail.addColorStop(1, 'rgba(205,240,255,.45)');
    ctx.strokeStyle = trail; ctx.lineWidth = 2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-L * 1.9, 0); ctx.lineTo(-L * 0.45, 0); ctx.stroke();

    ctx.lineCap = 'butt';
    ctx.strokeStyle = 'rgba(24,32,50,.9)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-L * 0.45, 0); ctx.lineTo(L * 0.32, 0); ctx.stroke();
    ctx.strokeStyle = '#f2dba8'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(-L * 0.45, 0); ctx.lineTo(L * 0.32, 0); ctx.stroke();

    const tip = L * 0.60, base = L * 0.30, hw = L * 0.10;
    ctx.beginPath();
    ctx.moveTo(tip, 0); ctx.lineTo(base, -hw); ctx.lineTo(base * 0.9, 0); ctx.lineTo(base, hw);
    ctx.closePath();
    ctx.fillStyle = '#ffffff'; ctx.fill();
    ctx.strokeStyle = '#7fd2f5'; ctx.lineWidth = 1.2; ctx.stroke();

    ctx.lineCap = 'round';
    ctx.strokeStyle = '#eaf5ff'; ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-L * 0.40, 0); ctx.lineTo(-L * 0.60, -L * 0.10);
    ctx.moveTo(-L * 0.40, 0); ctx.lineTo(-L * 0.60, L * 0.10);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(196,61,50,.92)'; ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-L * 0.42, 0); ctx.lineTo(-L * 0.58, -L * 0.085);
    ctx.moveTo(-L * 0.42, 0); ctx.lineTo(-L * 0.58, L * 0.085);
    ctx.stroke();
    ctx.restore();
  }

  /* 敌人弹幕贴图：一次性画好的细长冰棱（白心、冷蓝边、两侧碎刺） */
  let shardTex = null;
  function makeShard() {
    const S = 128, c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d'), R = S / 2 - 3;
    g.translate(S / 2, S / 2);
    const halo = g.createRadialGradient(0, 0, 2, 0, 0, R * 0.95);
    halo.addColorStop(0, 'rgba(170,235,255,.55)');
    halo.addColorStop(0.55, 'rgba(120,210,255,.18)');
    halo.addColorStop(1, 'rgba(120,210,255,0)');
    g.fillStyle = halo; g.beginPath(); g.arc(0, 0, R * 0.95, 0, TAU); g.fill();

    const grad = g.createLinearGradient(-R * 0.4, 0, R, 0);
    grad.addColorStop(0, '#8ed4f2'); grad.addColorStop(0.45, '#e8f9ff'); grad.addColorStop(1, '#ffffff');
    g.beginPath();
    g.moveTo(R * 0.96, 0);
    g.lineTo(R * 0.06, -R * 0.30);
    g.lineTo(-R * 0.34, -R * 0.17);
    g.lineTo(-R * 0.30, 0);
    g.lineTo(-R * 0.34, R * 0.17);
    g.lineTo(R * 0.06, R * 0.30);
    g.closePath();
    g.fillStyle = grad; g.fill();
    g.strokeStyle = 'rgba(255,255,255,.92)'; g.lineWidth = 2.5; g.lineJoin = 'round'; g.stroke();

    g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(R * 0.1, -R * 0.12); g.lineTo(R * 0.7, 0); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.95)';
    g.beginPath(); g.ellipse(R * 0.3, 0, R * 0.14, R * 0.08, 0, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(200,240,255,.75)'; g.lineWidth = 3; g.lineCap = 'round';
    g.beginPath();
    g.moveTo(-R * 0.02, -R * 0.26); g.lineTo(-R * 0.24, -R * 0.52);
    g.moveTo(-R * 0.02, R * 0.26); g.lineTo(-R * 0.24, R * 0.52);
    g.stroke();
    shardTex = c;
  }

  /* 冰棱弹幕：头朝速度方向，两段渐隐拖尾，轻微呼吸缩放 */
  function enemyShots(ctx, world, clock, reduce) {
    const list = world.enemyShots;
    if (!list.length) return;
    if (!shardTex) makeShard();
    for (let i = 0; i < list.length; i++) {
      const s = list[i], ang = Math.atan2(s.vy, s.vx), size = Math.max(16, s.r * 5.4);
      const cx = Math.cos(ang), cy = Math.sin(ang);
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(150,225,255,.30)'; ctx.lineWidth = Math.max(2, s.r * 0.7);
      ctx.beginPath(); ctx.moveTo(s.x - cx * s.r * 4.4, s.y - cy * s.r * 4.4); ctx.lineTo(s.x - cx * s.r * 1.6, s.y - cy * s.r * 1.6); ctx.stroke();
      ctx.strokeStyle = 'rgba(215,245,255,.55)'; ctx.lineWidth = Math.max(1.5, s.r * 0.4);
      ctx.beginPath(); ctx.moveTo(s.x - cx * s.r * 2.0, s.y - cy * s.r * 2.0); ctx.lineTo(s.x - cx * s.r * 0.6, s.y - cy * s.r * 0.6); ctx.stroke();
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(ang + (reduce ? 0 : Math.sin(clock * 10 + s.y * 0.04) * 0.10));
      const k = reduce ? 1 : 1 + Math.sin(clock * 18 + s.x * 0.05) * 0.05;
      ctx.drawImage(shardTex, -size * 0.5 * k, -size * 0.5 * k, size * k, size * k);
      ctx.restore();
    }
  }

  PN.Art = { arrow, enemyShots };
})(globalThis.PN = globalThis.PN || {});
