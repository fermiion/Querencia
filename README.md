# Querencia

A place for everything left unsaid.

An anonymous space to write reflections, share them publicly if desired, and respond with supportive reactions without popularity rankings.

**Live website** · [querenciaspace.vercel.app](https://querenciaspace.vercel.app)

## Local development

Install dependencies with `npm ci`, copy `.env.example` to `.env.local`, then run `npm run dev`. Open http://localhost:3000.

The local JSON store is intended for development only. Production mode refuses local storage unless `QUERENCIA_ALLOW_LOCAL_STORE=1` is explicitly set for local production testing. Do not enable this on a public or serverless deployment.

## Deployment

- Configure a Supabase project. For a fresh database, run `supabase/schema.sql`. For an existing database, apply the unapplied migrations in `supabase/migrations/` in chronological order before deploying code.
- Set `NEXT_PUBLIC_SUPABASE_URL` and the server-only `SUPABASE_SERVICE_ROLE_KEY`. Never expose the service role key to the browser.
- Set a strong random `ADMIN_SECRET_KEY` of at least 32 characters; moderation is disabled without it. Use HTTPS.
- Confirm that table and RPC access is restricted to the service role; test submissions, reactions, reports, and removal against the actual database.
- Set `TRUSTED_CLIENT_IP_HEADER` only to a single-IP header that your trusted reverse proxy overwrites. Without this, public requests share conservative rate-limit buckets. For multiple instances, apply the request-rate-limit migration and set the same random `RATE_LIMIT_SECRET` (32+ characters) for each instance. Budget exhaustion blocks the request; a database failure does not silently bypass the limit. Schedule periodic cleanup of expired request-rate-limit rows.
- Keep private backups, establish retention rules, and regularly verify support resources.

## Checks

```sh
npm test
npm run lint
npm run typecheck
npm run build
```

## Privacy and safety

Drafts are saved locally by default; users can turn this off in the editor. Sharing creates a public or held thought with a private deletion key. Authors can remove a thought at `/remove`, including thoughts awaiting review.

Readers can hide individual thoughts, reveal advisory sensitive-topic previews when ready, and navigate to a quiet pause page. These advisory prompts use limited keyword rules; they do not guarantee detection of every sensitive topic. The current safety filter uses limited English, Hindi and Hinglish rules, not AI, and is not comprehensive. The editor also screens for a few signs of personal distress locally to show support without requiring publication. Human review, multilingual contextual moderation, distributed abuse prevention, and production integration/browser testing remain necessary before broad public launch.

## Release verification

Use Node 22.9+ and run `npm run build:production` in a trusted environment with production settings available. It checks configuration and queries table headers without reading reflections. The ordinary build remains available for offline development and CI. Keep the deployment credentials in the host's secret settings, available to the server at runtime. Generate independent admin and rate-limit secrets with separate runs of `openssl rand -hex 32`. Keep the admin secret in a password manager.

The browser job runs on a fresh CI checkout using temporary local data. It checks writing, draft restoration, cancellation, clearing, publishing and key-based removal at two viewport widths. Verify the same flow with disposable content on staging, including a report and moderation decision. Confirm the public feed omits the removed item and that admin endpoints reject signed-out requests before switching traffic.
