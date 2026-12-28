# HabitLedger

HabitLedger helps you plan a routine, record what you did and fit missed work into the time you actually have. A workout can contain several exercises with separate targets. The ledger keeps the date you did the work separate from the date it was due.

[Quick start](#quick-start) · [Local AI](#local-ai-with-ollama) · [Daily use](#daily-use) · [Tests](#build-and-test) · [Troubleshooting](#troubleshooting)

## Quick start

The steps below use Windows PowerShell. You can create habits, log progress and plan recovery without an AI model or API key.

| Install | Check |
| --- | --- |
| [Git](https://git-scm.com/downloads) | `git --version` |
| [.NET 10 SDK](https://dotnet.microsoft.com/download/dotnet/10.0) | `dotnet --version` |
| [Node.js 24 and npm](https://nodejs.org/) | `node --version` and `npm --version` |
| [SQL Server Express LocalDB](https://learn.microsoft.com/sql/database-engine/configure-windows/sql-server-express-localdb) or a dedicated SQL Server database | `sqllocaldb info` for LocalDB |

### 1. Get the code

Clone the branch containing this README. For an existing checkout, start in the directory containing `backend` and `frontend`.

```powershell
git clone -b dev https://github.com/ashish-ranjan-itt/HabitLedger.git
cd HabitLedger
dotnet restore backend
npm --prefix frontend ci
```

Before the Phase 2 PR is merged, use `-b feature/phase-2-habit-ledger` in place of `-b dev`.

### 2. Start the backend

Run from the repository root. Development applies migrations at startup to `HabitLedgerDev` on `(localdb)\MSSQLLocalDB`. Back up an existing database before upgrading. To use another SQL Server database, set `ConnectionStrings__Ledger` in the backend environment before running this command.

```powershell
dotnet run --project backend --launch-profile http
```

Keep this terminal open. The API listens at `http://127.0.0.1:5180`. An anonymous request to `/api/auth/me` should return HTTP 401.

### 3. Start the frontend

Open another terminal in the repository root.

```powershell
npm --prefix frontend run dev -- -H 127.0.0.1 -p 3000
```

Open [HabitLedger](http://127.0.0.1:3000), create an account and sign in. Use a password of 12–128 characters with uppercase and lowercase letters and a digit. New accounts enter [guided setup](docs/new-account-tutorial.md). Existing users can open it under **My habits**. Stop either process with Ctrl+C in its terminal.

## Local AI with Ollama

Install [Ollama for Windows](https://ollama.com/download/windows) and start it. Download the [Qwen 2.5 3B model](https://ollama.com/library/qwen2.5:3b) once, about 1.9 GB. Stop the normal backend before starting the local launcher.

```powershell
ollama pull qwen2.5:3b
ollama list
.\Start-HabitLedgerLocal.ps1
```

Keep the frontend running. **Describe routine with AI** should display `127.0.0.1`. The launcher uses the local model on port 11434 without a paid fallback. Allow up to three minutes for inference. Routine setup sends your description to the model. Free-text progress logging also supplies activity names and units. Review every suggestion before saving.

### Optional hosted intake

To use OpenAI for habit creation, stop the current API and run `.\Start-HabitLedgerAI.ps1`. It reads `OPENAI_API_KEY` or prompts for a hidden key. The default model is `gpt-5.4-mini`. Provider charges may apply. Never commit credentials. Free-text progress logging requires local Ollama.

For a compatible provider, configure the backend environment before starting it.

| Variable | Purpose |
| --- | --- |
| `RoutineAI__Endpoint` | Full chat completions URL supporting JSON object responses. Use HTTPS or loopback HTTP. |
| `RoutineAI__Model` | Model served by the endpoint |
| `RoutineAI__ApiKey` | Optional provider bearer token |

AI requests share a limit of six per minute per account per API instance. The configured provider receives submitted text. Leave sensitive details out of prompts.

## Daily use

1. **My habits** — Create or edit a routine. For example, enter “I go to the gym Monday to Friday and do 6 exercises, 3 sets each.” Rename the exercises, confirm the schedule and choose independent logging, linked rounds or a whole session.
2. **Availability** — Set total minutes and an extra-work cap per weekday. Add a dated override for a busy or free day. Rest days block makeup. Without available minutes the planner cannot place extra work.
3. **Daily ledger** — Enter daily totals or use **Log with AI**. For six exercises in order, try `3, 3, 2, 3, 1, 0`. Use `all done` for every scheduled target. For a partial update, name specific activities, for example “I did 3 sets of Exercise 1 and 2 sets of Exercise 2.” Review and select **Save these totals**. Each total replaces that activity’s previous value for the date.
4. **Close out** — Choose what to do with misses. Enable carry-forward and set limits in the habit editor before scheduling makeup. Exercise requires opt-in. Medication and daily hydration cannot carry forward automatically. Unlogged days stay unknown.
5. **Recovery** — Review outstanding balances, scheduled dates and shortfalls. Adjust limits, extend the current planning window or forgive remaining work. Forgiving linked work affects the bundle together.
6. **Calendar and Analytics** — Open a date to correct its ledger. Monthly on-time results use original dates. Actual totals use completion dates.

For example, if Monday owes three sets and one is due Tuesday, seven sets logged Tuesday credit one to Monday and six to Tuesday. Tuesday still shows seven actual sets. Repeating the same total does not double the work.

## Build and test

Run these commands from the root. Stop the dev frontend before building it.

```powershell
dotnet build backend -c Release
npm --prefix frontend run build
node frontend/node_modules/typescript/bin/tsc --project frontend/tsconfig.json --noEmit
```

For the following integration checks, run the API against a **disposable development database**. The scripts create test accounts and records. Set the test URL to the running frontend or directly to the API.

```powershell
$env:TEST_URL='http://127.0.0.1:3000'
node frontend/test-auth.mjs
node frontend/test-habits.mjs
node frontend/test-ledger.mjs
```

The next checks require LocalDB. The intake test uses the Release build on port 5298 and a local model fixture. It leaves a uniquely named IntakeCheck database. SchemaChecks creates and removes its own databases.

```powershell
node frontend/test-intake.mjs
dotnet run --project SchemaChecks -c Release
```

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Cannot verify the session | Confirm the API is running on 5180. Use the same frontend hostname for registration and login. |
| LocalDB connection fails | Run `sqllocaldb info` and `sqllocaldb start MSSQLLocalDB`. Check the connection string if using another instance. |
| Port in use or backend executable locked | Stop the previous API process before switching launchers or rebuilding. |
| Local AI unavailable | Check `ollama list`, then `Invoke-RestMethod http://127.0.0.1:11434/api/tags`. Restart the local launcher. |
| Prompt times out or returns incorrect totals | Try a shorter description or use the ordered totals list. Check the preview before saving. |
| Update conflict | Refresh the page and review the latest saved totals before retrying. |

## Project layout

| Path | Contents |
| --- | --- |
| [backend](backend) | ASP.NET Core Identity, endpoint handlers, EF Core migrations and planning services |
| [frontend/app](frontend/app) | Next.js dashboard routes, tutorial, habit editor and ledger |
| [SchemaChecks](SchemaChecks) | Fresh installation and upgrade checks for SQL Server |
| [docs](docs) | Tutorial flow and acceptance checklist |

## Database and migrations

Development startup runs EF Core migrations against the configured Ledger database.
Restart the backend to apply changes. Use a dedicated database with the default dbo
schema. Back up existing data before upgrading. The IdentityBaseline migration
creates ASP.NET Identity for a fresh database or adopts the original Phase 1
EnsureCreated tables. It checks table presence and user ID width only. Review
customized schemas separately. Rolling back past the baseline is disabled.
Rolling back RoutineAndLedger drops the new tables and their data.

For deployments, use the backend directory and configure ConnectionStrings__Ledger
outside source control. Generate and review the migration script before applying
it to SQL Server. Production startup does not migrate automatically.

```powershell
dotnet ef migrations script --idempotent -o ledger.sql
```

Run the integration checks from the repository root with LocalDB installed.

```powershell
dotnet run --project SchemaChecks -c Release
```

The checks create and remove unique LedgerCheck databases. They exercise fresh
installation, legacy password verification, repeated migrations and constraints.

### Model conventions

- Habits belong to Identity users. Scope every future query through the authenticated
  user ID. Each habit groups one or more activities. GroupMode supports independent
  activities, linked rounds and whole sessions. Schedule rows select weekdays.
- WeeklyAvailability gives daily limits. AvailabilityOverrides replaces the limits
  for a date. Rest days have zero minutes. RecoveryRules are per activity.
  Missing rules must never imply automatic carry-forward.
- DailyObligations preserve the original date and target. RecoveryAllocations
  reference that obligation on each scheduled date. ActivityLogs record one actual
  total per activity and date. ActivityCredits split a total across obligations.
  FirstPosition identifies ordered segments. A missing log is distinct from zero.
- Ledger writes check the account snapshot revision and use a serializable
  transaction. Preview runs the same calculation and rolls back before returning.

## Habit API

The HabitEditing migration adds an activity category and a revision token.
Restart the development API and Next.js after upgrading. The authenticated
API uses the account from the session. Send X-Ledger: 1 on every write.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | /api/habits | List all habits for this account |
| GET | /api/habits/{id} | Load one habit |
| POST | /api/habits | Create with schedule and activities |
| PUT | /api/habits/{id} | Replace details, retaining existing activity IDs |
| PATCH | /api/habits/{id}/status | Set status (0 active, 1 paused, 2 archived) |

Include the returned revision in PUT and PATCH. A 409 means the edit conflicts
with newer data or removal would affect recorded history. Omit IDs on new
activities. Weekdays use Sunday = 0. Recovery settings are stored for later use.
Exercise carry-forward needs explicit selection. Choose the correct category
for medication and daily hydration to exclude automatic carry-forward.

## Other API routes and deployment

- `/api/auth` handles registration, login, logout, session lookup and tutorial state.
- `GET /api/ledger` returns the account snapshot. Send its revision with `POST /api/ledger` for changes. Preview writes roll back.
- `POST /api/habits/intake` proposes habit drafts. The frontend forwards progress prompts using `?mode=progress` to the backend intake progress route.

Keep the frontend and API on one origin. Review the loopback API addresses in the Next.js rewrites, session lookup and AI route before deploying across hosts. Use HTTPS, persistent data protection keys, a secret store and reviewed database migrations. The development launchers are intended for local use. Email confirmation and password reset are not implemented.
