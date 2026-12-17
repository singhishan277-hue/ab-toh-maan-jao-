import * as THREE from 'three';

export const HEADING_TEXT = 'For You, Keshuu';
export const QUESTION_TEXT = 'Would you like to be my rasmalaiii forever?';
export const SOFT_TEXT = "Take your time. I'm here.";
export const CELEBRATION_LINE_1 = 'Forever starts with you, Keshuu';
export const CELEBRATION_LINE_2 = 'I love you — always & forever';

export const GROUP = {
  main: 0,
  question: 1,
  yes: 2,
  no: 3,
  ambient: 4,
};

const SERIF = '"Cormorant Garamond", "Times New Roman", serif';
const SANS = '"Montserrat", Arial, sans-serif';

const MODES = {
  wide: {
    id: 'wide',
    W: 1600,
    H: 900,
    worldWidth: 18,
    centerY: 4.65,
    dotSize: 0.047,
    driftScale: 1,
    counts: { main: 3650, question: 2800, yes: 760, no: 370, ambient: 520 },
    specs: {
      main: [
        { type: 'text', text: HEADING_TEXT, x: 800, y: 166, size: 190, style: 'italic', weight: 600, family: SERIF, maxWidth: 1300 },
      ],
      question: [
        { type: 'text', text: QUESTION_TEXT, x: 800, y: 362, size: 72, style: 'normal', weight: 500, family: SERIF, maxWidth: 1420 },
      ],
      yes: [
        { type: 'button', x: 651, y: 544, w: 372, h: 108, r: 54, stroke: 4.6, label: 'YES', labelSize: 48, tracking: 6, heart: true, heartSize: 40 },
      ],
      no: [
        { type: 'button', x: 1003, y: 544, w: 248, h: 108, r: 54, stroke: 4.6, label: 'NO', labelSize: 48, tracking: 6, heart: false },
      ],
      soft: [
        { type: 'text', text: SOFT_TEXT, x: 800, y: 674, size: 54, style: 'italic', weight: 500, family: SERIF, maxWidth: 840 },
      ],
      celebrate: {
        heart: [{ type: 'heart', x: 800, y: 168, size: 128 }],
        line1: [
          { type: 'text', text: CELEBRATION_LINE_1, x: 800, y: 336, size: 138, style: 'italic', weight: 600, family: SERIF, maxWidth: 1380 },
        ],
        line2: [
          { type: 'text', text: CELEBRATION_LINE_2, x: 800, y: 480, size: 58, style: 'normal', weight: 500, family: SERIF, maxWidth: 1080 },
        ],
      },
    },
  },
  tall: {
    id: 'tall',
    W: 900,
    H: 1300,
    worldWidth: 8.6,
    centerY: 5.6,
    dotSize: 0.092,
    driftScale: 0.48,
    counts: { main: 2650, question: 2100, yes: 580, no: 290, ambient: 430 },
    specs: {
      main: [
        { type: 'text', text: 'For You,', x: 450, y: 154, size: 136, style: 'italic', weight: 600, family: SERIF, maxWidth: 800 },
        { type: 'text', text: 'Keshuu', x: 450, y: 286, size: 146, style: 'italic', weight: 600, family: SERIF, maxWidth: 800 },
      ],
      question: [
        { type: 'text', text: 'Would you like to be', x: 450, y: 452, size: 54, style: 'normal', weight: 500, family: SERIF, maxWidth: 820 },
        { type: 'text', text: 'my rasmalaiii forever?', x: 450, y: 526, size: 54, style: 'normal', weight: 500, family: SERIF, maxWidth: 820 },
      ],
      yes: [
        { type: 'button', x: 302, y: 708, w: 392, h: 116, r: 58, stroke: 5, label: 'YES', labelSize: 46, tracking: 6, heart: true, heartSize: 40 },
      ],
      no: [
        { type: 'button', x: 665, y: 708, w: 252, h: 116, r: 58, stroke: 5, label: 'NO', labelSize: 46, tracking: 6, heart: false },
      ],
      soft: [
        { type: 'text', text: 'Take your time.', x: 450, y: 832, size: 50, style: 'italic', weight: 500, family: SERIF, maxWidth: 800 },
        { type: 'text', text: "I'm here.", x: 450, y: 890, size: 50, style: 'italic', weight: 500, family: SERIF, maxWidth: 800 },
      ],
      celebrate: {
        heart: [{ type: 'heart', x: 450, y: 232, size: 112 }],
        line1: [
          { type: 'text', text: 'Forever starts', x: 450, y: 444, size: 104, style: 'italic', weight: 600, family: SERIF, maxWidth: 820 },
          { type: 'text', text: 'with you, Keshuu', x: 450, y: 552, size: 104, style: 'italic', weight: 600, family: SERIF, maxWidth: 820 },
        ],
        line2: [
          { type: 'text', text: 'I love you —', x: 450, y: 682, size: 54, style: 'normal', weight: 500, family: SERIF, maxWidth: 780 },
          { type: 'text', text: 'always & forever', x: 450, y: 748, size: 54, style: 'normal', weight: 500, family: SERIF, maxWidth: 780 },
        ],
      },
    },
  },
};

