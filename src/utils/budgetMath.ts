import type { BudgetCategory, BudgetItem } from '../types';

export const BUDGET_CATEGORIES: BudgetCategory[] = [
  'Venue & Permissions',
  'Stage, Sound & Lights',
  'Decoration',
  'Food & Refreshments',
  'Printing & Banners',
  'Prizes & Trophies',
  'Certificates & Goodies',
  'Guest Honorarium & Travel',
  'Marketing & Social Media',
  'Security & Volunteers',
  'Equipment & Tech',
  'Photography & Videography',
  'Miscellaneous',
];

export interface BudgetSummary {
  subtotal: number;
  gstAmount: number;
  contingencyAmount: number;
  totalCost: number;
  costPerAttendee: number;
  ticketRevenue: number;
  sponsorshipUsed: number;
  expectedRevenue: number;
  netProfitLoss: number;
  breakEvenTicketPrice: number;
  breakEvenAttendance: number;
  sponsorshipGap: number;
  actualSubtotal: number;
  varianceAmount: number;
  variancePct: number;
}

export interface ScenarioResult {
  key: 'pessimistic' | 'expected' | 'optimistic';
  label: string;
  attendancePct: number;
  attendees: number;
  ticketRevenue: number;
  sponsorship: number;
  totalIncome: number;
  totalCost: number;
  netProfitLoss: number;
}

export type BudgetScenario = 'pessimistic' | 'expected' | 'optimistic';

export const SCENARIO_PCT: Record<BudgetScenario, number> = {
  pessimistic: 0.6,
  expected: 0.8,
  optimistic: 1.0,
};

export function calculateBudgetSummary(params: {
  items: Pick<BudgetItem, 'quantity' | 'unit_cost' | 'actual_cost'>[];
  gstEnabled: boolean;
  contingencyPct: number;
  expectedAttendees: number;
  ticketPrice: number;
  sponsorshipAmount: number;
  scenario?: BudgetScenario;
}): BudgetSummary {
  const {
    items,
    gstEnabled,
    contingencyPct,
    expectedAttendees,
    ticketPrice,
    sponsorshipAmount,
    scenario = 'expected',
  } = params;

  const subtotal = items.reduce((acc, item) => {
    const qty = Math.max(0, Number(item.quantity) || 0);
    const unit = Math.max(0, Number(item.unit_cost) || 0);
    return acc + qty * unit;
  }, 0);

  const actualSubtotal = items.reduce((acc, item) => {
    return acc + Math.max(0, Number(item.actual_cost) || 0);
  }, 0);

  const gstAmount = gstEnabled ? Math.round(subtotal * 0.18) : 0;
  const safeContingency = Math.max(0, Math.min(100, Number(contingencyPct) || 0));
  const contingencyAmount = Math.round(subtotal * (safeContingency / 100));
  const totalCost = Math.round(subtotal + gstAmount + contingencyAmount);

  const attendees = Math.max(1, Math.round(Number(expectedAttendees) || 0));
  const scenarioPct = SCENARIO_PCT[scenario] ?? 0.8;
  const scenarioAttendees = Math.max(1, Math.round(attendees * scenarioPct));
  const costPerAttendee = Math.round(totalCost / attendees);

  const price = Math.max(0, Number(ticketPrice) || 0);
  const sponsorshipUsed = Math.max(0, Number(sponsorshipAmount) || 0);
  const ticketRevenue = Math.round(price * attendees * scenarioPct);
  const expectedRevenue = Math.round(ticketRevenue + sponsorshipUsed);
  const netProfitLoss = Math.round(expectedRevenue - totalCost);

  // Break-even ticket price at the active scenario attendance (ticketPrice * attendees * scenario% + sponsor >= totalCost)
  const remainingCostAfterSponsor = Math.max(0, totalCost - sponsorshipUsed);
  const breakEvenTicketPrice =
    remainingCostAfterSponsor === 0 ? 0 : Math.ceil(remainingCostAfterSponsor / Math.max(1, attendees * scenarioPct));

  // Break-even attendance at current ticket price (ticketPrice * N + sponsor >= totalCost)
  const breakEvenAttendance =
    remainingCostAfterSponsor === 0
      ? 0
      : price > 0
      ? Math.ceil(remainingCostAfterSponsor / price)
      : Infinity;

  // Sponsorship gap = how much more sponsorship is needed to break even at this Expected Revenue
  const sponsorshipGap = Math.max(0, Math.round(totalCost - expectedRevenue));

  const varianceAmount = Math.round(actualSubtotal - subtotal);
  const variancePct = subtotal > 0 ? Math.round(((actualSubtotal - subtotal) / subtotal) * 1000) / 10 : 0;

  return {
    subtotal: Math.round(subtotal),
    gstAmount,
    contingencyAmount,
    totalCost,
    costPerAttendee,
    ticketRevenue,
    sponsorshipUsed,
    expectedRevenue,
    netProfitLoss,
    breakEvenTicketPrice,
    breakEvenAttendance: breakEvenAttendance === Infinity ? Infinity : Math.max(0, Math.min(breakEvenAttendance, breakEvenAttendance || scenarioAttendees)),
    sponsorshipGap,
    actualSubtotal: Math.round(actualSubtotal),
    varianceAmount,
    variancePct,
  };
}

