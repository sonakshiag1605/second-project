import type { ConflictInfo, EventRecord } from '../types';

export interface EventFormInput {
  title: string;
  description: string;
  category: string;
  venue: string;
  start_time: string;
  end_time: string;
  registration_deadline: string;
  capacity: number | string;
  fee: number | string;
  cover_image: string;
  is_major?: boolean;
}

export interface ValidationErrors {
  [field: string]: string;
}

export function validateEventInput(
  input: EventFormInput,
  options: { isNew: boolean; now?: Date; allowEmptyDates?: boolean } = { isNew: true }
): ValidationErrors {
  const errors: ValidationErrors = {};
  const now = options.now ?? new Date();
  const allowEmpty = Boolean(options.allowEmptyDates);

  if (!input.title || input.title.trim().length < 3) {
    errors.title = 'Event title must be at least 3 characters.';
  }
  if (!input.description || input.description.trim().length < 15) {
    errors.description = 'Description must be at least 15 characters.';
  }
  if (!input.category || !input.category.trim()) {
    errors.category = 'Please choose an event category.';
  }
  if (!input.venue || !input.venue.trim()) {
    errors.venue = 'Venue is required.';
  }

  const start = input.start_time ? new Date(input.start_time) : new Date(NaN);
  const end = input.end_time ? new Date(input.end_time) : new Date(NaN);
  const deadline = input.registration_deadline ? new Date(input.registration_deadline) : new Date(NaN);

  if (!input.start_time) {
    if (!allowEmpty) errors.start_time = 'Valid start date & time is required.';
  } else if (Number.isNaN(start.getTime())) {
    errors.start_time = 'Valid start date & time is required.';
  } else if (options.isNew && start.getTime() < now.getTime() - 60_000) {
    errors.start_time = 'New events cannot be scheduled in the past.';
  }

  if (!input.end_time) {
    if (!allowEmpty) errors.end_time = 'Valid end date & time is required.';
  } else if (Number.isNaN(end.getTime())) {
    errors.end_time = 'Valid end date & time is required.';
  } else if (!Number.isNaN(start.getTime()) && end.getTime() <= start.getTime()) {
    errors.end_time = 'End time must be strictly after start time.';
  }

  if (!input.registration_deadline) {
    if (!allowEmpty) errors.registration_deadline = 'Registration deadline is required.';
  } else if (Number.isNaN(deadline.getTime())) {
    errors.registration_deadline = 'Registration deadline is required.';
  } else if (!Number.isNaN(end.getTime()) && deadline.getTime() > end.getTime()) {
    errors.registration_deadline = 'Registration deadline cannot be after event end time.';
  }

  const capNum = Number(input.capacity);
  if (!Number.isInteger(capNum) || capNum <= 0) {
    errors.capacity = 'Capacity must be a positive whole number.';
  }

  const feeNum = Number(input.fee);
  if (Number.isNaN(feeNum) || feeNum < 0) {
    errors.fee = 'Fee cannot be negative (use 0 for free events).';
  }

  if (!input.cover_image || !input.cover_image.trim()) {
    errors.cover_image = 'Cover photograph is required.';
  }

  return errors;
}

