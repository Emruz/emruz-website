# Spec: Contact, insights, newsletter, chat
Mode: check (/contact).

## Forms
| # | What you see | Why it matters | Fix | Severity |
|---|---|---|---|---|
| F1 | Name and email fields have no `autocomplete` (name, email) | Autofill saves typing on phones | `autocomplete="name"`, `"email"`, `"organization"` | minor |
| F2 | Required marked with "*", optional with "(Optional)" | Mixed conventions | Required by default; mark only optional | minor |
| F3 | Submit "Send Message" | Says the outcome. Pass | | pass |
| F4 | Placeholders as examples, labels visible | Pass | | pass |
| F5 | Hidden "Website" honeypot has a visible label in the DOM | Screen readers may announce it | Make sure it's hidden from assistive tech (`aria-hidden`, `tabindex=-1`) | minor |
