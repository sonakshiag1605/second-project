import React, { useMemo, useState } from 'react';
import { Calendar as CalIcon, ChevronLeft, ChevronRight, MapPin } from 'lucide-react';
import type { EventRecord } from '../../types';

const CLUB_COLORS: Record<string, string> = {
  'Coding Club': 'bg-indigo-100 text-indigo-800 border-indigo-300 dark:bg-indigo-950/70 dark:text-indigo-200 dark:border-indigo-700',
  'Cultural Club': 'bg-pink-100 text-pink-800 border-pink-300 dark:bg-pink-950/70 dark:text-pink-200 dark:border-pink-700',
  'Robotics Club': 'bg-teal-100 text-teal-800 border-teal-300 dark:bg-teal-950/70 dark:text-teal-200 dark:border-teal-700',
  'Entrepreneurship Cell': 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/70 dark:text-amber-200 dark:border-amber-700',
};

export function CalendarPage({
  events,
  onSelectEvent,
}: {
  events: EventRecord[];
  onSelectEvent: (id: number) => void;
}) {
  const [view, setView] = useState<'month' | 'week' | 'agenda'>('month');
  const [cursor, setCursor] = useState(() => new Date());

  const visibleEvents = useMemo(
    () =>
      [...events]
        .filter((e) => Boolean(e.start_time) && !Number.isNaN(new Date(e.start_time).getTime()))
        .sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime()),
    [events]
  );

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const firstDay = new Date(year, month, 1);
  const startOffset = firstDay.getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const monthCells = Array.from({ length: startOffset + daysInMonth }, (_, i) => {
    if (i < startOffset) return null;
    return new Date(year, month, i - startOffset + 1);
  });

  const shift = (dir: number) => {
    const next = new Date(cursor);
    if (view === 'week') next.setDate(next.getDate() + dir * 7);
    else next.setMonth(next.getMonth() + dir);
    setCursor(next);
  };

  // Week days around cursor
  const weekStart = new Date(cursor);
  weekStart.setDate(cursor.getDate() - cursor.getDay());
  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(weekStart);
    d.setDate(weekStart.getDate() + i);
    return d;
  });

  const eventsOnDay = (d: Date) =>
    visibleEvents.filter((e) => {
      const s = new Date(e.start_time);
      return s.getFullYear() === d.getFullYear() && s.getMonth() === d.getMonth() && s.getDate() === d.getDate();
    });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
            Smart Campus Event Calendar
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Colour-coded by club and approval status across all GLA University venues
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-[var(--border-subtle)]">
            {(['month', 'week', 'agenda'] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setView(v)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize transition-colors ${
                  view === v ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {v}
              </button>
            ))}
          </div>

          {view !== 'agenda' && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => shift(-1)}
                aria-label="Previous period"
                className="w-8 h-8 rounded-lg border border-[var(--border-subtle)] flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-2 text-xs font-extrabold text-slate-800 dark:text-slate-100 min-w-[120px] text-center">
                {cursor.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}
              </span>
              <button
                type="button"
                onClick={() => shift(1)}
                aria-label="Next period"
                className="w-8 h-8 rounded-lg border border-[var(--border-subtle)] flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Club Legend */}
      <div className="flex flex-wrap gap-2 text-[11px] font-bold">
        {Object.entries(CLUB_COLORS).map(([club, cls]) => (
          <span key={club} className={`px-2.5 py-1 rounded-full border ${cls}`}>
            {club}
          </span>
        ))}
      </div>

      {view === 'month' && (
        <div className="eh-card p-4 overflow-x-auto">
          <div className="min-w-[700px]">
            <div className="grid grid-cols-7 gap-2 mb-2 text-center text-[11px] font-bold uppercase text-slate-500">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                <div key={d}>{d}</div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-2">
              {monthCells.map((day, idx) => {
                if (!day) return <div key={`empty-${idx}`} className="min-h-[96px]" />;
                const dayEvents = eventsOnDay(day);
                const isToday = new Date().toDateString() === day.toDateString();
                return (
                  <div
                    key={day.toISOString()}
                    className={`min-h-[96px] p-2 rounded-xl border ${
                      isToday
                        ? 'border-indigo-500 bg-indigo-50/40 dark:bg-indigo-950/30'
                        : 'border-[var(--border-subtle)] bg-slate-50/50 dark:bg-slate-900/40'
                    }`}
                  >
                    <div className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">{day.getDate()}</div>
                    <div className="space-y-1">
                      {dayEvents.map((ev) => (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => onSelectEvent(ev.id)}
                          className={`w-full text-left px-1.5 py-1 rounded-md border text-[10px] font-bold truncate ${
                            CLUB_COLORS[ev.club] || 'bg-slate-100 text-slate-800 border-slate-300'
                          }`}
                        >
                          {ev.status === 'pending_approval' ? '⏳ ' : ev.status === 'rejected' ? '✕ ' : ''}
                          {ev.title}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {view === 'week' && (
        <div className="grid sm:grid-cols-7 gap-3">
          {weekDays.map((day) => {
            const list = eventsOnDay(day);
            return (
              <div key={day.toISOString()} className="eh-card p-3 space-y-2 min-h-[200px]">
                <div className="text-xs font-extrabold text-slate-900 dark:text-white border-b border-[var(--border-subtle)] pb-1.5">
                  {day.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}
                </div>
                {list.length === 0 ? (
                  <p className="text-[11px] text-slate-400">No events</p>
                ) : (
                  list.map((ev) => (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => onSelectEvent(ev.id)}
                      className={`w-full text-left p-2 rounded-xl border text-xs font-bold ${
                        CLUB_COLORS[ev.club] || 'bg-slate-100 border-slate-300'
                      }`}
                    >
                      <div className="line-clamp-2">{ev.title}</div>
                      <div className="text-[10px] opacity-80 mt-0.5">{ev.venue}</div>
                    </button>
                  ))
                )}
              </div>
            );
          })}
        </div>
      )}

      {view === 'agenda' && (
        <div className="space-y-2.5">
          {visibleEvents.map((ev) => (
            <button
              key={ev.id}
              type="button"
              onClick={() => onSelectEvent(ev.id)}
              className="w-full text-left eh-card p-4 flex flex-wrap items-center justify-between gap-4 hover:border-indigo-400 transition-colors"
            >
              <div className="flex items-center gap-3">
                <CalIcon className="w-5 h-5 text-indigo-600 shrink-0" />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-extrabold text-slate-900 dark:text-white">{ev.title}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${CLUB_COLORS[ev.club] || ''}`}>
                      {ev.club}
                    </span>
                    <span className="text-[11px] font-semibold uppercase text-slate-500">
                      {ev.status.replace('_', ' ')}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-3">
                    <span>
                      {ev.start_time
                        ? new Date(ev.start_time).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
                        : 'Dates not set'}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3 h-3" /> {ev.venue}
                    </span>
                  </div>
                </div>
              </div>
              <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                {ev.confirmed_count}/{ev.capacity} registered
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
