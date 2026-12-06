import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Lock,
  Play,
  RotateCcw,
} from 'lucide-react';
import { useState } from 'react';
import {
  CLEARANCE_LABELS,
  type ActionType,
  type ClearanceLevel,
  type DataRegion,
  type DecisionResult,
  type DeviceTrust,
  type EnforcementResult,
  type EnvironmentAttributes,
  type IpZone,
  type PersonaType,
  type ResourceAttributes,
  type UserAttributes,
} from '../abac/types.ts';

interface TableSummary {
  attributes: ResourceAttributes;
  columns: { key: string; label: string; numeric?: boolean; pii?: boolean }[];
  totalRows: number;
}

interface DataExplorerViewProps {
  selectedUser: UserAttributes;
  onUpdateUserAttr: <K extends keyof UserAttributes>(key: K, value: UserAttributes[K]) => void;
  tables: TableSummary[];
  selectedTableName: string;
  onSelectTable: (tableName: string) => void;
  selectedAction: ActionType;
  onSelectAction: (action: ActionType) => void;
  environment: EnvironmentAttributes;
  onUpdateEnv: <K extends keyof EnvironmentAttributes>(
    key: K,
    value: EnvironmentAttributes[K],
  ) => void;
  onResetOverrides: () => void;
  onEvaluate: () => void;
  evaluating: boolean;
  decision: DecisionResult | null;
  enforcement: EnforcementResult | null;
}

const ACTIONS: { id: ActionType; label: string }[] = [
  { id: 'READ', label: 'READ' },
  { id: 'QUERY_AGGREGATE', label: 'QUERY_AGGREGATE' },
  { id: 'EXPORT_CSV', label: 'EXPORT_CSV' },
  { id: 'READ_RAW_PII', label: 'READ_RAW_PII' },
  { id: 'WRITE_ANNOTATION', label: 'WRITE_ANNOTATION' },
];

