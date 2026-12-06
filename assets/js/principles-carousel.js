(function () {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function carousels() {
    return Array.from(document.querySelectorAll('[data-carousel]'));
  }

  function viewport(carousel) {
    return carousel.querySelector('.carousel-viewport');
  }

  function cards(carousel) {
    return Array.from(carousel.querySelectorAll('.principle-card'));
  }

  const VIEW_KEY = 'principles-view';

  function isCompact() {
    return document.documentElement.classList.contains('compact-view');
  }

  function currentIndex(carousel) {
    const vp = viewport(carousel);
    const list = cards(carousel);
    if (!vp || list.length === 0) return 0;
    const w = vp.clientWidth;
    if (!w) return 0;
    return Math.max(0, Math.min(list.length - 1, Math.round(vp.scrollLeft / w)));
  }

  function clearInlineHeight(carousel) {
    const vp = viewport(carousel);
    if (vp) vp.style.height = '';
  }

  function updateUI(carousel, index) {
    const list = cards(carousel);
    const total = list.length;
    const i = Math.max(0, Math.min(index, total - 1));
    const status = carousel.querySelector('.carousel-status');
    const prev = carousel.querySelector('[data-prev]');
    const next = carousel.querySelector('[data-next]');
    carousel.dataset.index = String(i);

    if (status) status.textContent = i + 1 + ' / ' + total;
    if (prev) prev.disabled = i <= 0;
    if (next) next.disabled = i >= total - 1;

    list.forEach((card, idx) => {
      if (!isCompact()) {
        card.removeAttribute('aria-hidden');
        card.removeAttribute('inert');
      } else {
        const hidden = idx !== i;
        card.toggleAttribute('inert', hidden);
        if (hidden) card.setAttribute('aria-hidden', 'true');
        else card.removeAttribute('aria-hidden');
      }
    });
  }

  function goTo(carousel, index, instant) {
    const list = cards(carousel);
    const vp = viewport(carousel);
    if (!vp || list.length === 0) return;
    const i = Math.max(0, Math.min(index, list.length - 1));
    const behavior = instant || reducedMotion ? 'auto' : 'smooth';
    vp.scrollTo({ left: i * vp.clientWidth, behavior: behavior });
    updateUI(carousel, i);
    carousel.dataset.index = String(i);
  }

  function setCompact(on, persist) {
    document.documentElement.classList.toggle('compact-view', on);
    const btn = document.getElementById('show-all-toggle');
    if (btn) {
      btn.setAttribute('aria-pressed', String(on));
      btn.textContent = on ? 'Show as list' : 'Compact view';
    }
    if (persist !== false) {
      try {
        localStorage.setItem(VIEW_KEY, on ? 'compact' : 'list');
      } catch (e) {}
    }
    carousels().forEach((carousel) => {
      clearInlineHeight(carousel);
      if (on) {
        const i = Number(carousel.dataset.index || 0);
        requestAnimationFrame(() => goTo(carousel, i, true));
      } else {
        updateUI(carousel, Number(carousel.dataset.index || 0));
      }
    });
  }

  function cardFromHash() {
    const raw = window.location.hash.replace(/^#/, '');
    if (!raw) return null;
    let id;
    try {
      id = decodeURIComponent(raw);
    } catch (e) {
      id = raw;
    }
    const el = document.getElementById(id);
    if (!el) return null;
    return el;
  }

  function openAnnotation(note) {
    if (!note) return;
    note.classList.add('is-open');
    const toggle = note.querySelector('.principle-note-toggle');
    if (toggle) toggle.setAttribute('aria-expanded', 'true');
  }

  function applyHash(instant) {
    const el = cardFromHash();
    if (!el) return;

    const card = el.classList.contains('principle-card') ? el : el.closest('.principle-card');
    const carousel = card ? card.closest('[data-carousel]') : null;
    const note = el.classList.contains('principle-annotation') ? el : el.closest('.principle-annotation');

    if (carousel && card && isCompact()) {
      const idx = cards(carousel).indexOf(card);
      if (idx >= 0) goTo(carousel, idx, true);
    }
    if (note) openAnnotation(note);

    const target = el;
    requestAnimationFrame(() => {
      // inline: 'nearest' so scrollIntoView does not reset the horizontal track.
      target.scrollIntoView({
        behavior: instant || reducedMotion ? 'auto' : 'smooth',
        block: 'start',
        inline: 'nearest'
      });
    });
  }

  function copyLink(button, slug) {
    const url = new URL(window.location.href);
    url.hash = slug;
    const value = url.toString();

    function done() {
      button.classList.add('copied');
      const previous = button.getAttribute('aria-label');
      button.setAttribute('aria-label', 'Link copied');
      setTimeout(() => {
        button.classList.remove('copied');
        button.setAttribute('aria-label', previous);
      }, 1500);
    }

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(value).then(done).catch(() => {
        window.prompt('Copy this link', value);
      });
    } else {
      window.prompt('Copy this link', value);
    }
  }

  document.addEventListener('DOMContentLoaded', function () {
    const showAllBtn = document.getElementById('show-all-toggle');
    if (showAllBtn) {
      showAllBtn.addEventListener('click', function () {
        setCompact(!isCompact());
      });
      // Sync the label to the class already set in <head> (list by default,
      // compact only if the reader previously chose it). Do not persist here.
      const compact = isCompact();
      showAllBtn.setAttribute('aria-pressed', String(compact));
      showAllBtn.textContent = compact ? 'Show as list' : 'Compact view';
    }

    carousels().forEach((carousel) => {
      const vp = viewport(carousel);
      const list = cards(carousel);
      carousel.dataset.index = '0';
      updateUI(carousel, 0);

      const prev = carousel.querySelector('[data-prev]');
      const next = carousel.querySelector('[data-next]');
      if (prev) {
        prev.addEventListener('click', () => goTo(carousel, currentIndex(carousel) - 1));
      }
      if (next) {
        next.addEventListener('click', () => goTo(carousel, currentIndex(carousel) + 1));
      }

      let scrollTick = null;
      vp.addEventListener('scroll', function () {
        if (!isCompact()) return;
        if (scrollTick) cancelAnimationFrame(scrollTick);
        scrollTick = requestAnimationFrame(() => {
          const i = currentIndex(carousel);
          carousel.dataset.index = String(i);
          updateUI(carousel, i);
        });
      }, { passive: true });

      vp.addEventListener('keydown', function (event) {
        if (!isCompact()) return;
        if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
          event.preventDefault();
          goTo(carousel, currentIndex(carousel) + 1);
        } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
          event.preventDefault();
          goTo(carousel, currentIndex(carousel) - 1);
        } else if (event.key === 'Home') {
          event.preventDefault();
          goTo(carousel, 0);
        } else if (event.key === 'End') {
          event.preventDefault();
          goTo(carousel, list.length - 1);
        }
      });

      carousel.querySelectorAll('.copy-link').forEach((button) => {
        button.addEventListener('click', function (event) {
          event.preventDefault();
          const slug = button.getAttribute('data-slug');
          if (slug) copyLink(button, slug);
        });
      });

      carousel.querySelectorAll('.principle-note-toggle').forEach((button) => {
        button.addEventListener('click', function () {
          const note = button.closest('.principle-annotation');
          const open = note.classList.toggle('is-open');
          button.setAttribute('aria-expanded', String(open));
          if (isCompact()) {
            requestAnimationFrame(() => goTo(carousel, Number(carousel.dataset.index || currentIndex(carousel)), true));
          }
        });
      });
    });

    window.addEventListener('hashchange', () => applyHash(false));
    window.addEventListener('resize', function () {
      if (!isCompact()) return;
      carousels().forEach((carousel) => {
        goTo(carousel, Number(carousel.dataset.index || 0), true);
      });
    });

    function resyncAll() {
      carousels().forEach((carousel) => {
        clearInlineHeight(carousel);
        if (isCompact()) goTo(carousel, Number(carousel.dataset.index || 0), true);
      });
      // Re-apply a deep link after fonts/layout settle, so it cannot lose a race with init.
      if (window.location.hash) applyHash(true);
    }

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(resyncAll);
    }
    window.addEventListener('load', resyncAll);

    // If the page was loaded with a hash, show that card.
    if (window.location.hash) {
      applyHash(true);
    }
  });
})();