const hexToLinear = (hex) => {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
};

const PALETTE_HEX = {
  scatter: ['#a9d6ff', '#fff1cf', '#c7b8ff', '#ffe0a8', '#d7f0ff'],
  header: ['#fff7e2', '#ffe9bb', '#ffd88c', '#fffdf4', '#ffce79', '#fff0ce'],
  question: ['#fff0db', '#ffe2c8', '#fff8ee', '#ffd2bf', '#f6c9d8'],
  yes: ['#ffd48a', '#fff0d2', '#ffb6c4', '#ff9eb2', '#ffe2a8', '#ffd48a'],
  yesHeart: ['#ff7b9e', '#ff9fbb', '#ffb38c', '#ff6f95'],
  no: ['#c3e2ff', '#e2f1ff', '#a9ceff', '#d4e8ff'],
  ambient: ['#ffe7b8', '#fff1d8', '#cfe7ff', '#ffd6bd', '#d7ecff'],
  soft: ['#d6ebff', '#f0f7ff', '#c6e0ff', '#e4f1ff', '#f6ecff'],
  heart: ['#ff6f98', '#ff8fae', '#ffb4c4', '#ffd0a6', '#ff7a94'],
  celebrateMain: ['#fff7e2', '#ffe8b8', '#ffd58a', '#fffdf6', '#ffcf80', '#ffe3d4'],
  celebrateSub: ['#ffd5de', '#ffe8d0', '#ffc1cf', '#fff1e0', '#ffd9b0'],
  celebrateDust: ['#ffe3a6', '#ffb4c8', '#fff1d4', '#ffd08a', '#bfe4ff'],
};

const makePalette = (key) => PALETTE_HEX[key].map(hexToLinear);
const PALETTES = Object.fromEntries(Object.keys(PALETTE_HEX).map((key) => [key, makePalette(key)]));

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(array, rng) {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = array[i];
    array[i] = array[j];
    array[j] = tmp;
  }
  return array;
}

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function getModeForViewport(width, height) {
  return width / Math.max(1, height) < 0.82 ? 'tall' : 'wide';
}

export function getCameraConfig(aspect, modeId) {
  const safeAspect = Math.max(0.3, aspect);
  if (modeId === 'tall') {
    const fov = 42;
    const halfTan = Math.tan(THREE.MathUtils.degToRad(fov / 2));
    const z = clamp(10.1 / (2 * halfTan * safeAspect), 16.8, 36);
    return {
      fov,
      position: [0, 3.9, z],
      lookAt: [0, MODES.tall.centerY, 0],
      z,
    };
  }
  const fov = 38;
  const halfTan = Math.tan(THREE.MathUtils.degToRad(fov / 2));
  const z = clamp(Math.max(18.5, 19.0 / (2 * halfTan * safeAspect)), 18.5, 36);
  return {
    fov,
    position: [0, 3.0, z],
    lookAt: [0, MODES.wide.centerY, 0],
    z,
  };
}

export function virtualToWorld(layout, px, py, z = 0) {
  const { worldWidth, W, H, centerY } = layout;
  return [
    ((px - W / 2) / W) * worldWidth,
    centerY + ((H / 2 - py) / W) * worldWidth,
    z,
  ];
}

export function createFormationLayout(modeId) {
  const base = MODES[modeId] || MODES.wide;
  const counts = { ...base.counts };
  const ranges = {};
  let cursor = 0;
  for (const key of ['main', 'question', 'yes', 'no', 'ambient']) {
    ranges[key] = [cursor, cursor + counts[key]];
    cursor += counts[key];
  }
  const total = cursor;
  return {
    ...base,
    counts,
    ranges,
    total,
    worldHeight: (base.worldWidth * base.H) / base.W,
    worldTop: base.centerY + (base.worldWidth * base.H) / base.W / 2,
    worldBottom: base.centerY - (base.worldWidth * base.H) / base.W / 2,
    seed: modeId === 'tall' ? 90417 : 73331,
  };
}

