# Add order list and CSV export route

## Why
Milestone M6 of PLAN.md. Read only these parts of it: §16.6 S7 (grouping and totals only), §18 (CSV columns).

## What to change
Add lib/order/order.ts (group by supplier, quantities, totals), lib/order/csv.ts and the order.csv route.
No order screen or print styles: the frontend developer builds those.

## Done when
Tests cover escaping, BOM and header order.

## Result
Done by hand on branch backend/person4, merged into claude/hackathon-frontend-setup-4tr7zv (17d0757).
