// 3D iPhone 18 Pro, built here from Apple's published size (71.9 x 150 x 8.75 mm), with no outside model.
// Every .phones block gets one canvas. Its <img> tags choose the screens, and stay as the flat fallback
// when WebGL is missing. Units: 1 = 10 cm.
import * as THREE from './vendor/three.module.js';

const W = 0.719, H = 1.5, T = 0.0875, R = 0.129;
const SW = 0.666, SH = 1.448, SR = 0.103; // the 6.3 inch display

const TURN = Math.PI * 2;
const clamp = t => Math.max(0, Math.min(1, t));
// Rises fast and settles with a small overshoot
const settle = t => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;

// Each product moves its own way, chosen by data-motion on its block. A motion is given the phone's number,
// the scroll position (-1 to 1), the seconds since the entrance began, and the running clock (0 when still).
// It returns where the phone is and how it is turned: [x, y, z, rx, ry, rz].
const MOTIONS = {
  // REDII: each phone rises camera first and swings round. Scrolling turns the pair and fans it out.
  spin(i, off, since, clock) {
    const side = i ? 1 : -1;
    const away = 1 - settle(clamp((since - i * 0.16) / 1.5));
    const float = clock && Math.sin(clock * 0.9 + i * 2.1);
    return [
      side * 0.35 * (1 + Math.abs(off) * 0.3 + away * 0.5),
      (i ? -0.03 : -0.06) - off * 0.2 * (i ? 0.7 : 1.5) - away * 0.5 + float * 0.022,
      (i ? 0.1 : -0.25) - away * 0.6,
      off * 0.24 + away * 0.35,
      (i ? -0.26 : 0.36) - off * (i ? 0.75 : 0.55) - away * Math.PI * 1.2 * side + float * 0.045,
      -side * 0.032 + away * 0.25 * side + float * 0.008,
    ];
  },
  // REDII+: the two swing open from edge-on, like a pair of doors, and stand level. Scrolling brings one
  // forward as the other steps back.
  doors(i, off, since, clock) {
    const side = i ? 1 : -1;
    const shut = 1 - settle(clamp((since - i * 0.08) / 1.2));
    const breathe = clock && Math.sin(clock * 0.8 + i * Math.PI);
    return [
      side * 0.38 * (1 - shut * 0.55),
      0,
      side * off * 0.22 + breathe * 0.025,
      0,
      -side * (0.17 + shut * 1.4) + off * 0.12,
      0,
    ];
  },
};

function outline(w, h, r) {
  const x = w / 2, y = h / 2, s = new THREE.Shape();
  s.moveTo(-x + r, -y);
  s.lineTo(x - r, -y);
  s.absarc(x - r, -y + r, r, -Math.PI / 2, 0);
  s.lineTo(x, y - r);
  s.absarc(x - r, y - r, r, 0, Math.PI / 2);
  s.lineTo(-x + r, y);
  s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI);
  s.lineTo(-x, -y + r);
  s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5);
  return s;
}

// Flat rounded panel, with the picture stretched across it
function panel(w, h, r) {
  const g = new THREE.ShapeGeometry(outline(w, h, r), 24);
  const { position: p, uv } = g.attributes;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5);
  return g;
}

// Rounded block with softened edges, centred on its thickness
function block(w, h, depth, r, bevel) {
  const g = new THREE.ExtrudeGeometry(outline(w - bevel * 2, h - bevel * 2, r - bevel), {
    depth: depth - bevel * 2, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 6, curveSegments: 32,
  });
  g.translate(0, 0, -depth / 2 + bevel);
  return g;
}

const metal = (color, roughness) => new THREE.MeshStandardMaterial({ color, metalness: 0.9, roughness });
const gloss = (color, roughness = 0.08) => new THREE.MeshStandardMaterial({ color, metalness: 0.3, roughness, envMapIntensity: 1.4 });
const body = metal(0x2b2d31, 0.36), rim = metal(0x45484e, 0.22), black = gloss(0x040405), lens = gloss(0x0a1020, 0.02);
const rear = new THREE.MeshStandardMaterial({ color: 0x1d1f23, metalness: 0.35, roughness: 0.45 });

