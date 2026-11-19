const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const root = document.documentElement;
const clamp01 = (v) => Math.min(1, Math.max(0, v));

// =====================================================================
// EASY SETTINGS: edit these
// =====================================================================
// The "now" line shown on the landing page and in every footer.
//   doing:    what you're up to right now
//   city:     where you are (shown next to your local time)
//   timeZone: your time zone, like "America/New_York" or "Europe/London"
//             (leave as undefined to show each visitor's own clock instead)
const NOW = { doing: "building nibble", city: "your city", timeZone: undefined };

// ---------- Footer year ----------
document.querySelectorAll("[data-year]").forEach((el) => {
  el.textContent = new Date().getFullYear();
});

// ---------- "Now" line: what you're doing + your local time ----------
const nowEls = document.querySelectorAll("[data-now]");
function updateNow() {
  let time = "";
  try {
    time = new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      minute: "2-digit",
      timeZone: NOW.timeZone,
    }).format(new Date()).toLowerCase();
  } catch (e) {} // an invalid time zone name just hides the time
  const text = [NOW.doing, time, NOW.city].filter(Boolean).join(" · ");
  nowEls.forEach((el) => {
    el.innerHTML = `<span class="now-dot"></span>${text}`;
  });
}
updateNow();
setInterval(updateNow, 20000);

// ---------- Light / dark mode ----------
// Dark mode flips the page to black and the ink to white (see the CSS
// variables). The choice is remembered, and it starts from the system setting.
const darkQuery = matchMedia("(prefers-color-scheme: dark)");
let theme = root.dataset.theme || (darkQuery.matches ? "dark" : "light");
root.dataset.theme = theme;

// Logo in the top-right corner: links home (its shape is drawn by the CSS)
const logo = document.createElement("a");
logo.className = "site-logo";
logo.href = "index.html";
logo.setAttribute("aria-label", "Home");
document.body.appendChild(logo);

const toggle = document.createElement("button");
toggle.className = "theme-toggle";
toggle.type = "button";
document.body.appendChild(toggle);

const inkCanvases = []; // every ink canvas, so a theme change can recolor them
let INK_RGB = [10 / 255, 10 / 255, 12 / 255];

function readInkColor() {
  const hex = getComputedStyle(root).getPropertyValue("--accent").trim().replace("#", "");
  if (hex.length === 6) {
    INK_RGB = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  }
}

function applyTheme(next, save) {
  theme = next;
  root.dataset.theme = next;
  if (save) { try { localStorage.setItem("theme", next); } catch (e) {} }
  toggle.textContent = next === "dark" ? "light" : "dark";
  toggle.setAttribute("aria-label", `Switch to ${next === "dark" ? "light" : "dark"} mode`);
  readInkColor();
  inkCanvases.forEach((c) => c.setInk(INK_RGB));
}
toggle.addEventListener("click", () => applyTheme(theme === "dark" ? "light" : "dark", true));

// =====================================================================
// INK, DRAWN ON THE GPU (WebGL)
// All the black ink (the orb, the page cells, the drifting spots, the cursor
// project-card hover) is drawn by one small
// fragment shader. For every pixel the shader asks "how far am I from each
// ink circle?", blends those distances together (so nearby circles melt into
// one another and stretch apart with a neck, like cells dividing), roughens
// the edge with noise (wet, ragged ink), and redraws the fine edge noise ~9
// times a second (the hand-drawn "boil"). Doing this per pixel on the
// graphics chip is what keeps it smooth.
// =====================================================================

// Slots in the shape list. Each shape is [x, y, radius, seed]; radius 0 = unused.
const I_ORB = 0;      // 1  the mother orb
const I_CELL = 1;     // 5  page cells
const I_SPOT = 6;     // 11 orbiting spots
const I_DROP = 22;    // 4  the falling drop in the intro
const I_MARGIN = 26;  // 10 spots in the page margins (inner pages)
const MAX_SHAPES = 36;

// ---- Three "looks" for the ink. "calm" is the default (change it in LOOK_NAME
// below). Try another by adding ?look=classic or ?look=splatter to the end of
// the page address.
//   classic  = soft, rounded blobs with a mild rough edge and loose, gooey
//              necks (the look of the earlier SVG-filter version)
//   splatter = hairier, torn dry-brush edges with tighter necks (closer to
//              the splatter in the Spider-Verse art)
//   calm     = one smooth orb that morphs slowly, with no droplets, no boiling
//              edges and no pointer reactions; quiet spaced-capital type
// k / k2: how far apart shapes can be and still melt together (first `split`
//         shapes use k, the rest use k2)
// wobble: slow, smooth shape wobble, as a fraction of each shape's size
// low, mid: roughness of the edge (px) at two scales; grain, dry: fine nicks (px)
// harm: a gentle, always-convex change of shape (oval / egg / pebble) instead of
//       noisy lumps: 0 = off; ~0.1 = a soft pebble
// speed: 1 = normal; lower = slower motion everywhere
// boil: redraw the rough edge ~9 times a second; spots: the loose droplets;
// pointer: droplets flee the pointer and the orb leans toward it
const LOOKS = {
  classic:  { k: 9,  k2: 9,  split: 6, wobble: 0.2,  low: 7, mid: 4, grain: 2.4, dry: 0.9, speed: 1,    boil: true,  spots: true,  pointer: true },
  splatter: { k: 12, k2: 5,  split: 6, wobble: 0.34, low: 0, mid: 0, grain: 5,   dry: 2,   speed: 1,    boil: true,  spots: true,  pointer: true },
  calm:     { k: 14, k2: 14, split: 6, wobble: 0,    low: 0, mid: 0, grain: 0,   dry: 0,   speed: 0.55, boil: false, spots: false, pointer: false, harm: 0.085 },
};
const lookParam = new URLSearchParams(location.search).get("look");
const LOOK_NAME = LOOKS[lookParam] ? lookParam : "calm"; // calm is the default look
const LOOK = LOOKS[LOOK_NAME];
root.classList.add("look-" + LOOK_NAME);

