import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { applyHealth, buildTopology } from '../src/topology/topology-builder';
import { incident } from './helpers';

describe('topology', () => {
  let root: string;

  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), 'sentinel-topo-'));
    mkdirSync(join(root, 'services', 'payments'), { recursive: true });
    mkdirSync(join(root, 'node_modules', 'junk'), { recursive: true });
    mkdirSync(join(root, 'infra'));
    writeFileSync(join(root, 'services', 'payments', 'main.ts'), '');
    writeFileSync(join(root, 'services', 'payments', 'charge.ts'), '');
    writeFileSync(join(root, 'node_modules', 'junk', 'x.js'), '');
    writeFileSync(join(root, 'infra', 'main.tf'), '');
    writeFileSync(join(root, 'package.json'), '{}');
  });

  afterAll(() => rmSync(root, { recursive: true, force: true }));

  it('builds nodes from top-level directories, ignoring vendored code', () => {
    const topo = buildTopology(root);
    expect(topo.nodes.map((n) => n.id).sort()).toEqual(['.', 'infra', 'services']);
    expect(topo.nodes.find((n) => n.id === 'services')).toMatchObject({ files: 2, criticalFiles: ['services/payments/main.ts'] });
    expect(topo.techStack).toEqual(['Terraform', 'TypeScript']);
  });

  it('colours nodes by open incident severity and marks pending tickets', () => {
    const topo = applyHealth(
      buildTopology(root),
      [incident({ node: 'services', severity: 'critical' }), incident({ node: 'infra', severity: 'low' })],
      new Set(['services']),
    );
    expect(topo.nodes.find((n) => n.id === 'services')).toMatchObject({ health: 'failure', pendingTicket: true });
    expect(topo.nodes.find((n) => n.id === 'infra')).toMatchObject({ health: 'degraded', pendingTicket: false });
    expect(topo.nodes.find((n) => n.id === '.')?.health).toBe('healthy');
  });
});
