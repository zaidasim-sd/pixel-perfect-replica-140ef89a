export const stages = [
  "Soaking",
  "Liming",
  "Deliming & Bating",
  "Pickling",
  "Tanning",
  "Retanning & Dyeing",
  "Fatliquoring",
  "Drying",
  "Finishing",
  "Quality Control",
  "Ready for Handover",
  "Handed Over",
] as const;

export type Stage = (typeof stages)[number];
export type Role = "Owner" | "Supervisor" | "Operator";
export type PersonRole =
  "Operator" | "Shift Supervisor" | "Production Manager" | "Garment Receiving";
export type CheckStatus = "upcoming" | "due_soon" | "overdue" | "done" | "missed";
export type DrumStatus = "running" | "idle" | "loading" | "unloading" | "maintenance";

export interface Person {
  id: string;
  name: string;
  role: PersonRole;
  shift: "A" | "B";
  available: boolean;
  awayReason: string | null;
  awaySince: number | null;
  coverPersonId: string | null;
  phone: string;
}
export interface Check {
  id: string;
  batchId: string;
  label: string;
  dueAt: number;
  windowMinutes: number;
  assignedToId: string;
  status: CheckStatus;
  completedAt: number | null;
  completedById: string | null;
  note: string;
  optionalReading: string;
}
export interface AlertRecord {
  id: string;
  batchId: string;
  checkId: string;
  level: 1 | 2 | 3;
  createdAt: number;
  acknowledgedAt: number | null;
  acknowledgedById: string | null;
  channel: "In-app" | "WhatsApp (simulated)" | "SMS (simulated)";
  recipientId: string;
  message: string;
}
export interface EventRecord {
  id: string;
  batchId: string;
  timestamp: number;
  actorId: string;
  type: string;
  message: string;
}
export interface Drum {
  id: string;
  name: string;
  status: DrumStatus;
  currentBatchId: string | null;
  zone: "Wet End A" | "Wet End B";
}
export interface Batch {
  id: string;
  hideType: "Cow" | "Buffalo" | "Goat" | "Sheep";
  pieces: number;
  weightKg: number;
  tanningType: "Chrome" | "Chrome-free" | "Vegetable";
  destination: "Export order" | "Domestic retail";
  orderRef: string;
  drumId: string | null;
  currentStage: Stage;
  stageStartedAt: number;
  assignedOperatorId: string;
  supervisorId: string;
  priority: "normal" | "high";
}
export interface Handover {
  id: string;
  batchId: string;
  requestedAt: number;
  requestedById: string;
  acceptedAt: number | null;
  acceptedById: string | null;
  rejectedAt?: number | null;
  rejectedById?: string | null;
  rejectedReason: string | null;
  status: "waiting" | "accepted" | "rejected";
}
export interface ProductionState {
  now: number;
  playing: boolean;
  speed: 1 | 10 | 60;
  demoMode: boolean;
  role: Role;
  factoryName: string;
  searchTerm: string;
  defaultGrace: number;
  level2After: number;
  level3After: number;
  amberWait: number;
  redWait: number;
  drums: Drum[];
  batches: Batch[];
  people: Person[];
  checks: Check[];
  alerts: AlertRecord[];
  events: EventRecord[];
  handovers: Handover[];
  selectedOperatorId: string;
  shiftNotes: { shift: "A" | "B"; note: string; at: number; authorId: string }[];
}

