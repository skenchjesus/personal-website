const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------- Footer year ----------
document.querySelectorAll("[data-year]").forEach((el) => {
  el.textContent = new Date().getFullYear();
});

// =====================================================================
// INK, DRAWN ON THE GPU (WebGL)
// All the black ink (the orb, the page cells, the drifting spots) is drawn
// by one small fragment shader per canvas. For every pixel the shader asks
// "how far am I from each ink circle?", blends those distances together
// (so nearby circles melt into one another and stretch apart with a neck, like
// cells dividing), roughens the edge with noise (wet, ragged ink), and
// redraws the fine edge noise ~9 times a second (the hand-drawn "boil").
// Doing this per pixel on the graphics chip is what makes it smooth. The same
// effect built from page elements + SVG filters ran on the CPU and was slow.
// =====================================================================
const MAX_SHAPES = 17; // orb + 5 cells + 11 spots

// ---- Two "looks" for the ink. Pick one here, or try the other by adding
// ?look=splatter to the end of the page address.
//   classic  = soft, rounded blobs with a mild rough edge and loose, gooey
//              necks (the look of the earlier SVG-filter version)
//   splatter = hairier, torn dry-brush edges with tighter necks (closer to
//              the splatter in the Spider-Verse art)
// k / k2: how far apart shapes can be and still melt together (big shapes / spots)
// split:  how many shapes (orb + cells first) use k; the rest (spots) use k2
// wobble: slow, smooth shape wobble, as a fraction of each shape's size
// low, mid: roughness of the edge (px) at two scales; grain, dry: fine nicks (px)
const LOOKS = {
  classic:  { k: 9,  k2: 9, split: 17, wobble: 0.2,  low: 7, mid: 4, grain: 2.4, dry: 0.9 },
  splatter: { k: 12, k2: 5, split: 6,  wobble: 0.34, low: 0, mid: 0, grain: 5,   dry: 2 },
};
const LOOK = LOOKS[new URLSearchParams(location.search).get("look")] || LOOKS.classic;
const INK_RGB = [10 / 255, 10 / 255, 12 / 255]; // inky black (#0a0a0c)

const VERT = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FRAG = `
precision highp float;
uniform vec2 uRes;            // canvas size in CSS px
uniform vec4 uS[${MAX_SHAPES}];  // each ink circle: x, y (px from canvas center), radius, seed
uniform float uStep;          // changes ~9x a second: redraws the fine edge noise
uniform float uTime;          // seconds: drives the slow, smooth wobble
uniform float uK;             // how far apart the big shapes (orb, cells) can be and still melt together
uniform float uK2;            // the same for the small spots (tighter, so they stay droplets)
uniform float uSplit;         // shapes before this index use uK; the rest use uK2
uniform vec4 uA;              // roughness: wobble, low, mid, grain
uniform float uDry;           // roughness: fine dry-brush nicks
uniform vec3 uInk;
varying vec2 vUv;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}

// signed distance to one ink circle, with a ragged edge:
// negative inside, positive outside
float inkDist(vec4 s, vec2 p) {
  vec2 q = p - s.xy;
  float d = length(q) - s.z;
  float near = 1.0 - smoothstep(6.0, 26.0, d); // roughen only near the edge
  if (near <= 0.0) return d;
  float r = min(s.z, 40.0);
  // noise is sampled in the circle's own space, so the ragged edge travels with it
  float wob = vnoise(q * 0.07 + vec2(s.w * 7.3, uTime * 0.35)) - 0.5;   // slow, smooth wobble
  float low = vnoise(q * 0.05 + vec2(s.w * 3.9, uStep * 1.7)) - 0.5;    // big irregular edge, redrawn each boil step
  float mid = vnoise(q * 0.10 + vec2(uStep * 2.9, s.w * 2.3)) - 0.5;    // medium roughness
  float grn = vnoise(q * 0.45 + vec2(s.w * 3.1, uStep * 1.3)) - 0.5;    // grain
  float dry = vnoise(q * 1.60 + vec2(uStep * 2.3, s.w * 5.7)) - 0.5;    // dry-brush nicks
  float e = wob * r * uA.x
          + low * min(r * 0.6, uA.y)
          + mid * min(r * 0.3, uA.z)
          + grn * min(r * 0.26, uA.w)
          + dry * min(r * 0.14, uDry);
  return d + near * e;
}

void main() {
  vec2 p = vec2((vUv.x - 0.5) * uRes.x, (0.5 - vUv.y) * uRes.y); // y down, like the page
  // Smooth union of all circles (an exponential "metaball" blend). Where two
  // circles are close, the blend bridges the gap with a neck; as they move
  // apart the neck thins and pinches off.
  // The big shapes (orb + cells) blend loosely (long, stretchy necks); the small
  // spots blend tightly so they stay droplets and just touch the orb.
  float sumBig = 0.0;
  float sumSmall = 0.0;
  for (int i = 0; i < ${MAX_SHAPES}; i++) {
    vec4 s = uS[i];
    if (s.z <= 0.0) continue;
    float d = inkDist(s, p);
    if (float(i) < uSplit) sumBig += exp(-d / uK);
    else sumSmall += exp(-d / uK2);
  }
  float fieldBig = -uK * log(max(sumBig, 1e-6));
  float fieldSmall = -uK2 * log(max(sumSmall, 1e-6));
  float field = min(fieldBig, fieldSmall);
  float a = 1.0 - smoothstep(-0.7, 0.7, field); // anti-aliased edge
  gl_FragColor = vec4(uInk * a, a);             // premultiplied alpha
}`;

