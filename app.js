/* Вайбометр — веб-версия. Самостоятельный офлайн-порт нативного Flutter-
   приложения vibe_tracker. Чистый ванильный JS, без зависимостей, без сборки,
   без сети. Поведение, формулы, тексты и цвета повторяют нативное приложение
   (источник истины — ../vibe_tracker/lib/ и его тесты ../vibe_tracker/test/).

   Шутка приложения: score = clamp(round(battery% × chaos), 1, 100), где chaos —
   случайный коэффициент 0.25–1.85 на каждый замер. Дохлый телефон → дохлый вайб,
   здоровый может выстрелить в небеса, но хаос всегда имеет право голоса. */
'use strict';

// ───────────────────────── Палитра ─────────────────────────
// Повторяет lib/theme/app_palette.dart.
const BG_BASE = '#0B0D17';
const BG_ELEVATED = '#121526';
const NEON_CYAN = '#00E5FF';
const NEON_MAGENTA = '#FE0194';
const NEON_VIOLET = '#7C4DFF';
const ACID = '#EFFE01';

// Орбы фона.
const ORB_VIOLET = '#7C4DFF';
const ORB_MAGENTA = '#FE0194';
const ORB_CYAN = '#00E5FF';

// Cold → hot «шкала вайба». Интерполяция в HSV (как HSVColor.lerp во Flutter),
// чтобы переход синий→розовый не мутнел в серый.
const RAMP_COLORS = ['#00D4FF', '#7B2FF7', '#FF2E9F', '#FF5C5C', '#FF9F1C'];
const RAMP_STOPS = [0.0, 0.25, 0.5, 0.75, 1.0];

// ───────────────────────── Утилиты цвета ─────────────────────────
function clamp(x, lo, hi) { return x < lo ? lo : (x > hi ? hi : x); }

function hexToRgb(hex) {
  const h = hex.replace('#', '');
  return {
    r: parseInt(h.slice(0, 2), 16),
    g: parseInt(h.slice(2, 4), 16),
    b: parseInt(h.slice(4, 6), 16),
  };
}

// RGB(0..255) → HSV (h:0..360, s:0..1, v:0..1) — как HSVColor.fromColor.
function rgbToHsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = 60 * (((g - b) / d) % 6);
    else if (max === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
  }
  if (h < 0) h += 360;
  const s = max === 0 ? 0 : d / max;
  return { h, s, v: max };
}

// HSV → RGB(0..255). Hue нормализуется по модулю 360 — как HSVColor.lerp во
// Flutter (линейная интерполяция hue «длинным путём» затем % 360; именно поэтому
// середина рампы pink→coral проходит через холодный оттенок — это нативное
// поведение, воспроизводим его 1:1).
function hsvToRgb(h, s, v) {
  h = ((h % 360) + 360) % 360;
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0, g = 0, b = 0;
  if (h < 60) { r = c; g = x; }
  else if (h < 120) { r = x; g = c; }
  else if (h < 180) { g = c; b = x; }
  else if (h < 240) { g = x; b = c; }
  else if (h < 300) { r = x; b = c; }
  else { r = c; b = x; }
  return {
    r: Math.round((r + m) * 255),
    g: Math.round((g + m) * 255),
    b: Math.round((b + m) * 255),
  };
}

// Непрерывный цвет для нормализованного score t (0..1). Линейная интерполяция
// каждой компоненты HSV между опорными цветами рампы — ровно как HSVColor.lerp.
function scoreColor(t) {
  const ct = clamp(t, 0, 1);
  for (let i = 0; i < RAMP_STOPS.length - 1; i++) {
    const lo = RAMP_STOPS[i], hi = RAMP_STOPS[i + 1];
    if (ct <= hi) {
      const lt = hi === lo ? 0 : (ct - lo) / (hi - lo);
      const a = rgbToHsv(...Object.values(hexToRgb(RAMP_COLORS[i])));
      const b = rgbToHsv(...Object.values(hexToRgb(RAMP_COLORS[i + 1])));
      const h = a.h + (b.h - a.h) * lt;
      const s = a.s + (b.s - a.s) * lt;
      const v = a.v + (b.v - a.v) * lt;
      return hsvToRgb(h, s, v);
    }
  }
  return hexToRgb(RAMP_COLORS[RAMP_COLORS.length - 1]);
}
function scoreColorCss(t) { const c = scoreColor(t); return `rgb(${c.r},${c.g},${c.b})`; }
function rgba(c, a) { return `rgba(${c.r},${c.g},${c.b},${a})`; }
function hexA(hex, a) { return rgba(hexToRgb(hex), a); }
const TRACK = 'rgba(255,255,255,0.08)';

// ───────────────────────── Тиры (вердикты) ─────────────────────────
// Повторяет lib/models/vibe_tier.dart. 8 тиров покрывают 0..100 без пропусков.
const TIERS = [
  { min: 0,  max: 12,  label: 'Труп',            emoji: '💀', caption: 'Ни пульса, ни плейлиста, ни смысла. Расходимся.' },
  { min: 13, max: 27,  label: 'Так себе',        emoji: '😐', caption: 'Вайб формально присутствует. Юридически. Еле-еле.' },
  { min: 28, max: 42,  label: 'Что-то зреет',    emoji: '👀', caption: 'Что-то назревает, но зал ещё не определился.' },
  { min: 43, max: 57,  label: 'Разогрев',        emoji: '🔥', caption: 'Лёд тронулся, снеки разобрали, первый смельчак на танцполе.' },
  { min: 58, max: 72,  label: 'Понеслась',       emoji: '✨', caption: 'Вайб вошёл в чат и привёл с собой друзей.' },
  { min: 73, max: 86,  label: 'Жара',            emoji: '🎉', caption: 'Незнакомцы уже лучшие друзья. Кто-то дорвался до аукса.' },
  { min: 87, max: 95,  label: 'Главный герой',   emoji: '🕺', caption: 'Зал твой, харизма зашкаливает, плейлист — топ.' },
  { min: 96, max: 100, label: 'Идеальный вайб',  emoji: '👑', caption: 'Пик достигнут. Об этой вечеринке будут слагать легенды. Зуб даю.' },
];
// Конфетти только для по-настоящему жарких результатов.
function tierCelebrates(tier) { return tier.min >= 73; }
// Верхний тир получает кислотно-жёлтую искру в конфетти.
function tierIsPeak(tier) { return tier.min >= 96; }
function tierForScore(score) {
  for (const t of TIERS) { if (score <= t.max) return t; }
  return TIERS[TIERS.length - 1];
}

