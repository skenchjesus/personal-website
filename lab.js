// THE LAB: each experiment is a drop of ink, and the further along it is, the bigger the drop.
// Tap one and the ink swells into a panel with the experiment on it. Drag one and it melts into the
// others, then drifts back home. (lab.html loads this after shared.js, which has the ink.)

// =====================================================================
// EASY SETTINGS: edit these
// =====================================================================
// One line per drop:
//   name:  what it's called: shows when you point at the drop, and at the top once it's open
//   line:  one short line about it, beside its name once it's open ("" for none). Not shown on a phone.
//   size:  its radius in px: how far along the experiment is
//   at:    where it floats, [across, down], each from 0 to 1. phone: the same, on a phone
//   build: the function that fills its panel (they're further down: WHAT'S INSIDE EACH ONE)
const EXPERIMENTS = [
  { name: "the blob", line: "", size: 72, at: [0.34, 0.38], phone: [0.37, 0.20], build: buildBlob },
  { name: "logos", line: "", size: 52, at: [0.63, 0.24], phone: [0.71, 0.44], build: buildLogos },
  { name: "loose ink", line: "", size: 42, at: [0.72, 0.68], phone: [0.30, 0.66], build: buildInk, needsInk: true },
  { name: "handwriting", line: "", size: 33, at: [0.47, 0.79], phone: [0.68, 0.86], build: buildHand },
  { name: "ink cursor", line: "", size: 21, at: [0.20, 0.76], phone: [0.26, 0.92], build: buildCursor, needsMouse: true },
];

// ---------- A shortcut for making elements: make("p", "some-class", "some text") ----------
function make(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text) e.textContent = text;
  return e;
}
function makeButton(className, text, onClick) {
  const b = make("button", className, text);
  b.type = "button";
  b.addEventListener("click", onClick);
  return b;
}

// =====================================================================
// THE DROPS
// The ink is all drawn on one canvas behind the page (see InkCanvas in shared.js). Over each drop sits
// an invisible button of the same size: that's what you tap, drag or tab to. Its name is inside, hidden
// until you point at it (see .drop span in style.css).
// =====================================================================
const labMain = document.querySelector(".lab-main");
const labCanvas = makeCanvas("ink-field");
document.body.appendChild(labCanvas);
const labInk = new InkCanvas(labCanvas);
const labData = new Float32Array(MAX_SHAPES * 4);
if (!labInk.gl) root.classList.add("no-ink"); // (no WebGL: the buttons and the panel are plain ink-colored shapes instead)

const noMouse = matchMedia("(hover: none)").matches;
const drops = EXPERIMENTS
  .filter((x) => !(x.needsMouse && noMouse) && !(x.needsInk && !labInk.gl)) // (a phone has no cursor to show)
  .map((x) => {
    const button = make("button", "drop");
    button.type = "button";
    button.append(make("span", "", x.name));
    labMain.append(button);
    // x, y: where it is. vx, vy: its speed. homeX, homeY: where it floats. r: its radius on this screen.
    return { ...x, button, x: 0, y: 0, vx: 0, vy: 0, homeX: 0, homeY: 0, r: x.size, swell: 1, hovered: false, held: null, dragged: false };
  });

const PANEL = { pad: 16, top: 55, bottom: 83 }; // px from the screen's edges (read from style.css just below)
let labW = 1, labH = 1;
function layOut(jump) {
  labW = innerWidth;
  labH = innerHeight;
  const css = getComputedStyle(root);
  for (const side in PANEL) PANEL[side] = parseFloat(css.getPropertyValue("--panel-" + side)) || PANEL[side];
  // sharp, but never more than 1.8 million pixels to color in each frame (the same cap as the home page's)
  labInk.resize(labW, labH, Math.min(devicePixelRatio || 1, 2, Math.sqrt(1.8e6 / (labW * labH))));
  const phone = labW < 620;
  const top = phone ? 70 : 60, bottom = phone ? 120 : 105; // (clear of the header and the clock)
  drops.forEach((d) => {
    const [across, down] = phone ? d.phone : d.at;
    d.r = d.size * (phone ? 0.8 : Math.min(1.15, Math.max(0.8, labH / 780)));
    d.homeX = across * labW;
    d.homeY = top + down * (labH - top - bottom);
    if (jump || reduceMotion) { d.x = d.homeX; d.y = d.homeY; }
    d.button.style.width = d.button.style.height = d.r * 2 + "px";
  });
}
layOut(true);
addEventListener("resize", () => layOut(false));

