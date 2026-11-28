# CLAUDE.md

Guidance for Claude Code in this repository.

## Project

BCHacks 2026 hackathon project. The idea and tech stack are not decided yet. Once they are, fill in this section and Commands.

## Commands

_TBD: install, run, build, test, lint._

## How to work here

- Hackathon pace: build the simplest thing that works for the demo. Avoid premature abstraction.
- Keep `main` runnable and demoable.
- Ask before adding a major dependency, framework, or paid service.
- Never hardcode or commit secrets. Put them in `.env` and list the variable names in `.env.example`.

## Commits and documentation

Follow the "Documentation rules: every commit" section of [README.md](README.md):

- Use the `<type>: <summary>` format with `What:`, `Why:`, and `Test:` lines.
- Update the related docs in the same commit as the code.
- Report testing honestly. Write "not tested" if it wasn't.
- Keep each commit to one logical change.
- Commit or push only when asked.

When the stack, commands, or structure change, update this file too.