// ───────────────────────── Движок вайба ─────────────────────────
// Повторяет lib/services/vibe_engine.dart.
const MIN_COEF = 0.25;
const MAX_COEF = 1.85;

// Чистое вычисление (тестируется с инъекцией rand и уровня батареи).
//   rand — функция () → [0,1). По умолчанию Math.random.
function computeScore(batteryLevel, rand) {
  const r = rand || Math.random;
  const safe = clamp(batteryLevel, 1, 100);
  const coefficient = MIN_COEF + r() * (MAX_COEF - MIN_COEF);
  const raw = safe * coefficient;
  const score = clamp(Math.round(raw), 1, 100);
  return { score, batteryLevel, coefficient };
}

// Чтение реальной батареи в браузере. Battery Status API есть в Chrome/Android,
// но НЕ в Safari/Firefox — там (и при отказе) откатываемся на «здоровый телефон»
// 60–100, чтобы вечеринка не останавливалась (как fallback в нативном движке).
async function readBattery() {
  try {
    if (typeof navigator !== 'undefined' && navigator.getBattery) {
      const b = await navigator.getBattery();
      const level = clamp(Math.round((b.level || 0) * 100), 0, 100);
      return { level, charging: !!b.charging, real: true };
    }
  } catch (_) { /* отказ платформы — на фолбэк */ }
  return { level: 60 + Math.floor(Math.random() * 41), charging: false, real: false };
}

async function measure() {
  const bat = await readBattery();
  return computeScore(bat.level, Math.random);
}

// ───────────────────────── Кривые анимации ─────────────────────────
// Эквиваленты Flutter Curves.
function decelerate(t) { const u = 1 - t; return 1 - u * u; }     // Curves.decelerate
function elasticOut(t) {                                           // Curves.elasticOut (period 0.4)
  const period = 0.4, s = period / 4;
  return Math.pow(2, -10 * t) * Math.sin((t - s) * (2 * Math.PI) / period) + 1;
}
// Решатель кубической кривой Безье (для easeIn/easeInOut), как у Flutter Cubic.
function cubicBezier(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const sx = (t) => ((ax * t + bx) * t + cx) * t;
  const sy = (t) => ((ay * t + by) * t + cy) * t;
  const dx = (t) => (3 * ax * t + 2 * bx) * t + cx;
  return (x) => {
    let t = x;
    for (let i = 0; i < 8; i++) { const e = sx(t) - x; if (Math.abs(e) < 1e-6) break; const d = dx(t); if (Math.abs(d) < 1e-6) break; t -= e / d; }
    return sy(clamp(t, 0, 1));
  };
}
const easeIn = cubicBezier(0.42, 0, 1, 1);
const easeInOut = cubicBezier(0.42, 0, 0.58, 1);

// Позиция стрелки/заливки (0..1) по «сырому» прогрессу контроллера v (0..1).
// TweenSequence: 55% — разгон с замедлением до overshoot, 45% — упругий доводчик
// до target (повторяет _measureVibe в vibe_home_screen.dart).
function fractionAt(v, overshoot, target) {
  if (v <= 0.55) { const lt = v / 0.55; return overshoot * decelerate(lt); }
  const lt = (v - 0.55) / 0.45;
  return overshoot + (target - overshoot) * elasticOut(lt);
}
// Горизонтальное дрожание иглы в окне 0.80..0.96 («ещё измеряю» тремор).
function jitterAt(v, amp) {
  const START = 0.80, END = 0.96;
  if (v < START || v > END) return 0;
  const lt = (v - START) / (END - START);
  return Math.sin(lt * Math.PI * 8) * amp * (1 - lt);
}

// Цвета конфетти: базовые неоны + живой цвет результата (+ кислота на пике).
function confettiColors(score) {
  const base = [NEON_CYAN, NEON_MAGENTA, NEON_VIOLET, '#FFFFFF'];
  if (score != null) {
    const c = scoreColor(score / 100);
    base.unshift(`rgb(${c.r},${c.g},${c.b})`);
    if (tierIsPeak(tierForScore(score))) base.push(ACID);
  }
  return base;
}

// ───────────────────────── Стили измерителя ─────────────────────────
// ~40 стилей (как enum VibeMeterStyle в lib/widgets/vibe_meters.dart). Выбираются
// случайно при каждом замере, чтобы это был не всегда один спидометр.
const STYLES = [
  'gauge', 'ring', 'segments', 'orb', 'comet', 'bars', 'dualArc', 'dashRing',
  'dotsRing', 'spiral', 'radar', 'pie', 'concentric', 'clock', 'ferris',
  'roulette', 'starburst', 'petals', 'gear', 'vinyl', 'compass', 'progressBar',
  'liquidFill', 'battery', 'thermometer', 'signal', 'ladder', 'waveform',
  'helix', 'stairs', 'bottle', 'slot', 'dice', 'dartboard', 'fireworks',
  'heartbeat', 'flame', 'lightning', 'balloon', 'rocket',
];
// Где рисовать большое «%»: у спидометра — в нижнем разрыве, у линейных — внизу,
// иначе по центру. (numberAlignY из VibeMeterStyleX, диапазон -1..1.)
const LINEAR_BOTTOM = new Set(['bars', 'battery', 'thermometer', 'signal', 'ladder',
  'waveform', 'stairs', 'progressBar', 'liquidFill', 'flame', 'helix']);
function numberAlignY(style) {
  if (style === 'gauge') return 0.42;
  if (LINEAR_BOTTOM.has(style)) return 0.82;
  return 0.0;
}

const TWO_PI = 2 * Math.PI;
function pol(cx, cy, a, r) { return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; }

// ───────────────────────── Рендер на Canvas ─────────────────────────
// (В Node-тестах не исполняется — там проверяется только чистая логика выше.)

