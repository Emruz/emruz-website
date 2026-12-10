/**
 * Motiv system requirements (#134), shown on the download page. Matches Emruz/motiv#68.
 * The emruz-kb entry motiv-requirements says the same for the chat; change both together.
 */

export interface RequirementRow {
  label: string;
  minimum: string;
  recommended: string;
}

export const MOTIV_REQUIREMENTS: RequirementRow[] = [
  { label: 'Memory (RAM)', minimum: '8 GB', recommended: '16 GB' },
  { label: 'Free disk space', minimum: '5 GB', recommended: '15 GB' },
  { label: 'Summary model', minimum: 'Qwen 3.5 2B or 4B', recommended: 'Qwen 3.5 9B' },
];

export const MOTIV_SYSTEMS: { name: string; versions: string }[] = [
  { name: 'Mac', versions: 'macOS 14.2 or later, Apple Silicon and Intel' },
  { name: 'Windows', versions: 'Windows 10 or 11 (x64)' },
  { name: 'Linux', versions: 'x64: Ubuntu 22.04 or later, Debian 12 or later' },
];

export const MOTIV_BELOW_MINIMUM =
  'Below the minimum, local summaries are unavailable; cloud providers still work. You can also use Motiv Pro on another computer that meets the minimum.';
