<h1 align="center">
  <img src="docs/querencia.svg" width="100%" alt="Querencia — A place for everything left unsaid." />
</h1>

<p align="center">
  <strong><a href="https://querenciaspace.vercel.app/">Visit Querencia</a></strong>
  &nbsp; · &nbsp; <a href="https://querenciaspace.vercel.app/write">Write a thought</a>
  &nbsp; · &nbsp; <a href="https://querenciaspace.vercel.app/explore">Read reflections</a>
  &nbsp; · &nbsp; <a href="CONTRIBUTING.md">Developer guide</a>
</p>

**Querencia** is a space to write anonymously, without a public profile. You can leave a thought in your browser, erase it, or share it with someone who might recognize the feeling.

## What it feels like to use Querencia

**Write at your own pace.** Start with a sentence and come back later. Guest drafts save in your browser by default. Signed-in writers can save private copies across devices. On a shared device, turn off *Save drafts on this device* before you start.

**Read on your own terms.** Browse by theme, hide an individual reflection, or [take a quiet break](https://querenciaspace.vercel.app/pause). Some sensitive reflections open behind a preview so you can decide whether to read on.

**Respond without starting a debate.** Readers can choose one of four supportive reactions. There are no public comment threads or popularity rankings.

<p align="center">
  <em>I hear you</em> &nbsp; · &nbsp; <em>You're not alone</em> &nbsp; · &nbsp; <em>Sending warmth</em> &nbsp; · &nbsp; <em>I understand</em>
</p>

## Privacy and moderation

> **Posting as a guest? Keep your deletion key.** You receive it when you submit a thought. Save it somewhere private so you can [remove your thought](https://querenciaspace.vercel.app/remove), even while it awaits review.

Published reflections are public. Leave out names, contact details, and anything that could identify you or someone else. The server stores a hash of the deletion key.

Readers can report posts for review. Rule-based filters check for some harmful content in English, Hindi, and Hinglish, but they can miss context. Querencia offers peer support and cannot provide emergency care.

[Community guidelines](https://querenciaspace.vercel.app/guidelines) · [Privacy policy](https://querenciaspace.vercel.app/privacy) · [Support resources](https://querenciaspace.vercel.app/safety)

## How it works

| Layer | Technology | Responsibility |
| --- | --- | --- |
| Interface | React, TypeScript, Tailwind CSS | Writing, reading, and light and dark themes |
| Server | Next.js App Router | Submission checks, rate limits, and moderation |
| Database | Supabase PostgreSQL | Reflections, reactions, reports, and moderation history |
| Delivery | GitHub Actions, Vercel | Automated checks and deployment |

### Run locally

With Node.js 22.9+ installed, run these commands from a fresh clone.

```sh
npm ci
cp .env.example .env.local
npm run dev
```

Open [localhost:3000](http://localhost:3000). Local development uses a JSON file by default, so you can try the writing flow without a Supabase account.

See the [developer guide](CONTRIBUTING.md) for database setup, testing, and production deployment.

## Optional accounts

Guest mode works independently. Signed-in writers can manage posts in **My thoughts**, see supportive reactions, bookmark published writing, and save private draft copies. Editing or publishing a copy leaves the original intact. Guests can reuse deletion keys in the current tab under **Remove your thought**. Previously published guest posts remain separate.

### Enable sign-in on an existing deployment

1. Apply [the accounts migration](supabase/migrations/20261219020000_accounts.sql) once in Supabase SQL Editor. New installations already include it in the full schema.
2. In Supabase Authentication → URL Configuration set the site URL to `https://querenciaspace.vercel.app` and allow `https://querenciaspace.vercel.app/account`. For local testing allow `http://localhost:3000/account` on a separate development project.
3. In Authentication → Providers enable each desired provider. Register the callback shown there (`https://<project-ref>.supabase.co/auth/v1/callback`) with each OAuth app and save its credentials in Supabase. Apple requires a Services ID and periodic client secret renewal.
4. Set the two variables below in Vercel Production and redeploy. List only configured providers from `google,apple`. Use the publishable key from Supabase Settings → API Keys. Keep service keys and OAuth secrets server-side.
5. Test sign-in with two different accounts. Check that drafts, bookmarks and post controls stay separate. Test account deletion with a disposable account within ten minutes of signing in. Verify a guest can still post and remove a thought by key.

```dotenv
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
NEXT_PUBLIC_AUTH_PROVIDERS=google
```
