import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Calendar, Check, Copy, Hexagon, MapPin, Share2, Sparkles, Users } from 'lucide-react';
import type { EventRecord } from '../types';
import { apiFetch } from '../utils/api';
import { EventImage } from '../components/EventImage';
import { WatermarkBackground } from '../components/WatermarkBackground';

export function PublicEventPage({
  slug,
  onGoLogin,
}: {
  slug: string;
  onGoLogin: () => void;
}) {
  const [event, setEvent] = useState<EventRecord | null>(null);
  const [error, setError] = useState('');
  const [qrUrl, setQrUrl] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    apiFetch<{ event: EventRecord }>(`/api/public/events/${encodeURIComponent(slug)}`)
      .then((res) => {
        setEvent(res.event);
        const shareUrl = `${window.location.origin}/e/${res.event.slug}`;
        QRCode.toDataURL(shareUrl, { width: 160, margin: 1 }).then(setQrUrl).catch(() => {});
      })
      .catch((err) => setError(err.message || 'Event not found or not published yet.'));
  }, [slug]);

  const shareUrl = typeof window !== 'undefined' ? `${window.location.origin}/e/${slug}` : '';

  const copyLink = () => {
    navigator.clipboard?.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="relative min-h-screen py-8 px-4 sm:px-6">
      <WatermarkBackground />
      <div className="relative z-10 max-w-4xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <button
            type="button"
            onClick={onGoLogin}
            className="flex items-center gap-2.5 text-left"
          >
            <span className="relative w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 via-violet-600 to-teal-500 flex items-center justify-center text-white">
              <Hexagon className="w-5 h-5" />
              <Sparkles className="w-2.5 h-2.5 absolute top-1.5 right-1.5" />
            </span>
            <span className="font-extrabold text-lg text-slate-900 dark:text-white">Event Hive • GLA</span>
          </button>

          <button
            type="button"
            onClick={onGoLogin}
            className="eh-gradient-btn px-4 py-2 rounded-xl text-xs font-bold"
          >
            Login to Register
          </button>
        </div>

        {error ? (
          <div className="eh-card p-10 text-center">
            <h1 className="text-xl font-extrabold text-slate-900 dark:text-white mb-2">Event Unavailable</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">{error}</p>
            <button type="button" onClick={onGoLogin} className="eh-gradient-btn px-5 py-2.5 rounded-xl text-sm font-bold">
              Go to Event Hive Login
            </button>
          </div>
        ) : !event ? (
          <div className="eh-card p-8 animate-pulse space-y-4">
            <div className="aspect-video rounded-2xl bg-slate-200 dark:bg-slate-800" />
            <div className="h-7 w-2/3 bg-slate-200 dark:bg-slate-800 rounded" />
          </div>
        ) : (
          <div className="eh-card overflow-hidden">
            <EventImage src={event.cover_image} alt={event.title} />
            <div className="p-6 sm:p-8 space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="text-xs font-bold text-indigo-600 dark:text-indigo-400 mb-1">
                    {event.club} · {event.category}
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                    {event.title}
                  </h1>
                </div>
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">
                  {event.fee > 0 ? `₹${event.fee} Entry` : 'Free Entry'}
                </span>
              </div>

              <div className="grid sm:grid-cols-3 gap-3 text-xs font-medium text-slate-600 dark:text-slate-300">
                <div className="flex items-center gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                  <Calendar className="w-4 h-4 text-indigo-600 shrink-0" />
                  <span>{new Date(event.start_time).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</span>
                </div>
                <div className="flex items-center gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                  <MapPin className="w-4 h-4 text-teal-600 shrink-0" />
                  <span>{event.venue}</span>
                </div>
                <div className="flex items-center gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                  <Users className="w-4 h-4 text-violet-600 shrink-0" />
                  <span>{event.seats_remaining} {event.seats_remaining === 1 ? 'seat' : 'seats'} left (of {event.capacity})</span>
                </div>
              </div>

              <p className="text-sm sm:text-base leading-relaxed text-slate-700 dark:text-slate-300">
                {event.description}
              </p>

              {event.guests && event.guests.length > 0 && (
                <div>
                  <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
                    Guests & Speakers
                  </h2>
                  <div className="grid sm:grid-cols-2 gap-3">
                    {event.guests.map((g) => (
                      <div key={g.id} className="flex items-center gap-3 p-3 rounded-xl border border-[var(--border-subtle)]">
                        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-indigo-600 to-teal-500 text-white font-bold text-xs flex items-center justify-center shrink-0">
                          {g.name.split(' ').map((x) => x[0]).join('').slice(0, 2)}
                        </div>
                        <div>
                          <div className="text-sm font-bold text-slate-900 dark:text-white">{g.name}</div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {g.designation} · {g.organization}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {event.sponsorships && event.sponsorships.length > 0 && (
                <div>
                  <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
                    Event Sponsors
                  </h2>
                  <div className="flex flex-wrap gap-2.5">
                    {event.sponsorships.map((s) => (
                      <div
                        key={s.id}
                        className="px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-800/60 text-xs font-bold text-slate-800 dark:text-slate-200"
                      >
                        {s.sponsor_name} <span className="text-indigo-600 dark:text-indigo-400">({s.sponsor_tier})</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="pt-4 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={copyLink}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'Link Copied' : 'Copy Share Link'}
                  </button>
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(`Check out ${event.title} at GLA University: ${shareUrl}`)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    Share on WhatsApp
                  </a>
                  <button
                    type="button"
                    onClick={onGoLogin}
                    className="eh-gradient-btn px-5 py-2 rounded-xl text-xs font-bold"
                  >
                    Login to Register ↗
                  </button>
                </div>
                {qrUrl && (
                  <img
                    src={qrUrl}
                    alt="QR code for public event page"
                    className="w-20 h-20 rounded-xl border border-[var(--border-subtle)] bg-white p-1"
                  />
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
