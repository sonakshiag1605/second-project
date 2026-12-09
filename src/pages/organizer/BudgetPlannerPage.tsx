import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  Download,
  History,
  Plus,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { BudgetCategory, BudgetItem, BudgetPlan } from '../../types';
import { apiFetch } from '../../utils/api';
import { useAuth } from '../../context/AuthContext';
import {
  BUDGET_CATEGORIES,
  calculateBudgetSummary,
  calculateScenarios,
  getLineVarianceStatus,
  getPresetBudgetItems,
  SCENARIO_PCT,
  scalePastBudgetItems,
} from '../../utils/budgetMath';
import { DonutChart, IncomeExpenseBarChart } from '../../components/Charts';
import { downloadBudgetPdf } from '../../utils/pdfGenerator';

const EVENT_TYPES = ['Hackathon', 'Cultural Night', 'Workshop', 'Fest', 'Alumni Meet', 'Talk'];

export function BudgetPlannerPage() {
  const { notify } = useAuth();
  const [budgets, setBudgets] = useState<BudgetPlan[]>([]);
  const [selectedEventId, setSelectedEventId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Editable state for active plan
  const [eventType, setEventType] = useState('Fest');
  const [attendees, setAttendees] = useState(100);
  const [ticketPrice, setTicketPrice] = useState(149);
  const [expectedSponsorship, setExpectedSponsorship] = useState(0);
  const [gstEnabled, setGstEnabled] = useState(false);
  const [contingencyPct, setContingencyPct] = useState(10);
  const [scenario, setScenario] = useState<'pessimistic' | 'expected' | 'optimistic'>('expected');
  const [items, setItems] = useState<BudgetItem[]>([]);

  // AI Advice
  const [aiAdvice, setAiAdvice] = useState<{
    mode: string;
    costSavingIdeas: string[];
    recommendedTicketPrice: number;
    recommendedSponsorshipTarget: number;
    summary: string;
  } | null>(null);

  const loadBudgets = () => {
    setLoading(true);
    apiFetch<{ budgets: BudgetPlan[] }>('/api/budgets')
      .then((res) => {
        setBudgets(res.budgets);
        if (res.budgets.length > 0 && !selectedEventId) {
          selectBudget(res.budgets[0]);
        }
      })
      .catch((err) => notify(err.message, 'error'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadBudgets();
  }, []);

  const selectBudget = (b: BudgetPlan) => {
    setSelectedEventId(b.event_id);
    setEventType(b.event_type || 'Fest');
    setAttendees(b.event_capacity && b.event_capacity > 0 ? b.event_capacity : (b.expected_attendees || 100));
    setTicketPrice(b.event_fee !== undefined && b.event_fee !== null ? b.event_fee : (b.ticket_price || 0));
    setExpectedSponsorship(
      b.confirmed_sponsorship !== undefined
        ? b.confirmed_sponsorship
        : (b.expected_sponsorship || 0)
    );
    setGstEnabled(Boolean(b.gst_enabled));
    setContingencyPct(b.contingency_pct ?? 10);
    setScenario(b.scenario || 'expected');
    setItems(b.items.map((it) => ({ ...it })));
    setAiAdvice(null);
  };

  const activePlan = budgets.find((b) => b.event_id === selectedEventId) || null;
  const activeSponsorship = expectedSponsorship;

  const summary = useMemo(
    () =>
      calculateBudgetSummary({
        items,
        gstEnabled,
        contingencyPct,
        expectedAttendees: attendees,
        ticketPrice,
        sponsorshipAmount: activeSponsorship,
        scenario,
      }),
    [items, gstEnabled, contingencyPct, attendees, ticketPrice, activeSponsorship, scenario]
  );

  const scenarios = useMemo(
    () =>
      calculateScenarios({
        totalCost: summary.totalCost,
        expectedAttendees: attendees,
        ticketPrice,
        sponsorshipAmount: activeSponsorship,
      }),
    [summary.totalCost, attendees, ticketPrice, activeSponsorship]
  );

  const categoryTotals = useMemo(() => {
    const map = new Map<string, number>();
    for (const it of items) {
      const val = (Number(it.quantity) || 0) * (Number(it.unit_cost) || 0);
      map.set(it.category, (map.get(it.category) || 0) + val);
    }
    return Array.from(map.entries())
      .map(([label, value]) => ({ label, value }))
      .filter((x) => x.value > 0)
      .sort((a, b) => b.value - a.value);
  }, [items]);

  const overspentLines = items.filter((it) => getLineVarianceStatus(it.quantity * it.unit_cost, it.actual_cost).tone === 'over');

  const applyPreset = (type: string) => {
    setEventType(type);
    setItems(getPresetBudgetItems(type, attendees));
    notify(`Loaded smart preset items for ${type}.`, 'info');
  };

  const applyPastEvent = () => {
    const past = budgets.find((b) => b.items.some((it) => it.actual_cost > 0) && b.event_id !== selectedEventId) || budgets[0];
    if (!past) return;
    const scaled = scalePastBudgetItems(past.items, past.expected_attendees || 100, attendees);
    setItems(scaled);
    notify(`Prefilled & scaled actual costs from "${past.event_title}" for ${attendees} attendees.`, 'success');
  };

  const updateItem = (idx: number, patch: Partial<BudgetItem>) => {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  };

  const addRow = () => {
    setItems((prev) => [
      ...prev,
      { category: 'Miscellaneous', description: 'New line item', quantity: 1, unit_cost: 500, actual_cost: 0 },
    ]);
  };

  const removeRow = (idx: number) => {
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const savePlan = async () => {
    if (!selectedEventId) return;
    setSaving(true);
    try {
      const res = await apiFetch<{ budget: BudgetPlan }>(`/api/budgets/${selectedEventId}`, {
        method: 'PUT',
        body: JSON.stringify({
          event_type: eventType,
          scenario,
          contingency_pct: contingencyPct,
          gst_enabled: gstEnabled,
          expected_attendees: attendees,
          ticket_price: ticketPrice,
          expected_sponsorship: expectedSponsorship,
          items,
        }),
      });
      setBudgets((prev) => prev.map((b) => (b.event_id === selectedEventId ? { ...b, ...res.budget } : b)));
      notify('Budget plan saved!', 'success');
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleOptimizeAi = async () => {
    try {
      const res = await apiFetch('/api/ai/optimize-budget', {
        method: 'POST',
        body: JSON.stringify({
          eventTitle: activePlan?.event_title || 'Campus Event',
          totalCost: summary.totalCost,
          attendees,
          ticketPrice,
          sponsorshipAmount: activeSponsorship,
          breakEvenTicketPrice: summary.breakEvenTicketPrice,
          sponsorshipGap: summary.sponsorshipGap,
          topCategories: categoryTotals.slice(0, 3).map((c) => ({ category: c.label, cost: c.value })),
        }),
      });
      setAiAdvice(res);
      notify(`Budget optimization ready (${res.mode}).`, 'success');
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  if (loading) {
    return <div className="eh-card h-80 animate-pulse" />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
            Hive Budget Planner
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
            Smart Event Budgeting & Variance
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={applyPastEvent}
            className="px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] text-xs font-bold inline-flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <History className="w-3.5 h-3.5 text-teal-600" /> Use a past event's costs
          </button>
          <button
            type="button"
            onClick={handleOptimizeAi}
            className="px-3.5 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 text-xs font-bold inline-flex items-center gap-1.5 hover:bg-indigo-100"
          >
            <Sparkles className="w-3.5 h-3.5" /> Optimise my budget
          </button>
          {activePlan && (
            <button
              type="button"
              onClick={() =>
                downloadBudgetPdf(
                  {
                    ...activePlan,
                    event_type: eventType,
                    scenario,
                    gst_enabled: gstEnabled,
                    contingency_pct: contingencyPct,
                    expected_attendees: attendees,
                    ticket_price: ticketPrice,
                    expected_sponsorship: activeSponsorship,
                    items,
                  },
                  activePlan.event_title || 'Event'
                )
              }
              className="px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] text-xs font-bold inline-flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Download className="w-3.5 h-3.5" /> Export Budget as PDF
            </button>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={savePlan}
            className="eh-gradient-btn px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Save className="w-3.5 h-3.5" /> {saving ? 'Saving...' : 'Save Plan'}
          </button>
        </div>
      </div>

      {/* Controls & Parameters */}
      <div className="eh-card p-5 grid sm:grid-cols-2 lg:grid-cols-6 gap-4 items-end">
        <div className="lg:col-span-2">
          <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Select Event</label>
          <select
            aria-label="Select event budget"
            value={selectedEventId || ''}
            onChange={(e) => {
              const found = budgets.find((b) => b.event_id === Number(e.target.value));
              if (found) selectBudget(found);
            }}
            className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 text-xs font-bold"
          >
            {budgets.map((b) => (
              <option key={b.event_id} value={b.event_id}>
                {b.event_title}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Preset Type</label>
          <select
            aria-label="Event type preset"
            value={eventType}
            onChange={(e) => applyPreset(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 text-xs font-bold"
          >
            {EVENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Expected Attendees</label>
          <input
            type="number"
            min={1}
            value={attendees}
            onChange={(e) => setAttendees(Math.max(1, Number(e.target.value) || 1))}
            className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 text-xs font-mono-tabular font-bold"
          />
        </div>

        <div>
          <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Ticket Price (₹)</label>
          <input
            type="number"
            min={0}
            value={ticketPrice}
            onChange={(e) => setTicketPrice(Math.max(0, Number(e.target.value) || 0))}
            className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 text-xs font-mono-tabular font-bold"
          />
        </div>

        <div>
          <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
            Sponsorship (₹) {activePlan?.confirmed_sponsorship ? `· Conf ₹${activePlan.confirmed_sponsorship}` : ''}
          </label>
          <input
            type="number"
            min={0}
            value={expectedSponsorship}
            onChange={(e) => setExpectedSponsorship(Math.max(0, Number(e.target.value) || 0))}
            className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 text-xs font-mono-tabular font-bold"
          />
        </div>

        <div className="lg:col-span-6 flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-[var(--border-subtle)]">
          <div className="flex flex-wrap items-center gap-5 text-xs font-semibold">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={gstEnabled}
                onChange={(e) => setGstEnabled(e.target.checked)}
              />
              <span>Include 18% GST (₹{summary.gstAmount.toLocaleString('en-IN')})</span>
            </label>
            <label className="inline-flex items-center gap-2">
              <span>Contingency Buffer %:</span>
              <input
                type="number"
                min={0}
                max={50}
                value={contingencyPct}
                onChange={(e) => setContingencyPct(Math.max(0, Math.min(50, Number(e.target.value) || 0)))}
                className="w-16 px-2 py-1 rounded-lg border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 font-mono-tabular text-xs"
              />
              <span className="text-slate-500">(₹{summary.contingencyAmount.toLocaleString('en-IN')})</span>
            </label>
          </div>

          {summary.totalCost > 50000 && (
            <span className="px-3 py-1 rounded-full text-[11px] font-bold bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300">
              {activePlan?.faculty_approved
                ? 'Faculty Budget Approved (>₹50,000)'
                : 'Exceeds ₹50,000 — Requires Faculty Budget Approval'}
            </span>
          )}
        </div>
      </div>

      {/* Overspend Alert */}
      {overspentLines.length > 0 && (
        <div className="p-4 rounded-2xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 flex items-center gap-3 text-xs font-bold text-rose-700 dark:text-rose-300">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            Overspend Alert: {overspentLines.length} category line(s) exceeded planned budget (
            {overspentLines.map((l) => l.category).join(', ')}).
          </span>
        </div>
      )}

      {/* AI Advice Banner */}
      {aiAdvice && (
        <div className="eh-card p-5 border-indigo-300 dark:border-indigo-700 bg-indigo-50/60 dark:bg-indigo-950/40 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wider text-indigo-700 dark:text-indigo-300 inline-flex items-center gap-1.5">
              <Sparkles className="w-4 h-4" /> AI Budget Optimization ({aiAdvice.mode})
            </span>
            <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
              Recommended Ticket: ₹{aiAdvice.recommendedTicketPrice} · Target Sponsorship: ₹
              {aiAdvice.recommendedSponsorshipTarget.toLocaleString('en-IN')}
            </span>
          </div>
          <p className="text-xs text-slate-700 dark:text-slate-200">{aiAdvice.summary}</p>
          <ul className="text-xs text-slate-600 dark:text-slate-300 space-y-1 list-disc pl-4">
            {aiAdvice.costSavingIdeas.map((idea, i) => (
              <li key={i}>{idea}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Live Calculations KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="eh-card p-4">
          <div className="text-[11px] font-bold text-slate-500">Total Cost</div>
          <div className="text-xl font-extrabold font-mono-tabular text-slate-900 dark:text-white mt-1">
            ₹{summary.totalCost.toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-slate-500">₹{summary.costPerAttendee}/attendee</div>
        </div>
        <div className="eh-card p-4">
          <div className="text-[11px] font-bold text-slate-500">Expected Revenue</div>
          <div className="text-xl font-extrabold font-mono-tabular text-indigo-600 dark:text-indigo-400 mt-1">
            ₹{summary.expectedRevenue.toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-slate-500">
            Tickets ₹{summary.ticketRevenue.toLocaleString('en-IN')} + Sponsorship ₹{summary.sponsorshipUsed.toLocaleString('en-IN')}
          </div>
        </div>
        <div className="eh-card p-4">
          <div className="text-[11px] font-bold text-slate-500">Net Profit / Loss</div>
          <div
            className={`text-xl font-extrabold font-mono-tabular mt-1 ${
              summary.netProfitLoss >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {summary.netProfitLoss >= 0 ? '+' : '-'}₹{Math.abs(summary.netProfitLoss).toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-slate-500">Projected margin</div>
        </div>
        <div className="eh-card p-4">
          <div className="text-[11px] font-bold text-slate-500">Break-Even Ticket</div>
          <div className="text-xl font-extrabold font-mono-tabular text-slate-900 dark:text-white mt-1">
            ₹{summary.breakEvenTicketPrice}
          </div>
          <div className="text-[11px] text-slate-500">
            At {Math.max(1, Math.round(attendees * SCENARIO_PCT[scenario]))} attendees ({Math.round(SCENARIO_PCT[scenario] * 100)}%)
          </div>
        </div>
        <div className="eh-card p-4">
          <div className="text-[11px] font-bold text-slate-500">Break-Even Crowd</div>
          <div className="text-xl font-extrabold font-mono-tabular text-slate-900 dark:text-white mt-1">
            {summary.breakEvenAttendance === Infinity ? 'Sponsor Only' : summary.breakEvenAttendance}
          </div>
          <div className="text-[11px] text-slate-500">Attendees needed</div>
        </div>
        <div className="eh-card p-4">
          <div className="text-[11px] font-bold text-slate-500">Sponsorship Gap</div>
          <div className="text-xl font-extrabold font-mono-tabular text-amber-600 dark:text-amber-400 mt-1">
            ₹{summary.sponsorshipGap.toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-slate-500">More needed to break even</div>
        </div>
      </div>

      {/* Scenarios Comparison */}
      <div className="grid md:grid-cols-3 gap-4">
        {scenarios.map((sc) => {
          const active = scenario === sc.key;
          return (
            <button
              key={sc.key}
              type="button"
              onClick={() => setScenario(sc.key)}
              className={`eh-card p-4 text-left transition-all ${
                active ? 'ring-2 ring-indigo-600 dark:ring-indigo-400' : ''
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  {sc.label}
                </span>
                <span className="text-xs font-bold text-slate-500">{sc.attendees} attendees</span>
              </div>
              <div
                className={`text-2xl font-extrabold font-mono-tabular mt-2 ${
                  sc.netProfitLoss >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {sc.netProfitLoss >= 0 ? '+' : '-'}₹{Math.abs(sc.netProfitLoss).toLocaleString('en-IN')}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Tickets ₹{sc.ticketRevenue.toLocaleString('en-IN')} + Sponsorship ₹{sc.sponsorship.toLocaleString('en-IN')} = ₹{sc.totalIncome.toLocaleString('en-IN')} · Cost ₹{sc.totalCost.toLocaleString('en-IN')}
              </div>
            </button>
          );
        })}
      </div>

      {/* Charts */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="eh-card p-5 space-y-4">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            <Calculator className="w-4 h-4 text-indigo-600" /> Cost Breakdown by Category
          </div>
          <DonutChart
            data={categoryTotals}
            centerLabel="Subtotal"
            centerValue={`₹${summary.subtotal.toLocaleString('en-IN')}`}
          />
        </div>
        <div className="eh-card p-5 space-y-4">
          <div className="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            Income vs Expenses
          </div>
          <IncomeExpenseBarChart
            ticketRevenue={summary.ticketRevenue}
            sponsorship={summary.sponsorshipUsed}
            totalCost={summary.totalCost}
            netProfitLoss={summary.netProfitLoss}
          />
        </div>
      </div>

      {/* Editable Line Items Table + Planned vs Actual Variance */}
      <div className="eh-card overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
            Line Items & Planned vs Actual Variance
          </h2>
          <button
            type="button"
            onClick={addRow}
            className="px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-xs font-bold inline-flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> Add Row
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase font-bold">
              <tr>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Description</th>
                <th className="py-3 px-4 text-right">Qty</th>
                <th className="py-3 px-4 text-right">Unit (₹)</th>
                <th className="py-3 px-4 text-right">Planned (₹)</th>
                <th className="py-3 px-4 text-right">Actual (₹)</th>
                <th className="py-3 px-4 text-right">Variance</th>
                <th className="py-3 px-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {items.map((it, idx) => {
                const planned = (Number(it.quantity) || 0) * (Number(it.unit_cost) || 0);
                const v = getLineVarianceStatus(planned, Number(it.actual_cost) || 0);
                const badgeCls =
                  v.tone === 'over'
                    ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                    : v.tone === 'warning'
                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                    : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300';

                return (
                  <tr key={idx}>
                    <td className="py-2.5 px-3">
                      <select
                        value={it.category}
                        onChange={(e) => updateItem(idx, { category: e.target.value as BudgetCategory })}
                        className="px-2 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-white dark:bg-slate-900 text-xs font-semibold"
                      >
                        {BUDGET_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2.5 px-3">
                      <input
                        value={it.description}
                        onChange={(e) => updateItem(idx, { description: e.target.value })}
                        className="w-full min-w-[160px] px-2 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-white dark:bg-slate-900 text-xs"
                      />
                      {it.faculty_comment && (
                        <div className="text-[11px] text-amber-600 dark:text-amber-400 mt-0.5">
                          Faculty note: {it.faculty_comment}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <input
                        type="number"
                        min={0}
                        value={it.quantity}
                        onChange={(e) => updateItem(idx, { quantity: Number(e.target.value) || 0 })}
                        className="w-16 text-right px-2 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-white dark:bg-slate-900 font-mono-tabular"
                      />
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <input
                        type="number"
                        min={0}
                        value={it.unit_cost}
                        onChange={(e) => updateItem(idx, { unit_cost: Number(e.target.value) || 0 })}
                        className="w-24 text-right px-2 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-white dark:bg-slate-900 font-mono-tabular"
                      />
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono-tabular font-bold">
                      ₹{planned.toLocaleString('en-IN')}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <input
                        type="number"
                        min={0}
                        value={it.actual_cost}
                        onChange={(e) => updateItem(idx, { actual_cost: Number(e.target.value) || 0 })}
                        className="w-24 text-right px-2 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-white dark:bg-slate-900 font-mono-tabular"
                      />
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold font-mono-tabular ${badgeCls}`}>
                        {v.variance >= 0 ? '+' : ''}₹{v.variance.toLocaleString('en-IN')} ({v.pctUsed}%)
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => removeRow(idx)}
                        aria-label="Remove line item"
                        className="text-slate-400 hover:text-rose-500"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
