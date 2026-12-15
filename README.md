<div align="center">

<img src="public/studypulse-logo.png" alt="StudyPulse" width="170" />

# StudyPulse

**Plan · Study · Achieve** — a study tracker with email accounts and **Study Pilote**, an AI mentor that reads your PDFs and manages your data *only with your approval*.

`React 18` · `Vite` · `Supabase (Auth + Postgres + Edge Functions)` · `PWA`

</div>

<p align="center"><img src="docs/screenshots/dashboard.jpg" alt="Dashboard" width="860" /></p>

## Features

| Area | What you get |
|---|---|
| **Accounts** | Email sign-up / sign-in / password reset. Name, college and course are asked at sign-up. Data is stored per account (row-level security), so it is still there after you log out, on any device. |
| **Dashboard** | Today's focus goal, tasks due today/overdue, habits, upcoming deadlines, weekly rhythm, skill progress and a **consistency map** with Month and Year views and day/month labels. |
| **Tasks** | List and calendar views, browse by month or all dates, priorities, subtasks, full editing. |
| **Habits** | Edit, week navigation, current and best streak, 30-day rate, "at risk" warning. |
| **Skills** | Goals, editable learning log, **weekly / monthly / yearly progress** with change vs the previous period. |
| **Exams** *(v1.4)* | Countdown cards and an **automatic daily study plan**: add the exam date and topics, and StudyPulse spreads the remaining hours over the days left (with revision days at the end) and re-balances it every day. Warns when the plan is bigger than your daily goal. One tap turns the plan into tasks. Dashboard cards show the countdown and today's plan. |
| **Reminders** *(v1.4)* | Per-task reminder (at due time … 1 day before), a daily study-plan nudge and exam reminders (7 / 3 / 1 days and on the day). Browser notification + sound + in-app alert. |
| **Do not disturb** *(v1.4)* | A master switch in the sidebar, a "do not disturb while focusing" tick-box and optional quiet hours. |
| **Flashcards & quizzes** *(v1.4)* | Ask Study Pilote for flashcards or a quiz from your PDFs, then study them with spaced repetition (Leitner boxes) or take the multiple-choice quiz with scores. You can also type your own decks (`question :: answer`). |
| **Focus room** | Any focus/break length, link **several skills and tasks** to one session, "save now", editable sessions. **Sounds** (chime, bell, beep, soft) with volume and preview. |
| **Activity** | Searchable, filterable, grouped timeline. |
| **Study Pilote (AI)** | New chat, chat history sidebar (toggle), memory shared across chats, **attach PDFs / images / long text**, multi-PDF analysis with study-time estimates, and commands to manage tasks, habits, skills, activity and focus time — **always asks permission first**. |
| **Settings** | Profile, appearance (light/dark/system), goals, AI memory, **backup & restore**, danger zone, and a **Developer** page. |
| **Look & feel** *(v1.4)* | Five accent themes (Aurora, Ocean, Emerald, Sunset, Rose) on top of light/dark, an app-style phone layout (bottom tab bar, bottom-sheet dialogs, full-screen chat) and an **Install app** button. |
| **Extras** | Installable PWA, responsive (phone → desktop), always-visible developer badge. |

<p align="center">
  <img src="docs/screenshots/study-pilote.jpg" alt="Study Pilote" width="420" />
  <img src="docs/screenshots/login.jpg" alt="Sign up" width="420" />
</p>

<p align="center">
  <img src="docs/screenshots/developer.jpg" alt="Developer page" width="420" />
  <img src="docs/screenshots/skills-dark.jpg" alt="Skills progress, dark theme" width="420" />
</p>

> **New to this?** Follow [`DEPLOY_GUIDE.md`](DEPLOY_GUIDE.md): every step from installing tools to a live website.

## Quick start (demo mode)

No backend needed — data is kept in your browser.

```bash
npm install
npm run dev        # http://localhost:5173
```

## Connect Supabase (real accounts + AI)

