/**
 * Injected before the game's own scripts (Playwright `addInitScript`). It owns the page's sense of time: `performance.now`, `Date.now`,
 * timers and `requestAnimationFrame`. It starts LIVE (time follows the wall clock, frames come from the browser) so the game boots and
 * stages itself as usual, then `__vt.hold()` switches to STEPPED: time stands still until `__vt.step(ms)` moves it on, fires the timers that
 * fall due, runs one animation frame and returns. A frame taken right after a step (same task) is exactly the picture at that time,
 * however slow the GPU is: nothing can be dropped.
 */
(() => {
  const perf = performance.now.bind(performance);
  const dateNow = Date.now.bind(Date);
  const nativeTimeout = window.setTimeout.bind(window);
  const nativeRaf = window.requestAnimationFrame.bind(window);
  const epoch = dateNow() - perf();

  let live = true;
  let vt = perf(); // the time the page sees, in performance.now's terms
  const now = () => (live ? perf() : vt);

  // timers keep their own queue in page time; while live a pump fires them on the wall clock
  let nextId = 1;
  const timers = new Map(); // id -> { due, fn, args, every }
  const add = (fn, ms, args, every) => {
    const id = nextId++;
    const wait = Math.max(0, Number(ms) || 0);
    timers.set(id, { due: now() + wait, fn, args, every: every ? Math.max(1, wait) : 0 });
    return id;
  };
  const fire = (until) => {
    // in due order, including timers set by the timers themselves, as long as they fall due by `until`
    for (let guard = 0; guard < 10000; guard++) {
      let pick = 0;
      let best = Infinity;
      for (const [id, t] of timers) if (t.due <= until && t.due < best) ((best = t.due), (pick = id));
      if (!pick) return;
      const t = timers.get(pick);
      if (t.every) t.due += t.every;
      else timers.delete(pick);
      if (!live) vt = Math.max(vt, Math.min(until, t.due));
      try {
        if (typeof t.fn === 'function') t.fn(...t.args);
      } catch (e) {
        console.error(e);
      }
    }
  };
  window.setTimeout = (fn, ms, ...args) => add(fn, ms, args, false);
  window.setInterval = (fn, ms, ...args) => add(fn, ms, args, true);
  window.clearTimeout = window.clearInterval = (id) => void timers.delete(id);
  const pump = () => {
    if (!live) return;
    fire(perf());
    nativeTimeout(pump, 4);
  };
  nativeTimeout(pump, 4);

  // animation frames: the browser's while live, one batch per step after that
  let frames = [];
  let rafId = 1;
  const cancelled = new Set();
  window.requestAnimationFrame = (cb) => {
    const id = rafId++;
    if (live) nativeRaf(() => (cancelled.delete(id) ? undefined : cb(now())));
    else frames.push({ id, cb });
    return id;
  };
  window.cancelAnimationFrame = (id) => {
    cancelled.add(id);
    for (const f of frames) if (f.id === id) f.dead = true;
  };

  performance.now = now;
  Date.now = () => Math.round(epoch + now());

  window.__vt = {
    get live() {
      return live;
    },
    now,
    /** from here on time moves only with step() */
    hold() {
      if (!live) return;
      vt = perf();
      live = false;
      frames = [];
    },
    /** moves time on by `ms`, fires what fell due, runs one animation frame */
    step(ms) {
      const until = vt + ms;
      fire(until);
      vt = until;
      const batch = frames;
      frames = [];
      for (const f of batch) {
        if (f.dead) continue;
        try {
          f.cb(vt);
        } catch (e) {
          console.error(e);
        }
      }
    },
  };
})();
