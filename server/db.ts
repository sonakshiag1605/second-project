import Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';
import path from 'path';
import fs from 'fs';

const DB_DIR = path.resolve(process.cwd(), 'data');
fs.mkdirSync(DB_DIR, { recursive: true });
const DB_PATH = path.join(DB_DIR, 'event_hive.db');

export const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('student', 'organizer', 'faculty')),
      roll_number TEXT,
      course_year TEXT,
      club_name TEXT,
      department TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      category TEXT NOT NULL,
      club TEXT NOT NULL,
      organizer_id INTEGER NOT NULL REFERENCES users(id),
      venue TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      registration_deadline TEXT NOT NULL,
      capacity INTEGER NOT NULL CHECK(capacity > 0),
      fee REAL NOT NULL DEFAULT 0 CHECK(fee >= 0),
      cover_image TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('draft', 'pending_approval', 'approved', 'rejected')),
      is_major INTEGER NOT NULL DEFAULT 0,
      faculty_comment TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS registrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status TEXT NOT NULL CHECK(status IN ('confirmed', 'waitlisted', 'cancelled', 'held')),
      waitlist_position INTEGER,
      payment_status TEXT NOT NULL DEFAULT 'free' CHECK(payment_status IN ('free', 'pending', 'paid', 'failed')),
      payment_method TEXT,
      hold_expires_at TEXT,
      ticket_code TEXT NOT NULL,
      checked_in_at TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      UNIQUE(event_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS guests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      designation TEXT NOT NULL,
      organization TEXT NOT NULL,
      photo_url TEXT,
      bio TEXT NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('chief guest', 'speaker', 'judge', 'performer'))
    );

    CREATE TABLE IF NOT EXISTS winners (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      position TEXT NOT NULL CHECK(position IN ('1st', '2nd', '3rd', 'special')),
      team_or_person_name TEXT NOT NULL,
      project_or_title TEXT NOT NULL,
      prize TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS event_gallery (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      image_url TEXT NOT NULL,
      caption TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sponsors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      club TEXT NOT NULL,
      name TEXT NOT NULL,
      logo_url TEXT,
      industry TEXT NOT NULL,
      contact_person TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      website TEXT NOT NULL,
      tier TEXT NOT NULL CHECK(tier IN ('Title', 'Platinum', 'Gold', 'Silver', 'In-kind')),
      notes TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS sponsorships (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      sponsor_id INTEGER NOT NULL REFERENCES sponsors(id) ON DELETE CASCADE,
      type TEXT NOT NULL CHECK(type IN ('cash', 'in-kind', 'service')),
      amount REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL CHECK(status IN ('Prospect', 'Contacted', 'Negotiating', 'Confirmed', 'Received', 'Declined')),
      promised_on TEXT,
      received_on TEXT
    );

    CREATE TABLE IF NOT EXISTS deliverables (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sponsorship_id INTEGER NOT NULL REFERENCES sponsorships(id) ON DELETE CASCADE,
      description TEXT NOT NULL,
      due_date TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('Pending', 'In progress', 'Done')),
      proof_image_url TEXT
    );

    CREATE TABLE IF NOT EXISTS expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      amount REAL NOT NULL CHECK(amount >= 0),
      paid_on TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS budgets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id INTEGER UNIQUE NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      event_type TEXT NOT NULL DEFAULT 'Fest',
      scenario TEXT NOT NULL DEFAULT 'expected',
      contingency_pct REAL NOT NULL DEFAULT 10,
      gst_enabled INTEGER NOT NULL DEFAULT 0,
      expected_attendees INTEGER NOT NULL DEFAULT 100,
      ticket_price REAL NOT NULL DEFAULT 0,
      expected_sponsorship REAL NOT NULL DEFAULT 0,
      faculty_approved INTEGER NOT NULL DEFAULT 0,
      faculty_comment TEXT
    );

    CREATE TABLE IF NOT EXISTS budget_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      budget_id INTEGER NOT NULL REFERENCES budgets(id) ON DELETE CASCADE,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      quantity INTEGER NOT NULL DEFAULT 1,
      unit_cost REAL NOT NULL DEFAULT 0,
      actual_cost REAL NOT NULL DEFAULT 0,
      faculty_comment TEXT
    );

    CREATE TABLE IF NOT EXISTS feedback (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      rating INTEGER NOT NULL CHECK(rating >= 1 AND rating <= 5),
      comment TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now')),
      UNIQUE(event_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS approvals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      reviewer_id INTEGER NOT NULL REFERENCES users(id),
      decision TEXT NOT NULL CHECK(decision IN ('approved', 'rejected', 'changes_requested')),
      comment TEXT NOT NULL,
      decided_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'info',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );
  `);
}

function daysFromNow(days: number, hour = 10, minute = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

export function seedIfEmpty() {
  const count = (db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }).c;
  if (count > 0) return;

  const hash = bcrypt.hashSync('EventHive@2026', 10);

  const insertUser = db.prepare(`
    INSERT INTO users (name, email, password_hash, role, roll_number, course_year, club_name, department)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  // 4 Organizers
  const orgCodingId = Number(insertUser.run('Aarav Sharma', 'organizer.coding@gla.ac.in', hash, 'organizer', null, null, 'Coding Club', 'Computer Science').lastInsertRowid);
  const orgCulturalId = Number(insertUser.run('Meera Rajput', 'organizer.cultural@gla.ac.in', hash, 'organizer', null, null, 'Cultural Club', 'Cultural Council').lastInsertRowid);
  const orgRoboticsId = Number(insertUser.run('Rohan Verma', 'organizer.robotics@gla.ac.in', hash, 'organizer', null, null, 'Robotics Club', 'Electronics & Robotics').lastInsertRowid);
  const orgEcellId = Number(insertUser.run('Ananya Tiwari', 'organizer.ecell@gla.ac.in', hash, 'organizer', null, null, 'Entrepreneurship Cell', 'Management & Startups').lastInsertRowid);

  // 6 Students
  const stu1Id = Number(insertUser.run('Sonakshi Agarwal', 'sonakshi.agarwal_cs26@gla.ac.in', hash, 'student', '2315000842', 'B.Tech CSE • 3rd Year', null, 'Computer Science').lastInsertRowid);
  const stu2Id = Number(insertUser.run('Kabir Mehta', 'kabir.mehta_cs26@gla.ac.in', hash, 'student', '2315000511', 'B.Tech CSE • 3rd Year', null, 'Computer Science').lastInsertRowid);
  const stu3Id = Number(insertUser.run('Priya Nair', 'priya.nair_ec25@gla.ac.in', hash, 'student', '2215000319', 'B.Tech ECE • 4th Year', null, 'Electronics').lastInsertRowid);
  const stu4Id = Number(insertUser.run('Dev Malhotra', 'dev.malhotra_cs27@gla.ac.in', hash, 'student', '2415000190', 'B.Tech CSE • 2nd Year', null, 'Computer Science').lastInsertRowid);
  const stu5Id = Number(insertUser.run('Tanya Singh', 'tanya.singh_ai26@gla.ac.in', hash, 'student', '2315000720', 'B.Tech AI & ML • 3rd Year', null, 'Computer Science').lastInsertRowid);
  const stu6Id = Number(insertUser.run('Aditya Joshi', 'aditya.joshi_me25@gla.ac.in', hash, 'student', '2215000604', 'B.Tech ME • 4th Year', null, 'Mechanical').lastInsertRowid);

  // 2 Faculty Coordinators
  const fac1Id = Number(insertUser.run('Dr. Sanjay Gupta', 'dr.sanjay.gupta@gla.ac.in', hash, 'faculty', null, null, null, 'Dean of Student Welfare').lastInsertRowid);
  const fac2Id = Number(insertUser.run('Prof. Neha Kulkarni', 'prof.neha.kulkarni@gla.ac.in', hash, 'faculty', null, null, null, 'Faculty Advisor, Technical Societies').lastInsertRowid);

  const insertEvent = db.prepare(`
    INSERT INTO events (slug, title, description, category, club, organizer_id, venue, start_time, end_time, registration_deadline, capacity, fee, cover_image, status, is_major, faculty_comment)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  // --- UPCOMING APPROVED EVENTS ---
  const techNavyaId = Number(insertEvent.run(
    'tech-navya',
    'Tech Navya 2026',
    'GLA University’s flagship annual technical festival featuring keynote engineering talks, full-stack hack sprints, UI/UX design duels, and live product showcases at Main Auditorium.',
    'Tech Fest',
    'Coding Club',
    orgCodingId,
    'Main Auditorium',
    daysFromNow(7, 10, 0),
    daysFromNow(7, 18, 0),
    daysFromNow(6, 23, 59),
    100,
    149,
    '/images/events/tech_navya.jpg',
    'approved',
    1,
    'Approved for flagship auditorium slot. Security and AV confirmed.'
  ).lastInsertRowid);

  const cloudLabId = Number(insertEvent.run(
    'cloud-native-ai-lab',
    'Cloud Native & AI Lab',
    'Hands-on deployment sprint covering containerized microservices, API gateways, and Gemini-powered workflows. Bring your laptop for live cluster deployment.',
    'Workshop',
    'Coding Club',
    orgCodingId,
    'AB-1 Seminar Hall',
    daysFromNow(4, 14, 0),
    daysFromNow(4, 17, 30),
    daysFromNow(4, 12, 0),
    5,
    0,
    '/images/events/workshop_lab.jpg',
    'approved',
    0,
    null
  ).lastInsertRowid);

  const codeSprintId = Number(insertEvent.run(
    'gla-codesprint-2026',
    'GLA CodeSprint 2026',
    'Three-hour competitive programming showdown on algorithms, dynamic programming, and graph theory. Open to all B.Tech and MCA cohorts.',
    'Hackathon',
    'Coding Club',
    orgCodingId,
    'CS Block Lab 3',
    daysFromNow(10, 10, 0),
    daysFromNow(10, 13, 30),
    daysFromNow(9, 22, 0),
    120,
    0,
    '/images/events/coding_contest.jpg',
    'approved',
    0,
    null
  ).lastInsertRowid);

  const roboWarsId = Number(insertEvent.run(
    'robowars-workshop',
    'RoboWars & Autonomous Bot Workshop',
    'Paid hands-on hardware lab where teams assemble PID-controlled line followers and combat bots using ESP32 microcontrollers and motor drivers. Includes hardware kit access.',
    'Robotics',
    'Robotics Club',
    orgRoboticsId,
    'Robotics Innovation Arena',
    daysFromNow(12, 11, 0),
    daysFromNow(12, 17, 0),
    daysFromNow(11, 20, 0),
    60,
    199,
    '/images/events/robotics_1.jpg',
    'approved',
    1,
    'Approved with lab safety supervision.'
  ).lastInsertRowid);

  const foundersId = Number(insertEvent.run(
    'founders-unplugged',
    'Founders Unplugged: Zero to One',
    'Candid fireside chat and live pitch critique with GLA alumni founders who scaled SaaS and deep-tech startups from campus dorm rooms.',
    'Entrepreneurship',
    'Entrepreneurship Cell',
    orgEcellId,
    'K.C. Ground Stage',
    daysFromNow(15, 15, 0),
    daysFromNow(15, 18, 0),
    daysFromNow(15, 12, 0),
    180,
    0,
    '/images/events/startup_talk.jpg',
    'approved',
    0,
    null
  ).lastInsertRowid);

  const photoWalkId = Number(insertEvent.run(
    'campus-photowalk',
    'Golden Hour Campus Photowalk',
    'Guided street and architectural photography walk across GLA University’s central lawns and Academic Block domes, followed by a Lightroom editing critique.',
    'Photography',
    'Cultural Club',
    orgCulturalId,
    'Central Lawn & Clock Tower',
    daysFromNow(18, 16, 30),
    daysFromNow(18, 19, 0),
    daysFromNow(18, 13, 0),
    40,
    50,
    '/images/events/photo_walk.jpg',
    'approved',
    0,
    null
  ).lastInsertRowid);

  // --- PENDING APPROVAL EVENTS (3) ---
  // 1) Deliberate venue conflict with Tech Navya on Main Auditorium!
  const winterHackId = Number(insertEvent.run(
    'winter-hack-jam',
    'Winter Hack Jam 24H',
    '24-hour rapid prototyping hackathon building campus utility tools and sustainability trackers. Requested in Main Auditorium.',
    'Hackathon',
    'Coding Club',
    orgCodingId,
    'Main Auditorium',
    daysFromNow(7, 12, 0),
    daysFromNow(8, 12, 0),
    daysFromNow(6, 18, 0),
    150,
    99,
    '/images/events/hackathon_3.jpg',
    'pending_approval',
    1,
    null
  ).lastInsertRowid);

  // 2) Budget > ₹50,000 requiring faculty budget approval
  const eSummitId = Number(insertEvent.run(
    'gla-e-summit-2027',
    'GLA E-Summit 2027',
    'Two-day entrepreneurship conclave featuring startup expo booths, angel investor panels, and ₹50,000 seed-grant pitch finals.',
    'Entrepreneurship',
    'Entrepreneurship Cell',
    orgEcellId,
    'Academic Block 1 Auditorium',
    daysFromNow(24, 9, 30),
    daysFromNow(25, 18, 0),
    daysFromNow(22, 23, 59),
    300,
    199,
    '/images/events/alumni_2.jpg',
    'pending_approval',
    1,
    null
  ).lastInsertRowid);

  // 3) Standard pending event
  const droneSprintId = Number(insertEvent.run(
    'autonomous-drone-sprint',
    'Autonomous Drone Sprint',
    'FPV & autonomous obstacle course showcase with telemetry diagnostics and flight controller tuning sessions.',
    'Robotics',
    'Robotics Club',
    orgRoboticsId,
    'Sports Complex Arena',
    daysFromNow(21, 10, 0),
    daysFromNow(21, 16, 0),
    daysFromNow(20, 20, 0),
    80,
    120,
    '/images/events/robotics_1.jpg',
    'pending_approval',
    0,
    null
  ).lastInsertRowid);

  // --- REJECTED EVENT (1) ---
  const lanRejectedId = Number(insertEvent.run(
    'midnight-lan-arena',
    'Midnight LAN Gaming Arena',
    'Overnight multiplayer competitive gaming night in Main Auditorium with custom rig setups.',
    'Tech Fest',
    'Coding Club',
    orgCodingId,
    'Main Auditorium',
    daysFromNow(14, 21, 0),
    daysFromNow(15, 6, 0),
    daysFromNow(13, 20, 0),
    100,
    99,
    '/images/events/hackathon_2.jpg',
    'rejected',
    0,
    'Overnight auditorium booking requires hostel warden clearance and noise mitigation plan. Please adjust end time to 10:00 PM and resubmit.'
  ).lastInsertRowid);

  // --- DRAFTS (1-2 per organizer) ---
  const draftCodingId = Number(insertEvent.run(
    'open-source-winter-sprint',
    'Open Source Winter Sprint',
    'Beginner-friendly Git, GitHub Pull Request, and documentation contribution marathon across campus OSS projects.',
    'Workshop',
    'Coding Club',
    orgCodingId,
    'CS Block Lab 1',
    daysFromNow(28, 10, 0),
    daysFromNow(28, 15, 0),
    daysFromNow(27, 20, 0),
    75,
    0,
    '/images/events/hackathon_1.jpg',
    'draft',
    0,
    null
  ).lastInsertRowid);

  const draftCulturalId = Number(insertEvent.run(
    'nukkad-natak-showcase',
    'Nukkad Natak Street Theatre Showcase',
    'Inter-departmental street play festival spotlighting social themes at the Central Amphitheatre.',
    'Cultural',
    'Cultural Club',
    orgCulturalId,
    'Central Amphitheatre',
    daysFromNow(30, 16, 0),
    daysFromNow(30, 19, 30),
    daysFromNow(29, 18, 0),
    200,
    0,
    '/images/events/dandiya_4.jpg',
    'draft',
    0,
    null
  ).lastInsertRowid);

  const draftRoboticsId = Number(insertEvent.run(
    'line-follower-league',
    'Line Follower Robotics League',
    'Fast-track autonomous line follower time trials with infrared sensor calibration clinics.',
    'Robotics',
    'Robotics Club',
    orgRoboticsId,
    'Robotics Innovation Arena',
    daysFromNow(32, 10, 0),
    daysFromNow(32, 16, 0),
    daysFromNow(31, 18, 0),
    60,
    50,
    '/images/events/robotics_1.jpg',
    'draft',
    0,
    null
  ).lastInsertRowid);

  const draftEcellId = Number(insertEvent.run(
    'bplan-pitch-clinic',
    'B-Plan & Investor Deck Clinic',
    'Hands-on deck review and unit economics workshop for early-stage student teams.',
    'Entrepreneurship',
    'Entrepreneurship Cell',
    orgEcellId,
    'AB-1 Seminar Hall',
    daysFromNow(34, 14, 0),
    daysFromNow(34, 17, 0),
    daysFromNow(33, 20, 0),
    70,
    0,
    '/images/events/alumni_1.jpg',
    'draft',
    0,
    null
  ).lastInsertRowid);

  // --- PAST EVENTS (4: Dandiya Night, Deviathon, RavenX, Disha 5.0) ---
  const dandiyaId = Number(insertEvent.run(
    'dandiya-night',
    'Dandiya Night 2026',
    'GLA University’s signature Navratri cultural night with live folk percussion, illuminated dandiya circles, traditional attire awards, and campus food stalls.',
    'Cultural',
    'Cultural Club',
    orgCulturalId,
    'Central Amphitheatre Grounds',
    daysFromNow(-22, 18, 0),
    daysFromNow(-22, 22, 30),
    daysFromNow(-23, 20, 0),
    320,
    150,
    '/images/events/dandiya_1.jpg',
    'approved',
    1,
    'Grand cultural evening approved with student council volunteers.'
  ).lastInsertRowid);

  const deviathonId = Number(insertEvent.run(
    'deviathon',
    'Deviathon 2026',
    '36-hour flagship software & AI hackathon bringing together 45 student engineering squads to build real-world civic and EdTech products.',
    'Hackathon',
    'Coding Club',
    orgCodingId,
    'Main Auditorium & CS Labs',
    daysFromNow(-40, 9, 0),
    daysFromNow(-39, 21, 0),
    daysFromNow(-42, 23, 59),
    180,
    100,
    '/images/events/hackathon_1.jpg',
    'approved',
    1,
    null
  ).lastInsertRowid);

  const ravenxId = Number(insertEvent.run(
    'ravenx',
    'RavenX — All-Girls Hackathon',
    'Women-in-Tech 24-hour innovation marathon empowering female engineers at GLA University with mentorship from industry leaders.',
    'Hackathon',
    'Coding Club',
    orgCodingId,
    'Academic Block 1 Auditorium',
    daysFromNow(-58, 9, 30),
    daysFromNow(-57, 17, 30),
    daysFromNow(-60, 23, 59),
    120,
    0,
    '/images/events/ravenx_women.jpg',
    'approved',
    1,
    null
  ).lastInsertRowid);

  const dishaId = Number(insertEvent.run(
    'disha-5-0',
    'Disha 5.0 — Annual Alumni Meet',
    'Grand homecoming connecting GLA University alumni leaders with graduating batches through mentorship roundtables, campus tours, and formal honours.',
    'Alumni Meet',
    'Entrepreneurship Cell',
    orgEcellId,
    'University Convention Hall',
    daysFromNow(-75, 10, 0),
    daysFromNow(-75, 17, 0),
    daysFromNow(-77, 18, 0),
    200,
    0,
    '/images/events/alumni_1.jpg',
    'approved',
    1,
    null
  ).lastInsertRowid);

  // --- REGISTRATIONS ---
  const insertReg = db.prepare(`
    INSERT INTO registrations (event_id, user_id, status, waitlist_position, payment_status, payment_method, ticket_code, checked_in_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  // Cloud Native & AI Lab: capacity 5, seed 4 confirmed -> EXACTLY 1 SEAT LEFT!
  insertReg.run(cloudLabId, stu2Id, 'confirmed', null, 'free', null, 'EH-CLD-101', null);
  insertReg.run(cloudLabId, stu3Id, 'confirmed', null, 'free', null, 'EH-CLD-102', null);
  insertReg.run(cloudLabId, stu4Id, 'confirmed', null, 'free', null, 'EH-CLD-103', null);
  insertReg.run(cloudLabId, stu5Id, 'confirmed', null, 'free', null, 'EH-CLD-104', null);

  // Tech Navya: seed student registrations
  insertReg.run(techNavyaId, stu2Id, 'confirmed', null, 'paid', 'UPI', 'EH-TN-201', null);
  insertReg.run(techNavyaId, stu3Id, 'confirmed', null, 'paid', 'Card', 'EH-TN-202', null);
  insertReg.run(techNavyaId, stu4Id, 'confirmed', null, 'paid', 'UPI', 'EH-TN-203', null);
  insertReg.run(techNavyaId, stu5Id, 'confirmed', null, 'paid', 'Net Banking', 'EH-TN-204', null);
  insertReg.run(techNavyaId, stu6Id, 'confirmed', null, 'paid', 'UPI', 'EH-TN-205', null);

  // CodeSprint & RoboWars & Founders
  insertReg.run(codeSprintId, stu1Id, 'confirmed', null, 'free', null, 'EH-CS-301', null);
  insertReg.run(codeSprintId, stu2Id, 'confirmed', null, 'free', null, 'EH-CS-302', null);
  insertReg.run(roboWarsId, stu3Id, 'confirmed', null, 'paid', 'UPI', 'EH-RW-401', null);
  insertReg.run(roboWarsId, stu6Id, 'confirmed', null, 'paid', 'Card', 'EH-RW-402', null);
  insertReg.run(foundersId, stu1Id, 'confirmed', null, 'free', null, 'EH-FN-501', null);

  // Past event registrations (Sonakshi stu1 attended Dandiya Night, Deviathon, RavenX!)
  insertReg.run(dandiyaId, stu1Id, 'confirmed', null, 'paid', 'UPI', 'EH-DN-001', daysFromNow(-22, 18, 25));
  insertReg.run(dandiyaId, stu2Id, 'confirmed', null, 'paid', 'UPI', 'EH-DN-002', daysFromNow(-22, 18, 30));
  insertReg.run(dandiyaId, stu3Id, 'confirmed', null, 'paid', 'Card', 'EH-DN-003', daysFromNow(-22, 18, 42));
  insertReg.run(dandiyaId, stu4Id, 'confirmed', null, 'paid', 'UPI', 'EH-DN-004', daysFromNow(-22, 18, 50));
  insertReg.run(dandiyaId, stu5Id, 'confirmed', null, 'paid', 'Net Banking', 'EH-DN-005', null);

  insertReg.run(deviathonId, stu1Id, 'confirmed', null, 'paid', 'UPI', 'EH-DV-001', daysFromNow(-40, 9, 15));
  insertReg.run(deviathonId, stu2Id, 'confirmed', null, 'paid', 'UPI', 'EH-DV-002', daysFromNow(-40, 9, 20));
  insertReg.run(deviathonId, stu4Id, 'confirmed', null, 'paid', 'Card', 'EH-DV-003', daysFromNow(-40, 9, 32));

  insertReg.run(ravenxId, stu1Id, 'confirmed', null, 'free', null, 'EH-RX-001', daysFromNow(-58, 9, 40));
  insertReg.run(ravenxId, stu3Id, 'confirmed', null, 'free', null, 'EH-RX-002', daysFromNow(-58, 9, 45));
  insertReg.run(ravenxId, stu5Id, 'confirmed', null, 'free', null, 'EH-RX-003', daysFromNow(-58, 9, 52));

  insertReg.run(dishaId, stu2Id, 'confirmed', null, 'free', null, 'EH-DS-001', daysFromNow(-75, 10, 12));
  insertReg.run(dishaId, stu3Id, 'confirmed', null, 'free', null, 'EH-DS-002', daysFromNow(-75, 10, 20));
  insertReg.run(dishaId, stu6Id, 'confirmed', null, 'free', null, 'EH-DS-003', daysFromNow(-75, 10, 28));

  // --- GUESTS (Sample Data) ---
  const insertGuest = db.prepare(`
    INSERT INTO guests (event_id, name, designation, organization, bio, type)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  insertGuest.run(techNavyaId, 'Vikramaditya Rao', 'Principal Cloud Architect', 'Kinetix Cloud Labs (Sample)', 'Leads distributed systems infrastructure and mentors university engineering cohorts.', 'chief guest');
  insertGuest.run(techNavyaId, 'Nandini Deshmukh', 'Staff AI Researcher', 'Apex DevTools (Sample)', 'Speaks on practical LLM evaluation pipelines and developer ergonomics.', 'speaker');
  insertGuest.run(techNavyaId, 'Siddharth Khanna', 'Engineering Manager', 'Orbit Semiconductors (Sample)', 'Judge for the Tech Navya product engineering showcase.', 'judge');

  insertGuest.run(cloudLabId, 'Arjun Sengupta', 'Platform Engineer', 'Kinetix Cloud Labs (Sample)', 'CNCF ambassador guiding students through live Kubernetes deployments.', 'speaker');
  insertGuest.run(roboWarsId, 'Dr. Kavita Iyer', 'Autonomous Systems Lead', 'Orbit Semiconductors (Sample)', 'Mentors student robotics teams on real-time sensor fusion.', 'speaker');
  insertGuest.run(foundersId, 'Raghav Bansal', 'Co-Founder & CEO (GLA ’19)', 'Credence FinEd (Sample)', 'Built a student credit platform serving 200k+ learners.', 'speaker');

  insertGuest.run(dandiyaId, 'DJ Aarush & Folk Ensemble', 'Live Percussion & Fusion Artist', 'Braj Folk Collective (Sample)', 'High-energy traditional dandiya beats blended with contemporary acoustics.', 'performer');
  insertGuest.run(dandiyaId, 'Ira Chaturvedi', 'Classical Dance Choreographer', 'Natya Kala Kendra (Sample)', 'Judged the Best Dandiya Pair and Best Traditional Attire showcases.', 'judge');

  insertGuest.run(deviathonId, 'Prateek Narang', 'Staff Software Architect', 'Apex DevTools (Sample)', 'Evaluated final round prototypes for scalability and UX polish.', 'judge');
  insertGuest.run(ravenxId, 'Shreya Kulkarni', 'VP of Engineering', 'Kinetix Cloud Labs (Sample)', 'Keynote speaker inspiring women builders across North India campuses.', 'chief guest');
  insertGuest.run(dishaId, 'Col. Rajeev Mathur (Retd.)', 'Distinguished Alumnus (Batch ’08)', 'GLA Alumni Association (Sample)', 'Delivered the keynote on leadership and lifelong university mentorship.', 'chief guest');

  // --- WINNERS & HIGHLIGHTS (Sample Data) ---
  const insertWinner = db.prepare(`
    INSERT INTO winners (event_id, position, team_or_person_name, project_or_title, prize)
    VALUES (?, ?, ?, ?, ?)
  `);
  // Deviathon 1st/2nd/3rd
  insertWinner.run(deviathonId, '1st', 'Team ByteForge', 'CampusGrid — Smart Shuttle & Energy Tracker', '₹25,000 + Trophy');
  insertWinner.run(deviathonId, '2nd', 'Team StackPulse', 'MedVault — Offline Campus Health Records', '₹15,000 + Trophy');
  insertWinner.run(deviathonId, '3rd', 'Team CodeCraft', 'SkillBridge — Peer Lab Doubt Solver', '₹10,000 + Medals');
  // RavenX 1st/2nd/3rd
  insertWinner.run(ravenxId, '1st', 'Team NovaHer', 'SafeRoute — Real-time Campus Commute Companion', '₹20,000 + Cloud Credits');
  insertWinner.run(ravenxId, '2nd', 'Team AdaLovelace', 'BrailleSense — Audio Tactile Study Assistant', '₹12,000 + Goodies');
  insertWinner.run(ravenxId, '3rd', 'Team CircuitQueens', 'AgroPulse — Crop Moisture Alert Bot', '₹8,000 + Certificates');
  // Dandiya Night special cultural awards
  insertWinner.run(dandiyaId, 'special', 'Riya Sharma & Karthik Joshi', 'Best Dandiya Pair', 'Gift Hampers & Cultural Trophy');
  insertWinner.run(dandiyaId, 'special', 'Anushka Verma', 'Best Dressed (Traditional)', 'Ethnic Crown & Voucher');
  insertWinner.run(dandiyaId, 'special', 'B.Tech CSE Squad B', 'Best Group Performance', 'Winner Sash & Studio Voucher');
  // Disha 5.0 Alumni Highlights
  insertWinner.run(dishaId, 'special', 'Meghna Saxena (Batch 2016)', 'Distinguished Alumna Honoured — CleanTech Innovation', 'GLA Roll of Honour Plaque');
  insertWinner.run(dishaId, 'special', 'Varun Kapoor (Batch 2014)', 'Distinguished Alumnus Honoured — Global Fintech Leadership', 'GLA Roll of Honour Plaque');
  insertWinner.run(dishaId, 'special', 'Batch of 2016 Silver Roundtable', 'Highlight — ₹4.5L Student Scholarship Pledge Announced', 'Commemorative Citation');

  // --- EVENT GALLERY (3-4 real photos per past event) ---
  const insertGallery = db.prepare(`
    INSERT INTO event_gallery (event_id, image_url, caption)
    VALUES (?, ?, ?)
  `);
  insertGallery.run(dandiyaId, '/images/events/dandiya_1.jpg', 'Traditional Garba & Dandiya circle under festive lights');
  insertGallery.run(dandiyaId, '/images/events/dandiya_2.jpg', 'Evening folk performance on the amphitheatre floor');
  insertGallery.run(dandiyaId, '/images/events/dandiya_3.jpg', 'Vibrant synchronized dandiya rounds at peak energy');
  insertGallery.run(dandiyaId, '/images/events/dandiya_4.jpg', 'Students arriving in colourful festive attire');

  insertGallery.run(deviathonId, '/images/events/hackathon_1.jpg', 'Student squads collaborating during the midnight build sprint');
  insertGallery.run(deviathonId, '/images/events/hackathon_2.jpg', 'Full-stack debugging session in CS Block Lab');
  insertGallery.run(deviathonId, '/images/events/hackathon_3.jpg', 'Architecture reviews with external engineering mentors');
  insertGallery.run(deviathonId, '/images/events/award_ceremony.jpg', 'Finalists presenting prototypes on the award stage');

  insertGallery.run(ravenxId, '/images/events/ravenx_women.jpg', 'All-girls developer squads brainstorming solutions');
  insertGallery.run(ravenxId, '/images/events/ravenx_2.jpg', 'Mentorship circle and live code pairing');
  insertGallery.run(ravenxId, '/images/events/award_ceremony.jpg', 'RavenX trophy presentation and winner showcase');

  insertGallery.run(dishaId, '/images/events/alumni_1.jpg', 'Alumni networking in the convention hall lobby');
  insertGallery.run(dishaId, '/images/events/alumni_2.jpg', 'Leadership panel discussion with graduating students');
  insertGallery.run(dishaId, '/images/events/campus_crowd.jpg', 'Heritage campus backdrop during alumni walkthrough');

  // --- SPONSORS (10 Sample Sponsors) ---
  const insertSponsor = db.prepare(`
    INSERT INTO sponsors (club, name, industry, contact_person, email, phone, website, tier, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const sp1 = Number(insertSponsor.run('Coding Club', 'Kinetix Cloud Labs (Sample)', 'Cloud & DevOps', 'Rituja Nair', 'partnerships@kinetixlabs.example', '+91 98100 11223', 'https://kinetixlabs.example', 'Title', 'Title sponsor for Tech Navya & Deviathon').lastInsertRowid);
  const sp2 = Number(insertSponsor.run('Coding Club', 'Apex DevTools (Sample)', 'Developer Software', 'Harshvardhan Roy', 'community@apexdevtools.example', '+91 98100 22334', 'https://apexdevtools.example', 'Platinum', 'Provides API credits and hackathon judges').lastInsertRowid);
  const sp3 = Number(insertSponsor.run('Coding Club', 'Orbit Semiconductors (Sample)', 'Hardware & Silicon', 'Deepak Menon', 'campus@orbitsemi.example', '+91 98100 33445', 'https://orbitsemi.example', 'Gold', 'Supports coding and robotics hardware tracks').lastInsertRowid);
  const sp4 = Number(insertSponsor.run('Cultural Club', 'Verve Beverages India (Sample)', 'FMCG & Refreshments', 'Sonalika Jain', 'events@vervebev.example', '+91 98100 44556', 'https://vervebev.example', 'Platinum', 'Beverage partner for Dandiya Night and campus fests').lastInsertRowid);
  const sp5 = Number(insertSponsor.run('Cultural Club', 'Saffron Bites Catering (Sample)', 'Hospitality', 'Manoj Agarwal', 'catering@saffronbites.example', '+91 98100 55667', 'https://saffronbites.example', 'In-kind', 'Provides food stalls & artist hospitality').lastInsertRowid);
  const sp6 = Number(insertSponsor.run('Cultural Club', 'Aura Acoustics (Sample)', 'Audio & Stage Tech', 'Kunal Sethi', 'pro@auraacoustics.example', '+91 98100 66778', 'https://auraacoustics.example', 'Gold', 'Sound and stage lighting equipment partner').lastInsertRowid);
  const sp7 = Number(insertSponsor.run('Coding Club', 'NovaPrint Graphics (Sample)', 'Printing & Merch', 'Pankaj Gupta', 'orders@novaprint.example', '+91 98100 77889', 'https://novaprint.example', 'Silver', 'Standees, lanyards, and certificate printing').lastInsertRowid);
  const sp8 = Number(insertSponsor.run('Entrepreneurship Cell', 'Credence FinEd (Sample)', 'FinTech & Education', 'Shalini Bhatia', 'campus@credencefined.example', '+91 98100 88990', 'https://credencefined.example', 'Title', 'Title partner for Disha 5.0 & E-Summit').lastInsertRowid);
  const sp9 = Number(insertSponsor.run('Robotics Club', 'Torque Mechatronics (Sample)', 'Robotics Hardware', 'Vivek Deshpande', 'edu@torquemech.example', '+91 98100 99001', 'https://torquemech.example', 'Gold', 'Supplies ESP32 and motor driver kits').lastInsertRowid);
  const sp10 = Number(insertSponsor.run('Coding Club', 'PixelFrame Studios (Sample)', 'Media & Production', 'Nikhil Rao', 'hello@pixelframe.example', '+91 98100 10102', 'https://pixelframe.example', 'Silver', 'Event photography and aftermovie production').lastInsertRowid);

  // --- SPONSORSHIPS (every Sponsor Pipeline status represented) ---
  const insertSponsorship = db.prepare(`
    INSERT INTO sponsorships (event_id, sponsor_id, type, amount, status, promised_on, received_on)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const ss1 = Number(insertSponsorship.run(techNavyaId, sp1, 'cash', 35000, 'Received', daysFromNow(-15), daysFromNow(-3)).lastInsertRowid);
  const ss2 = Number(insertSponsorship.run(techNavyaId, sp2, 'cash', 20000, 'Confirmed', daysFromNow(-10), null).lastInsertRowid);
  const ss3 = Number(insertSponsorship.run(techNavyaId, sp3, 'cash', 15000, 'Negotiating', null, null).lastInsertRowid);
  const ss4 = Number(insertSponsorship.run(techNavyaId, sp7, 'in-kind', 6000, 'Confirmed', daysFromNow(-5), null).lastInsertRowid);
  const ss5 = Number(insertSponsorship.run(techNavyaId, sp10, 'service', 8000, 'Contacted', null, null).lastInsertRowid);
  const ss6 = Number(insertSponsorship.run(codeSprintId, sp2, 'cash', 12000, 'Prospect', null, null).lastInsertRowid);
  insertSponsorship.run(codeSprintId, sp7, 'in-kind', 10000, 'Confirmed', daysFromNow(-4), null);
  insertSponsorship.run(cloudLabId, sp3, 'cash', 5000, 'Confirmed', daysFromNow(-3), null);
  insertSponsorship.run(foundersId, sp8, 'cash', 8000, 'Confirmed', daysFromNow(-3), null);
  insertSponsorship.run(draftCodingId, sp10, 'in-kind', 6000, 'Confirmed', daysFromNow(-2), null);
  insertSponsorship.run(draftCulturalId, sp6, 'service', 10000, 'Confirmed', daysFromNow(-2), null);
  insertSponsorship.run(draftEcellId, sp8, 'cash', 5000, 'Confirmed', daysFromNow(-2), null);

  // Past event sponsorships
  const ssDandiya1 = Number(insertSponsorship.run(dandiyaId, sp4, 'cash', 25000, 'Received', daysFromNow(-40), daysFromNow(-25)).lastInsertRowid);
  const ssDandiya2 = Number(insertSponsorship.run(dandiyaId, sp5, 'in-kind', 10000, 'Received', daysFromNow(-35), daysFromNow(-23)).lastInsertRowid);
  const ssDandiya3 = Number(insertSponsorship.run(dandiyaId, sp6, 'service', 12000, 'Received', daysFromNow(-35), daysFromNow(-22)).lastInsertRowid);

  const ssDev1 = Number(insertSponsorship.run(deviathonId, sp1, 'cash', 30000, 'Received', daysFromNow(-60), daysFromNow(-42)).lastInsertRowid);
  const ssDev2 = Number(insertSponsorship.run(deviathonId, sp2, 'cash', 18000, 'Received', daysFromNow(-55), daysFromNow(-41)).lastInsertRowid);

  const ssRav1 = Number(insertSponsorship.run(ravenxId, sp1, 'cash', 22000, 'Received', daysFromNow(-70), daysFromNow(-59)).lastInsertRowid);
  const ssDisha1 = Number(insertSponsorship.run(dishaId, sp8, 'cash', 40000, 'Received', daysFromNow(-90), daysFromNow(-76)).lastInsertRowid);
  const ssRobo1 = Number(insertSponsorship.run(roboWarsId, sp9, 'in-kind', 12000, 'Confirmed', daysFromNow(-4), null).lastInsertRowid);
  const ssESummit = Number(insertSponsorship.run(eSummitId, sp8, 'cash', 30000, 'Negotiating', null, null).lastInsertRowid);

  // --- DELIVERABLES (some Done, some Pending, some OVERDUE!) ---
  const insertDeliv = db.prepare(`
    INSERT INTO deliverables (sponsorship_id, description, due_date, status)
    VALUES (?, ?, ?, ?)
  `);
  insertDeliv.run(ss1, 'Title logo on Main Auditorium backdrop & digital banners', daysFromNow(-2), 'Done');
  insertDeliv.run(ss1, '15-min keynote slot during Tech Navya inauguration', daysFromNow(7), 'Pending');
  insertDeliv.run(ss2, 'Dedicated recruitment stall outside Main Auditorium', daysFromNow(-1), 'Pending'); // OVERDUE!
  insertDeliv.run(ss2, 'Instagram & LinkedIn sponsor announcement reel', daysFromNow(2), 'In progress');
  insertDeliv.run(ss4, 'Co-branded delegate badges & certificate footer', daysFromNow(-3), 'Pending'); // OVERDUE!
  insertDeliv.run(ssDandiya1, 'Beverage kiosk branding at Central Amphitheatre', daysFromNow(-23), 'Done');
  insertDeliv.run(ssDandiya2, 'Food stall placement & stage shoutout', daysFromNow(-23), 'Done');
  insertDeliv.run(ssDev1, 'Hackathon problem statement track & judging panel', daysFromNow(-40), 'Done');
  insertDeliv.run(ssRav1, 'Certificate branding for all RavenX participants', daysFromNow(-58), 'Done');
  insertDeliv.run(ssDisha1, 'Alumni souvenir kit co-branding', daysFromNow(-76), 'Done');
  insertDeliv.run(ssRobo1, 'Hardware kit branding & demo booth', daysFromNow(10), 'In progress');
  insertDeliv.run(ssESummit, 'Investor lounge naming rights', daysFromNow(20), 'Pending');

  // --- EXPENSES ---
  const insertExpense = db.prepare(`
    INSERT INTO expenses (event_id, category, description, amount, paid_on)
    VALUES (?, ?, ?, ?, ?)
  `);
  // Dandiya Night actual expenses
  insertExpense.run(dandiyaId, 'Stage, Sound & Lights', 'Line array speakers, truss & stage lights', 24500, daysFromNow(-22));
  insertExpense.run(dandiyaId, 'Decoration', 'Marigold drapes, fairy lights & photo booth', 11200, daysFromNow(-23));
  insertExpense.run(dandiyaId, 'Venue & Permissions', 'Ground power generator & acoustic permit', 6200, daysFromNow(-23));
  insertExpense.run(dandiyaId, 'Prizes & Trophies', 'Sashes, trophies & gift vouchers', 5100, daysFromNow(-22));
  insertExpense.run(dandiyaId, 'Security & Volunteers', 'Wristbands & volunteer refreshments', 9800, daysFromNow(-22));
  insertExpense.run(dandiyaId, 'Photography & Videography', 'Aftermovie & candid photographers', 5500, daysFromNow(-21));

  // Deviathon actual expenses
  insertExpense.run(deviathonId, 'Food & Refreshments', 'Dinner, midnight coffee & breakfast for 180', 34200, daysFromNow(-39));
  insertExpense.run(deviathonId, 'Prizes & Trophies', 'Cash prize pool & trophies', 25000, daysFromNow(-39));
  insertExpense.run(deviathonId, 'Certificates & Goodies', 'Stickers, lanyards & certificates', 12400, daysFromNow(-40));
  insertExpense.run(deviathonId, 'Equipment & Tech', 'High-density Wi-Fi routers & power strips', 4800, daysFromNow(-40));

  // RavenX actual expenses
  insertExpense.run(ravenxId, 'Food & Refreshments', 'Meals & snacks for 120 participants', 19800, daysFromNow(-57));
  insertExpense.run(ravenxId, 'Prizes & Trophies', 'All-girls hackathon winner grants', 20000, daysFromNow(-57));
  insertExpense.run(ravenxId, 'Certificates & Goodies', 'Swag bags & certificates', 8400, daysFromNow(-58));

  // Disha 5.0 actual expenses
  insertExpense.run(dishaId, 'Food & Refreshments', 'Formal networking high tea & lunch', 42000, daysFromNow(-75));
  insertExpense.run(dishaId, 'Certificates & Goodies', 'Brass alumni plaques & mementos', 18500, daysFromNow(-75));
  insertExpense.run(dishaId, 'Stage, Sound & Lights', 'Convention hall AV & LED backdrop', 9200, daysFromNow(-75));

  // Tech Navya early deposit expense
  insertExpense.run(techNavyaId, 'Printing & Banners', 'Campus hoardings & early flex printing advance', 6400, daysFromNow(-2));

  // --- BUDGETS & BUDGET ITEMS (Seeded for ALL upcoming, pending, and past events) ---
  const insertBudget = db.prepare(`
    INSERT INTO budgets (event_id, event_type, scenario, contingency_pct, gst_enabled, expected_attendees, ticket_price, expected_sponsorship, faculty_approved, faculty_comment)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertBItem = db.prepare(`
    INSERT INTO budget_items (budget_id, category, description, quantity, unit_cost, actual_cost, faculty_comment)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const seedBudget = (
    eventId: number,
    eventType: string,
    attendees: number,
    ticketPrice: number,
    expectedSponsor: number,
    gst: boolean,
    facultyApproved: boolean,
    items: { cat: string; desc: string; qty: number; unit: number; actual: number; comment?: string }[],
    fComment?: string
  ) => {
    const bId = Number(
      insertBudget.run(
        eventId,
        eventType,
        'expected',
        10,
        gst ? 1 : 0,
        attendees,
        ticketPrice,
        expectedSponsor,
        facultyApproved ? 1 : 0,
        fComment || null
      ).lastInsertRowid
    );
    for (const it of items) {
      insertBItem.run(bId, it.cat, it.desc, it.qty, it.unit, it.actual, it.comment || null);
    }
  };

  seedBudget(techNavyaId, 'Fest', 100, 149, 61000, true, true, [
    { cat: 'Stage, Sound & Lights', desc: 'Main Auditorium AV & LED Wall', qty: 1, unit: 18000, actual: 0 },
    { cat: 'Prizes & Trophies', desc: 'Flagship Track Awards & Medals', qty: 1, unit: 22000, actual: 0 },
    { cat: 'Guest Honorarium & Travel', desc: 'Speaker Travel & Hospitality', qty: 3, unit: 3500, actual: 0 },
    { cat: 'Printing & Banners', desc: 'Campus Hoardings & Standees', qty: 8, unit: 900, actual: 6400 },
    { cat: 'Certificates & Goodies', desc: 'Delegate Badges & Merch Kits', qty: 100, unit: 75, actual: 0 },
  ]);

  seedBudget(cloudLabId, 'Workshop', 5, 0, 5000, false, true, [
    { cat: 'Venue & Permissions', desc: 'AB-1 Seminar Hall Projector & Power', qty: 1, unit: 1200, actual: 0 },
    { cat: 'Food & Refreshments', desc: 'Tea & Snacks for Attendees', qty: 5, unit: 80, actual: 0 },
    { cat: 'Certificates & Goodies', desc: 'Printed Completion Certificates', qty: 5, unit: 40, actual: 0 },
  ]);

  seedBudget(codeSprintId, 'Hackathon', 120, 0, 10000, false, true, [
    { cat: 'Prizes & Trophies', desc: 'CodeSprint Medals & Goodies', qty: 1, unit: 8000, actual: 0 },
    { cat: 'Food & Refreshments', desc: 'Refreshment Packs', qty: 120, unit: 60, actual: 0 },
    { cat: 'Certificates & Goodies', desc: 'Printed Merit Certificates', qty: 120, unit: 30, actual: 0 },
  ]);

  seedBudget(roboWarsId, 'Robotics', 60, 199, 12000, false, true, [
    { cat: 'Equipment & Tech', desc: 'ESP32 & Motor Driver Lab Kits', qty: 15, unit: 850, actual: 0 },
    { cat: 'Prizes & Trophies', desc: 'Arena Combat Winner Trophies', qty: 1, unit: 9000, actual: 0 },
    { cat: 'Venue & Permissions', desc: 'Arena Barricading & Power', qty: 1, unit: 3500, actual: 0 },
  ]);

  seedBudget(foundersId, 'Talk', 180, 0, 8000, false, true, [
    { cat: 'Guest Honorarium & Travel', desc: 'Alumni Speaker Travel', qty: 2, unit: 2500, actual: 0 },
    { cat: 'Stage, Sound & Lights', desc: 'Outdoor PA & Microphones', qty: 1, unit: 4500, actual: 0 },
    { cat: 'Food & Refreshments', desc: 'High Tea for Guests & Volunteers', qty: 40, unit: 110, actual: 0 },
  ]);

  seedBudget(photoWalkId, 'Workshop', 40, 50, 0, false, true, [
    { cat: 'Prizes & Trophies', desc: 'Best Frame Print & Framing', qty: 3, unit: 600, actual: 0 },
    { cat: 'Food & Refreshments', desc: 'Evening Chai & Snacks', qty: 40, unit: 50, actual: 0 },
  ]);

  // Pending >50k budget for E-Summit 2027
  seedBudget(
    eSummitId,
    'Fest',
    300,
    199,
    30000,
    true,
    false,
    [
      { cat: 'Stage, Sound & Lights', desc: '2-Day Auditorium LED Wall & Audio Rig', qty: 2, unit: 15000, actual: 0, comment: 'Check if university AV unit reduces this by 30%.' },
      { cat: 'Prizes & Trophies', desc: 'Seed Grant Pool & Pitch Trophies', qty: 1, unit: 25000, actual: 0 },
      { cat: 'Guest Honorarium & Travel', desc: 'Angel Panel Flights & Stay', qty: 4, unit: 4500, actual: 0 },
      { cat: 'Food & Refreshments', desc: 'Delegate & Investor Lunch Boxes', qty: 300, unit: 90, actual: 0 },
    ],
    'Total exceeds ₹50,000 threshold; faculty budget review required.'
  );

  seedBudget(winterHackId, 'Hackathon', 150, 99, 20000, false, false, [
    { cat: 'Food & Refreshments', desc: '24H Meals & Coffee', qty: 150, unit: 160, actual: 0 },
    { cat: 'Prizes & Trophies', desc: 'Hackathon Prize Pool', qty: 1, unit: 15000, actual: 0 },
    { cat: 'Equipment & Tech', desc: 'Wi-Fi & Extension Boards', qty: 1, unit: 3000, actual: 0 },
  ]);

  seedBudget(droneSprintId, 'Robotics', 80, 120, 10000, false, false, [
    { cat: 'Equipment & Tech', desc: 'Drone Safety Netting & LiPo Chargers', qty: 1, unit: 14000, actual: 0 },
    { cat: 'Prizes & Trophies', desc: 'Flight Sprint Medals & Cash', qty: 1, unit: 12000, actual: 0 },
    { cat: 'Venue & Permissions', desc: 'Sports Arena Rigging', qty: 1, unit: 4000, actual: 0 },
  ]);

  // Past events with planned vs actual costs!
  seedBudget(dandiyaId, 'Cultural Night', 320, 150, 47000, false, true, [
    { cat: 'Stage, Sound & Lights', desc: 'DJ Console, Line Array & Truss Lighting', qty: 1, unit: 24000, actual: 24500 },
    { cat: 'Decoration', desc: 'Fairy Lights, Marigold Drapes & Entry Arch', qty: 1, unit: 12000, actual: 11200 },
    { cat: 'Venue & Permissions', desc: 'Open Amphitheatre Power & Permissions', qty: 1, unit: 6500, actual: 6200 },
    { cat: 'Prizes & Trophies', desc: 'Best Pair, Best Dressed & Performance Awards', qty: 6, unit: 800, actual: 5100 },
    { cat: 'Security & Volunteers', desc: 'Wristbands & Volunteer Hospitality', qty: 300, unit: 35, actual: 9800 },
    { cat: 'Photography & Videography', desc: '360° Reel Booth & Event Coverage', qty: 1, unit: 6000, actual: 5500 },
  ]);

  seedBudget(deviathonId, 'Hackathon', 180, 100, 48000, false, true, [
    { cat: 'Food & Refreshments', desc: '36H Meals, Midnight Coffee & Snacks', qty: 180, unit: 180, actual: 34200 },
    { cat: 'Prizes & Trophies', desc: '1st / 2nd / 3rd Prize Pool & Trophies', qty: 1, unit: 25000, actual: 25000 },
    { cat: 'Certificates & Goodies', desc: 'Stickers, Lanyards & Certificates', qty: 180, unit: 70, actual: 12400 },
    { cat: 'Equipment & Tech', desc: 'Wi-Fi Routers & Power Distribution', qty: 10, unit: 500, actual: 4800 },
  ]);

  seedBudget(ravenxId, 'Hackathon', 120, 0, 22000, false, true, [
    { cat: 'Food & Refreshments', desc: 'Meals & Refreshments', qty: 120, unit: 170, actual: 19800 },
    { cat: 'Prizes & Trophies', desc: 'Winner Grants & Trophies', qty: 1, unit: 20000, actual: 20000 },
    { cat: 'Certificates & Goodies', desc: 'Swag Kits & Certificates', qty: 120, unit: 75, actual: 8400 },
  ]);

  seedBudget(dishaId, 'Alumni Meet', 200, 0, 40000, false, true, [
    { cat: 'Food & Refreshments', desc: 'High Tea & Networking Lunch Buffet', qty: 200, unit: 220, actual: 42000 },
    { cat: 'Certificates & Goodies', desc: 'Brass Alumni Plaques & Welcome Kits', qty: 200, unit: 95, actual: 18500 },
    { cat: 'Stage, Sound & Lights', desc: 'Convention Hall AV & Podium Mics', qty: 1, unit: 10000, actual: 9200 },
  ]);

  // Draft event default budgets
  seedBudget(draftCodingId, 'Workshop', 75, 0, 6000, false, false, [
    { cat: 'Food & Refreshments', desc: 'Refreshments', qty: 75, unit: 60, actual: 0 },
    { cat: 'Certificates & Goodies', desc: 'Stickers & Certificates', qty: 75, unit: 40, actual: 0 },
  ]);
  seedBudget(draftCulturalId, 'Cultural Night', 200, 0, 10000, false, false, [
    { cat: 'Stage, Sound & Lights', desc: 'Street Mic & Speaker Rig', qty: 1, unit: 7500, actual: 0 },
  ]);
  seedBudget(draftRoboticsId, 'Robotics', 60, 50, 5000, false, false, [
    { cat: 'Equipment & Tech', desc: 'Track Mats & IR Calibration Kits', qty: 1, unit: 5500, actual: 0 },
  ]);
  seedBudget(draftEcellId, 'Workshop', 70, 0, 5000, false, false, [
    { cat: 'Venue & Permissions', desc: 'Seminar Hall Setup', qty: 1, unit: 1500, actual: 0 },
  ]);

  // --- FEEDBACK (from attended students) ---
  const insertFb = db.prepare(`
    INSERT INTO feedback (event_id, user_id, rating, comment)
    VALUES (?, ?, ?, ?)
  `);
  insertFb.run(dandiyaId, stu1Id, 5, 'Unbelievable energy and seamless QR entry! The folk fusion set and lighting were top tier.');
  insertFb.run(dandiyaId, stu2Id, 5, 'Best Dandiya Night at GLA so far. Loved the Best Pair contest.');
  insertFb.run(dandiyaId, stu3Id, 4, 'Great music and food stalls; adding one more water station near the stage would make it 5/5.');

  insertFb.run(deviathonId, stu1Id, 5, 'Super well-organized 36-hour hackathon. Mentor feedback rounds really helped polish our pitch.');
  insertFb.run(deviathonId, stu2Id, 4, 'Strong Wi-Fi uptime and timely midnight snacks!');

  insertFb.run(ravenxId, stu1Id, 5, 'Empowering and welcoming atmosphere for first-time women hackers.');
  insertFb.run(ravenxId, stu5Id, 5, 'Loved the keynote by Shreya Kulkarni and clear judging rubric.');

  insertFb.run(dishaId, stu2Id, 5, 'Connecting with 2016 batch alumni gave our team real internship leads.');
  insertFb.run(dishaId, stu6Id, 4, 'Very thoughtful alumni honours ceremony.');

  // --- APPROVAL AUDIT LOG ---
  const insertApproval = db.prepare(`
    INSERT INTO approvals (event_id, reviewer_id, decision, comment)
    VALUES (?, ?, ?, ?)
  `);
  insertApproval.run(techNavyaId, fac1Id, 'approved', 'Approved for flagship auditorium slot. Security and AV confirmed.');
  insertApproval.run(lanRejectedId, fac1Id, 'rejected', 'Overnight auditorium booking requires hostel warden clearance and noise mitigation plan.');

  // --- NOTIFICATIONS ---
  const insertNotif = db.prepare(`
    INSERT INTO notifications (user_id, title, message, type)
    VALUES (?, ?, ?, ?)
  `);
  insertNotif.run(stu1Id, 'Certificate Ready', 'Your participation certificate for Dandiya Night 2026 is ready to download.', 'success');
  insertNotif.run(stu1Id, 'Event Recommendation', 'Tech Navya 2026 matches your CSE track and past hackathon attendance.', 'info');
  insertNotif.run(orgCodingId, 'Action Required: Rejected Event', 'Midnight LAN Gaming Arena was rejected by Dr. Sanjay Gupta. Check faculty comments.', 'warning');
  insertNotif.run(orgCodingId, 'Overdue Sponsor Deliverables', '2 deliverables for Tech Navya 2026 are past their due date.', 'error');
  insertNotif.run(fac1Id, '3 Events Awaiting Approval', 'GLA E-Summit 2027 (Budget ₹68,500+) and Winter Hack Jam 24H require your review.', 'warning');
}