export const initialTime = Date.parse("2026-11-11T09:10:00.000Z");
const minute = 60_000;
const day = 24 * 60 * minute;
const onTimeCounts = [42, 38, 46, 43, 49, 35, 44, 47, 40, 52, 45, 39, 48, 46];
const completedCounts = [45, 41, 50, 47, 52, 39, 49, 51, 44, 56, 49, 43, 53, 50];
export const insightHistory = Array.from({ length: 14 }, (_, index) => {
  const date = new Date(initialTime - (13 - index) * day);
  return {
    date: Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
    onTime: onTimeCounts[index]!,
    completed: completedCounts[index]!,
    responseMinutes: [7.8, 9.4, 6.9, 8.2, 5.7, 11.1, 7.2, 6.4, 9.8, 5.9, 8.6, 10.2, 6.1, 7.5][
      index
    ]!,
    overdue: [3, 5, 2, 4, 1, 7, 3, 2, 6, 1, 4, 5, 2, 3][index]!,
    handoverWaitMinutes: [34, 48, 39, 61, 28, 52, 43, 37, 72, 31, 46, 57, 35, 41][index]!,
  };
});
export const overdueByHour = [
  0, 0, 0, 0, 0, 0, 1, 2, 4, 3, 2, 5, 4, 2, 3, 7, 5, 3, 2, 4, 3, 6, 2, 1,
].map((count, hour) => ({ hour, count }));
const peopleSeed: Person[] = [
  ...["Asif", "Bilal", "Kamran", "Naveed", "Shahid", "Imran", "Faisal", "Waqas"].map((name, i) => ({
    id: `op-${i + 1}`,
    name,
    role: "Operator" as const,
    shift: i < 4 ? ("A" as const) : ("B" as const),
    available: true,
    awayReason: null,
    awaySince: null,
    coverPersonId: null,
    phone: `+92 300 555 01${String(i + 1).padStart(2, "0")}`,
  })),
  {
    id: "sup-a",
    name: "Rashid",
    role: "Shift Supervisor",
    shift: "A",
    available: true,
    awayReason: null,
    awaySince: null,
    coverPersonId: null,
    phone: "+92 300 555 0201",
  },
  {
    id: "sup-b",
    name: "Imtiaz",
    role: "Shift Supervisor",
    shift: "B",
    available: true,
    awayReason: null,
    awaySince: null,
    coverPersonId: null,
    phone: "+92 300 555 0202",
  },
  {
    id: "manager",
    name: "Production Manager",
    role: "Production Manager",
    shift: "A",
    available: true,
    awayReason: null,
    awaySince: null,
    coverPersonId: null,
    phone: "+92 300 555 0203",
  },
  {
    id: "garment-1",
    name: "Garment Receiver A",
    role: "Garment Receiving",
    shift: "A",
    available: true,
    awayReason: null,
    awaySince: null,
    coverPersonId: null,
    phone: "+92 300 555 0204",
  },
  {
    id: "garment-2",
    name: "Garment Receiver B",
    role: "Garment Receiving",
    shift: "B",
    available: true,
    awayReason: null,
    awaySince: null,
    coverPersonId: null,
    phone: "+92 300 555 0205",
  },
];
const drumBatches = [
  "B-1031",
  "B-1032",
  "B-1033",
  "B-1034",
  "B-1035",
  "B-1036",
  "B-1037",
  "B-1038",
  "B-1039",
  "B-1040",
];
const stageFor = (i: number): Stage =>
  i < 7
    ? (stages[i] ?? "Soaking")
    : i === 7
      ? "Tanning"
      : i === 8
        ? "Fatliquoring"
        : i === 9
          ? "Fatliquoring"
          : i === 10
            ? "Drying"
            : i === 11
              ? "Finishing"
              : i === 12
                ? "Quality Control"
                : "Ready for Handover";

const stageAgeMinutes = [68, 51, 112, 83, 46, 129, 74, 97, 56, 141, 38, 92, 63, 117, 44, 105];
const eventAgeMinutes = [
  [7, 24, 58],
  [11, 39, 86, 143],
  [14, 45, 79, 111, 172],
  [9, 31, 94],
  [18, 53, 128, 177],
  [6, 36, 82],
  [16, 48, 105, 159],
  [8, 42, 89, 136],
  [12, 68, 121],
  [10, 29, 74, 109, 166],
  [22, 61, 102],
  [15, 47, 93, 151],
  [5, 34, 97],
  [13, 55, 115, 163],
  [24, 76, 124, 181],
  [19, 51, 88],
];
const productionNotes = [
  "Sample shade checked against the order card.",
  "Drain cycle reviewed before the next process window.",
  "Operator confirmed rotation and sample condition.",
  "Bath temperature reading added to the local shift record.",
  "Hide surface checked after the rinse cycle.",
  "Supervisor confirmed the process note and next check.",
  "Tanning recipe label matched to the batch paperwork.",
  "Drum loading sequence reviewed with the floor team.",
  "Color sample compared with the requested finish.",
  "Batch weight noted after the latest process step.",
  "Moisture reading recorded for the finishing handoff.",
  "Quality hold reviewed before the next shift window.",
  "Order priority reconfirmed with production planning.",
  "Piece count verified against the receiving record.",
  "Packaging destination checked before handover.",
  "Shift review recorded with no additional action.",
];

