You are a focused subagent reviewer for a single holistic investigation batch.

Repository root: /home/tom/Projects/c2i_forum
Blind packet: /home/tom/Projects/c2i_forum/.desloppify/review_packet_blind.json
Batch index: 17
Batch name: design_coherence
Batch rationale: design_coherence review

REVIEWER PERSONA: Pragmatist
Attention bias: Simplicity over cleverness and unnecessary ceremony
Key question: Would a new team member understand this in 30 seconds?

The persona biases where you spend attention, not the scoring rules. Apply the same evidence and confidence thresholds as every other batch.
DIMENSION TO EVALUATE:

## design_coherence
Are structural design decisions sound — functions focused, abstractions earned, patterns consistent?
Look for:
- Functions doing too many things — multiple distinct responsibilities in one body
- Parameter lists that should be config/context objects — many related params passed together
- Files accumulating issues across many dimensions — likely mixing unrelated concerns
- Deep nesting that could be flattened with early returns or extraction
- Repeated structural patterns that should be data-driven
Skip:
- Functions that are long but have a single coherent responsibility
- Parameter lists where grouping would obscure meaning — do NOT recommend config/context objects or dependency injection wrappers just to reduce parameter count; only group when the grouping has independent semantic meaning
- Files that are large because their domain is genuinely complex, not because they mix concerns
- Nesting that is inherent to the problem (e.g., recursive tree processing)
- Do NOT recommend extracting callable parameters or injecting dependencies for 'testability' — direct function calls are simpler and preferred unless there is a concrete decoupling need

YOUR TASK: Read the code for this batch's dimension. Judge how well the codebase serves a developer from that perspective. The dimension rubric above defines what good looks like. Cite specific observations that explain your judgment.

Mechanical scan evidence — navigation aid, not scoring evidence:
The blind packet contains `holistic_context.scan_evidence` with aggregated signals from all mechanical detectors — including complexity hotspots, error hotspots, signal density index, boundary violations, and systemic patterns. Use these as starting points for where to look beyond the seed files.

Mechanical concern signals — investigate and adjudicate:
Overview (56 signals):
  duplication_design: 29 — .agents/skills/install-anti-slop/assets/anti-slop/rules/no-chained-type-assertions.ts, .agents/skills/install-anti-slop/assets/anti-slop/rules/no-known-value-widening.ts, ...
  design_concern: 21 — apps/native/components/sign-up.tsx, apps/server/src/server/app.ts, ...
  mixed_responsibilities: 4 — .agents/skills/install-anti-slop/assets/anti-slop/shared/dictionary-types.ts, apps/native/components/sign-in.tsx, ...
  systemic_smell: 2 — apps/server/src/index.ts, apps/server/src/server/abuse-protection.ts

