<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

## Site conventions

- **Save buttons:** a form with several fields uses `SaveBar` from `@/components` as the first thing inside the form: one blue Save button at the top, kept in view under the sticky header while the form scrolls. No second Save button at the bottom. A single-field inline form (one value saved in place) can keep a small blue Save button next to its field.
- **Chat module:** the chat, knowledge base and Ask Emruz live in `src/modules/chat` and reach the site only through `src/lib/server/chat-host.ts` (`@chat-host`). Site code imports `@/modules/chat` or `@/modules/chat/ui`, never deeper. `tests/chat-module.test.mts` checks it. See `docs/chat-module.md`.
- **Colors and shape:** use the role tokens from `DESIGN.md` (`text-heading`, `text-body`, `text-muted`, `bg-surface`, `border-line`, `bg-primary`, `text-on-dark`...), never raw palette classes like `text-gray-500` or `bg-indigo-50`, and never `text-muted` on a dark band (use `text-on-dark-muted`). Radius: `rounded-lg` for inputs, buttons and small cards, `rounded-xl` for large cards and panels, `rounded-full` for tags and badges. Don't remove the focus outline. `tests/design-tokens.test.mts` checks this.
- **Email and public forms:** pass a `kind` to `sendEmail` (see `src/lib/server/email-core.ts`); confirmations to an address someone typed in use `oncePerDays`. A public form that sends email includes `<BotCheck />` and its handler calls `passesBotCheck(form, name)` first (name the form so failures are logged against it), answering a failure like a success. See `docs/email.md`.
