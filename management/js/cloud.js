/* PHSS Staff Records — Supabase connection (same project as the library, separate tables).
   Uses the Project URL and key from ../js/config.js. Only encrypted records are sent. */
window.StaffCloud = (function () {
  'use strict';

  var LIB_URL = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.2/dist/umd/supabase.js';
  var sb = null, cfg = window.PHSS_CONFIG || {};

  function loadLib() {
    return new Promise(function (resolve, reject) {
      if (window.supabase && window.supabase.createClient) return resolve();
      var s = document.createElement('script');
      s.src = LIB_URL;
      s.onload = function () { resolve(); };
      s.onerror = function () { reject(new Error('Could not reach the internet to load the database connection. Check the connection and reload.')); };
      document.head.appendChild(s);
    });
  }
  function q(p) { return p.then(function (r) { if (r.error) throw friendly(r.error); return r.data; }); }
  function friendly(err) {
    var raw = (err && (err.message || err.error_description || err.msg)) || String(err);
    var e = new Error(raw);
    if (/STAFF_CONFLICT/.test(raw)) e.code = 'conflict';
    else if (/Failed to fetch|NetworkError|Load failed|network/i.test(raw)) { e.code = 'offline'; e.message = 'Could not reach the database. Check the internet connection.'; }
    else if (/Invalid login credentials/i.test(raw)) { e.code = 'bad-login'; e.message = 'The username or password is not right.'; }
    else if (/Could not find the function|does not exist|schema cache/i.test(raw)) { e.code = 'no-schema'; e.message = 'The staff tables are not set up in Supabase yet.'; }
    else if (/already set up/i.test(raw)) { e.code = 'taken'; e.message = 'Staff records were already set up by someone else. Sign in instead.'; }
    else if (/already registered|already been registered/i.test(raw)) { e.code = 'user-exists'; e.message = 'That username is already used. Choose another.'; }
    else if (/JWT|not allowed|permission denied|row-level security/i.test(raw)) { e.code = 'denied'; e.message = 'Not allowed. Sign in again.'; }
    return e;
  }
  /* Management logins use their own e-mail form so they never clash with library usernames. No e-mails are sent. */
  function email(username) { return 'mgmt-' + String(username).trim().toLowerCase() + '@' + (cfg.emailDomain || 'phss.local'); }

  return {
    configured: function () { return !!(cfg.supabaseUrl && cfg.supabaseKey); },
    init: function () {
      return loadLib().then(function () {
        sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, {
          // Kept in memory only: closing or reloading the page signs out.
          auth: { persistSession: false, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'phss-mgmt-auth' }
        });
      });
    },
    school: function () {
      return q(sb.from('library').select('school, photo').eq('id', 1).maybeSingle()).catch(function () { return null; });
    },
    isSetUp: function () { return q(sb.rpc('staff_is_set_up')); },
    create: function (username, secret) {
      return q(sb.auth.signUp({ email: email(username), password: secret })).then(function (d) {
        if (!d.session) return q(sb.auth.signInWithPassword({ email: email(username), password: secret }));
        return d;
      }).then(function () { return q(sb.rpc('claim_staff_manager')); });
    },
    signIn: function (username, secret) {
      return q(sb.auth.signInWithPassword({ email: email(username), password: secret })).then(function () {
        return q(sb.rpc('is_staff_manager')).then(function (ok) {
          if (!ok) { sb.auth.signOut(); var e = new Error('The username or password is not right.'); e.code = 'bad-login'; throw e; }
        });
      });
    },
    signOut: function () { return sb ? sb.auth.signOut().catch(function () {}) : Promise.resolve(); },
    changeSecret: function (secret) { return q(sb.auth.updateUser({ password: secret })); },
    load: function () { return q(sb.from('staff_vault').select('vault, version, updated_at').eq('id', 1).maybeSingle()); },
    version: function () { return q(sb.from('staff_vault').select('version').eq('id', 1).maybeSingle()).then(function (r) { return r ? r.version : 0; }); },
    save: function (vault, version) { return q(sb.rpc('save_staff_vault', { p_vault: vault, p_version: version })); }
  };
})();
