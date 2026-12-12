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
// - on the other pages the clock is down in the footer in the bottom-right, and the dot leads it.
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
  if (el.closest(".landing")) {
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

// =====================================================================
// THE ORB: a living, draggable navigation cell
// On the home page, tap it and the projects are pushed out of it, easing into their places (or bud
// off like cells dividing: see HOW THE ORBS COME OUT). On the other pages it floats in a corner, and a
// tap takes you to the page's next step instead (see THE CORNER ORB'S ONE JOB). Drag it to any of six
// anchors. Built once here so every page shares it and remembers its spot.
// =====================================================================
// The orbs are your projects. Edit this list to add or rename them (up to 5 orbs).
// Drag an orb onto the main orb (or tap it) and its details appear: meta and summary are the
// placeholders to replace with the real thing. Each links to the project's own page.
// image: a picture (or a short looping .mp4) that fills the expanded panel, e.g. "images/nibble.jpg".
//   (Whatever the project's own page puts in its panel, .panel-media, takes over here as soon as that
//   page has loaded: Orangeball's grid of posts, say. See THE PANEL'S DISPLAY.)
// logo (optional): a drawing that stands in for the name in the opened panel's title (in the
//   carousel the name stays in type, like the others): src, an .svg of one color (any color: the
//   site paints it in the text's color, see .d-logo in style.css), and ratio, its "width / height". The name
//   stays as its label, so a screen reader still says it. (Give the project's own page the same
//   logo in its title, so the panel and the page match.)
const MAX_CELLS = 5;
const PROJECTS = [
  { name: "Nibble", href: "nibble.html", meta: "Design & development \u00b7 2026", image: "",
    summary: "Placeholder: one sentence about what Nibble is and who it is for." },
  { name: "Orangeball", href: "orangeball.html", meta: "Graphic design & data\u00a0analysis\u00a0\u00b7\u00a02026", image: "",
    logo: { src: "images/orangeball/logo.svg", ratio: "797 / 217" },
    summary: "NBA statistical analysis, presented through editorial design." },
  { name: "Moldable Objects", href: "moldable-objects.html", meta: "Your role \u00b7 2026", image: "",
    summary: "Placeholder: one sentence about this project." },
].slice(0, MAX_CELLS);
// fetch the logos now, so one is ready the moment its card opens (a new Image() downloads its src
// even though it's never put on the page; the browser then has the file when the card asks for it)
PROJECTS.forEach((p) => { if (p.logo) new Image().src = p.logo.src; });

const POSITIONS = [
  "top-left", "top-center", "top-right",
  "bottom-left", "bottom-center", "bottom-right",
];

const here = location.pathname.split("/").pop() || "index.html";

// =====================================================================
// NAME MENU: the pages sit permanently beside your name (on a phone they're in a dropdown instead:
// see PHONE MENU below). Edit MENU to change the links.
// =====================================================================
const MENU = [
  { label: "about", href: "about.html" },
  { label: "projects", href: "projects.html" }, // (the orb is the playful way in; this is the sure one)
  { label: "contact", href: "contact.html" },
];

(function buildNameMenu() {
  const onLanding = document.body.classList.contains("landing");
  const nameEl = document.querySelector(".landing-name") || document.querySelector(".masthead");
  if (!nameEl) return;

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

// The page links sit on top of the ink as crisp text
const labels = document.createElement("ul");
labels.className = "menu-box labels";
labels.id = "orb-menu";
// Each project's name, shown under its orb while you reach for it (see APPROACH). The names live
// in a layer of their own on top of the whole page, not inside the orbs' box: an element can only
// blend with what's underneath it in its own layer, and the ink is drawn on a canvas outside the
// orbs' box. Up here, on the home page, the letters invert wherever ink passes under them
// (see .orb-captions in style.css). placeCaptions() keeps each one under its orb.
const capLayer = document.createElement("div");
capLayer.className = "orb-captions";
capLayer.setAttribute("aria-hidden", "true"); // (the links already say the names to screen readers)
const captions = [];
PROJECTS.forEach((p, i) => {
  const li = document.createElement("li");
  li.style.setProperty("--i", i);
  const a = document.createElement("a");
  a.href = p.href;
  a.textContent = p.name;
  const cap = document.createElement("span");
  cap.className = "orb-caption";
  cap.textContent = p.name;
  captions.push(cap);
  capLayer.appendChild(cap);
  li.appendChild(a);
  labels.appendChild(li);
});
document.body.appendChild(capLayer);

// The details panel: a hint while the orbs are out, the project's details once
// one has been dropped into the main orb. It lives inside the wrap so it always
// travels with the orb; placeDetail() decides which side it opens on.
const detail = document.createElement("div");
detail.className = "orb-detail";
detail.innerHTML =
  '<p class="orb-hint" aria-live="polite">' + (matchMedia("(pointer: coarse)").matches ? "tap a blob to learn more about the project" : "click a blob to learn more about the project") + "</p>" +
  '<div class="detail-card" role="region" aria-label="Project details" aria-live="polite">' +
  '<h2 class="d-title"></h2><p class="d-meta"></p><p class="d-sum"></p>' +
  '<a class="d-link"><span>view project</span> <span class="arrow">&rarr;</span></a></div>';
const dCard = detail.querySelector(".detail-card");
const dTitle = detail.querySelector(".d-title");
const dMeta = detail.querySelector(".d-meta");
const dSum = detail.querySelector(".d-sum");
const dLink = detail.querySelector(".d-link");

// The hint under the orbs talks you through each step, melting from one line to the next:
// how to start, then while you drag, then when you're close enough to let go.
const COARSE = matchMedia("(pointer: coarse)").matches;
const HINTS = {
  idle: COARSE ? "tap a blob to learn more about the project" : "click a blob to learn more about the project",
  carry: "bring it to the center",
  near: "let go",
};
const hintEl = detail.querySelector(".orb-hint");
const hintMorph = new TextMorph(hintEl, detail, { dur: 0.6, blur: 0.2 }); // (tiny text needs a little more melt to read as goo)
let hintScope = wrap; // the element whose hint-on / hint-wait classes show the hint (the bottom rail on the home page)

// The expanded project panel: the ink rectangle itself is drawn by the shader; this
// invisible box just catches the click that shrinks it back into the orb.
const panel = document.createElement("div");
panel.className = "orb-panel";
panel.setAttribute("aria-hidden", "true");
// the project's picture or video fills the panel above its details (dock() puts it in)
const panelMedia = document.createElement("div");
panelMedia.className = "panel-media";
panelMedia.inert = true; // (out of reach while the panel is shut: nothing in it can be tabbed to or tapped)
panel.appendChild(panelMedia);

// THE CORNER ORB'S ONE JOB. On the reading pages (every page but the home one) the orb isn't the
// projects' menu (the header has that). A tap takes you to the step you're most likely to want next
// from the page you're on, and a label beside it says where that is, so a tap is never a surprise:
//  - from a project: the next one ("next: Orangeball"; after the last one, the first again)
//  - from the contact page: back to the work
//  - from anywhere else (about, the list of projects): say hello
// The label is a link too, while it shows (see .orb-tip in style.css, and TELLING below).
// (Some hosts serve a page's address without its ".html", so that's left off both sides here.)
const bare = (href) => href.replace(/\.html$/, "");
const NEXT_STEP = (() => {
  const i = PROJECTS.findIndex((p) => bare(p.href) === bare(here));
  if (i >= 0) {
    const p = PROJECTS[(i + 1) % PROJECTS.length];
    return { href: p.href, text: "next: " + p.name, say: "Next project: " + p.name };
  }
  if (bare(here) === "contact") return { href: "projects.html", text: "see the work", say: "See the work" };
  return { href: "contact.html", text: "say hello", say: "Say hello" };
})();
const orbTip = document.createElement("a");
orbTip.className = "orb-tip";
orbTip.href = NEXT_STEP.href;
orbTip.tabIndex = -1;                      // (the orb is the one to tab to: it says the same thing)
orbTip.setAttribute("aria-hidden", "true");
orbTip.append(NEXT_STEP.text + " ");
const tipArrow = document.createElement("span");
tipArrow.className = "arrow";
tipArrow.textContent = "\u2192";
orbTip.append(tipArrow);

wrap.append(orb, orbTip, labels, panel, detail);

// Restore saved position (storage can be blocked, so guard it)
let pos = "bottom-right"; // (out of the way of the text column on the inner pages)
try {
  const saved = localStorage.getItem("orb-pos");
  if (POSITIONS.includes(saved)) pos = saved;
} catch (e) {}

// On the landing page the orb sits inline in the middle of the page (in
// .orb-slot) instead of floating in a corner, and it stays put. Tapping still
// opens the menu; the saved corner position is kept for the other pages.
const slot = document.querySelector(".orb-slot");
const inline = !!slot;
// On the reading pages the orb floats over your text, so it's drawn smaller there (40px instead of
// 56) to stay out of the way of the words; its tap target keeps its full size.
const ORB_SIZE = inline ? 1 : 40 / 56;

// the hint lives in the bottom row of the page, centred (on the home page on the same line as the
// clock; on a phone just above it, or above the floating orb): the instructions sit at the edges
// with the other small text, and the orbs never have to dodge it
{
  const rail = document.createElement("div");
  rail.className = "hint-rail";
  document.body.appendChild(rail);
  rail.appendChild(hintEl);
  hintMorph.host = rail;
  hintScope = rail;
}
// On the home page the hint shares the bottom row with the sign-off (bottom right, under the clock).
// If the window is too narrow for the hint to sit centred there without running into it, it moves
// up above the clock (the clock is wider than the sign-off, so it wouldn't fit beside that either).
// The row is chosen for the longest hint, so it never jumps up or down while the words change.
const signOffEl = document.querySelector(".landing .sign-off");
function fitHintRow() {
  if (!signOffEl) return;
  const probe = document.createElement("span"); // (an invisible copy of the hint, just to measure)
  probe.className = "orb-hint";
  probe.style.visibility = "hidden";
  probe.textContent = HINTS.idle;
  hintScope.appendChild(probe);
  const halfHint = probe.offsetWidth / 2;
  probe.remove();
  const signOffLeft = signOffEl.getBoundingClientRect().left;
  root.classList.toggle("hint-raised", innerWidth / 2 + halfHint + 32 > signOffLeft); // (32px to breathe)
}
fitHintRow();
addEventListener("resize", fitHintRow);
if (document.fonts) document.fonts.ready.then(fitHintRow);
if (inline) {
  wrap.dataset.pos = "top-center"; // CSS anchor only; the cells form a full ring (see layoutCells)
  wrap.classList.add("is-inline");
  orb.setAttribute("aria-label", "Projects");
  slot.appendChild(wrap);
} else {
  wrap.dataset.pos = pos;
  orb.setAttribute("aria-label", NEXT_STEP.say + ". Drag to move.");
  orb.removeAttribute("aria-expanded"); // (it opens nothing here: it goes somewhere)
  orb.removeAttribute("aria-controls");
  document.body.appendChild(wrap);
}

// TELLING: the label beside the corner orb shows on its own twice. For a few seconds when you first
// pause on the page, so you know what the dot does before you ever tap it; and whenever you're at the
// end of the page, where the next step is what you'd be looking for (on a page too short to scroll,
// that's always). It keeps quiet while you scroll (the orb tucks itself into a small drop then too)
// and comes back a moment after you stop, if you're at the end. On a project's page with a panel at
// the top, the orb is hidden under the panel when you arrive, so there its first pause is the first
// one after it's come out from under it. On a laptop it also shows whenever you point at the orb (see
// .orb-tip in style.css).
if (!inline) {
  const ARRIVAL = 4500; // ms it shows for, the first time
  let introduced = false, shownAt = -1e9;
  const atEnd = () => scrollY + innerHeight >= document.documentElement.scrollHeight - 80;
  // (measured here, not read off the frame loop's is-covered, which a slow first frame can leave unset)
  const covered = () => !!pageHero && heroCovers(orb.getBoundingClientRect());
  const tell = () => {
    if (!introduced && !covered()) {
      introduced = true;
      shownAt = performance.now();
      setTimeout(tell, ARRIVAL + 50); // (to put it away again when its time is up)
    }
    wrap.classList.toggle("is-telling", performance.now() - shownAt < ARRIVAL || atEnd());
  };
  setTimeout(tell, 700); // (once the page has settled)
  let quiet = 0;
  addEventListener("scroll", () => {
    wrap.classList.remove("is-telling");
    clearTimeout(quiet);
    quiet = setTimeout(tell, 700);
  }, { passive: true });
  addEventListener("resize", tell);
}

// ----- The big ink canvas: covers the whole screen, behind the menu text -----
// One shader draws the orb, project orbs, drips and intro drop together so they
// can all melt into each other. It's capped to a pixel budget (and lowers its
// own resolution if the device struggles) so it stays smooth and cool.
const fieldCanvas = makeCanvas("ink-field");
document.body.appendChild(fieldCanvas);
const field = new InkCanvas(fieldCanvas);
const fieldData = new Float32Array(MAX_SHAPES * 4);
// The project orbs are wordless ink: a project's name appears (under the orbs and in the header)
// as you reach for its orb (see APPROACH). The names stay on the page as invisible text over each
// orb, for screen readers and keyboards. (If WebGL isn't available the orbs are plain circles,
// so the names show on them instead.)
if (field.gl) root.classList.add("wordless-orbs");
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
const GAP = 40;  // minimum space between neighbouring cells, px (enough that they stay separate pebbles)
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

const cellPos = []; // numeric {x, y} offset of each cell from the orb: its slot on the ring

// FREE-FLOATING ORBS: the ring slots are only where the orbs start. Each orb has a
// "home" (its slot, until you drag it somewhere else), drifts slowly around it, and gently
// pushes its neighbours (and the main orb) out of the way. All offsets are from the main orb's center.
const home = [];  // {x, y} where it likes to float; moves to wherever you drop it
const spot = [];  // {x, y} where it is right now (follows home + drift, kept apart and on screen)
const cur = PROJECTS.map(() => ({ x: 0, y: 0 }));    // where it was drawn last frame (for docking and hit targets)
const DRIFT = PROJECTS.map((_, i) => ({              // each orb wanders on its own slow loops
  ph: [0, 2.1, 4.3, 1.2, 5.4][i],
  ax: 10, ay: 9,
  a1: 1.0 + 0.13 * i, a2: 1.7 + 0.19 * i,
  b1: 0.9 + 0.11 * i, b2: 1.5 + 0.17 * i,
}));
const labelItems = [...labels.children]; // the clickable labels, one per orb
const liPos = PROJECTS.map(() => ({ x: 1e9, y: 1e9 })); // where each label was last placed
// PHYSICS: let go of an orb while it's moving and it keeps its momentum (px/s), slows down through
// friction like something drifting in water, and bounces off the screen edges, the other orbs and the
// main orb. Once it has nearly stopped it goes back to floating gently where it ended up.
const vel = PROJECTS.map(() => ({ x: 0, y: 0 }));
const flying = PROJECTS.map(() => false);
const FRICTION = 2.2;       // per second: how quickly a thrown orb loses speed
const REST_SPEED = 14;      // below this (px/s) it counts as stopped
const BOUNCE_WALL = 0.6;    // how much speed survives a bounce off the edge of the screen
const BOUNCE_ORB = 0.5;     // ...off another orb (soft: they are ink, not billiard balls)
const DOCK_SPEED = 180;     // thrown at the main orb faster than this (px/s) and it docks
const MAX_THROW = 2400;     // fastest throw (px/s)

// how fast the pointer was moving just before the orb was let go (px/s)
function throwVelocity(c) {
  const s = c && c.samples;
  if (!s || s.length < 2) return { x: 0, y: 0 };
  const last = s[s.length - 1];
  if (performance.now() - last.t > 90) return { x: 0, y: 0 }; // it stopped before letting go: no throw
  const first = s[0];
  const dt = (last.t - first.t) / 1000;
  if (dt < 0.01) return { x: 0, y: 0 };
  let vx = (last.x - first.x) / dt;
  let vy = (last.y - first.y) / dt;
  const sp = Math.hypot(vx, vy);
  if (sp > MAX_THROW) { vx *= MAX_THROW / sp; vy *= MAX_THROW / sp; }
  return { x: vx, y: vy };
}
// JELLY: each orb's shape trails its motion like a soft body. `st` is a stretch vector (direction =
// the way it's being pulled, length = how much) that a springy, slightly under-damped system
// chases, so a quick stop makes the orb overshoot and wobble before settling.
const jelly = PROJECTS.map(() => ({ x: 0, y: 0, vx: 0, vy: 0, px: 0, py: 0, sx: 0, sy: 0, ok: false }));
const JELLY_MAX = 0.45;   // how far a very fast orb can stretch (0.45 = 45% longer)
const JELLY_SPEED = 700;  // px/s at which it's stretched half of that
const JELLY_K = 140;      // spring stiffness (higher = snappier)
const JELLY_C = 10;       // damping (lower = more wobble)
// CELL DIVISION: as a project orb leaves the main orb, a strand of ink stays attached like pulled gum.
// It thins in the middle as the orb travels, then its two halves let go and slide back into their orbs.
const NECK_ROOT = 0.55;  // strand thickness where it meets an orb, as a share of the smaller orb's radius
const THREAD = 3.5;      // px: how thin the strand gets just before it snaps (kept thick enough that it never pinches to a point)
const NECK_SNAP = 0.72;  // how far along its trip (0..1) the orb gets before the strand snaps
const NECK_RECOIL = 420; // ms for the two snapped halves to slide back into their orbs
const FLOAT_GAP = CELL + 40; // when the orbs spread out they start at least this far apart (center to center)
// orbs stay this far below the top of the screen: clear of the header (which is taller on a phone,
// where the page links sit on their own line), and never less than 70px
let headerBottom = 0;
const topClear = () => {
  if (!headerBottom) {
    // (the whole banner on the home page: the line under your name counts too)
    const row = document.querySelector(".landing-banner") || document.querySelector(".name-row");
    headerBottom = row ? row.getBoundingClientRect().bottom : 0;
    // on the reading pages the hint floats just under the header, so the orbs stay below it too
    if (!inline) {
      hintScope.style.top = headerBottom + 10 + "px";
      headerBottom += 10 + Math.max(24, hintEl.offsetHeight + 12);
    }
  }
  return Math.max(70, headerBottom + 16);
};
addEventListener("resize", () => { headerBottom = 0; });
// orbs stay this far above the bottom edge: clear of the clock and, on the home page, the hint above it
let hintRailTop = 0; // how far up from the bottom the hint reaches (measured when the orbs spread out)
const bottomClear = () => Math.max(60, hintRailTop + 14);
const MIN_SPREAD = 200;      // GUARANTEED minimum distance between any two orbs' centers whenever they spread out
                             // (any number of orbs: if the screen is too small for it, it shrinks only as far as it must)
const TOUCH_GAP = CELL + 2;  // orbs only resist each other once their surfaces touch; nearer than FLOAT_GAP they melt together with a neck of ink
const NECK_REACH = 55;       // how close (beyond touching) two orbs start leaning toward each other
const MAIN_GAP = 112;        // ...and this far from the main orb (closer than DOCK_RADIUS means docking)

function layoutCells() {
  let start, step, radius;

  if (inline) {
    start = -90;      // first page straight above the orb
    step = 360 / N;   // 72° apart
    radius = N > 1 ? Math.max(128, MIN_SPREAD / (2 * Math.sin(Math.PI / N))) : 128; // the ring is wide enough for MIN_SPREAD
  } else {
    const [from, to] = ARCS[pos];
    step = N > 1 ? (to - from) / (N - 1) : 0;
    start = N > 1 ? from : (from + to) / 2; // a single orb sits in the middle of the arc
    // Narrow arcs need a bigger radius so neighbouring cells don't touch:
    // chord between neighbours = 2 * r * sin(step / 2), and we want
    // chord >= CELL + GAP.
    const halfStep = (Math.abs(step) / 2) * (Math.PI / 180);
    radius = N > 1 ? Math.max(132, Math.max(CELL + GAP, MIN_SPREAD) / (2 * Math.sin(halfStep))) : 150;
  }

  const links = wrap.querySelectorAll(".labels li");
  for (let i = 0; i < N; i++) {
    const angle = ((start + step * i) * Math.PI) / 180;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    cellPos[i] = { x, y };
    home[i] = { x, y }; // (re)laying out the ring puts every orb back on its slot
    spot[i] = { x, y };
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
  if (inline) orb.setAttribute("aria-expanded", String(open)); // (the corner orb opens nothing: see THE CORNER ORB'S ONE JOB)
  // Every time the orbs spread out (the first time included) they go to fresh random places,
  // far enough from the main orb for the gum strand to stretch and snap.
  if (open) scatterHomes();
  startCells(open);
  syncHint();
  wake();
}
const isOpen = () => wrap.classList.contains("is-open");

// ----- Animation state -----
// p = how far out a cell is: 0 = hidden inside the orb, 1 = at its spot on the ring
const cellAnim = PROJECTS.map(() => ({ p: 0, from: 0, to: 0, start: 0, dur: 1, opening: false }));
const hoverScale = PROJECTS.map(() => 1);
const nlean = PROJECTS.map(() => ({ x: 0, y: 0 })); // how far each orb reaches toward a close neighbour
let blobScale = 1;
let dripVis = 0; // how strongly the projects are "dripping" into the main orb (0..1), see the frame loop
let gulp = 0;    // the main orb swells a touch as it swallows a drip
// One drip at a time, at random moments: after each one, the next comes 10 to 30 seconds later.
const DRIP_GAP_MIN = 10;  // seconds: the soonest the next drip can start after the last one ended
const DRIP_GAP_MAX = 30;  // seconds: the latest
const DRIP_FIRST = 2;     // seconds after the orbs come out before the first drip (if the gap allows)
const DRIP_DUR = 4;       // seconds one drip takes, bud to swallow
const drip = { k: -1, start: 0, next: -1, lastK: -1, lastEnd: -Infinity };

// STANDBY: when nobody has touched the page for SLEEP_AFTER seconds (home page, projects put away),
// the main orb dozes off. It dreams: it shrinks away to nothing while a ring of DREAM.beads beads
// grows around it, and a slow swell runs round the ring. Any mouse move, touch, scroll or key wakes
// it: the beads fade as the orb grows back, with a little wobble.
const SLEEP_AFTER = 60;
// the dream's shape; sizes are fractions of the orb's awake radius
const DREAM = {
  beads: 6,    // (the ink has 6 slots for them)
  wave: 6,     // seconds for the swell to go once round the ring (slow = breathing, not loading)
  spin: 40,    // seconds for the whole ring to turn once
  ring: 1.15,  // how far out the beads sit
  small: 0.12, // a bead's radius opposite the swell
  big: 0.34,   // ... and at its crest
  gap: 13,     // px: the beads always keep at least this far from the orb and roughly this from each other
};
const sleep = { s: 0, v: 0 }; // 0 = awake, 1 = dreaming (a spring, so waking overshoots and wobbles)
let lastActivity = performance.now();
let lastScroll = -1e9;
addEventListener("scroll", () => { lastScroll = performance.now(); wake(); }, { passive: true });
["pointermove", "pointerdown", "keydown", "wheel", "touchstart", "scroll"].forEach((type) =>
  addEventListener(type, () => { lastActivity = performance.now(); wake(); }, { passive: true }));
const DRIP_STILL = 3;     // seconds an orb must have sat still (just its gentle drift) before it can drip
const STILL_SPEED = 30;   // px/s: anything faster than the drift counts as moving (dragged, thrown, gliding)
const stillSince = PROJECTS.map(() => 0); // real seconds when each orb last moved
let orbHovered = false;
let hoveredCell = -1;

// =====================================================================
// APPROACH: the project orbs have no words on them. Reach toward one (with the mouse, a finger
// pressing it, or the keyboard) and it swells a little, its name appears just under it, and your
// name in the header melts into it. Move away and it all settles back.
// =====================================================================
const APPROACH_NEAR = 42;    // px from an orb's center where it counts as fully reached (its own edge)
const APPROACH_FAR = 110;    // px from its center where it first notices the pointer
const APPROACH_SWELL = 0.12; // how much a reached orb grows (0.12 = 12%)
const approach = PROJECTS.map(() => 0); // how near each orb is being reached for, 0..1
let pointer = null;   // the mouse on screen (null when it's off the page, and on touch screens)
let focusCell = -1;   // the orb a keyboard user has tabbed to
let reached = -1;     // the orb whose name is showing, or -1
let reachWant = -1;   // (a change has to hold for a moment, so sweeping past orbs doesn't flicker)
let reachSince = 0;

addEventListener("pointermove", (e) => {
  pointer = e.pointerType === "touch" ? null : { x: e.clientX, y: e.clientY };
}, { passive: true });
document.documentElement.addEventListener("pointerleave", () => { pointer = null; });

const approachScale = (i) => 1 + APPROACH_SWELL * approach[i];

// once a frame: how near the pointer (or keyboard focus, or a pressing finger) is to each orb
function measureApproach(now) {
  approach.fill(0);
  if ((isOpen() && docked < 0) || carOn) {
    // (in the carousel only the two side orbs can be reached for)
    const off = (i) => carOn && !labelItems[i].classList.contains("is-side");
    if (pointer) {
      const a = labels.getBoundingClientRect(); // (a zero-size box at the main orb's center)
      PROJECTS.forEach((p, i) => {
        if ((carOn ? Math.min(ring, side) < 0.9 : cellAnim[i].p < 0.9) || off(i)) return; // still on its way out
        const d = Math.hypot(pointer.x - (a.left + cur[i].x), pointer.y - (a.top + cur[i].y));
        approach[i] = 1 - smoothstep(APPROACH_NEAR, APPROACH_FAR, d);
      });
    }
    if (hoveredCell >= 0 && !off(hoveredCell)) approach[hoveredCell] = 1;
    if (focusCell >= 0 && !off(focusCell)) approach[focusCell] = 1;
    if (carry) approach[carry.i] = 1;
  }
  // the name shows for the nearest orb that's properly being reached for...
  let want = -1;
  approach.forEach((v, i) => { if (v > 0.4 && (want < 0 || v > approach[want])) want = i; });
  // ...and stays while you're still near it, unless another one is clearly nearer
  if (reached >= 0 && approach[reached] > 0.15 && (want < 0 || approach[want] < approach[reached] + 0.15)) want = reached;
  if (want === reached) { reachWant = want; return; }
  if (want !== reachWant) { reachWant = want; reachSince = now; }
  if (now - reachSince >= (want >= 0 ? 90 : 200)) {
    reached = want;
    placeCaptions();
    captions.forEach((c, i) => c.classList.toggle("is-on", i === reached)); // (shows its caption)
    capUntil = now + 400; // (keep placing them while the old one fades out)
  }
}

// Put each project's name just under its orb (the names are in their own layer: see capLayer).
// Done every frame while one is showing or fading, since the orbs drift.
let capUntil = 0;
function placeCaptions() {
  captions.forEach((c, i) => {
    const r = labelItems[i].getBoundingClientRect();
    const half = c.offsetWidth / 2 + 8; // (kept on screen: a long name under an orb near the edge)
    c.style.left = Math.min(Math.max(r.left + r.width / 2, half), innerWidth - half).toFixed(1) + "px";
    c.style.top = (r.top + r.height / 2 + drawnR[i] + 10).toFixed(1) + "px"; // (just under the ink, whatever its size)
  });
}
let lastDraw = 0;
let lastStep = performance.now();
let busy = true;
const wake = () => { busy = true; }; // go back to full frame rate (idle draws at ~30fps)

// Kick off every cell's trip: they bud off one after another when opening,
// and return in reverse order when closing.
// How fast the orbs gather back into the main orb (when a project is opened, or the orbs are put
// away): 1 = the original pace, 0.8 = 20% slower. The opening spread is separate (1600ms below).
const GATHER_SPEED = 0.8;

// HOW THE ORBS COME OUT: two ways, "dart" (the default) and "split".
// - split: each orb buds off the main orb like a cell dividing. The main orb swells and bulges out on
//   both sides first, then the buds let go and drift out on strands of ink. (Its settings are BUD,
//   in the CAROUSEL section below.)
// - dart: each orb is pushed out of the main orb, like something with weight: it starts from rest,
//   picks up speed for a moment, then eases into its place without overshooting (the way a door on
//   a good closer swings shut). It stretches along its path while it's quick and fills out as it
//   slows. Going home, each orb is pulled back in slowly at first, then quicker and quicker, like a
//   tape measure, until it's swallowed. No strand: the ink simply pinches off as it leaves, the way
//   it melts back in when it returns.
// Both work for the ring on the home page and for the small floating orb on the reading pages. Open
// the home page with ?tune on the end of the address to switch between them and try the settings
// (the choice then lasts the visit, so the reading pages use it too: see TUNING at the end).
const DART = {
  out: 690,     // ms to come out (the floating orb's are 25% longer, as GATHER_SPEED has it, both ways)
  push: 4.5,    // how hard it's pushed: higher gets most of the way sooner and then creeps in (snappier);
                // lower is more even from start to finish (calmer). Around 3 to 8 looks natural.
  back: 400,    // ms to be pulled back in
  stretch: 1.5, // how much it stretches along its path while it's fast (1 = the usual jelly)
};
const DART_DEFAULT = { ...DART };
let orbMotion = "dart";
try { if (sessionStorage.getItem("orbMotion") === "split") orbMotion = "split"; } catch (e) {}
const darting = () => orbMotion === "dart";
// The push: how far out an orb is (0 to 1) at time q (0 to 1) of the trip. It's the path of a
// "critically damped" spring, the stiffest a spring can be without bouncing: 1 - (1 + kq)e^(-kq).
// At q = 0 its speed is zero (no sudden launch), it peaks early (at q = 1/k) and then dies away
// smoothly. The spring never quite gets there on its own, so dividing by its value at q = 1 makes
// it land exactly on 1 when the time is up.
function pushOut(q) {
  const k = DART.push;
  const s = (t) => 1 - (1 + k * t) * Math.exp(-k * t);
  return s(q) / s(1);
}

// (Darting, they come out one after another, first to last, and go home in the opposite order:
// the last one out is the first one back.)
function startCells(open) {
  cellAnim.forEach((c, i) => animCell(i, open, open
    ? (darting() ? (i * 45) / GATHER_SPEED : 0)
    : ((N - 1 - i) * 45) / GATHER_SPEED));
}
// one orb's trip out of the main orb (open) or back into it, starting after `delay` ms
function animCell(i, open, delay, dur) {
  const c = cellAnim[i];
  c.from = c.p;
  c.to = open ? 1 : 0;
  c.opening = open;
  c.start = performance.now() + (reduceMotion ? 0 : delay || 0);
  c.dur = reduceMotion ? 1 : dur || (darting()
    ? (open ? DART.out : DART.back) / GATHER_SPEED
    : (open ? 1600 : 520 / GATHER_SPEED));
  c.snapAt = 0; // when this orb's gum strand snapped (0 = not yet)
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
let informed = false; // the docked project's details are showing (only once the orbs have gathered)
let nearDock = false;

// CAROUSEL (home page): once a project is docked and its details are showing, every project
// stands on a ring around the middle, like a carousel seen from a little above: the picked one at
// the front, big, and the others round the sides and back, smaller and a little higher the further
// back they are. Tap a side orb, swipe, or press the arrow keys and the whole ring turns, each
// orb travelling round to its new place (the one at the back passes behind on its way round).
//
// The ring is laid over the normal orbs rather than replacing them: underneath, the projects stay
// gathered inside the main orb (as docking leaves them), and `ring` (0..1) blends every orb from
// there to its place on the ring. So coming out, folding away for the panel, and letting go are all
// just `ring` easing to 1 or back to 0. At the front, the main orb hands over to the docked
// project's own orb (same place, same size), which is what lets the front orb travel off round
// the ring when it turns.
const RING_FRONT = (28 * ORB_SIZE * 1.2) / (CELL / 2); // the front orb is the docked main orb's size
const RING_BACK = 0.3;      // ...the one right at the back this big (sizes in between follow the depth)
const RING_TILT = 28;       // px the back of the ring sits higher than the front (how far above we look from)
const RING_TURN = 800;      // ms for one turn
const carousel = inline && N > 1 && !!field.gl; // (the floating orb on the reading pages sits in a corner: no room)
let carOn = false;          // the ring is out (or on its way out)
let carAt = 0;              // ...from this time (it waits while the panel folds back)
let carUntil = Infinity;    // ...and folds away at this time (letting go: it waits for the details to fade)
const CARD_FADE = 200;      // ms the ring waits for the details to fade. The card's opacity transition (CSS) takes
                            // 300, but by 200 it's ~90% gone: overlapping a little still reads as text first, then
                            // blobs, without a still moment in between
let ring = 0;               // how far out the ring is, 0..1 (eased in the frame loop)
let ringFront = -1;         // the orb at the front, that takes over from the main orb (kept after letting go)
// The orbs round the sides come out on their own clock: when the ring comes out from nothing they
// leave the main orb the way the scattered orbs do (see HOW THE ORBS COME OUT: darting, or budding
// off on a strand of ink that snaps) instead of sliding straight out.
let side = 0;               // how far out the side orbs are (eased in the frame loop; a little over 1 while overshooting)
let sideR = 0;              // ...and how big, 0..1
let foldAt = -1;            // darting: when the side orbs started being pulled back in (-1 = they aren't)
let foldFrom = 0;           // ...and from how far out
// How dividing off onto the ring feels. (Open the home page with ?tune on the end of the address and a
// panel of sliders appears for these, so they can be tried out live: see TUNING at the end.)
const BUD = {
  dur: 750,    // ms, from tap to settled
  swell: 0.25, // the bud grows on the main orb's edge over this first share of it...
  go: 0.16,    // ...and sets off from this point on (a little before it's fully grown, so it flows)
  edge: 0.95,  // how far out the bud's center sits while it grows, in main-orb radii (more = a bigger bulge)
  bounce: 1.1, // how far it overshoots its place before settling back (0 = it doesn't)
  snap: 0.43,  // how far along its trip its strand snaps (later = a longer, thinner strand)
};
const BUD_DEFAULT = { ...BUD };
let budAt = -1;             // when they started dividing off (-1 = they aren't: they just ease, as when coming back)
let budFront = -1;          // ...round the one that was at the front then (it never divides off: it's the main orb)
const budSnap = PROJECTS.map(() => 0); // when each one's strand snapped (0 = not yet)
const kOut = PROJECTS.map(() => 0);    // how far out onto the ring each orb is drawn: `ring` for the front one, `side`
                                       // for the rest, eased so a turn that swaps them over can't make one jump
const STEP = (2 * Math.PI) / Math.max(N, 3);  // the angle between neighbours on the ring
const ang = PROJECTS.map(() => 0);             // each orb's angle on the ring right now (0 = front)
const turn = { from: [], to: PROJECTS.map(() => 0), start: -1 }; // the turn in progress
const drawnR = PROJECTS.map(() => CELL / 2);   // each orb's radius at rest right now (to hang its name under)
// how far round the sides sit: wide on a big screen, closer on a phone
const carGap = () => Math.min(200, W / 2 - (CELL * ringScale(STEP)) / 2 - 34);
// size on the ring at angle a: biggest at the front, smallest at the back
function ringScale(a) { return RING_BACK + (RING_FRONT - RING_BACK) * (1 + Math.cos(a)) / 2; }
// where on screen angle a is, from the main orb's center (the ring's radius puts the side orbs at carGap)
function ringPos(a) {
  const R = carGap() / Math.sin(STEP);
  return { x: R * Math.sin(a), y: -RING_TILT * (1 - Math.cos(a)) / 2 };
}
// where orb i sits around the docked one, counting round the list both ways (0 = front)
function carOffset(i) {
  let o = (((i - docked) % N) + N) % N;
  if (o > N / 2) o -= N;
  return o;
}
// only the two orbs either side of the front can be tapped (the front one is the main orb's button)
function syncCarLabels() {
  labelItems.forEach((li, i) => li.classList.toggle("is-side", carOn && Math.abs(carOffset(i)) === 1 && docked >= 0));
  const f = document.activeElement;
  if (f && labels.contains(f) && !f.closest("li.is-side")) orb.focus({ preventScroll: true });
}
// bring the ring out (after `delay` ms)
function carouselOut(delay) {
  if (!carousel || docked < 0 || carOn) return;
  carOn = true;
  carAt = performance.now() + (reduceMotion ? 0 : delay || 0);
  carUntil = Infinity;
  ringFront = docked;
  if (ring < 0.01) {
    // coming out fresh: everyone starts in their place (rather than turning from wherever they were)
    PROJECTS.forEach((_, i) => { ang[i] = turn.to[i] = carOffset(i) * STEP; });
    turn.start = -1;
    // ...and the side orbs divide off the main orb
    budAt = carAt;
    budFront = docked;
    budSnap.fill(0);
    side = 0;
  } else {
    budAt = -1; // (still partly out: they just ease back to their places)
  }
  wrap.classList.add("is-carousel");
  syncCarLabels();
  wake();
}
// ...and fold it away (when the panel opens, or the project is let go)
function carouselIn() {
  if (!carOn) return;
  carOn = false;
  wrap.classList.remove("is-carousel");
  syncCarLabels();
  wake();
}
// turn the ring one place: dir = +1 brings round the one on the right, -1 the one on the left
function rotate(dir) {
  if (!carOn || docked < 0 || ex.on || side < 0.9) return; // (not until they've divided off)
  const was = docked;
  const next = (((docked + dir) % N) + N) % N;
  if (next === was) return;
  haptic("tap");
  // every orb moves one place round, from wherever it is right now (even mid-turn)
  turn.from = ang.slice();
  turn.to = turn.to.map((a) => a - dir * STEP);
  turn.start = performance.now();
  // underneath, the new one takes the old one's place inside the main orb (out of sight while the ring
  // is out; it matters when the ring folds away again)
  Object.assign(held[was], { w: 0, tw: 0, dock: 0, tdock: 0 });
  Object.assign(held[next], { x: 0, y: 0, tx: 0, ty: 0, w: 1, tw: 1, dock: 1, tdock: 1 });
  cellAnim[next].p = cellAnim[next].from = cellAnim[next].to = 0;
  docked = ringFront = next;
  // the details swap over once it has come round to the front (see the frame loop)
  informed = false;
  wrap.classList.remove("is-informed");
  reached = reachWant = -1;
  capUntil = 0;
  captions.forEach((c) => c.classList.remove("is-on"));
  orb.setAttribute("aria-label", "Open " + PROJECTS[next].name);
  syncCarLabels();
  wake();
}
// bring orb i round to the front (a tap on a side orb)
function goTo(i) {
  const o = carOffset(i);
  if (o) rotate(Math.sign(o));
}
// HOME PAGE: a tap on the closed orb brings the projects straight out onto the ring, with the one
// you looked at last (or the first) at the front and its details showing. There's no picking from
// scattered orbs first: the ring already shows them all and turns to any of them. (The scattered
// orbs are still how the small floating orb on the reading pages opens: a corner has no room for
// a ring.) Underneath it's set up just as if that project had been dragged in and swallowed.
function openRing() {
  const i = ringFront >= 0 ? ringFront : 0;
  held.forEach((h, k) => Object.assign(h, k === i
    ? { x: 0, y: 0, tx: 0, ty: 0, w: 1, tw: 1, dock: 1, tdock: 1 }  // swallowed: inside the main orb
    : { w: 0, tw: 0, dock: 0, tdock: 0 }));
  cellAnim.forEach((c) => { c.p = c.from = c.to = 0; }); // every other orb tucked away inside it too
  docked = i;
  fillCard(i);
  informed = true;
  wrap.classList.add("is-docked", "is-informed", "hint-seen");
  orb.setAttribute("aria-label", "Open " + PROJECTS[i].name);
  dockedThisVisit = true; // (so no "click a blob" hint or drips)
  carOn = false;          // (tapped again while it was still folding away: come straight back out)
  carouselOut(0);
  syncHint();
}
try { localStorage.removeItem("dock-hint-seen"); } catch (e) {} // an older version remembered this forever

// VISUAL CUES that something happens in the middle. Until a project has been docked in this
// visit: (1) a text hint shows under the orbs, and (2) drips of ink run from the projects into
// the main orb (see the frame loop).
let dockedThisVisit = false;


// Which hint fits right now (or none), and melt into it. The opening hint shows until a
// project has been docked once this visit; the drag hints show during every drag.
// (The name of the orb you're reaching for shows under the orb itself.)
function syncHint() {
  let key = null;
  if (carry && carry.moved) key = nearDock ? "near" : "carry";
  else if (isOpen() && docked < 0 && !dockedThisVisit) key = "idle";
  const text = HINTS[key];
  const was = hintScope.classList.contains("hint-on");
  if (key) {
    if (was) hintMorph.to(text);
    else hintMorph.set(text); // (it's invisible, so no need to melt)
  }
  hintScope.classList.toggle("hint-wait", !!key && key === "idle" && !was); // the first hint waits for the orbs to come out
  hintScope.classList.toggle("hint-on", !!key);
}

function dock(i, fromKeyboard) {
  const h = held[i];
  // start the melt from wherever the orb is right now (on its ring spot, or in a finger)
  h.x = cur[i].x;
  h.y = cur[i].y;
  h.w = 1;
  h.tw = 1;
  h.tx = h.ty = 0;
  h.tdock = 1;
  docked = i;
  // its name under it goes at once, and fades where it is rather than riding along into the middle
  reached = reachWant = -1;
  capUntil = 0; // (stop placing the names, so it stays put while it fades)
  captions.forEach((c) => c.classList.remove("is-on"));
  nearDock = false;

  fillCard(i);
  wrap.classList.add("is-docked");
  orb.setAttribute("aria-label", canExpand ? "Open " + PROJECTS[i].name : "Release " + PROJECTS[i].name + " and show all projects");

  dockedThisVisit = true; // they've found it: no more hints or drips this visit
  wrap.classList.add("hint-seen");
  setOpen(false); // the other orbs fold back into the main one
  syncHint();
  // the labels are about to vanish, so a keyboard user's focus moves to the main orb
  // (a finger or mouse needs no focus, and would just get a focus ring)
  if (fromKeyboard) orb.focus({ preventScroll: true });
}

// put project i's details in the card and the panel
let cardFor = -1;
function fillCard(i) {
  cardFor = i;
  const p = PROJECTS[i];
  if (p.logo) {
    // the name in type for the carousel, like every other project, and the project's logo for once
    // the panel opens (style.css shows one or the other: see .d-name). The logo is a drawing in
    // CSS, not an <img>, so role="img" and a label make it read as a picture called by the name.
    const name = document.createElement("span");
    name.className = "d-name";
    name.textContent = p.name;
    const logo = document.createElement("span");
    logo.className = "d-logo";
    logo.setAttribute("role", "img");
    logo.setAttribute("aria-label", p.name);
    logo.style.setProperty("--src", `url("${p.logo.src}")`);
    logo.style.setProperty("--ar", p.logo.ratio);
    dTitle.replaceChildren(name, logo);
  } else {
    dTitle.textContent = p.name;
  }
  dMeta.textContent = p.meta;
  dSum.textContent = p.summary;
  dLink.href = p.href;
  // the panel's media: the project's image or video, or a placeholder saying what goes there...
  if (p.image && /\.(mp4|webm|mov)$/i.test(p.image)) {
    const v = document.createElement("video");
    Object.assign(v, { src: p.image, muted: true, loop: true, autoplay: true, playsInline: true });
    panelMedia.replaceChildren(v);
  } else if (p.image) {
    const img = document.createElement("img");
    img.src = p.image;
    img.alt = p.name;
    panelMedia.replaceChildren(img);
  } else {
    panelMedia.textContent = "image or video of " + p.name;
  }
  // ...until its own page has loaded, if that has something better in its panel
  showPageMedia(i);
}

// =====================================================================
// THE PANEL'S DISPLAY: the panel is the project's shop window. Whatever the project's own page puts
// in its panel (.panel-media) shows in its panel here too, fetched from that page: for Orangeball,
// its posts scattered across it like prints on a table, to move around and open. (Until it has
// loaded, or opened from a file rather than a web server, the panel shows PROJECTS' image or its
// placeholder.)
// =====================================================================
function showPageMedia(i) {
  panelMedia.classList.remove("is-print");
  loadCase(PROJECTS[i].href).then((c) => {
    if (!c || cardFor !== i) return; // (nothing there, or another project has come in since)
    if (c.media) {
      panelMedia.replaceChildren(...[...c.media.children].map((n) => document.importNode(n, true)));
      wirePhotos(panelMedia);
      scatter(panelMedia);
    } else if (c.lead) {
      // A page that opens on its lead picture has no panel of its own. Where a panel still opens for it
      // (the floating orb on the other pages), its lead picture lies whole in the middle, like a print.
      const img = c.body.querySelector("[data-lead] img");
      if (!img) return;
      panelMedia.replaceChildren(document.importNode(img, true));
      panelMedia.classList.add("is-print");
    }
  });
}
// The same "random" number every time for the same k, so the pile is dealt out the same way on every
// visit, and on the home page and the project's page alike (so nothing jumps as one turns into the other).
const seeded = (k) => { const x = Math.sin(k * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
// Deal the prints out (.scatter: see "The panel's display" in style.css), then let them be moved.
// (a phone: where style.css gives the table a tall shape of its own)
const PILE_PHONE = matchMedia("(max-width: 560px)");
function scatter(media) {
  const table = media.querySelector(".scatter");
  if (!table || table._dealt) return;
  table._dealt = true;
  const prints = [...table.children];
  const n = prints.length;
  if (!n) return;
  prints.forEach((el, k) => {
    el.style.zIndex = k + 1; // (the last one dealt lies on top)
    el.querySelectorAll("img").forEach((img) => (img.draggable = false));
  });
  // The pile is dealt for the table's size, and dealt again whenever that changes (the home page's panel
  // fills in its posts while it's still opening, and a phone can be turned on its side), until someone
  // moves one of them: from then on, the pile is theirs, and stays as they left it.
  // It's dealt one of two ways. On a laptop's wide table, as a tidy grid where every post lies whole
  // (dealGrid). On a phone's narrow one, where posts lying whole could only be the size of thumbnails,
  // as a loose pile (dealPile): bigger posts, overlapping a little, with only their middles kept clear.
  let theirs = false, dealtFor = "";
  const deal = () => {
    const W = table.clientWidth, H = table.clientHeight;
    if (theirs || !W || !H || dealtFor === W + "x" + H) return; // (not there yet, or nothing's changed)
    dealtFor = W + "x" + H;
    table.style.removeProperty("--tw"); // (back to style.css's size, for them to be measured at)
    const { spots, pw, ph } = (PILE_PHONE.matches ? dealPile : dealGrid)(W, H);
    prints.forEach((el, k) => {
      const { x, y, tilt } = spots[k];
      // (where its middle is, as a share of the room it has to move in: see .scatter in style.css)
      el.style.setProperty("--fx", clamp01((x - pw / 2) / Math.max(1, W - pw)).toFixed(3));
      el.style.setProperty("--fy", clamp01((y - ph / 2) / Math.max(1, H - ph)).toFixed(3));
      el.style.setProperty("--rot", tilt + "deg");
      el.dataset.tilt = tilt; // (for the reader, which straightens it as it opens: see lbRect)
    });
  };

  // THE GRID (laptops). Every post lies whole: none covers any part of another, and none hangs off the
  // table. So the table is cut into a grid of cells, one per post, and each post lies inside its own
  // cell, turned a little and nudged a little, but never past its cell's edges. The grid is whichever
  // shape lets the posts be biggest (on a laptop's table, three rows of seven), and the posts are as
  // big as the cells allow, up to --tw in style.css.
  const dealGrid = (W, H) => {
    const most = prints[0].offsetWidth || 100;          // (--tw: the biggest they may be)
    const tall = (prints[0].offsetHeight || 125) / most; // (a post's height for its width: 1.25)
    const MAX_TILT = 5; // degrees, either way
    const GAP = 14;     // px of table left between neighbours (the sheets peeking out beside a cover take 8)
    const t = (MAX_TILT * Math.PI) / 180;
    // A post turned by an angle takes up more room than it does straight: w*cos + h*sin across and
    // w*sin + h*cos down. So the widest a post can be and still fit a cell, turned the most:
    const fitIn = (cw, ch) => Math.min(
      (cw - GAP) / (Math.cos(t) + tall * Math.sin(t)),
      (ch - GAP) / (Math.sin(t) + tall * Math.cos(t)));
    let cols = 1, fits = 0;
    for (let c = 1; c <= n; c++) {
      const w = fitIn(W / c, H / Math.ceil(n / c));
      if (w > fits) { fits = w; cols = c; }
    }
    const rows = Math.ceil(n / cols);
    cols = Math.ceil(n / rows); // (the rows are made as even as they can be: see below)
    const pw = Math.max(40, Math.min(most, Math.floor(fits)));
    if (pw < most) table.style.setProperty("--tw", pw + "px");
    const ph = pw * tall;
    const cw = W / cols, ch = H / rows; // (a cell)
    // Row by row, as even as they can be (21 in rows of four is 4, 4, 4, 3, 3, 3, not five rows of
    // four and one left on its own), each row centered, each post in the middle of its cell and then
    // nudged by a random share of the room its cell has left over around it once it's turned.
    const spots = [];
    for (let r = 0, k = 0; r < rows; r++) {
      const inRow = Math.floor(n / rows) + (r < n % rows ? 1 : 0);
      for (let i = 0; i < inRow; i++, k++) {
        const tilt = Math.round((seeded(k * 3 + 3) - 0.5) * 2 * MAX_TILT * 10) / 10; // -5..5 degrees
        const a = (Math.abs(tilt) * Math.PI) / 180;
        const across = pw * Math.cos(a) + ph * Math.sin(a), down = pw * Math.sin(a) + ph * Math.cos(a);
        const roomX = Math.max(0, (cw - GAP - across) / 2), roomY = Math.max(0, (ch - GAP - down) / 2);
        spots.push({
          x: W / 2 + (i - (inRow - 1) / 2) * cw + (seeded(k * 3 + 1) * 2 - 1) * roomX,
          y: (r + 0.5) * ch + (seeded(k * 3 + 2) * 2 - 1) * roomY,
          tilt,
        });
      }
    }
    return { spots, pw, ph };
  };

  // THE LOOSE PILE (phones). How big the prints are: --tw in style.css, unless there are too many of
  // them to lie at that size without covering each other's middles (see below). Then they're made
  // smaller: to the biggest size at which a grid of them fits on the table with every middle clear,
  // its prints about nine tenths of a print apart across and three quarters of one down (and a little
  // under that, for some play).
  const dealPile = (W, H) => {
    let pw = prints[0].offsetWidth || 100, ph = prints[0].offsetHeight || 125;
    const tall = ph / pw;
    let fits = 0, fitCols = 1;
    for (let c = 1; c <= n; c++) {
      const r = Math.ceil(n / c);
      const w = Math.min((W - 4 * (c - 1)) / (1 + 0.9 * (c - 1)), (H - 6 * (r - 1)) / (tall * (1 + 0.75 * (r - 1))));
      if (w > fits) { fits = w; fitCols = c; }
    }
    let cols = fitCols;
    if (fits * 0.95 < pw) {
      table.style.setProperty("--tw", Math.max(40, Math.floor(fits * 0.95)) + "px");
      pw = prints[0].offsetWidth;
      ph = prints[0].offsetHeight;
    } else {
      // Room to spare: each one gets a spot on a small grid in the middle of the table, nudged off it by
      // a random amount and turned a little. The grid is the shape that best suits the table's, and its
      // spots are a little closer than a print is wide, so the pile lies loosely together, overlapping
      // a little.
      let best = Infinity;
      for (let c = 1; c <= n; c++) {
        const r = Math.ceil(n / c);
        const misfit = Math.abs(Math.log((c * pw) / (r * ph)) - Math.log(W / H)) + 0.5 * (c * r - n);
        if (misfit < best) { best = misfit; cols = c; }
      }
    }
    const rows = Math.ceil(n / cols);
    cols = Math.ceil(n / rows); // (the rows are made as even as they can be: 21 in rows of four is
    const slots = [];           //  4, 4, 4, 3, 3, 3, not 4, 4, 4, 4, 4 and 1 left on its own)
    for (let r = 0; r < rows; r++) {
      const inRow = Math.floor(n / rows) + (r < n % rows ? 1 : 0);
      for (let i = 0; i < inRow; i++) slots.push({ r, c: i - (inRow - 1) / 2, inRow }); // (c: from the row's middle)
    }
    const stepX = Math.min(pw * 1.15, (W - pw) / Math.max(1, cols - 1)); // (between neighbours' middles)
    const stepY = Math.min(ph * 0.95, (H - ph) / Math.max(1, rows - 1));
    // Every row spans the same width: the width of the shortest rows at the usual spacing. A row with
    // one print more packs its prints a little closer instead of reaching further out, so no print
    // sticks out past the rest on its own at the end of its row. (Never closer than 0.8 of a print, so
    // they still lie side by side.)
    const span = Math.max(0, Math.floor(n / rows) - 1) * stepX;
    const rowStep = (inRow) => (inRow > 1 ? Math.max(0.8 * pw, Math.min(stepX, span / (inRow - 1))) : 0);
    const spots = prints.map((el, k) => {
      const { r, c, inRow } = slots[k];
      const tilt = Math.round((seeded(k * 3 + 3) - 0.5) * 16 * 10) / 10; // -8..8 degrees
      const turn = (tilt * Math.PI) / 180, cos = Math.abs(Math.cos(turn)), sin = Math.abs(Math.sin(turn));
      return {
        // (each row is shifted a little, the 1st, 3rd... left and the 2nd, 4th... right by the same
        // amount, so the pile zigzags like a stack of dealt cards without leaning to one side)
        x: W / 2 + c * rowStep(inRow) + (r % 2 ? 0.15 : -0.15) * stepX + (seeded(k * 3 + 1) - 0.5) * 0.45 * pw,
        y: H / 2 + (r - (rows - 1) / 2) * stepY + (seeded(k * 3 + 2) - 0.5) * 0.3 * ph,
        tilt,
        hx: (pw * cos + ph * sin) / 2, hy: (pw * sin + ph * cos) / 2, // (half the room it takes up, turned)
      };
    });
    // Then the pile is spread out a little, until no post is lost under the others: the middle of each
    // print has to be clear of every print lying on top of it. Any pair where the upper one covers the
    // lower one's middle is pushed apart, half each, the shorter way (and the other way too, if a
    // table's edge stops them), and a few rounds settle it.
    const midX = 0.28 * pw + 4, midY = 0.12 * ph + 4; // (half the middle that has to stay clear)
    const onTable = (s) => {
      s.x = Math.min(W - pw / 2, Math.max(pw / 2, s.x));
      s.y = Math.min(H - ph / 2, Math.max(ph / 2, s.y));
    };
    spots.forEach(onTable);
    const cover = (A, B, axis) => // (how far B, on top, reaches over A's middle along one axis)
      axis === "x" ? B.hx + midX - Math.abs(B.x - A.x) : B.hy + midY - Math.abs(B.y - A.y);
    const push = (A, B, axis, by) => {
      const way = B[axis] >= A[axis] ? 1 : -1;
      A[axis] -= way * (by / 2 + 0.5);
      B[axis] += way * (by / 2 + 0.5);
      onTable(A);
      onTable(B);
    };
    for (let round = 0; round < 60; round++) {
      let moved = false;
      for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
        const A = spots[a], B = spots[b]; // (B lies on top of A)
        const over = { x: cover(A, B, "x"), y: cover(A, B, "y") };
        if (over.x <= 0 || over.y <= 0) continue;
        moved = true;
        const axis = over.x <= over.y ? "x" : "y", other = axis === "x" ? "y" : "x";
        push(A, B, axis, over[axis]);
        if (cover(A, B, axis) > 0 && cover(A, B, other) > 0) push(A, B, other, cover(A, B, other));
      }
      if (!moved) break;
    }
    return { spots, pw, ph };
  };
  deal();
  if ("ResizeObserver" in window) new ResizeObserver(deal).observe(table);
  else addEventListener("resize", deal);

  // Moving them. With a mouse, press one and move it. With a finger, press and hold it for a moment
  // first: a finger that sets off moving straight away is scrolling the page (the pile covers most of
  // the panel, so it mustn't catch every swipe), and it's let go to do that. Picked up, a print lifts,
  // comes to the top of the pile and follows the pointer; let go and it's put down there. A quick press
  // that hardly moves is a tap, and opens it (wirePhotos' click), so a drag mustn't end in that click too.
  const HOLD = 350; // ms a finger rests on a print before it picks it up
  let top = n, held = null, droppedAt = -1e9;
  const lift = () => {
    held.lifted = true;
    theirs = true; // (no more dealing: see above)
    held.el.style.zIndex = ++top;
    held.el.classList.add("is-lifted");
    try { held.el.setPointerCapture(held.id); } catch (e) {} // (so it keeps following if the pointer outruns it)
    haptic("pick");
  };
  table.addEventListener("pointerdown", (e) => {
    const el = e.target instanceof Element && e.target.closest(".issue");
    if (!el || held || (e.pointerType === "mouse" && e.button !== 0)) return;
    const box = table.getBoundingClientRect();
    held = { el, id: e.pointerId, x: e.clientX, y: e.clientY, lifted: false, wait: 0,
      fx: parseFloat(el.style.getPropertyValue("--fx")) || 0.5, fy: parseFloat(el.style.getPropertyValue("--fy")) || 0.5,
      roomX: Math.max(1, box.width - el.offsetWidth), roomY: Math.max(1, box.height - el.offsetHeight) };
    if (e.pointerType !== "mouse") held.wait = setTimeout(lift, HOLD);
  });
  table.addEventListener("pointermove", (e) => {
    if (!held || e.pointerId !== held.id) return;
    const dx = e.clientX - held.x, dy = e.clientY - held.y;
    if (!held.lifted) {
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
      if (held.wait) { clearTimeout(held.wait); held = null; return; } // (a finger on its way: a scroll)
      lift();
    }
    held.el.style.setProperty("--fx", clamp01(held.fx + dx / held.roomX).toFixed(4));
    held.el.style.setProperty("--fy", clamp01(held.fy + dy / held.roomY).toFixed(4));
  });
  const putDown = (e) => {
    if (!held || e.pointerId !== held.id) return;
    clearTimeout(held.wait);
    if (held.lifted) {
      held.el.classList.remove("is-lifted");
      droppedAt = performance.now(); // (picked up and put down, even in the same spot: not a tap)
    }
    held = null;
  };
  table.addEventListener("pointerup", putDown);
  table.addEventListener("pointercancel", putDown);
  // A finger holding a print moves it, not the page. (Until it's held, the page can have it.) This has
  // to be a touch listener that isn't "passive": that's the kind allowed to stop the page scrolling.
  table.addEventListener("touchmove", (e) => { if (held && held.lifted) e.preventDefault(); }, { passive: false });
  // (and a long press on a phone mustn't open the browser's own menu for it)
  table.addEventListener("contextmenu", (e) => { if (held) e.preventDefault(); });
  // (the click that follows a drag: stopped here, on its way down, before it reaches the print)
  table.addEventListener("click", (e) => {
    if (performance.now() - droppedAt < 400) { e.stopPropagation(); e.preventDefault(); }
  }, true);
}
function undock(reopen) {
  if (docked < 0) return;
  collapse(true); // the whole card is fading away anyway, so no slide
  ex.ringBack = false; // (let go while it was still folding: no ring to come back out)
  const h = held[docked];
  h.tw = 0;
  h.tdock = 0;
  docked = -1;
  informed = false;
  wrap.classList.remove("is-docked", "is-informed");
  if (carOn) {
    // un-inform, then gather (opening in reverse): the details fade first, and the ring stays out
    // until they've nearly gone, then folds back into the main orb (the frame loop does that at carUntil).
    // Meanwhile nothing on it can be tapped.
    carUntil = performance.now() + (reduceMotion ? 0 : CARD_FADE);
    wrap.classList.remove("is-carousel");
    syncCarLabels();
    if (!reopen) startCells(false);
  }
  orb.setAttribute("aria-label", inline ? "Projects" : NEXT_STEP.say + ". Drag to move.");
  if (reopen) setOpen(true);
  syncHint();
  wake();
}

// EXPANDING: tap the docked orb and it swells into a rectangle that spans the screen
// (the shader draws it, blended with the orb so it flows out of it), while the
// project's details slide down to the bottom edge. Tap the panel to fold it back.
const ex = { t: 0, on: false, gather: false, ringBack: false }; // t = progress 0..1 (eased in the frame loop); gather: see expand; ringBack: see collapse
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

// Opening goes in two steps. First the orbs on the ring gather back into the main orb; only once
// they're all inside does the panel swell out of it (openPanel, called from the frame loop as soon
// as they're in). With no ring out, the panel opens straight away.
const GATHERED = 0.05; // how far out (0..1) the orbs may still be when the panel starts: inside the main orb
const gathered = () => ring < GATHERED && side < GATHERED && kOut.every((k) => k < GATHERED);
function expand() {
  if (docked < 0 || ex.on || !canExpand) return;
  ex.on = true;
  ex.gather = true; // (ex.on: it's opening. ex.gather: but the panel is still waiting for the orbs.)
  ex.ringBack = false; // (tapped again while it was folding: the ring stays in)
  orb.setAttribute("aria-label", "Close " + PROJECTS[docked].name);
  carouselIn(); // the side orbs come home first
  if (caseEl) loadCase(PROJECTS[docked].href); // (start fetching the rest of the page now)
  syncHint();
  if (gathered()) openPanel();
  else wake();
}
function openPanel() {
  // A project whose page opens on a lead picture doesn't get the panel: the ink goes straight to the
  // picture's place instead (see LEADING). Which kind it is comes from its page, so if that hasn't
  // come in yet, it waits for it (ex.gather stays on, and the frame loop calls this again).
  const href = PROJECTS[docked].href;
  if (caseEl && caseData[href] === undefined) {
    if (!ex.waiting) {
      ex.waiting = true;
      loadCase(href).then(() => { ex.waiting = false; wake(); });
    }
    return;
  }
  ex.gather = false;
  if (caseEl && caseData[href] && caseData[href].lead) { openLead(); return; }
  panelMedia.inert = false;
  const before = dCard.getBoundingClientRect();
  wrap.classList.add("is-expanded");
  // A touch tap is followed by a synthetic click on whatever is under the finger. Keep the
  // new panel inert for a moment so that click can't land on it and fold it straight back.
  wrap.classList.add("is-settling");
  clearTimeout(ex.settle);
  ex.settle = setTimeout(() => wrap.classList.remove("is-settling"), 450);
  fitMedia();
  slideCard(before);
  wake();
  // once it has settled, it becomes the top of the project's page (see UNFOLDING below)
  if (caseEl) {
    clearTimeout(unf.openTimer);
    unf.openTimer = setTimeout(unfold, reduceMotion ? 60 : UNFOLD_AFTER);
  }
}
// the media fills the panel down to just above the details along its bottom edge (which are taller
// on a phone, where they stack)
function fitMedia() {
  if (!ex.on) return;
  panelMedia.style.bottom = Math.round(26 + dCard.offsetHeight + 28) + "px";
}
addEventListener("resize", fitMedia);

function collapse(skipSlide) {
  if (!ex.on) return;
  clearTimeout(unf.openTimer);
  unf.down = false;
  if (ex.gather) {
    // tapped again while the orbs were still gathering: the panel never started, so they just go back out
    ex.on = ex.gather = false;
    if (docked >= 0) orb.setAttribute("aria-label", "Open " + PROJECTS[docked].name);
    if (docked >= 0 && !skipSlide) carouselOut(0);
    syncHint();
    wake();
    return;
  }
  if (lead.on) { leaveLead(skipSlide); return; } // (it opened on its lead picture: see LEADING)
  if (unf.on) {
    // scrolled down into the project: back up to the top first (this runs again once it's there)
    if (!skipSlide && scrollY > 1 && !unf.folding) { foldCase(); return; }
    closeCase(); // the shader's rectangle takes over again, exactly in place
  }
  const before = dCard.getBoundingClientRect();
  ex.on = false;
  panelMedia.inert = true;
  wrap.classList.remove("is-expanded");
  if (docked >= 0) orb.setAttribute("aria-label", "Open " + PROJECTS[docked].name);
  if (!skipSlide) slideCard(before);
  // ...and the ring comes back out once the panel has folded all the way into the orb (the frame
  // loop watches for that), the same two steps as opening, the other way round
  ex.ringBack = docked >= 0 && !skipSlide;
  syncHint();
  wake();
}

// the docked orb's tap / Enter: swell open, or (without WebGL) just let the project go
function toggleDocked() {
  if (!canExpand) undock(true);
  else if (ex.on) collapse();
  else expand();
}
// (a tap on one of the things on show in it opens that instead: see THE PANEL'S DISPLAY)
const onDisplay = (e) => e.target instanceof Element && !!e.target.closest(".scatter");
panel.addEventListener("click", (e) => { if (!onDisplay(e)) collapse(); });
dCard.addEventListener("click", (e) => {
  if (ex.on && !(e.target instanceof Element && e.target.closest("a"))) collapse();
});

// =====================================================================
// UNFOLDING: the panel is the top of the project's page. Once it has finished opening, an ordinary
// box (.case-hero in style.css) takes the shader rectangle's exact place, so the swap can't be seen,
// and the rest of the project's page is loaded in underneath it. Then you just keep scrolling: the
// panel moves up like the top of a page and the project's details follow. "view project" scrolls you
// down to them. As you go in, the address bar changes to the project's own page, so the link can be
// shared (and a reload opens that page, which starts with the same panel). Back, Escape or a tap on
// the panel bring you out again.
// =====================================================================
const UNFOLD_AFTER = 1000; // ms after the panel starts opening: by then it, its card and its picture have all settled
const unf = {
  on: false,      // the box has taken over from the shader's rectangle
  i: -1,          // ...for this project
  openTimer: 0,
  foldTimer: 0,
  down: false,    // scroll down to the details as soon as they're in ("view project" was tapped early)
  failed: false,  // the details couldn't be loaded (then "view project" just opens the project's page)
  pushed: false,  // the address bar shows the project's page (we added that step to the history)
  skipPop: false, // (we're stepping the history back ourselves)
  folding: false, // on the way back up to the top, to fold the panel away
  release: false, // ...and to let the project go altogether once it's there (a click away from it)
  lastY: 0,      // where the page was scrolled to last time
  w: 0,           // the window width the box was sized for
  title: "",      // the project page's title, for the browser tab while you're in it
};
const homeTitle = document.title;
let caseEl = null, caseHero = null, caseRest = null, caseBody = null;
if (inline && canExpand) {
  caseEl = document.createElement("div");
  caseEl.className = "case";
  caseEl.hidden = true;
  caseEl.innerHTML = '<section class="case-hero"></section>' +
    '<div class="case-rest"><div class="page"><div class="case-body"></div></div></div>';
  caseHero = caseEl.querySelector(".case-hero");
  caseRest = caseEl.querySelector(".case-rest");
  caseBody = caseEl.querySelector(".case-body");
  document.body.appendChild(caseEl);
  history.scrollRestoration = "manual"; // (going back and forward, we put the page where it belongs)
}
const smoothly = reduceMotion ? "instant" : "smooth";

// The rest of a project's page (its .case-body), fetched the first time it's needed. (Opened from a
// file rather than a web server, the browser won't fetch it: then "view project" opens the page.)
// cache: "no-cache" doesn't mean it's never kept: the browser still keeps its copy, but asks the
// server first whether the page has changed since (a tiny "not modified" answer if it hasn't). Without
// it, a browser that had the page from an earlier visit could show that old copy here.
const caseCache = {};
const caseData = {}; // (the same, once it's in: what loadCase found, or null if it couldn't load it)
function loadCase(href) {
  if (!caseCache[href]) {
    caseCache[href] = fetch(href, { cache: "no-cache" })
      .then((r) => (r.ok ? r.text() : Promise.reject(r.status)))
      .then((html) => {
        const doc = new DOMParser().parseFromString(html, "text/html");
        const body = doc.querySelector(".case-body");
        if (!body) throw new Error("no .case-body in " + href);
        // (and what it shows in its panel, if that's more than placeholder words: see THE PANEL'S DISPLAY)
        const media = doc.querySelector(".case-hero .panel-media");
        // A page that opens on its lead picture (see LEADING) has no panel. Its picture starts loading
        // now, so it's there to develop by the time the ink reaches its place.
        const leadImg = body.querySelector("[data-lead] img");
        if (leadImg) new Image().src = new URL(leadImg.getAttribute("src"), new URL(href, location.href)).href;
        return (caseData[href] = { title: doc.title, body, media: media && media.children.length ? media : null, lead: !!body.querySelector("[data-lead]") });
      })
      .catch(() => { delete caseCache[href]; caseData[href] = null; return null; }); // (so it tries again next time)
  }
  return caseCache[href];
}

// move an element without taking it out of the page on the way (so a playing video keeps playing)
function moveInto(parent, el) {
  if (parent.moveBefore) { try { parent.moveBefore(el, null); return; } catch (e) {} }
  parent.appendChild(el);
}
// the shader's rectangle: the screen's height less the space above and below it
const heroHeight = () => Math.max(0, H - panelGeom.top - panelGeom.bottom);

function unfold() {
  clearTimeout(unf.openTimer);
  if (unf.on || !caseEl || !ex.on || docked < 0) return;
  const i = docked;
  const p = PROJECTS[i];
  Object.assign(unf, { on: true, i, failed: false, folding: false, lastY: scrollY, w: innerWidth,
    title: p.name + " — Michael Ottiger" });
  // an exact copy of the panel: the same size, the same picture (moved across), a copy of the card
  caseHero.style.height = heroHeight() + "px";
  caseHero.setAttribute("aria-label", p.name);
  const card = dCard.cloneNode(true);
  card.classList.remove("flip");
  card.removeAttribute("aria-live");
  const link = card.querySelector(".d-link");
  link.addEventListener("click", (e) => { if (plainClick(e) && goDown()) e.preventDefault(); });
  caseHero.replaceChildren();
  moveInto(caseHero, panelMedia);
  caseHero.appendChild(card);
  caseBody.replaceChildren();
  // (both in the same moment, so the box appears exactly as the canvas under it is hidden)
  caseEl.hidden = false;
  root.classList.add("case-open");
  if (document.activeElement === orb) link.focus({ preventScroll: true });
  // ...and the rest of the page goes in underneath
  loadCase(p.href).then((c) => {
    if (!unf.on || unf.i !== i) return;
    if (!c) {
      unf.failed = true;
      if (unf.down) location.href = p.href;
      return;
    }
    unf.title = c.title || unf.title;
    caseBody.replaceChildren(...[...c.body.children].map((n) => document.importNode(n, true)));
    wirePhotos(caseBody);
    if (unf.down) { unf.down = false; goDown(); }
  });
}

// close it up again: the shader's rectangle takes over (again exactly in place) and the box goes
function closeCase() {
  if (!unf.on) return;
  leaveCase();
  clearTimeout(unf.foldTimer);
  const hadFocus = caseEl.contains(document.activeElement);
  Object.assign(unf, { on: false, folding: false, release: false, down: false });
  moveInto(panel, panelMedia);
  caseHero.replaceChildren();
  caseBody.replaceChildren();
  caseEl.hidden = true;
  root.classList.remove("case-open");
  if (hadFocus) orb.focus({ preventScroll: true });
  lastStep = performance.now(); // (the ink was paused while the box was up: carry on from here, not with a jump)
  wake();
}

// a click with no keys held: the others (open in a new tab, and so on) are left to the browser
const plainClick = (e) => !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button);

// down to the project's details. False if they can't be shown here (then "view project" just opens
// the project's own page)
function goDown() {
  if (!caseEl || docked < 0) return false;
  if (!unf.on) {
    unf.down = true; // the panel opens first, and scrolls down once it has unfolded
    if (!ex.on) expand();
    return true;
  }
  if (unf.failed) return false;
  if (!caseBody.children.length) { unf.down = true; return true; } // (still loading: it goes once they're in)
  scrollTo({ top: caseRest.offsetTop, behavior: smoothly });
  enterCase();
  return true;
}

// the address bar: the project's own page while you're in it, the home page again when you leave
// (both of them: the header's row of links, and the phone's dropdown)
const projectsLinks = document.querySelectorAll('.name-menu a[href="projects.html"], .menu-drop a[href="projects.html"]');
function showCase(on) {
  // (the tab's title, and "projects" lit in the menu, as they are on the project's own page)
  document.title = on ? unf.title : homeTitle;
  projectsLinks.forEach((a) => {
    if (on) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
}
function enterCase() {
  if (!unf.on || unf.pushed) return;
  unf.pushed = true;
  history.pushState({ unfolded: PROJECTS[unf.i].href }, "", PROJECTS[unf.i].href);
  showCase(true);
}
function leaveCase() {
  if (!unf.pushed) return;
  unf.pushed = false;
  unf.skipPop = true;
  history.back(); // (back to the home page's own step, rather than adding another)
  showCase(false);
}

// back up to the preview at the top
function toPreview() {
  leaveCase();
  scrollTo({ top: 0, behavior: smoothly });
}
// fold it away from further down the page: up to the top, then fold (endFold() runs from the scroll
// listener below once it's there). release: then let the project go too, back to the plain orb.
function foldCase(release) {
  unf.folding = true;
  unf.release = !!release;
  toPreview();
  clearTimeout(unf.foldTimer);
  unf.foldTimer = setTimeout(() => { if (unf.folding) endFold(); }, 1500); // (if the scroll gets interrupted)
}
function endFold() {
  if (unf.release) undock(false);
  else collapse();
}

// =====================================================================
// LEADING: a project whose page opens on a lead picture (an element with data-lead: Orangeball, for
// now) has no panel. Its page is laid out over the home page straight away, see-through and with
// everything in it waiting, so the picture's place can be measured. The ink grows out of the orb
// into exactly that place, turned the way the picture is (the frame loop follows it there, every
// frame, so it lands right even if the page moves). Once it's there the picture develops on it, like
// a Polaroid, and covers it exactly, so the ink can be hidden without a jump; then the rest of the
// page comes in around the picture. You're in the project now: the address bar says so.
// Leaving goes the same way backwards: up to the top, the page fades, the picture fades back into the
// ink, and the ink folds back into the orb (and the carousel comes back out).
// =====================================================================
const lead = {
  on: false,         // a lead page is up (or on its way, or going)
  i: -1,             // ...for this project
  el: null,          // its lead picture
  goal: null,        // where the picture is: middle x, y and half width, height (px, on screen)
  turn: 0,           // how far it's turned (radians)
  corner: 0,         // its corners' radius (px)
  developing: false, // the ink has got there, and the picture is coming up on it
  landed: false,     // the page is up, and the ink is hidden under the picture
  leaving: false,
  timer: 0,
};
const DEVELOP = 450; // ms for the picture to come up on the ink (the same in style.css: .lead img. The rest of the page doesn't wait for all of it: see --formed there)

function openLead() {
  const i = docked, p = PROJECTS[i], c = caseData[p.href];
  clearTimeout(lead.timer);
  Object.assign(lead, { on: true, i, goal: null, developing: false, landed: false, leaving: false });
  caseEl.classList.remove("is-developing", "is-leaving", "is-undeveloping");
  caseEl.classList.add("is-lead", "is-arriving");
  caseHero.replaceChildren();
  caseBody.replaceChildren(...[...c.body.children].map((n) => document.importNode(n, true)));
  // (its "all projects" link folds it back into the orb here, where all the projects are)
  const back = caseBody.querySelector(".back-link");
  if (back) back.addEventListener("click", (e) => { if (plainClick(e)) { e.preventDefault(); collapse(); } });
  root.classList.add("lead-moving"); // (no scroll bar while the see-through page is up: see style.css)
  caseEl.hidden = false;
  wirePhotos(caseBody);
  scatter(caseBody); // (the posts, dealt out on the page: see THE PANEL'S DISPLAY)
  lead.el = caseBody.querySelector("[data-lead]");
  const cs = getComputedStyle(lead.el);
  lead.turn = ((parseFloat(cs.rotate) || 0) * Math.PI) / 180;
  lead.corner = parseFloat(getComputedStyle(lead.el.querySelector("img") || lead.el).borderTopLeftRadius) || 0;
  measureLead();
  unf.title = c.title || p.name + " — Michael Ottiger";
  wrap.classList.add("is-leading"); // (the card under the orb goes)
  syncHint();
  wake();
}
// where the picture is right now. (Its box on screen is the turned picture's outline, so only its
// middle is taken from that; its size is its own, unturned.)
function measureLead() {
  if (!lead.el || caseEl.hidden) return; // (gone: the ink keeps the last place it had)
  const r = lead.el.getBoundingClientRect();
  if (!r.width) return;
  lead.goal = { x: r.left + r.width / 2, y: r.top + r.height / 2, hw: lead.el.offsetWidth / 2, hh: lead.el.offsetHeight / 2 };
}
// the ink is in place (the frame loop calls this): the picture develops on it, once it has loaded
function developLead() {
  if (lead.developing || lead.leaving) return;
  lead.developing = true;
  const img = lead.el && lead.el.querySelector("img");
  const ready = img && !img.complete && img.decode ? img.decode().catch(() => {}) : Promise.resolve();
  ready.then(() => {
    if (!lead.on || lead.leaving) return;
    caseEl.classList.add("is-developing");
    clearTimeout(lead.timer);
    lead.timer = setTimeout(landLead, reduceMotion ? 0 : DEVELOP);
  });
}
// the picture covers the ink: hide the ink, bring the page in, and you're in the project
function landLead() {
  if (!lead.on || lead.leaving || lead.landed) return;
  lead.landed = true;
  Object.assign(unf, { on: true, i: lead.i, failed: false, folding: false, release: false, down: false, lastY: scrollY, w: innerWidth });
  root.classList.add("case-open");
  root.classList.remove("lead-moving");
  caseEl.classList.remove("is-arriving", "is-developing");
  if (document.activeElement === orb || document.activeElement === dLink) {
    const back = caseBody.querySelector(".back-link");
    if (back) back.focus({ preventScroll: true });
  }
  enterCase();
}
// back out (collapse() calls this): up to the top first, if it's scrolled, then the page goes, the
// picture fades into the ink, and the ink folds home. skipSlide: the project is being let go
// altogether (undock), so the carousel doesn't come back out afterwards.
function leaveLead(skipSlide) {
  if (unf.on && !skipSlide && scrollY > 1 && !unf.folding) { foldCase(); return; }
  if (lead.leaving) return;
  lead.leaving = true;
  const landed = lead.landed, developed = landed || caseEl.classList.contains("is-developing");
  clearTimeout(lead.timer);
  if (unf.on) {
    leaveCase();
    clearTimeout(unf.foldTimer);
    const hadFocus = caseEl.contains(document.activeElement);
    Object.assign(unf, { on: false, folding: false, release: false, down: false });
    root.classList.remove("case-open");
    if (hadFocus) orb.focus({ preventScroll: true });
    lastStep = performance.now(); // (the ink was paused while the page was up: carry on from here)
  }
  root.classList.add("lead-moving");
  caseEl.classList.add("is-leaving");
  const fadeMs = reduceMotion ? 0 : 220, undevelopMs = reduceMotion || !developed ? 0 : 380;
  lead.timer = setTimeout(() => {
    caseEl.classList.add("is-undeveloping");
    lead.timer = setTimeout(() => foldLead(skipSlide), undevelopMs);
  }, landed ? fadeMs : 0);
  wake();
}
// ...and the ink folds back into the orb (lead.on stays until it's all the way in, so the ink starts
// from the picture's place: see the frame loop)
function foldLead(skipSlide) {
  caseEl.hidden = true;
  root.classList.remove("lead-moving");
  caseBody.replaceChildren();
  caseEl.classList.remove("is-lead", "is-arriving", "is-developing", "is-leaving", "is-undeveloping");
  ex.on = false;
  wrap.classList.remove("is-leading");
  if (docked >= 0) orb.setAttribute("aria-label", "Open " + PROJECTS[docked].name);
  ex.ringBack = docked >= 0 && !skipSlide;
  syncHint();
  wake();
}

if (caseEl) {
  caseHero.addEventListener("click", (e) => {
    if (!(e.target instanceof Element && e.target.closest("a")) && !onDisplay(e)) collapse();
  });
  addEventListener("scroll", () => {
    if (!unf.on) return;
    const y = scrollY;
    if (unf.folding) { if (y <= 1) endFold(); }
    // scrolling down past the panel takes you into the project
    else if (y > unf.lastY && y > H * 0.4) enterCase();
    unf.lastY = y;
  }, { passive: true });
  // Back and Forward step in and out of the details
  addEventListener("popstate", (e) => {
    if (unf.skipPop) { unf.skipPop = false; return; }
    const want = e.state && e.state.unfolded;
    if (want && unf.on && PROJECTS[unf.i].href === want) {
      unf.pushed = true;
      showCase(true);
      scrollTo({ top: caseRest.offsetTop, behavior: smoothly });
    } else if (want) {
      location.reload(); // (the panel has been folded away since: open the project's own page)
    } else if (unf.on && lead.on) {
      unf.pushed = false; // (a lead page has no panel to go back up to: Back folds it away)
      showCase(false);
      collapse();
    } else if (unf.on) {
      unf.pushed = false;
      showCase(false);
      scrollTo({ top: 0, behavior: smoothly });
    }
  });
  // the box keeps the rectangle's size. (Not when only the height changes further down the page: on a
  // phone that's the browser's bars sliding away as you scroll, and the page would jump.)
  addEventListener("resize", () => {
    if (!unf.on || (innerWidth === unf.w && scrollY > 1)) return;
    unf.w = innerWidth;
    caseHero.style.height = heroHeight() + "px";
  });
}
// "view project" (in the card under a picked project, and along the open panel's edge) goes down
// into the project here, rather than off to its page
dLink.addEventListener("click", (e) => {
  if (plainClick(e) && goDown()) e.preventDefault();
});

// A project's own page starts with the same panel (written into its HTML). Its picture fills the
// panel down to just above the card, as on the home page. (The card is taller when it stacks up on a
// phone, or once the fonts have loaded, so this follows the card's size as it changes.)
const pageHero = !inline ? document.querySelector(".case-hero") : null;
// (whether that panel is over the orb, where the orb is: see the frame loop, and TELLING)
function heroCovers(orbRect) {
  const hr = pageHero.getBoundingClientRect();
  return hr.bottom > orbRect.top - 8 && hr.top < orbRect.bottom + 8;
}
if (pageHero) {
  blobScale = 0; // (the orb starts out melted away: the panel covers its corner when the page opens)
  const media = pageHero.querySelector(".panel-media");
  const card = pageHero.querySelector(".detail-card");
  if (media && card) {
    const fit = () => { media.style.bottom = Math.round(26 + card.offsetHeight + 28) + "px"; };
    fit();
    if ("ResizeObserver" in window) new ResizeObserver(fit).observe(card);
    else addEventListener("resize", fit);
  }
  if (media) scatter(media); // (Orangeball's posts: see THE PANEL'S DISPLAY)
}
// (a page that opens on its lead picture has its posts on the page itself)
const pageTable = !inline ? document.querySelector(".case-body .table") : null;
if (pageTable) scatter(pageTable);

// Press an orb: a small move is a drag (it follows the finger), no move is a tap.
labels.addEventListener("pointerdown", (e) => {
  if (carOn) return; // in the carousel a press on a side orb is a tap or a swipe (see SWIPES)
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
    haptic("pick");
  }
  const r = orb.getBoundingClientRect();
  const h = held[carry.i];
  h.x = e.clientX - (r.left + r.width / 2);
  h.y = e.clientY - (r.top + r.height / 2);
  h.tw = 1;
  // remember the last ~120ms of movement, to know how hard it's thrown on release
  const nowMs = performance.now();
  if (!carry.samples) carry.samples = [];
  carry.samples.push({ t: nowMs, x: e.clientX, y: e.clientY });
  while (carry.samples.length > 2 && nowMs - carry.samples[0].t > 120) carry.samples.shift();
  flying[carry.i] = false; // picking an orb up stops whatever it was doing
  vel[carry.i].x = vel[carry.i].y = 0;
  const wasNear = nearDock;
  nearDock = Math.hypot(h.x, h.y) < DOCK_RADIUS;
  if (nearDock && !wasNear) haptic("near");
  if (nearDock !== wasNear || carry.samples.length === 1) syncHint(); // (first move of a drag, or crossing the edge)
  wake();
});

// Give every orb its home each time the orbs spread out: a SUNFLOWER layout. Each orb sits 137.5°
// (the golden angle, the way seeds pack in a sunflower head) around from the one before, a little
// further out, so any number of orbs ends up balanced but never in a stiff ring or a lopsided clump.
// The first project in the list sits nearest the middle, near the top. The pattern is fitted to the
// screen's shape and turned only as much as needed to keep clear of the edges and the hint, so a
// project always lands in the same area on the same screen; a small random nudge keeps it alive.
// If the orbs are still mostly out (opened again mid-fold) they glide to the new places; if they're
// tucked away they just appear there.
const GOLDEN = Math.PI * (3 - Math.sqrt(5)); // 137.5°, in radians
const SUNFLOWER_START = -Math.PI / 2;        // where the first project goes: straight up
const SUNFLOWER_GROW = 0.3;                   // how much further out each later orb sits
const SUNFLOWER_JITTER = 14;                  // px: the small random nudge each time they spread out
function scatterHomes() {
  const r = orb.getBoundingClientRect();
  const ocx = r.left + r.width / 2;
  const ocy = r.top + r.height / 2;
  let loX = CELL / 2 + 10 - ocx, hiX = W - CELL / 2 - 10 - ocx;
  let loY = topClear() + CELL / 2 - ocy, hiY = H - bottomClear() - CELL / 2 - ocy;
  if (loX > hiX) loX = hiX = (loX + hiX) / 2;
  if (loY > hiY) loY = hiY = (loY + hiY) / 2;
  // On the home page the hint sits in the bottom row, so the orbs only need to stay above it (see
  // bottomClear). Beside the floating orb on other pages it sits ~198px above/below the orb, so keep
  // orbs off it there. Either way this holds even once the hint has stopped showing, so the layout
  // stays exactly the same all visit and projects never move house.
  hintRailTop = inline ? H - hintEl.getBoundingClientRect().top : 0; // (elsewhere the hint is up top: see topClear)
  const hintBox = null; // (the hint sits in the bottom row, which bottomClear already keeps clear)
  // The rule: every orb is at least `gap` from every other orb, and clear of the main orb.
  // We aim for MIN_SPREAD. For each target we turn the sunflower until it fits, or "relax" the closest
  // near-miss (push any too-close pair apart, again and again). If even that can't satisfy the target
  // (a small screen, many orbs), the target shrinks a little and we try again, so the spacing is
  // always the largest the screen allows, up to MIN_SPREAD.
  const inHint = (p) => hintBox && p.x > hintBox.x0 && p.x < hintBox.x1 && p.y > hintBox.y0 && p.y < hintBox.y1;
  const mainMin = (gap) => Math.max(MAIN_GAP + 8, gap - 14); // (the main orb is smaller than a project orb)
  const roomOf = (pts, gap) => {
    let room = Infinity;
    for (let i = 0; i < pts.length; i++) {
      room = Math.min(room, Math.hypot(pts[i].x, pts[i].y) - (mainMin(gap) - gap)); // as if the main orb were a neighbour
      for (let j = i + 1; j < pts.length; j++) room = Math.min(room, Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y));
    }
    return room;
  };
  const inBounds = (p) => p.x >= loX - 0.5 && p.x <= hiX + 0.5 && p.y >= loY - 0.5 && p.y <= hiY + 0.5;
  const valid = (pts, gap, useHint) =>
    roomOf(pts, gap) >= gap - 0.01 && pts.every(inBounds) && !(useHint && pts.some(inHint));

  // the sunflower, turned by `rot`, fitted to the screen. A floating orb pinned to an edge or corner
  // only has the page on one side of it, so its orbs fan out evenly on an arc facing into the page
  // instead (turned a little along itself by `rot`), wide enough that neighbours are `gap` apart.
  const sunflower = (rot, gap) => {
    const R0 = mainMin(gap) + 14;
    const raw = [];
    if (inline) {
      for (let i = 0; i < N; i++) {
        const rr = R0 * (1 + SUNFLOWER_GROW * Math.sqrt(i));
        const a = rot + i * GOLDEN;
        raw.push({ x: rr * Math.cos(a), y: rr * Math.sin(a) });
      }
    } else {
      const [from, to] = ARCS[pos];
      const stepDeg = N > 1 ? (to - from) / (N - 1) : 0;
      const startDeg = N > 1 ? from : (from + to) / 2;
      const half = ((Math.abs(stepDeg) / 2) * Math.PI) / 180;
      const R = Math.max(R0, N > 1 ? gap / (2 * Math.sin(half)) : 0);
      const turn = (rot - SUNFLOWER_START) * 0.25;
      for (let i = 0; i < N; i++) {
        const a = ((startDeg + stepDeg * i) * Math.PI) / 180 + turn;
        raw.push({ x: R * Math.cos(a), y: R * Math.sin(a) });
      }
    }
    // how far each axis can stretch before an orb leaves the screen
    let capX = Infinity, capY = Infinity;
    for (const p of raw) {
      if (p.x > 0.01) capX = Math.min(capX, hiX / p.x); else if (p.x < -0.01) capX = Math.min(capX, loX / p.x);
      if (p.y > 0.01) capY = Math.min(capY, hiY / p.y); else if (p.y < -0.01) capY = Math.min(capY, loY / p.y);
    }
    // squeeze an axis that doesn't fit, and give the room back on the other one (a phone is tall and narrow)
    let sx = Math.min(1, capX), sy = Math.min(1, capY);
    if (sx < 1) sy = Math.min(capY, 1 / sx);
    else if (sy < 1) sx = Math.min(capX, 1 / sy);
    return raw.map((p) => ({ x: p.x * sx, y: p.y * sy }));
  };

  // push too-close pairs apart, keep off the main orb, on screen and off the hint (a near-miss fixer)
  const relax = (pts, gap, useHint) => {
    const dmMin = mainMin(gap);
    for (let it = 0; it < 80; it++) {
      for (let i = 0; i < N; i++) {
        for (let j = i + 1; j < N; j++) {
          const dx = pts[j].x - pts[i].x;
          const dy = pts[j].y - pts[i].y;
          const d = Math.hypot(dx, dy) || 0.01;
          if (d < gap) {
            const push = (gap - d) / 2 + 0.05;
            pts[i].x -= (dx / d) * push; pts[i].y -= (dy / d) * push;
            pts[j].x += (dx / d) * push; pts[j].y += (dy / d) * push;
          }
        }
        const dm = Math.hypot(pts[i].x, pts[i].y) || 0.01;
        if (dm < dmMin) { pts[i].x *= dmMin / dm; pts[i].y *= dmMin / dm; }
        if (useHint && inHint(pts[i])) {
          // out of the hint box by the shortest way
          const l = pts[i].x - hintBox.x0, rr = hintBox.x1 - pts[i].x, t = pts[i].y - hintBox.y0, b = hintBox.y1 - pts[i].y;
          const m = Math.min(l, rr, t, b);
          if (m === l) pts[i].x = hintBox.x0 - 0.5; else if (m === rr) pts[i].x = hintBox.x1 + 0.5;
          else if (m === t) pts[i].y = hintBox.y0 - 0.5; else pts[i].y = hintBox.y1 + 0.5;
        }
        pts[i].x = Math.min(Math.max(pts[i].x, loX), hiX);
        pts[i].y = Math.min(Math.max(pts[i].y, loY), hiY);
      }
      if (valid(pts, gap, useHint)) return pts;
    }
    return null;
  };

  // turn the sunflower as little as possible from its starting angle (alternately each way, 6° at a
  // time) until it breaks no rule; failing that, fix up the closest near-miss
  const tryGap = (gap, useHint) => {
    let best = null, bestRoom = -Infinity;
    for (let k = 0; k <= 60; k++) {
      const turn = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 30);
      const pts = sunflower(SUNFLOWER_START + turn, gap);
      if (valid(pts, gap, useHint)) return pts;
      const room = roomOf(pts, gap) - (useHint ? pts.filter(inHint).length * 1000 : 0);
      if (room > bestRoom) { bestRoom = room; best = pts; }
    }
    return best ? relax(best.map((p) => ({ ...p })), gap, useHint) : null;
  };
  let bestLayout = null, usedGap = MIN_SPREAD, usedHint = !!hintBox;
  for (let gap = MIN_SPREAD; gap >= TOUCH_GAP && !bestLayout; gap *= 0.94) { bestLayout = tryGap(gap, usedHint); usedGap = gap; }
  if (!bestLayout) { // last resort: ignore the hint line
    usedHint = false;
    for (let gap = MIN_SPREAD; gap >= TOUCH_GAP && !bestLayout; gap *= 0.94) { bestLayout = tryGap(gap, false); usedGap = gap; }
  }
  if (!bestLayout) bestLayout = cellPos.map((c) => ({ x: c.x, y: c.y })); // (a screen far too small: the ring)
  // a small random nudge, so it's never exactly the same twice (kept only if it still breaks no rule)
  let placed = bestLayout;
  if (!reduceMotion) {
    for (let t = 0; t < 8; t++) {
      const nudged = bestLayout.map((p) => {
        const a = Math.random() * 2 * Math.PI, d = Math.random() * SUNFLOWER_JITTER;
        return { x: p.x + d * Math.cos(a), y: p.y + d * Math.sin(a) };
      });
      if (valid(nudged, usedGap, usedHint)) { placed = nudged; break; }
    }
  }
  const tucked = cellAnim.every((c) => c.p < 0.05);
  for (let i = 0; i < N; i++) {
    home[i].x = placed[i].x;
    home[i].y = placed[i].y;
    if (tucked) { spot[i].x = placed[i].x; spot[i].y = placed[i].y; }
    flying[i] = false;
    vel[i].x = vel[i].y = 0;
  }
}

// After an orb is dropped, shuffle the HOMES so nobody is left overlapping: the dropped orb stays
// put and the others make way (never inside the main orb, always on screen).
function settleHomes(fixed) {
  const r = orb.getBoundingClientRect();
  const ocx = r.left + r.width / 2;
  const ocy = r.top + r.height / 2;
  for (let pass = 0; pass < 8; pass++) {
    for (let i = 0; i < N; i++) {
      for (let j = i + 1; j < N; j++) {
        const dx = home[j].x - home[i].x;
        const dy = home[j].y - home[i].y;
        const dist = Math.hypot(dx, dy) || 0.01;
        if (dist >= TOUCH_GAP) continue;
        const amt = TOUCH_GAP - dist;
        const wi = i === fixed ? 0 : j === fixed ? 1 : 0.5;
        const wj = j === fixed ? 0 : i === fixed ? 1 : 0.5;
        home[i].x -= (dx / dist) * amt * wi;
        home[i].y -= (dy / dist) * amt * wi;
        home[j].x += (dx / dist) * amt * wj;
        home[j].y += (dy / dist) * amt * wj;
      }
    }
    for (let i = 0; i < N; i++) {
      if (i === fixed) continue;
      const dm = Math.hypot(home[i].x, home[i].y) || 0.01;
      if (dm < MAIN_GAP) { home[i].x *= MAIN_GAP / dm; home[i].y *= MAIN_GAP / dm; }
      home[i].x = Math.min(Math.max(home[i].x, CELL / 2 + 10 - ocx), W - CELL / 2 - 10 - ocx);
      home[i].y = Math.min(Math.max(home[i].y, topClear() + CELL / 2 - ocy), H - bottomClear() - CELL / 2 - ocy);
    }
  }
}

function letGo(e, cancelled) {
  if (!carry || e.pointerId !== carry.id) return;
  const { i, moved } = carry;
  const tv = throwVelocity(carry);
  carry = null;
  wrap.classList.remove("is-carrying");
  if (!cancelled && (!moved || nearDock)) { haptic("dock"); dock(i); } // a tap, or dropped on the orb
  else {
    // dropped elsewhere: it stays right there and goes on floating
    const h = held[i];
    if (moved) {
      home[i].x = spot[i].x = h.x;
      home[i].y = spot[i].y = h.y;
      if (!cancelled && Math.hypot(tv.x, tv.y) > 80) {
        vel[i].x = tv.x; // thrown: it carries on moving
        vel[i].y = tv.y;
        flying[i] = true;
      } else {
        settleHomes(i);
      }
    }
    h.tw = 0;
  }
  nearDock = false;
  syncHint();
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
  if (e.detail !== 0) return;
  const i = [...labels.children].indexOf(a.parentNode);
  if (carOn) goTo(i);
  else dock(i, true);
});

// =====================================================================
// INTRO (landing page, once per visit): an ink drop falls from the top of the
// screen into the middle and becomes the orb, and then the letters of your
// name bleed in.
// =====================================================================
const nameEl = document.querySelector(".landing-name");
const forceIntro = new URLSearchParams(location.search).has("intro");
let seenIntro = false;
try { seenIntro = !!sessionStorage.getItem("introSeen"); } catch (e) {}
const playIntro = inline && here === "index.html" && !reduceMotion && (forceIntro || !seenIntro); // (the home page only)
const intro = { on: false, t0: 0 };

if (nameEl && !nameEl.querySelector(".name-art")) {
  // split the name into letters so each can bleed in on its own
  // (the letters live inside the name link). Your handwritten name writes itself in instead (style.css).
  const nameTarget = nameEl.querySelector(".name-link") || nameEl;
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

// ----- The frame loop -----
let slowFrames = 0;
let frames = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const t = reduceMotion ? 0 : (now / 1000) * INK.speed; // seconds; frozen if motion is reduced

  // a project unfolded on the home page covers the ink (which is hidden): nothing to draw
  if (unf.on) return;

  // When nothing is moving, draw at ~30fps instead of 60 (the drift is slow)
  if (!busy && now - lastDraw < 32) return;
  // time since the ink last moved (not since the last screen refresh: on a calm page we skip
  // refreshes, and stepping by one refresh would play everything in slow motion)
  const dt = Math.min(0.05, Math.max(0, now - lastStep) / 1000);
  lastStep = Math.max(lastStep, now);
  const smooth = (rate) => 1 - Math.exp(-dt * rate); // frame-rate independent easing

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

  // --- the orb: drifts gently, pulses, swells on hover / shrinks when open ---
  const w = (2 * Math.PI) / 9;
  const driftX = 3 * Math.sin(w * t);
  const driftY = -3.5 + 3.5 * Math.sin(w * t + 4);
  // hovering grows it 10% on top of whatever size it has right now (like the project orbs), so it
  // always reads as something you can click: gathered, with the projects out, or holding a project
  const hoverGrow = orbHovered && !carry ? 1.1 : 1;
  // on the reading pages the floating orb tucks itself into a small drop while you scroll, so it
  // doesn't sit on the words you're reading, and swells back a moment after you stop
  const tuck = !inline && !isOpen() && docked < 0 && now - lastScroll < 650 ? 0.4 : 1;
  // on a project's page the panel at the top covers the orb's corner (ink on ink would just look like
  // a bump on the panel): the orb melts away while the panel is there, and comes back once you've
  // scrolled past it
  let covered = false;
  if (pageHero && !dragging) {
    covered = heroCovers(orbRect);
    if (covered !== wrap.classList.contains("is-covered")) {
      wrap.classList.toggle("is-covered", covered);
      if (covered && isOpen()) setOpen(false);
    }
  }
  const target = covered ? 0 : dragging ? 1.2 : nearDock ? 1.3 : (docked >= 0 ? 1.2 : isOpen() ? 0.85 : tuck) * hoverGrow;
  blobScale += (target - blobScale) * smooth(9);
  const pulse = 1 + 0.035 * (1 - Math.cos((2 * Math.PI * t) / 4.5));
  // during the intro the orb is born when the falling drop lands
  const orbIntro = introT < 0.85 ? 0 : easeOutBack(clamp01((introT - 0.85) / 0.55));


  fieldData.fill(0);
  const put = (i, x, y, r, seed) => setShape(fieldData, i, x - W / 2, y - H / 2, r, seed);

  // the panel grows out of the orb: progress eases in and out, and the orb itself
  // is absorbed into it once the rectangle has taken over
  // (while the orbs are still gathering, it waits: see expand)
  // (and on its way to a lead picture, it waits until it knows where that is: see LEADING)
  const opening = ex.on && !ex.gather && !(lead.on && !lead.goal);
  ex.t = clamp01(ex.t + (opening ? 1 : -1) * (reduceMotion ? 1 : dt / (opening ? 0.85 : 0.7)));
  const e = easeInOut(ex.t);
  // --- standby (see STANDBY above) ---
  const nowS = now / 1000;
  const idleSec = (now - lastActivity) / 1000;
  const standby = inline && !reduceMotion && !intro.on && !isOpen() && docked < 0 && !carry && ex.t === 0 &&
    cellAnim.every((c) => c.p < 0.02);
  // dreaming: drift off slowly (heavily damped); wake in under a second, the beads flowing back in
  // (lightly damped, so it overshoots into a little wobble)
  const sleepGoal = standby && idleSec > SLEEP_AFTER ? 1 : 0;
  const [sk, sc] = sleepGoal ? [1.2, 2.2] : [14, 5];
  for (let q = 0, n = Math.max(1, Math.ceil(dt / 0.008)); q < n; q++) {
    sleep.v += (sk * (sleepGoal - sleep.s) - sc * sleep.v) * (dt / n);
    sleep.s += sleep.v * (dt / n);
  }
  if (Math.abs(sleep.s) < 0.0005 && Math.abs(sleep.v) < 0.0005 && !sleepGoal) sleep.s = sleep.v = 0;
  const breath = 1 + 0.05 * Math.max(0, sleep.s) * Math.sin((2 * Math.PI * nowS) / 5.5); // slow sleepy breathing
  const orbR = 28 * ORB_SIZE * blobScale * pulse * orbIntro * (1 + 0.07 * gulp) * breath;
  // a little tall while it wobbles awake (the spring overshoots past 0)
  const squash = Math.max(-0.35, Math.min(0, 0.95 * sleep.s));
  const dream = smoothstep(0, 1, clamp01(sleep.s)); // how far into the dream (0 awake .. 1 asleep)
  field.def[0] = 1;
  field.def[1] = 0;
  field.def[2] = squash;

  const orbCX = ox + driftX;
  const orbCY = oy + driftY + orbR * (1 - 1 / Math.sqrt(1 + squash));
  // the carousel: ease the ring out or in, and turn it
  if (carOn && now >= carUntil) { carOn = false; carUntil = Infinity; } // (let go, and the details have faded)
  const ringGoal = carOn && now >= carAt ? 1 : 0;
  ring += (ringGoal - ring) * smooth(ringGoal ? 5 : 7);
  if (Math.abs(ringGoal - ring) < 0.002) ring = ringGoal;
  let ringMoving = ring !== ringGoal;
  // the side orbs: dividing off, or otherwise easing along with the ring. Dividing off comes in two
  // overlapping parts. First each one grows as a bud on the main orb's edge: it swells to full size
  // while its center only moves out to about that edge, so the main orb seems to bulge out on both
  // sides. Then it lets go and travels out to its place, stretching a strand of ink that snaps (see
  // the cells below), overshooting a touch and settling back.
  if (!carOn) budAt = -1;
  const budQ = budAt >= 0 ? clamp01((now - budAt) / (reduceMotion ? 1 : darting() ? DART.out : BUD.dur)) : 1;
  if (budQ < 1 && darting()) {
    // darting out: pushed out from rest, quick for a moment, then easing into place (pushOut).
    // Its size goes with how far out it is, just as on the way home (below).
    side = pushOut(budQ);
    const g = clamp01(side / 0.14);
    sideR = Math.min(1, 0.35 + 0.65 * side) * g * g * (3 - 2 * g);
    ringMoving = true;
  } else if (budQ < 1) {
    const swell = smoothstep(0, BUD.swell, budQ);                    // 0..1: the bud growing on the edge
    const go = clamp01((budQ - BUD.go) / (1 - BUD.go));              // 0..1: the trip out
    const edge = clamp01((orbR * BUD.edge) / Math.max(1, carGap())); // (where the edge is, as a share of the trip)
    side = edge * swell + (1 - edge) * easeOutBack(go * go * (3 - 2 * go), BUD.bounce);
    sideR = swell;
    ringMoving = true;
  } else {
    if (darting() && ringGoal === 0 && side > 0.002) {
      // darting home: pulled back in, slowly at first and then quicker and quicker (q squared), like a
      // tape measure. (A shorter way back takes less time: half way out, it's back in half the time.)
      if (foldAt < 0) { foldAt = now; foldFrom = side; }
      const q = clamp01((now - foldAt) / (reduceMotion ? 1 : DART.back * Math.min(1, Math.max(0.3, foldFrom))));
      side = q < 1 ? foldFrom * (1 - q * q) : 0;
    } else {
      foldAt = -1;
      side += (ringGoal - side) * smooth(ringGoal ? 5 : 7);
      if (Math.abs(ringGoal - side) < 0.002) side = ringGoal;
    }
    if (side !== ringGoal) ringMoving = true;
    // (coming or going any other way, they keep most of their size while they travel, like the scattered orbs)
    const g = clamp01(side / 0.14);
    sideR = Math.min(1, 0.35 + 0.65 * side) * g * g * (3 - 2 * g);
  }
  if (turn.start >= 0) {
    const q = clamp01((now - turn.start) / (reduceMotion ? 1 : RING_TURN));
    const ez = q < 0.5 ? 4 * q * q * q : 1 - Math.pow(-2 * q + 2, 3) / 2; // ease in and out
    PROJECTS.forEach((_, i) => { ang[i] = turn.from[i] + (turn.to[i] - turn.from[i]) * ez; });
    ringMoving = true;
    // nearly round: bring the new details in
    if (q > 0.85 && !informed && docked >= 0) {
      informed = true;
      if (cardFor !== docked) fillCard(docked);
      wrap.classList.add("is-informed");
    }
    if (q >= 1) {
      turn.start = -1;
      // keep the angles tidy (between -180° and 180°) so they never wind up
      PROJECTS.forEach((_, i) => { ang[i] = turn.to[i] = Math.atan2(Math.sin(ang[i]), Math.cos(ang[i])); });
    }
  }
  // the main orb hands the front over to the docked project's own orb as the ring comes out
  // (it shrinks away as that one grows in its place: see the cells below)
  const orbHand = 1 - ring;
  const orbFullR = orbR * (1 - smoothstep(0.25, 0.7, e)) * (1 - smoothstep(0.1, 0.8, dream)); // dreaming, it shrinks away
  const orbDrawR = orbFullR * orbHand;
  put(I_ORB, orbCX, orbCY, orbDrawR, 1);

  // dreaming: a ring of beads. Each bead's size follows a swell that runs round the ring. Nothing
  // ever splits off or merges: wherever ink pulls apart or joins, the neck between pinches into
  // points for a moment. So the beads grow from nothing while the orb shrinks to nothing, and they
  // are always held DREAM.gap clear of it (pushed out while it's big, settling in as it goes) and
  // of each other. Every outline stays round the whole way, asleep and waking.
  field.ringK = RING_K;
  if (dream > 0.001) {
    const spin = (2 * Math.PI * nowS) / DREAM.spin;
    const wave = (2 * Math.PI * nowS) / DREAM.wave;
    const grow = smoothstep(0.15, 0.9, dream);
    const hold = orbDrawR + orbR * grow * DREAM.big + DREAM.gap; // just clear of the orb
    const rest = orbR * DREAM.ring;
    const ringR = 0.5 * (rest + hold + Math.sqrt((rest - hold) ** 2 + 36)); // the larger of the two, eased
    for (let i = 0; i < DREAM.beads; i++) {
      const a = (i * 2 * Math.PI) / DREAM.beads;
      const swell = Math.pow(0.5 + 0.5 * Math.cos(a - wave), 1.6); // 1 at the crest, 0 opposite it
      const br = orbR * grow * (DREAM.small + (DREAM.big - DREAM.small) * swell);
      put(I_RING + i, orbCX + Math.cos(a + spin) * ringR, orbCY + Math.sin(a + spin) * ringR, br, 30 + i * 1.7);
    }
  }


  if (lead.on) measureLead(); // (where a lead picture is now: the ink follows it there)
  if (ex.t > 0) {
    // where it's going: the panel's rectangle, or a lead picture's place (turned, with its corners)
    let gx, gy, gw, gh, gCorner, gTurn = 0;
    if (lead.on && lead.goal) {
      ({ x: gx, y: gy, hw: gw, hh: gh } = lead.goal);
      gCorner = lead.corner;
      gTurn = lead.turn;
    } else {
      const { pad, top, bottom } = panelGeom;
      gw = (W - 2 * pad) / 2;
      gh = Math.max(0, H - top - bottom) / 2;
      gx = pad + gw;
      gy = top + gh;
      gCorner = 24;
    }
    const start = orbR * 0.6; // begins hidden inside the orb
    const eW = easeInOut(clamp01(e * 1.12)); // the width leads the height a little: more liquid
    const hw = start + (gw - start) * eW;
    const hh = start + (gh - start) * e;
    const bx = ox + (gx - ox) * e;
    const by = oy + (gy - oy) * e;
    const corner = Math.min(Math.min(hw, hh), start + (gCorner - start) * e);
    field.box[0] = bx - W / 2;
    field.box[1] = by - H / 2;
    field.box[2] = hw;
    field.box[3] = hh;
    field.boxP[0] = corner;
    field.boxP[1] = smoothstep(0, 0.2, e);
    field.boxP[2] = gTurn * e; // (it turns as it goes)
  } else {
    field.box[2] = 0; // no panel
  }
  // a lead picture: the ink has reached its place, so the picture develops on it; or the ink has
  // folded all the way back into the orb after leaving it
  if (lead.on && ex.on && ex.t === 1 && !lead.developing && !lead.leaving) developLead();
  if (lead.on && lead.leaving && !ex.on && ex.t === 0) Object.assign(lead, { on: false, leaving: false, el: null, goal: null });

  // --- cells: travel between the orb's center and their spot on the ring.
  //     The shader blends them with the orb, so a neck of ink stretches between
  //     them and pinches off as they leave (and re-joins as they return). ---
  measureApproach(performance.now()); // (how near you are to each orb: see APPROACH)
  // --- floating: drift around home, keep apart, keep on screen ---
  const isHeld = (i) => carry && carry.moved && carry.i === i;
  // where an orb's center may go: on screen, below the header and above the bottom edge
  let loX = CELL / 2 + 10 - ox, hiX = W - CELL / 2 - 10 - ox;
  let loY = topClear() + CELL / 2 - oy, hiY = H - bottomClear() - CELL / 2 - oy;
  if (loX > hiX) loX = hiX = (loX + hiX) / 2;
  if (loY > hiY) loY = hiY = (loY + hiY) / 2;
  const tv = carry && carry.moved ? throwVelocity(carry) : { x: 0, y: 0 };
  let dockNow = -1;
  for (let i = 0; i < N; i++) {
    const s = spot[i];
    if (isHeld(i)) { s.x = held[i].x; s.y = held[i].y; continue; }
    if (flying[i]) {
      // in flight: coast, lose speed to friction, bounce off the edges
      const v = vel[i];
      const decay = Math.exp(-FRICTION * dt);
      v.x *= decay;
      v.y *= decay;
      s.x += v.x * dt;
      s.y += v.y * dt;
      if (s.x < loX) { s.x = loX; v.x = Math.abs(v.x) * BOUNCE_WALL; }
      else if (s.x > hiX) { s.x = hiX; v.x = -Math.abs(v.x) * BOUNCE_WALL; }
      if (s.y < loY) { s.y = loY; v.y = Math.abs(v.y) * BOUNCE_WALL; }
      else if (s.y > hiY) { s.y = hiY; v.y = -Math.abs(v.y) * BOUNCE_WALL; }
      if (Math.hypot(v.x, v.y) < REST_SPEED) {
        // it has come to rest: this is its new home, and it floats gently from here
        flying[i] = false;
        v.x = v.y = 0;
        home[i].x = s.x;
        home[i].y = s.y;
        settleHomes(i);
      }
      continue;
    }
    const d = DRIFT[i];
    const tx = home[i].x + d.ax * Math.sin(t * d.a1 + d.ph) + 4 * Math.sin(t * d.a2 + d.ph * 1.7);
    const ty = home[i].y + d.ay * Math.sin(t * d.b1 + d.ph * 1.3) + 4 * Math.sin(t * d.b2 + d.ph * 0.6);
    s.x += (tx - s.x) * smooth(5);
    s.y += (ty - s.y) * smooth(5);
  }
  // Separation (two passes so three orbs in a huddle all settle): orbs can touch and melt together
  // like ink but not sit on top of each other, and they keep off the main orb.
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < N; i++) {
      for (let j = i + 1; j < N; j++) {
        const dx = spot[j].x - spot[i].x;
        const dy = spot[j].y - spot[i].y;
        const dist = Math.hypot(dx, dy) || 0.01;
        if (dist >= TOUCH_GAP) continue;
        const amt = TOUCH_GAP - dist;
        const wi = isHeld(i) ? 0 : isHeld(j) ? 1 : 0.5; // a carried orb isn't pushed: the others make way
        const wj = isHeld(j) ? 0 : isHeld(i) ? 1 : 0.5;
        if (pass === 0) {
          // a collision: swap momentum along the line between them (a carried orb hits like a heavy one)
          const nx = dx / dist;
          const ny = dy / dist;
          const vi = isHeld(i) ? tv : vel[i];
          const vj = isHeld(j) ? tv : vel[j];
          const approach = (vj.x - vi.x) * nx + (vj.y - vi.y) * ny; // negative = moving toward each other
          if (approach < 0) {
            if (approach < -250) haptic("bump"); // only a real knock, not two orbs settling together
            const J = -(1 + BOUNCE_ORB) * approach;
            if (wi) { vel[i].x -= nx * J * wi; vel[i].y -= ny * J * wi; }
            if (wj) { vel[j].x += nx * J * wj; vel[j].y += ny * J * wj; }
            if (wi && Math.hypot(vel[i].x, vel[i].y) > 25) flying[i] = true;
            if (wj && Math.hypot(vel[j].x, vel[j].y) > 25) flying[j] = true;
          }
        }
        spot[i].x -= (dx / dist) * amt * wi;
        spot[i].y -= (dy / dist) * amt * wi;
        spot[j].x += (dx / dist) * amt * wj;
        spot[j].y += (dy / dist) * amt * wj;
      }
      if (isHeld(i)) continue;
      const dm = Math.hypot(spot[i].x, spot[i].y) || 0.01;
      if (dm < MAIN_GAP) {
        if (pass === 0 && flying[i]) {
          const nx = spot[i].x / dm;
          const ny = spot[i].y / dm;
          const vn = vel[i].x * nx + vel[i].y * ny; // negative = heading for the main orb
          if (vn < 0) {
            if (-vn > DOCK_SPEED && isOpen() && docked < 0 && dockNow < 0) dockNow = i; // thrown at the center: docks
            else { vel[i].x -= (1.6) * vn * nx; vel[i].y -= (1.6) * vn * ny; }           // otherwise it bounces off
          }
        }
        const push = (MAIN_GAP - dm) * (pass ? 1 : smooth(14)); // eased on the first pass so a near-miss doesn't pop
        spot[i].x += (spot[i].x / dm) * push;
        spot[i].y += (spot[i].y / dm) * push;
      }
    }
  }
  for (let i = 0; i < N; i++) {
    if (isHeld(i)) continue;
    spot[i].x = Math.min(Math.max(spot[i].x, loX), hiX);
    spot[i].y = Math.min(Math.max(spot[i].y, loY), hiY);
  }
  if (dockNow >= 0) {
    flying[dockNow] = false;
    vel[dockNow].x = vel[dockNow].y = 0;
    haptic("dock");
    dock(dockNow);
  }

  let cellsMoving = ringMoving || flying.some(Boolean); // coasting orbs need full-rate frames
  cellAnim.forEach((c, i) => {
    let p;
    if (now < c.start) {
      p = c.from;
    } else {
      const q = Math.min(1, (now - c.start) / c.dur);
      p = c.from + (c.to - c.from) * (c.opening ? (darting() ? pushOut(q) : easeOutBack(q * q * (3 - 2 * q))) : easeInCubic(q));
    }
    if (now < c.start + c.dur) cellsMoving = true;
    c.p = p;
    // a finger (or a dock) can hold the cell away from its normal spot
    const h = held[i];
    h.w += (h.tw - h.w) * smooth(22);
    h.dock += (h.tdock - h.dock) * smooth(h.tdock ? 6 * GATHER_SPEED : 6);
    h.x += (h.tx - h.x) * (h.tdock ? smooth(14 * GATHER_SPEED) : 0); // docking pulls it to the orb's center
    h.y += (h.ty - h.y) * (h.tdock ? smooth(14 * GATHER_SPEED) : 0);
    if (h.tw === 0 && h.w < 0.003) h.w = 0;
    if (Math.abs(h.w - h.tw) > 0.004 || Math.abs(h.dock - h.tdock) > 0.004) cellsMoving = true;
    hoverScale[i] += (approachScale(i) - hoverScale[i]) * smooth(14); // swells as you reach for it
    // how far out onto the ring this one is: the front one hands over from the main orb with the ring
    // itself, the others divide off on their own clock (see `side`). The two can differ a little (the
    // side orbs overshoot), so when a turn brings a new one to the front it eases over, rather than jump.
    const kWant = i === ringFront ? ring : side;
    // (but a darting orb, flicked out or pulled home, follows exactly: easing would blunt the flick)
    if (darting() && i !== ringFront && (budQ < 1 || foldAt >= 0)) kOut[i] = kWant;
    else kOut[i] += (kWant - kOut[i]) * smooth(18);
    if (Math.abs(kWant - kOut[i]) < 0.001) kOut[i] = kWant;
    const kRing = kOut[i];
    // on the ring its size comes from how far back it is
    drawnR[i] = (CELL / 2) * (1 + (ringScale(ang[i]) - 1) * Math.min(1, kRing));
    // parked cells (p near 0) shrink to nothing so they don't fatten the orb they hide in
    const grow = clamp01(p / 0.14);
    let radius = (CELL / 2) * (0.35 + 0.65 * p) * hoverScale[i] * grow * grow * (3 - 2 * grow) * (1 - h.dock);
    // close neighbours reach toward each other:
    // the ink bulges across the gap and a neck forms before they even touch
    let nx = 0;
    let ny = 0;
    if (p > 0.9 && !reduceMotion && !(carry && carry.moved && carry.i === i)) {
      for (let k = 0; k < N; k++) {
        if (k === i || cellAnim[k].p < 0.9) continue;
        const ddx = spot[k].x - spot[i].x;
        const ddy = spot[k].y - spot[i].y;
        const dd = Math.hypot(ddx, ddy) || 0.01;
        const w = smoothstep(TOUCH_GAP + NECK_REACH, TOUCH_GAP, dd) * 9;
        nx += (ddx / dd) * w;
        ny += (ddy / dd) * w;
      }
    }
    nlean[i].x += (nx - nlean[i].x) * smooth(10);
    nlean[i].y += (ny - nlean[i].y) * smooth(10);
    if (Math.abs(nx - nlean[i].x) + Math.abs(ny - nlean[i].y) > 0.05) cellsMoving = true;
    let cx = spot[i].x * p * (1 - h.w) + h.x * h.w + nlean[i].x;
    let cy = spot[i].y * p * (1 - h.w) + h.y * h.w + nlean[i].y;
    // the carousel: blend from there to its place on the ring. (The docked one blends in twice as
    // fast while the main orb hands over to it, so the front never dips in size as one replaces the other.)
    if (kRing > 0) {
      const k = kRing;
      const rp = ringPos(ang[i]);
      const back = 1 - (1 + Math.cos(ang[i])) / 2; // (the further back, the more it bobs, like the floating orbs)
      const d = DRIFT[i];
      rp.x += driftX + 0.35 * back * d.ax * Math.sin(t * d.a1 + d.ph);
      rp.y += driftY + 0.35 * back * d.ay * Math.sin(t * d.b1 + d.ph * 1.3);
      cx += (rp.x - cx) * k;
      cy += (rp.y - cy) * k;
      const ringR = (CELL / 2) * ringScale(ang[i]) * hoverScale[i];
      radius += (ringR - radius) * (i === ringFront ? k : sideR); // (the side orbs grow on their own: see `side`)
      if (i === ringFront && orbDrawR > 0.01) {
        // The hand-over at the front: the shader melts overlapping shapes together with a smooth union
        // (it adds up e^(r/k) for every shape, k = INK.k), so two shapes on the same spot come out
        // bigger than either. Size this one so that, together with what's left of the main orb, they
        // make exactly one orb of size R:  e^(a/k) + e^(b/k) = e^(R/k)  =>  b = k ln(e^(R/k) - e^(a/k)).
        // R slides from the main orb's own size (ring 0) to the front orb's (ring 1), so when the ring
        // folds away after letting go, the pair eases down to the main orb's closed size together
        // (aiming at the front size the whole way left it to drop the difference all at once at the end).
        const K = INK.k;
        const R = orbFullR + (ringR - orbFullR) * ring;
        const b = K * Math.log(Math.max(1e-6, Math.exp(R / K) - Math.exp(orbDrawR / K)));
        radius = Math.max(radius, b);
      }
    }
    // darting out of the main orb or being pulled back into it right now (see HOW THE ORBS COME OUT)
    const flick = darting() && (
      (budAt >= 0 && i !== budFront && budQ < 1) ||  // flicked out onto the ring
      (i !== ringFront && foldAt >= 0) ||             // pulled home from the ring
      now < c.start + c.dur);                         // the floating orb's, out or home
    // jelly: how fast is this orb moving on screen? (this covers dragging, flying, drifting and popping out)
    // (a darting orb's speed is read more sharply: it's at its fastest for only a few frames)
    const jl = jelly[i];
    if (jl.ok && dt > 0.001) {
      const ivx = (cx - jl.px) / dt;
      const ivy = (cy - jl.py) / dt;
      jl.sx += (ivx - jl.sx) * smooth(flick ? 60 : 20);
      jl.sy += (ivy - jl.sy) * smooth(flick ? 60 : 20);
    }
    jl.px = cx;
    jl.py = cy;
    jl.ok = true;
    const speedNow = Math.hypot(jl.sx, jl.sy);
    // remember when this orb last moved (more than its gentle drift), so it only drips once it has settled
    if (speedNow > STILL_SPEED || p < 0.98 || h.w > 0.01 || flying[i]) stillSince[i] = now / 1000;
    // cell division: dividing off the main orb, either scattering (c) or onto the ring (side)
    const ringBud = budAt >= 0 && i !== budFront;
    const dividing = ringBud || c.opening;
    const dp = ringBud ? side : p; // how far along its trip out it is
    // (splitting, less of it while dividing off: the gum strand does the stretching then, and the orb
    // stays round. Darting, more of it, out and home: stretching along its path is what makes it a dart.)
    const jellyBy = flick ? DART.stretch : dividing && dp < 0.98 ? 0.35 : 1;
    const pull = reduceMotion ? 0 : ((JELLY_MAX * speedNow) / (speedNow + JELLY_SPEED)) * jellyBy;
    let tx2 = speedNow > 1 ? (jl.sx / speedNow) * pull : 0;
    let ty2 = speedNow > 1 ? (jl.sy / speedNow) * pull : 0;
    // the gum strand back to the main orb (only while dividing off, and not while held)
    const nk = i * 4;
    const snapP = ringBud ? BUD.snap : NECK_SNAP; // (where along the trip the strand snaps)
    if (dividing && dp >= snapP) {
      if (ringBud && !budSnap[i]) budSnap[i] = now;
      else if (!ringBud && !c.snapAt) c.snapAt = now;
    }
    const snapAt = ringBud ? budSnap[i] : c.snapAt;
    const recoil = snapAt ? clamp01((now - snapAt) / NECK_RECOIL) : 0;
    // (a scattered orb loses its strand as soon as a finger takes it or it docks; on the ring, one that's
    // turned to the front finishes sliding its snapped stub home rather than drop it)
    // (splitting only: darting has no strand, as going home has none; the ink just pinches off)
    if (!reduceMotion && !darting() && dividing && dp > 0.02 && recoil < 1 && (ringBud || (h.w < 0.01 && h.dock < 0.01))) {
      const root = NECK_ROOT * Math.min(orbR, radius);
      const u = clamp01((dp - 0.12) / (snapP - 0.12)); // 0..1 on the way to the snap
      // it thins quickly at first, then hangs on as a thread until it gives way; once snapped, each
      // loose end balls up (like snapped gum) as it slides home, so it never trails off into a point
      field.neck[nk] = (root * 0.85 - THREAD) * Math.pow(1 - u, 2.2) + THREAD +
        (root * 0.8 - THREAD) * smoothstep(0, 0.55, recoil);
      field.neck[nk + 1] = root;
      // after the snap the two halves slide apart and back into their orbs, easing in and out (no jolt)
      const back = recoil * recoil * (3 - 2 * recoil);
      field.neck[nk + 3] = back;
      field.neck[nk + 2] = smoothstep(0.02, 0.12, dp) * (1 - smoothstep(0.75, 1, recoil));
      cellsMoving = true;
    } else {
      field.neck[nk + 2] = 0;
    }
    // a damped spring toward that stretch (a few small steps keep it stable on a slow frame)
    // (darting, a much stiffer spring: the usual one takes ~150ms to stretch, by when a darting orb has
    // all but stopped, so it would only stretch once it landed. Stiff, it's longest while it's fastest,
    // and then the usual spring takes over again and lets it wobble round as it settles.)
    const sub = Math.max(1, Math.ceil(dt / 0.008));
    const h2 = dt / sub;
    const springK = flick ? 600 : JELLY_K;
    const springC = flick ? 30 : JELLY_C;
    for (let q = 0; q < sub; q++) {
      jl.vx += (springK * (tx2 - jl.x) - springC * jl.vx) * h2;
      jl.vy += (springK * (ty2 - jl.y) - springC * jl.vy) * h2;
      jl.x += jl.vx * h2;
      jl.y += jl.vy * h2;
    }
    const mag = Math.hypot(jl.x, jl.y);
    const amount = Math.min(1, mag);
    const dslot = (1 + i) * 4;
    if (amount > 0.003) {
      field.def[dslot] = jl.x / mag; // (the shader wants a direction of length 1)
      field.def[dslot + 1] = jl.y / mag;
      field.def[dslot + 2] = amount;
      if (amount > 0.01 || Math.hypot(jl.vx, jl.vy) > 0.05) cellsMoving = true; // keep drawing while it wobbles
    } else {
      field.def[dslot + 2] = 0;
    }
    cur[i].x = cx;
    cur[i].y = cy;
    // the clickable label follows its orb
    const lp = liPos[i];
    if (Math.abs(cx - lp.x) > 0.25 || Math.abs(cy - lp.y) > 0.25) {
      lp.x = cx;
      lp.y = cy;
      labelItems[i].style.setProperty("--x", cx.toFixed(1) + "px");
      labelItems[i].style.setProperty("--y", cy.toFixed(1) + "px");
    }
    put(I_CELL + i, ox + cx, oy + cy, Math.max(0, radius) * orbIntro, 2 + i * 3.1);
  });
  if (reached >= 0 || performance.now() < capUntil) placeCaptions(); // (the names follow their orbs)
  // gather, then inform: the picked project's details show only once every orb is back inside the
  // main one (the others folded home, the picked one melted in). is-informed lets the card in.
  // (once the carousel is out, turning it brings the details back instead: see the turn above)
  if (docked >= 0 && !informed && !carOn && held[docked].dock > 0.95 && cellAnim.every((c) => c.p < 0.02)) {
    informed = true;
    if (cardFor !== docked) fillCard(docked); // (turning the carousel swaps the details while they're hidden)
    wrap.classList.add("is-informed");
    if (!ex.on) carouselOut(60); // ...and then the neighbours come out to either side
  }
  // opening: once the orbs are all back inside the main orb, the panel swells out of it (see expand)
  if (ex.gather && ex.on && gathered()) openPanel();
  // closing: once the panel has folded all the way back into the orb, the ring comes out (see collapse)
  if (ex.ringBack && !ex.on && ex.t === 0) {
    ex.ringBack = false;
    carouselOut(0);
  }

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

  // --- drips: now and then, at random, a small bead of ink buds off a project orb on the side
  //     facing the main orb, rolls across, and is swallowed by it (the main orb swells a touch).
  //     It quietly shows which way things go: into the middle.
  //     It stops once a project has been docked this visit: by then they know. ---
  if (!reduceMotion) {
    const dripOn = isOpen() && docked < 0 && ex.t < 0.001 && !carry && !dockedThisVisit;
    dripVis += ((dripOn ? 1 : 0) - dripVis) * smooth(dripOn ? 1.5 : 6);
    const sec = now / 1000; // real seconds (not slowed like t)
    const ready = (k) => cellAnim[k].p > 0.98 && held[k].w < 0.01 && !flying[k];
    const settled = (k) => ready(k) && sec - stillSince[k] >= DRIP_STILL;
    const endDrip = () => {
      drip.lastK = drip.k;
      drip.k = -1;
      drip.lastEnd = sec;
      drip.next = sec + DRIP_GAP_MIN + Math.random() * (DRIP_GAP_MAX - DRIP_GAP_MIN);
    };
    if (!dripOn) {
      if (drip.k >= 0 && dripVis < 0.01) endDrip(); // put away mid-drip: it counts as the last one
      drip.next = -1;                               // reschedule when the orbs are out again
    } else {
      if (drip.next < 0) drip.next = Math.max(sec + DRIP_FIRST, drip.lastEnd + DRIP_GAP_MIN);
      if (drip.k < 0 && sec >= drip.next) {
        // pick a random orb that has sat still for DRIP_STILL seconds, not the same one as last time if
        // there's a choice (if none has, wait: the drip comes as soon as one has settled)
        let pool = [];
        for (let k = 0; k < N; k++) if (settled(k)) pool.push(k);
        if (pool.length > 1) pool = pool.filter((k) => k !== drip.lastK);
        if (pool.length) {
          drip.k = pool[Math.floor(Math.random() * pool.length)];
          drip.start = sec;
        }
      }
      if (drip.k >= 0 && (!ready(drip.k) || sec - stillSince[drip.k] < 0.001 || sec - drip.start >= DRIP_DUR)) endDrip(); // done, or its orb got moved
    }
    let g = 0;
    for (let k = 0; k < N; k++) {
      let x = 0, y = 0, r = 0;
      if (k === drip.k && dripVis > 0.01) {
        const u = Math.min(1, (sec - drip.start) / DRIP_DUR);
        const cx0 = ox + cur[k].x, cy0 = oy + cur[k].y;
        const dx = orbCX - cx0, dy = orbCY - cy0;
        const L = Math.hypot(dx, dy) || 1;
        const ux = dx / L, uy = dy / L;
        const cr = (CELL / 2) * hoverScale[k];
        const DR = 6.5; // drip radius
        // four waypoints along the line between the two orbs
        const sIn = cr * 0.5, sOut = cr + DR + 3, eIn = L - orbDrawR - DR - 3, eEnd = L;
        let s;
        if (u < 0.32) {                   // budding: swells out of the project orb, still joined by a neck
          const q = smoothstep(0, 1, u / 0.32);
          s = sIn + (sOut - sIn) * q;
          r = DR * q; // from nothing, so the orb's outline doesn't jump when it starts
        } else if (u < 0.8) {             // rolling across
          const q = easeInOut((u - 0.32) / 0.48);
          s = sOut + (eIn - sOut) * q;
          r = DR * (1 - 0.15 * Math.sin(Math.PI * q));
        } else {                          // swallowed: a neck forms, then it melts in
          const q = (u - 0.8) / 0.2;
          s = eIn + (eEnd - eIn) * q * q;
          r = DR * (1 - q);
          g = Math.max(g, Math.sin(Math.PI * q));
        }
        if (eIn > sOut) { // only when the orbs are far enough apart for a drip to make sense
          x = cx0 + ux * s;
          y = cy0 + uy * s;
          r *= dripVis;
        } else r = 0;
      }
      put(I_DRIP + k, x, y, r, 90 + k * 1.3);
    }
    gulp += (g * dripVis - gulp) * smooth(10);
  }

  field.draw(fieldData, t);

  // Are we at rest? If so the loop drops to ~30fps until something wakes it.
  busy =
    dragging ||
    carry ||
    ex.t !== (ex.on ? 1 : 0) ||
    cellsMoving ||
    drip.k >= 0 ||
    Math.abs(dripVis - (isOpen() && docked < 0 && !dockedThisVisit ? 1 : 0)) > 0.01 ||
    introT < 99 ||
    Math.abs(sleep.v) > 0.05 || // waking up (or dozing off quickly): full frame rate
    Math.abs(blobScale - target) > 0.004 ||
    hoverScale.some((h, i) => Math.abs(h - approachScale(i)) > 0.004);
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
// tabbing to an orb with the keyboard reaches for it too (but not the focus a click leaves behind)
labels.addEventListener("focusin", (e) => {
  const li = e.target.closest("li");
  focusCell = li && e.target.matches(":focus-visible") ? [...labels.children].indexOf(li) : -1;
  wake();
});
labels.addEventListener("focusout", () => { focusCell = -1; wake(); });

addEventListener("resize", () => {
  sizeField();
  wake();
});

// ----- Snap to an anchor with a smooth slide (FLIP) -----
// FLIP = First, Last, Invert, Play: measure the old spot, jump to the new
// spot, then animate from the old spot back to "no offset".
// The footer moves with the blob: it shares the blob's row at the foot of the page, or stacks above
// it in the bottom-right corner (see the Footer in style.css). .orb-moving lets it glide there, for
// as long as the blob's own slide. It goes on before anything is measured below: measuring makes the
// browser apply the styles so far, and the glide has to be in place before the footer's room changes.
let orbMovingTimer = 0;
function snapTo(newPos) {
  root.classList.add("orb-moving");
  clearTimeout(orbMovingTimer);
  orbMovingTimer = setTimeout(() => root.classList.remove("orb-moving"), 600);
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

// ----- Pointer: tap = toggle menu (on the home page) or go to the next step (anywhere else), drag = move -----
// (a tap on the corner orb: see THE CORNER ORB'S ONE JOB. With Cmd or Ctrl held it opens the page in a
// new tab, the way a link would.)
function goNext(e) {
  if (e && (e.metaKey || e.ctrlKey)) window.open(NEXT_STEP.href, "_blank");
  else location.href = NEXT_STEP.href;
}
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

function endPress(e) {
  if (!press) return;
  const wasDrag = press.dragging;
  press = null;

  haptic("tap");
  if (wasDrag) {
    const r = wrap.getBoundingClientRect();
    wrap.classList.remove("is-dragging");
    snapTo(nearestAnchor(r.left + r.width / 2, r.top + r.height / 2));
  } else if (!inline) {
    goNext(e); // (the corner orb: off to the next step)
  } else if (docked >= 0) {
    toggleDocked(); // swell the project open (or fold it back)
  } else if (carousel && !isOpen()) {
    openRing(); // (home page)
  } else {
    setOpen(!isOpen());
  }
}
orb.addEventListener("pointerup", endPress);
orb.addEventListener("pointercancel", () => {
  if (!inline) {
    // (the corner orb: a cancelled press goes nowhere, but a drag still settles at the nearest anchor)
    if (press && !press.dragging) press = null;
    endPress();
    return;
  }
  if (press) press.dragging = false;
  endPress();
});

// ----- Keyboard -----
// Enter/Space toggle, arrows hop between anchors, Escape closes.
orb.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    if (!inline) goNext(e);
    else if (docked >= 0) toggleDocked();
    else if (carousel && !isOpen()) openRing();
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
  if (e.key !== "Escape" || lbox) return; // (a post or photo is open: Escape closes just that)
  if (ex.on) {
    // down in a project's details: back up to its panel first (a lead page has no panel: it goes)
    if (!lead.on && unf.on && scrollY > 1 && !unf.folding) toPreview();
    else collapse();
    return;
  }
  if (isOpen() || docked >= 0) {
    undock(false);
    setOpen(false);
  }
});

// Click anywhere else closes the menu
document.addEventListener("pointerdown", (e) => {
  if (wrap.contains(e.target)) return;
  // (an unfolded project has its own, just below; and not while looking at one of its photos)
  if (unf.on || (e.target instanceof Element && e.target.closest(".lightbox"))) return;
  if (isOpen()) setOpen(false);
  if (docked >= 0 && !carOn) undock(false); // clicking away lets a docked project go (and folds its panel)
});
// ...and while a project is unfolded: a click beside the panel, or on your name, lets it go too. The
// page scrolls then, so this waits for a whole click rather than the press: a finger that lands in the
// margin to scroll the page never makes a click, so it doesn't close anything. Clicks on the panel and
// the details are theirs (a tap on the panel folds it back), and links just go where they go.
document.addEventListener("click", (e) => {
  if (!unf.on || !(e.target instanceof Element)) return;
  if (wrap.contains(e.target) || e.target.closest(".case-hero, .case-rest, .lightbox, a, button")) return;
  if (unf.folding) unf.release = true;   // (already on the way up: let it go when it gets there)
  else if (scrollY > 1) foldCase(true);  // further down the page: back up to the top first
  else { setOpen(false); undock(false); }
});

// ----- SWIPES (the carousel) -----
// While the side orbs are out: swipe left or right anywhere to turn the row, tap a side orb to
// bring it in, and tap away from the orb and its card to let the project go. These listen in the
// "capture" phase, so they hear about the press before the orb itself does, and can stop a swipe
// that ends on the orb from also counting as a tap on it.
let swipe = null;
let swipedAt = -1e9;
document.addEventListener("pointerdown", (e) => {
  swipe = null;
  if (!carOn || ex.on || (e.pointerType === "mouse" && e.button !== 0)) return;
  const li = e.target instanceof Element && e.target.closest(".labels li.is-side");
  swipe = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY,
            side: li ? labelItems.indexOf(li) : -1, inside: wrap.contains(e.target) };
}, true);
document.addEventListener("pointermove", (e) => {
  if (swipe && e.pointerId === swipe.id) { swipe.lx = e.clientX; swipe.ly = e.clientY; }
}, true);
function endSwipe(e, cancelled) {
  if (!swipe || e.pointerId !== swipe.id) return;
  const s = swipe;
  swipe = null;
  const dx = (cancelled ? s.lx : e.clientX) - s.x;
  const dy = (cancelled ? s.ly : e.clientY) - s.y;
  if (Math.abs(dx) > 40 && Math.abs(dx) > 1.4 * Math.abs(dy)) {
    swipedAt = performance.now();
    press = null;             // (so the orb doesn't take it for a tap)
    getSelection().removeAllRanges(); // (a mouse swipe across the card would leave its words selected)
    rotate(dx < 0 ? 1 : -1);  // swipe left: the one on the right comes in, like turning a page
    return;
  }
  if (cancelled || Math.hypot(dx, dy) > 12) return;
  if (s.side >= 0) goTo(s.side);
  else if (!s.inside) undock(false);
}
document.addEventListener("pointerup", (e) => endSwipe(e, false), true);
document.addEventListener("pointercancel", (e) => endSwipe(e, true), true);
// a swipe that ends on a link (the card's) mustn't also follow it
document.addEventListener("click", (e) => {
  if (performance.now() - swipedAt < 400) { e.preventDefault(); e.stopPropagation(); }
}, true);
// the arrow keys turn it too
document.addEventListener("keydown", (e) => {
  if (!carOn || ex.on || e.altKey || e.metaKey || e.ctrlKey) return;
  if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
  e.preventDefault();
  rotate(e.key === "ArrowRight" ? 1 : -1);
});

