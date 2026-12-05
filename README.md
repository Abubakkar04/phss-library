# PHSS Library — Reading Room

The school library website for **Pallapatti Higher Secondary School**, built from the *Reading Room* design.

It is a static site (plain HTML, CSS and JavaScript, no build step), so it runs free on GitHub Pages.

## What it does

- **Sign in** with Admin or Librarian accounts
- **Bookcase**: Rows A–C × 5 columns × 10 places, drawn as real shelves. Click a spine to see the book
- **Lend** a book to a student (name, class, due date) and **take returns**
- **Copies**: each book has a publisher and a stock (number of copies). A book can be out with as many students as it has copies; the slot shows how many are on the shelf
- **Out with students**: every loan, most urgent first, with overdue warnings
- **History**: every lend, return, add, edit, move and removal
- **Search** by title, author, student, class or slot code
- **Export CSV** of books, loans or history
- **Admin settings**: school name and photo, loan period, shelf size, users and roles, passwords, backup and restore
- Five colour themes (Navy, Forest, Maroon, Teal, Night) and a phone layout with *Lend a book* and *Take a return* buttons

## First sign-in

| Username    | Password     | Role      |
|-------------|--------------|-----------|
| `admin`     | `admin123`   | Admin     |
| `librarian` | `library123` | Librarian |

Change both passwords straight away (Settings › Your password and Settings › Users).
The library starts with sample books. Use **Settings › Data › Start fresh** to clear them.

## Where the data lives

Books, loans, history and users are saved in the **browser's local storage on the computer you use**.
That means:

- Use the site on one main library computer and browser.
- **Download a backup** regularly (Settings › Data). Restore it to move to another computer.
- Clearing the browser's site data deletes the library, so keep backups.
- Passwords are stored as salted SHA-256 hashes. All checks happen in the browser, so these logins
  keep casual users out but are not strong security.

To share one library across several computers and phones, switch on the online library (below).

## Online library with Supabase (optional)

With Supabase connected, books, loans, history and users are stored online. Every computer and phone
that signs in sees the same library, and changes appear on the others within seconds.

1. Create a free account at [supabase.com](https://supabase.com) and a **New project**.
2. In the project, open **SQL Editor › New query**, paste all of [`supabase/schema.sql`](supabase/schema.sql), and click **Run**.
3. Open **Authentication › Sign In / Providers › Email** and turn **off** "Confirm email". Save.
   (Logins use usernames, and no emails are ever sent.)
4. Open **Project Settings › API** (or the **Connect** button) and copy the **Project URL** and the
   **anon public** / **publishable** key into `js/config.js`. Never use the `service_role` / secret key.
5. Raise the `?v=` numbers in `index.html`, commit, and push.
6. Open the site. It asks you to create the first **Admin** account. Then add librarians in Settings › Users.
7. To bring over a library kept in the browser before: sign in on that same computer and use
   **Settings › Data › Copy it to the online library**, or restore a downloaded backup there.

**Updating an existing online library:** after a new version adds database fields (such as Publisher and Copies), open
**SQL Editor › New query**, paste all of `supabase/schema.sql` again and click **Run**. It is safe to run again and keeps your books.

How it is protected: the database rules in `schema.sql` only let signed-in library users read data,
only Admins change books, shelves, settings and users, and a book can only be out with one student at a time.
Someone who signs up on their own without being added by an Admin can see nothing.

On Supabase's free plan, a project that is not used for about a week is paused; open the Supabase
dashboard to restore it. Check [supabase.com/pricing](https://supabase.com/pricing) for current limits.

## Run it locally

Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 8000
```

## Publish on GitHub Pages

Repository **Settings › Pages › Build and deployment**: Source *Deploy from a branch*, Branch `main`, folder `/ (root)`.

---

Developed by **ACS DEVELOPMENT**

## Releasing a change

After editing `css/styles.css` or any file in `js/`, raise the `?v=` number on their links in `index.html`
(for example `?v=3` → `?v=4`) so browsers load the new files instead of cached ones.
