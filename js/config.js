/* PHSS Library — settings for the online (Supabase) library.

   Leave supabaseUrl and supabaseKey empty to keep the library in this browser only.
   Fill them in to save everything online, so every computer sees the same library.

   Both values are in your Supabase project under Project Settings › API (or Connect):
   - supabaseUrl: the Project URL, like https://abcdefghijklmnop.supabase.co
   - supabaseKey: the "anon public" key or the "publishable" key.
     This key is meant to be public; the database rules in supabase/schema.sql protect the data.
     NEVER put the "service_role" or "secret" key here. */
window.PHSS_CONFIG = {
  supabaseUrl: 'https://ptuixpdmmotjlhkhuoll.supabase.co',
  supabaseKey: 'sb_publishable_R7-7FAuIfsK6IRDL4FYlBQ_css3kVlG',

  // Usernames like "priya" sign in as priya@<emailDomain> behind the scenes. No emails are ever sent.
  emailDomain: 'abubakkar04.github.io'
};
