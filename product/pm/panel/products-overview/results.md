# Panel results: products overview (#186)

Triage: full (novelty: first public overview and first public Workbench description; blast radius: linked site-wide). Roles: ux-researcher, enterprise-buyer, pricing-strategist, product-designer, support-engineer, red-team (no vote). Rounds: 1. Left out: none. Text dropped outside JSON: none. Extra key kept and ignored: pricing-strategist `note` (general B2B pricing knowledge, no market data).

Simulated specialists on general knowledge: useful for blind spots and risks, not user or buyer research. The owner decides.

## Monoculture check
Passed. The choices rest on different reasons: dead-end card (ux-researcher, product-designer), research and willingness-to-pay signal (ux-researcher, pricing-strategist), separating paid reservation from nothing-to-do (support-engineer, product-designer), wording that matches the trust pages (enterprise-buyer). No vetoes.

## Discipline check
No reply flagged generic. Reasons given in substance by two or more roles:
- "Coming" in A merges the paid-reservation state with the nothing-to-do state: ux-researcher, pricing-strategist, product-designer, support-engineer.
- Without a call to action the Workbench section is a dead end: ux-researcher, product-designer (and red-team on A).

## Vetoes
None.

## Choices
| Option | Role | Confidence |
|---|---|---|
| C | ux-researcher | medium |
| C | enterprise-buyer | medium |
| C | pricing-strategist | medium |
| C | product-designer | medium |
| C | support-engineer | medium |

Counts: A 0, B 0, C 5.

## Challenges and answers
| Source | Type | Challenge | Status |
|---|---|---|---|
| ux-researcher | self_attack | Contact messages are stated interest from a small self-selected sample, easy to over-read | Unanswered |
| enterprise-buyer | self_attack | Invites security questionnaires the owner can't answer truthfully yet | Unanswered |
| pricing-strategist | self_attack | Opens a costly sales-led channel that pulls a solo owner from self-serve products | Unanswered |
| product-designer | self_attack | One unreleased card breaks the one-rule pattern and invites contact with no persona | Answered: ux-researcher, "Consultants who write in become interview candidates for validating the Workbench persona" |
| support-engineer | self_attack | A contact link with no response time makes a commitment nobody owns | Unanswered |
| ux-researcher | steelman A | Two labels scan faster and go stale less | Answered: product-designer, "Users can't tell those two states apart without reading the body text" |
| pricing-strategist | steelman A | Fewer status changes, no early pricing promises to B2B buyers | Answered: support-engineer, "'Coming' covers both 'pay a reservation now' and 'nothing to do'" |
| enterprise-buyer | steelman B | No lead conversations, so nothing said pre-release can be held against the vendor | Answered: support-engineer, "Interest still arrives. It just comes through untraceable channels" |
| product-designer | steelman B | One rule for every unreleased card; smallest set of states | Answered: ux-researcher, "the Workbench card is a dead end" |
| support-engineer | steelman B | No inbound channel that pre-revenue support can't staff | Unanswered |
| red-team | attack A | "Coming" read as "soon" with no date; Workbench leads unrecorded | Answered: product-designer, three statuses give "use it, reserve it, or wait" |
| red-team | attack B | "Reserve now" is a sales verb; stale when Brain ships; Suite live prices not set | Unanswered |
| red-team | attack C | Untagged /contact leads with no owner go cold; a waiting list in disguise | Unanswered |
| red-team | blind spot | Issue lists "beta"; Brain has command-line testers; no option uses it | Unanswered |
| red-team | blind spot | NIST CSF 2.0 claims for Workbench appear on no other page; may imply endorsement | Unanswered |
| red-team | blind spot | Workbench overlaps Emruz assessment services: partner versus direct positioning | Unanswered |

## Round 2
Not run: the two highest counts (C 5, next 0) are not tied or one vote apart.

## Dissent
None: every voting panelist chose C.

## Shared risks
- /contact messages not tagged as Workbench get lost (ux-researcher, enterprise-buyer, support-engineer, red-team).
- "Reserve now" read as an action or a charge today; better as a state with the action separate (ux-researcher, product-designer, red-team).
- Static labels go stale when Brain ships (support-engineer, red-team).
- Suite reservations need a fixed price and working checkout (pricing-strategist, support-engineer, red-team).
- Early Workbench leads ask security and DPA questions with no prepared answers (enterprise-buyer).

## Flip conditions
- /contact can't carry a Workbench topic: B (ux-researcher, product-designer, support-engineer, enterprise-buyer).
- Nobody will answer Workbench enquiries within a few days: B (ux-researcher, pricing-strategist, product-designer).
- Suite reservation checkout doesn't work or its price isn't fixed: Suite out of the reservation status (pricing-strategist, support-engineer).
- Brain release inside one deploy cycle: the middle status is short-lived (product-designer, support-engineer).
- Workbench deprioritized beyond a year: B (pricing-strategist).

## Questions for the owner
- Who answers Workbench enquiries, how fast, and what is the short truthful answer on data handling (hosting, retention, subprocessors, which entity signs a DPA)?
- Should Brain's card mention the command-line beta?
- Is the Suite founder reservation open on the live site today?
- Workbench packaging (per seat, per assessment, per client) shapes what the contact prompt asks.
