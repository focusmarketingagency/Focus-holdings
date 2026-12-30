// The software banner slides sideways and its slabs turn in 3D as the page scrolls down.
// Without this, or with reduced motion, it is a normal row you swipe.
const block = document.querySelector('.screen');
const corners = [...document.querySelectorAll('.hero .relief i')];
const run = document.querySelector('.run');
const track = run.querySelector('.track');
const slabs = [...track.querySelectorAll('.slab')];
const still = matchMedia('(prefers-reduced-motion: reduce)');
const goal = { x: 0, lean: 1, px: 0, py: 0 };
const now = { ...goal };
let pinned = false, fit = 1, travel = 0, width = 0, middles = [], frame = 0, last = 0;

function draw() {
  const turn = width < 800 ? 0.6 : 1;
  block.style.transform = `translateZ(${-90 * now.lean}px) rotateX(${(18 * now.lean - now.py * 4) * turn}deg) rotateY(${(-10 * now.lean + now.px * 5) * turn}deg)`;
  // The logo's corners drift apart as the page scrolls and lean after the pointer
  corners.forEach((corner, i) => {
    const way = i ? 1 : -1, apart = (1 - now.lean) * 9 * way;
    corner.style.transform = `translate3d(${apart - now.px * (1 + i)}vw, ${apart * 0.6 - now.py * (0.6 + i * 0.6)}vw, 0)`;
  });
  if (!pinned) return;
  track.style.transform = `translate3d(${-now.x}px, 0, 0) scale(${fit})`;
  slabs.forEach((slab, i) => {
    const off = Math.max(-1.2, Math.min(1.2, (middles[i] - now.x - width / 2) / width));
    slab.style.transform = `perspective(1500px) translateZ(${-140 * Math.abs(off)}px) rotateY(${-30 * turn * off}deg)`;
  });
}
function step(time) {
  const ease = 1 - Math.exp((last - time) / 110);
  last = time;
  let moving = false;
  for (const k in goal) {
    now[k] += (goal[k] - now[k]) * ease;
    if (Math.abs(goal[k] - now[k]) < (k === 'x' ? 0.3 : 0.002)) now[k] = goal[k];
    else moving = true;
  }
  draw();
  frame = moving ? requestAnimationFrame(step) : 0;
}
function wake() {
  if (!frame && !still.matches) { last = performance.now(); frame = requestAnimationFrame(step); }
}
function aim() {
  goal.x = Math.min(travel, Math.max(0, -run.getBoundingClientRect().top));
  goal.lean = Math.max(0, 1 - scrollY / (innerHeight * 0.6));
  wake();
}
function measure() {
  pinned = !still.matches;
  run.classList.toggle('moves', pinned);
  width = document.documentElement.clientWidth;
  // On short screens the whole row shrinks until its tallest slab fits.
  const tallest = Math.max(...slabs.map(s => s.offsetHeight));
  fit = Math.min(1, (track.parentElement.offsetHeight - 32) / tallest);
  travel = Math.max(0, track.offsetWidth * fit - width);
  middles = slabs.map(s => (s.offsetLeft + s.offsetWidth / 2) * fit);
  run.style.height = pinned ? `${travel + track.parentElement.offsetHeight}px` : '';
  if (!pinned) [track, ...slabs].forEach(el => { el.style.transform = ''; });
  if (still.matches) [block, ...corners].forEach(el => { el.style.transform = ''; });
  aim();
  Object.assign(now, { x: goal.x, lean: goal.lean });
  if (!still.matches) draw();
}
new ResizeObserver(measure).observe(track);
addEventListener('resize', measure);
addEventListener('scroll', aim, { passive: true });
still.addEventListener('change', measure);
if (matchMedia('(hover: hover)').matches) addEventListener('pointermove', e => {
  goal.px = e.clientX / innerWidth * 2 - 1;
  goal.py = e.clientY / innerHeight * 2 - 1;
  wake();
}, { passive: true });

for (const opener of document.querySelectorAll('[data-opens]')) {
  const panel = document.getElementById(opener.dataset.opens);
  opener.addEventListener('click', () => panel.showModal());
  // A click on the dialog itself is a click outside its content
  panel.addEventListener('click', e => { if (e.target === panel || e.target.closest('.close, a')) panel.close(); });
}

// shortcut: the form opens the visitor's email app, switch to a form service when enquiries should arrive without one
document.querySelector('form').addEventListener('submit', e => {
  e.preventDefault();
  const { name, company, message } = Object.fromEntries(new FormData(e.target));
  const from = company ? `${name}, ${company}` : name;
  location.href = `${document.getElementById('email').href}?subject=${encodeURIComponent(`Enquiry from ${from}`)}&body=${encodeURIComponent(`${message}\n\n${from}`)}`;
});
