/* Общий шим для тестов: загружает app.js в Node без браузера и возвращает
   контекст с чистыми функциями приложения (globalThis.VibeCore). DOM/канвас не
   нужны — тестируется только чистая логика (движок, рампа, тиры, кривые). Вызов
   boot() в конце файла вырезается, чтобы не дёргать DOM. */
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');

function loadApp() {
  let src = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  src = src.replace(/\nboot\(\);\s*$/, '\n');   // не запускаем автозагрузку (DOM)

  // Минимальные заглушки — на случай, если что-то верхнего уровня их коснётся.
  const noop = () => {};
  const ctx = {
    console, Math, Date, JSON, Intl, isFinite, parseInt, parseFloat, isNaN,
    Number, String, Array, Object, Set, Map,
    navigator: {}, window: { addEventListener: noop, devicePixelRatio: 1 },
    document: { getElementById: () => null, createElement: () => ({}), createTextNode: () => ({}) },
    requestAnimationFrame: noop, performance: { now: () => 0 },
    setTimeout: () => 0, clearTimeout: noop,
  };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(src, ctx, { filename: 'app.js' });
  if (!ctx.VibeCore) throw new Error('VibeCore не экспортирован — проверь app.js');
  return ctx.VibeCore;
}

// Детерминированный ГСЧ (mulberry32) — для проверок воспроизводимости/диапазонов
// (аналог Random(seed) из нативных тестов: важна повторяемость, не само число).
function rng(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Мини-ассертер (формат как в tratometr_web).
function makeAsserts(title) {
  let fail = 0;
  console.log(title + ':');
  const ok = (name, cond, got) => { console.log((cond ? '  ok   ' : '  FAIL ') + name + (cond ? '' : '  → ' + JSON.stringify(got))); if (!cond) fail++; };
  const done = () => { console.log(fail ? ('  ❌ провалено: ' + fail) : '  ✅ ok'); if (fail) process.exit(1); };
  return {
    ok, done,
    eq: (name, a, b) => ok(name, a === b, a),
    close: (name, a, b, e) => ok(name, Math.abs(a - b) <= (e || 1e-9), a),
    range: (name, x, lo, hi) => ok(name, x >= lo && x <= hi, x),
  };
}

module.exports = { loadApp, makeAsserts, rng };