// ---------- Drag one, or tap it to open it ----------
const DRAG_PX = 6; // a press that moves further than this is a drag, not a tap
drops.forEach((d) => {
  const b = d.button;
  b.addEventListener("pointerenter", (e) => { d.hovered = e.pointerType === "mouse"; });
  b.addEventListener("pointerleave", () => { d.hovered = false; });
  b.addEventListener("pointerdown", (e) => {
    if (e.button) return;
    b.setPointerCapture(e.pointerId); // (the drop keeps hearing the pointer even if it gets ahead of it)
    d.dragged = false;
    b.classList.add("is-held"); // (shows its name on a touch screen, which can't point)
    d.held = { fromX: e.clientX, fromY: e.clientY, gripX: e.clientX - d.x, gripY: e.clientY - d.y, x: d.x, y: d.y };
  });
  b.addEventListener("pointermove", (e) => {
    if (!d.held) return;
    if (Math.hypot(e.clientX - d.held.fromX, e.clientY - d.held.fromY) > DRAG_PX) d.dragged = true;
    d.held.x = e.clientX - d.held.gripX;
    d.held.y = e.clientY - d.held.gripY;
  });
  const letGo = () => { d.held = null; b.classList.remove("is-held"); };
  b.addEventListener("pointerup", letGo);
  b.addEventListener("pointercancel", letGo);
  // (letting go of a drag also counts as a click, so a drag is let pass here. A press of Enter or the
  //  space bar is a click too, with no pointer before it, which is why this isn't done on pointerup.)
  b.addEventListener("click", () => {
    if (d.dragged) d.dragged = false;
    else openDrop(d);
  });
});

// =====================================================================
// OPENING ONE
// The drop swells into a rounded rectangle, swallowing the rest, and the panel comes up on the ink.
// opened.t runs from 0 (a drop) to 1 (the panel), and back again when it's closed.
// =====================================================================
const OPEN_TIME = 0.8, CLOSE_TIME = 0.65; // seconds
const opened = { drop: null, wanted: false, t: 0, filled: false, panel: null, stage: null, stop: null };

function openDrop(d) {
  if (opened.drop) return;
  opened.drop = d;
  opened.wanted = true;
  opened.filled = false;
  const panel = opened.panel = make("section", "lab-panel");
  panel.setAttribute("aria-label", d.name);
  const head = make("div", "lab-head");
  head.append(make("h2", "", d.name));
  if (d.line) head.append(make("p", "", d.line));
  head.append(makeButton("lab-btn lab-close", "close", closeDrop));
  opened.stage = make("div", "lab-stage");
  panel.append(head, opened.stage);
  document.body.append(panel);
  document.body.classList.add("lab-open");
  labMain.inert = true; // (the drops can't be tabbed to while they're gone)
}

function closeDrop() {
  if (!opened.wanted) return;
  opened.wanted = false;
  const { panel, stop } = opened;
  opened.stop = null;
  panel.classList.remove("is-in");
  setTimeout(() => { if (stop) stop(); panel.remove(); }, 260); // (once it has faded: .lab-panel in style.css)
}

addEventListener("keydown", (e) => { if (e.key === "Escape") closeDrop(); });
// (an old version of the site, in its frame, passes its Escape on: see lab/then/window.js)
addEventListener("message", (e) => { if (e.data === "lab:close" && e.origin === location.origin) closeDrop(); });
// a tap outside the panel closes it, unless it was on something with a job of its own
document.addEventListener("click", (e) => {
  if (opened.filled && !e.target.closest(".lab-panel, a, button")) closeDrop();
});

