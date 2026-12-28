(() => {
  'use strict';

  // --- Interactive 6-band L/R Equalizer Canvas ---
  const eqCanvas = document.getElementById('eqCanvas');
  const eqFlatBtn = document.getElementById('eqFlatBtn');
  const eqEnhancedBtn = document.getElementById('eqEnhancedBtn');
  const eqStatusLabel = document.getElementById('eqStatusLabel');

  const FREQS = ['500', '1k', '2k', '3k', '4k', '6k'];
  const DB_MIN = -6;
  const DB_MAX = 12;

  const PRESETS = {
    flat: {
      left: [0, 0, 0, 0, 0, 0],
      right: [0, 0, 0, 0, 0, 0],
      label: 'Без коррекции (0 дБ)',
    },
    enhanced: {
      left: [0.5, 1.5, 4.5, 6.2, 5.4, 3.8],
      right: [0.8, 2.2, 5.8, 8.4, 7.6, 5.5],
      label: 'Усиление согласных 2–6 кГц',
    },
  };

  let currentLeft = [...PRESETS.enhanced.left];
  let currentRight = [...PRESETS.enhanced.right];
  let targetLeft = [...PRESETS.enhanced.left];
  let targetRight = [...PRESETS.enhanced.right];
  let animationFrameId = null;

  const prefersReducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function drawEq() {
    if (!eqCanvas) return;
    const ctx = eqCanvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = eqCanvas.getBoundingClientRect();
    const width = Math.max(rect.width, 280);
    const height = Math.max(rect.height, 180);

    if (eqCanvas.width !== Math.round(width * dpr) || eqCanvas.height !== Math.round(height * dpr)) {
      eqCanvas.width = Math.round(width * dpr);
      eqCanvas.height = Math.round(height * dpr);
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const padLeft = 42;
    const padRight = 22;
    const padTop = 20;
    const padBottom = 32;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;

    const toX = (i) => padLeft + (i / (FREQS.length - 1)) * plotW;
    const toY = (db) => padTop + ((DB_MAX - db) / (DB_MAX - DB_MIN)) * plotH;

    // Subtle consonant clarity zone highlight (2k - 6k Hz)
    const zoneStartX = toX(2);
    const zoneGrad = ctx.createLinearGradient(zoneStartX, 0, width - padRight, 0);
    zoneGrad.addColorStop(0, 'rgba(56, 189, 248, 0.03)');
    zoneGrad.addColorStop(0.5, 'rgba(56, 189, 248, 0.08)');
    zoneGrad.addColorStop(1, 'rgba(129, 140, 248, 0.07)');
    ctx.fillStyle = zoneGrad;
    ctx.fillRect(zoneStartX, padTop, width - padRight - zoneStartX, plotH);

    // Horizontal dB grid lines
    ctx.font = '11px "JetBrains Mono", ui-monospace, monospace';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'right';

    const dbTicks = [-6, 0, 6, 12];
    for (const db of dbTicks) {
      const y = toY(db);
      ctx.beginPath();
      ctx.moveTo(padLeft, y);
      ctx.lineTo(width - padRight, y);
      ctx.strokeStyle = db === 0 ? 'rgba(148, 163, 184, 0.36)' : 'rgba(148, 163, 184, 0.12)';
      ctx.lineWidth = db === 0 ? 1.2 : 1;
      if (db === 0) {
        ctx.setLineDash([4, 4]);
      } else {
        ctx.setLineDash([]);
      }
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = db === 0 ? '#cbd5e1' : '#64748b';
      const text = db > 0 ? `+${db}` : `${db}`;
      ctx.fillText(text, padLeft - 8, y);
    }

    // Vertical frequency grid lines
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let i = 0; i < FREQS.length; i += 1) {
      const x = toX(i);
      ctx.beginPath();
      ctx.moveTo(x, padTop);
      ctx.lineTo(x, height - padBottom);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.09)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = i >= 2 ? '#94a3b8' : '#64748b';
      ctx.fillText(FREQS[i], x, height - padBottom + 9);
    }

    // Draw smooth channel curve using cubic Catmull-Rom approximation
    function traceSmoothCurve(values) {
      const pts = values.map((v, i) => ({ x: toX(i), y: toY(v) }));
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 0; i < pts.length - 1; i += 1) {
        const p0 = pts[Math.max(0, i - 1)];
        const p1 = pts[i];
        const p2 = pts[i + 1];
        const p3 = pts[Math.min(pts.length - 1, i + 2)];
        const cp1x = p1.x + (p2.x - p0.x) / 6;
        const cp1y = p1.y + (p2.y - p0.y) / 6;
        const cp2x = p2.x - (p3.x - p1.x) / 6;
        const cp2y = p2.y - (p3.y - p1.y) / 6;
        ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, p2.x, p2.y);
      }
      return pts;
    }

    function drawChannel(values, strokeColor, fillTopColor, fillBottomColor) {
      const pts = traceSmoothCurve(values);
      const baselineY = toY(0);

      // Soft area fill toward 0 dB line
      ctx.lineTo(pts[pts.length - 1].x, baselineY);
      ctx.lineTo(pts[0].x, baselineY);
      ctx.closePath();
      const fillGrad = ctx.createLinearGradient(0, padTop, 0, baselineY);
      fillGrad.addColorStop(0, fillTopColor);
      fillGrad.addColorStop(1, fillBottomColor);
      ctx.fillStyle = fillGrad;
      ctx.fill();

      // Main stroke
      traceSmoothCurve(values);
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 2.6;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke();

      // Band nodes
      for (const pt of pts) {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2);
        ctx.fillStyle = '#0b101d';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = strokeColor;
        ctx.stroke();
      }
    }

    // Right channel first, then Left on top
    drawChannel(
      currentRight,
      '#818cf8',
      'rgba(129, 140, 248, 0.22)',
      'rgba(129, 140, 248, 0.01)'
    );
    drawChannel(
      currentLeft,
      '#38bdf8',
      'rgba(56, 189, 248, 0.22)',
      'rgba(56, 189, 248, 0.01)'
    );
  }

  function animateEq() {
    let settled = true;
    const ease = prefersReducedMotion ? 1 : 0.16;

    for (let i = 0; i < FREQS.length; i += 1) {
      const dL = targetLeft[i] - currentLeft[i];
      const dR = targetRight[i] - currentRight[i];

      if (Math.abs(dL) > 0.02) {
        currentLeft[i] += dL * ease;
        settled = false;
      } else {
        currentLeft[i] = targetLeft[i];
      }

      if (Math.abs(dR) > 0.02) {
        currentRight[i] += dR * ease;
        settled = false;
      } else {
        currentRight[i] = targetRight[i];
      }
    }

    drawEq();

    if (!settled) {
      animationFrameId = window.requestAnimationFrame(animateEq);
    } else {
      animationFrameId = null;
    }
  }

  function setEqMode(mode) {
    const preset = PRESETS[mode];
    if (!preset) return;

    targetLeft = [...preset.left];
    targetRight = [...preset.right];

    if (eqFlatBtn && eqEnhancedBtn) {
      const isEnhanced = mode === 'enhanced';
      eqFlatBtn.classList.toggle('is-active', !isEnhanced);
      eqFlatBtn.setAttribute('aria-pressed', String(!isEnhanced));
      eqEnhancedBtn.classList.toggle('is-active', isEnhanced);
      eqEnhancedBtn.setAttribute('aria-pressed', String(isEnhanced));
    }

    if (eqStatusLabel) {
      eqStatusLabel.textContent = preset.label;
    }

    if (animationFrameId === null) {
      animationFrameId = window.requestAnimationFrame(animateEq);
    }
  }

  if (eqFlatBtn && eqEnhancedBtn) {
    eqFlatBtn.addEventListener('click', () => setEqMode('flat'));
    eqEnhancedBtn.addEventListener('click', () => setEqMode('enhanced'));
  }

  if (eqCanvas) {
    drawEq();
    let resizeTimer = null;
    window.addEventListener('resize', () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(drawEq, 80);
    });
  }

  // --- Screenshot Lightbox ---
  const lightbox = document.getElementById('lightbox');
  const lightboxBackdrop = document.getElementById('lightboxBackdrop');
  const lightboxImage = document.getElementById('lightboxImage');
  const lightboxCaption = document.getElementById('lightboxCaption');
  const lightboxClose = document.getElementById('lightboxClose');
  const lightboxPrev = document.getElementById('lightboxPrev');
  const lightboxNext = document.getElementById('lightboxNext');

  const galleryGroups = Array.from(document.querySelectorAll('.gallery-grid'));
  let activeGroupItems = [];
  let activeIndex = -1;
  let lastFocusedEl = null;

  function renderLightboxItem(index) {
    if (!activeGroupItems.length || !lightboxImage || !lightboxCaption) return;
    const total = activeGroupItems.length;
    activeIndex = ((index % total) + total) % total;
    const item = activeGroupItems[activeIndex];
    const src = item.dataset.src || '';
    const caption = item.dataset.caption || '';

    lightboxImage.src = src;
    lightboxImage.alt = caption;
    lightboxCaption.textContent = `${caption} (${activeIndex + 1} / ${total})`;
  }

  function openLightbox(items, index) {
    if (!lightbox) return;
    activeGroupItems = items;
    lastFocusedEl = document.activeElement;
    renderLightboxItem(index);
    lightbox.hidden = false;
    document.body.classList.add('lightbox-open');
    if (lightboxClose) lightboxClose.focus();
  }

  function closeLightbox() {
    if (!lightbox || lightbox.hidden) return;
    lightbox.hidden = true;
    document.body.classList.remove('lightbox-open');
    if (lightboxImage) lightboxImage.src = '';
    if (lastFocusedEl && typeof lastFocusedEl.focus === 'function') {
      lastFocusedEl.focus();
    }
  }

  galleryGroups.forEach((group) => {
    const items = Array.from(group.querySelectorAll('.gallery-item'));
    items.forEach((item, index) => {
      item.addEventListener('click', () => openLightbox(items, index));
    });
  });

  if (lightboxClose) lightboxClose.addEventListener('click', closeLightbox);
  if (lightboxBackdrop) lightboxBackdrop.addEventListener('click', closeLightbox);
  if (lightboxPrev) {
    lightboxPrev.addEventListener('click', () => renderLightboxItem(activeIndex - 1));
  }
  if (lightboxNext) {
    lightboxNext.addEventListener('click', () => renderLightboxItem(activeIndex + 1));
  }

  document.addEventListener('keydown', (event) => {
    if (!lightbox || lightbox.hidden) return;
    if (event.key === 'Escape') {
      closeLightbox();
    } else if (event.key === 'ArrowLeft') {
      renderLightboxItem(activeIndex - 1);
    } else if (event.key === 'ArrowRight') {
      renderLightboxItem(activeIndex + 1);
    }
  });
})();
