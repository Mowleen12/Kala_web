# Kala Web

Kala Web is a React + Vite application for a creative talent marketplace and opportunity discovery platform. It connects artists, organisers, and opportunity seekers through a polished portal experience with profile views, application flows, opportunities browsing, and Supabase-backed authentication.

## Features

- Artist and organiser portal experiences
- Opportunity discovery and browsing
- Featured calls and curated listings
- Application and onboarding flows
- Profile management UI
- Supabase authentication and account flows
- Cloudinary-ready media uploads
- Responsive, modern interface built with React and Tailwind

## Tech Stack

- React 19
- TypeScript
- Vite
- Tailwind CSS
- Supabase
- Cloudinary
- Lucide icons

## Getting Started

### Prerequisites

- Node.js 18+ recommended
- npm

### Install dependencies

```bash
npm install
```

### Environment variables

Copy [.env.example](.env.example) to a local `.env` file and fill in the required values:

```bash
copy .env.example .env
```

Then configure:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `VITE_CLOUDINARY_CLOUD_NAME`
- `VITE_CLOUDINARY_UPLOAD_PRESET`

### Run locally

```bash
npm run dev
```

The app will start on:

- http://localhost:3000/

## Admin area

Visit `https://kalabyqh.vercel.app/admin` (locally: `http://localhost:3000/admin`,
`?portal=admin` also works) and sign in with an admin account
(accounts live in a **separate** Supabase project, not the portal one).

One-time setup:

1. Create a second Supabase project (the admin project).
2. Run `supabase/admin-schema.sql` in the admin project's SQL editor.
3. Create the first admin account (Authentication → Add user → email/password, auto-confirm).
4. Deploy the gateway to the admin project and set its portal secrets:

   ```bash
   supabase functions deploy portal-gateway --project-ref <ADMIN_REF>
   supabase secrets set PORTAL_SUPABASE_URL=<portal url> PORTAL_SERVICE_ROLE_KEY=<portal service key> --project-ref <ADMIN_REF>
   ```

5. Give your admin account a role (the gateway denies any account without one):

   ```sql
   insert into public.admin_members (user_id, email, role)
   select id, email, 'admin' from auth.users where email = 'you@example.com'
   on conflict (user_id) do update set role = excluded.role, email = excluded.email;
   ```

   Re-run `supabase/admin-schema.sql` first if you set the admin area up before
   roles existed.
6. Fill `VITE_ADMIN_SUPABASE_URL` / `VITE_ADMIN_SUPABASE_ANON_KEY` in `.env`.

### Admin roles

| Role | Can read | Can write |
|---|---|---|
| `admin` | all lists, dossier, jury scores, notes, audit log | profiles / opportunities / applications CRUD, review notes (create + delete) |
| `reviewer` | profiles, opportunities, applications, dossier, jury scores, notes | application `status` + `rating`, add review notes |
| `auditor` | everything read-only including the audit log | nothing |

Jury data is read from the portal project's existing `judge_event_submissions`
table. Internal review notes live in the admin project's `admin_review_notes`
table (shown in the audit log as `review_notes`). No portal schema changes.

Manual QA after deploying the gateway and seeding three accounts (admin /
reviewer / auditor):

- an account without an `admin_members` row sees "Your account has no admin role."
- reviewer sees no Audit tab, no create/delete buttons, and can only save
  application status/rating or add a note.
- auditor sees every tab read-only; admin sees full controls.
- opening an application Dossier loads its jury scores and notes.
- refreshing keeps `?tab=…&q=…&filter=…&page=…`, and Back returns to the prior tab.
- bulk shortlist/select/reject and close/reopen update rows and write one audit
  row per record.

The gateway (`supabase/functions/portal-gateway/`) is the only bridge to the
portal database (service-role, fully audited in `admin_audit_log`); the portal
project itself is never modified.

## Build

```bash
npm run build
```

## Project Structure

```text
src/
  components/
  data/
  lib/
  App.tsx
  main.tsx
  types.ts
```

## Notes

This project is configured for local development and deployment in a standard Vite environment. For production setup, ensure your Supabase and Cloudinary environment values are configured securely and not committed to source control.

After deploying application media or withdrawal updates, run the latest `supabase/schema.sql` in the Supabase SQL editor. Existing device-only submission files cannot be recovered from the organiser's device; the applicant can restore them by uploading the original files again from **My Applications**.
