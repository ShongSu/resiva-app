# Resiva — Product Requirements Document

- **Project:** Resiva
- **Tagline:** Every Day Counts.
- **Product descriptor:** Residency & Travel Tracker
- **Version:** 1.0 — Initial requirements baseline
- **Date:** December 21, 2026
- **Audience:** Product owner, AI-DLC agents, software engineers and testers
- **Target market:** Canada, with future jurisdiction expansion
- **Target platforms:** Responsive Web / PWA, iOS and Android
- **Languages:** English (en-CA) and Simplified Chinese (zh-Hans)
- **Status:** Proposed MVP baseline for product-owner confirmation

## 1. Product vision

Resiva helps individuals and families maintain a durable, private travel and residency history and understand how past and planned travel affects Canadian permanent residency and citizenship physical-presence requirements.

A person managing their own PR renewal or their parents' residency obligations should not have to reconstruct several years of travel from passports, emails and spreadsheets every time an application is due. Resiva creates a reusable record, calculates policy-specific day counts, identifies incomplete information, and supports informed travel planning. It is an independent planning tool, not a government service or an immigration adviser.

**Primary value proposition:** Record a trip once, calculate residency indicators for every relevant family member, and retain the history on the user's own device.

### 1.1 Goals

- Make a five-year travel history easy to enter, maintain, verify and export.
- Support multiple family-member profiles in one installation without repeated entry of shared trips.
- Calculate Canadian PR residency and adult citizenship physical presence using separate, sourced, testable rules.
- Model future trips without changing the factual historical record.
- Offer the same core experience in an installable web application and future native store distributions.
- Work offline after installation/initial load; do not require a user account, backend, subscription, location permission or cloud storage for MVP.
- Make estimates transparent, especially when history is missing or eligibility is uncertain.

### 1.2 Non-goals

- File applications with IRCC, issue an official determination, replace government calculators or provide legal advice.
- Automatically assert that a person has met all eligibility or admissibility requirements.
- Collect passport numbers, SINs, immigration document scans, precise GPS or email credentials in MVP.
- Build an immigration case-management CRM, paid subscription platform, backend or general travel booking application in MVP.
- Implement an OAS eligibility calculator, tax-residency engine or multiple jurisdictions in MVP.
- Guarantee that the product name, domain, store identity or trademarks are available. Target domain: resiva.app; ownership must be verified before configuring production identities.

## 2. Users and scenarios

| Persona | Scenario | Success |
|---|---|---|
| Canadian PR | Renew a PR card after several years of travel | Retrieve a complete absence ledger and understand the 730-day requirement |
| New Canadian PR | Plan visits abroad in the first five years | See accumulated days, days remaining and whether the threshold is still attainable |
| Adult citizenship applicant | Combine PR and eligible pre-PR history | Understand weighted physical presence and estimated date of meeting the presence threshold |
| Adult child managing parents' records | Maintain separate residency histories for both parents | Enter common family trips once and see independent counts |
| Privacy-conscious user | Use a phone or browser without signup | Manage, export and restore data entirely on-device |
| Family traveller | Assess a planned long trip before booking | Compare projected metrics with an otherwise identical no-trip scenario |

A family member profile represents the person being tracked, not an authenticated user. A user must have permission to maintain another adult's travel information; local profiles do not imply shared accounts.

## 3. Scope and release strategy

P0 means required for the first public Web/PWA MVP. P1 means required for the subsequent mobile release or a clearly scheduled follow-up. P2 means future capability requiring additional design and approval.

| Capability | Priority | Delivery boundary |
|---|---|---|
| Responsive web and installable PWA | P0 | First release |
| Local database, backup, restore, offline operation | P0 | No backend |
| Profiles and shared family trips | P0 | No account or remote sharing |
| Manual travel history and CSV import | P0 | Preview and confirm before changes |
| PR residency and adult citizenship physical presence | P0 | Rule version, uncertainty states and breakdown |
| PR/identity status timeline, basic document expiry fields | P0 | Optional non-identifying metadata only |
| Historical calendar, dashboard, trip simulation | P0 | Explicit assumption and date |
| JSON backup, CSV report, printable report/PDF via print | P0 | Local generation |
| English and Simplified Chinese | P0 | All core flows |
| Capacitor mobile packaging, native SQLite, device-level reminders and biometric lock | P1 | Native release milestone |
| OAS residence evidence journal, Super Visa admission tracking | P1 | Separate domain rules and source verification |
| Cloud account, encrypted sync, permissioned remote sharing | P2 | Opt-in; privacy and cost review |
| CBSA report import, email or document extraction, opt-in GPS | P2 | Human verification required |
| In-app purchases, subscriptions, consultant portal and other countries | P2 | Separate business requirements |

Mobile-ready architecture is P0; Apple App Store and Google Play distribution are P1, not blockers for launching the web MVP. Preserve a common application, test suite and data-export schema. Release native apps only after meeting their platform policies and validating native storage and migration.

## 4. Core experience

### 4.1 Information architecture

- **Overview:** Person selector, PR and citizenship indicators, calculation date, date-window summary, warnings, document expiry and quick add.
- **Family:** List, create, edit and archive each person's profile, timeline and recording coverage.
- **Travel:** Chronological table/list, filters by person/date/country/status, calendar heatmap, import and edit.
- **Planner:** Add one or more hypothetical trips; compare affected people's results at chosen future dates.
- **Reports:** Choose person, date range and policy context; review local export.
- **Settings:** Language, privacy, backup/restore, local data recovery/reset, policy sources, install guidance, accessibility and about.

