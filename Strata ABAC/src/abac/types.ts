export type ActionType =
  | 'READ'
  | 'QUERY_AGGREGATE'
  | 'EXPORT_CSV'
  | 'READ_RAW_PII'
  | 'WRITE_ANNOTATION';

export type ClearanceLevel = 1 | 2 | 3 | 4;

export const CLEARANCE_LABELS: Record<ClearanceLevel, string> = {
  1: 'Level 1 · Public',
  2: 'Level 2 · Internal',
  3: 'Level 3 · Confidential',
  4: 'Level 4 · Restricted PII',
};

export type PersonaType = 'internal' | 'external-partner';
export type DataRegion = 'us-east' | 'eu-west' | 'ap-south';
export type IpZone = 'corporate-vpn' | 'partner-allowlist' | 'public-internet';
export type DeviceTrust = 'managed' | 'byod' | 'untrusted';

export interface UserAttributes {
  id: string;
  name: string;
  title: string;
  avatarUrl: string;
  personaType: PersonaType;
  tenantId: string;
  department: string;
  clearanceLevel: ClearanceLevel;
  mfaVerified: boolean;
  region: DataRegion;
  contractActive: boolean;
}

export interface ResourceAttributes {
  tableName: string;
  displayName: string;
  description: string;
  tenantScope: 'multi-tenant' | 'acme-corp' | 'globex-retail';
  classification: ClearanceLevel;
  containsPii: boolean;
  piiColumns: string[];
  allowedRegions: DataRegion[];
  ownerDepartment: string;
}

export interface EnvironmentAttributes {
  ipZone: IpZone;
  requestRegion: DataRegion;
  timeOfDayHour: number;
  deviceTrust: DeviceTrust;
  maintenanceWindow: boolean;
}

export type ConditionOperator =
  | 'eq'
  | 'neq'
  | 'gte'
  | 'lte'
  | 'in'
  | 'not_in'
  | 'between'
  | 'not_between'
  | 'eq_attr'
  | 'gte_attr'
  | 'in_attr'
  | 'not_in_attr';

export interface PolicyCondition {
  id: string;
  label: string;
  attributePath: string;
  operator: ConditionOperator;
  value?: string | number | boolean | string[] | [number, number];
  targetAttrPath?: string;
}

export type PolicyEffect = 'ALLOW' | 'DENY';

export type ObligationType =
  | 'TENANT_ROW_ISOLATION'
  | 'MASK_PII_COLUMNS'
  | 'MASK_PII_IF_NOT_RAW'
  | 'AGGREGATE_ONLY';

export interface PolicyRule {
  id: string;
  name: string;
  description: string;
  effect: PolicyEffect;
  priority: number;
  enabled: boolean;
  targetActions: ActionType[];
  conditions: PolicyCondition[];
  obligations: ObligationType[];
}

export interface AccessRequest {
  user: UserAttributes;
  resource: ResourceAttributes;
  action: ActionType;
  environment: EnvironmentAttributes;
}

export interface ConditionTrace {
  conditionId: string;
  label: string;
  attributePath: string;
  actualValue: unknown;
  expectedSummary: string;
  passed: boolean;
}

export interface RuleTrace {
  policyId: string;
  policyName: string;
  effect: PolicyEffect;
  priority: number;
  enabled: boolean;
  actionMatched: boolean;
  allConditionsPassed: boolean;
  matched: boolean;
  conditionTraces: ConditionTrace[];
}

export interface DecisionResult {
  requestId: string;
  timestamp: string;
  decision: PolicyEffect;
  matchedPolicyId: string | null;
  matchedPolicyName: string | null;
  reason: string;
  obligations: ObligationType[];
  combiningAlgorithm: 'DENY_OVERRIDES';
  evaluationTimeMs: number;
  ruleTrace: RuleTrace[];
}

export type DataRow = Record<string, string | number | boolean>;

export interface AnalyticsTable {
  attributes: ResourceAttributes;
  columns: { key: string; label: string; numeric?: boolean; pii?: boolean }[];
  rows: DataRow[];
}

export interface EnforcementResult {
  allowed: boolean;
  rows: DataRow[];
  columns: { key: string; label: string; numeric?: boolean; pii?: boolean }[];
  rowsReturned: number;
  rowsFilteredOut: number;
  columnsMasked: string[];
  aggregated: boolean;
}

export interface AuditLogEntry {
  logId: string;
  requestId: string;
  timestamp: string;
  decision: PolicyEffect;
  matchedPolicyId: string | null;
  matchedPolicyName: string | null;
  reason: string;
  obligations: ObligationType[];
  evaluationTimeMs: number;
  user: UserAttributes;
  resource: ResourceAttributes;
  action: ActionType;
  environment: EnvironmentAttributes;
  rowsReturned: number;
  rowsFilteredOut: number;
  columnsMasked: string[];
  source: 'dashboard' | 'scenario-suite' | 'cli';
}

export interface VerificationScenario {
  id: string;
  title: string;
  description: string;
  personaId: string;
  tableName: string;
  action: ActionType;
  environmentOverrides: Partial<EnvironmentAttributes>;
  userOverrides?: Partial<UserAttributes>;
  expectedDecision: PolicyEffect;
  expectedMasking?: boolean;
}

export interface ScenarioRunResult {
  scenario: VerificationScenario;
  passed: boolean;
  decision: DecisionResult;
  enforcement: EnforcementResult;
  auditLog: AuditLogEntry;
}
