import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Edit3,
  Plus,
  Send,
  Sparkles,
  Trash2,
  Upload,
  UserPlus,
} from 'lucide-react';
import type { ConflictInfo, EventCategory, EventRecord, Guest } from '../../types';
import { apiFetch } from '../../utils/api';
import { useAuth } from '../../context/AuthContext';
import { EventImage } from '../../components/EventImage';
import { toLocalIsoInput, validateEventInput } from '../../utils/scheduling';

const PRESET_PHOTOS = [
  { label: 'Tech Fest Stage', url: '/images/events/tech_navya.jpg' },
  { label: 'Hackathon Coding', url: '/images/events/hackathon_1.jpg' },
  { label: 'All-Girls Hackathon', url: '/images/events/ravenx_women.jpg' },
  { label: 'Workshop Lab', url: '/images/events/workshop_lab.jpg' },
  { label: 'Robotics Arena', url: '/images/events/robotics_1.jpg' },
  { label: 'Speaker Talk', url: '/images/events/startup_talk.jpg' },
  { label: 'Photowalk', url: '/images/events/photo_walk.jpg' },
  { label: 'Cultural Dandiya', url: '/images/events/dandiya_1.jpg' },
];

const CATEGORIES: EventCategory[] = [
  'Tech Fest',
  'Hackathon',
  'Cultural',
  'Robotics',
  'Workshop',
  'Entrepreneurship',
  'Photography',
  'Alumni Meet',
];

