/* anim.js — 让静态贴图动起来。所有素材都是俯视/3-4 俯视，所以统一按“俯视”处理：
   以碰撞圆中心为锚点居中，朝移动方向平滑转身，走起来有节拍起伏，待机时呼吸，受击抖一下。
   纯表现层：只读实体的 x/y，动画状态自己用 WeakMap 记，绝不修改游戏状态。 */
(function (PN) {
  'use strict';
  const TAU = Math.PI * 2;
  const reduce = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* face：贴图在旋转角为 0 时正面朝哪个方向（屏幕坐标弧度：0 右，π/2 下，-π/2 上）。
     stride：走多少像素算一拍；bob：起伏幅度（×半径）；pulse：节拍伸缩比例；wobble：摆动弧度。 */
  const RIGS = {
    keeper:  { face: Math.PI / 2,  stride: 34, bob: 0.17, pulse: 0.060, wobble: 0.06 },
    hunter:  { face: Math.PI / 2,  stride: 34, bob: 0.18, pulse: 0.065, wobble: 0.06 },
    yeti:    { face: -Math.PI / 2, stride: 26, bob: 0.18, pulse: 0.070, wobble: 0.08 },
    thief:   { face: Math.PI / 2,  stride: 22, bob: 0.15, pulse: 0.060, wobble: 0.07 },
    thrower: { face: -Math.PI / 2, stride: 26, bob: 0.13, pulse: 0.050, wobble: 0.06 },
    boss:    { face: Math.PI / 2,  stride: 58, bob: 0.09, pulse: 0.040, wobble: 0.04 },
    dog:     { face: 1.0,          stride: 24, bob: 0.22, pulse: 0.075, wobble: 0.07 },
    wolf:    { face: -Math.PI / 2, stride: 28, bob: 0.17, pulse: 0.065, wobble: 0.08 },
    beetle:  { face: -Math.PI / 2, stride: 15, bob: 0.11, pulse: 0.045, wobble: 0.05 },
    elite:   { face: Math.PI / 2,  stride: 22, bob: 0.10, pulse: 0.040, wobble: 0.04 }
  };
  const DEF = { face: Math.PI / 2, stride: 32, bob: 0.10, pulse: 0.045, wobble: 0.05 };
  const NONE = {};
  let dt = 0, clock = 0, frame = 0;
  const states = new WeakMap();

  function wrap(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }

  function state(ent, o) {
    let s = states.get(ent);
    if (!s) {
      const ax = (o && o.aimX) || 1, ay = (o && o.aimY) || 0;
      s = { x: ent.x, y: ent.y, ang: Math.atan2(ay, ax), w: 0, phase: Math.random() * TAU,
        seed: Math.random() * TAU, still: 1, frame: -1, hx: ent.x, hy: ent.y, px: 1, py: 0, opt: {} };
      states.set(ent, s);
    }
    return s;
  }

  /* 每帧每个实体只推进一次：按它实际走了多远来驱动节拍 */
  function advance(s, ent, rig) {
    if (s.frame === frame) return;
    s.frame = frame;
    const dx = ent.x - s.x, dy = ent.y - s.y;
    s.x = ent.x; s.y = ent.y;
    if (dt <= 0) return;
    let dist = Math.hypot(dx, dy);
    if (dist > 80) dist = 0;                                         // 瞬移（复活、冲刺）不算走路
    else if (dist > 600 * dt) dist = 600 * dt;
    s.still = dist / dt > 8 ? 0 : s.still + dt;                      // 逻辑 60 帧、屏幕 120 帧时会隔帧不动
    s.w += ((!reduce && s.still < 0.08 ? 1 : 0) - s.w) * Math.min(1, dt * 10);
    s.phase += dist / rig.stride * TAU;
    if (dist > 0.01) s.ang += wrap(Math.atan2(dy, dx) - s.ang) * Math.min(1, dt * 10);   // 平滑转身
  }

  function draw(ctx, art, ent, side, o) {
    const rec = PN.Sprites && PN.Sprites.get(art);
    if (!rec || !ctx) return false;
    o = o || NONE;
    const rig = RIGS[art] || DEF, s = state(ent, o), r = o.r || ent.r || 12;
    advance(s, ent, rig);
    const w = s.w, hit = o.flash ? 1 : 0, beat = Math.sin(s.phase * 2);
    const bob = reduce ? 0 : (0.5 + 0.5 * beat) * rig.bob * r * w;
    const pulse = reduce ? 0 : beat * rig.pulse * w;
    const breath = reduce ? 0 : Math.sin(clock * 2.4 + s.seed) * 0.022 * (1 - w);
    const jig = hit && !reduce ? r * 0.35 : 0;
    const x = ent.x + (jig ? (Math.random() - 0.5) * jig : 0) + (o.shake ? Math.sin(clock * 70 + s.seed) * o.shake : 0);
    const y = ent.y + (jig ? (Math.random() - 0.5) * jig : 0);

    /* 影子留在地面：跳起来时变小，跟贴图分离，才有离地的感觉 */
    const lift = Math.min(1, bob / (rig.bob * r + 1e-6)), sk = 1 - lift * 0.32;
    ctx.fillStyle = 'rgba(0,0,0,' + (0.30 - lift * 0.10).toFixed(3) + ')';
    ctx.beginPath(); ctx.ellipse(x, y + r * 0.34, r * 0.92 * sk, r * 0.55 * sk, 0, 0, TAU); ctx.fill();

    const opt = s.opt;
    opt.flash = !!o.flash;
    opt.anchor = 'center';
    opt.rotation = s.ang - rig.face + Math.sin(s.phase) * rig.wobble * w + (o.lean || 0);
    opt.sx = 1 + pulse + breath + hit * 0.10;
    opt.sy = 1 - pulse + breath - hit * 0.08;
    PN.Sprites.draw(ctx, art, x, y - bob, side, opt);

    /* 头的位置和朝向，供暗处补画眼睛用（亮处贴图自己有眼睛，不再叠加） */
    s.hx = x + Math.cos(s.ang) * side * 0.24;
    s.hy = y - bob + Math.sin(s.ang) * side * 0.18;
    s.px = -Math.sin(s.ang); s.py = Math.cos(s.ang);
    return true;
  }

  PN.Anim = {
    rigs: RIGS,
    /* 每帧调用一次。dt 为 0（暂停）时动画停住。 */
    tick(d) { dt = d > 0 ? Math.min(d, 0.1) : 0; clock += dt; frame++; },
    draw,
    /* 本帧画过的实体返回它的动画状态（hx/hy 是头的位置，px/py 是两眼连线方向），否则 null */
    head(ent) { const s = states.get(ent); return s && s.frame === frame ? s : null; }
  };
})(globalThis.PN = globalThis.PN || {});