const VERT = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FRAG = `
precision highp float;
uniform vec2 uRes;               // canvas size in CSS px
uniform vec4 uS[${MAX_SHAPES}];  // each ink circle: x, y (px from canvas center), radius, seed
uniform float uStep;             // changes ~9x a second: redraws the fine edge noise
uniform float uTime;             // seconds: drives the slow, smooth wobble
uniform float uK;                // how far apart shapes can be and still melt together
uniform float uK2;               // the same for the shapes at and after uSplit
uniform float uSplit;            // shapes before this index use uK; the rest use uK2
uniform vec4 uA;                 // roughness: wobble, low, mid, grain
uniform float uDry;              // roughness: fine dry-brush nicks
uniform float uHarm;             // smooth, convex shape change (0 = off)
uniform sampler2D uText;         // the project names, drawn into a texture (6 tiles)
uniform float uTA[6];            // how visible each cell's name is (0..1); slot 0 unused
uniform vec3 uInk;
uniform vec4 uBox;               // a rounded rectangle: center x, y, half width, half height (px); half width 0 = none
uniform vec2 uBoxP;              // its corner radius and how strongly it blends in (0..1)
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
  if (uHarm > 0.0) {
    // The radius changes smoothly with angle (two gentle waves: an oval and an egg
    // shape). Waves this small can't make a dent, so the shape stays convex.
    float th = atan(q.y, q.x);
    float bend = cos(2.0 * th + s.w * 5.1 + uTime * 0.6) + 0.4 * cos(3.0 * th + s.w * 2.3 - uTime * 0.45);
    d = length(q) - s.z * (1.0 + uHarm * bend);
  }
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

// signed distance to a rounded rectangle (negative inside)
float boxDist(vec2 p) {
  vec2 q = abs(p - uBox.xy) - uBox.zw + uBoxP.x;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uBoxP.x;
}

void main() {
  vec2 p = vec2((vUv.x - 0.5) * uRes.x, (0.5 - vUv.y) * uRes.y); // y down, like the page
  // Smooth union of all circles (an exponential "metaball" blend). Where two
  // circles are close, the blend bridges the gap with a neck; as they move
  // apart the neck thins and pinches off.
  float sumBig = 0.0;
  float sumSmall = 0.0;
  float textCov = 0.0; // how much of this pixel is a letter carved out of a cell
  for (int i = 0; i < ${MAX_SHAPES}; i++) {
    vec4 s = uS[i];
    if (s.z <= 0.0) continue;
    if (length(p - s.xy) - s.z > 90.0) continue; // too far to matter: skip the noise and exp
    float d = inkDist(s, p);
    // The page names are carved out of the cells themselves. The lookup moves and
    // scales with the cell (so the name belongs to that pebble) but the letters
    // are never bent, which keeps them readable.
    if (i >= 1 && i <= 5 && uTA[i] > 0.0) {
      vec2 qq = p - s.xy;
      float unit = 1.0 / (s.z * 2.82);              // one CSS pixel, in tile coordinates
      vec2 tuv = qq * unit + 0.5;                   // 0..1 across this cell's 96px tile (at base size)
      if (tuv.x > 0.0 && tuv.x < 1.0 && tuv.y > 0.0 && tuv.y < 1.0) {
        float idx = float(i - 1);
        float col = mod(idx, 3.0);
        float row = floor(idx / 3.0);
        vec2 base = vec2(col, row);
        // average four nearby samples (about a screen pixel apart): a cheap, smooth
        // downscale that keeps thin strokes from breaking up
        float o = 0.32 * unit;
        float ta = 0.25 * (
          texture2D(uText, (base + tuv + vec2( o,  o)) / vec2(3.0, 2.0)).a +
          texture2D(uText, (base + tuv + vec2(-o,  o)) / vec2(3.0, 2.0)).a +
          texture2D(uText, (base + tuv + vec2( o, -o)) / vec2(3.0, 2.0)).a +
          texture2D(uText, (base + tuv + vec2(-o, -o)) / vec2(3.0, 2.0)).a);
        ta = smoothstep(0.22, 0.78, ta);            // firm up the edges so letters look crisp
        textCov = max(textCov, ta * uTA[i]);
      }
    }
    if (float(i) < uSplit) sumBig += exp(-d / uK);
    else sumSmall += exp(-d / uK2);
  }
  // the expanded project panel melts into the same ink as everything else
  if (uBox.z > 0.0) sumBig += uBoxP.y * exp(-boxDist(p) / uK);
  float fieldBig = -uK * log(max(sumBig, 1e-6));
  float fieldSmall = -uK2 * log(max(sumSmall, 1e-6));
  float field = min(fieldBig, fieldSmall);
  float a = (1.0 - smoothstep(-0.7, 0.7, field)) * (1.0 - clamp(textCov, 0.0, 1.0)); // anti-aliased edge, letters carved out
  gl_FragColor = vec4(uInk * a, a);             // premultiplied alpha
}`;

class InkCanvas {
  constructor(canvas) {
    this.canvas = canvas;
    this.w = 1;
    this.h = 1;
    this.res = 1; // drawing-buffer pixels per CSS pixel
    this.ta = new Float32Array(6); // how visible each cell's name is
    this.box = new Float32Array(4);  // rounded rectangle: center x, y, half width, half height (0 = off)
    this.boxP = new Float32Array(2); // its corner radius, blend strength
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
    inkCanvases.push(this);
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

    const U = (name) => gl.getUniformLocation(prog, name);
    this.u = {
      res: U("uRes"), s: U("uS"), step: U("uStep"), time: U("uTime"),
      k: U("uK"), k2: U("uK2"), split: U("uSplit"), a: U("uA"), dry: U("uDry"), harm: U("uHarm"), ink: U("uInk"), text: U("uText"), ta: U("uTA"), box: U("uBox"), boxP: U("uBoxP"),
    };
    gl.uniform1f(this.u.k, LOOK.k);
    gl.uniform1f(this.u.k2, LOOK.k2);
    gl.uniform1f(this.u.split, LOOK.split);
    gl.uniform4f(this.u.a, LOOK.wobble, LOOK.low, LOOK.mid, LOOK.grain);
    gl.uniform1f(this.u.dry, LOOK.dry);
    gl.uniform1f(this.u.harm, LOOK.harm || 0);
    // a 1x1 empty texture to start with; setLabels() swaps in the real one
    this.tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.uniform1i(this.u.text, 0);
    gl.uniform3fv(this.u.ink, INK_RGB);
    gl.clearColor(0, 0, 0, 0);
  }

  // upload the canvas holding the project names (see drawLabelAtlas)
  setLabels(source) {
    const gl = this.gl;
    if (!gl) return;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  }

  setInk(rgb) {
    if (this.gl) this.gl.uniform3fv(this.u.ink, rgb);
  }

  // set the canvas size in CSS px; res = drawing-buffer pixels per CSS pixel
  resize(w, h, res) {
    this.w = w;
    this.h = h;
    this.res = res;
    this.canvas.width = Math.max(1, Math.round(w * res));
    this.canvas.height = Math.max(1, Math.round(h * res));
    if (this.gl) {
      this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      this.gl.uniform2f(this.u.res, w, h);
    }
  }