// =====================================================================
// EVERY FRAME: move the drops, draw the ink
// =====================================================================
let labLast = performance.now(), labDrawn = 0;
function labFrame(now) {
  requestAnimationFrame(labFrame);
  // when nothing's happening, 30 frames a second is plenty (and 10 behind an open panel): easier on a battery
  const busy = opened.wanted ? opened.t < 1 : opened.t > 0 || drops.some((d) => d.held || d.hovered || Math.hypot(d.vx, d.vy) > 30);
  if (!busy && now - labDrawn < (opened.wanted ? 95 : 30)) return;
  labDrawn = now;
  const dt = Math.min(0.05, (now - labLast) / 1000); // seconds since the last one
  labLast = now;
  const time = reduceMotion ? 0 : (now / 1000) * INK.speed;

  const length = reduceMotion ? 0.001 : opened.wanted ? OPEN_TIME : CLOSE_TIME;
  opened.t = clamp01(opened.t + (opened.wanted ? dt : -dt) / length);
  if (opened.wanted && opened.t === 1 && !opened.filled) {
    opened.filled = true;
    opened.stop = opened.drop.build(opened.stage, opened.panel) || null;
    opened.panel.classList.add("is-in");
    opened.panel.querySelector(".lab-close").focus({ preventScroll: true });
  } else if (opened.drop && !opened.wanted && opened.t === 0) {
    const { button } = opened.drop;
    opened.drop = null;
    opened.filled = false;
    document.body.classList.remove("lab-open");
    labMain.inert = false;
    button.focus({ preventScroll: true }); // (back where you were, for the keyboard)
  }
  const out = easeInOut(opened.t); // how far it has swollen, 0..1

  labData.fill(0);
  drops.forEach((d, i) => {
    const carried = d.held && d.dragged;
    const drift = reduceMotion ? 0 : 6; // px it wanders around its home
    const toX = carried ? d.held.x : d.homeX + drift * Math.sin(time * 0.9 + i * 1.7);
    const toY = carried ? d.held.y : d.homeY + drift * Math.sin(time * 0.8 + i * 2.3);
    // a spring pulls it there: tight in your hand, lazy on the way home. (In four small steps, because a
    // spring this tight goes wild if one step is too long.)
    const [pull, drag] = carried ? [420, 34] : [38, 7.5];
    for (let step = 0; step < 4; step++) {
      d.vx += (pull * (toX - d.x) - drag * d.vx) * (dt / 4);
      d.vy += (pull * (toY - d.y) - drag * d.vy) * (dt / 4);
      d.x += d.vx * (dt / 4);
      d.y += d.vy * (dt / 4);
    }
    d.swell += ((d.hovered || d.held ? 1.1 : 1) - d.swell) * (1 - Math.exp(-dt * 9));
    // moving, it stretches out along its path
    const speed = Math.hypot(d.vx, d.vy);
    labInk.def[i * 4] = speed > 1 ? d.vx / speed : 1;
    labInk.def[i * 4 + 1] = speed > 1 ? d.vy / speed : 0;
    labInk.def[i * 4 + 2] = Math.min(0.3, speed / 3000);
    // as one opens they all shrink away: itself first (the rectangle takes over), the others as it reaches them
    const gone = !opened.drop ? 0 : opened.drop === d ? smoothstep(0.2, 0.6, out) : smoothstep(0.3, 0.75, out);
    setShape(labData, i, d.x - labW / 2, d.y - labH / 2, d.r * d.swell * (1 - gone), i * 3 + 1);
    d.button.style.translate = `${d.x - d.r}px ${d.y - d.r}px`;
  });

  // the rounded rectangle: from inside the drop to the whole panel (it's measured from the canvas's center)
  const { box, boxP } = labInk;
  box[2] = 0; // (0 wide: not there)
  if (opened.drop && out > 0) {
    const d = opened.drop, mix = (a, b) => a + (b - a) * out, start = d.r * 0.6;
    const halfW = labW / 2 - PANEL.pad, halfH = (labH - PANEL.top - PANEL.bottom) / 2;
    box[0] = mix(d.x, labW / 2) - labW / 2;
    box[1] = mix(d.y, PANEL.top + halfH) - labH / 2;
    box[2] = mix(start, halfW);
    box[3] = mix(start, halfH);
    boxP[0] = Math.min(mix(start, 24) + 60 * Math.sin(Math.PI * out), box[2], box[3]); // (its corners: rounder on the way)
    boxP[1] = smoothstep(0, 0.12, out);
  }
  labInk.draw(labData, time);
}
requestAnimationFrame(labFrame);

// =====================================================================
// WHAT'S INSIDE EACH ONE
// Each function gets the stage (the space to fill) and the panel (for a row of controls under it). If
// it starts something that has to be stopped when the panel closes, it returns a function that stops it.
// =====================================================================

// ---------- An old version of the site, really running, in a frame ----------
// The folders in lab/then are the home page's own files from those days, taken out of git.
function showThen(stage, folder, wake) {
  const frame = make("iframe");
  frame.title = "this site on " + folder.replace("-", " ");
  frame.src = "lab/then/" + folder + "/index.html?" + (theme === "dark" ? "dark" : "light") + (wake ? "&wake" : "");
  frame.addEventListener("load", () => frame.classList.add("is-in"));
  stage.replaceChildren(frame);
}

