/* PHSS Library — Reading Room web app. */
(function () {
  'use strict';

  var S = window.Store;
  var root = document.getElementById('app');

  /* ---------- small helpers ---------- */
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function days(a, b) { return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000); }
  function short(iso) { if (!iso) return ''; var p = iso.split('-'); return parseInt(p[2], 10) + ' ' + MONTHS[parseInt(p[1], 10) - 1]; }
  function fmt(iso) { if (!iso) return '—'; var p = iso.split('-'); return parseInt(p[2], 10) + ' ' + MONTHS[parseInt(p[1], 10) - 1] + ' ' + p[0]; }
  function inr(n) { return '₹' + Number(n || 0).toLocaleString('en-IN'); }
  function initials(name) { return String(name || '?').replace(/\./g, ' ').split(' ').filter(Boolean).slice(-2).map(function (x) { return x[0]; }).join('').toUpperCase(); }
  function dueNote(d) { return d < 0 ? (-d) + (d === -1 ? ' day overdue' : ' days overdue') : (d === 0 ? 'Due today' : (d === 1 ? 'Due tomorrow' : d + ' days left')); }
  function plural(n, w, many) { return n + ' ' + (n === 1 ? w : (many || w + 's')); }
  function longDate() { return new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); }
  function loanPct(loan, today) {
    var span = Math.max(1, days(loan.issued, loan.due));
    return Math.max(6, Math.min(100, Math.round(days(loan.issued, today) / span * 100)));
  }
  var CLASSES = ['VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'].reduce(function (acc, g) { return acc.concat(['A', 'B', 'C'].map(function (x) { return g + '-' + x; })); }, []).concat(['Staff']);

  var THEMES = [
    { id: 'navy', name: 'Navy', swatch: '#1E3A6E' }, { id: 'forest', name: 'Forest', swatch: '#25553F' },
    { id: 'maroon', name: 'Maroon', swatch: '#7D2639' }, { id: 'teal', name: 'Teal', swatch: '#16626B' },
    { id: 'night', name: 'Night', swatch: '#0B0D12' }
  ];

  var ICON = {
    book: '<svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 5.5C4.5 4 8 4 12 6c4-2 7.5-2 10-.5V19c-2.5-1.5-6-1.5-10 .5-4-2-7.5-2-10-.5z"/><path d="M12 6v13.5"/></svg>',
    photo: '<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 8"/></svg>',
    search: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
    plus: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    gear: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
    user: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/></svg>',
    shelf: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 5.5C4.5 4 8 4 12 6c4-2 7.5-2 10-.5V19c-2.5-1.5-6-1.5-10 .5-4-2-7.5-2-10-.5z"/><path d="M12 6v13.5"/></svg>',
    signout: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5M21 12H9"/></svg>',
    download: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>'
  };

  /* ---------- UI state (not saved) ---------- */
  var ui = { tab: 'case', row: 'A', sel: null, q: '', lend: { student: '', cls: 'XII-A', due: '' }, lendErr: '', popup: false, loginErr: '', loginUser: '', col: 1, stab: null, hideNotice: false };

  /* ---------- toast ---------- */
  var toastEl = document.createElement('div');
  toastEl.className = 'toast'; toastEl.setAttribute('role', 'status'); toastEl.setAttribute('aria-live', 'polite');
  document.body.appendChild(toastEl);
  var toastTimer;
  function toast(msg, isError) {
    toastEl.textContent = msg;
    toastEl.className = 'toast show' + (isError ? ' toast--error' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.className = 'toast'; }, 3200);
  }
  function attempt(fn) {
    try { fn(); return true; } catch (e) { toast(e.message || String(e), true); return false; }
  }

  /* ---------- derived data ---------- */
  function compute() {
    var db = S.db, today = S.todayISO();
    var loansByBook = {};
    db.loans.forEach(function (l) { if (!l.returned) (loansByBook[l.bookId] = loansByBook[l.bookId] || []).push(l); });
    var bookBySlot = {};
    db.books.forEach(function (b) { bookBySlot[b.slot] = b; });
    var slots = {}, rowCount = {}, out = [];
    var n = { books: 0, titles: 0, avail: 0, pend: 0, over: 0, value: 0, slots: 0 };
    S.rows().forEach(function (r) {
      rowCount[r] = 0;
      for (var c = 1; c <= db.layout.cols; c++) {
        for (var k = 1; k <= db.layout.places; k++) {
          var code = S.slotCode(r, c, k);
          var book = bookBySlot[code] || null;
          // A book can have several copies: every open loan, most urgent first, and how many are still on the shelf.
          var loans = book ? (loansByBook[book.id] || []).slice().sort(function (a, b) { return a.due < b.due ? -1 : a.due > b.due ? 1 : 0; }) : [];
          var stock = book ? Math.max(1, book.stock || 1) : 0, inShelf = Math.max(0, stock - loans.length);
          var loan = loans[0] || null;
          var d = loan ? days(today, loan.due) : 0;
          var status = !book ? 'empty' : (inShelf > 0 ? 'available' : (d < 0 ? 'overdue' : 'pending'));
          slots[code] = { code: code, row: r, col: c, place: k, book: book, loan: loan, loans: loans, stock: stock, inShelf: inShelf, late: loans.some(function (l) { return days(today, l.due) < 0; }), d: d, status: status };
          n.slots++;
          if (book) {
            n.titles++; n.books += stock; n.value += (Number(book.rate) || 0) * stock; rowCount[r]++;
            n.avail += inShelf;
            loans.forEach(function (l) {
              var dl = days(today, l.due);
              n.pend++; if (dl < 0) n.over++;
              out.push({ code: code, row: r, col: c, place: k, book: book, loan: l, d: dl, stock: stock });
            });
          }
        }
      }
    });
    out.sort(function (a, b) { return a.d - b.d; });
    return { today: today, slots: slots, rowCount: rowCount, out: out, n: n };
  }
  function matches(slot, q) {
    if (!q) return true;
    var hay = slot.code + ' ' + (slot.book ? slot.book.title + ' ' + slot.book.author + ' ' + (slot.book.publisher || '') : '') + ' ' +
      (slot.loans || (slot.loan ? [slot.loan] : [])).map(function (l) { return l.student + ' ' + l.cls; }).join(' ');
    return hay.toLowerCase().indexOf(q) >= 0;
  }

  /* ---------- routing ---------- */
  function route() { return (location.hash || '#/').replace(/^#/, ''); }
  function go(r) { if (route() !== r) location.hash = '#' + r; else render(); }

  /* ---------- render ---------- */
  function render() {
    var user = S.currentUser();
    var r = route();
    document.documentElement.setAttribute('data-theme', S.getTheme());

    // Remember focus so typing in a field survives a re-render.
    var a = document.activeElement, focusId = a && a.id, selStart = null, selEnd = null;
    saveListScroll();
    try { if (a && 'selectionStart' in a) { selStart = a.selectionStart; selEnd = a.selectionEnd; } } catch (e) {}

    // Keep whatever is already typed in the sign-in / set-up form if the page redraws.
    var typed = {};
    Array.prototype.forEach.call(root.querySelectorAll('form[data-form="login"] input, form[data-form="setup"] input'), function (el) { if (el.id) typed[el.id] = el.value; });

    if (!user) { document.title = (S.needsSetup() ? 'Set up' : 'Sign in') + ' — PHSS Library'; root.innerHTML = viewLogin(); }
    else if (r === '/settings') { document.title = 'Settings — PHSS Library'; root.innerHTML = viewSettings(user); }
    else { document.title = 'PHSS Library — Reading Room'; root.innerHTML = viewLibrary(user); }

    Object.keys(typed).forEach(function (id) { var el = document.getElementById(id); if (el && !el.value && typed[id]) el.value = typed[id]; });

    syncSlotDialog(user);
    if (user && r !== '/settings') { fitCase(); restoreListScroll(); }

    if (focusId) {
      var el = document.getElementById(focusId);
      if (el) { el.focus({ preventScroll: true }); try { if (selStart !== null) el.setSelectionRange(selStart, selEnd); } catch (e) {} }
    }
  }

  /* The books-out and history lists scroll inside their own box; keep their place across re-renders. */
  var listScroll = {};
  function saveListScroll() {
    ['out', 'history', 'case'].forEach(function (k) { var el = document.getElementById(k === 'case' ? 'case-scroll' : 'fit-' + k); if (el) listScroll[k] = el.scrollTop; });
  }
  /* Bookcase columns share the full width of a row: few columns widen to fill it, more columns shrink.
     When they get too narrow (about 14px per book) they wrap onto evenly balanced lines. */
  function fitCase() {
    var grids = document.querySelectorAll('.case__grid');
    if (!grids.length) return;
    var cols = S.db.layout.cols, places = S.db.layout.places;
    var w = grids[0].clientWidth, gap = parseFloat(getComputedStyle(grids[0]).columnGap) || 12;
    if (!w || window.matchMedia('(max-width: 720px)').matches) return;
    var minW = Math.max(120, places * 14 + 14);
    var fit = Math.max(1, Math.floor((w + gap) / (minW + gap)));
    var lines = Math.ceil(cols / fit), perLine = Math.ceil(cols / lines);
    Array.prototype.forEach.call(grids, function (g) { g.style.gridTemplateColumns = 'repeat(' + perLine + ',minmax(0,1fr))'; });
  }
  function restoreListScroll() {
    ['out', 'history', 'case'].forEach(function (k) { var el = document.getElementById(k === 'case' ? 'case-scroll' : 'fit-' + k); if (el && listScroll[k]) el.scrollTop = listScroll[k]; });
    if (ui.reveal) {
      var sp = document.querySelector('#case-scroll [data-arg="' + ui.sel + '"]');
      if (sp) { var box = document.getElementById('case-scroll'), r = sp.getBoundingClientRect(), b = box.getBoundingClientRect(); if (r.top < b.top || r.bottom > b.bottom) box.scrollTop += r.top - b.top - (b.height - r.height) / 2; }
      ui.reveal = false;
    }
  }
  var resizeTimer;
  // Phones fire 'resize' when the keyboard or address bar opens; that only changes the height,
  // so redraw only when the width really changes (otherwise the sign-in form would be rebuilt mid-typing).
  var lastWidth = window.innerWidth;
  window.addEventListener('resize', function () {
    if (window.innerWidth === lastWidth) return;
    lastWidth = window.innerWidth;
    clearTimeout(resizeTimer); resizeTimer = setTimeout(render, 150);
  });

  /* ---------- shared pieces ---------- */
  function header(user, sub, flat) {
    var school = S.db.school;
    var theme = S.getTheme();
    var isAdmin = user.role === 'Admin';
    var onSettings = route() === '/settings';
    return '<header class="hdr' + (flat ? ' hdr--flat' : '') + '"><div class="wrap hdr__in">' +
      '<div class="hdr__id">' +
        '<div class="hdr__seal" aria-hidden="true">' + ICON.book + '</div>' +
        '<div class="hdr__names">' +
          '<span class="ta" lang="ta">' + esc(school.nameTa) + '</span>' +
          '<h1 class="serif">' + esc(school.nameEn) + '</h1>' +
          '<span class="hdr__meta"><span class="eyebrow">' + esc(school.subtitle) + '</span><span aria-hidden="true">·</span><span>' + esc(sub) + '</span></span>' +
        '</div>' +
      '</div>' +
      (school.photo ? '<div class="hdr__photo" role="img" aria-label="School photo" style="background-image:url(\'' + school.photo + '\')"></div>' : '') +
      '<nav class="hdr__nav" aria-label="Account">' +
        '<div class="themes" role="group" aria-label="Colour theme">' +
          THEMES.map(function (t) {
            return '<button type="button" data-act="theme" data-arg="' + t.id + '" aria-label="Theme: ' + t.name + '" aria-pressed="' + (t.id === theme) + '"><span style="background:' + t.swatch + '"></span></button>';
          }).join('') +
        '</div>' +
        (onSettings
          ? '<a class="hdr__btn" href="#/" aria-label="Library" data-tip="Library">' + ICON.shelf + '</a>'
          : '<a class="hdr__btn" href="#/settings" aria-label="' + (isAdmin ? 'Settings' : 'Account') + '" data-tip="' + (isAdmin ? 'Settings' : 'Account') + '">' + (isAdmin ? ICON.gear : ICON.user) + '</a>') +
        (fromApp() ? '<a class="hdr__btn" href="app/" aria-label="PHSS home" data-tip="PHSS home"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11l9-7 9 7"/><path d="M5 10v10h5v-6h4v6h5V10"/></svg></a>' : '') +
        '<button type="button" class="hdr__btn" data-act="signout" aria-label="Sign out" data-tip="Sign out">' + ICON.signout + '</button>' +
        '<span class="hdr__me" role="img" aria-label="' + esc(user.name + ' (' + user.role + ')') + '" data-tip="' + esc(user.name + ' · ' + user.role) + '">' + esc(initials(user.name || user.username)) + '</span>' +
      '</nav>' +
    '</div></header>';
  }
  function footer() {
    return '<footer class="ftr"><div class="wrap">' +
      '<span class="ftr__school"><span lang="ta">' + esc(S.db.school.nameTa) + '</span> · PHSS Library</span>' +
      '<span class="credit">Developed by <strong>ACS DEVELOPMENT</strong></span>' +
    '</div></footer>';
  }
  /* Opened through the PHSS phone app (its home page sets a flag)? Then show a way back to that home page. */
  function fromApp() {
    try { if (localStorage.getItem('phss-app') === '1') return true; } catch (e) {}
    try { if (window.matchMedia('(display-mode: standalone)').matches) return true; } catch (e) {}
    return /^android-app:/.test(document.referrer || '');
  }

  /* ---------- Login ---------- */
  function viewLogin() {
    var school = S.db.school;
    var admin = S.db.users.find(function (u) { return u.username === 'admin'; });
    var firstRun = S.mode === 'local' && admin && admin.mustChange;
    var setup = S.needsSetup();
    var shelf = ['#7A2E2E', '#2F5D50', '#284B7A', '#8A5A12', '#5B3A6E', '#1B5E66'].map(function (c, i) {
      return '<span style="height:' + [12, 14, 11, 13, 12, 14][i] + 'px;background:' + c + '"></span>';
    }).join('');
    return '<div class="login">' +
      (fromApp() ? '<a class="login__home" href="app/"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg><span>PHSS home</span></a>' : '') +
      (school.photo
        ? '<div class="login__photo" style="background-image:url(\'' + school.photo + '\')" aria-hidden="true"></div>'
        : '<div class="login__placeholder" aria-hidden="true"><span>' + ICON.photo.replace('width="34" height="34"', 'width="20" height="20"') + 'School photo fills this background</span></div>') +
      '<div class="login__card">' +
        '<div class="login__shelf" aria-hidden="true">' + shelf + '</div>' +
        '<div class="login__body">' +
          '<div class="login__brand">' +
            '<div class="login__seal" aria-hidden="true">' + ICON.book.replace('width="40" height="40"', 'width="30" height="30"').replace('stroke-width="1.4"', 'stroke-width="1.5"') + '</div>' +
            '<span class="ta" lang="ta">' + esc(school.nameTa) + '</span>' +
            '<h1 class="serif">' + esc(school.nameEn) + '</h1>' +
            '<span class="eyebrow">' + esc(school.subtitle) + '</span>' +
          '</div>' +
          (setup ? viewSetupForm() : '<form data-form="login" novalidate>' +
            '<label class="field">Username<input id="login-user" name="username" type="text" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="Your username" value="' + esc(ui.loginUser) + '" required></label>' +
            '<label class="field">Password<input id="login-pass" name="password" type="password" autocomplete="current-password" placeholder="Your password" required></label>' +
            '<p class="err" id="login-err" role="alert"' + (ui.loginErr ? '' : ' hidden') + '>' + esc(ui.loginErr) + '</p>' +
            '<button type="submit" class="btn btn--primary btn--block">Enter the library</button>' +
            (firstRun ? '<p class="login__first">First time here? Sign in as <strong>admin</strong> with password <strong>admin123</strong>, then change it in Settings.</p>' : '') +
            '<p class="login__help">Forgot your password? Ask the library Admin to reset it.</p>' +
          '</form>') +
        '</div>' +
      '</div>' +
      '<footer>Developed by <strong>ACS DEVELOPMENT</strong></footer>' +
    '</div>';
  }

  function viewSetupForm() {
    return '<form data-form="setup" novalidate>' +
      '<p class="login__first" style="background:#E4E9F3;color:#1E3A6E">Welcome! The online library is ready. Create the first <strong>Admin</strong> account to start.</p>' +
      '<label class="field">Admin username<input id="setup-user" name="username" type="text" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="e.g. admin" required></label>' +
      '<label class="field">Your name<input id="setup-name" name="name" type="text" autocomplete="name" placeholder="e.g. R. Priya"></label>' +
      '<label class="field">Password<input id="setup-pass" name="password" type="password" autocomplete="new-password" placeholder="At least 6 characters" required></label>' +
      '<label class="field">Password again<input id="setup-pass2" name="again" type="password" autocomplete="new-password" required></label>' +
      '<p class="err" id="login-err" role="alert" hidden></p>' +
      '<button type="submit" class="btn btn--primary btn--block">Create Admin and open the library</button>' +
    '</form>';
  }

  /* ---------- Library ---------- */
  function viewLibrary(user) {
    var C = compute();
    var isAdmin = user.role === 'Admin';
    var rows = S.rows();
    if (rows.indexOf(ui.row) < 0) ui.row = rows[0];
    if (ui.col > S.db.layout.cols) ui.col = 1;
    if (!ui.sel || !C.slots[ui.sel]) {
      var firstBook = Object.keys(C.slots).filter(function (k) { return C.slots[k].row === ui.row && C.slots[k].book; })[0];
      ui.sel = firstBook || S.slotCode(ui.row, 1, 1);
    }
    var q = ui.q.trim().toLowerCase();
    var n = C.n;

    var notice = '';
    if (!ui.hideNotice) {
      if (user.mustChange) notice = 'You are using the starting password. <a href="#/settings">Change it in ' + (isAdmin ? 'Settings' : 'Account') + '</a> so nobody else can sign in as you.';
      else if (isAdmin && S.db.demo) notice = 'These are sample books. When you are ready, go to <a href="#/settings">Settings › Data</a> and choose <strong>Start fresh</strong>.';
    }

    var stats = [
      { label: 'Slots', value: String(n.slots), sub: rows.length + ' × ' + S.db.layout.cols + ' × ' + S.db.layout.places, dot: '#8B8F99', extra: true },
      { label: 'Books', value: String(n.books), sub: n.books !== n.titles ? plural(n.titles, 'title') + ' · ' + (n.slots - n.titles) + ' free' : (n.slots - n.titles) + ' free', dot: 'var(--brass)', extra: true },
      { label: 'Available', value: String(n.avail), sub: 'on shelves', dot: '#3C8A63' },
      { label: 'Pending', value: String(n.pend), sub: 'with students', dot: '#D9A23A' },
      { label: 'Overdue', value: String(n.over), sub: 'past due', dot: '#C2412F', danger: true },
      { label: 'Total value', value: inr(n.value), sub: 'rate × copies', dot: 'var(--primary)', extra: true }
    ].map(function (s) {
      return '<div class="stat' + (s.extra ? ' stat--extra' : '') + (s.danger ? ' stat--danger' : '') + '">' +
        '<span class="stat__label"><i style="background:' + s.dot + '"></i>' + s.label + '</span>' +
        '<span class="stat__row"><span class="stat__value serif num">' + esc(s.value) + '</span><span class="stat__sub">' + esc(s.sub) + '</span></span></div>';
    }).join('');

    var tabs = [['case', 'Bookcase', null], ['out', 'Out with students', n.pend], ['history', 'History', null]].map(function (t) {
      return '<button type="button" class="tab" role="tab" id="tab-' + t[0] + '" aria-controls="panel-view" aria-selected="' + (ui.tab === t[0]) + '" data-act="tab" data-arg="' + t[0] + '">' +
        t[1] + (t[2] !== null ? ' <span class="count num">' + t[2] + '</span>' : '') + '</button>';
    }).join('');

    var body = ui.tab === 'out' ? viewOut(C, q) : (ui.tab === 'history' ? viewHistory(C, q) : viewCase(C, q));

    return '<div class="app">' + header(user, longDate()) +
      '<main class="main wrap" id="main">' +
        '<section class="stats" aria-label="Library at a glance">' + stats + '</section>' +
        (notice ? '<div class="notice" role="note"><span>' + notice + '</span><button type="button" class="iconbtn iconbtn--sm" data-act="hide-notice" aria-label="Hide this message">' + CLOSE_ICON + '</button></div>' : '') +
        '<section class="tools" aria-label="Tools">' +
          '<div class="tabs" role="tablist" aria-label="Views">' + tabs + '</div>' +
          '<div class="tools__right">' +
            '<label class="search"><span class="sr-only">Search</span>' + ICON.search +
              '<input id="q" type="search" data-input="q" value="' + esc(ui.q) + '" placeholder="Search title, author, student, slot" autocomplete="off"></label>' +
            '<button type="button" class="btn" data-act="export" aria-label="Export CSV">' + ICON.download + '<span class="btn__txt">Export CSV</span></button>' +
            (isAdmin ? '<button type="button" class="btn btn--primary" data-act="add-book" aria-label="Add book">' + ICON.plus + '<span class="btn__txt">Add book</span></button>' : '') +
          '</div>' +
        '</section>' +
        '<section class="view" id="panel-view" role="tabpanel" aria-labelledby="tab-' + ui.tab + '">' + body + '</section>' +
      '</main>' +
      '<div class="mbar">' +
        '<button type="button" class="btn btn--primary" data-act="open-lend">Lend a book</button>' +
        '<button type="button" class="btn btn--outline" data-act="take-return">Take a return</button>' +
      '</div>' +
      footer() +
    '</div>';
  }

  /* Every row of the bookcase, stacked top to bottom (A, B, C … J) in one box that scrolls up and down. */
  function viewCase(C, q) {
    var db = S.db, rows = S.rows(), hits = 0;
    var colTabs = '';
    for (var cc = 1; cc <= db.layout.cols; cc++) {
      colTabs += '<button type="button" class="rowtab coltab" aria-pressed="' + (ui.col === cc) + '" aria-label="Column ' + cc + '" data-act="col" data-arg="' + cc + '">Col ' + cc + '</button>';
    }
    var shelves = rows.map(function (row) {
      var cols = '';
      for (var c = 1; c <= db.layout.cols; c++) {
        var spines = '', filled = 0;
        for (var k = 1; k <= db.layout.places; k++) {
          var s = C.slots[S.slotCode(row, c, k)];
          var hit = matches(s, q);
          if (s.book) filled++;
          if (q && hit && s.book) hits++;
          var cls = 'spine', text, h = 88, style = '';
          var many = s.stock > 1;
          if (s.status === 'available') { text = s.book.title + (many ? ' · ' + s.inShelf + '/' + s.stock : ''); h = 78 + ((k * 13 + c * 7) % 19); style = 'background:' + s.book.cover + ';'; if (s.late) cls += ' spine--hasLate'; }
          else if (s.status === 'pending') { cls += ' spine--pending'; text = many ? 'All ' + s.stock + ' out' : 'Out · ' + s.loan.student; }
          else if (s.status === 'overdue') { cls += ' spine--overdue'; text = many ? 'All ' + s.stock + ' out · late' : 'Late · ' + s.loan.student; }
          else { cls += ' spine--empty'; text = String(k); }
          if (!hit) cls += ' is-dim';
          if (ui.sel === s.code && (ui.popup || ui.reveal)) cls += ' is-sel';
          var label = s.code + ': ' + (!s.book ? 'empty slot' : s.book.title + (many
            ? ', ' + s.inShelf + ' of ' + s.stock + ' copies on the shelf' + (s.late ? ', one overdue' : '')
            : (s.status === 'available' ? ', on the shelf' : ', with ' + s.loan.student + (s.status === 'overdue' ? ', overdue' : ''))));
          spines += '<button type="button" class="' + cls + '" style="' + style + 'height:' + h + '%" aria-label="' + esc(label) + '" title="' + esc(label) + '" aria-haspopup="dialog" data-act="pick" data-arg="' + s.code + '">' +
            '<span class="spine__band spine__band--t" aria-hidden="true"></span><span class="spine__text" aria-hidden="true">' + esc(text) + '</span><span class="spine__band spine__band--b" aria-hidden="true"></span></button>';
        }
        cols += '<div class="case__col' + (c === ui.col ? ' is-on' : '') + '"><div class="case__label"><span>' + row + c + '</span><span class="num">' + filled + '/' + db.layout.places + '</span></div>' +
          '<div class="case__shelf">' + spines + '</div><div class="case__plank"></div></div>';
      }
      return '<section class="case__row" aria-label="Row ' + row + '">' +
        '<div class="case__rowhead"><span>Row ' + row + '</span><span class="num">' + C.rowCount[row] + '/' + (db.layout.cols * db.layout.places) + '</span></div>' +
        '<div class="case__grid" style="grid-template-columns:repeat(' + db.layout.cols + ',minmax(0,1fr))">' + cols + '</div></section>';
    }).join('');
    var legend = q
      ? '<span class="case-note">' + plural(hits, 'book') + ' match “' + esc(ui.q.trim()) + '”</span>'
      : '<div class="legend" aria-hidden="true">' +
          '<span><i style="background:#284B7A"></i>On the shelf</span>' +
          '<span><i style="background:#3B2717;border:1.5px dashed #E9C46A"></i>Out · pending</span>' +
          '<span><i style="background:#5A2219;border:1.5px dashed #FF9B8F"></i>Out · overdue</span>' +
          '<span><i style="background:#3B2717;opacity:.55"></i>Empty slot</span>' +
        '</div>';
    return '<div class="casewrap">' +
      '<div class="case-top"><div class="rowtabs coltabs" role="group" aria-label="Shelf column">' + colTabs + '</div>' + legend + '</div>' +
      '<div class="case" id="case-scroll">' + shelves + '</div>' +
    '</div>';
  }

  function viewOut(C, q) {
    var list = C.out.filter(function (s) { return matches(s, q); });
    var cards = list.map(function (s) {
      var pct = loanPct(s.loan, C.today);
      return '<article class="card">' +
        '<div class="card__who"><span class="avatar" aria-hidden="true" style="background:' + s.book.cover + '">' + esc(initials(s.loan.student)) + '</span>' +
          '<div class="who"><b>' + esc(s.loan.student) + '</b><span class="muted">Class ' + esc(s.loan.cls) + '</span></div>' +
          '<span class="slot num">' + s.code + '</span></div>' +
        '<div class="card__book"><span class="serif">' + esc(s.book.title) + '</span><span class="muted">' + esc(s.book.author) + '</span></div>' +
        '<div class="card__due">' +
          '<div class="bar"><div style="width:' + pct + '%;background:' + (s.d < 0 ? '#C2412F' : '#D9A23A') + '"></div></div>' +
          '<div class="duerow num"><span class="muted">Due ' + short(s.loan.due) + '</span><span style="font-weight:700;color:' + (s.d < 0 ? 'var(--danger)' : 'var(--warn-text)') + '">' + dueNote(s.d) + '</span></div>' +
        '</div>' +
        '<button type="button" class="btn btn--outline" data-act="return" data-arg="' + s.loan.id + '" aria-label="Mark returned to ' + s.code + '"><span class="lg-only">Mark returned to ' + s.code + '</span><span class="sm-only">Returned</span></button>' +
      '</article>';
    }).join('');
    var nOver = C.out.filter(function (s) { return s.d < 0; }).length;
    return '<div class="listwrap">' +
      '<div class="listhead"><span class="muted num">' + plural(C.out.length, 'book') + ' out · ' + nOver + ' overdue<span class="lg-only"> · most urgent first</span>' + (q ? ' · ' + list.length + ' match' : '') + '</span></div>' +
      (list.length ? '<div class="cards" id="fit-out">' + cards + '</div>' : '<p class="muted" style="margin:0">' + (q ? 'No books out match your search.' : 'No books are out right now.') + '</p>') +
    '</div>';
  }

  var EVENT_LOOK = {
    lent: { verb: 'Lent', prep: 'from', glyph: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17L17 7M9 7h8v8"/></svg>', bg: '#FBEAC4', fg: '#6E4A00' },
    returned: { verb: 'Returned', prep: 'to', glyph: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 7L7 17M15 17H7V9"/></svg>', bg: '#E2EDE6', fg: '#1E4634' },
    added: { verb: 'Added', prep: 'to', glyph: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>', bg: '#E4E9F3', fg: '#1E3A6E' },
    edited: { verb: 'Edited', prep: 'at', glyph: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>', bg: '#ECE8DF', fg: '#3E4A5C' },
    moved: { verb: 'Moved', prep: 'to', glyph: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h14l-3-3M20 16H6l3 3"/></svg>', bg: '#E4E9F3', fg: '#1E3A6E' },
    removed: { verb: 'Removed', prep: 'from', glyph: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>', bg: '#F8DCD7', fg: '#8C2318' }
  };
  function sortedEvents(q) {
    return S.db.events.slice().sort(function (a, b) { return a.at < b.at ? 1 : (a.at > b.at ? -1 : 0); }).filter(function (e) {
      return !q || (e.slot + ' ' + e.title + ' ' + e.student + ' ' + e.cls + ' ' + e.by).toLowerCase().indexOf(q) >= 0;
    });
  }
  function whenText(at, today) {
    var d = at.slice(0, 10), t = at.slice(11, 16);
    return (d === today ? 'Today' : short(d) + (d.slice(0, 4) !== today.slice(0, 4) ? ' ' + d.slice(0, 4) : '')) + ', ' + t;
  }
  function viewHistory(C, q) {
    var all = sortedEvents(q);
    if (!all.length) return '<p class="muted" style="margin:0">' + (q ? 'Nothing in the history matches your search.' : 'Nothing has happened yet. Lending and returns will show here.') + '</p>';
    var rows = all.map(function (e) {
      var L = EVENT_LOOK[e.type] || EVENT_LOOK.edited;
      var who = e.student ? esc(e.student) + ' · ' + esc(e.cls) + ' · by ' + esc(e.by) : 'by ' + esc(e.by);
      var where = e.type === 'moved' && e.from ? 'from <span class="num" style="font-weight:600">' + esc(e.from) + '</span> to' : L.prep;
      return '<div class="ev"><div class="ev__rail"><i></i><span class="ev__dot" aria-hidden="true" style="background:' + L.bg + ';color:' + L.fg + '">' + L.glyph + '</span><i></i></div>' +
        '<div class="ev__body"><div class="ev__main">' +
          '<span class="ev__what"><strong>' + L.verb + '</strong> <span class="serif">' + esc(e.title) + '</span> <span class="muted">' + where + '</span> <span class="num" style="font-weight:600">' + esc(e.slot) + '</span></span>' +
          '<span class="muted ev__who">' + who + '<span class="sm-only"> · ' + whenText(e.at, C.today) + '</span></span></div>' +
        '<span class="muted num ev__when">' + whenText(e.at, C.today) + '</span></div></div>';
    }).join('');
    return '<div class="listwrap">' +
      '<div class="listhead"><span class="muted num">' + plural(all.length, 'entry').replace('entrys', 'entries') + (q ? ' match' : '<span class="lg-only">, newest first</span>') + '</span></div>' +
      '<div class="timeline" id="fit-history">' + rows + '</div>' +
    '</div>';
  }

  /* Returns the two halves of the slot popup: the book on the left, what you can do on the right. */
  function viewPanel(C, user) {
    var s = C.slots[ui.sel];
    var isAdmin = user.role === 'Admin';
    var L = '', R = '';
    if (s.book) {
      L += '<div class="cover" style="background:' + s.book.cover + '"><span class="slot num">' + s.code + '</span>' +
        '<div class="cover__t"><span class="serif">' + esc(s.book.title) + '</span><span>' + esc(s.book.author) + '</span></div></div>';
    } else {
      L += '<div class="empty-slot"><span class="serif num">' + s.code + '</span><span>This slot is empty</span></div>';
    }
    var pillText = { available: s.stock > 1 ? s.inShelf + ' of ' + s.stock + ' on the shelf' : 'On the shelf', pending: s.stock > 1 ? 'All out' : 'Pending', overdue: s.stock > 1 ? 'All out · late' : 'Overdue', empty: 'Empty' }[s.status];
    L += '<div class="panel__pos"><span>Row ' + s.row + ' · Column ' + s.col + ' · Place ' + s.place + '</span><span class="pill pill--' + s.status + '">' + pillText + '</span></div>';
    if (s.book) {
      L += '<dl class="facts"><div><dt>Rate</dt><dd class="num">' + inr(s.book.rate) + '</dd></div><div><dt>Purchased</dt><dd class="num">' + fmt(s.book.bought) + '</dd></div>' +
        '<div><dt>Publisher</dt><dd>' + (s.book.publisher ? esc(s.book.publisher) : '<span class="muted">—</span>') + '</dd></div>' +
        '<div><dt>Stock</dt><dd class="num">' + plural(s.stock, 'copy', 'copies') + (s.loans.length ? ' · ' + s.inShelf + ' in' : '') + '</dd></div></dl>';
    }
    if (s.loans && s.loans.length) {
      // One card per copy that is out, each with its own return button.
      if (s.stock > 1) R += '<h3 class="loans__h">' + (s.loans.length === 1 ? '1 copy is out' : s.loans.length + ' copies are out') + '</h3>';
      R += '<div class="loans' + (s.loans.length > 1 ? ' loans--many' : '') + '">' + s.loans.map(function (l) {
        var dl = days(C.today, l.due), st = dl < 0 ? 'overdue' : 'pending', pct = loanPct(l, C.today);
        return '<div class="loan loan--' + st + '">' +
          '<div style="display:flex;align-items:center;gap:10px"><span class="avatar" aria-hidden="true">' + esc(initials(l.student)) + '</span>' +
            '<div style="display:flex;flex-direction:column;flex:1;min-width:0"><span style="font-weight:700">' + esc(l.student) + '</span><span style="font-size:14px">Class ' + esc(l.cls) + '</span></div>' +
            '<span style="font-weight:700;font-size:14px">' + dueNote(dl) + '</span></div>' +
          '<div class="bar"><div style="width:' + pct + '%;background:' + (dl < 0 ? '#C2412F' : '#D9A23A') + '"></div></div>' +
          '<div class="loan__dates num"><span>Issued ' + short(l.issued) + '</span><span style="font-weight:700">Due ' + short(l.due) + '</span></div>' +
          '<button type="button" class="btn ' + (s.loans.length > 1 ? 'btn--outline' : 'btn--primary btn--lg') + '" data-act="return" data-arg="' + l.id + '">Mark returned' + (s.loans.length > 1 ? '' : ' to ' + s.code) + '</button></div>';
      }).join('') + '</div>';
    }
    if (s.status === 'available') {
      if (!ui.lend.due) ui.lend.due = S.addDays(C.today, S.db.settings.loanDays);
      R += lendFields('panel', s.book.id);
    }
    if (s.status === 'empty' && !isAdmin) R += '<p class="muted" style="margin:0">Nothing is kept here yet.</p>';
    if (isAdmin) {
      R += '<div class="panel__admin">' + (s.book
        ? '<button type="button" class="btn" data-act="edit-book" data-arg="' + s.book.id + '">Edit details</button>' +
          '<button type="button" class="btn" data-act="move-book" data-arg="' + s.book.id + '">Move slot</button>' +
          (s.loans.length ? '' : '<button type="button" class="btn btn--danger" data-act="remove-book" data-arg="' + s.book.id + '">Remove</button>')
        : '<button type="button" class="btn btn--primary" data-act="add-book" data-arg="' + s.code + '">' + ICON.plus + 'Add a book here</button>') + '</div>';
    } else {
      R += '<p class="panel__note">Signed in as Librarian: you can lend and take back books. Book details and shelves are changed by the Admin.</p>';
    }
    return { left: L, right: R };
  }

  function classOptions(selected) {
    return CLASSES.map(function (c) { return '<option value="' + c + '"' + (c === selected ? ' selected' : '') + '>' + c + '</option>'; }).join('');
  }
  function bookCopies(bookId) { var b = S.bookById(bookId); return b ? Math.max(1, b.stock || 1) : 1; }
  function lendFields(where, bookId) {
    var err = where === 'panel' ? ui.lendErr : '';
    return '<form data-form="lend" data-book="' + bookId + '" novalidate>' +
      '<h2 class="serif">' + (bookCopies(bookId) > 1 ? 'Lend a copy' : 'Lend this book') + '</h2>' +
      '<label class="field">Student name<input id="lend-student" name="student" type="text" data-bind="student" value="' + esc(ui.lend.student) + '" placeholder="e.g. K. Arun" autocomplete="off"' + (err ? ' aria-invalid="true" aria-describedby="lend-err"' : '') + '></label>' +
      (err ? '<p class="err" id="lend-err" role="alert">' + esc(err) + '</p>' : '') +
      '<div class="grid2">' +
        '<label class="field">Class<select id="lend-cls" name="cls" data-bind="cls">' + classOptions(ui.lend.cls) + '</select></label>' +
        '<label class="field">Due date<input id="lend-due" name="due" type="date" data-bind="due" min="' + S.todayISO() + '" value="' + esc(ui.lend.due) + '"></label>' +
      '</div>' +
      '<button type="submit" class="btn btn--primary btn--lg">Lend book</button>' +
    '</form>';
  }

  /* ---------- Settings (one section at a time) ---------- */
  function viewSettings(user) {
    var db = S.db, isAdmin = user.role === 'Admin';
    var list = isAdmin ? [['school', 'School'], ['lending', 'Lending'], ['shelves', 'Shelves'], ['users', 'Users'], ['password', 'Your password'], ['data', 'Data']] : [['password', 'Your password']];
    if (!list.some(function (x) { return x[0] === ui.stab; })) ui.stab = list[0][0];
    var title = list.filter(function (x) { return x[0] === ui.stab; })[0][1];
    var html = '';
    var opt = function (from, to, sel, fmtFn) { var o = ''; for (var i = from; i <= to; i++) o += '<option value="' + i + '"' + (i === sel ? ' selected' : '') + '>' + (fmtFn ? fmtFn(i) : i) + '</option>'; return o; };

    if (ui.stab === 'school') {
      html = '<form data-form="school" novalidate>' +
          '<div class="grid2 grid2--stack"><label class="field">Name in Tamil<input name="nameTa" lang="ta" value="' + esc(db.school.nameTa) + '"></label>' +
          '<label class="field">Name in English<input name="nameEn" value="' + esc(db.school.nameEn) + '" required></label></div>' +
          '<label class="field">Small heading<input name="subtitle" value="' + esc(db.school.subtitle) + '"><span class="hint">Shown next to the date, for example “School Library”.</span></label>' +
          '<div class="row-actions"><button type="submit" class="btn btn--primary">Save school details</button></div>' +
        '</form>' +
        '<div class="photo-row">' +
          '<div class="photo-prev" ' + (db.school.photo ? 'style="background-image:url(\'' + db.school.photo + '\');border:0" role="img" aria-label="Current school photo"' : '') + '>' + (db.school.photo ? '' : '<span>No photo</span>') + '</div>' +
          '<div class="photo-row__txt"><strong>School photo</strong><span class="hint">Shown on the sign-in screen and in the header.</span>' +
            '<div class="row-actions"><label class="btn">' + (db.school.photo ? 'Change photo' : 'Upload photo') + '<input type="file" accept="image/*" data-file="photo" class="sr-only"></label>' +
            (db.school.photo ? '<button type="button" class="btn btn--danger" data-act="photo-remove">Remove</button>' : '') + '</div></div>' +
        '</div>';
    } else if (ui.stab === 'lending') {
      html = '<form data-form="lending" novalidate>' +
          '<label class="field" style="max-width:320px">Days a book can be kept<input name="loanDays" type="number" min="1" max="90" value="' + db.settings.loanDays + '"><span class="hint">Sets the due date offered when lending. You can still change it for each loan.</span></label>' +
          '<div class="row-actions"><button type="submit" class="btn btn--primary">Save</button></div>' +
        '</form>';
    } else if (ui.stab === 'shelves') {
      html = '<p>The bookcase has ' + db.layout.rows + ' rows (' + S.rows().join(', ') + '), each with ' + db.layout.cols + ' columns of ' + db.layout.places + ' places: ' + (db.layout.rows * db.layout.cols * db.layout.places) + ' slots. A slot code like <strong class="num">B3-07</strong> means Row B, Column 3, Place 7.</p>' +
        '<form data-form="layout" novalidate><div class="grid3">' +
          '<label class="field">Rows<select name="rows">' + opt(1, 26, db.layout.rows, function (i) { return i + ' (A–' + String.fromCharCode(64 + i) + ')'; }) + '</select></label>' +
          '<label class="field">Columns<select name="cols">' + opt(1, 20, db.layout.cols) + '</select></label>' +
          '<label class="field">Places<select name="places">' + opt(1, 30, db.layout.places) + '</select></label>' +
        '</div><span class="hint">You can only make the bookcase smaller if the slots you remove are empty.</span>' +
        '<div class="row-actions"><button type="submit" class="btn btn--primary">Save shelves</button></div></form>';
    } else if (ui.stab === 'users') {
      var userRows = db.users.map(function (u) {
        var mine = u.id === user.id;
        return '<tr><td><strong>' + esc(u.username) + '</strong>' + (mine ? ' <span class="muted">(you)</span>' : '') + '<br><span class="muted">' + esc(u.name) + '</span></td>' +
          '<td><label class="sr-only" for="role-' + u.id + '">Role for ' + esc(u.username) + '</label><select id="role-' + u.id + '" class="mini-select" data-change="role" data-arg="' + u.id + '">' +
            ['Admin', 'Librarian'].map(function (r) { return '<option' + (u.role === r ? ' selected' : '') + '>' + r + '</option>'; }).join('') + '</select></td>' +
          '<td class="hide-sm">' + (u.mustChange ? '<span class="pill pill--pending">Starting password</span>' : '<span class="pill pill--available">Set</span>') + '</td>' +
          '<td><div class="row-actions">' + (mine ? '' : '<button type="button" class="btn" data-act="reset-pw" data-arg="' + u.id + '">Reset password</button><button type="button" class="btn btn--danger" data-act="remove-user" data-arg="' + u.id + '">Remove</button>') + '</div></td></tr>';
      }).join('');
      html = '<div class="box__head"><p>Admins change books, shelves and settings. Librarians lend and take back books.</p>' +
          '<button type="button" class="btn btn--primary" data-act="add-user">' + ICON.plus + 'Add user</button></div>' +
        '<div class="table-wrap"><table><thead><tr><th>User</th><th>Role</th><th class="hide-sm">Password</th><th><span class="sr-only">Actions</span></th></tr></thead><tbody>' + userRows + '</tbody></table></div>';
    } else if (ui.stab === 'password') {
      html = '<form data-form="password" novalidate>' +
          '<input type="text" name="username" value="' + esc(user.username) + '" autocomplete="username" hidden>' +
          '<label class="field" style="max-width:420px">Current password<input name="current" type="password" autocomplete="current-password" required></label>' +
          '<div class="grid2 grid2--stack" style="max-width:640px"><label class="field">New password<input name="next" type="password" autocomplete="new-password" required><span class="hint">At least 6 characters.</span></label>' +
          '<label class="field">New password again<input name="again" type="password" autocomplete="new-password" required></label></div>' +
          '<div class="row-actions"><button type="submit" class="btn btn--primary">Change password</button></div>' +
        '</form>';
    } else if (ui.stab === 'data') {
      html = (S.mode === 'cloud'
          ? '<div class="callout callout--info">Books, loans and history are saved <strong>online in Supabase</strong>. Every computer and phone that signs in sees the same library. Download a backup now and then as a spare copy.</div>' +
            (S.hasLocalLibrary() ? '<div class="callout">This browser still has a library saved from before the online version. <button type="button" class="btn" data-act="import-local" style="margin-left:8px">Copy it to the online library</button></div>' : '')
          : '<div class="callout callout--info">Books, loans and history are saved in <strong>this browser on this computer</strong>. Download a backup regularly.</div>') +
        (db.demo ? '<div class="callout">The library is showing sample books. Choose <strong>Start fresh</strong> to clear them before entering your own.</div>' : '') +
        '<div class="row-actions">' +
          '<button type="button" class="btn btn--primary" data-act="backup">' + ICON.download + 'Download backup</button>' +
          '<label class="btn">Restore from backup<input type="file" accept="application/json,.json" data-file="restore" class="sr-only"></label>' +
        '</div>' +
        '<div class="row-actions" style="padding-top:12px;border-top:1px solid var(--line)">' +
          '<button type="button" class="btn btn--danger" data-act="start-fresh">Start fresh</button>' +
          '<button type="button" class="btn" data-act="load-demo">Load sample data</button>' +
        '</div>' +
        '<p class="hint lg-only">Start fresh removes every book, loan and history entry but keeps users, school details and shelves.</p>';
    }

    var nav = list.map(function (x) {
      return '<button type="button" class="toc__btn" aria-pressed="' + (x[0] === ui.stab) + '" data-act="stab" data-arg="' + x[0] + '">' + x[1] + '</button>';
    }).join('');

    return '<div class="app">' + header(user, isAdmin ? 'Admin settings' : 'Your account', true) +
      '<main class="main main--flat wrap"><div class="settings">' +
        '<nav class="toc" aria-label="Settings sections">' + nav + '<a class="toc__btn" href="#/">← Library</a></nav>' +
        (list.length > 1 ? '<label class="toc-sel"><span class="sr-only">Settings section</span><select data-change="stab">' + list.map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === ui.stab ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select></label>' : '') +
        '<section class="box" aria-labelledby="s-h"><h2 class="serif" id="s-h">' + title + '</h2>' + html + '</section>' +
        '<p class="credit-m">PHSS Library · Reading Room<br>Developed by <strong>ACS DEVELOPMENT</strong></p>' +
      '</div></main>' + footer() + '</div>';
  }

  /* ---------- slot popup ---------- */
  var slotDlg = null;
  var CLOSE_ICON = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  function slotDialogHTML(C, user) {
    return '<div class="slotdlg__top"><h2 class="eyebrow muted" id="slot-dlg-title">Slot ' + esc(ui.sel) + '</h2>' +
      '<button type="button" class="iconbtn" data-act="close-slot" aria-label="Close">' + CLOSE_ICON + '</button></div>' +
      (function () { var P = viewPanel(C, user); return '<div class="slotgrid"><div class="slotgrid__l">' + P.left + '</div><div class="slotgrid__r">' + P.right + '</div></div>'; })();
  }
  function closeSlotQuiet() {
    ui.popup = false;
    if (slotDlg) { var d = slotDlg; slotDlg = null; if (d.open) d.close(); d.remove(); }
  }
  function syncSlotDialog(user) {
    var C = user && ui.popup && route() !== '/settings' ? compute() : null;
    if (!C || !C.slots[ui.sel]) { closeSlotQuiet(); return; }
    if (!slotDlg) {
      var d = document.createElement('dialog');
      d.className = 'modal modal--slot';
      d.setAttribute('aria-labelledby', 'slot-dlg-title');
      d.addEventListener('close', function () {
        if (slotDlg !== d) return;
        slotDlg = null; ui.popup = false; d.remove();
        var code = ui.sel;
        render();
        var sp = document.querySelector('.spine[data-arg="' + code + '"]');
        if (sp) sp.focus({ preventScroll: true });
      });
      d.addEventListener('click', function (e) { if (e.target === d) d.close(); });
      document.body.appendChild(d);
      slotDlg = d;
      d.innerHTML = slotDialogHTML(C, user);
      d.showModal();
    } else {
      slotDlg.innerHTML = slotDialogHTML(C, user);
    }
  }

  /* ---------- modal ---------- */
  function modal(html, onSubmit, opts) {
    var dlg = document.createElement('dialog');
    dlg.className = 'modal';
    dlg.setAttribute('aria-labelledby', 'modal-title');
    dlg.innerHTML = '<form method="dialog" novalidate>' + html + '<p class="err" id="modal-err" role="alert" hidden></p>' +
      '<div class="modal__actions"><button type="button" class="btn" data-close>Cancel</button>' +
      '<button type="submit" class="btn ' + ((opts && opts.danger) ? 'btn--danger' : 'btn--primary') + '">' + esc((opts && opts.ok) || 'Save') + '</button></div></form>';
    document.body.appendChild(dlg);
    var form = dlg.querySelector('form');
    var errEl = dlg.querySelector('#modal-err');
    dlg.addEventListener('close', function () { dlg.remove(); });
    dlg.querySelector('[data-close]').addEventListener('click', function () { dlg.close(); });
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var data = Object.fromEntries(new FormData(form).entries());
      Promise.resolve().then(function () { return onSubmit(data, form); }).then(function (res) {
        if (typeof res === 'string') { errEl.textContent = res; errEl.hidden = false; return; }
        dlg.close(); render();
      }).catch(function (e) { errEl.textContent = e.message || String(e); errEl.hidden = false; });
    });
    dlg.showModal();
    var first = form.querySelector('input:not([type=hidden]):not([type=radio]), select');
    if (first) first.focus();
  }
  function confirmBox(title, text, okLabel, fn) {
    modal('<h2 class="serif" id="modal-title">' + esc(title) + '</h2><p style="margin:0">' + text + '</p>', function () { return fn(); }, { ok: okLabel, danger: true });
  }
  function slotOptions(current) {
    var empties = S.emptySlots();
    if (current) empties.unshift(current);
    if (!empties.length) return '';
    return empties.map(function (s) { return '<option value="' + s + '"' + (s === current ? ' selected' : '') + '>' + s + (s === current ? ' (current)' : '') + '</option>'; }).join('');
  }
  function bookForm(book, presetSlot) {
    var cover = book ? book.cover : S.COVERS[S.db.books.length % S.COVERS.length];
    var slotSel = book ? book.slot : (presetSlot || S.emptySlots()[0]);
    var opts = book ? slotOptions(book.slot) : S.emptySlots().map(function (s) { return '<option value="' + s + '"' + (s === slotSel ? ' selected' : '') + '>' + s + '</option>'; }).join('');
    return '<h2 class="serif" id="modal-title">' + (book ? 'Edit book' : 'Add a book') + '</h2>' +
      '<label class="field">Title<input name="title" required value="' + esc(book ? book.title : '') + '"></label>' +
      '<label class="field">Author<input name="author" value="' + esc(book ? book.author : '') + '"></label>' +
      '<div class="grid2"><label class="field">Publisher<input name="publisher" value="' + esc(book ? book.publisher || '' : '') + '" placeholder="e.g. Vanathi Pathippagam"></label>' +
      '<label class="field">Stock (copies)<input name="stock" type="number" min="' + (book ? Math.max(1, S.openLoans(book.id).length) : 1) + '" step="1" inputmode="numeric" value="' + esc(book ? book.stock || 1 : 1) + '" required></label></div>' +
      (book && S.openLoans(book.id).length ? '<p class="hint" style="margin:-4px 0 0">' + plural(S.openLoans(book.id).length, 'copy', 'copies') + ' out with students now, so stock cannot go below that.</p>' : '') +
      '<div class="grid2"><label class="field">Rate (₹)<input name="rate" type="number" min="0" step="1" inputmode="numeric" value="' + esc(book ? book.rate : '') + '"></label>' +
      '<label class="field">Purchased<input name="bought" type="date" value="' + esc(book ? book.bought : S.todayISO()) + '"></label></div>' +
      '<label class="field">Slot<select name="slot">' + opts + '</select></label>' +
      '<fieldset class="swatches"><legend>Spine colour</legend>' + S.COVERS.map(function (c, i) {
        return '<label><input type="radio" name="cover" value="' + c + '"' + (c === cover ? ' checked' : '') + ' aria-label="Colour ' + (i + 1) + '"><span style="background:' + c + '"></span></label>';
      }).join('') + '</fieldset>';
  }
  function cleanBook(d) {
    var title = (d.title || '').trim();
    if (!title) return 'Enter the book title.';
    if (!d.slot) return 'There is no free slot. Add more shelves in Settings first.';
    var stock = parseInt(d.stock, 10);
    if (!(stock >= 1)) return 'Enter how many copies there are (1 or more).';
    if (stock > 999) return 'Enter 999 copies or fewer.';
    return { title: title, author: (d.author || '').trim(), publisher: (d.publisher || '').trim(), stock: stock, rate: d.rate === '' ? 0 : Number(d.rate), bought: d.bought || '', slot: d.slot, cover: d.cover };
  }

  /* ---------- CSV ---------- */
  function csv(rows) {
    return rows.map(function (r) { return r.map(function (v) { v = String(v == null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(','); }).join('\r\n');
  }
  function download(name, text, type) {
    var blob = new Blob([type === 'text/csv' ? '﻿' + text : text], { type: type + ';charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function exportCSV() {
    var C = compute(), today = C.today, rows;
    if (ui.tab === 'out') {
      rows = [['Slot', 'Title', 'Author', 'Student', 'Class', 'Issued', 'Due', 'Status']].concat(C.out.map(function (s) {
        return [s.code, s.book.title, s.book.author, s.loan.student, s.loan.cls, s.loan.issued, s.loan.due, dueNote(s.d)];
      }));
      download('phss-library-out-' + today + '.csv', csv(rows), 'text/csv');
    } else if (ui.tab === 'history') {
      rows = [['Date', 'Time', 'Action', 'Title', 'Slot', 'Student', 'Class', 'By']].concat(sortedEvents('').map(function (e) {
        return [e.at.slice(0, 10), e.at.slice(11, 16), (EVENT_LOOK[e.type] || {}).verb || e.type, e.title, e.slot, e.student, e.cls, e.by];
      }));
      download('phss-library-history-' + today + '.csv', csv(rows), 'text/csv');
    } else {
      rows = [['Slot', 'Title', 'Author', 'Publisher', 'Rate', 'Copies', 'On the shelf', 'Out', 'Purchased', 'Status', 'With students']];
      Object.keys(C.slots).forEach(function (k) {
        var s = C.slots[k];
        if (!s.book) return;
        rows.push([s.code, s.book.title, s.book.author, s.book.publisher || '', s.book.rate, s.stock, s.inShelf, s.loans.length, s.book.bought,
          s.inShelf === s.stock ? 'On the shelf' : s.inShelf > 0 ? 'Some out' : (s.late ? 'All out, overdue' : 'All out'),
          s.loans.map(function (l) { return l.student + ' (' + l.cls + ', due ' + l.due + ')'; }).join('; ')]);
      });
      download('phss-library-books-' + today + '.csv', csv(rows), 'text/csv');
    }
    toast('CSV downloaded');
  }

  /* ---------- photo ---------- */
  function readPhoto(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error('Could not read that file.')); };
      reader.onload = function () {
        var img = new Image();
        img.onerror = function () { reject(new Error('That file is not a picture this browser can open.')); };
        img.onload = function () {
          var max = 1600, w = img.naturalWidth, h = img.naturalHeight, k = Math.min(1, max / Math.max(w, h));
          var c = document.createElement('canvas');
          c.width = Math.round(w * k); c.height = Math.round(h * k);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          resolve(c.toDataURL('image/jpeg', 0.8));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  /* ---------- actions ---------- */
  function me() { return S.currentUser(); }
  function byName() { var u = me(); return u ? u.name : 'Unknown'; }

  function openLendDialog() {
    var C = compute();
    var avail = Object.keys(C.slots).map(function (k) { return C.slots[k]; }).filter(function (s) { return s.status === 'available'; })
      .sort(function (a, b) { return a.book.title.localeCompare(b.book.title); });
    if (!avail.length) { toast('Every copy of every book is out right now.', true); return; }
    var preSel = C.slots[ui.sel] && C.slots[ui.sel].status === 'available' ? C.slots[ui.sel].book.id : avail[0].book.id;
    modal('<h2 class="serif" id="modal-title">Lend a book</h2>' +
      '<label class="field">Book<select name="book">' + avail.map(function (s) { return '<option value="' + s.book.id + '"' + (s.book.id === preSel ? ' selected' : '') + '>' + esc(s.book.title) + ' — ' + s.code + (s.stock > 1 ? ' (' + s.inShelf + ' of ' + s.stock + ' left)' : '') + '</option>'; }).join('') + '</select></label>' +
      '<label class="field">Student name<input name="student" placeholder="e.g. K. Arun" autocomplete="off"></label>' +
      '<div class="grid2"><label class="field">Class<select name="cls">' + classOptions(ui.lend.cls) + '</select></label>' +
      '<label class="field">Due date<input name="due" type="date" min="' + C.today + '" value="' + S.addDays(C.today, S.db.settings.loanDays) + '"></label></div>',
      function (d) {
        var student = (d.student || '').trim();
        if (!student) return 'Enter the student’s name to lend this book.';
        if (!d.due || d.due < C.today) return 'Pick a due date from today onwards.';
        S.lend(d.book, student, d.cls, d.due, byName());
        var b = S.bookById(d.book); ui.sel = b.slot; ui.lend.cls = d.cls;
        toast('Lent ' + b.title + ' to ' + student);
      }, { ok: 'Lend book' });
  }

  var actions = {
    theme: function (id) { S.setTheme(id); render(); },
    signout: function () { closeSlotQuiet(); S.signOut(); ui.sel = null; ui.q = ''; ui.tab = 'case'; location.hash = '#/'; render(); },
    tab: function (id) { ui.tab = id; render(); },
    col: function (c) { ui.col = parseInt(c, 10) || 1; render(); },
    stab: function (id) { ui.stab = id; render(); var h = document.getElementById('s-h'); if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); } },
    'hide-notice': function () { ui.hideNotice = true; render(); },
    'add-user': function () {
      modal('<h2 class="serif" id="modal-title">Add a user</h2>' +
        '<div class="grid2"><label class="field">Username<input name="username" autocapitalize="none" spellcheck="false" placeholder="e.g. priya" required></label>' +
        '<label class="field">Full name<input name="name" placeholder="e.g. R. Priya"></label></div>' +
        '<div class="grid2"><label class="field">Role<select name="role"><option>Librarian</option><option>Admin</option></select></label>' +
        '<label class="field">Starting password<input name="password" type="text" autocomplete="off" placeholder="At least 6 characters" required></label></div>' +
        '<p class="hint" style="margin:0">Give them this password. They will be asked to change it after signing in.</p>',
        function (d) {
          if (!d.password || d.password.length < 6) return 'Use a starting password of at least 6 characters.';
          return S.addUser(d.username, (d.name || '').trim(), d.role, d.password).then(function (u) { toast('Added ' + u.username + '. Give them their starting password.'); });
        }, { ok: 'Add user' });
    },
    pick: function (code) {
      if (ui.sel !== code) { ui.lend.student = ''; }
      ui.sel = code; ui.lendErr = ''; ui.popup = true; render();
    },
    'return': function (loanId) {
      var l = S.loanById(loanId), b = l && S.bookById(l.bookId);
      if (!b) return;
      if (attempt(function () { S.returnLoan(loanId, byName()); })) { ui.sel = b.slot; closeSlotQuiet(); render(); toast(b.title + ' is back in ' + b.slot + ' from ' + l.student); }
    },
    'close-slot': function () { if (slotDlg) slotDlg.close(); },
    export: exportCSV,
    'open-lend': function () { closeSlotQuiet(); render(); openLendDialog(); },
    'take-return': function () {
      ui.tab = 'out'; render();
      var t = document.querySelector('.tools'); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
    'add-book': function (slot) {
      closeSlotQuiet(); render();
      if (!S.emptySlots().length) { toast('Every slot is full. Add more shelves in Settings first.', true); return; }
      modal(bookForm(null, slot || null), function (d) {
        var v = cleanBook(d); if (typeof v === 'string') return v;
        var b = S.addBook(v, byName());
        var p = S.parseSlot(b.slot); ui.row = p.row; ui.col = p.col; ui.sel = b.slot; ui.reveal = true; ui.tab = 'case';
        toast('Added ' + b.title + ' to ' + b.slot);
      }, { ok: 'Add book' });
    },
    'edit-book': function (id) {
      closeSlotQuiet(); render();
      var book = S.bookById(id);
      modal(bookForm(book), function (d) {
        var v = cleanBook(d); if (typeof v === 'string') return v;
        var b = S.updateBook(id, v, byName());
        var p = S.parseSlot(b.slot); ui.row = p.row; ui.col = p.col; ui.sel = b.slot; ui.reveal = true;
        toast('Saved ' + b.title);
      });
    },
    'move-book': function (id) {
      closeSlotQuiet(); render();
      var book = S.bookById(id);
      var opts = S.emptySlots().map(function (s) { return '<option value="' + s + '">' + s + '</option>'; }).join('');
      if (!opts) { toast('There is no empty slot to move it to.', true); return; }
      modal('<h2 class="serif" id="modal-title">Move ' + esc(book.title) + '</h2><p style="margin:0" class="muted">Now in <strong class="num">' + book.slot + '</strong>. Pick an empty slot.</p>' +
        '<label class="field">New slot<select name="slot">' + opts + '</select></label>', function (d) {
        var from = book.slot;
        S.updateBook(id, { slot: d.slot }, byName());
        var p = S.parseSlot(d.slot); ui.row = p.row; ui.col = p.col; ui.sel = d.slot; ui.reveal = true;
        toast('Moved from ' + from + ' to ' + d.slot);
      }, { ok: 'Move book' });
    },
    'remove-book': function (id) {
      closeSlotQuiet(); render();
      var book = S.bookById(id);
      confirmBox('Remove this book?', '<strong>' + esc(book.title) + '</strong> will be taken off the bookcase and slot <strong class="num">' + book.slot + '</strong> becomes empty. Its past loans stay in the history.', 'Remove book', function () {
        S.removeBook(id, byName()); toast('Removed ' + book.title);
      });
    },
    'photo-remove': function () { attempt(function () { S.updateSchool({ photo: null }); }); render(); toast('Photo removed'); },
    'reset-pw': function (uid) {
      var u = S.db.users.find(function (x) { return x.id === uid; });
      modal('<h2 class="serif" id="modal-title">Reset password for ' + esc(u.username) + '</h2><p style="margin:0" class="muted">Give them this password. They will be asked to change it after signing in.</p>' +
        '<label class="field">New starting password<input name="pw" type="text" autocomplete="off" required></label>', function (d) {
        if (!d.pw || d.pw.length < 6) return 'Use at least 6 characters.';
        return S.setPassword(uid, d.pw, true).then(function () { toast('Password reset for ' + u.username); });
      }, { ok: 'Reset password' });
    },
    'remove-user': function (uid) {
      var u = S.db.users.find(function (x) { return x.id === uid; });
      confirmBox('Remove ' + u.username + '?', 'They will no longer be able to sign in. Their past lending stays in the history.', 'Remove user', function () {
        return Promise.resolve(S.removeUser(uid)).then(function () { toast('Removed ' + u.username); });
      });
    },
    backup: function () { download('phss-library-backup-' + S.todayISO() + '.json', S.exportJSON(), 'application/json'); toast('Backup downloaded'); },
    'start-fresh': function () {
      confirmBox('Start fresh?', 'This removes <strong>every book, loan and history entry</strong> from this browser. Users, school details and shelves are kept. Download a backup first if you might need them.', 'Remove everything', function () {
        return Promise.resolve(S.startFresh()).then(function () { ui.sel = null; toast('The library is empty and ready for your books'); });
      });
    },
    'import-local': function () {
      confirmBox('Copy this browser’s library online?', 'The books, loans, history, school details and shelves saved in this browser will <strong>replace</strong> what is in the online library now. Users stay as they are.', 'Copy to online library', function () {
        return S.importLocal().then(function () { ui.sel = null; toast('Library copied to Supabase'); });
      });
    },
    'load-demo': function () {
      confirmBox('Load sample data?', 'This replaces the books, loans and history in this browser with sample ones, and sets the shelves to 3 × 5 × 10.', 'Load sample data', function () {
        return Promise.resolve(S.reloadDemo()).then(function () { ui.sel = null; toast('Sample data loaded'); });
      });
    }
  };

  /* ---------- forms ---------- */
  var forms = {
    login: function (form) {
      var d = Object.fromEntries(new FormData(form).entries());
      var err = form.querySelector('#login-err');
      if (!d.username || !d.password) { err.textContent = 'Enter your username and password.'; err.hidden = false; return; }
      var btn = form.querySelector('button[type=submit]'); btn.disabled = true;
      function fail(msg) {
        ui.loginErr = msg; ui.loginUser = d.username; render();
        var pass = document.getElementById('login-pass'); if (pass) pass.focus();
      }
      S.signIn(d.username, d.password).then(function (u) {
        if (!u) return fail('That username and password do not match. Try again, or ask the Admin.');
        ui.loginErr = ''; ui.loginUser = '';
        ui.tab = 'case'; ui.sel = null;
        location.hash = '#/'; render();
      }).catch(function (e) { fail(e.message || String(e)); });
    },
    setup: function (form) {
      var d = Object.fromEntries(new FormData(form).entries());
      var err = form.querySelector('#login-err');
      function fail(m) { err.textContent = m; err.hidden = false; }
      if (!d.username || d.username.trim().length < 3) return fail('Choose a username of at least 3 characters.');
      if (!d.password || d.password.length < 6) return fail('Use a password of at least 6 characters.');
      if (d.password !== d.again) return fail('The two passwords do not match.');
      var btn = form.querySelector('button[type=submit]'); btn.disabled = true; btn.textContent = 'Setting up…';
      S.setupFirstAdmin(d.username, (d.name || '').trim(), d.password).then(function () {
        ui.tab = 'case'; ui.sel = null; location.hash = '#/'; render();
        toast('Welcome! You are the Admin. Add books, or bring in an existing library from Settings › Data.');
      }).catch(function (e) { btn.disabled = false; btn.textContent = 'Create Admin and open the library'; fail(e.message || String(e)); });
    },
    lend: function (form) {
      var bookId = form.getAttribute('data-book');
      var student = ui.lend.student.trim();
      if (!student) { ui.lendErr = 'Enter the student’s name to lend this book.'; render(); var f = document.getElementById('lend-student'); if (f) f.focus(); return; }
      if (!ui.lend.due || ui.lend.due < S.todayISO()) { ui.lendErr = 'Pick a due date from today onwards.'; render(); return; }
      var b = S.bookById(bookId);
      if (attempt(function () { S.lend(bookId, student, ui.lend.cls, ui.lend.due, byName()); })) {
        ui.lend.student = ''; ui.lend.due = ''; ui.lendErr = '';
        closeSlotQuiet(); render(); toast('Lent ' + b.title + ' to ' + student);
      }
    },
    school: function (form) {
      var d = Object.fromEntries(new FormData(form).entries());
      if (!d.nameEn.trim()) { toast('Enter the school name in English.', true); return; }
      if (attempt(function () { S.updateSchool({ nameTa: d.nameTa.trim(), nameEn: d.nameEn.trim(), subtitle: d.subtitle.trim() || 'School Library' }); })) { render(); toast('School details saved'); }
    },
    lending: function (form) {
      var n = parseInt(new FormData(form).get('loanDays'), 10);
      if (!(n >= 1 && n <= 90)) { toast('Choose between 1 and 90 days.', true); return; }
      S.updateSettings({ loanDays: n }); ui.lend.due = ''; render(); toast('Books can now be kept for ' + plural(n, 'day'));
    },
    layout: function (form) {
      var d = new FormData(form);
      var lost = S.setLayout(parseInt(d.get('rows'), 10), parseInt(d.get('cols'), 10), parseInt(d.get('places'), 10));
      if (lost.length) {
        toast('Move or remove these books first: ' + lost.slice(0, 4).map(function (b) { return b.slot; }).join(', ') + (lost.length > 4 ? ' and ' + (lost.length - 4) + ' more' : ''), true);
        return;
      }
      ui.sel = null; render(); toast('Shelves saved');
    },
    password: function (form) {
      var d = Object.fromEntries(new FormData(form).entries());
      var u = me();
      if (!d.next || d.next.length < 6) { toast('Use at least 6 characters for the new password.', true); return; }
      if (d.next !== d.again) { toast('The two new passwords do not match.', true); return; }
      S.checkPassword(u.id, d.current).then(function (ok) {
        if (!ok) { toast('Your current password is not right.', true); return; }
        return S.setPassword(u.id, d.next, false).then(function () { form.reset(); render(); toast('Password changed'); });
      });
    }
  };

  /* ---------- events ---------- */
  document.addEventListener('click', function (ev) {
    var el = ev.target.closest('[data-act]');
    if (!el || !root.contains(el) && !el.closest('dialog')) return;
    var fn = actions[el.getAttribute('data-act')];
    if (!fn) return;
    if (el.tagName === 'A') ev.preventDefault();
    fn(el.getAttribute('data-arg'));
  });
  document.addEventListener('submit', function (ev) {
    var form = ev.target.closest('[data-form]');
    if (!form) return;
    ev.preventDefault();
    var fn = forms[form.getAttribute('data-form')];
    if (fn) fn(form);
  });
  var searchTimer;
  document.addEventListener('input', function (ev) {
    var t = ev.target;
    // Wait for a short pause in typing so a big bookcase isn't rebuilt on every key.
    if (t.getAttribute('data-input') === 'q') { ui.q = t.value; listScroll = {}; clearTimeout(searchTimer); searchTimer = setTimeout(render, 150); return; }
    var bind = t.getAttribute('data-bind');
    if (bind) { ui.lend[bind] = t.value; if (bind === 'student' && ui.lendErr && t.value.trim()) { ui.lendErr = ''; } }
  });
  document.addEventListener('change', function (ev) {
    var t = ev.target;
    var bind = t.getAttribute('data-bind');
    if (bind) { ui.lend[bind] = t.value; return; }
    if (t.getAttribute('data-change') === 'stab') { ui.stab = t.value; render(); return; }
    if (t.getAttribute('data-change') === 'role') {
      if (!attempt(function () { S.setRole(t.getAttribute('data-arg'), t.value); })) { render(); return; }
      var u = me();
      render(); toast('Role updated');
      if (u && u.role !== 'Admin') go('/');
      return;
    }
    var file = t.getAttribute('data-file');
    if (file === 'photo' && t.files[0]) {
      readPhoto(t.files[0]).then(function (url) {
        if (attempt(function () { S.updateSchool({ photo: url }); })) { render(); toast('School photo saved'); }
        else S.db.school.photo = null;
      }).catch(function (e) { toast(e.message, true); });
    }
    if (file === 'restore' && t.files[0]) {
      var f = t.files[0];
      f.text().then(function (text) {
        var what = S.mode === 'cloud'
          ? 'Every book, loan and history entry in the online library, plus the school details and shelves, will be replaced by <strong>' + esc(f.name) + '</strong>. Users and passwords stay as they are.'
          : 'Everything in this browser will be replaced by <strong>' + esc(f.name) + '</strong>, including users and passwords.';
        confirmBox('Restore this backup?', what, 'Restore', function () {
          return Promise.resolve(S.importJSON(text)).then(function () {
            if (!S.currentUser()) { S.signOut(); }
            ui.sel = null; toast('Backup restored');
          });
        });
      });
      t.value = '';
    }
  });
  window.addEventListener('hashchange', function () { render(); window.scrollTo(0, 0); });

  // Re-check due dates when the day changes while the page is open.
  var lastDay = null;
  setInterval(function () { var d = S.todayISO(); if (lastDay && d !== lastDay && !document.querySelector('dialog[open]')) render(); lastDay = d; }, 60000);

  S.onError(function (e) { if (e && e.detail && window.console) console.warn('Supabase:', e.detail); toast((e && e.message) || String(e), true); });
  S.onChange(function () {
    // Don't wipe a settings form someone is typing in; it refreshes when they move on.
    var a = document.activeElement;
    if (route() === '/settings' && a && root.contains(a) && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName)) return;
    render();
  });

  S.init().then(function () { lastDay = S.todayISO(); render(); }).catch(function (e) {
    root.innerHTML = '<div class="login"><div class="login__card"><div class="login__body">' +
      '<div class="login__brand"><h1 class="serif">PHSS Library</h1></div>' +
      '<p class="err" role="alert">' + esc((e && e.message) || String(e)) + '</p>' +
      (e && e.detail ? '<p class="muted" style="margin:0;font-size:13px;color:#5A6070">Details from Supabase: ' + esc(e.detail) + '</p>' : '') +
      '<button type="button" class="btn btn--primary btn--block" onclick="location.reload()">Try again</button>' +
    '</div></div></div>';
  });
})();
