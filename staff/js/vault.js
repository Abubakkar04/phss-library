/* PHSS Staff Records — encrypted storage on this computer only.
   The records are kept in this browser's IndexedDB, encrypted with AES-GCM.
   The key comes from the management password (PBKDF2, SHA-256), so without the
   password the stored records cannot be read. Nothing is ever sent over the network. */
(function () {
  'use strict';

  var DB_NAME = 'phss-staff-records', STORE = 'vault', KEY = 'main', ITER = 310000;
  var enc = new TextEncoder(), dec = new TextDecoder();

  function idb() {
    return new Promise(function (resolve, reject) {
      var r = indexedDB.open(DB_NAME, 1);
      r.onupgradeneeded = function () { r.result.createObjectStore(STORE); };
      r.onsuccess = function () { resolve(r.result); };
      r.onerror = function () { reject(r.error); };
    });
  }
  function tx(mode, fn) {
    return idb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var t = db.transaction(STORE, mode), req = fn(t.objectStore(STORE));
        t.oncomplete = function () { db.close(); resolve(req && req.result); };
        t.onerror = t.onabort = function () { db.close(); reject(t.error); };
      });
    });
  }
  function readRecord() { return tx('readonly', function (s) { return s.get(KEY); }); }
  function writeRecord(rec) { return tx('readwrite', function (s) { return s.put(rec, KEY); }); }
  function eraseRecord() { return tx('readwrite', function (s) { return s.delete(KEY); }); }

  function b64(buf) { var s = '', b = new Uint8Array(buf); for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s); }
  function unb64(str) { var s = atob(str), b = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; }
  function random(n) { return crypto.getRandomValues(new Uint8Array(n)); }

  function deriveKey(password, salt, iter) {
    return crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']).then(function (base) {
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

  /* The unlocked session: key and salt live only in memory until lock(). */
  var session = null;

  var Vault = {
    supported: function () { return !!(window.indexedDB && window.crypto && crypto.subtle); },
    exists: function () { return readRecord().then(function (r) { return !!r; }); },
    isOpen: function () { return !!session; },

    /* First run: choose the password and store the first (empty) records. */
    create: function (password, data) {
      var salt = random(16);
      return deriveKey(password, salt, ITER).then(function (key) {
        session = { key: key, salt: salt, iter: ITER };
        return Vault.save(data);
      });
    },
    /* Resolves with the records, or rejects with 'wrong-password'. */
    unlock: function (password) {
      return readRecord().then(function (rec) {
        if (!rec) throw new Error('no-records');
        var salt = unb64(rec.salt);
        return deriveKey(password, salt, rec.iter).then(function (key) {
          return open(key, rec).then(function (data) {
            session = { key: key, salt: salt, iter: rec.iter };
            return data;
          }, function () { throw new Error('wrong-password'); });
        });
      });
    },
    lock: function () { session = null; },
    save: function (data) {
      if (!session) return Promise.reject(new Error('locked'));
      return seal(session.key, session.salt, session.iter, data).then(writeRecord);
    },
    changePassword: function (current, next, data) {
      return Vault.unlock(current).then(function () {
        var salt = random(16);
        return deriveKey(next, salt, ITER).then(function (key) {
          session = { key: key, salt: salt, iter: ITER };
          return Vault.save(data);
        });
      });
    },
    /* A backup is the same sealed record, as a file. It opens with the password in use when it was made. */
    backup: function (data) {
      if (!session) return Promise.reject(new Error('locked'));
      return seal(session.key, session.salt, session.iter, data).then(function (rec) { return JSON.stringify(rec); });
    },
    readBackup: function (text, password) {
      var rec;
      try { rec = JSON.parse(text); } catch (e) { return Promise.reject(new Error('not-a-backup')); }
      if (!rec || rec.app !== 'phss-staff-records' || !rec.data) return Promise.reject(new Error('not-a-backup'));
      return deriveKey(password, unb64(rec.salt), rec.iter).then(function (key) {
        return open(key, rec).catch(function () { throw new Error('wrong-password'); });
      });
    },
    erase: function () { session = null; return eraseRecord(); },
    persist: function () { try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {} }
  };

  window.Vault = Vault;
})();
