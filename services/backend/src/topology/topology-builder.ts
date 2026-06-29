import { readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { Incident } from '../tickets/types';

export type Health = 'healthy' | 'degraded' | 'failure';

export interface TopologyNode {
  id: string;
  files: number;
  criticalFiles: string[];
  health: Health;
  /** Blue marker in the UI: a ticket for this node is already open. */
  pendingTicket: boolean;
}

export interface Topology {
  nodes: TopologyNode[];
  techStack: string[];
}

const IGNORED = new Set(['node_modules', '.git', 'dist', 'build', 'coverage', '.terraform', '.next']);
const CRITICAL = /^(package\.json|dockerfile|main\.ts|index\.ts|app\.module\.ts|schema\.prisma|serverless\.yml|.*\.tf|docker-compose\.ya?ml)$/i;
const STACK_HINTS: [string, RegExp][] = [
  ['TypeScript', /\.tsx?$/],
  ['JavaScript', /\.jsx?$/],
  ['Python', /\.py$/],
  ['Terraform', /\.tf$/],
  ['Prisma', /schema\.prisma$/],
  ['Docker', /^dockerfile$/i],
];

interface Walk {
  files: number;
  critical: string[];
  stack: Set<string>;
}

function walk(dir: string, root: string, depth: number, acc: Walk): void {
  if (depth > 6 || acc.files > 20000) return;
  for (const name of readdirSync(dir)) {
    if (IGNORED.has(name)) continue;
    const full = join(dir, name);
    const info = statSync(full);
    if (info.isDirectory()) {
      walk(full, root, depth + 1, acc);
      continue;
    }
    acc.files += 1;
    if (CRITICAL.test(name) && acc.critical.length < 12) acc.critical.push(relative(root, full).replace(/\\/g, '/'));
    for (const [label, re] of STACK_HINTS) if (re.test(name)) acc.stack.add(label);
  }
}

/** Repo -> node graph: every top-level directory is a node, root files form the "." node. */
export function buildTopology(root: string): Topology {
  const nodes: TopologyNode[] = [];
  const stack = new Set<string>();
  const entries = readdirSync(root).filter((n) => !IGNORED.has(n));
  const rootFiles = entries.filter((n) => statSync(join(root, n)).isFile());
  const dirs = entries.filter((n) => statSync(join(root, n)).isDirectory());

  for (const id of dirs) {
    const acc: Walk = { files: 0, critical: [], stack: new Set() };
    walk(join(root, id), root, 0, acc);
    acc.stack.forEach((s) => stack.add(s));
    nodes.push({ id, files: acc.files, criticalFiles: acc.critical, health: 'healthy', pendingTicket: false });
  }
  if (rootFiles.length > 0) {
    const critical = rootFiles.filter((f) => CRITICAL.test(f));
    for (const f of rootFiles) for (const [label, re] of STACK_HINTS) if (re.test(f)) stack.add(label);
    nodes.push({ id: '.', files: rootFiles.length, criticalFiles: critical, health: 'healthy', pendingTicket: false });
  }
  return { nodes, techStack: [...stack].sort() };
}

/** Colours nodes from open incidents and marks the ones that already have a pending ticket. */
export function applyHealth(topology: Topology, openIncidents: Incident[], pendingNodes: Set<string>): Topology {
  const rank: Record<Health, number> = { healthy: 0, degraded: 1, failure: 2 };
  return {
    ...topology,
    nodes: topology.nodes.map((n) => {
      let health: Health = 'healthy';
      for (const i of openIncidents.filter((x) => x.node === n.id)) {
        const h: Health = i.severity === 'high' || i.severity === 'critical' ? 'failure' : 'degraded';
        if (rank[h] > rank[health]) health = h;
      }
      return { ...n, health, pendingTicket: pendingNodes.has(n.id) };
    }),
  };
}
