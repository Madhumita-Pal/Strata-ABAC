import { ANALYTICS_TABLES, DEFAULT_ENVIRONMENT, DEFAULT_POLICIES, PERSONAS, VERIFICATION_SCENARIOS } from './data.ts';
import type {
  AccessRequest,
  ActionType,
  AuditLogEntry,
  ConditionTrace,
  DataRow,
  DecisionResult,
  EnforcementResult,
  EnvironmentAttributes,
  ObligationType,
  PolicyCondition,
  PolicyRule,
  ResourceAttributes,
  RuleTrace,
  ScenarioRunResult,
  UserAttributes,
} from './types.ts';

function resolveAttrPath(request: AccessRequest, path: string): unknown {
  const parts = path.split('.');
  let current: unknown = request;
  for (const part of parts) {
    if (current !== null && typeof current === 'object' && part in (current as Record<string, unknown>)) {
      current = (current as Record<string, unknown>)[part];
    } else {
      return undefined;
    }
  }
  return current;
}

function evaluateCondition(request: AccessRequest, condition: PolicyCondition): ConditionTrace {
  const actualValue = resolveAttrPath(request, condition.attributePath);
  const targetAttrVal = condition.targetAttrPath ? resolveAttrPath(request, condition.targetAttrPath) : undefined;
  const expectedVal = condition.targetAttrPath ? targetAttrVal : condition.value;

  let passed = false;
  let expectedSummary = '';

  switch (condition.operator) {
    case 'eq':
    case 'eq_attr':
      passed = actualValue === expectedVal;
      expectedSummary = condition.targetAttrPath
        ? `== ${condition.targetAttrPath} (${String(expectedVal)})`
        : `== ${JSON.stringify(expectedVal)}`;
      break;
    case 'neq':
      passed = actualValue !== expectedVal;
      expectedSummary = `!= ${JSON.stringify(expectedVal)}`;
      break;
    case 'gte':
    case 'gte_attr':
      passed = typeof actualValue === 'number' && typeof expectedVal === 'number' && actualValue >= expectedVal;
      expectedSummary = condition.targetAttrPath
        ? `>= ${condition.targetAttrPath} (${String(expectedVal)})`
        : `>= ${String(expectedVal)}`;
      break;
    case 'lte':
      passed = typeof actualValue === 'number' && typeof expectedVal === 'number' && actualValue <= expectedVal;
      expectedSummary = `<= ${String(expectedVal)}`;
      break;
    case 'in':
    case 'in_attr':
      passed = Array.isArray(expectedVal) && expectedVal.includes(actualValue as never);
      expectedSummary = condition.targetAttrPath
        ? `in ${condition.targetAttrPath} (${JSON.stringify(expectedVal)})`
        : `in ${JSON.stringify(expectedVal)}`;
      break;
    case 'not_in':
    case 'not_in_attr':
      passed = Array.isArray(expectedVal) && !expectedVal.includes(actualValue as never);
      expectedSummary = condition.targetAttrPath
        ? `not in ${condition.targetAttrPath} (${JSON.stringify(expectedVal)})`
        : `not in ${JSON.stringify(expectedVal)}`;
      break;
    case 'between':
      if (Array.isArray(expectedVal) && expectedVal.length === 2 && typeof actualValue === 'number') {
        const [min, max] = expectedVal as [number, number];
        passed = actualValue >= min && actualValue <= max;
        expectedSummary = `between [${min}, ${max}]`;
      } else {
        expectedSummary = 'valid range';
      }
      break;
    case 'not_between':
      if (Array.isArray(expectedVal) && expectedVal.length === 2 && typeof actualValue === 'number') {
        const [min, max] = expectedVal as [number, number];
        passed = actualValue < min || actualValue > max;
        expectedSummary = `outside [${min}, ${max}]`;
      } else {
        expectedSummary = 'valid range';
      }
      break;
  }

  return {
    conditionId: condition.id,
    label: condition.label,
    attributePath: condition.attributePath,
    actualValue,
    expectedSummary,
    passed,
  };
}

