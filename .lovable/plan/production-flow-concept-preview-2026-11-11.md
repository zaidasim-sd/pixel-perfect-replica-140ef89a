# Production Flow concept preview

## Goal
Build the uploaded brief as a complete, private operations concept preview using fictional data only. No equipment links, external messaging, authentication, backend, or production advice.

## Experience
- Replace the template home screen with an operations overview and a consistent app shell, concept banner, navigation, simulated clock, global search, role selection, notifications, and scenario controls.
- Deliver Overview, Drum Floor, Batches and batch detail, Handovers, Shift & Coverage, Insights, Operator View, and Settings as working screens.
- Seed 16 fictional drums, batches, staff, checks, alerts, handovers, and historical insight data.
- Use one typed shared client-side state, persisted locally, with reset-to-seed behavior and a simulated clock driving timers and deterministic escalations.
- Make operational actions update all related screens and audit events, including check completion, issues, reassignment, coverage, acknowledgements, handovers, stage progression, and shift notes.
- Provide four interactive demo scenarios that exercise the same state/actions as the normal app.
- Apply the requested light industrial visual system and ensure desktop, tablet, and mobile usability.

## Technical approach
- Preserve the existing TanStack Start/Router foundation and implement the requested routes with its file-based routing; do not introduce a second router.
- Use existing UI dependencies and semantic CSS tokens; use Recharts for the requested insight charts.
- Keep all business rules and seeded illustrative data in browser-safe modules; store no private or real factory data.
- Add focused tests for key clock/escalation and coverage rules, then verify the live preview, routes, interactions, and build diagnostics.
