/* PHSS Staff Records — management only.
   Employees, attendance, leave, Notes of Lesson and private remarks, kept encrypted on this computer. */
(function () {
  'use strict';

  var LOCK_MINUTES = 10, BACKUP_DAYS = 7;
  var STATUS = [
    { id: 'P', name: 'Present', cls: 'st-p' },
    { id: 'A', name: 'Absent', cls: 'st-a' },
    { id: 'L', name: 'Late', cls: 'st-l' },
    { id: 'H', name: 'Half day', cls: 'st-h' },
    { id: 'OD', name: 'On duty', cls: 'st-od' }
  ];
  var STATUS_BY = {}; STATUS.forEach(function (s) { STATUS_BY[s.id] = s; });
  var NOL_LOOK = {
    ontime: { name: 'On time', cls: 'b-ok' }, late: { name: 'Late', cls: 'b-warn' },
    pending: { name: 'Pending', cls: 'b-info' }, overdue: { name: 'Overdue', cls: 'b-bad' }
  };
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var DESIGNATIONS = ['Headmaster', 'Assistant Headmaster', 'PG Assistant', 'BT Assistant', 'Secondary Grade Teacher', 'Physical Education Teacher', 'Physical Director', 'Computer Instructor', 'Art Teacher', 'Music Teacher', 'Vocational Instructor', 'Librarian', 'Lab Assistant', 'Junior Assistant', 'Record Clerk', 'Office Assistant', 'Watchman', 'Sweeper'];

  var THEMES = [
    { id: 'navy', name: 'Navy', swatch: '#1E3A6E' }, { id: 'forest', name: 'Forest', swatch: '#25553F' },
    { id: 'maroon', name: 'Maroon', swatch: '#7D2639' }, { id: 'teal', name: 'Teal', swatch: '#16626B' },
    { id: 'night', name: 'Night', swatch: '#0B0D12' }
  ];
  var root = document.getElementById('app');
  var school = { nameTa: 'பள்ளப்பட்டி மேல்நிலைப் பள்ளி', nameEn: 'Pallapatti Higher Secondary School', photo: null };
  var phase = 'boot';      // boot | setup | login | open | problem
  var problem = '';        // why the site cannot open (no internet, Supabase not set up…)
  var db = null;           // the open records; null while locked
  var version = 0;         // version of the records last loaded or saved
  var account = '';        // management username
  var oldLocal = null;     // records left in this browser by the earlier offline version
  var lockNote = '';
  var ui = freshUi();
  function freshUi() {
    var t = todayISO();
    return {
      page: 'dash', q: '',
      emp: { show: 'working' },
      att: { tab: 'day', date: t, month: t.slice(0, 7) },
      leave: { tab: 'records', emp: '', year: null },
      nol: { status: 'all', emp: '', week: mondayOf(t) },
      rem: { emp: '' }
    };
  }

  /* ---------- small helpers ---------- */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function p2(n) { return n < 10 ? '0' + n : '' + n; }
  function iso(d) { return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  function todayISO() { return iso(new Date()); }
  function toDate(s) { var p = String(s).split('-'); return new Date(+p[0], +p[1] - 1, +p[2] || 1, 12); }
  function addDays(s, n) { var d = toDate(s); d.setDate(d.getDate() + n); return iso(d); }
  function dow(s) { return toDate(s).getDay(); }
  function diffDays(a, b) { return Math.round((toDate(b) - toDate(a)) / 864e5); }
  function mondayOf(s) { var w = dow(s); return addDays(s, w === 0 ? -6 : 1 - w); }
  function fmt(s) { if (!s) return ''; var d = toDate(s); return d.getDate() + ' ' + MON[d.getMonth()] + ' ' + d.getFullYear(); }
  function fmtShort(s) { if (!s) return ''; var d = toDate(s); return d.getDate() + ' ' + MON[d.getMonth()]; }
  function monthLabel(ym) { return MONTHS[+ym.slice(5, 7) - 1] + ' ' + ym.slice(0, 4); }
  function daysInMonth(ym) { return new Date(+ym.slice(0, 4), +ym.slice(5, 7), 0).getDate(); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function plural(n, w, many) { return n + ' ' + (n === 1 ? w : (many || w + 's')); }
  function num(n) { return Math.round(n * 10) / 10; }

  function blank() {
    return {
      v: 1,
      school: 'Pallapatti Higher Secondary School',
      settings: {
        leaveTypes: [
          { id: 'CL', name: 'Casual Leave', limit: 12 },
          { id: 'RH', name: 'Restricted Holiday', limit: 3 },
          { id: 'ML', name: 'Medical Leave', limit: 0 },
          { id: 'EL', name: 'Earned Leave', limit: 0 }
        ],
        yearStart: 1, skipSundays: true, nolDueDay: 1
      },
      employees: [], attendance: {}, leaves: [], nol: [], remarks: [],
      meta: { lastBackup: null, created: new Date().toISOString() }
    };
  }
  function S() { return db.settings; }
  function empById(id) { return db.employees.find(function (e) { return e.id === id; }) || null; }
  function empName(id) { var e = empById(id); return e ? e.name : '(removed)'; }
  function working() { return db.employees.filter(function (e) { return !e.left; }).sort(byStaffId); }
  function byStaffId(a, b) { return String(a.staffId).localeCompare(String(b.staffId), undefined, { numeric: true }) || a.name.localeCompare(b.name); }
  function typeById(id) { return S().leaveTypes.find(function (t) { return t.id === id; }) || { id: id, name: id, limit: 0 }; }

  /* ---------- leave rules ---------- */
  function leaveYearOf(s) { var y = +s.slice(0, 4), m = +s.slice(5, 7); return m >= S().yearStart ? y : y - 1; }
  function yearStartISO(y) { return y + '-' + p2(S().yearStart) + '-01'; }
  function yearLabel(y) { return S().yearStart === 1 ? String(y) : y + '–' + String(y + 1).slice(2); }
  function countDays(from, to) {
    if (!from || !to || to < from) return 0;
    var n = 0, d = from, guard = 0;
    while (d <= to && guard++ < 800) { if (!(S().skipSundays && dow(d) === 0)) n++; d = addDays(d, 1); }
    return n;
  }
  function leavesOn(date) { return db.leaves.filter(function (l) { return l.from <= date && date <= l.to; }); }
  function leaveFor(empId, date) { return db.leaves.find(function (l) { return l.emp === empId && l.from <= date && date <= l.to; }) || null; }
  function usedDays(empId, typeId, year, exceptId) {
    return db.leaves.reduce(function (sum, l) {
      return sum + (l.emp === empId && l.type === typeId && l.id !== exceptId && leaveYearOf(l.from) === year ? Number(l.days) || 0 : 0);
    }, 0);
  }
  /* Problems with a leave entry (new or saved): overlaps with another leave, or going past the yearly limit. */
  function leaveProblems(L) {
    var out = [];
    db.leaves.forEach(function (o) {
      if (o.id !== L.id && o.emp === L.emp && !(o.to < L.from || o.from > L.to)) {
        out.push('Overlaps with ' + typeById(o.type).name + ' from ' + fmt(o.from) + ' to ' + fmt(o.to) + '.');
      }
    });
    var t = typeById(L.type);
    if (t.limit > 0) {
      var y = leaveYearOf(L.from), before = usedDays(L.emp, L.type, y, L.id), after = before + (Number(L.days) || 0);
      if (after > t.limit) out.push(t.name + ': this makes ' + num(after) + ' of ' + t.limit + ' days in ' + yearLabel(y) + ' (' + num(after - t.limit) + ' over the limit).');
    }
    return out;
  }
  /* Flags for the list: which saved entries overlap, and which ones pushed the year past the limit. */
  function leaveFlags() {
    var flags = {}, running = {};
    db.leaves.slice().sort(function (a, b) { return a.from < b.from ? -1 : a.from > b.from ? 1 : (a.created || '') < (b.created || '') ? -1 : 1; }).forEach(function (l) {
      var f = flags[l.id] = { overlap: false, over: false };
      db.leaves.forEach(function (o) { if (o.id !== l.id && o.emp === l.emp && !(o.to < l.from || o.from > l.to)) f.overlap = true; });
      var t = typeById(l.type), key = l.emp + '|' + l.type + '|' + leaveYearOf(l.from);
      running[key] = (running[key] || 0) + (Number(l.days) || 0);
      if (t.limit > 0 && running[key] > t.limit) f.over = true;
    });
    return flags;
  }

  /* ---------- Notes of Lesson rules ---------- */
  function nolStatus(n, today) {
    if (n.submitted) return n.submitted <= n.due ? 'ontime' : 'late';
    return (today || todayISO()) > n.due ? 'overdue' : 'pending';
  }
  function nolDue(week) { var d = S().nolDueDay; return addDays(week, d === 0 ? -1 : d - 1); }

  /* ---------- backup reminder ---------- */
  function backupAge() {
    if (!db.meta.lastBackup) return null;
    return diffDays(db.meta.lastBackup.slice(0, 10), todayISO());
  }
  function needsBackup() {
    var a = backupAge();
    var hasData = db.employees.length > 0;
    return hasData && (a === null || a > BACKUP_DAYS);
  }

  /* ---------- saving to Supabase ----------
     Changes are saved a moment after each click. The version number stops two computers overwriting each other. */
  var dirty = false, saving = null, saveTimer = null, retryTimer = null, syncState = 'saved';
  function commit(message) {
    render();
    if (message) toast(message);
    dirty = true; setSync('saving');
    clearTimeout(saveTimer); saveTimer = setTimeout(flush, 600);
  }
  function flush() {
    clearTimeout(saveTimer); clearTimeout(retryTimer);
    if (saving) return saving.then(flush);
    if (!dirty || !db) return Promise.resolve();
    dirty = false; setSync('saving');
    saving = Secure.seal(db).then(function (rec) { return StaffCloud.save(rec, version); }).then(function (v) {
      version = v; saving = null;
      if (dirty) { saveTimer = setTimeout(flush, 300); } else setSync('saved');
    }, function (err) {
      saving = null;
      if (err && err.code === 'conflict') return reloadAfterConflict();
      dirty = true; setSync('offline');
      retryTimer = setTimeout(flush, 10000);
      throw err;
    });
    return saving;
  }
  function setSync(state) {
    syncState = state;
    var el = document.getElementById('sync');
    if (el) { el.className = 'sync sync--' + state; el.innerHTML = syncLabel(); }
  }
  function syncLabel() {
    return syncState === 'saved' ? ICON.cloud + '<span>Saved</span>' : syncState === 'saving' ? ICON.cloud + '<span>Saving…</span>' : ICON.warn + '<span>Not saved · retrying</span>';
  }
  /* Somebody saved from another computer at the same moment: show their version. */
  function reloadAfterConflict() {
    return fetchLatest().then(function () {
      toast('The records were changed on another computer at the same time. Their version is shown now; please make your last change again.', true);
    });
  }
  function fetchLatest() {
    return StaffCloud.load().then(function (row) {
      if (!row) return;
      return Secure.readCurrent(row.vault).then(function (data) {
        db = upgrade(data); version = row.version; dirty = false; setSync('saved'); render();
      }, function () { lock('The password was changed on another computer. Sign in with the new password.'); });
    });
  }
  /* Pick up changes made on another computer while this one sits open. */
  setInterval(function () {
    if (!db || dirty || saving || dlg || document.hidden) return;
    StaffCloud.version().then(function (v) {
      if (db && !dirty && !saving && !dlg && v > version) fetchLatest().then(function () { toast('Updated with changes from another computer.'); });
    }).catch(function () {});
  }, 45000);
  window.addEventListener('beforeunload', function (ev) { if (dirty || saving) { ev.preventDefault(); ev.returnValue = ''; } });

  /* ---------- auto-lock ---------- */
  var lastActive = Date.now();
  ['pointerdown', 'keydown', 'wheel', 'touchstart', 'mousemove'].forEach(function (ev) {
    window.addEventListener(ev, function () { lastActive = Date.now(); }, { passive: true, capture: true });
  });
  setInterval(function () {
    if (db && Date.now() - lastActive > LOCK_MINUTES * 60000) lock('Locked after ' + LOCK_MINUTES + ' minutes without use.');
  }, 10000);
  var locking = false;
  function lock(note) {
    if (locking) return Promise.resolve();
    locking = true; closeModal(); clearTimeout(saveTimer);
    return flush().catch(function () {}).then(function () {
      var lost = dirty;
      return StaffCloud.signOut().then(function () {
        clearTimeout(saveTimer); clearTimeout(retryTimer);
        Secure.forget(); db = null; version = 0; dirty = false; setSync('saved');
        phase = 'login'; lockNote = (note || '') + (lost ? ' Some changes could not be saved because there was no connection.' : '');
        ui = freshUi(); locking = false; render();
      });
    });
  }

  /* ---------- icons ---------- */
  function svg(d, size) { return '<svg width="' + (size || 18) + '" height="' + (size || 18) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; }
  var ICON = {
    dash: svg('<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>'),
    emp: svg('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14c2.2.6 3.5 2.8 3.5 6"/>'),
    att: svg('<rect x="3" y="4.5" width="18" height="16" rx="2"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/><path d="M8.5 15l2.2 2.2 4.8-4.7"/>'),
    leave: svg('<path d="M4 20c4-1 6-5 6-9 3 0 7 2 8 6"/><path d="M10 11C10 6 13 3 20 3c0 7-3 10-8 10"/>'),
    nol: svg('<path d="M5 3h10l4 4v14H5z"/><path d="M15 3v4h4M8.5 12h7M8.5 16h5"/>'),
    rem: svg('<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9.5h8M8 12.5h5"/>'),
    set: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
    lock: svg('<rect x="4.5" y="10.5" width="15" height="10" rx="2"/><path d="M8 10.5V7a4 4 0 0 1 8 0v3.5"/>'),
    cloud: svg('<path d="M7 18h10a4 4 0 0 0 .6-8 6 6 0 0 0-11.5 1.5A3.3 3.3 0 0 0 7 18z"/>', 16),
    seal: svg('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14c2.2.6 3.5 2.8 3.5 6"/>', 28),
    xlsx: svg('<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>', 16),
    plus: svg('<path d="M12 5v14M5 12h14"/>', 16),
    print: svg('<path d="M7 9V3h10v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7z"/>', 16),
    prev: svg('<path d="M15 6l-6 6 6 6"/>', 16),
    next: svg('<path d="M9 6l6 6-6 6"/>', 16),
    edit: svg('<path d="M4 20h4L19 9l-4-4L4 16z"/>', 16),
    del: svg('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>', 16),
    warn: svg('<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18h.01"/>', 16)
  };
  var PAGES = [
    { id: 'dash', name: 'Dashboard', icon: 'dash' },
    { id: 'emp', name: 'Employees', icon: 'emp' },
    { id: 'att', name: 'Attendance', icon: 'att' },
    { id: 'leave', name: 'Leave', icon: 'leave' },
    { id: 'nol', name: 'Notes of Lesson', icon: 'nol' },
    { id: 'rem', name: 'Remarks', icon: 'rem' },
    { id: 'set', name: 'Settings', icon: 'set' }
  ];

  /* ---------- render ---------- */
  var SCROLLERS = '.main > :last-child, .dash .list, .table-wrap';
  function render() {
    var a = document.activeElement, focusId = a && a.id, s0 = null, s1 = null;
    try { if (a && 'selectionStart' in a) { s0 = a.selectionStart; s1 = a.selectionEnd; } } catch (e) {}
    var key = phase === 'open' ? ui.page + ':' + (ui.att.tab) + ':' + (ui.leave.tab) : phase, samePage = root.getAttribute('data-page') === key;
    // Each section scrolls in its own box; keep every box where it was when the page redraws.
    var kept = Array.prototype.map.call(root.querySelectorAll(SCROLLERS), function (el) { return [el.scrollTop, el.scrollLeft]; });

    if (phase === 'open' && db) root.innerHTML = viewShell();
    else root.innerHTML = viewGate();
    root.setAttribute('data-page', key);
    document.title = (phase === 'open' ? PAGES.find(function (p) { return p.id === ui.page; }).name + ' — ' : '') + 'PHSS Staff Records';

    if (samePage) Array.prototype.forEach.call(root.querySelectorAll(SCROLLERS), function (el, i) { if (kept[i]) { el.scrollTop = kept[i][0]; el.scrollLeft = kept[i][1]; } });
    if (focusId) {
      var el = document.getElementById(focusId);
      if (el) { el.focus({ preventScroll: true }); try { if (s0 !== null) el.setSelectionRange(s0, s1); } catch (e) {} }
    } else if (phase !== 'open') {
      var first = document.querySelector('.login input:not([type=hidden])'); if (first) first.focus();
    }
  }

  function setTheme(id) {
    try { localStorage.setItem('phss-theme', id); } catch (e) {}
    document.documentElement.setAttribute('data-theme', id);
  }
  function getTheme() { try { return localStorage.getItem('phss-theme') || 'navy'; } catch (e) { return 'navy'; } }

  /* Sign-in, first set-up, and "cannot open" screens, in the library's login style. */
  function viewGate() {
    var body;
    if (phase === 'boot') body = '<p class="login__lead" role="status">Connecting…</p>';
    else if (phase === 'problem') body = '<div class="login__problem">' + problem + '</div><button type="button" class="btn btn--primary btn--block" data-act="reload">Try again</button>';
    else if (phase === 'setup') {
      body = '<p class="login__first">Welcome! Create the <strong>management login</strong>. Everyone in management will use it.</p>' +
        '<form data-form="setup" novalidate>' +
          '<label class="field">Username<input id="gate-user" name="user" type="text" autocomplete="username" autocapitalize="none" spellcheck="false" value="management" required></label>' +
          '<label class="field">Password<input name="pass" type="password" autocomplete="new-password" required></label>' +
          '<label class="field">Password again<input name="again" type="password" autocomplete="new-password" required></label>' +
          '<p class="hint">At least 8 characters. <strong>Write it down somewhere safe.</strong> The records are locked with it, so if it is forgotten they cannot be opened by anyone.</p>' +
          '<p class="err" role="alert" hidden></p>' +
          '<button type="submit" class="btn btn--primary btn--block">Create and open</button>' +
        '</form>';
    } else {
      var saved = ''; try { saved = localStorage.getItem('phss-mgmt-user') || ''; } catch (e) {}
      body = (lockNote ? '<p class="login__first">' + esc(lockNote) + '</p>' : '') +
        '<form data-form="login" novalidate>' +
          '<label class="field">Username<input id="gate-user" name="user" type="text" autocomplete="username" autocapitalize="none" spellcheck="false" value="' + esc(saved || 'management') + '" required></label>' +
          '<label class="field">Password<input id="gate-pass" name="pass" type="password" autocomplete="current-password" required></label>' +
          '<p class="err" role="alert" hidden></p>' +
          '<button type="submit" class="btn btn--primary btn--block">Open staff records</button>' +
          '<p class="login__help"><button type="button" class="linkbtn" data-act="forgot">Forgot the password?</button></p>' +
        '</form>';
    }
    var shelf = ['#7A2E2E', '#2F5D50', '#284B7A', '#8A5A12', '#5B3A6E', '#1B5E66'].map(function (c, i) {
      return '<span style="height:' + [12, 14, 11, 13, 12, 14][i] + 'px;background:' + c + '"></span>';
    }).join('');
    return '<div class="login">' +
      (school.photo ? '<div class="login__photo" style="background-image:url(\'' + esc(school.photo) + '\')" aria-hidden="true"></div>' : '') +
      '<div class="login__card"><div class="login__shelf" aria-hidden="true">' + shelf + '</div><div class="login__body">' +
        '<div class="login__brand"><div class="login__seal" aria-hidden="true">' + ICON.seal + '</div>' +
          '<span class="ta" lang="ta">' + esc(school.nameTa) + '</span><h1 class="serif">' + esc(school.nameEn) + '</h1>' +
          '<span class="eyebrow">Staff Records · Management only</span></div>' + body +
      '</div></div>' +
      '<footer>Locks itself after ' + LOCK_MINUTES + ' minutes without use · Developed by <strong>ACS DEVELOPMENT</strong></footer></div>';
  }

  function viewShell() {
    var page = PAGES.find(function (p) { return p.id === ui.page; });
    var theme = getTheme();
    // Icon rail: Dashboard on top, the record sections in the middle, Settings at the bottom.
    function railBtn(p) {
      return '<button type="button" class="rail__btn" data-act="go" data-arg="' + p.id + '" aria-label="' + p.name + '"' + (p.id === ui.page ? ' aria-current="page"' : '') + '>' + ICON[p.icon] + '<span class="rail__label">' + p.name + '</span></button>';
    }
    var rail = '<nav class="rail" aria-label="Sections"><div class="rail__panel">' +
      '<div class="rail__group">' + railBtn(PAGES[0]) + '</div><span class="rail__sep" aria-hidden="true"></span>' +
      '<div class="rail__group">' + PAGES.slice(1, -1).map(railBtn).join('') + '</div>' +
      '<span class="rail__sep rail__sep--end" aria-hidden="true"></span><div class="rail__group rail__group--end">' + railBtn(PAGES[PAGES.length - 1]) + '</div></div></nav>';
    var banner = db.meta.sample ? '<div class="banner banner--info" role="note">' + ICON.warn + '<span>You are looking at <b>sample data</b> made up for trying the site. Remove it before entering real records.</span><button type="button" class="btn btn--sm" data-act="sample-clear">Remove sample data</button></div>' : '';
    if (!db.meta.sample && needsBackup()) {
      var a = backupAge();
      banner = '<div class="banner" role="note">' + ICON.warn + '<span>' + (a === null ? 'No backup file has been downloaded yet.' : 'The last backup file was downloaded ' + plural(a, 'day') + ' ago.') +
        ' Keep a copy in case the online records are ever lost.</span><button type="button" class="btn btn--sm btn--primary" data-act="backup">Download backup</button></div>';
    }
    var views = { dash: viewDash, emp: viewEmployees, att: viewAttendance, leave: viewLeave, nol: viewNol, rem: viewRemarks, set: viewSettings };
    return '<div class="app">' + rail + '<div class="app__col">' +
      '<header class="hdr"><div class="wrap hdr__in">' +
        '<div class="hdr__id"><div class="hdr__seal" aria-hidden="true">' + ICON.seal + '</div><div class="hdr__names">' +
          '<span class="ta" lang="ta">' + esc(school.nameTa) + '</span><h1 class="serif">' + esc(db.school || school.nameEn) + '</h1>' +
          '<span class="hdr__meta"><span class="eyebrow">Staff Records</span><span aria-hidden="true">·</span><span>Management only</span></span></div></div>' +
        '<nav class="hdr__nav" aria-label="Account">' +
          '<div class="themes" role="group" aria-label="Colour theme">' + THEMES.map(function (t) {
            return '<button type="button" data-act="theme" data-arg="' + t.id + '" aria-label="Theme: ' + t.name + '" aria-pressed="' + (t.id === theme) + '"><span style="background:' + t.swatch + '"></span></button>';
          }).join('') + '</div>' +
          '<span id="sync" class="sync sync--' + syncState + '" role="status">' + syncLabel() + '</span>' +
          '<button type="button" class="hdr__btn" data-act="lock" aria-label="Lock" data-tip="Lock">' + ICON.lock + '</button>' +
        '</nav></div></header>' +
      '<main class="wrap main"><div class="print-head"><strong>' + esc(db.school || school.nameEn) + '</strong></div>' + banner +
        '<div class="pagehead"><h2 class="serif">' + page.name + '</h2><span class="muted">' + DAYS[dow(todayISO())] + ', ' + fmt(todayISO()) + '</span></div>' +
        views[ui.page]() +
      '</main>' +
      '<footer class="ftr"><div class="wrap"><span>PHSS Staff Records · Management only</span><span class="credit">Developed by <strong>ACS DEVELOPMENT</strong></span></div></footer>' +
    '</div></div>';
  }

  function xlsxBtn(kind, label) { return '<button type="button" class="btn btn--sm" data-act="xlsx" data-arg="' + kind + '">' + ICON.xlsx + '<span>' + (label || 'Excel') + '</span></button>'; }
  function empOptions(sel, withAll, list) {
    return (withAll ? '<option value="">All employees</option>' : '<option value="">Choose…</option>') +
      (list || db.employees.slice().sort(byStaffId)).map(function (e) {
        return '<option value="' + e.id + '"' + (e.id === sel ? ' selected' : '') + '>' + esc(e.staffId + ' · ' + e.name) + (e.left ? ' (left)' : '') + '</option>';
      }).join('');
  }
  function empCell(id) {
    var e = empById(id);
    return e ? '<span class="who"><b>' + esc(e.name) + '</b><span class="muted">' + esc(e.staffId) + (e.designation ? ' · ' + esc(e.designation) : '') + '</span></span>' : '<span class="muted">(removed)</span>';
  }
  function empty(msg) { return '<p class="empty">' + msg + '</p>'; }
  function card(title, extra, body) { return '<section class="card"><div class="card__head"><h2>' + title + '</h2><div class="card__tools">' + (extra || '') + '</div></div>' + body + '</section>'; }

  /* ---------- Dashboard ---------- */
  function dashData() {
    var t = todayISO(), staff = working(), marks = db.attendance[t] || {};
    var counts = {}; STATUS.forEach(function (s) { counts[s.id] = 0; });
    var unmarked = 0;
    staff.forEach(function (e) { if (marks[e.id]) counts[marks[e.id]]++; else if (!leaveFor(e.id, t)) unmarked++; });
    var onLeave = leavesOn(t).filter(function (l) { return empById(l.emp); });
    var soon = addDays(t, 30);
    var upcoming = db.leaves.filter(function (l) { return l.from > t && l.from <= soon && empById(l.emp); }).sort(function (a, b) { return a.from < b.from ? -1 : 1; });
    var overdue = db.nol.filter(function (n) { return nolStatus(n, t) === 'overdue' && empById(n.emp); }).sort(function (a, b) { return a.due < b.due ? -1 : 1; });
    var y = leaveYearOf(t), over = [];
    staff.forEach(function (e) {
      S().leaveTypes.forEach(function (ty) {
        if (ty.limit > 0) { var u = usedDays(e.id, ty.id, y); if (u > ty.limit) over.push({ emp: e.id, type: ty, used: u }); }
      });
    });
    return { t: t, staff: staff, marks: marks, counts: counts, unmarked: unmarked, onLeave: onLeave, upcoming: upcoming, overdue: overdue, over: over, y: y };
  }
  function viewDash() {
    var d = dashData();
    if (!db.employees.length) {
      return card('Welcome', '', '<p>Start by adding the staff in <strong>Employees</strong>. Then mark attendance each day, record leave and Notes of Lesson.</p>' +
        '<div class="row-btns"><button type="button" class="btn btn--primary" data-act="go" data-arg="emp">' + ICON.plus + '<span>Add employees</span></button>' +
        '<button type="button" class="btn" data-act="sample-load">Load sample data to try it out</button></div>');
    }
    var tiles = STATUS.map(function (s) {
      return '<div class="tile ' + s.cls + '"><span class="tile__n num">' + d.counts[s.id] + '</span><span class="tile__l">' + s.name + '</span></div>';
    }).join('') + '<div class="tile tile--none"><span class="tile__n num">' + d.unmarked + '</span><span class="tile__l">Not marked</span></div>';
    var att = card("Today's attendance", xlsxBtn('dash-att') + '<button type="button" class="btn btn--sm btn--primary" data-act="att-today">Mark attendance</button>',
      '<div class="tiles">' + tiles + '</div>' +
      (dow(d.t) === 0 ? '<p class="muted small">Today is Sunday.</p>' : '') +
      (d.unmarked && d.unmarked < d.staff.length ? '<p class="muted small">Not marked yet: ' + d.staff.filter(function (e) { return !d.marks[e.id] && !leaveFor(e.id, d.t); }).map(function (e) { return esc(e.name); }).join(', ') + '</p>' : ''));

    var onLeave = card('On leave today', d.onLeave.length ? xlsxBtn('dash-onleave') : '', d.onLeave.length
      ? '<ul class="list">' + d.onLeave.map(function (l) {
          return '<li>' + empCell(l.emp) + '<span class="list__r"><span class="badge b-info">' + esc(typeById(l.type).id) + '</span><span class="muted small">until ' + fmtShort(l.to) + '</span></span></li>';
        }).join('') + '</ul>'
      : empty('Nobody is on leave today.'));

    var upcoming = card('Upcoming leave <span class="muted small">next 30 days</span>', d.upcoming.length ? xlsxBtn('dash-upcoming') : '', d.upcoming.length
      ? '<ul class="list">' + d.upcoming.map(function (l) {
          return '<li>' + empCell(l.emp) + '<span class="list__r"><span class="badge b-info">' + esc(typeById(l.type).id) + '</span><span class="muted small num">' + fmtShort(l.from) + (l.to !== l.from ? ' – ' + fmtShort(l.to) : '') + '</span></span></li>';
        }).join('') + '</ul>'
      : empty('No leave is coming up.'));

    var overdue = card('Overdue Notes of Lesson', d.overdue.length ? xlsxBtn('dash-overdue') : '', d.overdue.length
      ? '<ul class="list">' + d.overdue.map(function (n) {
          return '<li>' + empCell(n.emp) + '<span class="list__r"><span class="muted small">week of ' + fmtShort(n.week) + '</span><span class="badge b-bad num">' + plural(diffDays(n.due, d.t), 'day') + ' late</span></span></li>';
        }).join('') + '</ul>'
      : empty('No lesson notes are overdue.'));

    var over = d.over.length ? card('Over the leave limit <span class="muted small">' + yearLabel(d.y) + '</span>', xlsxBtn('dash-over'),
      '<ul class="list">' + d.over.map(function (o) {
        return '<li>' + empCell(o.emp) + '<span class="list__r"><span class="badge b-bad num">' + esc(o.type.id) + ' ' + num(o.used) + '/' + o.type.limit + '</span></span></li>';
      }).join('') + '</ul>') : '';

    return '<div class="dash">' + att + '<div class="grid2">' + onLeave + upcoming + overdue + over + '</div></div>';
  }

  /* ---------- Employees ---------- */
  function empList() {
    var q = ui.q.trim().toLowerCase();
    return db.employees.filter(function (e) {
      if (ui.emp.show === 'working' && e.left) return false;
      if (ui.emp.show === 'left' && !e.left) return false;
      return !q || [e.staffId, e.name, e.designation, e.subject, e.phone].join(' ').toLowerCase().indexOf(q) >= 0;
    }).sort(byStaffId);
  }
  function viewEmployees() {
    var list = empList();
    var tools = '<div class="filters">' +
      '<label class="search"><span class="sr-only">Search employees</span><input id="emp-q" type="search" data-f="q" value="' + esc(ui.q) + '" placeholder="Search name, ID, subject, phone"></label>' +
      '<select data-f="emp.show" aria-label="Show"><option value="working"' + (ui.emp.show === 'working' ? ' selected' : '') + '>Working</option><option value="left"' + (ui.emp.show === 'left' ? ' selected' : '') + '>Left the school</option><option value="all"' + (ui.emp.show === 'all' ? ' selected' : '') + '>Everyone</option></select>' +
      '</div>';
    var rows = list.map(function (e) {
      return '<tr><td class="num">' + esc(e.staffId) + '</td><td><b>' + esc(e.name) + '</b>' + (e.left ? ' <span class="badge b-muted">Left</span>' : '') + '</td><td>' + esc(e.designation) + '</td><td>' + esc(e.subject) + '</td><td>' + esc(e.gender) + '</td><td class="num">' + esc(e.phone) + '</td><td class="num">' + fmt(e.joined) + '</td>' +
        '<td class="actions"><button type="button" class="iconbtn" data-act="emp-edit" data-arg="' + e.id + '" aria-label="Edit ' + esc(e.name) + '" title="Edit">' + ICON.edit + '</button></td></tr>';
    }).join('');
    return '<div class="bar">' + tools + '<div class="bar__r">' + xlsxBtn('employees') + '<button type="button" class="btn btn--sm btn--primary" data-act="emp-add">' + ICON.plus + '<span>Add employee</span></button></div></div>' +
      '<p class="muted small">' + plural(list.length, 'employee') + '</p>' +
      (list.length ? '<div class="table-wrap"><table><thead><tr><th>ID</th><th>Name</th><th>Designation</th><th>Subject</th><th>Gender</th><th>Phone</th><th>Joined</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>'
        : empty(db.employees.length ? 'No employees match.' : 'No employees yet. Click <strong>Add employee</strong>.'));
  }
  function empForm(e) {
    e = e || { nol: true };
    return '<div class="grid2f">' +
      '<label class="field">Employee ID<input name="staffId" value="' + esc(e.staffId) + '" required placeholder="e.g. T014"></label>' +
      '<label class="field">Name<input name="name" value="' + esc(e.name) + '" required placeholder="e.g. R. Priya"></label>' +
      '<label class="field">Designation<input name="designation" list="dl-desig" value="' + esc(e.designation) + '" placeholder="e.g. BT Assistant"></label>' +
      '<label class="field">Subject<input name="subject" value="' + esc(e.subject) + '" placeholder="e.g. Mathematics"></label>' +
      '<label class="field">Gender<select name="gender"><option value=""></option>' + ['Female', 'Male', 'Other'].map(function (g) { return '<option' + (e.gender === g ? ' selected' : '') + '>' + g + '</option>'; }).join('') + '</select></label>' +
      '<label class="field">Phone<input name="phone" type="tel" value="' + esc(e.phone) + '" inputmode="tel" placeholder="10-digit mobile"></label>' +
      '<label class="field">Joining date<input name="joined" type="date" value="' + esc(e.joined) + '"></label>' +
      '<label class="field">Status<select name="left"><option value=""' + (!e.left ? ' selected' : '') + '>Working</option><option value="1"' + (e.left ? ' selected' : '') + '>Left the school</option></select></label>' +
      '</div>' +
      '<label class="check"><input type="checkbox" name="nol"' + (e.nol ? ' checked' : '') + '> Submits Notes of Lesson</label>' +
      '<datalist id="dl-desig">' + DESIGNATIONS.map(function (d) { return '<option value="' + d + '">'; }).join('') + '</datalist>';
  }
  function readEmp(d, id) {
    var v = {
      staffId: (d.staffId || '').trim(), name: (d.name || '').trim(), designation: (d.designation || '').trim(), subject: (d.subject || '').trim(),
      gender: d.gender || '', phone: (d.phone || '').trim(), joined: d.joined || '', left: !!d.left, nol: !!d.nol
    };
    if (!v.staffId) return 'Enter the employee ID.';
    if (!v.name) return 'Enter the name.';
    if (db.employees.some(function (e) { return e.id !== id && e.staffId.toLowerCase() === v.staffId.toLowerCase(); })) return 'Another employee already has ID ' + v.staffId + '.';
    return v;
  }

  /* ---------- Attendance ---------- */
  function viewAttendance() {
    var tabs = '<div class="seg" role="tablist">' +
      '<button type="button" role="tab" data-act="att-tab" data-arg="day" aria-selected="' + (ui.att.tab === 'day') + '">Daily marking</button>' +
      '<button type="button" role="tab" data-act="att-tab" data-arg="month" aria-selected="' + (ui.att.tab === 'month') + '">Monthly register</button></div>';
    return tabs + (ui.att.tab === 'day' ? viewAttDay() : viewAttMonth());
  }
  function viewAttDay() {
    var date = ui.att.date, marks = db.attendance[date] || {}, staff = working();
    var counts = {}, unmarked = 0; STATUS.forEach(function (s) { counts[s.id] = 0; });
    var onLeaveN = 0;
    staff.forEach(function (e) { if (marks[e.id]) counts[marks[e.id]]++; else if (leaveFor(e.id, date)) onLeaveN++; else unmarked++; });
    var picker = '<div class="datepick">' +
      '<button type="button" class="iconbtn" data-act="att-day" data-arg="-1" aria-label="Previous day">' + ICON.prev + '</button>' +
      '<input id="att-date" type="date" data-f="att.date" value="' + date + '" aria-label="Date">' +
      '<button type="button" class="iconbtn" data-act="att-day" data-arg="1" aria-label="Next day">' + ICON.next + '</button>' +
      (date !== todayISO() ? '<button type="button" class="btn btn--sm" data-act="att-day" data-arg="0">Today</button>' : '') +
      '<span class="muted">' + DAYS[dow(date)] + '</span></div>';
    var summary = '<div class="chips">' + STATUS.map(function (s) { return '<span class="chip ' + s.cls + '">' + s.name + ' <b class="num">' + counts[s.id] + '</b></span>'; }).join('') +
      (onLeaveN ? '<span class="chip st-lv">On leave <b class="num">' + onLeaveN + '</b></span>' : '') +
      '<span class="chip">Not marked <b class="num">' + unmarked + '</b></span></div>';
    var rows = staff.map(function (e) {
      var cur = marks[e.id], lv = leaveFor(e.id, date);
      var btns = STATUS.map(function (s) {
        return '<button type="button" class="stbtn ' + s.cls + '" data-act="mark" data-arg="' + e.id + ':' + s.id + '" aria-pressed="' + (cur === s.id) + '" title="' + s.name + '">' + (s.id === 'OD' ? 'OD' : s.name) + '</button>';
      }).join('');
      return '<tr' + (cur ? '' : ' class="unmarked"') + '><td class="num">' + esc(e.staffId) + '</td><td><span class="who"><b>' + esc(e.name) + '</b><span class="muted">' + esc(e.designation) + '</span></span>' +
        (lv ? ' <span class="badge b-info" title="' + esc(typeById(lv.type).name) + '">On ' + esc(lv.type) + '</span>' : '') + '</td>' +
        '<td><div class="stgroup" role="group" aria-label="Attendance for ' + esc(e.name) + '">' + btns + '</div></td></tr>';
    }).join('');
    return '<div class="bar">' + picker + '<div class="bar__r">' + xlsxBtn('att-day') +
      (unmarked && staff.length ? '<button type="button" class="btn btn--sm btn--primary" data-act="mark-rest">Mark the rest Present</button>' : '') + '</div></div>' +
      (dow(date) === 0 ? '<p class="note">' + ICON.warn + '<span>This date is a Sunday.</span></p>' : '') +
      (date > todayISO() ? '<p class="note">' + ICON.warn + '<span>This date is in the future.</span></p>' : '') +
      summary +
      (staff.length ? '<div class="table-wrap"><table class="att"><thead><tr><th>ID</th><th>Name</th><th>Attendance <span class="muted small">click again to clear</span></th></tr></thead><tbody>' + rows + '</tbody></table></div>'
        : empty('Add employees first.'));
  }
  /* The month's register: employees who were working during the month, one column per day. */
  function registerData(ym) {
    var n = daysInMonth(ym), first = ym + '-01', last = ym + '-' + p2(n);
    var staff = db.employees.filter(function (e) {
      if (e.joined && e.joined > last) return false;
      if (!e.left) return true;
      for (var d = 1; d <= n; d++) { var m = db.attendance[ym + '-' + p2(d)]; if (m && m[e.id]) return true; }
      return false;
    }).sort(byStaffId);
    var rows = staff.map(function (e) {
      var cells = [], tot = { P: 0, A: 0, L: 0, H: 0, OD: 0, LV: 0 };
      for (var d = 1; d <= n; d++) {
        var date = ym + '-' + p2(d), m = db.attendance[date] && db.attendance[date][e.id], code = '', kind = '';
        if (m) { code = m; kind = STATUS_BY[m].cls; tot[m]++; }
        else { var lv = leaveFor(e.id, date); if (lv && !(S().skipSundays && dow(date) === 0)) { code = lv.type; kind = 'st-lv'; tot.LV++; } }
        cells.push({ code: code, kind: kind, sun: dow(date) === 0 });
      }
      return { e: e, cells: cells, tot: tot };
    });
    return { n: n, first: first, last: last, rows: rows };
  }
  function viewAttMonth() {
    var ym = ui.att.month, R = registerData(ym);
    var head = '<tr><th class="reg__name">Employee</th>';
    for (var d = 1; d <= R.n; d++) { var ds = ym + '-' + p2(d); head += '<th class="num' + (dow(ds) === 0 ? ' sun' : '') + '" title="' + DAYS[dow(ds)] + '">' + d + '<span class="reg__dow">' + DAYS[dow(ds)][0] + '</span></th>'; }
    head += '<th class="tot">P</th><th class="tot">A</th><th class="tot">L</th><th class="tot">H</th><th class="tot">OD</th><th class="tot">Lv</th></tr>';
    var body = R.rows.map(function (r) {
      return '<tr><td class="reg__name"><b>' + esc(r.e.name) + '</b><span class="muted">' + esc(r.e.staffId) + '</span></td>' +
        r.cells.map(function (c) { return '<td class="num ' + c.kind + (c.sun ? ' sun' : '') + '">' + esc(c.code) + '</td>'; }).join('') +
        ['P', 'A', 'L', 'H', 'OD', 'LV'].map(function (k) { return '<td class="tot num">' + (r.tot[k] || '') + '</td>'; }).join('') + '</tr>';
    }).join('');
    var legend = STATUS.map(function (s) { return '<b>' + s.id + '</b> ' + s.name; }).join(' · ') + ' · <b>CL, ML…</b> on leave (from leave records) · shaded columns are Sundays';
    return '<div class="bar"><div class="datepick">' +
        '<button type="button" class="iconbtn" data-act="att-month" data-arg="-1" aria-label="Previous month">' + ICON.prev + '</button>' +
        '<input type="month" data-f="att.month" value="' + ym + '" aria-label="Month">' +
        '<button type="button" class="iconbtn" data-act="att-month" data-arg="1" aria-label="Next month">' + ICON.next + '</button></div>' +
      '<div class="bar__r">' + xlsxBtn('att-month') + '<button type="button" class="btn btn--sm btn--primary" data-act="print">' + ICON.print + '<span>Print</span></button></div></div>' +
      '<div class="register">' +
        '<h2 class="register__title serif">Staff Attendance Register — ' + monthLabel(ym) + '</h2>' +
        (R.rows.length ? '<div class="table-wrap"><table class="reg"><thead>' + head + '</thead><tbody>' + body + '</tbody></table></div>' : empty('No employees for this month.')) +
        '<p class="muted small legend">' + legend + '</p>' +
        '<div class="sign"><span>Prepared by</span><span>Headmaster</span></div>' +
      '</div>';
  }

  /* ---------- Leave ---------- */
  function viewLeave() {
    if (ui.leave.year === null) ui.leave.year = leaveYearOf(todayISO());
    var tabs = '<div class="seg" role="tablist">' +
      '<button type="button" role="tab" data-act="leave-tab" data-arg="records" aria-selected="' + (ui.leave.tab === 'records') + '">Leave records</button>' +
      '<button type="button" role="tab" data-act="leave-tab" data-arg="balances" aria-selected="' + (ui.leave.tab === 'balances') + '">Used against limit</button></div>';
    return tabs + (ui.leave.tab === 'records' ? viewLeaveRecords() : viewBalances());
  }
  function yearOptions() {
    var ys = {}; ys[leaveYearOf(todayISO())] = 1;
    db.leaves.forEach(function (l) { ys[leaveYearOf(l.from)] = 1; });
    return Object.keys(ys).map(Number).sort(function (a, b) { return b - a; }).map(function (y) {
      return '<option value="' + y + '"' + (y === ui.leave.year ? ' selected' : '') + '>' + yearLabel(y) + '</option>';
    }).join('');
  }
  function leaveList() {
    return db.leaves.filter(function (l) {
      return leaveYearOf(l.from) === ui.leave.year && (!ui.leave.emp || l.emp === ui.leave.emp);
    }).sort(function (a, b) { return a.from < b.from ? 1 : a.from > b.from ? -1 : 0; });
  }
  function viewLeaveRecords() {
    var list = leaveList(), flags = leaveFlags();
    var rows = list.map(function (l) {
      var f = flags[l.id] || {}, warn = [];
      if (f.overlap) warn.push('<span class="badge b-bad" title="Overlaps another leave of the same employee">Overlap</span>');
      if (f.over) warn.push('<span class="badge b-bad" title="Goes past the yearly limit">Over limit</span>');
      return '<tr><td>' + empCell(l.emp) + '</td><td><span class="badge b-info">' + esc(l.type) + '</span> <span class="small">' + esc(typeById(l.type).name) + '</span></td>' +
        '<td class="num">' + fmt(l.from) + '</td><td class="num">' + fmt(l.to) + '</td><td class="num">' + num(Number(l.days) || 0) + '</td>' +
        '<td class="wrap">' + esc(l.reason) + '</td><td class="num">' + esc(l.orderNo) + '</td><td>' + esc(l.sanctionedBy) + '</td><td>' + warn.join(' ') + '</td>' +
        '<td class="actions"><button type="button" class="iconbtn" data-act="leave-edit" data-arg="' + l.id + '" aria-label="Edit" title="Edit">' + ICON.edit + '</button>' +
        '<button type="button" class="iconbtn" data-act="leave-del" data-arg="' + l.id + '" aria-label="Delete" title="Delete">' + ICON.del + '</button></td></tr>';
    }).join('');
    return '<div class="bar"><div class="filters">' +
        '<select data-f="leave.emp" aria-label="Employee">' + empOptions(ui.leave.emp, true) + '</select>' +
        '<select data-f="leave.year" aria-label="Leave year">' + yearOptions() + '</select></div>' +
      '<div class="bar__r">' + xlsxBtn('leaves') + '<button type="button" class="btn btn--sm btn--primary" data-act="leave-add">' + ICON.plus + '<span>Record leave</span></button></div></div>' +
      '<p class="muted small">' + plural(list.length, 'record') + ' in ' + yearLabel(ui.leave.year) + '</p>' +
      (list.length ? '<div class="table-wrap"><table><thead><tr><th>Employee</th><th>Type</th><th>From</th><th>To</th><th>Days</th><th>Reason</th><th>Order no.</th><th>Sanctioned by</th><th></th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>'
        : empty('No leave recorded for this year.'));
  }
  function viewBalances() {
    var types = S().leaveTypes, y = ui.leave.year;
    var staff = (ui.leave.emp ? [empById(ui.leave.emp)].filter(Boolean) : working());
    var head = '<tr><th>Employee</th>' + types.map(function (t) { return '<th class="num">' + esc(t.id) + '<span class="muted small"> ' + (t.limit > 0 ? '/ ' + t.limit : 'no limit') + '</span></th>'; }).join('') + '<th class="num">Total</th></tr>';
    var rows = staff.map(function (e) {
      var total = 0;
      return '<tr><td>' + empCell(e.id) + '</td>' + types.map(function (t) {
        var u = usedDays(e.id, t.id, y); total += u;
        if (t.limit > 0) {
          var pct = Math.min(100, u / t.limit * 100), cls = u > t.limit ? 'over' : (u >= t.limit ? 'full' : (pct >= 75 ? 'near' : ''));
          return '<td class="bal ' + cls + '"><span class="num">' + num(u) + ' / ' + t.limit + '</span><span class="meter"><i style="width:' + pct + '%"></i></span>' +
            (u > t.limit ? '<span class="small">' + num(u - t.limit) + ' over</span>' : '<span class="small muted">' + num(t.limit - u) + ' left</span>') + '</td>';
        }
        return '<td class="num">' + (u ? num(u) : '<span class="muted">0</span>') + '</td>';
      }).join('') + '<td class="num"><b>' + num(total) + '</b></td></tr>';
    }).join('');
    return '<div class="bar"><div class="filters">' +
        '<select data-f="leave.emp" aria-label="Employee">' + empOptions(ui.leave.emp, true) + '</select>' +
        '<select data-f="leave.year" aria-label="Leave year">' + yearOptions() + '</select></div>' +
      '<div class="bar__r">' + xlsxBtn('balances') + '</div></div>' +
      '<p class="muted small">Days used in ' + yearLabel(y) + ', counted by the leave\'s start date. Limits are set in Settings.</p>' +
      (staff.length ? '<div class="table-wrap"><table class="bals"><thead>' + head + '</thead><tbody>' + rows + '</tbody></table></div>' : empty('Add employees first.'));
  }
  function leaveForm(l) {
    l = l || { from: todayISO(), to: todayISO(), sanctionedBy: 'Headmaster' };
    var days = l.days != null ? l.days : countDays(l.from, l.to);
    return '<label class="field">Employee<select name="emp" required>' + empOptions(l.emp, false, l.emp ? null : working()) + '</select></label>' +
      '<label class="field">Leave type<select name="type">' + S().leaveTypes.map(function (t) { return '<option value="' + esc(t.id) + '"' + (t.id === l.type ? ' selected' : '') + '>' + esc(t.name) + ' (' + esc(t.id) + ')' + (t.limit > 0 ? ' — ' + t.limit + ' a year' : '') + '</option>'; }).join('') + '</select></label>' +
      '<div class="grid3f">' +
        '<label class="field">From<input name="from" type="date" value="' + esc(l.from) + '" required></label>' +
        '<label class="field">To<input name="to" type="date" value="' + esc(l.to) + '" required></label>' +
        '<label class="field">Days<input name="days" type="number" min="0.5" step="0.5" value="' + esc(days) + '" required></label>' +
      '</div>' +
      '<p class="hint" id="days-hint">' + (S().skipSundays ? 'Days are counted without Sundays. ' : '') + 'Change it for a half day.</p>' +
      '<label class="field">Reason<input name="reason" value="' + esc(l.reason) + '" placeholder="e.g. Family function"></label>' +
      '<div class="grid2f">' +
        '<label class="field">Order number<input name="orderNo" value="' + esc(l.orderNo) + '" placeholder="e.g. Rc.No.214/2026"></label>' +
        '<label class="field">Sanctioned by<input name="sanctionedBy" list="dl-sanction" value="' + esc(l.sanctionedBy) + '"></label>' +
      '</div><datalist id="dl-sanction"><option value="Headmaster"><option value="Correspondent"><option value="District Educational Officer"><option value="Chief Educational Officer"></datalist>' +
      '<div class="warnbox" id="leave-warn" hidden></div>';
  }
  function readLeave(d, id) {
    var v = { id: id, emp: d.emp, type: d.type, from: d.from, to: d.to, days: Number(d.days), reason: (d.reason || '').trim(), orderNo: (d.orderNo || '').trim(), sanctionedBy: (d.sanctionedBy || '').trim() };
    if (!v.emp) return 'Choose the employee.';
    if (!v.from || !v.to) return 'Enter both dates.';
    if (v.to < v.from) return 'The end date is before the start date.';
    if (!(v.days > 0)) return 'Enter the number of days.';
    return v;
  }
  function showLeaveWarnings(form, id) {
    var d = Object.fromEntries(new FormData(form).entries());
    var box = form.querySelector('#leave-warn');
    if (!d.emp || !d.from || !d.to || d.to < d.from) { box.hidden = true; return []; }
    var probs = leaveProblems({ id: id, emp: d.emp, type: d.type, from: d.from, to: d.to, days: Number(d.days) || 0 });
    box.hidden = !probs.length;
    box.innerHTML = probs.length ? ICON.warn + '<div><b>Please check:</b><ul>' + probs.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ul></div>' : '';
    return probs;
  }

  /* ---------- Notes of Lesson ---------- */
  function nolList() {
    var t = todayISO();
    return db.nol.filter(function (n) {
      if (ui.nol.emp && n.emp !== ui.nol.emp) return false;
      if (ui.nol.status !== 'all' && nolStatus(n, t) !== ui.nol.status) return false;
      return true;
    }).sort(function (a, b) { return a.week < b.week ? 1 : a.week > b.week ? -1 : empName(a.emp).localeCompare(empName(b.emp)); });
  }
  function viewNol() {
    var t = todayISO(), list = nolList(), week = ui.nol.week;
    var writers = working().filter(function (e) { return e.nol; });
    var have = {}; db.nol.forEach(function (n) { if (n.week === week) have[n.emp] = 1; });
    var missing = writers.filter(function (e) { return !have[e.id]; }).length;
    var counts = { ontime: 0, late: 0, pending: 0, overdue: 0 };
    db.nol.forEach(function (n) { counts[nolStatus(n, t)]++; });
    var statusSel = '<select data-f="nol.status" aria-label="Status"><option value="all">Every status</option>' +
      ['overdue', 'pending', 'late', 'ontime'].map(function (k) { return '<option value="' + k + '"' + (ui.nol.status === k ? ' selected' : '') + '>' + NOL_LOOK[k].name + ' (' + counts[k] + ')</option>'; }).join('') + '</select>';
    var rows = list.map(function (n) {
      var st = nolStatus(n, t), L = NOL_LOOK[st];
      return '<tr><td>' + empCell(n.emp) + '</td><td class="num">' + fmtShort(n.week) + ' – ' + fmtShort(addDays(n.week, 5)) + '</td><td class="num">' + fmt(n.due) + '</td>' +
        '<td class="num">' + (n.submitted ? fmt(n.submitted) : '<button type="button" class="btn btn--xs" data-act="nol-submit" data-arg="' + n.id + '">Submitted today</button>') + '</td>' +
        '<td><label class="check check--inline"><input type="checkbox" data-act="nol-check" data-arg="' + n.id + '"' + (n.checked ? ' checked' : '') + (n.submitted ? '' : ' disabled') + '> ' + (n.checked ? '<span class="small">' + fmtShort(n.checkedOn) + '</span>' : '<span class="small muted">Not yet</span>') + '</label></td>' +
        '<td><span class="badge ' + L.cls + '">' + L.name + (st === 'late' ? ' · ' + plural(diffDays(n.due, n.submitted), 'day') : st === 'overdue' ? ' · ' + plural(diffDays(n.due, t), 'day') : '') + '</span></td>' +
        '<td class="actions"><button type="button" class="iconbtn" data-act="nol-edit" data-arg="' + n.id + '" aria-label="Edit" title="Edit">' + ICON.edit + '</button>' +
        '<button type="button" class="iconbtn" data-act="nol-del" data-arg="' + n.id + '" aria-label="Delete" title="Delete">' + ICON.del + '</button></td></tr>';
    }).join('');
    var weekBar = '<div class="card card--flat"><div class="weekbar"><span>Week of</span>' +
      '<div class="datepick"><button type="button" class="iconbtn" data-act="nol-week" data-arg="-7" aria-label="Previous week">' + ICON.prev + '</button>' +
      '<input type="date" data-f="nol.week" value="' + week + '" aria-label="Week starting"><button type="button" class="iconbtn" data-act="nol-week" data-arg="7" aria-label="Next week">' + ICON.next + '</button></div>' +
      '<span class="muted small">due ' + DAYS[dow(nolDue(week))] + ' ' + fmt(nolDue(week)) + '</span>' +
      '<button type="button" class="btn btn--sm btn--primary" data-act="nol-week-add"' + (missing ? '' : ' disabled') + '>' + ICON.plus + '<span>' + (missing ? 'Add this week for ' + plural(missing, 'teacher') : 'This week is added for everyone') + '</span></button>' +
      '<button type="button" class="btn btn--sm" data-act="nol-add">Add one</button></div></div>';
    return weekBar + '<div class="bar"><div class="filters">' + statusSel + '<select data-f="nol.emp" aria-label="Employee">' + empOptions(ui.nol.emp, true) + '</select></div>' +
      '<div class="bar__r">' + xlsxBtn('nol') + '</div></div>' +
      '<p class="muted small">Status is worked out from the dates: <b>on time</b> if submitted by the due date, <b>late</b> if after it, <b>pending</b> before the due date, <b>overdue</b> once it has passed.</p>' +
      (list.length ? '<div class="table-wrap"><table><thead><tr><th>Employee</th><th>Week</th><th>Due</th><th>Submitted</th><th>Checked by HM</th><th>Status</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>'
        : empty(db.nol.length ? 'Nothing matches.' : 'No Notes of Lesson recorded yet. Pick a week above and add it for everyone.'));
  }
  function nolForm(n) {
    n = n || { week: ui.nol.week, due: nolDue(ui.nol.week) };
    return '<label class="field">Employee<select name="emp" required>' + empOptions(n.emp, false, n.emp ? null : working()) + '</select></label>' +
      '<div class="grid2f">' +
        '<label class="field">Week starting (Monday)<input name="week" type="date" value="' + esc(n.week) + '" required></label>' +
        '<label class="field">Due date<input name="due" type="date" value="' + esc(n.due) + '" required></label>' +
        '<label class="field">Date submitted<input name="submitted" type="date" value="' + esc(n.submitted) + '"></label>' +
        '<label class="field">Checked by HM on<input name="checkedOn" type="date" value="' + esc(n.checked ? n.checkedOn : '') + '"></label>' +
      '</div><p class="hint">Leave "Date submitted" empty if it has not come in yet.</p>';
  }

  /* ---------- Remarks ---------- */
  function remList() {
    var q = ui.q.trim().toLowerCase();
    return db.remarks.filter(function (r) {
      return (!ui.rem.emp || r.emp === ui.rem.emp) && (!q || (r.text + ' ' + empName(r.emp)).toLowerCase().indexOf(q) >= 0);
    }).sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
  }
  function viewRemarks() {
    var list = remList();
    var items = list.map(function (r) {
      return '<article class="remark"><div class="remark__head">' + empCell(r.emp) + '<span class="muted small num">' + fmt(r.date) + '</span>' +
        '<span class="actions"><button type="button" class="iconbtn" data-act="rem-edit" data-arg="' + r.id + '" aria-label="Edit" title="Edit">' + ICON.edit + '</button>' +
        '<button type="button" class="iconbtn" data-act="rem-del" data-arg="' + r.id + '" aria-label="Delete" title="Delete">' + ICON.del + '</button></span></div>' +
        '<p>' + esc(r.text).replace(/\n/g, '<br>') + '</p></article>';
    }).join('');
    return '<p class="note">' + ICON.lock + '<span>Private management notes. They are never shown to the employee.</span></p>' +
      '<div class="bar"><div class="filters">' +
        '<label class="search"><span class="sr-only">Search remarks</span><input id="rem-q" type="search" data-f="q" value="' + esc(ui.q) + '" placeholder="Search remarks"></label>' +
        '<select data-f="rem.emp" aria-label="Employee">' + empOptions(ui.rem.emp, true) + '</select></div>' +
      '<div class="bar__r">' + xlsxBtn('remarks') + '<button type="button" class="btn btn--sm btn--primary" data-act="rem-add">' + ICON.plus + '<span>Add remark</span></button></div></div>' +
      (list.length ? '<div class="remarks">' + items + '</div>' : empty(db.remarks.length ? 'No remarks match.' : 'No remarks yet.'));
  }
  function remForm(r) {
    r = r || { date: todayISO(), emp: ui.rem.emp };
    return '<label class="field">Employee<select name="emp" required>' + empOptions(r.emp, false) + '</select></label>' +
      '<label class="field">Date<input name="date" type="date" value="' + esc(r.date) + '" required></label>' +
      '<label class="field">Remark<textarea name="text" rows="5" required>' + esc(r.text) + '</textarea></label>';
  }

  /* ---------- Settings ---------- */
  function viewSettings() {
    var a = backupAge();
    var backup = card('Backup and restore', '',
      '<p>The records are saved online automatically. A backup file is an extra copy, in case the online records are ever lost. ' +
      (db.meta.lastBackup ? 'Last backup file: <b>' + fmt(db.meta.lastBackup.slice(0, 10)) + '</b> (' + (a === 0 ? 'today' : plural(a, 'day') + ' ago') + ').' : '<b>No backup file yet.</b>') + '</p>' +
      '<p class="muted small">The file is locked with the password in use when it is made; restoring it needs that password. A reminder shows when the last one is more than ' + BACKUP_DAYS + ' days old.</p>' +
      '<div class="row-btns"><button type="button" class="btn btn--primary" data-act="backup">' + ICON.xlsx + '<span>Download backup</span></button>' +
      '<button type="button" class="btn" data-act="restore-start">Restore from a backup</button></div>');
    var pass = card('Management login', '',
      '<p class="muted">Signed in as <b>' + esc(account) + '</b>. Changing the password changes it on every computer.</p>' +
      '<form data-form="password" class="stack" novalidate>' +
        '<label class="field">Current password<input name="current" type="password" autocomplete="current-password" required></label>' +
        '<div class="grid2f"><label class="field">New password<input name="next" type="password" autocomplete="new-password" required></label>' +
        '<label class="field">New password again<input name="again" type="password" autocomplete="new-password" required></label></div>' +
        '<p class="hint">Backup files made before the change still open with the old password.</p>' +
        '<div><button type="submit" class="btn btn--primary">Change password</button></div></form>');
    var imp = oldLocal ? card('Records kept on this computer', '',
      '<p>This computer still has records from the earlier offline version of this site. You can bring them into the online records.</p>' +
      '<div><button type="button" class="btn btn--primary" data-act="import-old">Bring them over</button></div>') : '';
    var types = S().leaveTypes.map(function (t, i) {
      var inUse = db.leaves.some(function (l) { return l.type === t.id; });
      return '<tr><td><input class="cell" data-lt="' + i + ':id" value="' + esc(t.id) + '" maxlength="6" aria-label="Code"' + (inUse ? ' disabled title="In use by leave records"' : '') + '></td>' +
        '<td><input class="cell" data-lt="' + i + ':name" value="' + esc(t.name) + '" aria-label="Name"></td>' +
        '<td><input class="cell cell--num" type="number" min="0" step="0.5" data-lt="' + i + ':limit" value="' + t.limit + '" aria-label="Days a year"></td>' +
        '<td class="actions"><button type="button" class="iconbtn" data-act="lt-del" data-arg="' + i + '" aria-label="Remove"' + (inUse ? ' disabled title="In use by leave records"' : ' title="Remove"') + '>' + ICON.del + '</button></td></tr>';
    }).join('');
    var leave = card('Leave types and limits', '<button type="button" class="btn btn--sm" data-act="lt-add">' + ICON.plus + '<span>Add type</span></button>',
      '<div class="table-wrap"><table><thead><tr><th>Code</th><th>Name</th><th>Days a year <span class="muted small">0 = no limit</span></th><th></th></tr></thead><tbody>' + types + '</tbody></table></div>' +
      '<div class="grid2f">' +
        '<label class="field">Leave year starts in<select data-set="yearStart">' + MONTHS.map(function (m, i) { return '<option value="' + (i + 1) + '"' + (S().yearStart === i + 1 ? ' selected' : '') + '>' + m + '</option>'; }).join('') + '</select></label>' +
        '<label class="field">Notes of Lesson are due on<select data-set="nolDueDay">' + [[0, 'Sunday before the week'], [1, 'Monday'], [2, 'Tuesday'], [3, 'Wednesday'], [4, 'Thursday'], [5, 'Friday'], [6, 'Saturday']].map(function (d) { return '<option value="' + d[0] + '"' + (S().nolDueDay === d[0] ? ' selected' : '') + '>' + d[1] + '</option>'; }).join('') + '</select></label>' +
      '</div>' +
      '<label class="check"><input type="checkbox" data-set="skipSundays"' + (S().skipSundays ? ' checked' : '') + '> Don\'t count Sundays in leave days</label>');
    var school = card('School', '', '<label class="field">School name (printed on the register)<input data-set="school" value="' + esc(db.school) + '"></label>');
    var danger = card('Start again with empty records', '', '<p class="muted">Deletes every employee, attendance mark, leave record, lesson note and remark, on every computer. The login stays. Download a backup first.</p><div><button type="button" class="btn btn--danger" data-act="erase">Delete all records</button></div>');
    var sample = card('Sample data', '', db.meta.sample
      ? '<p>Sample data is loaded. Removing it empties the records again (your settings stay).</p><div><button type="button" class="btn btn--danger" data-act="sample-clear">Remove sample data</button></div>'
      : '<p class="muted">Fills the site with made-up staff, attendance, leave, Notes of Lesson and remarks, dated around today, to try every feature. It replaces the current records.</p><div><button type="button" class="btn" data-act="sample-load">Load sample data</button></div>');
    return '<div class="stack">' + imp + sample + backup + pass + leave + school + danger + '</div>';
  }

  /* ---------- Excel downloads ---------- */
  function statusName(id) { return STATUS_BY[id] ? STATUS_BY[id].name : ''; }
  var XL = {
    employees: function () {
      return ['Employees', [['Employee ID', 'Name', 'Designation', 'Subject', 'Gender', 'Phone', 'Joining date', 'Status', 'Notes of Lesson']].concat(empList().map(function (e) {
        return [e.staffId, e.name, e.designation, e.subject, e.gender, e.phone, e.joined, e.left ? 'Left' : 'Working', e.nol ? 'Yes' : 'No'];
      }))];
    },
    'att-day': function () {
      var d = ui.att.date, m = db.attendance[d] || {};
      return ['Attendance ' + d, [['Date', 'Employee ID', 'Name', 'Designation', 'Attendance', 'On leave']].concat(working().map(function (e) {
        var lv = leaveFor(e.id, d);
        return [d, e.staffId, e.name, e.designation, statusName(m[e.id]) || 'Not marked', lv ? typeById(lv.type).name : ''];
      }))];
    },
    'att-month': function () {
      var ym = ui.att.month, R = registerData(ym), head = ['Employee ID', 'Name', 'Designation'];
      for (var d = 1; d <= R.n; d++) head.push(d);
      head = head.concat(['Present', 'Absent', 'Late', 'Half day', 'On duty', 'Leave']);
      return ['Register ' + ym, [head].concat(R.rows.map(function (r) {
        return [r.e.staffId, r.e.name, r.e.designation].concat(r.cells.map(function (c) { return c.code; }), [r.tot.P, r.tot.A, r.tot.L, r.tot.H, r.tot.OD, r.tot.LV]);
      }))];
    },
    leaves: function () {
      var flags = leaveFlags();
      return ['Leave ' + yearLabel(ui.leave.year), [['Employee ID', 'Name', 'Leave type', 'From', 'To', 'Days', 'Reason', 'Order number', 'Sanctioned by', 'Warning']].concat(leaveList().map(function (l) {
        var e = empById(l.emp) || {}, f = flags[l.id] || {};
        return [e.staffId, e.name, typeById(l.type).name, l.from, l.to, Number(l.days) || 0, l.reason, l.orderNo, l.sanctionedBy, [f.overlap ? 'Overlap' : '', f.over ? 'Over limit' : ''].filter(Boolean).join(', ')];
      }))];
    },
    balances: function () {
      var types = S().leaveTypes, y = ui.leave.year, head = ['Employee ID', 'Name'];
      types.forEach(function (t) { head.push(t.name + ' used'); if (t.limit > 0) head.push(t.name + ' limit'); });
      var staff = ui.leave.emp ? [empById(ui.leave.emp)].filter(Boolean) : working();
      return ['Leave used ' + yearLabel(y), [head].concat(staff.map(function (e) {
        var r = [e.staffId, e.name];
        types.forEach(function (t) { r.push(usedDays(e.id, t.id, y)); if (t.limit > 0) r.push(t.limit); });
        return r;
      }))];
    },
    nol: function () {
      var t = todayISO();
      return ['Notes of Lesson', [['Employee ID', 'Name', 'Week starting', 'Due', 'Submitted', 'Checked by HM', 'Checked on', 'Status']].concat(nolList().map(function (n) {
        var e = empById(n.emp) || {};
        return [e.staffId, e.name, n.week, n.due, n.submitted || '', n.checked ? 'Yes' : 'No', n.checked ? n.checkedOn : '', NOL_LOOK[nolStatus(n, t)].name];
      }))];
    },
    remarks: function () {
      return ['Remarks', [['Date', 'Employee ID', 'Name', 'Remark']].concat(remList().map(function (r) {
        var e = empById(r.emp) || {};
        return [r.date, e.staffId, e.name, r.text];
      }))];
    },
    'dash-att': function () { ui.att.date = todayISO(); var x = XL['att-day'](); return ['Attendance today', x[1]]; },
    'dash-onleave': function () {
      return ['On leave today', [['Employee ID', 'Name', 'Leave type', 'From', 'To']].concat(dashData().onLeave.map(function (l) { var e = empById(l.emp) || {}; return [e.staffId, e.name, typeById(l.type).name, l.from, l.to]; }))];
    },
    'dash-upcoming': function () {
      return ['Upcoming leave', [['Employee ID', 'Name', 'Leave type', 'From', 'To', 'Days']].concat(dashData().upcoming.map(function (l) { var e = empById(l.emp) || {}; return [e.staffId, e.name, typeById(l.type).name, l.from, l.to, Number(l.days) || 0]; }))];
    },
    'dash-overdue': function () {
      var t = todayISO();
      return ['Overdue lesson notes', [['Employee ID', 'Name', 'Week starting', 'Due', 'Days late']].concat(dashData().overdue.map(function (n) { var e = empById(n.emp) || {}; return [e.staffId, e.name, n.week, n.due, diffDays(n.due, t)]; }))];
    },
    'dash-over': function () {
      var d = dashData();
      return ['Over leave limit', [['Employee ID', 'Name', 'Leave type', 'Used', 'Limit', 'Over by']].concat(d.over.map(function (o) { var e = empById(o.emp) || {}; return [e.staffId, e.name, o.type.name, o.used, o.type.limit, o.used - o.type.limit]; }))];
    }
  };

  /* ---------- modal + toast ---------- */
  var dlg = null, dlgSubmit = null;
  function modal(title, body, onSubmit, opts) {
    opts = opts || {};
    closeModal();
    dlg = document.createElement('dialog');
    dlg.className = 'modal' + (opts.wide ? ' modal--wide' : '');
    dlg.setAttribute('aria-labelledby', 'modal-title');
    dlg.innerHTML = '<form data-form="modal" novalidate><h2 class="serif" id="modal-title">' + title + '</h2>' + body +
      '<p class="err" role="alert" hidden></p><div class="modal__btns">' +
      (opts.extra || '') +
      '<button type="button" class="btn" data-act="modal-close">Cancel</button>' +
      '<button type="submit" class="btn ' + (opts.danger ? 'btn--danger' : 'btn--primary') + '">' + (opts.ok || 'Save') + '</button></div></form>';
    document.body.appendChild(dlg);
    dlgSubmit = onSubmit;
    dlg.addEventListener('close', function () { if (dlg) { dlg.remove(); dlg = null; } });
    dlg.showModal();
    var first = dlg.querySelector('input:not([type=hidden]):not([disabled]), select, textarea');
    if (first) first.focus();
    if (opts.onOpen) opts.onOpen(dlg.querySelector('form'));
  }
  function closeModal() { if (dlg) { var d = dlg; dlg = null; d.close(); d.remove(); } }
  function formError(form, msg) { var e = form.querySelector('.err'); if (e) { e.textContent = msg; e.hidden = !msg; } }
  var toastTimer;
  function toast(msg, bad) {
    var t = document.getElementById('toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg; t.className = 'toast is-on' + (bad ? ' toast--bad' : '');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.className = 'toast'; }, bad ? 6000 : 2600);
  }
  function confirmBox(title, text, ok, fn, danger) {
    modal(title, '<p>' + text + '</p>', function () { fn(); }, { ok: ok, danger: danger !== false });
  }

  /* ---------- backup / restore ---------- */
  function downloadText(name, text) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  }
  function doBackup() {
    db.meta.lastBackup = new Date().toISOString();
    Secure.seal(db).then(function (rec) {
      downloadText('phss-staff-backup-' + todayISO() + '.phss', JSON.stringify(rec));
      commit('Backup downloaded. Keep it on a pen drive or in Google Drive.');
    }, function () { toast('Could not make the backup.', true); });
  }
  function restoreStart() {
    modal('Restore from a backup',
      '<p class="muted">This replaces <b>all</b> the online records with the ones in the backup, on every computer. The login and password stay the same.</p>' +
      '<label class="field">Backup file<input name="file" type="file" accept=".phss,.json,application/json" required></label>' +
      '<label class="field">Password of that backup<input name="pass" type="password" autocomplete="off" required></label>',
      function (d, form) {
        var f = form.querySelector('input[type=file]').files[0];
        if (!f) return 'Choose the backup file.';
        if (!d.pass) return 'Enter the backup\'s password.';
        return f.text().then(function (text) { return Secure.readBackup(text, d.pass); }).then(function (data) {
          replaceAll(data, 'Backup restored');
        }).catch(function (err) {
          return err && err.message === 'wrong-password' ? 'That password does not open this backup.' : 'This file is not a PHSS Staff Records backup.';
        });
      }, { ok: 'Restore', danger: true });
  }
  function replaceAll(data, what) {
    if (!data || !Array.isArray(data.employees)) throw new Error('not-a-backup');
    var last = db.meta.lastBackup;
    db = upgrade(data); db.meta.lastBackup = db.meta.lastBackup || last;
    closeModal(); ui = freshUi(); ui.page = 'set';
    commit(what + ': ' + plural(db.employees.length, 'employee') + '.');
  }
  /* ---------- sample data (for trying the site) ----------
     Made-up records dated around today, so every page and warning has something to show. */
  function sampleData() {
    var seed = 20261205;
    function rnd() { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }
    var keep = db.settings, d = blank(); d.settings = keep; d.school = db.school; d.meta.sample = true; d.meta.lastBackup = new Date().toISOString();
    var t = todayISO();
    var people = [
      ['HM01', 'K. Rajendran', 'Headmaster', '', 'Male', '9443012345', '2009-06-01', false],
      ['PG01', 'S. Meenakshi', 'PG Assistant', 'Mathematics', 'Female', '9443023456', '2012-07-02', true],
      ['PG02', 'R. Senthil Kumar', 'PG Assistant', 'Physics', 'Male', '9443034567', '2014-06-16', true],
      ['PG03', 'A. Fathima', 'PG Assistant', 'Chemistry', 'Female', '9443045678', '2016-06-13', true],
      ['PG04', 'M. Karthikeyan', 'PG Assistant', 'Computer Science', 'Male', '9443056789', '2018-06-04', true],
      ['BT01', 'P. Lakshmi', 'BT Assistant', 'Tamil', 'Female', '9443067890', '2011-06-06', true],
      ['BT02', 'J. Arokia Raj', 'BT Assistant', 'English', 'Male', '9443078901', '2015-06-15', true],
      ['BT03', 'V. Saranya', 'BT Assistant', 'Science', 'Female', '9443089012', '2019-07-01', true],
      ['BT04', 'N. Murugan', 'BT Assistant', 'Social Science', 'Male', '9443090123', '2013-06-10', true],
      ['PET1', 'G. Prabhu', 'Physical Education Teacher', 'Physical Education', 'Male', '9443101234', '2017-06-12', false],
      ['JA01', 'T. Revathi', 'Junior Assistant', '', 'Female', '9443112345', '2020-01-20', false],
      ['BT05', 'C. Selvi', 'BT Assistant', 'Mathematics', 'Female', '9443123456', '2008-06-02', true]
    ];
    d.employees = people.map(function (p, i) {
      return { id: 'smp' + i, staffId: p[0], name: p[1], designation: p[2], subject: p[3], gender: p[4], phone: p[5], joined: p[6], nol: p[7], left: i === 11 };
    });
    var E = d.employees, staff = E.filter(function (e) { return !e.left; });
    db = d; // so the leave-day counting below uses these settings

    // Leave: past, today, upcoming, an overlapping pair, and one person over the Casual Leave limit.
    function leave(e, type, from, to, reason, extra) {
      var l = { id: uid(), emp: E[e].id, type: type, from: from, to: to, days: countDays(from, to), reason: reason, orderNo: 'Rc.No.' + (100 + d.leaves.length) + '/' + t.slice(0, 4), sanctionedBy: 'Headmaster', created: new Date().toISOString() };
      Object.assign(l, extra || {}); d.leaves.push(l); return l;
    }
    function wd(n) { var x = t, k = 0, step = n < 0 ? -1 : 1; while (k < Math.abs(n)) { x = addDays(x, step); if (dow(x) !== 0) k++; } return x; }
    var hasCL = S().leaveTypes.some(function (x) { return x.id === 'CL'; }), CL = hasCL ? 'CL' : S().leaveTypes[0].id;
    var ML = S().leaveTypes.some(function (x) { return x.id === 'ML'; }) ? 'ML' : CL;
    var RH = S().leaveTypes.some(function (x) { return x.id === 'RH'; }) ? 'RH' : CL;
    leave(2, CL, wd(-1), wd(1), 'Family function');                                // on leave today
    leave(7, ML, wd(-3), wd(2), 'Fever, medical certificate attached');            // on leave today
    leave(5, CL, wd(4), wd(5), 'Brother\'s wedding');                              // upcoming
    leave(9, RH, wd(9), wd(9), 'Restricted holiday');                              // upcoming
    leave(3, CL, wd(15), wd(17), 'Native place visit');                            // upcoming
    leave(1, CL, wd(-30), wd(-29), 'Personal work');
    leave(1, CL, wd(-12), wd(-12), 'Bank work');
    var a = leave(4, CL, wd(-20), wd(-17), 'Travel');                               // overlapping pair
    leave(4, CL, wd(-18), wd(-18), 'Personal work', { reason: 'Personal work (entered twice by mistake)' });
    var y0 = yearStartISO(leaveYearOf(t)), from = addDays(y0, 20);                  // over the CL limit
    if (from >= wd(-40)) from = wd(-60);
    leave(8, CL, from, addDays(from, 10), 'Mother unwell');
    leave(8, CL, wd(-25), wd(-22), 'Hospital visits');
    leave(10, CL, wd(-8), wd(-8), 'Personal work');
    leave(5, CL, wd(-36), wd(-30), 'Pilgrimage');                                   // close to the limit (with the upcoming 2 days)

    // Attendance for the last six weeks (not Sundays), a few people left unmarked today.
    for (var back = 42; back >= 0; back--) {
      var date = addDays(t, -back);
      if (dow(date) === 0) continue;
      var marks = {};
      staff.forEach(function (e, i) {
        if (d.leaves.some(function (l) { return l.emp === e.id && l.from <= date && date <= l.to; })) return;
        if (back === 0 && i % 4 === 3) return;
        var r = rnd(), lateish = e.id === 'smp6' ? 0.16 : 0.03;
        marks[e.id] = r < 0.04 ? 'A' : r < 0.04 + lateish ? 'L' : r < 0.07 + lateish ? 'H' : r < 0.10 + lateish ? 'OD' : 'P';
      });
      if (Object.keys(marks).length) d.attendance[date] = marks;
    }

    // Notes of Lesson for the last five weeks, this week and next week.
    var thisWeek = mondayOf(t);
    staff.filter(function (e) { return e.nol; }).forEach(function (e, i) {
      for (var w = 5; w >= -1; w--) {
        var week = addDays(thisWeek, -7 * w), due = nolDue(week), n = { id: uid(), emp: e.id, week: week, due: due, submitted: '', checked: false, checkedOn: '' };
        var r = rnd();
        if (w === -1) { }                                                                    // next week: pending
        else if (w === 0) { if (r < 0.5 && due <= t) n.submitted = due; }                  // this week
        else if (w === 1 && (i === 2 || i === 6)) { }                                       // last week: overdue
        else { n.submitted = r < 0.75 ? addDays(due, -1) : addDays(due, 1 + Math.floor(r * 4)); }
        if (n.submitted && w >= 2 && rnd() < 0.85) { n.checked = true; n.checkedOn = addDays(n.submitted, 2); }
        d.nol.push(n);
      }
    });

    d.remarks = [
      { id: uid(), emp: 'smp1', date: addDays(t, -40), text: 'Excellent Std XII board results in Mathematics: 18 centums. Recommended for the district best-teacher list.' },
      { id: uid(), emp: 'smp6', date: addDays(t, -9), text: 'Late several times this month. Spoke to him; bus timing changed. Review again next month.' },
      { id: uid(), emp: 'smp4', date: addDays(t, -21), text: 'Set up the new computer lab and trained other staff on EMIS entry.' },
      { id: uid(), emp: 'smp9', date: addDays(t, -5), text: 'Zonal sports meet: team won the kabaddi trophy.' },
      { id: uid(), emp: 'smp8', date: addDays(t, -2), text: 'Has used more Casual Leave than allowed because of mother\'s illness. Advised to apply for Earned Leave next time.' }
    ];
    return d;
  }

  function upgrade(d) {
    var b = blank();
    d.settings = Object.assign({}, b.settings, d.settings || {});
    d.meta = Object.assign({}, b.meta, d.meta || {});
    ['employees', 'leaves', 'nol', 'remarks'].forEach(function (k) { if (!Array.isArray(d[k])) d[k] = []; });
    if (!d.attendance || typeof d.attendance !== 'object') d.attendance = {};
    if (!d.school) d.school = b.school;
    return d;
  }

  /* ---------- actions ---------- */
  var ACT = {
    go: function (p) { ui.page = p; ui.q = ''; render(); },
    lock: function () { lock(''); },
    reload: function () { location.reload(); },
    theme: function (id) { setTheme(id); render(); },
    'import-old': function () {
      modal('Bring over the records from this computer', '<p class="muted">Enter the password those records were locked with (the one used on the old offline version). They replace the online records.</p>' +
        '<label class="field">Old password<input name="pass" type="password" autocomplete="off" required></label>', function (d) {
          if (!d.pass) return 'Enter the old password.';
          return Secure.readBackup(oldLocal, d.pass).then(function (data) { replaceAll(data, 'Brought over'); },
            function () { return 'That password does not open the records on this computer.'; });
        }, { ok: 'Bring them over', danger: true });
    },
    'att-today': function () { ui.page = 'att'; ui.att.tab = 'day'; ui.att.date = todayISO(); render(); },
    xlsx: function (kind) {
      var x = XL[kind](); if (!x) return;
      Xlsx.download(x[0].replace(/[\\\/:*?"<>|]/g, '-') + '.xlsx', x[0], x[1]);
    },
    print: function () { window.print(); },
    backup: doBackup,
    'restore-start': restoreStart,

    'emp-add': function () {
      modal('Add employee', empForm(), function (d) {
        var v = readEmp(d); if (typeof v === 'string') return v;
        v.id = uid(); db.employees.push(v); closeModal(); commit('Added ' + v.name);
      }, { wide: true });
    },
    'emp-edit': function (id) {
      var e = empById(id);
      modal('Edit ' + esc(e.name), empForm(e), function (d) {
        var v = readEmp(d, id); if (typeof v === 'string') return v;
        Object.assign(e, v); closeModal(); commit('Saved ' + e.name);
      }, { wide: true, extra: '<button type="button" class="btn btn--danger-ghost" data-act="emp-del" data-arg="' + id + '">Delete</button>' });
    },
    'emp-del': function (id) {
      var e = empById(id);
      var n = { leave: 0, nol: 0, rem: 0, att: 0 };
      db.leaves.forEach(function (l) { if (l.emp === id) n.leave++; });
      db.nol.forEach(function (x) { if (x.emp === id) n.nol++; });
      db.remarks.forEach(function (x) { if (x.emp === id) n.rem++; });
      Object.keys(db.attendance).forEach(function (d) { if (db.attendance[d][id]) n.att++; });
      confirmBox('Delete ' + esc(e.name) + '?',
        'This also deletes their ' + plural(n.att, 'attendance mark') + ', ' + plural(n.leave, 'leave record') + ', ' + plural(n.nol, 'lesson-note entry', 'lesson-note entries') + ' and ' + plural(n.rem, 'remark') + '. ' +
        'If they have left the school, set <b>Status: Left the school</b> instead to keep their records.', 'Delete for good', function () {
          db.employees = db.employees.filter(function (x) { return x.id !== id; });
          db.leaves = db.leaves.filter(function (x) { return x.emp !== id; });
          db.nol = db.nol.filter(function (x) { return x.emp !== id; });
          db.remarks = db.remarks.filter(function (x) { return x.emp !== id; });
          Object.keys(db.attendance).forEach(function (d) { delete db.attendance[d][id]; });
          closeModal(); commit('Deleted ' + e.name);
        });
    },

    'att-tab': function (t) { ui.att.tab = t; render(); },
    'att-day': function (n) { ui.att.date = n === '0' ? todayISO() : addDays(ui.att.date, +n); render(); },
    'att-month': function (n) {
      var y = +ui.att.month.slice(0, 4), m = +ui.att.month.slice(5, 7) + (+n);
      if (m < 1) { m = 12; y--; } if (m > 12) { m = 1; y++; }
      ui.att.month = y + '-' + p2(m); render();
    },
    mark: function (arg) {
      var p = arg.split(':'), d = ui.att.date;
      var day = db.attendance[d] || (db.attendance[d] = {});
      if (day[p[0]] === p[1]) delete day[p[0]]; else day[p[0]] = p[1];
      if (!Object.keys(day).length) delete db.attendance[d];
      commit();
    },
    'mark-rest': function () {
      var d = ui.att.date, day = db.attendance[d] || (db.attendance[d] = {}), n = 0;
      working().forEach(function (e) { if (!day[e.id] && !leaveFor(e.id, d)) { day[e.id] = 'P'; n++; } });
      var onLeave = working().filter(function (e) { return !day[e.id]; }).length;
      commit(plural(n, 'employee') + ' marked Present' + (onLeave ? '. ' + onLeave + ' on leave left unmarked.' : '.'));
    },

    'leave-tab': function (t) { ui.leave.tab = t; render(); },
    'leave-add': function () { leaveModal(null); },
    'leave-edit': function (id) { leaveModal(db.leaves.find(function (l) { return l.id === id; })); },
    'leave-del': function (id) {
      var l = db.leaves.find(function (x) { return x.id === id; });
      confirmBox('Delete this leave record?', esc(empName(l.emp)) + ': ' + esc(typeById(l.type).name) + ', ' + fmt(l.from) + ' to ' + fmt(l.to) + '.', 'Delete', function () {
        db.leaves = db.leaves.filter(function (x) { return x.id !== id; }); closeModal(); commit('Leave record deleted');
      });
    },

    'nol-week': function (n) { ui.nol.week = addDays(ui.nol.week, +n); render(); },
    'nol-week-add': function () {
      var w = ui.nol.week, have = {}, n = 0;
      db.nol.forEach(function (x) { if (x.week === w) have[x.emp] = 1; });
      working().filter(function (e) { return e.nol && !have[e.id]; }).forEach(function (e) {
        db.nol.push({ id: uid(), emp: e.id, week: w, due: nolDue(w), submitted: '', checked: false, checkedOn: '' }); n++;
      });
      commit('Added the week of ' + fmt(w) + ' for ' + plural(n, 'teacher'));
    },
    'nol-add': function () { nolModal(null); },
    'nol-edit': function (id) { nolModal(db.nol.find(function (x) { return x.id === id; })); },
    'nol-submit': function (id) { var n = db.nol.find(function (x) { return x.id === id; }); n.submitted = todayISO(); commit('Marked submitted today'); },
    'nol-del': function (id) {
      var n = db.nol.find(function (x) { return x.id === id; });
      confirmBox('Delete this entry?', esc(empName(n.emp)) + ', week of ' + fmt(n.week) + '.', 'Delete', function () {
        db.nol = db.nol.filter(function (x) { return x.id !== id; }); closeModal(); commit('Entry deleted');
      });
    },

    'rem-add': function () {
      modal('Add remark', remForm(), function (d) {
        if (!d.emp) return 'Choose the employee.'; if (!(d.text || '').trim()) return 'Write the remark.';
        db.remarks.push({ id: uid(), emp: d.emp, date: d.date || todayISO(), text: d.text.trim() }); closeModal(); commit('Remark saved');
      });
    },
    'rem-edit': function (id) {
      var r = db.remarks.find(function (x) { return x.id === id; });
      modal('Edit remark', remForm(r), function (d) {
        if (!d.emp) return 'Choose the employee.'; if (!(d.text || '').trim()) return 'Write the remark.';
        r.emp = d.emp; r.date = d.date || r.date; r.text = d.text.trim(); closeModal(); commit('Remark saved');
      });
    },
    'rem-del': function (id) {
      confirmBox('Delete this remark?', 'It cannot be brought back, except from a backup.', 'Delete', function () {
        db.remarks = db.remarks.filter(function (x) { return x.id !== id; }); closeModal(); commit('Remark deleted');
      });
    },

    'lt-add': function () {
      var i = 1; while (S().leaveTypes.some(function (t) { return t.id === 'NEW' + i; })) i++;
      S().leaveTypes.push({ id: 'NEW' + i, name: 'New leave type', limit: 0 }); commit();
    },
    'lt-del': function (i) { S().leaveTypes.splice(+i, 1); commit('Leave type removed'); },
    erase: function () {
      modal('Delete all records?', '<p>This deletes every employee, attendance mark, leave record, lesson note and remark, on every computer. It cannot be undone, except from a backup file.</p>' +
        '<label class="field">Type <b>DELETE</b> to confirm<input name="word" autocomplete="off"></label>', function (d) {
          if ((d.word || '').trim().toUpperCase() !== 'DELETE') return 'Type DELETE to confirm.';
          var keep = { school: db.school, settings: db.settings };
          db = blank(); db.school = keep.school; db.settings = keep.settings;
          closeModal(); ui = freshUi(); commit('All records deleted.');
        }, { ok: 'Delete everything', danger: true });
    },
    forgot: function () {
      modal('Forgot the password?', '<p>The records are locked with the password, so <b>nobody can open them without it</b>, and it cannot be reset from here.</p>' +
        '<p>If you have a backup file and remember <i>its</i> password, the person who looks after the Supabase project can clear the staff records (steps are in <code>management/README.md</code>). Then create a new login here and restore the backup.</p>',
        function () { closeModal(); }, { ok: 'OK' });
    },
    'sample-load': function () {
      var empty = !db.employees.length && !db.leaves.length && !db.nol.length && !db.remarks.length;
      function go() { var d = sampleData(); db = d; closeModal(); ui = freshUi(); commit('Sample data loaded. Look around every page.'); }
      if (empty) return go();
      confirmBox('Load sample data?', 'This <b>replaces all the current records</b> with made-up ones, on every computer. Download a backup first if you need the current records.', 'Replace with sample data', go);
    },
    'sample-clear': function () {
      confirmBox('Remove sample data?', 'This empties the records so you can start entering real ones. Your settings (leave types, limits, school name) stay.', 'Remove sample data', function () {
        var keep = { school: db.school, settings: db.settings };
        db = blank(); db.school = keep.school; db.settings = keep.settings;
        closeModal(); ui = freshUi(); commit('Sample data removed.');
      });
    },
    'modal-close': closeModal
  };

  function leaveModal(l) {
    var id = l ? l.id : null;
    modal(l ? 'Edit leave' : 'Record leave', leaveForm(l), function (d, form) {
      var v = readLeave(d, id); if (typeof v === 'string') return v;
      var probs = leaveProblems(v);
      if (probs.length && form.getAttribute('data-ack') !== '1') {
        showLeaveWarnings(form, id);
        form.setAttribute('data-ack', '1');
        form.querySelector('button[type=submit]').textContent = 'Save anyway';
        return '';
      }
      if (l) Object.assign(l, v); else { v.id = uid(); v.created = new Date().toISOString(); db.leaves.push(v); }
      ui.leave.year = leaveYearOf(v.from);
      closeModal(); commit((l ? 'Saved' : 'Recorded') + ' ' + typeById(v.type).name + ' for ' + empName(v.emp) + (probs.length ? ' (with warnings)' : ''));
    }, {
      wide: true,
      onOpen: function (form) {
        var touched = l && l.days !== countDays(l.from, l.to);
        form.addEventListener('input', function (ev) {
          var n = ev.target.name;
          if (n === 'days') touched = true;
          if ((n === 'from' || n === 'to') && !touched) {
            if (n === 'from' && form.to.value < form.from.value) form.to.value = form.from.value;
            form.days.value = countDays(form.from.value, form.to.value) || '';
          }
          form.removeAttribute('data-ack');
          form.querySelector('button[type=submit]').textContent = 'Save';
          showLeaveWarnings(form, id);
        });
        form.addEventListener('change', function () { showLeaveWarnings(form, id); });
        showLeaveWarnings(form, id);
      }
    });
  }
  function nolModal(n) {
    modal(n ? 'Edit Notes of Lesson' : 'Add Notes of Lesson', nolForm(n), function (d) {
      if (!d.emp) return 'Choose the employee.';
      if (!d.week || !d.due) return 'Enter the week and the due date.';
      var week = mondayOf(d.week);
      if (db.nol.some(function (x) { return x !== n && x.emp === d.emp && x.week === week; })) return 'There is already an entry for this employee and week.';
      var v = { emp: d.emp, week: week, due: d.due, submitted: d.submitted || '', checked: !!d.checkedOn, checkedOn: d.checkedOn || '' };
      if (v.checked && !v.submitted) return 'Enter the date submitted before marking it checked.';
      if (n) Object.assign(n, v); else { v.id = uid(); db.nol.push(v); }
      closeModal(); commit('Saved');
    }, {
      onOpen: function (form) {
        form.week.addEventListener('change', function () { if (form.week.value) { form.week.value = mondayOf(form.week.value); form.due.value = nolDue(form.week.value); } });
      }
    });
  }

  /* ---------- events ---------- */
  document.addEventListener('click', function (ev) {
    var t = ev.target.closest('[data-act]');
    if (!t || t.disabled) return;
    if (t.type === 'checkbox') return; // handled on change
    var fn = ACT[t.getAttribute('data-act')];
    if (fn) { ev.preventDefault(); fn(t.getAttribute('data-arg')); }
  });
  document.addEventListener('change', function (ev) {
    var t = ev.target;
    if (t.getAttribute('data-act') === 'nol-check') {
      var n = db.nol.find(function (x) { return x.id === t.getAttribute('data-arg'); });
      n.checked = t.checked; n.checkedOn = t.checked ? todayISO() : '';
      commit(t.checked ? 'Marked checked by HM' : 'Check removed'); return;
    }
    var f = t.getAttribute('data-f');
    if (f && t.tagName === 'SELECT' || (f && t.type === 'date') || (f && t.type === 'month')) { setFilter(f, t.value); return; }
    var lt = t.getAttribute('data-lt');
    if (lt) {
      var p = lt.split(':'), ty = S().leaveTypes[+p[0]];
      if (p[1] === 'id') {
        var code = t.value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (!code) { toast('The code cannot be empty.', true); render(); return; }
        if (S().leaveTypes.some(function (x, i) { return i !== +p[0] && x.id === code; })) { toast('Another type already uses ' + code + '.', true); render(); return; }
        ty.id = code;
      } else if (p[1] === 'name') { ty.name = t.value.trim() || ty.name; }
      else { ty.limit = Math.max(0, Number(t.value) || 0); }
      commit('Leave types saved'); return;
    }
    var set = t.getAttribute('data-set');
    if (set) {
      if (set === 'school') db.school = t.value.trim() || db.school;
      else if (set === 'skipSundays') S().skipSundays = t.checked;
      else S()[set] = Number(t.value);
      if (set === 'yearStart') ui.leave.year = null;
      commit('Settings saved');
    }
  });
  document.addEventListener('input', function (ev) {
    var t = ev.target, f = t.getAttribute('data-f');
    if (f && t.type === 'search') setFilter(f, t.value);
  });
  function setFilter(path, value) {
    if (path === 'q') ui.q = value;
    else {
      var p = path.split('.');
      if (path === 'leave.year') value = Number(value);
      if (path === 'nol.week') value = value ? mondayOf(value) : mondayOf(todayISO());
      if ((path === 'att.date' || path === 'att.month') && !value) return;
      ui[p[0]][p[1]] = value;
    }
    render();
  }
  document.addEventListener('submit', function (ev) {
    var form = ev.target, kind = form.getAttribute('data-form');
    if (!kind) return;
    ev.preventDefault();
    var d = Object.fromEntries(new FormData(form).entries());
    if (kind === 'modal') {
      if (!dlgSubmit) return;
      var btn = form.querySelector('button[type=submit]');
      var r = dlgSubmit(d, form);
      if (r && typeof r.then === 'function') {
        btn.disabled = true;
        r.then(function (msg) { btn.disabled = false; if (typeof msg === 'string') formError(form, msg); }, function () { btn.disabled = false; formError(form, 'Something went wrong. Please try again.'); });
      } else if (typeof r === 'string') formError(form, r);
      return;
    }
    if (kind === 'setup') {
      var user = (d.user || '').trim().toLowerCase();
      if (!/^[a-z0-9._-]{3,30}$/.test(user)) return formError(form, 'Use 3–30 letters or numbers for the username.');
      if (!d.pass || d.pass.length < 8) return formError(form, 'Use at least 8 characters for the password.');
      if (d.pass !== d.again) return formError(form, 'The two passwords do not match.');
      busy(form, true); formError(form, '');
      Secure.signInSecret(user, d.pass).then(function (secret) { return StaffCloud.create(user, secret); }).then(function () {
        return Secure.start(d.pass);
      }).then(function () {
        account = user; remember(user);
        db = blank(); version = 0; phase = 'open'; lastActive = Date.now(); dirty = true;
        return flush();
      }).then(function () { render(); toast('Ready. Add your staff in Employees.'); }, function (err) {
        busy(form, false); formError(form, err.message || 'Could not set up.');
        if (err.code === 'taken') { phase = 'login'; render(); }
      });
      return;
    }
    if (kind === 'login') {
      var u = (d.user || '').trim().toLowerCase();
      if (!u || !d.pass) return formError(form, 'Enter the username and password.');
      busy(form, true); formError(form, '');
      Secure.signInSecret(u, d.pass).then(function (secret) { return StaffCloud.signIn(u, secret); }).then(function () {
        return StaffCloud.load();
      }).then(function (row) {
        if (!row) return Secure.start(d.pass).then(function () { db = blank(); version = 0; dirty = true; return flush(); });
        return Secure.unlock(d.pass, row.vault).then(function (data) { db = upgrade(data); version = row.version; });
      }).then(function () {
        account = u; remember(u); lockNote = ''; phase = 'open'; lastActive = Date.now(); setSync('saved'); render();
      }, function (err) {
        StaffCloud.signOut(); Secure.forget(); db = null;
        busy(form, false);
        formError(form, err.message === 'wrong-password' ? 'Signed in, but this password does not open the records. Was it changed on another computer?' : (err.message || 'Could not sign in.'));
        var pw = form.querySelector('input[name=pass]'); pw.value = ''; pw.focus();
      });
      return;
    }
    if (kind === 'password') {
      if (!d.next || d.next.length < 8) return toast('Use at least 8 characters for the new password.', true);
      if (d.next !== d.again) return toast('The two new passwords do not match.', true);
      var btn = form.querySelector('button[type=submit]'); btn.disabled = true;
      var old = null, rekeyed = false;
      Secure.signInSecret(account, d.current).then(function (secret) { return StaffCloud.signIn(account, secret); }).catch(function (err) {
        if (err.code === 'bad-login') err.message = 'The current password is not right.'; throw err;
      }).then(flush).then(function () {
        old = Secure.snapshot();
        return Secure.start(d.next).then(function () { return Secure.seal(db); }).then(function (rec) { return StaffCloud.save(rec, version); }).then(function (v) {
          version = v; rekeyed = true;
          return Secure.signInSecret(account, d.next).then(StaffCloud.changeSecret);
        }).catch(function (err) {
          // Put the records back under the old password so the login and the records still match.
          Secure.restore(old);
          if (!rekeyed) throw err;
          return Secure.seal(db).then(function (rec) { return StaffCloud.save(rec, version); }).then(function (v2) { version = v2; throw err; });
        });
      }).then(function () {
        form.reset(); btn.disabled = false;
        toast('Password changed. Download a new backup: old backup files keep the old password.');
      }, function (err) {
        btn.disabled = false;
        toast(err && err.message ? err.message : 'Could not change the password.', true);
      });
    }
  });
  function busy(form, on) { var b = form.querySelector('button[type=submit]'); if (b) { b.disabled = on; b.setAttribute('aria-busy', on); } }

  function remember(u) { try { localStorage.setItem('phss-mgmt-user', u); } catch (e) {} }

  /* ---------- start ---------- */
  function fail(html) { phase = 'problem'; problem = html; render(); }
  if (!Secure.supported()) { fail('<p>This browser cannot keep the records safely. Please use a current version of Chrome, Edge or Firefox.</p>'); return; }
  if (!StaffCloud.configured()) { fail('<p>The Supabase project is not connected. Fill in <code>js/config.js</code> (the same settings the library uses).</p>'); return; }
  render();
  StaffCloud.init().then(function () {
    StaffCloud.school().then(function (r) {
      if (r && r.school) { school.nameTa = r.school.nameTa || school.nameTa; school.nameEn = r.school.nameEn || school.nameEn; }
      if (r && r.photo) school.photo = r.photo;
      if (phase !== 'open') render();
    });
    Secure.readOldLocal().then(function (rec) { oldLocal = rec; });
    return StaffCloud.isSetUp();
  }).then(function (yes) { phase = yes ? 'login' : 'setup'; render(); }, function (err) {
    if (err && err.code === 'no-schema') fail('<p><b>The staff tables are not in Supabase yet.</b></p><p>In the Supabase project open <b>SQL Editor › New query</b>, paste all of <code>supabase/management-schema.sql</code> and click <b>Run</b>. Then try again.</p>');
    else fail('<p>' + esc(err && err.message || 'Could not connect.') + '</p>');
  });
})();
