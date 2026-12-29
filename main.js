const ring = document.getElementById('ring');
const input = ring.querySelector('input');
const words = [...ring.querySelectorAll('.word')];
const items = [...ring.querySelectorAll('li')];
const marks = [...ring.querySelectorAll('.scale span')];
const still = matchMedia('(prefers-reduced-motion: reduce)');
let focus = 0, target = 0, frame = 0, last = 0;

function draw() {
  const near = Math.round(focus);
  ring.style.setProperty('--focus', focus);
  words.forEach((w, i) => {
    w.style.setProperty('--d', Math.abs(i - focus));
    w.style.zIndex = i === near ? 1 : 0;
    items[i].classList.toggle('on', i === near);
  });
  input.setAttribute('aria-valuetext', `${words[near].textContent}, ${marks[near].textContent.toLowerCase()}`);
}
function step(now) {
  focus += (target - focus) * (1 - Math.exp((last - now) / 180));
  last = now;
  if (still.matches || Math.abs(target - focus) < .004) focus = target;
  input.value = focus;
  draw();
  frame = focus === target ? 0 : requestAnimationFrame(step);
}
function rackTo(i) {
  target = Math.min(3, Math.max(0, i));
  if (!frame) { last = performance.now(); frame = requestAnimationFrame(step); }
}

input.addEventListener('input', () => {
  cancelAnimationFrame(frame); frame = 0;
  focus = target = +input.value;
  draw();
});
input.addEventListener('change', () => rackTo(Math.round(input.value)));
input.addEventListener('keydown', e => {
  const to = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 1, PageDown: -1, Home: -3, End: 3 }[e.key];
  if (to) { e.preventDefault(); rackTo(Math.round(target) + to); }
});
words.forEach((w, i) => w.addEventListener('click', () => rackTo(i)));

// Open on the far mark and pull focus to the near one, so the ring explains itself.
if (!still.matches) { focus = 3; draw(); input.value = 3; setTimeout(() => { if (focus === 3) rackTo(0); }, 500); }

// shortcut: the form opens the visitor's email app, switch to a form service when enquiries should arrive without one
document.querySelector('form').addEventListener('submit', e => {
  e.preventDefault();
  const { name, company, message } = Object.fromEntries(new FormData(e.target));
  const from = company ? `${name}, ${company}` : name;
  location.href = `${document.getElementById('email').href}?subject=${encodeURIComponent(`Enquiry from ${from}`)}&body=${encodeURIComponent(`${message}\n\n${from}`)}`;
});
