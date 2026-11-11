import { useMemo, useState } from "react";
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
  Search,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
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
import { stages, statusAt, type Batch, type Check, type CheckStatus } from "@/lib/production-flow";
import { useProduction } from "@/lib/production-state";

const cx = (...v: (string | false | undefined)[]) => v.filter(Boolean).join(" ");
const fmt = (n: number) =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Karachi",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(n);
const duration = (ms: number) => {
  const m = Math.max(0, Math.round(ms / 60000));
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
};
const statusClass: Record<CheckStatus, string> = {
  upcoming: "bg-emerald-50 text-emerald-700",
  due_soon: "bg-amber-50 text-amber-800",
  overdue: "bg-red-50 text-red-700",
  done: "bg-slate-100 text-slate-600",
  missed: "bg-red-50 text-red-700",
};
const statusText: Record<CheckStatus, string> = {
  upcoming: "On schedule",
  due_soon: "Due soon",
  overdue: "Overdue",
  done: "Complete",
  missed: "Missed",
};

export function ProductionView() {
  const { state, update, reset, step } = useProduction();
  const location = useLocation();
  const navigate = useNavigate();
  const pathname = location.pathname;
  const view = pathname.split("/")[1] || "overview";
  const id = pathname.startsWith("/batches/") ? pathname.split("/")[2] : null;
  const selected = id ? (state.batches.find((b) => b.id === id) ?? null) : null;
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All stages");
  const [note, setNote] = useState("");
  const getStatus = (c: Check) => statusAt(c, state.now, state.defaultGrace);
  const active = state.batches.filter((b) => b.currentStage !== "Handed Over").length;
  const due = state.checks.filter(
    (c) => c.completedAt === null && c.dueAt >= state.now && c.dueAt <= state.now + 30 * 60000,
  ).length;
  const overdue = state.checks.filter((c) => getStatus(c) === "overdue").length;
  const unread = state.alerts.filter((a) => !a.acknowledgedAt).length;
  const waiting = state.handovers.filter((h) => h.status === "waiting");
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
              completedById: s.role === "Operator" ? s.selectedOperatorId : c.assignedToId,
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
          actorId: s.role === "Operator" ? s.selectedOperatorId : check.assignedToId,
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
    update((s) => ({
      ...s,
      alerts: s.alerts.map((a) =>
        a.id === alertId ? { ...a, acknowledgedAt: s.now, acknowledgedById: "sup-a" } : a,
      ),
    }));
    toast.success("Alert acknowledged");
  };
  const reassignCheck = (check: Check, assignedToId: string) => {
    update((s) => ({
      ...s,
      checks: s.checks.map((item) => (item.id === check.id ? { ...item, assignedToId } : item)),
      events: [
        ...s.events,
        {
          id: `EV-reassign-${s.now}-${check.id}`,
          batchId: check.batchId,
          timestamp: s.now,
          actorId: "sup-a",
          type: "Check reassigned",
          message: `${check.label} reassigned to ${s.people.find((p) => p.id === assignedToId)?.name ?? "operator"}.`,
        },
      ],
    }));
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
        recipientId: batch.supervisorId,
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
            actorId: s.role === "Operator" ? s.selectedOperatorId : "sup-a",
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
          requestedById: batch.supervisorId,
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
          actorId: batch.supervisorId,
          type: "Handover requested",
          message: "Batch added to the garment acceptance queue.",
        },
      ],
    }));
    toast.success("Handover requested");
  };
  const assignCover = (personId: string, coverId: string) => {
    update((s) => ({
      ...s,
      people: s.people.map((p) =>
        p.id === personId
          ? {
              ...p,
              available: false,
              awayReason: "Break",
              awaySince: s.now,
              coverPersonId: coverId,
            }
          : p,
      ),
    }));
    toast.success("Coverage assigned");
  };
  const acceptHandover = (hId: string) => {
    update((s) => {
      const h = s.handovers.find((x) => x.id === hId);
      if (!h) return s;
      return {
        ...s,
        handovers: s.handovers.map((x) =>
          x.id === hId
            ? { ...x, status: "accepted", acceptedAt: s.now, acceptedById: "garment-1" }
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
            actorId: "garment-1",
            type: "Handover accepted",
            message: `Garment Receiving accepted the batch after ${duration(s.now - h.requestedAt)}.`,
          },
        ],
      };
    });
    toast.success("Handover accepted");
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

  return (
    <div className="space-y-6">
      {view === "overview" && (
        <>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[.14em] text-primary">
                Wednesday · 11 November
              </p>
              <h2 className="mt-1 text-2xl font-semibold tracking-tight">Good afternoon, Adnan</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Here’s the production picture across your factory.
              </p>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => step(15)}>
                <Clock3 className="mr-2 size-4" />
                Advance 15 min
              </Button>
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
                label: "Awaiting handover",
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
                      <span className="grid size-8 place-items-center rounded-lg bg-slate-100 text-slate-500 transition-colors group-hover:bg-brand-soft group-hover:text-primary"><Icon className="size-4" /></span>
                    </div>
                    <div className="mt-4 text-3xl font-semibold tracking-[-0.04em] text-slate-900">{value}</div>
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
                    const p = state.people.find((x) => x.id === c.assignedToId);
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
                            {c.label} · {p?.name}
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
                            <span className="font-semibold">{e.batchId}</span> · {e.message}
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
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {stages.map((stage, i) => {
                  const n = state.batches.filter((b) => b.currentStage === stage).length;
                  return (
                    <button
                      key={stage}
                      onClick={() => {
                        setFilter(stage);
                        void navigate({ to: "/batches" });
                      }}
                      className={cx(
                        "rounded-lg border p-3 text-left transition-colors hover:border-primary/40 hover:bg-muted/40",
                        i === 7 && "border-l-4 border-l-blue-400",
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium">{stage}</span>
                        <span className="text-lg font-semibold">{n}</span>
                      </div>
                      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-emerald-500"
                          style={{ width: `${Math.max(0, n * 22)}%` }}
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
            title="Drum floor"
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
                      return (
                        <button
                          key={d.id}
                          onClick={() =>
                            b
                              ? openBatch(b)
                              : toast.message(`${d.id} is ${d.status}. No batch assigned.`)
                          }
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
                              className={c ? statusClass[status] : "bg-slate-100 text-slate-600"}
                            >
                              {c ? statusText[status] : d.status}
                            </Badge>
                          </div>
                          <div className="mt-4 flex items-end justify-between">
                            <div>
                              <p className="text-xs text-muted-foreground">
                                {b?.id ?? "No batch assigned"}
                              </p>
                              <p className="mt-1 text-sm font-medium">
                                {b?.currentStage ?? "Available"}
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
                                {c
                                  ? c.dueAt < state.now
                                    ? `+${duration(state.now - c.dueAt)}`
                                    : duration(c.dueAt - state.now)
                                  : "—"}
                              </p>
                              <p className="text-[10px]">
                                {c ? `Next check · ${fmt(c.dueAt)}` : d.status}
                              </p>
                            </div>
                          </div>
                          <div className="mt-4 flex items-center gap-2 border-t pt-3 text-xs text-muted-foreground">
                            <span className="grid size-6 place-items-center rounded-full bg-slate-100 font-semibold text-slate-600">
                              {(
                                state.people.find((p) => p.id === b?.assignedOperatorId)?.name ??
                                "—"
                              ).slice(0, 1)}
                            </span>
                            {state.people.find((p) => p.id === b?.assignedOperatorId)?.name ??
                              "Unassigned"}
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
                          <td className="px-3 py-3">
                            {state.people.find((p) => p.id === b.assignedOperatorId)?.name}
                          </td>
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
            title="Tannery handovers"
            sub="Review batches waiting for garment acceptance and record receipt."
          />
          <div className="grid gap-4 sm:grid-cols-3">
            <Metric label="Waiting acceptance" value={waiting.length} icon={Clock3} />
            <Metric
              label="Accepted today"
              value={state.handovers.filter((h) => h.status === "accepted").length}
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
                            ? "bg-blue-50 text-blue-700"
                            : "bg-emerald-50 text-emerald-700"
                        }
                      >
                        {h.status}
                      </Badge>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {h.status === "waiting"
                          ? duration(state.now - h.requestedAt)
                          : `Accepted ${fmt(h.acceptedAt ?? state.now)}`}
                      </p>
                    </div>
                    {h.status === "waiting" && (
                      <Button onClick={() => acceptHandover(h.id)}>
                        <CheckIcon className="mr-2 size-4" />
                        Accept
                      </Button>
                    )}
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </>
      )}

      {view === "shift" && (
        <>
          <PageHeading
            title="Shift & coverage"
            sub="Make ownership visible when operators step away."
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
                        Shift {p.shift} · {p.available ? "On floor" : `Away · ${p.awayReason}`}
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
                      <>
                        <select
                          id={`cover-${p.id}`}
                          className="modern-select h-9 rounded-xl border bg-background px-2 pr-8 text-xs"
                        >
                          <option value="">Select cover…</option>
                          {state.people
                            .filter((x) => x.role === "Operator" && x.id !== p.id && x.available)
                            .map((x) => (
                              <option key={x.id} value={x.id}>
                                {x.name}
                              </option>
                            ))}
                        </select>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            const el = document.getElementById(
                              `cover-${p.id}`,
                            ) as HTMLSelectElement;
                            if (!el.value) {
                              toast.error("Choose an available cover first");
                              return;
                            }
                            assignCover(p.id, el.value);
                          }}
                        >
                          Step away
                        </Button>
                      </>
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
                <CardTitle className="text-base">Shift handover</CardTitle>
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
                        { shift: "A", note: note.trim(), at: s.now, authorId: "sup-a" },
                      ],
                    }));
                    setNote("");
                    toast.success("Shift note saved");
                  }}
                >
                  Save shift note
                </Button>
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
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Metric label="On-time checks" value="94%" icon={CheckCircle2} />
            <Metric label="Avg. handover wait" value="42m" icon={Clock3} />
            <Metric label="Escalations" value={state.alerts.length} icon={AlertTriangle} />
            <Metric
              label="Batches completed"
              value={state.handovers.filter((h) => h.status === "accepted").length}
              icon={Activity}
            />
          </div>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Checks completed · 14 day trend</CardTitle>
              <p className="text-xs text-muted-foreground">
                Illustrative daily totals derived from preview history.
              </p>
            </CardHeader>
            <CardContent>
              <div className="flex h-52 items-end gap-2 border-b pb-2">
                {Array.from({ length: 14 }, (_, i) => {
                  const value = 28 + ((i * 17 + 9) % 34);
                  return (
                    <div
                      key={i}
                      className="flex h-full flex-1 flex-col items-center justify-end gap-2"
                    >
                      <div
                        className="w-full max-w-10 rounded-t bg-primary/75 transition-all hover:bg-primary"
                        style={{ height: `${value * 2.2}px` }}
                        title={`${value} checks`}
                      />
                      <span className="text-[9px] text-muted-foreground">{i + 1}</span>
                    </div>
                  );
                })}
              </div>
              <p className="mt-3 text-[11px] text-muted-foreground">
                Illustrative data. In a live pilot these figures come from the factory’s own check
                records.
              </p>
            </CardContent>
          </Card>
        </>
      )}

      {view === "operator" && (
        <>
          <div className="mx-auto max-w-2xl">
            <PageHeading
              title="Operator workspace"
              sub="Your assigned check, clear context, and a fast completion flow."
            />
            <div className="mb-5 flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-[0_8px_24px_rgba(15,23,42,0.05)]">
              <div className="grid size-10 place-items-center rounded-xl bg-primary text-[#f4b65d] shadow-sm"><Users className="size-[18px]" /></div>
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Working as</p>
              <select
                value={state.selectedOperatorId}
                onChange={(e) => update((s) => ({ ...s, selectedOperatorId: e.target.value }))}
                className="modern-select mt-0.5 h-7 w-full bg-transparent pr-7 text-sm font-semibold text-slate-800 outline-none"
              >
                {state.people
                  .filter((p) => p.role === "Operator")
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
              </div>
              <Badge className="border-0 bg-slate-100 px-2.5 py-1 text-slate-600" variant="outline">Shift A</Badge>
            </div>
            {(() => {
              const check = state.checks
                .filter(
                  (c) => c.assignedToId === state.selectedOperatorId && c.completedAt === null,
                )
                .sort((a, b) => a.dueAt - b.dueAt)[0];
              const batch = check ? state.batches.find((b) => b.id === check.batchId) : null;
              return check && batch ? (
                <Card className="overflow-hidden border-slate-200 bg-white shadow-[0_18px_42px_rgba(15,23,42,0.09)]">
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
                  <CardContent className="p-6 sm:p-8">
                    <div className="flex items-start justify-between gap-4">
                      <Badge className={statusClass[getStatus(check)]}>
                        {statusText[getStatus(check)]}
                      </Badge>
                      <div className="text-right">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">Due at</p>
                        <span className="mt-0.5 block font-mono text-sm font-semibold text-slate-700">{fmt(check.dueAt)} PKT</span>
                      </div>
                    </div>
                    <h3 className="mt-6 text-2xl font-semibold tracking-[-0.035em] text-slate-900">{check.label}</h3>
                    <p className="mt-2 text-sm text-slate-500">
                      Batch {batch.id} · {batch.drumId} · {batch.currentStage}
                    </p>
                    <div className="my-7 grid gap-3 sm:grid-cols-2">
                      <div className="rounded-xl border border-slate-100 bg-slate-50 p-4">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.13em] text-slate-400">Assignment</p>
                        <p className="mt-1.5 text-sm font-semibold text-slate-800">{state.people.find((p) => p.id === check.assignedToId)?.name}</p>
                      </div>
                      <div className="rounded-xl border border-slate-100 bg-slate-50 p-4">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.13em] text-slate-400">Check window</p>
                        <p className="mt-1.5 text-sm font-semibold text-slate-800">{check.windowMinutes} minute grace</p>
                      </div>
                    </div>
                    <label className="block text-xs font-semibold text-slate-600">Completion note <span className="font-normal text-slate-400">Optional</span></label>
                    <Textarea
                      className="mt-2 min-h-[104px] rounded-xl border-slate-200 bg-slate-50/60 p-3 text-sm focus:bg-white"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Add an optional note"
                    />
                    <Button className="mt-5 h-12 w-full" onClick={() => completeCheck(check)}>
                      <CheckCircle2 className="mr-2 size-4" />
                      Mark check complete
                    </Button>
                    <Button
                      className="mt-3 w-full text-slate-500 hover:text-slate-800"
                      variant="ghost"
                      onClick={() => toast.message("Issue report recorded for supervisor review")}
                    >
                      Report an issue
                    </Button>
                  </CardContent>
                </Card>
              ) : (
                <Card>
                  <CardContent className="p-8 text-center">
                    <ShieldCheck className="mx-auto size-8 text-emerald-600" />
                    <p className="mt-3 font-semibold">You’re all caught up</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      No open checks are assigned to this operator.
                    </p>
                  </CardContent>
                </Card>
              );
            })()}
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
                    value={state.factoryName}
                    onChange={(e) => update((s) => ({ ...s, factoryName: e.target.value }))}
                  />
                </label>
                <label className="block text-sm">
                  Default grace window
                  <Input
                    className="mt-2"
                    type="number"
                    min="1"
                    max="60"
                    value={state.defaultGrace}
                    onChange={(e) =>
                      update((s) => ({ ...s, defaultGrace: Math.max(1, Number(e.target.value)) }))
                    }
                  />
                </label>
                <label className="block text-sm">
                  Level 3 escalation after (minutes)
                  <Input
                    className="mt-2"
                    type="number"
                    min="1"
                    value={state.level3After}
                    onChange={(e) =>
                      update((s) => ({ ...s, level3After: Math.max(1, Number(e.target.value)) }))
                    }
                  />
                </label>
              </CardContent>
            </Card>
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
                    update((s) => ({ ...s, now: s.now + 15 * 60000 }));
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
                    update((s) => ({ ...s, now: s.now, playing: !s.playing }));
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
          </div>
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
      <Sheet
        open={Boolean(id && selected)}
        onOpenChange={(open) => {
          if (!open) void navigate({ to: "/batches" });
        }}
      >
        <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
          <SheetHeader>
            <SheetTitle>
              {selected?.id}{" "}
              <Badge className="ml-2" variant="outline">
                {selected?.priority}
              </Badge>
            </SheetTitle>
            <SheetDescription>
              {selected?.hideType} leather · {selected?.pieces} pieces · {selected?.weightKg} kg ·{" "}
              {selected?.orderRef}
            </SheetDescription>
          </SheetHeader>
          {selected && (
            <div className="mt-6 space-y-6">
              <Card>
                <CardContent className="grid grid-cols-2 gap-4 p-4 text-sm">
                  <div>
                    <p className="text-xs text-muted-foreground">Current stage</p>
                    <p className="mt-1 font-medium">{selected.currentStage}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Drum</p>
                    <p className="mt-1 font-medium">{selected.drumId ?? "Off drum"}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Operator</p>
                    <p className="mt-1 font-medium">
                      {state.people.find((p) => p.id === selected.assignedOperatorId)?.name}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Destination</p>
                    <p className="mt-1 font-medium">{selected.destination}</p>
                  </div>
                </CardContent>
              </Card>
              <section>
                <h3 className="mb-3 text-sm font-semibold">Open checks</h3>
                {checksFor(selected.id).map((c) => (
                  <div key={c.id} className="mb-2 rounded-lg border p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-medium">{c.label}</p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          Due {fmt(c.dueAt)} ·{" "}
                          {state.people.find((p) => p.id === c.assignedToId)?.name}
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
                    const current = stages.indexOf(selected.currentStage);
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
                    const i = stages.indexOf(selected.currentStage);
                    if (checksFor(selected.id).length) {
                      toast.error("Complete the open checks before advancing this batch");
                      return;
                    }
                    if (i < stages.length - 1) {
                      const next = stages[i + 1]!;
                      update((s) => ({
                        ...s,
                        batches: s.batches.map((b) =>
                          b.id === selected.id
                            ? { ...b, currentStage: next, stageStartedAt: s.now }
                            : b,
                        ),
                        events: [
                          ...s.events,
                          {
                            id: `EV-stage-${s.now}`,
                            batchId: selected.id,
                            timestamp: s.now,
                            actorId: "sup-a",
                            type: "Stage advanced",
                            message: `Batch advanced to ${next}.`,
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
                {selected.currentStage === "Ready for Handover" && (
                  <Button className="mt-2 w-full" onClick={() => requestHandover(selected)}>
                    <PackageCheck className="mr-2 size-4" /> Request garment handover
                  </Button>
                )}
              </section>
              <section>
                <h3 className="mb-3 text-sm font-semibold">Alerts & issues</h3>
                <div className="space-y-2">
                  {state.alerts
                    .filter((a) => a.batchId === selected.id)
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
                  {!state.alerts.some((a) => a.batchId === selected.id) && (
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
                  onClick={() => reportIssue(selected)}
                >
                  Report issue
                </Button>
              </section>
              <section>
                <h3 className="mb-3 text-sm font-semibold">Activity log</h3>
                <div className="space-y-3 border-l pl-4">
                  {state.events
                    .filter((e) => e.batchId === selected.id)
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
        </SheetContent>
      </Sheet>
    </div>
  );
}

function PageHeading({ title, sub }: { title: string; sub: string }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-[.14em] text-primary">Operations</p>
      <h2 className="mt-1 text-2xl font-semibold tracking-tight">{title}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{sub}</p>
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
    <Card>
      <CardContent className="flex items-center justify-between p-4">
        <div>
          <p className="text-xs text-muted-foreground">{label}</p>
          <p className="mt-2 text-2xl font-semibold">{value}</p>
        </div>
        <div className="grid size-10 place-items-center rounded-lg bg-muted">
          <Icon className="size-5 text-muted-foreground" />
        </div>
      </CardContent>
    </Card>
  );
}
