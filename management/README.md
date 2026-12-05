# PHSS Staff Records — management only

A separate site for the school management, at the library address followed by **`/management/`**.
It looks like the PHSS Library (same header, tabs and colour themes) but shares no data or login with it,
and the library does not link to it.

## What it does

- **Employees**: ID, name, designation, subject, gender, phone, joining date, and whether they submit Notes of Lesson.
  Staff who leave are marked *Left the school*, so their records are kept.
- **Attendance**: Present, Absent, Late, Half day or On duty in one click (click again to clear), or *Mark the rest Present*.
  The **monthly register** shows every day, fills in leave from the leave records, totals each column, and prints on
  A4 landscape with signature lines.
- **Leave**: type, dates, days (counted without Sundays; change it for a half day), reason, order number and who
  sanctioned it. *Used against limit* shows each employee's days against the yearly limits. Saving warns about
  **overlapping leave** and **going over the limit**, and those entries are flagged in the list.
- **Notes of Lesson**: one entry per teacher per week with due date, date submitted and *checked by HM*.
  Status is worked out from the dates: on time, late, pending or overdue.
- **Remarks**: private management notes about an employee.
- **Dashboard**: today's attendance, who is on leave, upcoming leave (30 days), overdue lesson notes, anyone over a leave limit.
- **Excel** (.xlsx) download on every list.
- Locks itself after **10 minutes** without use. Backup file download and restore, with a reminder after 7 days.

## Setting it up (once)

It uses the **same Supabase project as the library** (the settings in `js/config.js`), in its own tables.

1. In Supabase open **SQL Editor › New query**, paste all of [`supabase/management-schema.sql`](../supabase/management-schema.sql)
   and click **Run**. It only adds new tables; the library's are not touched. Running it again is safe.
2. Open the site at `/management/`. It asks you to create the **management login** (username and password).
   Do this straight away: the first login created owns the staff records.
3. Add the staff in **Employees**.

If this computer was used with the earlier offline version (`/staff/`), **Settings › Records kept on this computer**
brings those records over (it asks for the password they were locked with).

## How the records are protected

- The records are **encrypted in the browser** with the management password (AES-256-GCM, key from PBKDF2-SHA-256,
  310,000 rounds) **before** they are sent. Supabase only stores the encrypted data, so nobody can read the staff
  records there, not even in the Supabase dashboard.
- Supabase never sees the real password either: the sign-in uses a value derived from it that cannot be turned back.
- Only the management login can fetch or change the records. Library Admins and Librarians cannot see them.
- Two computers open at once: each change is saved with a version number. If both save at the same moment, the second
  one is told, shown the latest records, and asked to make its change again, so nothing is silently overwritten.
  Changes from another computer also appear within about a minute.
- Closing or reloading the page signs out.

## If the password is forgotten

**The records cannot be opened without the password, and nobody can reset it.** Keep it written down somewhere safe.
If you have a backup file and remember *its* password, you can start again and restore it:

1. In Supabase **SQL Editor**, run:
   ```sql
   delete from public.staff_vault;
   delete from public.staff_managers;
   ```
2. In **Authentication › Users**, delete the user whose e-mail starts with `mgmt-`.
3. Open `/management/`, create a new login, then **Settings › Restore from a backup**.
