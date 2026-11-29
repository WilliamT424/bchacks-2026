// Where the OBD port is and how to get connected (PLAN.md §16.6 S2). The drawing is our own.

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

function PortDrawing() {
  return (
    <svg viewBox="0 0 320 220" role="img" aria-labelledby="obd-port-title" className="h-auto w-full max-w-[420px]">
      <title id="obd-port-title">
        The driver&apos;s footwell: the OBD port is under the dashboard, to the left of the steering column, above the pedals.
      </title>

      {/* Dashboard, steering column and wheel */}
      <path d="M0 0H320V84Q230 100 160 92T0 88Z" fill="var(--surface-2)" stroke="var(--border)" strokeWidth="2" />
      <path d="M196 40H232L226 122H202Z" fill="var(--border)" />
      <g fill="none" stroke="var(--text-muted)" strokeWidth="9" strokeLinecap="round">
        <circle cx="214" cy="30" r="58" />
        <path d="M158 30H270M214 30V86" />
      </g>
      <circle cx="214" cy="30" r="14" fill="var(--text-muted)" />

      {/* Pedals */}
      <g fill="var(--surface-2)" stroke="var(--text-faint)" strokeWidth="2">
        <path d="M190 154H232V184H190Z" />
        <path d="M262 142H286L292 206H268Z" />
      </g>

      {/* The port, highlighted */}
      <path d="M92 96H128L123 112H97Z" fill="var(--peach)" />
      <circle cx="110" cy="104" r="28" fill="none" stroke="var(--pink)" strokeWidth="3" strokeDasharray="6 5" />
      <text x="110" y="68" textAnchor="middle" fill="var(--peach)" fontSize="14" fontWeight="700" className="font-mono-code">
        OBD PORT
      </text>

      {/* Close-up of its shape */}
      <path d="M96 128L84 146" stroke="var(--pink)" strokeWidth="2" />
      <path d="M26 154H122L110 194H38Z" fill="var(--bg)" stroke="var(--peach)" strokeWidth="3" strokeLinejoin="round" />
      {PINS.map((pin) => (
        <rect key={`${pin.x}-${pin.y}`} x={pin.x} y={pin.y} width="4" height="7" fill="var(--peach)" />
      ))}
      <text x="74" y="213" textAnchor="middle" fill="var(--text-muted)" fontSize="14" className="font-mono-code">
        16-PIN SOCKET
      </text>
    </svg>
  );
}

export function ObdPortGuide() {
  return (
    <>
      <figure className="flex justify-center border border-[var(--border)] bg-[var(--bg)] p-2">
        <PortDrawing />
      </figure>
      <ol className="mt-4 space-y-3">
        {STEPS.map(([title, detail], i) => (
          <li key={title} className="flex gap-3 text-sm leading-6">
            <span aria-hidden className="font-silkscreen text-[var(--peach)]">
              {i + 1}
            </span>
            <span>
              <strong>{title}</strong> <span className="text-[var(--text-muted)]">{detail}</span>
            </span>
          </li>
        ))}
      </ol>
    </>
  );
}

export function AdapterHelp() {
  return (
    <details className="mt-3">
      <summary className="flex min-h-11 cursor-pointer items-center font-mono-code text-xs tracking-wider">ADAPTER NOT SHOWING?</summary>
      <ul className="list-disc space-y-2 pl-5 text-sm leading-6 text-[var(--text-muted)]">
        {HELP.map((tip) => (
          <li key={tip}>{tip}</li>
        ))}
      </ul>
    </details>
  );
}
