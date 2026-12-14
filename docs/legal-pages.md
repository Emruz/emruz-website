# Legal pages

Since #184 (live after `npm run ship` merges Ship B), Emruz has one document per kind, each with a section per product:

| Document | Path | Sections |
|---|---|---|
| Privacy policy | `/privacy` | site-wide parts first (what we collect on emruz.com, providers, cookies, retention), then `#motiv`, `#brain`, `#kits`, `#chat`, `#workbench`, then rights (`#rights`), security, children, changes and contact once |
| License agreement (EULA) | `/eula` | `#motiv`, `#brain`, `#kits`, `#chat`, `#workbench`, then the terms for every product (`#shared`): restrictions, ownership, no warranty, liability, termination, export, law, contact |
| Security and data | `/security` | `#motiv` (every outbound connection), `#brain`, `#kits` (the MCP server), `#chat`, `#workbench`, then hosting (`#hosting`) and questions and reports (`#report`, security@emruz.com) |
| Terms of service | `/terms` | unchanged; purchases, refunds and the kits and Brain terms stay here |

The section list, the Legal menu, the footer legal row and the old paths are in `src/content/legal.ts`. Link a product's section with `legalHref('security', 'kits')` or the literal `/security#kits`.

- **Footer legal row:** Privacy, Terms, Cookie settings. Privacy (CalOPPA) and Cookie settings (consent withdrawal) must stay in the footer.
- **Legal menu** (on every legal page): Privacy policy, Terms of service, License agreement (EULA), Security and data, Privacy requests, Cookie settings, then the WhiteDog Cyber terms line and legal@emruz.com.
- **Old paths** answer 308 to their section (`next.config.ts`): `/motiv/privacy` to `/privacy#motiv`, `/motiv/eula` to `/eula#motiv`, `/motiv/security` to `/security#motiv`, `/kits/security` to `/security#kits`. Installed Motiv builds and old kb entries keep working through them.
- **Unreleased products** (the chat apps, Partner Workbench) have a section that says so. When Partner Workbench ships (#142 to #147), its partner terms go in the `#workbench` sections, not on new pages.
- **Shared text once:** a rule that applies to every product goes in the shared part of the document, not in each section.
- **Changes:** update `updated="..."` on the document, run compliance-kit (legal-compliance-audit, privacy-law-audit) on the changed text, and get the owner's approval for a new product section before it is written.

`tests/legal-pages.test.mts` checks the five sections in each document, shared text once, the redirects, the footer and menu links, and that nothing in `src` links an old path. `tests/motiv-security.test.mts` checks the Motiv connections against `/privacy#motiv`.
