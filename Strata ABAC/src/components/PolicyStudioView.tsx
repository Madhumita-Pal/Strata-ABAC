import { Plus, RotateCcw, Search } from 'lucide-react';
import { useState } from 'react';
import type {
  ActionType,
  ConditionOperator,
  ObligationType,
  PolicyEffect,
  PolicyRule,
} from '../abac/types.ts';

interface PolicyStudioViewProps {
  policies: PolicyRule[];
  onTogglePolicy: (id: string, enabled: boolean) => void;
  onCreatePolicy: (policy: Omit<PolicyRule, 'id'>) => Promise<void>;
  onResetPolicies: () => Promise<void>;
}

const ALL_ACTIONS: ActionType[] = [
  'READ',
  'QUERY_AGGREGATE',
  'EXPORT_CSV',
  'READ_RAW_PII',
  'WRITE_ANNOTATION',
];

const ATTRIBUTE_PATHS = [
  'user.tenantId',
  'user.department',
  'user.personaType',
  'user.clearanceLevel',
  'user.mfaVerified',
  'user.contractActive',
  'user.region',
  'resource.classification',
  'resource.containsPii',
  'resource.ownerDepartment',
  'environment.ipZone',
  'environment.requestRegion',
  'environment.deviceTrust',
  'environment.timeOfDayHour',
  'environment.maintenanceWindow',
];

