import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { db } from './db';
import {
  attachOptionalUser,
  clearAuthCookie,
  requireAuth,
  requireRole,
  setAuthCookie,
  signToken,
  type AuthenticatedRequest,
} from './auth';
import {
  generateEventCopy,
  generatePostEventSummary,
  generateSponsorPitch,
  optimizeBudgetAdvice,
} from './ai';
import {
  detectEventConflicts,
  suggestFreeVenueSlots,
  validateEventInput,
} from '../src/utils/scheduling';
import { calculateBudgetSummary } from '../src/utils/budgetMath';
import type { EventRecord } from '../src/types';

export const apiRouter = Router();

const UPLOADS_DIR = path.resolve(process.cwd(), 'public', 'uploads');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

function cleanupExpiredHolds() {
  db.prepare(
    `UPDATE registrations SET status = 'cancelled', payment_status = 'failed'
     WHERE status = 'held' AND hold_expires_at IS NOT NULL AND datetime(hold_expires_at) < datetime('now')`
  ).run();
}

function createNotification(userId: number, title: string, message: string, type = 'info') {
  db.prepare(
    `INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)`
  ).run(userId, title, message, type);
}

function makeSlug(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const rand = crypto.randomBytes(2).toString('hex');
  return `${base || 'event'}-${rand}`;
}

function promoteNextWaitlisted(eventId: number, eventTitle: string, isPaidEvent: boolean) {
  const next = db
    .prepare(
      `SELECT * FROM registrations WHERE event_id = ? AND status = 'waitlisted'
       ORDER BY waitlist_position ASC, id ASC LIMIT 1`
    )
    .get(eventId) as any;

  if (!next) return null;

  const holdUntil = isPaidEvent
    ? new Date(Date.now() + 24 * 3600_000).toISOString()
    : null;

  db.prepare(
    `UPDATE registrations
     SET status = ?, waitlist_position = NULL, payment_status = ?, hold_expires_at = ?
     WHERE id = ?`
  ).run(
    'confirmed',
    isPaidEvent && next.payment_status !== 'paid' ? 'paid' : next.payment_status,
    holdUntil,
    next.id
  );

  // Re-number remaining waitlisted positions
  const remaining = db
    .prepare(
      `SELECT id FROM registrations WHERE event_id = ? AND status = 'waitlisted' ORDER BY waitlist_position ASC, id ASC`
    )
    .all(eventId) as { id: number }[];

  remaining.forEach((r, idx) => {
    db.prepare(`UPDATE registrations SET waitlist_position = ? WHERE id = ?`).run(idx + 1, r.id);
  });

  createNotification(
    next.user_id,
    'Waitlist Promoted!',
    `A seat opened up for "${eventTitle}" and your registration is now Confirmed (Ticket ${next.ticket_code}).`,
    'success'
  );

  return next;
}

function enrichEvent(row: any, currentUserId?: number, includeDetails = false): EventRecord {
  cleanupExpiredHolds();

  const counts = db
    .prepare(
      `SELECT
        SUM(CASE WHEN status IN ('confirmed', 'held') THEN 1 ELSE 0 END) as confirmed_count,
        SUM(CASE WHEN status = 'waitlisted' THEN 1 ELSE 0 END) as waitlisted_count,
        SUM(CASE WHEN checked_in_at IS NOT NULL THEN 1 ELSE 0 END) as checked_in_count
       FROM registrations WHERE event_id = ?`
    )
    .get(row.id) as { confirmed_count: number | null; waitlisted_count: number | null; checked_in_count: number | null };

  const confirmedCount = Number(counts?.confirmed_count || 0);
  const waitlistedCount = Number(counts?.waitlisted_count || 0);
  const checkedInCount = Number(counts?.checked_in_count || 0);
  const seatsRemaining = Math.max(0, row.capacity - confirmedCount);
  const isPast = row.end_time ? new Date(row.end_time).getTime() < Date.now() : false;

  const organizer = db.prepare(`SELECT name FROM users WHERE id = ?`).get(row.organizer_id) as { name: string } | undefined;

  let myReg: any = null;
  if (currentUserId) {
    myReg = db
      .prepare(`SELECT * FROM registrations WHERE event_id = ? AND user_id = ?`)
      .get(row.id, currentUserId);
  }

  // Calculate planned budget total
  const budgetRow = db.prepare(`SELECT * FROM budgets WHERE event_id = ?`).get(row.id) as any;
  let budgetTotal = 0;
  let budgetPlan: any = null;
  if (budgetRow) {
    const items = db.prepare(`SELECT * FROM budget_items WHERE budget_id = ?`).all(budgetRow.id) as any[];
    const confirmedSponsor = (
      db
        .prepare(
          `SELECT COALESCE(SUM(amount), 0) as total FROM sponsorships WHERE event_id = ? AND status IN ('Confirmed', 'Received')`
        )
        .get(row.id) as { total: number }
    ).total;

    const sum = calculateBudgetSummary({
      items,
      gstEnabled: Boolean(budgetRow.gst_enabled),
      contingencyPct: budgetRow.contingency_pct,
      expectedAttendees: budgetRow.expected_attendees,
      ticketPrice: budgetRow.ticket_price,
      sponsorshipAmount: confirmedSponsor > 0 ? confirmedSponsor : budgetRow.expected_sponsorship,
      scenario: budgetRow.scenario || 'expected',
    });
    budgetTotal = sum.totalCost;

    if (includeDetails) {
      budgetPlan = {
        ...budgetRow,
        gst_enabled: Boolean(budgetRow.gst_enabled),
        faculty_approved: Boolean(budgetRow.faculty_approved),
        confirmed_sponsorship: confirmedSponsor,
        items,
      };
    }
  }

  const base: EventRecord = {
    id: row.id,
    slug: row.slug,
    title: row.title,
    description: row.description,
    category: row.category,
    club: row.club,
    organizer_id: row.organizer_id,
    organizer_name: organizer?.name || 'Club Organizer',
    venue: row.venue,
    start_time: row.start_time,
    end_time: row.end_time,
    registration_deadline: row.registration_deadline,
    capacity: row.capacity,
    fee: row.fee,
    cover_image: row.cover_image,
    status: row.status,
    is_major: Boolean(row.is_major),
    faculty_comment: row.faculty_comment,
    confirmed_count: confirmedCount,
    waitlisted_count: waitlistedCount,
    checked_in_count: checkedInCount,
    seats_remaining: seatsRemaining,
    is_past: isPast,
    budget_total: budgetTotal,
    my_registration: myReg || null,
  };

  if (includeDetails) {
    base.guests = db.prepare(`SELECT * FROM guests WHERE event_id = ? ORDER BY id ASC`).all(row.id) as any[];
    base.winners = db.prepare(`SELECT * FROM winners WHERE event_id = ? ORDER BY id ASC`).all(row.id) as any[];
    base.gallery = db.prepare(`SELECT * FROM event_gallery WHERE event_id = ? ORDER BY id ASC`).all(row.id) as any[];
    base.sponsorships = db
      .prepare(
        `SELECT s.*, sp.name as sponsor_name, sp.tier as sponsor_tier, sp.industry as sponsor_industry
         FROM sponsorships s JOIN sponsors sp ON s.sponsor_id = sp.id
         WHERE s.event_id = ?
         ORDER BY CASE sp.tier WHEN 'Title' THEN 1 WHEN 'Platinum' THEN 2 WHEN 'Gold' THEN 3 WHEN 'Silver' THEN 4 ELSE 5 END`
      )
      .all(row.id) as any[];
    base.expenses = db.prepare(`SELECT * FROM expenses WHERE event_id = ? ORDER BY paid_on DESC`).all(row.id) as any[];
    base.feedback = db
      .prepare(
        `SELECT f.*, u.name as user_name FROM feedback f JOIN users u ON f.user_id = u.id
         WHERE f.event_id = ? ORDER BY f.created_at DESC`
      )
      .all(row.id) as any[];
    base.budget = budgetPlan;
  }

  return base;
}