/* ---------- mask drawing ---------- */

function fontString(item, scale = 1) {
  return `${item.style || 'normal'} ${item.weight || 500} ${item.size * scale}px ${item.family || SERIF}`;
}

function measureSpaced(ctx, text, tracking) {
  let width = 0;
  for (let i = 0; i < text.length; i++) {
    width += ctx.measureText(text[i]).width;
    if (i < text.length - 1) width += tracking;
  }
  return width;
}

function drawSpaced(ctx, text, x, y, tracking) {
  let cursor = x;
  for (let i = 0; i < text.length; i++) {
    ctx.fillText(text[i], cursor, y);
    cursor += ctx.measureText(text[i]).width + tracking;
  }
}

function heartPath(ctx, cx, cy, size) {
  const s = size;
  ctx.beginPath();
  ctx.moveTo(cx, cy + s * 0.42);
  ctx.bezierCurveTo(cx - s * 0.7, cy - s * 0.02, cx - s * 0.4, cy - s * 0.62, cx, cy - s * 0.2);
  ctx.bezierCurveTo(cx + s * 0.4, cy - s * 0.62, cx + s * 0.7, cy - s * 0.02, cx, cy + s * 0.42);
  ctx.closePath();
}

function roundedRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.arcTo(x + w, y, x + w, y + radius, radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.arcTo(x + w, y + h, x + w - radius, y + h, radius);
  ctx.lineTo(x + radius, y + h);
  ctx.arcTo(x, y + h, x, y + h - radius, radius);
  ctx.lineTo(x, y + radius);
  ctx.arcTo(x, y, x + radius, y, radius);
  ctx.closePath();
}

function drawTextItem(ctx, item) {
  let size = item.size;
  ctx.font = fontString(item, 1);
  const width = ctx.measureText(item.text).width;
  if (item.maxWidth && width > item.maxWidth) size *= item.maxWidth / width;
  ctx.font = fontString(item, size / item.size);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(item.text, item.x, item.y);
}

function drawHeartItem(ctx, item) {
  heartPath(ctx, item.x, item.y, item.size);
  ctx.fill();
}