export function evaluateAccessRequest(request: AccessRequest, policies: PolicyRule[]): DecisionResult {
  const start = performance.now();
  const timestamp = new Date().toISOString();
  const requestId = `req_${Math.random().toString(36).slice(2, 10)}`;

  // Sort by priority descending (higher priority evaluated first)
  const orderedPolicies = [...policies].sort((a, b) => b.priority - a.priority);

  const ruleTrace: RuleTrace[] = [];
  const matchedDenies: PolicyRule[] = [];
  const matchedAllows: PolicyRule[] = [];

  for (const policy of orderedPolicies) {
    if (!policy.enabled) {
      ruleTrace.push({
        policyId: policy.id,
        policyName: policy.name,
        effect: policy.effect,
        priority: policy.priority,
        enabled: false,
        actionMatched: false,
        allConditionsPassed: false,
        matched: false,
        conditionTraces: [],
      });
      continue;
    }

    const actionMatched = policy.targetActions.includes(request.action);
    const conditionTraces = policy.conditions.map((cond) => evaluateCondition(request, cond));
    const allConditionsPassed = conditionTraces.length > 0 ? conditionTraces.every((c) => c.passed) : true;
    const matched = actionMatched && allConditionsPassed;

    ruleTrace.push({
      policyId: policy.id,
      policyName: policy.name,
      effect: policy.effect,
      priority: policy.priority,
      enabled: true,
      actionMatched,
      allConditionsPassed,
      matched,
      conditionTraces,
    });

    if (matched) {
      if (policy.effect === 'DENY') {
        matchedDenies.push(policy);
      } else {
        matchedAllows.push(policy);
      }
    }
  }

  const evaluationTimeMs = Number((performance.now() - start).toFixed(3));

  // Combining algorithm: DENY_OVERRIDES (explicit DENY > explicit ALLOW > default DENY)
  if (matchedDenies.length > 0) {
    const winningDeny = matchedDenies[0];
    return {
      requestId,
      timestamp,
      decision: 'DENY',
      matchedPolicyId: winningDeny.id,
      matchedPolicyName: winningDeny.name,
      reason: `Denied by ${winningDeny.id} (${winningDeny.name}): ${winningDeny.description}`,
      obligations: [],
      combiningAlgorithm: 'DENY_OVERRIDES',
      evaluationTimeMs,
      ruleTrace,
    };
  }

  if (matchedAllows.length > 0) {
    const winningAllow = matchedAllows[0];
    return {
      requestId,
      timestamp,
      decision: 'ALLOW',
      matchedPolicyId: winningAllow.id,
      matchedPolicyName: winningAllow.name,
      reason: `Allowed by ${winningAllow.id} (${winningAllow.name}): ${winningAllow.description}`,
      obligations: winningAllow.obligations,
      combiningAlgorithm: 'DENY_OVERRIDES',
      evaluationTimeMs,
      ruleTrace,
    };
  }

  return {
    requestId,
    timestamp,
    decision: 'DENY',
    matchedPolicyId: null,
    matchedPolicyName: null,
    reason: 'Implicit Deny: No enabled ALLOW policy satisfied all user, resource, action, and environment conditions.',
    obligations: [],
    combiningAlgorithm: 'DENY_OVERRIDES',
    evaluationTimeMs,
    ruleTrace,
  };
}

function maskPiiValue(key: string, value: string | number | boolean): string {
  const str = String(value);
  if (key.includes('email')) {
    const [local, domain] = str.split('@');
    if (!domain) return '***@***';
    return `${local.slice(0, 1)}***@${domain}`;
  }
  if (key.includes('tax') || key.includes('ssn')) {
    return '****';
  }
  if (key.includes('name')) {
    const parts = str.split(' ');
    return parts.map((p) => `${p.slice(0, 1)}***`).join(' ');
  }
  return '[REDACTED]';
}

export function enforcePolicyAndQuery(
  request: AccessRequest,
  decision: DecisionResult,
  tableColumns: { key: string; label: string; numeric?: boolean; pii?: boolean }[],
  allRows: DataRow[],
  resource: ResourceAttributes,
): EnforcementResult {
  if (decision.decision === 'DENY') {
    return {
      allowed: false,
      rows: [],
      columns: tableColumns,
      rowsReturned: 0,
      rowsFilteredOut: allRows.length,
      columnsMasked: [],
      aggregated: false,
    };
  }

  const obligations = new Set<ObligationType>(decision.obligations);

  // 1. Row-Level Tenant Isolation
  let scopedRows = allRows;
  let rowsFilteredOut = 0;

  if (obligations.has('TENANT_ROW_ISOLATION') && request.user.tenantId !== 'strata-internal') {
    scopedRows = allRows.filter((row) => row.tenant_id === request.user.tenantId);
    rowsFilteredOut = allRows.length - scopedRows.length;
  }

  // 2. Aggregate Projection if action is QUERY_AGGREGATE or AGGREGATE_ONLY obligation
  if (request.action === 'QUERY_AGGREGATE' || obligations.has('AGGREGATE_ONLY')) {
    const grouped = new Map<string, { tenant_id: string; region: string; row_count: number; numericSums: Record<string, number> }>();
    const numericCols = tableColumns.filter((c) => c.numeric);

    for (const row of scopedRows) {
      const tenant = String(row.tenant_id ?? 'unknown');
      const region = String(row.region ?? 'unknown');
      const groupKey = `${tenant}::${region}`;
      if (!grouped.has(groupKey)) {
        grouped.set(groupKey, {
          tenant_id: tenant,
          region,
          row_count: 0,
          numericSums: {},
        });
      }
      const bucket = grouped.get(groupKey)!;
      bucket.row_count += 1;
      for (const col of numericCols) {
        const val = Number(row[col.key] ?? 0);
        bucket.numericSums[col.key] = (bucket.numericSums[col.key] ?? 0) + val;
      }
    }

    const aggColumns: { key: string; label: string; numeric?: boolean }[] = [
      { key: 'tenant_id', label: 'Tenant' },
      { key: 'region', label: 'Region' },
      { key: 'row_count', label: 'Record Count', numeric: true },
      ...numericCols.map((c) => ({
        key: `avg_${c.key}`,
        label: `Avg ${c.label}`,
        numeric: true,
      })),
    ];

    const aggRows: DataRow[] = Array.from(grouped.values()).map((bucket) => {
      const out: DataRow = {
        tenant_id: bucket.tenant_id,
        region: bucket.region,
        row_count: bucket.row_count,
      };
      for (const col of numericCols) {
        const avg = bucket.numericSums[col.key] / bucket.row_count;
        out[`avg_${col.key}`] = Number(avg.toFixed(2));
      }
      return out;
    });

    return {
      allowed: true,
      rows: aggRows,
      columns: aggColumns,
      rowsReturned: aggRows.length,
      rowsFilteredOut,
      columnsMasked: [],
      aggregated: true,
    };
  }

  // 3. Column-Level PII Masking
  const shouldMaskPii =
    resource.containsPii &&
    (obligations.has('MASK_PII_COLUMNS') ||
      (obligations.has('MASK_PII_IF_NOT_RAW') && request.action !== 'READ_RAW_PII'));

  const columnsMasked = shouldMaskPii ? [...resource.piiColumns] : [];

  const projectedRows = scopedRows.map((row) => {
    if (!shouldMaskPii) return { ...row };
    const maskedRow: DataRow = { ...row };
    for (const piiKey of resource.piiColumns) {
      if (piiKey in maskedRow) {
        maskedRow[piiKey] = maskPiiValue(piiKey, maskedRow[piiKey]);
      }
    }
    return maskedRow;
  });

  return {
    allowed: true,
    rows: projectedRows,
    columns: tableColumns,
    rowsReturned: projectedRows.length,
    rowsFilteredOut,
    columnsMasked,
    aggregated: false,
  };
}

