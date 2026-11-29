# Wire Connect adapter and unsupported screen

## Why
Milestone M7 of PLAN.md. Read only these parts of it: §16.6 S2, S2b.

## What to change
Call the Web Bluetooth transport from the Connect adapter tap, and show S2b when it isn't supported.
Uses lib/obd/transports/webbluetooth.ts from bot task 0000-350.

## Done when
A browser without navigator.bluetooth sees S2b with Use demo car.