// Set the starting theme (reads the ink color from the CSS, so this goes last)
applyTheme(theme);

// =====================================================================
// PROJECT PREVIEW (the projects page). With a mouse on a wider screen, the list shows just the
// names, and a preview beside it shows the rest of whichever project you point at or tab to: its
// picture, its line, its facts, and a way in. A little drop of ink glides to that project in the
// list, taking the place of its number. (On a phone or a touch screen none of this shows: style.css
// lays each project out as a card instead.)
// The preview is built here from the list itself, a copy of each project's picture, line and facts,
// so a project only ever has to be written once, in the list.
// The list scrolls inside a box as tall as the preview (see style.css): here we also watch where
// it's scrolled to, so it fades out only at an edge with more to come.
// =====================================================================
const indexList = document.querySelector(".index-list");
if (indexList) {
  // (">" : only the projects, not the little lists of tools inside them)
  const rows = [...indexList.querySelectorAll(".project-index > li")];

  // The preview: one link (only a shortcut for the pointer, so screen readers and the Tab key skip
  // it: they have the list), holding one view per project, stacked in the same spot.
  const preview = document.createElement("a");
  preview.className = "index-preview";
  preview.setAttribute("aria-hidden", "true");
  preview.tabIndex = -1;
  rows.forEach((li) => {
    const view = document.createElement("div");
    view.className = "pv";
    view.dataset.for = li.id;
    li.querySelectorAll(".pi-visual, .pi-sum, .pi-facts").forEach((part) => view.append(part.cloneNode(true)));
    const go = document.createElement("span");
    go.className = "pv-go";
    go.textContent = "view project";
    view.append(go);
    preview.append(view);
  });
  indexList.after(preview);
  indexList.closest(".index-split").classList.add("has-preview");

  const mark = document.createElement("i");
  mark.className = "index-mark";
  mark.setAttribute("aria-hidden", "true");
  indexList.append(mark);

  let shown = rows[0];
  const show = (li, glide) => {
    shown = li;
    rows.forEach((r) => r.classList.toggle("is-shown", r === li));
    preview.querySelectorAll(".pv").forEach((v) => v.classList.toggle("is-on", v.dataset.for === li.id));
    preview.href = li.querySelector(".pi-link").getAttribute("href");
    // The drop goes beside the name, its middle on the name's line. Measured on screen, then turned
    // into "how far down the list" by adding how far the list is scrolled: the drop lives inside the
    // list, so from then on it scrolls with it.
    const name = li.querySelector(".pi-name").getBoundingClientRect();
    const y = name.top + name.height / 2 - indexList.getBoundingClientRect().top + indexList.scrollTop;
    mark.style.transition = glide ? "" : "none"; // (no glide when it's first put in place)
    mark.style.translate = `0 ${y - mark.offsetHeight / 2}px`;
  };
  rows.forEach((li) => {
    const a = li.querySelector(".pi-link");
    a.addEventListener("pointerenter", () => show(li, true));
    a.addEventListener("focus", () => show(li, true));
  });

  const edges = () => {
    const { scrollTop, scrollHeight, clientHeight } = indexList;
    indexList.classList.toggle("more-above", scrollTop > 1);
    indexList.classList.toggle("more-below", scrollTop + clientHeight < scrollHeight - 1);
  };
  indexList.addEventListener("scroll", edges, { passive: true });
  addEventListener("resize", () => { show(shown, false); edges(); });

  // Start on the first project, or on the one a link pointed to (projects.html#orangeball)
  show(rows.find((r) => "#" + r.id === location.hash) || rows[0], false);
  edges();
}