function drawMeter(ctx, w, h, style, f, g) {
  ctx.clearRect(0, 0, w, h);
  if (style === 'gauge') { drawGauge(ctx, w, h, f, g); return; }

  const cx = w / 2, cy = h / 2, r = w / 2 - 16;
  const live = scoreColor(f);
  const liveCss = `rgb(${live.r},${live.g},${live.b})`;
  const rect = { cx, cy, r };

  // Хелперы рисования (повторяют Paint/Canvas нативного painter'а).
  const aStroke = (cx_, cy_, rr, start, sweep, color, width, cap, blur) =>
    arcStroke(ctx, cx_, cy_, rr, start, sweep, color, width, cap || 'round', blur || 0);
  const aFill = (start, sweep, color) => arcFill(ctx, cx, cy, r, start, sweep, color);
  const cFill = (x, y, rr, color) => { ctx.beginPath(); ctx.fillStyle = color; ctx.arc(x, y, Math.max(0, rr), 0, TWO_PI); ctx.fill(); };
  const cStroke = (x, y, rr, color, width) => { ctx.beginPath(); ctx.lineWidth = width; ctx.strokeStyle = color; ctx.arc(x, y, Math.max(0, rr), 0, TWO_PI); ctx.stroke(); };
  const line = (x1, y1, x2, y2, color, width, cap, blur) => strokeLine(ctx, x1, y1, x2, y2, color, width, cap || 'round', blur || 0);

  switch (style) {
    case 'ring':
      cStroke(cx, cy, r, TRACK, 20);
      aStroke(cx, cy, r, -Math.PI / 2, f * TWO_PI, rgba(live, 0.4 + 0.4 * g), 20, 'round', 12);
      aStroke(cx, cy, r, -Math.PI / 2, f * TWO_PI, liveCss, 20);
      break;

    case 'segments': {
      const n = 22, st = 150 * Math.PI / 180, sw = 240 * Math.PI / 180;
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        aStroke(cx, cy, r, st + i * sw / n + sw / n * 0.12, sw / n * 0.76,
          t <= f ? scoreColorCss(t) : TRACK, 22, 'butt');
      }
      break;
    }

    case 'orb': {
      for (let i = 3; i >= 1; i--) cFill(cx, cy, r * (0.45 + 0.18 * i), rgba(live, 0.06 * i * (0.6 + 0.4 * g)));
      const rr = r * (0.30 + 0.55 * f);
      blurred(ctx, 22, () => cFill(cx, cy, rr, rgba(live, 0.6)));
      cFill(cx, cy, rr, liveCss);
      break;
    }

    case 'comet': {
      cStroke(cx, cy, r * 0.82, TRACK, 3);
      const head = -Math.PI / 2 + f * 4 * TWO_PI;
      for (let k = 14; k >= 0; k--) {
        const t = 1 - k / 14;
        const [x, y] = pol(cx, cy, head - k * 0.1, r * 0.82);
        cFill(x, y, 4 + 10 * t, rgba(live, 0.5 * t));
      }
      const [hx, hy] = pol(cx, cy, head, r * 0.82);
      cFill(hx, hy, 13, '#FFFFFF');
      break;
    }

    case 'bars': columns(ctx, w, h, f, liveCss); break;

    case 'dualArc':
      aStroke(cx, cy, r, -Math.PI / 2, f * TWO_PI, NEON_CYAN, 16);
      aStroke(cx, cy, r - 26, Math.PI / 2, -f * TWO_PI, NEON_MAGENTA, 16);
      break;

    case 'dashRing': {
      const n = 40;
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + i / n * TWO_PI;
        aStroke(cx, cy, r, a, TWO_PI / n * 0.55, i / n <= f ? liveCss : TRACK, 18, 'butt');
      }
      break;
    }

    case 'dotsRing': {
      const n = 24;
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + i / n * TWO_PI;
        const on = i / n <= f;
        const [x, y] = pol(cx, cy, a, r);
        cFill(x, y, on ? 10 : 6, on ? scoreColorCss(i / n) : TRACK);
      }
      break;
    }

    case 'spiral': {
      ctx.beginPath(); ctx.lineWidth = 8; ctx.lineCap = 'round'; ctx.strokeStyle = liveCss;
      let first = true;
      for (let t = 0; t <= f; t += 0.01) {
        const a = -Math.PI / 2 + t * 5 * TWO_PI;
        const [x, y] = pol(cx, cy, a, r * t);
        first ? (ctx.moveTo(x, y), first = false) : ctx.lineTo(x, y);
      }
      ctx.stroke();
      break;
    }

    case 'radar': {
      cStroke(cx, cy, r, TRACK, 2);
      cStroke(cx, cy, r * 0.6, TRACK, 2);
      const a = -Math.PI / 2 + f * 3 * TWO_PI;
      const [ex, ey] = pol(cx, cy, a, r);
      line(cx, cy, ex, ey, liveCss, 5);
      const [bx, by] = pol(cx, cy, a, r * 0.7);
      cFill(bx, by, 9, liveCss);
      break;
    }

    case 'pie':
      cFill(cx, cy, r, TRACK);
      aFill(-Math.PI / 2, f * TWO_PI, liveCss);
      break;

    case 'concentric':
      for (let i = 0; i < 4; i++) {
        const rr = r * (1 - i * 0.22);
        cStroke(cx, cy, rr, TRACK, 12);
        aStroke(cx, cy, rr, -Math.PI / 2, clamp(f * (1 + i * 0.3), 0, 1) * TWO_PI, scoreColorCss((i + 1) / 4), 12);
      }
      break;

    case 'clock': {
      cStroke(cx, cy, r, TRACK, 4);
      const [hx, hy] = pol(cx, cy, -Math.PI / 2 + f * 12 * TWO_PI, r * 0.55);
      line(cx, cy, hx, hy, '#FFFFFF', 8);
      const [mx, my] = pol(cx, cy, -Math.PI / 2 + f * TWO_PI, r * 0.85);
      line(cx, cy, mx, my, liveCss, 6);
      cFill(cx, cy, 10, liveCss);
      break;
    }

    case 'ferris': {
      const rot = f * 3 * TWO_PI;
      cStroke(cx, cy, r, TRACK, 4);
      for (let i = 0; i < 8; i++) {
        const [ox, oy] = pol(cx, cy, rot + i / 8 * TWO_PI, r);
        line(cx, cy, ox, oy, TRACK, 2);
        cFill(ox, oy, 14, scoreColorCss(i / 8));
      }
      cFill(cx, cy, 12, '#FFFFFF');
      break;
    }

    case 'roulette': {
      const rot = f * 5 * TWO_PI;
      for (let i = 0; i < 12; i++) {
        const a = rot + i / 12 * TWO_PI;
        aFill(a, TWO_PI / 12, (i % 2 === 0 ? rgba(live, 0.85) : hexA(NEON_VIOLET, 0.85)));
      }
      cFill(cx, cy, r * 0.45, '#15111F');
      const [bx, by] = pol(cx, cy, -Math.PI / 2, r * 0.8);
      cFill(bx, by, 12, '#FFFFFF');
      break;
    }

    case 'starburst':
      for (let i = 0; i < 16; i++) {
        const a = i / 16 * TWO_PI;
        const [x1, y1] = pol(cx, cy, a, r * 0.2);
        const [x2, y2] = pol(cx, cy, a, r * (0.3 + 0.7 * f));
        line(x1, y1, x2, y2, scoreColorCss(f), 6);
      }
      cFill(cx, cy, r * 0.18, liveCss);
      break;

    case 'petals':
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * TWO_PI;
        const [ox, oy] = pol(cx, cy, a, r * 0.5 * f);
        cFill(ox, oy, r * 0.28 * f, rgba(live, 0.55));
      }
      cFill(cx, cy, r * 0.16, '#FFFFFF');
      break;

    case 'gear': {
      const rot = f * 4 * TWO_PI, teeth = 12;
      ctx.beginPath(); ctx.fillStyle = liveCss;
      for (let i = 0; i < teeth * 2; i++) {
        const a = rot + i / (teeth * 2) * TWO_PI;
        const [x, y] = pol(cx, cy, a, i % 2 === 0 ? r : r * 0.82);
        i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.closePath(); ctx.fill();
      cFill(cx, cy, r * 0.3, '#15111F');
      break;
    }

    case 'vinyl': {
      const rot = f * 6 * TWO_PI;
      cFill(cx, cy, r, '#111016');
      for (let i = 1; i <= 5; i++) cStroke(cx, cy, r * (i / 6), TRACK, 1);
      cFill(cx, cy, r * 0.28, liveCss);
      const [dx, dy] = pol(cx, cy, rot, r * 0.14);
      cFill(dx, dy, 7, '#FFFFFF');
      break;
    }

    case 'compass': {
      cStroke(cx, cy, r, TRACK, 4);
      const a = -Math.PI / 2 + f * 2 * TWO_PI;
      const [tx, ty] = pol(cx, cy, a, r * 0.85);
      const [lx, ly] = pol(cx, cy, a + 2.4, r * 0.2);
      const [rx, ry] = pol(cx, cy, a - 2.4, r * 0.2);
      ctx.beginPath(); ctx.fillStyle = liveCss;
      ctx.moveTo(tx, ty); ctx.lineTo(lx, ly); ctx.lineTo(rx, ry); ctx.closePath(); ctx.fill();
      cFill(cx, cy, 8, '#FFFFFF');
      break;
    }

    case 'progressBar': hBar(ctx, w, h, f, liveCss); break;

    case 'liquidFill': {
      const top = h * (1 - f);
      cStroke(cx, cy, r, TRACK, 3);
      ctx.save();
      ctx.beginPath(); ctx.ellipse(cx, cy, r, r, 0, 0, TWO_PI); ctx.clip();
      ctx.fillStyle = rgba(live, 0.8);
      ctx.fillRect(0, top, w, h - top);
      ctx.restore();
      break;
    }

    case 'battery': {
      const bw = r * 1.6, bh = r * 0.9;
      const bx = cx - bw / 2, by = cy - bh / 2;
      ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 8;
      roundRect(ctx, bx, by, bw, bh, 16); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.fillRect(bx + bw, cy - 18, 14, 36);
      ctx.fillStyle = liveCss;
      roundRect(ctx, bx + 10, by + 10, (bw - 20) * f, bh - 20, 8); ctx.fill();
      break;
    }

    case 'thermometer': {
      const x = cx;
      line(x, h * 0.15, x, h * 0.8, TRACK, 26);
      line(x, h * 0.8, x, h * (0.8 - 0.65 * f), liveCss, 22);
      cFill(x, h * 0.82, 34, liveCss);
      break;
    }

    case 'signal':
      for (let i = 0; i < 5; i++) {
        const bh = h * (0.2 + i * 0.12);
        const x = w * (0.2 + i * 0.15);
        ctx.fillStyle = (i / 5 <= f) ? liveCss : TRACK;
        roundRect(ctx, x, cy + r - bh, w * 0.08, bh, 6); ctx.fill();
      }
      break;

    case 'ladder': {
      const n = 10;
      for (let i = 0; i < n; i++) {
        const y = h * (0.85 - i / n * 0.7);
        line(w * 0.3, y, w * 0.7, y, (i / n <= f) ? scoreColorCss(i / n) : TRACK, 10);
      }
      break;
    }

    case 'waveform': {
      ctx.beginPath(); ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.strokeStyle = liveCss;
      let first = true;
      for (let x = 0; x <= w; x += 6) {
        const amp = h * 0.3 * f * Math.sin(x / w * Math.PI * 6 + f * 10);
        const y = cy + amp;
        first ? (ctx.moveTo(x, y), first = false) : ctx.lineTo(x, y);
      }
      ctx.stroke();
      break;
    }

    case 'helix':
      for (let s = 0; s < 2; s++) {
        ctx.beginPath(); ctx.lineWidth = 5; ctx.lineCap = 'round';
        ctx.strokeStyle = s === 0 ? NEON_CYAN : NEON_MAGENTA;
        let first = true;
        for (let y = 0; y <= h; y += 8) {
          const x = cx + w * 0.3 * f * Math.sin(y / 40 + f * 6 + s * Math.PI);
          first ? (ctx.moveTo(x, y), first = false) : ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      break;

    case 'stairs': {
      const n = 6;
      for (let i = 0; i < n; i++) {
        if (i / n > f) break;
        const x = w * (0.15 + i * 0.12), y = h * (0.8 - i * 0.1);
        ctx.fillStyle = scoreColorCss(i / n);
        ctx.fillRect(x, y, w * 0.12, h * 0.1);
      }
      break;
    }

    case 'bottle': {
      const a = -Math.PI / 2 + f * 5 * TWO_PI;
      cStroke(cx, cy, r, TRACK, 3);
      const [ex, ey] = pol(cx, cy, a, r * 0.8);
      line(cx, cy, ex, ey, liveCss, 16);
      cFill(ex, ey, 18, liveCss);
      const [dx, dy] = pol(cx, cy, a + Math.PI, r * 0.35);
      cFill(dx, dy, 26, liveCss);
      break;
    }

    case 'slot':
      for (let col = 0; col < 3; col++) {
        const x = w * (0.25 + col * 0.25);
        const digit = ((Math.floor(f * 30 + col * 3)) + (f >= 1 ? 0 : col)) % 10;
        drawDigit(ctx, x, cy, digit, scoreColorCss(f), r * 0.5);
      }
      break;

    case 'dice': {
      const rot = f * 4 * TWO_PI;
      ctx.save();
      ctx.translate(cx, cy); ctx.rotate(rot);
      ctx.fillStyle = '#FFFFFF';
      roundRect(ctx, -r / 2, -r / 2, r, r, 18); ctx.fill();
      const pips = 1 + clamp(Math.floor(f * 6), 0, 5);
      ctx.fillStyle = liveCss;
      for (let i = 0; i < pips; i++) {
        const px = (i % 2 === 0 ? -1 : 1) * r * 0.22;
        const py = (i < 2 ? -1 : (i < 4 ? 0 : 1)) * r * 0.22;
        ctx.beginPath(); ctx.arc(px, py, r * 0.07, 0, TWO_PI); ctx.fill();
      }
      ctx.restore();
      break;
    }

    case 'dartboard': {
      for (let i = 5; i >= 1; i--) cFill(cx, cy, r * i / 5, (i % 2 === 0 ? rgba(live, 0.7) : hexA(NEON_VIOLET, 0.7)));
      const a = f * 6 * TWO_PI;
      const [dx, dy] = pol(cx, cy, a, r * (1 - f));
      cFill(dx, dy, 12, '#FFFFFF');
      break;
    }

    case 'fireworks': {
      const rays = 18;
      for (let i = 0; i < rays; i++) {
        const a = i / rays * TWO_PI;
        const [ox, oy] = pol(cx, cy, a, r * f);
        line(cx, cy, ox, oy, rgba(scoreColor(f), 0.4 + 0.5 * g), 3);
        cFill(ox, oy, 6 * f, '#FFFFFF');
      }
      break;
    }

    case 'heartbeat': {
      const bx = w * (0.2 + 0.6 * f);
      ctx.beginPath(); ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.strokeStyle = liveCss;
      ctx.moveTo(0, cy);
      ctx.lineTo(bx - 40, cy);
      ctx.lineTo(bx - 20, cy - r * 0.5 * f);
      ctx.lineTo(bx, cy + r * 0.5 * f);
      ctx.lineTo(bx + 20, cy);
      ctx.lineTo(w, cy);
      ctx.stroke();
      break;
    }

    case 'flame': {
      const fh = h * 0.7 * f;
      const path = () => {
        ctx.beginPath();
        ctx.moveTo(cx, h * 0.85 - fh);
        ctx.quadraticCurveTo(cx + r * 0.5, h * 0.85 - fh * 0.4, cx, h * 0.85);
        ctx.quadraticCurveTo(cx - r * 0.5, h * 0.85 - fh * 0.4, cx, h * 0.85 - fh);
        ctx.closePath(); ctx.fillStyle = liveCss; ctx.fill();
      };
      blurred(ctx, 6 + 8 * g, path);
      path();
      break;
    }

    case 'lightning': {
      ctx.beginPath(); ctx.moveTo(cx, h * 0.12);
      let y = h * 0.12, left = true;
      while (y < h * 0.12 + (h * 0.76) * f) {
        y += h * 0.12;
        ctx.lineTo(cx + (left ? -1 : 1) * r * 0.35, y);
        left = !left;
      }
      ctx.lineCap = 'round';
      ctx.save(); ctx.filter = 'blur(8px)'; ctx.lineWidth = 8; ctx.strokeStyle = liveCss; ctx.stroke(); ctx.restore();
      ctx.lineWidth = 4; ctx.strokeStyle = '#FFFFFF'; ctx.stroke();
      break;
    }

    case 'balloon': {
      const rr = r * (0.25 + 0.6 * f);
      line(cx, cy + rr, cx, h * 0.92, TRACK, 2);
      cFill(cx, cy, rr, rgba(live, 0.9));
      cFill(cx - rr * 0.3, cy - rr * 0.3, rr * 0.18, 'rgba(255,255,255,0.5)');
      break;
    }

    case 'rocket': {
      const y = h * (0.85 - 0.7 * f);
      line(cx, y + r * 0.5, cx, y + r * 0.5 + 60 * f, scoreColorCss(f), 14, 'round', 10);
      ctx.beginPath(); ctx.fillStyle = '#FFFFFF';
      ctx.moveTo(cx, y - r * 0.5);
      ctx.lineTo(cx + r * 0.22, y);
      ctx.lineTo(cx + r * 0.22, y + r * 0.4);
      ctx.lineTo(cx - r * 0.22, y + r * 0.4);
      ctx.lineTo(cx - r * 0.22, y);
      ctx.closePath(); ctx.fill();
      cFill(cx, y, 10, liveCss);
      break;
    }
  }
}

// Спидометр-герой (повторяет lib/widgets/vibe_gauge.dart).
const GAUGE_START = 150 * Math.PI / 180;   // нижний-левый
const GAUGE_SWEEP = 240 * Math.PI / 180;   // 240°, разрыв снизу
function drawGauge(ctx, w, h, f, g) {
  const STROKE = 18;
  const cx = w / 2, cy = h / 2;
  const r = w / 2 - STROKE / 2 - 6;
  const live = scoreColor(f);
  const liveCss = `rgb(${live.r},${live.g},${live.b})`;

  // Подложка-вуаль.
  const wash = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 0.96);
  wash.addColorStop(0, BG_ELEVATED);
  wash.addColorStop(1, hexA(BG_ELEVATED, 0));
  ctx.fillStyle = wash;
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.96, 0, TWO_PI); ctx.fill();

  // Фоновая дорожка.
  arcStroke(ctx, cx, cy, r, GAUGE_START, GAUGE_SWEEP, 'rgba(255,255,255,0.08)', STROKE, 'round', 0);

  // Засечки и подписи.
  for (const t of [0, 0.25, 0.5, 0.75, 1.0]) {
    const a = GAUGE_START + GAUGE_SWEEP * t;
    const dir = [Math.cos(a), Math.sin(a)];
    const ox = cx + dir[0] * (r - STROKE / 2 - 4), oy = cy + dir[1] * (r - STROKE / 2 - 4);
    const ix = cx + dir[0] * (r - STROKE / 2 - 14), iy = cy + dir[1] * (r - STROKE / 2 - 14);
    strokeLine(ctx, ix, iy, ox, oy, 'rgba(255,255,255,0.18)', 2, 'round', 0);
  }
  gaugeLabel(ctx, cx, cy, r, 0.02, 'тухло');
  gaugeLabel(ctx, cx, cy, r, 0.98, 'жара');

  if (f > 0.001) {
    const sweep = GAUGE_SWEEP * f;
    // Размытый glow-проход под чёткой заливкой.
    arcStroke(ctx, cx, cy, r, GAUGE_START, sweep, rgba(live, 0.35 + 0.45 * g), STROKE, 'round', 16);
    // Чёткая градиентная заливка (конический градиент по дуге 240°).
    let grad = null;
    if (ctx.createConicGradient) {
      try {
        grad = ctx.createConicGradient(GAUGE_START, cx, cy);
        for (let i = 0; i < RAMP_COLORS.length; i++) grad.addColorStop(RAMP_STOPS[i] * (240 / 360), RAMP_COLORS[i]);
      } catch (_) { grad = null; }
    }
    arcStroke(ctx, cx, cy, r, GAUGE_START, sweep, grad || liveCss, STROKE, 'round', 0);
  }

  // Игла + втулка.
  const a = GAUGE_START + GAUGE_SWEEP * f;
  const dir = [Math.cos(a), Math.sin(a)];
  const perp = [-Math.sin(a), Math.cos(a)];
  const tip = [cx + dir[0] * r * 0.88, cy + dir[1] * r * 0.88];
  const tail = [cx - dir[0] * r * 0.14, cy - dir[1] * r * 0.14];
  const bl = [cx + perp[0] * 5.5, cy + perp[1] * 5.5];
  const br = [cx - perp[0] * 5.5, cy - perp[1] * 5.5];
  const needle = () => { ctx.beginPath(); ctx.moveTo(tip[0], tip[1]); ctx.lineTo(bl[0], bl[1]); ctx.lineTo(tail[0], tail[1]); ctx.lineTo(br[0], br[1]); ctx.closePath(); };
  blurred(ctx, 10, () => { needle(); ctx.fillStyle = rgba(live, 0.45 + 0.4 * g); ctx.fill(); });
  needle(); ctx.fillStyle = '#FFFFFF'; ctx.fill();

  const knobR = r * 0.09;
  blurred(ctx, 12, () => { ctx.beginPath(); ctx.arc(cx, cy, knobR * 1.6, 0, TWO_PI); ctx.fillStyle = rgba(live, 0.5 * (0.6 + 0.4 * g)); ctx.fill(); });
  ctx.beginPath(); ctx.arc(cx, cy, knobR, 0, TWO_PI); ctx.fillStyle = '#FFFFFF'; ctx.fill();
  ctx.beginPath(); ctx.arc(cx, cy, knobR, 0, TWO_PI); ctx.lineWidth = 3; ctx.strokeStyle = liveCss; ctx.stroke();
}

