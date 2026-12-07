/* input.js — 键盘（WASD / 方向键）+ 触摸或鼠标拖动的虚拟摇杆。 */
(function (PN) {
  'use strict';
  const R = 52, DEAD = 0.15;
  const MAP = { ArrowLeft: 'l', a: 'l', A: 'l', ArrowRight: 'r', d: 'r', D: 'r', ArrowUp: 'u', w: 'u', W: 'u', ArrowDown: 'd', s: 'd', S: 'd' };
  const keys = new Set(), out = { x: 0, y: 0 };
  let jx = 0, jy = 0, pid = null, ox = 0, oy = 0, base = null, knob = null;

  function release() {
    pid = null; jx = jy = 0;
    if (base) base.hidden = true;
  }

  PN.Input = {
    init(el) {
      base = document.getElementById('joy'); knob = document.getElementById('knob');
      addEventListener('keydown', e => { const k = MAP[e.key]; if (k) { keys.add(k); e.preventDefault(); } });
      addEventListener('keyup', e => { const k = MAP[e.key]; if (k) keys.delete(k); });
      addEventListener('blur', () => { keys.clear(); release(); });

      el.addEventListener('pointerdown', e => {
        if (pid !== null) return;
        pid = e.pointerId; ox = e.clientX; oy = e.clientY; jx = jy = 0;
        try { el.setPointerCapture(pid); } catch (err) {}
        base.style.left = ox + 'px'; base.style.top = oy + 'px';
        knob.style.transform = 'translate(0px,0px)'; base.hidden = false;
        e.preventDefault();
      });
      el.addEventListener('pointermove', e => {
        if (e.pointerId !== pid) return;
        let dx = e.clientX - ox, dy = e.clientY - oy;
        const m = Math.hypot(dx, dy);
        if (m > R) { dx *= R / m; dy *= R / m; }
        jx = dx / R; jy = dy / R;
        knob.style.transform = 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px)';
      });
      const up = e => { if (e.pointerId === pid) release(); };
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('contextmenu', e => e.preventDefault());
    },

    /* 返回移动方向，长度 0..1。键盘优先于摇杆。 */
    get() {
      let x = (keys.has('r') ? 1 : 0) - (keys.has('l') ? 1 : 0), y = (keys.has('d') ? 1 : 0) - (keys.has('u') ? 1 : 0);
      if (!x && !y && Math.hypot(jx, jy) > DEAD) { x = jx; y = jy; }
      out.x = x; out.y = y;
      return out;
    },

    reset() { keys.clear(); release(); }
  };
})(globalThis.PN = globalThis.PN || {});
