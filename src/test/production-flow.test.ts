import { describe, expect, it } from "vitest";
import {
  createInitialState,
  migrateProductionState,
  shiftAt,
  statusAt,
  stages,
  transferOperatorDrums,
} from "@/lib/production-flow";
import { loadDemoScenario } from "@/components/production/app-shell";

describe("Production Flow demo data", () => {
  it("seeds 16 consistent drum and batch records", () => {
    const state = createInitialState();
    expect(state.drums).toHaveLength(16);
    expect(state.batches).toHaveLength(16);
    for (const drum of state.drums) {
      const batch = state.batches.find((item) => item.id === drum.currentBatchId);
      if (batch) {
        expect(batch.drumId).toBe(drum.id);
        expect(stages.indexOf(batch.currentStage)).toBeLessThan(7);
      } else {
        expect(drum.status).toMatch(/idle|maintenance/);
      }
    }
    expect(state.drums.find((drum) => drum.status === "maintenance")?.currentBatchId).toBeNull();
    expect(state.batches.find((batch) => batch.id === "B-1042")?.drumId).toBeNull();
    expect(state.checks.some((check) => check.batchId === "B-1042")).toBe(false);
  });

  it("uses one check status boundary for due-soon, overdue, and done", () => {
    const check = { ...createInitialState().checks[0]!, dueAt: 2_000_000, completedAt: null };
    expect(statusAt(check, check.dueAt - 10 * 60_000)).toBe("due_soon");
    expect(statusAt(check, check.dueAt - 1)).toBe("due_soon");
    expect(statusAt(check, check.dueAt)).toBe("overdue");
    expect(statusAt({ ...check, completedAt: check.dueAt + 1 }, check.dueAt + 1)).toBe("done");
  });

  it("switches shifts exactly at 15:00 PKT", () => {
    expect(shiftAt(Date.parse("2026-11-11T09:55:00.000Z"))).toBe("A");
    expect(shiftAt(Date.parse("2026-11-11T10:00:00.000Z"))).toBe("B");
    expect(shiftAt(Date.parse("2026-11-11T18:00:00.000Z"))).toBeNull();
  });

  it("migrates post-drum batches off equipment and drops rotation checks", () => {
    const oldState = createInitialState();
    oldState.batches = oldState.batches.map((batch) =>
      batch.id === "B-1042" ? { ...batch, drumId: "D-08" } : batch,
    );
    oldState.drums = oldState.drums.map((drum) =>
      drum.id === "D-08" ? { ...drum, currentBatchId: "B-1042", status: "running" } : drum,
    );
    oldState.checks.push({ ...oldState.checks[0]!, id: "legacy-1042", batchId: "B-1042" });
    const migrated = migrateProductionState(oldState);
    expect(migrated.batches.find((batch) => batch.id === "B-1042")?.drumId).toBeNull();
    expect(migrated.checks.some((check) => check.batchId === "B-1042")).toBe(false);
    expect(migrated.drums.find((drum) => drum.id === "D-08")?.currentBatchId).not.toBe("B-1042");
  });

  it("keeps reset seed data deterministic", () => {
    const first = createInitialState();
    const second = createInitialState();
    expect(first.batches).toEqual(second.batches);
    expect(first.drums).toEqual(second.drums);
    expect(first.checks).toEqual(second.checks);
    expect(first.selectedOperatorId).toBe("op-1");
  });

  it("makes uncovered and covered scenarios immediately distinguishable", () => {
    const uncovered = loadDemoScenario("uncovered");
    const covered = loadDemoScenario("covered");
    const unassignedOperator = uncovered.people.find((person) => person.id === "op-2");
    const coveredOperator = covered.people.find((person) => person.id === "op-2");
    expect(unassignedOperator?.available).toBe(false);
    expect(unassignedOperator?.coverPersonId).toBeNull();
    expect(coveredOperator?.coverPersonId).toBe("op-3");
    expect(uncovered.alerts.find((alert) => alert.batchId === "B-1032")?.message).toBe(
      "Responsible operator unavailable — no cover assigned",
    );
    expect(covered.alerts.find((alert) => alert.batchId === "B-1032")?.recipientId).toBe("op-3");
  });

  it("loads the stuck-handover and shift-change scenarios", () => {
    const handover = loadDemoScenario("handover");
    const shift = loadDemoScenario("shift");
    expect(handover.now).toBe(handover.handovers[0]!.requestedAt + 70 * 60_000);
    expect(shiftAt(shift.now)).toBe("B");
    expect(shift.selectedOperatorId).toBe("op-5");
    expect(shift.shiftNotes[0]?.shift).toBe("A");
  });
});
