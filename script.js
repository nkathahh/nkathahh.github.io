// ---------- The stack: scrolling lifts one layer out at a time ----------
const rig = document.querySelector('.rig');
rig.classList.add('packed');
requestAnimationFrame(() => setTimeout(() => rig.classList.remove('packed'), 250));

const small = matchMedia('(max-width: 860px)');
const steps = [...document.querySelectorAll('.step')];
function pickLayer() {
  // The step crossing this line on the screen decides which layer is out
  const line = innerHeight * (small.matches ? 0.72 : 0.5);
  const current = steps.findLast((s) => s.getBoundingClientRect().top <= line) || steps[0];
  rig.dataset.active = current.dataset.step;
}
addEventListener('scroll', pickLayer, { passive: true });
addEventListener('resize', pickLayer);
pickLayer();

// ---------- Mini UMBRA: a raycaster on the real level 1 map ----------
(() => {
  const MAP = [
    '########################', '#P.....#.......T.......#', '#......#............R..#',
    '#..T...#.....####......#', '#......#.....#R.#......#', '###.####.....#..#......#',
    '#......................#', '#......#######.#########', '#......#.......#.......#',
    '#....R.#...T...#....R..#', '#..............#.......#', '#.####.#######.###.#####',
    '#......#...............#', '#..T...#..R....T.......#', '#......................#',
    '########################'
  ];
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height, MW = MAP[0].length, MH = MAP.length;
  const playBtn = document.getElementById('play');
  const pad = document.querySelector('.pad');
  const score = document.getElementById('score');
  const wall = (x, y) => (MAP[y | 0] || '')[x | 0] === '#' || x < 0 || y < 0 || x >= MW || y >= MH;

  const torches = [], relics = [];
  const me = { x: 1.5, y: 1.5, a: 0.75 };
  MAP.forEach((row, y) => [...row].forEach((c, x) => {
    if (c === 'T') torches.push({ x: x + 0.5, y: y + 0.5 });
    if (c === 'R') relics.push({ x: x + 0.5, y: y + 0.5 });
  }));

  // Light is worked out once, on a grid of 6 points per map square.
  // A torch only lights a point it can see, so light never leaks through walls.
  const R = 6, LW = MW * R + 1, LH = MH * R + 1;
  const light = new Float32Array(LW * LH);
  const sees = (ax, ay, bx, by) => {
    const n = Math.ceil(Math.hypot(bx - ax, by - ay) * 8);
    for (let i = 1; i < n; i++) if (wall(ax + (bx - ax) * i / n, ay + (by - ay) * i / n)) return false;
    return true;
  };
  for (let j = 0; j < LH; j++) for (let i = 0; i < LW; i++) {
    const x = i / R, y = j / R;
    for (const t of torches) {
      const d = Math.hypot(t.x - x, t.y - y);
      if (d < 9 && sees(t.x, t.y, x, y)) light[j * LW + i] += 1.5 / (1 + 0.35 * d * d);
    }
  }
  const lightAt = (x, y) => {
    const fx = Math.max(0, Math.min(LW - 1.01, x * R)), fy = Math.max(0, Math.min(LH - 1.01, y * R));
    const i = fx | 0, j = fy | 0, u = fx - i, v = fy - j, k = j * LW + i;
    return (light[k] * (1 - u) + light[k + 1] * u) * (1 - v) + (light[k + LW] * (1 - u) + light[k + LW + 1] * u) * v;
  };

  const frame = ctx.createImageData(W, H), px = frame.data, depth = new Float32Array(W);
  const FOV = 0.62; // half the width of the view plane
  const put = (k, r, g, b) => { px[k] = r; px[k + 1] = g; px[k + 2] = b; px[k + 3] = 255; };

  function draw(time) {
    const dx = Math.cos(me.a), dy = Math.sin(me.a), sx = -dy * FOV, sy = dx * FOV;
    const flicker = 1 + 0.07 * Math.sin(time / 90) + 0.05 * Math.sin(time / 37);
    const near = (d) => 0.34 / (1 + d * d * 0.3); // the lantern you carry

    // Floor and ceiling
    for (let y = H / 2; y < H; y++) {
      const d = (H / 2) / (y - H / 2 + 0.5);
      for (let x = 0; x < W; x++) {
        const c = 2 * x / W - 1, wx = me.x + (dx + sx * c) * d, wy = me.y + (dy + sy * c) * d;
        let l = d > 16 ? 0 : (lightAt(wx, wy) * flicker + near(d)) / (1 + d * 0.05);
        const u = (wx * 2) % 1, v = (wy * 2) % 1;
        const tile = u < 0.05 || v < 0.05 ? 0.45 : 0.85 + 0.15 * (((wx * 2 | 0) * 7 + (wy * 2 | 0) * 13) % 5) / 5;
        put((y * W + x) * 4, 104 * l * tile, 84 * l * tile, 68 * l * tile);
        l *= 0.35;
        put(((H - 1 - y) * W + x) * 4, 110 * l, 92 * l, 104 * l);
      }
    }
    // Walls: step each ray square by square until it hits one
    for (let x = 0; x < W; x++) {
      const c = 2 * x / W - 1, rx = dx + sx * c, ry = dy + sy * c;
      let mx = me.x | 0, my = me.y | 0, side = 0;
      const ddx = Math.abs(1 / rx), ddy = Math.abs(1 / ry), stx = rx < 0 ? -1 : 1, sty = ry < 0 ? -1 : 1;
      let tx = (rx < 0 ? me.x - mx : mx + 1 - me.x) * ddx, ty = (ry < 0 ? me.y - my : my + 1 - me.y) * ddy;
      do { if (tx < ty) { tx += ddx; mx += stx; side = 0; } else { ty += ddy; my += sty; side = 1; } } while (MAP[my][mx] !== '#');
      const d = Math.max(0.05, side ? ty - ddy : tx - ddx);
      depth[x] = d;
      const hx = me.x + rx * d, hy = me.y + ry * d, u = side ? hx : hy;
      const l = (lightAt(hx - rx * 0.12, hy - ry * 0.12) * flicker + near(d)) * (side ? 1 : 0.82) / (1 + d * 0.05);
      const h = H / d, top = (H - h) / 2;
      for (let y = Math.max(0, Math.ceil(top)); y < Math.min(H, top + h); y++) {
        const row = (y - top) / h * 8, r = row | 0, bu = (u * 3 + (r % 2) * 0.5) % 1;
        const mortar = row - r < 0.12 || bu < 0.05;
        const t = mortar ? 0.4 : 0.85 + 0.15 * ((r * 5 + ((u * 3 + (r % 2) * 0.5) | 0) * 3) % 4) / 4;
        put((y * W + x) * 4, 205 * l * t, 100 * l * t, 66 * l * t);
      }
    }
    ctx.putImageData(frame, 0, 0);

    // Torches and relics, farthest first, one column at a time so walls hide them
    const things = [...torches.map((t) => ({ ...t, torch: true })), ...relics]
      .map((s) => {
        const ox = s.x - me.x, oy = s.y - me.y;
        return { ...s, z: ox * dx + oy * dy, side: (ox * -dy + oy * dx) / FOV };
      }).filter((s) => s.z > 0.25).sort((a, b) => b.z - a.z);
    for (const s of things) {
      const cx = W / 2 * (1 + s.side / s.z), size = H / s.z, w = size * (s.torch ? 0.9 : 0.24);
      ctx.save();
      ctx.beginPath();
      for (let x = Math.max(0, cx - w | 0); x < Math.min(W, cx + w); x++) if (depth[x] > s.z) ctx.rect(x, 0, 1, H);
      ctx.clip();
      if (s.torch) {
        const fy = H / 2 + size * 0.05;
        const g = ctx.createRadialGradient(cx, fy, 0, cx, fy, w);
        g.addColorStop(0, `rgba(255,150,50,${0.5 * flicker})`); g.addColorStop(1, 'rgba(255,120,30,0)');
        ctx.fillStyle = '#4a3423'; ctx.fillRect(cx - size * 0.018, fy + size * 0.08, size * 0.036, size * 0.37);
        ctx.fillStyle = g; ctx.fillRect(cx - w, fy - w, w * 2, w * 2);
        const fh = size * 0.17 * flicker;
        for (const [k, col] of [[1, '#ff8a1f'], [0.55, '#ffe07a']]) {
          ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(cx, fy + size * 0.08 - fh * 1.5 * k);
          ctx.quadraticCurveTo(cx + fh * 0.6 * k, fy + size * 0.08, cx, fy + size * 0.09);
          ctx.quadraticCurveTo(cx - fh * 0.6 * k, fy + size * 0.08, cx, fy + size * 0.08 - fh * 1.5 * k); ctx.fill();
        }
      } else {
        const cy = H / 2 + size * (0.12 + 0.02 * Math.sin(time / 400)), q = size * 0.1, spin = 0.35 + 0.65 * Math.abs(Math.cos(time / 700));
        ctx.shadowColor = '#00bcd4'; ctx.shadowBlur = size * 0.12;
        ctx.fillStyle = '#4de3f5'; ctx.beginPath(); ctx.moveTo(cx, cy - q * 1.5); ctx.lineTo(cx + q * spin, cy); ctx.lineTo(cx, cy + q * 1.5); ctx.lineTo(cx - q * spin, cy); ctx.fill();
      }
      ctx.restore();
    }
    // Minimap
    const s = 3, ox = W - MW * s - 6, oy = 6;
    ctx.fillStyle = 'rgba(20,18,30,.85)'; ctx.fillRect(ox, oy, MW * s, MH * s);
    ctx.fillStyle = '#5d4a78';
    MAP.forEach((row, y) => [...row].forEach((c, x) => { if (c === '#') ctx.fillRect(ox + x * s, oy + y * s, s, s); }));
    const dot = (o, col) => { ctx.fillStyle = col; ctx.fillRect(ox + o.x * s - 1, oy + o.y * s - 1, 3, 3); };
    torches.forEach((t) => dot(t, '#ffb454')); relics.forEach((r) => dot(r, '#4de3f5')); dot(me, '#fff');
    ctx.fillStyle = '#fff'; ctx.fillRect(ox + (me.x + dx) * s, oy + (me.y + dy) * s, 1, 1);
  }

  const keys = new Set();
  const alias = { w: 'ArrowUp', s: 'ArrowDown', a: 'ArrowLeft', d: 'ArrowRight' };
  let playing = false, visible = false, last = 0, raf = 0;
  const found = () => {
    score.textContent = relics.length ? `Relics ${5 - relics.length}/5` : 'All five relics found. You escaped!';
  };
  function loop(now) {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    me.a += ((keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') ? 1 : 0)) * 2.3 * dt;
    const go = ((keys.has('ArrowUp') ? 1 : 0) - (keys.has('ArrowDown') ? 1 : 0)) * 2.7 * dt;
    const nx = me.x + Math.cos(me.a) * go, ny = me.y + Math.sin(me.a) * go, r = 0.2;
    if (!wall(nx + Math.sign(nx - me.x) * r, me.y - r) && !wall(nx + Math.sign(nx - me.x) * r, me.y + r)) me.x = nx;
    if (!wall(me.x - r, ny + Math.sign(ny - me.y) * r) && !wall(me.x + r, ny + Math.sign(ny - me.y) * r)) me.y = ny;
    const hit = relics.findIndex((t) => Math.hypot(t.x - me.x, t.y - me.y) < 0.55);
    if (hit >= 0) { relics.splice(hit, 1); found(); }
    draw(now);
    if (playing && visible) raf = requestAnimationFrame(loop);
  }
  const wake = () => { if (playing && visible && !raf) { last = performance.now(); raf = requestAnimationFrame(loop); } };

  playBtn.addEventListener('click', () => {
    playing = true; playBtn.hidden = true; playBtn.style.display = 'none'; pad.hidden = false; score.hidden = false;
    found(); canvas.focus({ preventScroll: true }); wake();
  });
  // Arrow keys only steer while the game has focus, so the page still scrolls normally
  canvas.addEventListener('keydown', (e) => {
    const k = alias[e.key.toLowerCase()] || e.key;
    if (playing && k.startsWith('Arrow')) { keys.add(k); e.preventDefault(); }
  });
  canvas.addEventListener('keyup', (e) => keys.delete(alias[e.key.toLowerCase()] || e.key));
  canvas.addEventListener('blur', () => keys.clear());
  pad.querySelectorAll('button').forEach((b) => {
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); keys.add(b.dataset.k); });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, () => keys.delete(b.dataset.k));
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  });
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; wake(); }).observe(canvas);

  // The still picture before you press Play
  Object.assign(me, { x: 1.5, y: 1.6, a: 0.72 });
  draw(400);
})();

// ---------- Contact form ----------
// Sends without leaving the page. Without JavaScript the form still posts normally.
const form = document.getElementById('contact-form');
const formStatus = document.getElementById('form-status');
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const button = form.querySelector('button');
  button.disabled = true;
  formStatus.textContent = 'Sending…';
  try {
    const res = await fetch(form.action.replace('formsubmit.co/', 'formsubmit.co/ajax/'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(Object.fromEntries(new FormData(form)))
    });
    const data = await res.json();
    if (!res.ok || String(data.success) !== 'true') throw new Error(data.message);
    form.reset();
    formStatus.textContent = 'Message sent. Thank you, I’ll reply by email.';
  } catch {
    formStatus.textContent = 'Your message wasn’t sent. Please email nellmuriuki@gmail.com instead.';
  }
  button.disabled = false;
});