// =====================================================================
// PHOTOS: each project screenshot spreads in like a drop of ink as it scrolls into view: a small
// round drop that opens out into its rounded rectangle. On a project's page a tap opens a
// screenshot large: it grows out of its spot on the page, its corners settling as it goes, and
// shrinks back into it when you close it. Arrow keys or a swipe step through the screenshots.
// =====================================================================
// (wirePhotos() sets up the photos in part of the page: the whole page when it loads, and a project's
// details when they're loaded in under its panel on the home page. One lightbox serves them all.)
// A post (see "The panel's display" in style.css) opens in the same lightbox, as a reader: its cover
// grows out of its thumbnail, and its slides sit in a strip behind it to drag, swipe or tap through.
let lbox = null; // the open lightbox: { box, ph, cap, back, ui, shots, i, post }
                 // (post, for a post: { track, k: the slide you're on, n: how many, title })
const LB_EASE = "cubic-bezier(0.2, 0.9, 0.3, 1)";

// the biggest box with the photo's shape that fits on screen (leaving room for the caption)
function lbFit(ratio) {
  const pad = Math.min(48, innerWidth * 0.06);
  const maxW = innerWidth - 2 * pad, maxH = innerHeight - 2 * pad - 48;
  const w = Math.min(maxW, maxH * ratio), h = w / ratio;
  return { left: (innerWidth - w) / 2, top: (innerHeight - 48 - h) / 2 + 8, width: w, height: h };
}
const lbPx = (r) => ({ left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px" });
const lbSrc = (i) => lbox.shots[i].querySelector(".photo");
// Where a photo sits on screen, as an upright box, and how far it's turned. (A scattered print is
// tilted: its on-screen box is then bigger than it is, so this works the upright box out from its
// middle and its own size, and the reader turns it upright as it grows, and back as it shrinks home.)
function lbRect(el) {
  const b = el.getBoundingClientRect();
  const holder = el.closest("[data-tilt]");
  const tilt = holder ? parseFloat(holder.dataset.tilt) || 0 : 0;
  if (!tilt) return { left: b.left, top: b.top, width: b.width, height: b.height, rotate: "0deg" };
  const w = el.offsetWidth, h = el.offsetHeight;
  return { left: b.left + (b.width - w) / 2, top: b.top + (b.height - h) / 2, width: w, height: h, rotate: tilt + "deg" };
}

function lbFill(i) {
  const shots = lbox.shots;
  lbox.i = i;
  if (shots[i].classList.contains("issue")) {
    // a post: all its slides side by side in a strip, the cover first
    const track = document.createElement("div");
    track.className = "lb-track";
    track.append(...postSlides(shots[i]));
    lbox.ph.replaceChildren(track);
    lbox.post = { track, k: 0, n: track.children.length, title: postTitle(shots[i]) };
    lbPostCap();
    return;
  }
  lbox.ph.replaceChildren(lbSrc(i).cloneNode(true));
  const cap = shots[i].querySelector("figcaption");
  // the caption, and where you are in the set ("3 / 8")
  const where = shots.length > 1 ? i + 1 + " / " + shots.length : "";
  lbox.cap.textContent = [cap ? cap.textContent : "", where].filter(Boolean).join("  ·  ");
}

function lbOpen(shots, i) {
  if (lbox) return;
  const src = lbRect(shots[i].querySelector(".photo"));
  const post = shots[i].classList.contains("issue");
  const what = post ? "slide" : "photo";
  const box = document.createElement("div");
  box.className = post ? "lightbox is-post" : "lightbox";
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-modal", "true");
  box.setAttribute("aria-label", post ? postTitle(shots[i]) || "Post" : "Photo");
  box.tabIndex = -1;
  box.innerHTML =
    '<div class="lb-back"></div><div class="lb-photo"></div>' +
    '<button class="lb-close lb-ctl" type="button">close</button>' +
    '<div class="lb-bar">' +
    `<button class="lb-prev lb-ctl" type="button" aria-label="Previous ${what}">&larr;</button>` +
    '<p class="lb-cap" aria-live="polite"></p>' +
    `<button class="lb-next lb-ctl" type="button" aria-label="Next ${what}">&rarr;</button>` +
    "</div>";
  lbox = { box, ph: box.querySelector(".lb-photo"), cap: box.querySelector(".lb-cap"), back: box.querySelector(".lb-back"),
    ui: [box.querySelector(".lb-bar"), box.querySelector(".lb-close")], shots, i, post: null };
  box.querySelector(".lb-close").addEventListener("click", lbClose);
  box.querySelector(".lb-prev").addEventListener("click", () => lbStep(-1));
  box.querySelector(".lb-next").addEventListener("click", () => lbStep(1));
  lbFill(i);
  // (a lone photo, or a post with only a cover, has nowhere to step to)
  if (post ? lbox.post.n < 2 : shots.length < 2) box.querySelectorAll(".lb-prev, .lb-next").forEach((b) => (b.hidden = true));
  document.body.appendChild(box);
  const to = lbFit(src.width / src.height);
  Object.assign(lbox.ph.style, lbPx(to));
  const from = getComputedStyle(lbSrc(i)).borderRadius;
  lbox.ph.animate([{ ...lbPx(src), borderRadius: from, rotate: src.rotate }, { ...lbPx(to), borderRadius: "18px", rotate: "0deg" }],
    { duration: 700, easing: LB_EASE });
  lbox.back.animate([{ opacity: 0 }, { opacity: 0.96 }], { duration: 420, easing: "ease-out" });
  lbox.ui.forEach((el) => el.animate([{ opacity: 0 }, { opacity: 0 }, { opacity: 1 }], { duration: 700 }));
  lbSrc(i).style.visibility = "hidden"; // it has lifted out of the grid
  box.focus({ preventScroll: true });
}

function lbClose() {
  if (!lbox || lbox.closing) return;
  lbox.closing = true;
  const { box, ph, back, ui, shots, i } = lbox;
  const src = lbSrc(i);
  const to = lbRect(src);
  const now = ph.getBoundingClientRect();
  const radius = getComputedStyle(src).borderRadius;
  // (a post closed partway through: its cover fades back in over the slide on the way home, so it
  // lands as the cover it left from)
  if (lbox.post && lbox.post.k > 0) {
    const cover = src.cloneNode(true);
    cover.style.visibility = "";
    cover.classList.add("lb-cover");
    ph.appendChild(cover);
    cover.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 380, easing: "ease-out", fill: "forwards" });
  }
  const a = ph.animate([{ ...lbPx(now), borderRadius: "18px", rotate: "0deg" }, { ...lbPx(to), borderRadius: radius, rotate: to.rotate }],
    { duration: 560, easing: LB_EASE, fill: "forwards" });
  back.animate([{ opacity: 0.96 }, { opacity: 0 }], { duration: 380, easing: "ease-in", fill: "forwards" });
  ui.forEach((el) => el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: "forwards" }));
  a.onfinish = () => {
    src.style.visibility = "";
    box.remove();
    shots[i].focus({ preventScroll: true });
    lbox = null;
  };
}

