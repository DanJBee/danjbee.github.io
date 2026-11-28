(() => {
    'use strict';

    const $ = (sel, root = document) => root.querySelector(sel);
    const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    /* ---------- Navigation ---------- */
    const nav = $('[data-nav]');
    const toggle = $('.nav-toggle', nav);
    const navLinks = $$('.nav-links a', nav);

    const setScrolled = () => nav.classList.toggle('is-scrolled', window.scrollY > 10);
    setScrolled();
    window.addEventListener('scroll', setScrolled, { passive: true });

    const setMenu = (open) => {
        nav.classList.toggle('is-open', open);
        toggle.setAttribute('aria-expanded', String(open));
        toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    };
    toggle.addEventListener('click', () => setMenu(!nav.classList.contains('is-open')));
    navLinks.forEach((link) => link.addEventListener('click', () => setMenu(false)));
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') setMenu(false);
    });

    // Highlight the nav link for the section in the middle of the screen
    const sectionObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            navLinks.forEach((link) => {
                if (link.hash === `#${entry.target.id}`) link.setAttribute('aria-current', 'true');
                else link.removeAttribute('aria-current');
            });
        });
    }, { rootMargin: '-45% 0px -50% 0px' });
    $$('main section[id]').forEach((section) => sectionObserver.observe(section));

    /* ---------- Scroll reveal ----------
       Cards that enter the viewport together are staggered by their order in that batch,
       so lower rows don't inherit long delays. */
    const revealObserver = new IntersectionObserver((entries, observer) => {
        let n = 0;
        entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            entry.target.style.setProperty('--delay', `${Math.min(n++ * 70, 420)}ms`);
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
        });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.1 });
    $$('.reveal').forEach((el) => revealObserver.observe(el));

    /* ---------- Game labels (shared by filters and multiview) ---------- */
    const allProductions = $$('.exp-card, .show-card');
    const gameLabels = new Map();
    allProductions.forEach((card) => {
        const label = $('.exp-game, .tag-game', card);
        if (label && !gameLabels.has(card.dataset.game)) {
            gameLabels.set(card.dataset.game, label.textContent.trim());
        }
    });

    /* ---------- Experience filters ---------- */
    const grid = $('[data-exp-grid]');
    const filterBar = $('[data-filters]');
    const filterStatus = $('[data-filter-status]');

    if (grid && filterBar) {
        const cards = $$('.exp-card', grid);
        const counts = new Map();
        cards.forEach((card) => counts.set(card.dataset.game, (counts.get(card.dataset.game) || 0) + 1));

        const makeChip = (key, label, count) => {
            const chip = document.createElement('button');
            chip.type = 'button';
            chip.className = 'filter';
            chip.dataset.filter = key;
            if (key !== 'all') chip.dataset.game = key;
            chip.setAttribute('aria-pressed', String(key === 'all'));
            chip.append(label, ' ');
            const num = document.createElement('span');
            num.className = 'filter-count';
            num.textContent = count;
            chip.append(num);
            return chip;
        };

        const chips = [makeChip('all', 'All', cards.length)];
        counts.forEach((count, key) => chips.push(makeChip(key, gameLabels.get(key), count)));
        filterBar.append(...chips);

        const applyFilter = (key) => {
            chips.forEach((chip) => chip.setAttribute('aria-pressed', String(chip.dataset.filter === key)));

            const shown = cards.filter((card) => {
                const match = key === 'all' || card.dataset.game === key;
                card.hidden = !match;
                card.classList.remove('is-entering');
                return match;
            });

            void grid.offsetWidth; // one reflow so the entrance animation restarts
            shown.forEach((card, i) => {
                card.style.setProperty('--delay', '0s');
                card.style.setProperty('--n', i);
                card.classList.add('is-visible', 'is-entering');
            });

            if (filterStatus) {
                const label = key === 'all' ? 'all games' : gameLabels.get(key);
                filterStatus.textContent = `Showing ${shown.length} ${shown.length === 1 ? 'event' : 'events'} for ${label}`;
            }
        };

        filterBar.addEventListener('click', (e) => {
            const chip = e.target.closest('.filter');
            if (chip) applyFilter(chip.dataset.filter);
        });
    }

    /* ---------- Hero stats (kept in sync with the cards) ---------- */
    const stats = {
        games: gameLabels.size,
        productions: allProductions.length,
        regular: $$('.show-card').length,
    };
    Object.entries(stats).forEach(([name, target]) => {
        const el = $(`[data-stat="${name}"]`);
        if (!el) return;
        if (reduceMotion) {
            el.textContent = target;
            return;
        }
        const start = performance.now();
        const duration = 1200;
        const step = (now) => {
            const t = Math.min((now - start) / duration, 1);
            el.textContent = Math.round(target * (1 - Math.pow(1 - t, 3)));
            if (t < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
    });

    /* ---------- Hero: time-of-day timecode at 25 fps ---------- */
    const timecodes = $$('[data-timecode]');
    const hero = $('.hero');
    const pad = (n) => String(n).padStart(2, '0');
    let heroVisible = true;
    let lastFrame = -1;

    const renderTimecode = () => {
        const d = new Date();
        const frame = Math.floor(d.getMilliseconds() / 40);
        if (frame === lastFrame) return;
        lastFrame = frame;
        const tc = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}:${pad(frame)}`;
        timecodes.forEach((el) => { el.textContent = tc; });
    };

    const tick = () => {
        if (!heroVisible) return;
        renderTimecode();
        requestAnimationFrame(tick);
    };

    /* ---------- Hero: multiview cuts PVW to PGM ---------- */
    const pgm = $('.mv-pgm');
    const pvw = $('.mv-pvw');
    const feedOrder = [...gameLabels.keys()];
    let nextFeed = 0;
    let cutTimer = null;

    const setFeed = (tile, key) => {
        tile.dataset.game = key;
        $('.mv-feed', tile).textContent = gameLabels.get(key);
    };

    const cut = () => {
        setFeed(pgm, pvw.dataset.game);
        let key;
        do { key = feedOrder[nextFeed++ % feedOrder.length]; } while (key === pgm.dataset.game);
        setFeed(pvw, key);
        pgm.classList.remove('is-cut');
        void pgm.offsetWidth;
        pgm.classList.add('is-cut');
    };

    if (hero && !reduceMotion) {
        new IntersectionObserver(([entry]) => {
            heroVisible = entry.isIntersecting;
            if (heroVisible) {
                requestAnimationFrame(tick);
                if (pgm && pvw && feedOrder.length > 2 && !cutTimer) cutTimer = setInterval(cut, 3200);
            } else {
                clearInterval(cutTimer);
                cutTimer = null;
            }
        }).observe(hero);
    } else {
        renderTimecode();
        setInterval(renderTimecode, 1000);
    }

    /* ---------- Copy to clipboard ---------- */
    $$('[data-copy]').forEach((btn) => {
        const label = $('[data-copy-label]', btn);
        const original = label.textContent;
        let resetTimer;
        btn.addEventListener('click', async () => {
            try {
                await navigator.clipboard.writeText(btn.dataset.copy);
                label.textContent = 'Copied';
            } catch {
                label.textContent = 'Copy failed';
            }
            clearTimeout(resetTimer);
            resetTimer = setTimeout(() => { label.textContent = original; }, 2000);
        });
    });

    /* ---------- Footer year ---------- */
    $$('[data-year]').forEach((el) => { el.textContent = new Date().getFullYear(); });
})();
