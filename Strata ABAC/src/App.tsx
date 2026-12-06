import { Menu, Play } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { DEFAULT_ENVIRONMENT, DEFAULT_POLICIES, PERSONAS } from './abac/data.ts';
import type {
  ActionType,
  AuditLogEntry,
  DecisionResult,
  EnforcementResult,
  EnvironmentAttributes,
  PolicyRule,
  ResourceAttributes,
  ScenarioRunResult,
  UserAttributes,
} from './abac/types.ts';
import { AuditLogsView } from './components/AuditLogsView.tsx';
import { CliConsoleView } from './components/CliConsoleView.tsx';
import { DataExplorerView } from './components/DataExplorerView.tsx';
import { PolicyStudioView } from './components/PolicyStudioView.tsx';
import { ScenarioMatrixView } from './components/ScenarioMatrixView.tsx';
import { PersonaAvatar, Sidebar, type ActiveTab } from './components/Sidebar.tsx';

interface TableSummary {
  attributes: ResourceAttributes;
  columns: { key: string; label: string; numeric?: boolean; pii?: boolean }[];
  totalRows: number;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('explorer');
  const [mobileOpen, setMobileOpen] = useState(false);

  const [personas, setPersonas] = useState<UserAttributes[]>(PERSONAS);
  const [tables, setTables] = useState<TableSummary[]>([]);
  const [policies, setPolicies] = useState<PolicyRule[]>(DEFAULT_POLICIES);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [scenarioResults, setScenarioResults] = useState<ScenarioRunResult[]>([]);

  // Active Data Explorer state
  const [selectedUser, setSelectedUser] = useState<UserAttributes>(PERSONAS[0]);
  const [selectedTableName, setSelectedTableName] = useState<string>('tenant_revenue_ledger');
  const [selectedAction, setSelectedAction] = useState<ActionType>('READ');
  const [environment, setEnvironment] = useState<EnvironmentAttributes>(DEFAULT_ENVIRONMENT);

