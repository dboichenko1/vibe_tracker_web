/* Cold→hot «шкала вайба» (scoreColor) — порт логики из
   ../vibe_tracker/lib/theme/app_palette.dart. Интерполяция в HSV. */
'use strict';
const { loadApp, makeAsserts } = require('./_harness');
const C = loadApp();
const t = makeAsserts('AppPalette.scoreColor');

function eqColor(name, got, hex) {
  const want = C.hexToRgb(hex);
  const ok = Math.abs(got.r - want.r) <= 2 && Math.abs(got.g - want.g) <= 2 && Math.abs(got.b - want.b) <= 2;
  t.ok(name, ok, got);
}

// В опорных точках рампы цвет совпадает с якорями (с точностью до округления).
eqColor('t=0.00 → #00D4FF', C.scoreColor(0.0), C.RAMP_COLORS[0]);
eqColor('t=0.25 → #7B2FF7', C.scoreColor(0.25), C.RAMP_COLORS[1]);
eqColor('t=0.50 → #FF2E9F', C.scoreColor(0.5), C.RAMP_COLORS[2]);
eqColor('t=0.75 → #FF5C5C', C.scoreColor(0.75), C.RAMP_COLORS[3]);
eqColor('t=1.00 → #FF9F1C', C.scoreColor(1.0), C.RAMP_COLORS[4]);

// Клампится за пределами 0..1.
eqColor('t<0 клампится к началу', C.scoreColor(-1), C.RAMP_COLORS[0]);
eqColor('t>1 клампится к концу', C.scoreColor(2), C.RAMP_COLORS[4]);

// Любой t возвращает валидный RGB 0..255.
let valid = true;
for (let i = 0; i <= 100; i++) {
  const c = C.scoreColor(i / 100);
  if (![c.r, c.g, c.b].every(v => Number.isFinite(v) && v >= 0 && v <= 255)) valid = false;
}
t.ok('scoreColor(t) всегда даёт RGB 0..255', valid);

// scoreColorCss отдаёт строку rgb(...)
t.ok('scoreColorCss → rgb(...)', /^rgb\(\d+,\d+,\d+\)$/.test(C.scoreColorCss(0.6)), C.scoreColorCss(0.6));

t.done();
