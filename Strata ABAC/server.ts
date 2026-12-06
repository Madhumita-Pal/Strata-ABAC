import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { executeCliCommand } from './src/abac/cli.ts';
import { ANALYTICS_TABLES, DEFAULT_ENVIRONMENT, DEFAULT_POLICIES, PERSONAS, VERIFICATION_SCENARIOS } from './src/abac/data.ts';
import { runAccessPipeline, runVerificationSuite } from './src/abac/pdp.ts';
import type { ActionType, AuditLogEntry, EnvironmentAttributes, PolicyRule, UserAttributes } from './src/abac/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let policies: PolicyRule[] = DEFAULT_POLICIES.map((p) => ({
  ...p,
  targetActions: [...p.targetActions],
  conditions: p.conditions.map((c) => ({ ...c })),
  obligations: [...p.obligations],
}));

let auditLogs: AuditLogEntry[] = [];

function seedInitialAuditLogs() {
  if (auditLogs.length > 0) return;
  const initialSuite = runVerificationSuite(policies);
  auditLogs = initialSuite.map((r) => r.auditLog).reverse();
}

seedInitialAuditLogs();

function appendAuditLog(entry: AuditLogEntry) {
  auditLogs.unshift(entry);
  if (auditLogs.length > 250) {
    auditLogs = auditLogs.slice(0, 250);
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/bootstrap', (_req, res) => {
    res.json({
      personas: PERSONAS,
      defaultEnvironment: DEFAULT_ENVIRONMENT,
      tables: ANALYTICS_TABLES.map((t) => ({
        attributes: t.attributes,
        columns: t.columns,
        totalRows: t.rows.length,
      })),
      policies,
      scenarios: VERIFICATION_SCENARIOS,
      auditLogs,
    });
  });

  app.post('/api/evaluate', (req, res) => {
    try {
      const body = req.body as {
        user?: UserAttributes;
        tableName?: string;
        action?: ActionType;
        environment?: EnvironmentAttributes;
        source?: 'dashboard' | 'scenario-suite' | 'cli';
      };

      if (!body.user || !body.tableName || !body.action || !body.environment) {
        res.status(400).json({ error: 'Missing required fields: user, tableName, action, environment' });
        return;
      }

      const result = runAccessPipeline(
        {
          user: body.user,
          tableName: body.tableName,
          action: body.action,
          environment: body.environment,
          source: body.source ?? 'dashboard',
        },
        policies,
      );

      appendAuditLog(result.auditLog);
      res.json(result);
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Evaluation failed' });
    }
  });

  app.post('/api/verify', (_req, res) => {
    const results = runVerificationSuite(policies);
    for (const r of results) {
      appendAuditLog(r.auditLog);
    }
    res.json({
      results,
      auditLogs,
    });
  });

  app.post('/api/cli', (req, res) => {
    const command = typeof req.body?.command === 'string' ? req.body.command : '';
    const output = executeCliCommand(command, {
      policies,
      auditLogs,
      appendAuditLog,
    });
    res.json({
      ...output,
      auditLogs,
    });
  });

  app.patch('/api/policies/:id', (req, res) => {
    const { id } = req.params;
    const idx = policies.findIndex((p) => p.id === id);
    if (idx === -1) {
      res.status(404).json({ error: `Policy ${id} not found` });
      return;
    }

    const patch = req.body as Partial<PolicyRule>;
    policies[idx] = {
      ...policies[idx],
      ...(typeof patch.enabled === 'boolean' ? { enabled: patch.enabled } : {}),
      ...(typeof patch.priority === 'number' ? { priority: patch.priority } : {}),
      ...(patch.effect === 'ALLOW' || patch.effect === 'DENY' ? { effect: patch.effect } : {}),
    };

    res.json({ policy: policies[idx], policies });
  });

  app.post('/api/policies', (req, res) => {
    const body = req.body as Partial<PolicyRule>;
    if (!body.name || !body.effect || !Array.isArray(body.targetActions) || !Array.isArray(body.conditions)) {
      res.status(400).json({ error: 'Invalid policy payload' });
      return;
    }

    const newPolicy: PolicyRule = {
      id: body.id && body.id.trim() ? body.id.trim() : `POL-${body.effect}-${Math.floor(200 + Math.random() * 700)}`,
      name: body.name.trim(),
      description: body.description?.trim() || 'Custom ABAC policy rule.',
      effect: body.effect,
      priority: typeof body.priority === 'number' ? body.priority : body.effect === 'DENY' ? 90 : 50,
      enabled: body.enabled ?? true,
      targetActions: body.targetActions,
      conditions: body.conditions,
      obligations: body.obligations ?? [],
    };

    policies = [newPolicy, ...policies];
    res.status(201).json({ policy: newPolicy, policies });
  });

  app.post('/api/policies/reset', (_req, res) => {
    policies = DEFAULT_POLICIES.map((p) => ({
      ...p,
      targetActions: [...p.targetActions],
      conditions: p.conditions.map((c) => ({ ...c })),
      obligations: [...p.obligations],
    }));
    res.json({ policies });
  });

  app.get('/api/audit-logs', (_req, res) => {
    res.json({ auditLogs });
  });

  app.delete('/api/audit-logs', (_req, res) => {
    auditLogs = [];
    res.json({ auditLogs });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Strata ABAC server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
