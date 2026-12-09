# Event Hive — GLA University Campus Event Management System

Event Hive is a full-stack campus event platform built for **GLA University** that brings student event discovery, smart waitlists, QR check-in, club sponsorship pipelines, the **Hive Budget Planner**, and faculty approval workflows into one unified application.

---

## 1. Quick Start & Local Setup

```bash
# 1. Install dependencies
npm install

# 2. Configure optional environment variables (copy .env.example -> .env)
cp .env.example .env

# 3. Start the full-stack Express + Vite server on port 3000
npm run dev
```

Open `http://localhost:3000` in your browser. The SQLite database (`data/event_hive.db`) is initialized and seeded automatically on first launch.

### Production Build & Deployment

```bash
npm run build
npm run start
```

- **Render / Railway / Fly.io (Recommended for Express + SQLite)**:
  1. Connect your repository, set **Build Command** to `npm install && npm run build`, and **Start Command** to `npm run start`.
  2. Attach a persistent volume mounted to `/app/data` (so `data/event_hive.db` persists across restarts) and `/app/public/uploads`.
  3. Set environment variables `GEMINI_API_KEY` (optional, for live Gemini AI copy & budget advice) and `JWT_SECRET` (recommended for production).
- **Vercel / Netlify**:
  - Because Event Hive runs an Express backend (`server.ts`) with SQLite (`better-sqlite3`), host the Express server on Render/Railway (or deploy the Vite `dist/` frontend to Vercel/Netlify with `VITE_API_URL` proxying `/api` to your Render/Railway backend).

---

## 2. Demo Credentials & Seeded Accounts

All seeded accounts share the demo password **`EventHive@2026`**.  
The three **Instant One-Click Live Demo** buttons on the login screen sign directly into the primary account for each portal.

### Students (6 accounts)
| Name | Email | Roll No. | Course / Year | Notes |
|---|---|---|---|---|
| **Sonakshi Agarwal** *(Demo Student)* | `sonakshi.agarwal_cs26@gla.ac.in` | `2315000842` | B.Tech CSE • 3rd Year | Attended Dandiya Night, Deviathon, RavenX |
| Kabir Mehta | `kabir.mehta_cs26@gla.ac.in` | `2315000511` | B.Tech CSE • 3rd Year | Attended Dandiya, Deviathon, Disha 5.0 |
| Priya Nair | `priya.nair_ec25@gla.ac.in` | `2215000319` | B.Tech ECE • 4th Year | Attended Dandiya, RavenX, Disha 5.0 |
| Dev Malhotra | `dev.malhotra_cs27@gla.ac.in` | `2415000190` | B.Tech CSE • 2nd Year | Attended Dandiya, Deviathon |
| Tanya Singh | `tanya.singh_ai26@gla.ac.in` | `2315000720` | B.Tech AI & ML • 3rd Year | Attended RavenX |
| Aditya Joshi | `aditya.joshi_me25@gla.ac.in` | `2215000604` | B.Tech ME • 4th Year | Attended Disha 5.0 |

### Club Organizers (4 accounts)
| Name | Email | Club | Notes |
|---|---|---|---|
| **Aarav Sharma** *(Demo Organizer)* | `organizer.coding@gla.ac.in` | Coding Club | Tech Navya, Cloud Lab, CodeSprint, Deviathon, RavenX |
| Meera Rajput | `organizer.cultural@gla.ac.in` | Cultural Club | Photowalk, Dandiya Night (Past) |
| Rohan Verma | `organizer.robotics@gla.ac.in` | Robotics Club | RoboWars Workshop, Autonomous Drone Sprint |
| Ananya Tiwari | `organizer.ecell@gla.ac.in` | Entrepreneurship Cell | Founders Unplugged, GLA E-Summit 2027, Disha 5.0 |

### Faculty Coordinators (2 accounts)
| Name | Email | Department |
|---|---|---|
| **Dr. Sanjay Gupta** *(Demo Faculty)* | `dr.sanjay.gupta@gla.ac.in` | Dean of Student Welfare |
| Prof. Neha Kulkarni | `prof.neha.kulkarni@gla.ac.in` | Faculty Advisor, Technical Societies |

> **Sample Data Notice**: All seeded guest speakers, winners, distinguished alumni honours, and sponsor companies (`Kinetix Cloud Labs`, `Apex DevTools`, `Verve Beverages India`, etc.) are **sample data** created for demonstration. Organizers can replace or edit them anytime from the **Guests & Winners** and **Sponsors** tabs.

---

## 3. How Event Storage, AI & Payments Work