// ================= AUTH ROUTES =================
apiRouter.post('/auth/login', (req, res) => {
  const { email, password, role } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }
  const user = db
    .prepare(`SELECT * FROM users WHERE lower(email) = lower(?)`)
    .get(String(email).trim()) as any;
  if (!user || !bcrypt.compareSync(String(password), user.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }
  if (role && user.role !== role) {
    return res.status(403).json({
      error: `This account belongs to the ${user.role} portal. Please select the matching portal card.`,
    });
  }
  const token = signToken({
    userId: user.id,
    email: user.email,
    role: user.role,
    name: user.name,
    club_name: user.club_name,
  });
  setAuthCookie(req, res, token);
  const { password_hash: _, ...safeUser } = user;
  return res.json({ token, user: safeUser });
});

apiRouter.post('/auth/demo-login', (req, res) => {
  const { role } = req.body || {};
  const demoEmails: Record<string, string> = {
    student: 'sonakshi.agarwal_cs26@gla.ac.in',
    organizer: 'organizer.coding@gla.ac.in',
    faculty: 'dr.sanjay.gupta@gla.ac.in',
  };
  const email = demoEmails[String(role)];
  if (!email) {
    return res.status(400).json({ error: 'Invalid demo role.' });
  }
  const user = db.prepare(`SELECT * FROM users WHERE email = ?`).get(email) as any;
  if (!user) {
    return res.status(404).json({ error: 'Demo user not found.' });
  }
  const token = signToken({
    userId: user.id,
    email: user.email,
    role: user.role,
    name: user.name,
    club_name: user.club_name,
  });
  setAuthCookie(req, res, token);
  const { password_hash: _, ...safeUser } = user;
  return res.json({ token, user: safeUser });
});

apiRouter.post('/auth/signup', (req, res) => {
  const { role, name, email, password, roll_number, course_year, club_name } = req.body || {};
  if (role !== 'student' && role !== 'organizer') {
    return res.status(403).json({ error: 'Self-registration is available for Students and Club Organizers only.' });
  }
  if (!name || String(name).trim().length < 2) {
    return res.status(400).json({ error: 'Full name is required.' });
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email))) {
    return res.status(400).json({ error: 'A valid email address is required.' });
  }
  if (!password || String(password).length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  }
  if (role === 'student' && (!roll_number || !course_year)) {
    return res.status(400).json({ error: 'GLA roll number and course/year are required for students.' });
  }
  if (role === 'organizer' && (!club_name || String(club_name).trim().length < 2)) {
    return res.status(400).json({ error: 'Club name is required for organizers.' });
  }

  const existing = db.prepare(`SELECT id FROM users WHERE lower(email) = lower(?)`).get(String(email).trim());
  if (existing) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }

  const hash = bcrypt.hashSync(String(password), 10);
  const info = db
    .prepare(
      `INSERT INTO users (name, email, password_hash, role, roll_number, course_year, club_name)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      String(name).trim(),
      String(email).trim().toLowerCase(),
      hash,
      role,
      role === 'student' ? String(roll_number).trim() : null,
      role === 'student' ? String(course_year).trim() : null,
      role === 'organizer' ? String(club_name).trim() : null
    );

  const user = db.prepare(`SELECT * FROM users WHERE id = ?`).get(info.lastInsertRowid) as any;
  const token = signToken({
    userId: user.id,
    email: user.email,
    role: user.role,
    name: user.name,
    club_name: user.club_name,
  });
  setAuthCookie(req, res, token);
  const { password_hash: _, ...safeUser } = user;
  return res.status(201).json({ token, user: safeUser });
});

apiRouter.post('/auth/logout', (req, res) => {
  clearAuthCookie(req, res);
  return res.json({ ok: true });
});

apiRouter.get('/auth/me', attachOptionalUser, (req: AuthenticatedRequest, res) => {
  if (!req.user) {
    return res.json({ user: null });
  }
  const user = db.prepare(`SELECT id, name, email, role, roll_number, course_year, club_name, department FROM users WHERE id = ?`).get(req.user.userId);
  if (!user) return res.json({ user: null });
  return res.json({ user });
});

// ================= IMAGE UPLOAD (<= 2 MB) =================
apiRouter.post('/upload-image', requireAuth, requireRole('organizer', 'faculty'), (req, res) => {
  const { dataUrl, filename } = req.body || {};
  if (!dataUrl || typeof dataUrl !== 'string') {
    return res.status(400).json({ error: 'Image data is required.' });
  }
  const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    return res.status(400).json({ error: 'Only PNG, JPG, or WebP images are supported.' });
  }
  const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length > 2 * 1024 * 1024) {
    return res.status(400).json({ error: 'Image exceeds the 2 MB size limit.' });
  }
  const safeName = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
  const target = path.resolve(UPLOADS_DIR, safeName);
  if (!target.startsWith(UPLOADS_DIR + path.sep)) {
    return res.status(400).json({ error: 'Invalid upload path.' });
  }
  fs.writeFileSync(target, buffer);
  return res.json({ url: `/uploads/${safeName}`, originalName: filename || safeName });
});

// ================= PUBLIC EVENT SHARE (/e/:slug) =================
apiRouter.get('/public/events/:slug', (req, res) => {
  const row = db.prepare(`SELECT * FROM events WHERE slug = ? AND status = 'approved'`).get(req.params.slug) as any;
  if (!row) {
    return res.status(404).json({ error: 'Event not found or not yet published.' });
  }
  const event = enrichEvent(row, undefined, true);
  return res.json({ event });
});

// ================= EVENTS =================
apiRouter.get('/events', attachOptionalUser, (req: AuthenticatedRequest, res) => {
  const { scope } = req.query;
  const rows = db
    .prepare(`SELECT * FROM events ORDER BY CASE WHEN start_time = '' THEN 0 ELSE 1 END, id DESC, start_time ASC`)
    .all() as any[];
  const user = req.user;

  let filtered = rows;
  if (!user || user.role === 'student' || scope === 'student') {
    filtered = rows.filter((r) => r.status === 'approved');
  } else if (user.role === 'organizer' && scope === 'mine') {
    filtered = rows.filter((r) => r.club === user.club_name || r.organizer_id === user.userId);
  }

  const enriched = filtered.map((r) => enrichEvent(r, user?.userId, false));

  // Add conflict hints for faculty & organizer views
  if (user && (user.role === 'faculty' || user.role === 'organizer')) {
    for (const ev of enriched) {
      ev.conflicts = detectEventConflicts(ev, enriched);
    }
  }

  return res.json({ events: enriched });
});

apiRouter.get('/events/:id', attachOptionalUser, (req: AuthenticatedRequest, res) => {
  const row = db.prepare(`SELECT * FROM events WHERE id = ? OR slug = ?`).get(req.params.id, req.params.id) as any;
  if (!row) return res.status(404).json({ error: 'Event not found.' });
  if (row.status !== 'approved') {
    if (!req.user || (req.user.role === 'student')) {
      return res.status(403).json({ error: 'This event is not published yet.' });
    }
  }
  const event = enrichEvent(row, req.user?.userId, true);
  if (req.user && (req.user.role === 'faculty' || req.user.role === 'organizer')) {
    const all = db.prepare(`SELECT * FROM events`).all() as any[];
    event.conflicts = detectEventConflicts(event, all);
  }
  return res.json({ event });
});

apiRouter.post('/events/check-conflicts', requireAuth, requireRole('organizer', 'faculty'), (req, res) => {
  const { id, venue, club, start_time, end_time, status, is_major } = req.body || {};
  const existing = db.prepare(`SELECT * FROM events`).all() as any[];
  const conflicts = detectEventConflicts(
    { id: id ? Number(id) : undefined, venue: venue || '', club: club || '', start_time, end_time, status, is_major },
    existing
  );
  const suggestions = suggestFreeVenueSlots(venue || '', start_time, end_time, existing, id ? Number(id) : undefined);
  return res.json({ conflicts, suggestions });
});

apiRouter.post('/events', requireAuth, requireRole('organizer'), (req: AuthenticatedRequest, res) => {
  const input = req.body || {};
  const errs = validateEventInput(input, { isNew: true });
  if (Object.keys(errs).length > 0) {
    return res.status(400).json({ error: Object.values(errs)[0], fieldErrors: errs });
  }

  const submitForApproval = Boolean(input.submitForApproval);
  const status = submitForApproval ? 'pending_approval' : 'draft';
  const club = req.user!.club_name || input.club || 'Coding Club';
  const existing = db.prepare(`SELECT * FROM events`).all() as any[];
  const conflicts = detectEventConflicts(
    { venue: input.venue, club, start_time: input.start_time, end_time: input.end_time, status, is_major: Boolean(input.is_major) },
    existing
  );

  // Hard-block venue overlap with an approved event when submitting
  if (submitForApproval && conflicts.some((c) => c.severity === 'block')) {
    return res.status(409).json({
      error: conflicts.find((c) => c.severity === 'block')!.reason,
      conflicts,
      suggestions: suggestFreeVenueSlots(input.venue, input.start_time, input.end_time, existing),
    });
  }

  const slug = makeSlug(input.title);
  const info = db
    .prepare(
      `INSERT INTO events (slug, title, description, category, club, organizer_id, venue, start_time, end_time, registration_deadline, capacity, fee, cover_image, status, is_major)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      slug,
      input.title.trim(),
      input.description.trim(),
      input.category.trim(),
      club,
      req.user!.userId,
      input.venue.trim(),
      new Date(input.start_time).toISOString(),
      new Date(input.end_time).toISOString(),
      new Date(input.registration_deadline).toISOString(),
      Number(input.capacity),
      Number(input.fee),
      input.cover_image.trim(),
      status,
      input.is_major ? 1 : 0
    );

  const eventId = Number(info.lastInsertRowid);
  // Create default budget row
  db.prepare(
    `INSERT INTO budgets (event_id, event_type, expected_attendees, ticket_price) VALUES (?, ?, ?, ?)`
  ).run(eventId, input.category.trim(), Number(input.capacity), Number(input.fee));

  if (submitForApproval) {
    const faculties = db.prepare(`SELECT id FROM users WHERE role = 'faculty'`).all() as { id: number }[];
    faculties.forEach((f) =>
      createNotification(f.id, 'New Event Submitted', `"${input.title.trim()}" by ${club} is awaiting faculty approval.`, 'info')
    );
  }

  const row = db.prepare(`SELECT * FROM events WHERE id = ?`).get(eventId) as any;
  return res.status(201).json({ event: enrichEvent(row, req.user!.userId, true), conflicts });
});

