document.addEventListener('DOMContentLoaded', function () {
    const container = document.getElementById('journal-container');
    const sentinel = document.getElementById('scroll-sentinel');
    const loadingIndicator = document.getElementById('loading-indicator');
    const toggleBtn = document.getElementById('toggle-all-btn');
    const tagsContainer = document.getElementById('journal-tags');

    let allNotes = [];
    let filteredNotes = [];
    let groupedNotes = {};
    let monthKeys = [];
    let currentMonthIndex = 0;
    let isExpanded = true;
    let activeTag = null;
    const BATCH_SIZE = 3;

    // TOC Scroll Observer
    const tocObserver = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                const id = entry.target.id;
                updateActiveTocLink(id);
            }
        });
    }, { rootMargin: '0px 0px -80% 0px' });

    // Fetch data
    fetch('/prose.json')
        .then(response => response.json())
        .then(data => {
            allNotes = data;
            filteredNotes = allNotes; // Start with all
            renderTags();
            groupNotesByMonth();
            initProseTOC();
            renderNextBatch();
            setupIntersectionObserver();
        })
        .catch(error => {
            console.error('Error loading prose:', error);
            loadingIndicator.textContent = 'Error loading content.';
        });

    function renderTags() {
        const tags = new Set();
        allNotes.forEach(note => {
            if (note.categories) {
                note.categories.forEach(cat => tags.add(cat));
            }
        });

        const sortedTags = Array.from(tags).sort();

        tagsContainer.innerHTML = '';
        sortedTags.forEach(tag => {
            const btn = document.createElement('button');
            btn.className = 'journal-tag-btn';
            btn.textContent = tag;
            btn.onclick = () => filterByTag(tag);
            tagsContainer.appendChild(btn);
        });
    }

    function filterByTag(tag) {
        if (activeTag === tag) {
            activeTag = null; // Toggle off
        } else {
            activeTag = tag;
        }

        // Update buttons
        document.querySelectorAll('.journal-tag-btn').forEach(btn => {
            btn.classList.toggle('active', btn.textContent === activeTag);
        });

        // Filter notes
        if (activeTag) {
            filteredNotes = allNotes.filter(note => note.categories && note.categories.includes(activeTag));
        } else {
            filteredNotes = allNotes;
        }

        // Reset View
        container.innerHTML = '';
        currentMonthIndex = 0;
        groupedNotes = {};
        monthKeys = [];
        sentinel.style.display = 'block';
        loadingIndicator.style.display = 'block';

        groupNotesByMonth();
        initProseTOC();
        renderNextBatch();
    }

    function groupNotesByMonth() {
        groupedNotes = {};
        monthKeys = [];

        filteredNotes.forEach(note => {
            const date = new Date(note.date);
            const monthYear = date.toLocaleString('default', { month: 'long', year: 'numeric' });

            if (!groupedNotes[monthYear]) {
                groupedNotes[monthYear] = [];
                monthKeys.push(monthYear);
            }
            groupedNotes[monthYear].push(note);
        });
    }

    const RAIL_MQ = window.matchMedia('(min-width: 1001px)');

    function setProseTocCollapsed(tocContainer, collapsed) {
        const content = tocContainer.querySelector('.toc-content');
        const headerBtn = tocContainer.querySelector('.toc-header');
        const btn = tocContainer.querySelector('.toc-toggle-btn');
        if (!content || !headerBtn) return;
        content.classList.toggle('collapsed', collapsed);
        headerBtn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
        if (btn) btn.textContent = collapsed ? '▼' : '▲';
    }

    function initProseTOC() {
        const tocContainer = document.getElementById('toc-sidebar');
        const layout = document.querySelector('.reading-layout');
        const rail = document.querySelector('.reading-layout .rail');
        if (!tocContainer) return;

        if (filteredNotes.length === 0) {
            tocContainer.hidden = true;
            if (layout) layout.classList.add('reading-layout--no-rail');
            return;
        }

        const isCollapsed = !RAIL_MQ.matches;

        const headerBtn = document.createElement('button');
        headerBtn.type = 'button';
        headerBtn.className = 'toc-header';
        headerBtn.setAttribute('aria-expanded', isCollapsed ? 'false' : 'true');

        const titleSpan = document.createElement('span');
        titleSpan.className = 'toc-title';
        titleSpan.textContent = 'On this page';

        const toggleSpan = document.createElement('span');
        toggleSpan.className = 'toc-toggle-btn';
        toggleSpan.setAttribute('aria-hidden', 'true');
        toggleSpan.textContent = isCollapsed ? '▼' : '▲';

        headerBtn.append(titleSpan, toggleSpan);

        const contentDiv = document.createElement('div');
        contentDiv.className = isCollapsed ? 'toc-content collapsed' : 'toc-content';

        const listEl = document.createElement('ul');
        listEl.className = 'toc-list';

        filteredNotes.forEach(note => {
            const id = 'prose-' + note.slug;
            const li = document.createElement('li');
            li.className = 'toc-h2';

            const link = document.createElement('a');
            link.href = `#${id}`;
            link.className = 'prose-toc-link';
            link.setAttribute('data-slug', note.slug);
            link.textContent = note.title;
            link.addEventListener('click', handleTocClick);

            li.appendChild(link);
            listEl.appendChild(li);
        });

        contentDiv.appendChild(listEl);
        tocContainer.replaceChildren(headerBtn, contentDiv);
        tocContainer.dataset.tocOwner = 'prose';
        tocContainer.hidden = false;
        tocContainer.style.display = '';
        if (layout) layout.classList.remove('reading-layout--no-rail');
        if (rail) rail.hidden = false;

        headerBtn.addEventListener('click', () => {
            const willExpand = contentDiv.classList.contains('collapsed');
            setProseTocCollapsed(tocContainer, !willExpand);
        });
    }

    let lastProseRailMode = RAIL_MQ.matches;
    function syncResponsiveProseToc() {
        const railNow = RAIL_MQ.matches;
        if (railNow === lastProseRailMode) return;
        lastProseRailMode = railNow;
        const tocContainer = document.getElementById('toc-sidebar');
        if (tocContainer && tocContainer.dataset.tocOwner === 'prose' && !tocContainer.hidden) {
            setProseTocCollapsed(tocContainer, !railNow);
        }
    }

    RAIL_MQ.addEventListener('change', syncResponsiveProseToc);
    window.addEventListener('resize', syncResponsiveProseToc);

    function handleTocClick(e) {
        e.preventDefault();
        const slug = e.currentTarget.getAttribute('data-slug');
        const targetId = 'prose-' + slug;
        const targetElement = document.getElementById(targetId);

        if (targetElement) {
            targetElement.scrollIntoView({ behavior: 'smooth' });
            updateActiveTocLink(targetId);
        } else {
            loadUntilFound(slug);
        }
    }

    function loadUntilFound(slug) {
        let targetMonthIndex = -1;

        for (let i = 0; i < monthKeys.length; i++) {
            const month = monthKeys[i];
            const notes = groupedNotes[month];
            if (notes.find(n => n.slug === slug)) {
                targetMonthIndex = i;
                break;
            }
        }

        if (targetMonthIndex === -1) return;

        while (currentMonthIndex <= targetMonthIndex && currentMonthIndex < monthKeys.length) {
            renderNextBatch();
        }

        requestAnimationFrame(() => {
            const targetElement = document.getElementById('prose-' + slug);
            if (targetElement) {
                targetElement.scrollIntoView({ behavior: 'smooth' });
                updateActiveTocLink('prose-' + slug);
            }
        });
    }

    function updateActiveTocLink(id) {
        document.querySelectorAll('.toc-list a').forEach(link => {
            link.classList.remove('active');
            if (link.getAttribute('href') === '#' + id) {
                link.classList.add('active');
            }
        });
    }

    function renderNextBatch() {
        const endIndex = Math.min(currentMonthIndex + BATCH_SIZE, monthKeys.length);
        const batchKeys = monthKeys.slice(currentMonthIndex, endIndex);

        if (batchKeys.length === 0) {
            loadingIndicator.style.display = 'none';
            return;
        }

        batchKeys.forEach(month => {
            const notes = groupedNotes[month];
            const details = document.createElement('details');
            details.className = 'journal-month';
            if (isExpanded) details.setAttribute('open', '');

            const summary = document.createElement('summary');
            summary.className = 'journal-month-title';
            summary.textContent = month;
            details.appendChild(summary);

            const entriesDiv = document.createElement('div');
            entriesDiv.className = 'journal-entries';

            notes.forEach((note, index) => {
                const article = document.createElement('article');
                article.className = 'journal-entry';
                article.id = 'prose-' + note.slug;

                const dateStr = new Date(note.date).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });

                let metaHtml = `<span class="journal-entry-date">${dateStr}</span>`;
                if (note.subtitle) {
                    metaHtml += `<span class="journal-entry-subtitle"> • ${note.subtitle}</span>`;
                }

                article.innerHTML = `
          <header class="journal-entry-header">
            <h2 class="journal-entry-title">
              <a href="${note.url}">${note.title}</a>
            </h2>
            <div class="journal-entry-meta">${metaHtml}</div>
          </header>
          <div class="journal-entry-body">${note.content}</div>
        `;

                entriesDiv.appendChild(article);

                tocObserver.observe(article);

                if (index < notes.length - 1) {
                    const hr = document.createElement('hr');
                    hr.className = 'journal-separator';
                    entriesDiv.appendChild(hr);
                }
            });

            details.appendChild(entriesDiv);
            container.appendChild(details);
        });

        currentMonthIndex = endIndex;

        if (currentMonthIndex >= monthKeys.length) {
            loadingIndicator.style.display = 'none';
            sentinel.style.display = 'none';
        }
    }

    function setupIntersectionObserver() {
        const observer = new IntersectionObserver((entries) => {
            if (entries[0].isIntersecting) {
                renderNextBatch();
            }
        }, { rootMargin: '200px' });

        observer.observe(sentinel);
    }

    toggleBtn.addEventListener('click', function () {
        isExpanded = !isExpanded;
        const details = document.querySelectorAll('.journal-month');
        details.forEach(detail => {
            if (isExpanded) {
                detail.setAttribute('open', '');
            } else {
                detail.removeAttribute('open');
            }
        });
        toggleBtn.textContent = isExpanded ? 'Collapse' : 'Expand';
    });
});