function makePhone(screen) {
  const phone = new THREE.Group();
  const add = (geometry, material, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    phone.add(mesh);
    return mesh;
  };
  // A disc standing out of the back: a lens ring, a flash, a sensor
  const disc = (radius, depth, material, x, y, z) => {
    add(new THREE.CylinderGeometry(radius, radius, depth, 48), material, x, y, z).rotation.x = Math.PI / 2;
  };

  add(block(W, H, T, R, 0.016), body);
  const front = T / 2;
  add(panel(W - 0.018, H - 0.018, R - 0.009), black, 0, 0, front + 0.0005);
  add(panel(SW, SH, SR), new THREE.MeshBasicMaterial({ map: screen, toneMapped: false }), 0, 0, front + 0.0012);

  // Back: the glass window, then the camera plateau across the top with three lenses
  const back = -T / 2;
  add(panel(W - 0.09, 0.92, 0.085), rear, 0, -0.245, back - 0.0006).rotation.y = Math.PI;
  const py = H / 2 - 0.222;
  add(block(W - 0.024, 0.405, 0.04, 0.12, 0.014), body, 0, py, back - 0.012);
  const top = back - 0.032; // face of the plateau
  for (const [x, y] of [[0.232, 0.092], [0.232, -0.092], [0.058, 0]]) {
    disc(0.083, 0.022, rim, x, py + y, top - 0.008);
    disc(0.07, 0.004, black, x, py + y, top - 0.0205);
    disc(0.038, 0.002, lens, x, py + y, top - 0.0232);
    disc(0.014, 0.002, black, x, py + y, top - 0.0245);
  }
  disc(0.028, 0.004, gloss(0xf3e9c8, 0.3), -0.24, py + 0.09, top - 0.001);
  disc(0.033, 0.004, black, -0.24, py - 0.085, top - 0.001);

  // Buttons: action and volume on the left, side button and camera control on the right
  for (const [side, y, h] of [[-1, 0.44, 0.075], [-1, 0.28, 0.13], [-1, 0.125, 0.13], [1, 0.26, 0.22], [1, -0.27, 0.15]]) {
    add(block(0.036, h, 0.016, 0.0075, 0.004), rim, side * (W / 2 + 0.001), y, 0).rotation.y = Math.PI / 2;
  }
  return phone;
}

// The screenshots come from an earlier iPhone, so its island is painted over with the 18 Pro's narrower one
function screenTexture(img) {
  const c = document.createElement('canvas');
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0);
  const k = c.width / 1206;
  // The strips beside the old island are filled with a mirror of their neighbours, so a photo behind it carries on
  for (const [from, to] of [[375, 455], [751, 831]]) {
    const edge = from < 455 ? 455 : 751;
    g.save();
    g.translate(2 * edge * k, 0);
    g.scale(-1, 1);
    g.drawImage(img, from * k, 36 * k, (to - from) * k, 122 * k, from * k, 36 * k, (to - from) * k, 122 * k);
    g.restore();
  }
  g.fillStyle = '#000';
  g.beginPath();
  g.roundRect(503 * k, 42 * k, 200 * k, 106 * k, 53 * k);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// A dark room with a few large soft lights, so the metal has something to reflect
function studio(renderer) {
  const room = new THREE.Scene();
  room.add(new THREE.Mesh(new THREE.SphereGeometry(20), new THREE.MeshBasicMaterial({ color: 0x55585a, side: THREE.BackSide })));
  for (const [w, h, power, x, y, z] of [[14, 8, 3.2, -3, 10, 5], [4, 16, 3, -12, 2, 3], [4, 16, 2.2, 12, 3, -2], [12, 5, 1.6, 3, 0, 13], [10, 8, 1.4, 2, 5, -12]]) {
    const light = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color().setScalar(power), side: THREE.DoubleSide }));
    light.position.set(x, y, z);
    light.lookAt(0, 0, 0);
    room.add(light);
  }
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(room, 0.06).texture;
  pmrem.dispose();
  return env;
}

const still = matchMedia('(prefers-reduced-motion: reduce)');