export function DataExplorerView({
  selectedUser,
  onUpdateUserAttr,
  tables,
  selectedTableName,
  onSelectTable,
  selectedAction,
  onSelectAction,
  environment,
  onUpdateEnv,
  onResetOverrides,
  onEvaluate,
  evaluating,
  decision,
  enforcement,
}: DataExplorerViewProps) {
  const [expandedPolicyId, setExpandedPolicyId] = useState<string | null>(null);
  const [showAllRules, setShowAllRules] = useState(false);

  const selectedTable = tables.find((t) => t.attributes.tableName === selectedTableName) ?? tables[0];
  const isAllowed = decision?.decision === 'ALLOW';

  const visibleTraces = decision
    ? showAllRules
      ? decision.ruleTrace
      : decision.ruleTrace.filter((r) => r.matched || r.actionMatched)
    : [];

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[1fr_420px] h-full min-h-0">
      {/* Center Workspace Pane */}
      <div className="bg-white xl:border-r-[3px] border-[#1d1d1b] xl:h-full xl:overflow-y-auto">
        <div className="px-6 py-5 bg-[#1d1d1b] text-white font-extrabold uppercase tracking-[0.12em] text-[11px] sticky top-0 z-10 flex items-center justify-between">
          <span>Workspace / Data Explorer</span>
          <span className="font-mono text-white/70 tabular-nums">
            {decision ? `${decision.evaluationTimeMs} ms` : '0.000 ms'}
          </span>
        </div>

        <div className="p-6 lg:p-10 space-y-10">
          {/* PDP Assessment Result */}
          <div>
            <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#1d1d1b]/60 block mb-2.5">
              PDP Assessment Result · {decision?.requestId ?? '—'}
            </span>

            <div
              className={`p-7 lg:p-8 border-[3px] border-[#1d1d1b] rounded-[20px] brutal-shadow-lg transition-colors ${
                isAllowed ? 'bg-[#afff00]' : 'bg-[#ffd6df]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                <span className="font-mono text-xs font-bold uppercase tracking-wider px-2.5 py-1 bg-white border-2 border-[#1d1d1b] rounded-md">
                  {decision?.matchedPolicyId ?? 'IMPLICIT_DENY'}
                </span>
                <span className="font-mono text-xs font-bold uppercase">
                  {decision?.combiningAlgorithm ?? 'DENY_OVERRIDES'}
                </span>
              </div>

              <h1 className="text-4xl sm:text-5xl lg:text-[3.75rem] font-black tracking-[-0.05em] leading-[0.92] text-[#1d1d1b] mb-3">
                {isAllowed ? 'ACCESS ALLOWED' : 'ACCESS DENIED'}
              </h1>

              <p className="font-mono font-bold text-xs sm:text-sm text-[#1d1d1b] leading-relaxed">
                {decision?.reason ?? 'Run evaluation to compute an ABAC policy decision.'}
              </p>

              <div className="mt-6 pt-4 border-t-2 border-[#1d1d1b] flex flex-wrap items-start justify-between gap-4">
                <div>
                  <span className="font-mono text-[10px] uppercase tracking-[0.2em] font-bold block mb-1.5">
                    Active Obligations:
                  </span>
                  {decision && decision.obligations.length > 0 ? (
                    <div className="font-mono text-xs font-bold space-y-1">
                      {decision.obligations.map((ob) => (
                        <div key={ob}>• {ob}</div>
                      ))}
                    </div>
                  ) : (
                    <div className="font-mono text-xs font-bold">
                      {isAllowed ? '• FULL_UNMASKED_CLEARANCE' : '• ZERO_ROW_RELEASE'}
                    </div>
                  )}
                </div>

                {enforcement && (
                  <div className="font-mono text-xs font-bold text-right tabular-nums">
                    <div>{enforcement.rowsReturned} rows returned</div>
                    <div className="opacity-75">
                      {enforcement.rowsFilteredOut} cross-tenant rows suppressed
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Enforced Dataset Table */}
          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <div>
                <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#1d1d1b]/60 block mb-1">
                  Enforced Dataset: {selectedTable?.attributes.displayName ?? selectedTableName}
                </span>
                <div className="font-mono text-xs text-[#1d1d1b]/70">
                  {selectedTable && CLEARANCE_LABELS[selectedTable.attributes.classification]} ·
                  Owner: {selectedTable?.attributes.ownerDepartment} · Regions:{' '}
                  {selectedTable?.attributes.allowedRegions.join(', ')}
                </div>
              </div>

              {enforcement && enforcement.columnsMasked.length > 0 && (
                <span className="font-mono text-xs font-bold px-2.5 py-1 bg-[#ffec00] border-2 border-[#1d1d1b] rounded-md">
                  PII Masked: {enforcement.columnsMasked.join(', ')}
                </span>
              )}
            </div>

            {!enforcement || !enforcement.allowed ? (
              <div className="mt-6 p-10 bg-[#fffcf2] border-[3px] border-[#1d1d1b] rounded-[16px] brutal-shadow text-center space-y-3">
                <div className="w-12 h-12 rounded-full bg-[#ffd6df] border-2 border-[#1d1d1b] flex items-center justify-center mx-auto">
                  <Lock className="w-5 h-5 text-[#1d1d1b]" />
                </div>
                <h3 className="text-base font-extrabold text-[#1d1d1b]">
                  Data Access Blocked by Policy Enforcement Point
                </h3>
                <p className="font-mono text-xs text-[#1d1d1b]/75 max-w-md mx-auto">
                  Zero rows were released from {selectedTableName}. Adjust user or environment
                  attributes in the Attribute Workbench to test access paths.
                </p>
              </div>
            ) : enforcement.rows.length === 0 ? (
              <div className="mt-6 p-8 bg-[#fffcf2] border-2 border-[#1d1d1b] rounded-xl text-center font-mono text-xs">
                Access permitted, but tenant row isolation returned 0 matching rows for{' '}
                {selectedUser.tenantId}.
              </div>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full border-separate border-spacing-0">
                  <thead>
                    <tr>
                      {enforcement.columns.map((col) => (
                        <th
                          key={col.key}
                          className={`font-gaegu text-xl font-bold text-[#1d1d1b] py-3 px-3 border-b-2 border-[#1d1d1b] whitespace-nowrap ${
                            col.numeric ? 'text-right' : 'text-left'
                          }`}
                        >
                          {col.label}
                          {enforcement.columnsMasked.includes(col.key) && ' *'}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {enforcement.rows.map((row, idx) => (
                      <tr key={idx} className="hover:bg-[#fffcf2] transition-colors">
                        {enforcement.columns.map((col) => {
                          const raw = row[col.key];
                          const isMasked = enforcement.columnsMasked.includes(col.key);
                          const formatted =
                            col.numeric && typeof raw === 'number'
                              ? raw.toLocaleString()
                              : String(raw ?? '');

                          return (
                            <td
                              key={col.key}
                              className={`py-4 px-3 border-b border-[#1d1d1b]/15 font-mono text-xs whitespace-nowrap ${
                                col.numeric ? 'text-right tabular-nums font-bold' : 'text-left'
                              } ${isMasked ? 'bg-[#ffec00] font-bold text-[#1d1d1b]' : ''}`}
                            >
                              {formatted}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Right Pane: Attribute Workbench + Decision PDP Trace */}
      <div className="bg-[#fffcf2] xl:h-full xl:overflow-y-auto border-t-[3px] xl:border-t-0 border-[#1d1d1b]">
        <div className="px-6 py-5 bg-[#1d1d1b] text-white font-extrabold uppercase tracking-[0.12em] text-[11px] sticky top-0 z-10 flex items-center justify-between">
          <span>Attribute Workbench</span>
          <button
            type="button"
            onClick={onResetOverrides}
            className="inline-flex items-center gap-1 text-[10px] font-mono text-white/80 hover:text-white cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
        </div>

        <div className="p-6 border-b-2 border-[#1d1d1b]/15 space-y-4">
          <div>
            <label className="font-mono text-[11px] font-bold uppercase block mb-1.5">
              Resource Table
            </label>
            <select
              value={selectedTableName}
              onChange={(e) => onSelectTable(e.target.value)}
              className="w-full px-3 py-2.5 border-2 border-[#1d1d1b] rounded-lg bg-white text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#0087ff]"
            >
              {tables.map((t) => (
                <option key={t.attributes.tableName} value={t.attributes.tableName}>
                  {t.attributes.tableName} (L{t.attributes.classification})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="font-mono text-[11px] font-bold uppercase block mb-1.5">
              Action
            </label>
            <select
              value={selectedAction}
              onChange={(e) => onSelectAction(e.target.value as ActionType)}
              className="w-full px-3 py-2.5 border-2 border-[#1d1d1b] rounded-lg bg-white font-mono text-xs font-bold focus:outline-none focus:ring-2 focus:ring-[#0087ff]"
            >
              {ACTIONS.map((act) => (
                <option key={act.id} value={act.id}>
                  {act.label}
                </option>
              ))}
            </select>
          </div>

          {/* Environment Controls */}
          <div className="grid grid-cols-2 gap-3 pt-1">
            <div>
              <label className="font-mono text-[11px] font-bold uppercase block mb-1.5">
                Req Region
              </label>
              <select
                value={environment.requestRegion}
                onChange={(e) => onUpdateEnv('requestRegion', e.target.value as DataRegion)}
                className="w-full px-2.5 py-2 border-2 border-[#1d1d1b] rounded-lg bg-white font-mono text-xs"
              >
                <option value="us-east">us-east</option>
                <option value="eu-west">eu-west</option>
                <option value="ap-south">ap-south</option>
              </select>
            </div>

            <div>
              <label className="font-mono text-[11px] font-bold uppercase block mb-1.5">
                IP Zone
              </label>
              <select
                value={environment.ipZone}
                onChange={(e) => onUpdateEnv('ipZone', e.target.value as IpZone)}
                className="w-full px-2.5 py-2 border-2 border-[#1d1d1b] rounded-lg bg-white font-mono text-xs"
              >
                <option value="corporate-vpn">corporate-vpn</option>
                <option value="partner-allowlist">partner-allowlist</option>
                <option value="public-internet">public-internet</option>
              </select>
            </div>

            <div>
              <label className="font-mono text-[11px] font-bold uppercase block mb-1.5">
                Device Posture
              </label>
              <select
                value={environment.deviceTrust}
                onChange={(e) => onUpdateEnv('deviceTrust', e.target.value as DeviceTrust)}
                className="w-full px-2.5 py-2 border-2 border-[#1d1d1b] rounded-lg bg-white font-mono text-xs"
              >
                <option value="managed">managed</option>
                <option value="byod">byod</option>
                <option value="untrusted">untrusted</option>
              </select>
            </div>

            <div>
              <label className="font-mono text-[11px] font-bold uppercase block mb-1.5">
                Clearance (User)
              </label>
              <select
                value={selectedUser.clearanceLevel}
                onChange={(e) =>
                  onUpdateUserAttr('clearanceLevel', Number(e.target.value) as ClearanceLevel)
                }
                className="w-full px-2.5 py-2 border-2 border-[#1d1d1b] rounded-lg bg-white font-mono text-xs"
              >
                <option value={1}>L1 · Public</option>
                <option value={2}>L2 · Internal</option>
                <option value={3}>L3 · Confidential</option>
                <option value={4}>L4 · Restricted</option>
              </select>
            </div>

            <div>
              <label className="font-mono text-[11px] font-bold uppercase block mb-1.5">
                Tenant ID (User)
              </label>
              <select
                value={selectedUser.tenantId}
                onChange={(e) => onUpdateUserAttr('tenantId', e.target.value)}
                className="w-full px-2.5 py-2 border-2 border-[#1d1d1b] rounded-lg bg-white font-mono text-xs"
              >
                <option value="acme-corp">acme-corp</option>
                <option value="globex-retail">globex-retail</option>
                <option value="strata-internal">strata-internal</option>
              </select>
            </div>

            <div>
              <label className="font-mono text-[11px] font-bold uppercase block mb-1.5">
                Persona Type
              </label>
              <select
                value={selectedUser.personaType}
                onChange={(e) => onUpdateUserAttr('personaType', e.target.value as PersonaType)}
                className="w-full px-2.5 py-2 border-2 border-[#1d1d1b] rounded-lg bg-white font-mono text-xs"
              >
                <option value="internal">internal</option>
                <option value="external-partner">external-partner</option>
              </select>
            </div>
          </div>

          <div>
            <label className="font-mono text-[11px] font-bold uppercase block mb-1.5">
              Access Hour ({String(environment.timeOfDayHour).padStart(2, '0')}:00)
            </label>
            <input
              type="range"
              min={0}
              max={23}
              value={environment.timeOfDayHour}
              onChange={(e) => onUpdateEnv('timeOfDayHour', Number(e.target.value))}
              className="w-full accent-[#ff4d00] cursor-pointer"
            />
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-1">
            <label className="inline-flex items-center gap-2 font-mono text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={selectedUser.mfaVerified}
                onChange={(e) => onUpdateUserAttr('mfaVerified', e.target.checked)}
                className="w-4 h-4 accent-[#0087ff]"
              />
              <span>MFA Verified</span>
            </label>

            <label className="inline-flex items-center gap-2 font-mono text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={selectedUser.contractActive}
                onChange={(e) => onUpdateUserAttr('contractActive', e.target.checked)}
                className="w-4 h-4 accent-[#0087ff]"
              />
              <span>Contract Active</span>
            </label>

            <label className="inline-flex items-center gap-2 font-mono text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={environment.maintenanceWindow}
                onChange={(e) => onUpdateEnv('maintenanceWindow', e.target.checked)}
                className="w-4 h-4 accent-[#ff4d00]"
              />
              <span>Maint Window</span>
            </label>
          </div>

          <button
            type="button"
            onClick={onEvaluate}
            disabled={evaluating}
            className="w-full mt-2 bg-[#ff4d00] hover:bg-[#e64500] disabled:opacity-60 text-white py-3.5 px-6 border-[3px] border-[#1d1d1b] rounded-full font-extrabold uppercase tracking-wide text-xs brutal-shadow active:translate-x-[2px] active:translate-y-[2px] inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            <Play className="w-4 h-4" />
            <span>{evaluating ? 'Evaluating...' : 'Re-evaluate Access'}</span>
          </button>
        </div>

        {/* Decision PDP Trace */}
        <div className="px-6 py-5 bg-[#1d1d1b] text-white font-extrabold uppercase tracking-[0.12em] text-[11px] sticky top-0 z-10 flex items-center justify-between">
          <span>Decision PDP Trace</span>
          <button
            type="button"
            onClick={() => setShowAllRules(!showAllRules)}
            className="font-mono text-[10px] text-[#00ffcc] hover:underline cursor-pointer"
          >
            {showAllRules ? 'Applicable Only' : 'Show All'}
          </button>
        </div>

        <div className="p-6 space-y-2.5">
          {visibleTraces.map((trace) => {
            const isExpanded = expandedPolicyId === trace.policyId;
            return (
              <div
                key={trace.policyId}
                className={`border-2 rounded-lg overflow-hidden transition-colors ${
                  trace.matched
                    ? trace.effect === 'DENY'
                      ? 'border-[#ff4d00] bg-[#ffd6df]/40'
                      : 'border-[#0087ff] bg-[#0087ff]/10'
                    : 'border-[#1d1d1b] bg-white'
                }`}
              >
                <button
                  type="button"
                  onClick={() =>
                    setExpandedPolicyId(isExpanded ? null : trace.policyId)
                  }
                  className="w-full p-3 font-mono text-[11px] flex items-center justify-between gap-2 text-left cursor-pointer"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-2.5 h-2.5 rounded-full shrink-0 border border-[#1d1d1b] ${
                        trace.effect === 'ALLOW' ? 'bg-[#00ff88]' : 'bg-[#ff0044]'
                      }`}
                    />
                    <span className="font-bold truncate">{trace.policyId}</span>
                    {trace.actionMatched &&
                      (isExpanded ? (
                        <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-60" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-60" />
                      ))}
                  </span>

                  <span
                    className={`font-bold shrink-0 ${
                      trace.matched
                        ? trace.effect === 'DENY'
                          ? 'text-[#ff4d00]'
                          : 'text-[#0087ff]'
                        : 'opacity-45'
                    }`}
                  >
                    {!trace.enabled ? 'DISABLED' : trace.matched ? 'MATCHED' : 'SKIPPED'}
                  </span>
                </button>

                {isExpanded && trace.conditionTraces.length > 0 && (
                  <div className="px-3 pb-3 pt-2 border-t border-[#1d1d1b]/15 space-y-1.5 bg-white/70">
                    <div className="font-sans text-xs font-bold text-[#1d1d1b]">
                      {trace.policyName}
                    </div>
                    {trace.conditionTraces.map((c) => (
                      <div
                        key={c.conditionId}
                        className="font-mono text-[10px] flex items-start justify-between gap-2"
                      >
                        <span className="flex items-center gap-1">
                          {c.passed ? (
                            <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                          ) : (
                            <AlertTriangle className="w-3 h-3 text-[#ff4d00] shrink-0" />
                          )}
                          <span>{c.attributePath}</span>
                        </span>
                        <span className="text-right opacity-75">
                          {JSON.stringify(c.actualValue)} vs {c.expectedSummary}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
