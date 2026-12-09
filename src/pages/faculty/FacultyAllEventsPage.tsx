import React, { useState } from 'react';
import { Calendar, MapPin } from 'lucide-react';
import type { EventRecord } from '../../types';
import { EventImage } from '../../components/EventImage';

export function FacultyAllEventsPage({
  events,
  onSelectEvent,
}: {
  events: EventRecord[];
  onSelectEvent: (id: number) => void;
}) {
  const [statusFilter, setStatusFilter] = useState('all');

  const filtered = events.filter((e) => (statusFilter === 'all' ? true : e.status === statusFilter));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">All Campus Events</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            University-wide visibility across all clubs, drafts, approvals, and completed events
          </p>
        </div>

        <select
          aria-label="Filter events by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-white dark:bg-slate-900 text-xs font-bold"
        >
          <option value="all">All Statuses ({events.length})</option>
          <option value="approved">Approved</option>
          <option value="pending_approval">Pending Approval</option>
          <option value="rejected">Rejected</option>
          <option value="draft">Draft</option>
        </select>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {filtered.map((ev) => (
          <button
            key={ev.id}
            type="button"
            onClick={() => onSelectEvent(ev.id)}
            className="eh-card overflow-hidden text-left flex flex-col hover:border-indigo-400 transition-colors"
          >
            <div className="relative">
              <EventImage src={ev.cover_image} alt={ev.title} />
              <span
                className={`absolute top-3 left-3 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                  ev.status === 'approved'
                    ? 'bg-emerald-100 text-emerald-800'
                    : ev.status === 'pending_approval'
                    ? 'bg-amber-100 text-amber-800'
                    : ev.status === 'rejected'
                    ? 'bg-rose-100 text-rose-800'
                    : 'bg-slate-100 text-slate-700'
                }`}
              >
                {ev.status.replace('_', ' ')}
              </span>
            </div>
            <div className="p-4 space-y-1.5">
              <div className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                {ev.club} · {ev.category}
              </div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white line-clamp-1">{ev.title}</h3>
              <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
                <Calendar className="w-3.5 h-3.5" />
                <span>
                  {ev.start_time
                    ? new Date(ev.start_time).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
                    : 'Dates not set'}
                </span>
                <MapPin className="w-3.5 h-3.5 ml-1" />
                <span className="truncate">{ev.venue}</span>
              </div>
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-200 pt-1">
                {ev.confirmed_count}/{ev.capacity} registered · Budget ₹{(ev.budget_total || 0).toLocaleString('en-IN')}
              </div>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
