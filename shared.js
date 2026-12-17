// WHAT EVERY PAGE SHARES: the clock, light and dark, the ink itself, the melting text, the header and
// its menu. Every page loads this file first. Then:
//   script.js  the orbs and the photos (every page but the lab)
//   lab.js     the lab's drops of ink (lab.html only)
// Those two use what's declared in here: a "const" or "class" at the top level of one file can be used
// by the files loaded after it on the same page.
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const root = document.documentElement;

// ---------- Haptics (phones only): a small tick under your finger for the orb moments ----------
// Android: the vibration API, with a different feel per moment.
// iPhone: Safari has no vibration API, but pressing an iOS "switch" toggle gives a light system
// tick (iOS 18 and later). So we press a hidden one. iPhones only allow it during a tap or release,
// so they feel taps, drops and docks, but not the moments in the middle of a drag.
const haptic = (() => {
  if (!matchMedia("(pointer: coarse)").matches) return () => {};
  const PATTERNS = {
    tap: 8,            // open / close the orbs, open / fold a project
    pick: 6,           // a project orb comes off the page under your finger
    near: 10,          // close enough to the center to drop it in
    dock: [12, 45, 20],// it's in: a soft double "thunk"
    bump: 5,           // two orbs knock into each other
  };
  let last = 0;
  const ready = (kind) => {
    const now = performance.now();
    if (now - last < 70 && kind !== "dock") return false; // never a buzz of ticks (but always the dock)
    last = now;
    return true;
  };
  if (typeof navigator.vibrate === "function") {
    return (kind) => { if (ready(kind)) { try { navigator.vibrate(PATTERNS[kind] || 8); } catch (e) {} } };
  }
  return (kind) => {
    if (!ready(kind)) return;
    const label = document.createElement("label");
    label.setAttribute("aria-hidden", "true");
    label.style.display = "none";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.setAttribute("switch", "");
    label.appendChild(input);
    label.addEventListener("click", (e) => e.stopPropagation()); // nobody else should hear this click
    document.head.appendChild(label);
    label.click();
    label.remove();
  };
})();
const clamp01 = (v) => Math.min(1, Math.max(0, v));

// =====================================================================
// EASY SETTINGS: edit these
// =====================================================================
// The "now" line shown on the landing page and in every footer.
//   doing:    what you're up to right now (leave "" for none)
//   city:     where you are (shown after your local time: "9:41:05 pm in Honolulu, Hawaii")
//   timeZone: your time zone, like "America/New_York" or "Europe/London"
//             (leave as undefined to show each visitor's own clock instead)
const NOW = { doing: "", city: "Honolulu, Hawaii", timeZone: "Pacific/Honolulu" };

// ---------- Footer year ----------
document.querySelectorAll("[data-year]").forEach((el) => {
  el.textContent = new Date().getFullYear();
});

// ---------- "Now" line: what you're doing + your local time ----------
// The words go in a span of their own, so rewriting them every second leaves the light/dark dot
// after them alone (see "Light / dark mode").
const nowEls = [...document.querySelectorAll("[data-now]")].map((el) => {
  const words = document.createElement("span");
  el.prepend(words);
  return words;
});
function updateNow() {
  let time = "";
  try {
    time = new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      minute: "2-digit",
      second: "2-digit",
      timeZone: NOW.timeZone,
    }).format(new Date()).toLowerCase();
  } catch (e) {} // an invalid time zone name just hides the time
  // "9:41:05 pm in Honolulu, Hawaii". filter(Boolean) drops whatever's empty first, so a missing
  // time leaves just the city (no dangling "in"), and "doing", if you fill it in, goes in front.
  const when = [time, NOW.city].filter(Boolean).join(" in ");
  const text = [NOW.doing, when].filter(Boolean).join(" · ");
  nowEls.forEach((el) => { el.textContent = text; });
}
updateNow();
setInterval(updateNow, 1000);

// ---------- Light / dark mode ----------
// Dark mode flips the page to black and the ink to white (see the CSS variables).
// The site matches the visitor's system setting, and follows it live if it changes (say, a phone
// switching to dark at sunset). The tiny dot at the end of the clock line flips it by hand. That
// choice is kept for the visit (sessionStorage: this tab, from page to page; the little script at the
// top of each page reads it back before anything is drawn, so there's no flash of the other theme),
// until the system setting itself changes, which then wins again.
const darkQuery = matchMedia("(prefers-color-scheme: dark)");
let theme = root.dataset.theme === "dark" ? "dark" : "light"; // (what the top of the page chose)
root.dataset.theme = theme;

const inkCanvases = []; // every ink canvas, so a theme change can recolor them
let INK_RGB = [10 / 255, 10 / 255, 12 / 255];

function readInkColor() {
  const hex = getComputedStyle(root).getPropertyValue("--accent").trim().replace("#", "");
  if (hex.length === 6) {
    INK_RGB = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  }
}

// The switch: a dot in the bottom-left, no words (a screen reader hears its label). One per clock:
// - on the home page the clock and the sign-off have the bottom-right corner, so the dot gets a line
//   of its own in the other corner: a copy of the clock's line with no words in it. Because it's the
//   same kind of line as the sign-off under the clock (same font size, same height, same distance
//   from the bottom), the dot lands on exactly the same baseline as the ©, with no measuring.
// - everywhere else the clock is down in the footer, and the dot leads it.
// Pointed at, the dot says what a click will do, just to its right: "let there be light" (in dark
// mode) or "let there be darkness" (in light mode); applyTheme below picks the words. On the other
// pages that's where the time is, so the two share one spot (a .now-swap: both in the same place,
// see style.css) and the time steps aside while the dot speaks.
const themeSays = [];
const themeDots = [...document.querySelectorAll("[data-now]")].map((el, i) => {
  const dot = document.createElement("button");
  dot.type = "button";
  dot.className = "theme-dot";
  dot.addEventListener("click", () => applyTheme(theme === "dark" ? "light" : "dark", true));
  const say = document.createElement("span");
  say.className = "theme-say";
  say.setAttribute("aria-hidden", "true"); // (a screen reader hears the dot's own label instead)
  themeSays.push(say);
  const swap = document.createElement("span");
  swap.className = "now-swap";
  if (!el.closest(".site-footer")) { // (the home page's own clock)
    const corner = document.createElement("p");
    corner.className = "now theme-corner";
    swap.append(say);
    corner.append(dot, swap);
    el.after(corner);
  } else {
    nowEls[i].replaceWith(swap); // (the time's words, from the "Now" line above)
    swap.append(nowEls[i], say);
    el.prepend(dot);
  }
  return dot;
});

