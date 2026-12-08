// Draws a computed frame on a canvas (SPEC-002 §3.2, §3.3 step 6). Only vector shapes, paths, text
// and particles (BR-PLAYER-1). A layer that throws is skipped for that frame, and its error is
// logged once (BR-PLAYER-3).
import { FONTS } from '../lib/anim/normalize.js';

const FALLBACK = 'system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
const logged = new Set();
const paths = new Map(); // path data → Path2D, so a path isn't parsed every frame

function background(ctx, frame) {
  const { width: w, height: h, bg } = frame;
  if (bg.colors.length === 1) {
    ctx.fillStyle = bg.colors[0];
  } else {
    // CSS angle convention: 0 = bottom → top, 90 = left → right, 180 = top → bottom.
    const a = (bg.angle * Math.PI) / 180;
    const dx = Math.sin(a);
    const dy = -Math.cos(a);
    const half = (Math.abs(w * dx) + Math.abs(h * dy)) / 2;
    const g = ctx.createLinearGradient(w / 2 - dx * half, h / 2 - dy * half, w / 2 + dx * half, h / 2 + dy * half);
    bg.colors.forEach((c, i) => g.addColorStop(i / (bg.colors.length - 1), c));
    ctx.fillStyle = g;
  }
  ctx.fillRect(0, 0, w, h);
}

function paint(ctx, s, k, scale = 1) {
  if (s.fill) { ctx.fillStyle = s.fill; ctx.fill(); }
  if (s.stroke && s.lineWidth > 0) {
    ctx.strokeStyle = s.stroke;
    ctx.lineWidth = (s.lineWidth * k) / scale;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();
  }
}

function drawShape(ctx, s, frame, k) {
  const { width: W, height: H, short } = frame;
  ctx.beginPath();
  switch (s.type) {
    case 'rect': {
      const w = (s.w / 100) * W;
      const h = (s.h / 100) * H;
      const rad = Math.min(s.radius * k, Math.abs(w) / 2, Math.abs(h) / 2);
      if (rad > 0) ctx.roundRect(-w / 2, -h / 2, w, h, rad);
      else ctx.rect(-w / 2, -h / 2, w, h);
      return paint(ctx, s, k);
    }
    case 'circle':
      ctx.arc(0, 0, Math.abs((s.r / 100) * short), 0, Math.PI * 2);
      return paint(ctx, s, k);
    case 'ellipse':
      ctx.ellipse(0, 0, Math.abs((s.w / 200) * W), Math.abs((s.h / 200) * H), 0, 0, Math.PI * 2);
      return paint(ctx, s, k);
    case 'star': {
      const outer = (s.r / 100) * short;
      const inner = outer * 0.45;
      for (let i = 0; i < s.points * 2; i += 1) {
        const rad = i % 2 ? inner : outer;
        const a = (i * Math.PI) / s.points - Math.PI / 2;
        ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath();
      return paint(ctx, s, k);
    }
    case 'polygon': {
      const unit = (s.size / 100) * short;
      for (const [x, y] of s.pts) ctx.lineTo(x * unit, y * unit);
      ctx.closePath();
      return paint(ctx, s, k);
    }
    case 'path': {
      let p = paths.get(s.d);
      if (!p) { p = new Path2D(s.d); paths.set(s.d, p); }
      const box = ((s.size / 100) * short) / 100;
      ctx.scale(box, box);
      ctx.translate(-50, -50);
      if (s.fill) { ctx.fillStyle = s.fill; ctx.fill(p); }
      if (s.stroke && s.lineWidth > 0) {
        ctx.strokeStyle = s.stroke;
        ctx.lineWidth = (s.lineWidth * k) / box;
        ctx.lineJoin = 'round';
        ctx.stroke(p);
      }
      return undefined;
    }
    case 'line': {
      const half = ((s.size / 100) * short) / 2;
      ctx.moveTo(-half, 0);
      ctx.lineTo(half, 0);
      return paint(ctx, { ...s, fill: null }, k);
    }
    case 'text': {
      const px = (s.size / 100) * short;
      const family = `"${FONTS[s.font]}", ${FALLBACK}`;
      ctx.font = `${s.weight ?? ''} ${px}px ${family}`.trim();
      ctx.textAlign = s.align;
      ctx.textBaseline = 'middle';
      const lines = s.text.split('\n');
      const lh = px * 1.15;
      lines.forEach((line, i) => {
        const y = (i - (lines.length - 1) / 2) * lh;
        if (s.fill) { ctx.fillStyle = s.fill; ctx.fillText(line, 0, y); }
        if (s.stroke && s.lineWidth > 0) { ctx.strokeStyle = s.stroke; ctx.lineWidth = s.lineWidth * k; ctx.strokeText(line, 0, y); }
      });
      return undefined;
    }
    default:
      return undefined;
  }
}

function drawParticles(ctx, s, frame, k) {
  const { width: W, height: H, short } = frame;
  const r = Math.max(0.5, s.dot * short * 0.006);
  ctx.fillStyle = s.color;
  if (s.glow) { ctx.shadowBlur = s.glow * k; ctx.shadowColor = s.color; }
  for (const p of s.particles) {
    if (p.alpha <= 0) continue;
    ctx.globalAlpha = s.opacity * p.alpha;
    ctx.beginPath();
    ctx.arc((p.x / 100) * W, (p.y / 100) * H, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Draws `frame` (from frameAt) onto a canvas context sized to the frame. */
export function drawFrame(ctx, frame) {
  const { width: W, height: H, camera } = frame;
  const k = frame.short / 720; // "px at a 720 px short side" → actual px
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  background(ctx, frame);
  ctx.translate(W / 2, H / 2);
  ctx.scale(camera.scale, camera.scale);
  ctx.translate((-camera.x / 100) * W, (-camera.y / 100) * H);
  for (const s of frame.layers) {
    ctx.save();
    try {
      ctx.globalAlpha = s.opacity;
      if (s.type === 'particles') {
        drawParticles(ctx, s, frame, k);
      } else {
        if (s.glow) { ctx.shadowBlur = s.glow * k * camera.scale; ctx.shadowColor = s.fill || s.stroke || '#ffffff'; }
        ctx.translate((s.x / 100) * W, (s.y / 100) * H);
        ctx.rotate((s.rotate * Math.PI) / 180);
        ctx.scale(s.scale, s.scale);
        drawShape(ctx, s, frame, k);
      }
    } catch (err) {
      if (!logged.has(s.index)) {
        logged.add(s.index);
        console.error(`Animation layer ${s.index} (${s.type}) could not be drawn and is skipped:`, err);
      }
    } finally {
      ctx.restore();
    }
  }
  ctx.restore();
}

/** Forget which layers have logged errors (a new spec starts fresh). */
export function resetDrawLog() {
  logged.clear();
}
