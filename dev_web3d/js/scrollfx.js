'use strict';

/* ============================================================
   全局滚动增强
   - 鼠标按住可滚动区域空白处拖动滚动
   - 到达上下 / 左右边界后继续拖动会橡皮筋回弹
   - 不拦截按钮、输入框、物品拖拽等交互控件
   ============================================================ */

(function () {
  const INTERACTIVE = [
    'button', 'a', 'input', 'textarea', 'select', 'option', 'label',
    '[contenteditable="true"]', '[draggable="true"]', '[data-no-scroll-drag]',
    '.stash-item', '.inv-item', '.iw-card', '.weapon-card', '.load-row', '.slot', '.gadget-slot',
    '.stash-drop', '.stash-drag-ghost', '.weapon-drag-ghost', '.chip', '.lchip',
    '.tech-node', 'canvas'
  ].join(',');
  const EDGE = 96;
  const RESIST = 0.52;
  const BAR_EASE = 'cubic-bezier(.16,1,.3,1)';
  let drag = null;
  let suppressClickUntil = 0;
  let barV = null, barH = null, barEl = null, barTimer = 0;

  function overflowKind(el, axis) {
    const s = getComputedStyle(el);
    const v = axis === 'y' ? s.overflowY : s.overflowX;
    return /(auto|scroll|overlay)/.test(v);
  }

  function findScrollable(node) {
    while (node && node !== document.body && node !== document.documentElement) {
      if (node.nodeType === 1) {
        const canY = overflowKind(node, 'y') && node.scrollHeight > node.clientHeight + 2;
        const canX = overflowKind(node, 'x') && node.scrollWidth > node.clientWidth + 2;
        if (canY || canX) return { el: node, canY: canY, canX: canX };
      }
      node = node.parentElement;
    }
    return null;
  }

  function applyOver(el, x, y) {
    if (Math.abs(x) < 0.5 && Math.abs(y) < 0.5) {
      el.classList.add('scroll-returning');
      el.style.setProperty('--so-x', '0px');
      el.style.setProperty('--so-y', '0px');
      return;
    }
    el.classList.add('scroll-overscroll');
    el.classList.remove('scroll-returning');
    el.style.setProperty('--so-x', x.toFixed(1) + 'px');
    el.style.setProperty('--so-y', y.toFixed(1) + 'px');
  }

  function clearOver(el) {
    if (!el) return;
    clearTimeout(el.__scrollReturnTimer);
    el.classList.remove('scroll-overscroll', 'scroll-returning');
    el.style.removeProperty('--so-x');
    el.style.removeProperty('--so-y');
  }

  function ensureBars() {
    if (barV && barH) return;
    barV = document.createElement('div');
    barV.className = 'scroll-drag-bar scroll-drag-bar-v hidden';
    barH = document.createElement('div');
    barH.className = 'scroll-drag-bar scroll-drag-bar-h hidden';
    document.body.appendChild(barV);
    document.body.appendChild(barH);
  }

  function overValue(el, axis) {
    const v = parseFloat(el.style.getPropertyValue(axis === 'y' ? '--so-y' : '--so-x'));
    return isFinite(v) ? v : 0;
  }

  /* 自定义拖拽滚动指示条：跟随 scrollTop / scrollLeft，并在边界回弹时同步拉伸。 */
  function syncBars(el, animate) {
    if (!barV || !barH) return;
    const rect = el.getBoundingClientRect();
    const canY = overflowKind(el, 'y') && el.scrollHeight > el.clientHeight + 2;
    const canX = overflowKind(el, 'x') && el.scrollWidth > el.clientWidth + 2;
    const overY = overValue(el, 'y');
    const overX = overValue(el, 'x');
    const motion = animate
      ? 'top .22s ' + BAR_EASE + ', left .22s ' + BAR_EASE +
        ', height .22s ' + BAR_EASE + ', width .22s ' + BAR_EASE
      : 'none';

    barV.classList.toggle('hidden', !canY);
    barH.classList.toggle('hidden', !canX);

    if (canY) {
      const trackTop = rect.top + 2;
      const trackH = Math.max(8, rect.height - 4);
      const thumbBase = Math.max(24, trackH * el.clientHeight / Math.max(1, el.scrollHeight));
      const maxScroll = Math.max(1, el.scrollHeight - el.clientHeight);
      const progress = Math.max(0, Math.min(1, el.scrollTop / maxScroll));
      let h = thumbBase;
      let y = trackTop + (trackH - thumbBase) * progress;
      /* 只改变上下长度：过度拖拽时滚动条缩短，且保持原位不上下移动。 */
      if (overY > 0) {
        h = Math.max(18, thumbBase - Math.min(thumbBase * 0.5, overY * 0.8));
        y = trackTop;
      } else if (overY < 0) {
        h = Math.max(18, thumbBase - Math.min(thumbBase * 0.5, -overY * 0.8));
        /* 底部过度拖拽：滚动条下沿贴住轨道底边，只向上缩短。 */
        y = trackTop + trackH - h;
      }
      barV.style.transition = motion;
      barV.style.left = (rect.right - 8) + 'px';
      barV.style.top = y.toFixed(1) + 'px';
      barV.style.width = '6px';
      barV.style.height = Math.max(12, h).toFixed(1) + 'px';
    }

    if (canX) {
      const trackLeft = rect.left + 2;
      const trackW = Math.max(8, rect.width - 4);
      const thumbBase = Math.max(24, trackW * el.clientWidth / Math.max(1, el.scrollWidth));
      const maxScroll = Math.max(1, el.scrollWidth - el.clientWidth);
      const progress = Math.max(0, Math.min(1, el.scrollLeft / maxScroll));
      let w = thumbBase;
      let x = trackLeft + (trackW - thumbBase) * progress;
      if (overX > 0) {
        w = Math.max(18, thumbBase - Math.min(thumbBase * 0.5, overX * 0.8));
        x = trackLeft;
      } else if (overX < 0) {
        w = Math.max(18, thumbBase - Math.min(thumbBase * 0.5, -overX * 0.8));
        x = trackLeft + trackW - w;
      }
      barH.style.transition = motion;
      barH.style.left = x.toFixed(1) + 'px';
      barH.style.top = (rect.bottom - 8) + 'px';
      barH.style.height = '6px';
      barH.style.width = Math.max(12, w).toFixed(1) + 'px';
    }
  }

  function showBars(el) {
    ensureBars();
    clearTimeout(barTimer);
    if (barEl && barEl !== el) barEl.classList.remove('scroll-drag-native-off');
    barEl = el;
    el.classList.add('scroll-drag-native-off');
    barV.style.transition = 'none';
    barH.style.transition = 'none';
    syncBars(el, false);
  }

  function finishBars(el, animate) {
    if (!barV || !barH) return;
    barV.style.transition = animate ? 'top .22s ' + BAR_EASE + ', height .22s ' + BAR_EASE : 'none';
    barH.style.transition = animate ? 'left .22s ' + BAR_EASE + ', width .22s ' + BAR_EASE : 'none';
    syncBars(el, animate);
    clearTimeout(barTimer);
    barTimer = setTimeout(function () {
      barV.classList.add('hidden');
      barH.classList.add('hidden');
      if (barEl) barEl.classList.remove('scroll-drag-native-off');
      barEl = null;
    }, 260);
  }

  function onMove(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 5) return;
    if (!drag.moved) {
      drag.moved = true;
      document.body.classList.add('scroll-dragging');
      showBars(drag.el);
    }
    e.preventDefault();

    const el = drag.el;
    const maxTop = Math.max(0, el.scrollHeight - el.clientHeight);
    const maxLeft = Math.max(0, el.scrollWidth - el.clientWidth);
    let top = drag.top - dy;
    let left = drag.left - dx;
    let overY = 0;
    let overX = 0;

    if (drag.canY) {
      if (top < 0) {
        overY = Math.min(EDGE, -top * RESIST);
        top = 0;
      } else if (top > maxTop) {
        overY = Math.max(-EDGE, -(top - maxTop) * RESIST);
        top = maxTop;
      }
    } else {
      top = drag.top;
    }

    if (drag.canX) {
      if (left < 0) {
        overX = Math.min(EDGE, -left * RESIST);
        left = 0;
      } else if (left > maxLeft) {
        overX = Math.max(-EDGE, -(left - maxLeft) * RESIST);
        left = maxLeft;
      }
    } else {
      left = drag.left;
    }

    if (drag.canY) el.scrollTop = top;
    if (drag.canX) el.scrollLeft = left;
    applyOver(el, overX, overY);
    syncBars(el, false);
  }

  function onUp(e) {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    const d = drag;
    drag = null;
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
    document.body.classList.remove('scroll-dragging');
    if (!d.moved) {
      clearOver(d.el);
      return;
    }
    suppressClickUntil = Date.now() + 140;
    const el = d.el;
    el.classList.add('scroll-returning');
    el.style.setProperty('--so-x', '0px');
    el.style.setProperty('--so-y', '0px');
    finishBars(el, true);
    clearTimeout(el.__scrollReturnTimer);
    el.__scrollReturnTimer = setTimeout(function () { clearOver(el); }, 240);
  }

  function onDown(e) {
    if (e.button !== 0 || e.pointerType === 'touch') return;
    const target = e.target;
    if (!target || !target.closest) return;
    if (target.closest(INTERACTIVE)) return;
    const s = findScrollable(target);
    if (!s) return;
    const rect = s.el.getBoundingClientRect();
    /* 点在滚动条轨道 / 滑块上时交给原生滚动条处理 */
    if (e.clientX - rect.left >= s.el.clientWidth || e.clientY - rect.top >= s.el.clientHeight) return;
    drag = {
      el: s.el, canY: s.canY, canX: s.canX, id: e.pointerId,
      x: e.clientX, y: e.clientY,
      top: s.el.scrollTop, left: s.el.scrollLeft,
      moved: false
    };
    clearOver(s.el);
    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  }

  function onCaptureClick(e) {
    if (Date.now() >= suppressClickUntil) return;
    e.preventDefault();
    e.stopPropagation();
  }

  function setup() {
    document.addEventListener('pointerdown', onDown, { passive: true });
    document.addEventListener('click', onCaptureClick, true);
    document.addEventListener('dragstart', function (e) {
      if (drag && drag.moved) e.preventDefault();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup);
  else setup();
})();