function gaugeLabel(ctx, cx, cy, r, t, text) {
  const a = GAUGE_START + GAUGE_SWEEP * t;
  const x = cx + Math.cos(a) * (r - 38), y = cy + Math.sin(a) * (r - 38);
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.font = '600 12px ' + SYS_FONT;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
  ctx.restore();
}

// ───────── низкоуровневые помощники Canvas ─────────
const SYS_FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
function blurred(ctx, px, fn) { ctx.save(); ctx.filter = 'blur(' + px + 'px)'; fn(); ctx.restore(); }
function arcStroke(ctx, cx, cy, r, start, sweep, color, width, cap, blur) {
  ctx.save();
  if (blur) ctx.filter = 'blur(' + blur + 'px)';
  ctx.beginPath(); ctx.lineWidth = width; ctx.lineCap = cap; ctx.strokeStyle = color;
  ctx.arc(cx, cy, Math.max(0, r), start, start + sweep, sweep < 0);
  ctx.stroke();
  ctx.restore();
}
function arcFill(ctx, cx, cy, r, start, sweep, color) {
  ctx.beginPath(); ctx.fillStyle = color;
  ctx.moveTo(cx, cy);
  ctx.arc(cx, cy, Math.max(0, r), start, start + sweep, sweep < 0);
  ctx.closePath(); ctx.fill();
}
function strokeLine(ctx, x1, y1, x2, y2, color, width, cap, blur) {
  ctx.save();
  if (blur) ctx.filter = 'blur(' + blur + 'px)';
  ctx.beginPath(); ctx.lineWidth = width; ctx.lineCap = cap; ctx.strokeStyle = color;
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.restore();
}
function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}
function columns(ctx, w, h, f, liveCss) {
  const n = 7, slot = w / n, bw = slot * 0.5, cy = h / 2, maxH = h * 0.78;
  ctx.fillStyle = liveCss;
  for (let i = 0; i < n; i++) {
    const ph = Math.sin(f * Math.PI * 3 + i * 0.9) * 0.5 + 0.5;
    const bh = maxH * (0.12 + 0.88 * f * (0.45 + 0.55 * ph));
    roundRect(ctx, slot * i + (slot - bw) / 2, cy - bh / 2, bw, bh, bw / 2); ctx.fill();
  }
}
function hBar(ctx, w, h, f, liveCss) {
  const y = h / 2, hh = 34, bw = w * 0.8, x = (w - bw) / 2;
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  roundRect(ctx, x, y - hh / 2, bw, hh, hh / 2); ctx.fill();
  ctx.fillStyle = liveCss;
  roundRect(ctx, x, y - hh / 2, bw * f, hh, hh / 2); ctx.fill();
}
function drawDigit(ctx, x, y, d, color, size) {
  ctx.save();
  ctx.fillStyle = color; ctx.font = '800 ' + size + 'px ' + SYS_FONT;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(d), x, y);
  ctx.restore();
}