class InkCanvas {
  constructor(canvas) {
    this.canvas = canvas;
    this.w = 1;
    this.h = 1;
    this.dpr = 1;
    this.gl = canvas.getContext("webgl", {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
    });
    if (this.gl) {
      try { this.initGL(); } catch (e) { console.warn("Ink shader failed:", e); this.gl = null; }
    } else {
      this.ctx = canvas.getContext("2d"); // no WebGL: fall back to plain flat circles
    }
  }

  initGL() {
    const gl = this.gl;
    const compile = (type, src) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
      return sh;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);

    // one big triangle that covers the whole canvas
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "aPos");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    this.u = {
      res: gl.getUniformLocation(prog, "uRes"),
      s: gl.getUniformLocation(prog, "uS"),
      step: gl.getUniformLocation(prog, "uStep"),
      time: gl.getUniformLocation(prog, "uTime"),
      k: gl.getUniformLocation(prog, "uK"),
      k2: gl.getUniformLocation(prog, "uK2"),
      split: gl.getUniformLocation(prog, "uSplit"),
      a: gl.getUniformLocation(prog, "uA"),
      dry: gl.getUniformLocation(prog, "uDry"),
      ink: gl.getUniformLocation(prog, "uInk"),
    };
    gl.uniform1f(this.u.k, LOOK.k);
    gl.uniform1f(this.u.k2, LOOK.k2);
    gl.uniform4f(this.u.a, LOOK.wobble, LOOK.low, LOOK.mid, LOOK.grain);
    gl.uniform1f(this.u.dry, LOOK.dry);
    gl.uniform3fv(this.u.ink, INK_RGB);
    gl.clearColor(0, 0, 0, 0);
  }

  // set the canvas size in CSS px (the drawing buffer follows the screen's pixel density)
  resize(w, h) {
    this.w = w;
    this.h = h;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.max(1, Math.round(w * this.dpr));
    this.canvas.height = Math.max(1, Math.round(h * this.dpr));
    if (this.gl) {
      this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      this.gl.uniform2f(this.u.res, w, h);
    }
  }

  // data: Float32Array of [x, y, radius, seed] x MAX_SHAPES (x, y in px from the canvas center)
  draw(data, step, time, split) {
    const gl = this.gl;
    if (gl) {
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(this.u.split, split);
      gl.uniform4fv(this.u.s, data);
      gl.uniform1f(this.u.step, step);
      gl.uniform1f(this.u.time, time);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    } else if (this.ctx) {
      const c = this.ctx;
      c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      c.clearRect(0, 0, this.w, this.h);
      c.fillStyle = "#0a0a0c";
      for (let i = 0; i < MAX_SHAPES; i++) {
        const r = data[i * 4 + 2];
        if (r <= 0) continue;
        c.beginPath();
        c.arc(this.w / 2 + data[i * 4], this.h / 2 + data[i * 4 + 1], r, 0, Math.PI * 2);
        c.fill();
      }
    }
  }
}

