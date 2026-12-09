import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calculator,
  Calendar,
  CheckCircle2,
  Clock,
  Copy,
  Handshake,
  Plus,
  QrCode,
  XCircle,
} from 'lucide-react';
import type { EventRecord } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { EventImage } from '../../components/EventImage';

export function OrganizerDashboardPage({
  events,
  onNavigate,
  onSelectEvent,
  onEditEvent,
  onCloneEvent,
}: {
  events: EventRecord[];
  onNavigate: (tab: string) => void;
  onSelectEvent: (id: number) => void;
  onEditEvent: (ev: EventRecord) => void;
  onCloneEvent: (ev: EventRecord) => void;
}) {
  const { user } = useAuth();
  const myEvents = events.filter((e) => e.club === user?.club_name || e.organizer_id === user?.id);
  const approvedUpcoming = myEvents.filter((e) => e.status === 'approved' && !e.is_past);
  const pending = myEvents.filter((e) => e.status === 'pending_approval');
  const rejected = myEvents.filter((e) => e.status === 'rejected');
  const drafts = myEvents.filter((e) => e.status === 'draft');
  const totalRegs = myEvents.reduce((s, e) => s + e.confirmed_count, 0);

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs font-bold uppercase tracking-wider text-teal-600 dark:text-teal-400">
            {user?.club_name || 'Club'} Organizer Console
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white mt-0.5">
            Welcome, {user?.name}
          </h1>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('create')}
            className="eh-gradient-btn px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Create Event
          </button>
          <button
            type="button"
            onClick={() => onNavigate('budget')}
            className="px-4 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-white dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Calculator className="w-4 h-4 text-indigo-600" /> Hive Budget Planner
          </button>
        </div>
      </div>

      {/* Tinted KPI Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="eh-card p-5 bg-gradient-to-br from-indigo-50/80 to-white dark:from-indigo-950/40 dark:to-slate-900/70">
          <div className="text-xs font-bold text-indigo-700 dark:text-indigo-300">Live Upcoming</div>
          <div className="text-3xl font-extrabold tabular-nums text-slate-900 dark:text-white mt-1">
            {approvedUpcoming.length}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Visible to students</div>
        </div>
        <div className="eh-card p-5 bg-gradient-to-br from-amber-50/80 to-white dark:from-amber-950/35 dark:to-slate-900/70">
          <div className="text-xs font-bold text-amber-700 dark:text-amber-300">Pending Faculty Review</div>
          <div className="text-3xl font-extrabold tabular-nums text-slate-900 dark:text-white mt-1">
            {pending.length}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">{drafts.length} drafts in progress</div>
        </div>
        <div className="eh-card p-5 bg-gradient-to-br from-teal-50/80 to-white dark:from-teal-950/35 dark:to-slate-900/70">
          <div className="text-xs font-bold text-teal-700 dark:text-teal-300">Total Registrations</div>
          <div className="text-3xl font-extrabold tabular-nums text-slate-900 dark:text-white mt-1">
            {totalRegs}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Across {myEvents.length} club events</div>
        </div>
        <div className="eh-card p-5 bg-gradient-to-br from-rose-50/80 to-white dark:from-rose-950/35 dark:to-slate-900/70">
          <div className="text-xs font-bold text-rose-700 dark:text-rose-300">Needs Attention</div>
          <div className="text-3xl font-extrabold tabular-nums text-slate-900 dark:text-white mt-1">
            {rejected.length}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Rejected / revision requested</div>
        </div>
      </div>

      {/* Quick Tools */}
      <div className="grid sm:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('checkin')}
          className="eh-card p-4 text-left flex items-center justify-between hover:border-indigo-400 transition-colors"
        >
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-300 flex items-center justify-center">
              <QrCode className="w-5 h-5" />
            </span>
            <div>
              <div className="text-sm font-extrabold text-slate-900 dark:text-white">Attendee Check-in</div>
              <div className="text-xs text-slate-500">Scan QR codes & verify paid passes</div>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('sponsors')}
          className="eh-card p-4 text-left flex items-center justify-between hover:border-teal-400 transition-colors"
        >
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-teal-100 dark:bg-teal-950 text-teal-600 dark:text-teal-300 flex items-center justify-center">
              <Handshake className="w-5 h-5" />
            </span>
            <div>
              <div className="text-sm font-extrabold text-slate-900 dark:text-white">Sponsors & Deliverables</div>
              <div className="text-xs text-slate-500">Sponsor Pipeline & overdue alerts</div>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('reports')}
          className="eh-card p-4 text-left flex items-center justify-between hover:border-violet-400 transition-colors"
        >
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-violet-100 dark:bg-violet-950 text-violet-600 dark:text-violet-300 flex items-center justify-center">
              <Copy className="w-5 h-5" />
            </span>
            <div>
              <div className="text-sm font-extrabold text-slate-900 dark:text-white">Post-Event PDF Reports</div>
              <div className="text-xs text-slate-500">Variance, winners & AI summary</div>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400" />
        </button>
      </div>

      {/* Club Events List with Faculty Comments & Clone */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
            Your Club Events ({myEvents.length})
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('my-events')}
            className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
          >
            Manage all events →
          </button>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
          {myEvents.slice(0, 6).map((ev) => (
            <div key={ev.id} className="eh-card overflow-hidden flex flex-col">
              <div className="relative">
                <EventImage src={ev.cover_image} alt={ev.title} />
                <span
                  className={`absolute top-3 left-3 px-2.5 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1 capitalize ${
                    ev.status === 'approved'
                      ? 'bg-emerald-100 text-emerald-800'
                      : ev.status === 'pending_approval'
                      ? 'bg-amber-100 text-amber-800'
                      : ev.status === 'rejected'
                      ? 'bg-rose-100 text-rose-800'
                      : 'bg-slate-100 text-slate-800'
                  }`}
                >
                  {ev.status === 'approved' ? (
                    <CheckCircle2 className="w-3 h-3" />
                  ) : ev.status === 'pending_approval' ? (
                    <Clock className="w-3 h-3" />
                  ) : ev.status === 'rejected' ? (
                    <XCircle className="w-3 h-3" />
                  ) : null}
                  {ev.status === 'draft' ? 'Draft' : ev.status.replace('_', ' ')}
                </span>
              </div>
              <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                <div>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white line-clamp-1">{ev.title}</h3>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-2">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>
                      {ev.start_time
                        ? new Date(ev.start_time).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
                        : 'Dates not set'}
                    </span>
                    <span>· {ev.venue}</span>
                  </div>
                  {ev.faculty_comment && (
                    <div
                      className={`mt-2.5 p-2.5 rounded-xl text-[11px] ${
                        ev.status === 'rejected'
                          ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                          : 'bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <span className="font-bold">Faculty note: </span>
                      {ev.faculty_comment}
                    </div>
                  )}
                  {ev.conflicts && ev.conflicts.length > 0 && (
                    <div className="mt-2 flex items-center gap-1.5 text-[11px] font-bold text-amber-600 dark:text-amber-400">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>{ev.conflicts[0].reason}</span>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-2 pt-2 border-t border-[var(--border-subtle)]">
                  <button
                    type="button"
                    onClick={() => onSelectEvent(ev.id)}
                    className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    Details
                  </button>
                  <button
                    type="button"
                    onClick={() => onEditEvent(ev)}
                    className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => onCloneEvent(ev)}
                    className="px-3 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-xs font-bold hover:bg-indigo-100"
                  >
                    Clone
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