// save: true when it was the dot (keep the choice for the visit), not the system
function applyTheme(next, save) {
  theme = next;
  root.dataset.theme = next;
  if (save) { try { sessionStorage.setItem("theme", next); } catch (e) {} }
  themeDots.forEach((d) => d.setAttribute("aria-label", `Switch to ${next === "dark" ? "light" : "dark"} mode`));
  themeSays.forEach((s) => { s.textContent = next === "dark" ? "let there be light" : "let there be darkness"; });
  readInkColor();
  inkCanvases.forEach((c) => c.setInk(INK_RGB));
}
// the system switched between light and dark: follow it, and forget the dot's choice
darkQuery.addEventListener("change", (e) => {
  try { sessionStorage.removeItem("theme"); } catch (err) {}
  applyTheme(e.matches ? "dark" : "light", false);
});

// =====================================================================
// INK, DRAWN ON THE GPU (WebGL)
// All the black ink (the orb, the project orbs, the drips, the project-card
// hover) is drawn by one small fragment shader. For every pixel the shader asks
// "how far am I from each ink circle?" and blends those distances together, so
// nearby circles melt into one another and stretch apart with a neck, like
// cells dividing. Each circle's outline breathes slowly between a soft oval,
// egg and pebble shape. Doing this per pixel on the graphics chip is what
// keeps it smooth.
// =====================================================================

// Slots in the shape list. Each shape is [x, y, radius, seed]; radius 0 = unused.
const I_ORB = 0;      // 1  the main orb
const I_CELL = 1;     // 5  project orbs
const I_DRIP = 6;     // 5  drips running from the project orbs into the main orb
const I_RING = 11;    // 6  the beads the orb dreams in while it's asleep
const I_DROP = 17;    // 4  the falling drop in the intro (from here on, shapes melt only with each other)
const MAX_SHAPES = 21;
const RING_K = 6;     // px: the dream beads blend with a tighter reach than the rest of the ink (INK.k), so they can sit close without being pulled together

// The ink: k = how far apart shapes can be and still melt together (px);
// harm = how much each outline breathes between oval / egg / pebble (always convex);
// speed = how fast everything moves (1 = normal).
const INK = { k: 14, harm: 0.085, speed: 0.55 };