On desktop use a sidebar and spacious tables; on mobile use a bottom navigation for the primary tasks, adaptive lists and full-width forms. The product should be usable without relying on charts or colour alone.

### 4.2 Primary user journey

1. Open the web app; choose language and view a short privacy explanation.
2. Create a person with nickname and base country (Canada for supported rules).
3. Record PR grant date and, if relevant, prior eligible status intervals.
4. Specify the earliest verified coverage date, initial known whereabouts and actual travel entries.
5. Review data gaps and confirm a continuous covered period; incomplete periods remain unknown.
6. Review personal dashboard and a day-count explanation.
7. Add a future trip or a historical family trip.
8. Export a report and make a backup; no registration is required.

Onboarding can be deferred, and sample/demo records must not contaminate real records.

## 5. Functional requirements and acceptance criteria

Requirements use stable IDs for traceability. All P0 items require automated domain tests or an equivalent documented acceptance test.

| ID | Priority | Requirement | Acceptance criteria |
|---|---|---|---|
| FR-001 | P0 | Start without login. | Given a new installation, a user creates a local profile and calculates results without signup or API calls containing personal data. |
| FR-002 | P0 | Create, edit, archive and delete profiles. | Each profile's results are independent; archive hides it by default; deletion is explicitly confirmed and removes associated local records per the stated policy. |
| FR-003 | P0 | Capture dated immigration status intervals, including PR grant date and optional eligible temporary/protected-person periods. | Reject impossible or conflicting active status dates; permit unknown gaps; editing recomputes affected results. |
| FR-004 | P0 | Capture a person's verified travel-history coverage intervals, initial country and known gaps. | Unconfirmed or incomplete dates are shown as unknown, not presumed to be days in Canada. |
| FR-005 | P0 | Add actual Canada departure/return dates, destinations and purpose. | Save valid ISO calendar dates; allow same-day travel and an ongoing trip with no return date; reject return before departure and impossible overlaps. |
| FR-006 | P0 | Record shared trips for selected family members. | One operation creates linked per-person participation; edits can target one participant or all with preview; unrelated members remain unchanged. |
| FR-007 | P0 | Edit/delete travel entries with conflict checks. | Results recompute immediately; duplicate and overlapping records are surfaced with a resolution path; interrupted updates do not leave partial family records. |
| FR-008 | P0 | Review actual, planned and ongoing trips with search and chronological filters. | Actual and projected records are visually distinct; planned trips never change historical counts unless explicitly marked actual and confirmed. |
| FR-009 | P0 | Compute PR residency per the applicable assessment period. | Results distinguish first-five-year feasibility from mature rolling-window assessment; show date range, physical days, confirmed/claimed exceptions and uncertainty. |
| FR-010 | P0 | Compute adult citizenship physical presence. | PR and eligible pre-PR presence are separated, half-day credit capped and signing day excluded; pending statuses and excluded periods are handled per verified rule. |
| FR-011 | P0 | Render a readable rule explanation. | Users can inspect counted/excluded days, unknown intervals, applicable policy, source URL, rule version, estimation date and calculation assumptions. |
| FR-012 | P0 | Offer a chronological residency calendar with statuses. | In Canada, full-day absence, unknown and projected states are distinguishable by label/pattern as well as colour; filtered views match rule totals where applicable. |
| FR-013 | P0 | Simulate a trip across one or more people. | Compare baseline vs proposed travel using date-specific rolling windows; never subtract trip duration from a fixed current total; changing a scenario never changes actual data. |
| FR-014 | P0 | Project presence milestones, missing days and next possible threshold date. | Show assumptions and bounded search horizon; when data is incomplete or a date cannot be computed, return unknown rather than a fabricated date. |
| FR-015 | P0 | Show advanced first-period reachability and projected PR rolling-window warnings. | Show projected earliest threshold date and, where computable, a conditional return-by date; never present these as guaranteed safe travel. |
| FR-016 | P0 | Store optional card/passport expiry dates and in-app alerts. | Display upcoming and past expiry dates independently of PR status; no identifying numbers required. Alerts work on opening the app. |
| FR-017 | P0 | Export a user-selected trip ledger and calculation report. | CSV and print-ready report can be generated offline, include exact date range, source version and warnings, and correctly escape fields; support English/Chinese characters. |
| FR-018 | P0 | Export complete versioned JSON backup. | Restore the entire local household, profiles, facts, scenarios and user settings on another supported installation; warn users that unencrypted exports contain sensitive records. |
| FR-019 | P0 | Preview and validate restore or CSV import before committing. | Show counts/errors, normalize dates, detect conflicts and allow cancel without mutations; import is transactional; preserve a pre-restore recovery option. |
| FR-020 | P0 | Provide full English/Simplified Chinese localization. | All visible content and validation messages in supported flows use the selected language; canonical stored calendar dates are locale-independent. |
| FR-021 | P0 | Install/launch PWA and retain access offline after initial caching. | A supported device can install or add to home screen and complete core CRUD, calculations and exports in airplane mode; provide fallback installation guidance. |
| FR-022 | P0 | Provide local data and privacy controls. | Explain browser-data eviction risk; expose backup reminders, export and explicit reset; no hidden transmission of travel or status data. |
| FR-023 | P0 | Display policy version and links to independent official resources. | Every calculation identifies its rule source/version and distinguishes unsupported situations from assessed results; offline copies include review date. |
| FR-024 | P1 | Package mobile apps using a shared web application. | iOS and Android pass core feature parity and offline tests, use a native storage adapter, and support export/recovery from MVP JSON backups. |
| FR-025 | P1 | Native reminders and optional biometric/device authentication lock. | Local notifications and lock are tested on supported devices; denied permissions do not prevent core use. |
| FR-026 | P1 | Maintain OAS residence evidence periods and Super Visa admission history. | No automatic eligibility claim; use separate rules, verified admission dates and evidence classifications after domain review. |