// next / previous: the photo melts into the next one's shape while it fades through
function lbStep(d) {
  if (!lbox || lbox.closing) return;
  if (lbox.post) { lbTurn(lbox.post.k + d); return; } // (a post turns its own slides instead)
  const shots = lbox.shots;
  const n = (lbox.i + d + shots.length) % shots.length;
  const r = shots[n].querySelector(".photo").getBoundingClientRect();
  const now = lbox.ph.getBoundingClientRect();
  const to = lbFit(r.width / r.height);
  lbSrc(lbox.i).style.visibility = "";
  shots[n].querySelector(".photo").style.visibility = "hidden";
  lbFill(n);
  Object.assign(lbox.ph.style, lbPx(to));
  lbox.ph.animate([{ ...lbPx(now), opacity: 0.2 }, { ...lbPx(to), opacity: 1 }], { duration: 520, easing: LB_EASE });
}

// ----- posts -----
// A post's slides: its cover, then the pictures in its <template> (a template's insides aren't part
// of the page, so the browser doesn't load them until they're copied out here). Until the pictures
// are in, data-slides="8" fakes that many, alternating in shade so you can see them go by.
const postTitle = (issue) => (issue.querySelector(".issue-title") || issue.querySelector("figcaption") || {}).textContent || "";
function postCount(issue) {
  const tpl = issue.querySelector("template");
  return tpl ? tpl.content.children.length + 1 : Math.max(1, parseInt(issue.dataset.slides, 10) || 1);
}
function postSlides(issue) {
  const cover = issue.querySelector(".photo").cloneNode(true);
  cover.style.visibility = "";
  // The cover on the pile is a small picture (data-full names the full-size one). The reader opens with
  // that, since it's already loaded, and swaps in the full-size one once it has loaded and is ready to
  // draw (decode), so it sharpens in place rather than going blank while it loads.
  cover.querySelectorAll("img[data-full]").forEach((img) => {
    const full = new Image();
    full.src = img.dataset.full;
    full.decode().then(() => { img.src = full.src; }, () => {});
  });
  const tpl = issue.querySelector("template");
  const rest = tpl
    ? [...document.importNode(tpl.content, true).children].map((el) => {
        if (el.classList.contains("photo")) return el;
        const p = document.createElement("div"); // (a bare <img>: framed like the cover)
        p.className = "photo";
        p.appendChild(el);
        return p;
      })
    : Array.from({ length: postCount(issue) - 1 }, (_, k) => {
        const p = document.createElement("div");
        p.className = "photo";
        p.textContent = "Slide " + (k + 2);
        if (k % 2 === 0) p.style.background = "color-mix(in srgb, var(--photo-fg) 22%, var(--photo-bg))";
        return p;
      });
  const slides = [cover, ...rest];
  slides.forEach((s) => s.querySelectorAll("img").forEach((img) => (img.draggable = false)));
  return slides;
}
// the caption: the post's name and where you are in it ("3 / 8"); the arrows dim at the ends
function lbPostCap() {
  const { k, n, title } = lbox.post;
  lbox.cap.textContent = [title, k + 1 + " / " + n].filter(Boolean).join("  ·  ");
  lbox.box.querySelector(".lb-prev").setAttribute("aria-disabled", k === 0);
  lbox.box.querySelector(".lb-next").setAttribute("aria-disabled", k === n - 1);
}
// turn to slide k (the strip slides along: see .lb-track). Asked to go past either end, it gives a
// little nudge that way instead, so you can tell you're at the end and that it heard you.
function lbTurn(k, dragged) {
  const p = lbox.post;
  const to = Math.max(0, Math.min(p.n - 1, k));
  if (to === p.k && k !== p.k && !dragged && !reduceMotion) {
    const at = -p.k * 100, d = k > p.k ? -1 : 1;
    p.track.animate([{ transform: `translateX(${at}%)` }, { transform: `translateX(calc(${at}% + ${d * 22}px))` },
      { transform: `translateX(${at}%)` }], { duration: 420, easing: "cubic-bezier(0.3, 0.7, 0.4, 1)" });
  }
  p.k = to;
  p.track.style.transform = `translateX(${-to * 100}%)`;
  lbPostCap();
}
// while a finger (or the mouse) drags it: the strip follows, a third as far past either end
function lbDrag(dx) {
  const p = lbox.post;
  const past = (p.k === 0 && dx > 0) || (p.k === p.n - 1 && dx < 0);
  p.track.style.transform = `translateX(calc(${-p.k * 100}% + ${past ? dx / 3 : dx}px))`;
}