export function createInitialState(): ProductionState {
  const now = initialTime;
  const batches: Batch[] = Array.from({ length: 16 }, (_, i) => {
    const id = `B-${1031 + i}`;
    const drumIndex = drumBatches.indexOf(id);
    return {
      id,
      hideType:
        (
          [
            "Cow",
            "Cow",
            "Buffalo",
            "Goat",
            "Sheep",
            "Cow",
            "Buffalo",
            "Goat",
            "Cow",
            "Sheep",
            "Buffalo",
            "Cow",
            "Goat",
            "Sheep",
            "Buffalo",
            "Cow",
          ] as const
        )[i] ?? "Cow",
      pieces:
        [286, 342, 198, 415, 274, 356, 221, 389, 302, 247, 438, 319, 185, 371, 293, 407][i] ?? 280,
      weightKg:
        [924, 1186, 526, 773, 438, 1098, 604, 1315, 862, 492, 1450, 978, 411, 1204, 701, 1386][i] ??
        840,
      tanningType:
        (
          [
            "Chrome",
            "Vegetable",
            "Chrome-free",
            "Chrome",
            "Vegetable",
            "Chrome-free",
            "Chrome",
            "Vegetable",
            "Chrome-free",
            "Chrome",
            "Chrome-free",
            "Vegetable",
            "Chrome",
            "Chrome-free",
            "Vegetable",
            "Chrome",
          ] as const
        )[i] ?? "Chrome",
      destination:
        (
          [
            "Export order",
            "Domestic retail",
            "Export order",
            "Export order",
            "Domestic retail",
            "Export order",
            "Domestic retail",
            "Export order",
            "Domestic retail",
            "Export order",
            "Domestic retail",
            "Export order",
            "Export order",
            "Domestic retail",
            "Export order",
            "Domestic retail",
          ] as const
        )[i] ?? "Export order",
      orderRef:
        [
          "EXP-RU-0412",
          "DOM-0098",
          "EXP-IT-0871",
          "EXP-TR-0326",
          "DOM-0144",
          "EXP-DE-0619",
          "DOM-0227",
          "EXP-RU-0538",
          "DOM-0312",
          "EXP-AE-0194",
          "DOM-0173",
          "EXP-IT-0942",
          "EXP-TR-0463",
          "DOM-0268",
          "EXP-DE-0775",
          "DOM-0351",
        ][i] ?? `ORD-${1031 + i}`,
      drumId: drumIndex < 0 ? null : `D-${String(drumIndex + 1).padStart(2, "0")}`,
      currentStage: stageFor(i),
      stageStartedAt: now - stageAgeMinutes[i]! * minute,
      assignedOperatorId: `op-${[1, 2, 3, 4, 1, 2, 3, 4, 1, 2, 5, 6, 7, 8, 5, 6][i] ?? 1}`,
      supervisorId: i % 2 ? "sup-a" : "sup-b",
      priority: [2, 6, 10, 13].includes(i) ? "high" : "normal",
    };
  });
  const checks: Check[] = [];
  for (const batch of batches.filter((item) => item.drumId)) {
    const n = Number(batch.id.slice(-2));
    const due =
      batch.id === "B-1032"
        ? now - 15 * minute
        : batch.id === "B-1031"
          ? now + 5 * minute
          : batch.id === "B-1033"
            ? now + 15 * minute
            : now + [21, 34, 48, 27, 63, 39, 52, 31, 46, 58][n % 10]! * minute;
    checks.push({
      id: `C-${n}-1`,
      batchId: batch.id,
      label: "Drum rotation and sample",
      dueAt: due,
      windowMinutes: 10,
      assignedToId: batch.assignedOperatorId,
      status: "upcoming",
      completedAt: null,
      completedById: null,
      note: "",
      optionalReading: "",
    });
    if (n % 3 === 0)
      checks.push({
        id: `C-${n}-2`,
        batchId: batch.id,
        label: "Supervisor check before unloading",
        dueAt: due + 95 * minute,
        windowMinutes: 10,
        assignedToId: batch.assignedOperatorId,
        status: "upcoming",
        completedAt: null,
        completedById: null,
        note: "",
        optionalReading: "",
      });
  }
  const events: EventRecord[] = batches.flatMap((batch, i) =>
    eventAgeMinutes[i]!.map((age, j) => ({
      id: `EV-${batch.id}-${j}`,
      batchId: batch.id,
      timestamp: now - age * minute,
      actorId: j % 2 ? "sup-a" : batch.assignedOperatorId,
      type:
        ["Stage update", "Ownership confirmed", "Production note", "Shift review", "Order review"][
          j
        ] ?? "Production note",
      message:
        j === 0
          ? `${batch.id} entered ${batch.currentStage} after process review.`
          : j === 1
            ? `Current batch owner confirmed as ${peopleSeed.find((p) => p.id === batch.assignedOperatorId)?.name}.`
            : j === 2
              ? productionNotes[i]!
              : j === 3
                ? `Shift ${i % 2 === 0 ? "A" : "B"} reviewed open work for ${batch.orderRef}.`
                : `Order paperwork checked for ${batch.destination.toLowerCase()}.`,
    })),
  );
  const people = peopleSeed.map((p) =>
    p.id === "op-2"
      ? {
          ...p,
          available: false,
          awayReason: "Prayer",
          awaySince: now - 4 * minute,
          coverPersonId: null,
        }
      : p,
  );
  const overdue = checks.find((check) => check.batchId === "B-1032");
  const drums: Drum[] = Array.from({ length: 16 }, (_, i) => ({
    id: `D-${String(i + 1).padStart(2, "0")}`,
    name: `Drum ${String(i + 1).padStart(2, "0")}`,
    status:
      (
        [
          "running",
          "running",
          "running",
          "running",
          "running",
          "running",
          "running",
          "loading",
          "running",
          "unloading",
          "idle",
          "idle",
          "idle",
          "idle",
          "idle",
          "maintenance",
        ] as DrumStatus[]
      )[i] ?? "idle",
    currentBatchId: drumBatches[i] ?? null,
    zone: i < 8 ? "Wet End A" : "Wet End B",
  }));
  const ready = batches.filter((b) => b.currentStage === "Ready for Handover");
  return {
    now,
    playing: false,
    speed: 1,
    demoMode: true,
    role: "Owner",
    factoryName: "Your Factory",
    searchTerm: "",
    defaultGrace: 10,
    level2After: 0,
    level3After: 15,
    amberWait: 30,
    redWait: 60,
    drums,
    batches,
    people,
    checks,
    alerts: overdue
      ? [
          {
            id: "AL-C-42-2",
            batchId: overdue.batchId,
            checkId: overdue.id,
            level: 2,
            createdAt: now - 5 * minute,
            acknowledgedAt: null,
            acknowledgedById: null,
            channel: "In-app",
            recipientId: "sup-a",
            message: "Responsible operator unavailable — no cover assigned",
          },
        ]
      : [],
    events: [
      ...events,
      ...(overdue
        ? [
            {
              id: "EV-escalation-seed",
              batchId: overdue.batchId,
              timestamp: now - 5 * minute,
              actorId: "system",
              type: "Escalated",
              message: "Responsible operator unavailable — no cover assigned",
            },
          ]
        : []),
    ],
    handovers: ready.map((batch, i) => ({
      id: `H-${i + 1}`,
      batchId: batch.id,
      requestedAt: now - (i === 0 ? 70 : 18) * minute,
      requestedById: batch.supervisorId,
      acceptedAt: null,
      acceptedById: null,
      rejectedReason: null,
      status: "waiting",
    })),
    selectedOperatorId: "op-1",
    shiftNotes: [],
  };
}

