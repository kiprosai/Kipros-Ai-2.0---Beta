/**
 * Kipros AI 2.0-Free — Particle Background System
 * =================================================
 * Canvas-based particle network animation.
 * Connected nodes drift and form a neural-net aesthetic.
 * Author: topr4kdev
 */

(function () {
  const canvas = document.getElementById('particleCanvas');
  if (!canvas) return;

  const ctx    = canvas.getContext('2d');
  let W, H, particles, animId, enabled = true;

  const CONFIG = {
    count:       60,
    maxDist:     140,
    speed:       0.25,
    radius:      1.8,
    colorA:      [99, 102, 241],   // indigo
    colorB:      [139, 92, 246],   // violet
    colorC:      [6, 182, 212],    // cyan
    lineOpacity: 0.12,
    dotOpacity:  0.5,
  };

  // ── Particle ──────────────────────────────────────────────────
  class Particle {
    constructor() { this.reset(true); }

    reset(initial = false) {
      this.x  = Math.random() * W;
      this.y  = Math.random() * H;
      this.vx = (Math.random() - 0.5) * CONFIG.speed;
      this.vy = (Math.random() - 0.5) * CONFIG.speed;
      this.r  = CONFIG.radius * (0.5 + Math.random() * 0.8);

      // Pick a color
      const colors = [CONFIG.colorA, CONFIG.colorB, CONFIG.colorC];
      this.color   = colors[Math.floor(Math.random() * colors.length)];
      this.alpha   = 0.3 + Math.random() * CONFIG.dotOpacity;
    }

    update() {
      this.x += this.vx;
      this.y += this.vy;

      // Wrap edges with fade (teleport to opposite side)
      if (this.x < -10) this.x = W + 10;
      if (this.x > W + 10) this.x = -10;
      if (this.y < -10) this.y = H + 10;
      if (this.y > H + 10) this.y = -10;
    }

    draw() {
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${this.color.join(',')}, ${this.alpha})`;
      ctx.fill();
    }
  }

  // ── Init ──────────────────────────────────────────────────────
  function resize() {
    W = canvas.width  = window.innerWidth;
    H = canvas.height = window.innerHeight;
  }

  function init() {
    resize();
    particles = Array.from({ length: CONFIG.count }, () => new Particle());
  }

  // ── Draw ──────────────────────────────────────────────────────
  function draw() {
    ctx.clearRect(0, 0, W, H);

    if (!enabled) { animId = requestAnimationFrame(draw); return; }

    // Update and draw particles
    for (const p of particles) {
      p.update();
      p.draw();
    }

    // Draw connections
    for (let i = 0; i < particles.length; i++) {
      for (let j = i + 1; j < particles.length; j++) {
        const a = particles[i];
        const b = particles[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < CONFIG.maxDist) {
          const alpha = (1 - dist / CONFIG.maxDist) * CONFIG.lineOpacity;

          // Interpolate color between the two particles
          const r = Math.round((a.color[0] + b.color[0]) / 2);
          const g = Math.round((a.color[1] + b.color[1]) / 2);
          const bv = Math.round((a.color[2] + b.color[2]) / 2);

          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.strokeStyle = `rgba(${r},${g},${bv},${alpha})`;
          ctx.lineWidth   = 0.8;
          ctx.stroke();
        }
      }
    }

    animId = requestAnimationFrame(draw);
  }

  // ── Public API ─────────────────────────────────────────────────
  window.KiprosParticles = {
    enable:  () => { enabled = true; },
    disable: () => { enabled = false; },
    toggle:  () => { enabled = !enabled; },
    resize,
  };

  // ── Lifecycle ──────────────────────────────────────────────────
  window.addEventListener('resize', resize);

  // Pause when tab is hidden (save CPU)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      cancelAnimationFrame(animId);
    } else {
      draw();
    }
  });

  // Integrate with settings toggle
  document.addEventListener('DOMContentLoaded', () => {
    const toggle = document.getElementById('particleToggle');
    if (toggle) {
      toggle.addEventListener('click', () => {
        const isActive = toggle.classList.contains('active');
        canvas.style.display = isActive ? 'block' : 'none';
        window.KiprosParticles[isActive ? 'enable' : 'disable']();
      });
    }
  });

  init();
  draw();
})();
