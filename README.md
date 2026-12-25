# PLV Admin Dashboard

One admin page for PLV — Performance Lab Volleyball Academy. English by default, Arabic optional (right-to-left).
لوحة تحكم الأدمن لموقع PLV: إنجليزي أساسًا، والعربي اختياري.

| Section | With the website admin actions | Without them (read-only) |
|---|---|---|
| Overview | Key numbers (registrations this week, reviews waiting, unanswered bot questions…), what needs attention, server health | Public numbers and server health |
| Registrations | List by branch, position and follow-up filters, search, masked mobiles with "Show" per row + WhatsApp, email status per registration, manual follow-up (status + note), CSV export of full numbers (asks the password again), notification emails (read-only) | Layout and live branches |
| Website Content | Edit the words of every page, one page at a time (Texts, English + Arabic, website default shown), which links show in the top menu (Menu), branches (Areas), contact & social links (Contact) and, for the owner, which built-in logo the website shows (Logo) | Live branches and contact links |
| Coaches & Gallery | Edit every coach field and every photo, publish / hide, show on Home | Published coaches and photos |
| Feedback | Every review: publish / hide, show on Home, order, follow-up status, admin notes, mobile "Show" | Reviews that are live |
| Users (owner) | Staff accounts with Hidden / View / Edit per section, full-mobile and export rights (off by default), temporary passwords shown once, disable / re-enable, and the admin log (who did what). Staff sign in with a username; first sign-in forces a new password | Registration server (users and permissions) |
| Chatbot | Full control: questions & answers, unanswered questions, conversations, test registrations, batch test, bot name, CSV, and a test chat that runs the website's own bot files on your unsaved draft | — |

Sign-in: the password goes to the registration server's `login`, which returns a signed token (8 hours) used for the
registration, content and feedback servers. Only the token is kept (for the open tab, with "Keep me signed in"); the
password is never stored. The chatbot server still checks the password itself, so after a refresh the Chatbot section
asks for it once.

## Structure
```
index.html              page markup only
css/styles.css          layout, components, forms
css/chat.css            the test chat (same look as the website chat)
js/guard.js             clickjacking guard (plain script, runs first): the page stays hidden inside a frame
js/app.js               entry point: wires the components
js/config.js            public settings (server links, contact, where the bot files are)
js/i18n.js              English / Arabic
js/state.js             shared state + event bus
js/core/                DOM helpers (text only, never innerHTML), safe storage, toast / banner / password dialog,
                        CSV (cells starting with = + - @ are neutralised)
js/services/api.js      requests to the servers (password, errors)
js/services/data.js     chatbot: load / edit / save (draft, conflict check)
js/services/admin.js    website admin: registrations, content, feedback (memory only, never stored)
js/services/perms.js    what the signed-in user may see / edit (the scripts enforce it)
js/services/siteTexts.js the website's editable-text list and default wording, read as text (never run)
js/services/public.js   website data read like the website reads it, plus health checks
js/services/admin.js    website admin actions: registrations (+ follow-up), content tabs, feedback
js/services/siteTexts.js the website's list of editable texts, their page, and default wording (read as text)
js/bot/runtime.js       imports the website's bot (engine.js, texts.js) — never copied here
js/components/          one file per part of the page (tabEditor.js = the editor for a content sheet tab)
assets/favicon.png
```
No build step and no dependencies: plain HTML, CSS and ES modules. Every CSS / JS reference carries `?v=N`; raise it
on all files together after a change so browsers reload them.

## Run locally
ES modules need a web server:
```sh
python3 -m http.server 8000
# open http://localhost:8000
```

## Security
- The page holds no secret. The server links in `js/config.js` are public by design.
- Every admin action sends the password, and the server checks it. After 10 wrong passwords admin actions are locked for 15 minutes.
- The password is never stored. "Keep me signed in" keeps only the signed token, for the open tab (sessionStorage).
- Registrations, mobiles and reviews are never written to browser storage. Mobiles are masked; "Show" reveals one row and is logged on the server.
- A Content-Security-Policy allows only this site's files, the website's bot folder, requests to the PLV servers, and reading two website files (the editable-text list and its default wording).
- Text from the sheets is always inserted as text, never as HTML.
- There is no button to delete the conversation log; it is managed in the sheet.
- The page asks search engines not to index it.