- **Relational Database (`server/db.ts`)**: Backed by SQLite (`better-sqlite3`) in WAL mode with foreign keys enabled across 15 tables (`users`, `events`, `registrations`, `guests`, `winners`, `event_gallery`, `sponsors`, `sponsorships`, `deliverables`, `expenses`, `budgets`, `budget_items`, `feedback`, `approvals`, `notifications`).
- **Atomic Registration & Waitlist Promotion (`server/routes.ts`)**: Seat allocation runs inside a synchronous SQLite `db.transaction(...)`. Registering for the final remaining seat (`1 → 0`) marks the event **Full**, places subsequent students into `waitlisted` with sequential `waitlist_position`, and cancelling a confirmed seat automatically promotes the #1 waitlisted student with an in-app notification.
- **Role Permissions**: Enforced on both the React frontend (`ROLE_TABS` guard) and Express backend (`requireAuth` + `requireRole(...)` JWT/cookie middleware).
- **AI-Assisted Features (`server/ai.ts`)**: Uses the official `@google/genai` SDK (`gemini-4-hydrogen`) server-side whenever `GEMINI_API_KEY` is configured; otherwise returns a clearly labelled **`AI (mock)`** response so every AI button works out of the box.
- **Online Payments**: Uses a clearly labelled **`Demo Payment Gateway (mock)`** supporting UPI, Card, and Net Banking UI with a **10-minute seat hold** (`status = 'held'`). Paid events require `payment_status = 'paid'` before organizer check-in is allowed.

---

## 4. "How It Works" (Viva Explanation)

1. **Creation & Smart Scheduling**: A club organizer creates an event (or clones a past edition) in the Organizer Console. Event Hive automatically checks venue/time overlaps against existing campus bookings, suggests the next 3 free venue slots if a clash occurs, and links a structured **Hive Budget Plan** (with live GST, contingency buffer, break-even ticket price, and sponsorship gap).
2. **Faculty Governance**: Submitting an event places it in the **Faculty Approval Queue** (`pending_approval`). Events stay invisible to students until a Faculty Coordinator reviews conflict warnings and budgets (flagging plans above ₹50,000) and clicks **Approve & Publish**.
3. **Student Discovery & Atomic Registration**: Students filter approved upcoming events, view guests/sponsors, or share public `/e/<slug>` links. Free events confirm immediately; paid events hold the seat for 10 minutes during checkout. When capacity hits 0, students join a live waitlist that auto-promotes on cancellation or capacity increase.
4. **Check-in, Past Archive & Reporting**: At the venue, organizers scan or verify QR ticket codes (`checked_in_at`), unlocking downloadable PDF Participation Certificates and 1–5 star student feedback. After end time, events automatically transition to **Past Events** with photo galleries, winner podiums, and one-click **Post-Event PDF Reports** comparing planned vs actual budgets.

---

## 5. Image Sources & Credits

All event banners, hero visuals, and gallery photos are **real candid photographs** downloaded locally into `public/images/events/` from **Wikimedia Commons** (free/open-licensed photography):
- Campus Tech Fest & Stage Crowds (`hero_techfest.jpg`, `tech_navya.jpg`, `tech_navya_2.jpg`, `award_ceremony.jpg`)
- Hackathons & Women-in-Tech Workshops (`hackathon_1.jpg`, `hackathon_2.jpg`, `hackathon_3.jpg`, `ravenx_women.jpg`, `ravenx_2.jpg`, `coding_contest.jpg`, `workshop_lab.jpg`)
- Traditional Garba & Dandiya Night (`dandiya_1.jpg`, `dandiya_2.jpg`, `dandiya_3.jpg`, `dandiya_4.jpg`)
- Alumni Meet, Speaker Talks, Robotics & Photowalk (`alumni_1.jpg`, `alumni_2.jpg`, `startup_talk.jpg`, `robotics_1.jpg`, `photo_walk.jpg`, `campus_crowd.jpg`)

---

## 6. Verification & Test Suite Status

| # | Test Scenario | Status | Notes |
|---|---|---|---|
| 1 | Sign-up & login (Student, Organizer, Faculty) | PASS | Hash verification + 3-card horizontal portal selector |
| 2 | Strict role permissions (UI + API 403) | PASS | `requireRole` enforced on every protected endpoint |
| 3 | Event creation & inline validation errors | PASS | Shared `validateEventInput` on client & server |
| 4 | Approval workflow & faculty comments | PASS | Hidden until approved; rejected shows faculty comment |
| 5 | Final remaining seat registration (`1 → 0`) | PASS | Verified on `Cloud Native & AI Lab` |
| 6 | Waitlist queue & auto-promotion on cancel | PASS | Transaction promotes #1 waitlisted + notification |
| 7 | Organizer check-in & duplicate/unpaid block | PASS | Stores `checked_in_at`; blocks unpaid & re-scans |
| 8 | Venue conflict detection & 3 free slots | PASS | Hard-blocks overlapping approved events |
| 9 | Event cloning into new draft | PASS | Copies settings, guests, sponsors & budget plan |
| 10 | Public share page `/e/<slug>` without login | PASS | Renders approved event + OG tags + QR + WhatsApp |
| 11 | Post-event PDF report generation | PASS | Exports attendance, variance, winners & AI summary |
| 12 | Light & dark mode toggle persistence | PASS | CSS variables + `localStorage` + system default |
| 13 | Sponsorship deliverables & overdue flags | PASS | Sponsor Pipeline board, overdue red alerts, budget sync |
| 14 | Hive Budget Planner math & variance colors | PASS | Verified via `node:test` unit suite (6/6 passing) |
| 15 | Horizontal 3-card portal & demo rows | PASS | Verified at 1440×900 in light and dark modes |
| 16 | Dandiya Night in Past Events only & real photos | PASS | `naturalWidth > 0` across all pages |