async function show(holder) {
  const imgs = [...holder.querySelectorAll('img')];
  await Promise.all(imgs.map(img => { img.loading = 'eager'; return img.decode(); }));
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');

  const scene = new THREE.Scene();
  scene.environment = studio(renderer);
  const key = new THREE.DirectionalLight(0xffffff, 1.1);
  key.position.set(-2, 3, 4);
  scene.add(key);
  const camera = new THREE.PerspectiveCamera(22, 1, 0.1, 20);

  const motion = MOTIONS[holder.dataset.motion] ?? MOTIONS.spin;
  const phones = imgs.slice(0, 2).map(img => {
    const phone = makePhone(screenTexture(img));
    scene.add(phone);
    return phone;
  });

  // at: where the block is on screen. px, py: the pointer. spin: how far a drag has turned the phones
  const goal = { at: 0, px: 0, py: 0, spin: 0 };
  const now = { ...goal };
  const speed = { at: 0, px: 0, py: 0, spin: 0 };
  let frame = 0, last = 0, clock = 0, seen = false, entered = null, drag = null;

  function draw() {
    const moving = !still.matches;
    // With reduced motion every phone is shown at rest: entrance long over, no scroll or float
    const since = !moving ? 99 : entered === null ? 0 : clock - entered;
    phones.forEach((phone, i) => {
      const [x, y, z, rx, ry, rz] = motion(i, moving ? now.at : 0, since, moving ? clock : 0);
      phone.position.set(x, y, z);
      phone.rotation.set(rx + now.py * 0.09, ry + now.px * 0.18 + now.spin, rz);
    });
    renderer.render(scene, camera);
  }
  function step(time) {
    const dt = Math.max(0, Math.min(0.05, (time - last) / 1000));
    last = time;
    clock += dt;
    // A spring behind every value, so motion carries on a little and settles
    for (const k in goal) {
      speed[k] += ((goal[k] - now[k]) * 70 - speed[k] * 14) * dt;
      now[k] += speed[k] * dt;
    }
    draw();
    frame = seen && !still.matches ? requestAnimationFrame(step) : 0;
  }
  function wake() {
    if (!frame && seen && !still.matches) { last = performance.now(); frame = requestAnimationFrame(step); }
  }
  // -1 as the block enters from below, 0 in the middle of the screen, 1 as it leaves at the top
  function aim() {
    const box = holder.getBoundingClientRect();
    const at = (innerHeight / 2 - (box.top + box.height / 2)) / ((innerHeight + box.height) / 2);
    goal.at = Math.max(-1, Math.min(1, at));
    if (entered === null && box.top < innerHeight * 0.65 && box.bottom > innerHeight * 0.35) entered = clock;
    wake();
  }
  function size() {
    const { width, height } = canvas.getBoundingClientRect();
    if (!width) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // Far enough back to fit both phones, whether the space is wide or tall
    const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    camera.position.z = Math.max(2.05 / 2 / half, 1.82 / 2 / (half * camera.aspect));
    camera.updateProjectionMatrix();
    draw();
  }

  holder.append(canvas);
  holder.classList.add('three');
  aim();
  Object.assign(now, goal);
  new ResizeObserver(size).observe(canvas);
  new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting;
    // Once it has left the screen, it makes its entrance again next time
    if (!seen) { entered = null; return; }
    aim();
    draw();
  }).observe(holder);
  addEventListener('scroll', () => { if (seen) aim(); }, { passive: true });
  still.addEventListener('change', () => { draw(); wake(); });
  if (matchMedia('(hover: hover)').matches) addEventListener('pointermove', e => {
    goal.px = e.clientX / innerWidth * 2 - 1;
    goal.py = e.clientY / innerHeight * 2 - 1;
  }, { passive: true });

  // Drag sideways to turn the phones. Let go and they come to rest facing forward again.
  canvas.addEventListener('pointerdown', e => {
    if (still.matches) return;
    drag = { x: e.clientX, spin: goal.spin };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', e => {
    if (drag) goal.spin = drag.spin + (e.clientX - drag.x) / canvas.clientWidth * TURN;
  });
  const release = () => {
    if (!drag) return;
    drag = null;
    goal.spin = Math.round(goal.spin / TURN) * TURN;
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
}

// Each canvas is made only when its block is about a screen away
const near = new IntersectionObserver(entries => {
  for (const { isIntersecting, target } of entries) {
    if (!isIntersecting) continue;
    near.unobserve(target);
    show(target).catch(error => console.warn('3D phones unavailable, showing the pictures', error));
  }
}, { rootMargin: '100% 0px' });
document.querySelectorAll('.phones').forEach(el => near.observe(el));
