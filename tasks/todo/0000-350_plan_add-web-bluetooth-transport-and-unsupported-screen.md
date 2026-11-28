# Add Web Bluetooth transport and unsupported screen

## Why
Milestone M7 of PLAN.md. Read only these parts of it: §8.11, §16.6 S2, S2b.

## What to change
Add transports/webbluetooth.ts, wire Connect adapter, add the unsupported browser screen.

## Done when
Tests with a fake navigator.bluetooth cover discovery, disconnect and unsupported.