For each concern, read the source code and report your verdict in issues[]:
  - Confirm → full issue object with concern_verdict: "confirmed"
  - Dismiss → minimal object: {concern_verdict: "dismissed", concern_fingerprint: "<hash>"}
    (only these 2 fields required — add optional reasoning/concern_type/concern_file)
  - Unsure → skip it (will be re-evaluated next review)

  - [design_concern] apps/native/components/sign-up.tsx
    summary: Design signals from orphaned, smells
    question: Is this file truly dead, or is it used via a non-import mechanism (dynamic import, CLI entry point, plugin)?
    evidence: Flagged by: orphaned, smells
    evidence: [orphaned] Orphaned file (183 LOC): zero importers, not an entry point
    fingerprint: 5a26be2f35c75174
  - [design_concern] apps/server/src/server/app.ts
    summary: Design signals from smells
    question: Review the flagged patterns — are they design problems that need addressing, or acceptable given the file's role?
    evidence: Flagged by: smells
    evidence: [smells] 2x Hardcoded URL in source code
    fingerprint: 970c83fddea76d95
  - [design_concern] apps/server/src/server/image-service.ts
    summary: Design signals from smells, structural
    question: Review the flagged patterns — are they design problems that need addressing, or acceptable given the file's role?
    evidence: Flagged by: smells, structural
    evidence: File size: 805 lines
    fingerprint: 016ced9b5fa185a4
  - [design_concern] apps/server/src/server/ticket-discussion-service.ts
    summary: Design signals from smells, structural
    question: Review the flagged patterns — are they design problems that need addressing, or acceptable given the file's role?
    evidence: Flagged by: smells, structural
    evidence: File size: 557 lines
    fingerprint: c477cef08f01424d
  - [design_concern] apps/web/src/features/admin/category-management.tsx
    summary: Design signals from structural
    question: Review the flagged patterns — are they design problems that need addressing, or acceptable given the file's role?
    evidence: Flagged by: structural
    evidence: File size: 306 lines
    fingerprint: 26c563b29befac3e
  - [design_concern] apps/web/src/features/dashboard/dashboard-workspace.tsx
    summary: Design signals from orphaned, smells
    question: Is this file truly dead, or is it used via a non-import mechanism (dynamic import, CLI entry point, plugin)?
    evidence: Flagged by: orphaned, smells
    evidence: [orphaned] Orphaned file (208 LOC): zero importers, not an entry point
    fingerprint: 38e691872a2f8acf
  - [design_concern] apps/web/src/features/dashboard/use-notification-stream.ts
    summary: Design signals from smells
    question: Review the flagged patterns — are they design problems that need addressing, or acceptable given the file's role?
    evidence: Flagged by: smells
    evidence: [smells] 1x console.error without throw/return
    fingerprint: 0c4b6cd3f37f8f64
  - [design_concern] apps/web/src/features/dashboard/use-ticket-workspace.ts
    summary: Design signals from smells, structural
    question: Review the flagged patterns — are they design problems that need addressing, or acceptable given the file's role?
    evidence: Flagged by: smells, structural
    evidence: File size: 545 lines
    fingerprint: fc4fdfb8b81eb90a
  - [design_concern] apps/web/src/lib/auth-client.ts
    summary: Design signals from orphaned, smells
    question: Is this file truly dead, or is it used via a non-import mechanism (dynamic import, CLI entry point, plugin)?
    evidence: Flagged by: orphaned, smells
    evidence: [orphaned] Orphaned file (50 LOC): zero importers, not an entry point
    fingerprint: 11b03b64f9a98e78
  - [design_concern] apps/web/src/lib/i18n-core.ts
    summary: Design signals from structural
    question: Review the flagged patterns — are they design problems that need addressing, or acceptable given the file's role?
    evidence: Flagged by: structural
    evidence: File size: 515 lines
    fingerprint: d8747a36c569a0bc
  - [design_concern] apps/web/src/routeTree.gen.ts
    summary: Design signals from smells
    question: Review the flagged patterns — are they design problems that need addressing, or acceptable given the file's role?
    evidence: Flagged by: smells
    evidence: [smells] 1x @ts-nocheck disables all type checking
    fingerprint: a42faff4391b8b16
  - [design_concern] apps/web/src/shared/components/hud/BorderGlow.tsx
    summary: Design signals from orphaned, smells
    question: Is this file truly dead, or is it used via a non-import mechanism (dynamic import, CLI entry point, plugin)?
    evidence: Flagged by: orphaned, smells
    evidence: [orphaned] Orphaned file (220 LOC): zero importers, not an entry point
    fingerprint: 6f3b3815f390ca3c
  - [design_concern] apps/web/src/shared/components/hud/hud-cursor.tsx
    summary: Design signals from orphaned, smells
    question: Is this file truly dead, or is it used via a non-import mechanism (dynamic import, CLI entry point, plugin)?
    evidence: Flagged by: orphaned, smells
    evidence: [orphaned] Orphaned file (142 LOC): zero importers, not an entry point
    fingerprint: 195f05ff64413f15
  - [design_concern] apps/web/src/shared/components/layout/header.tsx
    summary: Design signals from orphaned, smells
    question: Is this file truly dead, or is it used via a non-import mechanism (dynamic import, CLI entry point, plugin)?
    evidence: Flagged by: orphaned, smells
    evidence: [orphaned] Orphaned file (101 LOC): zero importers, not an entry point
    fingerprint: d88a2afa76d15384
  - [design_concern] apps/web/src/shared/components/layout/sidebar.tsx
    summary: Design signals from orphaned, structural
    question: Is this file truly dead, or is it used via a non-import mechanism (dynamic import, CLI entry point, plugin)?
    evidence: Flagged by: orphaned, structural
    evidence: File size: 320 lines
    fingerprint: b82a9221fedae076
  - [design_concern] playwright.config.ts
    summary: Design signals from orphaned, smells
    question: Is this file truly dead, or is it used via a non-import mechanism (dynamic import, CLI entry point, plugin)?
    evidence: Flagged by: orphaned, smells
    evidence: [orphaned] Orphaned file (74 LOC): zero importers, not an entry point
    fingerprint: 2298e0e1ce69ece6
  - [design_concern] scripts/generate-web-vitals.ts
    summary: Design signals from smells
    question: Review the flagged patterns — are they design problems that need addressing, or acceptable given the file's role?
    evidence: Flagged by: smells
    evidence: [smells] 1x console.error without throw/return
    fingerprint: 8e1b9c203fac4d25
  - [design_concern] scripts/lighthouse.ts
    summary: Design signals from smells
    question: Review the flagged patterns — are they design problems that need addressing, or acceptable given the file's role?
    evidence: Flagged by: smells
    evidence: [smells] 1x Hardcoded URL in source code
    fingerprint: 63f831c7c3f4f7d9
  - [design_concern] scripts/run-e2e.ts
    summary: Design signals from smells
    question: Review the flagged patterns — are they design problems that need addressing, or acceptable given the file's role?
    evidence: Flagged by: smells
    evidence: [smells] 3x Hardcoded URL in source code
    fingerprint: 476ba8b614e2e3dd
  - [design_concern] scripts/setup.ts
    summary: Design signals from smells
    question: Review the flagged patterns — are they design problems that need addressing, or acceptable given the file's role?
    evidence: Flagged by: smells
    evidence: [smells] 1x Async functions without await
    fingerprint: d0ed387cadf335e0
  - [design_concern] scripts/stress.ts
    summary: Design signals from smells
    question: Review the flagged patterns — are they design problems that need addressing, or acceptable given the file's role?
    evidence: Flagged by: smells
    evidence: [smells] 4x Hardcoded URL in source code
    fingerprint: 77b3eacd8740a513
  - [duplication_design] .agents/skills/install-anti-slop/assets/anti-slop/rules/no-chained-type-assertions.ts
    summary: Duplication pattern — assess if extraction is warranted
    question: Is the duplication worth extracting into a shared utility, or is it intentional variation?
    evidence: Flagged by: dupes
    evidence: [dupes] Exact dupe: isOutermostAssertionInChain (.agents/skills/install-anti-slop/assets/anti-slop/rules/no-chained-type-assertions.ts:27) <-> isOutermostAssertionInChain (tools/oxlint/anti-slop/rules/no-chained-type-assertions.ts:27) [100%]
    fingerprint: a074a28d63a8f18e
  - [duplication_design] .agents/skills/install-anti-slop/assets/anti-slop/rules/no-known-value-widening.ts
    summary: Duplication pattern — assess if extraction is warranted
    question: Is the duplication worth extracting into a shared utility, or is it intentional variation?
    evidence: Flagged by: dupes, smells
    evidence: [smells] 1x High cyclomatic complexity (>15 branches)
    fingerprint: 45a29ed9abcbd828
  - [duplication_design] .agents/skills/install-anti-slop/assets/anti-slop/rules/no-module-mocking.ts
    summary: Duplication pattern — assess if extraction is warranted
    question: Is the duplication worth extracting into a shared utility, or is it intentional variation?
    evidence: Flagged by: dupes
    evidence: [dupes] Exact dupe: moduleMockCall (.agents/skills/install-anti-slop/assets/anti-slop/rules/no-module-mocking.ts:51) <-> moduleMockCall (tools/oxlint/anti-slop/rules/no-module-mocking.ts:53) [100%]
    fingerprint: fc3676edbc7e1b67
  - [duplication_design] .agents/skills/install-anti-slop/assets/anti-slop/rules/no-object-parameters.ts
    summary: Duplication pattern — assess if extraction is warranted
    question: Is the duplication worth extracting into a shared utility, or is it intentional variation?
    evidence: Flagged by: dupes, signature
    evidence: [signature] 'parameterName' has 2 different signatures across 4 files
    fingerprint: 50b8d3775aa4554b
  - [duplication_design] .agents/skills/install-anti-slop/assets/anti-slop/rules/no-runtime-typeof.ts
    summary: Duplication pattern — assess if extraction is warranted
    question: Is the duplication worth extracting into a shared utility, or is it intentional variation?
    evidence: Flagged by: dupes
    evidence: [dupes] Exact dupe: isInsideTypeGuard (.agents/skills/install-anti-slop/assets/anti-slop/rules/no-runtime-typeof.ts:15) <-> isInsideTypeGuard (tools/oxlint/anti-slop/rules/no-runtime-typeof.ts:15) [100%]
    fingerprint: 16cffdc16a8f2259
  - [duplication_design] .agents/skills/install-anti-slop/assets/anti-slop/rules/no-unknown-parameters.ts
    summary: Duplication pattern — assess if extraction is warranted
    question: Is the duplication worth extracting into a shared utility, or is it intentional variation?
    evidence: Flagged by: dupes
    evidence: [dupes] Exact dupe: parameterName (.agents/skills/install-anti-slop/assets/anti-slop/rules/no-unknown-parameters.ts:27) <-> parameterName (tools/oxlint/anti-slop/rules/no-unknown-parameters.ts:27) [100%]
    fingerprint: f258d7d1fe3f6575
  - [duplication_design] .agents/skills/install-anti-slop/assets/anti-slop/rules/no-unknown-returns.ts
    summary: Duplication pattern — assess if extraction is warranted
    question: Is the duplication worth extracting into a shared utility, or is it intentional variation?
    evidence: Flagged by: dupes
    evidence: [dupes] Exact dupe: checkReturnType (.agents/skills/install-anti-slop/assets/anti-slop/rules/no-unknown-returns.ts:78) <-> checkReturnType (tools/oxlint/anti-slop/rules/no-unknown-returns.ts:76) [100%]
    fingerprint: 0b6230120e4234c4
  - [duplication_design] .agents/skills/install-anti-slop/assets/anti-slop/rules/no-unknown-type-aliases.ts
    summary: Duplication pattern — assess if extraction is warranted
    question: Is the duplication worth extracting into a shared utility, or is it intentional variation?
    evidence: Flagged by: dupes
    evidence: [dupes] Exact dupe: resolvesToUnknown (.agents/skills/install-anti-slop/assets/anti-slop/rules/no-unknown-type-aliases.ts:31) <-> resolvesToUnknown (tools/oxlint/anti-slop/rules/no-unknown-type-aliases.ts:31) [100%]
    fingerprint: b01caa66f2060013
  - [duplication_design] .agents/skills/install-anti-slop/assets/anti-slop/rules/no-unsafe-dictionary-type.ts
    summary: Duplication pattern — assess if extraction is warranted
    question: Is the duplication worth extracting into a shared utility, or is it intentional variation?
    evidence: Flagged by: dupes
    evidence: [dupes] Exact dupe: shouldReportType (.agents/skills/install-anti-slop/assets/anti-slop/rules/no-unsafe-dictionary-type.ts:75) <-> shouldReportType (tools/oxlint/anti-slop/rules/no-unsafe-dictionary-type.ts:75) [100%]
    fingerprint: c50e38c51db4a78d
  (+26 more — use `desloppify show <detector> --no-budget` to explore)

