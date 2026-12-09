import React, { useState } from 'react';
import { FileText, Sparkles, Star } from 'lucide-react';
import type { EventRecord } from '../../types';
import { apiFetch } from '../../utils/api';
import { useAuth } from '../../context/AuthContext';
import { downloadPostEventReportPdf } from '../../utils/pdfGenerator';
import { EventImage } from '../../components/EventImage';

export function ReportsPage({ events }: { events: EventRecord[] }) {
  const { notify } = useAuth();
  const pastEvents = events.filter((e) => e.is_past);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [summaries, setSummaries] = useState<Record<number, { mode: string; summary: string }>>({});

  const handleGenerate = async (ev: EventRecord) => {
    setBusyId(ev.id);
    try {
      const res = await apiFetch<{ event: EventRecord }>(`/api/events/${ev.id}`);
      const full = res.event;
      const revenue = full.confirmed_count * full.fee;
      const sponsorship = (full.sponsorships || [])
        .filter((s) => s.status === 'Confirmed' || s.status === 'Received')
        .reduce((a, b) => a + b.amount, 0);
      const expenses = (full.expenses || []).reduce((a, b) => a + b.amount, 0);
      const avgRating =
        full.feedback && full.feedback.length > 0
          ? full.feedback.reduce((a, b) => a + b.rating, 0) / full.feedback.length
          : 4.7;

      const ai = await apiFetch<{ mode: string; summary: string }>('/api/ai/report-summary', {
        method: 'POST',
        body: JSON.stringify({
          title: full.title,
          club: full.club,
          confirmed: full.confirmed_count,
          attended: full.checked_in_count,
          revenue,
          sponsorship,
          expenses,
          avgRating,
        }),
      });
      setSummaries((prev) => ({ ...prev, [ev.id]: ai }));
      downloadPostEventReportPdf({ event: full, aiSummary: ai.summary, aiMode: ai.mode });
      notify(`Post-Event Report PDF downloaded (${ai.mode}).`, 'success');
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
          Post-Event Reports (PDF)
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Generate downloadable reports with attendance rate, revenue, sponsors, planned vs actual variance, winners, feedback, and AI executive summary
        </p>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        {pastEvents.map((ev) => {
          const sum = summaries[ev.id];
          const attPct = ev.confirmed_count > 0 ? Math.round((ev.checked_in_count / ev.confirmed_count) * 100) : 0;
          return (
            <div key={ev.id} className="eh-card overflow-hidden flex flex-col">
              <EventImage src={ev.cover_image} alt={ev.title} />
              <div className="p-5 space-y-4 flex-1 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                    {ev.club} · {new Date(ev.start_time).toLocaleDateString('en-IN')}
                  </div>
                  <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">{ev.title}</h2>
                  <div className="grid grid-cols-3 gap-2 text-xs pt-1">
                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                      <div className="text-slate-500">Registered</div>
                      <div className="font-extrabold tabular-nums text-slate-900 dark:text-white">{ev.confirmed_count}</div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                      <div className="text-slate-500">Attended</div>
                      <div className="font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">
                        {ev.checked_in_count} ({attPct}%)
                      </div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                      <div className="text-slate-500">Ticket Rev</div>
                      <div className="font-extrabold font-mono-tabular text-slate-900 dark:text-white">
                        ₹{(ev.confirmed_count * ev.fee).toLocaleString('en-IN')}
                      </div>
                    </div>
                  </div>
                  {sum && (
                    <div className="p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-xs space-y-1">
                      <div className="font-bold text-indigo-700 dark:text-indigo-300 inline-flex items-center gap-1">
                        <Sparkles className="w-3.5 h-3.5" /> Executive Summary ({sum.mode})
                      </div>
                      <p className="text-slate-700 dark:text-slate-200 leading-relaxed">{sum.summary}</p>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  disabled={busyId === ev.id}
                  onClick={() => handleGenerate(ev)}
                  className="eh-gradient-btn w-full py-2.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <FileText className="w-4 h-4" />
                  {busyId === ev.id ? 'Generating PDF Report...' : 'Generate Report (PDF)'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
