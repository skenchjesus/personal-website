// Runs first in each old version of the site (nov-19, nov-20...), before any of its own code.
// They were written to be a whole website, and here they're a picture in a frame, so this keeps them
// from reaching outside it. lab.js opens them with two notes on the address:
//   ?dark   the lab is in dark mode, so be dark too
//   &wake   press your own orb once you've settled, so there's something to see
(() => {
  const notes = new URLSearchParams(location.search);
  const dark = notes.has("dark");

  // A memory of their own. The browser shares one sessionStorage between a page and the frames in it,
  // and some of these clear the saved light/dark choice as they open: yours, if they were let near it.
  // (introSeen: they've all "seen" their opening animation, so they start at the good part.)
  const memory = (start) => {
    const kept = new Map(Object.entries(start));
    return {
      getItem: (k) => (kept.has(k) ? kept.get(k) : null),
      setItem: (k, v) => { kept.set(k, String(v)); },
      removeItem: (k) => { kept.delete(k); },
    };
  };
  Object.defineProperty(window, "sessionStorage", { value: memory({ introSeen: "1" }) });
  Object.defineProperty(window, "localStorage", { value: memory({}) });

  // They ask the system whether it's dark. Here the lab answers.
  const ask = window.matchMedia.bind(window);
  window.matchMedia = (q) => (/prefers-color-scheme/.test(q)
    ? { matches: /dark/.test(q) === dark, media: q, addEventListener() {}, removeEventListener() {} }
    : ask(q));

  // Their links lead to pages that are gone, so they go nowhere.
  addEventListener("click", (e) => { if (e.target instanceof Element && e.target.closest("a")) e.preventDefault(); }, true);

  // A key pressed in a frame is only heard in the frame, so Escape is passed on to the lab.
  addEventListener("keydown", (e) => { if (e.key === "Escape") parent.postMessage("lab:close", "*"); });

  if (notes.has("wake")) addEventListener("load", () => setTimeout(() => {
    const orb = document.querySelector(".orb");
    if (orb) orb.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
  }, 1500));
})();
