/*
 * 汎用ローディング画面コントローラ
 * 初回起動・石種切替・カスタム切替・将来の重い処理すべてで再利用できる。
 */
export function createGemLoading(el, titleEl, detailEl) {
  let visible = el.classList.contains('is-visible');
  let hideToken = 0;
  let showTimer = 0;

  function applyText(opts) {
    if (!opts) return;
    if (opts.mode) el.dataset.mode = opts.mode;
    if (opts.accent) el.style.setProperty('--loader-accent', opts.accent);
    else if (opts.accent === null) el.style.removeProperty('--loader-accent');
    if (opts.title !== undefined) titleEl.textContent = opts.title;
    if (opts.detail !== undefined) detailEl.textContent = opts.detail;
  }

  function setVisible(on) {
    visible = on;
    el.classList.toggle('is-visible', on);
    el.setAttribute('aria-hidden', String(!on));
  }

  function afterNextPaint(fn) {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => { fn(); });
    });
  }

  function show(opts) {
    hideToken++;
    if (showTimer) { clearTimeout(showTimer); showTimer = 0; }
    applyText(opts);
    const delay = opts && opts.delay > 0 ? opts.delay : 0;
    if (delay > 0 && !visible) {
      showTimer = setTimeout(() => {
        showTimer = 0;
        setVisible(true);
      }, delay);
    } else {
      setVisible(true);
    }
  }

  function update(opts) { applyText(opts); }

  function hide(opts) {
    const token = ++hideToken;
    if (showTimer) { clearTimeout(showTimer); showTimer = 0; }
    if (opts && opts.force) { setVisible(false); return; }
    if (!visible) return;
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
