/* Тиры-вердикты — порт ../vibe_tracker/lib/models/vibe_tier.dart.
   8 тиров покрывают 0..100 без пропусков и нахлёстов. */
'use strict';
const { loadApp, makeAsserts } = require('./_harness');
const C = loadApp();
const t = makeAsserts('VibeTier');

t.eq('ровно 8 тиров', C.TIERS.length, 8);
t.eq('первый начинается с 0', C.TIERS[0].min, 0);
t.eq('последний кончается на 100', C.TIERS[C.TIERS.length - 1].max, 100);

// плотное покрытие: каждый следующий min = предыдущий max + 1
let contiguous = true;
for (let i = 1; i < C.TIERS.length; i++) {
  if (C.TIERS[i].min !== C.TIERS[i - 1].max + 1) contiguous = false;
}
t.ok('тиры стыкуются без дыр', contiguous);

// forScore: каждый score 0..100 попадает в тир, чьи границы его включают
let mapped = true;
for (let s = 0; s <= 100; s++) {
  const tier = C.tierForScore(s);
  if (!(s >= tier.min && s <= tier.max)) mapped = false;
}
t.ok('forScore возвращает корректный тир для 0..100', mapped);

// конкретные границы
t.eq('score 12 → Труп', C.tierForScore(12).label, 'Труп');
t.eq('score 13 → Так себе', C.tierForScore(13).label, 'Так себе');
t.eq('score 73 → Жара', C.tierForScore(73).label, 'Жара');
t.eq('score 100 → Идеальный вайб', C.tierForScore(100).label, 'Идеальный вайб');

// конфетти и пик
t.ok('конфетти стартует с 73+', C.tierCelebrates(C.tierForScore(73)) && !C.tierCelebrates(C.tierForScore(72)));
t.ok('пик (кислота) с 96+', C.tierIsPeak(C.tierForScore(96)) && !C.tierIsPeak(C.tierForScore(95)));

// у каждого тира есть эмодзи, метка и подпись
let filled = C.TIERS.every(x => x.emoji && x.label && x.caption);
t.ok('у каждого тира есть emoji/label/caption', filled);

t.done();
