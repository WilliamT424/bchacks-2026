# Server backlog

Server-side issues for the session that owns `src/app/api` and
`src/lib/{db,ai,enrich,parts,report,estimate,order,demo,errors}` (see CLAUDE.md). Workers never take these:
they only read `tasks/todo/`.