export function PolicyStudioView({
  policies,
  onTogglePolicy,
  onCreatePolicy,
  onResetPolicies,
}: PolicyStudioViewProps) {
  const [effectFilter, setEffectFilter] = useState<'ALL' | PolicyEffect>('ALL');
  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [effect, setEffect] = useState<PolicyEffect>('DENY');
  const [priority, setPriority] = useState(90);
  const [selectedActions, setSelectedActions] = useState<ActionType[]>(['READ']);
  const [attrPath, setAttrPath] = useState('environment.ipZone');
  const [operator, setOperator] = useState<ConditionOperator>('eq');
  const [condValue, setCondValue] = useState('public-internet');
  const [submitting, setSubmitting] = useState(false);

  const filtered = policies
    .slice()
    .sort((a, b) => b.priority - a.priority)
    .filter((p) => {
      if (effectFilter !== 'ALL' && p.effect !== effectFilter) return false;
      if (
        search.trim() &&
        !`${p.id} ${p.name} ${p.description}`.toLowerCase().includes(search.trim().toLowerCase())
      ) {
        return false;
      }
      return true;
    });

  const handleToggleAction = (action: ActionType) => {
    setSelectedActions((prev) =>
      prev.includes(action) ? prev.filter((a) => a !== action) : [...prev, action],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || selectedActions.length === 0) return;

    setSubmitting(true);
    try {
      let parsedValue: string | number | boolean = condValue;
      if (condValue === 'true') parsedValue = true;
      else if (condValue === 'false') parsedValue = false;
      else if (!Number.isNaN(Number(condValue)) && condValue.trim() !== '') {
        parsedValue = Number(condValue);
      }

      const obligations: ObligationType[] =
        effect === 'ALLOW' ? ['TENANT_ROW_ISOLATION', 'MASK_PII_IF_NOT_RAW'] : [];

      await onCreatePolicy({
        name: name.trim(),
        description: description.trim() || 'Custom attribute-based access policy.',
        effect,
        priority,
        enabled: true,
        targetActions: selectedActions,
        conditions: [
          {
            id: `c-${Date.now()}`,
            label: `${attrPath} ${operator} ${String(parsedValue)}`,
            attributePath: attrPath,
            operator,
            value: parsedValue,
          },
        ],
        obligations,
      });

      setName('');
      setDescription('');
      setShowCreate(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#fffcf2] rounded-lg border-2 border-[#1d1d1b]">
            {(['ALL', 'DENY', 'ALLOW'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setEffectFilter(tab)}
                className={`px-3 py-1.5 font-mono text-xs font-bold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  effectFilter === tab
                    ? 'bg-[#00ffcc] text-[#1d1d1b] border-2 border-[#1d1d1b]'
                    : 'text-[#1d1d1b]/65 hover:text-[#1d1d1b] border-2 border-transparent'
                }`}
              >
                {tab === 'ALL' ? 'All Rules' : tab}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#1d1d1b]/60 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter policies..."
              className="pl-8 pr-3 py-2 text-xs bg-white border-2 border-[#1d1d1b] rounded-lg text-[#1d1d1b] placeholder:text-[#1d1d1b]/40 focus:outline-none focus:ring-2 focus:ring-[#0087ff] w-56"
            />
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onResetPolicies}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#1d1d1b] bg-white border-2 border-[#1d1d1b] rounded-lg brutal-shadow-sm hover:bg-[#fffcf2] cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Defaults</span>
          </button>

          <button
            type="button"
            onClick={() => setShowCreate(!showCreate)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-extrabold uppercase tracking-wide text-white bg-[#0087ff] hover:bg-[#0073db] border-2 border-[#1d1d1b] rounded-full brutal-shadow-sm cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Policy Rule</span>
          </button>
        </div>
      </div>

      {/* Create Policy Form */}
      {showCreate && (
        <form
          onSubmit={handleSubmit}
          className="bg-[#fffcf2] border-[3px] border-[#1d1d1b] rounded-[16px] brutal-shadow p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-gaegu text-2xl font-bold text-[#1d1d1b]">
              Compose ABAC Policy Rule
            </h3>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="font-mono text-xs font-bold underline cursor-pointer"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="md:col-span-2">
              <label className="font-mono text-[11px] font-bold uppercase block mb-1.5">
                Rule Name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Block EU-West Exports During Audit"
                className="w-full px-3 py-2 text-xs bg-white border-2 border-[#1d1d1b] rounded-lg"
              />
            </div>

            <div>
              <label className="font-mono text-[11px] font-bold uppercase block mb-1.5">
                Effect
              </label>
              <select
                value={effect}
                onChange={(e) => setEffect(e.target.value as PolicyEffect)}
                className="w-full px-3 py-2 text-xs font-mono font-bold bg-white border-2 border-[#1d1d1b] rounded-lg"
              >
                <option value="DENY">DENY</option>
                <option value="ALLOW">ALLOW</option>
              </select>
            </div>

            <div>
              <label className="font-mono text-[11px] font-bold uppercase block mb-1.5">
                Priority
              </label>
              <input
                type="number"
                min={1}
                max={100}
                value={priority}
                onChange={(e) => setPriority(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs font-mono font-bold bg-white border-2 border-[#1d1d1b] rounded-lg tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="font-mono text-[11px] font-bold uppercase block mb-1.5">
              Description
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Explain compliance or business justification..."
              className="w-full px-3 py-2 text-xs bg-white border-2 border-[#1d1d1b] rounded-lg"
            />
          </div>

          <div>
            <label className="font-mono text-[11px] font-bold uppercase block mb-1.5">
              Target Actions
            </label>
            <div className="flex flex-wrap gap-2">
              {ALL_ACTIONS.map((act) => (
                <button
                  key={act}
                  type="button"
                  onClick={() => handleToggleAction(act)}
                  className={`px-3 py-1.5 text-xs font-mono font-bold rounded-lg border-2 border-[#1d1d1b] cursor-pointer transition-colors ${
                    selectedActions.includes(act)
                      ? 'bg-[#0087ff] text-white'
                      : 'bg-white text-[#1d1d1b]'
                  }`}
                >
                  {act}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
            <div>
              <label className="font-mono text-[11px] font-bold uppercase block mb-1.5">
                Attribute Path
              </label>
              <select
                value={attrPath}
                onChange={(e) => setAttrPath(e.target.value)}
                className="w-full px-2.5 py-2 text-xs font-mono bg-white border-2 border-[#1d1d1b] rounded-lg"
              >
                {ATTRIBUTE_PATHS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="font-mono text-[11px] font-bold uppercase block mb-1.5">
                Operator
              </label>
              <select
                value={operator}
                onChange={(e) => setOperator(e.target.value as ConditionOperator)}
                className="w-full px-2.5 py-2 text-xs font-mono bg-white border-2 border-[#1d1d1b] rounded-lg"
              >
                <option value="eq">eq (==)</option>
                <option value="neq">neq (!=)</option>
                <option value="gte">gte (&gt;=)</option>
                <option value="lte">lte (&lt;=)</option>
              </select>
            </div>

            <div>
              <label className="font-mono text-[11px] font-bold uppercase block mb-1.5">
                Comparison Value
              </label>
              <input
                type="text"
                required
                value={condValue}
                onChange={(e) => setCondValue(e.target.value)}
                className="w-full px-2.5 py-2 text-xs font-mono bg-white border-2 border-[#1d1d1b] rounded-lg"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-2.5 text-xs font-extrabold uppercase tracking-wide text-white bg-[#ff4d00] hover:bg-[#e64500] border-2 border-[#1d1d1b] rounded-full brutal-shadow-sm cursor-pointer"
            >
              {submitting ? 'Saving...' : 'Save Policy Rule'}
            </button>
          </div>
        </form>
      )}

      {/* Policy Cards */}
      <div className="space-y-4">
        {filtered.length === 0 ? (
          <div className="p-8 text-center font-mono text-xs border-2 border-[#1d1d1b] rounded-xl bg-[#fffcf2]">
            No policy rules match the current filter.
          </div>
        ) : (
          filtered.map((policy) => (
            <div
              key={policy.id}
              className={`p-5 border-2 border-[#1d1d1b] rounded-[14px] brutal-shadow-sm transition-opacity ${
                policy.enabled ? 'bg-white' : 'bg-[#fffcf2] opacity-60'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-2 max-w-3xl">
                  <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono">
                    <span
                      className={`font-bold px-2.5 py-0.5 rounded border-2 border-[#1d1d1b] ${
                        policy.effect === 'DENY' ? 'bg-[#ffd6df]' : 'bg-[#afff00]'
                      }`}
                    >
                      {policy.effect}
                    </span>
                    <span className="font-bold text-[#1d1d1b]">{policy.id}</span>
                    <span className="opacity-40">·</span>
                    <span className="tabular-nums">P{policy.priority}</span>
                    <span className="opacity-40">·</span>
                    <span className="text-[#1d1d1b]/75">
                      {policy.targetActions.join(', ')}
                    </span>
                  </div>

                  <h3 className="text-base font-extrabold text-[#1d1d1b]">{policy.name}</h3>
                  <p className="text-xs text-[#1d1d1b]/75">{policy.description}</p>

                  <div className="pt-1 flex flex-wrap gap-2">
                    {policy.conditions.map((cond) => (
                      <span
                        key={cond.id}
                        className="text-[11px] font-mono bg-[#fffcf2] border border-[#1d1d1b] rounded-md px-2.5 py-1"
                      >
                        {cond.attributePath}{' '}
                        <strong className="text-[#0087ff]">{cond.operator}</strong>{' '}
                        {cond.targetAttrPath
                          ? cond.targetAttrPath
                          : JSON.stringify(cond.value)}
                      </span>
                    ))}
                  </div>

                  {policy.obligations.length > 0 && (
                    <div className="font-mono text-[11px] text-[#1d1d1b]/80 pt-1">
                      <strong>Obligations:</strong> {policy.obligations.join(' · ')}
                    </div>
                  )}
                </div>

                <label className="inline-flex items-center gap-2 font-mono text-xs font-bold cursor-pointer shrink-0 px-3 py-1.5 border-2 border-[#1d1d1b] rounded-lg bg-[#fffcf2]">
                  <input
                    type="checkbox"
                    checked={policy.enabled}
                    onChange={(e) => onTogglePolicy(policy.id, e.target.checked)}
                    className="w-4 h-4 accent-[#0087ff]"
                  />
                  <span>{policy.enabled ? 'ENABLED' : 'DISABLED'}</span>
                </label>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