// ---------- the blob: how the site's orb got to where it is ----------
const VERSIONS = [
  { label: "nov 19", folder: "nov-19" },
  { label: "nov 22", folder: "nov-22" },
  { label: "dec 3", folder: "dec-3" },
  { label: "now", folder: "" }, // (the home page itself)
];
function buildBlob(stage, panel) {
  const row = make("div", "lab-row");
  VERSIONS.forEach((v) => row.append(makeButton("lab-btn", v.label, (e) => show(v, e.currentTarget))));
  function show(v, button) {
    [...row.children].forEach((b) => b.setAttribute("aria-pressed", String(b === button)));
    if (v.folder) showThen(stage, v.folder, true);
    else showNow(stage);
  }
  panel.append(row);
  show(VERSIONS[0], row.firstChild);
}
// the home page as it is today. It shares the lab's light and dark: switch one and the other follows.
function showNow(stage) {
  const frame = make("iframe");
  frame.title = "this site now";
  frame.src = "index.html";
  frame.addEventListener("load", () => {
    frame.classList.add("is-in");
    const inside = frame.contentWindow;
    inside.addEventListener("keydown", (e) => { if (e.key === "Escape") closeDrop(); });
    inside.addEventListener("click", (e) => {
      if (e.target.closest(".theme-dot")) applyTheme(inside.document.documentElement.dataset.theme, true);
    });
    // its links are the site's own, so they take the whole window (not a lab inside the lab)
    inside.addEventListener("click", (e) => {
      const link = e.target.closest("a");
      if (!link || e.defaultPrevented || e.metaKey || e.ctrlKey) return;
      e.preventDefault();
      e.stopPropagation();
      location.href = link.href;
    }, true);
  });
  stage.replaceChildren(frame);
}

// ---------- ink cursor: for a day, a drop of ink followed the mouse ----------
function buildCursor(stage) { showThen(stage, "nov-20", false); }

// ---------- logos: the marks the site has worn, in order ----------
const MARKS = [ // ratio: width / height. tall: its height in px (they're evened out by eye, not all one height)
  { src: "lab/logos/1.png", ratio: 423 / 194, tall: 62 },
  { src: "lab/logos/2.svg", ratio: 1, tall: 92 },
  { src: "lab/logos/3.svg", ratio: 620.5 / 370, tall: 78 },
  { src: "lab/logos/4.svg?v=2", ratio: 2, tall: 68 }, // (the M and O with an arm at its top left)
  { src: "images/mark.svg?v=6", ratio: 700 / 400, tall: 68 }, // (the one in use: the same block it wore before the arm)
];
function buildLogos(stage) {
  const list = make("ol", "lab-marks");
  MARKS.forEach((m, i) => {
    const item = make("li");
    const label = i === MARKS.length - 1 ? "now" : String(i + 1);
    const art = stencil(m.src, m.ratio, "logo " + label);
    art.style.setProperty("--tall", m.tall);
    item.append(art, make("span", "", label));
    list.append(item);
  });
  stage.append(list);
}
// a drawing used as a stencil over the text color, so it's right in light and dark (like your name in the header)
function stencil(src, ratio, says) {
  const art = make("i", "lab-art");
  art.setAttribute("role", "img");
  art.setAttribute("aria-label", says);
  art.style.setProperty("--src", `url("${new URL(src, document.baseURI)}")`);
  art.style.aspectRatio = ratio;
  return art;
}

// ---------- handwriting: your words, writing themselves in. Tap to write them again ----------
const WORDS = [ // size: the drawing's own width and height. cap: how tall its letters are in it
  { src: "handwriting/name.svg?v=6", says: "Michael Ottiger", size: [928.7, 85.6], cap: 62.9 },
  { src: "lab/words/projects.svg", says: "projects", size: [434, 102.7], cap: 62.7 },
  { src: "lab/words/nibble.svg", says: "Nibble", size: [369.8, 79.5], cap: 66.9 },
  { src: "lab/words/orangeball.svg", says: "Orangeball", size: [628.3, 89.5], cap: 68.8 },
  { src: "lab/words/moldable-objects.svg", says: "Moldable Objects", size: [1051.5, 104.4], cap: 81.5 },
];
function buildHand(stage) {
  const write = () => stage.replaceChildren(...WORDS.map((word, i) => {
    const art = stencil(word.src, word.size[0] / word.size[1], word.says);
    art.style.setProperty("--tall", word.size[1] / word.cap); // (so every word's letters come out the same height)
    art.style.setProperty("--i", i);
    return art;
  }));
  stage.classList.add("lab-words");
  stage.addEventListener("click", write);
  write();
}