function makeCanvas(className) {
  const c = document.createElement("canvas");
  c.className = className;
  c.setAttribute("aria-hidden", "true");
  return c;
}

// write one shape into a data array
function setShape(data, i, x, y, r, seed) {
  data[i * 4] = x;
  data[i * 4 + 1] = y;
  data[i * 4 + 2] = r;
  data[i * 4 + 3] = seed;
}

// =====================================================================
// THE ORB: a living, draggable navigation cell
// Tap it and the pages bud off like cells dividing. Drag it to any of six
// anchors. Built once here so every page shares it and remembers its spot.
// =====================================================================
const PAGES = [
  { href: "index.html", label: "Home" },
  { href: "projects.html", label: "Projects" },
  { href: "about.html", label: "About" },
  { href: "photography.html", label: "Photos" },
  { href: "contact.html", label: "Contact" },
];

const POSITIONS = [
  "top-left", "top-center", "top-right",
  "bottom-left", "bottom-center", "bottom-right",
];

const here = location.pathname.split("/").pop() || "index.html";

// ----- Build the markup -----
const wrap = document.createElement("nav");
wrap.className = "orb-wrap";
wrap.setAttribute("aria-label", "Primary");

// The button is the hit target + halo ring. The black ink is drawn on the
// canvas underneath it.
const orb = document.createElement("button");
orb.className = "orb";
orb.type = "button";
orb.setAttribute("aria-label", "Menu. Drag to move.");
orb.setAttribute("aria-expanded", "false");
orb.setAttribute("aria-controls", "orb-menu");
orb.innerHTML = '<span class="halo"></span>';

// Little ink "spots" (after Spot from Spider-Verse) that orbit the orb.
// s = size, r1 -> r2 = how close/far they swing, t = seconds per lap,
// w = seconds per in/out swing, d = start offset, dir = lap direction.
const SPOTS = [
  { s: 13, r1: 46, r2: 150, t: 41, w: 9,  d: -4,  dir: "normal" },
  { s: 8,  r1: 44, r2: 150, t: 27, w: 7,  d: -11, dir: "reverse" },
  { s: 17, r1: 48, r2: 150, t: 58, w: 13, d: -23, dir: "normal" },
  { s: 6,  r1: 42, r2: 120, t: 33, w: 6,  d: -2,  dir: "reverse" },
  { s: 10, r1: 45, r2: 150, t: 49, w: 11, d: -31, dir: "normal" },
  { s: 15, r1: 50, r2: 150, t: 36, w: 10, d: -17, dir: "reverse" },
  // tiny flung-off droplets, like the splatter around the ink in the art
  { s: 6,  r1: 60, r2: 150, t: 22, w: 5,  d: -6,  dir: "normal" },
  { s: 6,  r1: 52, r2: 140, t: 30, w: 8,  d: -14, dir: "reverse" },
  { s: 7,  r1: 70, r2: 150, t: 44, w: 12, d: -9,  dir: "reverse" },
  { s: 6,  r1: 58, r2: 150, t: 26, w: 6,  d: -19, dir: "normal" },
  { s: 6,  r1: 48, r2: 125, t: 52, w: 9,  d: -27, dir: "normal" },
];

// The page links sit on top of the ink as crisp text
const labels = document.createElement("ul");
labels.className = "menu-box labels";
labels.id = "orb-menu";
PAGES.forEach((p, i) => {
  const li = document.createElement("li");
  li.style.setProperty("--i", i);
  const a = document.createElement("a");
  a.href = p.href;
  a.textContent = p.label;
  if (p.href === here) a.setAttribute("aria-current", "page");
  li.appendChild(a);
  labels.appendChild(li);
});

const orbCanvas = makeCanvas("ink-canvas");
wrap.append(orb, orbCanvas, labels);

