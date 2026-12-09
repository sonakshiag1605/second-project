import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Calendar,
  Check,
  Clock,
  Copy,
  CreditCard,
  Download,
  MapPin,
  Share2,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import type { EventRecord } from '../../types';
import { apiFetch } from '../../utils/api';
import { useAuth } from '../../context/AuthContext';
import { EventImage } from '../../components/EventImage';
import { downloadCertificatePdf } from '../../utils/pdfGenerator';

export function EventDetailsModal({
  eventId,
  onClose,
  onUpdated,
}: {
  eventId: number;
  onClose: () => void;
  onUpdated: () => void;
}) {
  const { user, notify } = useAuth();
  const [event, setEvent] = useState<EventRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [paymentStep, setPaymentStep] = useState<'none' | 'checkout'>('none');
  const [payMethod, setPayMethod] = useState<'UPI' | 'Card' | 'Net Banking'>('UPI');
  const [qrUrl, setQrUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [holdSecondsLeft, setHoldSecondsLeft] = useState<number | null>(null);

  const load = () => {
    setLoading(true);
    apiFetch<{ event: EventRecord }>(`/api/events/${eventId}`)
      .then((res) => {
        setEvent(res.event);
        const shareUrl = `${window.location.origin}/e/${res.event.slug}`;
        QRCode.toDataURL(shareUrl, { width: 120, margin: 1 }).then(setQrUrl).catch(() => {});
        if (res.event.my_registration?.status === 'held') {
          setPaymentStep('checkout');
        } else {
          setPaymentStep('none');
        }
      })
      .catch((err) => notify(err.message, 'error'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [eventId]);

  useEffect(() => {
    if (!event?.my_registration?.hold_expires_at || event.my_registration.status !== 'held') {
      setHoldSecondsLeft(null);
      return;
    }
    const tick = () => {
      const diff = Math.max(
        0,
        Math.floor((new Date(event.my_registration!.hold_expires_at!).getTime() - Date.now()) / 1000)
      );
      setHoldSecondsLeft(diff);
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [event?.my_registration?.hold_expires_at, event?.my_registration?.status]);

  const handleRegister = async () => {
    if (!event) return;
    setBusy(true);
    try {
      const isPaidAndOpen = event.fee > 0 && event.seats_remaining > 0;
      const res = await apiFetch<{ registration: any; event: EventRecord }>(`/api/events/${event.id}/register`, {
        method: 'POST',
        body: JSON.stringify({ startPaymentHold: isPaidAndOpen }),
      });
      setEvent(res.event);
      onUpdated();
      if (res.registration.status === 'held') {
        setPaymentStep('checkout');
        notify('Seat held for 10 minutes. Complete payment to confirm your ticket.', 'info');
      } else if (res.registration.status === 'waitlisted') {
        notify(`Added to waitlist at position #${res.registration.waitlist_position}.`, 'info');
      } else {
        notify(`Registration confirmed! Ticket ${res.registration.ticket_code}`, 'success');
      }
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handlePay = async (outcome: 'success' | 'fail') => {
    if (!event) return;
    setBusy(true);
    try {
      const res = await apiFetch<{ event: EventRecord; registration: any }>(`/api/events/${event.id}/pay`, {
        method: 'POST',
        body: JSON.stringify({ method: payMethod, simulateOutcome: outcome }),
      });
      setEvent(res.event);
      setPaymentStep('none');
      onUpdated();
      notify(`Payment successful via ${payMethod}! Ticket ${res.registration.ticket_code} confirmed.`, 'success');
    } catch (err: any) {
      notify(err.message, 'error');
      load();
      onUpdated();
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = async () => {
    if (!event) return;
    setBusy(true);
    try {
      const res = await apiFetch<{ event: EventRecord; promoted: any }>(`/api/events/${event.id}/cancel`, {
        method: 'POST',
      });
      setEvent(res.event);
      setPaymentStep('none');
      onUpdated();
      notify(
        res.promoted
          ? 'Registration cancelled. Next waitlisted student has been automatically promoted!'
          : 'Registration cancelled.',
        'info'
      );
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const shareUrl = event ? `${window.location.origin}/e/${event.slug}` : '';

  const copyShare = () => {
    if (!shareUrl) return;
    navigator.clipboard?.writeText(shareUrl);
    setCopied(true);
    notify('Public share link copied!', 'success');
    setTimeout(() => setCopied(false), 2000);
  };

  const myReg = event?.my_registration;
  const activeReg = myReg && myReg.status !== 'cancelled';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={event?.title || 'Event Details'}
    >
      <div className="relative w-full max-w-3xl eh-card overflow-hidden my-8 max-h-[90vh] flex flex-col">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close event details"
          className="absolute top-3 right-3 z-20 w-9 h-9 rounded-full bg-slate-950/70 text-white flex items-center justify-center hover:bg-slate-900"
        >
          <X className="w-4 h-4" />
        </button>

        {loading || !event ? (
          <div className="p-8 space-y-4 animate-pulse">
            <div className="aspect-video bg-slate-200 dark:bg-slate-800 rounded-2xl" />
            <div className="h-6 w-2/3 bg-slate-200 dark:bg-slate-800 rounded" />
            <div className="h-20 bg-slate-200 dark:bg-slate-800 rounded" />
          </div>
        ) : (
          <div className="overflow-y-auto">
            <EventImage src={event.cover_image} alt={event.title} />

            <div className="p-6 space-y-5">
              {/* Header */}
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                    {event.club} · {event.category}
                  </div>
                  <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white mt-0.5">
                    {event.title}
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-3 py-1 rounded-full text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100">
                    {event.fee > 0 ? `₹${event.fee}` : 'Free'}
                  </span>
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-bold ${
                      event.seats_remaining === 0
                        ? 'bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300'
                        : event.seats_remaining <= 5
                        ? 'bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300'
                        : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                    }`}
                  >
                    {event.seats_remaining === 0
                      ? `Full (${event.waitlisted_count} waitlisted)`
                      : `${event.seats_remaining} / ${event.capacity} ${event.seats_remaining === 1 ? 'seat' : 'seats'} left`}
                  </span>
                </div>
              </div>

              {/* Metadata Grid */}
              <div className="grid sm:grid-cols-2 gap-3 text-xs text-slate-600 dark:text-slate-300">
                <div className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                  <Calendar className="w-4 h-4 text-indigo-600 shrink-0" />
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">Schedule</div>
                    <div>
                      {event.start_time && event.end_time
                        ? `${new Date(event.start_time).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })} – ${new Date(event.end_time).toLocaleTimeString('en-IN', { timeStyle: 'short' })}`
                        : 'Dates not set'}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                  <MapPin className="w-4 h-4 text-teal-600 shrink-0" />
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">Venue</div>
                    <div>{event.venue}</div>
                  </div>
                </div>
                <div className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                  <Clock className="w-4 h-4 text-amber-500 shrink-0" />
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">Registration Deadline</div>
                    <div>
                      {event.registration_deadline
                        ? new Date(event.registration_deadline).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
                        : 'Not set'}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                  <Users className="w-4 h-4 text-violet-600 shrink-0" />
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">Turnout</div>
                    <div>
                      {event.confirmed_count} confirmed · {event.waitlisted_count} waitlisted
                    </div>
                  </div>
                </div>
              </div>

              <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">{event.description}</p>

              {/* Demo Payment Checkout Panel */}
              {paymentStep === 'checkout' && myReg?.status === 'held' && (
                <div className="p-4 rounded-2xl border border-indigo-300 dark:border-indigo-700 bg-indigo-50/70 dark:bg-indigo-950/40 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <CreditCard className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                      <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                        Order Summary — ₹{event.fee}
                      </span>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200">
                      Demo Payment Gateway (mock)
                      {holdSecondsLeft !== null
                        ? ` • Hold ${Math.floor(holdSecondsLeft / 60)}:${String(holdSecondsLeft % 60).padStart(2, '0')}`
                        : ''}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    {(['UPI', 'Card', 'Net Banking'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setPayMethod(m)}
                        className={`py-2 px-3 rounded-xl text-xs font-bold border transition-colors ${
                          payMethod === m
                            ? 'border-indigo-600 bg-indigo-600 text-white'
                            : 'border-[var(--border-subtle)] bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handlePay('success')}
                      className="eh-gradient-btn px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      Pay ₹{event.fee} & Confirm Ticket
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handlePay('fail')}
                      className="px-3.5 py-2 rounded-xl border border-rose-300 dark:border-rose-800 text-xs font-bold text-rose-600 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    >
                      Simulate Payment Failure
                    </button>
                  </div>
                </div>
              )}

              {/* Guests & Speakers */}
              {event.guests && event.guests.length > 0 && (
                <div>
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2.5">
                    Guests & Speakers
                  </h3>
                  <div className="grid sm:grid-cols-2 gap-2.5">
                    {event.guests.map((g) => (
                      <div key={g.id} className="flex items-start gap-3 p-3 rounded-xl border border-[var(--border-subtle)]">
                        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-indigo-600 to-violet-600 text-white font-bold text-xs flex items-center justify-center shrink-0">
                          {g.name.split(' ').map((x) => x[0]).join('').slice(0, 2)}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-slate-900 dark:text-white truncate">{g.name}</div>
                          <div className="text-xs text-indigo-600 dark:text-indigo-400 font-semibold">
                            {g.designation} · {g.organization}
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">{g.bio}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Sponsors Strip */}
              {event.sponsorships && event.sponsorships.length > 0 && (
                <div>
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2.5">
                    Sponsors (by Tier)
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {event.sponsorships.map((s) => (
                      <div
                        key={s.id}
                        className="px-3 py-1.5 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-800/60 text-xs font-bold text-slate-800 dark:text-slate-200"
                      >
                        {s.sponsor_name}{' '}
                        <span className="text-[11px] text-teal-600 dark:text-teal-400">· {s.sponsor_tier}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Footer Action Row */}
              <div className="pt-4 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {event.status === 'approved' && (
                    <>
                      <button
                        type="button"
                        onClick={copyShare}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--border-subtle)] text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        {copied ? 'Copied' : 'Share Link'}
                      </button>
                      <a
                        href={`https://wa.me/?text=${encodeURIComponent(`Join ${event.title} at GLA University: ${shareUrl}`)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--border-subtle)] text-xs font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        WhatsApp
                      </a>
                      <a
                        href={`/e/${event.slug}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--border-subtle)] text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40"
                      >
                        Public Page ↗
                      </a>
                    </>
                  )}
                  {qrUrl && event.status === 'approved' && (
                    <img
                      src={qrUrl}
                      alt="QR code to share event"
                      className="w-9 h-9 rounded-lg border border-[var(--border-subtle)] bg-white p-0.5"
                    />
                  )}
                </div>

                {user?.role === 'student' && myReg?.status === 'confirmed' && myReg.checked_in_at && (
                  <button
                    type="button"
                    onClick={() => {
                      downloadCertificatePdf(user, event, myReg.ticket_code);
                      notify('Certificate PDF downloaded!', 'success');
                    }}
                    className="eh-gradient-btn px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download Certificate (PDF)
                  </button>
                )}

                {user?.role === 'student' && !event.is_past && (
                  <div className="flex items-center gap-2">
                    {activeReg ? (
                      <>
                        <span className="px-3 py-1.5 rounded-xl text-xs font-bold bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300">
                          {myReg.status === 'confirmed'
                            ? `Confirmed (${myReg.ticket_code})`
                            : myReg.status === 'waitlisted'
                            ? `Waitlisted #${myReg.waitlist_position}`
                            : 'Seat Held (Pending Pay)'}
                        </span>
                        {!myReg.checked_in_at && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={handleCancel}
                            className="px-4 py-2 rounded-xl border border-rose-300 dark:border-rose-800 text-xs font-bold text-rose-600 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                          >
                            Cancel Registration
                          </button>
                        )}
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleRegister}
                        className="eh-gradient-btn px-5 py-2.5 rounded-xl text-xs font-bold"
                      >
                        {busy
                          ? 'Processing...'
                          : event.seats_remaining === 0
                          ? 'Join Waitlist'
                          : event.fee > 0
                          ? `Pay ₹${event.fee} & Register`
                          : 'Register Now'}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
