import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  MapPin,
  MessageSquare,
  RotateCcw,
  Wallet,
  XCircle,
} from 'lucide-react';
import type { EventRecord } from '../../types';
import { apiFetch } from '../../utils/api';
import { useAuth } from '../../context/AuthContext';
import { EventImage } from '../../components/EventImage';

export function FacultyQueuePage({
  events,
  onReviewed,
}: {
  events: EventRecord[];
  onReviewed: () => void;
}) {
  const { notify } = useAuth();
  const pendingEvents = events.filter((e) => e.status === 'pending_approval');
  const [detailsMap, setDetailsMap] = useState<Record<number, EventRecord>>({});
  const [comments, setComments] = useState<Record<number, string>>({});
  const [itemComments, setItemComments] = useState<Record<number, string>>({});
  const [busyId, setBusyId] = useState<number | null>(null);

  useEffect(() => {
    pendingEvents.forEach((ev) => {
      if (!detailsMap[ev.id]) {
        apiFetch<{ event: EventRecord }>(`/api/events/${ev.id}`)
          .then((res) => setDetailsMap((prev) => ({ ...prev, [ev.id]: res.event })))
          .catch(() => {});
      }
    });
  }, [pendingEvents.length]);

  const decide = async (ev: EventRecord, decision: 'approved' | 'rejected' | 'changes_requested') => {
    const comment = (comments[ev.id] || '').trim();
    if (decision !== 'approved' && !comment) {
      notify('Please provide a faculty review comment before rejecting or requesting changes.', 'error');
      return;
    }
    setBusyId(ev.id);
    try {
      const full = detailsMap[ev.id];
      const lineComments = (full?.budget?.items || [])
        .filter((it) => it.id && itemComments[it.id])
        .map((it) => ({ id: it.id, comment: itemComments[it.id!] }));

      await apiFetch(`/api/events/${ev.id}/decision`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          comment: comment || 'Approved for campus publication.',
          approveBudget: decision === 'approved',
          itemComments: lineComments,
        }),
      });
      notify(
        decision === 'approved'
          ? `"${ev.title}" approved and published to students!`
          : `Sent "${ev.title}" back with faculty feedback.`,
        decision === 'approved' ? 'success' : 'info'
      );
      onReviewed();
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
          Faculty Coordinator Portal
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white mt-0.5">
          Event & Budget Approval Queue ({pendingEvents.length})
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Review club proposals, venue conflict warnings, and budgets exceeding ₹50,000 before publishing to students
        </p>
      </div>

      {pendingEvents.length === 0 ? (
        <div className="eh-card p-12 text-center">
          <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">All caught up!</h2>
          <p className="text-sm text-slate-500 mt-1">No events are currently waiting for faculty review.</p>
        </div>
      ) : (
        <div className="space-y-6">
          {pendingEvents.map((ev) => {
            const full = detailsMap[ev.id] || ev;
            const highBudget = (full.budget_total || 0) > 50000;
            const conflicts = full.conflicts || ev.conflicts || [];
            const hasBlocker = conflicts.some((c) => c.severity === 'block');

            return (
              <article key={ev.id} className="eh-card overflow-hidden">
                <div className="grid lg:grid-cols-12">
                  <div className="lg:col-span-4">
                    <EventImage src={ev.cover_image} alt={ev.title} className="lg:h-full" />
                  </div>

                  <div className="lg:col-span-8 p-6 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                          {ev.club} · {ev.category} · Submitted by {ev.organizer_name}
                        </div>
                        <h2 className="text-xl font-extrabold text-slate-900 dark:text-white mt-0.5">{ev.title}</h2>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300">
                          Pending Approval
                        </span>
                        {highBudget && (
                          <span className="px-3 py-1 rounded-full text-xs font-bold bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 inline-flex items-center gap-1">
                            <Wallet className="w-3.5 h-3.5" /> Budget &gt; ₹50k
                          </span>
                        )}
                      </div>
                    </div>

                    <p className="text-sm text-slate-600 dark:text-slate-300">{ev.description}</p>

                    <div className="flex flex-wrap gap-4 text-xs text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-indigo-500" />
                        {new Date(ev.start_time).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-teal-500" />
                        {ev.venue}
                      </span>
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        Cap {ev.capacity} · {ev.fee > 0 ? `₹${ev.fee}` : 'Free'} · Planned Budget: ₹
                        {(full.budget_total || 0).toLocaleString('en-IN')}
                      </span>
                    </div>

                    {/* Conflict Warnings */}
                    {conflicts.length > 0 && (
                      <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 space-y-1">
                        <div className="font-extrabold flex items-center gap-1.5">
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                          <span>Venue / Schedule Conflict Detected</span>
                        </div>
                        {conflicts.map((c, idx) => (
                          <div key={idx}>• {c.reason}</div>
                        ))}
                      </div>
                    )}

                    {/* Sponsors & Budget Lines */}
                    {full.budget && full.budget.items.length > 0 && (
                      <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-[var(--border-subtle)] space-y-2">
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span>Budget Breakdown ({full.budget.items.length} line items)</span>
                          <span className="font-mono-tabular text-indigo-600 dark:text-indigo-400">
                            Total Cost: ₹{(full.budget_total || 0).toLocaleString('en-IN')}
                          </span>
                        </div>
                        <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                          {full.budget.items.map((it) => (
                            <div key={it.id} className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <span className="text-slate-700 dark:text-slate-300">
                                <strong>{it.category}:</strong> {it.description} (₹
                                {(it.quantity * it.unit_cost).toLocaleString('en-IN')})
                              </span>
                              {highBudget && it.id && (
                                <input
                                  value={itemComments[it.id] ?? it.faculty_comment ?? ''}
                                  onChange={(e) =>
                                    setItemComments((prev) => ({ ...prev, [it.id!]: e.target.value }))
                                  }
                                  placeholder="Comment on line..."
                                  className="px-2 py-1 rounded-lg border border-[var(--border-subtle)] bg-white dark:bg-slate-800 text-[11px] w-48"
                                />
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Review Comment & Action Buttons */}
                    <div className="space-y-3 pt-2">
                      <div className="flex items-center gap-2">
                        <MessageSquare className="w-4 h-4 text-slate-400 shrink-0" />
                        <input
                          value={comments[ev.id] || ''}
                          onChange={(e) => setComments((prev) => ({ ...prev, [ev.id]: e.target.value }))}
                          placeholder="Faculty review comment (required for Reject or Request Changes)..."
                          className="flex-1 px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 text-xs"
                        />
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={busyId === ev.id || hasBlocker}
                          onClick={() => decide(ev, 'approved')}
                          title={hasBlocker ? 'Blocked due to approved venue conflict' : 'Approve and publish'}
                          className="eh-gradient-btn px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {hasBlocker ? 'Approve Blocked (Conflict)' : 'Approve & Publish'}
                        </button>
                        <button
                          type="button"
                          disabled={busyId === ev.id}
                          onClick={() => decide(ev, 'changes_requested')}
                          className="px-4 py-2 rounded-xl border border-amber-300 dark:border-amber-700 text-xs font-bold text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 inline-flex items-center gap-1.5"
                        >
                          <RotateCcw className="w-3.5 h-3.5" /> Request Changes
                        </button>
                        <button
                          type="button"
                          disabled={busyId === ev.id}
                          onClick={() => decide(ev, 'rejected')}
                          className="px-4 py-2 rounded-xl border border-rose-300 dark:border-rose-800 text-xs font-bold text-rose-600 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center gap-1.5"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Reject
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
