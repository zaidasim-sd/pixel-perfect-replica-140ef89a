import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import {
  Activity,
  Bell,
  Boxes,
  ChevronDown,
  CircleHelp,
  Clock3,
  Command,
  Factory,
  Handshake,
  LayoutDashboard,
  Menu,
  Search,
  Settings2,
  Smartphone,
  UsersRound,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useProduction } from "@/lib/production-state";
import {
  createInitialState,
  initialTime,
  shiftAt,
  supervisorForShift,
  type ProductionState,
} from "@/lib/production-flow";
import { toast } from "sonner";
import { ENABLE_ADVANCED_WORKSPACE } from "@/lib/demo-config";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const navItems = [
  { to: "/", label: "Overview", icon: LayoutDashboard },
  { to: "/drums", label: "Drum Floor", icon: Factory },
  { to: "/batches", label: "Batches", icon: Boxes },
  { to: "/handovers", label: "Handovers", icon: Handshake },
  { to: "/shift", label: "Shift & Coverage", icon: UsersRound },
  { to: "/insights", label: "Insights", icon: Activity },
  { to: "/operator", label: "Operator View", icon: Smartphone },
  { to: "/settings", label: "Settings", icon: Settings2 },
] as const;

const routeTitles: Record<string, string> = {
  "/": "Tannery Board",
  "/drums": "Drum Floor",
  "/batches": "Batches",
  "/handovers": "Handovers",
  "/shift": "Shift & Coverage",
  "/insights": "Insights",
  "/operator": "Operator View",
  "/settings": "Settings",
};
function formatClock(ms: number) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Karachi",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(ms);
}
export function loadDemoScenario(
  scenario: "uncovered" | "covered" | "handover" | "shift",
): ProductionState {
  const state = createInitialState();
  const focusCheck = state.checks.find((item) => item.batchId === "B-1032");
  if (scenario === "uncovered" || scenario === "covered") {
    state.now = initialTime;
    state.playing = false;
    state.alerts = state.alerts.filter((alert) => alert.checkId !== focusCheck?.id);
    state.events = state.events.filter((event) => !event.id.startsWith("EV-scenario-"));
    if (focusCheck) {
      focusCheck.dueAt = initialTime + 5 * 60_000;
      focusCheck.status = "upcoming";
      focusCheck.completedAt = null;
      focusCheck.completedById = null;
      focusCheck.assignedToId = "op-2";
    }
    state.people = state.people.map((person) =>
      person.id === "op-2"
        ? {
            ...person,
            available: false,
            awayReason: "Prayer",
            awaySince: initialTime,
            coverPersonId: scenario === "covered" ? "op-3" : null,
          }
        : person,
    );
    if (focusCheck) {
      const uncovered = scenario === "uncovered";
      const alert = {
        id: `AL-scenario-${scenario}`,
        batchId: focusCheck.batchId,
        checkId: focusCheck.id,
        level: 1 as const,
        createdAt: state.now,
        acknowledgedAt: null,
        acknowledgedById: null,
        channel: uncovered ? ("In-app" as const) : ("WhatsApp (simulated)" as const),
        recipientId: uncovered ? "sup-a" : "op-3",
        message: uncovered
          ? "Responsible operator unavailable — no cover assigned"
          : "Due soon. Coverage check reminder.",
      };
      state.alerts.push(alert);
      state.events.push({
        id: `EV-scenario-${scenario}`,
        batchId: focusCheck.batchId,
        timestamp: state.now,
        actorId: "system",
        type: "Coverage scenario loaded",
        message: alert.message,
      });
    }
  } else if (scenario === "handover") {
    state.now = initialTime;
    const handover = state.handovers[0];
    if (handover) handover.requestedAt = initialTime - 70 * 60_000;
  } else {
    state.now = initialTime + 50 * 60_000;
    state.selectedOperatorId = "op-5";
    state.shiftNotes.push({
      shift: "A",
      note: "Open checks and waiting handovers reviewed for Shift B.",
      at: state.now,
      authorId: "sup-a",
    });
    state.events.push({
      id: `EV-shift-${state.now}`,
      batchId: state.batches[0]?.id ?? "B-1031",
      timestamp: state.now,
      actorId: "sup-a",
      type: "Shift handover",
      message: "Shift A handover note recorded for Shift B.",
    });
  }
  return state;
}

