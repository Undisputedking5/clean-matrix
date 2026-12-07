/* Clean-Matrix: shared page navigation (prev/next arrows) and live site search.
   Included on every page with <script src="site.js" defer></script>. */
(function () {
    // Page order used by the prev/next arrows. Keep in sync with the navbar.
    const PAGES = [
        { url: 'home.html', name: 'Home', keywords: 'clean-matrix mission environmental conservation awareness communities get started' },
        { url: 'about.html', name: 'About', keywords: 'about us story mission vision community clean-ups education recycling drives green spaces team meet the people Gray Hawi Fraciah Mbugua Hezron Wafula Lewis Njau Mercy Rahab' },
        { url: 'events.html', name: 'Events', keywords: 'upcoming events clean-up tree planting volunteer dates' },
        { url: 'gallery.html', name: 'Gallery', keywords: 'gallery photos pictures moments field' },
        { url: 'services.html', name: 'Services', keywords: 'services environmental training workshops holiday eco-camps rainwater harvesting online eco-learning hub organic fertilizer compost register book why choose us' },
        { url: 'testimonials.html', name: 'Testimonials', keywords: 'testimonials reviews what people say video intro' },
        { url: 'faq.html', name: 'FAQ', keywords: 'faq frequently asked questions where do you operate funded volunteer experience free events bring book service schools buy compost fertilizer' },
        { url: 'contact.html', name: 'Contact', keywords: 'contact get in touch message email name' },
        { url: 'volunteer.html', name: 'Volunteer', keywords: 'volunteer join sign up make a difference event gender email phone' }
    ];

    const currentFile = (location.pathname.split('/').pop() || 'home.html').toLowerCase();
    const currentIndex = Math.max(0, PAGES.findIndex(p => p.url === currentFile));

    /* ---------- Prev / next arrows ---------- */
    function buildPager() {
        const prev = PAGES[currentIndex - 1];
        const next = PAGES[currentIndex + 1];
        const pager = document.createElement('div');
        pager.className = 'page-pager';
        pager.setAttribute('role', 'navigation');
        pager.setAttribute('aria-label', 'Previous and next page');

        if (prev) pager.appendChild(pagerLink(prev, 'prev'));
        if (next) pager.appendChild(pagerLink(next, 'next'));
        document.body.appendChild(pager);
    }

    function pagerLink(page, dir) {
        const a = document.createElement('a');
        a.href = page.url;
        a.className = 'pager-btn pager-' + dir;
        a.rel = dir;
        a.setAttribute('aria-label', (dir === 'prev' ? 'Previous page: ' : 'Next page: ') + page.name);
        a.innerHTML = dir === 'prev'
            ? '<span class="pager-arrow" aria-hidden="true">&larr;</span><span class="pager-label">' + page.name + '</span>'
            : '<span class="pager-label">' + page.name + '</span><span class="pager-arrow" aria-hidden="true">&rarr;</span>';
        return a;
    }

    /* ---------- Search index ---------- */
    // Each entry: { url, page, heading, text }. Starts with the built-in keywords
    // (works when opened straight from disk), then upgrades to the real page text
    // when the pages can be fetched (live server / hosted site).
    let index = PAGES.map(p => ({ url: p.url, page: p.name, heading: p.name, text: p.keywords, fallback: true }));
    let indexLoaded = false;

    function sectionsFromDoc(doc, page) {
        const main = doc.body.cloneNode(true);
        main.querySelectorAll('nav, script, style, .page-pager, .site-search').forEach(el => el.remove());
        const entries = [];
        let heading = page.name;
        let buf = [];
        const flush = () => {
            const text = buf.join(' ').replace(/\s+/g, ' ').trim();
            if (text || heading !== page.name) entries.push({ url: page.url, page: page.name, heading, text });
            buf = [];
        };
        main.querySelectorAll('h1, h2, h3, h4, summary, p, li, figcaption, blockquote, label, option, img[alt]').forEach(el => {
            if (/^H[1-4]$/.test(el.tagName) || el.tagName === 'SUMMARY') {
                flush();
                heading = el.textContent.replace(/\s+/g, ' ').trim() || page.name;
            } else if (el.tagName === 'IMG') {
                buf.push(el.alt);
            } else if (!el.querySelector('p, li')) {
                buf.push(el.textContent);
            }
        });
        flush();
        // Keep the keywords so short searches like "photos" still find a page.
        entries.push({ url: page.url, page: page.name, heading: page.name, text: page.keywords, fallback: true });
        return entries;
    }

    function loadIndex() {
        if (indexLoaded) return;
        indexLoaded = true;
        const parser = new DOMParser();
        const current = PAGES[currentIndex];
        const live = [];
        // The current page is always available, even from disk.
        const currentEntries = sectionsFromDoc(document, current);

        Promise.all(PAGES.map(p => {
            if (p === current) return Promise.resolve(currentEntries);
            return fetch(p.url)
                .then(r => { if (!r.ok) throw new Error(r.status); return r.text(); })
                .then(html => sectionsFromDoc(parser.parseFromString(html, 'text/html'), p))
                .catch(() => index.filter(e => e.url === p.url && e.fallback));
        })).then(results => {
            results.forEach(r => live.push(...r));
            index = live;
            if (input && input.value.trim()) runSearch(input.value);
        });
    }

    /* ---------- Search UI ---------- */
    let input, results, activeIdx = -1;

    function buildSearch() {
        const navbar = document.querySelector('nav.navbar');
        if (!navbar) return;
        const wrap = document.createElement('div');
        wrap.className = 'site-search';
        wrap.setAttribute('role', 'search');
        wrap.innerHTML =
            '<label class="visually-hidden" for="site-search-input">Search the site</label>' +
            '<span class="site-search-icon" aria-hidden="true">&#9906;</span>' +
            '<input id="site-search-input" type="search" placeholder="Search…" autocomplete="off" ' +
            'role="combobox" aria-expanded="false" aria-controls="site-search-results" aria-autocomplete="list">' +
            '<ul id="site-search-results" class="site-search-results" role="listbox" hidden></ul>';
        navbar.appendChild(wrap);

        input = wrap.querySelector('input');
        results = wrap.querySelector('ul');

        // On desktop the box is a small icon that widens while in use.
        input.addEventListener('focus', () => { wrap.classList.add('open'); loadIndex(); });
        input.addEventListener('blur', () => { if (!input.value.trim()) wrap.classList.remove('open'); });
        input.addEventListener('input', () => { loadIndex(); runSearch(input.value); });
        input.addEventListener('keydown', onKey);
        document.addEventListener('click', e => { if (!wrap.contains(e.target)) close(); });

        // "/" focuses the search box from anywhere (unless typing in a form).
        document.addEventListener('keydown', e => {
            if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) {
                e.preventDefault();
                input.focus();
            }
        });
    }

    function escapeHtml(s) {
        return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }
    function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

    function highlight(text, terms) {
        let html = escapeHtml(text);
        terms.forEach(t => {
            html = html.replace(new RegExp('(' + escapeRe(escapeHtml(t)) + ')', 'gi'), '<mark>$1</mark>');
        });
        return html;
    }

    function snippet(text, terms) {
        const lower = text.toLowerCase();
        let pos = -1;
        for (const t of terms) { pos = lower.indexOf(t); if (pos !== -1) break; }
        if (pos === -1) return text.slice(0, 110) + (text.length > 110 ? '…' : '');
        const start = Math.max(0, pos - 40);
        const end = Math.min(text.length, pos + 80);
        return (start > 0 ? '…' : '') + text.slice(start, end).trim() + (end < text.length ? '…' : '');
    }

    function runSearch(raw) {
        const q = raw.trim().toLowerCase();
        activeIdx = -1;
        if (!q) { close(); return; }
        const terms = q.split(/\s+/).filter(Boolean);

        const scored = [];
        index.forEach(e => {
            const page = e.page.toLowerCase();
            const head = e.heading.toLowerCase();
            const body = e.text.toLowerCase();
            let score = 0;
            for (const t of terms) {
                let s = 0;
                if (page.startsWith(t)) s += 10;
                if (head.includes(t)) s += 6;
                if (body.includes(t)) s += 2;
                if (!s) return; // every word must match somewhere
                score += s;
            }
            if (e.fallback) score -= 1; // prefer real page text over keywords
            scored.push({ e, score });
        });

        // Best match per heading, at most 8 results.
        scored.sort((a, b) => b.score - a.score);
        const seen = new Set();
        const top = [];
        for (const { e } of scored) {
            const key = e.url + '|' + e.heading;
            if (seen.has(key)) continue;
            seen.add(key);
            top.push(e);
            if (top.length === 8) break;
        }

        if (!top.length) {
            results.innerHTML = '<li class="site-search-empty">No results for “' + escapeHtml(raw.trim()) + '”</li>';
        } else {
            results.innerHTML = top.map((e, i) => {
                const href = e.url + '#q=' + encodeURIComponent(raw.trim());
                const title = e.heading === e.page ? e.page : e.page + ' › ' + e.heading;
                const text = e.fallback ? '' : '<span class="site-search-snippet">' + highlight(snippet(e.text, terms), terms) + '</span>';
                return '<li role="option" id="ssr-' + i + '"><a href="' + href + '">' +
                    '<span class="site-search-title">' + highlight(title, terms) + '</span>' + text + '</a></li>';
            }).join('');
        }
        results.hidden = false;
        input.setAttribute('aria-expanded', 'true');
    }

    function close() {
        if (!results) return;
        results.hidden = true;
        input.setAttribute('aria-expanded', 'false');
        input.removeAttribute('aria-activedescendant');
        activeIdx = -1;
    }

    function onKey(e) {
        const items = [...results.querySelectorAll('li[role="option"]')];
        if (e.key === 'Escape') { input.value = ''; close(); input.blur(); return; }
        if (!items.length) return;
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            activeIdx = (activeIdx + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
            items.forEach((li, i) => li.classList.toggle('active', i === activeIdx));
            input.setAttribute('aria-activedescendant', items[activeIdx].id);
            items[activeIdx].scrollIntoView({ block: 'nearest' });
        } else if (e.key === 'Enter') {
            e.preventDefault();
            items[Math.max(0, activeIdx)].querySelector('a').click();
        }
    }

    /* ---------- Jump to the match after following a result ---------- */
    function revealSearchHit() {
        const m = location.hash.match(/^#q=(.+)$/);
        if (!m) return;
        const term = decodeURIComponent(m[1]).trim().toLowerCase().split(/\s+/)[0];
        if (!term) return;
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
            acceptNode: n => n.parentElement.closest('nav, script, style, .site-search, .page-pager')
                ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
        });
        let node;
        while ((node = walker.nextNode())) {
            const i = node.textContent.toLowerCase().indexOf(term);
            if (i === -1) continue;
            const details = node.parentElement.closest('details');
            if (details) details.open = true;
            // Wrap the whole text node in one span so flex layouts (e.g. FAQ
            // questions) still see a single item, then mark the match inside it.
            const text = node.textContent;
            const span = document.createElement('span');
            const mark = document.createElement('mark');
            mark.className = 'search-hit';
            mark.textContent = text.slice(i, i + term.length);
            span.append(text.slice(0, i), mark, text.slice(i + term.length));
            node.replaceWith(span);
            mark.scrollIntoView({ behavior: 'smooth', block: 'center' });
            setTimeout(() => mark.classList.add('search-hit-fade'), 2500);
            break;
        }
    }

    function init() {
        buildSearch();
        buildPager();
        revealSearchHit();
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
})();