apiRouter.put('/events/:id', requireAuth, requireRole('organizer'), (req: AuthenticatedRequest, res) => {
  const existingRow = db.prepare(`SELECT * FROM events WHERE id = ?`).get(req.params.id) as any;
  if (!existingRow) return res.status(404).json({ error: 'Event not found.' });
  if (existingRow.club !== req.user!.club_name && existingRow.organizer_id !== req.user!.userId) {
    return res.status(403).json({ error: 'You can only edit events belonging to your own club.' });
  }

  const input = req.body || {};
  const allowEmptyDates = Boolean(existingRow.status === 'draft' && !input.submitForApproval);
  const errs = validateEventInput(input, { isNew: false, allowEmptyDates });
  if (Object.keys(errs).length > 0) {
    return res.status(400).json({ error: Object.values(errs)[0], fieldErrors: errs });
  }

  const newStart = input.start_time ? new Date(input.start_time).toISOString() : '';
  const newEnd = input.end_time ? new Date(input.end_time).toISOString() : '';
  const newDeadline = input.registration_deadline ? new Date(input.registration_deadline).toISOString() : '';
  const newVenue = input.venue.trim();
  const newFee = Number(input.fee);
  const newCap = Number(input.capacity);

  const majorChange =
    existingRow.status === 'approved' &&
    (newVenue !== existingRow.venue ||
      Math.abs(new Date(newStart).getTime() - new Date(existingRow.start_time).getTime()) > 60_000 ||
      Math.abs(new Date(newEnd).getTime() - new Date(existingRow.end_time).getTime()) > 60_000 ||
      newFee !== existingRow.fee);

  let nextStatus = existingRow.status;
  if (input.submitForApproval) {
    nextStatus = 'pending_approval';
  } else if (majorChange) {
    nextStatus = 'pending_approval';
  }

  const allEvents = db.prepare(`SELECT * FROM events`).all() as any[];
  const conflicts =
    newStart && newEnd
      ? detectEventConflicts(
          {
            id: existingRow.id,
            venue: newVenue,
            club: existingRow.club,
            start_time: newStart,
            end_time: newEnd,
            status: nextStatus,
            is_major: Boolean(input.is_major),
          },
          allEvents
        )
      : [];

  if (nextStatus === 'pending_approval' && conflicts.some((c) => c.severity === 'block')) {
    return res.status(409).json({
      error: conflicts.find((c) => c.severity === 'block')!.reason,
      conflicts,
      suggestions: suggestFreeVenueSlots(newVenue, newStart, newEnd, allEvents, existingRow.id),
    });
  }

  const tx = db.transaction(() => {
    db.prepare(
      `UPDATE events SET title = ?, description = ?, category = ?, venue = ?, start_time = ?, end_time = ?,
        registration_deadline = ?, capacity = ?, fee = ?, cover_image = ?, status = ?, is_major = ?,
        faculty_comment = CASE WHEN ? = 'pending_approval' AND status != 'pending_approval' THEN NULL ELSE faculty_comment END,
        updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      input.title.trim(),
      input.description.trim(),
      input.category.trim(),
      newVenue,
      newStart,
      newEnd,
      newDeadline,
      newCap,
      newFee,
      input.cover_image.trim(),
      nextStatus,
      input.is_major ? 1 : 0,
      nextStatus,
      existingRow.id
    );

    if (newCap !== existingRow.capacity || newFee !== existingRow.fee) {
      db.prepare(`UPDATE budgets SET expected_attendees = ?, ticket_price = ? WHERE event_id = ?`).run(
        newCap,
        newFee,
        existingRow.id
      );
    }

    // If capacity increased, promote waitlisted students automatically!
    if (newCap > existingRow.capacity) {
      const confirmed = (
        db
          .prepare(`SELECT COUNT(*) as c FROM registrations WHERE event_id = ? AND status IN ('confirmed', 'held')`)
          .get(existingRow.id) as { c: number }
      ).c;
      let openSlots = Math.max(0, newCap - confirmed);
      while (openSlots > 0) {
        const promoted = promoteNextWaitlisted(existingRow.id, input.title.trim(), newFee > 0);
        if (!promoted) break;
        openSlots--;
      }
    }
  });
  tx();

  if (input.submitForApproval && existingRow.status !== 'pending_approval') {
    const faculties = db.prepare(`SELECT id FROM users WHERE role = 'faculty'`).all() as { id: number }[];
    faculties.forEach((f) =>
      createNotification(
        f.id,
        'Event Submitted for Approval',
        `"${input.title.trim()}" by ${existingRow.club} is awaiting faculty approval.`,
        'info'
      )
    );
  }

  const updated = db.prepare(`SELECT * FROM events WHERE id = ?`).get(existingRow.id) as any;
  return res.json({
    event: enrichEvent(updated, req.user!.userId, true),
    reapprovalTriggered: majorChange,
    conflicts,
  });
});

// CLONE EVENT
apiRouter.post('/events/:id/clone', requireAuth, requireRole('organizer'), (req: AuthenticatedRequest, res) => {
  const src = db.prepare(`SELECT * FROM events WHERE id = ?`).get(req.params.id) as any;
  if (!src) return res.status(404).json({ error: 'Source event not found.' });

  const { start_time, end_time, registration_deadline, title } = req.body || {};
  const clonedStart = start_time ? new Date(start_time).toISOString() : '';
  const clonedEnd = end_time ? new Date(end_time).toISOString() : '';
  const clonedDeadline = registration_deadline ? new Date(registration_deadline).toISOString() : '';

  const newTitle = title && String(title).trim() ? String(title).trim() : `${src.title} (Copy)`;
  const club = req.user!.club_name || src.club;

  const newEventId = db.transaction(() => {
    const info = db
      .prepare(
        `INSERT INTO events (slug, title, description, category, club, organizer_id, venue, start_time, end_time, registration_deadline, capacity, fee, cover_image, status, is_major)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?)`
      )
      .run(
        makeSlug(newTitle),
        newTitle,
        src.description,
        src.category,
        club,
        req.user!.userId,
        src.venue,
        clonedStart,
        clonedEnd,
        clonedDeadline,
        src.capacity,
        src.fee,
        src.cover_image,
        src.is_major
      );
    const clonedId = Number(info.lastInsertRowid);

    // Copy guests
    const guests = db.prepare(`SELECT * FROM guests WHERE event_id = ?`).all(src.id) as any[];
    for (const g of guests) {
      db.prepare(`INSERT INTO guests (event_id, name, designation, organization, photo_url, bio, type) VALUES (?, ?, ?, ?, ?, ?, ?)`)
        .run(clonedId, g.name, g.designation, g.organization, g.photo_url, g.bio, g.type);
    }

    // Copy sponsor links as Prospect
    const sps = db.prepare(`SELECT * FROM sponsorships WHERE event_id = ?`).all(src.id) as any[];
    for (const s of sps) {
      db.prepare(`INSERT INTO sponsorships (event_id, sponsor_id, type, amount, status) VALUES (?, ?, ?, ?, 'Prospect')`)
        .run(clonedId, s.sponsor_id, s.type, s.amount);
    }

    // Copy budget plan & line items (reset actual_cost to 0)
    const b = db.prepare(`SELECT * FROM budgets WHERE event_id = ?`).get(src.id) as any;
    if (b) {
      const bInfo = db
        .prepare(
          `INSERT INTO budgets (event_id, event_type, scenario, contingency_pct, gst_enabled, expected_attendees, ticket_price, expected_sponsorship, faculty_approved)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)`
        )
        .run(clonedId, b.event_type, b.scenario, b.contingency_pct, b.gst_enabled, b.expected_attendees, b.ticket_price, b.expected_sponsorship);
      const items = db.prepare(`SELECT * FROM budget_items WHERE budget_id = ?`).all(b.id) as any[];
      for (const it of items) {
        db.prepare(`INSERT INTO budget_items (budget_id, category, description, quantity, unit_cost, actual_cost) VALUES (?, ?, ?, ?, ?, 0)`)
          .run(bInfo.lastInsertRowid, it.category, it.description, it.quantity, it.unit_cost);
      }
    }

    return clonedId;
  })();

  const created = db.prepare(`SELECT * FROM events WHERE id = ?`).get(newEventId) as any;
  return res.status(201).json({ event: enrichEvent(created, req.user!.userId, true) });
});

// ================= FACULTY APPROVALS =================
apiRouter.post('/events/:id/decision', requireAuth, requireRole('faculty'), (req: AuthenticatedRequest, res) => {
  const row = db.prepare(`SELECT * FROM events WHERE id = ?`).get(req.params.id) as any;
  if (!row) return res.status(404).json({ error: 'Event not found.' });

  const { decision, comment, approveBudget, itemComments } = req.body || {};
  if (!['approved', 'rejected', 'changes_requested'].includes(decision)) {
    return res.status(400).json({ error: 'Invalid approval decision.' });
  }
  if ((decision === 'rejected' || decision === 'changes_requested') && (!comment || !String(comment).trim())) {
    return res.status(400).json({ error: 'A faculty comment is required when rejecting or requesting changes.' });
  }

  // Block approving if another approved event already occupies the same venue & time
  if (decision === 'approved') {
    const all = db.prepare(`SELECT * FROM events`).all() as any[];
    const conflicts = detectEventConflicts({ ...row, status: 'approved' }, all);
    const blocker = conflicts.find((c) => c.severity === 'block');
    if (blocker) {
      return res.status(409).json({
        error: `Cannot approve due to venue conflict: ${blocker.reason}`,
        conflicts,
      });
    }
  }

  const nextStatus = decision === 'approved' ? 'approved' : decision === 'rejected' ? 'rejected' : 'draft';
  const finalComment = String(comment || 'Approved by Faculty Coordinator.').trim();

  db.transaction(() => {
    db.prepare(`UPDATE events SET status = ?, faculty_comment = ?, updated_at = datetime('now') WHERE id = ?`).run(
      nextStatus,
      finalComment,
      row.id
    );
    db.prepare(`INSERT INTO approvals (event_id, reviewer_id, decision, comment) VALUES (?, ?, ?, ?)`).run(
      row.id,
      req.user!.userId,
      decision,
      finalComment
    );
    if (typeof approveBudget === 'boolean' || decision === 'approved') {
      db.prepare(`UPDATE budgets SET faculty_approved = ?, faculty_comment = ? WHERE event_id = ?`).run(
        decision === 'approved' && approveBudget !== false ? 1 : 0,
        finalComment,
        row.id
      );
    }
    if (Array.isArray(itemComments)) {
      for (const ic of itemComments) {
        if (ic.id) {
          db.prepare(`UPDATE budget_items SET faculty_comment = ? WHERE id = ?`).run(ic.comment || null, ic.id);
        }
      }
    }
    createNotification(
      row.organizer_id,
      `Event ${decision === 'approved' ? 'Approved' : decision === 'rejected' ? 'Rejected' : 'Changes Requested'}`,
      `"${row.title}" received faculty review: ${finalComment}`,
      decision === 'approved' ? 'success' : 'warning'
    );
  })();

  const updated = db.prepare(`SELECT * FROM events WHERE id = ?`).get(row.id) as any;
  return res.json({ event: enrichEvent(updated, req.user!.userId, true) });
});

// ================= REGISTRATIONS, WAITLIST, PAYMENT & CHECK-IN =================
apiRouter.get('/registrations/me', requireAuth, requireRole('student'), (req: AuthenticatedRequest, res) => {
  cleanupExpiredHolds();
  const rows = db
    .prepare(
      `SELECT r.*, e.title as event_title, e.slug as event_slug, e.venue as event_venue,
        e.start_time as event_start_time, e.end_time as event_end_time, e.cover_image as event_cover,
        e.fee as event_fee, e.club as event_club
       FROM registrations r
       JOIN events e ON r.event_id = e.id
       WHERE r.user_id = ?
       ORDER BY e.start_time DESC`
    )
    .all(req.user!.userId);
  return res.json({ registrations: rows });
});

apiRouter.post('/events/:id/register', requireAuth, requireRole('student'), (req: AuthenticatedRequest, res) => {
  const eventId = Number(req.params.id);
  const { startPaymentHold } = req.body || {};

  try {
    const result = db.transaction(() => {
      cleanupExpiredHolds();
      const ev = db.prepare(`SELECT * FROM events WHERE id = ? AND status = 'approved'`).get(eventId) as any;
      if (!ev) throw { status: 404, message: 'Event not found or not open for registration.' };

      if (new Date(ev.end_time).getTime() < Date.now()) {
        throw { status: 400, message: 'This event has already ended.' };
      }
      if (new Date(ev.registration_deadline).getTime() < Date.now()) {
        throw { status: 400, message: 'The registration deadline has passed.' };
      }

      const existing = db
        .prepare(`SELECT * FROM registrations WHERE event_id = ? AND user_id = ?`)
        .get(eventId, req.user!.userId) as any;
      if (existing && existing.status !== 'cancelled') {
        throw { status: 409, message: 'You are already registered or waitlisted for this event.' };
      }

      const confirmedCount = (
        db
          .prepare(`SELECT COUNT(*) as c FROM registrations WHERE event_id = ? AND status IN ('confirmed', 'held')`)
          .get(eventId) as { c: number }
      ).c;

      const ticketCode = existing?.ticket_code || `EH-${ev.id}-${req.user!.userId}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

      if (confirmedCount < ev.capacity) {
        const isPaid = ev.fee > 0;
        if (isPaid && !startPaymentHold) {
          throw { status: 400, message: 'Paid events require completing checkout.' };
        }
        const status = isPaid ? 'held' : 'confirmed';
        const paymentStatus = isPaid ? 'pending' : 'free';
        const holdExpires = isPaid ? new Date(Date.now() + 10 * 60_000).toISOString() : null;

        if (existing) {
          db.prepare(
            `UPDATE registrations SET status = ?, waitlist_position = NULL, payment_status = ?, hold_expires_at = ?, ticket_code = ?, checked_in_at = NULL WHERE id = ?`
          ).run(status, paymentStatus, holdExpires, ticketCode, existing.id);
        } else {
          db.prepare(
            `INSERT INTO registrations (event_id, user_id, status, payment_status, hold_expires_at, ticket_code) VALUES (?, ?, ?, ?, ?, ?)`
          ).run(eventId, req.user!.userId, status, paymentStatus, holdExpires, ticketCode);
        }

        if (!isPaid) {
          createNotification(
            req.user!.userId,
            'Registration Confirmed',
            `You are confirmed for "${ev.title}". Ticket code: ${ticketCode}.`,
            'success'
          );
        }
      } else {
        const maxWait = (
          db
            .prepare(`SELECT COALESCE(MAX(waitlist_position), 0) as m FROM registrations WHERE event_id = ? AND status = 'waitlisted'`)
            .get(eventId) as { m: number }
        ).m;
        const nextPos = maxWait + 1;

        if (existing) {
          db.prepare(
            `UPDATE registrations SET status = 'waitlisted', waitlist_position = ?, payment_status = ?, hold_expires_at = NULL, ticket_code = ? WHERE id = ?`
          ).run(nextPos, ev.fee > 0 ? 'pending' : 'free', ticketCode, existing.id);
        } else {
          db.prepare(
            `INSERT INTO registrations (event_id, user_id, status, waitlist_position, payment_status, ticket_code) VALUES (?, ?, 'waitlisted', ?, ?, ?)`
          ).run(eventId, req.user!.userId, nextPos, ev.fee > 0 ? 'pending' : 'free', ticketCode);
        }
        createNotification(
          req.user!.userId,
          'Added to Waitlist',
          `You are #${nextPos} on the waitlist for "${ev.title}". We will notify you automatically if a seat opens.`,
          'info'
        );
      }

      const reg = db
        .prepare(`SELECT * FROM registrations WHERE event_id = ? AND user_id = ?`)
        .get(eventId, req.user!.userId);
      const updatedEv = enrichEvent(ev, req.user!.userId, true);
      return { registration: reg, event: updatedEv };
    })();

    return res.status(201).json(result);
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message || 'Registration failed.' });
  }
});