### 5.1 Detailed profile requirements

Required: stable internal ID, display name, base country, and relevant tracking start date. A rule requiring a PR date must not run a definitive result if that date is missing. Optional: birth date (only if a supported rule actually needs it), preferred display colour, nationality, status timeline, relevant card expiry and notes. Do not require real names, document IDs or photos.

### 5.2 Detailed travel requirements

An actual Canada absence is a record of crossing Canada's border: departure is the local Canadian calendar date on which the person left Canada; return is the local Canadian calendar date on which they re-entered. Destination countries may contain multiple stops. Flight booking dates, flight departure from a foreign country and time-zone-converted timestamps are not substitutes for Canadian crossing dates.

Support multiple destinations and personal notes; optional purpose such as vacation, work, family or study. A trip spanning several countries without re-entry into Canada is one continuous Canada absence with optional destination segments. Same-day boundary events are retained. A person may have multiple non-overlapping trips; reject or reconcile competing facts. A planned trip requires expected departure and return, is stored separately from actual facts, and can be converted to actual only with explicit confirmation of both dates.

For ongoing actual trips, classify completed full days abroad through the evaluation cutoff. Treat the incomplete current date conservatively and expose the cutoff. For records with uncertain dates, mark incomplete and request clarification rather than silently inventing dates.

### 5.3 Import and reports

CSV template: profile_external_id or uniquely selected profile, departure_date, return_date (blank only for an explicitly ongoing trip), destination_codes, purpose, notes, status. Provide sample/template download and row-level validation. Formula-prefix CSV cells must be neutralized to reduce spreadsheet-injection risk. No document upload, OCR or email integration in MVP.

The human-readable report combines profile nickname, assessment date, rule/window, total observed physical presence, applicable credits, missing information, historical absences (including same-day trips where required), assumptions and source references. Report factual ledger separately from rule-specific presentation. Do not represent it as an official IRCC application form or guaranteed proof.

## 6. Domain and policy rules

### 6.1 General counting contract

- Calendar days, not milliseconds or UTC-midnight arithmetic, are the unit of calculation. Use date-only ISO 8601 fields; all calendar additions/subtractions must handle leap days and month-end behaviour consistently.
- Each rule defines its own assessment date and closed/half-open window. Never share a generic "last 1,825 days" window; use calendar-year boundaries. Explicitly resolve anniversary/leap-day policy against official guidance and store it in each version.
- Normalize event histories into daily states: physically present, full day absent, unknown, or projected. Only credit legally eligible statuses/intervals under the selected rule. Deduplicate day contributions and clip to the rule's window.
- Source-confirmed departure and re-entry days are physical-presence days for PR/citizenship purposes, provided a qualifying immigration status applies; intervening full days abroad are absence days. A day trip and next-day return yield zero full-day absences, but raw records are never erased.
- Distinguish physical days, weighted citizenship credits, claimed PR exception credits, unknown days and excluded days. For citizenship, use integer half-day units internally to avoid fractional precision errors.
- A missing travel record does not prove Canada presence. A user may explicitly attest that the travel ledger is complete for a declared interval; keep the attestation as editable metadata.
- If an unsupported exception, uncertain status or incomplete interval could affect an answer, show "Incomplete / review required" with observed counts (and defensible bounds where possible), not a blanket "eligible" or "non-compliant" badge.
- Evaluation date is explicit. For historical "today" calculations, count only completed calendar days by default and show the cutoff to avoid falsely crediting unconfirmed activity. Rule-specific official assessment/export conventions must reconcile that conservative display with the selected assessment date.
- Calculations are deterministic from inputs + date + rule version. Derived values may be cached but must be recomputable and invalidated when relevant facts or rules change.

### 6.2 Canadian permanent resident residency obligation (CA_PR_RESIDENCY)

Official basis: IRPA section 28, IRCC Guide 5445, IMM 5444 instructions [S1–S3].