RELEVANT FINDINGS — explore with CLI:
These detectors found patterns related to this dimension. Explore the findings,
then read the actual source code.

  desloppify show boilerplate_duplication --no-budget      # 27 findings
  desloppify show dupes --no-budget      # 43 findings
  desloppify show orphaned --no-budget      # 12 findings
  desloppify show signature --no-budget      # 1 findings
  desloppify show smells --no-budget      # 82 findings
  desloppify show structural --no-budget      # 8 findings

Report actionable issues in issues[]. Use concern_verdict and concern_fingerprint
for findings you want to confirm or dismiss.

Phase 1 — Observe:
1. Read the blind packet's `system_prompt` — scoring rules and calibration.
2. Study the dimension rubric (description, look_for, skip).
3. Review the existing characteristics list — which are settled? Which are positive? What needs updating?
4. Explore the codebase freely. Use scan evidence, historical issues, and mechanical findings as navigation aids.
5. Adjudicate mechanical concern signals (confirm/dismiss with fingerprint).
6. Augment the characteristics list via context_updates: positive patterns (positive: true), neutral characteristics, design insights.
7. Collect defects for issues[].
8. Respect scope controls: exclude files/directories marked by `exclude`, `suppress`, or non-production zone overrides.
9. Output a Phase 1 summary: list ALL characteristics for this dimension (existing + new, mark [+] for positive) and all defects collected. This is your consolidated reference for Phase 2.

