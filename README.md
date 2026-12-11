# SyncBoard

SyncBoard is a TypeScript task-board application with a React/Vite client, an
Express API, PostgreSQL persistence, Prisma migrations, and server-enforced
workspace roles.

## Local development

Requirements: Node.js 20+, npm, and PostgreSQL.

1. Create a PostgreSQL database and copy `server/.env.example` to
   `server/.env`. Set `DATABASE_URL` to that database.
2. From `server/`, run `npm ci`, `npx prisma generate`, and
   `npx prisma migrate deploy`.
3. From `server/`, run `npm run dev`.
4. Copy `client/.env.example` to `client/.env`, then run `npm ci` and
   `npm run dev` from `client/`.

The client uses HTTP-only session cookies; do not put database credentials,
SMTP credentials, or session secrets in client-side environment variables.

## Configuration

`server/.env.example` documents the database URL, API port, allowed web origins,
client URL, and optional SMTP settings. Email invitations require a configured
SMTP host, port, user, password, and sender address. Link invitations work
without SMTP. In production, set `NODE_ENV=production`, `CLIENT_URL`, and
`CORS_ORIGINS` to the deployed HTTPS application origin(s); the session cookie
is Secure and SameSite=None in production.

## Included functionality

- Argon2 password hashing and random, database-backed, hashed session tokens.
- Workspaces, expiring invitation links, optional SMTP invitations, and
  Owner/Admin/Member/Viewer roles enforced by the API.
- Boards with ordered lists and cards, due dates, priorities, assignments,
  archive/restore, search, assignee/due-date filters, and drag-and-drop ordering.
- A live dashboard and personal My Tasks view populated from actual workspace,
  board, and assignment data, with route-aware sidebar navigation.
- Board updates delivered over Server-Sent Events. Board writes are serialized
  by a PostgreSQL-backed board revision, and card edits support revision
  conflicts instead of silently overwriting a stale edit. Active membership is
  rechecked on live connections; removing a member closes their streams.
- Labels and filters, checklists, comments with @mentions, board/card activity,
  guarded undo, assignment/mention/due-soon notifications, and live viewer and
  card-editing presence.
- A user-scoped local queue for offline card and list changes, labels,
  checklists, comments, archive, and delete. On reconnect, changes sync in
  order; stale changes are retained and surfaced for an explicit conflict
  decision.
- Authentication rate limiting, request validation, CORS allow-listing,
  Helmet headers, and request body size limits.

## Tests and load test

Run `npm test` and `npm run load-test` from `server/`. The integration tests use
the configured database and clean up their temporary users/workspaces. The load
test provisions 50 users, creates and moves 50 cards concurrently on one board,
then compares all 50 final board snapshots and verifies contiguous card order.

Latest local run: **50 users, 50 concurrent creates, 50 concurrent moves,
50/50 identical snapshots, 50/50 consistent card positions; passed in 3,164 ms**
against the local PostgreSQL database. This is a local baseline, not a hosted
production capacity claim.

To create a demo workspace with one account for each role, set a strong
`DEMO_PASSWORD` (at least 16 characters) in the server environment and run
`npm run seed:demo`. Demo emails can be overridden with `DEMO_OWNER_EMAIL`,
`DEMO_ADMIN_EMAIL`, `DEMO_MEMBER_EMAIL`, and `DEMO_VIEWER_EMAIL`. Never use the
demo password or demo accounts for real user data.

## Deployment

The app is not deployed by this repository. A production deployment needs a
public PostgreSQL instance, a Node-compatible API host, a static client host,
HTTPS domains, and (if email invitations are needed) SMTP credentials. Apply
migrations with `npx prisma migrate deploy`, build with `npm run build` in both
`server/` and `client/`, and configure the environment values above in the
hosting providers' secret managers. Do not commit `.env` files.

## Deployment status and remaining work

The application has not been deployed publicly. Deployment, production
database/SMTP configuration, and hosted test accounts still require a hosting
target and provider configuration. Basic card descriptions use a plain text
editor (not a rich-text editor). Undo currently covers tracked card and list
mutations, but not label, checklist, or comment actions. The optional AI feature
and keyboard shortcuts are also not included.

## AI disclosure

AI assistance (Copilot SDK in VS Code) was used to inspect the existing
application, implement and refine server/client changes, add tests and a
load-test script, and draft this documentation. The server and client builds,
client lint, all 8 automated tests, and the 50-user load test passed locally.
