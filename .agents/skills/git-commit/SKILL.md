---
name: git-commit
description: Organize, verify, commit, and push repository changes using Conventional Commits aligned with the project's git history. Activate when the user asks to commit, stage, split commits, or push code.
---

# Git Commit & Push Workflow

Follow this workflow whenever committing or pushing changes in this repository so commit history stays atomic, readable, and consistent with existing commits (`<type>(<scope>): <imperative summary>`).

## 1. Inspect Repository State & History

Always run these first before staging anything:

```powershell
git log -n 10 --oneline
git branch -vv
git status -u --short
```

## 2. Commit Format (Conventional Commits)

Use the format:

```text
<type>(<scope>): <short imperative summary>
```

- **Allowed types**:
  - `feat`: new user-facing capability, schema field, template, route, or component
  - `fix`: bug fix, concurrency/sync fix, styling bug, or broken behavior
  - `refactor`: structural UI/code cleanup with no new feature or bug fix
  - `docs`: copywriting, i18n text polish, README, or documentation
  - `style`: formatting or CSS token adjustments only
  - `test`: adding or updating tests
  - `chore`: skills, tooling, build config, or maintenance
- **Scope**: short lowercase module/area name, e.g. `cv-workbench`, `mcp`, `pdf-engine`, `workspace`, `auth`, `ui`, `copy`, `skills`. Omit scope only for cross-cutting monorepo changes.
- **Summary rules**:
  - Imperative mood, lowercase first letter, no trailing period, ideally under 72 characters.
  - Never include secrets, `.env` files, or temporary scratch artifacts.

## 3. Split Changes into Atomic Commits

Group modified, deleted, and untracked files by logical concern rather than dumping everything into one commit:

1. **Skills / tooling** (`chore(skills): ...`)
2. **Backend / API / MCP fixes or features** (`fix(mcp): ...`, `feat(api): ...`)
3. **Contracts & schemas** (`feat(cv): ...`) when paired with a cross-stack feature
4. **Frontend feature modules** (`feat(pdf-engine): ...`, `feat(workspace): ...`)
5. **UI/UX refactors & shared primitives** (`refactor(cv-workbench): ...`)
6. **Copy / i18n updates** (`docs(copy): ...`)

Stage each group explicitly by file paths (never `git add -A` blindly when multiple concerns exist), then commit:

```powershell
git add -- <file1> <file2> ...
git commit -m "<type>(<scope>): <summary>"
```

## 4. Verify Before & After

- If code changed in `frontend/`, ensure `npm run typecheck`, `npm run lint`, and `npm test` have passed for the current working tree.
- If code changed in `backend/`, ensure `go test ./...` passes.
- After all commits are created, run `git status --short` and `git log -n 10 --oneline` to confirm a clean working tree.

## 5. Push Policy

- **Only push** when the user explicitly asks to push.
- Push the current branch to its tracking remote:

```powershell
git push origin HEAD
```