| Rule | Behaviour |
|---|---|
| BR-PR-01 | For a person who has held PR status for at least five years, evaluate qualifying days during the five-calendar-year period immediately preceding the selected examination/application date. Target: 730 days; no requirement that they be consecutive. |
| BR-PR-02 | For a person who has held PR status for less than five years, calculate accrued qualifying days since PR grant and assess whether reaching 730 days by the end of their initial five-year period remains possible, assuming specified future presence. Do not label a newly landed PR as non-compliant merely because fewer than 730 days have accrued. |
| BR-PR-03 | Recognize that certain time abroad may legally qualify, including eligible accompaniment of a Canadian citizen spouse/partner or parent, defined employment abroad, and eligible accompaniment of a qualifying employed PR. In MVP capture claimed category, date range, review/evidence note, and show a separate conditional estimate; do not automatically adjudicate qualification. |
| BR-PR-04 | Never count the same day twice or credit pre-PR physical presence toward the PR obligation. Day trips remain in raw history; PR application-oriented views can omit same-day travel as specified in IMM 5444. |
| BR-PR-05 | A PR card's expiry date is separate from the residency obligation and PR status. A below-threshold estimate or an expired card is not a declaration that a person has lost PR status. |
| BR-PR-06 | For shortfall / incomplete history / unsupported exceptions, explain what is missing and point to official resources. No automated humanitarian/compassionate determination. |

**PR cutoff implementation gate:** The exact inclusion/exclusion of the assessment date and anniversary endpoint must be specified in the technical design and verified against current IRCC examples/manual guidance before release, including leap-day grant dates. Do not reuse citizenship signing-day logic without validation. A dashboard may initially use the conservative completed-day convention stated above and label it clearly.

### 6.3 Canadian adult citizenship physical presence (CA_CITIZENSHIP_PRESENCE)

Official basis: IRCC adult citizenship eligibility, Physical Presence Calculator FAQ and CIT 0407 [S4–S6].

| Rule | Behaviour |
|---|---|
| BR-CIT-01 | Evaluate the five-calendar-year period preceding the application signing date. Exclude the signing date itself. |
| BR-CIT-02 | Credit one day per qualifying day physically in Canada as a PR; eligible authorized temporary-resident or protected-person presence before PR grant receives half a day, capped at a total of 365 days of credit. |
| BR-CIT-03 | Physical-presence threshold is 1,095 credited days, requiring at least 730 credited PR days under the ordinary rule. Keep PR and pre-PR categories separate. |
| BR-CIT-04 | Include recorded prior-status travel within the relevant eligibility period. Both departure and return dates count as physical presence where status qualifies; day trips are retained in citizenship-oriented reports even when absence count equals zero. |
| BR-CIT-05 | Exclude applicable incarceration, parole and probation periods and other non-qualifying time as prescribed by official guidance. Record relevant exclusion intervals separately; do not blanket-credit uncertain periods. |
| BR-CIT-06 | Special Crown-servant provisions and complicated status/exclusion exceptions require manual review; no automated judgment in MVP. Output does not evaluate tax filing, language, knowledge, prohibitions, age-specific pathways or all citizenship eligibility conditions. |
| BR-CIT-07 | Show a configurable application safety margin as a planning preference (default may be zero). Clearly distinguish margin from the statutory threshold and do not label an estimate an official eligibility approval. |

### 6.4 Deferred Canadian modules

- **OAS residence journal:** Track claimed residence periods, nature of residence, evidence and uncertainty separately from physical-presence data. OAS is not a simple days-in-Canada calculator: residence and presence have distinct legal meanings. Current basic residence criteria depend on whether the applicant lives in or outside Canada, among other conditions [S7–S8]. No automated decision on visitor/Super Visa residence credit, treaties, sponsorship, GIS or benefit amount without further analysis.
- **Super Visa:** Track exact authorized admission/extension dates from the actual entry record, separately from visa validity and physical residence. Do not infer a fixed permitted stay from visa expiry or citizenship.
- **Future jurisdictions:** Each requires a separate source-backed rule module, regulatory review, examples, version and explicit confidence boundary.

### 6.5 Trip projection and warnings

A projection clones factual history up to the evaluation cutoff, applies hypothetical future travel and a stated default future-location assumption (e.g., in Canada unless scheduled otherwise). It recalculates at each relevant evaluation date and accounts for historical qualifying days ageing out. Show baseline, scenario, delta, minimum projected balance or feasibility status (where meaningful), and assumptions.

An estimated threshold date is the earliest date within a bounded configurable horizon (suggested maximum: five years) at which the specified condition is met under scenario assumptions. A conditional return-by estimate must evaluate the relevant future windows and identify infeasible or ambiguous cases; it is not a single current-surplus subtraction. If mathematically non-monotonic, use a verified search rather than assuming monotonicity. Warn if future history, status, exceptions or policy changes could invalidate the result.

## 7. Conceptual data model

All entities use non-meaningful UUIDs, schema versioning and appropriate creation/modification metadata. Dates describing residency are date-only; audit timestamps may be instants. Do not store computed totals as authoritative facts.

| Entity | Key fields and relationships |
|---|---|
| Household | id, display name, settings; one local installation may manage one initial household |
| PersonProfile | id, household_id, nickname, home_country, optional birth date, archive state |
| StatusPeriod | id, profile_id, country, type, start_date, end_date, certainty, notes |
| CoveragePeriod | id, profile_id, start/end, initial location, completeness attestation, uncertainty |
| Trip | id, purpose, optional destinations/segments, notes |
| TripParticipation | id, trip_id, profile_id, actual_or_planned, departure_date, return_date, source, confidence; one per participating person per trip |
| RuleException | id, profile_id, rule_id, category, date interval, claimed/reviewed status, supporting note |
| ExclusionPeriod | id, profile_id, rule_id, type, date interval, review state |
| DocumentMetadata | id, profile_id, type, expiry_date, optional nickname; no document number |
| Scenario | id, name, projected trip participations, evaluation date(s), assumptions |
| RuleDefinition | rule_id, jurisdiction, semantic version, effective range, source links, reviewed_on, code identifier |
| ImportBatch | id, file format, imported date, summary, validation results; no raw file retention by default |
| LocalSettings | language, backup reminder preferences, display settings, schema version |

