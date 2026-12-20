/*
 * 汎用ローディング画面コントローラ
 * 初回起動・石種切替・カスタム切替・将来の重い処理すべてで再利用できる。
 */
export function createGemLoading(el, titleEl, detailEl, barFillEl, pctEl, timeEl) {
  let visible = el.classList.contains('is-visible');
  let hideToken = 0;
  let showTimer = 0;
  let animRaf = 0;
  let startAt = 0;
  let basePct = 0;
  let currentPct = 0;
  let ceilingPct = 95;
  let autoProgress = false;

  function renderProgress(pct, elapsedSec) {
    currentPct = Math.max(0, Math.min(100, pct));
    if (barFillEl) barFillEl.style.width = currentPct.toFixed(1) + '%';
    if (pctEl) pctEl.textContent = Math.round(currentPct) + '%';
    if (timeEl && elapsedSec !== undefined) {
      timeEl.textContent = elapsedSec.toFixed(1) + 's';
    }
  }

  function stopTicker() {
    if (animRaf) { cancelAnimationFrame(animRaf); animRaf = 0; }
    autoProgress = false;
  }

  function tick() {
    if (!visible) { stopTicker(); return; }
    const elapsed = (performance.now() - startAt) / 1000;
    if (autoProgress) {
      // WebGLはコンパイル内部%を返さないため、経過時間に応じた目安値で滑らかに上限手前まで進める
      const ease = 1 - Math.exp(-elapsed / 2.2);
      const next = basePct + (ceilingPct - basePct) * ease;
      renderProgress(Math.max(currentPct, next), elapsed);
    } else if (timeEl) {
      timeEl.textContent = elapsed.toFixed(1) + 's';
    }
    animRaf = requestAnimationFrame(tick);
  }

  function startTicker(resetClock) {
    if (resetClock || !startAt) startAt = performance.now();
    if (!animRaf) animRaf = requestAnimationFrame(tick);
  }

  function applyText(opts) {
    if (!opts) return;
    if (opts.mode) el.dataset.mode = opts.mode;
    if (opts.accent) el.style.setProperty('--loader-accent', opts.accent);
    else if (opts.accent === null) el.style.removeProperty('--loader-accent');
    if (opts.title !== undefined) titleEl.textContent = opts.title;
    if (opts.detail !== undefined) detailEl.textContent = opts.detail;
    if (opts.autoProgress !== undefined) {
      autoProgress = !!opts.autoProgress;
      if (opts.ceilingPct !== undefined) ceilingPct = opts.ceilingPct;
    }
    if (opts.pct !== undefined) {
      basePct = Math.max(0, Math.min(100, opts.pct));
      renderProgress(basePct, startAt ? (performance.now() - startAt) / 1000 : 0);
    }
  }

  function setVisible(on) {
    visible = on;
    el.classList.toggle('is-visible', on);
    el.setAttribute('aria-hidden', String(!on));
    if (!on) stopTicker();
  }

  function afterNextPaint(fn) {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => { fn(); });
    });
  }

  function show(opts) {
    hideToken++;
    if (showTimer) { clearTimeout(showTimer); showTimer = 0; }
    const fresh = !visible;
    if (fresh) {
      currentPct = 0;
      basePct = 0;
      ceilingPct = 95;
      autoProgress = false;
      startAt = performance.now();
      renderProgress(0, 0);
    }
    applyText(opts);
    const delay = opts && opts.delay > 0 ? opts.delay : 0;
    if (delay > 0 && !visible) {
      showTimer = setTimeout(() => {
        showTimer = 0;
        setVisible(true);
        startTicker(true);
      }, delay);
    } else {
      setVisible(true);
      startTicker(fresh);
    }
  }

  function update(opts) { applyText(opts); }

  function hide(opts) {
    const token = ++hideToken;
    if (showTimer) { clearTimeout(showTimer); showTimer = 0; }
    if (opts && opts.force) { stopTicker(); setVisible(false); return; }
    if (!visible) return;
    stopTicker();
    renderProgress(100, startAt ? (performance.now() - startAt) / 1000 : 0);
    if (opts && opts.afterPaint) {
      afterNextPaint(() => {
        if (token === hideToken) setVisible(false);
      });
    } else {
      setVisible(false);
    }
  }

  function wrap(task, opts) {
    const o = opts || {};
    show(o);
    return new Promise((resolve, reject) => {
      requestAnimationFrame(() => {
        setTimeout(() => {
          let res;
          try {
            res = task();
          } catch (err) {
            hide({ force: true });
            reject(err);
            return;
          }
          if (res && typeof res.then === 'function') {
            res.then((val) => {
              if (!o.keepOpen || !o.keepOpen(val)) hide({ afterPaint: true });
              resolve(val);
            }, (err) => {
              hide({ force: true });
              reject(err);
            });
          } else {
            if (!o.keepOpen || !o.keepOpen(res)) hide({ afterPaint: true });
            resolve(res);
          }
        }, 0);
      });
    });
  }

  return {
    show,
    update,
    hide,
    wrap,
    isVisible: () => visible,
    getMode: () => el.dataset.mode || 'switch'
  };
}
