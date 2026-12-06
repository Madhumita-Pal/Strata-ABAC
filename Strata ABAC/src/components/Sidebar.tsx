import {
  CheckSquare,
  Database,
  FileText,
  Shield,
  Terminal,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type { UserAttributes } from '../abac/types.ts';

export type ActiveTab = 'explorer' | 'policies' | 'scenarios' | 'audit' | 'cli';

interface SidebarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  personas: UserAttributes[];
  activePersona: UserAttributes;
  onSelectPersona: (persona: UserAttributes) => void;
  auditCount: number;
  policyCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: { id: ActiveTab; label: string; icon: typeof Database }[] = [
  { id: 'explorer', label: 'Data Explorer', icon: Database },
  { id: 'policies', label: 'Policy Studio', icon: Shield },
  { id: 'scenarios', label: 'Scenario Matrix', icon: CheckSquare },
  { id: 'audit', label: 'Audit Logs', icon: FileText },
  { id: 'cli', label: 'CLI Workbench', icon: Terminal },
];

export function PersonaAvatar({
  persona,
  sizeClass = 'w-11 h-11',
}: {
  persona: UserAttributes;
  sizeClass?: string;
}) {
  const [imgError, setImgError] = useState(false);
  const initials = persona.name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  if (imgError) {
    return (
      <div
        className={`${sizeClass} rounded-full border-2 border-[#1d1d1b] bg-[#fffcf2] text-[#1d1d1b] flex items-center justify-center text-xs font-extrabold shrink-0`}
        aria-label={persona.name}
      >
        {initials}
      </div>
    );
  }

  return (
    <img
      src={persona.avatarUrl}
      alt={`${persona.name} portrait`}
      referrerPolicy="no-referrer"
      onError={() => setImgError(true)}
      className={`${sizeClass} rounded-full object-cover border-2 border-[#1d1d1b] shrink-0 bg-slate-100`}
    />
  );
}

export function Sidebar({
  activeTab,
  onSelectTab,
  personas,
  activePersona,
  onSelectPersona,
  auditCount,
  policyCount,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const navContent = (
    <div className="flex flex-col h-full bg-white border-r-[3px] border-[#1d1d1b] w-[300px] lg:w-[310px] overflow-y-auto">
      {/* Navigation Header */}
      <div className="px-6 py-5 bg-[#1d1d1b] text-white font-extrabold uppercase tracking-[0.12em] text-[11px] sticky top-0 z-10 flex items-center justify-between">
        <span>Navigation</span>
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden p-1 rounded text-white/80 hover:text-white"
          aria-label="Close navigation"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="p-5 border-b-2 border-[#1d1d1b]/15 space-y-2" aria-label="Primary navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          const count =
            item.id === 'audit' ? auditCount : item.id === 'policies' ? policyCount : null;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectTab(item.id);
                onCloseMobile();
              }}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-sm transition-all whitespace-nowrap cursor-pointer ${
                isActive
                  ? 'bg-[#00ffcc] text-[#1d1d1b] border-2 border-[#1d1d1b] font-bold brutal-shadow-sm'
                  : 'text-[#1d1d1b]/65 hover:text-[#1d1d1b] hover:bg-[#fffcf2] border-2 border-transparent font-medium'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </span>
              {count !== null && (
                <span className="font-mono text-xs font-bold tabular-nums opacity-80">
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Simulation Mode Header */}
      <div className="px-6 py-5 bg-[#1d1d1b] text-white font-extrabold uppercase tracking-[0.12em] text-[11px] sticky top-0 z-10">
        Simulation Mode
      </div>

      <div className="p-5 space-y-3 flex-1">
        {personas.map((persona) => {
          const isSelected = activePersona.id === persona.id;
          const shortRole =
            persona.personaType === 'external-partner'
              ? 'Partner'
              : persona.department === 'compliance'
                ? 'Auditor'
                : 'Analyst';

          return (
            <button
              key={persona.id}
              type="button"
              onClick={() => {
                onSelectPersona(persona);
                onCloseMobile();
              }}
              className={`w-full flex items-center gap-3 p-3.5 border-2 border-[#1d1d1b] rounded-[12px] text-left transition-all cursor-pointer ${
                isSelected
                  ? 'bg-[#0087ff] text-white translate-x-[2px] translate-y-[2px] brutal-shadow-sm'
                  : 'bg-white text-[#1d1d1b] hover:bg-[#fffcf2] brutal-shadow'
              }`}
            >
              <PersonaAvatar persona={persona} sizeClass="w-11 h-11" />
              <div className="min-w-0 flex-1">
                <div className="font-extrabold text-sm leading-tight truncate">
                  {persona.name}
                </div>
                <div
                  className={`font-mono text-[11px] mt-0.5 truncate ${
                    isSelected ? 'text-white/90' : 'text-[#1d1d1b]/70'
                  }`}
                >
                  {shortRole} · L{persona.clearanceLevel} · {persona.tenantId}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:flex shrink-0 h-full">{navContent}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#1d1d1b]/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-50 flex h-full">{navContent}</div>
        </div>
      )}
    </>
  );
}
