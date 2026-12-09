import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileText,
  Handshake,
  Plus,
  Receipt,
  Sparkles,
} from 'lucide-react';
import type { EventRecord, Expense, Sponsor, Sponsorship, SponsorshipStatus, SponsorTier } from '../../types';
import { apiFetch } from '../../utils/api';
import { useAuth } from '../../context/AuthContext';
import { BUDGET_CATEGORIES } from '../../utils/budgetMath';
import { downloadSponsorshipProposalPdf, downloadSponsorRoiPdf } from '../../utils/pdfGenerator';

const PIPELINE_COLS: SponsorshipStatus[] = ['Prospect', 'Contacted', 'Negotiating', 'Confirmed', 'Received'];

export function SponsorsPage({ events }: { events: EventRecord[] }) {
  const { user, notify } = useAuth();
  const [sponsors, setSponsors] = useState<Sponsor[]>([]);
  const [sponsorships, setSponsorships] = useState<Sponsorship[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [subTab, setSubTab] = useState<'pipeline' | 'deliverables' | 'directory' | 'packages' | 'expenses'>('pipeline');

  // Forms
  const [newSpName, setNewSpName] = useState('');
  const [newSpIndustry, setNewSpIndustry] = useState('Cloud & Tech');
  const [newSpContact, setNewSpContact] = useState('');
  const [newSpEmail, setNewSpEmail] = useState('');
  const [newSpTier, setNewSpTier] = useState<SponsorTier>('Gold');

  const [linkEventId, setLinkEventId] = useState<number>(events[0]?.id || 1);
  const [linkSponsorId, setLinkSponsorId] = useState<number>(1);
  const [linkType, setLinkType] = useState<'cash' | 'in-kind' | 'service'>('cash');
  const [linkAmount, setLinkAmount] = useState('15000');

  // Deliverable add
  const [delivSponsorId, setDelivSponsorId] = useState<number>(0);
  const [delivDesc, setDelivDesc] = useState('');
  const [delivDue, setDelivDue] = useState(() => new Date(Date.now() + 5 * 86400_000).toISOString().slice(0, 10));

  // Expense add
  const [expEventId, setExpEventId] = useState<number>(events[0]?.id || 1);
  const [expCat, setExpCat] = useState('Printing & Banners');
  const [expDesc, setExpDesc] = useState('');
  const [expAmt, setExpAmt] = useState('');

  // AI Pitch Email
  const [pitch, setPitch] = useState<{ mode: string; subject: string; body: string } | null>(null);
  const [packages, setPackages] = useState([
    { tier: 'Title', price: 40000, benefits: 'Main stage naming rights, keynote slot, 2 stalls, all digital & print branding.' },
    { tier: 'Platinum', price: 25000, benefits: 'Backdrop logo, dedicated recruitment booth, social media spotlight reel.' },
    { tier: 'Gold', price: 15000, benefits: 'Standee placement, certificate footer logo, announcement shoutouts.' },
    { tier: 'Silver', price: 8000, benefits: 'Digital banner logo and campus flyer inclusion.' },
  ]);

  const load = () => {
    setLoading(true);
    apiFetch<{ sponsors: Sponsor[]; sponsorships: Sponsorship[]; expenses: Expense[] }>('/api/sponsors/overview')
      .then((res) => {
        setSponsors(res.sponsors);
        setSponsorships(res.sponsorships);
        setExpenses(res.expenses);
        if (res.sponsors.length > 0 && !linkSponsorId) setLinkSponsorId(res.sponsors[0].id);
        if (res.sponsorships.length > 0 && !delivSponsorId) setDelivSponsorId(res.sponsorships[0].id);
      })
      .catch((err) => notify(err.message, 'error'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const targetGoal = 250000;
  const confirmedAndReceived = sponsorships.filter((s) => s.status === 'Confirmed' || s.status === 'Received');
  const totalRaised = confirmedAndReceived.reduce((a, b) => a + b.amount, 0);
  const pendingPayments = sponsorships
    .filter((s) => s.status === 'Confirmed')
    .reduce((a, b) => a + b.amount, 0);

  const allDeliverables = useMemo(
    () =>
      sponsorships.flatMap((ss) =>
        (ss.deliverables || []).map((d) => ({
          ...d,
          sponsor_name: ss.sponsor_name,
          event_title: ss.event_title,
        }))
      ),
    [sponsorships]
  );
  const overdueCount = allDeliverables.filter((d) => d.is_overdue).length;

  const moveStage = async (id: number, status: SponsorshipStatus) => {
    await apiFetch(`/api/sponsorships/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
    notify(`Updated pipeline status to ${status}.`, 'success');
    load();
  };

  const toggleDeliverable = async (id: number, current: string) => {
    const next = current === 'Pending' ? 'In progress' : current === 'In progress' ? 'Done' : 'Pending';
    await apiFetch(`/api/deliverables/${id}`, { method: 'PATCH', body: JSON.stringify({ status: next }) });
    load();
  };

  const addSponsor = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/sponsors', {
      method: 'POST',
      body: JSON.stringify({
        name: newSpName,
        industry: newSpIndustry,
        contact_person: newSpContact,
        email: newSpEmail,
        tier: newSpTier,
      }),
    });
    setNewSpName('');
    setNewSpContact('');
    setNewSpEmail('');
    notify('Sponsor added to directory.', 'success');
    load();
  };

  const linkSponsor = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/sponsorships', {
      method: 'POST',
      body: JSON.stringify({
        event_id: linkEventId,
        sponsor_id: linkSponsorId,
        type: linkType,
        amount: Number(linkAmount) || 0,
        status: 'Prospect',
      }),
    });
    notify('Sponsor added to event pipeline.', 'success');
    load();
  };

  const addDeliverable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!delivSponsorId) return;
    await apiFetch(`/api/sponsorships/${delivSponsorId}/deliverables`, {
      method: 'POST',
      body: JSON.stringify({ description: delivDesc, due_date: delivDue }),
    });
    setDelivDesc('');
    notify('Deliverable scheduled.', 'success');
    load();
  };

  const addExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/expenses', {
      method: 'POST',
      body: JSON.stringify({
        event_id: expEventId,
        category: expCat,
        description: expDesc,
        amount: Number(expAmt) || 0,
      }),
    });
    setExpDesc('');
    setExpAmt('');
    notify('Expense logged & synced to Budget actuals.', 'success');
    load();
  };

  const generatePitch = async () => {
    const ev = events.find((e) => e.id === linkEventId) || events[0];
    const sp = sponsors.find((s) => s.id === linkSponsorId) || sponsors[0];
    const res = await apiFetch('/api/ai/sponsor-pitch', {
      method: 'POST',
      body: JSON.stringify({
        eventTitle: ev?.title || 'Tech Navya 2026',
        club: user?.club_name || 'Coding Club',
        sponsorName: sp?.name || 'Partner Brand',
        tier: sp?.tier || 'Gold',
        amount: Number(linkAmount) || 15000,
        expectedAttendees: ev?.capacity || 150,
      }),
    });
    setPitch(res);
    notify(`Pitch email drafted (${res.mode}).`, 'success');
  };

  const totalExpenses = expenses.reduce((a, b) => a + b.amount, 0);

  if (loading) return <div className="eh-card h-80 animate-pulse" />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
            Sponsorships, Deliverables & Expenses
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Confirmed sponsorship amounts feed directly into the Hive Budget Planner (sample sponsor data)
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              const ev = events.find((e) => e.id === linkEventId) || events[0];
              if (ev) {
                downloadSponsorRoiPdf(
                  ev.title,
                  sponsorships.filter((s) => s.event_id === ev.id),
                  ev.confirmed_count,
                  ev.checked_in_count
                );
              }
            }}
            className="px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] text-xs font-bold inline-flex items-center gap-1.5"
          >
            <FileText className="w-3.5 h-3.5 text-indigo-600" /> Sponsor ROI PDF
          </button>
        </div>
      </div>

      {/* Dashboard Progress & KPIs */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="eh-card p-4">
          <div className="text-xs font-bold text-slate-500">Confirmed + Received</div>
          <div className="text-2xl font-extrabold font-mono-tabular text-emerald-600 dark:text-emerald-400 mt-1">
            ₹{totalRaised.toLocaleString('en-IN')}
          </div>
          <div className="mt-2 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-emerald-500 rounded-full"
              style={{ width: `${Math.min(100, Math.round((totalRaised / targetGoal) * 100))}%` }}
            />
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {Math.round((totalRaised / targetGoal) * 100)}% of ₹{targetGoal.toLocaleString('en-IN')} target
          </div>
        </div>

        <div className="eh-card p-4">
          <div className="text-xs font-bold text-slate-500">Pending Receipts (Confirmed)</div>
          <div className="text-2xl font-extrabold font-mono-tabular text-amber-600 dark:text-amber-400 mt-1">
            ₹{pendingPayments.toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Awaiting transfer</div>
        </div>

        <div className="eh-card p-4">
          <div className="text-xs font-bold text-slate-500">Overdue Deliverables</div>
          <div className="text-2xl font-extrabold tabular-nums text-rose-600 dark:text-rose-400 mt-1">
            {overdueCount}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Out of {allDeliverables.length} total tasks</div>
        </div>

        <div className="eh-card p-4">
          <div className="text-xs font-bold text-slate-500">Recorded Expenses</div>
          <div className="text-2xl font-extrabold font-mono-tabular text-slate-900 dark:text-white mt-1">
            ₹{totalExpenses.toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Net sponsor balance: ₹{(totalRaised - totalExpenses).toLocaleString('en-IN')}
          </div>
        </div>
      </div>

      {/* Sub-navigation tabs */}
      <div className="flex flex-wrap gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/70 w-fit border border-[var(--border-subtle)]">
        {[
          { k: 'pipeline', label: 'Sponsor Pipeline' },
          { k: 'deliverables', label: `Deliverables (${overdueCount} Overdue)` },
          { k: 'directory', label: `Directory (${sponsors.length})` },
          { k: 'packages', label: 'Packages & AI Pitch' },
          { k: 'expenses', label: `Expenses (${expenses.length})` },
        ].map((t) => (
          <button
            key={t.k}
            type="button"
            onClick={() => setSubTab(t.k as any)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
              subTab === t.k ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* SPONSOR PIPELINE */}
      {subTab === 'pipeline' && (
        <div className="space-y-4">
          <form onSubmit={linkSponsor} className="eh-card p-4 grid sm:grid-cols-5 gap-2.5 items-end">
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Event</label>
              <select
                value={linkEventId}
                onChange={(e) => setLinkEventId(Number(e.target.value))}
                className="w-full px-2.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 text-xs"
              >
                {events.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Sponsor</label>
              <select
                value={linkSponsorId}
                onChange={(e) => setLinkSponsorId(Number(e.target.value))}
                className="w-full px-2.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 text-xs"
              >
                {sponsors.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.tier})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Type</label>
              <select
                value={linkType}
                onChange={(e) => setLinkType(e.target.value as any)}
                className="w-full px-2.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 text-xs"
              >
                <option value="cash">Cash</option>
                <option value="in-kind">In-kind</option>
                <option value="service">Service</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Amount (₹)</label>
              <input
                type="number"
                value={linkAmount}
                onChange={(e) => setLinkAmount(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 text-xs font-mono-tabular"
              />
            </div>
            <button type="submit" className="eh-gradient-btn py-2 px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1">
              <Plus className="w-3.5 h-3.5" /> Add to Pipeline
            </button>
          </form>

          <div className="grid md:grid-cols-3 xl:grid-cols-5 gap-4">
            {PIPELINE_COLS.map((col) => {
              const colItems = sponsorships.filter((s) => s.status === col);
              return (
                <div key={col} className="eh-card p-3.5 space-y-3 bg-slate-50/70 dark:bg-slate-900/50">
                  <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                      {col}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300">
                      {colItems.length}
                    </span>
                  </div>
                  <div className="space-y-2.5">
                    {colItems.map((ss) => (
                      <div key={ss.id} className="p-3 rounded-xl border border-[var(--border-subtle)] bg-white dark:bg-slate-900 space-y-2">
                        <div className="text-xs font-extrabold text-slate-900 dark:text-white">{ss.sponsor_name}</div>
                        <div className="text-[11px] text-slate-500 truncate">{ss.event_title}</div>
                        <div className="flex items-center justify-between text-xs font-mono-tabular font-bold text-indigo-600 dark:text-indigo-400">
                          <span>₹{ss.amount.toLocaleString('en-IN')}</span>
                          <span className="text-[10px] uppercase text-slate-500">{ss.type}</span>
                        </div>
                        <select
                          aria-label={`Change stage for ${ss.sponsor_name}`}
                          value={ss.status}
                          onChange={(e) => moveStage(ss.id, e.target.value as SponsorshipStatus)}
                          className="w-full px-2 py-1 rounded-lg border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-800 text-[11px] font-semibold"
                        >
                          {PIPELINE_COLS.map((c) => (
                            <option key={c} value={c}>
                              Move to: {c}
                            </option>
                          ))}
                          <option value="Declined">Declined</option>
                        </select>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* DELIVERABLES TRACKER */}
      {subTab === 'deliverables' && (
        <div className="space-y-4">
          <form onSubmit={addDeliverable} className="eh-card p-4 grid sm:grid-cols-4 gap-2.5 items-end">
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Sponsorship</label>
              <select
                value={delivSponsorId}
                onChange={(e) => setDelivSponsorId(Number(e.target.value))}
                className="w-full px-2.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 text-xs"
              >
                {sponsorships.map((ss) => (
                  <option key={ss.id} value={ss.id}>
                    {ss.sponsor_name} — {ss.event_title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Deliverable</label>
              <input
                required
                value={delivDesc}
                onChange={(e) => setDelivDesc(e.target.value)}
                placeholder="e.g. Logo on backdrop & stall setup"
                className="w-full px-2.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Due Date</label>
              <input
                type="date"
                value={delivDue}
                onChange={(e) => setDelivDue(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 text-xs"
              />
            </div>
            <button type="submit" className="eh-gradient-btn py-2 px-3 rounded-xl text-xs font-bold">
              + Add Deliverable
            </button>
          </form>

          <div className="eh-card divide-y divide-[var(--border-subtle)]">
            {allDeliverables.map((d) => (
              <div
                key={d.id}
                className={`p-4 flex flex-wrap items-center justify-between gap-3 ${
                  d.is_overdue ? 'bg-rose-50/70 dark:bg-rose-950/30' : ''
                }`}
              >
                <div>
                  <div className="flex items-center gap-2">
                    {d.is_overdue && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-600 text-white">
                        <AlertCircle className="w-3 h-3" /> OVERDUE
                      </span>
                    )}
                    <span className="text-sm font-extrabold text-slate-900 dark:text-white">{d.description}</span>
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {d.sponsor_name} · {d.event_title} · Due {new Date(d.due_date).toLocaleDateString('en-IN')}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => toggleDeliverable(d.id, d.status)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 ${
                    d.status === 'Done'
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                      : d.status === 'In progress'
                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                      : d.is_overdue
                      ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                      : 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200'
                  }`}
                >
                  {d.status === 'Done' ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
                  {d.status} (Click to advance)
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SPONSOR DIRECTORY */}
      {subTab === 'directory' && (
        <div className="space-y-4">
          <form onSubmit={addSponsor} className="eh-card p-4 grid sm:grid-cols-6 gap-2.5 items-end">
            <input
              required
              value={newSpName}
              onChange={(e) => setNewSpName(e.target.value)}
              placeholder="Sponsor Name"
              className="px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 text-xs"
            />
            <input
              value={newSpIndustry}
              onChange={(e) => setNewSpIndustry(e.target.value)}
              placeholder="Industry"
              className="px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 text-xs"
            />
            <input
              required
              value={newSpContact}
              onChange={(e) => setNewSpContact(e.target.value)}
              placeholder="Contact Person"
              className="px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 text-xs"
            />
            <input
              value={newSpEmail}
              onChange={(e) => setNewSpEmail(e.target.value)}
              placeholder="Email"
              className="px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 text-xs"
            />
            <select
              value={newSpTier}
              onChange={(e) => setNewSpTier(e.target.value as SponsorTier)}
              className="px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 text-xs"
            >
              {(['Title', 'Platinum', 'Gold', 'Silver', 'In-kind'] as const).map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <button type="submit" className="eh-gradient-btn py-2 px-3 rounded-xl text-xs font-bold">
              + Add Sponsor
            </button>
          </form>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {sponsors.map((sp) => (
              <div key={sp.id} className="eh-card p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-extrabold text-slate-900 dark:text-white">{sp.name}</span>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300">
                    {sp.tier}
                  </span>
                </div>
                <div className="text-xs text-slate-500">
                  {sp.industry} · {sp.club}
                </div>
                <div className="text-xs text-slate-700 dark:text-slate-300">
                  Contact: {sp.contact_person} ({sp.email})
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* PACKAGES & AI PITCH */}
      {subTab === 'packages' && (
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="eh-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
                <Handshake className="w-4 h-4 text-teal-600" /> Sponsorship Package Builder
              </div>
              <button
                type="button"
                onClick={() => {
                  const ev = events.find((e) => e.id === linkEventId) || events[0];
                  downloadSponsorshipProposalPdf({
                    eventTitle: ev?.title || 'Tech Navya 2026',
                    club: user?.club_name || 'Coding Club',
                    venue: ev?.venue || 'Main Auditorium',
                    expectedFootfall: ev?.capacity || 200,
                    packages,
                  });
                }}
                className="eh-gradient-btn px-3.5 py-2 rounded-xl text-xs font-bold"
              >
                Generate Sponsorship Proposal (PDF)
              </button>
            </div>
            <div className="space-y-3">
              {packages.map((pkg, idx) => (
                <div key={pkg.tier} className="p-3 rounded-xl border border-[var(--border-subtle)] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-indigo-600 dark:text-indigo-400">{pkg.tier} Tier</span>
                    <input
                      type="number"
                      value={pkg.price}
                      onChange={(e) =>
                        setPackages((prev) =>
                          prev.map((p, i) => (i === idx ? { ...p, price: Number(e.target.value) || 0 } : p))
                        )
                      }
                      className="w-28 text-right px-2 py-1 rounded-lg border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 font-mono-tabular text-xs font-bold"
                    />
                  </div>
                  <input
                    value={pkg.benefits}
                    onChange={(e) =>
                      setPackages((prev) =>
                        prev.map((p, i) => (i === idx ? { ...p, benefits: e.target.value } : p))
                      )
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 text-xs"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="eh-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
                <Sparkles className="w-4 h-4 text-indigo-600" /> AI Sponsor Pitch Email
              </div>
              <button
                type="button"
                onClick={generatePitch}
                className="eh-gradient-btn px-3.5 py-2 rounded-xl text-xs font-bold"
              >
                Draft Pitch Email
              </button>
            </div>
            {pitch ? (
              <div className="space-y-2 text-xs">
                <div className="font-bold text-indigo-600 dark:text-indigo-400">Mode: {pitch.mode}</div>
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 font-bold">
                  Subject: {pitch.subject}
                </div>
                <pre className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 whitespace-pre-wrap font-sans leading-relaxed text-slate-700 dark:text-slate-200">
                  {pitch.body}
                </pre>
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                Click "Draft Pitch Email" to generate a tailored sponsorship outreach email using your selected event and partner.
              </p>
            )}
          </div>
        </div>
      )}

      {/* EXPENSES TRACKER */}
      {subTab === 'expenses' && (
        <div className="space-y-4">
          <form onSubmit={addExpense} className="eh-card p-4 grid sm:grid-cols-5 gap-2.5 items-end">
            <select
              value={expEventId}
              onChange={(e) => setExpEventId(Number(e.target.value))}
              className="px-2.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 text-xs"
            >
              {events.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.title}
                </option>
              ))}
            </select>
            <select
              value={expCat}
              onChange={(e) => setExpCat(e.target.value)}
              className="px-2.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 text-xs"
            >
              {BUDGET_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <input
              required
              value={expDesc}
              onChange={(e) => setExpDesc(e.target.value)}
              placeholder="Expense description"
              className="px-2.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 text-xs"
            />
            <input
              required
              type="number"
              min={0}
              value={expAmt}
              onChange={(e) => setExpAmt(e.target.value)}
              placeholder="Amount (₹)"
              className="px-2.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 text-xs font-mono-tabular"
            />
            <button type="submit" className="eh-gradient-btn py-2 px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1">
              <Receipt className="w-3.5 h-3.5" /> Log Expense
            </button>
          </form>

          <div className="eh-card overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase font-bold">
                <tr>
                  <th className="py-3 px-4">Event</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Description</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {expenses.map((ex: any) => (
                  <tr key={ex.id}>
                    <td className="py-2.5 px-4 font-bold">{ex.event_title}</td>
                    <td className="py-2.5 px-4">{ex.category}</td>
                    <td className="py-2.5 px-4">{ex.description}</td>
                    <td className="py-2.5 px-4 text-slate-500">{new Date(ex.paid_on).toLocaleDateString('en-IN')}</td>
                    <td className="py-2.5 px-4 text-right font-mono-tabular font-bold">
                      ₹{ex.amount.toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
