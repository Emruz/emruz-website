// Leads as CSV (#102). Pure, so tests load it directly.

export interface LeadRow {
  created_at: Date;
  kind: string;
  name: string;
  email: string;
  company: string | null;
  topic: string;
  note: string | null;
  site: string;
  question: string | null;
}

const csvCell = (v: unknown) => {
  let s = v instanceof Date ? v.toISOString() : String(v ?? '');
  // A cell a spreadsheet would run as a formula starts with a quote instead
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function leadsCsv(leads: LeadRow[]): string {
  const cols: (keyof LeadRow)[] = ['created_at', 'kind', 'name', 'email', 'company', 'topic', 'note', 'site', 'question'];
  return [cols.join(','), ...leads.map((l) => cols.map((c) => csvCell(l[c])).join(','))].join('\r\n') + '\r\n';
}

