/**
 * The module's copy of the site's SaveBar (src/components/SaveBar.tsx) for the chat panel: one
 * blue button at the top of the form, kept in view at the top of the scrolling panel.
 */
export default function SaveBar({ label = 'Save changes', note = 'Changes apply when you save.' }: { label?: string; note?: string }) {
  return (
    <div className="sticky top-0 z-30 -mx-2 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary-soft bg-page/95 px-4 py-3 shadow-sm backdrop-blur">
      <p className="text-sm text-body">{note}</p>
      <button className="rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-50">{label}</button>
    </div>
  );
}