apiRouter.post('/events/:id/pay', requireAuth, requireRole('student'), (req: AuthenticatedRequest, res) => {
  const eventId = Number(req.params.id);
  const { method, simulateOutcome } = req.body || {};

  const ev = db.prepare(`SELECT * FROM events WHERE id = ?`).get(eventId) as any;
  if (!ev) return res.status(404).json({ error: 'Event not found.' });

  const reg = db
    .prepare(`SELECT * FROM registrations WHERE event_id = ? AND user_id = ?`)
    .get(eventId, req.user!.userId) as any;
  if (!reg || reg.status !== 'held') {
    return res.status(400).json({ error: 'No active 10-minute seat hold found. Please restart registration.' });
  }
  if (reg.hold_expires_at && new Date(reg.hold_expires_at).getTime() < Date.now()) {
    db.prepare(`UPDATE registrations SET status = 'cancelled', payment_status = 'failed' WHERE id = ?`).run(reg.id);
    return res.status(410).json({ error: 'Your 10-minute seat hold expired. Please register again.' });
  }

  if (simulateOutcome === 'fail') {
    db.prepare(`UPDATE registrations SET status = 'cancelled', payment_status = 'failed', hold_expires_at = NULL WHERE id = ?`).run(reg.id);
    return res.status(402).json({ error: 'Payment declined by Demo Payment Gateway. Seat hold released.' });
  }

  db.prepare(
    `UPDATE registrations SET status = 'confirmed', payment_status = 'paid', payment_method = ?, hold_expires_at = NULL WHERE id = ?`
  ).run(method || 'UPI', reg.id);

  createNotification(
    req.user!.userId,
    'Payment & Ticket Confirmed',
    `Paid ₹${ev.fee} via ${method || 'UPI'} for "${ev.title}". Ticket: ${reg.ticket_code}.`,
    'success'
  );

  const updatedReg = db.prepare(`SELECT * FROM registrations WHERE id = ?`).get(reg.id);
  return res.json({ registration: updatedReg, event: enrichEvent(ev, req.user!.userId, true) });
});

