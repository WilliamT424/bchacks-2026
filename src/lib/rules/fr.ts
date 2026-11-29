// French (Canada) customer copy for the shared report (issue #53). Same tone rules as copy.ts: a code is a
// symptom, not a diagnosis, and wording about a reset never accuses anyone (it always names the battery too).
//
// The English red flags are stored as text, so each French sentence is rebuilt from the scan with the same
// inputs the rule used. It is only used when the English copy, rebuilt from those inputs, matches the stored
// English text exactly; otherwise the caller keeps the English (labelled as English). A rules change can
// never make the French say something the English didn't.
// Pure, like the rest of src/lib/rules.
import type { MonitorName, ScanResult } from "../scan/types";
import { clearedPermanentCustomer, COPY, FLAG_COPY } from "./copy";
import { KM_PER_MILE } from "./format";
import { MONITOR_PLAIN, plainForCode } from "./plain";
import type { CodeStatusCopy } from "./codeStatus";
import type { EmissionsReadiness } from "./emissions";
import { batteryVoltage, incompleteMonitors } from "./redflags";
import { codesUnread } from "./unread";
import type { RedFlag, RedFlagId, Units } from "./types";

// §16.7, for the French copy: never in customer text. Checked by tests/unit/rules/fr.test.ts.
export const BANNED_WORDS_FR = ["trafiqu", "fraude", "cach", "menti", "arnaque", "falsifi"] as const;

// ---- Numbers and lists -------------------------------------------------------------------------------

const whole = new Intl.NumberFormat("fr-CA", { maximumFractionDigits: 0 });
export const formatIntFr = (n: number): string => whole.format(Math.round(n));

// French counts 0 and 1 as singular.
const pluralFr = (n: number, one: string, many: string): string => (n <= 1 ? one : many);

export function distanceTextFr(km: number, units: Units): string {
  if (units === "imperial") {
    const mi = Math.round(km / KM_PER_MILE);
    return mi < 1 ? "moins d'un mille" : `${formatIntFr(mi)} ${pluralFr(mi, "mille", "milles")}`;
  }
  const n = Math.round(km);
  return n < 1 ? "moins de 1 km" : `${formatIntFr(n)} km`;
}

// "145 000 km", or "145 000 km (90 100 mi)" in imperial, like odometerText.
export function odometerTextFr(km: number, units: Units): string {
  const metric = `${formatIntFr(km)} km`;
  return units === "imperial" ? `${metric} (${formatIntFr(km / KM_PER_MILE)} mi)` : metric;
}

const voltsFr = (v: number): string => `${v.toFixed(1).replace(".", ",")} V`;

