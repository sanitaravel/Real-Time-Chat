# Git Handling Guidelines

## Branch Strategy

- `main` is the protected trunk branch. Never commit directly to `main`.
- All work happens on feature branches cut from `main`.
- Branch naming convention: `<type>/<short-description>` in kebab-case.
  - `feat/user-auth` — new feature
  - `fix/sequence-number-race` — bug fix
  - `chore/update-deps` — tooling or dependency updates
  - `test/e2e-delivery-flow` — test-only changes
  - `docs/readme-setup` — documentation only

## Commits

- Write commits in the imperative mood: `Add JWT denylist check`, not `Added` or `Adding`.
- Keep the subject line under 72 characters.
- Reference the relevant task or requirement in the body when applicable:
  ```
  Add JWT denylist check on every token validation

  Implements requirement 2.5 and 14.5. Checks Redis SET denylist:{userId}
  before accepting any JWT, ensuring deleted users cannot re-authenticate.
  ```
- One logical change per commit. Do not bundle unrelated changes.
- Never commit generated files (`dist/`, `build/`, `coverage/`) — these are covered by `.gitignore`.
- Never commit `.env` or any file containing real secrets. Only `.env.example` with placeholders is committed.

## Staging

- Stage specific files rather than using `git add .` to avoid accidentally committing unrelated changes.
- Review the diff with `git diff --staged` before committing.

## Pull Requests

- Push to a new branch and open a PR against `main`. Never force-push to `main`.
- Use `-u` flag when pushing a new branch: `git push -u origin feat/my-feature`.
- PR title: concise, under 70 characters, imperative mood.
- PR description must include:
  - **Summary**: what changed and why
  - **Tasks**: which spec tasks this implements (e.g., `Task 2.1, 3.1`)
  - **Testing**: how the change was verified (unit tests, integration tests, manual)
  - **Blocked / known issues**: anything incomplete or deferred

## Destructive Operations

- Never use `git push --force` on shared branches.
- Never use `git reset --hard` without explicit confirmation.
- Never use `git clean -f` without explicit confirmation.
- `git rebase` is allowed on local, unpushed branches only.
- `--amend` is allowed only on your own unpushed commits.

## Monorepo Conventions

- Commits that touch only one service should say so in the subject:
  - `[user-service] Add bcrypt password hashing`
  - `[chat-service] Implement atomic sequence number assignment`
  - `[frontend] Add JWT expiry redirect guard`
  - `[shared] Export TOMBSTONE_SENTINEL_UUID constant`
  - `[infra] Add docker-compose health checks`
- Commits touching multiple services omit the prefix and describe the cross-cutting change.

## Hooks

- Do not bypass pre-commit hooks with `--no-verify` unless explicitly instructed.
- Pre-commit hooks run `eslint` and `prettier --check`. Fix all errors before committing.

## Tags and Releases

- Use annotated tags for releases: `git tag -a v1.0.0 -m "Release v1.0.0"`.
- Tag format: `vMAJOR.MINOR.PATCH` following semver.