  clear() {
    if (this.gl) this.gl.clear(this.gl.COLOR_BUFFER_BIT);
    else if (this.ctx) this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  // data: Float32Array of [x, y, radius, seed] x MAX_SHAPES (x, y in px from the canvas center)
  draw(data, step, time) {
    const gl = this.gl;
    if (gl) {
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform4fv(this.u.s, data);
      gl.uniform1fv(this.u.ta, this.ta);
      gl.uniform4fv(this.u.box, this.box);
      gl.uniform2fv(this.u.boxP, this.boxP);
      gl.uniform1f(this.u.step, step);
      gl.uniform1f(this.u.time, time);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    } else if (this.ctx) {
      const c = this.ctx;
      c.setTransform(this.res, 0, 0, this.res, 0, 0);
      c.clearRect(0, 0, this.w, this.h);
      c.fillStyle = `rgb(${INK_RGB.map((v) => Math.round(v * 255)).join(",")})`;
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

// Draw the project names into one canvas, as six 96px tiles (3 across, 2 down),
// so the shader can carve each name out of its cell. Text is drawn at 3x for
// sharpness. Long names split onto two lines.
function drawLabelAtlas(texts) {
  const SC = 4; // draw the text at 4x so there's plenty of detail to sample from
  const TILE = 96 * SC;
  const cv = document.createElement("canvas");
  cv.width = TILE * 3;
  cv.height = TILE * 2;
  const c = cv.getContext("2d");
  const calm = LOOK_NAME === "calm";
  const size = (calm ? 9.4 : 10.4) * SC;
  const track = (calm ? 0.08 : 0.02) * size; // letter spacing
  c.font = `600 ${size}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
  c.fillStyle = "#fff";
  c.textBaseline = "middle";
  const widthOf = (str) => [...str].reduce((w, ch) => w + c.measureText(ch).width + track, -track);
  const maxW = 50 * SC;
  texts.slice(0, 5).forEach((raw, i) => {
    const text = calm ? raw.toUpperCase() : raw;
    let lines = [text];
    if (widthOf(text) > maxW && text.includes(" ")) {
      const words = text.split(" ");
      let best = null;
      for (let k = 1; k < words.length; k++) {
        const a = words.slice(0, k).join(" ");
        const b = words.slice(k).join(" ");
        const m = Math.max(widthOf(a), widthOf(b));
        if (!best || m < best.m) best = { a, b, m };
      }
      lines = [best.a, best.b];
    }
    const cx = (i % 3) * TILE + TILE / 2;
    const cy = Math.floor(i / 3) * TILE + TILE / 2;
    const lineH = size * 1.25;
    // a single long word can't wrap, so shrink the whole label just enough to fit the orb
    const fit = Math.min(1, maxW / Math.max(...lines.map(widthOf)));
    c.save();
    c.translate(cx, cy);
    c.scale(fit, fit);
    lines.forEach((ln, j) => {
      let x = -widthOf(ln) / 2;
      const y = (j - (lines.length - 1) / 2) * lineH;
      for (const ch of ln) {
        c.fillText(ch, x, y);
        x += c.measureText(ch).width + track;
      }
    });
    c.restore();
  });
  return cv;
}

// write one shape into a data array
function setShape(data, i, x, y, r, seed) {
  data[i * 4] = x;
  data[i * 4 + 1] = y;
  data[i * 4 + 2] = r;
  data[i * 4 + 3] = seed;
}

// cheap repeatable pseudo-random number in [0, 1)
const hash1 = (n) => {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
};

// easing helpers
const easeOutBack = (q) => {
  const c1 = 1.1;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(q - 1, 3) + c1 * Math.pow(q - 1, 2);
};
const easeInCubic = (q) => q * q * q;
const easeInOut = (p) => (p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2);
const smoothstep = (a, b, v) => {
  const x = clamp01((v - a) / (b - a));
  return x * x * (3 - 2 * x);
};

// =====================================================================
// THE ORB: a living, draggable navigation cell
// Tap it and the pages bud off like cells dividing. Drag it to any of six
// anchors. Built once here so every page shares it and remembers its spot.
// =====================================================================
// The orbs are your projects. Edit this list to add or rename them (up to 5
// orbs). Each links to its card on the Projects page: give that card a matching
// id in projects.html (for example id="nibble").
const MAX_CELLS = 5;
// Drag an orb onto the main orb (or tap it) and these details appear:
// role, year and summary are the placeholders to replace with the real thing.
const PROJECTS = [
  { name: "Nibble", href: "projects.html#nibble", role: "Design & development", year: "2026",
    summary: "Placeholder: one sentence about what Nibble is and who it is for." },
  { name: "Orangeball", href: "projects.html#orangeball", role: "Your role", year: "2026",
    summary: "Placeholder: one sentence about this project." },
  { name: "Project Three", href: "projects.html#project-three", role: "Your role", year: "2026",
    summary: "Placeholder: one sentence about this project." },
].slice(0, MAX_CELLS);

const POSITIONS = [
  "top-left", "top-center", "top-right",
  "bottom-left", "bottom-center", "bottom-right",
];

const here = location.pathname.split("/").pop() || "index.html";

// =====================================================================
// NAME MENU: your name is a button. Hover it (desktop) and the site menu
// slides out sideways; press it and the menu stays open until you press it
// again, click elsewhere, or press Escape. Edit MENU to change the links.
// =====================================================================
const MENU = [
  { label: "about", href: "about.html" },
  { label: "photos", href: "photography.html" },
  { label: "contact", href: "contact.html" },
];

(function buildNameMenu() {
  const onLanding = document.body.classList.contains("landing");
  const nameEl = document.querySelector(".landing-name") || document.querySelector(".masthead");
  if (!nameEl) return;

  const row = document.createElement("div");
  row.className = "name-row " + (onLanding ? "on-landing" : "on-page");
  nameEl.parentNode.insertBefore(row, nameEl);

  // turn the name itself into a button
  const btn = document.createElement("button");
  btn.type = "button";
  if (onLanding) {
    while (nameEl.firstChild) btn.appendChild(nameEl.firstChild);
    nameEl.appendChild(btn); // the button lives inside the heading
    row.appendChild(nameEl);
  } else {
    btn.className = nameEl.className; // keep the masthead styling
    while (nameEl.firstChild) btn.appendChild(nameEl.firstChild);
    nameEl.remove();
    row.appendChild(btn);
  }
  btn.classList.add("name-btn");
  btn.setAttribute("aria-expanded", "false");
  btn.setAttribute("aria-controls", "name-menu");

  // inner pages also get a way back home (the name used to be that link)
  const items = (here === "index.html" ? [] : [{ label: "home", href: "index.html" }]).concat(MENU);
  const menu = document.createElement("div");
  menu.className = "name-menu";
  menu.id = "name-menu";
  const list = document.createElement("ul");
  items.forEach((m, i) => {
    const li = document.createElement("li");
    li.style.setProperty("--i", i);
    const a = document.createElement("a");
    a.href = m.href;
    a.textContent = m.label;
    if (m.href === here) a.setAttribute("aria-current", "page");
    li.appendChild(a);
    list.appendChild(li);
  });
  menu.appendChild(list);
  row.appendChild(menu);

  // The menu is open while you hover OR while it's pinned by pressing the name
  let hovering = false;
  let pinned = false;
  const sync = () => {
    const open = hovering || pinned;
    row.classList.toggle("is-open", open);
    row.classList.toggle("is-pinned", pinned);
    btn.setAttribute("aria-expanded", String(open));
  };
  btn.addEventListener("click", () => { pinned = !pinned; sync(); });

  if (matchMedia("(hover: hover) and (pointer: fine)").matches) {
    let timer;
    row.addEventListener("pointerenter", () => { clearTimeout(timer); hovering = true; sync(); });
    row.addEventListener("pointerleave", () => {
      timer = setTimeout(() => { hovering = false; sync(); }, 250);
    });
  }
  document.addEventListener("pointerdown", (e) => {
    if (e.target instanceof Element && !row.contains(e.target)) {
      pinned = false;
      hovering = false;
      sync();
    }
  });
  row.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { pinned = false; hovering = false; sync(); btn.focus(); }
  });
})();

// ----- Build the markup -----
const wrap = document.createElement("nav");
wrap.className = "orb-wrap";
wrap.setAttribute("aria-label", "Primary");

// The button is just the hit target. The ink is drawn on the big
// canvas behind everything.
const orb = document.createElement("button");
orb.className = "orb";
orb.type = "button";
orb.setAttribute("aria-label", "Projects. Drag to move.");
orb.setAttribute("aria-expanded", "false");
orb.setAttribute("aria-controls", "orb-menu");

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

// Small ink drops drifting in the empty margins beside the text column
// (inner pages only). side: l/r margin, fx: how far across it (0..1),
// y: height in vh, s: size px, dx/dy: how far it drifts, t: seconds per drift,
// d: start offset
const MARGIN_SPOTS = [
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
const hasMargins = !document.body.classList.contains("landing");

// The page links sit on top of the ink as crisp text
const labels = document.createElement("ul");
labels.className = "menu-box labels";
labels.id = "orb-menu";
PROJECTS.forEach((p, i) => {
  const li = document.createElement("li");
  li.style.setProperty("--i", i);
  const a = document.createElement("a");
  a.href = p.href;
  a.textContent = p.name;
  li.appendChild(a);
  labels.appendChild(li);
});

// The details panel: a hint while the orbs are out, the project's details once
// one has been dropped into the main orb. It lives inside the wrap so it always
// travels with the orb; placeDetail() decides which side it opens on.
const detail = document.createElement("div");
detail.className = "orb-detail";
detail.innerHTML =
  '<p class="orb-hint">drag a project onto the orb</p>' +
  '<div class="detail-card" role="region" aria-label="Project details" aria-live="polite">' +
  '<h2 class="d-title"></h2><p class="d-meta"></p><p class="d-sum"></p>' +
  '<a class="d-link"><span>view project</span> <span class="arrow">&#8599;&#xFE0E;</span></a></div>';
const dCard = detail.querySelector(".detail-card");
const dTitle = detail.querySelector(".d-title");
const dMeta = detail.querySelector(".d-meta");
const dSum = detail.querySelector(".d-sum");
const dLink = detail.querySelector(".d-link");

// The expanded project panel: the ink rectangle itself is drawn by the shader; this
// invisible box just catches the click that shrinks it back into the orb.
const panel = document.createElement("div");
panel.className = "orb-panel";
panel.setAttribute("aria-hidden", "true");

wrap.append(orb, labels, panel, detail);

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
  orb.setAttribute("aria-label", "Projects");
  slot.appendChild(wrap);
} else {
  wrap.dataset.pos = pos;
  document.body.appendChild(wrap);
}

// ----- The big ink canvas: covers the whole screen, behind the menu text -----
// One shader draws the orb, cells, spots and intro drop together so they
// can all melt into each other. It's capped to a pixel budget (and lowers its
// own resolution if the device struggles) so it stays smooth and cool.
const fieldCanvas = makeCanvas("ink-field");
document.body.appendChild(fieldCanvas);
const field = new InkCanvas(fieldCanvas);
const fieldData = new Float32Array(MAX_SHAPES * 4);
// The page names are carved out of the cells inside the shader. (If WebGL isn't
// available, the plain text on top stays visible instead.)
if (field.gl) {
  root.classList.add("ink-labels");
  field.setLabels(drawLabelAtlas(PROJECTS.map((p) => p.name)));
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => field.setLabels(drawLabelAtlas(PROJECTS.map((p) => p.name))));
  }
}
let W = 1;
let H = 1;
let resScale = 0;   // the drawing-buffer scale in use right now (0 = not chosen yet)
let resCap = 1;     // the best scale this screen should use
const PIXEL_BUDGET = 1.8e6;

// How far the expanded panel sits from the screen edges (set in style.css, read here
// so the ink rectangle and the click box always agree).
const panelGeom = { pad: 16, top: 80, bottom: 56 };
function readPanelGeom() {
  const cs = getComputedStyle(root);
  ["pad", "top", "bottom"].forEach((k) => {
    const v = parseFloat(cs.getPropertyValue("--panel-" + k));
    if (v >= 0) panelGeom[k] = v;
  });
}

function sizeField() {
  readPanelGeom();
  W = root.clientWidth;
  H = root.clientHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  resCap = Math.min(dpr, Math.sqrt(PIXEL_BUDGET / (W * H)));
  resScale = resScale ? Math.min(resScale, resCap) : resCap;
  field.resize(W, H, resScale);
}
sizeField();

// ----- Where each page cell sits -----
// Cells are spaced evenly around the orb. Angles are in degrees, measured
// clockwise from "3 o'clock" (the screen's y axis points down, so +90 is
// straight down and -90 is straight up).
//  - Landing page (orb in the middle): a full 360° ring, 72° apart.
//  - Floating orb: a full ring would run off the screen near an edge, so the
//    cells share an arc that faces into the page, still evenly spaced.
const CELL = 84; // cell diameter, px (matches the CSS). The carved names scale with it.
const GAP = 32;  // minimum space between neighbouring cells, px (enough that they stay separate pebbles)
const N = PROJECTS.length;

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
    radius = 128;
  } else {
    const [from, to] = ARCS[pos];
    step = N > 1 ? (to - from) / (N - 1) : 0;
    start = N > 1 ? from : (from + to) / 2; // a single orb sits in the middle of the arc
    // Narrow arcs need a bigger radius so neighbouring cells don't touch:
    // chord between neighbours = 2 * r * sin(step / 2), and we want
    // chord >= CELL + GAP.
    const halfStep = (Math.abs(step) / 2) * (Math.PI / 180);
    radius = N > 1 ? Math.max(132, (CELL + GAP) / (2 * Math.sin(halfStep))) : 150;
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
  placeDetail();
}

// The details open toward the middle of the page: below a top orb, above a bottom
// orb, and lined up with the orb's own edge so they never run off the screen.
function placeDetail() {
  const [row, col] = inline ? ["top", "center"] : pos.split("-");
  detail.dataset.v = row === "top" ? "below" : "above";
  detail.dataset.h = col;
}
layoutCells();

// ----- Open / close -----
function setOpen(open) {
  wrap.classList.toggle("is-open", open);
  orb.setAttribute("aria-expanded", String(open));
  startCells(open);
  wake();
}
const isOpen = () => wrap.classList.contains("is-open");

// ----- Animation state -----
// p = how far out a cell is: 0 = hidden inside the orb, 1 = at its spot on the ring
const cellAnim = PROJECTS.map(() => ({ p: 0, from: 0, to: 0, start: 0, dur: 1, opening: false }));
const hoverScale = PROJECTS.map(() => 1);
let blobScale = 1;
let spotsScale = 1;
let orbHovered = false;
let hoveredCell = -1;
let lastFrame = performance.now();
let lastDraw = 0;
let busy = true;
const wake = () => { busy = true; }; // go back to full frame rate (idle draws at ~30fps)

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

// =====================================================================
// DOCKING: drag a project orb onto the main orb (or just tap it) and the main
// orb swallows it; the project's details appear beside it. Tap the main orb to
// let it go and bring the other projects back.
//  held[i]: where a finger is holding orb i (x, y from the main orb's center),
//           w = how much that grip overrides its normal spot, dock = how far it
//           has melted into the main orb.
// =====================================================================
const DOCK_RADIUS = 72; // let go this close to the main orb's center and it docks
const held = PROJECTS.map(() => ({ x: 0, y: 0, tx: 0, ty: 0, w: 0, tw: 0, dock: 0, tdock: 0 }));
let carry = null;   // the orb being dragged right now: { i, id, sx, sy, moved }
let docked = -1;    // index of the docked project, or -1
let nearDock = false;
let hintSeen = false;
try { hintSeen = !!localStorage.getItem("dock-hint-seen"); } catch (e) {}
if (hintSeen) wrap.classList.add("hint-seen");

function dock(i, fromKeyboard) {
  const h = held[i];
  // start the melt from wherever the orb is right now (on its ring spot, or in a finger)
  h.x = cellPos[i].x * cellAnim[i].p * (1 - h.w) + h.x * h.w;
  h.y = cellPos[i].y * cellAnim[i].p * (1 - h.w) + h.y * h.w;
  h.w = 1;
  h.tw = 1;
  h.tx = h.ty = 0;
  h.tdock = 1;
  docked = i;
  nearDock = false;

  const p = PROJECTS[i];
  dTitle.textContent = p.name;
  dMeta.textContent = p.role + " \u00b7 " + p.year;
  dSum.textContent = p.summary;
  dLink.href = p.href;
  wrap.classList.add("is-docked");
  orb.setAttribute("aria-label", canExpand ? "Open " + p.name : "Release " + p.name + " and show all projects");

  if (!hintSeen) {
    hintSeen = true;
    wrap.classList.add("hint-seen");
    try { localStorage.setItem("dock-hint-seen", "1"); } catch (e) {}
  }
  setOpen(false); // the other orbs fold back into the main one
  // the labels are about to vanish, so a keyboard user's focus moves to the main orb
  // (a finger or mouse needs no focus, and would just get a focus ring)
  if (fromKeyboard) orb.focus({ preventScroll: true });
}

function undock(reopen) {
  if (docked < 0) return;
  collapse(true); // the whole card is fading away anyway, so no slide
  const h = held[docked];
  h.tw = 0;
  h.tdock = 0;
  docked = -1;
  wrap.classList.remove("is-docked");
  orb.setAttribute("aria-label", inline ? "Projects" : "Projects. Drag to move.");
  if (reopen) setOpen(true);
  wake();
}

// EXPANDING: tap the docked orb and it swells into a rectangle that spans the screen
// (the shader draws it, blended with the orb so it flows out of it), while the
// project's details slide down to the bottom edge. Tap the panel to fold it back.
const ex = { t: 0, on: false }; // t = progress 0..1 (eased in the frame loop)
const canExpand = !!field.gl;   // needs the shader; without WebGL a tap just releases the project

// The card moves between two layouts (under the orb / along the panel's bottom edge). Measure
// both and slide it from one to the other (FLIP), fading in so the re-flowed text doesn't jump.
function slideCard(before) {
  const after = dCard.getBoundingClientRect();
  const dx = before.left - after.left;
  const dy = before.top - after.top;
  dCard.classList.add("flip");
  const a = dCard.animate(
    [
      { transform: `translate(${dx}px, ${dy}px)`, opacity: 0 },
      { opacity: 1, offset: 0.35 },
      { transform: "none", opacity: 1 },
    ],
    { duration: reduceMotion ? 1 : 760, easing: "cubic-bezier(0.65, 0, 0.25, 1)" }
  );
  a.onfinish = a.oncancel = () => dCard.classList.remove("flip");
}

function expand() {
  if (docked < 0 || ex.on || !canExpand) return;
  const before = dCard.getBoundingClientRect();
  ex.on = true;
  wrap.classList.add("is-expanded");
  // A touch tap is followed by a synthetic click on whatever is under the finger. Keep the
  // new panel inert for a moment so that click can't land on it and fold it straight back.
  wrap.classList.add("is-settling");
  clearTimeout(ex.settle);
  ex.settle = setTimeout(() => wrap.classList.remove("is-settling"), 450);
  orb.setAttribute("aria-label", "Close " + PROJECTS[docked].name);
  slideCard(before);
  wake();
}

function collapse(skipSlide) {
  if (!ex.on) return;
  const before = dCard.getBoundingClientRect();
  ex.on = false;
  wrap.classList.remove("is-expanded");
  if (docked >= 0) orb.setAttribute("aria-label", "Open " + PROJECTS[docked].name);
  if (!skipSlide) slideCard(before);
  wake();
}

// the docked orb's tap / Enter: swell open, or (without WebGL) just let the project go
function toggleDocked() {
  if (!canExpand) undock(true);
  else if (ex.on) collapse();
  else expand();
}
panel.addEventListener("click", () => collapse());
dCard.addEventListener("click", (e) => {
  if (ex.on && !(e.target instanceof Element && e.target.closest("a"))) collapse();
});

// Press an orb: a small move is a drag (it follows the finger), no move is a tap.
labels.addEventListener("pointerdown", (e) => {
  const a = e.target instanceof Element && e.target.closest("a");
  if (!a || (e.pointerType === "mouse" && e.button !== 0)) return;
  carry = { i: [...labels.children].indexOf(a.parentNode), id: e.pointerId, sx: e.clientX, sy: e.clientY, moved: false };
  a.setPointerCapture(e.pointerId);
});

labels.addEventListener("pointermove", (e) => {
  if (!carry || e.pointerId !== carry.id) return;
  if (!carry.moved) {
    if (Math.hypot(e.clientX - carry.sx, e.clientY - carry.sy) < DRAG_THRESHOLD) return;
    carry.moved = true;
    wrap.classList.add("is-carrying");
  }
  const r = orb.getBoundingClientRect();
  const h = held[carry.i];
  h.x = e.clientX - (r.left + r.width / 2);
  h.y = e.clientY - (r.top + r.height / 2);
  h.tw = 1;
  nearDock = Math.hypot(h.x, h.y) < DOCK_RADIUS;
  wake();
});

function letGo(e, cancelled) {
  if (!carry || e.pointerId !== carry.id) return;
  const { i, moved } = carry;
  carry = null;
  wrap.classList.remove("is-carrying");
  if (!cancelled && (!moved || nearDock)) dock(i); // a tap, or dropped on the orb
  else held[i].tw = 0;                              // dropped elsewhere: it springs back to its spot
  nearDock = false;
  wake();
}
labels.addEventListener("pointerup", (e) => letGo(e, false));
labels.addEventListener("pointercancel", (e) => letGo(e, true));

// Pointer taps are handled above, so a click here is either a keyboard press
// (Enter on a focused orb, which has no pointer) or the tail of a drag. Both must not
// follow the link; the keyboard press docks it. Ctrl/Cmd/Shift-click still opens normally.
labels.addEventListener("click", (e) => {
  const a = e.target instanceof Element && e.target.closest("a");
  if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  if (e.detail === 0) dock([...labels.children].indexOf(a.parentNode), true);
});

// =====================================================================
// POINTER INK: the loose spots flee your pointer (or finger), and the orb
// leans toward it
// =====================================================================
const ptr = { x: -999, y: -999, active: false, lastMove: 0, touch: false };
const spotOff = SPOTS.map(() => ({ x: 0, y: 0 }));
const marginOff = MARGIN_SPOTS.map(() => ({ x: 0, y: 0 }));
const lean = { x: 0, y: 0 };

addEventListener("pointermove", (e) => {
  ptr.x = e.clientX;
  ptr.y = e.clientY;
  ptr.touch = e.pointerType === "touch";
  ptr.active = true;
  ptr.lastMove = performance.now();
  wake();
}, { passive: true });
root.addEventListener("pointerleave", () => { ptr.active = false; });
addEventListener("pointerup", (e) => { if (e.pointerType === "touch") ptr.active = false; });
addEventListener("blur", () => { ptr.active = false; });

// =====================================================================
// INTRO (landing page, once per visit): an ink drop falls from the top of the
// screen into the middle, splashes into the orb, flinging the little spots
// out around it, and then the letters of your name bleed in.
// =====================================================================
const nameEl = document.querySelector(".landing-name");
const forceIntro = new URLSearchParams(location.search).has("intro");
let seenIntro = false;
try { seenIntro = !!sessionStorage.getItem("introSeen"); } catch (e) {}
const playIntro = inline && !reduceMotion && (forceIntro || !seenIntro);
const intro = { on: false, t0: 0 };
const introActive = () => intro.on;

if (nameEl) {
  // split the name into letters so each can bleed in on its own
  // (the letters live inside the name button)
  const nameTarget = nameEl.querySelector(".name-btn") || nameEl;
  const text = nameTarget.textContent.trim();
  nameTarget.setAttribute("aria-label", text);
  nameTarget.textContent = "";
  [...text].forEach((ch, i) => {
    if (ch === " ") {
      nameTarget.appendChild(document.createTextNode(" "));
      return;
    }
    const s = document.createElement("span");
    s.className = "ch";
    s.setAttribute("aria-hidden", "true");
    s.style.setProperty("--ci", i);
    s.textContent = ch;
    nameTarget.appendChild(s);
  });
}
if (playIntro) {
  intro.on = true;
  intro.t0 = performance.now() + 250; // a short beat before it starts
  setTimeout(() => root.classList.add("intro-play"), 250);
  try { sessionStorage.setItem("introSeen", "1"); } catch (e) {}
} else {
  root.classList.remove("intro-pending");
}

// =====================================================================
// PROJECT CARD HOVER (projects page): hover a card and ink spreads out from
// your pointer across its image, with droplets leading the edge, and a
// "view project" label appears. Move away and it draws back.
// =====================================================================
const cards = [];
document.querySelectorAll(".project .photo").forEach((photo) => {
  const card = {
    photo,
    link: photo.closest(".project"),
    ink: null,
    canvas: null,
    label: null,
    data: new Float32Array(MAX_SHAPES * 4),
    reveal: 0,
    target: 0,
    cx: 0,
    cy: 0,
    w: 0,
    h: 0,
    seed: cards.length * 3.7,
  };

  const ensure = () => {
    if (card.ink) return;
    card.canvas = makeCanvas("card-ink");
    card.label = document.createElement("span");
    card.label.className = "card-label";
    card.label.textContent = "view project →";
    photo.append(card.canvas, card.label);
    card.ink = new InkCanvas(card.canvas);
  };
  const measure = () => {
    card.w = photo.clientWidth;
    card.h = photo.clientHeight;
    if (card.ink) card.ink.resize(card.w, card.h, Math.min(window.devicePixelRatio || 1, 2));
  };
  const toLocal = (e) => {
    const r = photo.getBoundingClientRect();
    card.cx = Math.min(r.width, Math.max(0, e.clientX - r.left));
    card.cy = Math.min(r.height, Math.max(0, e.clientY - r.top));
  };

  card.link.addEventListener("pointerenter", (e) => {
    if (reduceMotion || e.pointerType === "touch") return;
    ensure();
    measure();
    toLocal(e);
    card.target = 1;
    card.canvas.style.display = "block";
    wake();
  });
  card.link.addEventListener("pointermove", (e) => {
    if (card.target === 1) toLocal(e);
  });
  card.link.addEventListener("pointerleave", () => {
    card.target = 0;
    wake();
  });
  card.measure = measure;
  cards.push(card);
});

function updateCards(now, t, step, dt) {
  const smooth = (rate) => 1 - Math.exp(-dt * rate);
  for (const c of cards) {
    if (!c.ink) continue;
    const before = c.reveal;
    c.reveal += (c.target - c.reveal) * smooth(c.target ? 5.5 : 7);
    if (Math.abs(c.target - c.reveal) < 0.002) c.reveal = c.target;

    if (c.reveal <= 0) {
      if (before > 0) { c.ink.clear(); c.canvas.style.display = "none"; c.label.style.opacity = "0"; }
      continue;
    }
    // the ink front grows from the pointer until it covers the whole image
    const ox = c.cx - c.w / 2;
    const oy = c.cy - c.h / 2;
    const rMax = Math.hypot(Math.max(c.cx, c.w - c.cx), Math.max(c.cy, c.h - c.cy)) + 40;
    const R = c.reveal * rMax;
    c.data.fill(0);
    setShape(c.data, 0, ox, oy, R, c.seed + 1);
    // droplets just ahead of the front, so the edge melts and bulges as it spreads
    const lead = Math.pow(Math.sin(Math.PI * Math.min(1, c.reveal)), 0.7);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + c.seed + t * 0.18;
      const dist = R + 8 + 14 * Math.sin(t * 0.9 + k * 1.7);
      const r = (5 + 8 * hash1(k * 3.1 + c.seed)) * lead;
      setShape(c.data, 1 + k, ox + Math.cos(a) * dist, oy + Math.sin(a) * dist, r, c.seed + 2 + k);
    }
    c.ink.draw(c.data, step, t);
    c.label.style.opacity = smoothstep(0.7, 0.95, c.reveal).toFixed(3);
  }
}
const cardsBusy = () => cards.some((c) => c.ink && (c.reveal > 0 || c.target > 0));

// ----- The frame loop -----
let slowFrames = 0;
let frames = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  const t = reduceMotion ? 0 : (now / 1000) * LOOK.speed; // seconds; frozen if motion is reduced
  const step = reduceMotion || !LOOK.boil ? 0 : Math.floor(t * 9); // edge "boil": redrawn ~9x a second
  const smooth = (rate) => 1 - Math.exp(-dt * rate); // frame-rate independent easing

  // project cards animate on their own small canvases
  updateCards(now, t, step, dt);

  // When nothing is moving, draw at ~30fps instead of 60 (the drift is slow)
  if (!busy && !cardsBusy() && now - lastDraw < 32) return;

  // If the device can't keep up while busy, quietly lower the ink resolution
  if (busy && lastDraw) {
    frames++;
    slowFrames += now - lastDraw > 26 ? 1 : 0;
    if (frames >= 60) {
      if (slowFrames > 36 && resScale > 0.55) {
        resScale = Math.max(0.55, resScale * 0.8);
        field.resize(W, H, resScale);
      }
      frames = 0;
      slowFrames = 0;
    }
  }
  lastDraw = now;

  // --- where is everything? ---
  const orbRect = orb.getBoundingClientRect();
  const ox = orbRect.left + orbRect.width / 2;
  const oy = orbRect.top + orbRect.height / 2;
  const dragging = wrap.classList.contains("is-dragging");
  const introT = intro.on ? (now - intro.t0) / 1000 : 99;
  if (intro.on && introT > 2.6) {
    intro.on = false;
    root.classList.remove("intro-pending", "intro-play");
  }

  // --- the pointer: is it active? ---
  const pointerNear = LOOK.pointer && !reduceMotion && ptr.active && !introActive();

  // --- the orb: drifts gently, pulses, swells on hover / shrinks when open ---
  const w = (2 * Math.PI) / 9;
  const driftX = 3 * Math.sin(w * t);
  const driftY = -3.5 + 3.5 * Math.sin(w * t + 4);
  const target = dragging ? 1.2 : nearDock ? 1.3 : docked >= 0 ? 1.2 : isOpen() ? 0.85 : orbHovered ? 1.1 : 1;
  blobScale += (target - blobScale) * smooth(9);
  const pulse = 1 + 0.035 * (1 - Math.cos((2 * Math.PI * t) / 4.5));
  // during the intro the orb is born when the falling drop lands
  const orbIntro = introT < 0.85 ? 0 : easeOutBack(clamp01((introT - 0.85) / 0.55));

  // the orb leans toward a nearby pointer
  let leanTx = 0;
  let leanTy = 0;
  if (pointerNear) {
    const dx = ptr.x - ox;
    const dy = ptr.y - oy;
    const dist = Math.hypot(dx, dy) || 1;
    if (dist < 260) {
      const pull = Math.min(12, (260 - dist) * 0.06);
      leanTx = (dx / dist) * pull;
      leanTy = (dy / dist) * pull;
    }
  }
  lean.x += (leanTx - lean.x) * smooth(6);
  lean.y += (leanTy - lean.y) * smooth(6);

  fieldData.fill(0);
  const put = (i, x, y, r, seed) => setShape(fieldData, i, x - W / 2, y - H / 2, r, seed);

  // the panel grows out of the orb: progress eases in and out, and the orb itself
  // is absorbed into it once the rectangle has taken over
  ex.t = clamp01(ex.t + (ex.on ? 1 : -1) * (reduceMotion ? 1 : dt / (ex.on ? 0.85 : 0.7)));
  const e = easeInOut(ex.t);
  const orbR = 28 * blobScale * pulse * orbIntro;

  put(I_ORB, ox + driftX + lean.x, oy + driftY + lean.y, orbR * (1 - smoothstep(0.25, 0.7, e)), 1);

  if (ex.t > 0) {
    const { pad, top, bottom } = panelGeom;
    const rw = W - 2 * pad;
    const rh = Math.max(0, H - top - bottom);
    const start = orbR * 0.6; // begins hidden inside the orb
    const eW = easeInOut(clamp01(e * 1.12)); // the width leads the height a little: more liquid
    const hw = start + (rw / 2 - start) * eW;
    const hh = start + (rh / 2 - start) * e;
    const bx = ox + (pad + rw / 2 - ox) * e;
    const by = oy + (top + rh / 2 - oy) * e;
    const corner = Math.min(Math.min(hw, hh), start + (24 - start) * e);
    field.box[0] = bx - W / 2;
    field.box[1] = by - H / 2;
    field.box[2] = hw;
    field.box[3] = hh;
    field.boxP[0] = corner;
    field.boxP[1] = smoothstep(0, 0.2, e);
  } else {
    field.box[2] = 0; // no panel
  }

  // --- cells: travel between the orb's center and their spot on the ring.
  //     The shader blends them with the orb, so a neck of ink stretches between
  //     them and pinches off as they leave (and re-joins as they return). ---
  let cellsMoving = false;
  cellAnim.forEach((c, i) => {
    let p;
    if (now < c.start) {
      p = c.from;
    } else {
      const q = Math.min(1, (now - c.start) / c.dur);
      p = c.from + (c.to - c.from) * (c.opening ? easeOutBack(q) : easeInCubic(q));
    }
    if (now < c.start + c.dur) cellsMoving = true;
    c.p = p;
    // a finger (or a dock) can hold the cell away from its normal spot
    const h = held[i];
    h.w += (h.tw - h.w) * smooth(22);
    h.dock += (h.tdock - h.dock) * smooth(6);
    h.x += (h.tx - h.x) * (h.tdock ? smooth(14) : 0); // docking pulls it to the orb's center
    h.y += (h.ty - h.y) * (h.tdock ? smooth(14) : 0);
    if (h.tw === 0 && h.w < 0.003) h.w = 0;
    if (Math.abs(h.w - h.tw) > 0.004 || Math.abs(h.dock - h.tdock) > 0.004) cellsMoving = true;
    field.ta[1 + i] = smoothstep(0.6, 0.95, p) * (1 - h.dock); // the name appears once the cell has mostly separated
    hoverScale[i] += ((hoveredCell === i ? 1.1 : 1) - hoverScale[i]) * smooth(14);
    // parked cells (p near 0) shrink to nothing so they don't fatten the orb they hide in
    const grow = clamp01(p / 0.14);
    const radius = (CELL / 2) * (0.35 + 0.65 * p) * hoverScale[i] * grow * grow * (3 - 2 * grow) * (1 - h.dock);
    const cx = cellPos[i].x * p * (1 - h.w) + h.x * h.w;
    const cy = cellPos[i].y * p * (1 - h.w) + h.y * h.w;
    put(I_CELL + i, ox + cx, oy + cy, Math.max(0, radius) * orbIntro, 2 + i * 3.1);
  });

  // --- spots circle the orb, swinging in (melting into it) and out; they
  //     shrink away while the menu is open to make room for the cells.
  //     Spots flee a nearby pointer. ---
  const spotTarget = isOpen() || ex.on ? 0 : 1;
  spotsScale += (spotTarget - spotsScale) * smooth(8);
  SPOTS.forEach((sp, i) => {
    const tt = t - sp.d; // d is a negative start offset
    const sign = sp.dir === "reverse" ? -1 : 1;
    const angle = sign * 2 * Math.PI * (tt / sp.t);
    const q = (tt / sp.w) % 2; // 0..1 swing out, 1..2 swing back
    const u = q < 1 ? q : 2 - q;
    const eased = 0.5 - 0.5 * Math.cos(Math.PI * u);
    const r = sp.r1 + (sp.r2 - sp.r1) * eased;
    // intro: spots are flung out from the splash, one after another
    const qi = introT < 99 ? clamp01((introT - 0.9 - i * 0.04) / 0.9) : 1;
    const fling = 1 - Math.pow(1 - qi, 3);
    const rr = r * (0.2 + 0.8 * fling);
    let x = ox + rr * Math.cos(angle);
    let y = oy + rr * Math.sin(angle);
    // flee the pointer
    const off = spotOff[i];
    let tx = 0;
    let ty = 0;
    if (pointerNear) {
      const dx = x - ptr.x;
      const dy = y - ptr.y;
      const dist = Math.hypot(dx, dy) || 1;
      if (dist < 110) {
        const push = Math.pow((110 - dist) / 110, 2) * 60;
        tx = (dx / dist) * push;
        ty = (dy / dist) * push;
      }
    }
    off.x += (tx - off.x) * smooth(9);
    off.y += (ty - off.y) * smooth(9);
    put(I_SPOT + i, x + off.x, y + off.y, LOOK.spots ? (sp.s / 2) * spotsScale * fling : 0, 20 + i * 1.7);
  });

  // --- intro: the falling drop (uses the drop slots) ---
  if (introT < 0.95) {
    const fall = (tt) => {
      const q = clamp01(tt / 0.85);
      return -50 + (oy + driftY + 50) * q * q; // speeds up like gravity
    };
    const gone = 1 - smoothstep(0.82, 0.9, introT);
    put(I_DROP, ox, fall(introT), 11 * gone, 70);
    [8, 6, 4].forEach((r, k) => {
      put(I_DROP + 1 + k, ox, fall(Math.max(0, introT - 0.05 * (k + 1))), r * gone, 71 + k);
    });
  }

  // --- margin spots (inner pages) drift in the empty strips beside the text ---
  if (hasMargins && LOOK.spots && W >= 760) {
    const g = Math.max(0, (W - 520) / 2);
    MARGIN_SPOTS.forEach((sp, i) => {
      const tt = t - sp.d;
      const q = (tt / sp.t) % 2; // drifts out and back, easing at both ends
      const u = q < 1 ? q : 2 - q;
      const eased = 0.5 - 0.5 * Math.cos(Math.PI * u);
      let x = (sp.side === "l" ? g * sp.fx : W - g * sp.fx) + sp.dx * eased;
      let y = (H * sp.y) / 100 + sp.dy * eased;
      const off = marginOff[i];
      let tx = 0;
      let ty = 0;
      if (pointerNear) {
        const dx = x - ptr.x;
        const dy = y - ptr.y;
        const dist = Math.hypot(dx, dy) || 1;
        if (dist < 120) {
          const push = Math.pow((120 - dist) / 120, 2) * 60;
          tx = (dx / dist) * push;
          ty = (dy / dist) * push;
        }
      }
      off.x += (tx - off.x) * smooth(9);
      off.y += (ty - off.y) * smooth(9);
      put(I_MARGIN + i, x + off.x, y + off.y, sp.s / 2, 40 + i * 2.3);
    });
  }

  field.draw(fieldData, step, t);

  // Are we at rest? If so the loop drops to ~30fps until something wakes it.
  busy =
    dragging ||
    carry ||
    ex.t !== (ex.on ? 1 : 0) ||
    cellsMoving ||
    introT < 99 ||
    pointerNear ||
    Math.abs(blobScale - target) > 0.004 ||
    Math.abs(spotsScale - spotTarget) > 0.01 ||
    hoverScale.some((h, i) => Math.abs(h - (hoveredCell === i ? 1.1 : 1)) > 0.004);
}
requestAnimationFrame(frame);

orb.addEventListener("pointerenter", () => { orbHovered = true; wake(); });
orb.addEventListener("pointerleave", () => { orbHovered = false; wake(); });
labels.addEventListener("pointerover", (e) => {
  const li = e.target.closest("li");
  hoveredCell = li ? [...labels.children].indexOf(li) : -1;
  wake();
});
labels.addEventListener("pointerleave", () => { hoveredCell = -1; wake(); });

addEventListener("resize", () => {
  sizeField();
  cards.forEach((c) => c.measure());
  wake();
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
  wake();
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
  } else if (docked >= 0) {
    toggleDocked(); // swell the project open (or fold it back)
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
    if (docked >= 0) toggleDocked();
    else setOpen(!isOpen());
    return;
  }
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

// Escape closes everything: the ring of projects and any docked details
// (Escape steps back one level at a time: panel -> docked orb -> everything closed)
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (ex.on) { collapse(); return; }
  if (isOpen() || docked >= 0) {
    undock(false);
    setOpen(false);
  }
});

// Click anywhere else closes the menu
document.addEventListener("pointerdown", (e) => {
  if (wrap.contains(e.target)) return;
  if (isOpen()) setOpen(false);
  if (docked >= 0) undock(false); // clicking away lets a docked project go (and folds its panel)
});

// Set the starting theme (reads the ink color from the CSS, so this goes last)
applyTheme(theme, false);
