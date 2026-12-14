Not legal advice: research from public sources for the owner to act on.

# Legal answers

## A1. Two liability caps: /eula and /terms (2026-12-14, #184)

**Question.** /eula "Limitation of liability" (src/app/eula/page.tsx, shared terms) caps total liability at what the person paid for the product in the 12 months before the claim, or $50 if they paid nothing, and since #184 it covers Motiv, Motiv Brain and the kits. /terms section 9 (src/app/terms/page.tsx:385-391) caps liability for any claim about the site, Motiv or the kits at what they paid in the 6 months before the claim. Which applies, and is it a problem?

**Grade.** Likely, except one Grey point (lawyer question 23).

**Short answer.** The mismatch is a drafting problem the owner can fix without a lawyer: pick one cap and use it in both documents. Until then, expect the cap that is better for the customer (12 months, or $50) to be the one that counts, because the two documents are read together and an unresolved conflict is read against the business that wrote them.

**Decision (owner, 2026-12-14).** 6 months in both /terms and /eula, with no $50 floor (free use is capped at $0). /eula now says the terms of service apply where the two differ, and has the consumer sentences from /terms (some places don't allow these limits; consumers keep local protections and can sue at home). The kits section's purchase-only precedence line was dropped as redundant. The EU/UK fairness question stays open as lawyer question 23.

**What the law says.**
- California reads several contracts about the same matter, between the same parties and made as one transaction, together (Civil Code 1642), and reads a contract as a whole so each part helps interpret the others (1641). A Motiv or kits buyer accepts /terms at checkout and /eula on use, so a court would likely read both.
- Where the conflict can't be resolved by the other rules, the language is read most strongly against the party who caused the uncertainty (Civil Code 1654); the California jury instructions (CACI 320) treat this as a tie-breaker, applied with particular force to adhesion (take-it-or-leave-it) contracts. Here Emruz wrote both, so the higher cap is the likely result.
- No cap covers fraud, willful injury or violation of law (Civil Code 1668). The California Supreme Court held in 2025 (New England Country Foods v. VanLaw Food Products, answering the Ninth Circuit) that a clause limiting damages for willful injury is invalid under 1668 even when it doesn't remove all liability. Both documents already say "to the extent the law allows".
- UK consumers: for paid digital content, a term can't exclude or restrict the statutory rights on quality, fitness and description (Consumer Rights Act 2015 s.47), liability for death or personal injury from negligence can't be excluded (s.65), and other limits must be fair (s.62). The Act's explanatory notes say this applies to EULAs too. /terms section 11 says consumers keep the protections of the law where they live; /eula has no such sentence.

**What it means for this project.**
1. The 6-month cap in /terms likely won't be enforced against a buyer who points to the 12-month cap in /eula.
2. Both caps already carve out what the law requires only by "to the extent the law allows"; that phrase does the work for 1668 and the UK Act.
3. /eula lacks the consumer sentence /terms has.

**Changes to make (owner decides the number).**
- Use one cap in both documents: either 12 months (or $50 if nothing was paid) everywhere, or 6 months everywhere with the $50 floor for free use. Then say in /eula which document wins if they ever differ.
- Add to /eula's shared terms the sentence /terms already has: consumers keep the protections the law where they live gives them, and some places don't allow these limits.
- Update the date on both documents.

**What would change the answer.** A signed business agreement with its own cap (it would control for that customer), or a court in the customer's country applying its own consumer law instead of California's.

**Sources (read 2026-12-14).** California Civil Code 1641, 1642, 1654, 1668 (Justia, FindLaw); CACI No. 320, Interpretation: Construction Against Drafter (Justia); California Supreme Court, New England Country Foods v. VanLaw Food Products (2025), via FindLaw and the Clark Hill client alert of 29 April 2025; Consumer Rights Act 2015 ss.47, 62, 65 and explanatory notes (legislation.gov.uk).
