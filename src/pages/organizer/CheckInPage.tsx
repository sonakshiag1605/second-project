import React, { useEffect, useState } from 'react';
import { CheckCircle2, QrCode, Search, UserCheck, XCircle } from 'lucide-react';
import type { EventRecord, Registration } from '../../types';
import { apiFetch } from '../../utils/api';
import { useAuth } from '../../context/AuthContext';

export function CheckInPage({ events }: { events: EventRecord[] }) {
  const { user, notify } = useAuth();
  const upcomingApproved = events.filter(
    (e) =>
      e.status === 'approved' &&
      !e.is_past &&
      (e.club === user?.club_name || e.organizer_id === user?.id)
  );
  const [selectedEventId, setSelectedEventId] = useState<number>(upcomingApproved[0]?.id || 0);
  const [regs, setRegs] = useState<Registration[]>([]);
  const [ticketInput, setTicketInput] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);

  const loadRegs = (id: number) => {
    if (!id) return;
    setLoading(true);
    apiFetch<{ registrations: Registration[] }>(`/api/events/${id}/registrations`)
      .then((res) => setRegs(res.registrations))
      .catch((err) => notify(err.message, 'error'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (!selectedEventId && upcomingApproved.length > 0) {
      setSelectedEventId(upcomingApproved[0].id);
    }
  }, [upcomingApproved.length]);

  useEffect(() => {
    if (selectedEventId) loadRegs(selectedEventId);
  }, [selectedEventId]);

  const handleCheckIn = async (payload: { registrationId?: number; ticketCode?: string }) => {
    try {
      const res = await apiFetch<{ registration: Registration }>(`/api/events/${selectedEventId}/check-in`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setRegs((prev) => prev.map((r) => (r.id === res.registration.id ? res.registration : r)));
      setTicketInput('');
      notify(`Checked in ${res.registration.user_name} (${res.registration.ticket_code})!`, 'success');
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const selectedEvent = upcomingApproved.find((e) => e.id === selectedEventId);
  const confirmed = regs.filter((r) => r.status === 'confirmed');
  const checkedInCount = confirmed.filter((r) => Boolean(r.checked_in_at)).length;

  const filtered = regs.filter((r) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      (r.user_name || '').toLowerCase().includes(q) ||
      (r.roll_number || '').toLowerCase().includes(q) ||
      r.ticket_code.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
            Live QR & Attendee Check-in
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Blocks duplicate check-ins and unpaid tickets automatically
          </p>
        </div>

        <select
          aria-label="Select event for check-in"
          value={selectedEventId}
          onChange={(e) => setSelectedEventId(Number(e.target.value))}
          className="px-3.5 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-white dark:bg-slate-900 text-xs font-bold"
        >
          {upcomingApproved.map((e) => (
            <option key={e.id} value={e.id}>
              {e.title} ({e.confirmed_count} confirmed)
            </option>
          ))}
        </select>
      </div>

      {selectedEvent && (
        <div className="grid sm:grid-cols-3 gap-4">
          <div className="eh-card p-4">
            <div className="text-xs font-bold text-slate-500">Confirmed Attendees</div>
            <div className="text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white mt-1">
              {confirmed.length}
            </div>
          </div>
          <div className="eh-card p-4">
            <div className="text-xs font-bold text-slate-500">Checked In</div>
            <div className="text-2xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
              {checkedInCount}
            </div>
          </div>
          <div className="eh-card p-4">
            <div className="text-xs font-bold text-slate-500">Entry Fee Status</div>
            <div className="text-lg font-extrabold text-indigo-600 dark:text-indigo-400 mt-1">
              {selectedEvent.fee > 0 ? `Paid Event (₹${selectedEvent.fee})` : 'Free Event'}
            </div>
          </div>
        </div>
      )}

      {/* Ticket Scanner Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (ticketInput.trim()) handleCheckIn({ ticketCode: ticketInput.trim() });
        }}
        className="eh-card p-4 flex flex-wrap gap-3 items-center"
      >
        <div className="flex-1 min-w-[220px] relative">
          <QrCode className="w-4 h-4 text-indigo-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={ticketInput}
            onChange={(e) => setTicketInput(e.target.value)}
            placeholder="Scan or enter Ticket Code (e.g. EH-TN-201)"
            className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 text-xs font-mono-tabular"
          />
        </div>
        <button type="submit" className="eh-gradient-btn px-5 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5">
          <UserCheck className="w-4 h-4" /> Verify & Check In
        </button>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter student name or roll..."
            className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 text-xs"
          />
        </div>
      </form>

      {/* Attendees Table */}
      <div className="eh-card overflow-hidden">
        {loading ? (
          <div className="h-40 animate-pulse" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase font-bold">
                <tr>
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4">Roll No.</th>
                  <th className="py-3 px-4">Ticket Code</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Payment</th>
                  <th className="py-3 px-4 text-right">Check-in Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filtered.map((r) => (
                  <tr key={r.id}>
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900 dark:text-white">{r.user_name}</div>
                      <div className="text-[11px] text-slate-500">{r.course_year}</div>
                    </td>
                    <td className="py-3 px-4 font-mono-tabular">{r.roll_number || '-'}</td>
                    <td className="py-3 px-4 font-mono-tabular font-bold text-indigo-600 dark:text-indigo-400">
                      {r.ticket_code}
                    </td>
                    <td className="py-3 px-4 capitalize font-semibold">
                      {r.status === 'waitlisted' ? `Waitlisted #${r.waitlist_position}` : r.status}
                    </td>
                    <td className="py-3 px-4 uppercase font-bold text-[11px]">{r.payment_status}</td>
                    <td className="py-3 px-4 text-right">
                      {r.checked_in_at ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Checked in {new Date(r.checked_in_at).toLocaleTimeString('en-IN', { timeStyle: 'short' })}
                        </span>
                      ) : r.status === 'confirmed' ? (
                        <button
                          type="button"
                          onClick={() => handleCheckIn({ registrationId: r.id })}
                          className="eh-gradient-btn px-3 py-1.5 rounded-lg text-xs font-bold"
                        >
                          Check In
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                          <XCircle className="w-3.5 h-3.5" /> Not eligible
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