export function AppShell({ children }: { children: ReactNode }) {
  const { state, update, step } = useProduction();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [scenarioOpen, setScenarioOpen] = useState(false);
  const [previewAlertId, setPreviewAlertId] = useState<string | null>(null);
  const unread = state.alerts.filter((alert) => !alert.acknowledgedAt).length;
  const previewAlert = state.alerts.find((alert) => alert.id === previewAlertId);
  const previewBatch = previewAlert
    ? state.batches.find((batch) => batch.id === previewAlert.batchId)
    : undefined;
  const previewCheck = previewAlert
    ? state.checks.find((check) => check.id === previewAlert.checkId)
    : undefined;
  const previewOwner = previewCheck
    ? state.people.find((person) => person.id === previewCheck.assignedToId)
    : undefined;
  const searchResults = useMemo(() => {
    const value = state.searchTerm.trim().toLowerCase();
    if (!value) return [];
    return state.batches
      .filter((batch) =>
        `${batch.id} ${batch.orderRef} ${batch.drumId ?? ""}`.toLowerCase().includes(value),
      )
      .slice(0, 5);
  }, [state.searchTerm, state.batches]);
  const operators = state.people.filter((person) => person.role === "Operator");

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.key === "/" &&
        !["INPUT", "TEXTAREA"].includes((event.target as HTMLElement)?.tagName ?? "")
      ) {
        event.preventDefault();
        document.getElementById("global-search")?.focus();
      }
      if (event.key === "Escape") {
        setMobileOpen(false);
        setNotificationsOpen(false);
        setScenarioOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!ENABLE_ADVANCED_WORKSPACE && !["/", "/operator"].includes(location.pathname)) {
      void navigate({ to: "/" });
    }
  }, [location.pathname, navigate]);

  if (location.pathname === "/operator") {
    const operator = operators.find((person) => person.id === state.selectedOperatorId);
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900">
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-[1440px] flex-col items-stretch justify-between gap-3 px-3 py-3 sm:min-h-16 sm:flex-row sm:items-center sm:px-8">
            <div className="flex items-center gap-3">
              <ProductionMark />
              <div>
                <p className="text-sm font-semibold">Production Flow</p>
                <p className="text-xs text-slate-500">
                  Operator phone · {operator?.name ?? "Select operator"} · Shift{" "}
                  {operator?.shift ?? "—"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <label className="sr-only" htmlFor="operator-workspace-select">
                Select operator
              </label>
              <select
                id="operator-workspace-select"
                aria-label="Select operator"
                value={state.selectedOperatorId}
                onChange={(e) => update((s) => ({ ...s, selectedOperatorId: e.target.value }))}
                className="modern-select h-10 min-w-0 flex-1 rounded-lg border bg-white px-3 pr-8 text-sm font-medium sm:flex-none"
              >
                {operators.map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.name} · Shift {person.shift}
                  </option>
                ))}
              </select>
              <Button
                className="h-10 shrink-0 px-2.5 text-xs sm:px-4 sm:text-sm"
                variant="outline"
                onClick={() => void navigate({ to: "/" })}
              >
                Return to Tannery Board
              </Button>
            </div>
          </div>
        </header>
        <div className="border-b border-slate-200 bg-slate-100 px-3 py-1.5 text-center text-[10px] leading-4 text-slate-600 sm:px-4 sm:text-[11px]">
          Concept preview · Illustrative data · Not connected to factory equipment
        </div>
        <main className="mx-auto w-full max-w-[1440px] p-3 sm:p-8">{children}</main>
      </div>
    );
  }

  if (!ENABLE_ADVANCED_WORKSPACE) {
    if (location.pathname !== "/") return null;
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900">
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
          <div className="mx-auto flex min-h-[68px] max-w-[1600px] flex-col items-stretch justify-center gap-2 px-3 py-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-7 sm:py-0">
            <div className="flex items-center gap-2.5 sm:gap-3">
              <ProductionMark />
              <div>
                <p className="text-sm font-semibold">Production Flow</p>
                <p className="text-xs text-slate-500">Tannery operations</p>
              </div>
            </div>
            <nav
              aria-label="Demo screens"
              className="flex w-full items-center gap-1 rounded-xl bg-slate-100 p-1 sm:w-auto"
            >
              <Link
                to="/"
                className="flex min-h-10 flex-1 items-center justify-center rounded-lg bg-white px-3 py-2 text-xs font-semibold text-slate-900 shadow-sm sm:flex-none sm:text-sm"
              >
                Tannery Board
              </Link>
              <Link
                to="/operator"
                className="flex min-h-10 flex-1 items-center justify-center rounded-lg px-3 py-2 text-xs font-medium text-slate-600 hover:bg-white hover:text-slate-900 sm:flex-none sm:text-sm"
              >
                Operator phone
              </Link>
            </nav>
          </div>
        </header>
        <div className="border-b border-slate-200 bg-slate-100 px-3 py-1.5 text-center text-[10px] leading-4 text-slate-600 sm:px-4 sm:text-[11px]">
          Concept preview · Illustrative data · Not connected to factory equipment
        </div>
        <main className="mx-auto w-full max-w-[1600px] p-4 sm:p-6">{children}</main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[240px] flex-col border-r border-slate-200/80 bg-white transition-transform lg:translate-x-0 ${mobileOpen ? "translate-x-0" : "-translate-x-full"}`}
      >
        <div className="flex h-[78px] items-center gap-3 border-b border-slate-200/80 px-5">
          <ProductionMark />
          <div>
            <div className="text-[15px] font-semibold tracking-[-0.02em] text-slate-900">
              Production Flow
            </div>
            <div className="mt-0.5 text-[10px] font-medium uppercase tracking-[0.12em] text-slate-500">
              Operations workspace
            </div>
          </div>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Close navigation"
            className="ml-auto lg:hidden"
            onClick={() => setMobileOpen(false)}
          >
            <X />
          </Button>
        </div>
        <div className="px-5 pt-5 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">
          Workspace
        </div>
        <nav className="flex-1 space-y-1 px-3 pt-2">
          {navItems.map(({ to, label, icon: Icon }) => {
            const active =
              location.pathname === to ||
              (to === "/batches" && location.pathname.startsWith("/batches/"));
            return (
              <Link
                key={to}
                to={to}
                onClick={() => setMobileOpen(false)}
                className={`group flex h-10 items-center gap-3 rounded-lg px-3 text-[13px] transition-colors ${active ? "bg-primary text-primary-foreground" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"}`}
              >
                <Icon
                  className={`size-[17px] transition-transform duration-200 group-hover:scale-105 ${active ? "text-[#f4b65d]" : "text-slate-400 group-hover:text-primary"}`}
                />
                {label}
              </Link>
            );
          })}
        </nav>
        <div className="m-3 rounded-md border border-border bg-background p-3">
          <div className="flex items-center gap-2 text-xs font-medium">
            <CircleHelp className="size-4 text-primary" /> Demo workspace
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
            Fictional operations data for discussion and evaluation.
          </p>
          <div className="mt-3 flex items-center gap-2 text-[10px] text-muted-foreground">
            <span className="size-1.5 rounded-full bg-positive" /> Local preview
          </div>
        </div>
      </aside>
      {mobileOpen && (
        <button
          aria-label="Close navigation"
          className="fixed inset-0 z-30 bg-foreground/20 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}
      <div className="min-w-0 lg:pl-[240px]">
        <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/90 backdrop-blur-xl">
          <div className="flex min-h-[58px] flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2 sm:px-6 xl:px-7">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Open navigation"
              className="lg:hidden"
              onClick={() => setMobileOpen(true)}
            >
              <Menu />
            </Button>
            <div className="min-w-[120px]">
              <h1 className="text-[15px] font-semibold tracking-[-0.02em] text-slate-900">
                {routeTitles[location.pathname] ?? "Batch detail"}
              </h1>
              <p className="mt-0.5 text-[11px] font-medium text-slate-400">{state.factoryName}</p>
            </div>
            <div className="relative order-3 w-full flex-1 sm:order-none sm:max-w-[360px]">
              <Search className="absolute left-3.5 top-3 size-4 text-slate-400" />
              <input
                id="global-search"
                value={state.searchTerm}
                onChange={(e) => update((s) => ({ ...s, searchTerm: e.target.value }))}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && searchResults[0]) {
                    navigate({ to: "/batches/$id", params: { id: searchResults[0].id } });
                    update((s) => ({ ...s, searchTerm: "" }));
                  }
                }}
                placeholder="Search batches, drums, orders..."
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/80 pl-10 pr-9 text-xs text-slate-700 shadow-inner shadow-slate-100 outline-none transition-all placeholder:text-slate-400 hover:border-slate-300 focus:border-primary/50 focus:bg-white focus:ring-4 focus:ring-primary/10"
              />
              {state.searchTerm ? (
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Clear search"
                  className="absolute right-1 top-0.5 size-8"
                  onClick={() => update((s) => ({ ...s, searchTerm: "" }))}
                >
                  <X />
                </Button>
              ) : (
                <span className="absolute right-2 top-2 flex items-center gap-0.5 text-[10px] text-muted-foreground">
                  <Command className="size-3" /> /
                </span>
              )}
              {searchResults.length > 0 && (
                <div className="absolute left-0 right-0 top-10 z-30 rounded-md border border-border bg-card p-1 shadow-lg">
                  {searchResults.map((batch) => (
                    <button
                      key={batch.id}
                      className="flex w-full items-center justify-between rounded px-3 py-2 text-left text-xs hover:bg-muted"
                      onClick={() => {
                        navigate({ to: "/batches/$id", params: { id: batch.id } });
                        update((s) => ({ ...s, searchTerm: "" }));
                      }}
                    >
                      <span>
                        {batch.id} · {batch.orderRef}
                      </span>
                      <span className="text-muted-foreground">
                        {batch.drumId ?? batch.currentStage}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="ml-auto flex items-center gap-2">
              <div className="hidden items-center gap-2 rounded-xl border border-slate-200/80 bg-white px-3 py-2 sm:flex">
                <Clock3 className="size-4 text-slate-400" />
                <span className="font-mono text-sm font-semibold">{formatClock(state.now)}</span>
                <span className="text-[10px] text-muted-foreground">PKT</span>
              </div>
              <span className="hidden rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500 md:inline">
                {shiftAt(state.now) ? `Shift ${shiftAt(state.now)}` : "Off shift"}
              </span>
              <span className="hidden rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[10px] text-slate-500 xl:inline">
                {supervisorForShift(state)?.name ?? "No supervisor on duty"}
              </span>
              <div className="relative">
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Notifications"
                  onClick={() => setNotificationsOpen((v) => !v)}
                  className="relative"
                >
                  <Bell />
                  {unread > 0 && (
                    <span className="absolute right-1 top-1 grid min-w-4 place-items-center rounded-full bg-destructive px-1 text-[9px] text-destructive-foreground">
                      {unread}
                    </span>
                  )}
                </Button>
                {notificationsOpen && (
                  <div className="absolute right-0 top-11 z-40 w-[min(360px,calc(100vw-24px))] rounded-md border border-border bg-card shadow-xl">
                    <div className="flex items-center justify-between border-b border-border p-3">
                      <div className="text-sm font-semibold">
                        Notifications{" "}
                        <span className="text-xs text-muted-foreground">({unread} unread)</span>
                      </div>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          update((s) => {
                            const pending = s.alerts.filter((alert) => !alert.acknowledgedAt);
                            const actorId = supervisorForShift(s)?.id ?? "sup-a";
                            return {
                              ...s,
                              alerts: s.alerts.map((alert) => ({
                                ...alert,
                                acknowledgedAt: alert.acknowledgedAt ?? s.now,
                                acknowledgedById: alert.acknowledgedById ?? actorId,
                              })),
                              events: [
                                ...s.events,
                                ...pending.map((alert) => ({
                                  id: `EV-ack-${alert.id}-${s.now}`,
                                  batchId: alert.batchId,
                                  timestamp: s.now,
                                  actorId,
                                  type: "Alert acknowledged",
                                  message: `Level ${alert.level} alert acknowledged.`,
                                })),
                              ],
                            };
                          })
                        }
                      >
                        Acknowledge all
                      </Button>
                    </div>
                    <div className="max-h-80 overflow-y-auto">
                      {state.alerts
                        .slice()
                        .reverse()
                        .map((alert) => (
                          <div key={alert.id} className="border-b border-border p-3 text-xs">
                            <div className="flex justify-between font-medium">
                              <span>
                                Level {alert.level} · {alert.batchId}
                              </span>
                              <span
                                className={
                                  alert.acknowledgedAt
                                    ? "text-muted-foreground"
                                    : "text-destructive"
                                }
                              >
                                {alert.acknowledgedAt ? "Acknowledged" : "Needs review"}
                              </span>
                            </div>
                            <p className="mt-1 text-muted-foreground">{alert.message}</p>
                            {alert.channel === "WhatsApp (simulated)" && (
                              <Button
                                variant="link"
                                className="h-auto p-0 pt-1 text-xs"
                                onClick={() => setPreviewAlertId(alert.id)}
                              >
                                Preview message
                              </Button>
                            )}
                            <Button
                              variant="link"
                              className="h-auto p-0 pt-1 text-xs"
                              onClick={() => {
                                setNotificationsOpen(false);
                                navigate({ to: "/batches/$id", params: { id: alert.batchId } });
                              }}
                            >
                              Open batch
                            </Button>
                          </div>
                        ))}
                      {state.alerts.length === 0 && (
                        <p className="p-5 text-center text-xs text-muted-foreground">
                          No alerts recorded.
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>
              <select
                aria-label="Current role"
                value={state.role}
                onChange={(e) =>
                  update((s) => ({ ...s, role: e.target.value as ProductionState["role"] }))
                }
                className="modern-select h-10 rounded-xl border border-slate-200 bg-white px-3 pr-8 text-xs font-semibold text-slate-700 shadow-sm outline-none transition-colors hover:border-slate-300"
              >
                <option>Owner</option>
                <option>Supervisor</option>
                <option>Operator</option>
              </select>
              <select
                aria-label="Select operator for demo"
                value={state.selectedOperatorId}
                onChange={(e) => update((s) => ({ ...s, selectedOperatorId: e.target.value }))}
                className="modern-select hidden h-10 max-w-[150px] rounded-xl border border-slate-200 bg-white px-3 pr-8 text-xs font-medium text-slate-700 shadow-sm outline-none md:block"
              >
                {operators.map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.name}
                  </option>
                ))}
              </select>
              {state.demoMode && (
                <div className="relative">
                  <Button
                    size="sm"
                    variant="outline"
                    aria-expanded={scenarioOpen}
                    aria-haspopup="menu"
                    className="h-10 rounded-xl border-slate-200 bg-white px-3 shadow-sm hover:bg-slate-50"
                    onClick={() => setScenarioOpen((v) => !v)}
                  >
                    <Command className="size-3.5" />
                    <span className="hidden sm:inline">Scenarios</span>
                    <ChevronDown className="size-3" />
                  </Button>
                  {scenarioOpen && (
                    <div
                      role="menu"
                      className="absolute right-0 top-[calc(100%+10px)] z-[60] w-64 rounded-2xl border border-slate-200/90 bg-white/95 p-2 shadow-[0_18px_48px_rgba(15,23,42,0.16)] backdrop-blur-xl"
                    >
                      <p className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                        Load a scenario
                      </p>
                      {(
                        [
                          ["uncovered", "1 · Away without cover"],
                          ["covered", "2 · Away with coverage"],
                          ["handover", "3 · Handover waiting"],
                          ["shift", "4 · Shift change"],
                        ] as const
                      ).map(([key, label]) => (
                        <button
                          key={key}
                          role="menuitem"
                          className="w-full rounded-xl px-3 py-2.5 text-left text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 focus:bg-slate-100 focus:outline-none"
                          onClick={() => {
                            update(() => loadDemoScenario(key));
                            setScenarioOpen(false);
                            toast.success(`${label} scenario loaded`);
                          }}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
          {state.demoMode && (
            <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 bg-slate-50/70 px-4 py-2.5 sm:px-6 xl:px-8">
              <span className="mr-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                Demo clock
              </span>
              <Button
                size="sm"
                variant="outline"
                className="h-7 px-2 text-xs"
                onClick={() => update((s) => ({ ...s, playing: !s.playing }))}
              >
                {state.playing ? "Pause" : "Play"}
              </Button>
              <select
                aria-label="Clock speed"
                value={state.speed}
                onChange={(e) =>
                  update((s) => ({
                    ...s,
                    speed: Number(e.target.value) as ProductionState["speed"],
                  }))
                }
                className="modern-select h-8 rounded-lg border border-input bg-background px-2 pr-7 text-xs"
              >
                <option value={1}>1×</option>
                <option value={10}>10×</option>
                <option value={60}>60×</option>
              </select>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-xs"
                onClick={() => step(15)}
              >
                +15 min
              </Button>
              <span className="hidden text-[11px] text-muted-foreground sm:inline">
                All times PKT · Illustrative only
              </span>
            </div>
          )}
          {!state.demoMode && (
            <div className="border-t border-border px-4 py-2 text-[11px] text-muted-foreground sm:px-6 xl:px-8">
              Demo clock paused
            </div>
          )}
        </header>
        <div className="border-b border-slate-200 bg-slate-50/85 px-4 py-1.5 text-[10px] font-medium tracking-[0.01em] text-slate-600 sm:px-6 xl:px-8">
          Concept preview · Illustrative data · Not connected to factory equipment
        </div>
        <main className="mx-auto w-full max-w-[1800px] p-4 sm:p-5 xl:p-6">{children}</main>
        {scenarioOpen && (
          <button
            aria-label="Close scenario menu"
            className="fixed inset-0 z-10 cursor-default"
            onClick={() => setScenarioOpen(false)}
          />
        )}
      </div>
      <Dialog
        open={Boolean(previewAlert)}
        onOpenChange={(open) => {
          if (!open) setPreviewAlertId(null);
        }}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Simulated notification preview</DialogTitle>
            <DialogDescription>
              Private browser-only preview. No external message is sent.
            </DialogDescription>
          </DialogHeader>
          <div className="mx-auto w-full max-w-[270px] rounded-[2rem] border-[5px] border-slate-800 bg-slate-100 p-3 shadow-xl">
            <div className="mx-auto mb-3 h-1 w-12 rounded-full bg-slate-400" />
            <div className="rounded-2xl bg-white p-3 text-xs shadow-sm">
              <p className="font-semibold text-slate-800">
                Production Flow · Drum {previewBatch?.drumId ?? "—"} · Batch{" "}
                {previewBatch?.id ?? "—"}
              </p>
              <p className="mt-3 leading-5 text-slate-700">
                {previewCheck && state.now >= previewCheck.dueAt
                  ? `Operator check overdue by ${Math.max(0, Math.floor((state.now - previewCheck.dueAt) / 60_000))} min.`
                  : previewAlert?.message}
              </p>
              <p className="mt-2 text-slate-600">
                Responsible: {previewOwner?.name ?? "Unassigned"}
                {previewOwner?.available === false
                  ? previewOwner.coverPersonId
                    ? ` (away, covered by ${state.people.find((person) => person.id === previewOwner.coverPersonId)?.name})`
                    : " (away, no cover)."
                  : "."}
              </p>
              {previewOwner?.available === false && !previewOwner.coverPersonId && (
                <p className="mt-2 font-medium text-slate-700">
                  Responsible operator unavailable — no cover assigned
                </p>
              )}
              <p className="mt-3">Please acknowledge.</p>
            </div>
            <p className="mt-3 text-center text-[10px] font-medium text-slate-500">
              Simulated — no message was sent
            </p>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ProductionMark() {
  return (
    <div className="brand-mark" aria-hidden="true">
      <svg viewBox="0 0 64 64" fill="none">
        <path d="M15 23.5 32 14l17 9.5v17L32 50l-17-9.5v-17Z" />
        <path d="M22 28v10m10-16v20m10-14v8" />
        <path d="m19 23 13-7 13 7" />
      </svg>
    </div>
  );
}