  const [decision, setDecision] = useState<DecisionResult | null>(null);
  const [enforcement, setEnforcement] = useState<EnforcementResult | null>(null);
  const [evaluating, setEvaluating] = useState(false);
  const [runningSuite, setRunningSuite] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const evaluateRequest = useCallback(
    async (
      user: UserAttributes,
      tableName: string,
      action: ActionType,
      env: EnvironmentAttributes,
    ) => {
      setEvaluating(true);
      setErrorMsg(null);
      try {
        const res = await fetch('/api/evaluate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            user,
            tableName,
            action,
            environment: env,
            source: 'dashboard',
          }),
        });
        if (!res.ok) {
          const err = await res.json();
          throw new Error(err.error || 'Evaluation request failed');
        }
        const data = (await res.json()) as {
          decision: DecisionResult;
          enforcement: EnforcementResult;
          auditLog: AuditLogEntry;
        };
        setDecision(data.decision);
        setEnforcement(data.enforcement);
        setAuditLogs((prev) => [data.auditLog, ...prev].slice(0, 250));
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to evaluate policy decision');
      } finally {
        setEvaluating(false);
      }
    },
    [],
  );

  const runSuite = useCallback(async () => {
    setRunningSuite(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/verify', { method: 'POST' });
      if (!res.ok) throw new Error('Failed to run verification suite');
      const data = (await res.json()) as {
        results: ScenarioRunResult[];
        auditLogs: AuditLogEntry[];
      };
      setScenarioResults(data.results);
      setAuditLogs(data.auditLogs);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Verification suite error');
    } finally {
      setRunningSuite(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function bootstrap() {
      try {
        const res = await fetch('/api/bootstrap');
        if (!res.ok) throw new Error('Failed to load ABAC platform configuration');
        const data = await res.json();
        if (cancelled) return;

        setPersonas(data.personas);
        setTables(data.tables);
        setPolicies(data.policies);
        setAuditLogs(data.auditLogs);

        const initialUser = data.personas[0];
        const initialTable = data.tables[0]?.attributes.tableName ?? 'tenant_revenue_ledger';
        setSelectedUser(initialUser);
        setSelectedTableName(initialTable);

        const [evalRes, verifyRes] = await Promise.all([
          fetch('/api/evaluate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              user: initialUser,
              tableName: initialTable,
              action: 'READ',
              environment: data.defaultEnvironment,
              source: 'dashboard',
            }),
          }),
          fetch('/api/verify', { method: 'POST' }),
        ]);

        if (!cancelled && evalRes.ok) {
          const evalData = await evalRes.json();
          setDecision(evalData.decision);
          setEnforcement(evalData.enforcement);
        }
        if (!cancelled && verifyRes.ok) {
          const verifyData = await verifyRes.json();
          setScenarioResults(verifyData.results);
          setAuditLogs(verifyData.auditLogs);
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : 'Initialization error');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    bootstrap();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSelectPersona = (persona: UserAttributes) => {
    const nextUser = { ...persona };
    const nextEnv: EnvironmentAttributes = {
      ...environment,
      requestRegion: persona.region,
      ipZone: persona.personaType === 'external-partner' ? 'partner-allowlist' : 'corporate-vpn',
    };
    setSelectedUser(nextUser);
    setEnvironment(nextEnv);
    evaluateRequest(nextUser, selectedTableName, selectedAction, nextEnv);
  };

  const handleUpdateUserAttr = <K extends keyof UserAttributes>(
    key: K,
    value: UserAttributes[K],
  ) => {
    const nextUser = { ...selectedUser, [key]: value };
    setSelectedUser(nextUser);
    evaluateRequest(nextUser, selectedTableName, selectedAction, environment);
  };

  const handleSelectTable = (tableName: string) => {
    setSelectedTableName(tableName);
    evaluateRequest(selectedUser, tableName, selectedAction, environment);
  };

  const handleSelectAction = (action: ActionType) => {
    setSelectedAction(action);
    evaluateRequest(selectedUser, selectedTableName, action, environment);
  };

  const handleUpdateEnv = <K extends keyof EnvironmentAttributes>(
    key: K,
    value: EnvironmentAttributes[K],
  ) => {
    const nextEnv = { ...environment, [key]: value };
    setEnvironment(nextEnv);
    evaluateRequest(selectedUser, selectedTableName, selectedAction, nextEnv);
  };

  const handleResetOverrides = () => {
    const basePersona = personas.find((p) => p.id === selectedUser.id) ?? personas[0];
    const nextEnv: EnvironmentAttributes = {
      ...DEFAULT_ENVIRONMENT,
      requestRegion: basePersona.region,
      ipZone:
        basePersona.personaType === 'external-partner' ? 'partner-allowlist' : 'corporate-vpn',
    };
    setSelectedUser({ ...basePersona });
    setEnvironment(nextEnv);
    evaluateRequest(basePersona, selectedTableName, selectedAction, nextEnv);
  };

  const handleTogglePolicy = async (id: string, enabled: boolean) => {
    const res = await fetch(`/api/policies/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled }),
    });
    if (res.ok) {
      const data = await res.json();
      setPolicies(data.policies);
      evaluateRequest(selectedUser, selectedTableName, selectedAction, environment);
    }
  };

  const handleCreatePolicy = async (policy: Omit<PolicyRule, 'id'>) => {
    const res = await fetch('/api/policies', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(policy),
    });
    if (res.ok) {
      const data = await res.json();
      setPolicies(data.policies);
      evaluateRequest(selectedUser, selectedTableName, selectedAction, environment);
    }
  };

  const handleResetPolicies = async () => {
    const res = await fetch('/api/policies/reset', { method: 'POST' });
    if (res.ok) {
      const data = await res.json();
      setPolicies(data.policies);
      evaluateRequest(selectedUser, selectedTableName, selectedAction, environment);
    }
  };

  const handleClearLogs = async () => {
    const res = await fetch('/api/audit-logs', { method: 'DELETE' });
    if (res.ok) {
      setAuditLogs([]);
    }
  };

  const handleCliCommand = async (command: string) => {
    const res = await fetch('/api/cli', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ command }),
    });
    const data = await res.json();
    if (Array.isArray(data.auditLogs)) {
      setAuditLogs(data.auditLogs);
    }
    return { lines: data.lines ?? [], clear: Boolean(data.clear) };
  };

  const handleLoadScenarioInExplorer = (item: ScenarioRunResult) => {
    const basePersona = personas.find((p) => p.id === item.scenario.personaId) ?? personas[0];
    const nextUser = { ...basePersona, ...item.scenario.userOverrides };
    const nextEnv = { ...DEFAULT_ENVIRONMENT, ...item.scenario.environmentOverrides };
    setSelectedUser(nextUser);
    setSelectedTableName(item.scenario.tableName);
    setSelectedAction(item.scenario.action);
    setEnvironment(nextEnv);
    setActiveTab('explorer');
    evaluateRequest(nextUser, item.scenario.tableName, item.scenario.action, nextEnv);
  };

  return (
    <div className="min-h-screen lg:h-screen flex flex-col bg-[#fffcf2] text-[#1d1d1b] lg:overflow-hidden">
      {/* Bold Variation 6 Header */}
      <header className="px-5 lg:px-10 py-4 bg-white border-b-[3px] border-[#1d1d1b] flex items-center justify-between gap-4 shrink-0 z-20">
        <div className="flex items-center gap-4 min-w-0">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="lg:hidden p-2 rounded-lg border-2 border-[#1d1d1b] bg-[#fffcf2] hover:bg-[#00ffcc]"
            aria-label="Open navigation"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="font-gaegu text-3xl sm:text-[2.5rem] leading-none text-[#1d1d1b] whitespace-nowrap">
            Strata ABAC
          </span>
        </div>

        <div className="flex items-center gap-4 sm:gap-6 shrink-0">
          <div className="hidden md:block font-mono text-[11px] uppercase tracking-[0.18em] text-[#1d1d1b]/65">
            Active Trace / {decision?.requestId ?? '#init'}
          </div>

          <button
            type="button"
            onClick={() => {
              runSuite();
              setActiveTab('scenarios');
            }}
            disabled={runningSuite}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-extrabold uppercase tracking-wide text-white bg-[#ff4d00] hover:bg-[#e64500] disabled:opacity-60 border-2 border-[#1d1d1b] rounded-full brutal-shadow-sm cursor-pointer whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">
              {runningSuite ? 'Running Suite...' : 'Run Verification Suite'}
            </span>
            <span className="sm:hidden">{runningSuite ? 'Running...' : 'Verify'}</span>
          </button>

          <PersonaAvatar persona={selectedUser} sizeClass="w-9 h-9" />
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="flex-1 flex min-h-0">
        <Sidebar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          personas={personas}
          activePersona={selectedUser}
          onSelectPersona={handleSelectPersona}
          auditCount={auditLogs.length}
          policyCount={policies.filter((p) => p.enabled).length}
          mobileOpen={mobileOpen}
          onCloseMobile={() => setMobileOpen(false)}
        />

        <main className="flex-1 min-w-0 h-full overflow-y-auto lg:overflow-hidden">
          {errorMsg && (
            <div className="m-4 p-4 bg-[#ffd6df] border-2 border-[#1d1d1b] rounded-xl font-mono text-xs font-bold flex items-center justify-between">
              <span>{errorMsg}</span>
              <button
                type="button"
                onClick={() => setErrorMsg(null)}
                className="underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {loading ? (
            <div className="p-8 grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="h-80 bg-white border-[3px] border-[#1d1d1b] rounded-[20px] animate-pulse" />
              <div className="h-80 bg-white border-[3px] border-[#1d1d1b] rounded-[20px] animate-pulse" />
            </div>
          ) : (
            <>
              {activeTab === 'explorer' && (
                <DataExplorerView
                  selectedUser={selectedUser}
                  onUpdateUserAttr={handleUpdateUserAttr}
                  tables={tables}
                  selectedTableName={selectedTableName}
                  onSelectTable={handleSelectTable}
                  selectedAction={selectedAction}
                  onSelectAction={handleSelectAction}
                  environment={environment}
                  onUpdateEnv={handleUpdateEnv}
                  onResetOverrides={handleResetOverrides}
                  onEvaluate={() =>
                    evaluateRequest(selectedUser, selectedTableName, selectedAction, environment)
                  }
                  evaluating={evaluating}
                  decision={decision}
                  enforcement={enforcement}
                />
              )}

              {activeTab === 'policies' && (
                <div className="h-full overflow-y-auto bg-white">
                  <div className="px-6 py-5 bg-[#1d1d1b] text-white font-extrabold uppercase tracking-[0.12em] text-[11px] sticky top-0 z-10">
                    Workspace / Policy Studio
                  </div>
                  <div className="p-6 lg:p-8">
                    <PolicyStudioView
                      policies={policies}
                      onTogglePolicy={handleTogglePolicy}
                      onCreatePolicy={handleCreatePolicy}
                      onResetPolicies={handleResetPolicies}
                    />
                  </div>
                </div>
              )}

              {activeTab === 'scenarios' && (
                <div className="h-full overflow-y-auto bg-white">
                  <div className="px-6 py-5 bg-[#1d1d1b] text-white font-extrabold uppercase tracking-[0.12em] text-[11px] sticky top-0 z-10">
                    Workspace / Scenario Verification Matrix
                  </div>
                  <div className="p-6 lg:p-8">
                    <ScenarioMatrixView
                      results={scenarioResults}
                      personas={personas}
                      running={runningSuite}
                      onRunSuite={runSuite}
                      onLoadScenarioInExplorer={handleLoadScenarioInExplorer}
                    />
                  </div>
                </div>
              )}

              {activeTab === 'audit' && (
                <div className="h-full overflow-y-auto bg-white">
                  <div className="px-6 py-5 bg-[#1d1d1b] text-white font-extrabold uppercase tracking-[0.12em] text-[11px] sticky top-0 z-10">
                    Workspace / Compliance Audit Logs
                  </div>
                  <div className="p-6 lg:p-8">
                    <AuditLogsView logs={auditLogs} onClearLogs={handleClearLogs} />
                  </div>
                </div>
              )}

              {activeTab === 'cli' && (
                <div className="h-full overflow-y-auto bg-[#fffcf2]">
                  <div className="px-6 py-5 bg-[#1d1d1b] text-white font-extrabold uppercase tracking-[0.12em] text-[11px] sticky top-0 z-10">
                    Workspace / CLI Workbench
                  </div>
                  <div className="p-6 lg:p-8">
                    <CliConsoleView onExecuteCommand={handleCliCommand} />
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
