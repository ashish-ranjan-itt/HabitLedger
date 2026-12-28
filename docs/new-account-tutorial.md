# New-account tutorial

The five-step guide is available at /dashboard/welcome. The API uses a versioned
Identity user token for the step, status, revision and last update. No new table
is needed. The design and acceptance checklist below also cover follow-up checks.

## First sign-in

Create an onboarding record alongside every new Identity account. Store the user ID, tutorial version, current step, state, last update and completion time. Existing users without a record continue directly to the dashboard. Offer the tutorial to them from My habits on demand.

After the first authenticated sign-in open /dashboard/welcome. Allow “Continue later” and “Skip tutorial” throughout. Continue later returns to the dashboard with a resume card. Skip dismisses automatic prompts. Allow either group to restart from My habits. A version update must not automatically reopen a dismissed tutorial.

## Steps

1. **Choose a starting point.** Offer “Describe my routine” when the provider is connected and “Choose a template” or “Start from scratch” at all times. Explain what leaves the app before the user sends text.
2. **Set up one to three habits.** Offer editable examples such as reading and walking. Reuse the habit editor for days, amount, duration and activity type. Require confirmation for each save. Show saved habits on return and flag likely duplicates. Never persist raw AI descriptions as tutorial state.
3. **Set time limits.** Reuse Availability to enter normal hours, makeup caps and rest days. Show remaining capacity after scheduled habits. Explain how missing availability affects makeup. Leave exercise recovery off until explicitly selected.
4. **Practice logging.** Show one guided example of progress, close-out and recovery preview using sample data in memory. Do not create real logs, credits or obligations. Offer a separate link to today's actual ledger.
5. **Finish.** Show the saved routine, next scheduled date and links to My habits, Daily ledger and Availability. Mark complete after the user confirms.

## Implementation and acceptance

- Use authenticated, account-scoped reads and writes with a concurrency token. Persist progress after each step. A repeated request must not duplicate a saved habit. Resume from saved server state across browsers and devices.
- Test new and existing accounts, skip, restart, session expiry, two tabs and switching users. Verify manual completion with AI disabled, offline or returning invalid output.
- Verify keyboard focus, screen reader labels, mobile layout and back navigation. Completion and skip must both stop automatic redirects. Replaying the tutorial must preserve all personal data.
