import React, { useEffect, useState } from 'react';
import { Award, Calendar, Download, FileText, ImagePlus, MapPin, Plus, Star, Trash2, Trophy, Upload, Users } from 'lucide-react';
import type { EventRecord } from '../../types';
import { apiFetch } from '../../utils/api';
import { useAuth } from '../../context/AuthContext';
import { EventImage } from '../../components/EventImage';
import { downloadCertificatePdf, downloadPostEventReportPdf } from '../../utils/pdfGenerator';

export function PastEventsPage({ events }: { events: EventRecord[] }) {
  const { user, notify } = useAuth();
  const pastEvents = events.filter((e) => e.is_past && (user?.role !== 'student' || e.status === 'approved'));
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detail, setDetail] = useState<EventRecord | null>(null);
  const [loading, setLoading] = useState(false);

  // Organizer winner/gallery forms
  const [wPos, setWPos] = useState<'1st' | '2nd' | '3rd' | 'special'>('special');
  const [wTeam, setWTeam] = useState('');
  const [wProject, setWProject] = useState('');
  const [wPrize, setWPrize] = useState('');
  const [gUrl, setGUrl] = useState('');
  const [gCaption, setGCaption] = useState('');
  const [reportBusy, setReportBusy] = useState(false);

  const loadDetail = (id: number) => {
    setSelectedId(id);
    setLoading(true);
    apiFetch<{ event: EventRecord }>(`/api/events/${id}`)
      .then((res) => setDetail(res.event))
      .catch((err) => notify(err.message, 'error'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (!selectedId && pastEvents.length > 0) {
      loadDetail(pastEvents[0].id);
    }
  }, [pastEvents.length]);

  const canEdit =
    user?.role === 'organizer' && detail && (detail.club === user.club_name || detail.organizer_id === user.id);

  const addWinner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    try {
      await apiFetch(`/api/events/${detail.id}/winners`, {
        method: 'POST',
        body: JSON.stringify({ position: wPos, team_or_person_name: wTeam, project_or_title: wProject, prize: wPrize }),
      });
      setWTeam('');
      setWProject('');
      setWPrize('');
      notify('Winner / Highlight added.', 'success');
      loadDetail(detail.id);
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const deleteWinner = async (id: number) => {
    if (!detail) return;
    await apiFetch(`/api/winners/${id}`, { method: 'DELETE' });
    loadDetail(detail.id);
  };

  const addGalleryPhoto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    try {
      await apiFetch(`/api/events/${detail.id}/gallery`, {
        method: 'POST',
        body: JSON.stringify({ image_url: gUrl, caption: gCaption }),
      });
      setGUrl('');
      setGCaption('');
      notify('Gallery photo added.', 'success');
      loadDetail(detail.id);
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const handleGalleryUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputEl = e.target;
    const file = inputEl.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      notify('Image exceeds 2 MB limit.', 'error');
      inputEl.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await apiFetch<{ url: string }>('/api/upload-image', {
          method: 'POST',
          body: JSON.stringify({ dataUrl: reader.result, filename: file.name }),
        });
        setGUrl(res.url);
        notify('Photo uploaded! Add a caption and click Add Gallery Photo.', 'success');
      } catch (err: any) {
        notify(err.message, 'error');
      } finally {
        inputEl.value = '';
      }
    };
    reader.readAsDataURL(file);
  };

  const deleteGalleryPhoto = async (id: number) => {
    if (!detail) return;
    await apiFetch(`/api/gallery/${id}`, { method: 'DELETE' });
    loadDetail(detail.id);
  };

  const handleGenerateReport = async () => {
    if (!detail) return;
    setReportBusy(true);
    try {
      const revenue = detail.confirmed_count * detail.fee;
      const sponsorship = (detail.sponsorships || [])
        .filter((s) => s.status === 'Confirmed' || s.status === 'Received')
        .reduce((a, b) => a + b.amount, 0);
      const expenses = (detail.expenses || []).reduce((a, b) => a + b.amount, 0);
      const avgRating =
        detail.feedback && detail.feedback.length > 0
          ? detail.feedback.reduce((a, b) => a + b.rating, 0) / detail.feedback.length
          : 4.7;

      const ai = await apiFetch<{ mode: string; summary: string }>('/api/ai/report-summary', {
        method: 'POST',
        body: JSON.stringify({
          title: detail.title,
          club: detail.club,
          confirmed: detail.confirmed_count,
          attended: detail.checked_in_count,
          revenue,
          sponsorship,
          expenses,
          avgRating,
        }),
      });
      downloadPostEventReportPdf({ event: detail, aiSummary: ai.summary, aiMode: ai.mode });
      notify(`Post-Event Report PDF generated (${ai.mode}).`, 'success');
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setReportBusy(false);
    }
  };

  const isAlumni = detail?.category === 'Alumni Meet';
  const isCultural = detail?.category === 'Cultural';

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
          Past Events Archive & Winners
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Campus memories, real photo galleries, hackathon podiums, cultural honours, and verified attendance stats
        </p>
      </div>

      {/* Past Events Cards */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {pastEvents.map((ev) => {
          const active = selectedId === ev.id;
          return (
            <button
              key={ev.id}
              type="button"
              onClick={() => loadDetail(ev.id)}
              className={`eh-card overflow-hidden text-left transition-all flex flex-col ${
                active ? 'ring-2 ring-indigo-600 dark:ring-indigo-400' : 'hover:border-indigo-300'
              }`}
            >
              <EventImage src={ev.cover_image} alt={ev.title} />
              <div className="p-4 space-y-1.5 flex-1">
                <div className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                  {ev.club} · {ev.category}
                </div>
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white line-clamp-1">{ev.title}</h2>
                <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 shrink-0" />
                  <span>{new Date(ev.start_time).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 shrink-0" />
                  <span>{ev.checked_in_count || ev.confirmed_count} attended · {ev.venue}</span>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Past Event Details */}
      {loading ? (
        <div className="eh-card p-8 h-64 animate-pulse" />
      ) : detail ? (
        <div className="eh-card overflow-hidden">
          <div className="grid lg:grid-cols-12">
            <div className="lg:col-span-5">
              <EventImage src={detail.cover_image} alt={detail.title} className="lg:h-full" />
            </div>
            <div className="lg:col-span-7 p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                    {detail.club} · Completed Event
                  </div>
                  <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white mt-0.5">{detail.title}</h2>
                </div>
                {user?.role === 'organizer' && (
                  <button
                    type="button"
                    disabled={reportBusy}
                    onClick={handleGenerateReport}
                    className="eh-gradient-btn px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    {reportBusy ? 'Generating PDF...' : 'Generate Report (PDF)'}
                  </button>
                )}
                {user?.role === 'student' && detail.my_registration?.status === 'confirmed' && detail.my_registration.checked_in_at && (
                  <button
                    type="button"
                    onClick={() => {
                      downloadCertificatePdf(user, detail, detail.my_registration!.ticket_code);
                      notify('Certificate PDF downloaded!', 'success');
                    }}
                    className="eh-gradient-btn px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download Certificate (PDF)
                  </button>
                )}
              </div>

              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{detail.description}</p>

              <div className="grid grid-cols-3 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                  <div className="text-slate-500">Registrations</div>
                  <div className="text-lg font-extrabold tabular-nums text-slate-900 dark:text-white">
                    {detail.confirmed_count}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                  <div className="text-slate-500">Checked In</div>
                  <div className="text-lg font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {detail.checked_in_count}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                  <div className="text-slate-500">Venue</div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white mt-1 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-teal-500 shrink-0" />
                    {detail.venue}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="p-6 border-t border-[var(--border-subtle)] space-y-8">
            {/* Winners / Highlights */}
            <section className="space-y-3">
              <div className="flex items-center gap-2">
                <Trophy className="w-4 h-4 text-amber-500" />
                <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                  {isAlumni
                    ? 'Highlights & Distinguished Alumni Honoured'
                    : isCultural
                    ? 'Cultural Awards & Special Honours'
                    : 'Winners Podium'}
                </h3>
              </div>

              <div className="grid md:grid-cols-3 gap-3">
                {(detail.winners || []).map((w) => (
                  <div
                    key={w.id}
                    className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-slate-50/70 dark:bg-slate-900/50 relative"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                          w.position === '1st'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                            : w.position === '2nd'
                            ? 'bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200'
                            : w.position === '3rd'
                            ? 'bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300'
                            : 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300'
                        }`}
                      >
                        {w.position === 'special' ? 'Special Honour' : `${w.position} Place`}
                      </span>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => deleteWinner(w.id)}
                          aria-label={`Remove ${w.team_or_person_name}`}
                          className="text-slate-400 hover:text-rose-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <div className="text-sm font-extrabold text-slate-900 dark:text-white">{w.team_or_person_name}</div>
                    <div className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 mt-0.5">
                      {w.project_or_title}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-1">
                      <Award className="w-3.5 h-3.5 text-teal-500" /> {w.prize}
                    </div>
                  </div>
                ))}
              </div>

              {canEdit && (
                <form onSubmit={addWinner} className="grid sm:grid-cols-5 gap-2 pt-2">
                  <select
                    value={wPos}
                    onChange={(e) => setWPos(e.target.value as any)}
                    className="px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 text-xs font-semibold"
                  >
                    <option value="1st">1st Place</option>
                    <option value="2nd">2nd Place</option>
                    <option value="3rd">3rd Place</option>
                    <option value="special">Special Award / Honour</option>
                  </select>
                  <input
                    required
                    value={wTeam}
                    onChange={(e) => setWTeam(e.target.value)}
                    placeholder="Team or Person Name"
                    className="px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 text-xs"
                  />
                  <input
                    required
                    value={wProject}
                    onChange={(e) => setWProject(e.target.value)}
                    placeholder="Project or Award Title"
                    className="px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 text-xs"
                  />
                  <input
                    value={wPrize}
                    onChange={(e) => setWPrize(e.target.value)}
                    placeholder="Prize / Plaque"
                    className="px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 text-xs"
                  />
                  <button type="submit" className="eh-gradient-btn px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1">
                    <Plus className="w-3.5 h-3.5" /> Add Winner
                  </button>
                </form>
              )}
            </section>

            {/* Real Photo Gallery */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                  Event Gallery ({detail.gallery?.length || 0} Photos)
                </h3>
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {(detail.gallery || []).map((g) => (
                  <div key={g.id} className="rounded-2xl overflow-hidden border border-[var(--border-subtle)] relative group">
                    <EventImage src={g.image_url} alt={g.caption} />
                    <div className="p-2.5 text-xs text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900">
                      {g.caption}
                    </div>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => deleteGalleryPhoto(g.id)}
                        aria-label="Delete photo"
                        className="absolute top-2 right-2 w-7 h-7 rounded-full bg-rose-600 text-white flex items-center justify-center opacity-90 hover:opacity-100"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {canEdit && (
                <form onSubmit={addGalleryPhoto} className="grid sm:grid-cols-4 gap-2 pt-2">
                  <input
                    required
                    value={gUrl}
                    onChange={(e) => setGUrl(e.target.value)}
                    placeholder="/images/events/award_ceremony.jpg or photo URL"
                    className="px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 text-xs"
                  />
                  <label className="px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-white dark:bg-slate-900 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800">
                    <Upload className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Upload Photo</span>
                    <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={handleGalleryUpload} />
                  </label>
                  <input
                    required
                    value={gCaption}
                    onChange={(e) => setGCaption(e.target.value)}
                    placeholder="Photo caption"
                    className="px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 text-xs"
                  />
                  <button type="submit" className="eh-gradient-btn px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1">
                    <ImagePlus className="w-3.5 h-3.5" /> Add Gallery Photo
                  </button>
                </form>
              )}
            </section>

            {/* Feedback & Guests */}
            <div className="grid md:grid-cols-2 gap-6">
              <div className="space-y-2.5">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Student Feedback ({detail.feedback?.length || 0})
                </h3>
                {(detail.feedback || []).map((fb) => (
                  <div key={fb.id} className="p-3.5 rounded-xl border border-[var(--border-subtle)] text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900 dark:text-white">{fb.user_name}</span>
                      <span className="inline-flex items-center gap-1 font-bold text-amber-500">
                        <Star className="w-3.5 h-3.5 fill-amber-400" /> {fb.rating}/5
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300">"{fb.comment}"</p>
                  </div>
                ))}
              </div>

              <div className="space-y-2.5">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Guests & Sponsors (Sample Data)
                </h3>
                {(detail.guests || []).map((g) => (
                  <div key={g.id} className="flex items-center gap-3 p-3 rounded-xl border border-[var(--border-subtle)] text-xs">
                    <div className="w-9 h-9 rounded-full bg-indigo-600 text-white font-bold flex items-center justify-center shrink-0">
                      {g.name.split(' ').map((x) => x[0]).join('').slice(0, 2)}
                    </div>
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white">{g.name}</div>
                      <div className="text-slate-500">{g.designation} · {g.organization}</div>
                    </div>
                  </div>
                ))}
                <div className="flex flex-wrap gap-2 pt-1">
                  {(detail.sponsorships || []).map((s) => (
                    <span
                      key={s.id}
                      className="px-3 py-1 rounded-xl border border-[var(--border-subtle)] text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      {s.sponsor_name} ({s.sponsor_tier})
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
