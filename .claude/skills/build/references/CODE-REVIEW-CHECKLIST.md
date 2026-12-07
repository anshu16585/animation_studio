# Code review checklist

What to check in a diff. Used by `build-5-review-code`, and read by `build-4-implement` so code is written to it. Project standards listed in `CLAUDE.md` add to this list and win where they differ. Skip sections the diff doesn't touch.

## Correctness against the spec

- [ ] Every acceptance criterion in scope is implemented and has a test at the tier the spec names.
- [ ] Nothing beyond the spec was built. Extra behavior is unreviewed scope.
- [ ] Edge cases from the spec's failure table behave as specified (empty, null, duplicate, concurrent, timeout, missing config).

## Data and database

- [ ] Business logic sits in the layer the project's standards assign it to, not scattered across call sites.
- [ ] Multi-step writes are atomic (one transaction or one database function), not spread across app-side calls.
- [ ] Retryable operations are idempotent: a repeat call returns the done result, not a double-apply.
- [ ] Inputs are validated at the boundary that owns them — the UI is one caller of several.
- [ ] Applied migrations are never edited; schema changes are a new migration. Generated types regenerated in the same commit.
- [ ] Non-additive changes (rename, drop, type change) follow expand → backfill → switch → contract.
- [ ] Dynamic SQL uses bound parameters or safe identifier quoting — never string concatenation.
- [ ] Queries that can return many rows paginate or state their bound.

## Security

- [ ] Every new table has row-level security (or the project's equivalent) enabled in the migration that creates it, with policies tested in both directions (the "cannot" cases too).
- [ ] Tenant/team/user scope comes from the verified session, never from a form field, query parameter or URL segment.
- [ ] Authorization checks permissions the way the project defines them; no ad-hoc role-name checks.
- [ ] No privileged/service key in client code or browser bundles.
- [ ] No secret in source, `.env.example`, fixtures or logs.
- [ ] Personal data isn't selected, returned or logged where it isn't needed.

## Application

- [ ] Cross-cutting concerns (auth, data client, error shaping, logging, HTTP client) are called through their one home, never reimplemented.
- [ ] Server data is loaded the way the framework intends; no `useEffect` + fetch where a server component, loader or action is the pattern.
- [ ] Forms validate with a shared schema on client and server; errors come back through the action/route result.
- [ ] Server-only code can't be imported into the client bundle.
- [ ] Outbound calls have a timeout, and a bounded retry only where a retry is safe.

## TypeScript

- [ ] No `any` / `as any` — `unknown` plus a guard, or a schema parse at the boundary.
- [ ] Boundary inputs parsed by a strict schema that rejects unknown keys.
- [ ] Catch variables are `unknown` and narrowed before use.
- [ ] No non-null assertion standing in for an existence check.
- [ ] Database row types come from generated types, not hand-written copies.
- [ ] Comments say why, not what. No dead code, unreachable branches or commented-out blocks.

## Errors and logging

- [ ] Failures surface through the project's one error shape; no ad-hoc status codes.
- [ ] No try/catch without a specific action (retry, fallback, cleanup, added context); wrapped errors keep `cause`.
- [ ] Logs are structured, carry a correlation/request id, and use a deliberate level.
- [ ] Nothing logs a whole error object or a request/response body, and no personal data values.

## Configuration

- [ ] No branching on environment name in runtime code.
- [ ] Required config has no fallback literal; missing config fails loudly at startup.

## Tests

- [ ] New behavior has tests at the tier the spec names: happy path, validation failure, repeat call where idempotency matters.
- [ ] Access rules tested for both "can" and "cannot".
- [ ] Mocks sit at real boundaries only; nothing mocks the thing under test.
- [ ] No hardcoded counts that break when unrelated data is added.
- [ ] No `.only` / `.skip` committed; no low-value tests added to move a coverage number.
- [ ] **A gate never seen to fail isn't a gate.** New suites are wired into the verify command/CI and have been watched going red.
- [ ] If a test builds a fixture that another component produces in production, the seam between them is covered somewhere (a captured real artifact, or both halves named).

## Proportionality

The check that catches the most real problems, and the one reviewers skip.

- [ ] For every defensive branch, retry, fallback or new abstraction: **name the concrete input that triggers it**, using values the system actually accepts. None → finding. A branch that can't run against real data is untested code that shipped.
- [ ] Could this be a type, an existing constraint or a test instead of runtime code?
- [ ] No interface with one implementation, config option nothing sets, or package with one consumer.
- [ ] No new machinery policing a convention that hasn't broken twice.
- [ ] A risk flagged in review is a hypothesis; don't build around an unsized one.

## Cooperation contracts

The smell: **remove the cooperating piece and this code still compiles and runs — and is quietly wrong.**

- [ ] Could a new call site use this correctly without knowing about a distant piece it depends on?
- [ ] Is a comment carrying the contract? Then there isn't one.
- [ ] A trigger correct only if a function ran first, a view safe only because callers filter, an endpoint assuming its caller checked auth — give the responsibility a single home.

## Docs and hygiene

- [ ] Docs changed in the same diff as the behavior they describe.
- [ ] No rule copied from a standards doc into another file — a pointer instead.
- [ ] No references to plan steps, phase numbers or `.claude/` paths in code, migrations or commit messages.
- [ ] Deliberate shortcuts are written down with what would trigger fixing them.
- [ ] One commit per sub-phase, each passing the verify command.

## Step back

After the boxes, judgment calls:

- Is this in the right layer?
- What happens when its dependency fails or returns something unexpected?
- Is the defensive machinery bigger than the thing it defends?
- What trade-off was taken, and is it the one this codebase would choose?
