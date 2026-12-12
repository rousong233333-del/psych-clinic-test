// 3x 高清 Canvas 6 维破框精神状态监测雷达图渲染器

const PALETTE = {
  gridStroke: 'rgba(15, 118, 110, 0.22)',
  outerRingStroke: 'rgba(15, 118, 110, 0.50)',
  overflowRingStroke: 'rgba(225, 29, 72, 0.45)',
  axisStroke: 'rgba(15, 118, 110, 0.25)',
  fillStart: 'rgba(13, 148, 136, 0.30)',
  fillEnd: 'rgba(225, 29, 72, 0.28)',
  lineStroke: '#0f766e',
  dotFill: '#0f766e',
  dotStroke: '#ffffff',
  overflowDotFill: '#e11d48',
  overflowGlow: 'rgba(225, 29, 72, 0.30)',
  labelColor: '#134e4a',
  scoreColor: '#0f766e',
  overflowLabelBg: '#e11d48',
  overflowLabelText: '#ffffff'
};

function drawRoundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function renderRadarDataUrl(dims) {
  const safeDims = Array.isArray(dims) && dims.length >= 3 ? dims.slice(0, 8) : [];
  const count = safeDims.length || 6;

  const logicalW = 356;
  const logicalH = 292;
  const dpr = 3;

  const canvas = document.createElement('canvas');
  canvas.width = logicalW * dpr;
  canvas.height = logicalH * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);

  const cx = logicalW / 2;
  const cy = logicalH / 2 + 2;
  const baseRadius = 76;
  const overflowRadius = baseRadius * 1.25;
  const hasAnyOverflow = safeDims.some((d) => d.isOverflow || d.percent > 100);
  const angles = Array.from({ length: count }, (_, i) => -Math.PI / 2 + (Math.PI * 2 * i) / count);

  ctx.save();
  ctx.beginPath();
  angles.forEach((ang, i) => {
    const x = cx + Math.cos(ang) * overflowRadius;
    const y = cy + Math.sin(ang) * overflowRadius;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.setLineDash([4, 4]);
  ctx.strokeStyle = hasAnyOverflow ? PALETTE.overflowRingStroke : PALETTE.gridStroke;
  ctx.lineWidth = hasAnyOverflow ? 1.25 : 0.9;
  ctx.stroke();
  ctx.restore();

  for (let level = 1; level <= 4; level++) {
    const r = (baseRadius * level) / 4;
    ctx.beginPath();
    angles.forEach((ang, i) => {
      const x = cx + Math.cos(ang) * r;
      const y = cy + Math.sin(ang) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.strokeStyle = level === 4 ? PALETTE.outerRingStroke : PALETTE.gridStroke;
    ctx.lineWidth = level === 4 ? 1.6 : 1;
    ctx.stroke();
  }

  ctx.beginPath();
  angles.forEach((ang) => {
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(ang) * overflowRadius, cy + Math.sin(ang) * overflowRadius);
  });
  ctx.strokeStyle = PALETTE.axisStroke;
  ctx.lineWidth = 1;
  ctx.stroke();

  const points = angles.map((ang, i) => {
    const d = safeDims[i] || { label: `维度${i + 1}`, percent: 0, value: 0, max: 100, isOverflow: false };
    const pct = Number(d.percent) || 0;
    const ratio = pct <= 100 ? Math.max(0.14, pct / 100) : 1.08 + Math.min(1, (pct - 100) / 55) * 0.17;
    return {
      x: cx + Math.cos(ang) * baseRadius * ratio,
      y: cy + Math.sin(ang) * baseRadius * ratio,
      angle: ang,
      dim: d,
      isOverflow: Boolean(d.isOverflow || pct > 100)
    };
  });

  const grad = ctx.createLinearGradient(cx - overflowRadius, cy - overflowRadius, cx + overflowRadius, cy + overflowRadius);
  grad.addColorStop(0, PALETTE.fillStart);
  grad.addColorStop(1, PALETTE.fillEnd);

  ctx.beginPath();
  points.forEach((p, i) => {
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = hasAnyOverflow ? PALETTE.overflowDotFill : PALETTE.lineStroke;
  ctx.lineWidth = 2.3;
  ctx.stroke();

  for (const p of points) {
    if (p.isOverflow) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 10, 0, Math.PI * 2);
      ctx.fillStyle = PALETTE.overflowGlow;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(p.x, p.y, 5.2, 0, Math.PI * 2);
      ctx.fillStyle = PALETTE.overflowDotFill;
      ctx.fill();
      ctx.strokeStyle = PALETTE.dotStroke;
      ctx.lineWidth = 1.8;
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.8, 0, Math.PI * 2);
      ctx.fillStyle = PALETTE.dotFill;
      ctx.fill();
      ctx.strokeStyle = PALETTE.dotStroke;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  const fontStack = '"PingFang SC", "Microsoft YaHei", "Segoe UI", sans-serif';
  const labelRadius = overflowRadius + 16;

  points.forEach((p) => {
    const cos = Math.cos(p.angle);
    const sin = Math.sin(p.angle);
    let lx = cx + cos * labelRadius;
    let ly = cy + sin * labelRadius;

    let align = 'center';
    if (cos > 0.25) {
      align = 'left';
      lx = cx + cos * (overflowRadius + 11);
    } else if (cos < -0.25) {
      align = 'right';
      lx = cx + cos * (overflowRadius + 11);
    }

    if (sin < -0.85) ly -= 8;
    else if (sin > 0.85) ly += 4;
    else ly -= 5;

    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.font = `800 11.5px ${fontStack}`;
    ctx.fillStyle = PALETTE.labelColor;
    ctx.fillText(p.dim.label, lx, ly);

    if (p.isOverflow) {
      const badgeText = `爆表 ${p.dim.percent}%`;
      ctx.font = `900 9.5px ${fontStack}`;
      const tw = ctx.measureText(badgeText).width;
      const bw = tw + 10;
      const bh = 15;
      let bx = lx - bw / 2;
      if (align === 'left') bx = lx;
      else if (align === 'right') bx = lx - bw;
      const by = ly + 8;

      drawRoundRect(ctx, bx, by, bw, bh, 7.5);
      ctx.fillStyle = PALETTE.overflowLabelBg;
      ctx.fill();

      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.overflowLabelText;
      ctx.fillText(badgeText, bx + bw / 2, by + bh / 2 + 0.5);
    } else {
      ctx.font = `800 10.5px ${fontStack}`;
      ctx.fillStyle = PALETTE.scoreColor;
      ctx.fillText(`${p.dim.percent}%`, lx, ly + 14);
    }
  });

  return canvas.toDataURL('image/png');
}