apiRouter.post('/events/:id/cancel', requireAuth, requireRole('student'), (req: AuthenticatedRequest, res) => {
  const eventId = Number(req.params.id);

  try {
    const result = db.transaction(() => {
      const ev = db.prepare(`SELECT * FROM events WHERE id = ?`).get(eventId) as any;
      if (!ev) throw { status: 404, message: 'Event not found.' };
      if (new Date(ev.end_time).getTime() < Date.now()) {
        throw { status: 400, message: 'Cannot cancel a past event.' };
      }

      const reg = db
        .prepare(`SELECT * FROM registrations WHERE event_id = ? AND user_id = ?`)
        .get(eventId, req.user!.userId) as any;
      if (!reg || reg.status === 'cancelled') {
        throw { status: 400, message: 'No active registration to cancel.' };
      }

      const wasConfirmedOrHeld = reg.status === 'confirmed' || reg.status === 'held';
      db.prepare(`UPDATE registrations SET status = 'cancelled', waitlist_position = NULL, hold_expires_at = NULL WHERE id = ?`).run(
        reg.id
      );

      let promoted: any = null;
      if (wasConfirmedOrHeld) {
        promoted = promoteNextWaitlisted(eventId, ev.title, ev.fee > 0);
      } else {
        // Re-order remaining waitlist
        const remaining = db
          .prepare(`SELECT id FROM registrations WHERE event_id = ? AND status = 'waitlisted' ORDER BY waitlist_position ASC, id ASC`)
          .all(eventId) as { id: number }[];
        remaining.forEach((r, idx) => {
          db.prepare(`UPDATE registrations SET waitlist_position = ? WHERE id = ?`).run(idx + 1, r.id);
        });
      }

      return { cancelled: true, promoted, event: enrichEvent(ev, req.user!.userId, true) };
    })();

    return res.json(result);
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message || 'Cancellation failed.' });
  }
});

// Organizer check-in endpoints
apiRouter.get('/events/:id/registrations', requireAuth, requireRole('organizer', 'faculty'), (req, res) => {
  const rows = db
    .prepare(
      `SELECT r.*, u.name as user_name, u.email as user_email, u.roll_number, u.course_year
       FROM registrations r JOIN users u ON r.user_id = u.id
       WHERE r.event_id = ?
       ORDER BY CASE r.status WHEN 'confirmed' THEN 1 WHEN 'waitlisted' THEN 2 WHEN 'held' THEN 3 ELSE 4 END, r.waitlist_position ASC, r.id ASC`
    )
    .all(req.params.id);
  return res.json({ registrations: rows });
});