Rules shall enforce foreign-key/reference integrity, consistent effective intervals, no contradictory statuses and idempotence on import. Shared trip edits must be atomic and changes to one participant must not overwrite another participant's dates. Archive vs permanent deletion behaviour must be documented. Schema migrations shall preserve existing trips, identifiers and backup compatibility.

### 7.1 Rule-engine input/output contract

Suggested TypeScript domain contract (illustrative; refine in design):

```ts
interface RuleInput {
  profile: ProfileFacts;
  asOfDate: LocalDate;
  statusPeriods: StatusPeriod[];
  travelParticipations: TravelParticipation[];
  coverage: CoveragePeriod[];
  claimedExceptions: RuleException[];
  exclusions: ExclusionPeriod[];
  scenario?: Scenario;
}

interface RuleResult {
  ruleId: string;
  ruleVersion: string;
  asOfDate: LocalDate;
  windowStart: LocalDate;
  windowEndExclusive: LocalDate;
  physicalPresenceDays: number;
  creditedDays: number;
  targetDays: number;
  unknownDays: number;
  conditionalCredits: number;
  outcome: 'threshold_met' | 'below_threshold' |
    'first_period_still_attainable' | 'first_period_at_risk' |
    'review_required' | 'not_applicable';
  breakdown: DayRangeContribution[];
  warnings: string[];
  assumptions: string[];
  sourceUrls: string[];
}
```

The output type may need bounds for uncertain facts or separate projection fields, but no boolean called "isEligible" is permitted to imply comprehensive immigration eligibility.

## 8. Architecture and engineering constraints

**Decision for MVP:** Web-first, local-first, privacy-first, mobile-ready. Deliver a static responsive PWA. Do not create mandatory server-side state, auth or monetization.

| Layer | Proposed selection |
|---|---|
| UI | React + TypeScript, Vite, Tailwind CSS, accessible component primitives (e.g., shadcn/ui) |
| Domain | Framework-independent TypeScript modules; date-only utilities; policy-version registry |
| Web persistence | IndexedDB via Dexie.js |
| Offline / installation | Web app manifest and service worker, e.g., vite-plugin-pwa |
| Mobile packaging (P1) | Capacitor for iOS and Android, with native SQLite adapter and local notification/lock integrations |
| Static hosting | Cloudflare Pages or equivalent HTTPS static host; no required database or server |
| Charts | Accessible visualizations, e.g., Recharts plus exportable text summaries |
| Localization | Translation keys and resource bundles, e.g., i18next |
| Validation | Typed schema validation at all persistence/import boundaries |
| Test tooling | Vitest, React Testing Library, Playwright; native device tests in P1 |
| Delivery | GitHub Actions, lint/type-check/test/build gates; mobile CI/signing later |

Selections are proposed, not unchangeable. AI-DLC design may recommend alternatives only if they preserve the acceptance criteria and privacy/cost constraints. Verify current framework/plugin support and license terms before selection. Do not introduce Kubernetes, AWS or Supabase by default.

### 8.1 Proposed repository layout

```
resiva/
  apps/web/
  packages/domain/          # Pure residency/travel/policy logic
  packages/persistence/     # Interfaces and IndexedDB adapter
  packages/ui/              # Shared accessible components
  packages/i18n/
  packages/test-fixtures/
  mobile/                   # Added for P1; shared web bundle
  docs/
    requirements/
    architecture/
    policies/
    decisions/
  .github/workflows/
```

Use dependency boundaries: UI calls use cases/domain; domain cannot import browser APIs, database libraries, Capacitor or UI. Persistence is accessed through a repository interface. Route dependencies and adapter interfaces shall support future native SQLite or cloud sync without rewriting rule modules.

### 8.2 Data and offline lifecycle

On first online visit, cache the minimum app shell and static rule/language assets. Subsequent offline use must support core operations after a successful initial load. Personal data goes to IndexedDB only and is not placed in service-worker caches. For native apps use bundled web assets and the native data adapter rather than relying on website data storage.

Request persistent storage where supported, but do not claim persistence is guaranteed. Clearly warn about clearing site data, private browsing eviction, uninstall, device failure and origin/domain changes. Provide backup reminders and versioned migration. Before destructive schema migrations, preserve recoverable state; do not silently reset databases on failure. Updates must not destroy local data or change calculations invisibly: show rule version transitions and retain source provenance.

Web, iOS and Android installations are deliberately independent in MVP/P1. Users may transfer data via backup/restore; automatic sync is out of scope.

## 9. Non-functional requirements

