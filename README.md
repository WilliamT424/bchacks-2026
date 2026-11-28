# BCHacks 2026

> _One sentence: what the project does and who it is for._

## Overview

- **Problem:** _TBD_
- **Solution:** _TBD_
- **Tech stack:** _TBD_
- **Demo:** _link to video or deployed app_

## Getting started

```bash
git clone https://github.com/WilliamT424/bchacks-2026.git
cd bchacks-2026
# TODO: install and run commands
```

If the project needs environment variables, list their names (never their values) in `.env.example`, then copy it to `.env`.

## Project structure

| Path | Contents |
|------|----------|
| `GOALS.md` | What the overnight planners should work toward |
| `bots/` | Overnight agent loops ([setup guide](bots/README.md)) |
| `tasks/` | Task queue: `todo/`, `done/`, `failed/` |

## Documentation rules: every commit

Each commit should be understandable to a teammate (or a judge) who wasn't there when it was written.

### 1. Commit message format

```
<type>: <short summary, imperative, under 72 characters>

What: what changed
Why: the reason for the change
Test: how you checked it works (or "not tested")
```

| Type       | Use for                          |
|------------|----------------------------------|
| `feat`     | New feature                      |
| `fix`      | Bug fix                          |
| `docs`     | Documentation only               |
| `style`    | Formatting or visual polish      |
| `refactor` | Restructuring, same behaviour    |
| `test`     | Adding or changing tests         |
| `chore`    | Setup, dependencies, config      |

Example:

```
feat: add login form with email validation

What: new login page and client-side email check
Why: users need an account to save their data
Test: submitted valid and invalid emails locally
```

### 2. Update docs in the same commit

| If you changed...                | Also update...                  |
|----------------------------------|---------------------------------|
| Install or run steps             | Getting started                 |
| Environment variables            | `.env.example`                  |
| Folders or architecture          | Project structure               |
| Libraries, APIs, or services     | Tech stack and Credits          |
| Anything a user can see or do    | Overview                        |

Comment code only where the reason isn't obvious from reading it.

### 3. Before you commit

- [ ] One logical change per commit
- [ ] The app still runs
- [ ] No secrets, API keys, or `.env` files staged (check `git diff --staged`)
- [ ] Related docs updated

### Working as a team

- Pull before you start and before you push: `git pull --rebase`
- Use short-lived branches named like `feat/login` or `fix/crash-on-load`
- Keep `main` in a working, demoable state
- Don't force-push `main`

## Team

| Name | Role |
|------|------|
| _TBD_ | _TBD_ |

## Credits

_List third-party libraries, APIs, datasets, assets, and AI tools used. Hackathons often require this._
