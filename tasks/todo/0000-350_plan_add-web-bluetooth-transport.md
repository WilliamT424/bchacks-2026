# Add Web Bluetooth transport

## Why
Milestone M7 of PLAN.md. Read only these parts of it: §8.1, §8.11.

## What to change
Add lib/obd/transports/webbluetooth.ts and an isSupported() check. No Connect screen changes:
the frontend developer wires the button and builds the unsupported-browser screen.

## Done when
Tests with a fake navigator.bluetooth cover discovery, disconnect and unsupported.
