# Admin Portal Design

**Date:** 2026-12-21
**Status:** Approved

## Goal

An admin area for Kalā that can view and add/update/delete data from both the artist and organiser portals — profiles, opportunities, and applications — while living on a **separate database** from the portal project.

## Decisions (confirmed with user)

| Question | Decision |
|---|---|
| Separate DB relationship | Separate admin Supabase project for admin-only data + gated access to portal DB via Edge Function. Portal users see nothing new; browser never holds privileged keys. |
| v1 CRUD scope | Core three: `profiles`, `opportunities`, `applications` (threads/messages/judge tables deferred). |
| Page placement | Route inside the existing Vite app: `?portal=admin` (same pattern as `?portal=judge`). |
| UI style | Admin CRUD screens (list + search/filter + create/edit forms + delete-with-confirm). Not embedded live portal UIs. |
| Sign-in | Supabase Auth in the admin project (email/password). Only admin accounts exist in that project, so any authenticated session there is an admin. |
| Repo | Single repo — no separate `kala_admin` repository. |

## Architecture

```
Admin browser (?portal=admin)
  │  admin anon key (publishable) + admin JWT
  ▼
Admin Supabase project
  ├─ Supabase Auth (admin accounts)
  ├─ admin_audit_log table (RLS on, no policies → service-role only)
  └─ Edge Function: portal-gateway  ◄── secrets: PORTAL_SUPABASE_URL,
  │                                      PORTAL_SERVICE_ROLE_KEY
  │  service_role REST calls
  ▼
Portal Supabase project (UNCHANGED — no schema/RLS edits)
  profiles | opportunities | applications
```

### Why a gateway in the admin project

- `verify_jwt` is same-project: the platform validates the admin JWT before the handler runs — no cross-project JWKS.
- The portal project gains zero code, zero schema changes, zero new policies.
- The alternative (gateway in the portal project verifying admin-project tokens) adds cross-project JWT verification with no benefit.

### Security rules

- No `service_role` key in the browser. Client config = `VITE_ADMIN_SUPABASE_URL` + `VITE_ADMIN_SUPABASE_ANON_KEY` (publishable only).
- Gateway accepts only whitelisted entities, actions, and columns (`core.ts`, unit-tested). `audit_log` is list-only.
- `admin_audit_log` has RLS enabled with **no policies** — anon/authenticated fully blocked; only the function's service role (bypassrls) reads/writes.
- Every successful mutation writes an audit row (admin id/email from JWT claims, entity, action, entity id, payload/result detail).
- Portal `profiles` deletion goes through `auth.admin.deleteUser` — the only path that cascades correctly (`auth.users → profiles → opportunities/applications` FKs).
- No `user_metadata` used for authorization anywhere.

## Components

1. **Admin DB schema** — `supabase/admin-schema.sql` (run in admin project SQL editor): `admin_audit_log` + index + RLS.
2. **Gateway** — `supabase/functions/portal-gateway/`:
   - `core.ts`: `Entity`, `Action`, `GatewayRequest`, `ENTITY_COLUMNS` whitelist, `parseGatewayRequest`, `isActionAllowed` (Deno-free, imported by node:test).
   - `index.ts`: `Deno.serve` POST handler → `{ rows?, row?, count?, error? }` (always HTTP 200; client checks `error`). List supports `search`/`filters`/`page`/`pageSize` (max 100). Create fills derived snapshots (opportunity `organiser_name/avatar`, application `applicant_name/role/...`). Profile create = `auth.admin.createUser` + profiles upsert; profile delete = `auth.admin.deleteUser`.
3. **Admin client** — `src/lib/adminSupabase.ts` (second `createClient`), `src/lib/adminGateway.ts` (`buildInvokeBody`, `gatewayList/Get/Create/Update/Delete`, `gatewayErrorFrom`).
4. **Admin UI** — `src/admin/`: `AdminApp` (boot → sign-in → shell), `AdminSignIn`, `AdminShell` (sidebar: Profiles / Opportunities / Applications / Audit log), four view components.
5. **Routing** — `App.tsx` early return on `?portal=admin` **before** the portal `authReady` gate; admin auth is fully independent.

## Error handling

- Gateway never leaks PostgREST internals: handler catches, logs server-side, returns `{ error: 'Gateway request failed.' }` or the safe upstream message for form-displayable errors (e.g. uniqueness conflicts).
- UI: inline form errors, top error strip on lists, confirm dialogs on every delete.

## Testing

- `npm test` (node:test via tsx): `src/lib/adminGateway.test.ts` covers contract parsing/whitelists (`core.ts`) and wrapper request shaping.
- `npm run lint` (tsc --noEmit) after every task.
- Task 10: curl smoke test of the deployed gateway (with/without JWT) + browser E2E (CRUD flows + audit rows + cascade delete).

## Out of scope (v1)

Dashboard stat widgets, bulk actions, CSV export, admin roles/super-admin, threads/messages/judge management, profile email changes, separate repo.