// ───────────────────────── Фоновые орбы ─────────────────────────
// Повторяет lib/widgets/ambient_background.dart. Мягкие радиальные градиенты
// (без тяжёлого blur-фильтра — градиент сам по себе достаточно размыт).
function drawAmbient(ctx, w, h, t, intensity) {
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = BG_BASE;
  ctx.fillRect(0, 0, w, h);
  const twoPi = TWO_PI;
  orb(ctx, w, h, 0.22, 0.28, 0.06, 0.05, t * twoPi, w * 0.55, ORB_VIOLET, 0.28, intensity);
  orb(ctx, w, h, 0.82, 0.30, 0.05, 0.07, t * twoPi + 2.1, w * 0.50, ORB_MAGENTA, 0.22, intensity);
  orb(ctx, w, h, 0.55, 0.85, 0.07, 0.04, t * twoPi + 4.0, w * 0.60, ORB_CYAN, 0.18, intensity);
}
function orb(ctx, w, h, bx, by, wx, wy, phase, radius, hex, alpha, intensity) {
  const dx = (bx + wx * Math.cos(phase)) * w;
  const dy = (by + wy * Math.sin(phase)) * h;
  const a = clamp(alpha * (0.7 + 0.6 * intensity), 0, 1);
  const grad = ctx.createRadialGradient(dx, dy, 0, dx, dy, radius);
  grad.addColorStop(0, hexA(hex, a));
  grad.addColorStop(1, hexA(hex, 0));
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(dx, dy, radius, 0, TWO_PI); ctx.fill();
}

