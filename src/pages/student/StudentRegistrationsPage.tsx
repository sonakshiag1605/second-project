import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Calendar, Download, MapPin, QrCode, X } from 'lucide-react';
import type { EventRecord, Registration } from '../../types';
import { apiFetch } from '../../utils/api';
import { useAuth } from '../../context/AuthContext';
import { downloadCertificatePdf } from '../../utils/pdfGenerator';

export function StudentRegistrationsPage({ onRefreshEvents }: { onRefreshEvents: () => void }) {
  const { user, notify } = useAuth();
  const [regs, setRegs] = useState<Registration[]>([]);
  const [loading, setLoading] = useState(true);
  const [ticketModal, setTicketModal] = useState<{ reg: Registration; qr: string } | null>(null);

  const load = () => {
    setLoading(true);
    apiFetch<{ registrations: Registration[] }>('/api/registrations/me')
      .then((res) => setRegs(res.registrations))
      .catch((err) => notify(err.message, 'error'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const openTicket = async (r: Registration) => {
    const qr = await QRCode.toDataURL(
      JSON.stringify({ ticket: r.ticket_code, eventId: r.event_id, userId: r.user_id }),
      { width: 220, margin: 1 }
    );
    setTicketModal({ reg: r, qr });
  };

  const cancelReg = async (eventId: number) => {
    try {
      const res = await apiFetch<{ promoted: any }>(`/api/events/${eventId}/cancel`, { method: 'POST' });
      notify(
        res.promoted
          ? 'Cancelled! Next waitlisted student was promoted automatically.'
          : 'Registration cancelled.',
        'info'
      );
      load();
      onRefreshEvents();
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">My Registrations</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Your confirmed QR passes, waitlist queue positions, and payment status
        </p>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="eh-card h-24 animate-pulse" />
          ))}
        </div>
      ) : regs.length === 0 ? (
        <div className="eh-card p-10 text-center">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">No registrations yet</h3>
          <p className="text-xs text-slate-500 mt-1">Explore upcoming events to claim your seat.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {regs.map((r) => {
            const isPast = r.event_end_time ? new Date(r.event_end_time).getTime() < Date.now() : false;
            const statusCls =
              r.status === 'confirmed'
                ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                : r.status === 'waitlisted'
                ? 'bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300'
                : r.status === 'held'
                ? 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400';

            return (
              <div
                key={r.id}
                className="eh-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${statusCls}`}>
                      {r.status === 'waitlisted'
                        ? `Waitlisted (#${r.waitlist_position})`
                        : r.status[0].toUpperCase() + r.status.slice(1)}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                      Payment: {r.payment_status.toUpperCase()}
                      {r.payment_method ? ` (${r.payment_method})` : ''}
                    </span>
                    {r.checked_in_at && (
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-teal-100 dark:bg-teal-950 text-teal-700 dark:text-teal-300">
                        Checked In
                      </span>
                    )}
                  </div>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white">{r.event_title}</h3>
                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" />
                      {r.event_start_time
                        ? new Date(r.event_start_time).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
                        : ''}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5" />
                      {r.event_venue}
                    </span>
                    <span className="font-mono-tabular font-semibold text-indigo-600 dark:text-indigo-400">
                      {r.ticket_code}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {r.status === 'confirmed' && r.checked_in_at && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!user) return;
                        downloadCertificatePdf(
                          user,
                          {
                            id: r.event_id,
                            slug: r.event_slug || 'event',
                            title: r.event_title || 'Campus Event',
                            club: r.event_club || 'GLA Club',
                            venue: r.event_venue || 'GLA Campus',
                            start_time: r.event_start_time || new Date().toISOString(),
                            cover_image: r.event_cover || '',
                          } as EventRecord,
                          r.ticket_code
                        );
                        notify('Certificate PDF downloaded!', 'success');
                      }}
                      className="eh-gradient-btn px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download Certificate (PDF)
                    </button>
                  )}
                  {r.status === 'confirmed' && (
                    <button
                      type="button"
                      onClick={() => openTicket(r)}
                      className={`${
                        r.checked_in_at
                          ? 'px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5'
                          : 'eh-gradient-btn px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5'
                      }`}
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      QR Ticket
                    </button>
                  )}
                  {!isPast && r.status !== 'cancelled' && !r.checked_in_at && (
                    <button
                      type="button"
                      onClick={() => cancelReg(r.event_id)}
                      className="px-3.5 py-2 rounded-xl border border-rose-300 dark:border-rose-800 text-xs font-bold text-rose-600 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* QR Ticket Modal */}
      {ticketModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="eh-card w-full max-w-sm p-6 text-center space-y-4 relative">
            <button
              type="button"
              onClick={() => setTicketModal(null)}
              aria-label="Close ticket"
              className="absolute top-3 right-3 w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              Event Hive Entry Pass
            </div>
            <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">{ticketModal.reg.event_title}</h3>
            <img
              src={ticketModal.qr}
              alt={`QR ticket ${ticketModal.reg.ticket_code}`}
              className="mx-auto w-48 h-48 rounded-2xl border border-[var(--border-subtle)] bg-white p-2"
            />
            <div className="font-mono-tabular text-sm font-bold text-slate-900 dark:text-white">
              {ticketModal.reg.ticket_code}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Show this QR code at {ticketModal.reg.event_venue} for instant organizer check-in.
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
