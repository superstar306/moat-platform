export type RiskLevel = 'low' | 'medium' | 'high';

export interface RiskFactor {
  rule: string;
  weight: number;
  files: string[];
}

export interface ChangePlan {
  riskScore: number;
  riskLevel: RiskLevel;
  factors: RiskFactor[];
  steps: { gate: string; required: boolean; detail: string }[];
}

const RULES: [string, number, RegExp][] = [
  ['database migration (Prisma)', 40, /(^|\/)prisma\/migrations\/|schema\.prisma$/i],
  ['payment logic', 30, /payment|billing|checkout|invoice/i],
  ['queue processing (BullMQ)', 20, /bullmq|queue|worker/i],
  ['authentication / authorisation', 25, /(^|\/)(auth|authz|login|sso)/i],
  ['infrastructure definition', 15, /\.tf$|dockerfile|docker-compose|\.github\/workflows\//i],
];

export function planChange(changedFiles: string[]): ChangePlan {
  const factors: RiskFactor[] = [];
  for (const [rule, weight, re] of RULES) {
    const files = changedFiles.filter((f) => re.test(f));
    if (files.length > 0) factors.push({ rule, weight, files });
  }
  const riskScore = Math.min(100, factors.reduce((sum, f) => sum + f.weight, 0));
  const riskLevel: RiskLevel = riskScore >= 60 ? 'high' : riskScore >= 30 ? 'medium' : 'low';
  const docsTouched = changedFiles.some((f) => /\.md$|^docs\//i.test(f));

  return {
    riskScore,
    riskLevel,
    factors,
    steps: [
      {
        gate: 'docs check',
        required: riskLevel !== 'low',
        detail: docsTouched ? 'Documentation updated in this change' : 'No documentation change found: add or confirm none needed',
      },
      { gate: 'risk scoring', required: true, detail: `Score ${riskScore}/100 (${riskLevel})` },
      {
        gate: 'approvals',
        required: true,
        detail: riskLevel === 'high' ? 'Two reviewers plus engineering manager' : riskLevel === 'medium' ? 'Two reviewers' : 'One reviewer',
      },
      {
        gate: 'rollback readiness',
        required: riskLevel !== 'low',
        detail: factors.some((f) => f.rule.startsWith('database'))
          ? 'Down-migration tested and a snapshot taken before release'
          : 'Previous release artifact retained and redeploy tested',
      },
      { gate: 'staging smoke', required: true, detail: 'Run smoke suite against staging before promotion' },
    ],
  };
}