export function calculateScenarios(params: {
  totalCost: number;
  expectedAttendees: number;
  ticketPrice: number;
  sponsorshipAmount: number;
}): ScenarioResult[] {
  const { totalCost, expectedAttendees, ticketPrice, sponsorshipAmount } = params;
  const baseAttendees = Math.max(1, Math.round(expectedAttendees || 1));
  const defs: { key: BudgetScenario; label: string; pct: number }[] = [
    { key: 'pessimistic', label: 'Pessimistic (60%)', pct: 0.6 },
    { key: 'expected', label: 'Expected (80%)', pct: 0.8 },
    { key: 'optimistic', label: 'Optimistic (100%)', pct: 1.0 },
  ];

  return defs.map((d) => {
    const attendees = Math.max(1, Math.round(baseAttendees * d.pct));
    const ticketRevenue = Math.round(Math.max(0, ticketPrice) * baseAttendees * d.pct);
    const sponsorship = Math.max(0, Math.round(sponsorshipAmount));
    const totalIncome = Math.round(ticketRevenue + sponsorship);
    return {
      key: d.key,
      label: d.label,
      attendancePct: Math.round(d.pct * 100),
      attendees,
      ticketRevenue,
      sponsorship,
      totalIncome,
      totalCost: Math.round(totalCost),
      netProfitLoss: Math.round(totalIncome - totalCost),
    };
  });
}

export type VarianceTone = 'under' | 'warning' | 'over';

export function getLineVarianceStatus(planned: number, actual: number): {
  variance: number;
  pctUsed: number;
  tone: VarianceTone;
} {
  const safePlanned = Math.max(0, planned);
  const safeActual = Math.max(0, actual);
  const variance = safeActual - safePlanned;
  const pctUsed = safePlanned > 0 ? Math.round((safeActual / safePlanned) * 100) : safeActual > 0 ? 100 : 0;
  let tone: VarianceTone = 'under';
  if (safeActual > safePlanned) {
    tone = 'over';
  } else if (safePlanned > 0 && safeActual >= safePlanned * 0.8) {
    tone = 'warning';
  }
  return { variance, pctUsed, tone };
}

