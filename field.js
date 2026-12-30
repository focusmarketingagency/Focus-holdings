// A field of points behind the page. It takes a new shape at each section and has a lens: points off the focal plane blur.
// It rests a few seconds after the last scroll or pointer move. Without WebGL, or with reduced motion, the page simply has no field.
(() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl', { antialias: false, powerPreference: 'low-power' });
  if (!gl) return;
  canvas.className = 'field';
  canvas.setAttribute('aria-hidden', 'true');

  const count = innerWidth < 800 ? 3600 : 8000, R = Math.random, TAU = Math.PI * 2;
  const snap = (v, n) => Math.round(v * n) / n;
  // Every shape is about 2 units wide, centred on 0
  const shapes = {
    land: () => [R() * 2 - 1, 0, snap(R() * .9 - .6, 24)],
    cable: () => { const x = R() * 2 - 1, a = x * 9 + Math.floor(R() * 3) * TAU / 3, r = .13 * (R() < .25 ? R() : 1); return [x, Math.cos(a) * r, Math.sin(a) * r]; },
    orbit: () => { const a = R() * TAU, r = [.82, .9, 1, 1.04][Math.floor(R() * 4)]; return [Math.cos(a) * r, 0, Math.sin(a) * r]; },
    // The two corners of the logo, as five stacked sheets
    mark: () => {
      const [x, y, w, h] = [[0, 0, 66, 23], [0, 23, 23, 43], [34, 77, 66, 23], [77, 34, 23, 43]][[0, 0, 0, 1, 1, 2, 2, 2, 3, 3][Math.floor(R() * 10)]];
      return [snap(x + R() * w, .7) / 50 - 1, 1 - snap(y + R() * h, .7) / 50, (Math.floor(R() * 5) - 2) * .09];
    },
    dust: () => [R() * 2 - 1, R() * 1.4 - .7, R() * 1.6 - .8],
    drum: () => { const a = snap(R(), 36) * TAU; return [R() * 2 - 1, Math.cos(a) * .5, Math.sin(a) * .5]; },
  };
  const buffer = data => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW); return b; };
  const fill = make => buffer(Array.from({ length: count }, make).flat());
  for (const k in shapes) shapes[k] = fill(shapes[k]);
  const seeds = fill(() => [R(), R(), R()]);

  // from and to: x, y, size and strength. turn: yaw and pitch of both, wave: how much each one ripples.
  const vertex = `
    attribute vec3 a, b, seed;
    uniform vec4 from, to, turn; uniform vec2 wave, view, pointer; uniform float mixed, time, dpr;
    varying float light, soft;
    vec3 place(vec3 p, vec4 at, vec2 r, float w) {
      p.y += w * (sin(p.x * 7. + time * .9) * .055 + sin(p.z * 9. - time * .7 + p.x * 3.) * .045);
      p.xz = mat2(cos(r.x), sin(r.x), -sin(r.x), cos(r.x)) * p.xz;
      p.yz = mat2(cos(r.y), sin(r.y), -sin(r.y), cos(r.y)) * p.yz;
      return vec3(at.x + p.x * at.z, at.y - p.y * at.z, p.z * at.z);
    }
    void main() {
      float k = smoothstep(0., 1., clamp(mixed * 1.6 - seed.x * .6, 0., 1.));
      vec3 p = mix(place(a, from, turn.xy, wave.x), place(b, to, turn.zw, wave.y), k);
      p += (seed - .5) * k * (1. - k) * 1100.;
      vec2 away = p.xy - pointer; float near = length(away);
      p.xy += away / max(near, 1.) * 46. * smoothstep(150., 0., near);
      float size = mix(from.z, to.z, k), zoom = 1100. / max(1100. - p.z, 260.);
      vec2 middle = view * .5;
      p.xy = middle + (p.xy - middle) * mix(1., zoom, .6);
      soft = min(abs(p.z / size - sin(time * .35) * .35) * 5., 7.);
      light = mix(from.w, to.w, k) * (.55 + .45 * seed.y) / (1. + soft * soft * .16);
      light *= 1. - 4. * k * (1. - k) * (view.x < 800. ? .82 : .5); // Faint in flight, so text stays readable
      gl_Position = vec4(p.x / view.x * 2. - 1., 1. - p.y / view.y * 2., 0., 1.);
      gl_PointSize = (1.7 + seed.z * .9 + soft) * dpr;
    }`;
  const fragment = `
    precision mediump float; varying float light, soft; uniform vec3 color;
    void main() { float d = length(gl_PointCoord - .5) * 2.; float a = light * (1. - smoothstep(max(.75 - soft * .15, 0.), 1., d)); gl_FragColor = vec4(color * a, a); }`;
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const s = gl.createShader(type); gl.shaderSource(s, source); gl.compileShader(s); gl.attachShader(program, s);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const U = Object.fromEntries(['from', 'to', 'turn', 'wave', 'view', 'pointer', 'mixed', 'time', 'dpr', 'color'].map(n => [n, gl.getUniformLocation(program, n)]));
  const attribute = (name, b) => { const i = gl.getAttribLocation(program, name); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 0, 0); };
  attribute('seed', seeds);

  let w, h, tall, dpr, stops = [], at = -1, time = 0, last = 0, frame = 0, awake = 0, pointer = [-999, -999];
  const $ = s => document.querySelector(s);
  // Where each shape sits on the page: x, y and size in pixels
  function measure() {
    w = document.documentElement.clientWidth; h = innerHeight; tall = canvas.clientHeight; dpr = Math.min(devicePixelRatio, 1.5);
    canvas.width = w * dpr; canvas.height = tall * dpr; gl.viewport(0, 0, canvas.width, canvas.height);
    const small = w <= 800;
    const box = s => { const e = typeof s === 'string' ? $(s) : s; let x = 0, y = 0; for (let n = e; n; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; } return { x: x + e.offsetWidth / 2, top: y, high: e.offsetHeight, wide: e.offsetWidth }; };
    const stop = (shape, b, size, light, yaw, pitch, more = {}) => ({ shape, x: b.x, top: b.top, high: b.high, size, light, yaw, pitch, wave: 0, down: 0, ...more });
    const line = box('.company p'), side = small ? w * .3 : Math.min(w * .13, 190);
    stops = [
      stop('land', box('.hero'), Math.max(w * .75, 620), .8, () => .12, .42, { wave: 1, down: small ? .1 : .16 }),
      stop('cable', box('.run'), Math.max(w * .62, 520), .85, () => scrollY * .0004, .12),
      ...[...document.querySelectorAll('.phones')].map((e, i) => { const b = box(e); return stop('orbit', b, Math.min(b.wide * .62, 470), .9, t => t * .25, i ? -.38 : .38); }),
      stop('mark', { x: small ? w / 2 : box('.company').x - w / 2 + w * .04 + side * 1.25, top: line.top + (small ? line.high + 60 : -10), high: side * 2 }, side, 1, t => Math.sin(t * .4) * .55 - .15, -.18),
      stop('dust', box('.focus'), Math.max(w * .6, 420), .2, t => t * .04, .1),
      // The drum turns with the list, in the space beside it. Phones have no such space.
      small ? stop('dust', box('.who'), w, .2, t => t * .04, .1)
        : stop('drum', { x: box('.who h2').x - box('.who h2').wide / 2 + w * .13, top: box('.who h2').top + box('.who h2').high + 40, high: w * .13 }, w * .13, .95, () => .35, t => t * .3 - scrollY * .004),
    ];
    // The stretch of scrolling where each shape holds still on the page
    let previous = -1;
    for (const s of stops) { const mid = s.top + s.high / 2, spare = s.high / 2 - h / 2; s.start = Math.max(previous + 1, mid - Math.max(spare, h * .3)); s.end = previous = Math.max(s.start, mid + Math.max(spare, h * .16)); }
    wake();
  }
  function draw(now) {
    const gap = Math.min(now - last, 50) / 1000; last = now;
    const rest = Math.min(1, Math.max(0, (awake - now) / 1500)); // Slows to a stop instead of freezing
    time += gap * rest;
    const eye = scrollY + h / 2;
    let i = stops.findIndex(s => eye < s.end); if (i < 0) i = stops.length - 1;
    const before = stops[i - 1], goal = before && eye < stops[i].start ? i - 1 + (eye - before.end) / Math.max(1, stops[i].start - before.end) : i;
    at = at < 0 ? goal : at + (goal - at) * (1 - Math.exp(-gap * 9));
    const n = Math.min(Math.floor(at), stops.length - 2), A = stops[n], B = stops[n + 1];
    const sit = s => { const low = s.top + s.high / 2, y = s.high > h ? Math.min(Math.max(eye, s.top + h / 2), s.top + s.high - h / 2) : low; return [s.x, y - scrollY + s.down * h, s.size, s.light]; };
    const pitch = s => typeof s.pitch === 'number' ? s.pitch : s.pitch(time);
    attribute('a', shapes[A.shape]); attribute('b', shapes[B.shape]);
    gl.uniform4fv(U.from, sit(A)); gl.uniform4fv(U.to, sit(B));
    gl.uniform4f(U.turn, A.yaw(time), pitch(A), B.yaw(time), pitch(B));
    gl.uniform2f(U.wave, A.wave, B.wave); gl.uniform2f(U.view, w, tall); gl.uniform2fv(U.pointer, pointer);
    gl.uniform1f(U.mixed, at - n); gl.uniform1f(U.time, time); gl.uniform1f(U.dpr, dpr);
    gl.uniform3fv(U.color, document.documentElement.dataset.theme === 'dark' ? [.56, .82, .75] : [.07, .31, .26]);
    gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.POINTS, 0, count);
    frame = now < awake || Math.abs(goal - at) > .001 ? requestAnimationFrame(draw) : 0;
  }
  function wake() {
    if (still.matches) return;
    awake = performance.now() + 4500;
    if (!frame) { last = performance.now(); frame = requestAnimationFrame(draw); }
  }
  function start() { canvas.hidden = still.matches; document.documentElement.classList.toggle('has-field', !still.matches); if (!still.matches) measure(); }
  document.body.prepend(canvas);
  start();
  new ResizeObserver(() => still.matches || measure()).observe($('main'));
  new MutationObserver(wake).observe(document.documentElement, { attributeFilter: ['data-theme'] });
  still.addEventListener('change', start);
  addEventListener('scroll', wake, { passive: true });
  if (matchMedia('(hover: hover)').matches) addEventListener('pointermove', e => { pointer = [e.clientX, e.clientY]; wake(); }, { passive: true });
  canvas.addEventListener('webglcontextlost', () => { canvas.remove(); cancelAnimationFrame(frame); still.matches || document.documentElement.classList.remove('has-field'); });
})();