function wirePhotos(scope) {
  // (the posts in a panel come with the panel, so they don't ink in on their own)
  const items = [...scope.querySelectorAll(".shot, .issue")].filter((el) => !el.closest(".scatter"));
  if (items.length && !reduceMotion && "IntersectionObserver" in window) {
    root.classList.add("ink-reveal");
    const io = new IntersectionObserver((entries) => {
      let k = 0;
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        const ph = en.target.querySelector(".photo");
        if (ph) ph.style.animationDelay = k++ * 90 + "ms"; // the ones that arrive together spread in one after another
        en.target.classList.add("in");
        io.unobserve(en.target);
      });
    }, { rootMargin: "0px 0px -8% 0px" });
    items.forEach((el) => io.observe(el));
  }

  const shots = [...scope.querySelectorAll(".shot")];
  shots.forEach((shot, i) => {
    shot.tabIndex = 0;
    shot.setAttribute("role", "button");
    shot.setAttribute("aria-label", "Open photo" + (shot.querySelector("figcaption") ? ": " + shot.querySelector("figcaption").textContent : ""));
    shot.addEventListener("click", () => lbOpen(shots, i));
    shot.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); lbOpen(shots, i); }
    });
  });

  // the posts: each caption gets its slide count, and a tap opens the post to read
  const issues = [...scope.querySelectorAll(".issue")];
  issues.forEach((issue, i) => {
    const n = postCount(issue);
    const cap = issue.querySelector("figcaption");
    if (cap && !cap.querySelector(".issue-count")) {
      const title = document.createElement("span");
      title.className = "issue-title";
      title.append(...cap.childNodes);
      const count = document.createElement("span");
      count.className = "issue-count";
      count.textContent = n + (n === 1 ? " slide" : " slides");
      cap.append(title, count);
    }
    issue.tabIndex = 0;
    issue.setAttribute("role", "button");
    issue.setAttribute("aria-label", "Read " + (postTitle(issue) || "post") + ", " + n + (n === 1 ? " slide" : " slides"));
    issue.addEventListener("click", () => lbOpen(issues, i));
    issue.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); lbOpen(issues, i); }
    });
  });
}
wirePhotos(document);

