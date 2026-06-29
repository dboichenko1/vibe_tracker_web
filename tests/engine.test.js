/* Движок вайба — порт ../vibe_tracker/test/vibe_engine_test.dart.
   score = clamp(round(battery × coef), 1, 100), coef ∈ [0.25, 1.85]. */
'use strict';
const { loadApp, makeAsserts, rng } = require('./_harness');
const C = loadApp();
const t = makeAsserts('VibeEngine.computeScore');

// score всегда попадает во включительный диапазон 1–100
let allInRange = true;
for (let battery = 0; battery <= 100; battery++) {
  const r = rng(battery + 1);
  for (let i = 0; i < 50; i++) {
    const res = C.computeScore(battery, r);
    if (res.score < 1 || res.score > 100) { allInRange = false; break; }
  }
}
t.ok('score всегда в 1..100 (battery 0..100 × 50 бросков)', allInRange);

// коэффициент в заданных границах
let coefOk = true;
{
  const r = rng(7);
  for (let i = 0; i < 1000; i++) {
    const c = C.computeScore(50, r).coefficient;
    if (c < C.MIN_COEF || c > C.MAX_COEF) { coefOk = false; break; }
  }
}
t.ok('коэффициент в [MIN_COEF, MAX_COEF]', coefOk);

// детерминирован при фиксированном «семени»
{
  const a = C.computeScore(80, rng(42));
  const b = C.computeScore(80, rng(42));
  t.eq('детерминизм: score', a.score, b.score);
  t.close('детерминизм: coefficient', a.coefficient, b.coefficient, 1e-12);
}

// 0 или меньше батареи трактуется как пол 1%
{
  const res = C.computeScore(0, rng(1));
  t.ok('battery=0 → score ≥ 1', res.score >= 1, res.score);
  t.eq('battery сохраняется как есть (0)', res.batteryLevel, 0);
}

// здоровый разброс (не залипает на одном значении)
{
  const r = rng(99);
  const scores = new Set();
  for (let i = 0; i < 200; i++) scores.add(C.computeScore(70, r).score);
  t.ok('разброс > 20 уникальных значений (battery 70)', scores.size > 20, scores.size);
}

t.done();
