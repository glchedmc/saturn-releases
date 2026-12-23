// The Christmas Update on the Saturn download page: refined top string lights and gentle falling snow.
// The nav toggle turns it off (remembered in localStorage).
(() => {
  const KEY = 'saturn-christmas';
  const root = document.documentElement;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let on = true;
  try { on = localStorage.getItem(KEY) !== 'off'; } catch (e) { /* ignore */ }

  const COLORS = ['#FFD76A', '#FF6B7A', '#5BE39D', '#7CD0FF'];

  function lights() {
    const host = document.getElementById('xmasLights');
    if (!host) return;
    const w = window.innerWidth;
    const span = 112;
    const n = Math.max(2, Math.ceil(w / span));
    const sw = w / n;
    let wire = '';
    let bulbs = '';
    for (let i = 0; i < n; i++) {
      const x0 = i * sw;
      wire += `M ${x0.toFixed(1)} 0 Q ${(x0 + sw / 2).toFixed(1)} 16 ${(x0 + sw).toFixed(1)} 0 `;
      for (let k = 0; k < 4; k++) {
        const t = (k + 0.5) / 4;
        const x = x0 + t * sw;
        const y = 2 * (1 - t) * t * 16;
        const c = COLORS[(i * 4 + k) % COLORS.length];
        const d = (((i * 4 + k) % 7) * 0.27).toFixed(2);
        bulbs += `<g class="xmas-bulb" style="animation-delay:${d}s">` +
          `<circle cx="${x.toFixed(1)}" cy="${(y + 5).toFixed(1)}" r="7" fill="${c}" opacity="0.18"/>` +
          `<rect x="${(x - 1).toFixed(1)}" y="${y.toFixed(1)}" width="2" height="2.2" fill="#273428"/>` +
          `<ellipse cx="${x.toFixed(1)}" cy="${(y + 5).toFixed(1)}" rx="2.4" ry="3.2" fill="${c}"/>` +
          `<ellipse cx="${(x - 0.7).toFixed(1)}" cy="${(y + 4).toFixed(1)}" rx="0.7" ry="1" fill="#fff" opacity="0.72"/></g>`;
      }
    }
    host.innerHTML = `<svg viewBox="0 0 ${w} 26" preserveAspectRatio="none" aria-hidden="true"><path d="${wire}" fill="none" stroke="rgba(42,60,46,0.75)" stroke-width="1.3"/>${bulbs}</svg>`;
  }

  // Soft falling snow -----------------------------------------------------------
  const canvas = document.getElementById('xmasSnow');
  const ctx = canvas && canvas.getContext('2d');
  let raf = 0, W = 0, H = 0;
  const flakes = Array.from({ length: 68 }, (_, i) => {
    const layer = i % 3;
    return {
      x: Math.random(), y: Math.random(), layer,
      r: [0.9, 1.45, 2.1][layer] + Math.random() * 0.45,
      v: [0.018, 0.032, 0.052][layer] * (0.8 + Math.random() * 0.4),
      sway: 6 + Math.random() * 14, phase: Math.random() * Math.PI * 2, freq: 0.35 + Math.random() * 0.5,
      a: [0.28, 0.46, 0.68][layer],
    };
  });
  function resize() {
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  let last = performance.now();
  function draw(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    ctx.clearRect(0, 0, W, H);
    const t = now / 1000;
    for (const f of flakes) {
      if (!reduced) {
        f.y += f.v * dt;
        if (f.y > 1.03) { f.y = -0.03; f.x = Math.random(); }
      }
      const x = f.x * W + Math.sin(t * f.freq + f.phase) * f.sway;
      const y = f.y * H;
      ctx.globalAlpha = f.a;
      ctx.fillStyle = f.layer === 0 ? '#cfe8ff' : '#ffffff';
      ctx.beginPath();
      ctx.arc(x, y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (!reduced && on) raf = requestAnimationFrame(draw);
  }
  function startSnow() {
    cancelAnimationFrame(raf);
    if (!ctx || !on) return;
    resize();
    last = performance.now();
    draw(last);
  }

  function apply() {
    root.classList.toggle('xmas-off', !on);
    const btn = document.getElementById('xmasToggle');
    if (btn) {
      btn.setAttribute('aria-pressed', String(on));
      btn.title = on ? 'Turn Christmas lights and snow off' : 'Turn Christmas lights and snow on';
    }
    if (on) { lights(); startSnow(); } else { cancelAnimationFrame(raf); if (ctx) ctx.clearRect(0, 0, W, H); }
  }

  apply();
  const btn = document.getElementById('xmasToggle');
  if (btn) btn.addEventListener('click', () => {
    on = !on;
    try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch (e) { /* ignore */ }
    apply();
  });
  window.addEventListener('resize', () => { if (on) { lights(); resize(); if (reduced) draw(performance.now()); } });
})();
