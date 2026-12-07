# Stage 3 — What I need from you (setup checklist)

Everything below is free to start. Work through it in order. Where it says **you do this**, it's because it involves your passwords or secret keys, which should never be typed into chat.

> Dashboards change their menus from time to time. If a label below doesn't match exactly, look for the closest one, or ask me.

---

## 1. Accounts to create

| Service | What it's for | Sign up at | Plan |
|---|---|---|---|
| **GitHub** | Stores the code; Vercel deploys from it | github.com | Free |
| **Supabase** | Database, logins, file storage, live updates | supabase.com → *Start your project* (sign in with GitHub) | Free |
| **Vercel** | Hosts the website | vercel.com → *Sign up* → *Continue with GitHub* | Hobby (free) |
| **Brevo** | Sends the 6-digit code emails | brevo.com | Free (300 emails/day) |

**Recommended, not required:** a domain you own (e.g. `notcooked.in`, about ₹500–900/year from any registrar). Emails sent "from" a Gmail address through Brevo often land in spam or get blocked, because Gmail's anti-spoofing rules (DMARC) don't let other services send as `@gmail.com`. A domain you own fixes that. Without one, we use a Brevo-verified sender and test delivery to real `@mace.ac.in` inboxes first.

---

## 2. Supabase project

**You do this:**
1. Supabase dashboard → **New project**.
   - Name: `notcooked`
   - Database password: click *Generate*, then **save it in your password manager**. You'll type it once when linking the project (step 5).
   - Region: **South Asia (Mumbai)**, closest to the college.
2. Wait about 2 minutes for it to finish setting up.

**Values needed** (all under **Project Settings**):

| Value | Where | Secret? | Goes into |
|---|---|---|---|
| Project URL | Project Settings → **Data API** → *Project URL* (looks like `https://abcd1234.supabase.co`) | No | `NEXT_PUBLIC_SUPABASE_URL` |
| Project ref | The `abcd1234` part of that URL | No | Tell me in chat |
| Publishable key | Project Settings → **API Keys** → *Publishable key* (`sb_publishable_…`) | No (safe in the browser; it can only do what the security rules allow) | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` |
| Secret key | Project Settings → **API Keys** → *Secret keys* → create one named `notcooked-server` (`sb_secret_…`) | **YES**: full database access | `SUPABASE_SECRET_KEY` |

If your project only shows the older names, *anon public* works as the publishable key and *service_role* as the secret key.

**You do this:** copy `NotCooked/.env.example` to `NotCooked/.env.local`, paste the three values in, save, and tell me "env done". I'll check the app connects without ever reading the secret aloud. **Don't paste the secret key into chat.**

---

## 3. Brevo (email)

**You do this:**
1. **Senders, Domains & Dedicated IPs → Senders → Add a sender.** Name: `NotCooked`. Email: the address codes should come from. Brevo emails it a confirmation link; click it.
2. If you bought a domain: **Domains → Add a domain → Authenticate**. Brevo shows 2–4 DNS records (DKIM, DMARC, Brevo code); add them at your domain registrar. This is what keeps codes out of spam.
3. **SMTP & API → SMTP tab** shows:
   - SMTP server: `smtp-relay.brevo.com`
   - Port: `587`
   - Login: something like `8a1b2c001@smtp-brevo.com`
   - Click **Generate a new SMTP key** → name it `supabase` → copy it (it's shown once).

**Where these go:** *not* into our code. You paste them into **Supabase → Authentication → Emails → SMTP Settings** (step 4). Supabase then sends every code through Brevo.

---

## 4. Supabase Auth settings

I'll walk you through these live when we get here. For reference:

| Setting | Where in Supabase | Value |
|---|---|---|
| Email sign-in | Authentication → Sign In / Providers → Email | Enabled |
| Confirm email | same page | **On** (this is what makes the 6-digit code required) |
| Email OTP length | same page | **6** |
| Email OTP expiration | same page | **600** seconds (10 minutes) |
| Custom SMTP | Authentication → Emails → SMTP Settings | Enable; host `smtp-relay.brevo.com`, port `587`, username = Brevo login, password = Brevo SMTP key, sender email = your verified Brevo sender, sender name `NotCooked` |
| Email templates | Authentication → Emails → Templates → *Confirm signup* and *Reset password* | I'll give you the exact text. It shows the code (`{{ .Token }}`) instead of a link |
| Rate limits | Authentication → Rate Limits | Raise "emails sent per hour" to about 100 (allowed once custom SMTP is on) |
| Site URL | Authentication → URL Configuration | Your Vercel URL (step 6); `http://localhost:3100` until then |
| Redirect URLs | same page | `http://localhost:3100/**` and `https://<your-vercel-url>/**` |
| Before-user-created hook | Authentication → Hooks | I create the database function; you pick it here. It blocks non-`@mace.ac.in` sign-ups even from direct API calls |

---

## 5. Letting me build the database

I'll create all tables, security rules (RLS), functions, triggers and storage buckets as migration files in `NotCooked/supabase/migrations/`. I apply them with the Supabase command-line tool from this Mac.

**You do this, in the Terminal panel:**

```bash
cd ~/usman/NotCooked && npx supabase login
```

It opens a browser window; approve it. Then tell me the **project ref**. When I link the project, it asks for the **database password** from step 2; you type it in the Terminal yourself.

(Alternative if you'd rather not use the CLI: I give you the SQL files and you paste each into **Supabase → SQL Editor → Run**.)

---

## 6. GitHub + Vercel (going live)

**You do this:**
1. Let me push the code: in the Terminal panel run `gh auth login` (GitHub CLI) and follow the prompts, **or** create an empty **private** repository named `notcooked` on github.com and send me its URL.
2. Vercel → **Add New… → Project** → import the `notcooked` repository.
3. Before clicking Deploy: **Environment Variables**. Add the same four values from `.env.local`:
   `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `NEXT_PUBLIC_ADMIN_INSTAGRAM`.
4. Deploy. Vercel gives you a URL like `notcooked.vercel.app`. Send it to me; it goes into Supabase's Site URL and Redirect URLs (step 4).
5. Optional: Vercel → Project → **Settings → Domains** to use your own domain.

---

## 7. Things only you can decide or provide

- [ ] **Your own `@mace.ac.in` email.** You sign up normally, then I make that account the first admin with one database command. There's no "make me admin" button anywhere, on purpose.
- [ ] **2–3 real `@mace.ac.in` inboxes** (yours plus a couple of friends who'll check) for the email delivery test. College mail filters are the biggest risk, so we test them first.
- [ ] **Registration approval at launch: on or off?** (Off by default. It can be switched any time in Admin → Settings.)
- [x] Instagram for Contact Admin: `thwaaahha` (already set)
- [x] Classes and subjects: you'll add these in Admin → Classes & subjects after launch.
- [x] Branch codes: CO, CS, EE, EC are pre-filled; add more in Admin → Settings → Admission numbers.

---

## Summary: what to send me in chat

1. "env done" (after filling `.env.local` yourself)
2. Supabase **project ref**
3. "logged in" (after `npx supabase login`)
4. GitHub repo URL, or "gh done"
5. Vercel URL (after the first deploy)
6. Your `@mace.ac.in` email for the admin account, and the test inboxes

**Never send:** the Supabase secret key, the database password, or the Brevo SMTP key. Those go straight into `.env.local`, Vercel, or the Supabase dashboard.
