/* core.js — 常量、种子随机数、工具、空间网格。不碰 DOM。 */
(function (PN) {
  'use strict';

  PN.C = {
    WORLD: 2400,    // 世界边长（玩家活动范围 0..WORLD）
    MARGIN: 640,    // 世界外允许敌人存在的边缘宽度
    VIEW_H: 640,    // 可视区域的逻辑高度
    STEP: 1 / 60,   // 逻辑固定步长（秒）
    CELL: 64        // 空间网格的格子边长
  };

  PN.hash = function (str) {
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
    h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909);
    return (h ^ (h >>> 16)) >>> 0;
  };

  /* 带种子的随机数生成器：同一个种子给出同一串数 */
  PN.rng = function (seed) {
    let a = typeof seed === 'number' ? seed >>> 0 : PN.hash(String(seed));
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  PN.clamp = function (v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; };

  /* 空间网格：按圆心入格，查询时半径要加上最大实体半径 */
  class Grid {
    constructor() {
      const C = PN.C;
      this.cell = C.CELL; this.off = C.MARGIN;
      this.n = Math.ceil((C.WORLD + C.MARGIN * 2) / C.CELL);
      this.cells = Array.from({ length: this.n * this.n }, () => []);
      this.used = [];
    }
    idx(v) { const i = Math.floor((v + this.off) / this.cell); return i < 0 ? 0 : i >= this.n ? this.n - 1 : i; }
    clear() { for (let k = 0; k < this.used.length; k++) this.cells[this.used[k]].length = 0; this.used.length = 0; }
    insert(e) {
      const i = this.idx(e.y) * this.n + this.idx(e.x), c = this.cells[i];
      if (!c.length) this.used.push(i);
      c.push(e);
    }
    /* 对范围内每个实体调用 fn；fn 返回 true 则提前结束 */
    query(x, y, r, fn) {
      const x0 = this.idx(x - r), x1 = this.idx(x + r), y0 = this.idx(y - r), y1 = this.idx(y + r);
      for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
        const c = this.cells[cy * this.n + cx];
        for (let k = 0; k < c.length; k++) if (fn(c[k]) === true) return;
      }
    }
  }
  PN.Grid = Grid;
})(globalThis.PN = globalThis.PN || {});
