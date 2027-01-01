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

// ---------- Shared by the scroll effects ----------
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const barHeight = () => document.querySelector('.bar').offsetHeight;

// ---------- Projects: scroll position plays each project's entrance ----------
const show = document.querySelector('.show');
const view = show.querySelector('.view');
const reel = show.querySelector('.reel');
const scenes = [...show.querySelectorAll('.scene')];
const tints = [[34, 18, 21], [36, 25, 14], [13, 33, 21], [9, 7, 6], [22, 25, 50], [13, 34, 43]];
const roomy = matchMedia('(min-height: 640px), (min-width: 861px) and (min-height: 560px)');
let live = false, pace = 1, play = null;

// Pieces of the screenshots that fly in separately
function cutUp(scene, count) {
  const main = scene.querySelector('.main');
  for (let n = 0; n < count; n++) {
    const piece = document.createElement('div');
    piece.className = 'cut';
    piece.style.cssText = `background-image:url(${main.getAttribute('src')});--n:${n};--dir:${n % 2 ? 1 : -1}`;
    main.before(piece);
  }
}
cutUp(scenes[0], 2);
cutUp(scenes[1], 8);
document.querySelectorAll('.mindspace .main span').forEach((line, n) => line.style.setProperty('--n', n));

const goTo = (k, behavior) => scrollTo({ top: show.getBoundingClientRect().top + scrollY - barHeight() + k * pace + 2, behavior });
scenes.forEach((scene, k) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = scene.dataset.name;
  b.addEventListener('click', () => goTo(k, 'smooth'));
  reel.append(b);
  // Tabbing to a link brings its project on stage
  scene.addEventListener('focusin', () => { if (live && !scene.classList.contains('now')) goTo(k, 'instant'); });
});

function setStage() {
  live = roomy.matches && !calm.matches;
  show.classList.toggle('live', live);
  reel.hidden = !live;
  pace = innerHeight * 1.15;
  show.style.height = live ? `${(scenes.length - 1) * pace + view.offsetHeight + pace * 0.35}px` : '';
}

function drawStage(s, time) {
  // Each entrance plays over 62% of the scroll between two projects, then holds still
  const t = scenes.map((_, k) => clamp((s - k + 0.74) / 0.62));
  const now = t.findLastIndex((v) => v > 0.5);
  scenes.forEach((scene, k) => {
    const out = t[k + 1] ?? 0;
    scene.classList.toggle('seen', t[k] > 0 && out < 1);
    scene.classList.toggle('done', t[k] === 1);
    scene.classList.toggle('now', k === Math.max(now, 0));
    scene.style.setProperty('--t', t[k].toFixed(4));
    scene.style.setProperty('--out', out.toFixed(4));
    if (k === Math.max(now, 0)) reel.children[k].setAttribute('aria-current', 'true');
    else reel.children[k].removeAttribute('aria-current');
  });
  scenes[3].style.setProperty('--flicker', (1 + Math.sin(time / 47) * 0.04 + Math.sin(time / 113) * 0.05).toFixed(3));
  const tone = tints.reduce((c, next, k) => c.map((v, i) => v + (next[i] - v) * t[k]), [18, 18, 18]);
  view.style.setProperty('--scene', `rgb(${tone.map(Math.round)})`);
}

