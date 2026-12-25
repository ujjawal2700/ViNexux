// Fireworks and gulal, drawn once over the page and then removed.
const between = (low, high) => low + Math.random() * (high - low), pick = list => list[Math.floor(Math.random() * list.length)];
export function playMomentCanvas(canvas, { scene, seconds, size, colors, onEnd }) {
  const ratio = Math.min(2, window.devicePixelRatio || 1), width = canvas.clientWidth, height = canvas.clientHeight, context = canvas.getContext('2d');
  canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio); context.scale(ratio, ratio);
  const zoom = { small: .7, normal: 1, large: 1.35 }[size] * Math.max(.62, Math.min(1.25, width / 1200));
  let parts = [], frame = 0, last = 0, time = 0, next = 0, side = 0;
  const burst = (x, y) => {
    const color = pick(colors), second = Math.random() > .5 ? pick(colors) : '#fff3c4', count = 64, power = between(230, 340) * zoom;
    for (let i = 0; i < count; i++) { const angle = i / count * Math.PI * 2 + between(-.05, .05), speed = power * (i % 3 ? between(.82, 1) : between(.35, .6)); parts.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, color: i % 3 ? color : second, life: between(1, 1.6), age: 0, line: i % 3 ? 2.4 : 1.8 }); }
  };
  const fireworks = dt => {
    if (time >= next && time < seconds - 1.5) { next = time + between(.24, .42); const x = width * between(.12, .88), top = height * between(.12, .46), flight = between(.5, .75); parts.push({ x, y: height + 8, vx: between(-30, 30), vy: -(height - top) / flight, rocket: flight, color: '#ffe2a0', life: flight, age: 0, line: 2.6 }); }
    context.globalCompositeOperation = 'source-over'; context.clearRect(0, 0, width, height); context.globalCompositeOperation = 'lighter';
    for (const p of [...parts]) {
      p.age += dt; p.trail ||= []; p.trail.push([p.x, p.y]); if (p.trail.length > 9) p.trail.shift();
      if (!p.rocket) { const drag = Math.exp(-dt * 2.1); p.vx *= drag; p.vy = p.vy * drag + 90 * dt; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.rocket && p.age >= p.life) burst(p.x, p.y);
      context.globalAlpha = Math.max(0, 1 - (p.rocket ? 0 : (p.age / p.life) ** 2)); context.strokeStyle = p.color; context.lineWidth = p.line * Math.max(.8, zoom); context.lineCap = 'round';
      context.beginPath(); context.moveTo(...p.trail[0]); for (const point of p.trail) context.lineTo(...point); context.lineTo(p.x, p.y); context.stroke();
    }
  };
  const puffs = scene === 'gulal' && colors.map(color => { const puff = document.createElement('canvas'); puff.width = puff.height = 128; const brush = puff.getContext('2d'), shade = brush.createRadialGradient(64, 64, 4, 64, 64, 64); shade.addColorStop(0, `${color}d9`); shade.addColorStop(.55, `${color}73`); shade.addColorStop(1, `${color}00`); brush.fillStyle = shade; brush.fillRect(0, 0, 128, 128); return puff; });
  const gulal = dt => {
    if (time >= next && time < seconds - 1.7) {
      next = time + .3; side = 1 - side; const x = side ? width + 20 : -20, y = height * between(.35, .85), index = Math.floor(Math.random() * colors.length), way = side ? -1 : 1;
      for (let i = 0; i < 26; i++) { const speck = i > 13; parts.push({ x, y, vx: way * between(.35, 1.5) * width, vy: -between(.05, .8) * height, puff: speck ? null : puffs[(index + (i % 5 === 0)) % colors.length], color: colors[index], r: speck ? between(2, 5) : between(50, 120) * zoom, life: between(1.2, 1.8), age: 0 }); }
    }
    context.clearRect(0, 0, width, height);
    for (const p of parts) {
      p.age += dt; const drag = Math.exp(-dt * 2.6), part = p.age / p.life; p.vx *= drag; p.vy = p.vy * drag + 60 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      context.globalAlpha = Math.max(0, Math.min(1, part * 8) * (1 - part) ** .8);
      if (p.puff) { const r = p.r * (.6 + part * 1.7); context.drawImage(p.puff, p.x - r, p.y - r, r * 2, r * 2); } else { context.fillStyle = p.color; context.beginPath(); context.arc(p.x, p.y, p.r, 0, 7); context.fill(); }
    }
  };
  const tick = now => {
    const dt = last ? Math.min(.05, (now - last) / 1000) : .016; last = now; time += dt;
    (scene === 'gulal' ? gulal : fireworks)(dt); parts = parts.filter(p => p.age < p.life);
    if (time >= seconds) { onEnd(); return; }
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(frame);
}