// ───────────────────────── Конфетти ─────────────────────────
function Confetti(canvas) {
  const ctx = canvas.getContext('2d');
  let parts = [], raf = 0, w = 0, hh = 0, dpr = 1;
  function size() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = canvas.clientWidth; hh = canvas.clientHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(hh * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function burst(colors) {
    size();
    const cx = w / 2, n = 30;
    for (let i = 0; i < n; i++) {
      const ang = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.6;
      const sp = 8 + Math.random() * 17;             // min/max blast force 8..25
      parts.push({
        x: cx + (Math.random() - 0.5) * 40, y: 8,
        vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
        rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.4,
        s: 6 + Math.random() * 6, life: 0, max: 90 + Math.random() * 40,
        color: colors[i % colors.length],
      });
    }
    if (!raf) loop();
  }
  function loop() {
    ctx.clearRect(0, 0, w, hh);
    for (const p of parts) {
      p.vy += 0.25 * 0.9;                            // gravity 0.25
      p.x += p.vx; p.y += p.vy; p.rot += p.vr; p.life++;
      const alpha = Math.max(0, 1 - p.life / p.max);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * 0.6);
      ctx.restore();
    }
    parts = parts.filter((p) => p.life < p.max && p.y < hh + 40);
    raf = parts.length ? requestAnimationFrame(loop) : 0;
    if (!raf) ctx.clearRect(0, 0, w, hh);
  }
  return { burst };
}

