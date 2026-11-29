# Slow down PIN guessing and stop storing the raw PIN in the cookie

Severity: Medium. Section: PLAN.md §18, §19.

## What's wrong
`src/app/api/pin/route.ts:13-18` and `http.ts:131` have no rate limit or lockout, and `APP_PIN` has no minimum length
(`config.ts:209`). A 4-digit PIN behind the tunnel falls to 10,000 requests. The cookie holds the raw PIN and has no
`Secure` flag.

## What to change
- An in-memory per-IP attempt counter with a delay after a few failures, a minimum PIN length in the config schema,
  and a cookie holding an HMAC of the PIN (with `Secure` when the request is HTTPS).

Found by a code audit of origin/main (e8ea1ae) on 2026-11-28. Line numbers are from that commit.
