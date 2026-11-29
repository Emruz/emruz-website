# Intent: Sign in and account (/signin, /signin/check-email, /account, /account/delete)
status: draft

- **User:** any persona, often mid-task (buying, activating, connecting). [estimate]
- **Need:** get signed in fast and get back to what they were doing.
- **Primary action:** sign in with Google or Microsoft. [owner: SSO preferred]
- **Secondary actions:** email link; manage profile and subscriptions; delete the account.
- **Worst case:** deleting the account by mistake, or losing purchases (irreversible). Deletion states what is lost and asks for confirmation; sign-in returns to the page they came from.
- **Success:** sign-in completed on first try; return to the original page every time. [estimate]
- **Out of scope:** passwords (there are none).
- **Constraints:** recent sign-in required for sensitive changes.