// Restore saved position (storage can be blocked, so guard it)
let pos = "bottom-center";
try {
  const saved = localStorage.getItem("orb-pos");
  if (POSITIONS.includes(saved)) pos = saved;
} catch (e) {}

// On the landing page the orb sits inline in the middle of the page (in
// .orb-slot) instead of floating in a corner, and it stays put. Tapping still
// opens the menu; the saved corner position is kept for the other pages.
const slot = document.querySelector(".orb-slot");
const inline = !!slot;

if (inline) {
  wrap.dataset.pos = "top-center"; // CSS anchor only; the cells form a full ring (see layoutCells)
  wrap.classList.add("is-inline");
  orb.setAttribute("aria-label", "Menu");
  slot.appendChild(wrap);
} else {
  wrap.dataset.pos = pos;
  document.body.appendChild(wrap);
}

// The ink canvas is centered on the orb and just big enough for its ring
// (smaller canvas = less for the graphics chip to draw)
const orbInk = new InkCanvas(orbCanvas);
function sizeOrbCanvas() {
  const S = inline ? 380 : 560; // the landing ring is 108px out; floating arcs reach ~250px
  orbCanvas.style.left = 28 - S / 2 + "px"; // the orb's center is 28px in from the wrap's corner
  orbCanvas.style.top = 28 - S / 2 + "px";
  orbCanvas.style.width = S + "px";
  orbCanvas.style.height = S + "px";
  orbInk.resize(S, S);
}
sizeOrbCanvas();

// ----- Where each page cell sits -----
// Cells are spaced evenly around the orb. Angles are in degrees, measured
// clockwise from "3 o'clock" (the screen's y axis points down, so +90 is
// straight down and -90 is straight up).
//  - Landing page (orb in the middle): a full 360° ring, 72° apart.
//  - Floating orb: a full ring would run off the screen near an edge, so the
//    cells share an arc that faces into the page, still evenly spaced.
const CELL = 68; // cell diameter, px (matches the CSS)
const GAP = 16;  // minimum space between neighbouring cells, px
const N = PAGES.length;

// [first angle, last angle] for each anchor, listed so pages read in order
const ARCS = {
  "top-left": [0, 90],
  "top-right": [90, 180],
  "bottom-left": [0, -90],
  "bottom-right": [-90, -180],
  "top-center": [180, 0],
  "bottom-center": [-180, 0],
};

const cellPos = []; // numeric {x, y} offset of each cell from the orb (used by the frame loop)

function layoutCells() {
  let start, step, radius;

  if (inline) {
    start = -90;      // first page straight above the orb
    step = 360 / N;   // 72° apart
    radius = 108;
  } else {
    const [from, to] = ARCS[pos];
    start = from;
    step = (to - from) / (N - 1);
    // Narrow arcs need a bigger radius so neighbouring cells don't touch:
    // chord between neighbours = 2 * r * sin(step / 2), and we want
    // chord >= CELL + GAP.
    const halfStep = (Math.abs(step) / 2) * (Math.PI / 180);
    radius = Math.max(112, (CELL + GAP) / (2 * Math.sin(halfStep)));
  }

  const links = wrap.querySelectorAll(".labels li");
  for (let i = 0; i < N; i++) {
    const angle = ((start + step * i) * Math.PI) / 180;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    cellPos[i] = { x, y }; // the ink cell is drawn by the frame loop
    links[i].style.setProperty("--x", x.toFixed(1) + "px"); // labels use CSS
    links[i].style.setProperty("--y", y.toFixed(1) + "px");
  }
}
layoutCells();

// ----- Open / close -----
function setOpen(open) {
  wrap.classList.toggle("is-open", open);
  orb.setAttribute("aria-expanded", String(open));
  startCells(open);
}
const isOpen = () => wrap.classList.contains("is-open");

// ----- Animation state -----
// p = how far out a cell is: 0 = hidden inside the orb, 1 = at its spot on the ring
const cellAnim = PAGES.map(() => ({ p: 0, from: 0, to: 0, start: 0, dur: 1, opening: false }));
const hoverScale = PAGES.map(() => 1);
let blobScale = 1;
let spotsScale = 1;
let orbHovered = false;
let hoveredCell = -1;
let lastFrame = performance.now();

