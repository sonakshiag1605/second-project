import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectEventConflicts,
  suggestFreeVenueSlots,
  validateEventInput,
} from './scheduling';

test('validateEventInput rejects bad capacity, end before start, negative fee, and past start date', () => {
  const now = new Date('2026-12-10T10:00:00');
  const errs = validateEventInput(
    {
      title: 'AB',
      description: 'Too short',
      category: '',
      venue: '',
      start_time: '2026-12-09T10:00',
      end_time: '2026-12-09T09:00',
      registration_deadline: '2026-12-10T12:00',
      capacity: -5,
      fee: -10,
      cover_image: '',
    },
    { isNew: true, now }
  );

  assert.ok(errs.title);
  assert.ok(errs.description);
  assert.ok(errs.category);
  assert.ok(errs.venue);
  assert.ok(errs.start_time);
  assert.ok(errs.end_time);
  assert.ok(errs.capacity);
  assert.ok(errs.fee);
  assert.ok(errs.cover_image);
});

test('detectEventConflicts blocks same-venue overlap with approved events and suggests 3 free slots', () => {
  const existing = [
    {
      id: 1,
      title: 'Tech Navya Keynote',
      venue: 'Main Auditorium',
      club: 'Coding Club',
      start_time: '2026-12-15T10:00:00',
      end_time: '2026-12-15T14:00:00',
      status: 'approved' as const,
      is_major: true,
    },
  ];

  const conflicts = detectEventConflicts(
    {
      venue: 'Main Auditorium',
      club: 'Robotics Club',
      start_time: '2026-12-15T11:00:00',
      end_time: '2026-12-15T13:00:00',
      status: 'approved',
    },
    existing
  );

  assert.equal(conflicts.length, 1);
  assert.equal(conflicts[0].severity, 'block');

  const slots = suggestFreeVenueSlots(
    'Main Auditorium',
    '2026-12-15T11:00:00',
    '2026-12-15T13:00:00',
    existing
  );
  assert.equal(slots.length, 3);
});