// "a", "a et b", "a, b et c"
export function joinListFr(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} et ${items[items.length - 1]}`;
}

const SMALL = ["zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf"];
const countWordFr = (n: number): string => SMALL[n] ?? formatIntFr(n);

// ---- Code and self-test names ------------------------------------------------------------------------

// Keyed by the English area in plain.ts, so a code group maps to French without changing plain.ts.
const AREA_FR: Record<string, string> = {
  "the fuel and air mixture": "le mélange d'air et de carburant",
  "the engine's ignition (misfire)": "l'allumage du moteur (ratés)",
  "the emissions controls": "les dispositifs antipollution",
  "the exhaust's catalytic converter system": "le convertisseur catalytique de l'échappement",
  "the fuel vapor (EVAP) system": "le système de récupération des vapeurs de carburant (EVAP)",
  "the idle and speed controls": "le contrôle du ralenti et de la vitesse",
  "the charging system": "le système de charge",
  "the engine computer and its circuits": "l'ordinateur du moteur et ses circuits",
  "the transmission": "la transmission",
  "the hybrid system": "le système hybride",
  "the engine or emissions systems": "le moteur ou les systèmes antipollution",
  "an engine or transmission system (a maker-specific code)": "un système du moteur ou de la transmission (code propre au constructeur)",
  "the cooling system": "le système de refroidissement",
  "the engine's sensors and their circuits": "les capteurs du moteur et leurs circuits",
  "the body electronics": "l'électronique de la carrosserie",
  "the chassis systems (brakes, steering or suspension)": "les systèmes du châssis (freins, direction ou suspension)",
  "the communication network between the car's computers": "le réseau de communication entre les ordinateurs de la voiture",
};

// Every code in kb/dtc.json (tests/unit/rules/fr.test.ts checks this). Like plain.ts, each names what the
// car reported, never what caused it.
const TITLE_FR: Record<string, string> = {
  P0010: "problème de circuit de l'actionneur de calage de l'arbre à cames, rangée 1",
  P0011: "calage de l'arbre à cames plus avancé que prévu, rangée 1",
  P0016: "les signaux de position du vilebrequin et de l'arbre à cames ne concordent pas, rangée 1",
  P0087: "pression de carburant plus basse que prévu",
  P0101: "lecture du débitmètre d'air hors de la plage prévue",
  P0102: "signal du débitmètre d'air faible",
  P0113: "signal du capteur de température de l'air d'admission élevé",
  P0117: "signal du capteur de température du liquide de refroidissement faible",
  P0118: "signal du capteur de température du liquide de refroidissement élevé",
  P0121: "lecture du capteur de position du papillon hors de la plage prévue",
  P0128: "le moteur se réchauffe plus lentement que prévu",
  P0131: "signal de la sonde d'oxygène faible, rangée 1 capteur 1",
  P0133: "sonde d'oxygène lente à réagir, rangée 1 capteur 1",
  P0135: "problème de circuit du chauffage de la sonde d'oxygène, rangée 1 capteur 1",
  P0141: "problème de circuit du chauffage de la sonde d'oxygène, rangée 1 capteur 2",
  P0171: "mélange pauvre, rangée 1 (trop d'air ou pas assez de carburant)",
  P0172: "mélange riche, rangée 1 (trop de carburant ou pas assez d'air)",
  P0174: "mélange pauvre, rangée 2 (trop d'air ou pas assez de carburant)",
  P0175: "mélange riche, rangée 2 (trop de carburant ou pas assez d'air)",
  P0300: "ratés d'allumage dans plus d'un cylindre",
  P0325: "problème de circuit du capteur de cliquetis",
  P0335: "problème de circuit du capteur de position du vilebrequin",
  P0340: "problème de circuit du capteur de position de l'arbre à cames",
  P0401: "débit de recirculation des gaz d'échappement (EGR) plus faible que prévu",
  P0411: "débit d'injection d'air secondaire différent de celui prévu",
  P0420: "efficacité du convertisseur catalytique sous la normale",
  P0430: "efficacité du convertisseur catalytique sous la normale, rangée 2",
  P0440: "problème du système de récupération des vapeurs de carburant",
  P0441: "débit de purge des vapeurs de carburant différent de celui prévu",
  P0442: "petite fuite dans le système de récupération des vapeurs de carburant",
  P0446: "problème de circuit de la commande de mise à l'air libre du système de vapeurs de carburant",
  P0455: "grosse fuite dans le système de récupération des vapeurs de carburant",
  P0456: "très petite fuite dans le système de récupération des vapeurs de carburant",
  P0500: "problème du capteur de vitesse du véhicule",
  P0505: "problème de contrôle du régime de ralenti",
  P0506: "régime de ralenti plus bas que prévu",
  P0507: "régime de ralenti plus élevé que prévu",
  P0562: "tension du système basse",
  P0563: "tension du système élevée",
  P0606: "défaillance du processeur de l'ordinateur du moteur",
  P0700: "défaillance du système de commande de la transmission",
  P0715: "problème de circuit du capteur de vitesse d'entrée de la transmission",
  P0740: "problème de circuit de l'embrayage du convertisseur de couple",
  P0741: "l'embrayage du convertisseur de couple ne s'engage pas comme prévu",
  U0100: "perte de communication avec l'ordinateur du moteur",
  U0101: "perte de communication avec l'ordinateur de la transmission",
  U0121: "perte de communication avec l'ordinateur des freins antiblocage (ABS)",
};

export function plainForCodeFr(raw: string): { title: string; area: string } {
  const code = raw.trim().toUpperCase();
  const area = AREA_FR[plainForCode(code).area] ?? plainForCode(code).area;
  const known = TITLE_FR[code];
  if (known) return { title: known, area };
  const misfire = /^P030([1-9])$/.exec(code);
  if (misfire) return { title: `raté d'allumage dans le cylindre ${misfire[1]}`, area };
  return { title: `une anomalie touchant ${area}`, area };
}

const plainTitlesFr = (codes: string[]): string => [...new Set(codes.map((c) => plainForCodeFr(c).title))].join("; ");

