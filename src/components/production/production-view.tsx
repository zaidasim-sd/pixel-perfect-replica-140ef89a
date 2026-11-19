import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Check as CheckIcon,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Drum,
  PackageCheck,
  Play,
  MessageCircle,
  Search,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  insightHistory,
  advanceState,
  createInitialState,
  overdueByHour,
  responsibleOperatorId,
  reassignCheckState,
  shiftAt,
  stages,
  startOfDayPKT,
  statusAt,
  supervisorForShift,
  type Batch,
  type Check,
  type CheckStatus,
  type ProductionState,
} from "@/lib/production-flow";
import { PRODUCTION_STORAGE_KEY, useProduction } from "@/lib/production-state";
import { ENABLE_ADVANCED_WORKSPACE } from "@/lib/demo-config";

const cx = (...v: (string | false | undefined)[]) => v.filter(Boolean).join(" ");
const fmt = (n: number) =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Karachi",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(n);
const duration = (ms: number) => {
  const m = Math.max(0, Math.floor(ms / 60000));
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
};
const countdown = (dueAt: number, now: number) =>
  now >= dueAt
    ? `Overdue ${duration(now - dueAt)}`
    : `Due in ${duration(Math.max(60_000, Math.ceil((dueAt - now) / 60_000) * 60_000))}`;
const statusClass: Record<CheckStatus, string> = {
  upcoming: "bg-emerald-50 text-emerald-700",
  due_soon: "bg-amber-50 text-amber-800",
  overdue: "bg-red-50 text-red-700",
  done: "bg-slate-100 text-slate-600",
  missed: "bg-red-50 text-red-700",
};
const statusText: Record<CheckStatus, string> = {
  upcoming: "On Schedule",
  due_soon: "Due Soon",
  overdue: "Overdue",
  done: "Done",
  missed: "Missed",
};

const demoCheckId = "C-37-1";
function createPitchState(now: number, covered: boolean): ProductionState {
  const next = createInitialState();
  next.now = now;
  next.playing = false;
  next.selectedOperatorId = covered ? "op-3" : "op-2";
  next.alerts = [];
  next.checks = next.checks.map((check) =>
    check.id === demoCheckId
      ? {
          ...check,
          assignedToId: "op-2",
          dueAt: now + 10 * 60_000,
          status: "upcoming",
          completedAt: null,
          completedById: null,
        }
      : check.completedAt
        ? check
        : { ...check, dueAt: now + 90 * 60_000, status: "upcoming" },
  );
  next.batches = next.batches.map((batch) =>
    batch.id === "B-1037" ? { ...batch, assignedOperatorId: "op-2", drumId: "D-07" } : batch,
  );
  next.people = next.people.map((person) =>
    person.id === "op-2"
      ? {
          ...person,
          available: false,
          awayReason: "Prayer",
          awaySince: now,
          coverPersonId: covered ? "op-3" : null,
        }
      : person,
  );
  if (covered) {
    next.alerts.push({
      id: `AL-${demoCheckId}-cover-${now}`,
      batchId: "B-1037",
      checkId: demoCheckId,
      level: 1,
      createdAt: now,
      acknowledgedAt: null,
      acknowledgedById: null,
      channel: "WhatsApp (simulated)",
      recipientId: "op-3",
      message: "D-07 check due in 10 minutes. Kamran, you are covering Bilal.",
    });
  }
  return next;
}