| ID | Area | Acceptance standard |
|---|---|---|
| NFR-01 | Privacy | No accounts, trackers, analytics, GPS, email access or cloud data uploads by default; inspect network traffic to prove travel/status facts remain on-device. |
| NFR-02 | Security | Use HTTPS for hosted app, CSP where feasible, sanitization, dependency lockfiles/scans and safe import parsing. Do not hardcode secrets or execute imported content. |
| NFR-03 | Local sensitive data | Explain that ordinary browser storage is not equivalent to application-level encrypted storage. Recommend device screen lock; design future encryption/biometrics separately. Backups are visibly sensitive, with optional encrypted export considered before wider distribution. |
| NFR-04 | Accessibility | Meet WCAG 2.2 AA as a design and testing target: keyboard access, visible focus, labels, screen-reader announcements, colour-independent states and readable text. |
| NFR-05 | Responsive usability | Core flows usable at ~360 px mobile width through desktop; no clipped dates/tables; large touch targets and accessible errors. |
| NFR-06 | Performance | Proposed baseline: on a representative mid-range device, recompute a single five-year profile in under 250 ms and open the overview within 2 seconds after warm local startup; benchmark and revise based on evidence. |
| NFR-07 | Scale | Proposed test fixture: 20 profiles with 1,000 trips each and ten-plus years of history. No unbounded UI rendering; paginate/virtualize lists when needed, preserve calculation correctness. |
| NFR-08 | Reliability | Atomic writes and imports; no silent fact deletion. Export/restore round trip yields equivalent facts and deterministic rule results. |
| NFR-09 | Compatibility | Verify supported current browser/device versions at release; document PWA limitations for Safari/iOS, Chromium/Android, desktop and unsupported install modes. |
| NFR-10 | Maintainability | Pure rule modules; strict TypeScript; reproducible builds; migrations, ADRs, policy source manifest and test cases under version control. |
| NFR-11 | Localization | Avoid concatenated UI fragments; handle Chinese text, English labels, calendar formatting and UTF-8 exports; dates remain canonical. |
| NFR-12 | Observability | Development/test logs must not include sensitive facts. Production diagnostics are local, minimal and redacted; remote crash analytics require a later opt-in/privacy decision. |
| NFR-13 | Transparency | Every reported number is reproducible from dates, source-backed version, status intervals and declared assumptions; no misleading government branding or guarantee. |

### 9.1 Threat and failure considerations

Mitigate malicious CSV/JSON imports (size limits, schema validation, injection-safe export, rejected unknown future schemas), compromised dependencies (lockfile/scans), unintended profile deletion (confirmation and backup), browser storage loss (explicit warnings and recovery), stale rule bundles (version/review info), and inappropriate disclosure of another family member's records (consent guidance, minimal fields, no automatic sharing). No external scripts are required for core application operation. Do not persist sensitive information in URLs, browser logs, screenshots or analytics.

## 10. Test strategy and rule fixtures

Use synthetic invented persons only. Fix test assessment dates, history coverage and status dates; do not depend on today's system clock. Golden tests for domain rules must be reviewed against official government examples and calculator outputs; use additional properties such as non-duplication, window clipping, idempotence and monotonicity only where mathematically valid.

| ID | Scenario | Expected result |
|---|---|---|
| T-01 | Leave July 1, return July 15 in same status and window; dates exact | 13 full days absent; July 1 and 15 counted as presence under supported rules |
| T-02 | Same-day US trip; complete record | Zero full absence days; raw trip retained; differing PR vs citizenship report handling |
| T-03 | Leave July 1, return July 2 | Zero full absence days, record remains |
| T-04 | Leave Feb 28, return Mar 1 in leap year | Feb 29 is one full day abroad |
| T-05 | Trip crosses a rule window start/end | Only days within rule-specific interval affect result |
| T-06 | Fully covered mature PR window with 730 qualifying days; repeat with 729 | At threshold vs below threshold respectively; not status loss claim |
| T-07 | New PR holds status for 100 days and is physically present throughout, sufficient time remains in first five-year period | 100 accrued days subject to exact cutoff; still attainable, not automatically below obligation |
| T-08 | New PR first window cannot accommodate 730 days even with uninterrupted future presence | First-period at-risk result under stated assumptions |
| T-09 | Citizenship: 730 qualifying PR presence days plus 730 qualifying pre-PR presence days | 730 + 365 = 1,095 under ordinary rule |
| T-10 | 1,000 qualifying pre-PR days and 729 PR days | Pre-PR credit capped at 365; total 1,094, below presence threshold |
| T-11 | Citizenship signing date would be the 1,095th credited day | Signing day excluded; threshold not met for that date |
| T-12 | Missing status or unverified travel coverage | Unknown days and review-required result; no invented presence |
| T-13 | Overlapping claimed PR exceptions and physically present dates | Conditional contributions separately shown; no double counting |
| T-14 | Multiple trips overlap or duplicate import | Conflict surfaced before commit; no silent duplicate credit |
| T-15 | Shared trip applies to three people, then edited for one only | Two unedited people remain unchanged |
| T-16 | Planned trip spans window turnover where older qualifying days fall out | Projection recalculates every relevant window; baseline unchanged |
| T-17 | Ongoing actual trip with no return date | Full-day absences credited only through documented cutoff; current partial day not assumed |
| T-18 | PR card expiry and residency threshold differ | Separate expiry and residency presentation |
| T-19 | Pre-PR status gap, overlapping status or excluded citizenship interval | Correct clipping, validation, or review-required outcome |
| T-20 | Feb 29 PR grant or evaluation date near five-year anniversary | Apply release-approved calendar boundary convention; never use fixed 1,825 days |
| T-21 | Backup export, wipe test database, restore | Same facts, relationships, language and calculation results |
| T-22 | Invalid schema or malicious CSV formula field | Reject or output safely, no mutation before approval |
| T-23 | Offline after installation, create person/trip, reload | Persist data and recompute; network not required |
| T-24 | Reset or destructive restore attempt | Confirm scope, allow cancel, offer pre-operation backup |
| T-25 | English/Chinese desktop/mobile flows, keyboard and assistive technology | No untranslated strings or blocking accessibility defects |