export const MONITOR_PLAIN_FR: Record<MonitorName, { label: string; phrase: string }> = {
  misfire: { label: "Détection des ratés", phrase: "détection des ratés" },
  fuelSystem: { label: "Système d'alimentation", phrase: "système d'alimentation" },
  components: { label: "Composants du moteur", phrase: "composants du moteur" },
  catalyst: { label: "Convertisseur catalytique", phrase: "convertisseur catalytique" },
  heatedCatalyst: { label: "Convertisseur catalytique chauffé", phrase: "convertisseur catalytique chauffé" },
  evap: { label: "Système de vapeurs de carburant (EVAP)", phrase: "système de vapeurs de carburant (EVAP)" },
  secondaryAir: { label: "Système d'air secondaire", phrase: "système d'air secondaire" },
  acRefrigerant: { label: "Frigorigène de la climatisation", phrase: "frigorigène de la climatisation" },
  o2Sensor: { label: "Sondes d'oxygène", phrase: "sondes d'oxygène" },
  o2Heater: { label: "Chauffage des sondes d'oxygène", phrase: "chauffage des sondes d'oxygène" },
  egrVvt: { label: "EGR / calage variable des soupapes", phrase: "EGR / calage variable des soupapes" },
  nmhcCatalyst: { label: "Catalyseur diesel", phrase: "catalyseur diesel" },
  noxScr: { label: "Système NOx / SCR", phrase: "système NOx / SCR" },
  boostPressure: { label: "Pression de suralimentation", phrase: "pression de suralimentation" },
  exhaustGasSensor: { label: "Capteur des gaz d'échappement", phrase: "capteur des gaz d'échappement" },
  pmFilter: { label: "Filtre à particules", phrase: "filtre à particules" },
};

export const CONFIDENCE_LABEL_FR = { High: "Élevée", Medium: "Moyenne", Low: "Faible" } as const;
export const SEVERITY_LABEL_FR = { high: "Élevée", medium: "Moyenne", info: "Info" } as const;

// ---- Customer sentences ------------------------------------------------------------------------------

const RESET =
  "La mémoire des anomalies de la voiture a été réinitialisée récemment, soit en effaçant les codes, soit en débranchant la batterie.";

export const COPY_FR = {
  cleanCar: "Bonne nouvelle : aucun code d'anomalie, et tous les autotests sont terminés. L'ordinateur de cette voiture n'a rien à signaler.",
  storedCodes: (codes: string[]) =>
    `L'ordinateur de la voiture a enregistré ${pluralFr(codes.length, "un code d'anomalie", "des codes d'anomalie")} (${plainTitlesFr(codes)}). Un code est un symptôme : un technicien devrait en confirmer la cause.`,
  permanentOnly: (codes: string[]) =>
    `Le témoin d'anomalie est éteint, mais l'ordinateur de la voiture garde encore un problème en mémoire (${plainTitlesFr(codes)}). Cette mémoire ne peut pas être effacée avec un outil de diagnostic. Elle s'efface seulement quand la voiture se reteste elle-même et réussit.`,
  clearedRecent: (selfTestsUnfinished: boolean) =>
    selfTestsUnfinished
      ? `${RESET} Certains autotests ne sont pas encore terminés, alors nous ne pouvons pas confirmer que tout va bien.`
      : `${RESET} Ses autotests sont terminés depuis, mais il y a moins d'historique de conduite que d'habitude sur lequel se fier.`,
  monitorsIncomplete: (phrases: string[]) =>
    `Votre voiture effectue des autotests pendant que vous roulez. ${phrases.length} d'entre eux ${pluralFr(phrases.length, "n'est pas encore terminé", "ne sont pas encore terminés")} : ${joinListFr(phrases)}.`,
  milOn: "Le témoin de vérification du moteur est allumé, ce qui signifie que la voiture a confirmé une anomalie.",
  milDistance: (km: number, units: Units) => `La voiture a roulé ${distanceTextFr(km, units)} avec le témoin d'anomalie allumé.`,
  pending: (codes: string[]) => `La voiture a remarqué quelque chose qu'elle est encore en train de vérifier (${plainTitlesFr(codes)}).`,
  odoMismatch: (pidKm: number, userKm: number, units: Units) =>
    `Le kilométrage enregistré dans l'ordinateur du moteur (${odometerTextFr(pidKm, units)}) ne correspond pas à la lecture du tableau de bord (${odometerTextFr(userKm, units)}).`,
  battery: (v: number) => `La lecture de la batterie et du système de charge était de ${voltsFr(v)}, hors de la plage normale.`,
  network: "Certains ordinateurs de la voiture ne communiquent pas correctement entre eux. C'est souvent un problème de câblage.",
  recalls: (n: number) =>
    n === 1
      ? "Il y a 1 rappel de sécurité pour ce modèle et cette année. Il a peut-être déjà été effectué. Vérifiez auprès du constructeur avec le NIV."
      : `Il y a ${formatIntFr(n)} rappels de sécurité pour ce modèle et cette année. Ils ont peut-être déjà été effectués. Vérifiez auprès du constructeur avec le NIV.`,
  scanIncomplete: "Nous n'avons pas pu terminer toutes les vérifications.",
  codesUnread:
    "Certaines vérifications n'ont pas pu être lues, alors le témoin d'anomalie ou des codes d'anomalie peuvent manquer. Demandez une deuxième lecture.",
  clearedPermanent: (codes: string[]) => {
    const areas = [...new Set(codes.map((c) => plainForCodeFr(c).area))];
    const problems =
      areas.length === 1 && codes.length === 1
        ? `un problème touchant ${areas[0]}`
        : `${countWordFr(codes.length)} problèmes, touchant ${joinListFr(areas)}`;
    return `La mémoire des anomalies de la voiture a été réinitialisée récemment, ce qui arrive quand les codes sont effacés ou que la batterie est débranchée. L'ordinateur garde encore en mémoire ${problems}. Il ne ${pluralFr(codes.length, "l'oubliera", "les oubliera")} qu'une fois que la voiture se sera retestée elle-même avec succès.`;
  },
} as const;