export function getPresetBudgetItems(eventType: string, attendees: number): BudgetItem[] {
  const count = Math.max(20, Math.round(attendees || 100));
  const normalized = eventType.toLowerCase();

  if (normalized.includes('hackathon')) {
    return [
      { category: 'Venue & Permissions', description: '24-hour Lab / Auditorium Power & Permissions', quantity: 1, unit_cost: 4500, actual_cost: 0 },
      { category: 'Food & Refreshments', description: 'Meals, Midnight Coffee & Snacks', quantity: count, unit_cost: 220, actual_cost: 0 },
      { category: 'Prizes & Trophies', description: 'Cash Pool & Winner Trophies', quantity: 1, unit_cost: 25000, actual_cost: 0 },
      { category: 'Certificates & Goodies', description: 'Stickers, Lanyards & Printed Certificates', quantity: count, unit_cost: 75, actual_cost: 0 },
      { category: 'Equipment & Tech', description: 'High-speed Wi-Fi Routers & Extension Strips', quantity: 10, unit_cost: 450, actual_cost: 0 },
      { category: 'Printing & Banners', description: 'Stage Backdrop, Standees & Table Tags', quantity: 6, unit_cost: 900, actual_cost: 0 },
      { category: 'Guest Honorarium & Travel', description: 'External Judges & Mentor Travel', quantity: 3, unit_cost: 2500, actual_cost: 0 },
      { category: 'Photography & Videography', description: 'Aftermovie & Event Stills', quantity: 1, unit_cost: 4500, actual_cost: 0 },
    ];
  }

  if (normalized.includes('cultural') || normalized.includes('dandiya')) {
    return [
      { category: 'Stage, Sound & Lights', description: 'DJ Console, Line Array & Moving Head Lights', quantity: 1, unit_cost: 24000, actual_cost: 0 },
      { category: 'Decoration', description: 'Fairy Lights, Ethnic Drapes & Entry Arch', quantity: 1, unit_cost: 12000, actual_cost: 0 },
      { category: 'Venue & Permissions', description: 'Open Amphitheatre Grounds & Generator Backup', quantity: 1, unit_cost: 6500, actual_cost: 0 },
      { category: 'Food & Refreshments', description: 'Artist & Crew Hospitality + Water Stations', quantity: Math.round(count * 0.25), unit_cost: 120, actual_cost: 0 },
      { category: 'Prizes & Trophies', description: 'Best Pair, Best Dressed & Best Performer Sashes/Trophies', quantity: 6, unit_cost: 800, actual_cost: 0 },
      { category: 'Security & Volunteers', description: 'Wristbands, Barricading & Volunteer Tees', quantity: count, unit_cost: 35, actual_cost: 0 },
      { category: 'Photography & Videography', description: '360° Reel Booth & Event Coverage', quantity: 1, unit_cost: 6000, actual_cost: 0 },
    ];
  }

  if (normalized.includes('alumni')) {
    return [
      { category: 'Venue & Permissions', description: 'Convention Hall Booking & Valet Setup', quantity: 1, unit_cost: 8000, actual_cost: 0 },
      { category: 'Food & Refreshments', description: 'High Tea & Networking Dinner Buffet', quantity: count, unit_cost: 380, actual_cost: 0 },
      { category: 'Certificates & Goodies', description: 'Alumni Mementos, Brass Plaques & Welcome Kits', quantity: count, unit_cost: 210, actual_cost: 0 },
      { category: 'Stage, Sound & Lights', description: 'Podium Mics, LED Screen & Ambient Audio', quantity: 1, unit_cost: 9500, actual_cost: 0 },
      { category: 'Printing & Banners', description: 'Photo Wall & Welcome Standees', quantity: 4, unit_cost: 1200, actual_cost: 0 },
      { category: 'Photography & Videography', description: 'Formal Portraits & Highlight Reel', quantity: 1, unit_cost: 5500, actual_cost: 0 },
    ];
  }

  if (normalized.includes('fest')) {
    return [
      { category: 'Stage, Sound & Lights', description: 'Main Auditorium AV, LED Wall & Mic Array', quantity: 2, unit_cost: 18000, actual_cost: 0 },
      { category: 'Prizes & Trophies', description: 'Flagship Track Awards & Medals', quantity: 1, unit_cost: 32000, actual_cost: 0 },
      { category: 'Guest Honorarium & Travel', description: 'Keynote Speakers Accommodation & Flights', quantity: 3, unit_cost: 5000, actual_cost: 0 },
      { category: 'Food & Refreshments', description: 'Speaker Lounge & Volunteer Refreshments', quantity: Math.round(count * 0.4), unit_cost: 180, actual_cost: 0 },
      { category: 'Printing & Banners', description: 'Campus Hoardings, Passes & Flexes', quantity: 12, unit_cost: 850, actual_cost: 0 },
      { category: 'Certificates & Goodies', description: 'Delegate Badges & Fest Merchandise', quantity: count, unit_cost: 65, actual_cost: 0 },
      { category: 'Marketing & Social Media', description: 'Campus Reels & Design Kits', quantity: 1, unit_cost: 4000, actual_cost: 0 },
      { category: 'Photography & Videography', description: 'Multi-cam Event Coverage', quantity: 1, unit_cost: 8500, actual_cost: 0 },
    ];
  }

  // Workshop / Robotics / Talk / Photography default
  return [
    { category: 'Venue & Permissions', description: 'Seminar Hall / Lab Reservation', quantity: 1, unit_cost: 2000, actual_cost: 0 },
    { category: 'Equipment & Tech', description: 'Hardware Kits, Cables & Projector Setup', quantity: Math.min(30, Math.ceil(count / 4)), unit_cost: 350, actual_cost: 0 },
    { category: 'Food & Refreshments', description: 'Tea, Samosas & Bottled Water', quantity: count, unit_cost: 75, actual_cost: 0 },
    { category: 'Certificates & Goodies', description: 'Printed Participation Certificates & Folders', quantity: count, unit_cost: 40, actual_cost: 0 },
    { category: 'Guest Honorarium & Travel', description: 'Resource Person Honorarium & Cab', quantity: 1, unit_cost: 3500, actual_cost: 0 },
    { category: 'Printing & Banners', description: 'Welcome Standee & Desk Signage', quantity: 2, unit_cost: 650, actual_cost: 0 },
  ];
}

export function scalePastBudgetItems(
  pastItems: BudgetItem[],
  pastAttendees: number,
  newAttendees: number
): BudgetItem[] {
  const ratio = pastAttendees > 0 ? Math.max(0.25, newAttendees / pastAttendees) : 1;
  const perPersonCategories: BudgetCategory[] = [
    'Food & Refreshments',
    'Certificates & Goodies',
    'Security & Volunteers',
  ];

  return pastItems.map((item) => {
    const baseCost = item.actual_cost > 0 ? item.actual_cost : item.quantity * item.unit_cost;
    const isPerPerson = perPersonCategories.includes(item.category);
    if (isPerPerson) {
      const scaledQty = Math.max(1, Math.round((item.quantity || 1) * ratio));
      const unitCost = item.quantity > 0 ? Math.round(baseCost / item.quantity) : Math.round(baseCost);
      return {
        category: item.category,
        description: item.description,
        quantity: scaledQty,
        unit_cost: unitCost,
        actual_cost: 0,
      };
    }
    return {
      category: item.category,
      description: item.description,
      quantity: 1,
      unit_cost: Math.round(baseCost),
      actual_cost: 0,
    };
  });
}
