/* ==========================================================
   ركية — السكربت
   1) كتابة الشعار بالخط (افتتاحية)
   2) الحركة عند التمرير
   3) أقسام المنيو الثابتة + تتبّع القسم الحالي
   4) عارض الصور
   ========================================================== */
(function () {
  'use strict';

  var root = document.documentElement;
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------------------------------------------------------
     1) كتابة الشعار
     كل حرف من الشعار الأصلي (محوّل إلى SVG بنفس الشكل تماماً)
     مغطّى بقناع؛ القناع خطّ ريشة يُرسم تدريجياً على مسار الحرف
     بترتيب الكتابة: الراء ← الكاف والياء والتاء (جرّة واحدة) ← العلامات والنقاط.
     السرعة تتغيّر حسب انحناء المسار: أبطأ في المنحنيات وأسرع في المدّات.
     --------------------------------------------------------- */
  function runIntro(done) {
    var intro = document.getElementById('intro');
    if (!intro || !root.classList.contains('intro-on')) { done(); return; }

    var svg = intro.querySelector('.intro__logo');
    var nib = intro.querySelector('.intro__nib');
    var pens = Array.prototype.slice.call(intro.querySelectorAll('.pen'));
    var finished = false;

    // التوقيت (ميلي ثانية) لكل جرّة: [المدة، الاستراحة قبلها]
    var timing = {
      'ra':         [720, 150],
      'body':       [1750, 140],
      'kaf-mark':   [170, 130],
      'kasra':      [190, 50],
      'tooth-mark': [140, 50],
      'shadda':     [230, 60],
      'ya-dots':    [170, 60],
      'ta-dots':    [170, 50]
    };

    // بناء جدول "زمن ← طول" لكل جرّة حسب الانحناء
    var strokes = pens.map(function (p) {
      var L = p.getTotalLength();
      var N = 90, pts = [];
      for (var i = 0; i <= N; i++) pts.push(p.getPointAtLength(L * i / N));
      var times = [0];
      for (var j = 1; j <= N; j++) {
        var a0 = j > 1 ? Math.atan2(pts[j - 1].y - pts[j - 2].y, pts[j - 1].x - pts[j - 2].x) : null;
        var a1 = Math.atan2(pts[j].y - pts[j - 1].y, pts[j].x - pts[j - 1].x);
        var turn = 0;
        if (a0 !== null) { turn = Math.abs(a1 - a0); if (turn > Math.PI) turn = 2 * Math.PI - turn; }
        var edge = Math.min(j, N - j) / N;                    // بداية ونهاية الجرّة أبطأ قليلاً
        var w = 1 + turn * 7 + (edge < 0.08 ? (0.08 - edge) * 6 : 0);
        times.push(times[j - 1] + w);
      }
      var total = times[N];
      for (var k = 0; k <= N; k++) times[k] /= total;
      p.style.strokeDasharray = L + ' ' + (L + 1);
      p.style.strokeDashoffset = L;
      var t = timing[p.getAttribute('data-stroke')] || [300, 60];
      return { el: p, L: L, pts: pts, times: times, N: N, dur: t[0], gap: t[1] };
    });

    // جدول زمني متسلسل
    var clock = 250;
    strokes.forEach(function (s) { s.start = clock + s.gap; s.end = s.start + s.dur; clock = s.end; });
    var writeEnd = clock;

    function lengthAt(s, u) {        // u: نسبة الزمن 0..1 → نسبة الطول
      var t = s.times, lo = 0, hi = s.N;
      while (hi - lo > 1) { var mid = (lo + hi) >> 1; if (t[mid] < u) lo = mid; else hi = mid; }
      var span = t[hi] - t[lo] || 1;
      return (lo + (u - t[lo]) / span) / s.N;
    }

    var t0 = null;
    function frame(now) {
      if (finished) return;
      if (t0 === null) t0 = now;
      var el = now - t0, active = null;
      for (var i = 0; i < strokes.length; i++) {
        var s = strokes[i];
        if (el <= s.start) { s.el.style.strokeDashoffset = s.L; continue; }
        if (el >= s.end) { s.el.style.strokeDashoffset = 0; continue; }
        var f = lengthAt(s, (el - s.start) / s.dur);
        s.el.style.strokeDashoffset = s.L * (1 - f);
        active = { s: s, f: f };
      }
      if (active) {
        var p = active.s.pts[Math.min(active.s.N, Math.round(active.f * active.s.N))];
        nib.setAttribute('cx', p.x); nib.setAttribute('cy', p.y);
        intro.classList.add('is-writing');
      } else {
        intro.classList.remove('is-writing');
      }
      if (el < writeEnd) requestAnimationFrame(frame);
      else finish(false);
    }

    function finish(skipped) {
      if (finished) return;
      finished = true;
      intro.classList.remove('is-writing');
      // الشكل النهائي = الشعار الأصلي بالضبط (بدون أقنعة)
      svg.querySelectorAll('use[mask]').forEach(function (u) { u.removeAttribute('mask'); });
      intro.classList.add('is-done');
      setTimeout(function () {
        intro.classList.add('is-leaving');
        root.classList.remove('intro-on');
        try { sessionStorage.setItem('rk-intro-seen', '1'); } catch (e) {}
        done();
        setTimeout(function () { intro.remove(); }, 1000);
      }, skipped ? 150 : 950);
    }

    var skip = document.getElementById('introSkip');
    intro.addEventListener('click', function () { finish(true); });
    if (skip) skip.addEventListener('click', function (e) { e.stopPropagation(); finish(true); });

    // انتظار الخط قبل البدء لتجنب أي تقطيع
    requestAnimationFrame(function () { requestAnimationFrame(frame); });
  }

  /* ---------------------------------------------------------
     2) الحركة عند التمرير — تعمل مرة واحدة لكل عنصر
     --------------------------------------------------------- */
  function initReveal() {
    var els = document.querySelectorAll('[data-reveal]');
    // تدرّج بسيط داخل المجموعات
    document.querySelectorAll('[data-stagger]').forEach(function (group) {
      var kids = group.querySelectorAll(':scope > [data-reveal]');
      kids.forEach(function (k, i) { k.style.setProperty('--d', Math.min(i, 6) * 80 + 'ms'); });
    });

    if (reduceMotion || !('IntersectionObserver' in window)) {
      els.forEach(function (e) { e.classList.add('is-visible'); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) {
          en.target.classList.add('is-visible');
          io.unobserve(en.target);           // لا إعادة تشغيل عند الصعود والنزول
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
    els.forEach(function (e) { io.observe(e); });
  }

  /* ---------------------------------------------------------
     3) أقسام المنيو
     --------------------------------------------------------- */
  function initCats() {
    var nav = document.getElementById('cats');
    if (!nav) return;
    var links = Array.prototype.slice.call(nav.querySelectorAll('.cat'));
    var track = nav.querySelector('.cats__track');
    var blocks = links.map(function (a) { return document.querySelector(a.getAttribute('href')); });
    var lock = false, current = null;

    function setActive(i) {
      if (current === i) return;
      current = i;
      links.forEach(function (a, j) { a.classList.toggle('is-active', i === j); });
      var a = links[i];
      var left = a.offsetLeft - (track.clientWidth - a.clientWidth) / 2;
      track.scrollTo({ left: left, behavior: reduceMotion ? 'auto' : 'smooth' });
    }

    links.forEach(function (a, i) {
      a.addEventListener('click', function () {
        setActive(i); lock = true;
        clearTimeout(a._t); a._t = setTimeout(function () { lock = false; }, 900);
      });
    });

    function onScroll() {
      if (lock) return;
      var line = (parseInt(getComputedStyle(root).getPropertyValue('--top-h'), 10) || 64) + 90;
      var idx = 0;
      blocks.forEach(function (b, i) { if (b && b.getBoundingClientRect().top - line <= 0) idx = i; });
      setActive(idx);
    }
    var ticking = false;
    window.addEventListener('scroll', function () {
      if (!ticking) { ticking = true; requestAnimationFrame(function () { onScroll(); ticking = false; }); }
    }, { passive: true });
  }

  /* ---------------------------------------------------------
     4) عارض الصور
     --------------------------------------------------------- */
  function initLightbox() {
    var box = document.getElementById('lightbox');
    if (!box) return;
    var img = box.querySelector('img');
    var lastFocus = null;
    function close() { box.hidden = true; document.body.style.overflow = ''; if (lastFocus) lastFocus.focus(); }
    document.querySelectorAll('.shot').forEach(function (b) {
      b.addEventListener('click', function () {
        var src = b.querySelector('img');
        img.src = src.currentSrc || src.src; img.alt = src.alt;
        lastFocus = b; box.hidden = false; document.body.style.overflow = 'hidden';
        box.querySelector('.lightbox__close').focus();
      });
    });
    box.addEventListener('click', function (e) { if (e.target !== img) close(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !box.hidden) close(); });
  }

  /* ---------------------------------------------------------
     التشغيل
     --------------------------------------------------------- */
  initCats();
  initLightbox();
  var startReveal = function () { initReveal(); };
  if (document.fonts && document.fonts.ready && root.classList.contains('intro-on')) {
    document.fonts.ready.then(function () { runIntro(startReveal); });
  } else {
    runIntro(startReveal);
  }
})();