apiRouter.post('/events/:id/check-in', requireAuth, requireRole('organizer'), (req: AuthenticatedRequest, res) => {
  const eventId = Number(req.params.id);
  const { registrationId, ticketCode } = req.body || {};

  const ev = db.prepare(`SELECT * FROM events WHERE id = ?`).get(eventId) as any;
  if (!ev) return res.status(404).json({ error: 'Event not found.' });
  if (new Date(ev.end_time).getTime() < Date.now()) {
    return res.status(400).json({ error: 'Check-in is closed because this event has already ended.' });
  }

  const reg = registrationId
    ? (db.prepare(`SELECT * FROM registrations WHERE id = ? AND event_id = ?`).get(registrationId, eventId) as any)
    : (db.prepare(`SELECT * FROM registrations WHERE upper(ticket_code) = upper(?) AND event_id = ?`).get(String(ticketCode || '').trim(), eventId) as any);

  if (!reg) return res.status(404).json({ error: 'Ticket or registration not found for this event.' });
  if (reg.status !== 'confirmed') {
    return res.status(400).json({ error: `Cannot check in: registration status is "${reg.status}".` });
  }
  if (ev.fee > 0 && reg.payment_status !== 'paid') {
    return res.status(400).json({ error: 'Unpaid registration! Payment is required before check-in.' });
  }
  if (reg.checked_in_at) {
    return res.status(409).json({ error: `Already checked in at ${new Date(reg.checked_in_at).toLocaleTimeString()}. Duplicate check-in blocked.` });
  }

  const nowIso = new Date().toISOString();
  db.prepare(`UPDATE registrations SET checked_in_at = ? WHERE id = ?`).run(nowIso, reg.id);
  const updated = db
    .prepare(
      `SELECT r.*, u.name as user_name, u.email as user_email, u.roll_number, u.course_year
       FROM registrations r JOIN users u ON r.user_id = u.id WHERE r.id = ?`
    )
    .get(reg.id);
  return res.json({ registration: updated });
});

// ================= GUESTS, WINNERS, GALLERY & FEEDBACK =================
apiRouter.post('/events/:id/guests', requireAuth, requireRole('organizer'), (req, res) => {
  const { name, designation, organization, bio, type, photo_url } = req.body || {};
  if (!name || !designation || !organization) {
    return res.status(400).json({ error: 'Guest name, designation, and organization are required.' });
  }
  const info = db
    .prepare(`INSERT INTO guests (event_id, name, designation, organization, photo_url, bio, type) VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .run(req.params.id, name, designation, organization, photo_url || null, bio || '', type || 'speaker');
  const guest = db.prepare(`SELECT * FROM guests WHERE id = ?`).get(info.lastInsertRowid);
  return res.status(201).json({ guest });
});

apiRouter.delete('/guests/:id', requireAuth, requireRole('organizer'), (req, res) => {
  db.prepare(`DELETE FROM guests WHERE id = ?`).run(req.params.id);
  return res.json({ ok: true });
});

apiRouter.post('/events/:id/winners', requireAuth, requireRole('organizer'), (req, res) => {
  const { position, team_or_person_name, project_or_title, prize } = req.body || {};
  if (!position || !team_or_person_name || !project_or_title) {
    return res.status(400).json({ error: 'Position, recipient name, and title/award are required.' });
  }
  const info = db
    .prepare(`INSERT INTO winners (event_id, position, team_or_person_name, project_or_title, prize) VALUES (?, ?, ?, ?, ?)`)
    .run(req.params.id, position, team_or_person_name, project_or_title, prize || 'Certificate & Trophy');
  return res.status(201).json({ winner: db.prepare(`SELECT * FROM winners WHERE id = ?`).get(info.lastInsertRowid) });
});

apiRouter.delete('/winners/:id', requireAuth, requireRole('organizer'), (req, res) => {
  db.prepare(`DELETE FROM winners WHERE id = ?`).run(req.params.id);
  return res.json({ ok: true });
});

apiRouter.post('/events/:id/gallery', requireAuth, requireRole('organizer'), (req, res) => {
  const { image_url, caption } = req.body || {};
  if (!image_url) return res.status(400).json({ error: 'Image URL is required.' });
  const info = db
    .prepare(`INSERT INTO event_gallery (event_id, image_url, caption) VALUES (?, ?, ?)`)
    .run(req.params.id, image_url, caption || 'Campus event highlight');
  return res.status(201).json({ item: db.prepare(`SELECT * FROM event_gallery WHERE id = ?`).get(info.lastInsertRowid) });
});

apiRouter.delete('/gallery/:id', requireAuth, requireRole('organizer'), (req, res) => {
  db.prepare(`DELETE FROM event_gallery WHERE id = ?`).run(req.params.id);
  return res.json({ ok: true });
});

apiRouter.post('/events/:id/feedback', requireAuth, requireRole('student'), (req: AuthenticatedRequest, res) => {
  const eventId = Number(req.params.id);
  const { rating, comment } = req.body || {};
  const rNum = Number(rating);
  if (!Number.isInteger(rNum) || rNum < 1 || rNum > 5) {
    return res.status(400).json({ error: 'Rating must be between 1 and 5 stars.' });
  }
  const attended = db
    .prepare(`SELECT id FROM registrations WHERE event_id = ? AND user_id = ? AND checked_in_at IS NOT NULL`)
    .get(eventId, req.user!.userId);
  if (!attended) {
    return res.status(403).json({ error: 'Only checked-in attendees can submit feedback for this event.' });
  }
  db.prepare(
    `INSERT INTO feedback (event_id, user_id, rating, comment) VALUES (?, ?, ?, ?)
     ON CONFLICT(event_id, user_id) DO UPDATE SET rating = excluded.rating, comment = excluded.comment`
  ).run(eventId, req.user!.userId, rNum, String(comment || '').trim());

  const rows = db
    .prepare(`SELECT f.*, u.name as user_name FROM feedback f JOIN users u ON f.user_id = u.id WHERE f.event_id = ? ORDER BY f.created_at DESC`)
    .all(eventId);
  return res.json({ feedback: rows });
});

// ================= BUDGET PLANNER =================
apiRouter.get('/budgets', requireAuth, requireRole('organizer', 'faculty'), (req: AuthenticatedRequest, res) => {
  const rows = db
    .prepare(
      `SELECT b.*, e.title as event_title, e.club, e.category, e.start_time, e.end_time, e.status as event_status,
        e.fee as event_fee, e.capacity as event_capacity
       FROM budgets b JOIN events e ON b.event_id = e.id
       ORDER BY CASE WHEN e.start_time = '' THEN 1 ELSE 0 END, e.start_time DESC`
    )
    .all() as any[];

  const filtered =
    req.user!.role === 'organizer'
      ? rows.filter((r) => r.club === req.user!.club_name)
      : rows;

  const budgets = filtered.map((b) => {
    const items = db.prepare(`SELECT * FROM budget_items WHERE budget_id = ?`).all(b.id) as any[];
    const confirmedSponsor = (
      db
        .prepare(`SELECT COALESCE(SUM(amount), 0) as total FROM sponsorships WHERE event_id = ? AND status IN ('Confirmed', 'Received')`)
        .get(b.event_id) as { total: number }
    ).total;
    return {
      ...b,
      gst_enabled: Boolean(b.gst_enabled),
      faculty_approved: Boolean(b.faculty_approved),
      confirmed_sponsorship: confirmedSponsor,
      items,
    };
  });

  return res.json({ budgets });
});

apiRouter.put('/budgets/:eventId', requireAuth, requireRole('organizer'), (req: AuthenticatedRequest, res) => {
  const eventId = Number(req.params.eventId);
  const { event_type, scenario, contingency_pct, gst_enabled, expected_attendees, ticket_price, expected_sponsorship, items } =
    req.body || {};

  let budget = db.prepare(`SELECT * FROM budgets WHERE event_id = ?`).get(eventId) as any;
  db.transaction(() => {
    if (!budget) {
      const info = db
        .prepare(
          `INSERT INTO budgets (event_id, event_type, scenario, contingency_pct, gst_enabled, expected_attendees, ticket_price, expected_sponsorship)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          eventId,
          event_type || 'Fest',
          scenario || 'expected',
          Number(contingency_pct ?? 10),
          gst_enabled ? 1 : 0,
          Number(expected_attendees ?? 100),
          Number(ticket_price ?? 0),
          Number(expected_sponsorship ?? 0)
        );
      budget = { id: info.lastInsertRowid };
    } else {
      db.prepare(
        `UPDATE budgets SET event_type = ?, scenario = ?, contingency_pct = ?, gst_enabled = ?, expected_attendees = ?, ticket_price = ?, expected_sponsorship = ?
         WHERE id = ?`
      ).run(
        event_type || budget.event_type,
        scenario || budget.scenario,
        Number(contingency_pct ?? budget.contingency_pct),
        gst_enabled ? 1 : 0,
        Number(expected_attendees ?? budget.expected_attendees),
        Number(ticket_price ?? budget.ticket_price),
        Number(expected_sponsorship ?? budget.expected_sponsorship),
        budget.id
      );
    }

    if (Array.isArray(items)) {
      db.prepare(`DELETE FROM budget_items WHERE budget_id = ?`).run(budget.id);
      const ins = db.prepare(
        `INSERT INTO budget_items (budget_id, category, description, quantity, unit_cost, actual_cost, faculty_comment) VALUES (?, ?, ?, ?, ?, ?, ?)`
      );
      for (const it of items) {
        ins.run(
          budget.id,
          it.category || 'Miscellaneous',
          it.description || 'Line item',
          Math.max(0, Number(it.quantity) || 0),
          Math.max(0, Number(it.unit_cost) || 0),
          Math.max(0, Number(it.actual_cost) || 0),
          it.faculty_comment || null
        );
      }
    }
  })();

  const updated = db
    .prepare(
      `SELECT b.*, e.title as event_title, e.fee as event_fee, e.capacity as event_capacity
       FROM budgets b JOIN events e ON b.event_id = e.id WHERE b.event_id = ?`
    )
    .get(eventId) as any;
  const confirmedSponsor = (
    db
      .prepare(`SELECT COALESCE(SUM(amount), 0) as total FROM sponsorships WHERE event_id = ? AND status IN ('Confirmed', 'Received')`)
      .get(eventId) as { total: number }
  ).total;
  const updatedItems = db.prepare(`SELECT * FROM budget_items WHERE budget_id = ?`).all(updated.id);
  return res.json({
    budget: {
      ...updated,
      gst_enabled: Boolean(updated.gst_enabled),
      faculty_approved: Boolean(updated.faculty_approved),
      confirmed_sponsorship: confirmedSponsor,
      items: updatedItems,
    },
  });
});

