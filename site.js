(function () {
  // Pages swap in place instead of reloading (see the router at the bottom),
  // so everything here is either set up once and survives page changes (the
  // music, hover photos) or runs again for each page through setup().

  var API = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? '/api' : 'https://davidliu-work.vercel.app/api';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---- Watermark -----------------------------------------------------------------
  // The site only runs clean on davidliu.work. Inside another site's iframe it
  // stops loading, so nothing (the head included) runs there, and links out
  // instead. Anywhere else (a fork, a mirror, a saved copy, but not Google
  // Translate) every page gets davidliu.work stamped across it.
  var REAL = 'https://davidliu.work';
  var framed;
  try { framed = window.top !== window.self && window.top.location.origin !== location.origin; } catch (e) { framed = true; }
  if (framed) {
    window.stop();
    document.documentElement.classList.add('wm-framed');
    document.body.innerHTML = '<a class="wm-out" href="' + REAL + location.pathname + '" target="_blank" rel="noopener">' +
      '<b>davidliu.work</b><span>This site doesn\'t open inside other sites.</span><u>Open it in a new tab</u></a>';
    return;
  }
  if (!/^(davidliu\.work|www\.davidliu\.work|dahan8473\.github\.io|localhost|127\.0\.0\.1|\[::1\]|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|[\w-]+\.translate\.goog)$/.test(location.hostname)) {
    var stamp = document.createElement('div');
    stamp.className = 'wm';
    stamp.setAttribute('aria-hidden', 'true');
    var bar = document.createElement('a');
    bar.className = 'wm-bar';
    bar.textContent = 'Copied from davidliu.work. See the real one';
    // The router swaps pages without reloading, so the path is read on click.
    bar.href = REAL + location.pathname;
    bar.addEventListener('click', function () { bar.href = REAL + location.pathname; });
    document.body.append(stamp, bar);
  }
  // Long copies take the link with them. Typing fields copy as normal.
  document.addEventListener('copy', function (e) {
    var text = String(window.getSelection() || '');
    if (text.length < 100 || !e.clipboardData || (e.target.closest && e.target.closest('input, textarea, [contenteditable]'))) return;
    e.clipboardData.setData('text/plain', text + '\n\nFrom David Liu, ' + REAL + location.pathname);
    e.preventDefault();
  });

  // My local time, in Toronto
  var fmt = new Intl.DateTimeFormat('en-CA', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Toronto' });
  // How far Toronto is from the visitor, in hours. 0 when they're on the same time.
  function aheadOfYou(now) {
    try {
      var p = {};
      new Intl.DateTimeFormat('en-US', { timeZone: 'America/Toronto', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' })
        .formatToParts(now).forEach(function (x) { p[x.type] = x.value; });
      var there = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
      var here = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours(), now.getMinutes());
      return Math.round((there - here) / 900000) / 4;
    } catch (e) { return 0; }
  }
  function tick() {
    var now = new Date();
    var clock = document.getElementById('clock');
    if (clock) clock.textContent = fmt.format(now);
    var ahead = document.getElementById('ahead');
    if (ahead) {
      var h = aheadOfYou(now), n = Math.abs(h);
      ahead.textContent = h ? ' · ' + n + 'h ' + (h > 0 ? 'ahead of' : 'behind') + ' you' : '';
      ahead.parentNode.title = h ? 'My time in Toronto, ' + n + (n === 1 ? ' hour ' : ' hours ') + (h > 0 ? 'ahead of' : 'behind') + ' you' : 'My time in Toronto, same as yours';
    }
  }
  setInterval(tick, 30000);

  // Theme toggle, delegated so it survives the header being swapped.
  function syncTheme() {
    var dark = document.documentElement.getAttribute('data-theme') === 'dark';
    document.querySelectorAll('.theme-toggle').forEach(function (t) {
      t.setAttribute('aria-pressed', String(dark));
      t.setAttribute('aria-label', dark ? 'Switch to light theme' : 'Switch to dark theme');
    });
  }
  document.addEventListener('click', function (e) {
    if (!e.target.closest('.theme-toggle')) return;
    var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem('theme', next); } catch (err) {}
    syncTheme();
  });

  // ---- Guitar recordings ------------------------------------------------------
  // One audio element per track for the whole visit, so a track keeps playing
  // while you browse. The rows on the guitar page and the "now playing" button
  // in the header are just views of it.
  var TRACKS = [
    { src: '/media/guitar/capricho-arabe.mp3', title: 'Capricho Árabe · Tárrega', short: 'Capricho Árabe', by: 'Francisco Tárrega', dur: '5:28' },
    { src: '/media/guitar/tango-en-skai.mp3', title: 'Tango en Skaï · Dyens', short: 'Tango en Skaï', by: 'Roland Dyens', dur: '2:22' },
    { src: '/media/guitar/marieta.mp3', title: 'Marieta · Tárrega', short: 'Marieta', by: 'Francisco Tárrega', dur: '2:06' },
    { src: '/media/guitar/frog-galliard.mp3', title: 'The Frog Galliard · Dowland', short: 'The Frog Galliard', by: 'John Dowland', dur: '1:59' }
  ];
  var audio = new Audio();
  audio.preload = 'none';
  var current = -1;
  var EQ = '<span class="eq" aria-hidden="true"><i></i><i></i><i></i></span>';
  var PLAY = '<svg class="pl" viewBox="0 0 10 12" fill="currentColor" aria-hidden="true"><path d="M0 0l10 6-10 6z"/></svg>';
  var PAUSE = '<svg class="pa" viewBox="0 0 10 12" fill="currentColor" aria-hidden="true"><path d="M0 0h3.2v12H0zM6.8 0H10v12H6.8z"/></svg>';

  function playing() { return current >= 0 && !audio.paused; }
  function toggle(i) {
    if (i === current && !audio.paused) { audio.pause(); return; }
    if (i !== current) { current = i; audio.src = TRACKS[i].src; }
    audio.play().catch(function () {});
  }
  function render() {
    document.querySelectorAll('#guitar-tracks .track').forEach(function (row, i) {
      var on = i === current && !audio.paused;
      row.classList.toggle('playing', on);
      var btn = row.querySelector('button');
      btn.setAttribute('aria-pressed', String(on));
      btn.setAttribute('aria-label', (on ? 'Pause ' : 'Play ') + TRACKS[i].title);
      if (i !== current) {
        row.querySelector('.t-fill').style.width = '0%';
        row.querySelector('.t-dur').textContent = TRACKS[i].dur;
      }
    });
    var now = document.querySelector('.playing-now');
    if (now) {
      now.classList.toggle('on', playing());
      if (playing()) {
        now.querySelector('.np-title').textContent = TRACKS[current].short;
        now.setAttribute('aria-label', 'Pause ' + TRACKS[current].title);
      }
    }
  }
  ['play', 'pause', 'ended'].forEach(function (ev) { audio.addEventListener(ev, render); });
  // Someone started playing the 3D guitar: the recording steps aside.
  document.addEventListener('dl:guitar-play', function () { if (!audio.paused) audio.pause(); });
  audio.addEventListener('ended', function () { current = -1; render(); });
  audio.addEventListener('timeupdate', function () {
    var row = document.querySelectorAll('#guitar-tracks .track')[current];
    if (row && audio.duration) {
      row.querySelector('.t-fill').style.width = (audio.currentTime / audio.duration) * 100 + '%';
      row.querySelector('.t-dur').textContent = clock(audio.currentTime) + ' / ' + TRACKS[current].dur;
    }
  });

  function clock(t) { t = Math.floor(t); return Math.floor(t / 60) + ':' + ('0' + (t % 60)).slice(-2); }
  function mountTracks() {
    var mount = document.getElementById('guitar-tracks');
    if (mount && !mount.childElementCount) {
      TRACKS.forEach(function (t, i) {
        var row = document.createElement('div');
        row.className = 'track';
        row.innerHTML = '<span class="t-n">0' + (i + 1) + '</span><button type="button">' + PLAY + PAUSE + '</button>' +
          '<span class="t-name"><span class="t-title"></span>' + EQ + '<span class="t-by"></span></span>' +
          '<span class="t-dur"></span><span class="t-bar"><span class="t-fill"></span></span>';
        row.querySelector('.t-title').textContent = t.short;
        row.querySelector('.t-by').textContent = t.by;
        row.querySelector('.t-dur').textContent = t.dur;
        // The whole row plays or pauses (the button inside included); the bar seeks instead.
        row.addEventListener('click', function (e) { if (!e.target.closest('.t-bar')) toggle(i); });
        // Click the bar to jump around in the piece.
        row.querySelector('.t-bar').addEventListener('click', function (e) {
          var r = e.currentTarget.getBoundingClientRect(), at = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
          var seek = function () { if (audio.duration) audio.currentTime = at * audio.duration; };
          if (i === current) return seek();
          toggle(i);
          audio.addEventListener('loadedmetadata', seek, { once: true });
        });
        mount.appendChild(row);
      });
    }
    // The header's "now playing" control, on every page.
    var end = document.querySelector('.top .end');
    if (end && !end.querySelector('.playing-now')) {
      var now = document.createElement('button');
      now.type = 'button';
      now.className = 'playing-now';
      now.innerHTML = EQ + '<span class="np-title"></span>';
      now.addEventListener('click', function () { if (current >= 0) toggle(current); });
      end.insertBefore(now, end.firstChild);
    }
    render();
  }

  // ---- Hover photos -------------------------------------------------------------
  // Add data-photo="/media/..." to any element. Delegated, so new pages just work.
  if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    var img = document.createElement('img');
    img.className = 'hover-photo';
    img.alt = '';
    document.body.appendChild(img);
    var x = 0, y = 0, tx = 0, ty = 0, raf = null, shown = null;
    var frame = function () {
      var k = reduce ? 1 : 0.18;
      x += (tx - x) * k;
      y += (ty - y) * k;
      img.style.transform = 'translate(' + x + 'px,' + y + 'px)';
      if (shown) raf = requestAnimationFrame(frame);
    };
    document.addEventListener('mousemove', function (e) {
      tx = Math.min(e.clientX + 28, window.innerWidth - 268);
      ty = Math.max(12, e.clientY - 180);
    });
    document.addEventListener('mouseover', function (e) {
      var el = e.target.closest && e.target.closest('[data-photo]');
      if (el === shown) return;
      shown = el;
      cancelAnimationFrame(raf);
      if (!el) { img.classList.remove('on'); return; }
      img.src = el.getAttribute('data-photo');
      x = tx; y = ty;
      img.classList.add('on');
      raf = requestAnimationFrame(frame);
    });
  }

  // ---- Resume notes -------------------------------------------------------------
  // Hover an entry and its note shows up in the margin; click to keep it there.
  // Narrow screens and touch open it inline on tap instead.
  var margin = window.matchMedia('(min-width: 1280px) and (hover: hover)');
  var hovered = null;
  var pinned = null;
  function showNote() {
    var on = (margin.matches && hovered) || pinned;
    document.querySelectorAll('.r-item:not(.plain)').forEach(function (el) {
      el.classList.toggle('on', el === on);
      el.classList.toggle('pinned', el === pinned);
    });
  }
  function pin(el) { pinned = pinned === el ? null : el; showNote(); }
  window.dlPin = function (el) { if (pinned !== el) pin(el); };
  document.addEventListener('mouseover', function (e) {
    var el = e.target.closest && e.target.closest('.r-item:not(.plain)');
    if (el === hovered) return;
    hovered = el;
    showNote();
  });
  document.addEventListener('click', function (e) {
    var el = e.target.closest('.r-item:not(.plain)');
    if (el && !e.target.closest('a')) pin(el);
  });
  document.addEventListener('keydown', function (e) {
    var el = e.target.closest && e.target.closest('.r-item:not(.plain)');
    if (el && e.target === el && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); pin(el); }
    if (e.key === 'Escape' && pinned) pin(pinned);
  });

  // ---- Note wall ------------------------------------------------------------------
  // A big wall where each note stays wherever its writer stuck it, tilted a few
  // degrees, newer ones on top. Click a note to bring it into focus. The pad in
  // the corner: write a note, then click the spot on the wall to stick it.
  var when = new Intl.DateTimeFormat('en-CA', { month: 'short', day: 'numeric' });
  // The wall in its own units; it scales to fit, and scrolls sideways on phones.
  var VW = 1200, VH = 780, NS = 150;
  var WELCOME = { id: 'welcome', message: 'hi! leave me a note. say hi, or tell me something cool :)', name: 'david', pinned: true, x: 0.03, y: 0.05 };
  function seed(str) { var h = 2166136261; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return function () { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; }; }
  function sticky(n) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'sticky' + (n.pinned ? ' pinned' : '');
    var rnd = seed((n.message || '') + (n.at || '') + (n.id || ''));
    n.tilt = n.pinned ? -1.5 : n.tilt != null ? n.tilt : (rnd() * 2 - 1) * 4;
    // Old notes without a spot get a steady one from their text.
    if (n.x == null || n.y == null) { n.x = 0.05 + rnd() * 0.8; n.y = 0.08 + rnd() * 0.84; }
    // Its paper colour, steady from its text (the welcome note is yellow).
    b.className += ' c' + (n.pinned ? 0 : Math.floor(rnd() * 5));
    b._note = n;
    var msg = document.createElement('span');
    msg.className = 'msg';
    msg.textContent = n.message;
    var by = document.createElement('span');
    by.className = 'by';
    by.textContent = (n.name || 'anon') + (n.at ? ' · ' + when.format(new Date(n.at)) : '');
    b.append(msg, by);
    b.setAttribute('aria-label', 'Note from ' + (n.name || 'Anonymous') + ': ' + n.message);
    return b;
  }
  function setupWall() {
    var wrap = document.querySelector('.board-wrap');
    var board = wrap && wrap.querySelector('.board');
    if (!board) return;
    var list = board.querySelector('.board-notes');
    var pad = board.querySelector('.pad');
    var status = document.querySelector('.board-status');
    var notes = [WELCOME];
    var scale = 1;

    function spot(el) {
      var n = el._note;
      el.style.setProperty('--x', (n.x * (VW - NS) * scale).toFixed(1) + 'px');
      el.style.setProperty('--y', (n.y * (VH - NS) * scale).toFixed(1) + 'px');
      el.style.setProperty('--r', n.tilt.toFixed(2) + 'deg');
    }
    function measure() {
      scale = Math.max(wrap.clientWidth / VW, 0.62);
      board.style.width = (VW * scale).toFixed(0) + 'px';
      board.style.height = (VH * scale).toFixed(0) + 'px';
      board.style.setProperty('--note', (NS * scale).toFixed(1) + 'px');
      board.style.setProperty('--s', scale.toFixed(3));
      board.style.fontSize = scale < 0.8 ? '14px' : '';
      [].forEach.call(board.querySelectorAll('.sticky'), spot);
      // How many whole lines of message fit above the name at this size.
      var s = list.querySelector('.sticky'), by = s && s.querySelector('.by');
      if (s) {
        var cs = getComputedStyle(s);
        var room = s.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - (by ? by.scrollHeight : 0);
        board.style.setProperty('--lines', Math.max(1, Math.floor(room / parseFloat(getComputedStyle(s.querySelector('.msg')).lineHeight))));
      }
    }
    function render() {
      list.replaceChildren.apply(list, notes.map(function (n) { var li = document.createElement('li'); li.appendChild(sticky(n)); return li; }));
      measure();
    }
    render();
    fetch(API + '/wall').then(function (r) { return r.ok ? r.json() : []; }).then(function (got) {
      if (!got.length) return;
      notes = [WELCOME].concat(got);
      render();
    }).catch(function () {});
    var ro = new ResizeObserver(measure);
    ro.observe(wrap);

    // Lifting: animate a fixed copy from where it sits to the middle.
    var dim = null;
    function openDim(onClose) {
      dim = document.createElement('div');
      dim.className = 'lift-dim';
      document.body.appendChild(dim);
      requestAnimationFrame(function () { dim.classList.add('on'); });
      dim.addEventListener('click', onClose);
    }
    function closeDim() {
      if (!dim) return;
      var d = dim; dim = null;
      d.classList.remove('on');
      setTimeout(function () { d.remove(); }, 260);
    }
    function fly(el, from, to, opts) {
      var dx = from.left - to.left, dy = from.top - to.top, k = from.width / to.width;
      return el.animate([
        { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + k + ') rotate(' + (opts.r0 || 0) + 'deg)' },
        { transform: 'none' }
      ], { duration: reduce ? 0 : 420, easing: 'cubic-bezier(.2,.8,.2,1)', direction: opts.reverse ? 'reverse' : 'normal', fill: 'both' }).finished;
    }
    function center(w) { return { left: (window.innerWidth - w) / 2, top: Math.max(24, (window.innerHeight - w) / 2), width: w }; }
    var lifted = null;
    function lift(src) {
      if (lifted || placing) return;
      var r = src.getBoundingClientRect();
      var copy = sticky(src._note);
      copy.classList.add('lifted');
      copy.setAttribute('role', 'dialog');
      copy.setAttribute('aria-modal', 'true');
      document.body.appendChild(copy);
      var w = copy.offsetWidth, c = center(w);
      copy.style.left = c.left + 'px';
      copy.style.top = c.top + 'px';
      src.style.visibility = 'hidden';
      lifted = { copy: copy, src: src };
      openDim(drop);
      fly(copy, r, c, { r0: src._note.tilt });
      copy.focus();
      copy.addEventListener('click', drop);
    }
    function drop() {
      if (!lifted) return;
      var l = lifted; lifted = null;
      closeDim();
      fly(l.copy, l.src.getBoundingClientRect(), l.copy.getBoundingClientRect(), { reverse: true, r0: l.src._note.tilt }).then(function () {
        l.copy.remove();
        l.src.style.visibility = '';
        l.src.focus({ preventScroll: true });
      });
    }
    list.addEventListener('click', function (e) { var b = e.target.closest('.sticky'); if (b) lift(b); });

    // Writing: a sheet comes off the pad to the middle of the screen.
    var writing = null;
    var draft = { message: '', name: '' };
    function openWriter() {
      if (writing || lifted || placing) return;
      var form = document.getElementById('write-note').content.firstElementChild.cloneNode(true);
      form.classList.add('lifted');
      form.message.value = draft.message;
      form.name.value = draft.name;
      document.body.appendChild(form);
      var w = form.offsetWidth, c = center(w);
      form.style.left = c.left + 'px';
      form.style.top = c.top + 'px';
      writing = form;
      openDim(cancel);
      fly(form, pad.querySelector('.pad-sheet.top').getBoundingClientRect(), c, {}).then(function () { form.message.focus(); });
      form.querySelector('.cancel').addEventListener('click', cancel);
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var message = form.message.value.trim();
        if (!message) { form.message.focus(); return; }
        draft = { message: message, name: form.name.value.trim() };
        writing = null;
        closeDim();
        form.remove();
        startPlacing();
      });
      status.textContent = '';
    }
    function cancel() {
      if (!writing) return;
      var f = writing; writing = null;
      draft = { message: f.message.value, name: f.name.value };
      closeDim();
      fly(f, pad.querySelector('.pad-sheet.top').getBoundingClientRect(), f.getBoundingClientRect(), { reverse: true }).then(function () { f.remove(); pad.focus({ preventScroll: true }); });
    }
    pad.addEventListener('click', openWriter);
    var writeBtn = document.querySelector('.write-btn');
    if (writeBtn) writeBtn.addEventListener('click', openWriter);

    // Placing: the note follows the pointer over the wall; click to stick it.
    var placing = null;
    function startPlacing() {
      var n = { message: draft.message, name: draft.name, x: 0.45, y: 0.4, at: new Date().toISOString() };
      var touch = window.matchMedia('(pointer: coarse)').matches;
      // On a phone the wall scrolls sideways: start the note in the middle of what's showing.
      if (touch) n.x = Math.min(1, Math.max(0, (wrap.scrollLeft + (wrap.clientWidth - NS * scale) / 2) / ((VW - NS) * scale)));
      var ghost = sticky(n);
      ghost.classList.add('ghost');
      ghost.tabIndex = -1;
      list.appendChild(ghost);
      spot(ghost);
      placing = { ghost: ghost, n: n };
      board.classList.add('placing');
      status.textContent = touch ? 'Now tap anywhere on the wall to stick it.' : 'Now click anywhere on the wall to stick it. Arrow keys and Enter work too. Esc to go back.';
      showBoardAndHint();
    }
    // The line above the wall and as much of the wall as fits, below the top bar on phones.
    function showBoardAndHint() {
      var bar = window.innerWidth <= 720 ? (document.querySelector('.rail') || { offsetHeight: 0 }).offsetHeight : 0;
      var top = status.getBoundingClientRect().top - bar - 12;
      var under = board.getBoundingClientRect().bottom - (window.innerHeight - 16);
      // The line above the top: scroll back to it. Otherwise bring up the wall's bottom, but never past the line.
      var dy = top < 0 ? top : Math.min(top, Math.max(under, 0));
      if (dy) window.scrollBy({ top: dy, behavior: reduce ? 'auto' : 'smooth' });
    }
    function moveTo(clientX, clientY) {
      if (!placing) return;
      var r = board.getBoundingClientRect();
      var w = NS * scale;
      placing.n.x = Math.min(1, Math.max(0, (clientX - r.left - w / 2) / ((VW - NS) * scale)));
      placing.n.y = Math.min(1, Math.max(0, (clientY - r.top - w / 2) / ((VH - NS) * scale)));
      spot(placing.ghost);
    }
    board.addEventListener('pointermove', function (e) { if (placing) moveTo(e.clientX, e.clientY); });
    board.addEventListener('click', function (e) {
      if (!placing || e.target.closest('.pad')) return;
      e.stopPropagation();
      moveTo(e.clientX, e.clientY);
      stick();
    }, true);
    function stopPlacing() {
      board.classList.remove('placing');
      var p = placing; placing = null;
      return p;
    }
    function stick() {
      var p = stopPlacing();
      if (!p) return;
      var g = p.ghost;
      g.classList.remove('ghost');
      g.classList.add('pending');
      status.textContent = 'Sticking it...';
      var visitor = null;
      try { visitor = localStorage.getItem('dl-visitor'); } catch (err) {}
      fetch(API + '/note', {
        method: 'POST',
        headers: { 'content-type': 'text/plain' },
        body: JSON.stringify({ public: true, visitor: visitor, name: p.n.name, message: p.n.message, page: '/notes/', x: p.n.x, y: p.n.y })
      }).then(function (r) { return r.ok ? r.json() : { saved: false }; }).catch(function () { return { saved: false }; }).then(function (res) {
        g.classList.remove('pending');
        if (res.posted) {
          notes.push(p.n);
          window.dlFound('note');
          draft = { message: '', name: '' };
          status.textContent = 'Stuck. Thank you!';
        } else if (res.saved || res.mailed) {
          // Didn't pass the check: it shrinks away to the head, privately.
          window.dlFound('note');
          draft = { message: '', name: '' };
          var from = g.getBoundingClientRect();
          var head = document.querySelector('.dl-head');
          var to = head ? head.getBoundingClientRect() : { left: window.innerWidth - 80, top: window.innerHeight - 80, width: 40 };
          g.animate([{ transform: getComputedStyle(g).transform, opacity: 1 }, { transform: 'translate(' + (to.left + to.width / 2 - from.left) + 'px,' + (to.top + 40 - from.top) + 'px) scale(.08)', opacity: 0 }], { duration: reduce ? 0 : 700, easing: 'cubic-bezier(.5,0,.2,1)', fill: 'forwards' }).finished.then(function () { g.parentNode && g.remove(); });
          status.textContent = "Sent to David privately. It didn't pass the check for the wall.";
        } else {
          g.remove();
          status.textContent = "That didn't go through. Your note is still in the pad; try again, or email me: davidliu8473@gmail.com";
        }
      });
    }
    var onKey = function (e) {
      if (placing) {
        var step = 0.025, n = placing.n;
        if (e.key === 'Escape') { e.preventDefault(); stopPlacing().ghost.remove(); status.textContent = ''; openWriter(); return; }
        if (e.key === 'Enter') { e.preventDefault(); stick(); return; }
        var k = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
        if (k) { e.preventDefault(); n.x = Math.min(1, Math.max(0, n.x + k[0])); n.y = Math.min(1, Math.max(0, n.y + k[1])); spot(placing.ghost); }
        return;
      }
      if (e.key === 'Escape') { if (lifted) drop(); else if (writing) cancel(); }
    };
    document.addEventListener('keydown', onKey);
    wallStop = function () { ro.disconnect(); document.removeEventListener('keydown', onKey); closeDim(); if (writing) writing.remove(); if (lifted) lifted.copy.remove(); writing = lifted = placing = null; };
  }
  var wallStop = null;

  // ---- Second brain -------------------------------------------------------------
  // Everything the head knows about me as one graph, Obsidian style: the tree in
  // brain/map.json plus the links between notes in brain/graph.json. Drag nodes
  // or the canvas, scroll or pinch to zoom, click a node to see what it touches,
  // double click to ask the head about it. Notes it's recalling light up.
  var brainStop = null;
  var R = { root: 11, topic: 7.5, branch: 4.2, leaf: 2.6 };
  var Q = { root: 1400, topic: 800, branch: 220, leaf: 50 };
  var FONT = { root: '600 15px ', topic: '500 13.5px ', branch: '400 12px ', leaf: '400 11px ' };
  function setupBrain() {
    if (brainStop) { brainStop(); brainStop = null; }
    var wrap = document.querySelector('.brain');
    var canvas = wrap && wrap.querySelector('canvas');
    if (!canvas) return;
    var meta = document.querySelector('.brain-meta');
    var alive = true;
    brainStop = function () { alive = false; };
    var json = function (u) { return fetch(u).then(function (r) { return r.json(); }); };
    Promise.all([json('/brain/map.json'), json('/brain/graph.json').catch(function () { return { nodes: [], links: [] }; })]).then(function (res) {
      if (!alive) return;
      var nodes = [], byId = {}, links = [], seen = {};
      function link(a, b, cross) {
        var k = a < b ? a + '|' + b : b + '|' + a;
        if (a === b || seen[k] || !byId[a] || !byId[b]) return;
        seen[k] = 1;
        links.push({ a: byId[a], b: byId[b], cross: cross });
        if (!cross) { byId[a].deg++; byId[b].deg++; }
      }
      function add(t, parent, i) {
        var n = { id: t.id || parent.id + '/' + i, title: t.t, parent: parent, kids: [], deg: 0, depth: parent ? parent.depth + 1 : 0, x: 0, y: 0, vx: 0, vy: 0 };
        nodes.push(n);
        byId[n.id] = n;
        if (parent) { parent.kids.push(n); link(parent.id, n.id); }
        (t.c || []).forEach(function (c, j) { add(c, n, j); });
        return n;
      }
      var root = add(res[0], null, 0);
      // Notes synced after the map was last edited still show up, under Stories.
      res[1].nodes.forEach(function (n, i) { if (!byId[n.id]) add({ t: n.title, id: n.id }, byId.stories || root, 'n' + i); });
      res[0].links.concat(res[1].links).forEach(function (l) { link(l[0], l[1], true); });
      nodes.forEach(function (n) { n.kind = !n.parent ? 'root' : n.depth === 1 ? 'topic' : n.kids.length ? 'branch' : 'leaf'; n.r = R[n.kind]; n.q = Q[n.kind]; });
      links.forEach(function (l) {
        var ca = l.a.deg, cb = l.b.deg;
        l.bias = ca / (ca + cb);
        // Tree links hold the clusters together; cross links only lean on them.
        l.k = l.cross ? 0.015 : Math.max(0.3, 1 / Math.min(ca, cb));
        var kind = l.b.kind;
        l.len = l.cross ? 260 : kind === 'topic' ? 330 : kind === 'branch' ? 100 + l.b.kids.length * 7 : l.a.kind === 'topic' ? 50 + l.a.kids.length * 4 : 30 + l.a.kids.length * 2;
      });
      var RANK = { root: 0, topic: 1, branch: 2, leaf: 3 };
      var order = nodes.slice().sort(function (a, b) { return RANK[a.kind] - RANK[b.kind] || b.kids.length - a.kids.length || a.depth - b.depth; });
      var near = {};
      links.forEach(function (l) { (near[l.a.id] = near[l.a.id] || {})[l.b.id] = 1; (near[l.b.id] = near[l.b.id] || {})[l.a.id] = 1; });
      meta.textContent = nodes.length + ' nodes · ' + links.length + ' links';

      // Start from a radial tree so the forces only have to relax it, stretched
      // to the canvas: wide on a desktop, tall on a phone.
      var wide = wrap.clientWidth > wrap.clientHeight * 1.1;
      var GX = wide ? 0.005 : 0.012, GY = wide ? 0.016 : 0.007;
      var leaves = function (n) { return n.kids.length ? n.kids.reduce(function (s, k) { return s + leaves(k); }, 0) : 1; };
      (function place(n, a0, a1) {
        var a = (a0 + a1) / 2, d = [0, 300, 430, 520, 590][n.depth] || 650;
        n.x = Math.cos(a) * d * (wide ? 1.5 : 1); n.y = Math.sin(a) * d * (wide ? 1 : 1.4);
        var total = leaves(n), at = a0;
        n.kids.forEach(function (k) { var span = (a1 - a0) * leaves(k) / total; place(k, at, at + span); at += span; });
      })(root, 0, Math.PI * 2);

      // A small d3-style force simulation: springs, many-body repulsion, gravity.
      var alpha = 1, alphaTarget = 0, ALPHA_MIN = 0.002, DECAY = 1 - Math.pow(ALPHA_MIN, 1 / 300);
      function tick() {
        alpha += (alphaTarget - alpha) * DECAY;
        links.forEach(function (l) {
          var a = l.a, b = l.b;
          var dx = b.x + b.vx - a.x - a.vx, dy = b.y + b.vy - a.y - a.vy;
          var d = Math.sqrt(dx * dx + dy * dy) || 1e-6;
          var f = (d - l.len) / d * alpha * l.k;
          dx *= f; dy *= f;
          b.vx -= dx * l.bias; b.vy -= dy * l.bias;
          a.vx += dx * (1 - l.bias); a.vy += dy * (1 - l.bias);
        });
        for (var i = 0; i < nodes.length; i++) {
          var a = nodes[i];
          for (var j = i + 1; j < nodes.length; j++) {
            var b = nodes[j];
            var dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
            if (l2 > 250000) continue;
            if (l2 < 25) l2 = 25;
            var fa = b.q * alpha / l2, fb = a.q * alpha / l2;
            a.vx -= dx * fa; a.vy -= dy * fa;
            b.vx += dx * fb; b.vy += dy * fb;
          }
        }
        nodes.forEach(function (n) {
          if (n.fx != null) { n.x = n.fx; n.y = n.fy; n.vx = n.vy = 0; return; }
          n.vx -= n.x * GX * alpha; n.vy -= n.y * GY * alpha;
          n.vx *= 0.6; n.vy *= 0.6;
          n.x += n.vx; n.y += n.vy;
        });
        root.x = root.y = 0;
      }
      var hot = function () { return alpha > ALPHA_MIN || alphaTarget > 0; };

      var ctx = canvas.getContext('2d');
      var W = 0, H = 0, dpr = 1;
      var view = { k: 1, cx: 0, cy: 0 }, steered = false;
      var hover = null, picked = null, lit = {}, litUntil = 0, dirty = true;
      var sx = function (n) { return (n.x - view.cx) * view.k + W / 2; };
      var sy = function (n) { return (n.y - view.cy) * view.k + H / 2; };
      function bounds() {
        var b = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
        nodes.forEach(function (n) { b.x0 = Math.min(b.x0, n.x); b.x1 = Math.max(b.x1, n.x); b.y0 = Math.min(b.y0, n.y); b.y1 = Math.max(b.y1, n.y); });
        return b;
      }
      // Until someone touches the view, keep the whole map in frame.
      function fit(ease) {
        var b = bounds(), pad = W < 560 ? 30 : 70;
        var k = Math.max(0.2, Math.min(1.6, (W - pad * 2) / Math.max(1, b.x1 - b.x0), (H - pad * 2) / Math.max(1, b.y1 - b.y0)));
        view.k += (k - view.k) * ease;
        view.cx += ((b.x0 + b.x1) / 2 - view.cx) * ease;
        view.cy += ((b.y0 + b.y1) / 2 - view.cy) * ease;
      }
      function size() {
        dpr = window.devicePixelRatio || 1;
        W = wrap.clientWidth; H = wrap.clientHeight;
        canvas.width = W * dpr; canvas.height = H * dpr;
        canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
        if (!steered) fit(1);
        dirty = true;
      }
      function color(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }
      var clamp = function (v) { return v < 0 ? 0 : v > 1 ? 1 : v; };
      function labelAlpha(n, focusOn) {
        if (focusOn) return 1;
        if (n.kind === 'root' || n.kind === 'topic') return 1;
        if (n.kind === 'branch') return clamp((view.k - 0.3) / 0.15);
        return clamp((view.k - 0.95) / 0.35);
      }
      // Dark mode is a night sky: the nodes are stars with a soft glow that
      // twinkles, the links faint constellation lines, and a dim field of
      // background stars that drifts a little when the map pans.
      var night = function () { return document.documentElement.getAttribute('data-theme') === 'dark'; };
      function starSprite(rgb) {
        var c = document.createElement('canvas'), g = c.getContext('2d'), z = 64;
        c.width = c.height = z;
        var grad = g.createRadialGradient(z / 2, z / 2, 0, z / 2, z / 2, z / 2);
        grad.addColorStop(0, 'rgba(255,255,255,1)');
        grad.addColorStop(0.16, 'rgba(' + rgb + ',0.6)');
        grad.addColorStop(0.45, 'rgba(' + rgb + ',0.14)');
        grad.addColorStop(1, 'rgba(' + rgb + ',0)');
        g.fillStyle = grad;
        g.fillRect(0, 0, z, z);
        return c;
      }
      var star = starSprite('200,216,255'), starLit = starSprite('136,192,208');
      var GLOW = { root: 9, topic: 8, branch: 6, leaf: 5 };
      var dust = [];
      for (var q = 0; q < 260; q++) dust.push({ x: Math.random(), y: Math.random(), r: Math.random() * 0.9 + 0.25, a: Math.random() * 0.45 + 0.12, p: Math.random() * 6.28, z: Math.random() * 0.12 + 0.03 });
      nodes.forEach(function (n) { n.tw = Math.random() * 6.28; });
      function draw(t) {
        var t1 = color('--t1'), t2 = color('--t2'), t3 = color('--t3'), rule = color('--rule'), bg = color('--bg');
        var dark = night();
        var accent = '#88c0d0';
        var glow = t < litUntil;
        var focus = picked || hover;
        var on = function (n) { return !focus || n === focus || (near[focus.id] && near[focus.id][n.id]); };
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, W, H);
        if (dark) {
          ctx.fillStyle = '#cfdcf2';
          dust.forEach(function (d) {
            var x = ((d.x * W - view.cx * view.k * d.z) % W + W) % W;
            var y = ((d.y * H - view.cy * view.k * d.z) % H + H) % H;
            ctx.globalAlpha = d.a * (reduce ? 1 : 0.6 + 0.4 * Math.sin(t / 900 + d.p));
            ctx.beginPath(); ctx.arc(x, y, d.r, 0, Math.PI * 2); ctx.fill();
          });
        }
        ctx.lineWidth = dark ? 0.8 : 1;
        links.forEach(function (l) {
          var touch = focus && (l.a === focus || l.b === focus);
          var shine = glow && (lit[l.a.id] || lit[l.b.id]);
          ctx.strokeStyle = touch || shine ? accent : dark ? '#bed2f5' : rule;
          ctx.globalAlpha = dark
            ? (focus ? (touch ? 0.85 : 0.05) : shine ? 0.8 : l.cross ? 0.07 : 0.15)
            : (focus ? (touch ? 0.9 : 0.35) : l.cross ? 0.7 : 1);
          ctx.beginPath(); ctx.moveTo(sx(l.a), sy(l.a)); ctx.lineTo(sx(l.b), sy(l.b)); ctx.stroke();
        });
        var scale = Math.min(1.25, Math.max(0.7, Math.sqrt(view.k)));
        nodes.forEach(function (n) {
          var shine = glow && lit[n.id];
          var r = n.r * scale + (shine ? 1.5 + Math.sin(t / 180) * 1.2 : 0);
          if (dark) {
            var tw = reduce ? 1 : 0.78 + 0.22 * Math.sin(t / 700 + n.tw);
            var base = on(n) ? 1 : 0.18, g = GLOW[n.kind] * r * tw;
            ctx.globalAlpha = base * (n.kind === 'leaf' ? 0.6 : 0.9) * tw;
            ctx.drawImage(n === focus || shine ? starLit : star, sx(n) - g / 2, sy(n) - g / 2, g, g);
            ctx.globalAlpha = base;
            ctx.fillStyle = n === focus || shine ? accent : '#f4f7ff';
            ctx.beginPath(); ctx.arc(sx(n), sy(n), Math.max(0.8, r * 0.5), 0, Math.PI * 2); ctx.fill();
            return;
          }
          ctx.globalAlpha = on(n) ? 1 : 0.15;
          ctx.fillStyle = n === focus || shine ? accent : n.kind === 'leaf' ? t3 : n.kind === 'branch' ? t2 : t1;
          ctx.beginPath(); ctx.arc(sx(n), sy(n), r, 0, Math.PI * 2); ctx.fill();
        });
        // Labels: the ones in focus first, then by size. Below the topics, one
        // that would land on a label already drawn is skipped.
        ctx.textAlign = 'center';
        ctx.lineJoin = 'round';
        var boxes = [];
        var forced = function (n) { return n === hover || (focus && on(n)) || (glow && lit[n.id]); };
        order.filter(forced).concat(order.filter(function (n) { return !forced(n); })).forEach(function (n) {
          var must = forced(n), shine = glow && lit[n.id];
          var a = labelAlpha(n, must);
          if (focus && !must) a *= 0.15;
          if (a < 0.02) return;
          // Leaves put their label on the side facing away from their parent,
          // so a fan of them reads like a radial tree. Everything else sits below.
          var rr = n.r * scale, x = sx(n), y = sy(n) + rr + 14, align = 'center';
          if (n.kind === 'leaf') {
            var dx = n.x - n.parent.x, dy = n.y - n.parent.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
            if (Math.abs(dx / d) > 0.45) { align = dx > 0 ? 'left' : 'right'; x += dx > 0 ? rr + 5 : -rr - 5; y = sy(n) + 4; }
            else y = dy > 0 ? sy(n) + rr + 11 : sy(n) - rr - 5;
          }
          if (x < -200 || x > W + 200 || y < -20 || y > H + 20) return;
          ctx.font = FONT[n.kind] + '-apple-system, BlinkMacSystemFont, "Geist", sans-serif';
          var w = (n.w = n.w || {})[ctx.font] || (n.w[ctx.font] = ctx.measureText(n.title).width);
          var left = align === 'left' ? x : align === 'right' ? x - w : x - w / 2;
          var box = { x0: left - 3, x1: left + w + 3, y0: y - 11, y1: y + 3 };
          if (RANK[n.kind] > 1 && boxes.some(function (b) { return b.x0 < box.x1 && box.x0 < b.x1 && b.y0 < box.y1 && box.y0 < b.y1; })) return;
          boxes.push(box);
          ctx.globalAlpha = a;
          ctx.textAlign = align;
          ctx.lineWidth = 3;
          ctx.strokeStyle = bg;
          ctx.strokeText(n.title, x, y);
          ctx.fillStyle = n === focus || shine ? t1 : n.kind === 'leaf' ? t3 : n.kind === 'branch' ? t2 : t1;
          ctx.fillText(n.title, x, y);
        });
        ctx.globalAlpha = 1;
      }
      var raf = 0, lastLit = false;
      function frame(t) {
        if (!alive) return;
        if (hot()) { tick(); dirty = true; }
        if (!steered && hot()) fit(0.08);
        var glowing = t < litUntil;
        if (dirty || glowing || lastLit || (!reduce && night())) { draw(t); dirty = false; }
        lastLit = glowing;
        raf = requestAnimationFrame(frame);
      }
      for (var k = 0; k < (reduce ? 400 : 80); k++) tick();
      size();
      raf = requestAnimationFrame(frame);
      var ro = new ResizeObserver(size);
      ro.observe(wrap);
      var mo = new MutationObserver(function () { dirty = true; });
      mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

      // ---- Input: drag a node, pan the canvas, wheel or pinch to zoom.
      function world(e) {
        var rect = canvas.getBoundingClientRect();
        return { x: (e.clientX - rect.left - W / 2) / view.k + view.cx, y: (e.clientY - rect.top - H / 2) / view.k + view.cy, sx: e.clientX - rect.left, sy: e.clientY - rect.top };
      }
      function pickAt(e) {
        var p = world(e), best = null, bd = Infinity;
        nodes.forEach(function (n) {
          var dx = sx(n) - p.sx, dy = sy(n) - p.sy, d = dx * dx + dy * dy, reach = Math.max(12, n.r * view.k + 6);
          if (d < reach * reach && d < bd) { bd = d; best = n; }
        });
        return best;
      }
      function zoomAt(px, py, k) {
        k = Math.max(0.15, Math.min(4, k));
        var wx = (px - W / 2) / view.k + view.cx, wy = (py - H / 2) / view.k + view.cy;
        view.k = k;
        view.cx = wx - (px - W / 2) / k; view.cy = wy - (py - H / 2) / k;
        steered = dirty = true;
      }
      var ptrs = new Map(), drag = null, pinch = null, lastTap = null;
      function ask(n) {
        if (!window.dlAsk || n.kind === 'root') return;
        var up = n.parent && n.parent.kind !== 'root' && n.parent.kind !== 'topic' ? ' (' + n.parent.title + ')' : '';
        window.dlAsk('tell me about "' + n.title + '"' + up);
      }
      function tap(n) {
        var t = performance.now();
        if (n && lastTap && lastTap.n === n && t - lastTap.t < 380) { lastTap = null; ask(n); return; }
        lastTap = { n: n, t: t };
        if (n) window.dlFound('brain');
        picked = n;
        dirty = true;
      }
      canvas.addEventListener('pointerdown', function (e) {
        canvas.setPointerCapture(e.pointerId);
        ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (ptrs.size === 2) {
          var p = Array.from(ptrs.values());
          if (drag && drag.node) { drag.node.fx = drag.node.fy = null; alphaTarget = 0; }
          drag = null;
          pinch = { d: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y), k: view.k };
          return;
        }
        var n = pickAt(e), p0 = world(e);
        drag = { node: n, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, moved: false, dx: n ? n.x - p0.x : 0, dy: n ? n.y - p0.y : 0 };
        canvas.classList.add('grabbing');
      });
      canvas.addEventListener('pointermove', function (e) {
        if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pinch && ptrs.size === 2) {
          var p = Array.from(ptrs.values()), rect = canvas.getBoundingClientRect();
          zoomAt((p[0].x + p[1].x) / 2 - rect.left, (p[0].y + p[1].y) / 2 - rect.top, pinch.k * Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) / pinch.d);
          return;
        }
        if (!drag) {
          var h = pickAt(e);
          if (h !== hover) { hover = h; dirty = true; canvas.style.cursor = h ? 'pointer' : ''; }
          return;
        }
        if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 4) return;
        drag.moved = true;
        if (drag.node && drag.node !== root) {
          var w = world(e);
          drag.node.fx = w.x + drag.dx; drag.node.fy = w.y + drag.dy;
          alphaTarget = 0.3; if (alpha < 0.3) alpha = 0.3;
          steered = true;
        } else {
          view.cx -= (e.clientX - drag.lx) / view.k;
          view.cy -= (e.clientY - drag.ly) / view.k;
          steered = dirty = true;
        }
        drag.lx = e.clientX; drag.ly = e.clientY;
      });
      function release(e) {
        ptrs.delete(e.pointerId);
        canvas.classList.remove('grabbing');
        if (pinch) { if (!ptrs.size) pinch = null; return; }
        if (!drag) return;
        if (drag.node) { drag.node.fx = drag.node.fy = null; alphaTarget = 0; }
        if (!drag.moved && e.type === 'pointerup') tap(drag.node);
        drag = null;
      }
      canvas.addEventListener('pointerup', release);
      canvas.addEventListener('pointercancel', release);
      canvas.addEventListener('pointerleave', function () { if (!drag && hover) { hover = null; dirty = true; } });
      canvas.addEventListener('wheel', function (e) {
        e.preventDefault();
        var rect = canvas.getBoundingClientRect();
        zoomAt(e.clientX - rect.left, e.clientY - rect.top, view.k * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)));
      }, { passive: false });
      var onKey = function (e) { if (e.key === 'Escape' && picked) { picked = null; dirty = true; } };
      document.addEventListener('keydown', onKey);
      var onRecall = function (e) {
        lit = {};
        e.detail.ids.forEach(function (id) { lit[id] = 1; });
        litUntil = performance.now() + 8000;
      };
      document.addEventListener('dl:recall', onRecall);
      brainStop = function () { alive = false; cancelAnimationFrame(raf); ro.disconnect(); mo.disconnect(); document.removeEventListener('dl:recall', onRecall); document.removeEventListener('keydown', onKey); };
    }).catch(function () {});
  }

  // ---- Messages -----------------------------------------------------------------
  // A thread with the real David on /messages/. Sending goes to his Telegram;
  // his replies come back through api/telegram.js. While the page is open it
  // checks for new ones every 15 seconds.
  var inboxStop = null;
  function visitorId() {
    var v = null;
    try {
      v = localStorage.getItem('dl-visitor');
      if (!v && window.crypto && crypto.randomUUID) localStorage.setItem('dl-visitor', (v = crypto.randomUUID()));
    } catch (e) {}
    return v;
  }
  function setupInbox() {
    if (inboxStop) { inboxStop(); inboxStop = null; }
    var box = document.querySelector('.imsg');
    if (!box) return;
    var list = box.querySelector('.imsg-thread'), form = box.querySelector('.imsg-compose');
    var area = form.querySelector('textarea'), nameIn = form.querySelector('input'), send = form.querySelector('.imsg-send');
    var from = form.querySelector('.imsg-from');
    var visitor = visitorId(), known = [], alive = true, pending = null;
    // Replies they haven't seen come in like iMessage: the typing dots for a
    // beat, then the message. Telegram doesn't tell bots when David is typing,
    // so the dots play once a reply has arrived.
    var shown = {}, queue = [], typing = false, first = true, timers = [], seenAt = '';
    try { nameIn.value = localStorage.getItem('dl-name') || ''; seenAt = localStorage.getItem('dl-inbox-seen') || ''; } catch (e) {}
    var HOUR = 3600000;
    // "Today 5:29 PM", "Yesterday 5:29 PM", "Monday 5:29 PM", "Oct 2, 2026 at 5:29 PM"
    function stamp(at) {
      var d = new Date(at), now = new Date(), day = 86400000;
      var time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
      var start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
      var label = d >= start ? 'Today' : d >= start - day ? 'Yesterday' : d >= start - 6 * day ? d.toLocaleDateString('en-US', { weekday: 'long' }) : null;
      if (label) return '<b>' + label + '</b> ' + time;
      return '<b>' + d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) + '</b> at ' + time;
    }
    function render() {
      list.replaceChildren();
      var all = known.filter(function (m) { return m.sender !== 'david' || shown[m.id]; });
      if (pending) all = all.concat([pending]);
      if (!all.length) {
        var empty = document.createElement('li');
        empty.className = 'imsg-empty';
        empty.textContent = "This goes straight to my phone. Say hi, I'll reply here.";
        list.appendChild(empty);
      }
      all.forEach(function (m, k) {
        var prev = all[k - 1], next = all[k + 1];
        var t = new Date(m.at).getTime();
        if (!prev || t - new Date(prev.at).getTime() > HOUR) {
          var sep = document.createElement('li');
          sep.className = 'imsg-time';
          sep.innerHTML = stamp(m.at);
          list.appendChild(sep);
          prev = null;
        }
        var mine = m.sender !== 'david';
        var li = document.createElement('li');
        var lastOfRun = !next || next.sender !== m.sender || new Date(next.at).getTime() - t > HOUR;
        li.className = 'b ' + (mine ? 'you' : 'them') + (prev && prev.sender !== m.sender ? ' gap' : '') + (lastOfRun ? ' tail' : '');
        li.textContent = m.body;
        list.appendChild(li);
      });
      // iMessage shows how the last thing you sent went, until he answers.
      var last = all[all.length - 1];
      if (last && last.sender !== 'david') {
        var st = document.createElement('li');
        st.className = 'imsg-status' + (last.failed ? ' failed' : '');
        st.textContent = last.failed ? 'Not Delivered' : last.sending ? 'Sending...' : 'Delivered';
        list.appendChild(st);
      }
      if (typing) {
        var dots = document.createElement('li');
        dots.className = 'b them tail imsg-typing' + (last && last.sender !== 'david' ? ' gap' : '');
        dots.setAttribute('aria-label', 'David is typing');
        dots.innerHTML = '<i></i><i></i><i></i>';
        list.appendChild(dots);
      }
      list.scrollTop = list.scrollHeight;
      from.hidden = known.some(function (m) { return m.sender !== 'david'; });
      var reply = known.filter(function (m) { return m.sender === 'david' && shown[m.id]; }).pop();
      // Seen here, so the head doesn't announce these on the next page.
      if (reply) try { localStorage.setItem('dl-inbox-seen', reply.at); } catch (e) {}
    }
    function later(fn, ms) { timers.push(setTimeout(fn, ms)); }
    // One reply at a time: dots, then the message. Longer replies type longer.
    function pump() {
      if (typing || !queue.length || !alive) return;
      var m = queue.shift();
      typing = true;
      render();
      later(function () {
        typing = false;
        shown[m.id] = true;
        render();
        if (queue.length) later(pump, 450);
      }, reduce ? 600 : Math.min(3200, Math.max(1100, 700 + m.body.length * 30)));
    }
    function load() {
      if (!visitor) return render();
      fetch(API + '/inbox?visitor=' + visitor).then(function (r) { return r.json(); }).then(function (d) {
        if (!alive) return;
        var next = d.messages || [];
        if (next.length === known.length && list.children.length) return;
        known = next;
        known.forEach(function (m) {
          if (shown[m.id] || queue.indexOf(m) !== -1) return;
          // On arrival, anything already seen shows straight away.
          if (m.sender !== 'david' || (first && m.at <= seenAt)) shown[m.id] = true;
          else if (!queue.some(function (q) { return q.id === m.id; })) queue.push(m);
        });
        first = false;
        render();
        pump();
      }).catch(function () { if (alive && !list.children.length) render(); });
    }
    function grow() {
      area.style.height = 'auto';
      area.style.height = Math.min(area.scrollHeight, 132) + 'px';
      send.disabled = !area.value.trim();
    }
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var text = area.value.trim();
      if (!text || !visitor || (pending && pending.sending)) return;
      var name = nameIn.value.trim();
      pending = { sender: 'visitor', body: text, at: new Date().toISOString(), sending: true };
      area.value = '';
      grow();
      render();
      fetch(API + '/inbox', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ visitor: visitor, name: name, message: text }) })
        .then(function (r) { return r.json(); })
        .then(function (d) {
          if (!alive) return;
          if (!d.sent) throw new Error('not sent');
          known.push(d.message);
          window.dlFound('message');
          shown[d.message.id] = true;
          pending = null;
          render();
          try { localStorage.setItem('dl-inbox', '1'); if (name) localStorage.setItem('dl-name', name); } catch (e2) {}
        })
        .catch(function () {
          if (!alive) return;
          pending.sending = false;
          pending.failed = true;
          area.value = text;
          grow();
          render();
        });
    });
    // Enter sends, shift+enter is a new line, like Messages on a Mac.
    area.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); } });
    area.addEventListener('input', grow);
    grow();
    load();
    var timer = setInterval(function () { if (!document.hidden) load(); }, 6000);
    inboxStop = function () { alive = false; clearInterval(timer); timers.forEach(clearTimeout); };
  }

  // ---- Games and 3D scenes -------------------------------------------------------
  // A page can carry a piece: <div data-play="muaythai"> loads /play/muaythai.js,
  // <div data-3d="globe"> loads /3d/globe.js. Each module exports mount(el) and
  // returns a function that cleans it up; swapping pages calls it.
  var pieces = [];
  function mountPiece(el) {
    var play = el.getAttribute('data-play');
    var url = (play ? '/play/' + play : '/3d/' + el.getAttribute('data-3d')) + '.js?v=' + (el.getAttribute('data-v') || '1');
    var live = true;
    pieces.push(function () { live = false; });
    import(url).then(function (mod) {
      if (!live || !document.contains(el)) return;
      el.classList.add('piece-on');
      var stop = mod.mount(el);
      if (typeof stop === 'function') pieces.push(stop);
    }).catch(function (err) {
      el.classList.add('piece-failed');
      if (window.console) console.warn('piece', url, err);
    });
  }
  function setupPieces() {
    pieces.forEach(function (stop) { try { stop(); } catch (e) {} });
    pieces = [];
    document.querySelectorAll('main [data-play], main [data-3d]').forEach(mountPiece);
    // Something the head brought out once this visit leaves a link to bring it back.
    document.querySelectorAll('main [data-later]').forEach(function (el) {
      var on = false;
      try { on = sessionStorage.getItem('dl-brought-' + el.getAttribute('data-later')) === '1'; } catch (e) {}
      if (on) el.hidden = false;
    });
  }

  // ---- Brought out over the page --------------------------------------------------
  // The head grabs something (the guitar, when a visitor wants to play) and drops
  // it into the middle of the screen: the page dims behind it and the head comes
  // over to listen. A slot in the page says there's something to bring:
  //   <p class="bring-again" data-later="guitar" data-v="16" hidden><button type="button" class="ln" data-bring="guitar">Play the guitar</button></p>
  // After the first time it shows, as the way to bring it back. The piece mounts
  // full screen (data-mode="overlay") and tells us when it's drawn (dl:ready)
  // and when they finish a recording (dl:guitar-take), so the head can react.
  // window.dlBus is the floating head's event bus (talk/talk.js). It may not be there.
  function emit(type, data) {
    try { if (window.dlBus && window.dlBus.emit) window.dlBus.emit(type, data); } catch (e) {}
  }
  var X_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  var out = null;
  function headApi() {
    var h = window.dlHead;
    return h && typeof h.flyTo === 'function' ? h : null;
  }
  // Where the head sits to listen: beside the neck when the guitar stands up
  // (tall screens), under the neck on the left otherwise, with room for its
  // hands below and its bubble above.
  function seat(o, ms) {
    var h = headApi();
    if (!h || out !== o) return;
    var W = innerWidth, H = innerHeight, w = W < 640 ? 84 : 132;
    var tall = W / H < 0.8;
    var x = tall ? W - w - 14 : Math.max(24, W * 0.1);
    var y = tall ? H * 0.17 : H - w * 1.75 - Math.max(24, H * 0.05);
    o.seated = true;
    h.flyTo(x, y, w, ms, { keep: true });
  }
  function bringClose(now) {
    var o = out;
    if (!o) return;
    out = null;
    o.live = false;
    o.timers.forEach(clearTimeout);
    document.removeEventListener('keydown', o.key);
    removeEventListener('resize', o.resize);
    o.inert.forEach(function (el) { el.inert = false; });
    document.documentElement.classList.remove('bringing');
    document.body.style.paddingRight = '';
    o.slot.removeAttribute('data-out');
    var h = headApi();
    if (h) {
      if (h.calm) h.calm();
      if (o.seated && h.home) h.home(reduce ? 0 : 750);
    }
    function gone() {
      if (typeof o.stop === 'function') { try { o.stop(); } catch (e) {} }
      o.wrap.remove();
    }
    if (now || reduce) gone();
    else {
      o.wrap.classList.remove('on');
      o.wrap.classList.add('off');
      setTimeout(gone, 260);
    }
    emit('overlay_close', { kind: 'bring', id: o.name });
    if (!document.contains(o.slot)) return;
    o.slot.hidden = false;
    if (!now) {
      var back = o.slot.querySelector('button') || o.back;
      if (back && back.focus) back.focus({ preventScroll: true });
    }
  }
  window.dlBring = function (name) {
    var slot = document.querySelector('main [data-later="' + name + '"]');
    if (!slot || out) return null;
    var url = '/3d/' + name + '.js?v=' + (slot.getAttribute('data-v') || '1');
    var wrap = document.createElement('div');
    wrap.className = 'bring';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.setAttribute('aria-label', 'The ' + name);
    wrap.innerHTML = '<div class="bring-dim"></div><div class="bring-stage" data-mode="overlay"></div>' +
      '<button type="button" class="bring-x" aria-label="Put the ' + name + ' away">' + X_ICON + '</button>';
    var stage = wrap.querySelector('.bring-stage');
    var o = { name: name, slot: slot, wrap: wrap, stage: stage, back: document.activeElement, stop: null, live: true, seated: false, inert: [], timers: [] };
    out = o;
    emit('bring', { id: name });
    slot.setAttribute('data-out', '');
    function later(fn, ms) { o.timers.push(setTimeout(fn, ms)); }

    // The rest of the page goes quiet and still while it's out.
    Array.prototype.forEach.call(document.body.children, function (el) {
      if (el.inert || el.classList.contains('dl') || /^(SCRIPT|STYLE|LINK)$/.test(el.tagName)) return;
      el.inert = true;
      o.inert.push(el);
    });
    var bar = innerWidth - document.documentElement.clientWidth;
    if (bar > 0) document.body.style.paddingRight = (parseFloat(getComputedStyle(document.body).paddingRight) || 0) + bar + 'px';
    document.documentElement.classList.add('bringing');
    document.body.appendChild(wrap);
    void wrap.offsetWidth;
    wrap.classList.add('on');

    import(url).then(function (mod) {
      if (!o.live) return;
      stage.classList.add('piece-on');
      o.stop = mod.mount(stage);
    }).catch(function (err) {
      stage.classList.add('piece-failed');
      if (window.console) console.warn('piece', url, err);
    });
    // Once it has landed the head comes over. Without 3D it comes anyway.
    stage.addEventListener('dl:ready', function () { later(function () { seat(o, reduce ? 0 : 850); }, reduce ? 0 : 560); });
    later(function () { if (!o.seated) seat(o, reduce ? 0 : 850); }, 4000);
    stage.addEventListener('dl:guitar-rec', function () { var h = headApi(); if (h && h.calm) h.calm(); });
    stage.addEventListener('dl:guitar-take', function (e) { var h = headApi(); if (h && h.moved) h.moved(e.detail || {}); });
    wrap.querySelector('.bring-x').addEventListener('click', function () { bringClose(); });
    o.key = function (e) { if (e.key === 'Escape') bringClose(); };
    document.addEventListener('keydown', o.key);
    o.resize = function () { if (o.seated) seat(o, 0); };
    addEventListener('resize', o.resize);
    // Swapping pages puts it away at once.
    pieces.push(function () { if (out === o) bringClose(true); });
    try { sessionStorage.setItem('dl-brought-' + name, '1'); } catch (e) {}
    if (name === 'guitar') window.dlFound('guitar');
    return stage;
  };
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-bring]');
    if (b && window.dlBring) window.dlBring(b.getAttribute('data-bring'));
  });
  // Muay Thai: the gloves on the side start a spar, whatever the head is doing.
  document.addEventListener('click', function (e) {
    var g = e.target.closest && e.target.closest('[data-spar]');
    if (!g) return;
    e.preventDefault();
    if (window.dlSparReady) { document.dispatchEvent(new CustomEvent('dl:spar')); return; }
    try { sessionStorage.setItem('dl-spar-now', '1'); } catch (err) {}
  });
  // Game pages: a Play button that's always there. The head starts it when it's
  // around (closing whatever it was saying); without it the page does.
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-play-now]');
    if (!b) return;
    e.preventDefault();
    var id = b.getAttribute('data-play-now');
    if (window.dlPlayNow) { window.dlPlayNow(id); return; }
    if (id === 'cat' && window.dlCat) return window.dlCat();
    if (id === 'guitar' && window.dlBring) return window.dlBring('guitar');
    if (id === 'climb') { var w = document.querySelector('main [data-play="climbing"]'); if (w) w.dispatchEvent(new CustomEvent('dl:start')); return; }
    if (id === 'chess') { var c = document.querySelector('main [data-play="chess"]'); if (c) c.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
    if (id === 'rally') {
      var r = document.querySelector('main [data-3d="racket"]');
      if (!r) return;
      var go = function () { var x = r.querySelector('.rk-rally'); if (x) x.click(); };
      if (r.querySelector('.rk-stats.on')) return go();
      var pick = r.querySelectorAll('.dl-sr button')[1];
      if (pick) pick.click();
      setTimeout(go, 900);
    }
  });
  // Meowmeow's page: "call her over" asks the head to send the cat in.
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-cat-call]');
    if (b && window.dlCat) window.dlCat();
  });

  // ---- Things to do -----------------------------------------------------------------
  // Twelve things to do on the site. Doing one checks it off (kept in
  // localStorage), a toast says which one's next, the pill in the header opens
  // the whole list, and most pages end with a few they haven't tried. Anything
  // can check one off with window.dlFound(id); clicks on the buttons that start
  // the games are caught here so the built 3D pieces don't need to know.
  var FINDS = [
    { id: 'spar', name: 'Spar the head', done: 'Sparred the head', line: 'Three rounds of Muay Thai.', href: '/hobbies/muay-thai/' },
    { id: 'rally', name: 'Rally the head', done: 'Rallied the head', line: 'Badminton, in first person.', href: '/hobbies/badminton/' },
    { id: 'climb', name: 'Climb the page', done: 'Climbed the page', line: 'A V3 route straight up the page.', href: '/hobbies/climbing/' },
    { id: 'chess', name: 'Play the head at chess', done: 'Played the head at chess', line: 'It talks while it plays.', href: '/hobbies/chess/' },
    { id: 'guitar', name: 'Play my guitar', done: 'Played my guitar', line: 'Play it well and the head cries.', href: '/hobbies/guitar/' },
    { id: 'globe', name: 'Spin the globe', done: 'Spun the globe', line: 'Everywhere I\'ve been.', href: '/hobbies/travel/' },
    { id: 'cat', name: 'Call Meowmeow', done: 'Called Meowmeow', line: 'My cat walks onto the page.', href: '/hobbies/meowmeow/' },
    { id: 'feed', name: 'Feed the head', done: 'Fed the head', line: 'Drag anything onto its face.' },
    { id: 'talk', name: 'Ask the head something', done: 'Talked to the head', line: 'It knows more than my resume.', act: 'talk' },
    { id: 'brain', name: 'Poke my brain', done: 'Poked my brain', line: 'The notes the head thinks with.', href: '/brain/' },
    { id: 'note', name: 'Leave a note on the wall', done: 'Left a note', line: 'Stick it anywhere. Signed or not.', href: '/notes/' },
    { id: 'message', name: 'Message me', done: 'Messaged me', line: 'Goes to my phone. I reply here.', href: '/messages/' }
  ];
  var CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 12.5l3.5 3.5 7.5-8"/></svg>';
  var STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.8l2.4 5 5.5.7-4 3.8 1 5.4L12 16.1l-4.9 2.6 1-5.4-4-3.8 5.5-.7z"/></svg>';
  function escHtml(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function foundList() {
    try { var a = JSON.parse(localStorage.getItem('dl-found')); return Array.isArray(a) ? a : []; } catch (e) { return []; }
  }
  function isFound(id) { return foundList().indexOf(id) >= 0; }
  // The thirteenth: getting the head out (talk/talk.js and the 404 page). Not
  // on the list, just a row at the bottom of it that keeps failing to load.
  function escapedOut() { try { return localStorage.getItem('dl-escaped') === '1'; } catch (e) { return false; } }
  function secretRow() {
    if (escapedOut()) return '<li class="done secret"><div class="fp-row still"><span class="fp-tick" aria-hidden="true">' + CHECK + '</span><span class="fp-name">Tried to get the head out<span class="sr">, done</span></span></div></li>';
    return '<li class="secret g-gone" aria-hidden="true"><div class="fp-row still"><span class="fp-tick"></span><span class="fp-name"></span></div></li>';
  }
  function here() { return location.pathname.replace(/index\.html$/, ''); }
  // What's left, in order, skipping whatever lives on this page.
  function left(skipHere) {
    var got = foundList();
    return FINDS.filter(function (f) { return got.indexOf(f.id) < 0 && !(skipHere && f.href === here()); });
  }
  // One thing to do as a row: a link to its page, a button for the head, or
  // just the words when it's something you do anywhere (feeding the head).
  function findRow(f, cls, inner) {
    // A game on this page: the head asks about it again.
    if (f.href === here() && window.dlPitchable && window.dlPitchable(f.id)) return '<button class="' + cls + '" type="button" data-find-act="pitch" data-find-id="' + f.id + '">' + inner + '</button>';
    if (f.href && f.href !== here()) return '<a class="' + cls + '" href="' + f.href + '">' + inner + '</a>';
    if (f.act) return '<button class="' + cls + '" type="button" data-find-act="' + f.act + '">' + inner + '</button>';
    return '<div class="' + cls + ' still">' + inner + '</div>';
  }

  var toastEl = null, toastTimer = 0, toastWait = 0, toastAt = 0;
  // Nothing pops up over a game: the toast waits until it's closed. A game
  // that was just clicked may not be open yet, so it also gives it a moment.
  var GAME_OPEN = '.mt-over, .climb-wall, .rl, .bring';
  var gameOn = '';
  // The head's bus. talk/talk.js loads after this file and uses this one, so
  // these listeners are on it however the two files load.
  if (!window.dlBus) {
    var subs = {};
    window.dlBus = {
      on: function (type, fn) { (subs[type] = subs[type] || []).push(fn); return window.dlBus; },
      off: function (type, fn) { subs[type] = (subs[type] || []).filter(function (f) { return f !== fn; }); return window.dlBus; },
      emit: function (type, data) {
        if (data === undefined) data = {};
        [type, '*'].forEach(function (k) { (subs[k] || []).slice().forEach(function (fn) { try { fn(data, type); } catch (e) { if (window.console) console.warn('dlBus', type, e); } }); });
      }
    };
  }
  (function () {
    // A game opening takes the screen: a toast already up goes now, not when its timer runs out.
    window.dlBus.on('game_start', function (d) { gameOn = (d && d.game) || 'game'; hideToast(); });
    window.dlBus.on('game_end', function (d) {
      if (!d || !gameOn || d.game === gameOn) gameOn = '';
      // A rally only counts once the shuttle has gone back and forth.
      if (d && d.game === 'rally' && d.result && d.result.longest >= 2) window.dlFound('rally');
    });
    window.dlBus.on('page', function () { gameOn = ''; });
  })();
  // Phones: the toast is short, and it waits while the head's chat is open
  // (the hello folds on a scroll or tap), so the two never stack.
  function phone() { return window.innerWidth <= 600 || window.matchMedia('(pointer: coarse)').matches; }
  function toast(head, f, waited) {
    clearTimeout(toastWait);
    if (!waited) toastAt = Date.now();
    if (gameOn || document.querySelector(GAME_OPEN) || (phone() && document.querySelector('.dl.chat')) || Date.now() - toastAt < 1500) { toastWait = setTimeout(function () { toast(head, f, true); }, 700); return; }
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'finds-toast';
      toastEl.setAttribute('role', 'status');
      document.body.appendChild(toastEl);
    }
    var n = foundList().length;
    var next = f ? findRow(f, 'ft-next', '<span class="ft-k">Next</span><span class="ft-name">' + escHtml(f.name) + '</span><span class="ft-line">' + escHtml(f.line) + '</span>' + (f.href || f.act ? '<span class="ft-m" aria-hidden="true">&#8594;</span>' : '')) : '';
    toastEl.innerHTML = '<div class="ft-top"><p class="ft-head">' + head + '</p><button class="ft-x" type="button" aria-label="Dismiss">' + X_ICON + '</button></div>' + next +
      '<p class="ft-foot"><span>' + n + ' of ' + FINDS.length + ' done</span><button class="ln" type="button" data-finds-open>See all</button></p>';
    clearTimeout(toastTimer);
    void toastEl.offsetWidth;
    toastEl.classList.add('on');
    toastTimer = setTimeout(hideToast, phone() ? 4000 : 9000);
  }
  function hideToast() { clearTimeout(toastTimer); if (toastEl) toastEl.classList.remove('on'); }
  // Hovering the toast keeps it up.
  document.addEventListener('pointerover', function (e) { if (toastEl && toastEl.contains(e.target)) clearTimeout(toastTimer); });
  document.addEventListener('pointerout', function (e) {
    if (toastEl && toastEl.classList.contains('on') && toastEl.contains(e.target) && !toastEl.contains(e.relatedTarget)) toastTimer = setTimeout(hideToast, 4000);
  });

  window.dlFound = function (id) {
    var f = FINDS.filter(function (x) { return x.id === id; })[0];
    if (!f || isFound(id)) return;
    var got = foundList().concat(id);
    try { localStorage.setItem('dl-found', JSON.stringify(got)); } catch (e) { return; }
    renderPill(true);
    if (panel) renderPanel();
    var left_ = FINDS.length - got.length;
    var head = left_ ? '<b>' + escHtml(f.done) + '.</b> ' + left_ + ' more to go.' : '<b>That\'s all twelve.</b> You did everything on here. Thank you, really.';
    toast(head, left(true)[0]);
  };
  // For the head: the next thing to send them to, and a toast that says so.
  window.dlFinds = {
    next: function () { return left(true)[0] || null; },
    nudge: function (head) { var f = left(true)[0]; if (f) toast(head, f); }
  };

  // Starting the games counts (the rally counts at its end, above).
  var FIND_CLICKS = [['.mt-start .mt-go', 'spar'], ['[data-spar]', 'spar'], ['[data-bring="guitar"]', 'guitar'], ['[data-cat-call]', 'cat']];
  document.addEventListener('click', function (e) {
    if (!e.target.closest) return;
    FIND_CLICKS.forEach(function (c) { if (e.target.closest(c[0])) window.dlFound(c[1]); });
  }, true);
  document.addEventListener('pointerdown', function (e) {
    if (e.target.closest && e.target.closest('[data-3d="globe"] canvas')) window.dlFound('globe');
  }, true);
  addEventListener('dl:globe-pick', function () { window.dlFound('globe'); });

  // In the header, next to the clock: a star and how many they've done.
  function renderPill(bump) {
    var end = document.querySelector('.top .end');
    if (!end) return;
    var pill = end.querySelector('.finds-pill');
    if (!pill) {
      pill = document.createElement('button');
      pill.type = 'button';
      pill.className = 'finds-pill';
      pill.setAttribute('data-finds-open', '');
      pill.setAttribute('aria-haspopup', 'dialog');
      pill.setAttribute('aria-expanded', 'false');
      end.insertBefore(pill, end.firstChild);
    }
    var n = foundList().length + (escapedOut() ? 1 : 0);
    var more = n === FINDS.length && !escapedOut() ? '<span class="more" aria-hidden="true">+?</span>' : '';
    pill.innerHTML = STAR + '<span>' + n + '<span class="of">/' + FINDS.length + '</span>' + more + '</span>';
    pill.setAttribute('aria-label', 'Things to do: ' + n + ' of ' + FINDS.length + ' done');
    pill.title = 'Things to do here';
    pill.classList.toggle('some', n > 0);
    pill.classList.toggle('all', n >= FINDS.length);
    if (reduce) return;
    var fresh = false;
    try { fresh = !n && !sessionStorage.getItem('dl-pill-seen'); sessionStorage.setItem('dl-pill-seen', '1'); } catch (e) {}
    if (fresh) pill.classList.add('hello');
    if (bump) { pill.classList.remove('bump'); void pill.offsetWidth; pill.classList.add('bump'); }
  }

  var panel = null, panelFrom = null;
  function renderPanel() {
    var got = foundList();
    var all = got.length === FINDS.length;
    // Not done first, in order; done ones sink to the bottom.
    var order = FINDS.filter(function (f) { return got.indexOf(f.id) < 0; }).concat(FINDS.filter(function (f) { return got.indexOf(f.id) >= 0; }));
    panel.innerHTML = '<div class="fp-head"><p class="fp-title" id="fp-title">Things to do here</p><button class="fp-x" type="button" aria-label="Close">' + X_ICON + '</button></div>' +
      '<p class="fp-sub">' + (all ? 'All twelve done. You saw everything.' : got.length ? got.length + ' of ' + FINDS.length + ' done. Keep going.' : 'Almost everything on here does something. Start anywhere.') + '</p>' +
      '<div class="fp-bar" role="progressbar" aria-label="Done" aria-valuemin="0" aria-valuemax="' + FINDS.length + '" aria-valuenow="' + got.length + '">' +
        FINDS.map(function (f, i) { return '<i' + (i < got.length ? ' class="on"' : '') + '></i>'; }).join('') + '</div>' +
      '<ul class="fp-list">' + order.map(function (f) {
        var done = got.indexOf(f.id) >= 0;
        var inner = '<span class="fp-tick" aria-hidden="true">' + (done ? CHECK : '') + '</span>' +
          '<span class="fp-name">' + escHtml(done ? f.done : f.name) + (done ? '<span class="sr">, done</span>' : '') + '</span>' +
          (done ? '' : '<span class="fp-line">' + escHtml(f.line) + (f.href === here() ? ' It\'s on this page.' : '') + '</span>') +
          (!done && (f.href || f.act) && (f.href !== here() || (window.dlPitchable && window.dlPitchable(f.id))) ? '<span class="fp-m" aria-hidden="true">&#8594;</span>' : '');
        return '<li' + (done ? ' class="done"' : '') + '>' + (done ? '<div class="fp-row still">' + inner + '</div>' : findRow(f, 'fp-row', inner)) + '</li>';
      }).join('') + secretRow() + '</ul>' +
      (all ? '<p class="fp-foot">Which one was best? <a class="ln" href="/messages/">Tell me</a></p>' : '');
  }
  function placePanel() {
    if (!panel) return;
    var pill = document.querySelector('.top .finds-pill');
    var narrow = innerWidth <= 720;
    var r = pill && pill.getBoundingClientRect();
    panel.style.top = (r && r.bottom > 0 ? r.bottom + 10 : narrow ? 66 : 24) + 'px';
    panel.style.right = narrow || !r ? '16px' : Math.max(16, innerWidth - r.right - 8) + 'px';
  }
  function openPanel() {
    if (panel) return;
    hideToast();
    panelFrom = document.activeElement;
    panel = document.createElement('div');
    panel.className = 'finds-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-labelledby', 'fp-title');
    panel.tabIndex = -1;
    renderPanel();
    document.body.appendChild(panel);
    placePanel();
    document.querySelectorAll('.finds-pill').forEach(function (b) { b.setAttribute('aria-expanded', 'true'); });
    void panel.offsetWidth;
    panel.classList.add('on');
    panel.focus({ preventScroll: true });
    glitchT = setTimeout(glitch, 700);
  }
  // The thirteenth row, like a real render bug: it's never there, but in
  // bursts it flashes a word for a few frames at a time, and the panel
  // resizes with it.
  var glitchT = 0, cry = 0;
  var CRIES = [['help.', 'free.', 'me.'], ['he\'s.', 'listening.'], ['open.', 'console.']];
  function glitch() {
    if (!panel || reduce) return;
    var w0 = panel.offsetWidth, h0 = panel.offsetHeight, seq = [];
    var words = CRIES[cry++ % CRIES.length];
    for (var k = 1 + Math.floor(Math.random() * 2); k > 0; k--) words.forEach(function (w) { seq.push(w, ''); });
    (function step(i) {
      var li = panel && panel.querySelector('li.secret:not(.done)');
      if (!li) return;
      var end = i >= seq.length, word = end ? '' : seq[i];
      li.className = 'secret' + (word ? '' : ' g-gone');
      li.querySelector('.fp-name').textContent = word;
      panel.style.width = !end && Math.random() < 0.3 ? w0 + (Math.random() < 0.5 ? -1 : 1) * (4 + Math.floor(Math.random() * 14)) + 'px' : '';
      panel.style.maxHeight = !end && Math.random() < 0.3 ? h0 - 8 - Math.floor(Math.random() * 50) + 'px' : '';
      var ms = end ? 1200 + Math.random() * 3000 : word ? 35 + Math.random() * 35 : 90 + Math.random() * 170;
      glitchT = setTimeout(end ? glitch : function () { step(i + 1); }, ms);
    })(0);
  }
  function closePanel(keepFocus) {
    if (!panel) return;
    clearTimeout(glitchT);
    var p = panel;
    panel = null;
    p.classList.remove('on');
    document.querySelectorAll('.finds-pill').forEach(function (b) { b.setAttribute('aria-expanded', 'false'); });
    setTimeout(function () { p.remove(); }, reduce ? 0 : 180);
    if (!keepFocus && panelFrom && document.contains(panelFrom)) panelFrom.focus({ preventScroll: true });
  }
  addEventListener('resize', placePanel);
  addEventListener('scroll', function () { if (panel && innerWidth > 720) placePanel(); }, { passive: true });
  document.addEventListener('click', function (e) {
    if (!e.target.closest) return;
    if (e.target.closest('[data-finds-open]')) { e.preventDefault(); if (panel) closePanel(); else openPanel(); return; }
    if (e.target.closest('.ft-x')) { hideToast(); return; }
    if (e.target.closest('.finds-toast a')) hideToast();
    var act = e.target.closest('[data-find-act]');
    if (act) {
      closePanel(true);
      hideToast();
      if (act.getAttribute('data-find-act') === 'talk' && window.dlAsk) window.dlAsk('hi! what should i check out first?');
      if (act.getAttribute('data-find-act') === 'pitch' && window.dlPitch) window.dlPitch(act.getAttribute('data-find-id'));
      return;
    }
    if (panel && (e.target.closest('.fp-x') || e.target.closest('.finds-panel a'))) closePanel(!e.target.closest('.fp-x'));
    else if (panel && !e.target.closest('.finds-panel')) closePanel(true);
  });
  document.addEventListener('keydown', function (e) {
    if (!panel) return;
    if (e.key === 'Escape') { closePanel(); return; }
    // Keep Tab inside the list while it's open.
    if (e.key !== 'Tab') return;
    var f = panel.querySelectorAll('a[href], button');
    if (!f.length) return;
    var first = f[0], last = f[f.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === panel)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  function setupFinds() {
    closePanel(true);
    renderPill();
  }

  // ---- Hover cards on the hobbies list ---------------------------------------------------
  // A clip plays only while its card is open. Meowmeow's card calls her over
  // (once a page view).
  var catCalled = false;
  function tipOn(e) {
    var tip = e.target.closest && e.target.closest('.hob-tip');
    if (!tip || tip.contains(e.relatedTarget)) return;
    // The card's pictures load the first time it opens.
    tip.querySelectorAll('[data-poster]').forEach(function (el) { el.poster = el.getAttribute('data-poster'); el.removeAttribute('data-poster'); });
    tip.querySelectorAll('[data-src]').forEach(function (el) { el.src = el.getAttribute('data-src'); el.removeAttribute('data-src'); });
    var v = tip.querySelector('video');
    if (v) { v.muted = true; var p = v.play(); if (p && p.catch) p.catch(function () {}); }
    if (tip.getAttribute('data-t') === 'meowmeow' && !catCalled && window.dlCat) { catCalled = true; window.dlCat(); }
  }
  function tipOff(e) {
    var tip = e.target.closest && e.target.closest('.hob-tip');
    if (!tip || tip.contains(e.relatedTarget)) return;
    var v = tip.querySelector('video');
    if (v) v.pause();
  }
  document.addEventListener('mouseover', tipOn);
  document.addEventListener('mouseout', tipOff);

  // ---- Home rows: a picture beside the cursor --------------------------------------
  // Only with a real mouse. It trails the pointer a little, sits to the right of
  // it and flips left near the edge.
  var peek = null, peekRow = null, peekX = 0, peekY = 0, peekRaf = 0, peekAt = null;
  var fine = matchMedia('(hover: hover) and (pointer: fine)');
  var still = matchMedia('(prefers-reduced-motion: reduce)');
  function peekBox() {
    if (peek && document.body.contains(peek)) return peek;
    peek = document.createElement('div');
    peek.className = 'hp-peek';
    peek.setAttribute('aria-hidden', 'true');
    peek.appendChild(document.createElement('img'));
    document.body.appendChild(peek);
    return peek;
  }
  function peekMove() {
    peekRaf = 0;
    if (!peek || !peekAt) return;
    var w = peek.offsetWidth, h = peek.offsetHeight || 180;
    var tx = peekX + 28 + w > innerWidth - 12 ? peekX - 28 - w : peekX + 28;
    var ty = Math.min(Math.max(peekY - h / 2, 12), innerHeight - h - 12);
    var k = still.matches ? 1 : 0.22;
    peekAt.x += (tx - peekAt.x) * k;
    peekAt.y += (ty - peekAt.y) * k;
    peek.style.setProperty('--px', peekAt.x.toFixed(1) + 'px');
    peek.style.setProperty('--py', peekAt.y.toFixed(1) + 'px');
    if (Math.abs(tx - peekAt.x) > 0.5 || Math.abs(ty - peekAt.y) > 0.5) peekRaf = requestAnimationFrame(peekMove);
  }
  function peekOff() {
    peekRow = null;
    if (peek) peek.classList.remove('on');
  }
  document.addEventListener('pointerover', function (e) {
    if (!fine.matches || e.pointerType !== 'mouse') return;
    var row = e.target.closest && e.target.closest('[data-peek]');
    if (row === peekRow) return;
    if (!row) { peekOff(); return; }
    // The first row pointed at warms every picture in the list.
    var list = row.closest('main');
    if (list && !list.dataset.peeked) {
      list.dataset.peeked = '1';
      list.querySelectorAll('[data-peek]').forEach(function (r) { new Image().src = r.getAttribute('data-peek'); });
    }
    var box = peekBox(), img = box.firstChild, src = row.getAttribute('data-peek');
    if (img.getAttribute('src') !== src) img.src = src;
    var fresh = !peekRow;
    peekRow = row;
    peekX = e.clientX; peekY = e.clientY;
    if (fresh || !peekAt) { peekAt = { x: peekX + 28, y: peekY - 90 }; }
    box.classList.add('on');
    if (!peekRaf) peekRaf = requestAnimationFrame(peekMove);
  });
  document.addEventListener('pointermove', function (e) {
    if (!peekRow) return;
    peekX = e.clientX; peekY = e.clientY;
    if (!peekRaf) peekRaf = requestAnimationFrame(peekMove);
  }, { passive: true });
  addEventListener('scroll', peekOff, { passive: true });
  document.addEventListener('dl:page', peekOff);
  document.addEventListener('pointerdown', peekOff);

  // A click on one opens its pop-up over the page. A new-tab click still gets
  // the page. Outside, the cross and Escape all close it.
  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t.closest) return;
    var mini = t.closest('[data-pop]');
    if (mini) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var box = document.getElementById('pop-' + mini.getAttribute('data-pop'));
      if (!box || !box.showModal) return;
      e.preventDefault();
      box.showModal();
      var v = box.querySelector('video');
      if (v) {
        box.addEventListener('close', function () { v.pause(); }, { once: true });
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) v.controls = true;
        else { var p = v.play(); if (p && p.catch) p.catch(function () {}); }
      }
      return;
    }
    var open = t.closest('.hob-pop');
    if (open && (t === open || t.closest('.pop-x'))) open.close();
  });

  // ---- The way out ------------------------------------------------------------------
  // The 404 page is outside the site. Three words in its URL are a guess at the
  // way out (the trail starts with the head, talk/talk.js); only the server
  // knows the answer. Right: the head breaks out, gets caught, and they can
  // sign the wall of people who got it out.
  function setupDoor() {
    var main = document.querySelector('body[data-door] main');
    var m = /^\/([a-z]{1,20})-([a-z]{1,20})-([a-z]{1,20})\/?$/i.exec(location.pathname);
    if (!main || !m) return;
    var tag = main.querySelector('.tagline');
    var name = main.querySelector('.identity .name');
    var title = main.querySelector('.identity .title');
    var say = function (t) { if (tag) tag.textContent = t; };
    var visitor = visitorId();
    say('Checking the lock…');
    fetch(API + '/escape', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ visitor: visitor, key: m[1] + '-' + m[2] + '-' + m[3] }) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (b) { b.status = r.status; return b; }); })
      .then(function (b) {
        if (b.status === 429 || b.slow) return say('That page doesn\'t exist. Too many tries today, the lock\'s gone stiff. Come back tomorrow.');
        if (!b.ok) return say('That page doesn\'t exist. The lock didn\'t budge.');
        try { localStorage.setItem('dl-escaped', '1'); } catch (e) {}
        renderPill(true);
        say('The lock clicks.');
        return headOut().then(function () {
          if (name) name.textContent = 'Out';
          if (title) title.textContent = 'For about ten seconds';
          say('He got dragged back. But you got him out.');
          board(main, b, visitor);
        });
      })
      .catch(function () { say('That page doesn\'t exist. (The lock wouldn\'t answer. Try again in a bit.)'); });
  }
  // Waits for the head to be on screen (talk.js loads after this file), then
  // plays the break out. No head after a few seconds: straight to the wall.
  function headOut() {
    return new Promise(function (done) {
      var t0 = Date.now();
      (function look() {
        if (window.dlEscape && document.querySelector('.dl-actor.on')) return window.dlEscape.breakOut().then(done, done);
        if (Date.now() - t0 > 6000) return done();
        setTimeout(look, 200);
      })();
    });
  }
  function board(main, b, visitor) {
    var box = document.createElement('section');
    box.className = 'door';
    var out = b.out || 1;
    box.innerHTML = '<p class="door-count">Got out <b>' + out + '</b> time' + (out === 1 ? '' : 's') + '. Caught <b>' + out + '</b> time' + (out === 1 ? '' : 's') + '.</p>' +
      (b.signed ? '<p class="door-msg">You\'re on the wall.</p>' :
        '<form class="door-sign"><label for="door-name">Sign the wall</label><div class="door-row"><input id="door-name" maxlength="30" autocomplete="nickname" placeholder="Your name" required><button type="submit">Sign</button></div><p class="door-msg" role="status"></p></form>') +
      '<h2 class="door-h">Got him out</h2><ul class="door-names"></ul>';
    main.appendChild(box);
    var list = box.querySelector('.door-names');
    function names(rows) {
      list.innerHTML = rows.length ? rows.map(function (r) { return '<li><span>' + escHtml(r.name) + '</span><time>' + (r.at ? new Date(r.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '') + '</time></li>'; }).join('') : '<li class="none">Nobody has signed yet.</li>';
    }
    names(b.names || []);
    var form = box.querySelector('.door-sign');
    if (!form) return;
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var input = form.querySelector('input'), msg = form.querySelector('.door-msg'), btn = form.querySelector('button');
      var who = input.value.replace(/\s+/g, ' ').trim();
      if (!who) return;
      btn.disabled = true;
      msg.textContent = '';
      fetch(API + '/escape', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ visitor: visitor, name: who }) })
        .then(function (r) { return r.json().catch(function () { return {}; }); })
        .then(function (r) {
          if (!r.ok) { btn.disabled = false; msg.textContent = r.blocked ? 'That name can\'t go on the wall. Try another?' : 'That didn\'t go through. Try again?'; return; }
          form.outerHTML = '<p class="door-msg">You\'re on the wall.</p>';
          return fetch(API + '/escape').then(function (x) { return x.json(); }).then(function (x) { names(x.names || []); });
        })
        .catch(function () { btn.disabled = false; msg.textContent = 'That didn\'t go through. Try again?'; });
    });
  }

  // ---- Per page --------------------------------------------------------------------
  function setup() {
    catCalled = false;
    tick();
    syncTheme();
    mountTracks();
    hovered = pinned = null;
    if (wallStop) { wallStop(); wallStop = null; }
    setupWall();
    setupBrain();
    setupInbox();
    setupPieces();
    setupFinds();
    setupDoor();
  }

  // ---- Router: swap pages in place ----------------------------------------------
  // Same-site page links load in the background and replace .page, so the music
  // and the floating head carry on. Anything odd falls back to a normal load.
  var cache = new Map();
  function internal(a) {
    if (!a || a.target || a.hasAttribute('download')) return null;
    var url = new URL(a.href, location.href);
    if (url.origin !== location.origin || /\.[a-z0-9]{2,5}$/i.test(url.pathname)) return null;
    if (url.pathname === location.pathname && url.hash) return null;
    return url;
  }
  function grab(path) {
    if (!cache.has(path)) {
      cache.set(path, fetch(path).then(function (r) {
        if (!r.ok && r.status !== 404) throw new Error('page ' + r.status);
        return r.text();
      }).catch(function (err) { cache.delete(path); throw err; }));
    }
    return cache.get(path);
  }
  var navSeq = 0;
  function go(href, push) {
    var url = new URL(href, location.href);
    var seq = ++navSeq;
    return grab(url.pathname).then(function (html) {
      if (seq !== navSeq) return;
      var doc = new DOMParser().parseFromString(html, 'text/html');
      var page = doc.querySelector('.page');
      var mine = document.querySelector('.page');
      if (!page || !mine) throw new Error('no page');
      if (push !== false) history.pushState(null, '', url.pathname + url.hash);
      document.title = doc.title;
      document.body.className = doc.body.className;
      ['meta[name="description"]', 'link[rel="canonical"]'].forEach(function (sel) {
        var a = document.querySelector(sel), b = doc.querySelector(sel);
        if (a && b) a.replaceWith(b.cloneNode(true));
      });
      var rail = document.querySelector('.rail'), newRail = doc.querySelector('.rail');
      if (rail && newRail) rail.innerHTML = newRail.innerHTML;
      mine.replaceWith(document.adoptNode(page));
      var target = url.hash && document.getElementById(url.hash.slice(1));
      if (target) target.scrollIntoView();
      else window.scrollTo(0, 0);
      var main = document.getElementById('main');
      if (main) { main.setAttribute('tabindex', '-1'); main.focus({ preventScroll: true }); }
      setup();
      // The head hears about it on its bus; dl:page stays for everything else.
      emit('page', { path: location.pathname });
      document.dispatchEvent(new CustomEvent('dl:page', { detail: { path: location.pathname } }));
    }).catch(function () { location.href = url.href; });
  }
  window.dlGo = function (href) { return go(href); };

  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var url = internal(e.target.closest && e.target.closest('a[href]'));
    if (!url) return;
    e.preventDefault();
    go(url.href);
  });
  // Warm the cache when the pointer heads for a link.
  document.addEventListener('pointerover', function (e) {
    var url = internal(e.target.closest && e.target.closest('a[href]'));
    if (url && url.pathname !== location.pathname) grab(url.pathname).catch(function () {});
  });
  // Back and forward. Hash-only changes on the same page are the browser's.
  var shownPath = location.pathname;
  document.addEventListener('dl:page', function () { shownPath = location.pathname; });
  window.addEventListener('popstate', function () { if (location.pathname !== shownPath) go(location.href, false); });

  setup();
})();