// ───────────────────────── Гаптика (best-effort) ─────────────────────────
function vibrate(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (_) {} }

// ───────────────────────── Состояние и сборка экрана ─────────────────────────
const S = {
  phase: 'idle',            // idle | measuring | result
  result: null,             // {score, batteryLevel, coefficient}
  style: 'gauge',
  target: 0, overshoot: 0, jitterAmp: 7, duration: 3000,
  measureStart: 0, lastTick: -1,
  el: {},                   // ссылки на DOM
  meterCtx: null, ambientCtx: null,
  meterW: 0, meterH: 0, ambW: 0, ambH: 0,
  confetti: null,
};

function el(tag, props, children) {
  const e = document.createElement(tag);
  if (props) for (const k in props) {
    if (k === 'class') e.className = props[k];
    else if (k === 'text') e.textContent = props[k];
    else e.setAttribute(k, props[k]);
  }
  if (children) for (const c of children) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  return e;
}

function buildUI() {
  const root = document.getElementById('root');
  root.textContent = '';

  const ambient = el('canvas', { id: 'ambient' });
  const confetti = el('canvas', { id: 'confetti' });

  // Вордмарк «ВайбОметр» (О — неоновый циан).
  const wordmark = el('div', { class: 'wordmark' }, [
    document.createTextNode('Вайб'),
    el('span', { class: 'accent', text: 'О' }),
    document.createTextNode('метр'),
  ]);

  const meter = el('canvas', { id: 'meter' });
  const numBacking = el('div', { class: 'num-backing' });
  const num = el('div', { class: 'num idle' }, [el('span', { class: 'digits', text: '—' })]);
  const gaugeWrap = el('div', { class: 'gauge-wrap' }, [meter, numBacking, num]);
  const meterZone = el('div', { class: 'meter-zone' }, [gaugeWrap]);

  const verdictZone = el('div', { class: 'verdict-zone' });

  const btn = el('button', { class: 'vibe-btn', text: 'Замерить вайб' });
  btn.addEventListener('click', measureVibe);

  const app = el('div', { class: 'app' }, [wordmark, meterZone, verdictZone, btn]);
  root.appendChild(ambient);
  root.appendChild(app);
  root.appendChild(confetti);

  S.el = { meter, num, numBacking, gaugeWrap, verdictZone, btn };
  S.meterCtx = meter.getContext('2d');
  S.ambientCtx = ambient.getContext('2d');
  S.confetti = Confetti(confetti);

  renderVerdict();
  positionNumber();
  resize();
}

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  // Спидометр.
  const m = S.el.meter;
  S.meterW = m.clientWidth; S.meterH = m.clientHeight;
  m.width = Math.round(S.meterW * dpr); m.height = Math.round(S.meterH * dpr);
  S.meterCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // Фон.
  const a = document.getElementById('ambient');
  S.ambW = a.clientWidth; S.ambH = a.clientHeight;
  a.width = Math.round(S.ambW * dpr); a.height = Math.round(S.ambH * dpr);
  S.ambientCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  positionNumber();
}

// Вертикальное положение «%» в квадрате (Alignment(0, ay), ay∈-1..1).
function positionNumber() {
  const ay = numberAlignY(S.style);
  const topPct = (1 + ay) / 2 * 100;
  S.el.num.style.top = topPct + '%';
  S.el.numBacking.style.top = topPct + '%';
}