// ================= SPONSORS, PIPELINE, DELIVERABLES & EXPENSES =================
apiRouter.get('/sponsors/overview', requireAuth, requireRole('organizer', 'faculty'), (req: AuthenticatedRequest, res) => {
  const sponsors = db.prepare(`SELECT * FROM sponsors ORDER BY id DESC`).all() as any[];
  const sponsorships = db
    .prepare(
      `SELECT s.*, sp.name as sponsor_name, sp.tier as sponsor_tier, sp.industry as sponsor_industry,
        e.title as event_title, e.club as event_club
       FROM sponsorships s
       JOIN sponsors sp ON s.sponsor_id = sp.id
       JOIN events e ON s.event_id = e.id
       ORDER BY s.id DESC`
    )
    .all() as any[];

  const now = Date.now();
  const deliverables = db.prepare(`SELECT * FROM deliverables ORDER BY due_date ASC`).all() as any[];
  const enrichedDeliv = deliverables.map((d) => ({
    ...d,
    is_overdue: d.status !== 'Done' && new Date(d.due_date).getTime() < now,
  }));

  const sponsorshipsWithDeliv = sponsorships.map((ss) => ({
    ...ss,
    deliverables: enrichedDeliv.filter((d) => d.sponsorship_id === ss.id),
  }));

  const expenses = db
    .prepare(`SELECT ex.*, e.title as event_title, e.club as event_club FROM expenses ex JOIN events e ON ex.event_id = e.id ORDER BY paid_on DESC`)
    .all() as any[];

  return res.json({ sponsors, sponsorships: sponsorshipsWithDeliv, expenses });
});