const VERT = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FRAG = `
#ifdef HAS_DERIV
#extension GL_OES_standard_derivatives : enable
#endif
precision highp float;
uniform vec2 uRes;               // canvas size in CSS px
uniform vec4 uS[${MAX_SHAPES}];  // each ink circle: x, y (px from canvas center), radius, seed
uniform float uTime;             // seconds: drives the slow, smooth wobble
uniform float uK;                // how far apart shapes can be and still melt together
uniform float uRingK;            // the same for the dream beads (tighter, see RING_K)
uniform float uSplit;            // shapes from this index on (the intro drop) melt only with each other
uniform float uHarm;             // smooth, convex shape change (0 = off)
uniform vec3 uInk;
uniform vec4 uDef[6];            // per-orb jelly: stretch direction (x, y) and amount (z; below 0 squeezes instead); slot 0 = the main orb
uniform vec4 uBox;               // a rounded rectangle: center x, y, half width, half height (px); half width 0 = none
uniform vec3 uBoxP;              // its corner radius, how strongly it blends in (0..1), and how far it's turned (radians, clockwise)
uniform vec4 uNeck[5];           // per project orb: a strand of ink back to the main orb, like pulled gum:
                                 // waist radius (middle), root radius (where it meets each orb), strength (0 = none),
                                 // and how far its two halves have slid apart after the snap (0 = joined, 1 = all the way home)
varying vec2 vUv;

// signed distance to one ink circle (negative inside, positive outside). Its radius
// changes smoothly with angle (two gentle waves: an oval and an egg shape); waves this
// small can't make a dent, so the shape stays convex as it slowly breathes.
float inkDist(vec4 s, vec2 p) {
  vec2 q = p - s.xy;
  float th = atan(q.y, q.x);
  float bend = cos(2.0 * th + s.w * 5.1 + uTime * 0.6) + 0.4 * cos(3.0 * th + s.w * 2.3 - uTime * 0.45);
  return length(q) - s.z * (1.0 + uHarm * bend);
}

// a gum strand's thickness at g (0 = where it leaves the main orb, 1 = where it meets the project orb):
// thick at both roots, thinnest in the middle
float neckR(vec4 nk, float g) {
  float m = abs(2.0 * clamp(g, 0.0, 1.0) - 1.0);    // 0 in the middle, 1 at either end
  return mix(nk.x, nk.y, m * m * (3.0 - 2.0 * m));
}

// signed distance to a rounded rectangle (negative inside), turned by uBoxP.z: the point is turned
// the other way round the box's middle first, into the box's own straight-up frame
float boxDist(vec2 p) {
  vec2 d = p - uBox.xy;
  float c = cos(uBoxP.z), s = sin(uBoxP.z);
  d = vec2(c * d.x + s * d.y, -s * d.x + c * d.y);
  vec2 q = abs(d) - uBox.zw + uBoxP.x;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uBoxP.x;
}

void main() {
  vec2 p = vec2((vUv.x - 0.5) * uRes.x, (0.5 - vUv.y) * uRes.y); // y down, like the page
  // Smooth union of all circles (an exponential "metaball" blend). Where two
  // circles are close, the blend bridges the gap with a neck; as they move
  // apart the neck thins and pinches off.
  float sumBig = 0.0;
  float sumSmall = 0.0;
  float sumRing = 0.0; // the dream beads blend on their own, tighter (see RING_K)
  for (int i = 0; i < ${MAX_SHAPES}; i++) {
    vec4 s = uS[i];
    if (s.z <= 0.0) continue;
    if (length(p - s.xy) - s.z > 90.0) continue; // too far to matter: skip the noise and exp
    // Jelly: an orb under motion is stretched along its direction of travel and squeezed across it
    // (the same area, like a water balloon). We look the shape up through the opposite squash.
    vec2 pp = p;
    float dscale = 1.0;
    if (i <= 5) {
      vec4 df = uDef[i];
      if (abs(df.z) > 0.001) {
        vec2 q0 = p - s.xy;
        vec2 dir = df.xy;
        vec2 perp = vec2(-dir.y, dir.x);
        float k1 = 1.0 + df.z;
        pp = s.xy + dir * (dot(q0, dir) / k1) + perp * (dot(q0, perp) * sqrt(k1));
        dscale = inversesqrt(k1);
      }
    }
    float d = inkDist(s, pp) * dscale;
    // Even a tiny shape adds as much ink to its neighbours as a dot would, so one that appears or
    // vanishes makes them jump (three project orbs shrinking away into the main orb left it ~5px too
    // big until the moment they hit zero). So every shape fades its pull in as it grows from nothing,
    // and out as it shrinks back to nothing.
    float wgt = smoothstep(0.0, 5.0, s.z);
    if (i >= ${I_RING} && i < ${I_RING + 6}) sumRing += smoothstep(0.0, 1.5, s.z) * exp(-d / uRingK); // (beads keep clear of everything, so they only need a short fade)
    else if (float(i) < uSplit) sumBig += wgt * exp(-d / uK);
    else sumSmall += wgt * exp(-d / uK);
  }
  // Gum strands: while a project orb is dividing off, a strand of ink runs from the main orb to it,
  // thick where it meets each orb and thin in the middle (never thinner than a thread, so it can't
  // pinch into a point). It is really two halves, one from each orb, that meet in the middle. They
  // are joined as exact shapes (the nearer of the two counts), so where they meet they make one
  // strand with no seam or bulge. To snap, each half's end simply backs off toward its own orb: the
  // ends are round caps, so the snapped halves are round-tipped stubs sinking home, never points.
  for (int j = 0; j < 5; j++) {
    vec4 nk = uNeck[j];
    if (nk.z <= 0.001) continue;
    vec4 a = uS[0];
    vec4 b = uS[j + 1];
    vec2 ab = b.xy - a.xy;
    float L = length(ab);
    if (L < 1.0) continue;
    vec2 dir = ab / L;
    float along = dot(p - a.xy, dir);
    float tc = clamp(along, 0.0, L);                 // nearest point along the line between the two centers
    float off = length(p - (a.xy + dir * tc));       // how far this pixel is from that line
    if (off - nk.y > 90.0) continue;
    float gap = max(L - a.z - b.z, 1.0);
    // where each half ends (px along the line): both at the middle until the snap, then backing off
    // until they're 16px inside their own orbs
    float mid = a.z + 0.5 * gap;
    float back = nk.w * (0.5 * gap + 16.0);
    float e1 = max(mid - back, 0.0);                 // the main orb's half runs from its center to here
    float e2 = min(mid + back, L);                   // the project orb's half runs from here to its center
    float t1 = clamp(along, 0.0, e1);
    float t2 = clamp(along, e2, L);
    float d1 = length(p - (a.xy + dir * t1)) - neckR(nk, (t1 - a.z) / gap);
    float d2 = length(p - (a.xy + dir * t2)) - neckR(nk, (t2 - a.z) / gap);
    sumBig += nk.z * exp(-min(d1, d2) / uK);
  }
  // the expanded project panel melts into the same ink as everything else
  if (uBox.z > 0.0) sumBig += uBoxP.y * exp(-boxDist(p) / uK);
  float fieldBig = -uK * log(max(sumBig, 1e-6));
  // the dream beads join the rest with their own tighter blend, so they stay separate beads
  if (sumRing > 0.0) fieldBig = -uRingK * log(exp(-fieldBig / uRingK) + sumRing);
  float fieldSmall = -uK * log(max(sumSmall, 1e-6));
  float field = min(fieldBig, fieldSmall);
  // anti-aliased edge one screen pixel wide, measured from how steeply the field changes here. A fixed
  // width would smear into a grey haze wherever two shapes are just touching (the field goes flat there).
#ifdef HAS_DERIV
  float aa = clamp(0.75 * fwidth(field), 0.05, 0.7);
#else
  float aa = 0.7;
#endif
  float a = 1.0 - smoothstep(-aa, aa, field); // anti-aliased edge
  gl_FragColor = vec4(uInk * a, a);             // premultiplied alpha
}`;

