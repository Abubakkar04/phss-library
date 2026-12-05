/* PHSS Library — Supabase connection.
   Only used when js/config.js has a Supabase URL and key. */
window.Cloud = (function () {
  'use strict';

  var LIB_URL = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.2/dist/umd/supabase.js';
  var sb = null, cfg = null;

  function loadLib() {
    return new Promise(function (resolve, reject) {
      if (window.supabase && window.supabase.createClient) return resolve();
      var s = document.createElement('script');
      s.src = LIB_URL;
      s.onload = function () { resolve(); };
      s.onerror = function () { reject(new Error('Could not load the Supabase library. Check the internet connection and reload.')); };
      document.head.appendChild(s);
    });
  }
  function q(p) { return p.then(function (r) { if (r.error) throw friendly(r.error); return r.data; }); }
  function friendly(err) {
    var m = (err && (err.message || err.error_description || err.msg)) || String(err);
    if (/Failed to fetch|NetworkError|Load failed/i.test(m)) m = 'Could not reach the library database. Check the internet connection.';
    else if (/LOANS_NO_COPY_LEFT|loans_one_open_per_book/.test(m)) m = 'Someone else has just lent the last copy of this book.';
    else if (/BOOKS_STOCK_BELOW_OUT/.test(m)) m = 'More copies of this book are out with students than that. Take some back first.';
    else if (/publisher|stock/.test(m) && /column|schema cache/i.test(m)) m = 'The library database needs a small update for Publisher and Copies. In Supabase open SQL Editor, paste all of supabase/schema.sql again and click Run.';
    else if (/books_slot_key/.test(m)) m = 'Someone else has just put a book in that slot.';
    else if (/JWT|not authorized|permission denied|row-level security/i.test(m)) m = 'You do not have permission to do that. Try signing in again.';
    var e = new Error(m); e.original = err;
    var raw = (err && (err.message || err.error_description || err.msg)) || '';
    if (raw && raw !== m) e.detail = raw + (err && err.code ? ' (' + err.code + ')' : '');
    return e;
  }
  function email(username) {
    var u = String(username || '').trim().toLowerCase();
    return u.indexOf('@') >= 0 ? u : u + '@' + cfg.emailDomain;
  }
  function tempClient() {
    return window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'phss-temp-' + Math.random().toString(36).slice(2) }
    });
  }
  function confirmEmailError() {
    return new Error('Supabase is asking for email confirmation. In your Supabase project open Authentication › Sign In / Providers › Email, turn off "Confirm email", save, and try again.');
  }

  /* ---------- row mapping ---------- */
  var toRow = {
    book: function (b) { return { id: b.id, title: b.title, author: b.author || '', publisher: b.publisher || '', stock: Math.max(1, parseInt(b.stock, 10) || 1), rate: Number(b.rate) || 0, bought: b.bought || '', cover: b.cover, slot: b.slot, added: b.added || '' }; },
    loan: function (l) { return { id: l.id, book_id: l.bookId, student: l.student, cls: l.cls || '', issued: l.issued, due: l.due, returned: l.returned || null, issued_by: l.issuedBy || '', returned_by: l.returnedBy || null }; },
    event: function (e) { return { id: e.id, at: e.at, type: e.type, book_id: e.bookId || null, title: e.title || '', slot: e.slot || '', student: e.student || '', cls: e.cls || '', by_name: e.by || '', from_slot: e.from || null }; }
  };
  var fromRow = {
    book: function (r) { return { id: r.id, title: r.title, author: r.author, publisher: r.publisher || '', stock: Math.max(1, parseInt(r.stock, 10) || 1), rate: Number(r.rate) || 0, bought: r.bought, cover: r.cover, slot: r.slot, added: r.added }; },
    loan: function (r) { return { id: r.id, bookId: r.book_id, student: r.student, cls: r.cls, issued: r.issued, due: r.due, returned: r.returned, issuedBy: r.issued_by, returnedBy: r.returned_by }; },
    event: function (r) { var e = { id: r.id, at: r.at, type: r.type, bookId: r.book_id, title: r.title, slot: r.slot, student: r.student, cls: r.cls, by: r.by_name }; if (r.from_slot) e.from = r.from_slot; return e; },
    profile: function (r) { return { id: r.id, username: r.username, name: r.name, role: r.role, mustChange: r.must_change }; }
  };

  function all(table) {
    var out = [];
    function page(from) {
      return q(sb.from(table).select('*').order('id').range(from, from + 999)).then(function (rows) {
        out = out.concat(rows);
        return rows.length === 1000 ? page(from + 1000) : out;
      });
    }
    return page(0);
  }

  function libraryFromRow(r) {
    var school = Object.assign({}, r.school || {});
    school.photo = r.photo || null;
    return { school: school, layout: r.layout, settings: r.settings, demo: !!r.demo };
  }

  return {
    toRow: toRow,
    init: function (config) {
      cfg = config;
      return loadLib().then(function () {
        sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'phss-supabase-auth' } });
        return q(sb.auth.getSession());
      }).then(function (d) { return d && d.session ? d.session.user.id : null; });
    },
    onSignedOut: function (cb) {
      sb.auth.onAuthStateChange(function (event) { if (event === 'SIGNED_OUT') cb(); });
    },
    isSetUp: function () { return q(sb.rpc('library_is_set_up')); },
    loadPublic: function () { return q(sb.from('library').select('*').eq('id', 1).single()).then(libraryFromRow); },
    loadAll: function () {
      return Promise.all([
        q(sb.from('library').select('*').eq('id', 1).single()),
        all('profiles'), all('books'), all('loans'), all('events')
      ]).then(function (r) {
        var lib = libraryFromRow(r[0]);
        return {
          school: lib.school, layout: lib.layout, settings: lib.settings, demo: lib.demo,
          users: r[1].map(fromRow.profile), books: r[2].map(fromRow.book), loans: r[3].map(fromRow.loan), events: r[4].map(fromRow.event)
        };
      });
    },

    /* ---------- accounts ---------- */
    signIn: function (username, password) {
      return sb.auth.signInWithPassword({ email: email(username), password: password }).then(function (r) {
        if (r.error) {
          if (/invalid login credentials|invalid_credentials/i.test(r.error.message || r.error.code || '')) return null;
          if (/email not confirmed/i.test(r.error.message || '')) throw confirmEmailError();
          throw friendly(r.error);
        }
        return r.data.user.id;
      });
    },
    signOut: function () { return sb.auth.signOut().catch(function () {}); },
    setupFirstAdmin: function (username, name, password) {
      return sb.auth.signUp({ email: email(username), password: password }).then(function (r) {
        if (r.error && !/already registered|already exists/i.test(r.error.message || '')) throw friendly(r.error);
        if (r.data && r.data.session) return r.data.session.user.id;
        // Already registered (or confirmation pending): try signing in with the same details.
        return sb.auth.signInWithPassword({ email: email(username), password: password }).then(function (s) {
          if (s.error) {
            if (/email not confirmed/i.test(s.error.message || '') || (!r.error && r.data && r.data.user)) throw confirmEmailError();
            throw new Error('That username is already used with a different password.');
          }
          return s.data.user.id;
        });
      }).then(function (uid) {
        return q(sb.rpc('claim_first_admin', { p_username: username.trim().toLowerCase(), p_name: name })).then(function () { return uid; });
      });
    },
    createUser: function (username, password) {
      return tempClient().auth.signUp({ email: email(username), password: password }).then(function (r) {
        if (r.error) {
          if (/already registered|already exists/i.test(r.error.message || '')) throw new Error('That username is taken.');
          throw friendly(r.error);
        }
        if (!r.data.user || (r.data.user.identities && r.data.user.identities.length === 0)) throw new Error('That username is taken.');
        if (!r.data.session) throw confirmEmailError();
        return r.data.user.id;
      });
    },
    checkPassword: function (username, password) {
      return tempClient().auth.signInWithPassword({ email: email(username), password: password }).then(function (r) { return !r.error; });
    },
    updateOwnPassword: function (password) {
      return q(sb.auth.updateUser({ password: password })).then(function () { return q(sb.rpc('mark_password_changed')); });
    },
    adminSetPassword: function (userId, password) { return q(sb.rpc('admin_set_password', { p_user: userId, p_password: password })); },
    adminDeleteUser: function (userId) { return q(sb.rpc('admin_delete_user', { p_user: userId })); },
    addProfile: function (p) { return q(sb.from('profiles').insert({ id: p.id, username: p.username, name: p.name, role: p.role, must_change: true })); },
    setRole: function (userId, role) { return q(sb.from('profiles').update({ role: role }).eq('id', userId)); },

    /* ---------- data ---------- */
    insert: function (table, row) { return q(sb.from(table).insert(row)); },
    update: function (table, id, patch) { return q(sb.from(table).update(patch).eq('id', id)); },
    remove: function (table, id) { return q(sb.from(table).delete().eq('id', id)); },
    updateLibrary: function (patch) { patch.updated_at = new Date().toISOString(); return q(sb.from('library').update(patch).eq('id', 1)); },
    replaceAll: function (books, loans, events, demo) {
      return q(sb.rpc('replace_library_data', { p_books: books.map(toRow.book), p_loans: loans.map(toRow.loan), p_events: events.map(toRow.event), p_demo: !!demo }));
    },

    /* ---------- live updates ---------- */
    subscribe: function (cb) {
      return sb.channel('phss-library-live').on('postgres_changes', { event: '*', schema: 'public' }, function () { cb(); }).subscribe();
    },
    unsubscribe: function (ch) { if (ch) sb.removeChannel(ch); }
  };
})();