export function statusAt(check: Check, now: number, grace = check.windowMinutes): CheckStatus {
  void grace;
  if (check.completedAt !== null) return "done";
  if (now >= check.dueAt) return "overdue";
  if (check.dueAt - now <= 10 * minute) return "due_soon";
  return "upcoming";
}
export function shiftAt(now: number): "A" | "B" | null {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Karachi",
      hour: "2-digit",
      hour12: false,
    }).format(now),
  );
  return hour >= 7 && hour < 15 ? "A" : hour >= 15 && hour < 23 ? "B" : null;
}
export function supervisorForShift(state: ProductionState, shift = shiftAt(state.now)) {
  return (
    state.people.find((person) => person.role === "Shift Supervisor" && person.shift === shift) ??
    null
  );
}
export function startOfDayPKT(time: number) {
  const shifted = new Date(time + 5 * 60 * minute);
  shifted.setUTCHours(0, 0, 0, 0);
  return shifted.getTime() - 5 * 60 * minute;
}
export function migrateProductionState(saved: ProductionState): ProductionState {
  const defaults = createInitialState();
  const state = { ...defaults, ...saved, level2After: saved.level2After ?? defaults.level2After };
  const anonymizedNames: Record<string, string> = {
    "op-1": "Asif",
    "op-2": "Bilal",
    "op-3": "Kamran",
    "op-4": "Naveed",
    "op-5": "Shahid",
    "op-6": "Imran",
    "op-7": "Faisal",
    "op-8": "Waqas",
    "sup-a": "Rashid",
    "sup-b": "Imtiaz",
    manager: "Production Manager",
    "garment-1": "Garment Receiver A",
    "garment-2": "Garment Receiver B",
  };
  state.people = state.people.map((person) => ({
    ...person,
    name: anonymizedNames[person.id] ?? person.name,
  }));
  state.checks = state.checks.map((check) => ({
    ...check,
    label: check.label.startsWith("Operator check:")
      ? check.label.replace("Operator check: ", "")
      : check.label,
  }));
  const drumStage = new Set<Stage>(stages.slice(0, 7));
  const occupiedDrums = new Set<string>();
  state.batches = state.batches.map((batch) => {
    if (!drumStage.has(batch.currentStage) || !batch.drumId || occupiedDrums.has(batch.drumId)) {
      return { ...batch, drumId: null };
    }
    occupiedDrums.add(batch.drumId);
    return batch;
  });
  state.drums = state.drums.map((drum) => {
    const batch = state.batches.find(
      (item) => item.drumId === drum.id && item.currentStage !== "Handed Over",
    );
    return {
      ...drum,
      currentBatchId: batch?.id ?? null,
      status: batch
        ? drum.status === "loading" || drum.status === "unloading"
          ? drum.status
          : "running"
        : drum.status === "maintenance"
          ? "maintenance"
          : "idle",
    };
  });
  state.checks = state.checks
    .filter((check) => {
      const batch = state.batches.find((item) => item.id === check.batchId);
      return batch && batch.drumId !== null && drumStage.has(batch.currentStage);
    })
    .map((check) => ({ ...check, status: statusAt(check, state.now) }));
  for (const check of state.checks) {
    const owner = state.people.find((person) => person.id === check.assignedToId);
    if (
      check.completedAt !== null ||
      state.now < check.dueAt ||
      owner?.available !== false ||
      owner.coverPersonId ||
      state.alerts.some((alert) => alert.checkId === check.id)
    )
      continue;
    const batch = state.batches.find((item) => item.id === check.batchId);
    const supervisorId = supervisorForShift(state)?.id ?? batch?.supervisorId ?? "sup-a";
    const message = `${batch?.drumId ?? "Drum"} check overdue. ${owner.name} away, no cover.`;
    const alert: AlertRecord = {
      id: `AL-uncovered-${check.id}-${check.dueAt}`,
      batchId: check.batchId,
      checkId: check.id,
      level: 2,
      createdAt: check.dueAt,
      acknowledgedAt: null,
      acknowledgedById: null,
      channel: "In-app",
      recipientId: supervisorId,
      message,
    };
    state.alerts.push(alert);
    state.events.push({
      id: `EV-${alert.id}`,
      batchId: check.batchId,
      timestamp: check.dueAt,
      actorId: "system",
      type: "Uncovered check alert",
      message,
    });
  }
  const migratedBatchOwners = new Set<string>();
  for (const check of state.checks
    .filter((item) => !item.completedAt)
    .sort((a, b) => a.dueAt - b.dueAt)) {
    const batch = state.batches.find((item) => item.id === check.batchId);
    if (batch && !migratedBatchOwners.has(check.batchId)) {
      batch.assignedOperatorId = check.assignedToId;
      migratedBatchOwners.add(check.batchId);
    }
  }
  const chosen = state.people.find((person) => person.id === state.selectedOperatorId);
  const activeShift = shiftAt(state.now);
  if (!activeShift) {
    state.selectedOperatorId = "";
  } else if (!chosen || !chosen.available || chosen.shift !== activeShift) {
    state.selectedOperatorId =
      state.people.find(
        (person) => person.role === "Operator" && person.available && person.shift === activeShift,
      )?.id ?? "";
  }
  return state;
}
export function responsibleOperatorId(state: ProductionState, batchId: string) {
  const currentCheck = state.checks
    .filter((check) => check.batchId === batchId && check.completedAt === null)
    .sort((a, b) => a.dueAt - b.dueAt)[0];
  return (
    currentCheck?.assignedToId ??
    state.batches.find((batch) => batch.id === batchId)?.assignedOperatorId ??
    null
  );
}
export function reassignCheckState(
  state: ProductionState,
  checkId: string,
  assignedToId: string,
  actorId: string,
): ProductionState {
  const check = state.checks.find((item) => item.id === checkId);
  if (!check) return state;
  const currentCheck = state.checks
    .filter((item) => item.batchId === check.batchId && !item.completedAt)
    .sort((a, b) => a.dueAt - b.dueAt)[0];
  const oldName =
    state.people.find((person) => person.id === check.assignedToId)?.name ?? "operator";
  const newName = state.people.find((person) => person.id === assignedToId)?.name ?? "operator";
  return {
    ...state,
    checks: state.checks.map((item) => (item.id === checkId ? { ...item, assignedToId } : item)),
    batches: state.batches.map((batch) =>
      batch.id === check.batchId && currentCheck?.id === checkId
        ? { ...batch, assignedOperatorId: assignedToId }
        : batch,
    ),
    events: [
      ...state.events,
      {
        id: `EV-reassign-${state.now}-${check.id}`,
        batchId: check.batchId,
        timestamp: state.now,
        actorId,
        type: "Check reassigned",
        message: `${check.label} reassigned from ${oldName} to ${newName}.`,
      },
    ],
  };
}
export function nextAlertLevel(alerts: AlertRecord[], checkId: string): 1 | 2 | 3 | null {
  const levels = alerts.filter((a) => a.checkId === checkId).map((a) => a.level);
  if (!levels.includes(1)) return 1;
  if (!levels.includes(2)) return 2;
  if (!levels.includes(3)) return 3;
  return null;
}
export function advanceState(state: ProductionState, to: number): ProductionState {
  if (to <= state.now) return { ...state, now: to };
  const alerts = [...state.alerts];
  const events = [...state.events];
  const checks = state.checks.map((source) => {
    const check = { ...source };
    if (check.completedAt !== null) return check;
    const person = state.people.find((p) => p.id === check.assignedToId);
    const coveredBy = person?.available === false ? person.coverPersonId : null;
    const awayUncovered = person?.available === false && !coveredBy;
    if (
      awayUncovered &&
      to >= check.dueAt &&
      !alerts.some((alert) => alert.checkId === check.id && alert.level >= 2)
    ) {
      const batch = state.batches.find((item) => item.id === check.batchId);
      const supervisorId = supervisorForShift(state)?.id ?? batch?.supervisorId ?? "sup-a";
      const alert: AlertRecord = {
        id: `AL-uncovered-${check.id}-${check.dueAt}`,
        batchId: check.batchId,
        checkId: check.id,
        level: 2,
        createdAt: check.dueAt,
        acknowledgedAt: null,
        acknowledgedById: null,
        channel: "In-app",
        recipientId: supervisorId,
        message: `${batch?.drumId ?? "Drum"} check overdue. ${person?.name ?? "Operator"} away, no cover.`,
      };
      alerts.push(alert);
      events.push({
        id: `EV-${alert.id}`,
        batchId: check.batchId,
        timestamp: check.dueAt,
        actorId: "system",
        type: "Uncovered check alert",
        message: alert.message,
      });
    }
    const specs: { level: 1 | 2 | 3; at: number; recipient: string; message: string }[] = [
      {
        level: 1,
        at: check.dueAt - 10 * minute,
        recipient: awayUncovered
          ? (supervisorForShift(state)?.id ??
            state.batches.find((b) => b.id === check.batchId)?.supervisorId ??
            "sup-a")
          : (coveredBy ?? check.assignedToId),
        message: awayUncovered
          ? "Responsible operator unavailable — no cover assigned"
          : coveredBy
            ? "Due soon. Coverage check reminder."
            : "Due soon. Operator check reminder.",
      },
      {
        level: 2,
        at: check.dueAt + (state.defaultGrace + state.level2After) * minute,
        recipient:
          supervisorForShift(state)?.id ??
          state.batches.find((b) => b.id === check.batchId)?.supervisorId ??
          "sup-a",
        message: awayUncovered
          ? "Responsible operator unavailable — no cover assigned"
          : "Check overdue. Supervisor acknowledgement required.",
      },
      {
        level: 3,
        at:
          check.dueAt +
          (state.defaultGrace + state.level2After) * minute +
          state.level3After * minute,
        recipient: "manager",
        message: "Check remains unresolved. Production manager escalation.",
      },
    ];
    for (const spec of specs) {
      if (
        spec.at > state.now &&
        spec.at <= to &&
        !alerts.some((a) => a.checkId === check.id && a.level === spec.level)
      ) {
        const alert: AlertRecord = {
          id: `AL-${check.id}-${spec.level}`,
          batchId: check.batchId,
          checkId: check.id,
          level: spec.level,
          createdAt: spec.at,
          acknowledgedAt: null,
          acknowledgedById: null,
          channel: spec.level === 1 ? "WhatsApp (simulated)" : "In-app",
          recipientId:
            awayUncovered && spec.level === 1
              ? (supervisorForShift(state)?.id ??
                state.batches.find((b) => b.id === check.batchId)?.supervisorId ??
                "sup-a")
              : spec.recipient,
          message:
            awayUncovered && spec.level === 1
              ? "Responsible operator unavailable — no cover assigned"
              : spec.message,
        };
        alerts.push(alert);
        events.push({
          id: `EV-${alert.id}`,
          batchId: check.batchId,
          timestamp: spec.at,
          actorId: "system",
          type: `Level ${spec.level} alert`,
          message: `${alert.message} (${state.people.find((p) => p.id === alert.recipientId)?.name ?? "team"})`,
        });
      }
    }
    check.status = statusAt(check, to, state.defaultGrace);
    return check;
  });
  const activeShift = shiftAt(to);
  const currentOperator = state.people.find((person) => person.id === state.selectedOperatorId);
  const selectedOperatorId = !activeShift
    ? ""
    : currentOperator?.available && currentOperator.shift === activeShift
      ? currentOperator.id
      : (state.people.find(
          (person) =>
            person.role === "Operator" && person.available && person.shift === activeShift,
        )?.id ?? "");
  return { ...state, now: to, checks, alerts, events, selectedOperatorId };
}