Add edge cases for different time zones, daylight saving shifts, backdated changes, partial coverage ranges, grant-date status transitions, unsupported legal exceptions, date boundaries and far-future trips. Native release expands the suite to storage migration, notification permissions, biometric fallback, exports, install/upgrade and uninstall-risk disclosure.

## 11. Delivery plan for Amazon AI-DLC

This is the initial requirements input, not generated implementation or final technical design. Treat decisions not explicitly approved by the product owner as proposed. The AI-DLC workflow shall validate requirements and architecture before implementing them.

### 11.1 Inception phase

1. Read this baseline. Identify ambiguities, assumptions, risks and dependencies.
2. Ask focused decisions on open items in Section 14; do not repeatedly ask already resolved questions.
3. Establish user stories, functional/non-functional requirements, bounded P0 scope and domain invariants.
4. Produce proposed architecture, logical data model, UI flows, policy verification plan and traceability matrix.
5. Present the design and Unit of Work decomposition for approval before production coding. Keep unresolved legal interpretations explicit.

### 11.2 Units of Work (suggested order)

| Unit | Scope | Main deliverable | Completion gate |
|---|---|---|---|
| U01 — Foundation | Project setup, PWA shell, routing, responsive layout, language, CI | Running installable shell, strict TS, test pipeline | Builds, launches and caches correctly |
| U02 — Local Data & Profiles | Repository interfaces, IndexedDB schema/migrations, profiles, status/coverage periods | Local facts model, CRUD | No data loss or cross-profile leakage |
| U03 — Travel Ledger | Trips, per-person participation, validation, editing, CSV import | Reliable shared travel log | Conflict/duplicate and import tests pass |
| U04 — Policy Engine | PR and citizenship rule logic and sources | Versioned independent calculation package | Official-source verification and golden tests complete |
| U05 — Overview & Planner | Dashboard, calendar, details, projected travel | Explainable baseline/scenario comparisons | User stories and projection tests pass |
| U06 — Reports & Recovery | CSV/print, versioned JSON, restore, expiry alerts, privacy controls | Offline export and recovery | Round-trip, destructive action and security tests pass |
| U07 — MVP Release | PWA QA, accessibility, compatibility, policy disclosure, hosting | Web release candidate | All release criteria met |
| U08 — Mobile Distribution (P1) | Capacitor, SQLite adapter, native notifications/lock, store submissions | Platform builds ready for review | Native acceptance, policy compliance and owner approves fees/identity |

U01 before data; U02 before U03; U04 can be built against stable synthetic domain fixtures once the facts contract is approved; U05 requires U03/U04; U06 requires stable schema and rule outputs; U07 follows all P0 work. Native P1 is not part of the initial backend-free web launch.

### 11.3 Construction and operations

For each unit: identify requirements served; approve design, implement incrementally, write automated tests, review security/privacy and accessibility, demonstrate acceptance criteria, update architecture decisions and traceability. Use small pull requests, CI gates and review of generated code. No new paid cloud service, account collection, third-party analytics, purchases, domain registration or store submission without explicit owner approval.

Operations deliverables: static deployment configuration, installation guide, backup/recovery instructions, supported platform matrix, rule update playbook, privacy statement, and troubleshooting guide. Implement policy updates via reviewed versioned releases; preserve prior calculations as reproducible where feasible. Plan maintenance for changes to IRCC forms and official guidance.

## 12. Release acceptance and Definition of Done

Web MVP may be released only when:

- All P0 functional requirements have evidence of passing; NFR exceptions are explicitly reviewed.
- PR/citizenship rule sources are current, exact assessment window boundaries verified, and golden cases cross-checked against the applicable official examples/calculator.
- All unknown-history and unsupported-exception states are correctly presented; no misleading eligibility guarantees.
- Primary profile, shared-trip, report, projection, import and recovery flows pass on supported desktop/mobile browsers.
- Offline CRUD, recalculation and export pass after successful first load, and installability/fallback guidance is tested.
- Backup/restore and migration tests prove history survives compatible updates; missing storage is handled safely.
- Security, privacy, accessibility and localization review complete; no real personal data in repository or test fixtures.
- License attribution, privacy policy, terms/disclaimer, official source links and policy review date are included.
- Deployment uses HTTPS; product owner approves production domain and public release.
- Git tag/release notes, reproducible build instructions and policy review checklist are available.

Native release additionally requires valid store accounts, approved app identifier, verified store policies, signing, privacy disclosures, platform test requirements, compatible storage adapter and feature parity. Review current minimum-functionality and app testing policies directly before submission; approval is not guaranteed.

## 13. Product metrics and commercial assumptions