function drawButtonItem(ctx, item) {
  ctx.save();
  ctx.lineWidth = item.stroke;
  ctx.lineJoin = 'round';
  roundedRectPath(ctx, item.x - item.w / 2, item.y - item.h / 2, item.w, item.h, item.r);
  ctx.stroke();
  ctx.font = `600 ${item.labelSize}px ${SANS}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const spacing = item.tracking || 0;
  const textWidth = measureSpaced(ctx, item.label, spacing);
  const heartWidth = item.heart ? item.heartSize : 0;
  const gap = item.heart ? item.heartSize * 0.32 : 0;
  const total = textWidth + gap + heartWidth;
  const startX = item.x - total / 2;
  drawSpaced(ctx, item.label, startX, item.y + 1, spacing);
  if (item.heart) {
    heartPath(ctx, startX + textWidth + gap + heartWidth / 2, item.y, heartWidth);
    ctx.fill();
  }
  ctx.restore();
}

function drawMaskItem(ctx, item) {
  if (item.type === 'button') drawButtonItem(ctx, item);
  else if (item.type === 'heart') drawHeartItem(ctx, item);
  else drawTextItem(ctx, item);
}

function sampleItems(items, count, layout, rng, zJitter, jitterScale = 1) {
  const { W, H, worldWidth, centerY } = layout;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#ffffff';
  for (const item of items) drawMaskItem(ctx, item);
  const data = ctx.getImageData(0, 0, W, H).data;

  const collect = (step) => {
    const points = [];
    const offset = step / 2;
    for (let y = Math.floor(offset); y < H; y += step) {
      for (let x = Math.floor(offset); x < W; x += step) {
        const alpha = data[(y * W + x) * 4 + 3];
        if (alpha > 64) points.push({ x: x + (rng() - 0.5) * step * 0.45, y: y + (rng() - 0.5) * step * 0.45 });
      }
    }
    return points;
  };

  let chosen = null;
  for (const step of [5, 4, 3, 2, 1]) {
    chosen = collect(step);
    if (chosen.length >= count) break;
  }
  if (chosen.length === 0) {
    chosen = [{ x: W / 2, y: H / 2 }];
  }
  if (chosen.length > count) {
    shuffle(chosen, rng);
    chosen.length = count;
  }

  const out = new Float32Array(count * 3);
  const spanX = worldWidth / W;
  const pxJitter = (W / 1600) * jitterScale;
  for (let i = 0; i < count; i++) {
    const base = chosen[i % chosen.length];
    const duplicate = i >= chosen.length;
    const jx = duplicate ? (rng() - 0.5) * 3 * pxJitter : (rng() - 0.5) * 0.8 * pxJitter;
    const jy = duplicate ? (rng() - 0.5) * 3 * pxJitter : (rng() - 0.5) * 0.8 * pxJitter;
    out[i * 3] = ((base.x + jx - W / 2) / W) * worldWidth;
    out[i * 3 + 1] = centerY + ((H / 2 - (base.y + jy)) / W) * worldWidth;
    out[i * 3 + 2] = (rng() * 2 - 1) * zJitter;
  }
  return out;
}

/* ---------- procedural target sets ---------- */

function buildScatter(layout, rng) {
  const { total, worldWidth, centerY } = layout;
  const pos = new Float32Array(total * 3);
  const halfX = worldWidth * 0.44 + 2.2;
  const top = centerY + layout.worldHeight * 0.46;
  for (let i = 0; i < total; i++) {
    let x = (rng() * 2 - 1) * halfX;
    let y = 0.45 + rng() * (top - 0.45);
    let z = -5.5 + rng() * 8.5;
    if (rng() < 0.2) {
      // A low cloud of lights close to the water, so the swarm has real depth.
      y = 0.35 + rng() * 1.9;
      z = 2.5 + rng() * 4.2;
      x = (rng() * 2 - 1) * halfX * 0.86;
    }
    pos[i * 3] = x;
    pos[i * 3 + 1] = y;
    pos[i * 3 + 2] = z;
  }
  return pos;
}

function buildAmbient(layout, rng) {
  const { counts, worldWidth, centerY, worldTop } = layout;
  const count = counts.ambient;
  const pos = new Float32Array(count * 3);
  const arcCount = Math.floor(count * 0.46);
  const perSide = Math.ceil(arcCount / 2);
  for (let i = 0; i < count; i++) {
    let x;
    let y;
    let z;
    if (i < arcCount) {
      // Two quiet constellations that frame the pond, left and right.
      const side = i % 2 === 0 ? -1 : 1;
      const k = Math.floor(i / 2);
      const u = (k + rng()) / perSide;
      const arc = Math.sin(Math.PI * u);
      x = side * worldWidth * (0.365 + 0.07 * arc + (rng() - 0.5) * 0.05);
      y = 0.95 + u * 4.3 + 0.35 * Math.sin(Math.PI * 2 * u) + (rng() - 0.5) * 0.24;
      z = -1.8 + 2.0 * arc + (rng() - 0.5) * 1.5;
    } else {
      const roll = rng();
      if (roll < 0.55) {
        // A few high sparks in the upper corners.
        const side = rng() < 0.5 ? -1 : 1;
        x = side * worldWidth * (0.31 + rng() * 0.14);
        y = worldTop - (0.14 + rng() * 0.74);
        z = -1.3 + rng() * 2.2;
      } else {
        // Dragonfly lights just above the water.
        x = (rng() * 2 - 1) * worldWidth * 0.34;
        y = 0.35 + rng() * 0.9;
        z = 1.2 + rng() * 3.4;
      }
    }
    pos[i * 3] = x;
    pos[i * 3 + 1] = y;
    pos[i * 3 + 2] = z;
  }
  return pos;
}

function buildCelebrateDust(layout, rng, count) {
  const { worldWidth, centerY, worldTop } = layout;
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const roll = rng();
    let x;
    let y;
    let z;
    if (roll < 0.42) {
      const side = i % 2 === 0 ? -1 : 1;
      x = side * worldWidth * (0.36 + rng() * 0.11);
      y = 1.0 + rng() * (centerY + 1.5);
      z = -3 + rng() * 4;
    } else if (roll < 0.75) {
      const side = rng() < 0.5 ? -1 : 1;
      x = side * worldWidth * (0.22 + rng() * 0.22);
      y = worldTop - (0.1 + rng() * 0.9);
      z = -1 + rng() * 2.2;
    } else {
      // Soft sparkle rain between the words and the water.
      x = (rng() * 2 - 1) * worldWidth * 0.38;
      y = 0.45 + rng() * 2.1;
      z = 0.5 + rng() * 4.5;
    }
    pos[i * 3] = x;
    pos[i * 3 + 1] = y;
    pos[i * 3 + 2] = z;
  }
  return pos;
}

function fillPalette(out, offset, count, palette, rng) {
  for (let i = 0; i < count; i++) {
    const color = palette[Math.floor(rng() * palette.length) % palette.length];
    const j = (offset + i) * 3;
    const lift = 0.94 + rng() * 0.12;
    out[j] = color[0] * lift;
    out[j + 1] = color[1] * lift;
    out[j + 2] = color[2] * lift;
  }
}

function copyRange(dst, src, count, srcStart, dstStart) {
  dst.set(src.subarray(srcStart * 3, (srcStart + count) * 3), dstStart * 3);
}

function buildCelebrate(layout, rng, total) {
  const specs = layout.specs.celebrate;
  const heartCount = Math.round(total * 0.115);
  const line1Count = Math.round(total * 0.47);
  const line2Count = Math.round(total * 0.335);
  const dustCount = total - heartCount - line1Count - line2Count;

  const heartPos = sampleItems(specs.heart, heartCount, layout, rng, 0.1, 0.75);
  const line1Pos = sampleItems(specs.line1, line1Count, layout, rng, 0.11, 0.75);
  const line2Pos = sampleItems(specs.line2, line2Count, layout, rng, 0.09, 0.75);
  const dustPos = buildCelebrateDust(layout, rng, dustCount);

  const pos = new Float32Array(total * 3);
  const col = new Float32Array(total * 3);
  let cursor = 0;
  copyRange(pos, heartPos, heartCount, 0, cursor);
  fillPalette(col, cursor, heartCount, PALETTES.heart, rng);
  cursor += heartCount;
  copyRange(pos, line1Pos, line1Count, 0, cursor);
  fillPalette(col, cursor, line1Count, PALETTES.celebrateMain, rng);
  cursor += line1Count;
  copyRange(pos, line2Pos, line2Count, 0, cursor);
  fillPalette(col, cursor, line2Count, PALETTES.celebrateSub, rng);
  cursor += line2Count;
  copyRange(pos, dustPos, dustCount, 0, cursor);
  fillPalette(col, cursor, dustCount, PALETTES.celebrateDust, rng);
  return { pos, col };
}

/* ---------- public formation builder ---------- */

export function createFormationSet(layout) {
  const rng = mulberry32(layout.seed);
  const { counts, total, specs, ranges } = layout;

  const scatterPos = buildScatter(layout, rng);
  const scatterCol = new Float32Array(total * 3);
  fillPalette(scatterCol, 0, total, PALETTES.scatter, rng);

  const ambientPos = buildAmbient(layout, rng);

  const mainPos = sampleItems(specs.main, counts.main, layout, rng, 0.12, 1);
  const questionPos = sampleItems(specs.question, counts.question, layout, rng, 0.09, 1);
  const softPos = sampleItems(specs.soft, counts.ambient, layout, rng, 0.05, 0.85);

  // YES text and rim share the "yes" palette, but the heart gets its own warm rose palette.
  const yesPos = sampleItems(specs.yes, counts.yes, layout, rng, 0.035, 0.8);
  const yesCol = new Float32Array(counts.yes * 3);
  for (let i = 0; i < counts.yes; i++) {
    const x = yesPos[i * 3];
    // Heart sits on the right side of the YES pill.
    const inHeart = x > -1.08;
    const palette = inHeart ? PALETTES.yesHeart : PALETTES.yes;
    const color = palette[Math.floor(rng() * palette.length) % palette.length];
    yesCol[i * 3] = color[0];
    yesCol[i * 3 + 1] = color[1];
    yesCol[i * 3 + 2] = color[2];
  }

  const noPos = sampleItems(specs.no, counts.no, layout, rng, 0.03, 0.8);

  const mainCol = new Float32Array(counts.main * 3);
  fillPalette(mainCol, 0, counts.main, PALETTES.header, rng);
  const questionCol = new Float32Array(counts.question * 3);
  fillPalette(questionCol, 0, counts.question, PALETTES.question, rng);
  const noCol = new Float32Array(counts.no * 3);
  fillPalette(noCol, 0, counts.no, PALETTES.no, rng);
  const ambientCol = new Float32Array(counts.ambient * 3);
  fillPalette(ambientCol, 0, counts.ambient, PALETTES.ambient, rng);
  const softCol = new Float32Array(counts.ambient * 3);
  fillPalette(softCol, 0, counts.ambient, PALETTES.soft, rng);

  const celebrate = buildCelebrate(layout, rng, total);

  const [m0, m1] = ranges.main;
  const [q0, q1] = ranges.question;
  const [y0, y1] = ranges.yes;
  const [n0, n1] = ranges.no;
  const [a0, a1] = ranges.ambient;

  const assemble = (parts) => {
    const pos = new Float32Array(total * 3);
    const col = new Float32Array(total * 3);
    for (const part of parts) {
      const { pos: srcPos, col: srcCol, srcStart = 0, dstStart, count } = part;
      copyRange(pos, srcPos, count, srcStart, dstStart);
      copyRange(col, srcCol, count, srcStart, dstStart);
    }
    return { pos, col };
  };

  const targets = {
    scatter: { pos: scatterPos, col: scatterCol },
    main: assemble([
      { pos: mainPos, col: mainCol, dstStart: m0, count: m1 - m0 },
      { pos: scatterPos, col: scatterCol, srcStart: q0, dstStart: q0, count: q1 - q0 },
      { pos: scatterPos, col: scatterCol, srcStart: y0, dstStart: y0, count: y1 - y0 },
      { pos: scatterPos, col: scatterCol, srcStart: n0, dstStart: n0, count: n1 - n0 },
      { pos: ambientPos, col: ambientCol, dstStart: a0, count: a1 - a0 },
    ]),
    question: assemble([
      { pos: mainPos, col: mainCol, dstStart: m0, count: m1 - m0 },
      { pos: questionPos, col: questionCol, dstStart: q0, count: q1 - q0 },
      { pos: scatterPos, col: scatterCol, srcStart: y0, dstStart: y0, count: y1 - y0 },
      { pos: scatterPos, col: scatterCol, srcStart: n0, dstStart: n0, count: n1 - n0 },
      { pos: ambientPos, col: ambientCol, dstStart: a0, count: a1 - a0 },
    ]),
    buttons: assemble([
      { pos: mainPos, col: mainCol, dstStart: m0, count: m1 - m0 },
      { pos: questionPos, col: questionCol, dstStart: q0, count: q1 - q0 },
      { pos: yesPos, col: yesCol, dstStart: y0, count: y1 - y0 },
      { pos: noPos, col: noCol, dstStart: n0, count: n1 - n0 },
      { pos: ambientPos, col: ambientCol, dstStart: a0, count: a1 - a0 },
    ]),
    soft: assemble([
      { pos: mainPos, col: mainCol, dstStart: m0, count: m1 - m0 },
      { pos: questionPos, col: questionCol, dstStart: q0, count: q1 - q0 },
      { pos: yesPos, col: yesCol, dstStart: y0, count: y1 - y0 },
      { pos: noPos, col: noCol, dstStart: n0, count: n1 - n0 },
      { pos: softPos, col: softCol, dstStart: a0, count: a1 - a0 },
    ]),
    celebrate: { pos: celebrate.pos, col: celebrate.col },
  };

  const groups = new Float32Array(total);
  for (let i = m0; i < m1; i++) groups[i] = GROUP.main;
  for (let i = q0; i < q1; i++) groups[i] = GROUP.question;
  for (let i = y0; i < y1; i++) groups[i] = GROUP.yes;
  for (let i = n0; i < n1; i++) groups[i] = GROUP.no;
  for (let i = a0; i < a1; i++) groups[i] = GROUP.ambient;

  const seeds = new Float32Array(total);
  const sizes = new Float32Array(total);
  const seedRng = mulberry32(layout.seed ^ 0x9e3779b9);
  for (let i = 0; i < total; i++) {
    seeds[i] = seedRng();
    let size = layout.dotSize * (0.78 + seedRng() * 0.5);
    const group = groups[i];
    if (group === GROUP.question) size *= 0.96;
    if (group === GROUP.ambient) size *= 1.1;
    sizes[i] = size;
  }

  return {
    layout,
    total,
    groups,
    seeds,
    sizes,
    targets,
    scatterPos,
    getTargets(stage) {
      return targets[stage] || targets.buttons;
    },
  };
}

export async function loadFonts() {
  if (!document.fonts || !document.fonts.load) return;
  const requests = [
    'italic 600 128px "Cormorant Garamond"',
    'italic 500 64px "Cormorant Garamond"',
    '500 72px "Cormorant Garamond"',
    '600 44px "Montserrat"',
  ];
  try {
    await Promise.all(requests.map((font) => document.fonts.load(font, 'For You, Keshuu rasmalaiii forever?')));
    await document.fonts.ready;
  } catch {
    // Fallback fonts still render if a font request fails.
  }
}