export function transferOperatorDrums(
  state: ProductionState,
  fromOperatorId: string,
  toOperatorId: string,
): ProductionState {
  if (!fromOperatorId || !toOperatorId || fromOperatorId === toOperatorId) {
    return state;
  }
  const fromPerson = state.people.find((p) => p.id === fromOperatorId);
  const toPerson = state.people.find((p) => p.id === toOperatorId);
  if (!fromPerson || !toPerson) return state;

  const affectedBatchIds = new Set(
    state.batches.filter((b) => b.assignedOperatorId === fromOperatorId).map((b) => b.id),
  );

  const batches = state.batches.map((batch) =>
    batch.assignedOperatorId === fromOperatorId
      ? { ...batch, assignedOperatorId: toOperatorId }
      : batch,
  );

  const checks = state.checks.map((check) =>
    check.completedAt === null &&
    (check.assignedToId === fromOperatorId || affectedBatchIds.has(check.batchId))
      ? { ...check, assignedToId: toOperatorId }
      : check,
  );

  const people = state.people.map((person) =>
    person.id === fromOperatorId
      ? {
          ...person,
          available: false,
          awayReason: "Break",
          awaySince: state.now,
          coverPersonId: toOperatorId,
        }
      : person,
  );

  const events = [
    ...state.events,
    ...Array.from(affectedBatchIds).map((batchId, index) => ({
      id: `EV-break-${state.now}-${index}`,
      batchId,
      timestamp: state.now,
      actorId: fromOperatorId,
      type: "Break handover",
      message: `${fromPerson.name} went on break. Drums transferred to ${toPerson.name}.`,
    })),
  ];

  return {
    ...state,
    batches,
    checks,
    people,
    events,
  };
}
