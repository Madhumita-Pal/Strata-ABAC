import { executeCliCommand } from '../src/abac/cli.ts';
import { DEFAULT_POLICIES } from '../src/abac/data.ts';
import type { AuditLogEntry } from '../src/abac/types.ts';

const args = process.argv.slice(2);
const command = args.length > 0 ? args.join(' ') : 'help';

const auditLogs: AuditLogEntry[] = [];

const output = executeCliCommand(command, {
  policies: DEFAULT_POLICIES,
  auditLogs,
  appendAuditLog: (entry) => auditLogs.unshift(entry),
});

for (const line of output.lines) {
  console.log(line);
}
