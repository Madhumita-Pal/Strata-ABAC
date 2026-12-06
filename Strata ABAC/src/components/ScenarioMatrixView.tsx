import { CheckCircle2, Play, XCircle } from 'lucide-react';
import type { ScenarioRunResult, UserAttributes } from '../abac/types.ts';
import { PersonaAvatar } from './Sidebar.tsx';

interface ScenarioMatrixViewProps {
  results: ScenarioRunResult[];
  personas: UserAttributes[];
  running: boolean;
  onRunSuite: () => void;
  onLoadScenarioInExplorer: (result: ScenarioRunResult) => void;
}

export function ScenarioMatrixView({
  results,
  personas,
  running,
  onRunSuite,
  onLoadScenarioInExplorer,
}: ScenarioMatrixViewProps) {
  const passedCount = results.filter((r) => r.passed).length;
  const allowCount = results.filter((r) => r.decision.decision === 'ALLOW').length;
  const denyCount = results.filter((r) => r.decision.decision === 'DENY').length;

  return (
    <div className="space-y-8">
      {/* Bold Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-[#afff00] border-[3px] border-[#1d1d1b] rounded-[16px] p-5 brutal-shadow">
          <div className="font-mono text-[10px] uppercase tracking-[0.18em] font-bold">
            Verification Pass Rate
          </div>
          <div className="text-3xl font-black font-mono tabular-nums mt-1">
            {passedCount}/{results.length}
          </div>
        </div>

        <div className="bg-white border-2 border-[#1d1d1b] rounded-[16px] p-5 brutal-shadow-sm">
          <div className="font-mono text-[10px] uppercase tracking-[0.18em] opacity-60">
            Permitted Scenarios
          </div>
          <div className="text-3xl font-black font-mono tabular-nums mt-1 text-[#0087ff]">
            {allowCount}
          </div>
        </div>

        <div className="bg-white border-2 border-[#1d1d1b] rounded-[16px] p-5 brutal-shadow-sm">
          <div className="font-mono text-[10px] uppercase tracking-[0.18em] opacity-60">
            Denied Scenarios
          </div>
          <div className="text-3xl font-black font-mono tabular-nums mt-1 text-[#ff4d00]">
            {denyCount}
          </div>
        </div>

        <div className="bg-[#fffcf2] border-2 border-[#1d1d1b] rounded-[16px] p-5 flex items-center justify-between gap-2">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.15em] opacity-60">
              Live Suite
            </div>
            <div className="text-xs font-bold mt-0.5">Verify policies</div>
          </div>
          <button
            type="button"
            onClick={onRunSuite}
            disabled={running}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-extrabold uppercase text-white bg-[#ff4d00] hover:bg-[#e64500] disabled:opacity-60 border-2 border-[#1d1d1b] rounded-full brutal-shadow-sm cursor-pointer whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{running ? 'Running...' : 'Re-Run'}</span>
          </button>
        </div>
      </div>

      {/* Scenarios Table */}
      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-0">
          <thead>
            <tr>
              <th className="font-gaegu text-xl font-bold py-3 px-3 border-b-2 border-[#1d1d1b] text-left">
                Scenario
              </th>
              <th className="font-gaegu text-xl font-bold py-3 px-3 border-b-2 border-[#1d1d1b] text-left">
                Persona
              </th>
              <th className="font-gaegu text-xl font-bold py-3 px-3 border-b-2 border-[#1d1d1b] text-left">
                Resource & Action
              </th>
              <th className="font-gaegu text-xl font-bold py-3 px-3 border-b-2 border-[#1d1d1b] text-left">
                Decision
              </th>
              <th className="font-gaegu text-xl font-bold py-3 px-3 border-b-2 border-[#1d1d1b] text-left">
                Enforcement
              </th>
              <th className="font-gaegu text-xl font-bold py-3 px-3 border-b-2 border-[#1d1d1b] text-left">
                Status
              </th>
              <th className="font-gaegu text-xl font-bold py-3 px-3 border-b-2 border-[#1d1d1b] text-right">
                Replay
              </th>
            </tr>
          </thead>
          <tbody>
            {results.map((item) => {
              const persona = personas.find((p) => p.id === item.scenario.personaId);
              return (
                <tr key={item.scenario.id} className="hover:bg-[#fffcf2] transition-colors">
                  <td className="py-4 px-3 border-b border-[#1d1d1b]/15 max-w-xs">
                    <div className="font-mono text-[11px] font-bold text-[#1d1d1b]/60">
                      {item.scenario.id}
                    </div>
                    <div className="font-extrabold text-sm text-[#1d1d1b] mt-0.5">
                      {item.scenario.title}
                    </div>
                    <div className="text-xs text-[#1d1d1b]/70 mt-0.5 leading-relaxed">
                      {item.scenario.description}
                    </div>
                  </td>

                  <td className="py-4 px-3 border-b border-[#1d1d1b]/15 whitespace-nowrap">
                    {persona && (
                      <div className="flex items-center gap-2.5">
                        <PersonaAvatar persona={persona} sizeClass="w-8 h-8" />
                        <div>
                          <div className="font-bold text-xs">{persona.name}</div>
                          <div className="font-mono text-[11px] opacity-65">
                            {persona.tenantId} · L{persona.clearanceLevel}
                          </div>
                        </div>
                      </div>
                    )}
                  </td>

                  <td className="py-4 px-3 border-b border-[#1d1d1b]/15 whitespace-nowrap font-mono text-xs">
                    <div className="font-bold">{item.scenario.tableName}</div>
                    <div className="opacity-65 mt-0.5">{item.scenario.action}</div>
                  </td>

                  <td className="py-4 px-3 border-b border-[#1d1d1b]/15 whitespace-nowrap font-mono text-xs">
                    <span
                      className={`inline-flex items-center gap-1.5 font-bold px-2 py-0.5 rounded border border-[#1d1d1b] ${
                        item.decision.decision === 'ALLOW' ? 'bg-[#afff00]' : 'bg-[#ffd6df]'
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full border border-[#1d1d1b] ${
                          item.decision.decision === 'ALLOW' ? 'bg-[#00ff88]' : 'bg-[#ff0044]'
                        }`}
                      />
                      <span>{item.decision.decision}</span>
                    </span>
                    <div className="text-[11px] opacity-65 mt-1">
                      {item.decision.matchedPolicyId ?? 'IMPLICIT_DENY'}
                    </div>
                  </td>

                  <td className="py-4 px-3 border-b border-[#1d1d1b]/15 whitespace-nowrap font-mono text-xs tabular-nums">
                    <div>
                      {item.enforcement.rowsReturned} rows · {item.enforcement.rowsFilteredOut}{' '}
                      filtered
                    </div>
                    <div className="text-[11px] opacity-65 mt-0.5">
                      {item.enforcement.columnsMasked.length > 0
                        ? `Masked: ${item.enforcement.columnsMasked.join(', ')}`
                        : 'Unmasked'}
                    </div>
                  </td>

                  <td className="py-4 px-3 border-b border-[#1d1d1b]/15 whitespace-nowrap font-mono text-xs">
                    {item.passed ? (
                      <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>PASS</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-bold text-[#ff4d00]">
                        <XCircle className="w-4 h-4" />
                        <span>FAIL</span>
                      </span>
                    )}
                  </td>

                  <td className="py-4 px-3 border-b border-[#1d1d1b]/15 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onLoadScenarioInExplorer(item)}
                      className="px-3 py-1.5 font-mono text-xs font-bold bg-[#00ffcc] hover:bg-[#afff00] border-2 border-[#1d1d1b] rounded-lg cursor-pointer transition-colors"
                    >
                      Inspect
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
