// Scroll animations for the public pages. Does nothing when the visitor prefers reduced motion
// (theme.js then leaves the "js" class off, and site.css shows everything without animation).
(function () {
  'use strict';
  var root = document.documentElement;
  if (!root.classList.contains('js')) return;

  // 1. Fade-and-rise for anything marked .pf-reveal as it enters the window.
  var io;
  function reveal() {
    if (io) io.disconnect();
    var reveals = document.querySelectorAll('.pf-reveal');
    if (!('IntersectionObserver' in window)) {
      reveals.forEach(function (el) { el.classList.add('is-in'); });
      return;
    }
    io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e, i) {
        if (!e.isIntersecting) return;
        e.target.style.setProperty('--delay', Math.min(i, 6) * 45 + 'ms');
        e.target.classList.add('is-in');
        io.unobserve(e.target);
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.1 });
    reveals.forEach(function (el) { io.observe(el); });
  }

  // 2. Scroll-linked motion: the introduction recedes, the timeline line draws itself,
  //    and each entry lights up as the line reaches its dot.
  var intro, introInner, timeline, items, dots, ticking = false;
  function find() {
    intro = document.querySelector('.pf-intro');
    introInner = document.querySelector('.pf-intro__inner');
    timeline = document.querySelector('.pf-tl');
    items = timeline ? Array.prototype.slice.call(timeline.querySelectorAll('.pf-tl__item')) : [];
    dots = items.map(function (it) { return it.querySelector('.pf-tl__dot'); });
  }

  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

  function update() {
    ticking = false;
    var vh = window.innerHeight;
    var y = window.scrollY || window.pageYOffset;
    root.style.setProperty('--sy', String(Math.round(y)));
    root.style.setProperty('--lift', clamp(y / 80).toFixed(3)); // the bar turns to glass over the first bit of scrolling

    if (intro && introInner && timeline) {
      intro.style.setProperty('--hp', clamp(y / (intro.offsetHeight * 0.8)).toFixed(3));
    }

    if (timeline) {
      // The "head" of the line sits at 62% of the window height, and runs to the
      // bottom of the window as the page ends so the last entry always completes.
      var remaining = root.scrollHeight - (y + vh);
      var head = Math.max(vh * 0.62, vh - remaining);
      var box = timeline.getBoundingClientRect();
      timeline.style.setProperty('--p', clamp((head - box.top) / box.height).toFixed(4));
      for (var i = 0; i < items.length; i++) {
        var d = dots[i].getBoundingClientRect();
        var reached = d.top + d.height / 2 <= head + 1;
        if (reached || d.top < vh - 40) items[i].classList.add('is-in'); // shown once on screen, lit once the line gets there
        items[i].classList.toggle('is-active', reached);
      }
    }
  }

  function onScroll() {
    if (!ticking) { ticking = true; window.requestAnimationFrame(update); }
  }

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  function start() { reveal(); find(); update(); }
  document.addEventListener('pagechange', start); // sent by pages.js when the content is swapped
  start();
})();