export function intervalsOverlap(aStart: Date, aEnd: Date, bStart: Date, bEnd: Date): boolean {
  return aStart.getTime() < bEnd.getTime() && bStart.getTime() < aEnd.getTime();
}

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function detectEventConflicts(
  candidate: {
    id?: number;
    venue: string;
    club: string;
    start_time: string;
    end_time: string;
    status?: string;
    is_major?: boolean;
  },
  existingEvents: Pick<
    EventRecord,
    'id' | 'title' | 'venue' | 'club' | 'start_time' | 'end_time' | 'status' | 'is_major'
  >[]
): ConflictInfo[] {
  const start = new Date(candidate.start_time);
  const end = new Date(candidate.end_time);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return [];

  const conflicts: ConflictInfo[] = [];
  const normVenue = candidate.venue.trim().toLowerCase();

  for (const ev of existingEvents) {
    if (candidate.id && ev.id === candidate.id) continue;
    if (ev.status === 'rejected') continue;

    const evStart = new Date(ev.start_time);
    const evEnd = new Date(ev.end_time);
    if (Number.isNaN(evStart.getTime()) || Number.isNaN(evEnd.getTime())) continue;

    const sameVenue = ev.venue.trim().toLowerCase() === normVenue;
    if (sameVenue && intervalsOverlap(start, end, evStart, evEnd)) {
      const bothApproved = ev.status === 'approved' && candidate.status === 'approved';
      conflicts.push({
        severity: bothApproved || ev.status === 'approved' ? 'block' : 'warn',
        reason:
          ev.status === 'approved'
            ? `Venue "${ev.venue}" is already booked by approved event "${ev.title}".`
            : `Venue "${ev.venue}" overlaps with "${ev.title}" (${ev.status.replace('_', ' ')}).`,
        conflicting_event_id: ev.id,
        conflicting_event_title: ev.title,
        conflicting_venue: ev.venue,
        conflicting_start: ev.start_time,
        conflicting_end: ev.end_time,
      });
    } else if (
      ev.club === candidate.club &&
      (ev.is_major || candidate.is_major) &&
      isSameDay(start, evStart)
    ) {
      conflicts.push({
        severity: 'warn',
        reason: `Club "${ev.club}" already has a major event ("${ev.title}") on this date.`,
        conflicting_event_id: ev.id,
        conflicting_event_title: ev.title,
        conflicting_venue: ev.venue,
        conflicting_start: ev.start_time,
        conflicting_end: ev.end_time,
      });
    }
  }

  return conflicts;
}

export function suggestFreeVenueSlots(
  venue: string,
  desiredStartIso: string,
  desiredEndIso: string,
  existingEvents: Pick<EventRecord, 'id' | 'venue' | 'start_time' | 'end_time' | 'status'>[],
  excludeEventId?: number
): { start_time: string; end_time: string; label: string }[] {
  const start = new Date(desiredStartIso);
  const end = new Date(desiredEndIso);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) return [];

  const durationMs = end.getTime() - start.getTime();
  const normVenue = venue.trim().toLowerCase();
  const venueEvents = existingEvents
    .filter((e) => e.id !== excludeEventId && e.status !== 'rejected' && e.venue.trim().toLowerCase() === normVenue && e.start_time && e.end_time)
    .map((e) => ({ start: new Date(e.start_time), end: new Date(e.end_time) }))
    .filter((e) => !Number.isNaN(e.start.getTime()) && !Number.isNaN(e.end.getTime()));

  const suggestions: { start_time: string; end_time: string; label: string }[] = [];
  // Step forward in 2-hour increments starting after desired start, clamping campus hours 09:00–20:00
  let cursor = new Date(start.getTime() + 2 * 3600_000);
  let attempts = 0;

  while (suggestions.length < 3 && attempts < 120) {
    attempts++;
    const hour = cursor.getHours();
    if (hour < 9) {
      cursor.setHours(9, 0, 0, 0);
    } else if (hour >= 20) {
      cursor.setDate(cursor.getDate() + 1);
      cursor.setHours(9, 0, 0, 0);
    }

    const candStart = new Date(cursor);
    const candEnd = new Date(cursor.getTime() + durationMs);
    const overlaps = venueEvents.some((ve) => intervalsOverlap(candStart, candEnd, ve.start, ve.end));

    if (!overlaps) {
      const fmtDate = candStart.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
      });
      const fmtTime = (d: Date) =>
        d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
      suggestions.push({
        start_time: toLocalIsoInput(candStart),
        end_time: toLocalIsoInput(candEnd),
        label: `${fmtDate}, ${fmtTime(candStart)} – ${fmtTime(candEnd)}`,
      });
      cursor = new Date(candStart.getTime() + 24 * 3600_000); // next day option or +4h
    } else {
      cursor = new Date(cursor.getTime() + 2 * 3600_000);
    }
  }

  return suggestions;
}

export function toLocalIsoInput(d: Date): string {
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(
    d.getMinutes()
  )}`;
}