// a tap closes it, a sideways swipe steps through. A post is read more like a book: its slides
// follow your finger as you drag, and a tap on the slide turns the page (the left third goes back,
// the rest goes on), so only a tap beside it closes it.
{
  let down = null;
  addEventListener("pointerdown", (e) => {
    // (the buttons handle their own clicks)
    if (lbox && lbox.box.contains(e.target) && !e.target.closest(".lb-ctl"))
      down = { id: e.pointerId, x: e.clientX, y: e.clientY, drag: false, onSlide: !!e.target.closest(".lb-photo"),
               trail: [{ x: e.clientX, t: performance.now() }] };
  });
  addEventListener("pointermove", (e) => {
    if (!lbox || !lbox.post || lbox.closing || !down || e.pointerId !== down.id) return;
    const dx = e.clientX - down.x, dy = e.clientY - down.y;
    // (where it's been over the last tenth of a second, to tell how fast it's going when it's let go)
    const now = performance.now();
    down.trail.push({ x: e.clientX, t: now });
    while (down.trail.length > 2 && now - down.trail[0].t > 100) down.trail.shift();
    // (it only counts as a drag once it's clearly sideways, so a wobbly tap still turns the page)
    if (!down.drag && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) {
      down.drag = true;
      lbox.box.classList.add("is-dragging");
    }
    if (down.drag) lbDrag(dx);
  });
  addEventListener("pointercancel", () => {
    if (lbox && lbox.post && down && down.drag) { lbox.box.classList.remove("is-dragging"); lbTurn(lbox.post.k, true); }
    down = null;
  });
  addEventListener("pointerup", (e) => {
    if (!lbox || !down || e.pointerId !== down.id) return;
    const dx = e.clientX - down.x, dy = e.clientY - down.y;
    const d = down;
    down = null;
    if (lbox.post) {
      if (lbox.closing) return;
      if (d.drag) {
        // let go: on to the next slide if it was dragged far enough (a fifth of the way, or 60px),
        // or flicked (still moving faster than 0.4px a millisecond, the way it was dragged);
        // otherwise it springs back
        lbox.box.classList.remove("is-dragging");
        const far = Math.min(60, lbox.ph.clientWidth / 5);
        const a = d.trail[0], v = (e.clientX - a.x) / Math.max(1, performance.now() - a.t);
        const flick = Math.abs(dx) > 20 && Math.abs(v) > 0.4 && Math.sign(v) === Math.sign(dx);
        lbTurn(lbox.post.k + (dx < -far || (flick && dx < 0) ? 1 : dx > far || (flick && dx > 0) ? -1 : 0), true);
      } else if (Math.hypot(dx, dy) < 10) {
        const r = lbox.ph.getBoundingClientRect();
        if (d.onSlide) lbStep(e.clientX < r.left + r.width / 3 ? -1 : 1);
        else lbClose();
      }
      return;
    }
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) lbStep(dx < 0 ? 1 : -1);
    else if (Math.hypot(dx, dy) < 10) lbClose();
  });
  addEventListener("keydown", (e) => {
    if (!lbox) return;
    if (e.key === "Escape") { e.stopPropagation(); lbClose(); }
    else if (e.key === "ArrowRight") lbStep(1);
    else if (e.key === "ArrowLeft") lbStep(-1);
    else if (e.key === "Tab") {
      // keep focus inside while it's open: Tab cycles through its buttons
      e.preventDefault();
      const f = [...lbox.box.querySelectorAll(".lb-ctl")].filter((b) => !b.hidden);
      const k = f.indexOf(document.activeElement);
      if (f.length) f[(k + (e.shiftKey ? -1 : 1) + f.length + (k < 0 && e.shiftKey ? 1 : 0)) % f.length].focus();
    }
  }, true);
}

