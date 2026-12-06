import { ANALYTICS_TABLES, DEFAULT_ENVIRONMENT, DEFAULT_POLICIES, PERSONAS } from './data.ts';
import { runAccessPipeline, runVerificationSuite } from './pdp.ts';
import type {
  ActionType,
  AuditLogEntry,
  DataRegion,
  DeviceTrust,
  EnvironmentAttributes,
  IpZone,
  PolicyRule,
} from './types.ts';

export interface CliExecutionContext {
  policies: PolicyRule[];
  auditLogs: AuditLogEntry[];
  appendAuditLog: (entry: AuditLogEntry) => void;
}

export interface CliOutput {
  lines: string[];
  clear?: boolean;
}

function tokenizeArgs(input: string): string[] {
  return input.trim().split(/\s+/).filter(Boolean);
}

export function executeCliCommand(
  rawInput: string,
  ctx: CliExecutionContext = {
    policies: DEFAULT_POLICIES,
    auditLogs: [],
    appendAuditLog: () => {},
  },
): CliOutput {
  const tokens = tokenizeArgs(rawInput);
  if (tokens.length === 0) {
    return { lines: [] };
  }

  const cmd = tokens[0].toLowerCase();

  if (cmd === 'clear') {
    return { lines: [], clear: true };
  }

  if (cmd === 'help') {
    return {
      lines: [
        'Strata ABAC Data Access CLI',
        'Available commands:',
        '  personas                                  List simulated user personas & attributes',
        '  tables                                    List multi-tenant analytics tables & sensitivity',
        '  policies                                  List active ABAC policy rules',
        '  query <table> --as <persona> [options]    Execute an ABAC-protected table query',
        '     --action <READ|QUERY_AGGREGATE|EXPORT_CSV|READ_RAW_PII|WRITE_ANNOTATION>',
        '     --ip <corporate-vpn|partner-allowlist|public-internet>',
        '     --region <us-east|eu-west|ap-south>',
        '     --device <managed|byod|untrusted>',
        '     --hour <0-23>   --mfa <true|false>',
        '  verify                                    Run full multi-persona verification matrix',
        '  audit [--limit 5] [--decision ALLOW|DENY] Inspect recent access decision logs',
        '  clear                                     Clear terminal buffer',
      ],
    };
  }

  if (cmd === 'personas') {
    return {
      lines: [
        'ID     | Name          | Type             | Tenant          | Dept        | Clearance | MFA | Region',
        '-------+---------------+------------------+-----------------+-------------+-----------+-----+--------',
        ...PERSONAS.map(
          (p) =>
            `${p.id.padEnd(6)} | ${p.name.padEnd(13)} | ${p.personaType.padEnd(16)} | ${p.tenantId.padEnd(15)} | ${p.department.padEnd(11)} | Level ${String(p.clearanceLevel).padEnd(3)} | ${String(p.mfaVerified).padEnd(3)} | ${p.region}`,
        ),
      ],
    };
  }

  if (cmd === 'tables') {
    return {
      lines: [
        'Table Name                 | Class   | Contains PII | Allowed Regions       | Rows',
        '---------------------------+---------+--------------+-----------------------+-----',
        ...ANALYTICS_TABLES.map(
          (t) =>
            `${t.attributes.tableName.padEnd(26)} | Level ${t.attributes.classification} | ${String(t.attributes.containsPii).padEnd(12)} | ${t.attributes.allowedRegions.join(', ').padEnd(21)} | ${t.rows.length}`,
        ),
      ],
    };
  }

  if (cmd === 'policies') {
    return {
      lines: [
        'Policy ID     | Effect | Prio | Enabled | Name',
        '--------------+--------+------+---------+-------------------------------------------',
        ...ctx.policies
          .slice()
          .sort((a, b) => b.priority - a.priority)
          .map(
            (p) =>
              `${p.id.padEnd(13)} | ${p.effect.padEnd(6)} | ${String(p.priority).padEnd(4)} | ${String(p.enabled).padEnd(7)} | ${p.name}`,
          ),
      ],
    };
  }

  if (cmd === 'verify') {
    const results = runVerificationSuite(ctx.policies);
    results.forEach((r) => ctx.appendAuditLog(r.auditLog));
    const passedCount = results.filter((r) => r.passed).length;

    return {
      lines: [
        `Verification Suite: ${passedCount}/${results.length} scenarios passed`,
        'ID     | Status | Decision | Expected | Persona | Table                      | Policy',
        '-------+--------+----------+----------+---------+----------------------------+--------------',
        ...results.map(
          (r) =>
            `${r.scenario.id.padEnd(6)} | ${(r.passed ? 'PASS' : 'FAIL').padEnd(6)} | ${r.decision.decision.padEnd(8)} | ${r.scenario.expectedDecision.padEnd(8)} | ${r.scenario.personaId.padEnd(7)} | ${r.scenario.tableName.padEnd(26)} | ${r.decision.matchedPolicyId ?? 'IMPLICIT_DENY'}`,
        ),
      ],
    };
  }

  if (cmd === 'audit') {
    let limit = 8;
    let filterDecision: string | null = null;
    for (let i = 1; i < tokens.length; i += 1) {
      if (tokens[i] === '--limit' && tokens[i + 1]) {
        limit = Math.max(1, Number(tokens[i + 1]) || 8);
        i += 1;
      } else if (tokens[i] === '--decision' && tokens[i + 1]) {
        filterDecision = tokens[i + 1].toUpperCase();
        i += 1;
      }
    }

    const filtered = ctx.auditLogs
      .filter((log) => (filterDecision ? log.decision === filterDecision : true))
      .slice(0, limit);

    if (filtered.length === 0) {
      return { lines: ['No audit log entries match the requested filter.'] };
    }

    return {
      lines: [
        `Showing ${filtered.length} recent audit record(s):`,
        'Timestamp                | Decision | Persona | Action          | Table                      | Policy',
        '-------------------------+----------+---------+-----------------+----------------------------+--------------',
        ...filtered.map(
          (l) =>
            `${l.timestamp.padEnd(24)} | ${l.decision.padEnd(8)} | ${l.user.id.padEnd(7)} | ${l.action.padEnd(15)} | ${l.resource.tableName.padEnd(26)} | ${l.matchedPolicyId ?? 'IMPLICIT_DENY'}`,
        ),
      ],
    };
  }

  if (cmd === 'query') {
    const tableName = tokens[1];
    if (!tableName) {
      return { lines: ['Error: Missing table name. Usage: query <table> --as <persona>'] };
    }

    let personaId = 'maya';
    let action: ActionType = 'READ';
    const env: EnvironmentAttributes = { ...DEFAULT_ENVIRONMENT };
    let mfaOverride: boolean | undefined;

    for (let i = 2; i < tokens.length; i += 1) {
      const flag = tokens[i];
      const val = tokens[i + 1];
      if (!val) continue;
      if (flag === '--as') {
        personaId = val;
        i += 1;
      } else if (flag === '--action') {
        action = val.toUpperCase() as ActionType;
        i += 1;
      } else if (flag === '--ip') {
        env.ipZone = val as IpZone;
        i += 1;
      } else if (flag === '--region') {
        env.requestRegion = val as DataRegion;
        i += 1;
      } else if (flag === '--device') {
        env.deviceTrust = val as DeviceTrust;
        i += 1;
      } else if (flag === '--hour') {
        env.timeOfDayHour = Math.min(23, Math.max(0, Number(val) || 14));
        i += 1;
      } else if (flag === '--mfa') {
        mfaOverride = val === 'true';
        i += 1;
      }
    }

    const basePersona = PERSONAS.find((p) => p.id === personaId);
    if (!basePersona) {
      return { lines: [`Error: Unknown persona "${personaId}". Run "personas" to list valid IDs.`] };
    }

    const tableExists = ANALYTICS_TABLES.some((t) => t.attributes.tableName === tableName);
    if (!tableExists) {
      return { lines: [`Error: Unknown table "${tableName}". Run "tables" to list available tables.`] };
    }

    const user = mfaOverride !== undefined ? { ...basePersona, mfaVerified: mfaOverride } : basePersona;
    const { decision, enforcement, auditLog } = runAccessPipeline(
      {
        user,
        tableName,
        action,
        environment: env,
        source: 'cli',
      },
      ctx.policies,
    );

    ctx.appendAuditLog(auditLog);

    const lines: string[] = [
      `Request ID : ${decision.requestId} (${decision.evaluationTimeMs} ms)`,
      `Decision   : ${decision.decision} (${decision.matchedPolicyId ?? 'IMPLICIT_DENY'})`,
      `Reason     : ${decision.reason}`,
      `Obligations: ${decision.obligations.length > 0 ? decision.obligations.join(', ') : 'None'}`,
      `Enforcement: ${enforcement.rowsReturned} rows returned, ${enforcement.rowsFilteredOut} cross-tenant rows suppressed, masked columns: [${enforcement.columnsMasked.join(', ') || 'none'}]`,
    ];

    if (enforcement.allowed && enforcement.rows.length > 0) {
      lines.push('');
      const headers = enforcement.columns.map((c) => c.key);
      lines.push(headers.join(' | '));
      lines.push(headers.map((h) => '-'.repeat(h.length)).join('-+-'));
      for (const row of enforcement.rows) {
        lines.push(headers.map((h) => String(row[h] ?? '')).join(' | '));
      }
    }

    return { lines };
  }

  return {
    lines: [`Unknown command "${cmd}". Type "help" to see supported commands.`],
  };
}
