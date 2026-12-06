import { Download, Search, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { AuditLogEntry, PolicyEffect } from '../abac/types.ts';

interface AuditLogsViewProps {
  logs: AuditLogEntry[];
  onClearLogs: () => void;
}

export function AuditLogsView({ logs, onClearLogs }: AuditLogsViewProps) {
  const [decisionFilter, setDecisionFilter] = useState<'ALL' | PolicyEffect>('ALL');
  const [sourceFilter, setSourceFilter] = useState<'ALL' | 'dashboard' | 'scenario-suite' | 'cli'>(
    'ALL',
  );
  const [search, setSearch] = useState('');
  const [selectedLog, setSelectedLog] = useState<AuditLogEntry | null>(logs[0] ?? null);

  const filtered = logs.filter((entry) => {
    if (decisionFilter !== 'ALL' && entry.decision !== decisionFilter) return false;
    if (sourceFilter !== 'ALL' && entry.source !== sourceFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const haystack =
        `${entry.logId} ${entry.requestId} ${entry.user.name} ${entry.user.tenantId} ${entry.resource.tableName} ${entry.action} ${entry.matchedPolicyId ?? ''} ${entry.reason}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(filtered, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `strata-abac-audit-logs-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#fffcf2] rounded-lg border-2 border-[#1d1d1b]">
            {(['ALL', 'ALLOW', 'DENY'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setDecisionFilter(tab)}
                className={`px-3 py-1.5 font-mono text-xs font-bold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  decisionFilter === tab
                    ? 'bg-[#00ffcc] text-[#1d1d1b] border-2 border-[#1d1d1b]'
                    : 'text-[#1d1d1b]/65 hover:text-[#1d1d1b] border-2 border-transparent'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <select
            value={sourceFilter}
            onChange={(e) =>
              setSourceFilter(e.target.value as 'ALL' | 'dashboard' | 'scenario-suite' | 'cli')
            }
            className="px-3 py-2 text-xs font-mono font-bold bg-white border-2 border-[#1d1d1b] rounded-lg"
          >
            <option value="ALL">All Sources</option>
            <option value="dashboard">Dashboard</option>
            <option value="scenario-suite">Scenario Suite</option>
            <option value="cli">CLI Workbench</option>
          </select>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#1d1d1b]/60 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search user, table, policy..."
              className="pl-8 pr-3 py-2 text-xs bg-white border-2 border-[#1d1d1b] rounded-lg w-60"
            />
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportJson}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold bg-white border-2 border-[#1d1d1b] rounded-lg brutal-shadow-sm hover:bg-[#fffcf2] disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export JSON</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onClearLogs();
              setSelectedLog(null);
            }}
            disabled={logs.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold bg-[#ffd6df] border-2 border-[#1d1d1b] rounded-lg brutal-shadow-sm hover:bg-[#ffc0ce] disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear Logs</span>
          </button>
        </div>
      </div>

      {/* Split View */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 overflow-x-auto border-2 border-[#1d1d1b] rounded-[14px] bg-white">
          {filtered.length === 0 ? (
            <div className="p-10 text-center space-y-1">
              <div className="font-gaegu text-2xl font-bold">No Audit Records Found</div>
              <p className="font-mono text-xs opacity-65">
                Execute a query or run the Verification Suite to populate decision logs.
              </p>
            </div>
          ) : (
            <table className="w-full border-separate border-spacing-0">
              <thead>
                <tr>
                  <th className="font-gaegu text-xl font-bold py-3 px-3 border-b-2 border-[#1d1d1b] text-left">
                    Timestamp
                  </th>
                  <th className="font-gaegu text-xl font-bold py-3 px-3 border-b-2 border-[#1d1d1b] text-left">
                    Decision
                  </th>
                  <th className="font-gaegu text-xl font-bold py-3 px-3 border-b-2 border-[#1d1d1b] text-left">
                    Subject
                  </th>
                  <th className="font-gaegu text-xl font-bold py-3 px-3 border-b-2 border-[#1d1d1b] text-left">
                    Action & Table
                  </th>
                  <th className="font-gaegu text-xl font-bold py-3 px-3 border-b-2 border-[#1d1d1b] text-left">
                    Policy
                  </th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((entry) => {
                  const isSelected = selectedLog?.logId === entry.logId;
                  return (
                    <tr
                      key={entry.logId}
                      onClick={() => setSelectedLog(entry)}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-[#00ffcc]/30' : 'hover:bg-[#fffcf2]'
                      }`}
                    >
                      <td className="py-3.5 px-3 border-b border-[#1d1d1b]/15 font-mono text-xs tabular-nums whitespace-nowrap">
                        {entry.timestamp.replace('T', ' ').slice(0, 19)}
                      </td>
                      <td className="py-3.5 px-3 border-b border-[#1d1d1b]/15 font-mono text-xs whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 font-bold px-2 py-0.5 rounded border border-[#1d1d1b] ${
                            entry.decision === 'ALLOW' ? 'bg-[#afff00]' : 'bg-[#ffd6df]'
                          }`}
                        >
                          <span
                            className={`w-2 h-2 rounded-full border border-[#1d1d1b] ${
                              entry.decision === 'ALLOW' ? 'bg-[#00ff88]' : 'bg-[#ff0044]'
                            }`}
                          />
                          <span>{entry.decision}</span>
                        </span>
                      </td>
                      <td className="py-3.5 px-3 border-b border-[#1d1d1b]/15 whitespace-nowrap">
                        <div className="font-bold text-xs">{entry.user.name}</div>
                        <div className="font-mono text-[11px] opacity-65">{entry.user.tenantId}</div>
                      </td>
                      <td className="py-3.5 px-3 border-b border-[#1d1d1b]/15 font-mono text-xs whitespace-nowrap">
                        <div className="font-bold">{entry.action}</div>
                        <div className="opacity-65">{entry.resource.tableName}</div>
                      </td>
                      <td className="py-3.5 px-3 border-b border-[#1d1d1b]/15 font-mono text-xs whitespace-nowrap">
                        {entry.matchedPolicyId ?? 'IMPLICIT_DENY'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Context Inspector */}
        <aside className="xl:col-span-4 bg-[#fffcf2] border-[3px] border-[#1d1d1b] rounded-[16px] brutal-shadow overflow-hidden">
          <div className="px-5 py-4 bg-[#1d1d1b] text-white font-extrabold uppercase tracking-[0.12em] text-[11px]">
            Audit Context Inspector
          </div>

          {!selectedLog ? (
            <div className="p-6 font-mono text-xs text-center opacity-65">
              Select an audit entry to inspect full context.
            </div>
          ) : (
            <div className="p-5 space-y-4 text-xs">
              <div>
                <span className="font-mono text-[10px] uppercase tracking-[0.18em] opacity-60 block mb-1">
                  Reason
                </span>
                <div className="font-mono font-bold leading-relaxed">{selectedLog.reason}</div>
              </div>

              <div className="grid grid-cols-2 gap-3 font-mono bg-white border-2 border-[#1d1d1b] rounded-lg p-3">
                <div>
                  <div className="text-[10px] uppercase opacity-60">Rows Returned</div>
                  <div className="font-bold tabular-nums">{selectedLog.rowsReturned}</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase opacity-60">Rows Filtered</div>
                  <div className="font-bold tabular-nums">{selectedLog.rowsFilteredOut}</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase opacity-60">Columns Masked</div>
                  <div className="font-bold">
                    {selectedLog.columnsMasked.length > 0
                      ? selectedLog.columnsMasked.join(', ')
                      : 'none'}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase opacity-60">Latency</div>
                  <div className="font-bold tabular-nums">{selectedLog.evaluationTimeMs} ms</div>
                </div>
              </div>

              <div>
                <span className="font-mono text-[10px] uppercase tracking-[0.18em] opacity-60 block mb-1.5">
                  Full Snapshot (JSON)
                </span>
                <pre className="p-3.5 bg-[#1d1d1b] text-[#00ffcc] rounded-lg font-mono text-[11px] leading-relaxed overflow-x-auto max-h-80">
                  {JSON.stringify(
                    {
                      logId: selectedLog.logId,
                      requestId: selectedLog.requestId,
                      decision: selectedLog.decision,
                      matchedPolicyId: selectedLog.matchedPolicyId,
                      obligations: selectedLog.obligations,
                      action: selectedLog.action,
                      user: {
                        id: selectedLog.user.id,
                        tenantId: selectedLog.user.tenantId,
                        department: selectedLog.user.department,
                        personaType: selectedLog.user.personaType,
                        clearanceLevel: selectedLog.user.clearanceLevel,
                        mfaVerified: selectedLog.user.mfaVerified,
                        region: selectedLog.user.region,
                      },
                      environment: selectedLog.environment,
                    },
                    null,
                    2,
                  )}
                </pre>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