apiRouter.post('/sponsors', requireAuth, requireRole('organizer'), (req: AuthenticatedRequest, res) => {
  const { name, industry, contact_person, email, phone, website, tier, notes } = req.body || {};
  if (!name || !contact_person) {
    return res.status(400).json({ error: 'Sponsor name and contact person are required.' });
  }
  const info = db
    .prepare(
      `INSERT INTO sponsors (club, name, industry, contact_person, email, phone, website, tier, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      req.user!.club_name || 'Coding Club',
      name,
      industry || 'Technology',
      contact_person,
      email || '',
      phone || '',
      website || '',
      tier || 'Silver',
      notes || ''
    );
  return res.status(201).json({ sponsor: db.prepare(`SELECT * FROM sponsors WHERE id = ?`).get(info.lastInsertRowid) });
});

apiRouter.post('/sponsorships', requireAuth, requireRole('organizer'), (req, res) => {
  const { event_id, sponsor_id, type, amount, status } = req.body || {};
  if (!event_id || !sponsor_id) return res.status(400).json({ error: 'Event and Sponsor are required.' });
  const info = db
    .prepare(
      `INSERT INTO sponsorships (event_id, sponsor_id, type, amount, status, promised_on)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(event_id, sponsor_id, type || 'cash', Math.max(0, Number(amount) || 0), status || 'Prospect', new Date().toISOString());
  return res.status(201).json({ sponsorship: db.prepare(`SELECT * FROM sponsorships WHERE id = ?`).get(info.lastInsertRowid) });
});

apiRouter.patch('/sponsorships/:id/status', requireAuth, requireRole('organizer'), (req, res) => {
  const { status } = req.body || {};
  const receivedOn = status === 'Received' ? new Date().toISOString() : null;
  db.prepare(`UPDATE sponsorships SET status = ?, received_on = COALESCE(?, received_on) WHERE id = ?`).run(
    status,
    receivedOn,
    req.params.id
  );
  return res.json({ sponsorship: db.prepare(`SELECT * FROM sponsorships WHERE id = ?`).get(req.params.id) });
});

apiRouter.post('/sponsorships/:id/deliverables', requireAuth, requireRole('organizer'), (req, res) => {
  const { description, due_date, status } = req.body || {};
  if (!description || !due_date) return res.status(400).json({ error: 'Description and due date required.' });
  const info = db
    .prepare(`INSERT INTO deliverables (sponsorship_id, description, due_date, status) VALUES (?, ?, ?, ?)`)
    .run(req.params.id, description, new Date(due_date).toISOString(), status || 'Pending');
  return res.status(201).json({ deliverable: db.prepare(`SELECT * FROM deliverables WHERE id = ?`).get(info.lastInsertRowid) });
});

apiRouter.patch('/deliverables/:id', requireAuth, requireRole('organizer'), (req, res) => {
  const { status } = req.body || {};
  db.prepare(`UPDATE deliverables SET status = ? WHERE id = ?`).run(status, req.params.id);
  return res.json({ deliverable: db.prepare(`SELECT * FROM deliverables WHERE id = ?`).get(req.params.id) });
});

apiRouter.post('/expenses', requireAuth, requireRole('organizer'), (req, res) => {
  const { event_id, category, description, amount, paid_on } = req.body || {};
  if (!event_id || !description || Number(amount) < 0) {
    return res.status(400).json({ error: 'Event, description, and non-negative amount are required.' });
  }
  const info = db
    .prepare(`INSERT INTO expenses (event_id, category, description, amount, paid_on) VALUES (?, ?, ?, ?, ?)`)
    .run(event_id, category || 'Miscellaneous', description, Number(amount), paid_on || new Date().toISOString());

  // Also sync actual_cost on matching budget item category if budget exists
  const b = db.prepare(`SELECT id FROM budgets WHERE event_id = ?`).get(event_id) as { id: number } | undefined;
  if (b) {
    const item = db
      .prepare(`SELECT id, actual_cost FROM budget_items WHERE budget_id = ? AND category = ? LIMIT 1`)
      .get(b.id, category) as { id: number; actual_cost: number } | undefined;
    if (item) {
      db.prepare(`UPDATE budget_items SET actual_cost = ? WHERE id = ?`).run(item.actual_cost + Number(amount), item.id);
    }
  }

  return res.status(201).json({ expense: db.prepare(`SELECT * FROM expenses WHERE id = ?`).get(info.lastInsertRowid) });
});

// ================= CLUB PERFORMANCE ANALYTICS =================
apiRouter.get('/analytics/clubs', requireAuth, requireRole('faculty', 'organizer'), (req, res) => {
  const { from, to } = req.query;
  const events = db.prepare(`SELECT * FROM events WHERE status = 'approved'`).all() as any[];

  const clubs = Array.from(new Set(events.map((e) => e.club)));
  const metrics = clubs.map((club) => {
    const clubEvents = events.filter((e) => {
      if (e.club !== club) return false;
      const t = new Date(e.start_time).getTime();
      if (from && t < new Date(String(from)).getTime()) return false;
      if (to && t > new Date(String(to)).getTime()) return false;
      return true;
    });

    const pastEvents = clubEvents.filter((e) => new Date(e.end_time).getTime() < Date.now());
    const upcomingEvents = clubEvents.filter((e) => new Date(e.end_time).getTime() >= Date.now());

    let totalRegs = 0;
    let totalAttended = 0;
    let totalFeedbackSum = 0;
    let totalFeedbackCount = 0;
    let sponsorRaised = 0;
    let ticketRevenue = 0;
    let plannedBudgetTotal = 0;
    let actualSpendTotal = 0;

    for (const ev of clubEvents) {
      const rStats = db
        .prepare(
          `SELECT COUNT(*) as c, SUM(CASE WHEN checked_in_at IS NOT NULL THEN 1 ELSE 0 END) as att,
            SUM(CASE WHEN payment_status = 'paid' THEN 1 ELSE 0 END) as paid_cnt
           FROM registrations WHERE event_id = ? AND status = 'confirmed'`
        )
        .get(ev.id) as any;

      totalRegs += Number(rStats?.c || 0);
      totalAttended += Number(rStats?.att || 0);
      ticketRevenue += Number(rStats?.paid_cnt || 0) * ev.fee;

      const fb = db.prepare(`SELECT SUM(rating) as s, COUNT(*) as cnt FROM feedback WHERE event_id = ?`).get(ev.id) as any;
      totalFeedbackSum += Number(fb?.s || 0);
      totalFeedbackCount += Number(fb?.cnt || 0);

      const sp = db
        .prepare(`SELECT COALESCE(SUM(amount), 0) as total FROM sponsorships WHERE event_id = ? AND status IN ('Confirmed', 'Received')`)
        .get(ev.id) as any;
      sponsorRaised += Number(sp?.total || 0);

      const ex = db.prepare(`SELECT COALESCE(SUM(amount), 0) as total FROM expenses WHERE event_id = ?`).get(ev.id) as any;
      actualSpendTotal += Number(ex?.total || 0);

      const b = db.prepare(`SELECT * FROM budgets WHERE event_id = ?`).get(ev.id) as any;
      if (b) {
        const items = db.prepare(`SELECT * FROM budget_items WHERE budget_id = ?`).all(b.id) as any[];
        const sum = calculateBudgetSummary({
          items,
          gstEnabled: Boolean(b.gst_enabled),
          contingencyPct: b.contingency_pct,
          expectedAttendees: b.expected_attendees,
          ticketPrice: b.ticket_price,
          sponsorshipAmount: Number(sp?.total || 0),
          scenario: b.scenario || 'expected',
        });
        plannedBudgetTotal += sum.subtotal;
      }
    }

    const attendanceRate = totalRegs > 0 ? Math.round((totalAttended / totalRegs) * 100) : 0;
    const avgRating = totalFeedbackCount > 0 ? Math.round((totalFeedbackSum / totalFeedbackCount) * 10) / 10 : 4.5;
    const budgetAccuracyPct =
      plannedBudgetTotal > 0
        ? Math.max(0, Math.round(100 - (Math.abs(actualSpendTotal - plannedBudgetTotal) / plannedBudgetTotal) * 100))
        : 100;

    return {
      club,
      events_held: pastEvents.length,
      upcoming_events: upcomingEvents.length,
      total_registrations: totalRegs,
      total_attended: totalAttended,
      attendance_rate: attendanceRate,
      avg_rating: avgRating,
      feedback_count: totalFeedbackCount,
      sponsorship_raised: sponsorRaised,
      ticket_revenue: ticketRevenue,
      total_planned_budget: plannedBudgetTotal,
      total_actual_spend: actualSpendTotal,
      budget_accuracy_pct: budgetAccuracyPct,
    };
  });

  // Monthly trend (last 4 months + upcoming)
  const monthlyMap = new Map<string, { month: string; events: number; registrations: number }>();
  for (const ev of events) {
    const d = new Date(ev.start_time);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
    const curr = monthlyMap.get(key) || { month: label, events: 0, registrations: 0 };
    const rCnt = (db.prepare(`SELECT COUNT(*) as c FROM registrations WHERE event_id = ? AND status = 'confirmed'`).get(ev.id) as any).c;
    curr.events += 1;
    curr.registrations += Number(rCnt || 0);
    monthlyMap.set(key, curr);
  }
  const monthlyTrend = Array.from(monthlyMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map((x) => x[1]);

  return res.json({ clubs: metrics, monthlyTrend });
});

// ================= NOTIFICATIONS =================
apiRouter.get('/notifications', requireAuth, (req: AuthenticatedRequest, res) => {
  const notifications = db
    .prepare(`SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 30`)
    .all(req.user!.userId);
  return res.json({ notifications });
});

apiRouter.post('/notifications/read-all', requireAuth, (req: AuthenticatedRequest, res) => {
  db.prepare(`UPDATE notifications SET is_read = 1 WHERE user_id = ?`).run(req.user!.userId);
  return res.json({ ok: true });
});

// ================= AI ENDPOINTS =================
apiRouter.post('/ai/event-description', requireAuth, requireRole('organizer'), async (req, res) => {
  const { title, category, club, venue } = req.body || {};
  const result = await generateEventCopy({
    title: title || 'Campus Innovation Showcase',
    category: category || 'Tech Fest',
    club: club || 'Coding Club',
    venue: venue || 'Main Auditorium',
  });
  return res.json(result);
});

apiRouter.post('/ai/sponsor-pitch', requireAuth, requireRole('organizer'), async (req, res) => {
  const { eventTitle, club, sponsorName, tier, amount, expectedAttendees } = req.body || {};
  const result = await generateSponsorPitch({
    eventTitle: eventTitle || 'Tech Navya 2026',
    club: club || 'Coding Club',
    sponsorName: sponsorName || 'Partner Brand',
    tier: tier || 'Gold',
    amount: Number(amount) || 20000,
    expectedAttendees: Number(expectedAttendees) || 150,
  });
  return res.json(result);
});

apiRouter.post('/ai/optimize-budget', requireAuth, requireRole('organizer'), async (req, res) => {
  const result = await optimizeBudgetAdvice(req.body || {});
  return res.json(result);
});

apiRouter.post('/ai/report-summary', requireAuth, requireRole('organizer', 'faculty'), async (req, res) => {
  const result = await generatePostEventSummary(req.body || {});
  return res.json(result);
});
