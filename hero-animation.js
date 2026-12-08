// A small, local canvas illustration. No network requests or dependencies.
(() => {
  'use strict';

  const canvas = document.getElementById('hero-canvas');
  const stage = canvas?.closest('.motion-stage');
  const button = document.querySelector('.motion-toggle');
  if (!canvas || !stage || !button) return;
  const context = canvas.getContext('2d');
  if (!context) return;

  const fallback = stage.querySelector('.motion-fallback');
  const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
  const TAU = Math.PI * 2;
  const segments = 144;
  const sides = 8;
  const mesh = [];
  const connections = [];
  const normalise = (vector) => {
    const length = Math.hypot(...vector);
    return vector.map((value) => value / length);
  };
  const centre = (t) => [
    (2 + .6 * Math.cos(3 * t)) * Math.cos(2 * t),
    (2 + .6 * Math.cos(3 * t)) * Math.sin(2 * t),
    .9 * Math.sin(3 * t),
  ];

  // Prepare a single continuous, tubular knot once; frames only rotate it.
  for (let segment = 0; segment < segments; segment += 1) {
    const t = segment / segments * TAU;
    const point = centre(t);
    const next = centre(t + .001);
    const tangent = normalise(next.map((value, axis) => value - point[axis]));
    const normal = normalise([-tangent[1], tangent[0], 0]);
    const binormal = [
      tangent[1] * normal[2] - tangent[2] * normal[1],
      tangent[2] * normal[0] - tangent[0] * normal[2],
      tangent[0] * normal[1] - tangent[1] * normal[0],
    ];
    for (let side = 0; side < sides; side += 1) {
      const angle = side / sides * TAU;
      mesh.push(point.map((value, axis) => value + .2 * (
        Math.cos(angle) * normal[axis] + Math.sin(angle) * binormal[axis])));
      const index = segment * sides + side;
      connections.push([index, ((segment + 1) % segments) * sides + side]);
      if (segment % 3 === 0) {
        connections.push([index, segment * sides + (side + 1) % sides]);
      }
    }
  }

  let size = 0;
  let phase = 0;
  let frame = null;
  let lastTime = null;
  let inView = false;
  let paused = motionPreference.matches;

  function project(point, angle) {
    const yaw = angle * .16 + .35;
    const pitch = -.55 + Math.sin(angle * .09) * .2;
    const x = point[0] * Math.cos(yaw) + point[2] * Math.sin(yaw);
    const z = -point[0] * Math.sin(yaw) + point[2] * Math.cos(yaw);
    const y = point[1] * Math.cos(pitch) - z * Math.sin(pitch);
    const depth = point[1] * Math.sin(pitch) + z * Math.cos(pitch);
    const scale = size * .133 * 8 / (8 - depth);
    const roll = -.32;
    return {
      x: size / 2 + (x * Math.cos(roll) - y * Math.sin(roll)) * scale,
      y: size * .47 + (x * Math.sin(roll) + y * Math.cos(roll)) * scale,
      depth,
    };
  }

  function draw() {
    if (!size) return;
    context.clearRect(0, 0, size, size);

    // Quiet orbital lines add a sense of space around the continuous form.
    context.strokeStyle = 'rgba(197, 230, 164, .14)';
    context.lineWidth = 1;
    context.beginPath();
    context.ellipse(size / 2, size * .47, size * .445, size * .22, -.35, 0, TAU);
    context.stroke();
    context.strokeStyle = 'rgba(197, 230, 164, .07)';
    context.beginPath();
    context.arc(size / 2, size * .47, size * .43, -.9, 1.8);
    context.stroke();

    const points = mesh.map((point) => project(point, phase));
    const layers = Array.from({ length: 8 }, () => []);
    for (const [from, to] of connections) {
      const depth = (points[from].depth + points[to].depth) / 2;
      const layer = Math.max(0, Math.min(7, Math.floor((depth + 3) / 6 * 8)));
      layers[layer].push([points[from], points[to]]);
    }
    layers.forEach((lines, layer) => {
      context.strokeStyle = `rgba(197, 230, 164, ${.12 + layer * .085})`;
      context.lineWidth = layer > 5 ? 1 : .7;
      context.beginPath();
      for (const [from, to] of lines) {
        context.moveTo(from.x, from.y);
        context.lineTo(to.x, to.y);
      }
      context.stroke();
    });

    // Three soft travelling highlights follow the surface, without flashing.
    for (let index = 0; index < 3; index += 1) {
      const point = project(centre(phase * .21 + index * TAU / 3), phase);
      const radius = size * .025;
      const glow = context.createRadialGradient(point.x, point.y, 0, point.x, point.y, radius);
      glow.addColorStop(0, 'rgba(224, 250, 199, .5)');
      glow.addColorStop(1, 'rgba(197, 230, 164, 0)');
      context.fillStyle = glow;
      context.beginPath();
      context.arc(point.x, point.y, radius, 0, TAU);
      context.fill();
      context.fillStyle = '#e0fac7';
      context.beginPath();
      context.arc(point.x, point.y, 1.7, 0, TAU);
      context.fill();
    }
  }

  function tick(time) {
    frame = null;
    if (paused || !inView || document.hidden) return;
    // Limit redraws to 30fps, including on high-refresh displays.
    if (lastTime === null) lastTime = time;
    if (time - lastTime >= 1000 / 30) {
      phase += Math.min((time - lastTime) / 1000, .1);
      lastTime = time;
      draw();
    }
    frame = requestAnimationFrame(tick);
  }

  function sync() {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    lastTime = null;
    button.textContent = paused ? 'Play' : 'Pause';
    button.setAttribute('aria-label', paused ? 'Play animation' : 'Pause animation');
    if (!paused && inView && !document.hidden) frame = requestAnimationFrame(tick);
  }

  function resize() {
    size = stage.clientWidth;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(size * ratio);
    canvas.height = Math.round(size * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    draw();
  }

  resize();
  canvas.hidden = false;
  fallback.hidden = true;
  button.hidden = false;
  button.addEventListener('click', () => { paused = !paused; sync(); });
  motionPreference.addEventListener('change', (event) => {
    if (event.matches) {
      paused = true;
      sync();
    }
  });
  document.addEventListener('visibilitychange', sync);

  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(stage);
  else window.addEventListener('resize', resize);

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      sync();
    }, { threshold: .05 }).observe(stage);
  } else {
    inView = true;
  }
  sync();
})();
