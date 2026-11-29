// Where the OBD port is and how to get connected (PLAN.md §16.6 S2). The drawing is our own.
import { ChevronRight, CircleHelp } from "lucide-react";
import { IconTile } from "./ui";

const STEPS = [
  ["Plug in the adapter.", "The port is under the dashboard, left of the steering column, about knee height. Push the adapter in firmly."],
  ["Turn the ignition on.", "Running the engine is best. With a push button, press it without touching the brake until the dash lights come on."],
  ["Tap Connect adapter.", "No need to pair it in the phone's settings."],
] as const;

const HELP = [
  "Check the adapter is pushed all the way in and its light is on.",
  "Check the ignition is on. Some ports have no power when it is off.",
  "Turn on the phone's Bluetooth. If the phone asks, allow location or nearby devices.",
  "Use Chrome on an Android phone.",
  "It must be a Bluetooth Low Energy (BLE) adapter. Older “classic” Bluetooth adapters never appear here.",
  "Look for names like “OBD”, or “Dongle” and a number.",
  "Close other scanner apps. An adapter usually talks to one at a time.",
];

// Two rows of eight pins.
const PINS = [0, 1].flatMap((row) => Array.from({ length: 8 }, (_, i) => ({ x: 42 + i * 8.6, y: 166 + row * 14 })));

// Greys for the car, the one accent blue for the port. Token classes, so print turns it light too.
function PortDrawing() {
  return (
    <svg viewBox="0 0 320 220" role="img" aria-labelledby="obd-port-title" className="block h-auto w-full">
      <title id="obd-port-title">
        The driver&apos;s footwell: the OBD port is under the dashboard, to the left of the steering column, above the pedals.
      </title>

      {/* Dashboard, steering column and wheel */}
      <path d="M0 0H320V84Q230 100 160 92T0 88Z" className="fill-bg" />
      <path d="M196 40H232L226 122H202Z" className="fill-surface-3" />
      <g fill="none" strokeWidth="9" strokeLinecap="round" className="stroke-muted">
        <circle cx="214" cy="30" r="58" />
        <path d="M158 30H270M214 30V86" />
      </g>
      <circle cx="214" cy="30" r="14" className="fill-muted" />

      {/* Pedals */}
      <g strokeWidth="1.5" className="fill-surface-3 stroke-faint">
        <path d="M190 154H232V184H190Z" />
        <path d="M262 142H286L292 206H268Z" />
      </g>

      {/* The port, highlighted */}
      <path d="M92 96H128L123 112H97Z" className="fill-accent" />
      <circle cx="110" cy="104" r="28" fill="none" strokeWidth="2.5" strokeDasharray="5 5" strokeLinecap="round" className="stroke-accent" />
      <text x="110" y="68" textAnchor="middle" fontSize="15" fontWeight="600" className="fill-accent">
        OBD port
      </text>

      {/* Close-up of its shape */}
      <path d="M96 128L84 146" strokeWidth="2" strokeLinecap="round" className="stroke-accent" />
      <path d="M26 154H122L110 194H38Z" strokeWidth="2.5" strokeLinejoin="round" className="fill-bg stroke-accent" />
      {PINS.map((pin) => (
        <rect key={`${pin.x}-${pin.y}`} x={pin.x} y={pin.y} width="4" height="7" rx="1" className="fill-accent" />
      ))}
      <text x="74" y="213" textAnchor="middle" fontSize="13" className="fill-muted">
        16-pin socket
      </text>
    </svg>
  );
}

export function ObdPortGuide() {
  return (
    <>
      <figure className="mx-auto max-w-[420px] overflow-hidden rounded-md bg-surface-2 pb-1">
        <PortDrawing />
      </figure>
      <ol className="mt-5 space-y-4">
        {STEPS.map(([title, detail], i) => (
          <li key={title} className="flex gap-3.5">
            <span
              aria-hidden
              className="font-rounded tnum flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full bg-accent-soft text-[15px] font-semibold text-accent"
            >
              {i + 1}
            </span>
            <span className="min-w-0 pt-1">
              <strong className="block text-headline">{title}</strong>{" "}
              <span className="mt-0.5 block text-[15px] leading-5 text-muted">{detail}</span>
            </span>
          </li>
        ))}
      </ol>
    </>
  );
}

/** A disclosure row, like an iOS Settings row that expands in place. */
export function AdapterHelp() {
  return (
    <details className="group overflow-hidden rounded-lg bg-surface">
      <summary className="flex min-h-[52px] cursor-pointer items-center gap-3.5 px-4 py-3 transition-colors hover:bg-fill active:bg-surface-2">
        <IconTile color="var(--surface-3)">
          <CircleHelp size={18} aria-hidden />
        </IconTile>
        <span className="min-w-0 flex-1 text-[17px] leading-[22px]">Adapter not showing?</span>
        <ChevronRight
          size={18}
          strokeWidth={2.5}
          aria-hidden
          className="-mr-1 shrink-0 text-faint opacity-70 transition-transform duration-200 group-open:rotate-90"
        />
      </summary>
      <ul className="list-disc space-y-2.5 pb-4 pl-[60px] pr-4 pt-1 text-[15px] leading-5 text-muted marker:text-faint">
        {HELP.map((tip) => (
          <li key={tip}>{tip}</li>
        ))}
      </ul>
    </details>
  );
}
