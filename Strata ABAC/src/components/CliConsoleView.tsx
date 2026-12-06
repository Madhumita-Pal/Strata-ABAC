import { Play, Terminal } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface CliConsoleViewProps {
  onExecuteCommand: (command: string) => Promise<{ lines: string[]; clear?: boolean }>;
}

interface TerminalBlock {
  id: string;
  command?: string;
  lines: string[];
}

const PRESET_COMMANDS = [
  'help',
  'personas',
  'tables',
  'query tenant_revenue_ledger --as maya --action READ',
  'query customer_pii_profiles --as priya --action READ_RAW_PII --hour 23',
  'query partner_settlement_batches --as jonas --action READ --ip partner-allowlist --region eu-west',
  'verify',
  'audit --limit 6',
];

export function CliConsoleView({ onExecuteCommand }: CliConsoleViewProps) {
  const [input, setInput] = useState('');
  const [running, setRunning] = useState(false);
  const [history, setHistory] = useState<string[]>([]);
  const [historyIdx, setHistoryIdx] = useState<number>(-1);
  const [blocks, setBlocks] = useState<TerminalBlock[]>([
    {
      id: 'welcome',
      lines: [
        'Strata ABAC Interactive Data Access CLI',
        'Connected to Policy Decision Point (/api/cli). Type "help" or click a preset command below.',
      ],
    },
  ]);

  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [blocks]);

  const runCommand = async (cmdText: string) => {
    const trimmed = cmdText.trim();
    if (!trimmed || running) return;

    setRunning(true);
    setHistory((prev) => [trimmed, ...prev.slice(0, 40)]);
    setHistoryIdx(-1);
    setInput('');

    try {
      const result = await onExecuteCommand(trimmed);
      if (result.clear) {
        setBlocks([]);
      } else {
        setBlocks((prev) => [
          ...prev,
          {
            id: `${Date.now()}-${Math.random()}`,
            command: trimmed,
            lines: result.lines,
          },
        ]);
      }
    } finally {
      setRunning(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (history.length === 0) return;
      const next = Math.min(history.length - 1, historyIdx + 1);
      setHistoryIdx(next);
      setInput(history[next]);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (historyIdx <= 0) {
        setHistoryIdx(-1);
        setInput('');
      } else {
        const next = historyIdx - 1;
        setHistoryIdx(next);
        setInput(history[next]);
      }
    }
  };

  return (
    <div className="space-y-6">
      {/* Quick Presets */}
      <div className="bg-white border-2 border-[#1d1d1b] rounded-[16px] p-5 brutal-shadow-sm">
        <div className="font-mono text-[11px] font-bold uppercase tracking-[0.15em] mb-3">
          Sample CLI Invocations (also runnable via node scripts/abac-cli.ts)
        </div>
        <div className="flex flex-wrap gap-2">
          {PRESET_COMMANDS.map((cmd) => (
            <button
              key={cmd}
              type="button"
              onClick={() => runCommand(cmd)}
              className="px-3 py-1.5 text-xs font-mono font-bold bg-[#fffcf2] hover:bg-[#00ffcc] text-[#1d1d1b] border-2 border-[#1d1d1b] rounded-lg transition-colors text-left cursor-pointer"
            >
              {cmd}
            </button>
          ))}
        </div>
      </div>

      {/* Terminal Output */}
      <div className="bg-[#1d1d1b] text-white border-[3px] border-[#1d1d1b] rounded-[18px] brutal-shadow-lg overflow-hidden">
        <div className="px-5 py-3 bg-[#1d1d1b] border-b-2 border-white/15 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2 font-mono font-bold text-[#00ffcc]">
            <Terminal className="w-4 h-4" />
            <span>strata-abac-cli</span>
          </div>
          <button
            type="button"
            onClick={() => setBlocks([])}
            className="font-mono text-xs text-white/70 hover:text-white cursor-pointer"
          >
            Clear
          </button>
        </div>

        <div
          ref={scrollRef}
          className="p-5 font-mono text-xs leading-relaxed h-[420px] overflow-y-auto space-y-4"
        >
          {blocks.map((block) => (
            <div key={block.id} className="space-y-1">
              {block.command && (
                <div className="text-[#afff00] font-bold">$ {block.command}</div>
              )}
              {block.lines.map((line, i) => (
                <div key={i} className="whitespace-pre text-white/90">
                  {line}
                </div>
              ))}
            </div>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            runCommand(input);
          }}
          className="border-t-2 border-white/15 bg-black/30 px-5 py-3 flex items-center gap-3"
        >
          <span className="font-mono text-xs text-[#afff00] font-bold shrink-0">$</span>
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder='Enter command (e.g. "query customer_pii_profiles --as maya --action READ")'
            className="flex-1 bg-transparent text-xs font-mono text-white placeholder:text-white/40 focus:outline-none border-none"
          />
          <button
            type="submit"
            disabled={running || !input.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-extrabold uppercase text-white bg-[#ff4d00] hover:bg-[#e64500] disabled:opacity-40 border-2 border-white/20 rounded-full cursor-pointer whitespace-nowrap"
          >
            <Play className="w-3 h-3" />
            <span>Run</span>
          </button>
        </form>
      </div>
    </div>
  );
}