// Kick off every cell's trip: they bud off one after another when opening,
// and return in reverse order when closing.
function startCells(open) {
  const now = performance.now();
  cellAnim.forEach((c, i) => {
    c.from = c.p;
    c.to = open ? 1 : 0;
    c.opening = open;
    c.start = now + (reduceMotion ? 0 : open ? i * 90 : (N - 1 - i) * 45);
    c.dur = reduceMotion ? 1 : open ? 1000 : 500;
  });
}

// opening overshoots the ring slightly then settles (springy); closing accelerates
const easeOutBack = (q) => {
  const c1 = 1.1;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(q - 1, 3) + c1 * Math.pow(q - 1, 2);
};
const easeInCubic = (q) => q * q * q;

// =====================================================================
// INK SPOTS IN THE PAGE MARGINS (inner pages only)
// Small black drops drifting in the empty gutters beside the text column,
// drawn by the same shader (one canvas per gutter).
// side: l/r gutter, fx: how far across the gutter (0..1), y: height in vh,
// s: size px, dx/dy: how far it drifts, t: seconds per drift, d: start offset
// =====================================================================
const INK = [
  { side: "l", fx: 0.45, y: 18, s: 34, dx: 14,  dy: 22,  t: 17, d: -3 },
  { side: "l", fx: 0.7,  y: 31, s: 7,  dx: -10, dy: 28,  t: 11, d: -6 },
  { side: "l", fx: 0.3,  y: 52, s: 18, dx: 18,  dy: -20, t: 21, d: -9 },
  { side: "l", fx: 0.6,  y: 74, s: 46, dx: -8,  dy: 14,  t: 26, d: -14 },
  { side: "l", fx: 0.2,  y: 88, s: 6,  dx: 12,  dy: -16, t: 13, d: -2 },
  { side: "r", fx: 0.5,  y: 12, s: 14, dx: -14, dy: 20,  t: 15, d: -8 },
  { side: "r", fx: 0.3,  y: 36, s: 40, dx: 10,  dy: -18, t: 24, d: -11 },
  { side: "r", fx: 0.72, y: 47, s: 6,  dx: -16, dy: 12,  t: 10, d: -4 },
  { side: "r", fx: 0.45, y: 66, s: 22, dx: 12,  dy: 26,  t: 19, d: -13 },
  { side: "r", fx: 0.25, y: 84, s: 9,  dx: -12, dy: -14, t: 14, d: -7 },
];

const gutters = [];
if (!document.body.classList.contains("landing")) {
  ["l", "r"].forEach((side) => {
    const canvas = makeCanvas(`ink-gutter ${side}`);
    document.body.prepend(canvas);
    gutters.push({
      side,
      canvas,
      ink: new InkCanvas(canvas),
      data: new Float32Array(MAX_SHAPES * 4),
      w: 0,
      h: 0,
    });
  });
}

function layoutGutters() {
  // each gutter is the empty strip beside the 520px text column
  const g = Math.max(0, (innerWidth - 520) / 2);
  const show = innerWidth >= 760; // too narrow on small screens
  gutters.forEach((gt) => {
    gt.canvas.style.display = show ? "" : "none";
    gt.w = g;
    gt.h = innerHeight;
    gt.canvas.style.width = g + "px";
    gt.canvas.style.height = innerHeight + "px";
    if (show) gt.ink.resize(g, innerHeight);
  });
}
layoutGutters();
addEventListener("resize", () => {
  layoutGutters();
  sizeOrbCanvas();
});

