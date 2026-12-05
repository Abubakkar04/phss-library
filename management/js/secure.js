/* PHSS Staff Records — encryption, done entirely in the browser.
   The management password never leaves this computer:
   - Supabase gets a sign-in password DERIVED from it (PBKDF2), which cannot be turned back into it.
   - The records are encrypted (AES-256-GCM) with a separate key, also derived from it, before upload.
   So the database only ever holds encrypted records that nobody can read without the password. */
(function () {
  'use strict';

  var ITER = 310000;
  var enc = new TextEncoder(), dec = new TextDecoder();

  function b64(buf) { var s = '', b = new Uint8Array(buf); for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s); }
  function unb64(str) { var s = atob(str), b = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; }
  function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }
  function random(n) { return crypto.getRandomValues(new Uint8Array(n)); }
  function baseKey(password) { return crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey', 'deriveBits']); }

  function deriveKey(password, salt, iter) {
    return baseKey(password).then(function (base) {
      return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    });
  }
  function seal(key, salt, iter, obj) {
    var iv = random(12);
    return crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, enc.encode(JSON.stringify(obj))).then(function (ct) {
      return { app: 'phss-staff-records', v: 1, salt: b64(salt), iter: iter, iv: b64(iv), data: b64(ct), savedAt: new Date().toISOString() };
    });
  }
  function open(key, rec) {
    return crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(rec.iv) }, key, unb64(rec.data)).then(function (pt) { return JSON.parse(dec.decode(pt)); });
  }

  /* The open session: the key lives only in memory until forget(). */
  var session = null;

  var Secure = {
    supported: function () { return !!(window.crypto && crypto.subtle && window.TextEncoder); },
    isOpen: function () { return !!session; },

    /* The password Supabase sees: derived from the real one with a fixed, per-username salt. */
    signInSecret: function (username, password) {
      return baseKey(password).then(function (base) {
        return crypto.subtle.deriveBits({ name: 'PBKDF2', salt: enc.encode('phss-staff-signin:' + username.toLowerCase()), iterations: ITER, hash: 'SHA-256' }, base, 256);
      }).then(hex);
    },
    /* New records key (first set-up or a password change). */
    start: function (password) {
      var salt = random(16);
      return deriveKey(password, salt, ITER).then(function (key) { session = { key: key, salt: salt, iter: ITER }; });
    },
    /* Opens an encrypted record and keeps its key for saving. Rejects with 'wrong-password'. */
    unlock: function (password, rec) {
      var salt = unb64(rec.salt);
      return deriveKey(password, salt, rec.iter).then(function (key) {
        return open(key, rec).then(function (data) { session = { key: key, salt: salt, iter: rec.iter }; return data; },
          function () { throw new Error('wrong-password'); });
      });
    },
    /* Opens a newer copy of the records with the key already in memory (fails if the password was changed elsewhere). */
    readCurrent: function (rec) {
      if (!session) return Promise.reject(new Error('locked'));
      if (rec.salt !== b64(session.salt)) return Promise.reject(new Error('rekeyed'));
      return open(session.key, rec);
    },
    forget: function () { session = null; },
    /* Keeps the current key aside, to put it back if a password change fails half-way. */
    snapshot: function () { return session; },
    restore: function (s) { session = s; },
    seal: function (data) {
      if (!session) return Promise.reject(new Error('locked'));
      return seal(session.key, session.salt, session.iter, data);
    },
    /* Backup files are the same encrypted record. They open with the password in use when made. */
    readBackup: function (text, password) {
      var rec;
      try { rec = typeof text === 'string' ? JSON.parse(text) : text; } catch (e) { return Promise.reject(new Error('not-a-backup')); }
      if (!rec || rec.app !== 'phss-staff-records' || !rec.data) return Promise.reject(new Error('not-a-backup'));
      return deriveKey(password, unb64(rec.salt), rec.iter).then(function (key) {
        return open(key, rec).catch(function () { throw new Error('wrong-password'); });
      });
    },
    /* Records kept on this computer by the earlier, offline version (browser storage). */
    readOldLocal: function () {
      return new Promise(function (resolve) {
        if (!window.indexedDB) return resolve(null);
        var r;
        try { r = indexedDB.open('phss-staff-records'); } catch (e) { return resolve(null); }
        r.onupgradeneeded = function () { r.transaction.abort(); resolve(null); };
        r.onerror = function () { resolve(null); };
        r.onsuccess = function () {
          var db = r.result;
          if (!db.objectStoreNames.contains('vault')) { db.close(); return resolve(null); }
          var g = db.transaction('vault').objectStore('vault').get('main');
          g.onsuccess = function () { db.close(); resolve(g.result || null); };
          g.onerror = function () { db.close(); resolve(null); };
        };
      });
    }
  };

  window.Secure = Secure;
})();