Phase 2 — Judge (after Phase 1 is complete):
10. Keep issues and scoring scoped to this batch's dimension.
11. Return 0-10 issues for this batch (empty array allowed).
12. For design_coherence, use evidence from `holistic_context.scan_evidence.signal_density` — files where multiple mechanical detectors fired. Investigate what design change would address multiple signals simultaneously. Check `scan_evidence.complexity_hotspots` for files with high responsibility cluster counts.
13. Workflow integrity checks: when reviewing orchestration/queue/review flows,
14. xplicitly look for loop-prone patterns and blind spots:
15. - repeated stale/reopen churn without clear exit criteria or gating,
16. - packet/batch data being generated but dropped before prompt execution,
17. - ranking/triage logic that can starve target-improving work,
18. - reruns happening before existing open review work is drained.
19. If found, propose concrete guardrails and where to implement them.
20. Complete `dimension_judgment`: write dimension_character (synthesizing characteristics and defects) then score_rationale. Set the score LAST.
21. Output context_updates with your Phase 1 observations. Use `add` with a clear header (5-10 words) and description (1-3 sentences focused on WHY, not WHAT). Positive patterns get `positive: true`. New insights can be `settled: true` when confident. Use `settle` to promote existing unsettled insights. Use `remove` for insights no longer true. Omit context_updates if no changes.
22. Do not edit repository files.
23. Return ONLY valid JSON, no markdown fences.

