import React, { useEffect, useState } from 'react';
import { Award, Calendar, CheckCircle2, Download, MapPin, MessageSquare, Star } from 'lucide-react';
import type { EventRecord, Registration } from '../../types';
import { apiFetch } from '../../utils/api';
import { useAuth } from '../../context/AuthContext';
import { downloadCertificatePdf } from '../../utils/pdfGenerator';
import { EventImage } from '../../components/EventImage';

export function StudentAttendedPage({ events }: { events: EventRecord[] }) {
  const { user, notify } = useAuth();
  const [regs, setRegs] = useState<Registration[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedbackTarget, setFeedbackTarget] = useState<EventRecord | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');

  useEffect(() => {
    apiFetch<{ registrations: Registration[] }>('/api/registrations/me')
      .then((res) => setRegs(res.registrations))
      .finally(() => setLoading(false));
  }, []);

  const activeRegs = regs.filter((r) => r.status === 'confirmed');
  const attendedRegs = activeRegs.filter((r) => Boolean(r.checked_in_at));
  const attendancePct = activeRegs.length > 0 ? Math.round((attendedRegs.length / activeRegs.length) * 100) : 0;
  const hivePoints = attendedRegs.length * 50;
  const badge =
    attendedRegs.length >= 5 ? 'Champion (5+)' : attendedRegs.length >= 3 ? 'Active (3+)' : attendedRegs.length >= 1 ? 'Newbie (1+)' : 'Explorer';

  const submitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!feedbackTarget) return;
    try {
      await apiFetch(`/api/events/${feedbackTarget.id}/feedback`, {
        method: 'POST',
        body: JSON.stringify({ rating, comment }),
      });
      notify('Thank you! Your feedback has been recorded for organizer & faculty reports.', 'success');
      setFeedbackTarget(null);
      setComment('');
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
          My Attended Events & Certificates
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Verified check-ins, downloadable certificates, Hive Points, and post-event feedback
        </p>
      </div>

      {/* Stats Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="eh-card p-4">
          <div className="text-xs font-bold text-slate-500 dark:text-slate-400">Registered</div>
          <div className="text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white mt-1">
            {activeRegs.length}
          </div>
        </div>
        <div className="eh-card p-4">
          <div className="text-xs font-bold text-slate-500 dark:text-slate-400">Attended (Checked In)</div>
          <div className="text-2xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
            {attendedRegs.length}
          </div>
        </div>
        <div className="eh-card p-4">
          <div className="text-xs font-bold text-slate-500 dark:text-slate-400">Attendance Rate</div>
          <div className="text-2xl font-extrabold tabular-nums text-indigo-600 dark:text-indigo-400 mt-1">
            {attendancePct}%
          </div>
        </div>
        <div className="eh-card p-4">
          <div className="text-xs font-bold text-slate-500 dark:text-slate-400">Hive Points & Tier</div>
          <div className="flex items-center gap-2 mt-1">
            <span className="text-2xl font-extrabold tabular-nums text-amber-500">{hivePoints}</span>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300">
              {badge}
            </span>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="grid md:grid-cols-2 gap-4">
          {[1, 2].map((i) => (
            <div key={i} className="eh-card h-56 animate-pulse" />
          ))}
        </div>
      ) : attendedRegs.length === 0 ? (
        <div className="eh-card p-10 text-center">
          <Award className="w-8 h-8 text-indigo-500 mx-auto mb-2" />
          <h3 className="text-base font-bold text-slate-900 dark:text-white">No checked-in events yet</h3>
          <p className="text-xs text-slate-500 mt-1">Once an organizer scans your QR ticket at an event, your certificate unlocks here.</p>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-5">
          {attendedRegs.map((r) => {
            const ev = events.find((e) => e.id === r.event_id) || ({
              id: r.event_id,
              slug: r.event_slug || 'event',
              title: r.event_title || 'Campus Event',
              club: r.event_club || 'GLA Club',
              venue: r.event_venue || 'GLA Campus',
              start_time: r.event_start_time || new Date().toISOString(),
              cover_image: r.event_cover || '',
            } as EventRecord);

            return (
              <div key={r.id} className="eh-card overflow-hidden flex flex-col">
                <EventImage src={ev.cover_image} alt={ev.title} />
                <div className="p-5 space-y-3 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400">{ev.club}</span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Verified Check-in
                      </span>
                    </div>
                    <h3 className="text-lg font-extrabold text-slate-900 dark:text-white mt-1">{ev.title}</h3>
                    <div className="mt-2 space-y-1 text-xs text-slate-500 dark:text-slate-400">
                      <div className="flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5" />
                        <span>Checked in: {new Date(r.checked_in_at!).toLocaleString('en-IN')}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5" />
                        <span>{ev.venue}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (!user) return;
                        downloadCertificatePdf(user, ev, r.ticket_code);
                        notify('Certificate PDF downloaded!', 'success');
                      }}
                      className="eh-gradient-btn px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download Certificate (PDF)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFeedbackTarget(ev);
                        setRating(5);
                      }}
                      className="px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      Give Feedback
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {feedbackTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs" role="dialog" aria-modal="true">
          <form onSubmit={submitFeedback} className="eh-card w-full max-w-md p-6 space-y-4">
            <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
              Rate {feedbackTarget.title}
            </h3>
            <div className="flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  aria-label={`${star} stars`}
                  className="p-1"
                >
                  <Star
                    className={`w-7 h-7 ${
                      star <= rating ? 'fill-amber-400 text-amber-400' : 'text-slate-300 dark:text-slate-600'
                    }`}
                  />
                </button>
              ))}
            </div>
            <textarea
              rows={3}
              required
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Share what you liked or what could improve next time..."
              className="w-full p-3 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setFeedbackTarget(null)}
                className="px-4 py-2 rounded-xl border border-[var(--border-subtle)] text-xs font-bold"
              >
                Cancel
              </button>
              <button type="submit" className="eh-gradient-btn px-4 py-2 rounded-xl text-xs font-bold">
                Submit Feedback
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