// ---- Translating stored English ----------------------------------------------------------------------

const codesOf = (scan: ScanResult, kind: "stored" | "pending" | "permanent") => [
  ...new Set(scan.dtcs.filter((d) => d.kind === kind).map((d) => d.code)),
];

type Pair = { en: string; fr: string } | null;

// For each flag: its English customer text and its French, from the same inputs evaluate() used.
const FLAGS: Record<RedFlagId, (scan: ScanResult, units: Units, flag: RedFlag) => Pair> = {
  "RF-PERMANENT-ONLY": (scan) => {
    const codes = codesOf(scan, "permanent");
    return { en: FLAG_COPY.permanentOnly.customer(codes), fr: COPY_FR.permanentOnly(codes) };
  },
  "RF-CLEARED-RECENT": (scan) => {
    const unfinished = incompleteMonitors(scan).incomplete.length > 0;
    return { en: FLAG_COPY.clearedRecent.customer(unfinished), fr: COPY_FR.clearedRecent(unfinished) };
  },
  "RF-MONITORS-INCOMPLETE": (scan) => {
    const names = incompleteMonitors(scan).incomplete;
    return {
      en: FLAG_COPY.monitorsIncomplete.customer(names.map((m) => MONITOR_PLAIN[m].phrase)),
      fr: COPY_FR.monitorsIncomplete(names.map((m) => MONITOR_PLAIN_FR[m].phrase)),
    };
  },
  "RF-MIL-ON": () => ({ en: FLAG_COPY.milOn.customer(), fr: COPY_FR.milOn }),
  "RF-MIL-DISTANCE": (scan, units) => {
    const km = scan.withMil.distanceKm;
    return km === null ? null : { en: FLAG_COPY.milDistance.customer(km, units), fr: COPY_FR.milDistance(km, units) };
  },
  "RF-PENDING": (scan) => {
    const codes = codesOf(scan, "pending");
    return { en: FLAG_COPY.pending.customer(codes), fr: COPY_FR.pending(codes) };
  },
  "RF-ODO-MISMATCH": (scan, units) => {
    const pid = scan.odometer.pidKm;
    const user = scan.odometer.userKm;
    return pid === null ? null : { en: FLAG_COPY.odoMismatch.customer(pid, user, units), fr: COPY_FR.odoMismatch(pid, user, units) };
  },
  "RF-BATTERY": (scan) => {
    const v = batteryVoltage(scan);
    return v === null ? null : { en: FLAG_COPY.battery.customer(v), fr: COPY_FR.battery(v) };
  },
  "RF-NETWORK": () => ({ en: FLAG_COPY.network.customer(), fr: COPY_FR.network }),
  "RF-RECALLS": (_scan, _units, flag) => {
    const n = Number(flag.evidence[0]?.value);
    return Number.isInteger(n) ? { en: FLAG_COPY.recalls.customer(n), fr: COPY_FR.recalls(n) } : null;
  },
  "RF-CODES-UNREAD": () => ({ en: FLAG_COPY.codesUnread.customer(), fr: COPY_FR.codesUnread }),
  "RF-SCAN-INCOMPLETE": () => ({ en: FLAG_COPY.scanIncomplete.customer(), fr: COPY_FR.scanIncomplete }),
};