Scope enums:
- impact_scope: "local" | "module" | "subsystem" | "codebase"
- fix_scope: "single_edit" | "multi_file_refactor" | "architectural_change"

Output schema:
{
  "batch": "design_coherence",
  "batch_index": 17,
  "assessments": {"<dimension>": <0-100 with one decimal place>},
  "dimension_notes": {
    "<dimension>": {
      "evidence": ["specific code observations"],
      "impact_scope": "local|module|subsystem|codebase",
      "fix_scope": "single_edit|multi_file_refactor|architectural_change",
      "confidence": "high|medium|low",
      "issues_preventing_higher_score": "required when score >85.0",
      "sub_axes": {"abstraction_leverage": 0-100, "indirection_cost": 0-100, "interface_honesty": 0-100, "delegation_density": 0-100, "definition_directness": 0-100, "type_discipline": 0-100}  // required for abstraction_fitness when evidence supports it; all one decimal place
    }
  },
  "dimension_judgment": {
    "<dimension>": {
      "dimension_character": "2-3 sentences characterizing the overall nature of this dimension, synthesizing both positive characteristics and defects",
      "score_rationale": "2-3 sentences explaining the score, referencing global anchors"
    }  // required for every assessed dimension; do not omit
  },
  "issues": [{
    "dimension": "<dimension>",
    "identifier": "short_id",
    "summary": "one-line defect summary",
    "related_files": ["relative/path.py"],
    "evidence": ["specific code observation"],
    "suggestion": "concrete fix recommendation",
    "confidence": "high|medium|low",
    "impact_scope": "local|module|subsystem|codebase",
    "fix_scope": "single_edit|multi_file_refactor|architectural_change",
    "root_cause_cluster": "optional_cluster_name_when_supported_by_history",
    "concern_verdict": "confirmed|dismissed  // for concern signals only",
    "concern_fingerprint": "abc123  // required when dismissed; copy from signal fingerprint",
    "reasoning": "why dismissed  // optional, for dismissed only"
  }],
  "retrospective": {
    "root_causes": ["optional: concise root-cause hypotheses"],
    "likely_symptoms": ["optional: identifiers that look symptom-level"],
    "possible_false_positives": ["optional: prior concept keys likely mis-scoped"]
  },
  "context_updates": {
    "<dimension>": {
      "add": [{"header": "short label", "description": "why this is the way it is", "settled": true|false, "positive": true|false}],
      "remove": ["header of insight to remove"],
      "settle": ["header of insight to mark as settled"],
      "unsettle": ["header of insight to unsettle"]
    }  // omit context_updates entirely if no changes
  }
}

// context_updates example:
{
  "naming_quality": {
    "add": [
      {
        "header": "Short utility names in base/file_paths.py",
        "description": "rel(), loc() are deliberately terse \u2014 high-frequency helpers where brevity aids readability at call sites. Full names would add noise without improving clarity.",
        "settled": true,
        "positive": true
      }
    ],
    "settle": [
      "Snake case convention"
    ]
  }
}
