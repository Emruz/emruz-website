# Spec: Motiv purchase to first use
Mode: check (/motiv/download, /activate; thanks and account pages read from code).

## Hierarchy
- /motiv/download: numbered steps (Download, Install, Unlock Pro), Mac first, "Windows or Linux" as a secondary link. Pass: one clear path.
- /activate: one field and Continue. Pass.

| # | What you see | Why it matters | Fix | Severity |
|---|---|---|---|---|
| H1 | Windows and Linux are a secondary link under the Mac button | Fine for most; Windows users can't tell what to expect | Detect the OS and lead with it; keep the others listed | minor |
| H2 | No note about the Windows SmartScreen warning | Worst case: a scared buyer asks for a refund | On the Windows download: "Windows may warn that the app is unrecognised. Choose More info, then Run anyway." until the build is signed | major |

## States
| # | State | Finding | Severity |
|---|---|---|---|
| S1 | Error on /activate | Wrong, expired or used codes: needs a plain message and what to do (check in code) | major |
| S2 | Success | After Approve, say which computer was registered and that Motiv will unlock within a minute | minor |

## Forms
- /activate code field: should accept lower case, spaces and a missing dash (Postel's Law) and use `autocomplete="one-time-code"`, `inputmode="text"`, `autocapitalize="characters"`. Needs a check. | F1 | minor |