// =====================================================================
// CURSOR: a tiny ink blob follows the mouse instead of the arrow. It swells a little over
// anything clickable, squishes when you press, and stretches out along the way it's moving,
// like the orbs do. Over one of Orangeball's posts it becomes that post's title instead (see POST
// TITLES below). (Mouse and trackpad only: phones and tablets keep their normal touch.)
// =====================================================================
// (on every page. It only takes over from the arrow once it knows where the mouse is, so a page never
// opens with no cursor at all: see "page to page" below.)
if (matchMedia("(hover: hover) and (pointer: fine)").matches) {
  const blob = document.createElement("div");
  blob.className = "cursor-blob";
  blob.setAttribute("aria-hidden", "true");
  const core = document.createElement("i");
  blob.appendChild(core);
  document.body.appendChild(blob);

  let x = -100, y = -100;      // where the pointer is
  let px = x, py = y;          // where it was last frame
  let vx = 0, vy = 0;          // smoothed speed (px/s)
  let raf = 0, last = 0;
  const CLICKABLE = "a, button, [role='button'], label, summary, input, select, textarea";

  // POST TITLES: over one of the posts lying on the table, the cursor is the post's title, in a small
  // pill of ink centred on the pointer, so you can read what each one is before you open it. The
  // title is the one in the post's own <figcaption> (hidden on the table: it's what the reader shows
  // when the post is open; see postTitle). It steps aside while you hold a post down to move it, so
  // it never covers the post you're carrying, and it's kept inside the window near an edge.
  // Going from one post to the next it stays up and just changes its words: the small gap between
  // two posts doesn't put it away (it waits a moment, in case you're only crossing to the next one),
  // so it never blinks off and on as you move along the table. (style.css: .cursor-title)
  const tag = document.createElement("div");
  tag.className = "cursor-title";
  tag.setAttribute("aria-hidden", "true"); // (each post's picture already says its title: its alt text)
  document.body.appendChild(tag);
  let tagW = 0, tagH = 0; // (its size, measured when its words change)
  let titled = false;     // is it up?
  let letGo = 0;          // the timer that puts it away once you've left the posts
  const hideTitle = () => {
    clearTimeout(letGo);
    letGo = 0;
    titled = false;
    tag.classList.remove("is-on");
    root.classList.remove("post-title");
  };
  // (centred on the pointer, but never past the window's edge. It's moved with `translate`, not
  // `transform`: see .cursor-title in style.css for why that matters)
  const moveTitle = () => {
    const left = Math.min(innerWidth - 8 - tagW, Math.max(8, x - tagW / 2));
    tag.style.translate = `${left}px ${y - tagH / 2}px`;
  };
  const showTitle = (target) => {
    if (blob.classList.contains("down")) { if (titled) hideTitle(); return; }
    const post = target instanceof Element ? target.closest(".scatter .issue") : null;
    const title = post ? postTitle(post).trim() : ""; // (just the title: not the "7 slides" the reader adds)
    if (!title) {
      // off the posts: it follows you a moment longer with the last title, then goes
      if (titled) {
        moveTitle();
        if (!letGo) letGo = setTimeout(hideTitle, 160);
      }
      return;
    }
    clearTimeout(letGo);
    letGo = 0;
    if (tag.textContent !== title) {
      tag.textContent = title;
      tagW = tag.offsetWidth;
      tagH = tag.offsetHeight;
    }
    moveTitle();
    titled = true;
    tag.classList.add("is-on"); // (adding a class it already has changes nothing)
    root.classList.add("post-title");
  };

  // put it at x, y, and swell it if what's under it can be clicked
  // (and over your name while that's the way home: a project open on the home page)
  const place = (target) => {
    blob.style.transform = `translate(${x}px, ${y}px)`;
    const over = target instanceof Element &&
      (target.closest(CLICKABLE) || (root.classList.contains("case-open") && target.closest(".name-link")));
    blob.classList.toggle("over-link", !!over);
    showTitle(target);
    root.classList.add("has-blob"); // (now the arrow can go)
    blob.classList.add("on");
  };

  // Page to page: when you click through to another page, the blob is saved where it is, and the new
  // page puts it straight back there (sessionStorage lasts as long as the tab). Without that, the
  // arrow stays until the mouse moves. (Only if it was saved just now: an old position could be
  // anywhere by the time you come back.)
  addEventListener("pagehide", () => {
    if (!blob.classList.contains("on")) return; // (the mouse is outside the window)
    try { sessionStorage.setItem("blobAt", JSON.stringify({ x, y, t: Date.now() })); } catch (e) {}
  });
  try {
    const at = JSON.parse(sessionStorage.getItem("blobAt") || "null");
    sessionStorage.removeItem("blobAt");
    if (at && Date.now() - at.t < 4000) {
      x = px = at.x;
      y = py = at.y;
      place(document.elementFromPoint(x, y));
    }
  } catch (e) {}

  const tick = (now) => {
    const dt = Math.min(0.05, (now - (last || now)) / 1000) || 0.016;
    last = now;
    const k = 1 - Math.exp(-dt * 18);
    vx += ((x - px) / dt - vx) * k;
    vy += ((y - py) / dt - vy) * k;
    px = x;
    py = y;
    const speed = Math.hypot(vx, vy);
    // stretch along the direction of travel and thin out across it (same area, like the orbs)
    const st = reduceMotion ? 0 : Math.min(0.6, speed / 1800);
    const ang = Math.atan2(vy, vx);
    core.style.transform = `rotate(${ang}rad) scale(${1 + st}, ${1 / Math.sqrt(1 + st)})`;
    if (speed > 2) raf = requestAnimationFrame(tick);
    else { raf = 0; last = 0; vx = vy = 0; core.style.transform = ""; }
  };

  addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return;
    x = e.clientX;
    y = e.clientY;
    place(e.target);
    if (!raf) raf = requestAnimationFrame(tick);
  }, { passive: true });
  // scrolling slides things under it while the mouse stays still (no pointermove then): look again
  addEventListener("scroll", () => {
    if (blob.classList.contains("on")) place(document.elementFromPoint(x, y));
  }, { passive: true });
  addEventListener("pointerdown", (e) => {
    if (e.pointerType === "touch") return;
    x = e.clientX; // (so where it's saved, if this click goes to another page, is exactly where you clicked)
    y = e.clientY;
    blob.classList.add("down");
    place(e.target);
  });
  addEventListener("pointerup", () => {
    blob.classList.remove("down");
    // (let go: the title comes back over whatever post is under it now, a moment after the post
    // you carried has settled, or the reader has opened over it)
    setTimeout(() => { if (blob.classList.contains("on")) place(document.elementFromPoint(x, y)); }, 60);
  });
  root.addEventListener("pointerleave", () => { blob.classList.remove("on"); hideTitle(); }); // left the window
  addEventListener("blur", () => { blob.classList.remove("on", "down"); hideTitle(); });
}

