import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateBudgetSummary,
  calculateScenarios,
  getLineVarianceStatus,
  scalePastBudgetItems,
} from './budgetMath';

test('calculateBudgetSummary computes subtotal, 18% GST, contingency, scenario revenue, break-even and sponsorship gap', () => {
  const base = {
    items: [
      { quantity: 2, unit_cost: 5000, actual_cost: 4800 },
      { quantity: 100, unit_cost: 100, actual_cost: 9000 },
    ],
    gstEnabled: true,
    contingencyPct: 10,
    expectedAttendees: 100,
    ticketPrice: 200,
    sponsorshipAmount: 5000,
  };

  // Default Expected (80%)
  const expected = calculateBudgetSummary(base);
  assert.equal(expected.subtotal, 20000);
  assert.equal(expected.gstAmount, 3600);
  assert.equal(expected.contingencyAmount, 2000);
  assert.equal(expected.totalCost, 25600);
  assert.equal(expected.costPerAttendee, 256);
  // 200 * 100 * 0.8 = 16000; 16000 + 5000 = 21000
  assert.equal(expected.ticketRevenue, 16000);
  assert.equal(expected.expectedRevenue, 21000);
  assert.equal(expected.netProfitLoss, -4600);
  // ceil((25600 - 5000) / 80) = 258
  assert.equal(expected.breakEvenTicketPrice, 258);
  // ceil(20600 / 200) = 103
  assert.equal(expected.breakEvenAttendance, 103);
  // 25600 - 21000 = 4600
  assert.equal(expected.sponsorshipGap, 4600);

  // Pessimistic (60%)
  const pess = calculateBudgetSummary({ ...base, scenario: 'pessimistic' });
  assert.equal(pess.ticketRevenue, 12000);
  assert.equal(pess.expectedRevenue, 17000);
  assert.equal(pess.netProfitLoss, -8600);
  assert.equal(pess.sponsorshipGap, 8600);
  assert.equal(pess.breakEvenTicketPrice, Math.ceil(20600 / 60));

  // Optimistic (100%)
  const opt = calculateBudgetSummary({ ...base, scenario: 'optimistic' });
  assert.equal(opt.ticketRevenue, 20000);
  assert.equal(opt.expectedRevenue, 25000);
  assert.equal(opt.netProfitLoss, -600);
  assert.equal(opt.sponsorshipGap, 600);
  assert.equal(opt.breakEvenTicketPrice, 206);
});

test('calculateScenarios calculates Pessimistic (60%), Expected (80%), Optimistic (100%) correctly', () => {
  const scenarios = calculateScenarios({
    totalCost: 20000,
    expectedAttendees: 100,
    ticketPrice: 250,
    sponsorshipAmount: 5000,
  });

  assert.equal(scenarios.length, 3);
  assert.equal(scenarios[0].attendees, 60);
  assert.equal(scenarios[0].totalIncome, 60 * 250 + 5000);
  assert.equal(scenarios[0].netProfitLoss, 0);
  assert.equal(scenarios[1].attendees, 80);
  assert.equal(scenarios[1].netProfitLoss, 5000);
  assert.equal(scenarios[2].attendees, 100);
  assert.equal(scenarios[2].netProfitLoss, 10000);
});

test('getLineVarianceStatus returns under (green), warning (>=80% amber), and over (red)', () => {
  assert.equal(getLineVarianceStatus(10000, 6000).tone, 'under');
  assert.equal(getLineVarianceStatus(10000, 8500).tone, 'warning');
  assert.equal(getLineVarianceStatus(10000, 12000).tone, 'over');
});

test('scalePastBudgetItems scales per-person costs and preserves fixed infrastructure costs', () => {
  const scaled = scalePastBudgetItems(
    [
      { category: 'Food & Refreshments', description: 'Snacks', quantity: 100, unit_cost: 100, actual_cost: 12000 },
      { category: 'Stage, Sound & Lights', description: 'DJ', quantity: 1, unit_cost: 20000, actual_cost: 22000 },
    ],
    100,
    200
  );

  assert.equal(scaled[0].quantity, 200);
  assert.equal(scaled[0].unit_cost, 120);
  assert.equal(scaled[1].quantity, 1);
  assert.equal(scaled[1].unit_cost, 22000);
});