export function ProductionView() {
  const { state, update, reset, step } = useProduction();
  const [demoPhase, setDemoPhase] = useState(0);
  const location = useLocation();
  const navigate = useNavigate();
  const pathname = location.pathname;
  const view = pathname.split("/")[1] || "overview";
  const id = pathname.startsWith("/batches/") ? pathname.split("/")[2] : null;
  const selected = id ? (state.batches.find((b) => b.id === id) ?? null) : null;
  const [selectedDrumId, setSelectedDrumId] = useState<string | null>(null);
  const [awayPersonId, setAwayPersonId] = useState<string | null>(null);
  const [awayReason, setAwayReason] = useState("Break");
  const [coverPersonId, setCoverPersonId] = useState("");
  const [confirmUncovered, setConfirmUncovered] = useState(false);
  const [rejectHandoverId, setRejectHandoverId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState("Quantity mismatch");
  const [settingsDraft, setSettingsDraft] = useState({
    factoryName: state.factoryName,
    role: state.role,
    demoMode: state.demoMode,
    defaultGrace: state.defaultGrace,
    level2After: state.level2After,
    level3After: state.level3After,
    amberWait: state.amberWait,
    redWait: state.redWait,
  });
  const selectedDrum = selectedDrumId
    ? state.drums.find((drum) => drum.id === selectedDrumId)
    : null;
  const drawerBatch =
    selected ??
    (selectedDrum?.currentBatchId
      ? (state.batches.find((batch) => batch.id === selectedDrum.currentBatchId) ?? null)
      : null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All stages");
  const [note, setNote] = useState("");
  const getStatus = (c: Check) => statusAt(c, state.now, state.defaultGrace);
  const responsibleLabel = (batchId: string) => {
    const person = state.people.find((item) => item.id === responsibleOperatorId(state, batchId));
    const cover = person?.coverPersonId
      ? state.people.find((item) => item.id === person.coverPersonId)
      : null;
    return person ? `${person.name}${cover ? ` · Covered by ${cover.name}` : ""}` : "Unassigned";
  };
  const checkOwnerLabel = (check: Check) => {
    const person = state.people.find((item) => item.id === check.assignedToId);
    const cover = person?.coverPersonId
      ? state.people.find((item) => item.id === person.coverPersonId)
      : null;
    return person ? `${person.name}${cover ? ` · Covered by ${cover.name}` : ""}` : "Unassigned";
  };
  const active = state.batches.filter((b) => b.currentStage !== "Handed Over").length;
  const due = state.checks.filter(
    (c) => c.completedAt === null && c.dueAt >= state.now && c.dueAt <= state.now + 30 * 60000,
  ).length;
  const overdue = state.checks.filter((c) => getStatus(c) === "overdue").length;
  const unread = state.alerts.filter((a) => !a.acknowledgedAt).length;
  const waiting = state.handovers.filter((h) => h.status === "waiting");
  const acceptedToday = state.handovers.filter(
    (h) => h.status === "accepted" && (h.acceptedAt ?? 0) >= startOfDayPKT(state.now),
  );
  const averageAcceptedWait = acceptedToday.length
    ? Math.round(
        acceptedToday.reduce((sum, item) => sum + (item.acceptedAt! - item.requestedAt), 0) /
          acceptedToday.length /
          60_000,
      )
    : null;
  useEffect(() => {
    if (view === "settings")
      setSettingsDraft({
        factoryName: state.factoryName,
        role: state.role,
        demoMode: state.demoMode,
        defaultGrace: state.defaultGrace,
        level2After: state.level2After,
        level3After: state.level3After,
        amberWait: state.amberWait,
        redWait: state.redWait,
      });
  }, [
    view,
    state.factoryName,
    state.role,
    state.demoMode,
    state.defaultGrace,
    state.level2After,
    state.level3After,
    state.amberWait,
    state.redWait,
  ]);
  const openBatch = (batch: Batch) => {
    void navigate({ to: "/batches/$id", params: { id: batch.id } });
  };
  const completeCheck = (check: Check) => {
    update((s) => {
      const checks = s.checks.map((c) =>
        c.id === check.id
          ? {
              ...c,
              completedAt: s.now,
              completedById:
                view === "operator" || s.role === "Operator"
                  ? s.selectedOperatorId
                  : c.assignedToId,
              status: "done" as const,
              note: note.trim(),
            }
          : c,
      );
      const events = [
        ...s.events,
        {
          id: `EV-complete-${s.now}-${check.id}`,
          batchId: check.batchId,
          timestamp: s.now,
          actorId:
            view === "operator" || s.role === "Operator"
              ? s.selectedOperatorId
              : check.assignedToId,
          type: "Check completed",
          message: `${check.label} completed${note.trim() ? ` · ${note.trim()}` : ""}.`,
        },
      ];
      const alerts = s.alerts.map((a) =>
        a.checkId === check.id && !a.acknowledgedAt
          ? {
              ...a,
              acknowledgedAt: s.now,
              acknowledgedById: s.role === "Operator" ? s.selectedOperatorId : "sup-a",
            }
          : a,
      );
      return { ...s, checks, events, alerts };
    });
    setNote("");
    toast.success("Check marked complete");
  };
  const acknowledge = (alertId: string) => {
    update((s) => {
      const alert = s.alerts.find((item) => item.id === alertId);
      if (!alert || alert.acknowledgedAt) return s;
      const actorId = supervisorForShift(s)?.id ?? "sup-a";
      return {
        ...s,
        alerts: s.alerts.map((item) =>
          item.id === alertId
            ? { ...item, acknowledgedAt: s.now, acknowledgedById: actorId }
            : item,
        ),
        events: [
          ...s.events,
          {
            id: `EV-ack-${alertId}-${s.now}`,
            batchId: alert.batchId,
            timestamp: s.now,
            actorId,
            type: "Alert acknowledged",
            message: `Level ${alert.level} alert acknowledged.`,
          },
        ],
      };
    });
    toast.success("Alert acknowledged");
  };
  const reassignCheck = (check: Check, assignedToId: string) => {
    update((s) =>
      reassignCheckState(s, check.id, assignedToId, supervisorForShift(s)?.id ?? "sup-a"),
    );
    toast.success("Check ownership updated");
  };
  const reportIssue = (batch: Batch) => {
    if (!note.trim()) {
      toast.error("Add a short note before reporting the issue");
      return;
    }
    update((s) => {
      const issue = {
        id: `AL-issue-${s.now}-${batch.id}`,
        batchId: batch.id,
        checkId: checksFor(batch.id)[0]?.id ?? "",
        level: 1 as const,
        createdAt: s.now,
        acknowledgedAt: null,
        acknowledgedById: null,
        channel: "In-app" as const,
        recipientId: supervisorForShift(s)?.id ?? batch.supervisorId,
        message: `Issue reported · ${note.trim()}`,
      };
      return {
        ...s,
        alerts: [...s.alerts, issue],
        events: [
          ...s.events,
          {
            id: `EV-issue-${s.now}`,
            batchId: batch.id,
            timestamp: s.now,
            actorId:
              view === "operator" || s.role === "Operator"
                ? s.selectedOperatorId
                : (supervisorForShift(s)?.id ?? "sup-a"),
            type: "Issue reported",
            message: `Supervisor notified · ${note.trim()}`,
          },
        ],
      };
    });
    setNote("");
    toast.success("Issue recorded and supervisor notified");
  };
  const requestHandover = (batch: Batch) => {
    if (batch.currentStage !== "Ready for Handover") {
      toast.error("Move the batch to Ready for Handover first");
      return;
    }
    if (state.handovers.some((h) => h.batchId === batch.id && h.status === "waiting")) {
      toast.message("This batch is already in the handover queue");
      return;
    }
    update((s) => ({
      ...s,
      handovers: [
        ...s.handovers,
        {
          id: `H-${s.now}-${batch.id}`,
          batchId: batch.id,
          requestedAt: s.now,
          requestedById: supervisorForShift(s)?.id ?? batch.supervisorId,
          acceptedAt: null,
          acceptedById: null,
          rejectedReason: null,
          status: "waiting",
        },
      ],
      events: [
        ...s.events,
        {
          id: `EV-handover-${s.now}`,
          batchId: batch.id,
          timestamp: s.now,
          actorId: supervisorForShift(s)?.id ?? batch.supervisorId,
          type: "Handover requested",
          message: "Batch added to the garment acceptance queue.",
        },
      ],
    }));
    toast.success("Handover requested");
  };
  const assignCover = (personId: string, coverId: string | null, reason: string) => {
    update((s) => {
      const person = s.people.find((item) => item.id === personId);
      if (!person) return s;
      const assignedChecks = s.checks.filter(
        (check) => check.assignedToId === personId && !check.completedAt,
      );
      const supervisor = supervisorForShift(s);
      const message = "Responsible operator unavailable — no cover assigned";
      const newAlerts = assignedChecks.map((check) => {
        const drumId = s.batches.find((batch) => batch.id === check.batchId)?.drumId ?? "Drum";
        return {
          id: `AL-away-${personId}-${check.id}-${s.now}`,
          batchId: check.batchId,
          checkId: check.id,
          level: (coverId ? 1 : 2) as 1 | 2,
          createdAt: s.now,
          acknowledgedAt: null,
          acknowledgedById: null,
          channel: (coverId ? "WhatsApp (simulated)" : "In-app") as
            "WhatsApp (simulated)" | "In-app",
          recipientId: coverId ?? supervisor?.id ?? "sup-a",
          message: coverId
            ? `${drumId} check due at ${fmt(check.dueAt)}. ${s.people.find((item) => item.id === coverId)?.name ?? "Cover operator"}, you are covering ${person.name}.`
            : message,
        };
      });
      return {
        ...s,
        people: s.people.map((p) =>
          p.id === personId
            ? {
                ...p,
                available: false,
                awayReason: reason,
                awaySince: s.now,
                coverPersonId: coverId,
              }
            : p,
        ),
        selectedOperatorId:
          s.selectedOperatorId === personId
            ? (coverId ??
              s.people.find(
                (item) =>
                  item.role === "Operator" &&
                  item.available &&
                  item.shift === shiftAt(s.now) &&
                  item.id !== personId,
              )?.id ??
              "")
            : s.selectedOperatorId,
        alerts: [...s.alerts, ...newAlerts],
        events: [
          ...s.events,
          ...newAlerts.map((alert) => ({
            id: `EV-${alert.id}`,
            batchId: alert.batchId,
            timestamp: alert.createdAt,
            actorId: "system",
            type: coverId ? "Cover operator notified" : "Supervisor notified",
            message: alert.message,
          })),
          {
            id: `EV-away-${personId}-${s.now}`,
            batchId: assignedChecks[0]?.batchId ?? "B-1031",
            timestamp: s.now,
            actorId:
              view === "operator" || s.role === "Operator"
                ? s.selectedOperatorId
                : (supervisor?.id ?? "sup-a"),
            type: coverId ? "Coverage assigned" : "Operator stepped away",
            message: coverId
              ? `${person.name} stepped away for ${reason}; coverage assigned to ${s.people.find((item) => item.id === coverId)?.name ?? "cover operator"}.`
              : `${message}. Supervisor notified.`,
          },
        ],
      };
    });
    toast.success(coverId ? "Coverage assigned" : "Supervisor notified about uncovered checks");
  };
  const acceptHandover = (hId: string) => {
    update((s) => {
      const h = s.handovers.find((x) => x.id === hId);
      if (!h) return s;
      return {
        ...s,
        handovers: s.handovers.map((x) =>
          x.id === hId
            ? {
                ...x,
                status: "accepted",
                acceptedAt: s.now,
                acceptedById:
                  s.people.find(
                    (person) =>
                      person.role === "Garment Receiving" && person.shift === shiftAt(s.now),
                  )?.id ?? "garment-1",
              }
            : x,
        ),
        batches: s.batches.map((b) =>
          b.id === h.batchId ? { ...b, currentStage: "Handed Over", drumId: null } : b,
        ),
        events: [
          ...s.events,
          {
            id: `EV-accept-${s.now}`,
            batchId: h.batchId,
            timestamp: s.now,
            actorId:
              s.people.find(
                (person) => person.role === "Garment Receiving" && person.shift === shiftAt(s.now),
              )?.id ?? "garment-1",
            type: "Handover accepted",
            message: `Garment Receiving accepted the batch after ${duration(s.now - h.requestedAt)}.`,
          },
        ],
      };
    });
    toast.success("Handover accepted");
  };
  const rejectHandover = () => {
    if (!rejectHandoverId) return;
    update((s) => {
      const handover = s.handovers.find((item) => item.id === rejectHandoverId);
      if (!handover) return s;
      const rejecting =
        s.people.find(
          (person) => person.role === "Garment Receiving" && person.shift === shiftAt(s.now),
        ) ?? s.people.find((person) => person.role === "Garment Receiving");
      return {
        ...s,
        handovers: s.handovers.map((item) =>
          item.id === rejectHandoverId
            ? {
                ...item,
                status: "rejected" as const,
                rejectedReason: rejectionReason,
                rejectedAt: s.now,
                rejectedById: rejecting?.id ?? "garment-1",
              }
            : item,
        ),
        batches: s.batches.map((batch) =>
          batch.id === handover.batchId
            ? { ...batch, currentStage: "Quality Control" as const, drumId: null }
            : batch,
        ),
        events: [
          ...s.events,
          {
            id: `EV-reject-${handover.id}-${s.now}`,
            batchId: handover.batchId,
            timestamp: s.now,
            actorId: rejecting?.id ?? "garment-1",
            type: "Handover rejected",
            message: `Handover rejected: ${rejectionReason}. Batch returned to Quality Control.`,
          },
        ],
      };
    });
    setRejectHandoverId(null);
    toast.success("Handover rejected and returned to Quality Control");
  };
  const visibleBatches = state.batches.filter(
    (b) =>
      (!query || `${b.id} ${b.orderRef} ${b.drumId}`.toLowerCase().includes(query.toLowerCase())) &&
      (filter === "All stages" || b.currentStage === filter),
  );
  const checksFor = (batchId: string) =>
    state.checks
      .filter((c) => c.batchId === batchId && c.completedAt === null)
      .sort((a, b) => a.dueAt - b.dueAt);
  const awayPerson = state.people.find((person) => person.id === awayPersonId);
  const uncoveredChecks = awayPersonId
    ? state.checks.filter((check) => check.assignedToId === awayPersonId && !check.completedAt)
    : [];

  useEffect(() => {
    if (demoPhase < 1 || demoPhase > 5) return;
    const delay = 9_000;
    const timer = window.setTimeout(() => {
      if (demoPhase === 1) {
        update((current) => {
          const target = current.checks.find((check) => check.id === demoCheckId);
          return target ? advanceState(current, target.dueAt + 5 * 60_000) : current;
        });
      } else if (demoPhase === 2) {
        update((current) => reassignCheckState(current, demoCheckId, "op-3", "sup-a"));
      } else if (demoPhase === 3) {
        update((current) => {
          const target = current.checks.find((check) => check.id === demoCheckId);
          if (!target) return current;
          const completedAt = current.now;
          return {
            ...current,
            checks: current.checks.map((check) =>
              check.id === demoCheckId
                ? { ...check, completedAt, completedById: "op-3", status: "done", note: "" }
                : check,
            ),
            alerts: current.alerts.map((alert) =>
              alert.checkId === demoCheckId
                ? {
                    ...alert,
                    acknowledgedAt: alert.acknowledgedAt ?? completedAt,
                    acknowledgedById: "sup-a",
                  }
                : alert,
            ),
            events: [
              ...current.events,
              {
                id: `EV-demo-complete-uncovered-${completedAt}`,
                batchId: "B-1037",
                timestamp: completedAt,
                actorId: "op-3",
                type: "Check completed",
                message: "Kamran completed the D-07 check.",
              },
            ],
          };
        });
      } else if (demoPhase === 4) {
        update((current) => createPitchState(current.now, true));
      } else if (demoPhase === 5) {
        update((current) => {
          const target = current.checks.find((check) => check.id === demoCheckId);
          if (!target) return current;
          const nearDue = advanceState(current, target.dueAt - 60_000);
          return {
            ...nearDue,
            now: target.dueAt - 30_000,
            checks: nearDue.checks.map((check) =>
              check.id === demoCheckId
                ? {
                    ...check,
                    completedAt: target.dueAt - 30_000,
                    completedById: "op-3",
                    status: "done",
                  }
                : check,
            ),
            alerts: nearDue.alerts.map((alert) =>
              alert.checkId === demoCheckId
                ? {
                    ...alert,
                    acknowledgedAt: alert.acknowledgedAt ?? target.dueAt - 30_000,
                    acknowledgedById: "sup-a",
                  }
                : alert,
            ),
            events: [
              ...nearDue.events,
              {
                id: `EV-demo-complete-covered-${target.dueAt}`,
                batchId: "B-1037",
                timestamp: target.dueAt - 30_000,
                actorId: "op-3",
                type: "Check completed",
                message: "Kamran completed the covered D-07 check before it was due.",
              },
            ],
          };
        });
      }
      setDemoPhase((phase) => phase + 1);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [demoPhase, update]);

  const playDemo = () => {
    update((current) => createPitchState(current.now, false));
    setDemoPhase(1);
  };

  return (
    <div className={cx("space-y-4 sm:space-y-5", view === "operator" && "mx-auto max-w-6xl")}>
      {view === "overview" && !ENABLE_ADVANCED_WORKSPACE && (
        <>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[.12em] text-primary">
                {fmt(state.now)} PKT · Shift {shiftAt(state.now) ?? "—"}
              </p>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">
                Tannery Board
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Every drum, its next check, and the person responsible.
              </p>
            </div>
            <Button
              onClick={playDemo}
              disabled={demoPhase >= 1 && demoPhase <= 5}
              className="h-11 w-full justify-center px-5 sm:w-auto"
            >
              <Play className="mr-2 size-4" />
              {demoPhase >= 1 && demoPhase <= 5
                ? "Demo playing"
                : demoPhase === 6
                  ? "Play demo again"
                  : "Play demo"}
            </Button>
          </div>

          {demoPhase > 0 && (
            <div
              className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm shadow-sm"
              aria-live="polite"
            >
              <span className="mr-2 inline-block size-2 rounded-full bg-primary align-middle" />
              {demoPhase === 1 &&
                "Bilal steps away for prayer. No cover is chosen; D-07 is due in 10 minutes."}
              {demoPhase === 2 &&
                "D-07 is 5 minutes overdue. Rashid has been alerted because no cover was assigned."}
              {demoPhase === 3 && "Rashid reassigns D-07 to Kamran."}
              {demoPhase === 4 && "Kamran completes the overdue check. D-07 is clear."}
              {demoPhase === 5 &&
                "Same situation with cover: Bilal chooses Kamran before stepping away. Kamran is alerted in time and D-07 stays green."}
              {demoPhase === 6 &&
                "Kamran completes the check before it is due. The drum stays on schedule."}
            </div>
          )}

          {demoPhase === 2 && (
            <div
              className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
              role="alert"
            >
              <div className="max-w-sm">
                <p className="text-sm font-semibold">Supervisor notified · Rashid</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  An uncovered overdue check sends an in-app alert for review.
                </p>
              </div>
              <div className="w-full max-w-[270px] rounded-[1.65rem] border-[5px] border-slate-800 bg-slate-100 p-2.5 shadow-md">
                <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-slate-400" />
                <div className="rounded-xl bg-white p-3 text-sm shadow-sm">
                  <div className="flex items-center gap-1.5 text-[10px] font-semibold text-emerald-800">
                    <MessageCircle className="size-3" /> Production Flow{" "}
                    <span className="ml-auto font-normal text-slate-400">Now</span>
                  </div>
                  <p className="mt-2 leading-5 text-slate-800">
                    “D-07 check overdue. Bilal away, no cover.”
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-3 gap-2 sm:flex sm:flex-wrap sm:gap-3">
            <BoardMetric
              label="Due soon"
              value={
                state.checks.filter(
                  (check) =>
                    check.completedAt === null &&
                    check.dueAt >= state.now &&
                    check.dueAt <= state.now + 30 * 60_000,
                ).length
              }
              tone="amber"
            />
            <BoardMetric
              label="Overdue"
              value={
                state.checks.filter(
                  (check) => check.completedAt === null && check.dueAt <= state.now,
                ).length
              }
              tone="red"
            />
            <BoardMetric label="Waiting for garment" value={waiting.length} tone="blue" />
          </div>

          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
            <section>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-base font-semibold">
                  Active drums{" "}
                  <span className="ml-1 text-sm font-normal text-muted-foreground">
                    · 8 running
                  </span>
                </h2>
                <Link to="/operator" className="text-sm font-medium text-primary hover:underline">
                  Open operator phone →
                </Link>
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-4">
                {state.drums
                  .filter((drum) => drum.status === "running")
                  .slice(0, 8)
                  .map((drum) => {
                    const batch = state.batches.find((item) => item.id === drum.currentBatchId);
                    const check = batch ? checksFor(batch.id)[0] : undefined;
                    const owner = batch
                      ? state.people.find(
                          (person) => person.id === responsibleOperatorId(state, batch.id),
                        )
                      : undefined;
                    const cover =
                      owner?.available === false && owner.coverPersonId
                        ? state.people.find((person) => person.id === owner.coverPersonId)
                        : undefined;
                    const actualStatus = check ? getStatus(check) : "done";
                    const status = cover && actualStatus !== "overdue" ? "upcoming" : actualStatus;
                    const statusStyle =
                      status === "overdue"
                        ? "border-red-200 bg-white"
                        : status === "due_soon"
                          ? "border-amber-200 bg-white"
                          : "border-slate-200 bg-white";
                    const dotStyle =
                      status === "overdue"
                        ? "bg-red-500"
                        : status === "due_soon"
                          ? "bg-amber-500"
                          : "bg-emerald-500";
                    return (
                      <button
                        key={drum.id}
                        onClick={() => setSelectedDrumId(drum.id)}
                        className={cx(
                          "min-h-[132px] rounded-xl border p-3 text-left transition-shadow hover:border-slate-300 hover:shadow-md sm:min-h-[156px] sm:p-3.5",
                          statusStyle,
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-lg font-bold tracking-tight">{drum.id}</span>
                          <span className="flex items-center gap-1.5 text-xs font-semibold">
                            <i className={cx("size-2.5 rounded-full", dotStyle)} />
                            {cover
                              ? "Covered"
                              : status === "due_soon"
                                ? "Due soon"
                                : status === "overdue"
                                  ? "Overdue"
                                  : check
                                    ? "On schedule"
                                    : "Check done"}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-[13px] font-semibold sm:text-sm">
                          {owner?.name ?? "Unassigned"}
                          {cover ? (
                            <span className="font-normal text-slate-600">
                              {" "}
                              · {cover.name} covering
                            </span>
                          ) : null}
                        </p>
                        <p className="mt-0.5 truncate text-[10px] text-slate-600 sm:text-xs">
                          {batch?.id ?? "No batch"} · {simpleStage(batch?.currentStage ?? "")}
                        </p>
                        <p
                          className={cx(
                            "mt-3 font-mono text-[17px] font-semibold tracking-tight tabular-nums sm:text-2xl",
                            status === "overdue"
                              ? "text-red-700"
                              : status === "due_soon"
                                ? "text-amber-700"
                                : "text-slate-900",
                          )}
                        >
                          {check ? countdown(check.dueAt, state.now) : "Complete"}
                        </p>
                        <p className="mt-0.5 text-[10px] text-slate-600 sm:mt-1 sm:text-xs">
                          {check ? `Next check · ${fmt(check.dueAt)}` : "No open check"}
                        </p>
                      </button>
                    );
                  })}
              </div>
              {state.drums.some(
                (drum) => drum.status === "idle" || drum.status === "maintenance",
              ) && (
                <p className="mt-3 rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-600">
                  Other drums: {state.drums.filter((drum) => drum.status === "idle").length} idle ·{" "}
                  {state.drums.filter((drum) => drum.status === "maintenance").length} in
                  maintenance
                </p>
              )}
            </section>

            <aside className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
              <div className="mb-1 flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold">Waiting for garment</h2>
                  <p className="mt-0.5 text-[11px] text-slate-500">Batches ready for pickup</p>
                </div>
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-sky-50 text-xs font-semibold text-sky-800">
                  {waiting.length}
                </span>
              </div>
              <div className="mt-2 space-y-2">
                {waiting.map((handover) => {
                  const batch = state.batches.find((item) => item.id === handover.batchId);
                  const waitMinutes = Math.max(
                    0,
                    Math.floor((state.now - handover.requestedAt) / 60_000),
                  );
                  const tone =
                    waitMinutes >= state.redWait
                      ? "text-red-700"
                      : waitMinutes >= state.amberWait
                        ? "text-amber-700"
                        : "text-slate-600";
                  return (
                    <div
                      key={handover.id}
                      className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {handover.batchId}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {batch?.pieces ?? 0} pieces · {batch?.hideType ?? "Leather"}
                        </p>
                      </div>
                      <div
                        className={cx(
                          "flex shrink-0 items-center gap-1.5 text-xs font-semibold",
                          tone,
                        )}
                      >
                        <Clock3 className="size-3.5" />
                        {duration(state.now - handover.requestedAt)}
                      </div>
                    </div>
                  );
                })}
                {waiting.length === 0 && (
                  <p className="py-3 text-sm text-slate-500">No batches waiting for garment.</p>
                )}
              </div>
            </aside>
          </div>
        </>
      )}

      {view === "overview" && ENABLE_ADVANCED_WORKSPACE && (
        <>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[.14em] text-primary">
                {new Intl.DateTimeFormat("en-GB", {
                  timeZone: "Asia/Karachi",
                  weekday: "long",
                  day: "2-digit",
                  month: "long",
                }).format(state.now)}
              </p>
              <h2 className="mt-1 text-2xl font-semibold tracking-tight">Good afternoon</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Here’s the production picture across your factory.
              </p>
            </div>
            <div className="flex gap-2">
              {state.demoMode && (
                <Button variant="outline" onClick={() => step(15)}>
                  <Clock3 className="mr-2 size-4" />
                  Advance 15 min
                </Button>
              )}
              <Button onClick={() => void navigate({ to: "/drums" })}>
                View drum floor <ArrowRight className="ml-2 size-4" />
              </Button>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            {[
              {
                label: "Active batches",
                value: active,
                sub: "Production in progress",
                Icon: PackageCheck,
                to: "/batches",
              },
              {
                label: "Checks due soon",
                value: due,
                sub: "Next 30 minutes",
                Icon: Clock3,
                to: "/drums",
              },
              {
                label: "Overdue checks",
                value: overdue,
                sub: "Needs attention",
                Icon: AlertTriangle,
                to: "/drums",
              },
              {
                label: "Unacknowledged alerts",
                value: unread,
                sub: "In-app notifications",
                Icon: Activity,
                to: "/shift",
              },
              {
                label: "Awaiting Handover",
                value: waiting.length,
                sub: waiting.length
                  ? `Longest wait ${duration(Math.max(...waiting.map((h) => state.now - h.requestedAt)))}`
                  : "All accepted",
                Icon: ArrowUpRight,
                to: "/handovers",
              },
            ].map(({ label, value, sub, Icon, to }) => (
              <Link key={label} to={to} className="group">
                <Card className="h-full border-slate-200/80 bg-white transition-all duration-200 hover:-translate-y-1 hover:border-slate-300 hover:shadow-[0_18px_35px_rgba(15,23,42,0.09)]">
                  <CardContent className="p-4.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-500">{label}</span>
                      <span className="grid size-8 place-items-center rounded-lg bg-slate-100 text-slate-500 transition-colors group-hover:bg-brand-soft group-hover:text-primary">
                        <Icon className="size-4" />
                      </span>
                    </div>
                    <div className="mt-4 text-3xl font-semibold tracking-[-0.04em] text-slate-900">
                      {value}
                    </div>
                    <div className="mt-1.5 text-xs text-slate-500">{sub}</div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
          <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
            <Card>
              <CardHeader className="flex-row items-center justify-between">
                <div>
                  <CardTitle className="text-base">Needs attention</CardTitle>
                  <p className="mt-1 text-xs text-muted-foreground">Checks requiring a response</p>
                </div>
                <Badge variant="secondary">
                  {
                    state.checks.filter(
                      (c) => getStatus(c) === "overdue" || getStatus(c) === "due_soon",
                    ).length
                  }{" "}
                  checks
                </Badge>
              </CardHeader>
              <CardContent className="space-y-2">
                {state.checks
                  .filter(
                    (c) =>
                      c.completedAt === null &&
                      (getStatus(c) === "overdue" || getStatus(c) === "due_soon"),
                  )
                  .sort((a, b) => a.dueAt - b.dueAt)
                  .slice(0, 5)
                  .map((c) => {
                    const b = state.batches.find((x) => x.id === c.batchId)!;
                    return (
                      <div
                        key={c.id}
                        className="flex flex-wrap items-center gap-3 rounded-lg border p-3"
                      >
                        <div
                          className={cx(
                            "grid size-9 shrink-0 place-items-center rounded-lg",
                            getStatus(c) === "overdue"
                              ? "bg-red-50 text-red-600"
                              : "bg-amber-50 text-amber-700",
                          )}
                        >
                          <AlertTriangle className="size-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <button
                            onClick={() => openBatch(b)}
                            className="text-sm font-semibold hover:underline"
                          >
                            {b.id}{" "}
                            <span className="font-normal text-muted-foreground">· {b.drumId}</span>
                          </button>
                          <p className="truncate text-xs text-muted-foreground">
                            {c.label} · {checkOwnerLabel(c)}
                          </p>
                        </div>
                        <Badge className={statusClass[getStatus(c)]}>
                          {getStatus(c) === "overdue"
                            ? `${Math.max(0, Math.floor((state.now - c.dueAt) / 60000))}m overdue`
                            : `Due ${fmt(c.dueAt)}`}
                        </Badge>
                        <Button size="sm" variant="outline" onClick={() => openBatch(b)}>
                          Open
                        </Button>
                      </div>
                    );
                  })}
                {state.checks.filter(
                  (c) =>
                    c.completedAt === null &&
                    (getStatus(c) === "overdue" || getStatus(c) === "due_soon"),
                ).length === 0 && (
                  <div className="rounded-lg bg-emerald-50 p-5 text-sm text-emerald-800">
                    <CheckCircle2 className="mr-2 inline size-4" />
                    All checks on schedule.
                  </div>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Live activity</CardTitle>
                <p className="text-xs text-muted-foreground">Latest updates from the floor</p>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {state.events
                    .slice()
                    .sort((a, b) => b.timestamp - a.timestamp)
                    .slice(0, 7)
                    .map((e) => (
                      <div key={e.id} className="flex gap-3">
                        <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary/70" />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs leading-5">
                            <span className="font-semibold">{e.batchId}</span> ·{" "}
                            {e.message.startsWith(`${e.batchId} `)
                              ? e.message.slice(e.batchId.length + 1)
                              : e.message}
                          </p>
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            {e.type} · {duration(state.now - e.timestamp)} ago
                          </p>
                        </div>
                      </div>
                    ))}
                </div>
              </CardContent>
            </Card>
          </div>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Production pipeline</CardTitle>
              <p className="text-xs text-muted-foreground">
                Batches across tannery, finishing and garment handover
              </p>
            </CardHeader>
            <CardContent>
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
                {[
                  { label: "Wet Processing", stages: stages.slice(0, 7) },
                  { label: "Drying & Finishing", stages: stages.slice(7, 9) },
                  { label: "Quality Control", stages: stages.slice(9, 10) },
                  { label: "Waiting for Garment", stages: stages.slice(10, 11) },
                  { label: "Handed Over", stages: stages.slice(11, 12) },
                ].map(({ label, stages: groupedStages }) => {
                  const n = state.batches.filter((b) =>
                    groupedStages.includes(b.currentStage),
                  ).length;
                  return (
                    <button
                      key={label}
                      onClick={() => {
                        setFilter(groupedStages[0] ?? "All stages");
                        void navigate({ to: "/batches" });
                      }}
                      className="rounded-lg border p-3 text-left transition-colors hover:border-primary/40 hover:bg-muted/40"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium">{label}</span>
                        <span className="text-lg font-semibold">{n}</span>
                      </div>
                      <p className="mt-1 truncate text-[10px] text-muted-foreground">
                        {groupedStages.join(" · ")}
                      </p>
                      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-primary"
                          style={{
                            width: `${Math.max(0, Math.min(100, (n / Math.max(1, active)) * 100))}%`,
                          }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
              <div className="mt-4 flex items-center gap-2 text-[11px] text-blue-700">
                <span className="h-px flex-1 bg-blue-200" />
                <span>Tannery → Garment Receiving boundary</span>
                <span className="h-px flex-1 bg-blue-200" />
              </div>
            </CardContent>
          </Card>
        </>
      )}

      {view === "drums" && (
        <>
          <PageHeading
            title="Drum Floor"
            sub="A live view of drum activity and the next assigned check."
          />
          <div className="grid gap-5 lg:grid-cols-2">
            {["Wet End A", "Wet End B"].map((zone) => (
              <Card key={zone}>
                <CardHeader className="flex-row items-center justify-between">
                  <div>
                    <CardTitle className="text-base">{zone}</CardTitle>
                    <p className="text-xs text-muted-foreground">
                      {state.drums.filter((d) => d.zone === zone).length} drums
                    </p>
                  </div>
                  <Badge variant="outline">Wet End</Badge>
                </CardHeader>
                <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {state.drums
                    .filter((d) => d.zone === zone)
                    .map((d) => {
                      const b = state.batches.find((x) => x.id === d.currentBatchId);
                      const c = b ? checksFor(b.id)[0] : undefined;
                      const status = c ? getStatus(c) : "upcoming";
                      const drumLabel =
                        d.status === "maintenance"
                          ? "Maintenance"
                          : d.status === "idle"
                            ? "Idle"
                            : d.status[0]!.toUpperCase() + d.status.slice(1);
                      return (
                        <button
                          key={d.id}
                          onClick={() => setSelectedDrumId(d.id)}
                          className={cx(
                            "rounded-xl border p-4 text-left transition-all hover:-translate-y-0.5 hover:shadow-md",
                            status === "overdue" && "overdue-pulse border-red-200",
                          )}
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <Drum className="size-4 text-primary" />
                              <span className="font-semibold">{d.id}</span>
                            </div>
                            <Badge
                              className={
                                c
                                  ? statusClass[status]
                                  : d.status === "maintenance"
                                    ? "bg-amber-50 text-amber-800"
                                    : "bg-slate-100 text-slate-700"
                              }
                            >
                              {c ? statusText[status] : drumLabel}
                            </Badge>
                          </div>
                          <div className="mt-4 flex items-end justify-between">
                            <div>
                              <p className="text-xs text-muted-foreground">
                                {b?.id ?? "No batch assigned"}
                              </p>
                              <p className="mt-1 text-sm font-medium">
                                {b?.currentStage ?? drumLabel}
                              </p>
                            </div>
                            <div
                              className={cx(
                                "text-right",
                                status === "overdue"
                                  ? "text-red-700"
                                  : status === "due_soon"
                                    ? "text-amber-700"
                                    : "text-slate-600",
                              )}
                            >
                              <p className="font-mono text-xl font-semibold">
                                {c ? countdown(c.dueAt, state.now) : "—"}
                              </p>
                              <p className="text-[10px]">
                                {c ? `Next check · ${fmt(c.dueAt)}` : drumLabel}
                              </p>
                            </div>
                          </div>
                          <div className="mt-4 flex items-center gap-2 border-t pt-3 text-xs text-muted-foreground">
                            <span className="grid size-6 place-items-center rounded-full bg-slate-100 font-semibold text-slate-600">
                              {responsibleLabel(b?.id ?? "").slice(0, 1)}
                            </span>
                            {responsibleLabel(b?.id ?? "")}
                            <ChevronRight className="ml-auto size-4" />
                          </div>
                        </button>
                      );
                    })}
                </CardContent>
              </Card>
            ))}
          </div>
        </>
      )}

      {view === "batches" && (
        <>
          <PageHeading
            title="Batches"
            sub="Track work in progress from the drum floor through handover."
          />
          <Card>
            <CardContent className="p-4">
              <div className="flex flex-wrap gap-3">
                <div className="relative min-w-[220px] flex-1">
                  <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
                  <Input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search batch, order or drum"
                    className="pl-9"
                  />
                </div>
                <select
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  className="modern-select h-9 rounded-xl border bg-background px-3 pr-8 text-sm"
                >
                  <option>All stages</option>
                  {stages.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
                <Button
                  variant="outline"
                  onClick={() => {
                    setQuery("");
                    setFilter("All stages");
                  }}
                >
                  Clear filters
                </Button>
              </div>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[850px] text-left text-sm">
                  <thead className="border-b text-xs text-muted-foreground">
                    <tr>
                      {[
                        "Batch",
                        "Stage",
                        "Drum",
                        "Operator",
                        "Next check",
                        "Priority",
                        "Destination",
                      ].map((x) => (
                        <th key={x} className="px-3 py-3 font-medium">
                          {x}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {visibleBatches.map((b) => {
                      const c = checksFor(b.id)[0];
                      return (
                        <tr key={b.id} className="border-b last:border-0 hover:bg-muted/40">
                          <td className="px-3 py-3">
                            <button
                              className="font-semibold text-primary hover:underline"
                              onClick={() => openBatch(b)}
                            >
                              {b.id}
                            </button>
                            <div className="text-xs text-muted-foreground">
                              {b.hideType} · {b.pieces} pieces
                            </div>
                          </td>
                          <td className="px-3 py-3">{b.currentStage}</td>
                          <td className="px-3 py-3">{b.drumId ?? "—"}</td>
                          <td className="px-3 py-3">{responsibleLabel(b.id)}</td>
                          <td className="px-3 py-3">
                            {c ? (
                              <>
                                <div>{fmt(c.dueAt)}</div>
                                <Badge className={cx("mt-1", statusClass[getStatus(c)])}>
                                  {statusText[getStatus(c)]}
                                </Badge>
                              </>
                            ) : (
                              "No open checks"
                            )}
                          </td>
                          <td className="px-3 py-3">
                            {b.priority === "high" ? (
                              <Badge className="bg-amber-50 text-amber-800">High</Badge>
                            ) : (
                              <span className="text-muted-foreground">Normal</span>
                            )}
                          </td>
                          <td className="px-3 py-3">{b.destination}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {visibleBatches.length === 0 && (
                  <p className="p-8 text-center text-sm text-muted-foreground">
                    No batches match these filters.
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
        </>
      )}

      {view === "handovers" && (
        <>
          <PageHeading
            title="Tannery Handovers"
            sub="Review batches waiting for garment acceptance and record receipt."
          />
          <div className="grid gap-4 sm:grid-cols-3">
            <Metric label="Waiting" value={waiting.length} icon={Clock3} />
            <Metric
              label="Average wait today"
              value={`${averageAcceptedWait ?? (waiting.length ? Math.round(waiting.reduce((sum, item) => sum + state.now - item.requestedAt, 0) / waiting.length / 60_000) : 0)}m`}
              icon={CheckCircle2}
            />
            <Metric
              label="Longest wait"
              value={
                waiting.length
                  ? duration(Math.max(...waiting.map((h) => state.now - h.requestedAt)))
                  : "—"
              }
              icon={ArrowDownRight}
            />
          </div>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Handover queue</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {state.handovers.map((h) => {
                const b = state.batches.find((x) => x.id === h.batchId);
                const waitMs = state.now - h.requestedAt;
                const waitingTone =
                  h.status !== "waiting"
                    ? ""
                    : waitMs >= state.redWait * 60_000
                      ? "bg-red-50 text-red-800"
                      : waitMs >= state.amberWait * 60_000
                        ? "bg-amber-50 text-amber-800"
                        : "bg-blue-50 text-blue-800";
                return (
                  <div
                    key={h.id}
                    className="flex flex-wrap items-center gap-4 rounded-lg border p-4"
                  >
                    <div className="grid size-10 place-items-center rounded-lg bg-blue-50 text-blue-700">
                      <PackageCheck className="size-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold">
                        {h.batchId}{" "}
                        <span className="font-normal text-muted-foreground">· {b?.orderRef}</span>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {b?.pieces} pieces · {b?.destination} · Requested {fmt(h.requestedAt)}
                      </p>
                    </div>
                    <div className="text-right">
                      <Badge
                        className={
                          h.status === "waiting"
                            ? waitingTone
                            : h.status === "accepted"
                              ? "bg-emerald-50 text-emerald-800"
                              : "bg-red-50 text-red-800"
                        }
                      >
                        {h.status === "waiting"
                          ? waitMs >= state.redWait * 60_000
                            ? "Escalated"
                            : waitMs >= state.amberWait * 60_000
                              ? "Needs attention"
                              : "Waiting"
                          : h.status === "accepted"
                            ? "Accepted"
                            : "Rejected"}
                      </Badge>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {h.status === "waiting"
                          ? `Waiting ${duration(state.now - h.requestedAt)}${state.now - h.requestedAt >= state.redWait * 60_000 ? " · Escalated" : state.now - h.requestedAt >= state.amberWait * 60_000 ? " · Needs attention" : " · Normal"}`
                          : h.status === "accepted"
                            ? `Accepted ${fmt(h.acceptedAt ?? state.now)}`
                            : `Rejected ${fmt(h.rejectedAt ?? state.now)} · ${h.rejectedReason ?? "Reason recorded"}`}
                      </p>
                    </div>
                    {h.status === "waiting" && (
                      <div className="flex gap-2">
                        <Button onClick={() => acceptHandover(h.id)}>
                          <CheckIcon className="mr-2 size-4" />
                          Accept
                        </Button>
                        <Button
                          variant="outline"
                          onClick={() => {
                            setRejectHandoverId(h.id);
                            setRejectionReason("Quantity mismatch");
                          }}
                        >
                          Reject
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Completed handovers</CardTitle>
              <p className="text-xs text-muted-foreground">
                Accepted and rejected records remain in the local audit history.
              </p>
            </CardHeader>
            <CardContent className="space-y-2">
              {state.handovers
                .filter((item) => item.status !== "waiting")
                .map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center gap-3 rounded-lg border p-3 text-sm"
                  >
                    <span className="font-semibold">{item.batchId}</span>
                    <Badge
                      className={
                        item.status === "accepted"
                          ? "bg-emerald-50 text-emerald-800"
                          : "bg-red-50 text-red-800"
                      }
                    >
                      {item.status === "accepted" ? "Accepted" : "Rejected"}
                    </Badge>
                    <span className="text-muted-foreground">
                      {item.status === "accepted"
                        ? `Wait ${duration((item.acceptedAt ?? 0) - item.requestedAt)}`
                        : item.rejectedReason}
                    </span>
                    <span className="ml-auto font-mono text-xs">
                      {fmt(item.acceptedAt ?? item.rejectedAt ?? item.requestedAt)} PKT
                    </span>
                  </div>
                ))}
              {state.handovers.every((item) => item.status === "waiting") && (
                <p className="text-sm text-muted-foreground">No completed handovers yet.</p>
              )}
            </CardContent>
          </Card>
        </>
      )}

      {view === "shift" && (
        <>
          <PageHeading
            title="Shift & Coverage"
            sub={`Make ownership visible when operators step away. ${shiftAt(state.now) ? `Shift ${shiftAt(state.now)} supervisor: ${supervisorForShift(state)?.name ?? "Unassigned"}.` : "No shift supervisor is currently on duty."}`}
          />
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Operator availability</CardTitle>
              <p className="text-xs text-muted-foreground">
                Assign cover before an operator leaves the floor.
              </p>
            </CardHeader>
            <CardContent className="grid gap-3 md:grid-cols-2">
              {state.people
                .filter((p) => p.role === "Operator")
                .map((p) => (
                  <div
                    key={p.id}
                    className="flex flex-wrap items-center gap-3 rounded-lg border p-4"
                  >
                    <div className="grid size-10 place-items-center rounded-full bg-brand-soft font-semibold text-primary">
                      {p.name.slice(0, 1)}
                    </div>
                    <div className="min-w-[100px] flex-1">
                      <div className="text-sm font-semibold">{p.name}</div>
                      <p className="text-xs text-muted-foreground">
                        Shift {p.shift} ·{" "}
                        {!p.available
                          ? `Away · ${p.awayReason}`
                          : p.shift === shiftAt(state.now)
                            ? "On floor"
                            : "Off shift · Available"}
                      </p>
                    </div>
                    <Badge
                      className={
                        p.available
                          ? "bg-emerald-50 text-emerald-700"
                          : p.coverPersonId
                            ? "bg-blue-50 text-blue-700"
                            : "bg-red-50 text-red-700"
                      }
                    >
                      {p.available ? "Available" : p.coverPersonId ? "Covered" : "No cover"}
                    </Badge>
                    {p.available ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setAwayPersonId(p.id);
                          setAwayReason("Break");
                          setCoverPersonId("");
                          setConfirmUncovered(false);
                        }}
                      >
                        Step away
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          update((s) => ({
                            ...s,
                            people: s.people.map((x) =>
                              x.id === p.id
                                ? {
                                    ...x,
                                    available: true,
                                    awayReason: null,
                                    awaySince: null,
                                    coverPersonId: null,
                                  }
                                : x,
                            ),
                          }));
                          toast.success(`${p.name} is back on floor`);
                        }}
                      >
                        Return to floor
                      </Button>
                    )}
                  </div>
                ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Upcoming Coverage Gaps</CardTitle>
              <p className="text-xs text-muted-foreground">
                Open checks due within the next 60 simulated minutes without an available cover.
              </p>
            </CardHeader>
            <CardContent className="space-y-2">
              {state.checks
                .filter(
                  (check) =>
                    !check.completedAt &&
                    check.dueAt >= state.now &&
                    check.dueAt <= state.now + 60 * 60_000,
                )
                .filter((check) => {
                  const operator = state.people.find((person) => person.id === check.assignedToId);
                  return operator?.available === false && !operator.coverPersonId;
                })
                .map((check) => {
                  const batch = state.batches.find((item) => item.id === check.batchId);
                  const operator = state.people.find((person) => person.id === check.assignedToId);
                  return (
                    <div
                      key={check.id}
                      className="flex flex-wrap items-center gap-3 rounded-xl border p-3 text-sm"
                    >
                      <span className="font-semibold">{check.batchId}</span>
                      <span className="text-muted-foreground">
                        {batch?.drumId ?? "Off drum"} · {check.label}
                      </span>
                      <span className="ml-auto">{operator?.name}</span>
                      <span className="font-mono text-xs">
                        {fmt(check.dueAt)} · {duration(check.dueAt - state.now)}
                      </span>
                      <Badge className="bg-amber-50 text-amber-800">No cover assigned</Badge>
                    </div>
                  );
                })}
              {!state.checks.some((check) => {
                const operator = state.people.find((person) => person.id === check.assignedToId);
                return (
                  !check.completedAt &&
                  check.dueAt >= state.now &&
                  check.dueAt <= state.now + 60 * 60_000 &&
                  operator?.available === false &&
                  !operator.coverPersonId
                );
              }) && (
                <p className="text-sm text-muted-foreground">
                  No uncovered checks are due in the next hour.
                </p>
              )}
            </CardContent>
          </Card>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Open alerts</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {state.alerts
                  .filter((a) => !a.acknowledgedAt)
                  .map((a) => (
                    <div key={a.id} className="flex items-center gap-3 rounded border p-3">
                      <AlertTriangle className="size-4 text-red-600" />
                      <p className="flex-1 text-xs">
                        {a.batchId} · {a.message}
                      </p>
                      {state.role !== "Operator" && (
                        <Button size="sm" variant="outline" onClick={() => acknowledge(a.id)}>
                          Acknowledge
                        </Button>
                      )}
                    </div>
                  ))}
                {!state.alerts.some((a) => !a.acknowledgedAt) && (
                  <p className="text-sm text-muted-foreground">No alerts need acknowledgement.</p>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Shift Handover Notes</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="mb-3 text-xs text-muted-foreground">
                  Notes are stored locally with the simulated time.
                </p>
                <Textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Add a concise handover note…"
                />
                <Button
                  className="mt-3"
                  disabled={!note.trim()}
                  onClick={() => {
                    update((s) => ({
                      ...s,
                      shiftNotes: [
                        ...s.shiftNotes,
                        {
                          shift: shiftAt(s.now) ?? "B",
                          note: note.trim(),
                          at: s.now,
                          authorId: supervisorForShift(s)?.id ?? "sup-a",
                        },
                      ],
                    }));
                    setNote("");
                    toast.success("Shift note saved");
                  }}
                >
                  Save shift note
                </Button>
                <div className="mt-5 space-y-3">
                  {state.shiftNotes
                    .slice()
                    .sort((a, b) => b.at - a.at)
                    .map((savedNote, index) => (
                      <article
                        key={`${savedNote.at}-${index}`}
                        className={cx(
                          "rounded-xl border p-4",
                          index === 0 && "border-slate-300 bg-slate-50",
                        )}
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="outline">Shift {savedNote.shift}</Badge>
                          <span className="text-xs font-medium">
                            {state.people.find((person) => person.id === savedNote.authorId)
                              ?.name ?? "Supervisor"}
                          </span>
                          <time className="ml-auto font-mono text-xs text-muted-foreground">
                            {fmt(savedNote.at)} PKT
                          </time>
                        </div>
                        <p className="mt-2 whitespace-pre-wrap text-sm">{savedNote.note}</p>
                      </article>
                    ))}
                  {state.shiftNotes.length === 0 && (
                    <p className="text-sm text-muted-foreground">No shift notes recorded yet.</p>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        </>
      )}

      {view === "insights" && (
        <>
          <PageHeading
            title="Insights"
            sub="A clear view of service levels and completed work in this preview."
          />
          {(() => {
            const history = insightHistory.map((record) => ({
              ...record,
              rate: Math.round((record.onTime / record.completed) * 1000) / 10,
              label: new Intl.DateTimeFormat("en-GB", {
                timeZone: "Asia/Karachi",
                day: "2-digit",
                month: "short",
              }).format(record.date),
            }));
            const rates = history.map((item) => item.rate);
            const rateMin = Math.min(...rates);
            const rateMax = Math.max(...rates);
            const ratePadding = Math.max(1.5, (rateMax - rateMin) * 0.2);
            const rateDomain: [number, number] = [
              Math.max(0, Math.floor((rateMin - ratePadding) / 2) * 2),
              Math.min(100, Math.ceil((rateMax + ratePadding) / 2) * 2),
            ];
            const handoverValues = history.map((item) => item.handoverWaitMinutes);
            const handoverPadding = Math.max(
              5,
              (Math.max(...handoverValues) - Math.min(...handoverValues)) * 0.12,
            );
            const avgResponse =
              history.reduce((total, item) => total + item.responseMinutes, 0) / history.length;
            const avgHandover =
              history.reduce((total, item) => total + item.handoverWaitMinutes, 0) / history.length;
            const onTime =
              (history.reduce((total, item) => total + item.onTime, 0) /
                history.reduce((total, item) => total + item.completed, 0)) *
              100;
            const overdueWeek = history.slice(-7).reduce((total, item) => total + item.overdue, 0);
            const grouped = new Map<
              string,
              { drum: string; shift: string; count: number; minutes: number }
            >();
            state.checks
              .filter((check) => getStatus(check) === "overdue")
              .forEach((check) => {
                const batch = state.batches.find((item) => item.id === check.batchId);
                const operator = state.people.find((person) => person.id === check.assignedToId);
                const key = `${batch?.drumId ?? "Off drum"}|${operator?.shift ?? "—"}`;
                const item = grouped.get(key) ?? {
                  drum: batch?.drumId ?? "Off drum",
                  shift: operator?.shift ?? "—",
                  count: 0,
                  minutes: 0,
                };
                item.count += 1;
                item.minutes += Math.max(0, state.now - check.dueAt) / 60_000;
                grouped.set(key, item);
              });
            return (
              <>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <Metric
                    label="Checks Completed On Time (%)"
                    value={`${onTime.toFixed(1)}%`}
                    icon={CheckCircle2}
                  />
                  <Metric
                    label="Average Response Time to Due Checks (minutes)"
                    value={avgResponse.toFixed(1)}
                    icon={Clock3}
                  />
                  <Metric
                    label="Overdue Checks This Week"
                    value={overdueWeek}
                    icon={AlertTriangle}
                  />
                  <Metric
                    label="Average Handover Wait (minutes)"
                    value={avgHandover.toFixed(0)}
                    icon={Activity}
                  />
                </div>
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">On-time check rate</CardTitle>
                    <p className="text-xs text-muted-foreground">
                      Daily completion rate · last 14 days
                    </p>
                  </CardHeader>
                  <CardContent>
                    <div className="h-72 sm:h-80">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart
                          data={history}
                          margin={{ top: 12, right: 20, bottom: 8, left: 8 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" vertical={false} />
                          <XAxis dataKey="label" tick={{ fontSize: 11 }} minTickGap={14} />
                          <YAxis
                            domain={rateDomain}
                            tick={{ fontSize: 11 }}
                            unit="%"
                            tickCount={6}
                          />
                          <Tooltip
                            formatter={(value) => [`${value}%`, "On time"]}
                            labelFormatter={(label) => `Date: ${label}`}
                          />
                          <Line
                            type="monotone"
                            dataKey="rate"
                            name="On time"
                            stroke="#059669"
                            strokeWidth={3}
                            dot={{ r: 4, fill: "#8B5A2B", strokeWidth: 1 }}
                            activeDot={{ r: 6 }}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </CardContent>
                </Card>
                <div className="grid gap-4 xl:grid-cols-2">
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-base">Overdue checks by hour</CardTitle>
                      <p className="text-xs text-muted-foreground">
                        Illustrative counts across the 24-hour shift cycle
                      </p>
                    </CardHeader>
                    <CardContent>
                      <div className="h-64 sm:h-72">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart
                            data={overdueByHour.map((item) => ({
                              ...item,
                              label: `${String(item.hour).padStart(2, "0")}:00`,
                            }))}
                          >
                            <CartesianGrid strokeDasharray="3 3" vertical={false} />
                            <XAxis dataKey="label" interval={3} tick={{ fontSize: 10 }} />
                            <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                            <Tooltip />
                            <Bar
                              dataKey="count"
                              name="Overdue checks"
                              fill="#64748b"
                              radius={[5, 5, 0, 0]}
                            />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-base">Average handover wait</CardTitle>
                      <p className="text-xs text-muted-foreground">
                        Accepted handover wait · last 14 days
                      </p>
                    </CardHeader>
                    <CardContent>
                      <div className="h-64 sm:h-72">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={history}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} />
                            <XAxis dataKey="label" tick={{ fontSize: 10 }} minTickGap={12} />
                            <YAxis
                              domain={[
                                Math.max(
                                  0,
                                  Math.floor((Math.min(...handoverValues) - handoverPadding) / 5) *
                                    5,
                                ),
                                Math.ceil((Math.max(...handoverValues) + handoverPadding) / 5) * 5,
                              ]}
                              tick={{ fontSize: 11 }}
                              unit="m"
                              tickCount={6}
                            />
                            <Tooltip
                              formatter={(value) => [`${value} min`, "Average wait"]}
                              labelFormatter={(label) => `Date: ${label}`}
                            />
                            <Bar
                              dataKey="handoverWaitMinutes"
                              name="Average wait"
                              fill="#64748b"
                              radius={[5, 5, 0, 0]}
                            />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </CardContent>
                  </Card>
                </div>
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Overdue checks by drum and shift</CardTitle>
                  </CardHeader>
                  <CardContent className="overflow-x-auto">
                    <table className="w-full min-w-[520px] text-left text-sm">
                      <thead className="border-b text-xs text-muted-foreground">
                        <tr>
                          {["Drum", "Shift", "Overdue checks", "Avg. overdue duration"].map(
                            (heading) => (
                              <th key={heading} className="px-3 py-3 font-medium">
                                {heading}
                              </th>
                            ),
                          )}
                        </tr>
                      </thead>
                      <tbody>
                        {Array.from(grouped.values()).map((item) => (
                          <tr key={`${item.drum}-${item.shift}`} className="border-b last:border-0">
                            <td className="px-3 py-3">{item.drum}</td>
                            <td className="px-3 py-3">Shift {item.shift}</td>
                            <td className="px-3 py-3">{item.count}</td>
                            <td className="px-3 py-3">
                              {Math.round(item.minutes / item.count)} min
                            </td>
                          </tr>
                        ))}
                        {grouped.size === 0 && (
                          <tr>
                            <td colSpan={4} className="p-5 text-center text-muted-foreground">
                              No overdue checks right now.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </CardContent>
                </Card>
                <p className="text-[11px] text-muted-foreground">
                  Illustrative data. In a live pilot these figures come from the factory's own check
                  records.
                </p>
              </>
            );
          })()}
        </>
      )}

      {view === "operator" && (
        <>
          <PageHeading
            title="Operator phone"
            sub="Your assigned check, clear context, and a fast completion flow."
          />
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(300px,0.8fr)]">
            {(() => {
              const check = state.checks
                .filter((c) => {
                  const assigned = state.people.find((person) => person.id === c.assignedToId);
                  return (
                    c.completedAt === null &&
                    (c.assignedToId === state.selectedOperatorId ||
                      (assigned?.coverPersonId === state.selectedOperatorId &&
                        assigned.available === false))
                  );
                })
                .sort((a, b) => a.dueAt - b.dueAt)[0];
              const batch = check ? state.batches.find((b) => b.id === check.batchId) : null;
              const taskOwner = check
                ? state.people.find((person) => person.id === check.assignedToId)
                : null;
              const coverOperator = taskOwner?.coverPersonId
                ? state.people.find((person) => person.id === taskOwner.coverPersonId)
                : null;
              return check && batch ? (
                <Card className="overflow-hidden border-slate-200 bg-white shadow-sm">
                  <div
                    className={cx(
                      "h-1.5",
                      getStatus(check) === "overdue"
                        ? "bg-red-500"
                        : getStatus(check) === "due_soon"
                          ? "bg-amber-500"
                          : "bg-emerald-500",
                    )}
                  />
                  <CardContent className="p-5 sm:p-6">
                    <div
                      className="mb-4 rounded-2xl border border-emerald-200 bg-[#e9f7ee] p-3.5"
                      role="status"
                    >
                      <div className="flex items-center gap-2 text-[10px] font-semibold text-emerald-900">
                        <MessageCircle className="size-3.5" /> Production Flow
                        <span className="ml-auto font-normal text-emerald-800">now</span>
                      </div>
                      <p className="mt-2 text-sm font-medium text-emerald-950">
                        {coverOperator
                          ? `${coverOperator.name}, you are covering ${taskOwner?.name} on ${batch.drumId}.`
                          : `${batch.drumId ?? "Your drum"} needs a rotation and sample check.`}
                      </p>
                      <p className="mt-1 text-xs text-emerald-800">
                        Complete by {fmt(check.dueAt)} PKT.
                      </p>
                    </div>
                    <div className="flex items-start justify-between gap-4">
                      <Badge className={statusClass[getStatus(check)]}>
                        {statusText[getStatus(check)]}
                      </Badge>
                      <div className="text-right">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                          Due at
                        </p>
                        <span className="mt-0.5 block font-mono text-sm font-semibold text-slate-700">
                          {fmt(check.dueAt)} PKT
                        </span>
                        <span
                          className={cx(
                            "mt-1 block text-xs font-semibold",
                            getStatus(check) === "overdue"
                              ? "text-red-700"
                              : getStatus(check) === "due_soon"
                                ? "text-amber-700"
                                : "text-slate-500",
                          )}
                        >
                          {countdown(check.dueAt, state.now)}
                        </span>
                      </div>
                    </div>
                    <h3 className="mt-4 text-2xl font-semibold tracking-[-0.035em] text-slate-900">
                      {check.label}
                    </h3>
                    <p className="mt-2 text-sm text-slate-500">
                      Batch {batch.id} · {batch.drumId ?? "Off drum"} ·{" "}
                      {simpleStage(batch.currentStage)}
                    </p>
                    <div className="my-5 grid gap-3 sm:grid-cols-2">
                      <div className="rounded-xl border border-slate-100 bg-slate-50 p-4">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.13em] text-slate-400">
                          Assignment
                        </p>
                        <p className="mt-1.5 text-sm font-semibold text-slate-800">
                          {(() => {
                            const owner = state.people.find(
                              (person) => person.id === check.assignedToId,
                            );
                            const cover = owner?.coverPersonId
                              ? state.people.find((person) => person.id === owner.coverPersonId)
                              : null;
                            return owner
                              ? `${owner.name}${cover ? ` · Covered by ${cover.name}` : ""}`
                              : "Unassigned";
                          })()}
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-100 bg-slate-50 p-4">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.13em] text-slate-400">
                          Production stage
                        </p>
                        <p className="mt-1.5 text-sm font-semibold text-slate-800">
                          {simpleStage(batch.currentStage)}
                        </p>
                      </div>
                    </div>
                    <label className="block text-xs font-semibold text-slate-600">
                      Completion note <span className="font-normal text-slate-400">Optional</span>
                    </label>
                    <Textarea
                      className="mt-2 min-h-[64px] rounded-xl border-slate-200 bg-slate-50/60 p-3 text-sm focus:bg-white"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Add an optional note"
                    />
                    <Button
                      className="mt-4 h-14 w-full rounded-xl text-lg font-bold"
                      onClick={() => completeCheck(check)}
                    >
                      <CheckCircle2 className="mr-2 size-4" />
                      Complete check
                    </Button>
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      <Button
                        className="h-11 text-slate-600 hover:text-slate-900"
                        variant="ghost"
                        onClick={() => reportIssue(batch)}
                      >
                        Report issue
                      </Button>
                      <Button
                        className="h-11 rounded-xl"
                        variant="outline"
                        onClick={() => {
                          setAwayPersonId(state.selectedOperatorId);
                          setAwayReason("Break");
                          setCoverPersonId("");
                          setConfirmUncovered(false);
                        }}
                      >
                        I need to step away
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ) : (
                <Card>
                  <CardContent className="p-8 text-center">
                    <ShieldCheck className="mx-auto size-8 text-emerald-600" />
                    <p className="mt-3 font-semibold">You’re all caught up</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {state.selectedOperatorId
                        ? "No open checks are assigned to this operator."
                        : "No operator is available on this shift. Select an operator above to review their checks."}
                    </p>
                  </CardContent>
                </Card>
              );
            })()}
            <Card className="h-fit">
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Upcoming checks</CardTitle>
                <p className="text-xs text-muted-foreground">Your next assigned work</p>
              </CardHeader>
              <CardContent className="space-y-2">
                {state.checks
                  .filter(
                    (c) =>
                      c.completedAt === null &&
                      (c.assignedToId === state.selectedOperatorId ||
                        state.people.find((person) => person.id === c.assignedToId)
                          ?.coverPersonId === state.selectedOperatorId),
                  )
                  .sort((a, b) => a.dueAt - b.dueAt)
                  .slice(0, 5)
                  .map((c) => {
                    const batch = state.batches.find((b) => b.id === c.batchId);
                    return (
                      <div
                        key={c.id}
                        className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-medium">
                            {batch?.drumId ?? "Off drum"} · {batch?.id}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">{c.label}</p>
                        </div>
                        <span className="shrink-0 font-mono text-xs text-slate-600">
                          {fmt(c.dueAt)}
                        </span>
                      </div>
                    );
                  })}
                {state.checks.every(
                  (c) =>
                    c.completedAt !== null ||
                    (c.assignedToId !== state.selectedOperatorId &&
                      state.people.find((person) => person.id === c.assignedToId)?.coverPersonId !==
                        state.selectedOperatorId),
                ) && <p className="text-sm text-muted-foreground">No upcoming checks assigned.</p>}
                <div className="border-t pt-3 text-xs text-muted-foreground">
                  Shift{" "}
                  {state.people.find((person) => person.id === state.selectedOperatorId)?.shift ??
                    "—"}{" "}
                  · Current time {fmt(state.now)} PKT
                </div>
              </CardContent>
            </Card>
          </div>
        </>
      )}

      {view === "settings" && (
        <>
          <PageHeading title="Settings" sub="Configure this local concept preview." />
          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">General</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <label className="block text-sm">
                  Factory name
                  <Input
                    className="mt-2"
                    value={settingsDraft.factoryName}
                    onChange={(e) =>
                      setSettingsDraft((draft) => ({ ...draft, factoryName: e.target.value }))
                    }
                  />
                </label>
                <label className="block text-sm">
                  Default role
                  <select
                    className="modern-select mt-2 h-10 w-full rounded-xl border bg-background px-3 pr-8"
                    value={settingsDraft.role}
                    onChange={(e) =>
                      setSettingsDraft((draft) => ({
                        ...draft,
                        role: e.target.value as typeof draft.role,
                      }))
                    }
                  >
                    <option>Owner</option>
                    <option>Supervisor</option>
                    <option>Operator</option>
                  </select>
                </label>
                <label className="block text-sm">
                  Check grace window (minutes)
                  <Input
                    className="mt-2"
                    type="number"
                    min="1"
                    max="60"
                    value={settingsDraft.defaultGrace}
                    onChange={(e) =>
                      setSettingsDraft((draft) => ({
                        ...draft,
                        defaultGrace: Number(e.target.value),
                      }))
                    }
                  />
                </label>
                <label className="block text-sm">
                  Level 2 escalation delay after grace (minutes)
                  <Input
                    className="mt-2"
                    type="number"
                    min="0"
                    value={settingsDraft.level2After}
                    onChange={(e) =>
                      setSettingsDraft((draft) => ({
                        ...draft,
                        level2After: Number(e.target.value),
                      }))
                    }
                  />
                </label>
                <label className="block text-sm">
                  Level 3 escalation after Level 2 (minutes)
                  <Input
                    className="mt-2"
                    type="number"
                    min="1"
                    value={settingsDraft.level3After}
                    onChange={(e) =>
                      setSettingsDraft((draft) => ({
                        ...draft,
                        level3After: Number(e.target.value),
                      }))
                    }
                  />
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block text-sm">
                    Handover amber (minutes)
                    <Input
                      className="mt-2"
                      type="number"
                      min="1"
                      value={settingsDraft.amberWait}
                      onChange={(e) =>
                        setSettingsDraft((draft) => ({
                          ...draft,
                          amberWait: Number(e.target.value),
                        }))
                      }
                    />
                  </label>
                  <label className="block text-sm">
                    Handover red (minutes)
                    <Input
                      className="mt-2"
                      type="number"
                      min="1"
                      value={settingsDraft.redWait}
                      onChange={(e) =>
                        setSettingsDraft((draft) => ({ ...draft, redWait: Number(e.target.value) }))
                      }
                    />
                  </label>
                </div>
                <label className="flex items-center justify-between rounded-xl border p-3 text-sm">
                  Demo Mode{" "}
                  <input
                    type="checkbox"
                    checked={settingsDraft.demoMode}
                    onChange={(e) =>
                      setSettingsDraft((draft) => ({ ...draft, demoMode: e.target.checked }))
                    }
                  />
                </label>
              </CardContent>
            </Card>
            {settingsDraft.demoMode && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Demo controls</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-sm text-muted-foreground">
                    All changes stay in this browser and are illustrative.
                  </p>
                  <Button
                    variant="outline"
                    className="w-full justify-start"
                    onClick={() => {
                      step(15);
                      toast.success("Simulated time advanced 15 minutes");
                    }}
                  >
                    <Clock3 className="mr-2 size-4" />
                    Advance clock 15 minutes
                  </Button>
                  <Button
                    variant="outline"
                    className="w-full justify-start"
                    onClick={() => {
                      update((s) => ({ ...s, playing: !s.playing }));
                      toast.message("Use the clock controls in the header");
                    }}
                  >
                    <Activity className="mr-2 size-4" />
                    {state.playing ? "Pause clock" : "Play clock"}
                  </Button>
                  <Button
                    variant="destructive"
                    className="w-full"
                    onClick={() => {
                      if (
                        window.confirm(
                          "Reset all local demo changes and restore the original scenario data?",
                        )
                      ) {
                        reset();
                        toast.success("Demo data reset");
                      }
                    }}
                  >
                    <X className="mr-2 size-4" />
                    Reset demo data
                  </Button>
                </CardContent>
              </Card>
            )}
          </div>
          <Button
            className="w-full sm:w-auto"
            onClick={() => {
              const values = [
                settingsDraft.defaultGrace,
                settingsDraft.level2After,
                settingsDraft.level3After,
                settingsDraft.amberWait,
                settingsDraft.redWait,
              ];
              if (
                !settingsDraft.factoryName.trim() ||
                values.some((value) => !Number.isFinite(value) || value < 0) ||
                settingsDraft.defaultGrace === 0 ||
                settingsDraft.level3After === 0 ||
                settingsDraft.amberWait === 0 ||
                settingsDraft.redWait <= settingsDraft.amberWait
              ) {
                toast.error(
                  "Check the settings: values must be valid, and the red threshold must be greater than amber.",
                );
                return;
              }
              const next = {
                ...state,
                ...settingsDraft,
                factoryName: settingsDraft.factoryName.trim(),
                playing: settingsDraft.demoMode ? state.playing : false,
              };
              try {
                window.localStorage.setItem(PRODUCTION_STORAGE_KEY, JSON.stringify(next));
                update(() => next);
                toast.success("Settings saved");
              } catch {
                toast.error("Settings could not be saved in this browser.");
              }
            }}
          >
            Save Changes
          </Button>
        </>
      )}

      {![
        "overview",
        "drums",
        "batches",
        "handovers",
        "shift",
        "insights",
        "operator",
        "settings",
      ].includes(view) && (
        <PageHeading title="Production Flow" sub="Choose a page from the navigation." />
      )}
      <Dialog
        open={Boolean(awayPerson)}
        onOpenChange={(open) => {
          if (!open) {
            setAwayPersonId(null);
            setConfirmUncovered(false);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {confirmUncovered
                ? "Step away without coverage?"
                : `Step away · ${awayPerson?.name ?? "Operator"}`}
            </DialogTitle>
            <DialogDescription>
              {confirmUncovered
                ? "These checks will remain uncovered. The supervisor will be notified."
                : "Choose a reason and, when available, another operator to cover your checks."}
            </DialogDescription>
          </DialogHeader>
          {confirmUncovered ? (
            <div className="max-h-64 space-y-2 overflow-y-auto">
              {uncoveredChecks.map((check) => {
                const batch = state.batches.find((item) => item.id === check.batchId);
                return (
                  <div key={check.id} className="rounded-lg border p-3 text-sm">
                    <p className="font-semibold">
                      {check.batchId} · {batch?.drumId ?? "Off drum"}
                    </p>
                    <p className="mt-1">{check.label}</p>
                    <p className="mt-1 font-mono text-xs text-muted-foreground">
                      Due {fmt(check.dueAt)} PKT
                    </p>
                  </div>
                );
              })}
              {uncoveredChecks.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  No open checks are assigned right now; the supervisor will still be notified.
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-xl bg-slate-50 p-3 text-sm">
                <span className="text-muted-foreground">Operator</span>
                <p className="mt-1 font-semibold">{awayPerson?.name}</p>
              </div>
              <label className="block text-sm">
                Reason
                <select
                  className="modern-select mt-2 h-10 w-full rounded-xl border bg-background px-3 pr-8"
                  value={awayReason}
                  onChange={(event) => setAwayReason(event.target.value)}
                >
                  <option>Break</option>
                  <option>Prayer</option>
                  <option>Meeting</option>
                  <option>Other</option>
                </select>
              </label>
              <label className="block text-sm">
                Choose a cover operator
                <select
                  className="modern-select mt-2 h-10 w-full rounded-xl border bg-background px-3 pr-8"
                  value={coverPersonId}
                  onChange={(event) => {
                    const coverId = event.target.value;
                    setCoverPersonId(coverId);
                    if (awayPersonId && coverId) {
                      assignCover(awayPersonId, coverId, awayReason);
                      setCoverPersonId("");
                      setAwayPersonId(null);
                    }
                  }}
                >
                  <option value="">Select a colleague — assigning cover</option>
                  {state.people
                    .filter(
                      (person) =>
                        person.role === "Operator" &&
                        person.available &&
                        person.id !== awayPersonId &&
                        person.shift === shiftAt(state.now),
                    )
                    .map((person) => (
                      <option key={person.id} value={person.id}>
                        {person.name}
                      </option>
                    ))}
                </select>
              </label>
            </div>
          )}
          <DialogFooter>
            {confirmUncovered ? (
              <>
                <Button variant="outline" onClick={() => setConfirmUncovered(false)}>
                  Go back
                </Button>
                <Button
                  variant="destructive"
                  onClick={() => {
                    if (awayPersonId) assignCover(awayPersonId, null, awayReason);
                    setAwayPersonId(null);
                    setConfirmUncovered(false);
                  }}
                >
                  Confirm without cover
                </Button>
              </>
            ) : (
              <>
                <Button variant="outline" onClick={() => setAwayPersonId(null)}>
                  Cancel
                </Button>
                <Button
                  onClick={() => {
                    if (!awayPersonId) return;
                    if (!coverPersonId) {
                      setConfirmUncovered(true);
                      return;
                    }
                    assignCover(awayPersonId, coverPersonId, awayReason);
                    setAwayPersonId(null);
                  }}
                >
                  Confirm Step Away
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog
        open={Boolean(rejectHandoverId)}
        onOpenChange={(open) => {
          if (!open) setRejectHandoverId(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject handover</DialogTitle>
            <DialogDescription>
              The batch returns to Quality Control. The original handover record will remain in
              history.
            </DialogDescription>
          </DialogHeader>
          <label className="text-sm">
            Reason
            <select
              className="modern-select mt-2 h-10 w-full rounded-xl border bg-background px-3 pr-8"
              value={rejectionReason}
              onChange={(event) => setRejectionReason(event.target.value)}
            >
              <option>Quantity mismatch</option>
              <option>Quality concern</option>
              <option>Wrong lot</option>
              <option>Documentation missing</option>
              <option>Other</option>
            </select>
          </label>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectHandoverId(null)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={rejectHandover}>
              Reject handover
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Sheet
        open={Boolean((id && selected) || selectedDrum)}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedDrumId(null);
            if (id) void navigate({ to: "/batches" });
          }
        }}
      >
        <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
          <SheetHeader>
            <SheetTitle>
              {drawerBatch?.id ?? selectedDrum?.id}{" "}
              <Badge className="ml-2" variant="outline">
                {drawerBatch?.priority ??
                  (selectedDrum?.status === "maintenance"
                    ? "Maintenance"
                    : selectedDrum?.status === "idle"
                      ? "Idle"
                      : selectedDrum?.status)}
              </Badge>
            </SheetTitle>
            <SheetDescription>
              {drawerBatch
                ? `${drawerBatch.hideType} leather · ${drawerBatch.pieces} pieces · ${drawerBatch.weightKg} kg · ${drawerBatch.orderRef}`
                : `${selectedDrum?.zone} · ${selectedDrum?.status}`}
            </SheetDescription>
          </SheetHeader>
          {drawerBatch && (
            <div className="mt-6 space-y-6">
              <Card>
                <CardContent className="grid grid-cols-2 gap-4 p-4 text-sm">
                  <div>
                    <p className="text-xs text-muted-foreground">Current stage</p>
                    <p className="mt-1 font-medium">{drawerBatch.currentStage}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Drum</p>
                    <p className="mt-1 font-medium">{drawerBatch.drumId ?? "Off drum"}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Operator</p>
                    <p className="mt-1 font-medium">{responsibleLabel(drawerBatch.id)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Destination</p>
                    <p className="mt-1 font-medium">{drawerBatch.destination}</p>
                  </div>
                </CardContent>
              </Card>
              <section>
                <h3 className="mb-3 text-sm font-semibold">Open checks</h3>
                {checksFor(drawerBatch.id).map((c) => (
                  <div key={c.id} className="mb-2 rounded-lg border p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-medium">{c.label}</p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          Due {fmt(c.dueAt)} · {checkOwnerLabel(c)}
                        </p>
                      </div>
                      <Badge className={statusClass[getStatus(c)]}>
                        {statusText[getStatus(c)]}
                      </Badge>
                    </div>
                    <Textarea
                      className="mt-3"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Optional completion note"
                    />
                    {state.role !== "Operator" && (
                      <label className="mt-2 block text-xs text-muted-foreground">
                        Reassign responsibility
                        <select
                          aria-label={`Reassign ${c.id}`}
                          value={c.assignedToId}
                          onChange={(e) => reassignCheck(c, e.target.value)}
                          className="modern-select mt-1 h-9 w-full rounded-xl border bg-background px-2 pr-8 text-sm text-foreground"
                        >
                          {state.people
                            .filter((p) => p.role === "Operator" && p.available)
                            .map((person) => (
                              <option key={person.id} value={person.id}>
                                {person.name}
                              </option>
                            ))}
                          {state.people
                            .filter((p) => p.id === c.assignedToId && !p.available)
                            .map((person) => (
                              <option key={person.id} value={person.id}>
                                {person.name} · away
                              </option>
                            ))}
                        </select>
                      </label>
                    )}
                    <Button className="mt-2 w-full" onClick={() => completeCheck(c)}>
                      <CheckIcon className="mr-2 size-4" />
                      Mark complete
                    </Button>
                  </div>
                ))}
              </section>
              <section>
                <h3 className="mb-3 text-sm font-semibold">Stage progress</h3>
                <div className="space-y-2">
                  {stages.map((s, i) => {
                    const current = stages.indexOf(drawerBatch.currentStage);
                    return (
                      <div key={s} className="flex items-center gap-3 text-xs">
                        <span
                          className={cx(
                            "grid size-6 place-items-center rounded-full",
                            i < current
                              ? "bg-emerald-100 text-emerald-700"
                              : i === current
                                ? "bg-primary text-primary-foreground"
                                : "bg-muted text-muted-foreground",
                          )}
                        >
                          {i < current ? <CheckIcon className="size-3" /> : i + 1}
                        </span>
                        <span className={i === current ? "font-semibold" : "text-muted-foreground"}>
                          {s}
                        </span>
                        {i === current && <span className="ml-auto text-primary">Current</span>}
                      </div>
                    );
                  })}
                </div>
                <Button
                  className="mt-4 w-full"
                  variant="outline"
                  onClick={() => {
                    const i = stages.indexOf(drawerBatch.currentStage);
                    if (checksFor(drawerBatch.id).length) {
                      toast.error("Complete the open checks before advancing this batch");
                      return;
                    }
                    if (i < stages.length - 1) {
                      const next = stages[i + 1]!;
                      update((s) => ({
                        ...s,
                        batches: s.batches.map((b) =>
                          b.id === drawerBatch.id
                            ? {
                                ...b,
                                currentStage: next,
                                stageStartedAt: s.now,
                                drumId: next === "Drying" ? null : b.drumId,
                              }
                            : b,
                        ),
                        drums:
                          next === "Drying" && drawerBatch.drumId
                            ? s.drums.map((drum) =>
                                drum.id === drawerBatch.drumId
                                  ? { ...drum, currentBatchId: null, status: "idle" as const }
                                  : drum,
                              )
                            : s.drums,
                        events: [
                          ...s.events,
                          {
                            id: `EV-stage-${s.now}`,
                            batchId: drawerBatch.id,
                            timestamp: s.now,
                            actorId: "sup-a",
                            type: "Stage advanced",
                            message:
                              next === "Drying" && drawerBatch.drumId
                                ? `Batch advanced to ${next}; released ${drawerBatch.drumId}.`
                                : `Batch advanced to ${next}.`,
                          },
                        ],
                      }));
                      toast.success(`Batch advanced to ${next}`);
                    }
                  }}
                >
                  <ArrowRight className="mr-2 size-4" />
                  Advance stage
                </Button>
                {drawerBatch.currentStage === "Ready for Handover" && (
                  <Button className="mt-2 w-full" onClick={() => requestHandover(drawerBatch)}>
                    <PackageCheck className="mr-2 size-4" /> Request garment handover
                  </Button>
                )}
              </section>
              <section>
                <h3 className="mb-3 text-sm font-semibold">Alerts & issues</h3>
                <div className="space-y-2">
                  {state.alerts
                    .filter((a) => a.batchId === drawerBatch.id)
                    .map((alert) => (
                      <div
                        key={alert.id}
                        className="flex flex-wrap items-center gap-2 rounded-lg border p-3 text-xs"
                      >
                        <Badge
                          className={
                            alert.acknowledgedAt
                              ? "bg-slate-100 text-slate-600"
                              : "bg-red-50 text-red-700"
                          }
                        >
                          Level {alert.level}
                        </Badge>
                        <span className="min-w-0 flex-1">{alert.message}</span>
                        {alert.acknowledgedAt ? (
                          <span className="text-muted-foreground">
                            Acknowledged {fmt(alert.acknowledgedAt)}
                          </span>
                        ) : state.role !== "Operator" ? (
                          <Button size="sm" variant="outline" onClick={() => acknowledge(alert.id)}>
                            Acknowledge
                          </Button>
                        ) : (
                          <span className="text-red-700">Needs review</span>
                        )}
                      </div>
                    ))}
                  {!state.alerts.some((a) => a.batchId === drawerBatch.id) && (
                    <p className="text-xs text-muted-foreground">
                      No alerts recorded for this batch.
                    </p>
                  )}
                </div>
                <Textarea
                  className="mt-3"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Describe an issue for supervisor review"
                />
                <Button
                  className="mt-2 w-full"
                  variant="outline"
                  onClick={() => reportIssue(drawerBatch)}
                >
                  Report issue
                </Button>
              </section>
              <section>
                <h3 className="mb-3 text-sm font-semibold">Activity log</h3>
                <div className="space-y-3 border-l pl-4">
                  {state.events
                    .filter((e) => e.batchId === drawerBatch.id)
                    .sort((a, b) => b.timestamp - a.timestamp)
                    .slice(0, 12)
                    .map((e) => (
                      <div key={e.id}>
                        <p className="text-xs font-medium">{e.type}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">{e.message}</p>
                        <p className="mt-0.5 text-[10px] text-muted-foreground">
                          {fmt(e.timestamp)} PKT
                        </p>
                      </div>
                    ))}
                </div>
              </section>
            </div>
          )}
          {!drawerBatch && selectedDrum && (
            <Card className="mt-6">
              <CardContent className="space-y-3 p-5">
                <p className="text-sm text-muted-foreground">Operating status</p>
                <Badge
                  className={
                    selectedDrum.status === "maintenance"
                      ? "bg-amber-50 text-amber-800"
                      : "bg-slate-100 text-slate-700"
                  }
                >
                  {selectedDrum.status === "maintenance"
                    ? "Maintenance"
                    : selectedDrum.status === "idle"
                      ? "Idle"
                      : selectedDrum.status}
                </Badge>
                <p className="text-sm">No batch is assigned to this drum.</p>
                <p className="text-xs text-muted-foreground">Zone · {selectedDrum.zone}</p>
              </CardContent>
            </Card>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}

function PageHeading({ title, sub }: { title: string; sub: string }) {
  return (
    <div className="mb-1">
      <p className="text-[11px] font-semibold uppercase tracking-[.12em] text-muted-foreground">
        Operations
      </p>
      <h2 className="mt-0.5 text-[23px] font-semibold tracking-tight sm:text-[25px]">{title}</h2>
      <p className="mt-1 text-[13px] text-muted-foreground">{sub}</p>
    </div>
  );
}
function Metric({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string | number;
  icon: typeof Clock3;
}) {
  return (
    <Card className="shadow-none">
      <CardContent className="flex items-center justify-between p-3.5">
        <div>
          <p className="text-xs text-muted-foreground">{label}</p>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight">{value}</p>
        </div>
        <div className="grid size-10 place-items-center rounded-lg bg-muted">
          <Icon className="size-5 text-muted-foreground" />
        </div>
      </CardContent>
    </Card>
  );
}

function simpleStage(stage: string) {
  if (
    [
      "Soaking",
      "Liming",
      "Deliming & Bating",
      "Pickling",
      "Tanning",
      "Retanning & Dyeing",
      "Fatliquoring",
    ].includes(stage)
  )
    return stage === "Tanning" ? "Tanning" : "Wet processing";
  if (["Drying", "Finishing"].includes(stage)) return "Drying & finishing";
  if (stage === "Quality Control") return "Quality check";
  if (stage === "Ready for Handover") return "Waiting for garment";
  if (stage === "Handed Over") return "Handed over";
  return stage || "In production";
}

function BoardMetric({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "amber" | "red" | "blue";
}) {
  const colors = {
    amber: {
      dot: "bg-amber-500",
      card: "border-amber-200 bg-amber-50/70",
      number: "text-amber-800",
    },
    red: {
      dot: "bg-red-500",
      card: "border-red-200 bg-red-50/70",
      number: "text-red-800",
    },
    blue: {
      dot: "bg-sky-500",
      card: "border-sky-200 bg-sky-50/70",
      number: "text-sky-800",
    },
  };
  return (
    <div
      className={cx(
        "flex min-h-12 min-w-0 items-center justify-between gap-1 rounded-lg border px-2 py-2 sm:min-h-14 sm:w-[190px] sm:px-3",
        colors[tone].card,
      )}
    >
      <div className="min-w-0">
        <span className="flex items-center gap-1.5">
          <i className={cx("size-1.5 shrink-0 rounded-full", colors[tone].dot)} />
          <span className="text-[10px] font-medium leading-4 text-slate-600 sm:text-xs">
            {label === "Waiting for garment" ? (
              <>
                <span className="sm:hidden">Garment wait</span>
                <span className="hidden sm:inline">{label}</span>
              </>
            ) : (
              label
            )}
          </span>
        </span>
      </div>
      <span className={cx("text-xl font-semibold tabular-nums sm:text-2xl", colors[tone].number)}>
        {value}
      </span>
    </div>
  );
}
