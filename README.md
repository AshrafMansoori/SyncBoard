# SyncBoard

SyncBoard is a collaborative task-board application. The client is built with
React, TypeScript, and Vite; the API uses Express and TypeScript; PostgreSQL,
accessed through Prisma, is the persistent source of truth.

# livelink
https://sync-board-green.vercel.app/

# Home
<img width="1917" height="912" alt="image" src="https://github.com/user-attachments/assets/10112e49-3185-46cb-8aa4-b7748aa1b4a1" />

# projects

<img width="1916" height="905" alt="image" src="https://github.com/user-attachments/assets/cfed8842-9101-41d2-8fb7-bcf3619d4bbe" />

# Tasks

<img width="1916" height="902" alt="image" src="https://github.com/user-attachments/assets/94e6cda2-1c2a-4b30-b5c0-79806aef2f60" />


## Product overview

SyncBoard helps teams organize work in shared workspaces and boards. Users can
create projects, manage ordered task lists and cards, assign work, collaborate
through comments and activity, and follow board changes in real time. Workspace
roles control who can view, edit, invite, and manage members.


## Run locally

### Requirements

- Node.js supported by Vite 8 (20.19+ or 22.12+) and npm
- PostgreSQL

### Configure and start the API

Create a PostgreSQL database, then open a terminal in the repository root:

```powershell
cd server
npm ci
Copy-Item .env.example .env
```

Set `DATABASE_URL` in `server/.env` to the database you created. The example
uses `postgresql://postgres:password@localhost:5432/syncboard`; replace the
credentials and database name to match your local setup. The default API port
is `5000`.

Generate the Prisma client, apply migrations, and start the API:

```powershell
npx prisma generate
npx prisma migrate deploy
npm run dev
```

Keep this terminal open while using the app. The API health check is
`http://localhost:5000/api/health`.

### Start the client

In a second terminal from the repository root:

```powershell
cd client
npm ci
Copy-Item .env.example .env
npm run dev
```

Open the Vite URL printed in the terminal (normally
`http://localhost:5173`). `client/.env` can set `VITE_API_URL`; it defaults to
`http://localhost:5000/api`.

To run the automated checks, use a terminal in `server/` for `npm test` and a
terminal in `client/` for `npm run build` and `npm run lint`. Database-backed
integration tests require the configured PostgreSQL database to be available.

### Common scripts

Run these commands from the corresponding `client/` or `server/` directory:

| Project | Command | Purpose |
| :--- | :--- | :--- |
| Client | `npm run dev` | Start the Vite development server |
| Client | `npm run build` | Type-check and create the production client bundle |
| Client | `npm run lint` | Run ESLint |
| Client | `npm run preview` | Preview a previously built client bundle |
| Server | `npm run dev` | Start the API with the TypeScript watcher |
| Server | `npm run build` | Compile the API TypeScript |
| Server | `npm start` | Run the compiled API (run `npm run build` first) |
| Server | `npm test` | Run permission, offline-queue, and integration tests |
| Server | `npm run load-test` | Run the concurrent board smoke test |
| Server | `npm run seed:demo` | Create/update demo users and workspace |

## Repository structure

```text
SyncBoard/
├── README.md
├── client/                         # React/Vite web application
│   ├── .env.example                # Client API URL
│   ├── package.json                # Client scripts and dependencies
│   └── src/
│       ├── assets/                 # Static client assets
│       ├── components/             # Shared layout and UI components
│       ├── pages/                  # Dashboard, boards, auth, settings, teams
│       ├── services/               # HTTP API clients and offline queue
│       ├── store/                  # Client-side authentication state
│       ├── App.tsx                 # Routes
│       └── main.tsx                # Client entry point
└── server/                         # Express/Prisma API
    ├── .env.example                # Database, API, CORS, and optional mail
    ├── package.json                # Server scripts and dependencies
    ├── prisma/
    │   ├── migrations/             # Database migration history
    │   └── schema.prisma           # Data model
    ├── scripts/                    # Load test and demo-data setup
    ├── tests/                      # Permission, offline, and integration tests
    └── src/
        ├── config/                 # Prisma and runtime configuration
        ├── controllers/            # HTTP request handlers
        ├── middleware/             # Authentication, validation, errors
        ├── routes/                 # API route registration
        ├── security/               # Shared role/permission checks
        ├── services/               # Database and application logic
        ├── utils/                  # Shared helpers and response types
        ├── validators/             # Request schemas
        ├── app.ts                  # Express application and middleware
        └── index.ts                # API process entry point
```

The client and server are separate npm projects with independent lockfiles.
Install dependencies and run scripts from the relevant project directory.
Generated Prisma client files and installed dependencies are not listed above.

## Architecture

```mermaid
flowchart LR
    subgraph Browser["Browser"]
        Client["React + TypeScript + Vite"]
        Local["localStorage<br/>board cache + offline queue"]
    end
    subgraph Server["Application server"]
        API["Express API<br/>authentication, validation,<br/>workspace permissions"]
        Events["Server-Sent Events<br/>board updates + presence"]
    end
    DB[("PostgreSQL<br/>Prisma")]

    Client <-->|"HTTP / JSON<br/>HTTP-only session cookie"| API
    Client <-->|"SSE stream"| Events
    API -->|"publish changes"| Events
    API <-->|"queries / transactions"| DB
    Client <-->|"offline changes"| Local
```

