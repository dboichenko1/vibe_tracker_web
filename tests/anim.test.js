/* Анимация: кривые и связки — порт логики из
   ../vibe_tracker/lib/screens/vibe_home_screen.dart + стили из vibe_meters.dart. */
'use strict';
const { loadApp, makeAsserts } = require('./_harness');
const C = loadApp();
const t = makeAsserts('Animation & meters');

// --- Кривые (концы зафиксированы) ---
t.close('decelerate(0)=0', C.decelerate(0), 0, 1e-9);
t.close('decelerate(1)=1', C.decelerate(1), 1, 1e-9);
t.close('elasticOut(0)=0', C.elasticOut(0), 0, 1e-6);
t.close('elasticOut(1)≈1', C.elasticOut(1), 1, 1e-2);
t.close('easeIn(0)=0', C.easeIn(0), 0, 1e-3);
t.close('easeIn(1)=1', C.easeIn(1), 1, 1e-3);

// --- fractionAt: связка decelerate→elasticOut ---
t.close('fractionAt(0) = 0', C.fractionAt(0, 0.5, 0.42), 0, 1e-9);
// elasticOut(1)≈1.00098 (хвост 2⁻¹⁰·sin), поэтому доводчик слегка перелетает —
// это нативное поведение; на экране важно, что round(f·100) == score.
t.close('fractionAt(1) ≈ target', C.fractionAt(1, 0.5, 0.42), 0.42, 2e-3);
t.eq('round(fractionAt(1)·100) == score', Math.round(C.fractionAt(1, 0.5, 0.42) * 100), 42);
// на стыке (v=0.55) значение = overshoot
t.close('fractionAt(0.55) = overshoot', C.fractionAt(0.55, 0.5, 0.42), 0.5, 1e-9);

// --- Джиттер активен только в окне 0.80..0.96 ---
t.close('jitter=0 до окна', C.jitterAt(0.5, 10), 0, 1e-9);
t.close('jitter=0 после окна', C.jitterAt(0.99, 10), 0, 1e-9);
t.ok('jitter≠0 внутри окна', Math.abs(C.jitterAt(0.86, 10)) > 0);

// --- Стили измерителя: пул ~40, как в нативном vibe_meters.dart ---
t.ok('стилей не меньше 40', C.STYLES.length >= 40, C.STYLES.length);
t.ok('есть gauge', C.STYLES.includes('gauge'));
t.eq('numberAlignY: gauge', C.numberAlignY('gauge'), 0.42);
t.eq('numberAlignY: ring (круговой, по центру)', C.numberAlignY('ring'), 0.0);
t.eq('numberAlignY: bars (линейный, внизу)', C.numberAlignY('bars'), 0.82);

// --- Цвета конфетти ---
{
  const lit = C.confettiColors(80);   // не пик
  t.ok('конфетти: первый цвет = живой цвет результата', /^rgb\(/.test(lit[0]), lit[0]);
  t.ok('конфетти (80) без кислоты', !lit.includes(C.RAMP_COLORS) && lit.indexOf('#EFFE01') === -1);
  const peak = C.confettiColors(99); // пик
  t.ok('конфетти (99) добавляет кислоту #EFFE01', peak.indexOf('#EFFE01') !== -1, peak);
}

t.done();