// ---------- loose ink: the site's ink with nothing to do. Drag it about; change what it's like ----------
const LOOSE = [ // [across, down] from the middle of the huddle (-0.5 to 0.5), radius
  [-0.2, -0.06, 64], [-0.02, 0.06, 50], [0.2, -0.1, 44], [-0.06, -0.24, 30],
  [0.3, 0.06, 36], [-0.3, 0.18, 26], [0.1, 0.22, 22], [0.42, -0.1, 17],
];
function buildInk(stage, panel) {
  const canvas = makeCanvas("lab-loose");
  stage.append(canvas);
  const ink = new InkCanvas(canvas);
  inkCanvases.splice(inkCanvases.indexOf(ink), 1); // (not one of the site's own: on the ink-colored panel it takes the page's color)
  const data = new Float32Array(MAX_SHAPES * 4);
  let w = 1, h = 1, time = 0, speed = INK.speed, running = true, last = performance.now(), held = null;

  const recolor = () => {
    const hex = getComputedStyle(root).getPropertyValue("--bg").trim().slice(1);
    ink.setInk([0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255));
  };
  recolor();
  const themeWatch = new MutationObserver(recolor); // (runs whenever the page's data-theme changes)
  themeWatch.observe(root, { attributes: true, attributeFilter: ["data-theme"] });

  const fit = () => {
    const r = stage.getBoundingClientRect();
    w = r.width;
    h = r.height;
    ink.resize(w, h, Math.min(devicePixelRatio || 1, 2));
  };
  fit();
  addEventListener("resize", fit);

  // a huddle of the same shape in any window, wide or tall
  const wide = Math.min(w, h * 1.35), tall = Math.min(h, w * 1.5), scale = Math.max(0.62, Math.min(1.2, Math.min(w, h) / 480));
  const blobs = LOOSE.map(([x, y, r]) => ({ x: x * wide, y: y * tall, homeX: x * wide, homeY: y * tall, vx: 0, vy: 0, r: r * scale }));

  const at = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left - w / 2, e.clientY - r.top - h / 2]; };
  canvas.addEventListener("pointerdown", (e) => {
    const [x, y] = at(e);
    const far = (b) => Math.hypot(b.x - x, b.y - y);
    const blob = blobs.filter((b) => far(b) < b.r + 14).sort((a, b) => far(a) - far(b))[0]; // (the nearest one within reach)
    if (!blob) return;
    canvas.setPointerCapture(e.pointerId);
    held = { blob, gripX: x - blob.x, gripY: y - blob.y, x: blob.x, y: blob.y };
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!held) return;
    const [x, y] = at(e);
    held.x = x - held.gripX;
    held.y = y - held.gripY;
  });
  const letGo = () => {
    if (held) { held.blob.homeX = held.x; held.blob.homeY = held.y; } // (it stays where you leave it)
    held = null;
  };
  canvas.addEventListener("pointerup", letGo);
  canvas.addEventListener("pointercancel", letGo);

  const row = make("div", "lab-row lab-sliders");
  const slider = (name, min, max, value, set) => {
    const label = make("label", "", name);
    const input = make("input");
    Object.assign(input, { type: "range", min, max, step: "any", value });
    input.addEventListener("input", () => set(Number(input.value)));
    label.append(input);
    row.append(label);
  };
  slider("melt", 2, 24, INK.k, (v) => ink.gl.uniform1f(ink.u.k, v));
  slider("wobble", 0, 0.22, INK.harm, (v) => ink.gl.uniform1f(ink.u.harm, v));
  slider("speed", 0, 3, INK.speed, (v) => { speed = v; });
  panel.append(row);

  function frame(now) {
    if (!running) return;
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0, now - last) / 1000);
    last = now;
    if (!reduceMotion) time += dt * speed; // (time only adds up, so moving the speed slider never makes it jump)
    blobs.forEach((b, i) => {
      const mine = held && held.blob === b;
      const toX = mine ? held.x : b.homeX + 14 * Math.sin(time * 0.8 + i * 2.1);
      const toY = mine ? held.y : b.homeY + 12 * Math.sin(time * 0.7 + i * 1.3);
      const [pull, drag] = mine ? [400, 34] : [30, 8];
      b.vx += (pull * (toX - b.x) - drag * b.vx) * dt;
      b.vy += (pull * (toY - b.y) - drag * b.vy) * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      setShape(data, i, b.x, b.y, b.r, i * 2 + 1);
    });
    ink.draw(data, time);
  }
  requestAnimationFrame(frame);

  return () => {
    running = false;
    themeWatch.disconnect();
    removeEventListener("resize", fit);
    // (hand the graphics chip back: a browser only lets a page have so many of these at once)
    const lose = ink.gl.getExtension("WEBGL_lose_context");
    if (lose) lose.loseContext();
  };
}
