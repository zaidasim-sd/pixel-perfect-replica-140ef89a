import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { Activity, Bell, Boxes, ChevronDown, CircleHelp, Clock3, Command, Factory, FlaskConical, LayoutDashboard, Menu, Search, Settings2, ShieldAlert, Smartphone, UsersRound, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useProduction } from "@/lib/production-state";
import { initialTime, type ProductionState } from "@/lib/production-flow";
import { toast } from "sonner";

const navItems = [
  { to: "/", label: "Overview", icon: LayoutDashboard },
  { to: "/drums", label: "Drum Floor", icon: Factory },
  { to: "/batches", label: "Batches", icon: Boxes },
  { to: "/handovers", label: "Handovers", icon: ArrowHandover },
  { to: "/shift", label: "Shift & Coverage", icon: UsersRound },
  { to: "/insights", label: "Insights", icon: Activity },
  { to: "/operator", label: "Operator View", icon: Smartphone },
  { to: "/settings", label: "Settings", icon: Settings2 },
] as const;

function ArrowHandover({ className }: { className?: string }) { return <FlaskConical className={className} />; }
const routeTitles: Record<string, string> = { "/": "Overview", "/drums": "Drum Floor", "/batches": "Batches", "/handovers": "Handovers", "/shift": "Shift & Coverage", "/insights": "Insights", "/operator": "Operator View", "/settings": "Settings" };
function formatClock(ms: number) { return new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Karachi", hour: "2-digit", minute: "2-digit", hour12: false }).format(ms); }
function getShift(ms: number) { const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Karachi", hour: "2-digit", hour12: false }).format(ms)); return hour >= 7 && hour < 15 ? "A" : hour >= 15 && hour < 23 ? "B" : "Off shift"; }

function scenarioChange(current: ProductionState, scenario: string): ProductionState {
  const state = structuredClone(current);
  const focusCheck = state.checks.find((item) => item.batchId === "B-1042");
  if (scenario === "uncovered" || scenario === "covered") {
    state.now = initialTime;
    state.playing = false;
    state.alerts = state.alerts.filter((alert) => alert.checkId !== focusCheck?.id);
    state.events = state.events.filter((event) => !event.batchId.includes("1042") || !event.message.includes("Level"));
    if (focusCheck) { focusCheck.dueAt = initialTime + 20 * 60_000; focusCheck.status = "upcoming"; focusCheck.completedAt = null; focusCheck.completedById = null; focusCheck.assignedToId = "op-2"; }
    state.people = state.people.map((person) => person.id === "op-2" ? { ...person, available: false, awayReason: "Prayer", awaySince: initialTime, coverPersonId: scenario === "covered" ? "op-3" : null } : person);
    if (scenario === "uncovered") state.now += 10 * 60_000;
    else state.now += 10 * 60_000;
  } else if (scenario === "handover") {
    state.now = initialTime;
    const handover = state.handovers[0];
    if (handover) handover.requestedAt = initialTime - 70 * 60_000;
  } else {
    state.now = initialTime + 45 * 60_000;
    state.shiftNotes.push({ shift: "A", note: "Open checks and waiting handovers reviewed for Shift B.", at: state.now, authorId: "sup-a" });
    state.events.push({ id: `EV-shift-${state.now}`, batchId: state.batches[0]?.id ?? "B-1031", timestamp: state.now, actorId: "sup-a", type: "Shift handover", message: "Shift A handover note recorded for Shift B." });
  }
  return state;
}

export function AppShell({ children }: { children: ReactNode }) {
  const { state, update } = useProduction();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [scenarioOpen, setScenarioOpen] = useState(false);
  const unread = state.alerts.filter((alert) => !alert.acknowledgedAt).length;
  const searchResults = useMemo(() => {
    const value = state.searchTerm.trim().toLowerCase();
    if (!value) return [];
    return state.batches.filter((batch) => `${batch.id} ${batch.orderRef} ${batch.drumId ?? ""}`.toLowerCase().includes(value)).slice(0, 5);
  }, [state.searchTerm, state.batches]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "/" && !["INPUT", "TEXTAREA"].includes((event.target as HTMLElement)?.tagName ?? "")) {
        event.preventDefault(); document.getElementById("global-search")?.focus();
      }
      if (event.key === "Escape") { setMobileOpen(false); setNotificationsOpen(false); setScenarioOpen(false); }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const controlsAllowed = state.role !== "Operator";
  return (
    <div className="min-h-screen bg-background text-foreground">
      <aside className={`fixed inset-y-0 left-0 z-40 flex w-[248px] flex-col border-r border-border bg-card transition-transform lg:translate-x-0 ${mobileOpen ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="flex h-[68px] items-center gap-3 border-b border-border px-5">
          <div className="grid size-9 place-items-center rounded-lg bg-primary text-primary-foreground"><Factory className="size-5" /></div>
          <div><div className="text-sm font-semibold">Production Flow</div><div className="text-[11px] text-muted-foreground">Concept preview</div></div>
          <Button variant="ghost" size="icon" aria-label="Close navigation" className="ml-auto lg:hidden" onClick={() => setMobileOpen(false)}><X /></Button>
        </div>
        <div className="px-3 pt-5 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">Operations</div>
        <nav className="flex-1 space-y-1 px-3 pt-2">
          {navItems.map(({ to, label, icon: Icon }) => {
            const active = location.pathname === to || (to === "/batches" && location.pathname.startsWith("/batches/"));
            return <Link key={to} to={to} onClick={() => setMobileOpen(false)} className={`flex h-10 items-center gap-3 rounded-md px-3 text-[13px] transition-colors ${active ? "bg-brand-soft font-semibold text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}><Icon className="size-[17px]" />{label}</Link>;
          })}
        </nav>
        <div className="m-3 rounded-md border border-border bg-background p-3">
          <div className="flex items-center gap-2 text-xs font-medium"><CircleHelp className="size-4 text-primary" /> Demo workspace</div>
          <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">Fictional operations data for discussion and evaluation.</p>
          <div className="mt-3 flex items-center gap-2 text-[10px] text-muted-foreground"><span className="size-1.5 rounded-full bg-positive" /> Local preview</div>
        </div>
      </aside>
      {mobileOpen && <button aria-label="Close navigation" className="fixed inset-0 z-30 bg-foreground/20 lg:hidden" onClick={() => setMobileOpen(false)} />}
      <div className="min-w-0 lg:pl-[248px]">
        <header className="sticky top-0 z-20 border-b border-border bg-card/95 backdrop-blur">
          <div className="flex min-h-[68px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 sm:px-6 xl:px-8">
            <Button variant="ghost" size="icon" aria-label="Open navigation" className="lg:hidden" onClick={() => setMobileOpen(true)}><Menu /></Button>
            <div className="min-w-[128px]"><h1 className="text-sm font-semibold">{routeTitles[location.pathname] ?? "Batch detail"}</h1><p className="text-[11px] text-muted-foreground">{state.factoryName}</p></div>
            <div className="relative order-3 w-full flex-1 sm:order-none sm:max-w-[290px]">
              <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
              <input id="global-search" value={state.searchTerm} onChange={(e) => update((s) => ({ ...s, searchTerm: e.target.value }))} onKeyDown={(e) => { if (e.key === "Enter" && searchResults[0]) { navigate({ to: "/batches/$id", params: { id: searchResults[0].id } }); update((s) => ({ ...s, searchTerm: "" })); } }} placeholder="Search batches, drums, orders..." className="h-9 w-full rounded-md border border-input bg-background pl-9 pr-9 text-xs outline-none focus:ring-2 focus:ring-ring" />
              {state.searchTerm ? <Button variant="ghost" size="icon" aria-label="Clear search" className="absolute right-1 top-0.5 size-8" onClick={() => update((s) => ({ ...s, searchTerm: "" }))}><X /></Button> : <span className="absolute right-2 top-2 flex items-center gap-0.5 text-[10px] text-muted-foreground"><Command className="size-3" /> /</span>}
              {searchResults.length > 0 && <div className="absolute left-0 right-0 top-10 z-30 rounded-md border border-border bg-card p-1 shadow-lg">{searchResults.map((batch) => <button key={batch.id} className="flex w-full items-center justify-between rounded px-3 py-2 text-left text-xs hover:bg-muted" onClick={() => { navigate({ to: "/batches/$id", params: { id: batch.id } }); update((s) => ({ ...s, searchTerm: "" })); }}><span>{batch.id} · {batch.orderRef}</span><span className="text-muted-foreground">{batch.drumId ?? batch.currentStage}</span></button>)}</div>}
            </div>
            <div className="ml-auto flex items-center gap-2">
              <div className="hidden items-center gap-2 rounded-md border border-border px-3 py-1.5 sm:flex"><Clock3 className="size-4 text-muted-foreground" /><span className="font-mono text-sm font-semibold">{formatClock(state.now)}</span><span className="text-[10px] text-muted-foreground">PKT</span></div>
              <span className="hidden rounded border border-border px-2 py-1 text-[10px] font-medium text-muted-foreground md:inline">Shift {getShift(state.now)}</span>
              <div className="relative">
                <Button variant="ghost" size="icon" aria-label="Notifications" onClick={() => setNotificationsOpen((v) => !v)} className="relative"><Bell /><span className="absolute right-1 top-1 grid min-w-4 place-items-center rounded-full bg-destructive px-1 text-[9px] text-destructive-foreground">{unread}</span></Button>
                {notificationsOpen && <div className="absolute right-0 top-11 z-40 w-[min(360px,calc(100vw-24px))] rounded-md border border-border bg-card shadow-xl"><div className="flex items-center justify-between border-b border-border p-3"><div className="text-sm font-semibold">Notifications <span className="text-xs text-muted-foreground">({unread} unread)</span></div><Button size="sm" variant="ghost" onClick={() => update((s) => ({ ...s, alerts: s.alerts.map((a) => ({ ...a, acknowledgedAt: a.acknowledgedAt ?? s.now, acknowledgedById: a.acknowledgedById ?? "sup-a" })) }))}>Acknowledge all</Button></div><div className="max-h-80 overflow-y-auto">{state.alerts.slice().reverse().map((alert) => <div key={alert.id} className="border-b border-border p-3 text-xs"><div className="flex justify-between font-medium"><span>Level {alert.level} · {alert.batchId}</span><span className={alert.acknowledgedAt ? "text-muted-foreground" : "text-destructive"}>{alert.acknowledgedAt ? "Acknowledged" : "Needs review"}</span></div><p className="mt-1 text-muted-foreground">{alert.message}</p><Button variant="link" className="h-auto p-0 pt-1 text-xs" onClick={() => { setNotificationsOpen(false); navigate({ to: "/batches/$id", params: { id: alert.batchId } }); }}>Open batch</Button></div>)}{state.alerts.length === 0 && <p className="p-5 text-center text-xs text-muted-foreground">No alerts recorded.</p>}</div></div>}
              </div>
              <select aria-label="Current role" value={state.role} onChange={(e) => update((s) => ({ ...s, role: e.target.value as ProductionState["role"] }))} className="h-9 rounded-md border border-input bg-background px-2 text-xs font-medium"><option>Owner</option><option>Supervisor</option><option>Operator</option></select>
              {state.demoMode && <Button size="sm" variant="outline" onClick={() => setScenarioOpen((v) => !v)}><Command className="size-3.5" /><span className="hidden sm:inline">Scenarios</span><ChevronDown className="size-3" /></Button>}
            </div>
          </div>
          {state.demoMode && <div className="flex flex-wrap items-center gap-2 border-t border-border px-4 py-2 sm:px-6 xl:px-8">
            <span className="mr-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Demo clock</span>
            <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => update((s) => ({ ...s, playing: !s.playing }))}>{state.playing ? "Pause" : "Play"}</Button>
            <select aria-label="Clock speed" value={state.speed} onChange={(e) => update((s) => ({ ...s, speed: Number(e.target.value) as ProductionState["speed"] }))} className="h-7 rounded border border-input bg-background px-2 text-xs"><option value={1}>1×</option><option value={10}>10×</option><option value={60}>60×</option></select>
            <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => { const { step } = window as Window & { step?: (minutes: number) => void }; void step; update((s) => { const next = { ...s, now: s.now + 15 * 60_000 }; return next; }); }}>+15 min</Button>
            <span className="hidden text-[11px] text-muted-foreground sm:inline">All times PKT · Illustrative only</span>
            {scenarioOpen && <div className="absolute right-4 top-[118px] z-40 w-64 rounded-md border border-border bg-card p-2 shadow-xl sm:right-6">
              {[ ["uncovered", "1 · Away without cover"], ["covered", "2 · Away with coverage"], ["handover", "3 · Handover waiting"], ["shift", "4 · Shift change"] ].map(([key, label]) => <button key={key} className="w-full rounded px-3 py-2.5 text-left text-xs hover:bg-muted" onClick={() => { update((s) => scenarioChange(s, key)); setScenarioOpen(false); toast.success(`${label} scenario loaded`); }}>{label}</button>)}
            </div>}
          </div>}
          {!state.demoMode && <div className="border-t border-border px-4 py-2 text-[11px] text-muted-foreground sm:px-6 xl:px-8">Demo clock paused</div>}
        </header>
        <div className="border-b border-info/20 bg-info-soft px-4 py-2 text-[11px] font-medium text-info sm:px-6 xl:px-8">Concept preview · Illustrative data · Not connected to factory equipment</div>
        <main className="mx-auto w-full max-w-[1600px] p-4 sm:p-6 xl:p-8">{children}</main>
        {scenarioOpen && <button aria-label="Close scenario menu" className="fixed inset-0 z-30 cursor-default" onClick={() => setScenarioOpen(false)} />}
      </div>
    </div>
  );
}