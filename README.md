<h1 align="center">
  <img src="docs/querencia.svg" width="100%" alt="Querencia — A place for everything left unsaid." />
</h1>

<p align="center">
  <strong><a href="https://querenciaspace.vercel.app/">Visit Querencia</a></strong>
  &nbsp; · &nbsp; <a href="https://querenciaspace.vercel.app/write">Write a thought</a>
  &nbsp; · &nbsp; <a href="https://querenciaspace.vercel.app/explore">Read reflections</a>
  &nbsp; · &nbsp; <a href="CONTRIBUTING.md">Developer guide</a>
</p>

**Querencia** is a space to write anonymously, with no account or public profile. You can leave a thought in your browser, erase it, or share it with someone who might recognize the feeling.

## What it feels like to use Querencia

**Write at your own pace.** Start with a sentence and come back later. Drafts save in your browser by default. On a shared device, turn off *Save drafts on this device* before you start.

**Read on your own terms.** Browse by theme, hide an individual reflection, or [take a quiet break](https://querenciaspace.vercel.app/pause). Some sensitive reflections open behind a preview so you can decide whether to read on.

**Respond without starting a debate.** Readers can choose one of four supportive reactions. There are no public comment threads or popularity rankings.

<p align="center">
  <em>I hear you</em> &nbsp; · &nbsp; <em>You're not alone</em> &nbsp; · &nbsp; <em>Sending warmth</em> &nbsp; · &nbsp; <em>I understand</em>
</p>

## Privacy and moderation

> **Keep your deletion key.** You receive it when you submit a thought. Save it somewhere private so you can [remove your thought](https://querenciaspace.vercel.app/remove), even while it awaits review.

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
