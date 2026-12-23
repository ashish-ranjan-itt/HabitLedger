# HabitLedger

The first milestone provides registration, sign-in, session lookup and sign-out.
The daily planner is planned for a later release.

## Run locally

Use Node 24, npm, .NET SDK 10 and SQL Server LocalDB on Windows.
From the repository root, start the API in one terminal.

```powershell
dotnet run --project backend --launch-profile http
```

The API listens on 127.0.0.1 port 5180. Development creates HabitLedgerDev on
MSSQLLocalDB automatically. To use another SQL Server, set ConnectionStrings__Ledger
to a connection string for a dedicated empty database before starting the API.

In a second terminal run

```powershell
cd frontend
npm ci
npm run dev -- -H 127.0.0.1 -p 3001
```

Open [HabitLedger](http://127.0.0.1:3001). Create an account with an email
and a password of 12–128 characters including a number and both letter cases.
Sign in to see your email. Refresh to check session persistence and sign out.

## Verify

From the root with both services running, run

```powershell
$env:TEST_URL='http://127.0.0.1:3001'
node frontend/test-auth.mjs
```

This creates a unique test account in the development database. Build with
`dotnet build backend` and `npm --prefix frontend run build`.

## Deployment notes

Next.js forwards /api/auth requests to the local API. Keep the browser and API
on one origin. Identity manages HTTP-only session cookies. POST requests require
the X-Ledger header. Keep cross-origin requests disabled. Before deploying,
configure HTTPS, persistent data protection keys, SQL schema migrations and
production database credentials outside source control. Email confirmation,
password reset and the daily planner are outside this milestone.