// ───────────────────────── Кадровый цикл ─────────────────────────
function frame(now) {
  // Прогресс замера и «характер».
  let f = 0, g, intensity;
  if (S.phase === 'idle') {
    f = 0;
    // Дыхание свечения: 1400 ms repeat-reverse (треугольник 0..1..0) через
    // Curves.easeInOut, как _idleGlow = Tween(0.55→1.0) в нативном экране.
    const tri = 1 - Math.abs(((now / 1400) % 2) - 1);
    const idle = 0.55 + 0.45 * easeInOut(tri);
    g = idle;
    intensity = 0.40;
    // Дыхание свечения кнопки (как idle pulse нативной кнопки).
    setButtonGlow(0.35 + 0.45 * idle);
  } else {
    const v = clamp((now - S.measureStart) / S.duration, 0, 1);
    f = clamp(fractionAt(v, S.overshoot, S.target), 0, 1);
    g = 0.45 + 0.55 * easeIn(v);
    intensity = 0.40 + 0.55 * f;

    if (S.phase === 'measuring') {
      // Тики гаптики, пока стрелка идёт вверх (до 58% контроллера).
      if (v <= 0.58) {
        const idx = Math.floor(clamp(fractionAt(v, S.overshoot, S.target), 0, 1) * 10);
        if (idx !== S.lastTick) { S.lastTick = idx; vibrate(8); }
      }
      // Джиттер иглы.
      S.el.gaugeWrap.style.transform = 'translateX(' + jitterAt(v, S.jitterAmp) + 'px)';
      // Завершение.
      if (v >= 1) onMeasureComplete();
    }
  }

  drawMeter(S.meterCtx, S.meterW, S.meterH, S.style, f, clamp(g, 0, 1));
  drawAmbient(S.ambientCtx, S.ambW, S.ambH, (now / 24000) % 1, clamp(intensity, 0, 1));
  updateNumber(f);
  requestAnimationFrame(frame);
}

function setButtonGlow(glow) {
  if (S.phase === 'measuring') { S.el.btn.style.boxShadow = 'none'; return; }
  S.el.btn.style.boxShadow =
    '0 0 28px 1px ' + hexA(NEON_MAGENTA, glow) +
    ', 0 2px 28px 1px ' + hexA(NEON_CYAN, glow * 0.7);
}

function updateNumber(f) {
  const num = S.el.num;
  if (S.phase === 'idle') {
    if (!num.classList.contains('idle')) { num.classList.add('idle'); num.textContent = ''; num.appendChild(el('span', { class: 'digits', text: '—' })); }
    return;
  }
  num.classList.remove('idle');
  const live = clamp(Math.round(f * 100), 1, 100);
  if (num._live !== live) {
    num._live = live;
    num.textContent = '';
    num.appendChild(el('span', { class: 'digits', text: String(live) }));
    num.appendChild(el('span', { class: 'pct', text: '%' }));
  }
}

// ───────────────────────── Замер ─────────────────────────
async function measureVibe() {
  if (S.phase === 'measuring') return;
  vibrate(15);                                      // mediumImpact

  const result = await measure();
  S.result = result;
  S.target = clamp(result.score / 100, 0.01, 1.0);
  // Случайные длительность (3–8 c), «характер» и перелёт — каждый замер иначе.
  S.duration = 3000 + Math.floor(Math.random() * 5001);
  S.jitterAmp = 4 + Math.random() * 8;              // 4..12
  S.overshoot = clamp(S.target + (4 + Math.floor(Math.random() * 13)) / 240, 0, 1);
  // Случайный стиль измерителя.
  S.style = STYLES[Math.floor(Math.random() * STYLES.length)];
  S.lastTick = -1;
  S.measureStart = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  S.phase = 'measuring';

  positionNumber();
  S.el.btn.disabled = true;
  S.el.btn.textContent = 'Считываю атмосферу…';
  renderVerdict();
}

function onMeasureComplete() {
  S.phase = 'result';
  vibrate(40);                                      // heavyImpact
  S.el.gaugeWrap.style.transform = 'translateX(0)';
  S.el.btn.disabled = false;
  S.el.btn.textContent = 'Замерить ещё раз';
  if (S.result && S.result.score >= 73) S.confetti.burst(confettiColors(S.result.score));
  renderVerdict();
}

// Вердикт: подсказка (idle/measuring) или эмодзи+тир+подпись (result),
// с плавным кросс-фейдом (как AnimatedSwitcher).
function renderVerdict() {
  const zone = S.el.verdictZone;
  const old = zone.firstChild;
  if (old) { old.classList.add('swap'); setTimeout(() => { if (old.parentNode) old.parentNode.removeChild(old); }, 360); }

  let node;
  if (S.phase === 'idle') {
    node = el('div', { class: 'hint', text: 'Достань телефон. Замерь атмосферу.' });
  } else if (S.phase === 'measuring') {
    node = el('div', { class: 'hint measuring', text: 'Считываю атмосферу…' });
  } else {
    const r = S.result, tier = tierForScore(r.score);
    const accent = scoreColorCss(r.score / 100);
    const tierEl = el('div', { class: 'tier', text: tier.label }); tierEl.style.color = accent;
    node = el('div', { class: 'verdict' }, [
      el('div', { class: 'emoji', text: tier.emoji }),
      tierEl,
      el('div', { class: 'caption', text: tier.caption }),
    ]);
  }
  node.classList.add('swap');
  zone.appendChild(node);
  // Запуск перехода на следующем кадре.
  requestAnimationFrame(() => requestAnimationFrame(() => node.classList.remove('swap')));
}

// ───────────────────────── Запуск ─────────────────────────
function boot() {
  buildUI();
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 250));
  // Просим браузер не вытеснять данные (на будущее; сейчас приложение без хранилища).
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  requestAnimationFrame(frame);
}

// Экспорт чистых функций для Node-тестов и отладки. Безвреден в браузере.
if (typeof globalThis !== 'undefined') {
  globalThis.VibeCore = {
    clamp, hexToRgb, rgbToHsv, hsvToRgb, scoreColor, scoreColorCss,
    TIERS, tierForScore, tierCelebrates, tierIsPeak,
    MIN_COEF, MAX_COEF, computeScore,
    decelerate, elasticOut, easeIn, easeInOut, fractionAt, jitterAt,
    confettiColors, STYLES, numberAlignY, RAMP_COLORS, RAMP_STOPS,
  };
}

boot();