/** The flag's customer text in French, or null when it can't be matched to the stored English. */
export function customerFlagTextFr(flag: RedFlag, scan: ScanResult, units: Units): string | null {
  const pair = FLAGS[flag.id as RedFlagId]?.(scan, units, flag) ?? null;
  return pair && pair.en === flag.customerText ? pair.fr : null;
}

/** The report headline (scanHeadline().customer) in French, or null when it can't be matched. */
export function customerHeadlineFr(english: string, scan: ScanResult, flags: readonly RedFlag[], units: Units): string | null {
  if (english === COPY.cleanCar) return COPY_FR.cleanCar;
  if (english === COPY.codesUnread && codesUnread(scan)) return COPY_FR.codesUnread;
  const permanent = codesOf(scan, "permanent");
  if (permanent.length && english === clearedPermanentCustomer(permanent)) return COPY_FR.clearedPermanent(permanent);
  const stored = codesOf(scan, "stored");
  if (stored.length && english === COPY.storedCodesCustomer(stored)) return COPY_FR.storedCodes(stored);
  const flag = flags.find((f) => f.customerText === english);
  return flag ? customerFlagTextFr(flag, scan, units) : null;
}

// ---- Code statuses and emissions readiness -----------------------------------------------------------

export const CODE_STATUS_FR: CodeStatusCopy = {
  statuses: {
    stored: { label: "Enregistré", meaning: "Aussi appelé confirmé : les vérifications de la voiture ont enregistré ce code d'anomalie." },
    pending: {
      label: "En attente",
      meaning: "La voiture a remarqué une anomalie possible, mais ne l'a pas confirmée. Plus de conduite peut la confirmer ou l'écarter.",
    },
    permanent: {
      label: "Permanent",
      meaning:
        "Un code lié aux émissions qu'un outil de diagnostic ne peut pas effacer. Il peut rester après une réparation, jusqu'à ce que les vérifications de la voiture s'exécutent et réussissent.",
    },
  },
  title: "Ce que signifient les états",
  caveat: "Aucun état à lui seul n'indique la cause d'un code, la pièce défaillante ou les intentions de qui que ce soit.",
};

export const EMISSIONS_FR = {
  heading: "Test d'émissions",
  note: "Selon la vérification OBD qu'utilisent la plupart des programmes d'émissions aux États-Unis (guide de l'EPA). Les règles varient selon la province et l'État, et ceci n'est pas un test officiel.",
};

/** The emissions verdict in French, built from the same numbers as the English one. */
export function emissionsFr(r: EmissionsReadiness, milOn: boolean, modelYear: number | null): { title: string; detail: string } {
  const limit = r.yearAssumed
    ? " (la limite pour les véhicules de 2001 et plus récents, l'année modèle étant inconnue)"
    : ` pour un véhicule de ${modelYear}`;
  const allowed = `Au plus ${r.allowed} ${pluralFr(r.allowed, "peut être inachevé", "peuvent être inachevés")}${limit}.`;
  if (milOn) {
    return {
      title: "Échouerait à un test d'émissions",
      detail: "Le témoin de vérification du moteur est allumé. Un test d'émissions échoue tant qu'il l'est, peu importe les autotests.",
    };
  }
  if (r.verdict === "unknown") {
    return { title: "État de préparation aux émissions inconnu", detail: "Cette voiture n'a pas transmis les autotests qu'un test d'émissions vérifie." };
  }
  if (r.verdict === "not_ready") {
    return {
      title: "Pas encore prête pour un test d'émissions",
      detail: `${r.unfinished} ${pluralFr(r.unfinished, "autotest n'est pas terminé", "autotests ne sont pas terminés")}. ${allowed} Les autotests recommencent quand les codes sont effacés ou que la batterie est débranchée ; quelques jours de conduite normale les terminent habituellement.`,
    };
  }
  return {
    title: "Prête pour un test d'émissions",
    detail:
      r.unfinished === 0
        ? `Le témoin d'anomalie est éteint et les ${r.checked} autotests que vérifie un test d'émissions sont tous terminés.`
        : `Le témoin d'anomalie est éteint et ${r.checked - r.unfinished} autotests sur ${r.checked} sont terminés. ${allowed}`,
  };
}