export function buildAuditLogEntry(
  request: AccessRequest,
  decision: DecisionResult,
  enforcement: EnforcementResult,
  source: 'dashboard' | 'scenario-suite' | 'cli',
): AuditLogEntry {
  return {
    logId: `aud_${Math.random().toString(36).slice(2, 10)}`,
    requestId: decision.requestId,
    timestamp: decision.timestamp,
    decision: decision.decision,
    matchedPolicyId: decision.matchedPolicyId,
    matchedPolicyName: decision.matchedPolicyName,
    reason: decision.reason,
    obligations: decision.obligations,
    evaluationTimeMs: decision.evaluationTimeMs,
    user: { ...request.user },
    resource: { ...request.resource },
    action: request.action,
    environment: { ...request.environment },
    rowsReturned: enforcement.rowsReturned,
    rowsFilteredOut: enforcement.rowsFilteredOut,
    columnsMasked: enforcement.columnsMasked,
    source,
  };
}

export function runAccessPipeline(
  params: {
    user: UserAttributes;
    tableName: string;
    action: ActionType;
    environment: EnvironmentAttributes;
    source: 'dashboard' | 'scenario-suite' | 'cli';
  },
  policies: PolicyRule[] = DEFAULT_POLICIES,
): {
  decision: DecisionResult;
  enforcement: EnforcementResult;
  auditLog: AuditLogEntry;
} {
  const table = ANALYTICS_TABLES.find((t) => t.attributes.tableName === params.tableName);
  if (!table) {
    throw new Error(`Unknown analytics table: ${params.tableName}`);
  }

  const request: AccessRequest = {
    user: params.user,
    resource: table.attributes,
    action: params.action,
    environment: params.environment,
  };

  const decision = evaluateAccessRequest(request, policies);
  const enforcement = enforcePolicyAndQuery(
    request,
    decision,
    table.columns,
    table.rows,
    table.attributes,
  );
  const auditLog = buildAuditLogEntry(request, decision, enforcement, params.source);

  return { decision, enforcement, auditLog };
}

export function runVerificationSuite(policies: PolicyRule[] = DEFAULT_POLICIES): ScenarioRunResult[] {
  return VERIFICATION_SCENARIOS.map((scenario) => {
    const basePersona = PERSONAS.find((p) => p.id === scenario.personaId);
    if (!basePersona) {
      throw new Error(`Unknown persona in scenario: ${scenario.personaId}`);
    }

    const user: UserAttributes = {
      ...basePersona,
      ...scenario.userOverrides,
    };

    const environment: EnvironmentAttributes = {
      ...DEFAULT_ENVIRONMENT,
      ...scenario.environmentOverrides,
    };

    const { decision, enforcement, auditLog } = runAccessPipeline(
      {
        user,
        tableName: scenario.tableName,
        action: scenario.action,
        environment,
        source: 'scenario-suite',
      },
      policies,
    );

    const decisionMatched = decision.decision === scenario.expectedDecision;
    const maskingMatched =
      scenario.expectedMasking === undefined
        ? true
        : scenario.expectedMasking
          ? enforcement.columnsMasked.length > 0
          : enforcement.columnsMasked.length === 0;

    return {
      scenario,
      passed: decisionMatched && maskingMatched,
      decision,
      enforcement,
      auditLog,
    };
  });
}
