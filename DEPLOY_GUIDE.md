# StudyPulse — Beginner guide: from zero to a live website

Follow the steps in order. Every command goes into the **terminal** (in VS Code: menu *Terminal → New Terminal*). Copy one line, paste it, press **Enter**, and wait until it finishes before the next one.
Written for **Windows**. On Mac the commands are the same.

Total time: about 45–60 minutes. Everything is free.

---

## PART 1 — Install 3 programs (once)

1. **Node.js** — go to https://nodejs.org, download the **LTS** version, install with all default options.
2. **Git** — go to https://git-scm.com/download/win, install with all default options.
3. **VS Code** — go to https://code.visualstudio.com, install.

Restart your computer once. Then open VS Code → *Terminal → New Terminal* and check:

```
node -v
git --version
```
Both should show a version number. If one says "not recognized", restart the computer and try again.

## PART 2 — Open the project and try it

1. Unzip `StudyPulse_v1.4.zip`. You get a folder called `studypulse`. Move it somewhere easy, for example `C:\Projects\studypulse`.
2. In VS Code: *File → Open Folder* → choose `studypulse`.
3. Open a terminal (*Terminal → New Terminal*) and run:

```
npm install
npm run dev
```
4. Open the address it shows (usually http://localhost:5173) in your browser. You will see StudyPulse in **demo mode** (data stays only in your browser). 
5. Stop it with **Ctrl + C** in the terminal.

## PART 3 — Create the database (Supabase)

1. Go to https://supabase.com → **Sign up** (use GitHub or email).
2. Click **New project**. Name: `studypulse`. Choose a **database password** and **save it somewhere**. Pick the region closest to you (for India: *Mumbai* or *Singapore*). Click **Create** and wait ~2 minutes.
3. Left menu → **SQL Editor** → **New query**.
4. In VS Code open the file `supabase/schema.sql`, press **Ctrl + A**, **Ctrl + C**. Paste into the Supabase editor (**Ctrl + V**) and click **Run**. It should say *Success*. (You only need to do this once; running it again later is safe.)
5. Left menu → **Project Settings** (gear) → **API**. Keep this page open. You need:
   - **Project URL** (looks like `https://abcdxyz.supabase.co`)
   - **anon public** key (a long text). ⚠️ Never use the `service_role` key.

## PART 4 — Connect the project to Supabase

1. In VS Code, in the left file list, find `.env.example`. Right-click → **Copy**, then right-click in empty space → **Paste**, and rename the copy to exactly `.env`.
2. Open `.env` and fill in:

```
VITE_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=your-long-anon-key
```
Save (**Ctrl + S**).
3. Run `npm run dev` again. Now you see a **Sign up** screen. Create an account with your email. 
4. In Supabase go to **Authentication → Providers → Email**. For testing you may turn **Confirm email** off, otherwise check your inbox for the confirmation mail. Then sign in.

If sign-up works and your data is still there after you log out and in, the database is connected. ✅ Stop with **Ctrl + C**.

## PART 5 — Turn on the AI (Study Pilote)

1. Get a free Gemini key: https://aistudio.google.com/apikey → **Create API key** → copy it.
2. In the VS Code terminal run these one by one:

```
npx supabase login
```
(a browser opens — allow it)

```
npx supabase link --project-ref YOUR-PROJECT-REF
```
`YOUR-PROJECT-REF` is the part of your URL before `.supabase.co` (for `https://abcdxyz.supabase.co` it is `abcdxyz`). If it asks for the database password, type the one you saved.

```
npx supabase functions deploy ai-assistant
```

```
npx supabase secrets set GEMINI_API_KEY=PASTE-YOUR-KEY-HERE
```
3. Run `npm run dev`, open **Study Pilote** and send "hello". It should answer with real AI.

## PART 6 — Put the code on GitHub

1. Go to https://github.com → sign up → click **+** (top right) → **New repository**. Name: `studypulse`. Choose **Private** (or Public). Do **not** tick "Add a README". Click **Create repository**.
2. In the VS Code terminal run (replace the two values with your own name and email once):

```
git config --global user.name "Your Name"
git config --global user.email "you@example.com"
```
3. Then run these one by one (replace `YOUR-USERNAME`):

```
git init
git add .
git commit -m "StudyPulse v1.4"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/studypulse.git
git push -u origin main
```
A browser window asks you to sign in to GitHub — allow it.
4. Refresh the GitHub page. You should see your files. 
✅ Check that **`.env` is NOT there** (it is blocked on purpose). If you ever see it, stop and tell me.

## PART 7 — Make it live (Vercel)

1. Go to https://vercel.com → **Sign Up** → **Continue with GitHub**.
2. Click **Add New… → Project** → find `studypulse` → **Import**.
3. Framework shows **Vite** automatically. Leave Build Command and Output Directory as they are.
4. Open **Environment Variables** and add two (names must be exact):

| Name | Value |
|---|---|
| `VITE_SUPABASE_URL` | your Project URL |
| `VITE_SUPABASE_ANON_KEY` | your anon key |

5. Click **Deploy**. After ~1 minute you get a link like `https://studypulse-xxxx.vercel.app`. 

## PART 8 — Tell Supabase your live address (important!)

Without this, login emails and sign-in can fail on the live site.

1. Supabase → **Authentication → URL Configuration**.
2. **Site URL**: your Vercel link (`https://studypulse-xxxx.vercel.app`).
3. **Redirect URLs** → Add: `https://studypulse-xxxx.vercel.app/**` and `http://localhost:5173/**`. Save.
4. Open your live link, sign up / sign in, try Tasks, Exams, Flashcards and Study Pilote. 🎉

## PART 9 — Install on your phone

- **Android (Chrome):** open the link → menu ⋮ → **Install app**.
- **iPhone (Safari):** open the link → Share button → **Add to Home Screen**.
Or in StudyPulse: *Settings → Preferences → Install as an app*.

## PART 10 — Updating later

Every time you change something (or I give you new files), copy them into the folder, then:

```
git add .
git commit -m "Update"
git push
```
Vercel deploys again automatically in about a minute. If the update contains a new `supabase/schema.sql` or AI function change, also run schema.sql in Supabase and `npx supabase functions deploy ai-assistant`.

## If something goes wrong

| Problem | Fix |
|---|---|
| `npm` / `node` not recognized | Restart the computer; reinstall Node.js. |
| Page is blank after deploy | In Vercel check both environment variables exist, then *Deployments → ⋯ → Redeploy*. |
| "Invalid API key" / can't sign in | You pasted the wrong key. Use the **anon public** key, no spaces or quotes. |
| Confirmation email doesn't come | Check spam. For testing turn **Confirm email** off in Supabase. |
| Study Pilote says AI is not available | Repeat Part 5 (deploy function + set secret). Check that `GEMINI_API_KEY` is correct. |
| `git push` is rejected | Make sure the GitHub repo is empty (no README) and the `remote add` link has your real username. |
| Notifications don't show | Settings → Notifications → Turn on, and allow notifications in the browser. They work while the app is open. |

Stuck? Copy the **exact red error text** and send it to me.
