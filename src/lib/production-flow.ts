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
    name: "Salman",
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
    name: "Adnan",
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
    name: "Usman",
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
    name: "Hamza",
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
  "B-1042",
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
          ? "Pickling"
          : i === 10
            ? "Drying"
            : i === 11
              ? "Finishing"
              : i === 12
                ? "Quality Control"
                : "Ready for Handover";

export function createInitialState(): ProductionState {
  const now = initialTime;
  const batches: Batch[] = Array.from({ length: 16 }, (_, i) => {
    const id = `B-${1031 + i}`;
    const drumIndex = drumBatches.indexOf(id);
    return {
      id,
      hideType: (["Cow", "Buffalo", "Goat", "Sheep"] as const)[i % 4] ?? "Cow",
      pieces: 280 + i * 17,
      weightKg: 840 + i * 31,
      tanningType: (["Chrome", "Chrome-free", "Vegetable"] as const)[i % 3] ?? "Chrome",
      destination: i % 2 ? "Export order" : "Domestic retail",
      orderRef:
        i % 2
          ? `EXP-RU-${String(412 + i).padStart(4, "0")}`
          : `DOM-${String(98 + i).padStart(4, "0")}`,
      drumId: drumIndex < 0 ? null : `D-${String(drumIndex + 1).padStart(2, "0")}`,
      currentStage: stageFor(i),
      stageStartedAt: now - (i + 1) * 34 * minute,
      assignedOperatorId: `op-${(i % 8) + 1}`,
      supervisorId: i % 2 ? "sup-a" : "sup-b",
      priority: i === 6 || i === 12 ? "high" : "normal",
    };
  });
  const checks: Check[] = [];
  for (const batch of batches.filter((item) => item.drumId)) {
    const n = Number(batch.id.slice(-2));
    const due =
      batch.id === "B-1042"
        ? now - 15 * minute
        : batch.id === "B-1031"
          ? now + 5 * minute
          : batch.id === "B-1032"
            ? now + 12 * minute
            : batch.id === "B-1033"
              ? now + 15 * minute
              : now + (25 + (n % 5) * 12) * minute;
    checks.push({
      id: `C-${n}-1`,
      batchId: batch.id,
      label: "Operator check: drum rotation and sample",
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
        label: "Supervisor sign-off before unloading",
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
    Array.from({ length: 4 }, (_, j) => ({
      id: `EV-${batch.id}-${j}`,
      batchId: batch.id,
      timestamp: now - ((i + 1) * (j + 1) * 12 + j) * minute,
      actorId: j % 2 ? "sup-a" : batch.assignedOperatorId,
      type:
        j === 0
          ? "Stage update"
          : j === 1
            ? "Check assigned"
            : j === 2
              ? "Production note"
              : "Batch received",
      message:
        j === 0
          ? `${batch.id} recorded at ${batch.currentStage}`
          : j === 1
            ? `Check assigned to ${peopleSeed.find((p) => p.id === batch.assignedOperatorId)?.name}`
            : j === 2
              ? "Shift review recorded"
              : "Batch entered production",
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
  const overdue = checks.find((check) => check.batchId === "B-1042");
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
          "running",
          "running",
          "running",
          "running",
          "idle",
          "idle",
          "loading",
          "unloading",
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
            message: "Check overdue. Supervisor acknowledgement required.",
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
              message: "Level 2 escalation sent to Rashid.",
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
    selectedOperatorId: "op-2",
    shiftNotes: [],
  };
}

export function statusAt(check: Check, now: number, grace = check.windowMinutes): CheckStatus {
  if (check.completedAt !== null) return "done";
  if (now >= check.dueAt + grace * minute) return "overdue";
  if (now >= check.dueAt - 10 * minute) return "due_soon";
  return "upcoming";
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
    const specs: { level: 1 | 2 | 3; at: number; recipient: string; message: string }[] = [
      {
        level: awayUncovered ? 2 : 1,
        at: check.dueAt - 10 * minute,
        recipient: awayUncovered
          ? (state.batches.find((b) => b.id === check.batchId)?.supervisorId ?? "sup-a")
          : (coveredBy ?? check.assignedToId),
        message: awayUncovered
          ? "Responsible operator unavailable: no cover assigned"
          : coveredBy
            ? "Due soon. Coverage check reminder."
            : "Due soon. Operator check reminder.",
      },
      {
        level: 2,
        at: check.dueAt + (check.windowMinutes || state.defaultGrace) * minute,
        recipient: state.batches.find((b) => b.id === check.batchId)?.supervisorId ?? "sup-a",
        message: awayUncovered
          ? "Responsible operator unavailable: no cover assigned"
          : "Check overdue. Supervisor acknowledgement required.",
      },
      {
        level: 3,
        at:
          check.dueAt +
          (check.windowMinutes || state.defaultGrace) * minute +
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
          channel:
            spec.level === 1 && check.batchId === "B-1042" ? "WhatsApp (simulated)" : "In-app",
          recipientId:
            awayUncovered && spec.level === 1
              ? (state.batches.find((b) => b.id === check.batchId)?.supervisorId ?? "sup-a")
              : spec.recipient,
          message:
            awayUncovered && spec.level === 1
              ? "Responsible operator unavailable: no cover assigned"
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
  return { ...state, now: to, checks, alerts, events };
}
