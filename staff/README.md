# PHSS Staff Records — management only

A separate site for the school management. It is not for teachers and is not part of the library:
it shares no code, data or login with it, and the library does not link to it.

Open `staff/index.html` (on GitHub Pages: the library address followed by `/staff/`).

## What it does

- **Employees**: ID, name, designation, subject, gender, phone, joining date, and whether they submit Notes of Lesson.
  Staff who leave are marked *Left the school*, so their records are kept.
- **Attendance**: mark each person Present, Absent, Late, Half day or On duty with one click (click again to clear),
  or *Mark the rest Present*. The **monthly register** shows every day, fills in leave from the leave records,
  totals each column, and prints on A4 landscape with signature lines.
- **Leave**: type, dates, days (counted without Sundays; change it for a half day), reason, order number and
  who sanctioned it. *Used against limit* shows each employee's days against the yearly limits. Saving warns
  about **overlapping leave** and **going over the limit**, and those entries are flagged in the list.
- **Notes of Lesson**: one entry per teacher per week, with due date, date submitted and *checked by HM*.
  Status is worked out from the dates: on time, late, pending or overdue.
- **Remarks**: private management notes about an employee.
- **Dashboard**: today's attendance, who is on leave, upcoming leave (30 days), overdue lesson notes, and anyone
  over a leave limit.
- **Excel** (.xlsx) download on every list.
- **Settings**: leave types and yearly limits, when the leave year starts, when Notes of Lesson are due,
  the school name, the password, backup and restore.

## Where the records live

- Everything is kept **only in this browser on this one computer** (IndexedDB). Nothing is sent anywhere.
- The records are **encrypted with the management password** (AES-256-GCM, key from PBKDF2-SHA-256,
  310,000 rounds). Without the password they cannot be read, even from the browser's developer tools.
- **If the password is forgotten, the records cannot be opened.** Nobody can reset it. Only a backup and that
  backup's password can bring them back.
- The site **locks itself after 10 minutes** without use, and *Lock now* locks it straight away.

## Backups

- *Settings › Download backup* saves a `.phss` file, encrypted with the password in use at that time.
- A reminder appears on every page when the last backup is more than 7 days old.
- *Restore from a backup* (on the lock screen or in Settings) needs the file and its password.
  Use it to move to another computer, too.
- Clearing the browser's site data deletes the records, so keep backups on a pen drive or in Google Drive.
