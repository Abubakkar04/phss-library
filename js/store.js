/* PHSS Library — data store.
   Everything is kept in this browser's localStorage. Use Settings › Data to
   download a backup and restore it on another computer. */
window.Store = (function () {
  'use strict';

  var KEY = 'phss-library-v1';
  var SESSION_KEY = 'phss-session';
  var THEME_KEY = 'phss-theme';
  var COVERS = ['#7A2E2E', '#2F5D50', '#284B7A', '#8A5A12', '#5B3A6E', '#8B3F1F', '#3E4A5C', '#6E5230', '#1B5E66', '#86304A'];
  var ROW_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

  var db = null;

  /* Supabase mode is on when js/config.js has a URL and key. */
  var CFG = window.PHSS_CONFIG || {};
  var CLOUD = !!(CFG.supabaseUrl && CFG.supabaseKey && window.Cloud);
  if (CLOUD && !CFG.emailDomain) CFG.emailDomain = 'phss-library.github.io';
  var cloudUserId = null, cloudSetUp = true, live = null, pollTimer = null;
  var pending = 0, needReload = false, reloadTimer = null;
  var hooks = { change: function () {}, error: function () {} };

  /* Runs a Supabase write after the change is already shown on screen.
     If it fails, the error is reported and fresh data is loaded from Supabase. */
  function push(fn) {
    if (!CLOUD) return Promise.resolve();
    pending++;
    return Promise.resolve().then(fn).catch(function (e) {
      needReload = true;
      hooks.error(e);
    }).then(function () {
      pending--;
      if (!pending && needReload) { needReload = false; reload(); }
    });
  }
  function reload() {
    if (!CLOUD || !cloudUserId) return Promise.resolve();
    if (pending) { needReload = true; return Promise.resolve(); }
    return window.Cloud.loadAll().then(function (d) {
      if (pending) { needReload = true; return; }
      applyCloud(d);
      hooks.change();
    }).catch(function (e) { hooks.error(e); });
  }
  function scheduleReload() { clearTimeout(reloadTimer); reloadTimer = setTimeout(reload, 400); }
  function applyCloud(d) {
    var base = empty();
    db = Object.assign(base, d);
    normalise(db);
  }
  function startLive() {
    stopLive();
    try { live = window.Cloud.subscribe(scheduleReload); } catch (e) { live = null; }
    pollTimer = setInterval(function () { if (!document.hidden) reload(); }, 60000);
  }
  function stopLive() {
    if (live) { try { window.Cloud.unsubscribe(live); } catch (e) {} live = null; }
    clearInterval(pollTimer); pollTimer = null;
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden && CLOUD && cloudUserId) scheduleReload(); });

  /* ---------- helpers ---------- */
  function plural(n, w, many) { return n + ' ' + (n === 1 ? w : (many || w + 's')); }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function uid(p) { return (p || '') + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function todayISO() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function nowStamp() { var d = new Date(); return todayISO() + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function addDays(iso, n) { var d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function slotCode(row, col, place) { return row + col + '-' + pad(place); }
  function rowLetters(n) { return ROW_LETTERS.slice(0, n).split(''); }

  function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
  function hash(pw, salt) {
    var data = new TextEncoder().encode(salt + ':' + pw);
    if (window.crypto && window.crypto.subtle) {
      return window.crypto.subtle.digest('SHA-256', data).then(hex);
    }
    // Fallback for pages opened over plain http (no WebCrypto).
    var h = 0x811c9dc5;
    for (var i = 0; i < data.length; i++) { h ^= data[i]; h = Math.imul(h, 0x01000193) >>> 0; }
    return Promise.resolve('fnv' + h.toString(16));
  }
  function makeUser(username, name, role, password, mustChange) {
    var salt = uid('s');
    return hash(password, salt).then(function (h) {
      return { id: uid('u'), username: username.toLowerCase(), name: name, role: role, salt: salt, hash: h, mustChange: !!mustChange };
    });
  }

  /* ---------- shape ---------- */
  function empty() {
    return {
      version: 1,
      school: { nameTa: 'பள்ளப்பட்டி மேல்நிலைப் பள்ளி', nameEn: 'Pallapatti Higher Secondary School', subtitle: 'School Library', photo: null },
      layout: { rows: 3, cols: 5, places: 10 },
      settings: { loanDays: 14 },
      users: [],
      books: [],
      loans: [],
      events: [],
      demo: false
    };
  }

  var DEMO_BOOKS = [
    ['Thirukkural', 'Thiruvalluvar', 180, '2023-06-12'], ['Ponniyin Selvan, Vol. 1', 'Kalki Krishnamurthy', 350, '2022-07-04'], ['Wings of Fire', 'A. P. J. Abdul Kalam', 299, '2021-08-16'],
    ['Silappathikaram', 'Ilango Adigal', 220, '2020-01-20'], ['Physics, Std XII Vol. 1', 'TN Textbook Corporation', 160, '2025-06-02'], ['Chemistry, Std XI', 'TN Textbook Corporation', 150, '2025-06-02'],
    ['Mathematics, Std XII', 'TN Textbook Corporation', 170, '2025-06-02'], ['Sivagamiyin Sabatham', 'Kalki Krishnamurthy', 320, '2022-07-04'], ['Panchatantra Tales', 'Vishnu Sharma', 120, '2019-11-14'],
    ['The Discovery of India', 'Jawaharlal Nehru', 450, '2021-01-26'], ['Malgudi Days', 'R. K. Narayan', 199, '2023-02-10'], ['Ignited Minds', 'A. P. J. Abdul Kalam', 250, '2021-08-16'],
    ['Bharathiyar Kavithaigal', 'Subramania Bharati', 240, '2024-09-11'], ['Student Atlas', 'Oxford University Press', 395, '2024-06-18'], ['English Dictionary', 'Oxford University Press', 650, '2024-06-18'],
    ['Velpari', 'Su. Venkatesan', 550, '2025-01-14'], ['Kurinji Malar', 'Na. Parthasarathy', 210, '2020-08-03'], ['Biology, Std XII', 'TN Textbook Corporation', 165, '2025-06-02'],
    ['Computer Science, Std XI', 'TN Textbook Corporation', 140, '2025-06-02'], ['Tamil Ilakkiya Varalaru', 'Mu. Varadarasanar', 260, '2019-07-22'], ['Gitanjali', 'Rabindranath Tagore', 150, '2023-05-07'],
    ['My Experiments with Truth', 'M. K. Gandhi', 180, '2022-10-02'], ['Parthiban Kanavu', 'Kalki Krishnamurthy', 230, '2022-07-04'], ['History, Std XII', 'TN Textbook Corporation', 155, '2025-06-02']
  ];

  var DEMO_PUBLISHERS = { 'Kalki Krishnamurthy': 'Vanathi Pathippagam', 'A. P. J. Abdul Kalam': 'Universities Press', 'Oxford University Press': 'Oxford University Press', 'R. K. Narayan': 'Indian Thought Publications', 'Su. Venkatesan': 'Vikatan Prasuram' };

  /* Fills the bookcase with sample books, loans and history, dated around today. */
  function fillDemo(d) {
    var today = todayISO();
    d.layout = { rows: 3, cols: 5, places: 10 };
    d.books = []; d.loans = []; d.events = [];
    var tails = { A: [1, 0, 2, 0, 1], B: [0, 3, 1, 0, 0], C: [2, 1, 0, 2, 6] };
    var bySlot = {};
    var g = 0;
    ['A', 'B', 'C'].forEach(function (r, ri) {
      for (var c = 1; c <= 5; c++) {
        for (var k = 1; k <= 10; k++) {
          if (k <= 10 - tails[r][c - 1]) {
            var i = (g * 7 + ri * 3) % DEMO_BOOKS.length;
            var b = DEMO_BOOKS[i];
            var textbook = b[1] === 'TN Textbook Corporation';
            var book = { id: uid('b'), title: b[0], author: b[1], publisher: textbook ? 'Tamil Nadu Textbook and Educational Services Corporation' : (DEMO_PUBLISHERS[b[1]] || ''), stock: textbook ? 3 : 1, rate: b[2], bought: b[3], cover: COVERS[i % COVERS.length], slot: slotCode(r, c, k), added: b[3] };
            d.books.push(book); bySlot[book.slot] = book;
          }
          g++;
        }
      }
    });
    var L = [
      ['A1-03', 'K. Arun', 'XII-A', 7], ['A2-07', 'S. Divya', 'XI-B', -5], ['A3-02', 'M. Karthik', 'XII-B', 5],
      ['A4-09', 'R. Priya', 'X-A', 12], ['A5-05', 'P. Sathish', 'IX-C', -3], ['B1-01', 'V. Nandhini', 'XII-A', 9],
      ['B2-06', 'A. Mohamed Rafiq', 'XI-A', 1], ['B3-08', 'J. Kaviya', 'X-B', -8], ['B4-03', 'T. Vignesh', 'XII-C', 13],
      ['B5-10', 'G. Abinaya', 'XI-C', 6], ['C1-04', 'L. Harini', 'XII-B', 8], ['C2-02', 'S. Gokul', 'X-C', -13],
      ['C3-09', 'D. Bharath', 'IX-A', 11], ['C4-05', 'N. Swetha', 'XI-B', 4]
    ];
    L.forEach(function (l, i) {
      var book = bySlot[l[0]];
      var due = addDays(today, l[3]);
      var issued = addDays(due, -14);
      var by = i % 3 ? 'Librarian' : 'Admin';
      d.loans.push({ id: uid('l'), bookId: book.id, student: l[1], cls: l[2], issued: issued, due: due, returned: null, issuedBy: by, returnedBy: null });
      d.events.push({ id: uid('e'), at: issued + 'T' + pad(9 + (i % 6)) + ':' + (i % 2 ? '45' : '10'), type: 'lent', bookId: book.id, title: book.title, slot: book.slot, student: l[1], cls: l[2], by: by });
    });
    [['A1-06', 'S. Kavin', 'XII-A', 0, '11:20', 'Librarian'], ['C1-08', 'R. Meenakshi', 'X-B', -1, '15:40', 'Librarian'],
     ['B4-07', 'K. Surya', 'IX-B', -2, '12:10', 'Admin'], ['A3-05', 'M. Janani', 'XI-C', -4, '10:30', 'Librarian']].forEach(function (r) {
      var book = bySlot[r[0]];
      var day = addDays(today, r[3]);
      if (r[3] === 0) { var h = Math.max(0, new Date().getHours() - 1); r[4] = pad(h) + ':' + (h === 0 ? '00' : '20'); }
      d.loans.push({ id: uid('l'), bookId: book.id, student: r[1], cls: r[2], issued: addDays(day, -10), due: addDays(day, 4), returned: day, issuedBy: 'Librarian', returnedBy: r[5] });
      d.events.push({ id: uid('e'), at: day + 'T' + r[4], type: 'returned', bookId: book.id, title: book.title, slot: book.slot, student: r[1], cls: r[2], by: r[5] });
    });
    d.demo = true;
    return d;
  }

  /* ---------- persistence ---------- */
  function save() {
    if (CLOUD) return true;
    try {
      localStorage.setItem(KEY, JSON.stringify(db));
      return true;
    } catch (e) {
      throw new Error('This browser is out of storage space. Remove the school photo or download a backup and start fresh.');
    }
  }

  function init() {
    if (CLOUD) return initCloud();
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) { db = JSON.parse(raw); normalise(db); return Promise.resolve(db); }
    } catch (e) { /* fall through to a fresh library */ }
    db = fillDemo(empty());
    return Promise.all([
      makeUser('admin', 'Library Admin', 'Admin', 'admin123', true),
      makeUser('librarian', 'Librarian', 'Librarian', 'library123', true)
    ]).then(function (users) { db.users = users; save(); return db; });
  }

  function initCloud() {
    return window.Cloud.init(CFG).then(function (uid) {
      cloudUserId = uid;
      window.Cloud.onSignedOut(function () { cloudUserId = null; stopLive(); hooks.change(); });
      return window.Cloud.isSetUp();
    }).then(function (setUp) {
      cloudSetUp = setUp;
      if (cloudUserId && setUp) {
        return window.Cloud.loadAll().then(function (d) {
          applyCloud(d);
          if (!currentUser()) { cloudUserId = null; window.Cloud.signOut(); }
          else startLive();
        });
      }
      return loadPublicCloud();
    }).then(function () { return db; });
  }
  function loadPublicCloud() {
    return window.Cloud.loadPublic().then(function (lib) { applyCloud(lib); });
  }

  function normalise(d) {
    var e = empty();
    Object.keys(e).forEach(function (k) { if (d[k] === undefined) d[k] = e[k]; });
    d.school = Object.assign({}, e.school, d.school);
    d.layout = Object.assign({}, e.layout, d.layout);
    d.settings = Object.assign({}, e.settings, d.settings);
    (d.books || []).forEach(function (b) {
      if (b.publisher == null) b.publisher = '';
      b.stock = Math.max(1, parseInt(b.stock, 10) || 1);
    });
  }

  /* ---------- session ---------- */
  function currentUser() {
    if (CLOUD) return cloudUserId && db ? db.users.find(function (u) { return u.id === cloudUserId; }) || null : null;
    var id = null;
    try { id = localStorage.getItem(SESSION_KEY); } catch (e) {}
    if (!id || !db) return null;
    return db.users.find(function (u) { return u.id === id; }) || null;
  }
  function signIn(username, password) {
    if (CLOUD) {
      return window.Cloud.signIn(username, password).then(function (uid) {
        if (!uid) return null;
        cloudUserId = uid;
        return window.Cloud.loadAll().then(function (d) {
          applyCloud(d);
          var u = currentUser();
          if (!u) { cloudUserId = null; window.Cloud.signOut(); throw new Error('This account has no access to the library yet. Ask the Admin to add you.'); }
          startLive();
          return u;
        });
      });
    }
    var u = db.users.find(function (x) { return x.username === String(username || '').trim().toLowerCase(); });
    if (!u) return Promise.resolve(null);
    return hash(password, u.salt).then(function (h) {
      if (h !== u.hash) return null;
      try { localStorage.setItem(SESSION_KEY, u.id); } catch (e) {}
      return u;
    });
  }
  function signOut() {
    if (CLOUD) { cloudUserId = null; stopLive(); window.Cloud.signOut(); loadPublicCloud().then(hooks.change, function () {}); return; }
    try { localStorage.removeItem(SESSION_KEY); } catch (e) {}
  }
  function setupFirstAdmin(username, name, password) {
    username = String(username || '').trim().toLowerCase();
    if (!/^[a-z0-9._@-]{3,60}$/.test(username)) return Promise.reject(new Error('Usernames are 3 or more letters, numbers, dots, dashes or underscores.'));
    return window.Cloud.setupFirstAdmin(username, name, password).then(function (uid) {
      cloudUserId = uid; cloudSetUp = true;
      return window.Cloud.loadAll();
    }).then(function (d) { applyCloud(d); startLive(); return currentUser(); });
  }

  function getTheme() { try { return localStorage.getItem(THEME_KEY) || 'navy'; } catch (e) { return 'navy'; } }
  function setTheme(t) { try { localStorage.setItem(THEME_KEY, t); } catch (e) {} }

  /* ---------- queries ---------- */
  function rows() { return rowLetters(db.layout.rows); }
  function allSlots() {
    var out = [];
    rows().forEach(function (r) {
      for (var c = 1; c <= db.layout.cols; c++) for (var k = 1; k <= db.layout.places; k++) out.push(slotCode(r, c, k));
    });
    return out;
  }
  function parseSlot(code) {
    var m = /^([A-Z])(\d+)-(\d+)$/.exec(code || '');
    return m ? { row: m[1], col: parseInt(m[2], 10), place: parseInt(m[3], 10) } : null;
  }
  function bookAt(code) { return db.books.find(function (b) { return b.slot === code; }) || null; }
  function bookById(id) { return db.books.find(function (b) { return b.id === id; }) || null; }
  /* A book can have several copies: these are the loans still open for it, and how many copies are on the shelf. */
  function openLoans(bookId) { return db.loans.filter(function (l) { return l.bookId === bookId && !l.returned; }); }
  function copiesIn(book) { return Math.max(0, (book.stock || 1) - openLoans(book.id).length); }
  function loanById(id) { return db.loans.find(function (l) { return l.id === id; }) || null; }
  function emptySlots() {
    var used = {};
    db.books.forEach(function (b) { used[b.slot] = true; });
    return allSlots().filter(function (s) { return !used[s]; });
  }

  /* ---------- mutations ---------- */
  function log(type, book, extra, by) {
    var ev = Object.assign({ id: uid('e'), at: nowStamp(), type: type, bookId: book.id, title: book.title, slot: book.slot, student: '', cls: '', by: by }, extra || {});
    db.events.unshift(ev);
    return ev;
  }
  function pushEvent(ev) { return window.Cloud.insert('events', window.Cloud.toRow.event(ev)); }
  function addBook(data, by) {
    if (bookAt(data.slot)) throw new Error('Slot ' + data.slot + ' already has a book.');
    var book = { id: uid('b'), title: data.title, author: data.author, publisher: data.publisher || '', stock: Math.max(1, parseInt(data.stock, 10) || 1), rate: Number(data.rate) || 0, bought: data.bought || '', cover: data.cover || COVERS[db.books.length % COVERS.length], slot: data.slot, added: todayISO() };
    db.books.push(book);
    var ev = log('added', book, null, by);
    save();
    push(function () { return window.Cloud.insert('books', window.Cloud.toRow.book(book)).then(function () { return pushEvent(ev); }); });
    return book;
  }
  function updateBook(id, data, by) {
    var book = bookById(id);
    if (!book) throw new Error('Book not found.');
    if (data.slot && data.slot !== book.slot) {
      if (bookAt(data.slot)) throw new Error('Slot ' + data.slot + ' already has a book.');
    }
    if (data.stock !== undefined) {
      var out = openLoans(id).length, want = Math.max(1, parseInt(data.stock, 10) || 1);
      if (want < out) throw new Error(plural(out, 'copy', 'copies') + ' of this book ' + (out === 1 ? 'is' : 'are') + ' out with students, so keep at least ' + out + '.');
      data.stock = want;
    }
    var moved = data.slot && data.slot !== book.slot ? book.slot : null;
    ['title', 'author', 'publisher', 'stock', 'bought', 'cover', 'slot'].forEach(function (k) { if (data[k] !== undefined) book[k] = data[k]; });
    if (data.rate !== undefined) book.rate = Number(data.rate) || 0;
    var ev = log(moved ? 'moved' : 'edited', book, moved ? { from: moved } : null, by);
    save();
    var row = window.Cloud ? window.Cloud.toRow.book(book) : null;
    push(function () { return window.Cloud.update('books', book.id, row).then(function () { return pushEvent(ev); }); });
    return book;
  }
  function removeBook(id, by) {
    var book = bookById(id);
    if (!book) return;
    if (openLoans(id).length) throw new Error('A copy of this book is out with a student. Take it back before removing it.');
    var ev = log('removed', book, null, by);
    db.books = db.books.filter(function (b) { return b.id !== id; });
    save();
    push(function () { return window.Cloud.remove('books', id).then(function () { return pushEvent(ev); }); });
  }
  function lend(bookId, student, cls, due, by) {
    var book = bookById(bookId);
    if (!book) throw new Error('Book not found.');
    if (!copiesIn(book)) throw new Error((book.stock > 1 ? 'Every copy of this book is' : 'This book is') + ' already out.');
    var loan = { id: uid('l'), bookId: bookId, student: student, cls: cls, issued: todayISO(), due: due, returned: null, issuedBy: by, returnedBy: null };
    db.loans.push(loan);
    var ev = log('lent', book, { student: student, cls: cls }, by);
    save();
    push(function () { return window.Cloud.insert('loans', window.Cloud.toRow.loan(loan)).then(function () { return pushEvent(ev); }); });
    return loan;
  }
  function returnLoan(loanId, by) {
    var loan = loanById(loanId);
    if (!loan || loan.returned) return null;
    var book = bookById(loan.bookId);
    loan.returned = todayISO(); loan.returnedBy = by;
    var ev = log('returned', book, { student: loan.student, cls: loan.cls }, by);
    save();
    push(function () { return window.Cloud.update('loans', loan.id, { returned: loan.returned, returned_by: by }).then(function () { return pushEvent(ev); }); });
    return loan;
  }

  function updateSchool(data) {
    Object.assign(db.school, data); save();
    var school = { nameTa: db.school.nameTa, nameEn: db.school.nameEn, subtitle: db.school.subtitle };
    var photo = db.school.photo || null;
    push(function () { return window.Cloud.updateLibrary({ school: school, photo: photo }); });
  }
  function updateSettings(data) {
    Object.assign(db.settings, data); save();
    var settings = Object.assign({}, db.settings);
    push(function () { return window.Cloud.updateLibrary({ settings: settings }); });
  }
  function setLayout(rowsN, colsN, placesN) {
    var lost = db.books.filter(function (b) {
      var p = parseSlot(b.slot);
      return !p || ROW_LETTERS.indexOf(p.row) >= rowsN || p.col > colsN || p.place > placesN;
    });
    if (lost.length) return lost;
    db.layout = { rows: rowsN, cols: colsN, places: placesN };
    save();
    var layout = Object.assign({}, db.layout);
    push(function () { return window.Cloud.updateLibrary({ layout: layout }); });
    return [];
  }

  function addUser(username, name, role, password) {
    username = String(username || '').trim().toLowerCase();
    if (!/^[a-z0-9._-]{3,30}$/.test(username) && !(CLOUD && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(username))) return Promise.reject(new Error('Usernames are 3 to 30 letters, numbers, dots, dashes or underscores.'));
    if (db.users.some(function (u) { return u.username === username; })) return Promise.reject(new Error('That username is taken.'));
    if (CLOUD) {
      if (!password || password.length < 6) return Promise.reject(new Error('Use a starting password of at least 6 characters.'));
      return window.Cloud.createUser(username, password).then(function (id) {
        var p = { id: id, username: username, name: name || username, role: role, mustChange: true };
        return window.Cloud.addProfile(p).then(function () { db.users.push(p); return p; });
      });
    }
    return makeUser(username, name || username, role, password, true).then(function (u) { db.users.push(u); save(); return u; });
  }
  function setPassword(userId, password, mustChange) {
    var u = db.users.find(function (x) { return x.id === userId; });
    if (!u) return Promise.reject(new Error('User not found.'));
    if (CLOUD) {
      var job = userId === cloudUserId ? window.Cloud.updateOwnPassword(password) : window.Cloud.adminSetPassword(userId, password);
      return job.then(function () { u.mustChange = userId === cloudUserId ? false : true; return u; });
    }
    var salt = uid('s');
    return hash(password, salt).then(function (h) { u.salt = salt; u.hash = h; u.mustChange = !!mustChange; save(); return u; });
  }
  function checkPassword(userId, password) {
    var u = db.users.find(function (x) { return x.id === userId; });
    if (!u) return Promise.resolve(false);
    if (CLOUD) return window.Cloud.checkPassword(u.username, password);
    return hash(password, u.salt).then(function (h) { return h === u.hash; });
  }
  function removeUser(userId) {
    var u = db.users.find(function (x) { return x.id === userId; });
    if (!u) return;
    if (u.role === 'Admin' && db.users.filter(function (x) { return x.role === 'Admin'; }).length < 2) throw new Error('Keep at least one Admin.');
    if (CLOUD) return window.Cloud.adminDeleteUser(userId).then(function () { db.users = db.users.filter(function (x) { return x.id !== userId; }); });
    db.users = db.users.filter(function (x) { return x.id !== userId; });
    save();
  }
  function setRole(userId, role) {
    var u = db.users.find(function (x) { return x.id === userId; });
    if (!u) return;
    if (u.role === 'Admin' && role !== 'Admin' && db.users.filter(function (x) { return x.role === 'Admin'; }).length < 2) throw new Error('Keep at least one Admin.');
    u.role = role; save();
    push(function () { return window.Cloud.setRole(userId, role); });
  }

  function exportJSON() {
    return JSON.stringify({ app: 'phss-library', exported: new Date().toISOString(), data: db }, null, 2);
  }
  function importJSON(text) {
    var parsed = JSON.parse(text);
    var data = parsed && parsed.data ? parsed.data : parsed;
    if (!data || !Array.isArray(data.books) || !Array.isArray(data.loans) || !Array.isArray(data.events)) throw new Error('This file is not a PHSS Library backup.');
    normalise(data);
    if (CLOUD) return replaceCloud(data, true);
    // Backups from the online library have no passwords in them, so keep this browser's users.
    if (!data.users || !data.users.length || !data.users.every(function (u) { return u.hash && u.salt; })) data.users = db.users;
    db = data;
    save();
  }
  /* Online mode: replace books, loans and history, and optionally school details and shelves. */
  function replaceCloud(data, withLibrary) {
    return window.Cloud.replaceAll(data.books, data.loans, data.events, data.demo).then(function () {
      if (!withLibrary) return;
      return window.Cloud.updateLibrary({
        school: { nameTa: data.school.nameTa, nameEn: data.school.nameEn, subtitle: data.school.subtitle },
        photo: data.school.photo || null, layout: data.layout, settings: data.settings
      });
    }).then(function () { return window.Cloud.loadAll(); }).then(function (d) { applyCloud(d); });
  }
  function startFresh() {
    if (CLOUD) return replaceCloud({ books: [], loans: [], events: [], demo: false }, false);
    db.books = []; db.loans = []; db.events = []; db.demo = false; save();
  }
  function reloadDemo() {
    if (CLOUD) {
      var tmp = fillDemo(empty());
      return window.Cloud.replaceAll(tmp.books, tmp.loans, tmp.events, true)
        .then(function () { return window.Cloud.updateLibrary({ layout: tmp.layout }); })
        .then(function () { return window.Cloud.loadAll(); }).then(function (d) { applyCloud(d); });
    }
    fillDemo(db); save();
  }
  /* A library saved in this browser before Supabase was switched on. */
  function localBackup() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return null;
      var d = JSON.parse(raw);
      return d && Array.isArray(d.books) && (d.books.length || d.loans.length) ? d : null;
    } catch (e) { return null; }
  }
  function importLocal() {
    var d = localBackup();
    if (!d) return Promise.reject(new Error('There is no library saved in this browser.'));
    normalise(d);
    return replaceCloud(d, true);
  }

  return {
    COVERS: COVERS,
    mode: CLOUD ? 'cloud' : 'local',
    needsSetup: function () { return CLOUD && !cloudSetUp; },
    setupFirstAdmin: setupFirstAdmin,
    onChange: function (fn) { hooks.change = fn; },
    onError: function (fn) { hooks.error = fn; },
    reload: reload,
    hasLocalLibrary: function () { return CLOUD && !!localBackup(); },
    importLocal: importLocal,
    get db() { return db; },
    init: init, save: save,
    todayISO: todayISO, addDays: addDays, slotCode: slotCode, parseSlot: parseSlot, rows: rows, allSlots: allSlots,
    bookAt: bookAt, bookById: bookById, openLoans: openLoans, copiesIn: copiesIn, loanById: loanById, emptySlots: emptySlots,
    currentUser: currentUser, signIn: signIn, signOut: signOut, getTheme: getTheme, setTheme: setTheme,
    addBook: addBook, updateBook: updateBook, removeBook: removeBook, lend: lend, returnLoan: returnLoan,
    updateSchool: updateSchool, updateSettings: updateSettings, setLayout: setLayout,
    addUser: addUser, setPassword: setPassword, checkPassword: checkPassword, removeUser: removeUser, setRole: setRole,
    exportJSON: exportJSON, importJSON: importJSON, startFresh: startFresh, reloadDemo: reloadDemo
  };
})();