The client uses React Router for pages and Zustand for authentication state.
The API validates requests, authenticates users using HTTP-only session
cookies, and checks workspace roles before allowing operations. PostgreSQL
stores users, workspaces, memberships, boards, cards, and collaboration data.
Server-Sent Events notify connected board clients of changes; the browser then
fetches the latest board state through the API.

### Production deployment

The Vercel project should use `client/` as its Root Directory so it picks up
`client/vercel.json`. Its rewrite sends direct page requests (including browser
refreshes on React Router URLs) to the Vite app entry point. Deploy the Express
API separately, for example as a Render web service, and set the client's
`VITE_API_URL` to that API's `/api` URL. If the client itself is hosted on
Render, configure a static-site rewrite from `/*` to `/index.html` in Render
instead.

## Syncing and conflict handling

- Online board mutations go through the API. Card updates carry a revision;
  transactional writes compare the submitted revision with the current one and
  return HTTP `409 Conflict` if another change has made it stale.
- Board changes are published to connected clients over Server-Sent Events.
  The event stream is a notification channel, while the API/database remain
  authoritative for board contents.
- When offline, supported card and list mutations, labels, checklists, and
  comments are applied optimistically and saved in browser `localStorage`.
  The queue is scoped to the signed-in user and board and replays in order when
  connectivity returns. Temporary IDs are mapped to server IDs as creates
  succeed.
- A network failure leaves unsent mutations queued for retry. A revision
  conflict pauses replay and refreshes the board. The user can choose **Keep
  mine** (retry the pending edit against the latest card revision) or
  **Discard pending**. The app does not automatically merge conflicting
  edits field-by-field.
- Offline changes exist only in that browser's local storage until they sync.
  Clearing site data or using another device does not transfer or recover
  pending local changes.

## Load test

Run `npm run load-test` from `server/` with the local PostgreSQL configuration
available. The script creates temporary test users, performs concurrent board
operations, checks that all users receive identical board snapshots and that
card positions are contiguous, then removes its test data.

Latest local run:

| Users | Concurrent creates | Concurrent moves | Identical snapshots | Consistent positions | Result | Duration |
| ---: | ---: | ---: | ---: | ---: | :--- | ---: |
| 50 | 50 | 50 | 50/50 | 50/50 | Passed | 4,384 ms |

This is a local correctness/load smoke test, not a production capacity or
latency guarantee. Results depend on the machine and database used.

## Assumptions and configuration

- PostgreSQL is the authoritative store; the browser cache and offline queue
  are conveniences, not backups.
- Workspace roles apply to workspace content: Owners, Admins, and Members can
  make content changes; Viewers have read-only board access. Workspace
  membership administration is restricted to Owners and Admins, while deleting
  a workspace is Owner-only.
- A newly created workspace has its creator as Owner. Invitation links expire
  after seven days. SMTP is optional; without SMTP, managers can create a
  shareable invitation link.
- `server/.env.example` documents `DATABASE_URL`, `PORT`, `NODE_ENV`,
  `CLIENT_URL`, `CORS_ORIGINS`, and optional SMTP settings.
  `client/.env.example` documents `VITE_API_URL`.
- Do not commit `.env` files or put database/SMTP credentials in client
  variables. For production, configure HTTPS origins and secrets through the
  hosting provider.

An optional demo workspace can be created with `npm run seed:demo` from
`server/`. Set `DEMO_PASSWORD` to a strong value of at least 16 characters
first. The demo script creates or updates demo accounts and role memberships;
use only in a local or dedicated demo database, never with real user data.

## Known limitations

- The project is not deployed by this repository. A production deployment
  still needs a hosting target, PostgreSQL, HTTPS, and production environment
  configuration.
- Live events and presence are held in memory by the API process. Multiple API
  instances do not share event/presence state without an external pub/sub
  service.
- Offline mutations are device-local. Offline workspace/member management,
  automatic conflict merging, and cross-device queue synchronization are not
  provided.
- Board descriptions use a plain text editor rather than a rich-text editor.
  Undo is limited to supported card and list mutations; label, checklist, and
  comment actions are not undoable.
- Email invitations require working SMTP credentials. Authentication is
  rate-limited per API process; shared rate-limit storage is not configured.
- The optional AI feature and dedicated keyboard-shortcut workflows are not
  included.

## AI disclosure

AI assistance (Copilot SDK in VS Code) was used to inspect and modify the
application, add tests and a load-test script, and draft this documentation.
The load-test result above was produced by running the repository's load-test
script locally.

## Project ownership

The GitHub repository is [AshrafMansoori/SyncBoard](https://github.com/AshrafMansoori/SyncBoard);
the repository owner is **Ashraf Mansoori** (`@AshrafMansoori`). In the
application, a workspace's **Owner** is the account that created that
workspace. The workspace Owner can manage all workspace settings and members,
assign Admin roles, and delete the workspace. Admins can manage most workspace
settings and membership, but cannot delete the workspace or assign Admin
roles. Members can create and edit board content. Viewers can view boards but
cannot change their content.