// ----- The frame loop -----
const orbData = new Float32Array(MAX_SHAPES * 4);

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  const t = reduceMotion ? 0 : now / 1000; // seconds; frozen if motion is reduced
  const step = reduceMotion ? 0 : Math.floor(t * 9); // edge "boil": redrawn ~9x a second
  const smooth = (rate) => 1 - Math.exp(-dt * rate); // frame-rate independent easing

  // --- the orb: drifts gently, pulses, swells on hover / shrinks when open ---
  const w = (2 * Math.PI) / 9;
  const driftX = 3 * Math.sin(w * t);
  const driftY = -3.5 + 3.5 * Math.sin(w * t + 4);
  const dragging = wrap.classList.contains("is-dragging");
  const target = dragging ? 1.2 : isOpen() ? 0.85 : orbHovered ? 1.1 : 1;
  blobScale += (target - blobScale) * smooth(9);
  const pulse = 1 + 0.035 * (1 - Math.cos((2 * Math.PI * t) / 4.5));
  let n = 0;
  setShape(orbData, n++, driftX, driftY, 28 * blobScale * pulse, 1);

  // --- cells: travel between the orb's center and their spot on the ring.
  //     The shader blends them with the orb, so a neck of ink stretches between
  //     them and pinches off as they leave (and re-joins as they return). ---
  cellAnim.forEach((c, i) => {
    let p;
    if (now < c.start) {
      p = c.from;
    } else {
      const q = Math.min(1, (now - c.start) / c.dur);
      p = c.from + (c.to - c.from) * (c.opening ? easeOutBack(q) : easeInCubic(q));
    }
    c.p = p;
    hoverScale[i] += ((hoveredCell === i ? 1.1 : 1) - hoverScale[i]) * smooth(14);
    // parked cells (p near 0) shrink to nothing so they don't fatten the orb they hide in
    const grow = Math.min(1, Math.max(0, p / 0.14));
    const radius = (CELL / 2) * (0.35 + 0.65 * p) * hoverScale[i] * grow * grow * (3 - 2 * grow);
    setShape(orbData, n++, cellPos[i].x * p, cellPos[i].y * p, Math.max(0, radius), 2 + i * 3.1);
  });

  // --- spots circle the orb, swinging in (melting into it) and out; they
  //     shrink away while the menu is open to make room for the cells ---
  spotsScale += ((isOpen() ? 0 : 1) - spotsScale) * smooth(8);
  SPOTS.forEach((sp, i) => {
    const tt = t - sp.d; // d is a negative start offset
    const sign = sp.dir === "reverse" ? -1 : 1;
    const angle = sign * 2 * Math.PI * (tt / sp.t);
    const q = (tt / sp.w) % 2; // 0..1 swing out, 1..2 swing back
    const u = q < 1 ? q : 2 - q;
    const eased = 0.5 - 0.5 * Math.cos(Math.PI * u);
    const r = sp.r1 + (sp.r2 - sp.r1) * eased;
    setShape(orbData, n++, r * Math.cos(angle), r * Math.sin(angle), (sp.s / 2) * spotsScale, 20 + i * 1.7);
  });
  orbInk.draw(orbData, step, t, LOOK.split);

  // --- margin spots (inner pages) ---
  gutters.forEach((gt) => {
    if (gt.w <= 0 || innerWidth < 760) return;
    let k = 0;
    gt.data.fill(0);
    INK.forEach((sp, i) => {
      if (sp.side !== gt.side) return;
      const tt = t - sp.d;
      const q = (tt / sp.t) % 2; // drifts out and back, easing at both ends
      const u = q < 1 ? q : 2 - q;
      const eased = 0.5 - 0.5 * Math.cos(Math.PI * u);
      // position inside this gutter canvas, measured from its center
      const localX = sp.side === "l" ? gt.w * sp.fx : gt.w - gt.w * sp.fx;
      const x = localX - gt.w / 2 + sp.dx * eased;
      const y = (gt.h * sp.y) / 100 - gt.h / 2 + sp.dy * eased;
      setShape(gt.data, k++, x, y, sp.s / 2, 40 + i * 2.3);
    });
    gt.ink.draw(gt.data, step, t, 0); // margin spots all use the spot blend
  });
}
requestAnimationFrame(frame);

orb.addEventListener("pointerenter", () => { orbHovered = true; });
orb.addEventListener("pointerleave", () => { orbHovered = false; });
labels.addEventListener("pointerover", (e) => {
  const li = e.target.closest("li");
  hoveredCell = li ? [...labels.children].indexOf(li) : -1;
});
labels.addEventListener("pointerleave", () => { hoveredCell = -1; });

// Tapping the page you're already on just closes the menu; other cells are
// ordinary links and load the page normally.
labels.addEventListener("click", (e) => {
  const a = e.target.closest("a");
  if (a && a.getAttribute("href") === here) {
    e.preventDefault();
    setOpen(false);
  }
});

