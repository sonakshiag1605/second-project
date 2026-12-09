import React, { useMemo, useState } from 'react';
import { Calendar, MapPin, Search, Sparkles, Users } from 'lucide-react';
import type { EventRecord } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { EventImage } from '../../components/EventImage';

export function StudentEventsPage({
  events,
  loading,
  onSelectEvent,
}: {
  events: EventRecord[];
  loading: boolean;
  onSelectEvent: (id: number) => void;
}) {
  const { user } = useAuth();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [club, setClub] = useState('All');
  const [priceFilter, setPriceFilter] = useState<'All' | 'Free' | 'Paid'>('All');
  const [dateFilter, setDateFilter] = useState<'All' | 'Week' | 'Month'>('All');
  const [sortBy, setSortBy] = useState<'soonest' | 'popular' | 'fee'>('soonest');

  const upcomingApproved = useMemo(
    () => events.filter((e) => e.status === 'approved' && !e.is_past),
    [events]
  );

  const recommended = useMemo(() => {
    const course = (user?.course_year || '').toLowerCase();
    return [...upcomingApproved]
      .sort((a, b) => {
        const aScore =
          (course.includes('cs') || course.includes('ai')
            ? ['Tech Fest', 'Hackathon', 'Workshop'].includes(a.category)
              ? 2
              : 0
            : 1) +
          (a.seats_remaining > 0 ? 1 : 0);
        const bScore =
          (course.includes('cs') || course.includes('ai')
            ? ['Tech Fest', 'Hackathon', 'Workshop'].includes(b.category)
              ? 2
              : 0
            : 1) +
          (b.seats_remaining > 0 ? 1 : 0);
        return bScore - aScore;
      })
      .slice(0, 3);
  }, [upcomingApproved, user?.course_year]);

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(upcomingApproved.map((e) => e.category)))],
    [upcomingApproved]
  );
  const clubs = useMemo(
    () => ['All', ...Array.from(new Set(upcomingApproved.map((e) => e.club)))],
    [upcomingApproved]
  );

  const filtered = useMemo(() => {
    const now = Date.now();
    return upcomingApproved
      .filter((e) => {
        if (search.trim()) {
          const q = search.toLowerCase();
          if (
            !e.title.toLowerCase().includes(q) &&
            !e.club.toLowerCase().includes(q) &&
            !e.venue.toLowerCase().includes(q)
          ) {
            return false;
          }
        }
        if (category !== 'All' && e.category !== category) return false;
        if (club !== 'All' && e.club !== club) return false;
        if (priceFilter === 'Free' && e.fee > 0) return false;
        if (priceFilter === 'Paid' && e.fee === 0) return false;
        const t = new Date(e.start_time).getTime();
        if (dateFilter === 'Week' && t - now > 7 * 86400_000) return false;
        if (dateFilter === 'Month' && t - now > 30 * 86400_000) return false;
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'popular') return b.confirmed_count - a.confirmed_count;
        if (sortBy === 'fee') return a.fee - b.fee;
        return new Date(a.start_time).getTime() - new Date(b.start_time).getTime();
      });
  }, [upcomingApproved, search, category, club, priceFilter, dateFilter, sortBy]);

  return (
    <div className="space-y-8">
      {/* Header Banner */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Discover Campus Events
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Approved upcoming events at GLA University · Instant tickets & live seat tracking
          </p>
        </div>
        <div className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
          {upcomingApproved.length} live events open
        </div>
      </div>

      {/* Recommended For You (AI-curated strip) */}
      {!loading && recommended.length > 0 && (
        <section aria-label="Recommended for you" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                Recommended for you
              </h2>
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                · Matched to {user?.course_year || 'your profile'} & attendance history (AI)
              </span>
            </div>
          </div>
          <div className="grid md:grid-cols-3 gap-4">
            {recommended.map((ev) => (
              <button
                key={`rec-${ev.id}`}
                type="button"
                onClick={() => onSelectEvent(ev.id)}
                className="eh-card p-3.5 text-left flex items-center gap-3.5 hover:border-indigo-400 transition-all"
              >
                <div className="w-24 shrink-0 rounded-xl overflow-hidden">
                  <EventImage src={ev.cover_image} alt={ev.title} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 truncate">
                    {ev.club} · {ev.category}
                  </div>
                  <div className="text-sm font-extrabold text-slate-900 dark:text-white truncate">{ev.title}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {ev.seats_remaining === 0
                      ? 'Full · Waitlist Open'
                      : `${ev.seats_remaining} ${ev.seats_remaining === 1 ? 'seat' : 'seats'} left`}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Search & Filters */}
      <div className="eh-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="lg:col-span-2 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            aria-label="Search events"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search event, club, or venue..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900/70 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <select
          aria-label="Filter by category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900/70 text-xs font-semibold text-slate-800 dark:text-slate-100"
        >
          {categories.map((c) => (
            <option key={c} value={c}>
              {c === 'All' ? 'All Categories' : c}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by club"
          value={club}
          onChange={(e) => setClub(e.target.value)}
          className="px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900/70 text-xs font-semibold text-slate-800 dark:text-slate-100"
        >
          {clubs.map((c) => (
            <option key={c} value={c}>
              {c === 'All' ? 'All Clubs' : c}
            </option>
          ))}
        </select>

        <div className="flex gap-2">
          <select
            aria-label="Filter by fee"
            value={priceFilter}
            onChange={(e) => setPriceFilter(e.target.value as any)}
            className="w-1/2 px-2.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900/70 text-xs font-semibold text-slate-800 dark:text-slate-100"
          >
            <option value="All">All Fees</option>
            <option value="Free">Free</option>
            <option value="Paid">Paid</option>
          </select>
          <select
            aria-label="Filter by timeframe"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value as any)}
            className="w-1/2 px-2.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900/70 text-xs font-semibold text-slate-800 dark:text-slate-100"
          >
            <option value="All">Any Date</option>
            <option value="Week">Next 7 Days</option>
            <option value="Month">Next 30 Days</option>
          </select>
        </div>

        <select
          aria-label="Sort events"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as any)}
          className="px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900/70 text-xs font-semibold text-slate-800 dark:text-slate-100"
        >
          <option value="soonest">Sort: Soonest</option>
          <option value="popular">Sort: Most Registered</option>
          <option value="fee">Sort: Lowest Fee</option>
        </select>
      </div>

      {/* Event Grid */}
      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div key={i} className="eh-card overflow-hidden animate-pulse">
              <div className="aspect-video bg-slate-200 dark:bg-slate-800" />
              <div className="p-5 space-y-3">
                <div className="h-4 w-1/3 bg-slate-200 dark:bg-slate-800 rounded" />
                <div className="h-6 w-3/4 bg-slate-200 dark:bg-slate-800 rounded" />
                <div className="h-10 bg-slate-200 dark:bg-slate-800 rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="eh-card p-12 text-center">
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">No matching upcoming events</h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Try clearing your search or category filters to see all campus events.
          </p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((ev) => {
            const statusBadge =
              ev.seats_remaining === 0
                ? {
                    label: 'Full – Waitlist open',
                    cls: 'bg-rose-100 dark:bg-rose-950/80 text-rose-700 dark:text-rose-300',
                  }
                : ev.seats_remaining <= 5
                ? {
                    label: `Few seats left (${ev.seats_remaining})`,
                    cls: 'bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300',
                  }
                : {
                    label: 'Open',
                    cls: 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300',
                  };

            return (
              <article key={ev.id} className="eh-card overflow-hidden flex flex-col group">
                <div className="relative">
                  <EventImage src={ev.cover_image} alt={ev.title} />
                  <div className="absolute top-3 left-3 flex items-center gap-1.5">
                    <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold shadow-xs ${statusBadge.cls}`}>
                      {statusBadge.label}
                    </span>
                    {ev.my_registration && ev.my_registration.status !== 'cancelled' && (
                      <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-indigo-600 text-white shadow-xs">
                        {ev.my_registration.status === 'waitlisted'
                          ? `Waitlist #${ev.my_registration.waitlist_position}`
                          : 'Registered'}
                      </span>
                    )}
                  </div>
                  <span className="absolute top-3 right-3 px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-slate-950/75 text-white backdrop-blur-xs">
                    {ev.fee > 0 ? `₹${ev.fee}` : 'Free'}
                  </span>
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div>
                    <div className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                      {ev.club} · {ev.category}
                    </div>
                    <h3 className="text-lg font-extrabold text-slate-900 dark:text-white mt-1 line-clamp-1">
                      {ev.title}
                    </h3>
                    <div className="mt-3 space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
                      <div className="flex items-center gap-2">
                        <Calendar className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                        <span>
                          {new Date(ev.start_time).toLocaleString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <MapPin className="w-3.5 h-3.5 text-teal-500 shrink-0" />
                        <span className="truncate">{ev.venue}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Users className="w-3.5 h-3.5 text-violet-500 shrink-0" />
                        <span className="tabular-nums">
                          {ev.seats_remaining} {ev.seats_remaining === 1 ? 'seat' : 'seats'} left · {ev.confirmed_count}/{ev.capacity} filled
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectEvent(ev.id)}
                    className="w-full eh-gradient-btn py-2.5 px-4 rounded-xl text-xs font-bold"
                  >
                    {ev.my_registration && ev.my_registration.status !== 'cancelled'
                      ? 'View Ticket & Details'
                      : ev.seats_remaining === 0
                      ? 'Join Waitlist →'
                      : ev.fee > 0
                      ? `View & Pay ₹${ev.fee} →`
                      : 'View Details & Register →'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
