// The quiet moving background. "stars" or "synapses", from <html data-background>.
// Tune it here: brightness, amount and speed.
(function () {
  var STARS = {
    spacing: 88, drift: 4,                                  // px between stars, px per second
    dark: { small: 0.9, big: 3, dim: 0.3, bright: 0.95 },     // radius range in px, opacity range
    light: { small: 1, big: 3, dim: 0.4, bright: 0.95 }
  };
  // Colours come from the chosen palette: some stars take its text colour, the rest its accent.
  var ACCENTED = { dark: 0.45, light: 0.8 }; // how many take the accent
  // Physics: on the home page the photo has mass, and stars bend around it (gravitational lensing).
  var LENS = 1.12; // Einstein radius, in photo radii
  // Synapses take the palette's text colour: near-black in light mode, near-white in dark mode.
  var SYNAPSES = {
    spacing: 170, sway: 14, pace: 0.35,        // px between cells, how far and how fast they sway
    line: 0.11, node: 0.2, signal: 0.28,       // opacity of lines, cells and signals
    signals: 14, rate: 5, speed: 300           // most signals at once, new ones per second, px per second
  };
  var BEHIND_TEXT = 0.55; // everything is dimmed by this much behind the text column

  var root = document.documentElement;
  var kind = root.dataset.background;
  var canvas = document.createElement("canvas");
  var ctx = canvas.getContext("2d");
  if (!ctx || (kind !== "stars" && kind !== "synapses")) return;
  canvas.className = "pf-backdrop";
  canvas.setAttribute("aria-hidden", "true");
  document.body.prepend(canvas);

  var still = matchMedia("(prefers-reduced-motion: reduce)");
  var w = 0, h = 0, ink, mark, accent, dark, stars = [], mass = null, nodes = [], signals = [], last = 0, lastY = 0;

  function rand(a, b) { return a + random() * (b - a); }
  function colours() {
    var s = getComputedStyle(root);
    ink = s.getPropertyValue("--ink").trim();
    mark = s.getPropertyValue("--line-strong").trim();
    accent = s.getPropertyValue("--accent").trim();
    dark = root.dataset.theme === "dark";
  }
  // 1 in the margins, BEHIND_TEXT over the text column, with a soft edge between.
  function fade(x) {
    var out = (Math.abs(x - w / 2) - Math.min(w / 2, 640)) / 120;
    return BEHIND_TEXT + (1 - BEHIND_TEXT) * Math.min(1, Math.max(0, out));
  }
  function dot(x, y, r, colour, alpha) {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 7);
    ctx.fill();
  }

  function halo(x, y, r, colour, alpha) { // colour is #rrggbb, so adding 00 makes it transparent
    var g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, colour);
    if (dark) { // light falls off quickly and then lingers, as it does round a real star
      g.addColorStop(0.18, colour + "80");
      g.addColorStop(0.42, colour + "2b");
      g.addColorStop(0.7, colour + "0c");
    }
    g.addColorStop(1, colour + "00");
    dot(x, y, r, g, alpha);
  }

  // The same sky carries on from page to page: its layout and clock are kept until the tab is closed.
  var sky;
  try { sky = JSON.parse(sessionStorage.getItem("sky")); } catch (e) {}
  if (!sky || !sky.seed || !sky.start) {
    sky = { seed: 1 + Math.floor(Math.random() * 2147483645), start: Date.now() };
    try { sessionStorage.setItem("sky", JSON.stringify(sky)); } catch (e) {}
  }
  var state = sky.seed;
  function random() { state = (state * 16807) % 2147483647; return state / 2147483647; }

  // ---- stars ----
  function seedStars() {
    stars = [];
    for (var n = Math.round(w * h / (STARS.spacing * STARS.spacing)); n > 0; n--)
      stars.push({ x: rand(0, w), y: rand(0, h), near: Math.pow(random(), 2.6), // most are far away: small and faint
        phase: rand(0, 7), pace: rand(0.5, 1.4), tone: random() });
  }
  function drawStars(t) {
    var look = dark ? STARS.dark : STARS.light;
    var cx = mass && mass.x, cy = mass && mass.y - scrollY, ring = mass && mass.r * LENS;
    stars.forEach(function (s) {
      var x = (s.x + t * STARS.drift * (0.4 + s.near)) % w;
      var y = (((s.y - scrollY * 0.06 * (0.3 + s.near)) % h) + h) % h; // nearer stars move a little more as you scroll
      var alpha = (look.dim + s.near * (look.bright - look.dim)) * (0.75 + 0.25 * Math.sin(s.phase + t * s.pace)) * fade(x);
      if (mass) {
        // Lens equation for a point mass: a star truly at distance b appears at (b + sqrt(b^2 + 4 ring^2)) / 2,
        // and looks brighter the closer it lines up.
        var dx = x - cx, dy = y - cy, b = Math.hypot(dx, dy) || 1, u = b / ring;
        var seen = (b + Math.sqrt(b * b + 4 * ring * ring)) / 2;
        x = cx + dx / b * seen;
        y = cy + dy / b * seen;
        alpha *= Math.min(1.6, (u * u + 2) / (u * Math.sqrt(u * u + 4)));
      }
      var r = look.small + s.near * (look.big - look.small), colour = s.tone < (dark ? ACCENTED.dark : ACCENTED.light) ? accent : (dark ? ink : mark);
      if (dark ? r > 1.15 : r > 1.6) halo(x, y, r * (dark ? 7 : 4), colour, alpha * (dark ? 0.5 : 0.4)); // the nearest ones glow a little
      dot(x, y, r, colour, Math.min(1, alpha));
    });
  }

  function placeMass() {
    var photo = document.querySelector(".pf-portrait__img");
    mass = null;
    if (kind !== "stars" || !photo) return;
    var box = photo.getBoundingClientRect();
    if (!box.width) { mass = null; return; }
    mass = { x: box.left + scrollX + box.width / 2, y: box.top + scrollY + box.height / 2, r: box.width / 2 };
  }

  // ---- synapses ----
  function seedNodes() {
    nodes = [];
    signals = [];
    var gap = SYNAPSES.spacing;
    for (var y = -gap / 2; y < h + gap; y += gap)
      for (var x = -gap / 2; x < w + gap; x += gap)
        nodes.push({ x0: x + rand(-0.42, 0.42) * gap, y0: y + rand(-0.42, 0.42) * gap, phase: rand(0, 7), links: [], lit: 0 });
    nodes.forEach(function (a) {
      nodes.filter(function (b) { return b !== a; })
        .sort(function (b, c) { return Math.hypot(b.x0 - a.x0, b.y0 - a.y0) - Math.hypot(c.x0 - a.x0, c.y0 - a.y0); })
        .slice(0, 2)
        .forEach(function (b) {
          if (a.links.indexOf(b) < 0) { a.links.push(b); b.links.push(a); }
        });
    });
  }
  function send(from, back) {
    var ways = from.links.filter(function (n) { return n !== back; });
    if (ways.length) signals.push({ from: from, to: ways[Math.floor(Math.random() * ways.length)], at: 0 });
  }
  function drawSynapses(t, dt) {
    nodes.forEach(function (n) {
      n.x = n.x0 + Math.sin(t * SYNAPSES.pace + n.phase) * SYNAPSES.sway;
      n.y = n.y0 + Math.cos(t * SYNAPSES.pace * 0.85 + n.phase * 2) * SYNAPSES.sway;
      n.lit = Math.max(0, n.lit - dt * 1.6);
    });
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1;
    nodes.forEach(function (a) {
      a.links.forEach(function (b) {
        if (nodes.indexOf(a) > nodes.indexOf(b)) return; // each line once
        ctx.globalAlpha = SYNAPSES.line * fade((a.x + b.x) / 2);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      });
      dot(a.x, a.y, 1.7, ink, SYNAPSES.node * fade(a.x));
      if (a.lit) dot(a.x, a.y, 1.7 + a.lit * 2, ink, a.lit * SYNAPSES.signal * fade(a.x));
    });
    if (dt && nodes.length && signals.length < SYNAPSES.signals && Math.random() < dt * SYNAPSES.rate) send(nodes[Math.floor(Math.random() * nodes.length)]);
    var arrived = [];
    signals = signals.filter(function (s) {
      s.at += dt * SYNAPSES.speed / Math.hypot(s.to.x - s.from.x, s.to.y - s.from.y);
      if (s.at >= 1) {
        s.to.lit = 1;
        if (Math.random() < 0.75) arrived.push(s); // most signals carry on to another cell
        return false;
      }
      // a short bright streak travelling along the line
      var tail = Math.max(0, s.at - 0.3);
      var px = function (k) { return s.from.x + (s.to.x - s.from.x) * k; };
      var py = function (k) { return s.from.y + (s.to.y - s.from.y) * k; };
      ctx.globalAlpha = SYNAPSES.signal * fade(px(s.at));
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(px(tail), py(tail));
      ctx.lineTo(px(s.at), py(s.at));
      ctx.stroke();
      return true;
    });
    arrived.forEach(function (s) { send(s.to, s.from); });
  }

  function draw(ms, dt) {
    var t = (performance.timeOrigin + ms - sky.start) / 1000;
    ctx.clearRect(0, 0, w, h);
    if (kind === "stars") drawStars(t); else drawSynapses(t, dt);
    ctx.globalAlpha = 1;
  }
  function size() {
    // Phones change height as the address bar hides; don't start over for that.
    if (innerWidth === w && innerHeight <= h) return;
    w = innerWidth;
    h = Math.max(innerHeight, screen.width < 700 ? screen.height : 0);
    var ratio = Math.min(devicePixelRatio || 1, 2);
    canvas.width = w * ratio;
    canvas.height = h * ratio;
    canvas.style.width = w + "px";
    canvas.style.height = h + "px";
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    state = sky.seed;
    if (kind === "stars") seedStars(); else seedNodes();
    draw(last, 0);
  }
  function tick(ms) {
    if (still.matches) return;
    requestAnimationFrame(tick); // browsers pause this when the tab is hidden
    // About 30 frames a second is plenty for slow stars, except while scrolling. The quick signals need every frame.
    if (kind === "stars" && ms - last < 32 && scrollY === lastY) return;
    lastY = scrollY;
    draw(ms, Math.min(0.1, (ms - last) / 1000));
    last = ms;
  }

  colours();
  size();
  placeMass();
  draw(last, 0);
  addEventListener("resize", function () { size(); placeMass(); });
  addEventListener("load", placeMass);
  document.addEventListener("pagechange", placeMass);
  still.addEventListener("change", function () { requestAnimationFrame(tick); });
  new MutationObserver(function () { colours(); draw(last, 0); })
    .observe(root, { attributes: true, attributeFilter: ["data-theme"] });
  requestAnimationFrame(tick);
})();