// ---------- The page compiles: new content arrives as its own source code ----------
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
function printTree(node, depth = 0) {
  const pad = '  '.repeat(depth);
  if (node.nodeType === 3) return node.data.trim() ? pad + esc(node.data.trim()) + '\n' : '';
  if (node.nodeType !== 1) return '';
  const tag = node.localName;
  const attrs = [...node.attributes].map((a) => ` ${a.name}="<i>${esc(a.value)}</i>"`).join('');
  const inner = [...node.childNodes].map((n) => printTree(n, depth + 1)).join('');
  return `${pad}&lt;<b>${tag}</b>${attrs}&gt;\n${inner}${tag === 'img' ? '' : `${pad}&lt;/<b>${tag}</b>&gt;\n`}`;
}
const allRules = [...document.styleSheets].flatMap((sheet) => { try { return [...sheet.cssRules]; } catch { return []; } });
const compiled = calm.matches ? [] : [...document.querySelectorAll('[data-compile]')].map((section) => {
  const css = allRules.filter((r) => r.selectorText?.includes(section.dataset.compile))
    .map((r) => esc(r.cssText).replace(/^[^{]+/, (m) => `<b>${m}</b>`).replace(/; /g, ';\n  ').replace('{ ', '{\n  ')).join('\n');
  const source = document.createElement('div');
  source.className = 'source';
  source.setAttribute('aria-hidden', 'true');
  source.innerHTML = `<pre>${printTree(section)}\n${css}</pre>`;
  const scan = document.createElement('div');
  scan.className = 'scan';
  scan.setAttribute('aria-hidden', 'true');
  section.append(source, scan);
  return { section, source, scan, depth: 0 };
});

let lift = 0;
function drawSource(moved, dt) {
  // Scrolling raises the compile line, stopping lets it drop so everything is readable
  lift = Math.min(innerHeight * 0.6, lift * Math.exp(-dt * 2.8) + Math.max(0, moved) * 0.9);
  if (lift < 1) lift = 0;
  for (const c of compiled) {
    const { top, height } = c.section.getBoundingClientRect();
    if (top > innerHeight) c.depth = 0;
    else c.depth = Math.max(c.depth, innerHeight - lift - top);
    const busy = c.depth < height && top + c.depth < innerHeight - 1 && top < innerHeight;
    c.source.style.visibility = c.depth >= height ? 'hidden' : '';
    c.source.style.clipPath = `inset(${Math.max(0, c.depth)}px 0 0 0)`;
    c.scan.style.opacity = busy && c.depth > 0 ? 1 : 0;
    c.scan.style.transform = `translateY(${c.depth}px)`;
  }
}

// ---------- Certificates deal themselves out ----------
const deck = document.querySelector('.certs');
const cards = [...deck.children];
let spots = [];
function measureCards() {
  spots = cards.map((c) => [deck.offsetWidth / 2 - c.offsetLeft + deck.offsetLeft - c.offsetWidth / 2, c.offsetTop - cards[0].offsetTop]);
}
function drawCards() {
  if (calm.matches) return;
  const box = deck.getBoundingClientRect();
  if (box.top > innerHeight * 1.3 || box.bottom < -200) return;
  const t = clamp((innerHeight * 0.92 - box.top) / (innerHeight * 0.62));
  cards.forEach((card, i) => {
    const k = 1 - (1 - clamp((t - i * 0.06) / 0.7)) ** 3;
    const left = 1 - k;
    card.style.transform = left ? `translate(${spots[i][0] * left}px, ${(40 - spots[i][1]) * left}px) rotate(${(i - 2.5) * 11 * left}deg)` : '';
    card.style.zIndex = left ? cards.length - i : '';
    card.style.position = 'relative';
  });
}

// ---------- One loop, awake only while something is moving ----------
let awake = false, lastY = scrollY, lastTime = 0;
function frame(time) {
  const dt = Math.min(0.05, (time - lastTime) / 1000 || 0.016);
  lastTime = time;
  const moved = scrollY - lastY;
  lastY = scrollY;
  let busy = moved !== 0;
  if (live) {
    const target = (barHeight() - show.getBoundingClientRect().top) / pace;
    const far = play === null || Math.abs(target - play) > 1.5;
    play = far ? target : play + (target - play) * (1 - Math.exp(-dt * 11));
    if (Math.abs(target - play) < 0.0008) play = target; else busy = true;
    if (play > -1.5 && play < scenes.length + 1) drawStage(play, time);
  }
  drawSource(moved, dt);
  drawCards();
  if (lift > 0) busy = true;
  awake = busy;
  if (busy) requestAnimationFrame(frame);
}
function wake() {
  if (awake) return;
  awake = true;
  lastTime = performance.now();
  requestAnimationFrame(frame);
}
function layout() { setStage(); measureCards(); play = null; wake(); }
let lastWidth = 0, lastHeight = 0;
function resized() {
  // Phone toolbars change the height a little while scrolling: ignore that
  if (innerWidth === lastWidth && Math.abs(innerHeight - lastHeight) < 120) return;
  lastWidth = innerWidth; lastHeight = innerHeight;
  layout();
}
addEventListener('scroll', wake, { passive: true });
addEventListener('resize', resized);
calm.addEventListener('change', () => location.reload());
resized();
document.fonts.ready.then(measureCards);

// A link such as #umbra opens the stage on that project
function openFromHash() {
  const k = scenes.findIndex((s) => '#' + s.id === location.hash);
  if (live && k >= 0) { goTo(k, 'instant'); play = null; wake(); }
}
addEventListener('hashchange', openFromHash);
addEventListener('load', openFromHash);
openFromHash();

// ---------- Certificates grow out of their card ----------
const viewer = document.getElementById('viewer');
const big = viewer.querySelector('img');
let origin = null;
function morph(change, from, to) {
  if (!document.startViewTransition || calm.matches) return change();
  from.style.viewTransitionName = 'cert';
  const run = document.startViewTransition(() => {
    from.style.viewTransitionName = '';
    change();
    to.style.viewTransitionName = 'cert';
  });
  run.finished.finally(() => { to.style.viewTransitionName = ''; });
}
deck.addEventListener('click', async (e) => {
  const card = e.target.closest('a');
  if (!card || e.ctrlKey || e.metaKey || e.shiftKey) return;
  e.preventDefault();
  origin = card.querySelector('img');
  big.src = card.href;
  big.alt = card.textContent.trim();
  await big.decode().catch(() => {});
  morph(() => viewer.showModal(), origin, big);
});
const closeViewer = () => morph(() => viewer.close(), big, origin);
viewer.addEventListener('click', (e) => { if (e.target !== big) closeViewer(); });
viewer.addEventListener('cancel', (e) => { e.preventDefault(); closeViewer(); });

// ---------- Contact form ----------
// With a Web3Forms key the message is emailed straight to me.
// Without one, or if sending fails, the visitor's own email app opens with everything filled in.
const form = document.getElementById('contact-form');
const formStatus = document.getElementById('form-status');
function mailLink() {
  const { name, email, message } = Object.fromEntries(new FormData(form));
  return 'mailto:nellmuriuki@gmail.com?subject=' + encodeURIComponent('Message from ' + name) +
    '&body=' + encodeURIComponent(message + '\n\n' + name + '\n' + email);
}
function offerMail(text) {
  const link = document.createElement('a');
  link.href = mailLink();
  link.textContent = 'Open the email again';
  formStatus.replaceChildren(text + ' ', link, ' or write to nellmuriuki@gmail.com.');
}
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const key = form.dataset.key;
  if (!key) {
    location.href = mailLink();
    offerMail('Your email app should open with the message ready to send.');
    return;
  }
  const button = form.querySelector('button');
  button.disabled = true;
  formStatus.textContent = 'Sending…';
  try {
    const res = await fetch('https://api.web3forms.com/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ access_key: key, subject: 'New message from your portfolio', ...Object.fromEntries(new FormData(form)) })
    });
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.message);
    form.reset();
    formStatus.textContent = 'Message sent. Thank you, I’ll reply by email.';
  } catch (err) {
    console.warn('Contact form:', err.message);
    offerMail('The message didn’t send.');
  }
  button.disabled = false;
});
