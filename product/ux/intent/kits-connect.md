# Intent: Connecting the kits (/kits "Connect your app", /oauth/authorize, sign-in)
status: draft

- **User:** ai-builder-founder, first time adding an MCP server. [estimate]
- **Need:** connect Claude to the kits and run a first skill.
- **Primary action:** approve the app on /oauth/authorize.
- **Secondary actions:** copy the server URL; follow per-app steps; see which skills are free.
- **Worst case:** granting access to the wrong app, or getting stuck with no feedback (costly for trust). The approval page names the app and what it can do; errors say what to try.
- **Success:** connect to first skill run in under 5 minutes. [estimate]
- **Out of scope:** the skills themselves.
- **Constraints:** OAuth with PKCE; signed-in Emruz account; SSO preferred. [owner]