// ----- Snap to an anchor with a smooth slide (FLIP) -----
// FLIP = First, Last, Invert, Play: measure the old spot, jump to the new
// spot, then animate from the old spot back to "no offset".
function snapTo(newPos) {
  const before = wrap.getBoundingClientRect();
  wrap.style.left = wrap.style.top = wrap.style.right = wrap.style.bottom = "";
  wrap.style.margin = "";
  wrap.dataset.pos = newPos;
  const after = wrap.getBoundingClientRect();

  wrap.animate(
    [
      { transform: `translate(${before.left - after.left}px, ${before.top - after.top}px)` },
      { transform: "translate(0, 0)" },
    ],
    { duration: 520, easing: "cubic-bezier(0.2, 0.9, 0.3, 1.15)" }
  );

  pos = newPos;
  layoutCells(); // the arc of cells depends on which anchor we're at
  try { localStorage.setItem("orb-pos", newPos); } catch (e) {}
}

function nearestAnchor(cx, cy) {
  const col = cx < innerWidth / 3 ? "left" : cx > (innerWidth * 2) / 3 ? "right" : "center";
  const row = cy < innerHeight / 2 ? "top" : "bottom";
  return `${row}-${col}`;
}

// ----- Pointer: tap = toggle menu, drag = move -----
const DRAG_THRESHOLD = 6; // px of movement before a press counts as a drag
let press = null;

orb.addEventListener("pointerdown", (e) => {
  const r = wrap.getBoundingClientRect();
  press = {
    startX: e.clientX,
    startY: e.clientY,
    dx: e.clientX - r.left,
    dy: e.clientY - r.top,
    dragging: false,
  };
  orb.setPointerCapture(e.pointerId);
});

orb.addEventListener("pointermove", (e) => {
  if (!press || inline) return; // inline orb can't be dragged, only tapped

  if (!press.dragging) {
    const moved = Math.hypot(e.clientX - press.startX, e.clientY - press.startY);
    if (moved < DRAG_THRESHOLD) return;
    // Crossed the threshold: this is a drag. Switch to pixel positioning.
    press.dragging = true;
    setOpen(false);
    const r = wrap.getBoundingClientRect();
    wrap.style.margin = "0";
    wrap.style.right = wrap.style.bottom = "auto";
    wrap.style.left = r.left + "px";
    wrap.style.top = r.top + "px";
    wrap.classList.add("is-dragging");
  }

  wrap.style.left = e.clientX - press.dx + "px";
  wrap.style.top = e.clientY - press.dy + "px";
});

function endPress() {
  if (!press) return;
  const wasDrag = press.dragging;
  press = null;

  if (wasDrag) {
    const r = wrap.getBoundingClientRect();
    wrap.classList.remove("is-dragging");
    snapTo(nearestAnchor(r.left + r.width / 2, r.top + r.height / 2));
  } else {
    setOpen(!isOpen());
  }
}
orb.addEventListener("pointerup", endPress);
orb.addEventListener("pointercancel", () => {
  if (press) press.dragging = false;
  endPress();
});

// ----- Keyboard -----
// Enter/Space toggle, arrows hop between anchors, Escape closes.
orb.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    setOpen(!isOpen());
    return;
  }
  if (e.key === "Escape") { setOpen(false); return; }
  if (inline) return; // arrow-key moving only applies to the floating orb

  let [row, col] = pos.split("-");
  const cols = ["left", "center", "right"];
  let i = cols.indexOf(col);
  if (e.key === "ArrowLeft") i = Math.max(0, i - 1);
  else if (e.key === "ArrowRight") i = Math.min(2, i + 1);
  else if (e.key === "ArrowUp") row = "top";
  else if (e.key === "ArrowDown") row = "bottom";
  else return;
  e.preventDefault();
  setOpen(false);
  snapTo(`${row}-${cols[i]}`);
});

// Click anywhere else closes the menu
document.addEventListener("pointerdown", (e) => {
  if (isOpen() && !wrap.contains(e.target)) setOpen(false);
});