class InkCanvas {
  constructor(canvas) {
    this.canvas = canvas;
    this.w = 1;
    this.h = 1;
    this.res = 1; // drawing-buffer pixels per CSS pixel
    this.def = new Float32Array(24); // jelly per orb slot: stretch direction x, y, amount, unused
    this.ringK = INK.k;
    this.neck = new Float32Array(20); // gum strand per project orb: waist radius, root radius, strength, how far apart
    this.box = new Float32Array(4);  // rounded rectangle: center x, y, half width, half height (0 = off)
    this.boxP = new Float32Array(3); // its corner radius, blend strength, turn (radians)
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
    const deriv = gl.getExtension("OES_standard_derivatives");
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, (deriv ? "#define HAS_DERIV\n" : "") + FRAG));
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
      res: U("uRes"), s: U("uS"), time: U("uTime"),
      k: U("uK"), split: U("uSplit"), harm: U("uHarm"), ink: U("uInk"), box: U("uBox"), boxP: U("uBoxP"), def: U("uDef"), neck: U("uNeck"), ringK: U("uRingK"),
    };
    gl.uniform1f(this.u.k, INK.k);
    gl.uniform1f(this.u.split, I_DROP);
    gl.uniform1f(this.u.harm, INK.harm);
    gl.uniform3fv(this.u.ink, INK_RGB);
    gl.clearColor(0, 0, 0, 0);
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
  draw(data, time) {
    const gl = this.gl;
    if (gl) {
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform4fv(this.u.s, data);
      gl.uniform4fv(this.u.def, this.def);
      gl.uniform4fv(this.u.neck, this.neck);
      gl.uniform1f(this.u.ringK, this.ringK);
      gl.uniform4fv(this.u.box, this.box);
      gl.uniform3fv(this.u.boxP, this.boxP);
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

// =====================================================================
// TEXT MORPH: one piece of text melts into another like ink (used for your name
// and the hint under the orbs).
//
// How: when a morph starts, both words are drawn once and turned into a
// "distance map": every pixel stores how far it is from the nearest letter edge
// (negative inside a letter). Blurring a word and then keeping only its darker
// half (the classic "gooey" trick) is the same as softening that distance and
// cutting it at a level, so the graphics chip can do the whole melt each frame
// from the two maps. Nothing is re-blurred by the browser, so it stays smooth.
// While nothing is morphing, the real text is shown (crisp, selectable, readable
// by screen readers); the canvas only covers it during a morph.
// =====================================================================
const MORPH_BLUR = 0.12;   // how soft the words get as they melt (in em); higher = gooier, lower = more legible
const MORPH_WOBBLE = 0.035; // how much the melting edges ripple (in em)

const TM_VERT = `
attribute vec2 aPos;
varying vec2 vUv;
void main() { vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;
const TM_FRAG = `
#ifdef HAS_DERIV
#extension GL_OES_standard_derivatives : enable
#endif
precision highp float;
uniform sampler2D uT;   // the two distance maps: (r, g) = old word, (b, a) = new word, 16 bits each
uniform vec2 uSize;     // canvas size in device pixels
uniform float uRange;   // the distances stored run from -uRange to +uRange device pixels
uniform float uF;       // morph progress 0..1
uniform float uSoftA;   // how soft (blurred) the old word is right now, in device pixels
uniform float uSoftB;   // ...and the new word
uniform float uWob;     // ripple size right now, in device pixels
uniform float uFreq;    // ripple spacing (scales with the letter size)
uniform float uTime;
uniform vec3 uColor;
uniform float uAlpha;
varying vec2 vUv;
float dec(vec2 hl) { return ((hl.x * 65280.0 + hl.y * 255.0) / 65535.0 - 0.5) * 2.0 * uRange; }
void main() {
  vec4 t = texture2D(uT, vec2(vUv.x, 1.0 - vUv.y));
  vec2 px = vUv * uSize;
  // a slow ripple, so the melting edges look liquid rather than just soft
  vec2 g = px * uFreq;
  float n = sin(g.x * 1.0 + uTime * 2.3) * sin(g.y * 1.4 - uTime * 1.9) + 0.6 * sin((g.x - g.y) * 0.6 + uTime * 3.1);
  float dA = dec(t.rg) + n * uWob;
  float dB = dec(t.ba) - n * uWob;
  // each word is softer the further it is from being the one shown (the leaving word melts into a
  // blob, the arriving word firms up out of one), and counts for less
  float sA = 0.5 + uSoftA;
  float sB = 0.5 + uSoftB;
  float cA = clamp(0.5 - dA / (2.0 * sA), 0.0, 1.0);
  float cB = clamp(0.5 - dB / (2.0 * sB), 0.0, 1.0);
  float wa = pow(1.0 - uF, 0.4);
  float wb = pow(uF, 0.4);
  float c = wa * cA + wb * cB;
  // keep only the denser half: two soft words fuse into one shape with a firm edge, about one
  // device pixel wide (fwidth = how much c changes from this pixel to the next)
#ifdef HAS_DERIV
  float slope = fwidth(c);
#else
  float slope = wa / (2.0 * sA) + wb / (2.0 * sB);
#endif
  float a = clamp((c - 0.5) / max(slope, 0.001) + 0.5, 0.0, 1.0);
  gl_FragColor = vec4(uColor * a, a) * uAlpha;
}`;

// distance transform (Felzenszwalb & Huttenlocher), as used for font distance fields
const TM_INF = 1e20;
function tmEdt1d(grid, offset, stride, length, f, v, z) {
  v[0] = 0; z[0] = -TM_INF; z[1] = TM_INF; f[0] = grid[offset];
  for (let q = 1, k = 0, s = 0; q < length; q++) {
    f[q] = grid[offset + q * stride];
    const q2 = q * q;
    do { const r = v[k]; s = (f[q] - f[r] + q2 - r * r) / (q - r) / 2; } while (s <= z[k] && --k > -1);
    k++; v[k] = q; z[k] = s; z[k + 1] = TM_INF;
  }
  for (let q = 0, k = 0; q < length; q++) {
    while (z[k + 1] < q) k++;
    const r = v[k]; const qr = q - r;
    grid[offset + q * stride] = f[r] + qr * qr;
  }
}
// alpha (0..255 per pixel) -> signed distance in pixels (negative inside the letters)
function tmDistance(alpha, w, h) {
  const n = w * h;
  const outer = new Float64Array(n);
  const inner = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = alpha[i] / 255;
    outer[i] = a === 1 ? 0 : a === 0 ? TM_INF : Math.pow(Math.max(0, 0.5 - a), 2);
    inner[i] = a === 1 ? TM_INF : a === 0 ? 0 : Math.pow(Math.max(0, a - 0.5), 2);
  }
  const m = Math.max(w, h);
  const f = new Float64Array(m), v = new Uint16Array(m), z = new Float64Array(m + 1);
  for (const g of [outer, inner]) {
    for (let x = 0; x < w; x++) tmEdt1d(g, x, w, h, f, v, z);
    for (let y = 0; y < h; y++) tmEdt1d(g, y * w, 1, w, f, v, z);
  }
  const d = new Float32Array(n);
  for (let i = 0; i < n; i++) d[i] = Math.sqrt(outer[i]) - Math.sqrt(inner[i]);
  return d;
}

class TextMorph {
  // textEl: the element holding the text. host: a positioned element that doesn't move when the
  // text changes (the canvas goes in here). opts: { dur (s), blur, wobble, arts }
  // arts: { "some text": { text, node, img } }: drawings that stand in for pieces of text (your
  // handwritten words). Each is shown instead of its text, and melts like a word would.
  constructor(textEl, host, opts = {}) {
    this.el = textEl;
    this.host = host;
    this.dur = opts.dur || 0.9;
    this.blur = opts.blur || MORPH_BLUR;
    this.wobble = opts.wobble != null ? opts.wobble : MORPH_WOBBLE;
    this.arts = opts.arts || {};
    const shown = this.shownArt();
    this.cur = shown ? shown.text : textEl.textContent.trim();
    this.m = null; // the morph in progress: { from, to, f, dir }
    this.pending = null;
  }

  // the drawing on show right now, if it's one
  shownArt() { return Object.values(this.arts).find((a) => this.el.contains(a.node)) || null; }

  // put a piece of text in the element (or its drawing, if it has one)
  show(text) {
    const a = this.arts[text];
    if (a) this.el.replaceChildren(a.node);
    else this.el.textContent = text;
  }

  // change the text right away, no animation
  set(text) {
    this.pending = null;
    if (this.m) this.finish(true);
    if (text === this.cur) return;
    this.show(text);
    this.cur = text;
  }

  // melt into new text. Asking for the text it's leaving turns the melt around; anything else waits its turn.
  to(text) {
    if (reduceMotion) { this.set(text); return; }
    if (this.m) {
      if (text === this.m.to) { this.m.dir = 1; this.pending = null; }
      else if (text === this.m.from) { this.m.dir = -1; this.pending = null; }
      else this.pending = text;
      return;
    }
    if (text === this.cur) return;
    if (!this.start(text)) this.set(text); // (no WebGL: just swap)
  }

  // how much the host is scaled on screen right now (e.g. the name's 5% hover growth), read from
  // the transforms around it, so measurements can be turned back into its own unscaled pixels
  scale() {
    let sc = 1;
    for (let e = this.host; e && e !== document.body; e = e.parentElement) {
      const t = getComputedStyle(e).transform;
      if (t && t !== "none") { const mx = new DOMMatrix(t); sc *= Math.hypot(mx.a, mx.b); }
    }
    return sc;
  }

  // where each visible character sits, in the host's own (unscaled) coordinates
  boxes() {
    const out = [];
    const hr = this.host.getBoundingClientRect();
    const sc = 1 / this.scale(); // undo a hover scale
    const art = this.shownArt();
    if (art) {
      // a drawing is one box, drawn as a picture rather than letter by letter
      const r = art.node.getBoundingClientRect();
      const size = parseFloat(getComputedStyle(this.el).fontSize);
      return [{ art, x: (r.left - hr.left) * sc, y: (r.top - hr.top) * sc, w: r.width * sc, h: r.height * sc, size }];
    }
    const range = document.createRange();
    const walk = document.createTreeWalker(this.el, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walk.nextNode())) {
      const cs = getComputedStyle(node.parentElement);
      const font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      const tt = cs.textTransform;
      for (let k = 0; k < node.data.length; k++) {
        let ch = node.data[k];
        if (/\s/.test(ch)) continue;
        range.setStart(node, k);
        range.setEnd(node, k + 1);
        const r = range.getClientRects()[0];
        if (!r) continue;
        if (tt === "uppercase") ch = ch.toUpperCase();
        else if (tt === "lowercase") ch = ch.toLowerCase();
        out.push({ ch, font, x: (r.left - hr.left) * sc, y: (r.top - hr.top) * sc, w: r.width * sc, h: r.height * sc, size: parseFloat(cs.fontSize) });
      }
    }
    return out;
  }

  start(text) {
    if (!this.gl && !this.initGL()) return false;
    for (const t of [this.cur, text]) {
      const a = this.arts[t];
      if (a && !(a.img.complete && a.img.naturalWidth)) return false; // (a drawing isn't loaded yet: just swap)
    }
    // measure both texts where they'll really sit (swapping the text in and back out happens
    // before the browser paints, so nothing flickers)
    const A = this.boxes();
    const old = [...this.el.childNodes];
    this.show(text);
    const B = this.boxes();
    this.el.replaceChildren(...old);
    if (!A.length && !B.length) return false;

    const size = (A[0] || B[0]).size;
    const pad = Math.ceil(size * 0.9);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const b of A.concat(B)) { x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h); }
    x0 = Math.floor(x0 - pad); y0 = Math.floor(y0 - pad);
    const cw = Math.ceil(x1 + pad - x0), chh = Math.ceil(y1 + pad - y0);
    const S = Math.min(3, window.devicePixelRatio || 1);
    const W = Math.max(1, Math.round(cw * S)), H = Math.max(1, Math.round(chh * S));
    const range = pad * S;

    // draw each word in white on a scratch canvas, then turn it into distances
    const scratch = document.createElement("canvas");
    scratch.width = W; scratch.height = H;
    const sx = scratch.getContext("2d", { willReadFrequently: true });
    const field = (boxes) => {
      sx.setTransform(1, 0, 0, 1, 0, 0);
      sx.clearRect(0, 0, W, H);
      sx.setTransform(S, 0, 0, S, -x0 * S, -y0 * S);
      sx.fillStyle = "#fff";
      sx.textBaseline = "alphabetic";
      for (const b of boxes) {
        if (b.art) { sx.drawImage(b.art.img, b.x, b.y, b.w, b.h); continue; }
        sx.font = b.font;
        const m = sx.measureText(b.ch);
        const asc = m.fontBoundingBoxAscent, desc = m.fontBoundingBoxDescent;
        const base = asc && desc ? b.y + (b.h * asc) / (asc + desc) : b.y + b.h * 0.8;
        sx.fillText(b.ch, b.x, base);
      }
      const px = sx.getImageData(0, 0, W, H).data;
      const alpha = new Uint8Array(W * H);
      for (let i = 0; i < W * H; i++) alpha[i] = px[i * 4 + 3];
      return tmDistance(alpha, W, H);
    };
    const dA = field(A), dB = field(B);
    const tex = new Uint8Array(W * H * 4);
    const enc = (d, i, o) => {
      const v = Math.round(Math.min(1, Math.max(0, 0.5 + d / (2 * range))) * 65535);
      tex[i * 4 + o] = v >> 8;
      tex[i * 4 + o + 1] = v & 255;
    };
    for (let i = 0; i < W * H; i++) { enc(dA[i], i, 0); enc(dB[i], i, 2); }

    const gl = this.gl;
    const c = this.canvas;
    c.width = W; c.height = H;
    c.style.left = x0 + "px";
    c.style.top = y0 + "px";
    c.style.width = cw + "px";
    c.style.height = chh + "px";
    gl.viewport(0, 0, W, H);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, tex);
    gl.uniform2f(this.u.size, W, H);
    gl.uniform1f(this.u.range, range);
    const col = (getComputedStyle(this.el).color.match(/[\d.]+/g) || [0, 0, 0]).map(Number);
    gl.uniform3f(this.u.color, col[0] / 255, col[1] / 255, col[2] / 255);

    this.m = { from: this.cur, to: text, f: 0, dir: 1, size: size * S, range, last: performance.now(), t0: performance.now() };
    // hand over from the real text to the canvas: the canvas appears on top at once (showing the
    // same word), and the real text underneath fades out over a few frames, so the two never pop
    clearTimeout(this.fade);
    c.style.transition = "none";
    c.style.opacity = "1";
    this.draw();
    c.style.visibility = "visible";
    this.el.style.transition = "color 0.15s linear, opacity 0.4s"; // (keeps the hint's own fade working)
    this.el.style.color = "transparent";
    const tick = (now) => {
      if (!this.m) return;
      const m = this.m;
      // (a frame's timestamp can be a touch earlier than the moment the morph started, so never step backwards)
      m.f += (m.dir * Math.min(0.05, Math.max(0, now - m.last) / 1000)) / this.dur;
      m.last = Math.max(m.last, now);
      if ((m.dir > 0 && m.f >= 1) || (m.dir < 0 && m.f <= 0)) { this.finish(false); return; } // reached the end it's heading for
      m.f = Math.min(1, Math.max(0, m.f));
      this.draw();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    return true;
  }

  draw() {
    const gl = this.gl, m = this.m;
    const q = Math.min(1, Math.max(0, m.f));
    const f = q * q * (3 - 2 * q); // ease in and out
    const s = Math.sin(Math.PI * f);
    const cap = m.range * 0.9; // (the stored distances only reach this far)
    gl.uniform1f(this.u.f, f);
    gl.uniform1f(this.u.softA, Math.min(cap, this.blur * m.size * (1 / Math.max(1 - f, 0.001) - 1)));
    gl.uniform1f(this.u.softB, Math.min(cap, this.blur * m.size * (1 / Math.max(f, 0.001) - 1)));
    gl.uniform1f(this.u.wob, this.wobble * m.size * s);
    gl.uniform1f(this.u.freq, 6.2832 / (0.7 * m.size)); // one ripple about every 0.7em
    gl.uniform1f(this.u.time, (performance.now() - m.t0) / 1000);
    gl.uniform1f(this.u.alpha, parseFloat(getComputedStyle(this.el).opacity) || 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // end the morph: the real text takes over again (the new text, or the old one if it was turned around)
  finish(cut) {
    const m = this.m;
    const landed = cut ? (m.f >= 0.5 ? m.to : m.from) : m.f >= 1 ? m.to : m.from;
    // draw the exact final frame, then hand back to the real text: it appears underneath at once and
    // the canvas fades out on top of it, so any tiny difference in how the two draw letters blends
    m.f = landed === m.to ? 1 : 0;
    this.draw();
    this.m = null;
    if (landed !== m.from) this.show(landed);
    this.cur = landed;
    this.el.style.transition = "color 0s"; // (appear at once, underneath the canvas)
    this.el.style.color = "";
    void this.el.offsetWidth;
    this.el.style.transition = ""; // back to the stylesheet's own transitions
    const c = this.canvas;
    if (cut) {
      c.style.visibility = "hidden";
    } else {
      c.style.transition = "opacity 0.25s linear";
      c.style.opacity = "0";
      this.fade = setTimeout(() => { if (!this.m) c.style.visibility = "hidden"; }, 270);
    }
    if (!cut && this.pending != null) {
      const next = this.pending;
      this.pending = null;
      this.to(next);
    }
  }

  initGL() {
    const c = document.createElement("canvas");
    c.className = "tm-canvas";
    c.setAttribute("aria-hidden", "true");
    const gl = c.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false });
    if (!gl) return false;
    try {
      const sh = (type, src) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
        return s;
      };
      const prog = gl.createProgram();
      gl.attachShader(prog, sh(gl.VERTEX_SHADER, TM_VERT));
      const deriv = gl.getExtension("OES_standard_derivatives");
      gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, (deriv ? "#define HAS_DERIV\n" : "") + TM_FRAG));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
      gl.useProgram(prog);
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, "aPos");
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      const U = (n) => gl.getUniformLocation(prog, n);
      this.u = { t: U("uT"), size: U("uSize"), range: U("uRange"), f: U("uF"), softA: U("uSoftA"), softB: U("uSoftB"), wob: U("uWob"), freq: U("uFreq"), time: U("uTime"), color: U("uColor"), alpha: U("uAlpha") };
      this.tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.tex);
      // nearest: each pixel reads exactly its own stored distance (the 16-bit packing can't be blended)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.uniform1i(this.u.t, 0);
      gl.clearColor(0, 0, 0, 0);
    } catch (e) {
      console.warn("Text morph shader failed:", e);
      return false;
    }
    this.gl = gl;
    this.canvas = c;
    c.style.visibility = "hidden";
    this.host.appendChild(c);
    return true;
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

// easing helpers
// eases out past 1 and back: c1 is how far it overshoots (0 = no overshoot, a plain ease-out)
const easeOutBack = (q, c1 = 1.1) => {
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(q - 1, 3) + c1 * Math.pow(q - 1, 2);
};
const easeInCubic = (q) => q * q * q;
const easeInOut = (p) => (p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2);
const smoothstep = (a, b, v) => {
  const x = clamp01((v - a) / (b - a));
  return x * x * (3 - 2 * x);
};

const here = location.pathname.split("/").pop() || "index.html";

// Is the site being opened, or did you get here from another of its pages? Every page leaves a note for
// the visit (sessionStorage: this tab, from page to page), so no note yet means this is the first page.
// Refreshing counts as opening it again, and so does following a link from some other website.
// (script.js uses this: see OPENING ON THE PROJECTS)
const openingSite = (() => {
  let first = true;
  try {
    first = !sessionStorage.getItem("been");
    sessionStorage.setItem("been", "1");
  } catch (e) {}
  const [nav] = performance.getEntriesByType("navigation");
  const how = nav ? nav.type : "navigate"; // "navigate" (a link, or a typed address), "reload" or "back_forward"
  const from = document.referrer;          // the page whose link you followed ("" if there wasn't one)
  const fromElsewhere = from !== "" && new URL(from).origin !== location.origin;
  return first || how === "reload" || (how === "navigate" && fromElsewhere);
})();

// =====================================================================
// NAME MENU: the pages sit permanently beside your name (on a phone they're in a dropdown instead:
// see PHONE MENU below). Edit MENU to change the links.
// color: what it turns when you point at it: orange, blue, green or pink (mixed at the top of style.css)
// =====================================================================
const MENU = [
  { label: "about", href: "about.html", color: "orange" },
  { label: "projects", href: "index.html", color: "blue" }, // (the home page is the projects: see OPENING ON THE PROJECTS in script.js)
  { label: "the lab", href: "lab.html", color: "green" },
  { label: "contact", href: "contact.html", color: "pink" },
];

(function buildNameMenu() {
  const onLanding = document.body.classList.contains("landing");
  const nameEl = document.querySelector(".landing-name") || document.querySelector(".masthead");
  if (!nameEl) return;

  // your name, where it's the link home, takes the color of the page you're on when you point at it
  // (a project's page has no color of its own, so it takes "projects"'s)
  const page = MENU.find((m) => m.href === here) || MENU.find((m) => m.href === document.body.dataset.section);
  if (page) nameEl.style.setProperty("--own", `var(--${page.color})`);

  // a row across the top: your name on the left (the link home), the page links on the right.
  // On inner pages it moves out of the narrow text column so it spans the page like the home page's.
  const row = document.createElement("div");
  row.className = "name-row " + (onLanding ? "on-landing" : "on-page");
  if (onLanding) nameEl.parentNode.insertBefore(row, nameEl);
  else document.body.insertBefore(row, document.body.firstChild);
  row.appendChild(nameEl);

  const nav = document.createElement("nav");
  nav.className = "name-menu";
  nav.setAttribute("aria-label", "Pages");
  const list = document.createElement("ul");
  MENU.forEach((m, i) => {
    const li = document.createElement("li");
    li.style.setProperty("--i", i);
    const a = document.createElement("a");
    a.href = m.href;
    a.textContent = m.label;
    a.style.setProperty("--own", `var(--${m.color})`);
    // the current page is highlighted (a project's own page counts as being in "projects":
    // see data-section on its <body>)
    if (m.href === here || m.href === document.body.dataset.section) a.setAttribute("aria-current", "page");
    li.appendChild(a);
    list.appendChild(li);
  });
  nav.appendChild(list);
  row.appendChild(nav);
})();

// PHONE MENU: on a phone the page links would have to drop onto a line of their own under your
// name, so instead there's the usual three-line button at the right of the header, and a tap on it
// drops the links down from the top in a panel of the page's color. (style.css: "Phone menu" shows
// the button and the panel, and hides the row of links, only on narrow screens.)
// The panel is a layer of its own after the header, not inside it: the header's "difference"
// blending would turn a background of its own into a negative (the same reason as the bar under it).
// Behind the panel a light shade covers the rest of the page. A tap on the shade, on a link, Escape,
// or a scroll closes it; while it's open the page underneath can't be scrolled.
(function phoneMenu() {
  const head = document.querySelector(".landing-banner") || document.querySelector(".name-row.on-page");
  const row = document.querySelector(".name-row");
  if (!head || !row) return;
  const root = document.documentElement;

  // the button: three lines (spans), which turn into an X while the menu is open (style.css)
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "menu-btn";
  btn.setAttribute("aria-label", "Menu");
  btn.setAttribute("aria-expanded", "false");
  btn.setAttribute("aria-controls", "page-menu");
  btn.innerHTML = "<span></span><span></span><span></span>";
  row.appendChild(btn);

  // the shade over the page, then the panel with the links (the same list as the header's, MENU)
  const scrim = document.createElement("div");
  scrim.className = "menu-scrim";
  scrim.setAttribute("aria-hidden", "true");
  const drop = document.createElement("nav");
  drop.className = "menu-drop";
  drop.id = "page-menu";
  drop.setAttribute("aria-label", "Pages");
  const list = document.createElement("ul");
  MENU.forEach((m, i) => {
    const li = document.createElement("li");
    li.style.setProperty("--i", i);
    const a = document.createElement("a");
    a.href = m.href;
    a.textContent = m.label;
    a.style.setProperty("--own", `var(--${m.color})`);
    if (m.href === here || m.href === document.body.dataset.section) a.setAttribute("aria-current", "page");
    li.appendChild(a);
    list.appendChild(li);
  });
  drop.appendChild(list);
  // (straight after the header, so the keyboard's Tab goes from the button into the links)
  head.after(scrim, drop);

  const isOpen = () => root.classList.contains("menu-open");
  const set = (on, focusButton) => {
    root.classList.toggle("menu-open", on);
    btn.setAttribute("aria-expanded", String(on));
    btn.setAttribute("aria-label", on ? "Close menu" : "Menu");
    if (!on && focusButton) btn.focus();
  };
  // Presses on the button, the shade and the panel are the menu's own. Heard on the window in the
  // capture phase (before anything else hears them) and stopped there, so the home page's ring
  // never takes one for a swipe or a tap away from the project. (A link still goes where it goes:
  // that's the browser's own doing, not a listener's.)
  ["pointerdown", "pointerup", "click"].forEach((type) => addEventListener(type, (e) => {
    const t = e.target;
    if (!(t instanceof Element)) return;
    const onBtn = btn.contains(t), onDrop = drop.contains(t), onScrim = t === scrim;
    if (!onBtn && !onDrop && !onScrim) return;
    e.stopPropagation();
    if (type !== "click") return;
    if (onBtn) set(!isOpen());
    else if (onScrim || t.closest("a")) set(false); // (closed on the way out, so Back doesn't find it open)
  }, true));
  addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || !isOpen()) return;
    e.stopPropagation(); // (Escape closes just the menu, not the ring under it)
    set(false, true);
  }, true);
  addEventListener("scroll", () => { if (isOpen()) set(false); }, { passive: true });
  // (turned or stretched wide enough for the row of links: no menu to have open)
  const phone = matchMedia("(max-width: 560px)");
  phone.addEventListener("change", () => { if (!phone.matches) set(false); });
  // (a page brought back by Back/Forward comes back as it was left: closed)
  addEventListener("pageshow", () => set(false));
})();

// THE BANNER'S CLEARANCE: the words and pictures never reach in under your name or the page links.
// While the header stays put at the top (a wide screen), everything in the reading column keeps
// between your name on the left and the links on the right, with a gap. Measured here from where they
// really are (so it holds whatever the font or the links), and handed to style.css as --room, the
// width between them, and --case-wide, how wide a case study's pictures may go. When even the other
// pages' 472px column won't fit between them, the screen counts as narrow: the header then tucks away
// while you read (headerOnScroll, below), so the page can use its whole width.
const banner = { narrow: false, onChange: null };
(function bannerClearance() {
  const MIN_TEXT = 472;     // (the other pages' column: the narrowest worth reading beside the header)
  const GAP = 24;           // (between the column and your name or the links)
  const CASE_TEXT = 720, CASE_WIDE = 1080; // (a case study's text and pictures at their widest: style.css)
  const PILE_WIDE = 940;    // (the post pile's table at its widest: .table in style.css)
  const MIN_HANG = 60;      // (pictures hang out past the text by at least this much a side, or not at all)
  const root = document.documentElement;
  const measure = () => {
    const head = document.querySelector(".landing-banner") || document.querySelector(".name-row.on-page");
    const menu = head && head.querySelector(".name-menu ul");
    const name = head && head.querySelector(".name-art");
    const vw = root.clientWidth;
    let room = vw - 48, narrow = true; // (narrow: nothing beside the column, just the page's 1.5rem edges)
    if (menu && name) {
      const m = menu.getBoundingClientRect(), n = name.getBoundingClientRect();
      // (side by side? On a phone the links drop onto their own line under the name.)
      if (m.top < n.bottom && n.top < m.bottom) {
        // the column is centered, so it gets the same clearance on both sides: the wider of the two
        const between = vw - 2 * (Math.max(n.right, vw - m.left) + GAP);
        if (between >= MIN_TEXT) { room = Math.floor(between); narrow = false; }
      }
    }
    // a case study's pictures break out past its text only when there's room for it to look meant
    const text = Math.min(CASE_TEXT, room);
    let wide = Math.min(CASE_WIDE, room);
    if (wide - text < 2 * MIN_HANG) wide = text;
    // the post pile goes wider still: past your name and the links too (the header gets out of its
    // way instead: see headerOnScroll), just not to the screen's edges
    let pile = Math.min(PILE_WIDE, vw - 48);
    if (pile - text < 2 * MIN_HANG) pile = text;
    root.style.setProperty("--room", room + "px");
    root.style.setProperty("--case-wide", wide + "px");
    root.style.setProperty("--pile-wide", pile + "px");
    if (narrow !== banner.narrow) { banner.narrow = narrow; if (banner.onChange) banner.onChange(); }
  };
  // Measured once the whole script has run (your handwritten name is put in further down), and again
  // whenever the header or its links change size, for whatever reason: the window resizing, a scrollbar
  // appearing, the links' font arriving late. A ResizeObserver reports each of those, always after the
  // browser has laid the page out at its new size, just before it paints.
  queueMicrotask(() => {
    measure();
    const head = document.querySelector(".landing-banner") || document.querySelector(".name-row.on-page");
    if (!head) return;
    if ("ResizeObserver" in window) {
      const ro = new ResizeObserver(measure);
      ro.observe(head);
      const links = head.querySelector(".name-menu ul");
      if (links) ro.observe(links);
    } else {
      addEventListener("resize", measure);
    }
  });
})();

// On a phone (or any narrow screen, where the text runs the full width and would pass right under
// the header's links), the header slides up out of the way while you scroll down to read, and comes
// straight back as soon as you scroll up, which is usually when you're looking for it. It's always
// there at the top of the page. (On wider screens it just stays: the text column passes between your
// name and the links there. Which is which is measured: see bannerClearance above.)
// When it comes back down partway down the page, a bar of the page's color comes down with it, so it
// doesn't land on top of the words or pictures there. (A separate layer under the header: the
// header's "difference" blending would turn a background of its own into a negative.) Up at the top
// of the page there's no bar: the header sits on the page as usual.
(function headerOnScroll() {
  const head = document.querySelector(".landing-banner") || document.querySelector(".name-row.on-page");
  if (!head) return;
  const bar = document.createElement("div");
  bar.className = "head-bar";
  bar.setAttribute("aria-hidden", "true");
  document.body.appendChild(bar);
  // (as tall as the header, and a little more, so the links aren't right on its edge)
  const fit = () => { bar.style.height = head.offsetHeight + 12 + "px"; };
  fit();
  addEventListener("resize", fit);
  let lastY = scrollY;
  const tuck = (on) => {
    head.classList.toggle("is-tucked", on);
    bar.classList.toggle("is-tucked", on); // (the bar slides with it)
  };
  // On a wide screen the words keep clear of the header, but a project's post pile is let out wider
  // (see .table in style.css), wide enough to reach in under your name or the links. So while the pile
  // is passing under the header, the header does what it does on a narrow screen: out of the way going
  // down, back with its bar going up. (It starts a little before the pile gets there: LEAD px.)
  const LEAD = 40;
  const nameArt = head.querySelector(".name-art"), links = head.querySelector(".name-menu ul");
  const pileUnder = () => {
    if (!nameArt || !links) return false;
    const band = head.offsetHeight + 12 + LEAD;
    const n = nameArt.getBoundingClientRect(), m = links.getBoundingClientRect();
    for (const t of document.querySelectorAll(".table")) {
      const r = t.getBoundingClientRect();
      if (r.top < band && r.bottom > -LEAD && (r.left < n.right + 12 || r.right > m.left - 12)) return true;
    }
    return false;
  };
  addEventListener("scroll", () => {
    const y = scrollY;
    const dy = y - lastY;
    if ((!banner.narrow && !pileUnder()) || y < 60) { // (wide, or at the top: shown, with no bar)
      tuck(false);
      bar.classList.remove("is-on");
      lastY = y;
      return;
    }
    if (Math.abs(dy) < 8) return;                // (ignore tiny wobbles: they add up until they count)
    const atBottom = y + innerHeight >= document.documentElement.scrollHeight - 2;
    if (dy < 0 && atBottom) { lastY = y; return; } // (the bounce at the very bottom of the page on a phone
                                                 //  isn't a scroll up; but arriving there, even in one jump, is down)
    if (dy < 0 && !bar.classList.contains("is-on")) { fit(); bar.classList.add("is-on"); } // coming back
                                                 //  down partway down the page: with its bar
    tuck(dy > 0);
    lastY = y;
  }, { passive: true });
  // (made wide enough for the column to fit beside it again: it comes back and stays)
  banner.onChange = () => { if (!banner.narrow) { tuck(false); bar.classList.remove("is-on"); } };
  // (tabbing to one of its links brings it back, so the keyboard never lands on something hidden)
  head.addEventListener("focusin", () => tuck(false));
})();

// color the ink and name the dot for the mode the page opened in
applyTheme(theme);
