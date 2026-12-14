document.addEventListener('DOMContentLoaded', function () {
  const RAIL_MQ = window.matchMedia('(min-width: 1001px)');

  // Theme Toggle
  const toggleBtn = document.getElementById('theme-toggle');
  const currentTheme = localStorage.getItem('theme');
  const systemPrefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;

  function updateIcon(theme) {
    const isDark = theme === 'dark' || (!theme && systemPrefersDark);
    if (toggleBtn) {
      toggleBtn.textContent = isDark ? '☀️' : '🌙';
    }
  }

  if (currentTheme) {
    document.documentElement.setAttribute('data-theme', currentTheme);
    updateIcon(currentTheme);
  } else {
    updateIcon(null);
  }

  if (toggleBtn) {
    toggleBtn.addEventListener('click', () => {
      let theme = document.documentElement.getAttribute('data-theme');
      if (theme === 'dark' || (!theme && systemPrefersDark)) {
        document.documentElement.setAttribute('data-theme', 'light');
        localStorage.setItem('theme', 'light');
        updateIcon('light');
      } else {
        document.documentElement.setAttribute('data-theme', 'dark');
        localStorage.setItem('theme', 'dark');
        updateIcon('dark');
      }
    });
  }

  function isRailMode() {
    return RAIL_MQ.matches;
  }

  function noteAnchor(note) {
    // Prefer the surrounding prose block. Margin-note labels are display:none on
    // desktop, so getBoundingClientRect() on them is all zeros and notes stack
    // under the TOC.
    const block = note.closest('p, blockquote, li');
    if (block) return block;

    const input = note.previousElementSibling;
    if (input && input.classList && input.classList.contains('margin-toggle')) {
      const label = input.previousElementSibling;
      if (label && label.tagName === 'LABEL') {
        const r = label.getBoundingClientRect();
        if (r.width || r.height) return label;
      }
    }
    return note.parentElement;
  }

  function clearNoteLayout() {
    const layout = document.querySelector('.reading-layout');
    if (layout) layout.style.minHeight = '';

    document.querySelectorAll('.sidenote, .marginnote').forEach((note) => {
      note.classList.remove('note-inline', 'note-rail', 'sidenote-pushed-in');
      note.style.top = '';
      note.style.left = '';
      note.style.width = '';
      note.style.marginTop = '';
    });
  }

  /**
   * In-flow Y of el within ancestor. Uses offsetTop chain so sticky TOC and
   * scroll position / scroll-anchoring cannot skew placement. Falls back to a
   * same-frame getBoundingClientRect diff if the offsetParent chain skips ancestor.
   */
  function flowOffsetTop(el, ancestor) {
    if (!el || !ancestor) return 0;
    if (!ancestor.contains(el)) {
      return el.getBoundingClientRect().top - ancestor.getBoundingClientRect().top;
    }

    let top = 0;
    let node = el;
    while (node && node !== ancestor) {
      top += node.offsetTop;
      const parent = node.offsetParent;
      if (!parent) {
        return el.getBoundingClientRect().top - ancestor.getBoundingClientRect().top;
      }
      if (parent === ancestor) return top;
      // offsetParent jumped over ancestor — fall back
      if (!ancestor.contains(parent) && parent !== ancestor) {
        return el.getBoundingClientRect().top - ancestor.getBoundingClientRect().top;
      }
      node = parent;
    }
    return top;
  }

  function placeNotesInRail(layout, rail, toc, notes) {
    const list = Array.from(notes);
    const left = rail.offsetLeft;
    const width = rail.offsetWidth;

    // TOC: in-flow only (sticky getBoundingClientRect breaks when scrolled)
    let lastBottom = toc ? flowOffsetTop(toc, layout) + toc.offsetHeight + 12 : 0;

    list.forEach((note) => {
      const anchor = noteAnchor(note);
      // Re-read layout rect each note so mid-loop reflow cannot skew later anchors.
      // Non-sticky rect diff is scroll-invariant.
      const layoutRect = layout.getBoundingClientRect();
      const anchorTop = anchor.getBoundingClientRect().top - layoutRect.top;

      note.classList.add('note-rail');
      note.style.left = left + 'px';
      note.style.width = width + 'px';

      const top = Math.max(anchorTop, lastBottom);
      note.style.top = top + 'px';
      lastBottom = top + note.offsetHeight + 12;
    });

    layout.style.minHeight = Math.ceil(lastBottom) + 'px';
  }

  /**
   * Open TOC → notes inline in prose (rail keeps Contents).
   * Closed TOC → notes absolutely placed in the rail.
   * Narrow screens → CSS handles toggle-to-show; clear absolute layout.
   */
  function syncNotes() {
    clearNoteLayout();

    const layout = document.querySelector('.reading-layout');
    const rail = document.querySelector('.reading-layout .rail');
    const toc = document.getElementById('toc-sidebar');
    if (!layout || !rail) return;

    const notes = document.querySelectorAll('.prose-main .sidenote, .prose-main .marginnote');

    if (!isRailMode()) return;

    const tocVisible = toc && !toc.hidden;
    if (!tocVisible) {
      if (notes.length === 0) return;
      placeNotesInRail(layout, rail, null, notes);
      return;
    }

    const tocOpen = !toc.querySelector('.toc-content')?.classList.contains('collapsed');

    if (tocOpen) {
      notes.forEach((note) => note.classList.add('note-inline'));
      return;
    }

    if (notes.length === 0) return;
    placeNotesInRail(layout, rail, toc, notes);
  }

  window.alignSidenotes = syncNotes;

  /** Re-apply #hash after layout passes — note placement changes height and can cancel the browser's initial jump. */
  function restoreHashScroll() {
    const id = (location.hash || '').replace(/^#/, '');
    if (!id) return;
    const el = document.getElementById(id);
    if (!el) return;
    const top = el.getBoundingClientRect().top;
    if (top < 60 || top > window.innerHeight * 0.55) {
      el.scrollIntoView({ block: 'start' });
    }
  }

  /** After scroll restoration, font load, or DevTools resize — wait for layout to settle. */
  let syncTimers = [];
  function scheduleSyncNotes() {
    syncTimers.forEach(clearTimeout);
    syncTimers = [];
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        syncNotes();
        restoreHashScroll();
        // Fonts / images / inspect-dock resize often settle after the first paint
        [50, 150, 400, 800].forEach((ms) => {
          syncTimers.push(
            window.setTimeout(() => {
              syncNotes();
              restoreHashScroll();
            }, ms)
          );
        });
      });
    });
  }

  function watchMediaForSync() {
    const layout = document.querySelector('.reading-layout');
    if (!layout) return;
    layout.querySelectorAll('img').forEach((img) => {
      if (img.complete) return;
      img.addEventListener('load', scheduleSyncNotes, { once: true });
      img.addEventListener('error', scheduleSyncNotes, { once: true });
    });
  }

  function updateScrollSpy() {
    const prose = document.querySelector('.prose-main') || document.querySelector('.post-content');
    if (!prose) return;
    const headings = prose.querySelectorAll('h2[id], h3[id]');
    const links = document.querySelectorAll('.toc-list a');
    if (!headings.length || !links.length) return;

    const marker = 140;
    let current = headings[0];
    headings.forEach((h) => {
      if (h.getBoundingClientRect().top <= marker) current = h;
    });

    const id = current && current.id;
    links.forEach((link) => {
      const href = (link.getAttribute('href') || '').replace(/^#/, '');
      link.classList.toggle('active', href === id);
    });
  }

  function setTocCollapsed(tocContainer, collapsed) {
    const content = tocContainer.querySelector('.toc-content');
    const headerBtn = tocContainer.querySelector('.toc-header');
    const btn = tocContainer.querySelector('.toc-toggle-btn');
    if (!content || !headerBtn) return;
    content.classList.toggle('collapsed', collapsed);
    headerBtn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    if (btn) btn.textContent = collapsed ? '▼' : '▲';
  }

  function pageHasNotes() {
    return (
      document.querySelector('.prose-main .sidenote') !== null ||
      document.querySelector('.prose-main .marginnote') !== null
    );
  }

  function initTOC() {
    const tocContainer = document.getElementById('toc-sidebar');
    const layout = document.querySelector('.reading-layout');
    const rail = document.querySelector('.reading-layout .rail');

    if (!tocContainer) return;

    if (document.querySelector('.home-layout')) {
      tocContainer.hidden = true;
      if (layout) layout.classList.add('reading-layout--no-rail');
      return;
    }

    if (tocContainer.dataset.tocOwner === 'prose') {
      syncNotes();
      return;
    }

    const headers = document.querySelectorAll('.prose-main h2, .prose-main h3');
    const hasNotes = pageHasNotes();

    if (headers.length < 1) {
      tocContainer.hidden = true;
      if (layout) {
        layout.classList.toggle('reading-layout--no-rail', !hasNotes);
      }
      syncNotes();
      return;
    }

    const isMobile = !isRailMode();
    let isCollapsed = hasNotes || isMobile;

    const existingContent = tocContainer.querySelector('.toc-content');
    if (existingContent) {
      isCollapsed = existingContent.classList.contains('collapsed');
    }

    const headerBtn = document.createElement('button');
    headerBtn.type = 'button';
    headerBtn.className = 'toc-header';
    headerBtn.setAttribute('aria-expanded', isCollapsed ? 'false' : 'true');

    const titleSpan = document.createElement('span');
    titleSpan.className = 'toc-title';
    titleSpan.textContent = 'Contents';

    const toggleSpan = document.createElement('span');
    toggleSpan.className = 'toc-toggle-btn';
    toggleSpan.setAttribute('aria-hidden', 'true');
    toggleSpan.textContent = isCollapsed ? '▼' : '▲';

    headerBtn.append(titleSpan, toggleSpan);

    const contentDiv = document.createElement('div');
    contentDiv.className = `toc-content${isCollapsed ? ' collapsed' : ''}`;

    const listEl = document.createElement('ul');
    listEl.className = 'toc-list';

    headers.forEach((header, index) => {
      if (!header.id) {
        header.id = 'header-' + index;
      }
      const li = document.createElement('li');
      li.className = header.tagName.toLowerCase() === 'h2' ? 'toc-h2' : 'toc-h3';

      const link = document.createElement('a');
      link.href = `#${header.id}`;
      link.textContent = header.textContent;

      li.appendChild(link);
      listEl.appendChild(li);
    });

    contentDiv.appendChild(listEl);
    tocContainer.replaceChildren(headerBtn, contentDiv);
    tocContainer.hidden = false;
    tocContainer.style.display = '';
    if (layout) layout.classList.remove('reading-layout--no-rail');
    if (rail) rail.hidden = false;

    headerBtn.addEventListener('click', () => {
      const willExpand = contentDiv.classList.contains('collapsed');
      setTocCollapsed(tocContainer, !willExpand);
      scheduleSyncNotes();
    });

    updateScrollSpy();
    syncNotes();
  }

  window.initTOC = initTOC;
  initTOC();
  watchMediaForSync();

  let lastRailMode = isRailMode();
  function syncResponsiveToc() {
    const railNow = isRailMode();
    if (railNow === lastRailMode) return;
    lastRailMode = railNow;
    const tocContainer = document.getElementById('toc-sidebar');
    if (tocContainer && !tocContainer.hidden && tocContainer.dataset.tocOwner !== 'prose') {
      setTocCollapsed(tocContainer, pageHasNotes() || !railNow);
    }
  }

  // Window resize only — do not ResizeObserver the layout: writing minHeight
  // would re-enter sync and clear notes mid-update (DevTools dock / reflow).
  window.addEventListener('resize', () => {
    syncResponsiveToc();
    scheduleSyncNotes();
  });
  RAIL_MQ.addEventListener('change', () => {
    syncResponsiveToc();
    scheduleSyncNotes();
  });

  let spyQueued = false;
  window.addEventListener(
    'scroll',
    () => {
      if (spyQueued) return;
      spyQueued = true;
      requestAnimationFrame(() => {
        spyQueued = false;
        updateScrollSpy();
      });
    },
    { passive: true }
  );

  window.addEventListener('load', () => {
    watchMediaForSync();
    scheduleSyncNotes();
  });
  window.addEventListener('pageshow', scheduleSyncNotes);
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(scheduleSyncNotes).catch(() => {});
  }
});