1. **Create a project** at [supabase.com](https://supabase.com).
2. **Database** — open *SQL Editor*, paste and run [`supabase/schema.sql`](supabase/schema.sql). It is idempotent: run it again after every update.
3. **Environment** — copy `.env.example` to `.env` and fill in the project URL and the **anon** key (Project settings → API). Never use the `service_role` key in the frontend.
4. **Auth** — Authentication → URL configuration: add your site URL (and `http://localhost:5173` for development). Keep "Confirm email" on for production.
5. **AI function** (the API key stays on the server, never in the browser):

   ```bash
   npx supabase login
   npx supabase link --project-ref <your-project-ref>
   npx supabase functions deploy ai-assistant
   npx supabase secrets set GEMINI_API_KEY=<your key>      # default provider, has a free tier
   ```

   Optional secrets: `AI_PROVIDER=openai|anthropic` with `OPENAI_API_KEY` / `ANTHROPIC_API_KEY`, `AI_MODEL=<model name>` (set this if a provider renames its models), `AI_DAILY_LIMIT=60` (messages per user per 24 h).

> **Updating from v1.3?** Re-run `supabase/schema.sql` (adds exams, decks and task reminders) and redeploy the function. Both are required for the new features.
>
> **About reminders:** they appear while StudyPulse is open in a tab or as an installed app. Alerts while the app is completely closed need a push-notification server, which is not included yet.

> Redeploy the function (`npx supabase functions deploy ai-assistant`) and re-run `schema.sql` whenever you update the project.

## Study Pilote

- **Permission first.** The AI function never changes data. It can only *propose* changes; the app shows them on an approval card and applies exactly what you tick.
- **Memory.** Facts you approve are remembered in every chat; recent lines of other chats are given as context.
- **Files.** PDFs and text files are read **in the browser** (pdf.js), so only extracted text is sent. Scanned PDFs without text are sent as page pictures. Images are shrunk before sending and are not stored. Long pasted text (over 8,000 characters) is turned into an attachment so nothing is cut off. **Limits (v1.4):** up to 20 files per message, **200 MB per file** (very long books are fine), 8 images, 20,000 typed characters. When the text of all files is larger than ~600,000 characters, the app *condenses* it evenly — it keeps the beginning of **every page**, so the whole book is still covered and nothing at the end is dropped. Condensed files are marked in the chat. Very large messages need a good connection, and Supabase Edge Functions have their own request-size limit (a few MB of text is fine).
- **Seeing your files.** Attached files show a thumbnail; click one to open a preview (pictures full size, PDFs page by page, text). Files you sent in this session can still be opened full size; after a reload a small saved thumbnail is shown ("the original file isn't stored").
- **Voice.** The microphone button types what you say (Chrome, Edge, Safari). Pick the language in Settings → Study Pilote. Chrome sends the audio to Google for recognition; StudyPulse itself records nothing.
- **Flashcards & quizzes.** Say "make flashcards from these files" or "quiz me". Study Pilote returns a deck; you decide whether to save it.
- **Study-time estimates.** With several PDFs it reports pages/words per document, an estimated time per document and in total (about 2–3 min/page of ordinary text, 4–6 for dense text, +40% for notes and revision), then converts that to days using your own pace.
- Text inside attached documents is treated as data, never as instructions.
- **Rename it** in [`src/brand.js`](src/brand.js) (`AI_NAME`).

## Backup & restore

*Settings → Account & data.* **Download backup** saves everything (tasks, habits, skills, activity, focus sessions, chats, memory) to a JSON file. **Restore backup** validates the file and replaces your data with it. The danger zone offers to download a backup before deleting everything.

## Project structure

```
├── public/                 logos, favicon, PWA icons
├── docs/screenshots/       images used in this README
├── supabase/
│   ├── schema.sql          tables, row-level security, triggers (idempotent)
│   └── functions/ai-assistant/
│       ├── handler.ts      request handling, prompts, providers (testable in Node)
│       └── index.ts        Deno entry point + Supabase wiring
├── src/
│   ├── App.jsx             shell, sidebar, routing, modals
│   ├── brand.js            app / AI name, version
│   ├── developer.js        developer name, links, stack
│   ├── components/         ui, forms, auth screen, heatmap, file preview, notification settings
│   ├── pages/              Dashboard, Tasks, Habits, Skills, Exams, Focus, Flashcards, Activity, StudyPilote, Settings
│   ├── data/               useStudyData (state + save queue), remote (Supabase), useTimer
│   └── lib/                stats, dates, ai (actions), attachments (PDF reader), backup, sessions, sample,
│                           exams (study plan), decks, reminders, prefs, sound, speech, install
└── tests/                  unit tests (store, stats, backup, AI function)
```

## Scripts

| Command | |
|---|---|
| `npm run dev` | start the dev server |
| `npm run build` | production build in `dist/` |
| `npm run preview` | serve the production build |
| `npm test` | run all unit tests |

## Deploy

Any static host works (Vercel, Netlify, Cloudflare Pages, GitHub Pages). Build command `npm run build`, output `dist`, and add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as environment variables. For single-page-app routing on Netlify/Vercel no extra rules are needed (the app has no URL routes).

## Security notes

- Row-level security on every table: users can only read and write their own rows.
- The AI function verifies the user's session, rate-limits per user, validates every attachment, and holds the provider key as a secret.
- Only the public **anon** key is used in the browser. `.env` is git-ignored.
- Backups never contain your password; restoring validates the file and creates fresh ids.

## Credits

Designed and developed by **MD FAROOQ HUSSAIN**.

> No license file is included. Add one (for example MIT) before publishing if you want others to reuse the code.
