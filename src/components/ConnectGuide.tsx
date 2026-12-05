import CopyField from './CopyField';
import { kitsConnect, MCP_SERVER_NAME } from '@/content/kits';

/** How to connect the kits, one card per app, with values to copy (#115). Used on /kits and /kits/thanks. */
export default function ConnectGuide({ siteUrl }: { siteUrl: string }) {
  const { url, claudeCode } = kitsConnect(siteUrl);
  const step = 'text-sm text-body';
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      <div className="rounded-xl border border-line bg-page p-6">
        <h3 className="text-lg font-bold text-heading">Claude desktop app or claude.ai</h3>
        <ol className="mt-3 list-decimal space-y-3 pl-5">
          <li className={step}>Open Settings, then Connectors.</li>
          <li className={step}>
            Choose Add custom connector and paste this URL:
            <CopyField value={url} label="connector URL for Claude" />
          </li>
          <li className={step}>Choose Connect, sign in with your Emruz account and approve.</li>
          <li className={step}>Ask Claude to list your Emruz skills.</li>
        </ol>
      </div>
      <div className="rounded-xl border border-line bg-page p-6">
        <h3 className="text-lg font-bold text-heading">Claude Code</h3>
        <ol className="mt-3 list-decimal space-y-3 pl-5">
          <li className={step}>
            Run this in your terminal:
            <CopyField value={claudeCode} label="Claude Code command" />
          </li>
          <li className={step}>
            In Claude Code, run <code className="font-mono text-heading">/mcp</code>, choose {MCP_SERVER_NAME} and sign in with your Emruz account.
          </li>
          <li className={step}>Ask Claude to list your Emruz skills.</li>
        </ol>
      </div>
      <div className="rounded-xl border border-line bg-page p-6">
        <h3 className="text-lg font-bold text-heading">Other MCP apps</h3>
        <ol className="mt-3 list-decimal space-y-3 pl-5">
          <li className={step}>
            Add a remote MCP server (Streamable HTTP) with this URL:
            <CopyField value={url} label="MCP server URL" />
          </li>
          <li className={step}>Sign in with your Emruz account when the app opens your browser. The app needs to support sign-in for remote servers.</li>
          <li className={step}>Ask the app to list your Emruz skills.</li>
        </ol>
      </div>
    </div>
  );
}