MVP evaluation should use consented interviews or voluntary feedback, not hidden event collection. Suggested validation targets: a user creates a first profile and one trip in under three minutes; a family trip can be recorded once; five-year report creation is understandable without assistance; users can restore a backup; participants correctly distinguish physical presence from a legal eligibility determination.

Launch hypothesis: free local Web/PWA first, validate demand, then package native apps. Future monetization may include a one-time native family upgrade and optional paid sync/automation with ongoing costs. Family support remains P0 and is not blocked by a paywall during initial validation. Pricing, purchase handling and cloud operational costs require a separate business plan. No payment integration or billing backend in MVP.

## 14. Open decisions and assumptions for owner review

| ID | Proposed decision | Reason / required follow-up |
|---|---|---|
| D-01 | Product name Resiva; domain resiva.app | Confirm domain ownership, mark clearance and platform identifiers before public launch; no legal clearance claimed. |
| D-02 | English + Simplified Chinese | Initial Canada-focused bilingual experience; confirm translations of policy terms against authoritative sources. |
| D-03 | First public release Web/PWA, native mobile P1 | Lowest required operating footprint; avoid mandatory paid developer accounts before validation. |
| D-04 | Pure local storage, no mandatory sign-in or sync | Privacy and $0 required server budget; manual backup/restore handles device changes. |
| D-05 | Family profiles included in MVP | Primary user need; no remote sharing. |
| D-06 | PR/citizenship core rules; exceptional legal cases conditional/manual | Prevent false compliance claims; confirm expert review and precise legal boundaries before release. |
| D-07 | One Canadian base country, arbitrary trip destinations | Enables future jurisdiction modules without promising unsupported calculations. |
| D-08 | CSV input, JSON backup, CSV/print report | AI import, scanned records and direct government data ingestion deferred. |
| D-09 | Backup format and encryption | Decide whether optional password-encrypted backup is a launch requirement; otherwise clearly label sensitive plaintext and provide safe handling guidance. |
| D-10 | PR exact assessment-day and anniversary conventions | Confirm with authoritative guidance and domain review, then add regression tests and record decision. |
| D-11 | Native store fees, identifiers and packaging | Confirm Apple/Google requirements, account identity, hardware/testing and recurring budget at P1. |
| D-12 | Free initial core features | Confirm monetization after user validation; no commercial price assumed. |

## 15. Official policy sources

Research checked December 21, 2026. These are inputs to product requirements, not legal advice, perpetual guarantees, or permission to copy government wording. Re-verify before implementation and every policy release. If source wording conflicts, resolve with authoritative statute/regulation, official guidance and qualified domain review. Keep source URL, effective/review dates and related test IDs in the versioned policy manifest.

- **S1** — Immigration and Refugee Protection Act, section 28: https://laws-lois.justice.gc.ca/eng/acts/I-2.5/section-28.html — Canadian PR residency obligation, including qualifying circumstances abroad.
- **S2** — IRCC, Guide 5445 (PR card): https://www.canada.ca/en/immigration-refugees-citizenship/services/application/application-forms-guides/guide-5445-applying-permanent-resident-card-card-first-application-replacement-renewal-change-gender-identifier.html — First-five-year vs mature PR rules and documentation.
- **S3** — IRCC, IMM 5444 instructions: https://www.canada.ca/en/immigration-refugees-citizenship/services/application/application-forms-guides/imm5444.html — PR absence ledger, departure/return treatment and exception categories.
- **S4** — IRCC, Canadian citizenship who can apply: https://www.canada.ca/en/immigration-refugees-citizenship/services/canadian-citizenship/adult-minor/who.html — Adult physical presence conditions, half-day cap and exclusions.
- **S5** — IRCC, Physical Presence Calculator FAQ: https://eservices.cic.gc.ca/rescalc/redir.do?redir=faq — Absence examples, day trips and leap-day counting.
- **S6** — IRCC, CIT 0407, How to Calculate Physical Presence: https://ircc.canada.ca/english/pdf/kits/citizen/CIT0407E-2.pdf — Application signing date, worked examples and calculation periods.
- **S7** — Service Canada, Old Age Security eligibility: https://www.canada.ca/en/services/benefits/publicpensions/old-age-security/eligibility.html — Residence-based thresholds for applicable circumstances.
- **S8** — Old Age Security Regulations, section 21: https://laws-lois.justice.gc.ca/eng/regulations/C.R.C.%2C_c._1246/section-21.html — Difference between residence and physical presence.
- **S9** — IRCC, Understand PR Status: https://www.canada.ca/en/immigration-refugees-citizenship/services/permanent-residents/status.html — PR card expiration does not itself terminate PR status.

## 16. Initial instruction for the AI-DLC agent

Use this file as the initial product requirements input for Resiva. Begin in Inception, not implementation. Identify assumptions/ambiguities, verify rule sources and boundary semantics, propose MVP architecture and domain model, refine requirements with explicit acceptance criteria, and present the Unit of Work plan for owner approval. Preserve local-first, no mandatory signup, bilingual, web-first and family-first constraints. Do not silently add server-side services, external data collection or paid dependencies. Treat policy estimates as distinct from legal determinations, and require deterministic tests, explicit uncertainty and user-controlled backups before release.

*End of requirements baseline.*