// =====================================================================
// TUNING (only with ?tune on the end of the home page's address, or on a page that sets
// window.TUNE before this script): a panel for how the projects come out onto the ring, so the feel
// can be tried out live on a real phone. At the top, Split / Dart switches between the two ways
// (see HOW THE ORBS COME OUT); below are the sliders for whichever is on (BUD or DART). Each slider
// changes the value straight away; Replay folds the ring away and brings it out again. The switch
// lasts the visit (sessionStorage), so the floating orb on the reading pages does the same.
// Under those, LINE SPACING: how far apart the lines of a project's tag and summary sit (the
// --meta-lh and --sum-lh variables in style.css); and LETTER SPACING: how far apart the menu's
// letters sit (--nav-track). Reset puts everything back.
// Not part of the finished site.
// =====================================================================
if (carousel && (window.TUNE || /[?&]tune\b/.test(location.search))) {
  const pct = (v) => Math.round(v * 100) + "%";
  const ms = (v) => v + " ms";
  // for each way: its settings, their defaults, and the sliders:
  // [key, label, min, max, step, how to show the value]
  const WAYS = {
    split: [BUD, BUD_DEFAULT, [
      ["dur", "Duration", 400, 2400, 50, ms],
      ["edge", "Bulge", 0.3, 1.6, 0.05, (v) => v.toFixed(2)],
      ["swell", "Bud grows for", 0.1, 0.7, 0.01, pct],
      ["go", "Lets go at", 0, 0.6, 0.01, pct],
      ["bounce", "Bounce", 0, 3, 0.1, (v) => v.toFixed(1)],
      ["snap", "Strand snaps at", 0.3, 0.95, 0.01, pct],
    ]],
    dart: [DART, DART_DEFAULT, [
      ["out", "Coming out", 150, 1500, 10, ms],
      ["push", "Push", 2, 12, 0.5, (v) => v.toFixed(1)],
      ["back", "Going home", 150, 1500, 10, ms],
      ["stretch", "Stretch", 0, 3, 0.1, (v) => v.toFixed(1)],
    ]],
  };
  const box = document.createElement("div");
  box.className = "tune";
  box.setAttribute("aria-label", "Tuning");
  const pick = document.createElement("div");
  pick.className = "tune-pick";
  pick.innerHTML = '<button type="button" data-way="split">Split</button><button type="button" data-way="dart">Dart</button>';
  const rows = document.createElement("div");
  rows.className = "tune-rows";
  const btns = document.createElement("div");
  btns.className = "tune-btns";
  btns.innerHTML = '<button type="button" data-act="reset">Reset</button><button type="button" data-act="replay">Replay</button>';

  // TYPE SLIDERS: [CSS variable, label, min, max, step, its value when unset (style.css), unit].
  // Setting a variable on the root element (<html>) reaches everything on the page that reads it
  // with var(), all at once.
  // LINE SPACING: a line height with no unit is a multiple of the text's own size: 1.8 means each
  // line takes 1.8 times the height of the letters.
  const SPACING = [
    ["--meta-lh", "Tag lines", 1, 2.6, 0.05, 1.45, ""],
    ["--sum-lh", "Summary lines", 1, 2.4, 0.05, 1.25, ""],
  ];
  // LETTER SPACING (tracking): extra room after every letter, in em, a share of the letters' own
  // size, so 0.16em is 16% of it. (Kerning is the room between one particular pair, like "AV";
  // the font sets that itself. Tracking spaces all of them evenly, and that's what this changes.)
  // --nav-track is the menu's (about / projects / contact, on a laptop and in the phone's menu),
  // and the sections' titles use it too (Overview, The archive...), and the tool pills.
  const TRACKING = [
    ["--nav-track", "Menu", 0, 0.4, 0.005, 0.015, "em"],
  ];
  const typeSection = (heading, list) => {
    const head = document.createElement("div");
    head.className = "tune-head";
    head.textContent = heading;
    const box = document.createElement("div");
    box.className = "tune-rows";
    const items = list.map(([name, label, min, max, stepBy, start, unit]) => {
      const digits = stepBy < 0.01 ? 3 : 2; // (show as many decimals as a step moves)
      const row = document.createElement("label");
      const title = document.createElement("span");
      title.textContent = label;
      const input = Object.assign(document.createElement("input"), { type: "range", min, max, step: stepBy, value: start });
      const out = document.createElement("output");
      const set = (v) => {
        input.value = v;
        out.textContent = (+v).toFixed(digits) + unit;
        document.documentElement.style.setProperty(name, v + unit);
      };
      input.addEventListener("input", () => set(input.value));
      out.textContent = start.toFixed(digits) + unit;
      row.append(title, input, out);
      box.appendChild(row);
      return { name, start, set };
    });
    return { els: [head, box], items };
  };
  const lines = typeSection("Line spacing", SPACING);
  const letters = typeSection("Letter spacing", TRACKING);
  const spacing = [...lines.items, ...letters.items];

  box.append(pick, rows, ...lines.els, ...letters.els, btns);
  document.body.appendChild(box);

  // (re)build the sliders for the way that's on
  let inputs = {};
  const build = () => {
    const [set, , sliders] = WAYS[orbMotion];
    rows.replaceChildren();
    inputs = {};
    sliders.forEach(([key, name, min, max, stepBy, show]) => {
      const row = document.createElement("label");
      const title = document.createElement("span");
      title.textContent = name;
      const input = Object.assign(document.createElement("input"), { type: "range", min, max, step: stepBy, value: set[key] });
      const out = document.createElement("output");
      out.textContent = show(set[key]);
      input.addEventListener("input", () => { set[key] = +input.value; out.textContent = show(set[key]); });
      inputs[key] = { input, out, show };
      row.append(title, input, out);
      rows.appendChild(row);
    });
    pick.querySelectorAll("[data-way]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.way === orbMotion)));
  };
  build();

  // fold the ring away (if it's out) and bring it out again
  const replay = () => {
    if (ex.on) return;
    if (docked >= 0) { undock(false); setTimeout(openRing, 1000); } // (once it has folded all the way in)
    else openRing();
  };
  const reset = () => {
    const [set, defaults] = WAYS[orbMotion];
    Object.assign(set, defaults);
    Object.entries(inputs).forEach(([key, r]) => { r.input.value = set[key]; r.out.textContent = r.show(set[key]); });
    // and the line spacing: back to the slider's start, and the variable taken off again, so the
    // page is back to what style.css says on its own
    spacing.forEach((s) => { s.set(s.start); document.documentElement.style.removeProperty(s.name); });
  };
  const switchTo = (way) => {
    if (way === orbMotion) return;
    orbMotion = way;
    try { sessionStorage.setItem("orbMotion", way); } catch (e) {}
    build();
    replay(); // (so you see the other way straight away)
  };
  // Presses on the panel are its own: the page mustn't take them for a tap away from the ring
  // (letting the project go) or a swipe (turning it). Listening on the window in the capture phase
  // hears them before anything else does, and stops them going further. (Dragging a slider still
  // works: that's the browser's own doing, not a listener's.)
  ["pointerdown", "pointerup", "click"].forEach((type) => addEventListener(type, (e) => {
    if (!(e.target instanceof Element) || !box.contains(e.target)) return;
    e.stopPropagation();
    if (type !== "click") return;
    const act = e.target.closest("[data-act]");
    if (act && act.dataset.act === "replay") replay();
    if (act && act.dataset.act === "reset") reset();
    const way = e.target.closest("[data-way]");
    if (way) switchTo(way.dataset.way);
  }, true));
}
