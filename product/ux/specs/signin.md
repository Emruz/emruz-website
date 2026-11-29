# Spec: Sign in and account
Mode: check (/signin, /signin?reauth=1, /account/delete redirect).

## Hierarchy
| # | What you see | Why it matters | Fix | Severity |
|---|---|---|---|---|
| H1 | Locally only the email link shows; Google and Microsoft buttons appear only when their providers are configured | Owner: SSO is the preferred sign-in. Needs a check on the live site that both buttons show, above the email option | Order: Google, Microsoft, then "or email me a link" | needs check |
| H2 | Summary says "Manage your Motiv subscription, register computers and see receipts" | One account covers Motiv, the kits and (later) Brain | "One Emruz account for Motiv, Motiv Brain and the kits" | minor |

## Feedback
- /account/delete asks for a recent sign-in first (redirects to reauth). Pass for the worst case; check that the delete page names what is lost (subscriptions, devices, kit access) and labels the button "Delete my account". | needs check |
