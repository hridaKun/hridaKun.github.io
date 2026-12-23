// Moving between the public pages. Following a link swaps only the content under the top bar,
// so the bar and the background never reload. If anything goes wrong, links work as ordinary links.
(function () {
  'use strict';
  var root = document.documentElement;
  var bar = document.querySelector('.pf-nav');
  var nav = bar && bar.querySelector('nav');
  if (!nav) return;
  function calm() { return matchMedia('(prefers-reduced-motion: reduce)').matches; }

  // ---------- the line under the current tab ----------
  var mark = document.createElement('span');
  mark.className = 'pf-nav__mark';
  mark.setAttribute('aria-hidden', 'true');
  nav.appendChild(mark);
  nav.classList.add('has-mark');
  function place(slide) {
    var tab = nav.querySelector('[aria-current]');
    var before = getComputedStyle(mark), from = { transform: before.transform, opacity: before.opacity };
    if (tab) {
      var box = tab.getBoundingClientRect(), base = nav.getBoundingClientRect();
      var at = 'translate(' + (box.left - base.left) + 'px, ' + (box.bottom - base.top - 2) + 'px) scaleX(' + box.width + ')';
      if (from.opacity === '0') from.transform = at; // nothing to slide from: just fade in
      mark.style.transform = at;
    }
    mark.style.opacity = tab ? 1 : 0;
    if (slide && !calm() && mark.animate) {
      var to = getComputedStyle(mark);
      mark.animate([from, { transform: to.transform, opacity: to.opacity }], { duration: 280, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' });
    }
  }
  function measure() {
    root.style.setProperty('--nav-h', bar.offsetHeight + 'px'); // the frosted glass behind the bar
    place(false);
  }
  measure();
  if (window.ResizeObserver) new ResizeObserver(measure).observe(bar);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);

  // ---------- project cards ----------
  // Side by side, each card keeps its own height and the next one in its column moves up under it.
  // The order stays left to right. Without this, both cards in a row are simply equally tall.
  var cards, widths = window.ResizeObserver && new ResizeObserver(pack);
  function pack() {
    if (!cards) return;
    var all = Array.prototype.slice.call(cards.children);
    // Back to a plain grid first, then measure everything, then write. Mixing the two would briefly collapse the page.
    cards.classList.remove('is-packed');
    all.forEach(function (card) { card.style.gridColumn = card.style.gridRowEnd = ''; });
    var columns = getComputedStyle(cards).gridTemplateColumns.split(' ').length;
    if (columns < 2) return;
    var gap = parseFloat(getComputedStyle(cards).columnGap) || 0;
    cards.style.alignItems = 'start';
    var heights = all.map(function (card) { return card.offsetHeight; });
    cards.style.alignItems = '';
    all.forEach(function (card, i) {
      card.style.gridColumn = i % columns + 1;
      card.style.gridRowEnd = 'span ' + Math.ceil(heights[i] + gap);
    });
    cards.classList.add('is-packed');
  }
  function findCards() {
    if (widths) widths.disconnect();
    cards = document.querySelector('.pf-projects');
    pack();
    if (cards && widths) widths.observe(cards.parentNode); // its width, or the text's, has changed
  }
  findCards();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(pack);

  // ---------- moving ----------
  if (!window.fetch || !window.DOMParser || !window.URL) return;

  // These stay while the address changes, so they must not depend on it.
  bar.querySelectorAll('a[href]').forEach(function (a) { a.href = a.href; });
  document.querySelectorAll('link[rel=icon]').forEach(function (l) { l.href = l.href; });

  function plain(path) { return path.replace(/index\.html$/, '').replace(/\/+$/, ''); }
  var shown = plain(location.pathname), trip = 0, ready = {};

  function get(path) { // a page asked for in the last few seconds is not asked for twice
    var had = ready[path];
    if (had && Date.now() - had.at < 10000) return had.text;
    var text = fetch(path).then(function (r) {
      if (!r.ok) throw new Error(r.status);
      return r.text();
    });
    ready[path] = { at: Date.now(), text: text };
    text.catch(function () { delete ready[path]; });
    return text;
  }
  function ours(a) { // a link to another page of this site, or null
    if (!a || a.target || a.hasAttribute('download') || a.origin !== location.origin) return null;
    var last = a.pathname.split('/').pop();
    if (/\/admin(\/|$)/.test(a.pathname) || (last.indexOf('.') >= 0 && !/\.html$/.test(last))) return null;
    return a;
  }
  // The parts that are kept must be the same on the next page. A page with a script of its own loads normally.
  function fits(next) {
    var there = next.documentElement.dataset, here = root.dataset, name = next.querySelector('.pf-nav__name');
    return next.querySelector('main') && next.querySelector('.pf-footer') && !next.querySelector('[data-page-script]') &&
      name && name.textContent === bar.querySelector('.pf-nav__name').textContent &&
      next.querySelector('.pf-nav__links').textContent === nav.querySelector('.pf-nav__links').textContent &&
      there.light === here.light && there.dark === here.dark && there.background === here.background;
  }
  function keepPlace() { history.replaceState({ y: window.scrollY }, ''); }

  function show(url, y) { // y: where the visitor was, when going back
    var mine = ++trip;
    get(url.pathname).then(function (text) {
      if (mine !== trip) return; // another link was followed meanwhile
      var next = new DOMParser().parseFromString(text, 'text/html');
      if (!fits(next)) throw new Error('needs a full load');
      if (y === undefined) { keepPlace(); history.pushState({ y: 0 }, '', url.href); }
      shown = plain(url.pathname);
      document.title = next.title;
      var main = document.adoptNode(next.querySelector('main'));
      main.classList.add('is-arriving');
      document.querySelector('main').replaceWith(main);
      document.querySelector('.pf-footer').replaceWith(document.adoptNode(next.querySelector('.pf-footer')));
      var tabs = nav.querySelectorAll('.pf-nav__links a');
      next.querySelectorAll('.pf-nav__links a').forEach(function (a, i) {
        if (a.hasAttribute('aria-current')) tabs[i].setAttribute('aria-current', 'page'); else tabs[i].removeAttribute('aria-current');
      });
      place(true);
      findCards(); // before scrolling, because it changes the page's height
      var target = null;
      try { target = url.hash && document.getElementById(decodeURIComponent(url.hash.slice(1))); } catch (e) {}
      window.scrollTo(0, y || 0);
      if (target && !y) target.scrollIntoView();
      if (document.activeElement === document.body) { main.tabIndex = -1; main.focus({ preventScroll: true }); } // the link that was used is gone
      document.dispatchEvent(new Event('pagechange'));
    }).catch(function () {
      if (mine !== trip) return;
      if (y === undefined) location.href = url.href; else location.reload();
    });
  }

  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    var a = ours(e.target.closest('a[href]'));
    if (!a) return;
    if (plain(a.pathname) === shown) {
      if (a.hash) return; // a place on this page
      e.preventDefault();
      trip++;
      window.scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' });
      return;
    }
    e.preventDefault();
    show(new URL(a.href));
  });
  // Fetch a page as soon as someone looks likely to open it.
  function ahead(e) {
    var a = ours(e.target.closest && e.target.closest('a[href]'));
    if (a && plain(a.pathname) !== shown) get(a.pathname).catch(function () {});
  }
  document.addEventListener('pointerover', ahead, { passive: true });
  document.addEventListener('focusin', ahead);

  history.scrollRestoration = 'manual'; // the content arrives after the browser would have scrolled
  window.addEventListener('popstate', function (e) {
    var y = (e.state && e.state.y) || 0;
    if (plain(location.pathname) !== shown) show(new URL(location.href), y);
    else if (e.state) window.scrollTo(0, y);
  });
  window.addEventListener('pagehide', keepPlace);
  if (history.state && history.state.y) window.scrollTo(0, history.state.y); // after a reload
})();
