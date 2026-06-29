import { planChange } from '../src/simulation/change-plan';

describe('planChange', () => {
  it('rates a docs-only change as low risk', () => {
    const plan = planChange(['docs/readme.md']);
    expect(plan).toMatchObject({ riskLevel: 'low', riskScore: 0 });
    expect(plan.steps.find((s) => s.gate === 'approvals')?.detail).toBe('One reviewer');
  });

  it('scores migrations plus payment logic as high risk with rollback gate', () => {
    const plan = planChange(['prisma/migrations/2026_add_col/migration.sql', 'src/payments/charge.ts']);
    expect(plan.riskScore).toBe(70);
    expect(plan.riskLevel).toBe('high');
    expect(plan.steps.find((s) => s.gate === 'rollback readiness')?.detail).toMatch(/Down-migration/);
    expect(plan.steps.find((s) => s.gate === 'approvals')?.detail).toMatch(/manager/);
  });

  it('flags queue changes as medium and keeps the gate order', () => {
    const plan = planChange(['src/queues/email.worker.ts', 'infra/main.tf']);
    expect(plan.riskLevel).toBe('medium');
    expect(plan.steps.map((s) => s.gate)).toEqual(['docs check', 'risk scoring', 'approvals', 'rollback readiness', 'staging smoke']);
  });
});
