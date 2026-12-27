/**
 * The reel recorder's hands inside the page (`scripts/insta.mjs`): evaluated once the shot is staged and its clock is held. A shot's camera is
 * a function of the take's own time, `(t, h) => ({ from, at, fov, player })`; `h` is everything below plus the player, the stone and the dodge
 * run as they stand this very sub-frame. `frame()` steps the game on by one picture and hands it back: with `blur`, several steps are laid
 * over each other, as a film camera's open shutter would.
 */
(() => {
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, k) => a + (b - a) * k;
  const mix = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));
  const smooth = (x) => ((x = clamp(x)), x * x * (3 - 2 * x));
  const smoother = (x) => ((x = clamp(x)), x * x * x * (x * (x * 6 - 15) + 10));
  const out = (x, p = 3) => 1 - (1 - clamp(x)) ** p;
  const into = (x, p = 3) => clamp(x) ** p;
  const inout = (x) => ((x = clamp(x)), x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
  const span = (t, a, b) => clamp((t - a) / (b - a));
  /** through keys `[time, pos, look, fov]`, smoothly (a Catmull-Rom spline in time) */
  const path = (keys, t) => {
    let i = 0;
    while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
    const k1 = keys[i];
    const k2 = keys[Math.min(keys.length - 1, i + 1)];
    const k0 = keys[Math.max(0, i - 1)];
    const k3 = keys[Math.min(keys.length - 1, i + 2)];
    const u = clamp((t - k1[0]) / Math.max(1e-6, k2[0] - k1[0]));
    const spline = (get) => {
      const [p0, p1, p2, p3] = [k0, k1, k2, k3].map(get);
      const dt = k2[0] - k1[0];
      return p1.map((_, n) => {
        const m1 = k2[0] === k0[0] ? 0 : ((p2[n] - p0[n]) / (k2[0] - k0[0])) * dt;
        const m2 = k3[0] === k1[0] ? 0 : ((p3[n] - p1[n]) / (k3[0] - k1[0])) * dt;
        const [u2, u3] = [u * u, u * u * u];
        return (2 * u3 - 3 * u2 + 1) * p1[n] + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * p2[n] + (u3 - u2) * m2;
      });
    };
    return { from: spline((k) => k[1]), at: spline((k) => k[2]), fov: spline((k) => [k[3]])[0] };
  };
  /** round a middle: angle 0 looks from +z */
  const orbit = (mid, radius, height, angle, lookY = 0) => ({
    from: [mid[0] + Math.sin(angle) * radius, mid[1] + height, mid[2] + Math.cos(angle) * radius],
    at: [mid[0], mid[1] + lookY, mid[2]],
  });
  /** a held camera is never quite still */
  const wave = (t, s) => Math.sin(t * 1.13 + s) * 0.55 + Math.sin(t * 2.31 + s * 1.7) * 0.3 + Math.sin(t * 4.07 + s * 2.3) * 0.15;
  const held = (pose, t, amount = 1) => ({
    ...pose,
    from: pose.from.map((v, i) => v + wave(t, i * 3.1) * 0.012 * amount),
    at: pose.at.map((v, i) => v + wave(t * 1.2, 9 + i * 2.7) * 0.02 * amount),
  });
  const h = { clamp, lerp, mix, smooth, smoother, out, into, inout, span, path, orbit, held, wave, mem: {}, player: [0, 0, 0], yaw: 0, stone: [0, 0, 0, 0], dodge: null, midnight: NaN, ride: [0, 0, 0, 0, 0] };
  /** beside the ride: `angle` 0 before it, PI behind it, plus on the kerb's side, `far` metres away and `high` over the road */
  h.beside = (angle, far, high, lookY = 1, lead = 0) => {
    const [x, z, yaw] = h.ride;
    const [fx, fz] = [Math.sin(yaw), Math.cos(yaw)];
    const [c, s] = [Math.cos(angle) * far, Math.sin(angle) * far];
    // a plus angle is the kerb's side (they keep left)
    return { from: [x + fx * c + fz * s, high, z + fz * c - fx * s], at: [x + fx * lead, lookY, z + fz * lead] };
  };

  let shot = null;
  const acc = document.createElement('canvas');
  const FPS = 30;
  window.__insta = {
    load(src) {
      shot = src;
      for (const k of ['cam', 'rate', 'hour', 'exposure', 'until', 'each']) if (typeof shot[k] === 'string') shot[k] = (0, eval)(`(${shot[k]})`);
      acc.width = window.innerWidth;
      acc.height = window.innerHeight;
      h.mem = {};
    },
    look() {
      h.player = window.__cine.player();
      const v = window.__cine.view();
      h.yaw = v[4];
      h.stone = window.__cine.stone();
      h.dodge = window.__cine.dodge();
      h.midnight = window.__cine.midnight?.() ?? NaN;
      h.ride = window.__cine.ride?.() ?? h.ride;
      return h;
    },
    pose(t) {
      this.look();
      if (shot.each) shot.each(t, h);
      if (shot.hour) window.__cine.hour(shot.hour(t, h));
      if (shot.exposure) window.__cine.exposure(shot.exposure(t, h));
      if (!shot.cam) return;
      const p = shot.cam(t, h);
      window.__cine.cam(p.from, p.at, clamp(p.fov, 4, 110), p.player ?? shot.player ?? false);
    },
    /** picture `n` of the take (negative while it warms up); `take`: hand it back as a JPEG; `waiting` for its moment, the clock runs as it is */
    frame(n, take, waiting) {
      const sub = shot.sub ?? 2;
      const blur = take ? (shot.blur ?? 0) : 0;
      const steps = Math.max(sub, blur);
      const canvas = document.querySelector('canvas');
      const g = blur ? acc.getContext('2d', { alpha: false }) : null;
      const dt = 1000 / FPS / steps;
      for (let j = 0; j < steps; j++) {
        const t = (n + j / steps) / FPS;
        this.pose(t);
        window.__vt.step(dt * (shot.rate && !waiting ? shot.rate(t, h) : 1));
        // a 270 degree shutter: open for the last three quarters of the picture's time
        const open = j - Math.floor(steps * 0.25);
        if (g && open >= 0) {
          g.globalAlpha = 1 / (open + 1);
          g.drawImage(canvas, 0, 0, acc.width, acc.height);
        }
      }
      return take ? (g ? acc : canvas).toDataURL('image/jpeg', 0.93) : '';
    },
    until: () => (shot.until ? !!shot.until(window.__insta.look()) : true),
    /** what the take found out on its way (when the foot met the stone, how far it went), for the cut */
    found: () => ({ ...JSON.parse(JSON.stringify(h.mem)), stone: window.__cine.stone(), player: window.__cine.player(), ...(h.dodge ? { score: h.dodge.score } : {}) }),
  };
})();
