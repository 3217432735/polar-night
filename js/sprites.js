/* sprites.js — 美术素材预加载、离屏缩放与剪影缓存。只负责表现层。 */
(function (PN) {
  'use strict';
  const PATHS = {
    keeper: 'sprites/keeper.png',
    hunter: 'sprites/hunter.png',
    yeti: 'sprites/yeti.png',
    wolf: 'sprites/wolf.png',
    thief: 'sprites/thief.png',
    beetle: 'sprites/beetle.png',
    elite: 'sprites/elite.png',
    thrower: 'sprites/thrower.png',
    boss: 'sprites/boss.png',
    dog: 'sprites/dog.png',
    fire_lit: 'sprites/fire_lit.png',
    fire_out: 'sprites/fire_out.png',
    logs: 'sprites/logs.png',
    gem: 'sprites/gem.png',
    chest: 'sprites/chest.png',
    tree: 'sprites/tree.png',
    snowball: 'sprites/snowball.png',
    iceshard: 'sprites/iceshard.png',
    frostring: 'sprites/frostring.png',
    ember: 'sprites/ember.png'
  };
  const records = Object.create(null), listeners = [];
  const canLoad = typeof Image === 'function' && typeof document !== 'undefined';
  let completed = 0;

  function notify(name, rec) {
    for (let i = 0; i < listeners.length; i++) {
      try { listeners[i](name, rec); } catch (_) { /* UI 回调不能阻塞素材加载 */ }
    }
  }

  function makeRecord(name, path) {
    const rec = {
      name, path, image: null, ready: false, failed: false,
      width: 0, height: 0, cache: Object.create(null)
    };
    records[name] = rec;
    if (!canLoad) { rec.failed = true; completed++; return rec; }
    const img = new Image();
    img.decoding = 'async';
    img.onload = function () {
      rec.image = img;
      rec.width = img.naturalWidth || img.width;
      rec.height = img.naturalHeight || img.height;
      rec.ready = !!rec.width && !!rec.height;
      if (!rec.ready) rec.failed = true;
      completed++;
      notify(name, rec.ready ? rec : null);
    };
    img.onerror = function () {
      rec.image = null; rec.failed = true; rec.ready = false;
      completed++;
      notify(name, null);
    };
    img.src = path;
    return rec;
  }

  for (const name in PATHS) makeRecord(name, PATHS[name]);

  /* 返回已加载素材；加载中或失败均为 null。 */
  function get(name) {
    const rec = records[name];
    return rec && rec.ready ? rec : null;
  }

  function makeLayer(rec, side, white) {
    const ratio = Math.min(side / rec.width, side / rec.height);
    const width = Math.max(1, Math.round(rec.width * ratio));
    const height = Math.max(1, Math.round(rec.height * ratio));
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const c = canvas.getContext('2d');
    c.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in c) c.imageSmoothingQuality = 'high';
    c.drawImage(rec.image, 0, 0, width, height);
    if (white) {
      c.globalCompositeOperation = 'source-in';
      c.fillStyle = '#ffffff';
      c.fillRect(0, 0, width, height);
    }
    return { canvas, width, height };
  }

  function getLayer(rec, side, white) {
    const key = String(Math.max(1, Math.round(side)));
    let pair = rec.cache[key];
    if (!pair) pair = rec.cache[key] = { normal: null, white: null };
    const field = white ? 'white' : 'normal';
    if (!pair[field]) pair[field] = makeLayer(rec, Number(key), white);
    return pair[field];
  }

  function draw(ctx, name, x, y, side, opts) {
    const rec = get(name);
    if (!rec || !ctx) return false;
    opts = opts || {};
    const layer = getLayer(rec, side || rec.width, !!opts.flash);
    const dx = -layer.width / 2;
    const dy = opts.anchor === 'center' ? -layer.height / 2 : -layer.height;
    /* 以锚点为中心缩放；不再对位置取整，否则旋转/呼吸时会一像素一像素地抖 */
    const sx = (opts.flip ? -1 : 1) * (opts.sx == null ? 1 : opts.sx), sy = opts.sy == null ? 1 : opts.sy;
    const prev = ctx.globalAlpha;
    if (opts.alpha != null) ctx.globalAlpha = prev * Math.max(0, Math.min(1, opts.alpha));
    if (!opts.rotation && sx === 1 && sy === 1) ctx.drawImage(layer.canvas, x + dx, y + dy);
    else {
      ctx.save();
      ctx.translate(x, y);
      if (opts.rotation) ctx.rotate(opts.rotation);
      ctx.scale(sx, sy);
      ctx.drawImage(layer.canvas, dx, dy);
      ctx.restore();
    }
    ctx.globalAlpha = prev;
    return true;
  }

  function prewarm(name, sides) {
    const rec = get(name);
    if (!rec) return false;
    for (let i = 0; i < sides.length; i++) getLayer(rec, sides[i], false);
    return true;
  }

  PN.Sprites = {
    paths: PATHS,
    get,
    draw,
    prewarm,
    onChange(fn) { if (typeof fn === 'function') listeners.push(fn); },
    get total() { return Object.keys(PATHS).length; },
    get completed() { return completed; },
    get readyCount() { return Object.keys(records).filter(name => records[name].ready).length; }
  };
})(globalThis.PN = globalThis.PN || {});
