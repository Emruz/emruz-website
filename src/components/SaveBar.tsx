/**
 * The Save button for a form with several fields: blue, at the top of the form, and kept in
 * view under the sticky header while the form scrolls. Put it first inside the <form>, or pass
 * `form` with the form's id when it sits outside. A single-field inline form can keep a small
 * blue Save button next to its field instead.
 */
export default function SaveBar({
  label = 'Save changes',
  note = 'Changes apply when you save.',
  form,
  inPanel = false,
  disabled = false,
}: {
  label?: string;
  note?: string;
  form?: string;
  /** In a scrolling panel with no site header above it, such as the chat (#96): stick to its top. */
  inPanel?: boolean;
  /** Read-only until the person signs in again, or while the organization is suspended. */
  disabled?: boolean;
}) {
  return (
    <div className={`sticky ${inPanel ? 'top-0' : 'top-16'} z-30 -mx-2 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary-soft bg-page/95 px-4 py-3 shadow-sm backdrop-blur`}>
      <p className="text-sm text-body">{note}</p>
      <button form={form} disabled={disabled} className="rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-50">
        {label}
      </button>
    </div>
  );
}