export function OrganizerEventsPage({
  mode,
  events,
  editingEvent,
  onClearEditing,
  onSaved,
  onSelectEvent,
  onCloneEvent,
}: {
  mode: 'list' | 'create' | 'clone';
  events: EventRecord[];
  editingEvent: EventRecord | null;
  onClearEditing: () => void;
  onSaved: () => void;
  onSelectEvent: (id: number) => void;
  onCloneEvent: (ev: EventRecord) => Promise<void>;
}) {
  const { user, notify } = useAuth();
  const myEvents = events.filter((e) => e.club === user?.club_name || e.organizer_id === user?.id);

  // Form state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<EventCategory>('Workshop');
  const [venue, setVenue] = useState('Main Auditorium');
  const [startTime, setStartTime] = useState(() => toLocalIsoInput(new Date(Date.now() + 9 * 86400_000)));
  const [endTime, setEndTime] = useState(() => toLocalIsoInput(new Date(Date.now() + 9 * 86400_000 + 3 * 3600_000)));
  const [deadline, setDeadline] = useState(() => toLocalIsoInput(new Date(Date.now() + 8 * 86400_000)));
  const [capacity, setCapacity] = useState('100');
  const [fee, setFee] = useState('0');
  const [coverImage, setCoverImage] = useState('/images/events/workshop_lab.jpg');
  const [isMajor, setIsMajor] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [conflicts, setConflicts] = useState<ConflictInfo[]>([]);
  const [suggestions, setSuggestions] = useState<{ start_time: string; end_time: string; label: string }[]>([]);
  const [aiModeLabel, setAiModeLabel] = useState('');
  const [aiTags, setAiTags] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  // Guest Manager for existing event
  const [guests, setGuests] = useState<Guest[]>([]);
  const [gName, setGName] = useState('');
  const [gDesig, setGDesig] = useState('');
  const [gOrg, setGOrg] = useState('');
  const [gBio, setGBio] = useState('');
  const [gType, setGType] = useState<Guest['type']>('speaker');

  useEffect(() => {
    if (editingEvent) {
      setTitle(editingEvent.title);
      setDescription(editingEvent.description);
      setCategory(editingEvent.category);
      setVenue(editingEvent.venue);
      setStartTime(editingEvent.start_time ? toLocalIsoInput(new Date(editingEvent.start_time)) : '');
      setEndTime(editingEvent.end_time ? toLocalIsoInput(new Date(editingEvent.end_time)) : '');
      setDeadline(editingEvent.registration_deadline ? toLocalIsoInput(new Date(editingEvent.registration_deadline)) : '');
      setCapacity(String(editingEvent.capacity));
      setFee(String(editingEvent.fee));
      setCoverImage(editingEvent.cover_image);
      setIsMajor(editingEvent.is_major);
      setFieldErrors({});
      setConflicts([]);
      setSuggestions([]);
      apiFetch<{ event: EventRecord }>(`/api/events/${editingEvent.id}`)
        .then((res) => setGuests(res.event.guests || []))
        .catch(() => {});
    } else if (mode === 'create') {
      setTitle('');
      setDescription('');
      setGuests([]);
      setFieldErrors({});
    }
  }, [editingEvent, mode]);

  // Automatic conflict checking
  useEffect(() => {
    if (mode !== 'create' && !editingEvent) return;
    if (!venue || !startTime || !endTime) return;
    const timer = setTimeout(() => {
      apiFetch<{ conflicts: ConflictInfo[]; suggestions: any[] }>('/api/events/check-conflicts', {
        method: 'POST',
        body: JSON.stringify({
          id: editingEvent?.id,
          venue,
          club: user?.club_name,
          start_time: new Date(startTime).toISOString(),
          end_time: new Date(endTime).toISOString(),
          status: 'pending_approval',
          is_major: isMajor,
        }),
      })
        .then((res) => {
          setConflicts(res.conflicts || []);
          setSuggestions(res.suggestions || []);
        })
        .catch(() => {});
    }, 300);
    return () => clearTimeout(timer);
  }, [venue, startTime, endTime, isMajor, editingEvent?.id, mode]);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputEl = e.target;
    const file = inputEl.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setFieldErrors((prev) => ({ ...prev, cover_image: 'Image must be under 2 MB.' }));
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
        setCoverImage(res.url);
        setFieldErrors((prev) => {
          const copy = { ...prev };
          delete copy.cover_image;
          return copy;
        });
        notify('Cover photograph updated!', 'success');
      } catch (err: any) {
        notify(err.message, 'error');
      } finally {
        inputEl.value = '';
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAiCopy = async () => {
    setBusy(true);
    try {
      const res = await apiFetch<{ mode: string; description: string; tagline: string; tags: string[] }>(
        '/api/ai/event-description',
        {
          method: 'POST',
          body: JSON.stringify({ title: title || 'Campus Tech Showcase', category, club: user?.club_name, venue }),
        }
      );
      setDescription(`${res.description}\n\nTagline: "${res.tagline}"`);
      setAiModeLabel(res.mode);
      setAiTags(res.tags || []);
      notify(`Event copy generated (${res.mode}).`, 'success');
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSave = async (submitForApproval: boolean) => {
    const input = {
      title,
      description,
      category,
      venue,
      start_time: startTime,
      end_time: endTime,
      registration_deadline: deadline,
      capacity,
      fee,
      cover_image: coverImage,
      is_major: isMajor,
    };
    const allowEmptyDates = Boolean(editingEvent && editingEvent.status === 'draft' && !submitForApproval);
    const errs = validateEventInput(input, { isNew: !editingEvent, allowEmptyDates });
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) {
      notify('Please fix the highlighted validation errors.', 'error');
      return;
    }

    setBusy(true);
    try {
      if (editingEvent) {
        const res = await apiFetch<{ reapprovalTriggered?: boolean }>(`/api/events/${editingEvent.id}`, {
          method: 'PUT',
          body: JSON.stringify({ ...input, submitForApproval }),
        });
        notify(
          res.reapprovalTriggered
            ? 'Date/venue/fee changed — event returned to Faculty Pending Approval.'
            : submitForApproval
            ? 'Event submitted for Faculty approval!'
            : 'Event updated!',
          'success'
        );
        onClearEditing();
      } else {
        await apiFetch('/api/events', {
          method: 'POST',
          body: JSON.stringify({ ...input, submitForApproval }),
        });
        notify(
          submitForApproval ? 'Event submitted to Faculty Approval Queue!' : 'Saved as draft.',
          'success'
        );
      }
      onSaved();
    } catch (err: any) {
      if (err.data?.fieldErrors) setFieldErrors(err.data.fieldErrors);
      if (err.data?.conflicts) setConflicts(err.data.conflicts);
      if (err.data?.suggestions) setSuggestions(err.data.suggestions);
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleClone = async (ev: EventRecord) => {
    setBusy(true);
    try {
      await onCloneEvent(ev);
    } finally {
      setBusy(false);
    }
  };

  const addGuest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEvent) return;
    try {
      const res = await apiFetch<{ guest: Guest }>(`/api/events/${editingEvent.id}/guests`, {
        method: 'POST',
        body: JSON.stringify({ name: gName, designation: gDesig, organization: gOrg, bio: gBio, type: gType }),
      });
      setGuests((prev) => [...prev, res.guest]);
      setGName('');
      setGDesig('');
      setGOrg('');
      setGBio('');
      notify('Guest added.', 'success');
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const removeGuest = async (id: number) => {
    await apiFetch(`/api/guests/${id}`, { method: 'DELETE' });
    setGuests((prev) => prev.filter((g) => g.id !== id));
  };

  if (mode === 'clone') {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">Clone Event</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Duplicate any current or past event (title, venue, guests, sponsors, budget plan & photo) into a fresh draft
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {events.map((ev) => (
            <div key={ev.id} className="eh-card overflow-hidden flex flex-col">
              <EventImage src={ev.cover_image} alt={ev.title} />
              <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                    {ev.club} · {ev.category}
                  </div>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white mt-0.5">{ev.title}</h3>
                  <div className="text-xs text-slate-500 mt-1">
                    {ev.venue} · Cap {ev.capacity} · {ev.fee > 0 ? `₹${ev.fee}` : 'Free'}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleClone(ev)}
                  className="eh-gradient-btn w-full py-2.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <Copy className="w-3.5 h-3.5" /> Clone into New Draft
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (mode === 'create' || editingEvent) {
    return (
      <div className="max-w-4xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                {editingEvent ? `Edit Event: ${editingEvent.title}` : 'Create New Event'}
              </h1>
              {editingEvent && (
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-bold capitalize ${
                    editingEvent.status === 'approved'
                      ? 'bg-emerald-100 text-emerald-800'
                      : editingEvent.status === 'pending_approval'
                      ? 'bg-amber-100 text-amber-800'
                      : editingEvent.status === 'rejected'
                      ? 'bg-rose-100 text-rose-800'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {editingEvent.status === 'draft' ? 'Draft' : editingEvent.status.replace('_', ' ')}
                </span>
              )}
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              {editingEvent?.status === 'approved'
                ? 'Note: changing date, venue, or fee returns an approved event to Pending Approval; description/photo/guest edits stay live.'
                : 'Complete all required fields, preview real-time venue conflicts, and submit to Faculty for approval.'}
            </p>
          </div>
          {editingEvent && (
            <button
              type="button"
              onClick={onClearEditing}
              className="px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] text-xs font-bold"
            >
              Back to My Events
            </button>
          )}
        </div>

        {/* Conflict Warnings */}
        {conflicts.length > 0 && (
          <div className="p-4 rounded-2xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 space-y-2">
            <div className="flex items-center gap-2 text-xs font-extrabold text-amber-800 dark:text-amber-300">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Scheduling Conflict Detected ({conflicts.length})</span>
            </div>
            {conflicts.map((c, idx) => (
              <div key={idx} className="text-xs text-amber-900 dark:text-amber-200">
                • <strong>{c.severity === 'block' ? '[Blocked on Submit]' : '[Warning]'}</strong> {c.reason}
              </div>
            ))}
            {suggestions.length > 0 && (
              <div className="pt-2">
                <div className="text-[11px] font-bold uppercase text-amber-700 dark:text-amber-300 mb-1.5">
                  Next 3 Free Slots for {venue}:
                </div>
                <div className="flex flex-wrap gap-2">
                  {suggestions.map((s, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => {
                        setStartTime(s.start_time);
                        setEndTime(s.end_time);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-amber-100"
                    >
                      Use: {s.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="eh-card p-6 space-y-5">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Event Title *</label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. GLA Cloud Architecture Bootcamp"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 text-sm"
              />
              {fieldErrors.title && <p className="text-xs text-rose-600 mt-1">{fieldErrors.title}</p>}
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Category *</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as EventCategory)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 text-sm"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-bold uppercase text-slate-500">Description *</label>
              <button
                type="button"
                disabled={busy}
                onClick={handleAiCopy}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-xs font-bold hover:bg-indigo-100"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Generate Event Description with AI {aiModeLabel ? `(${aiModeLabel})` : ''}
              </button>
            </div>
            <textarea
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the agenda, speakers, prerequisites, and key takeaways..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 text-sm"
            />
            {fieldErrors.description && <p className="text-xs text-rose-600 mt-1">{fieldErrors.description}</p>}
            {aiTags.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                Suggested tags: {aiTags.join(' · ')}
              </div>
            )}
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Venue *</label>
              <input
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
                placeholder="Main Auditorium"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 text-sm"
              />
              {fieldErrors.venue && <p className="text-xs text-rose-600 mt-1">{fieldErrors.venue}</p>}
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Capacity *</label>
              <input
                type="number"
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 text-sm tabular-nums"
              />
              {fieldErrors.capacity && <p className="text-xs text-rose-600 mt-1">{fieldErrors.capacity}</p>}
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Fee (₹, 0 = Free) *</label>
              <input
                type="number"
                value={fee}
                onChange={(e) => setFee(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 text-sm tabular-nums"
              />
              {fieldErrors.fee && <p className="text-xs text-rose-600 mt-1">{fieldErrors.fee}</p>}
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Start Date & Time *</label>
              <input
                type="datetime-local"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 text-xs"
              />
              {fieldErrors.start_time && <p className="text-xs text-rose-600 mt-1">{fieldErrors.start_time}</p>}
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">End Date & Time *</label>
              <input
                type="datetime-local"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 text-xs"
              />
              {fieldErrors.end_time && <p className="text-xs text-rose-600 mt-1">{fieldErrors.end_time}</p>}
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Reg. Deadline *</label>
              <input
                type="datetime-local"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 text-xs"
              />
              {fieldErrors.registration_deadline && (
                <p className="text-xs text-rose-600 mt-1">{fieldErrors.registration_deadline}</p>
              )}
            </div>
          </div>

          {/* Cover Photo Upload / Selection */}
          <div className="grid sm:grid-cols-2 gap-4 items-start">
            <div className="space-y-2">
              <label className="block text-xs font-bold uppercase text-slate-500">
                Cover Photograph (Upload ≤ 2 MB or Choose Photo) *
              </label>
              <input
                value={coverImage}
                onChange={(e) => setCoverImage(e.target.value)}
                placeholder="/images/events/workshop_lab.jpg"
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 text-xs"
              />
              <div className="flex flex-wrap gap-1.5">
                {PRESET_PHOTOS.map((p) => (
                  <button
                    key={p.url}
                    type="button"
                    onClick={() => setCoverImage(p.url)}
                    className={`px-2 py-1 rounded-lg text-[11px] font-semibold border ${
                      coverImage === p.url
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300'
                        : 'border-[var(--border-subtle)]'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-[var(--border-subtle)] text-xs font-bold cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800">
                <Upload className="w-3.5 h-3.5 text-indigo-600" />
                <span>Upload Custom Photo (max 2 MB)</span>
                <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={handlePhotoUpload} />
              </label>
              {fieldErrors.cover_image && <p className="text-xs text-rose-600">{fieldErrors.cover_image}</p>}
            </div>

            <div className="rounded-2xl overflow-hidden border border-[var(--border-subtle)]">
              <EventImage src={coverImage} alt={title || 'Event Cover Preview'} />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
            <input type="checkbox" checked={isMajor} onChange={(e) => setIsMajor(e.target.checked)} />
            <span>Mark as Major Flagship Club Event (triggers same-day club clash warnings)</span>
          </label>

          <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-wrap justify-end gap-2.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => handleSave(false)}
              className="px-4 py-2.5 rounded-xl border border-[var(--border-subtle)] text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {editingEvent ? 'Save Changes' : 'Save as Draft'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => handleSave(true)}
              className="eh-gradient-btn px-5 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Send className="w-3.5 h-3.5" />
              Submit for Faculty Approval
            </button>
          </div>
        </div>

        {/* Guest Manager when editing */}
        {editingEvent && (
          <div className="eh-card p-6 space-y-4">
            <div className="flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-indigo-600" />
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                Manage Guests & Speakers ({guests.length})
              </h2>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              {guests.map((g) => (
                <div key={g.id} className="flex items-center justify-between gap-2 p-3 rounded-xl border border-[var(--border-subtle)]">
                  <div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white">{g.name}</div>
                    <div className="text-xs text-slate-500">
                      {g.designation} · {g.organization} ({g.type})
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeGuest(g.id)}
                    aria-label={`Remove guest ${g.name}`}
                    className="text-rose-500 hover:text-rose-700"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            <form onSubmit={addGuest} className="grid sm:grid-cols-5 gap-2">
              <input
                required
                value={gName}
                onChange={(e) => setGName(e.target.value)}
                placeholder="Guest Name"
                className="px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 text-xs"
              />
              <input
                required
                value={gDesig}
                onChange={(e) => setGDesig(e.target.value)}
                placeholder="Designation"
                className="px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 text-xs"
              />
              <input
                required
                value={gOrg}
                onChange={(e) => setGOrg(e.target.value)}
                placeholder="Organization"
                className="px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 text-xs"
              />
              <select
                value={gType}
                onChange={(e) => setGType(e.target.value as Guest['type'])}
                className="px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 text-xs"
              >
                <option value="speaker">Speaker</option>
                <option value="chief guest">Chief Guest</option>
                <option value="judge">Judge</option>
                <option value="performer">Performer</option>
              </select>
              <button type="submit" className="eh-gradient-btn px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1">
                <Plus className="w-3.5 h-3.5" /> Add Guest
              </button>
            </form>
          </div>
        )}
      </div>
    );
  }

  // My Events List View
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">My Club Events</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            All drafts, pending approvals, rejected submissions with faculty comments, and live published events
          </p>
        </div>
      </div>

      <div className="space-y-3">
        {myEvents.map((ev) => (
          <div key={ev.id} className="eh-card p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <div className="w-28 shrink-0 rounded-xl overflow-hidden hidden sm:block">
                <EventImage src={ev.cover_image} alt={ev.title} />
              </div>
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold capitalize ${
                      ev.status === 'approved'
                        ? 'bg-emerald-100 text-emerald-800'
                        : ev.status === 'pending_approval'
                        ? 'bg-amber-100 text-amber-800'
                        : ev.status === 'rejected'
                        ? 'bg-rose-100 text-rose-800'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {ev.status === 'draft' ? 'Draft' : ev.status.replace('_', ' ')}
                  </span>
                  <span className="text-xs font-semibold text-slate-500">
                    {ev.category} · {ev.venue}
                  </span>
                </div>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white truncate">{ev.title}</h3>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {ev.start_time
                    ? new Date(ev.start_time).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
                    : 'Dates not set'}{' '}
                  · {ev.confirmed_count}/{ev.capacity} registered · {ev.fee > 0 ? `₹${ev.fee}` : 'Free'}
                </div>
                {ev.faculty_comment && (
                  <div className="text-xs text-rose-600 dark:text-rose-400 font-medium">
                    Faculty Comment: {ev.faculty_comment}
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onSelectEvent(ev.id)}
                className="px-3 py-2 rounded-xl border border-[var(--border-subtle)] text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                View
              </button>
              <button
                type="button"
                onClick={() => {
                  window.dispatchEvent(new CustomEvent('eh-edit-event', { detail: ev }));
                }}
                className="px-3 py-2 rounded-xl border border-[var(--border-subtle)] text-xs font-bold inline-flex items-center gap-1 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Edit3 className="w-3.5 h-3.5" /> Edit
              </button>
              <button
                type="button"
                onClick={() => handleClone(ev)}
                className="px-3 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-xs font-bold inline-flex items-center gap-1"
              >
                <Copy className="w-3.5 h-3.5" /> Clone
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
