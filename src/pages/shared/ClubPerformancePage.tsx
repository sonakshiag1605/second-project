import React, { useEffect, useState } from 'react';
import { Award, BarChart3, TrendingUp } from 'lucide-react';
import type { ClubMetric } from '../../types';
import { apiFetch } from '../../utils/api';
import { useAuth } from '../../context/AuthContext';
import { ClubComparisonBars, SimpleLineChart } from '../../components/Charts';

export function ClubPerformancePage() {
  const { user, notify } = useAuth();
  const [clubs, setClubs] = useState<ClubMetric[]>([]);
  const [trend, setTrend] = useState<{ month: string; events: number; registrations: number }[]>([]);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (fromDate) params.set('from', fromDate);
    if (toDate) params.set('to', toDate);
    apiFetch<{ clubs: ClubMetric[]; monthlyTrend: any[] }>(`/api/analytics/clubs?${params.toString()}`)
      .then((res) => {
        setClubs(res.clubs);
        setTrend(res.monthlyTrend);
      })
      .catch((err) => notify(err.message, 'error'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [fromDate, toDate]);

  const sorted = [...clubs].sort((a, b) => b.total_registrations + b.sponsorship_raised / 500 - (a.total_registrations + a.sponsorship_raised / 500));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
            Club Performance Dashboard
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Cross-club analytics: turnout, feedback ratings, sponsorship raised, revenue, and budget accuracy
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <input
            type="date"
            aria-label="Filter from date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-[var(--border-subtle)] bg-white dark:bg-slate-900"
          />
          <span className="text-slate-400">to</span>
          <input
            type="date"
            aria-label="Filter to date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-[var(--border-subtle)] bg-white dark:bg-slate-900"
          />
          {(fromDate || toDate) && (
            <button
              type="button"
              onClick={() => {
                setFromDate('');
                setToDate('');
              }}
              className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="eh-card h-64 animate-pulse" />
      ) : (
        <>
          {/* Leaderboard Table */}
          <div className="eh-card overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center gap-2">
              <Award className="w-4 h-4 text-amber-500" />
              <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                GLA University Club Leaderboard
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 uppercase font-bold">
                  <tr>
                    <th className="py-3 px-4">Rank & Club</th>
                    <th className="py-3 px-4 text-right">Events Held</th>
                    <th className="py-3 px-4 text-right">Registrations</th>
                    <th className="py-3 px-4 text-right">Attendance %</th>
                    <th className="py-3 px-4 text-right">Avg Rating</th>
                    <th className="py-3 px-4 text-right">Sponsors Raised</th>
                    <th className="py-3 px-4 text-right">Ticket Rev</th>
                    <th className="py-3 px-4 text-right">Budget Accuracy</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {sorted.map((c, idx) => {
                    const isMine = user?.club_name === c.club;
                    return (
                      <tr
                        key={c.club}
                        className={isMine ? 'bg-indigo-50/70 dark:bg-indigo-950/35 font-semibold' : ''}
                      >
                        <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">
                          #{idx + 1} {c.club}{' '}
                          {isMine && (
                            <span className="ml-1.5 px-2 py-0.5 rounded-full text-[10px] bg-indigo-600 text-white">
                              Your Club
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums">{c.events_held}</td>
                        <td className="py-3 px-4 text-right tabular-nums">{c.total_registrations}</td>
                        <td className="py-3 px-4 text-right tabular-nums">{c.attendance_rate}%</td>
                        <td className="py-3 px-4 text-right tabular-nums text-amber-600 dark:text-amber-400">
                          {c.avg_rating}/5
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular">
                          ₹{c.sponsorship_raised.toLocaleString('en-IN')}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular">
                          ₹{c.ticket_revenue.toLocaleString('en-IN')}
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums text-emerald-600 dark:text-emerald-400">
                          {c.budget_accuracy_pct}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Charts */}
          <div className="grid lg:grid-cols-3 gap-6">
            <div className="eh-card p-5 space-y-4">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                <BarChart3 className="w-4 h-4 text-indigo-600" /> Sponsorships Raised
              </div>
              <ClubComparisonBars
                items={sorted.map((c) => ({
                  club: c.club,
                  value: c.sponsorship_raised,
                  highlight: user?.club_name === c.club,
                }))}
                unit="₹"
              />
            </div>

            <div className="eh-card p-5 space-y-4">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                <BarChart3 className="w-4 h-4 text-teal-600" /> Total Registrations
              </div>
              <ClubComparisonBars
                items={sorted.map((c) => ({
                  club: c.club,
                  value: c.total_registrations,
                  highlight: user?.club_name === c.club,
                }))}
              />
            </div>

            <div className="eh-card p-5 space-y-4">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                <TrendingUp className="w-4 h-4 text-violet-600" /> Monthly Activity Trend
              </div>
              <SimpleLineChart points={trend} valueKey="registrations" labelKey="month" />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
