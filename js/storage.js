/* storage.js — 表现层 localStorage 适配。每个键都强制 pn_ 前缀。 */
(function (PN) {
  'use strict';
  const PREFIX = 'pn_';

  function backend(custom) {
    if (custom) return custom;
    return typeof localStorage === 'undefined' ? null : localStorage;
  }

  function read(key, fallback, custom) {
    try {
      const store = backend(custom);
      if (!store) return fallback;
      const raw = store.getItem(PREFIX + key);
      return raw == null ? fallback : JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  }

  function write(key, value, custom) {
    try {
      const store = backend(custom);
      if (!store) return false;
      store.setItem(PREFIX + key, JSON.stringify(value));
      return true;
    } catch (e) {
      return false;
    }
  }

  PN.Storage = { PREFIX, read, write };
})(globalThis.PN = globalThis.PN || {});
