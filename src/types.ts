export type Role = 'student' | 'organizer' | 'faculty';

export type EventStatus = 'draft' | 'pending_approval' | 'approved' | 'rejected';

export type EventCategory =
  | 'Tech Fest'
  | 'Hackathon'
  | 'Cultural'
  | 'Robotics'
  | 'Workshop'
  | 'Entrepreneurship'
  | 'Photography'
  | 'Alumni Meet';

export type BudgetCategory =
  | 'Venue & Permissions'
  | 'Stage, Sound & Lights'
  | 'Decoration'
  | 'Food & Refreshments'
  | 'Printing & Banners'
  | 'Prizes & Trophies'
  | 'Certificates & Goodies'
  | 'Guest Honorarium & Travel'
  | 'Marketing & Social Media'
  | 'Security & Volunteers'
  | 'Equipment & Tech'
  | 'Photography & Videography'
  | 'Miscellaneous';

export interface User {
  id: number;
  name: string;
  email: string;
  role: Role;
  roll_number?: string | null;
  course_year?: string | null;
  club_name?: string | null;
  department?: string | null;
}

export interface Guest {
  id: number;
  event_id: number;
  name: string;
  designation: string;
  organization: string;
  photo_url?: string | null;
  bio: string;
  type: 'chief guest' | 'speaker' | 'judge' | 'performer';
}

export interface Winner {
  id: number;
  event_id: number;
  position: '1st' | '2nd' | '3rd' | 'special';
  team_or_person_name: string;
  project_or_title: string;
  prize: string;
}

export interface GalleryItem {
  id: number;
  event_id: number;
  image_url: string;
  caption: string;
}

export type SponsorTier = 'Title' | 'Platinum' | 'Gold' | 'Silver' | 'In-kind';
export type SponsorshipStatus = 'Prospect' | 'Contacted' | 'Negotiating' | 'Confirmed' | 'Received' | 'Declined';

export interface Sponsor {
  id: number;
  club: string;
  name: string;
  logo_url?: string | null;
  industry: string;
  contact_person: string;
  email: string;
  phone: string;
  website: string;
  tier: SponsorTier;
  notes: string;
}

export interface Deliverable {
  id: number;
  sponsorship_id: number;
  description: string;
  due_date: string;
  status: 'Pending' | 'In progress' | 'Done';
  proof_image_url?: string | null;
  is_overdue?: boolean;
}

export interface Sponsorship {
  id: number;
  event_id: number;
  sponsor_id: number;
  sponsor_name?: string;
  sponsor_tier?: SponsorTier;
  sponsor_industry?: string;
  event_title?: string;
  type: 'cash' | 'in-kind' | 'service';
  amount: number;
  status: SponsorshipStatus;
  promised_on?: string | null;
  received_on?: string | null;
  deliverables?: Deliverable[];
}

export interface Expense {
  id: number;
  event_id: number;
  category: string;
  description: string;
  amount: number;
  paid_on: string;
}

export interface BudgetItem {
  id?: number;
  budget_id?: number;
  category: BudgetCategory;
  description: string;
  quantity: number;
  unit_cost: number;
  actual_cost: number;
  faculty_comment?: string | null;
}

export interface BudgetPlan {
  id: number;
  event_id: number;
  event_title?: string;
  event_type: string;
  scenario: 'pessimistic' | 'expected' | 'optimistic';
  contingency_pct: number;
  gst_enabled: boolean;
  expected_attendees: number;
  ticket_price: number;
  expected_sponsorship: number;
  confirmed_sponsorship?: number;
  event_fee?: number;
  event_capacity?: number;
  faculty_approved: boolean;
  faculty_comment?: string | null;
  items: BudgetItem[];
}

export interface FeedbackItem {
  id: number;
  event_id: number;
  user_id: number;
  user_name?: string;
  rating: number;
  comment: string;
  created_at: string;
}

export interface Registration {
  id: number;
  event_id: number;
  user_id: number;
  user_name?: string;
  user_email?: string;
  roll_number?: string | null;
  course_year?: string | null;
  status: 'confirmed' | 'waitlisted' | 'cancelled' | 'held';
  waitlist_position?: number | null;
  payment_status: 'free' | 'pending' | 'paid' | 'failed';
  payment_method?: string | null;
  hold_expires_at?: string | null;
  ticket_code: string;
  checked_in_at?: string | null;
  created_at: string;
  event_title?: string;
  event_slug?: string;
  event_venue?: string;
  event_start_time?: string;
  event_end_time?: string;
  event_cover?: string;
  event_fee?: number;
  event_club?: string;
}

export interface EventRecord {
  id: number;
  slug: string;
  title: string;
  description: string;
  category: EventCategory;
  club: string;
  organizer_id: number;
  organizer_name?: string;
  venue: string;
  start_time: string;
  end_time: string;
  registration_deadline: string;
  capacity: number;
  fee: number;
  cover_image: string;
  status: EventStatus;
  is_major: boolean;
  faculty_comment?: string | null;
  confirmed_count: number;
  waitlisted_count: number;
  checked_in_count: number;
  seats_remaining: number;
  is_past: boolean;
  budget_total?: number;
  my_registration?: Registration | null;
  guests?: Guest[];
  winners?: Winner[];
  gallery?: GalleryItem[];
  sponsorships?: Sponsorship[];
  expenses?: Expense[];
  feedback?: FeedbackItem[];
  budget?: BudgetPlan | null;
  conflicts?: ConflictInfo[];
}

export interface ConflictInfo {
  severity: 'block' | 'warn';
  reason: string;
  conflicting_event_id: number;
  conflicting_event_title: string;
  conflicting_venue: string;
  conflicting_start: string;
  conflicting_end: string;
}

export interface NotificationItem {
  id: number;
  user_id: number;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
  is_read: boolean;
  created_at: string;
}

export interface ClubMetric {
  club: string;
  events_held: number;
  upcoming_events: number;
  total_registrations: number;
  total_attended: number;
  attendance_rate: number;
  avg_rating: number;
  feedback_count: number;
  sponsorship_raised: number;
  ticket_revenue: number;
  total_planned_budget: number;
  total_actual_spend: number;
  budget_accuracy_pct: number;
}
