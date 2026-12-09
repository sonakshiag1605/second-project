import React, { useState } from 'react';
import {
  ArrowUpRight,
  Award,
  CheckCircle2,
  Eye,
  EyeOff,
  GraduationCap,
  Hexagon,
  Moon,
  QrCode,
  ShieldCheck,
  Sparkles,
  Sun,
  UserCheck,
  Users,
  Zap,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import type { Role } from '../types';
import { WatermarkBackground } from '../components/WatermarkBackground';
import heroCampusImg from '../assets/images/regenerated_image_1796802889633.png';

const PORTALS: {
  role: Role;
  title: string;
  desc: string;
  cta: string;
  iconBg: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    role: 'student',
    title: 'Student',
    desc: 'Discover & register',
    cta: 'Enter Student Portal ↗',
    iconBg: 'bg-indigo-600 text-white',
    icon: GraduationCap,
  },
  {
    role: 'organizer',
    title: 'Club Organizer',
    desc: 'Create & manage events',
    cta: 'Enter Organizer Portal ↗',
    iconBg: 'bg-teal-600 text-white',
    icon: Users,
  },
  {
    role: 'faculty',
    title: 'Faculty Coordinator',
    desc: 'Review & approve',
    cta: 'Enter Faculty Portal ↗',
    iconBg: 'bg-amber-500 text-white',
    icon: Award,
  },
];

export function LoginPage() {
  const { theme, toggleTheme } = useTheme();
  const { login, demoLogin, signup, notify } = useAuth();

  const [selectedRole, setSelectedRole] = useState<Role>('student');
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Sign-up fields
  const [name, setName] = useState('');
  const [rollNumber, setRollNumber] = useState('');
  const [courseYear, setCourseYear] = useState('B.Tech CSE • 3rd Year');
  const [clubName, setClubName] = useState('Coding Club');

  const activePortal = PORTALS.find((p) => p.role === selectedRole)!;

  const handlePortalSelect = (r: Role) => {
    setSelectedRole(r);
    setErrorMsg('');
    if (r === 'faculty' && mode === 'signup') {
      setMode('signin');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setBusy(true);
    try {
      if (mode === 'signin') {
        await login(email, password, selectedRole);
      } else {
        if (selectedRole === 'faculty') {
          setErrorMsg('Faculty coordinator accounts are provisioned by university administration.');
          return;
        }
        await signup({
          role: selectedRole,
          name,
          email,
          password,
          roll_number: selectedRole === 'student' ? rollNumber : undefined,
          course_year: selectedRole === 'student' ? courseYear : undefined,
          club_name: selectedRole === 'organizer' ? clubName : undefined,
        });
      }
    } catch (err: any) {
      const msg = err.message || 'Authentication failed.';
      setErrorMsg(msg);
      notify(msg, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDemo = async (r: Role) => {
    setErrorMsg('');
    setSelectedRole(r);
    setBusy(true);
    try {
      await demoLogin(r);
    } catch (err: any) {
      setErrorMsg(err.message || 'Demo login failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative min-h-screen flex flex-col lg:flex-row overflow-x-hidden">
      <WatermarkBackground />

      {/* LEFT HERO PANEL (~55%) */}
      <section
        className="relative z-10 w-full lg:w-[55%] px-6 sm:px-10 lg:px-14 py-6 lg:py-10 flex flex-col justify-between"
        style={{ background: 'var(--bg-hero-left)' }}
      >
        <div>
          {/* 1. Logo Row + Theme Toggle */}
          <div className="flex items-center justify-between gap-4 mb-6 lg:mb-8">
            <div className="flex items-center gap-3">
              <div className="relative w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-600 via-violet-600 to-teal-500 flex items-center justify-center text-white shadow-md">
                <Hexagon className="w-6 h-6" />
                <Sparkles className="w-3 h-3 absolute top-1.5 right-1.5" />
              </div>
              <span className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                Event Hive
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-100 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                GLA
              </span>
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold border border-[var(--border-subtle)] bg-white/80 dark:bg-slate-900/75 text-slate-800 dark:text-slate-100 shadow-sm hover:scale-[1.02] transition-all"
            >
              {theme === 'light' ? (
                <>
                  <Moon className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Dark</span>
                </>
              ) : (
                <>
                  <Sun className="w-3.5 h-3.5 text-amber-400" />
                  <span>Light</span>
                </>
              )}
            </button>
          </div>

          {/* 2. Feature Pill */}
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/80 dark:bg-slate-900/70 border border-[var(--border-subtle)] text-xs font-semibold text-indigo-700 dark:text-indigo-300 shadow-xs mb-5">
            <Zap className="w-3.5 h-3.5 text-teal-500" />
            <span>Live Events • Smart Waitlists • Instant Check-in</span>
          </div>

          {/* 3. Giant Headline */}
          <h1 className="text-4xl sm:text-5xl xl:text-[54px] font-extrabold leading-[1.08] tracking-tight text-slate-900 dark:text-white max-w-2xl mb-4">
            Every campus event.{' '}
            <span className="whitespace-nowrap bg-gradient-to-r from-indigo-600 via-violet-600 to-teal-500 bg-clip-text text-transparent">
              One hive.
            </span>
          </h1>

          {/* 4. Description */}
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl mb-6 lg:mb-8">
            Event Hive connects students, club organizers and faculty coordinators: discover events, register in
            seconds, manage waitlists, sponsors, budgets and approvals from one place.
          </p>

          {/* 5 & 6. Large Rounded Image Card + Live Showcase Strip */}
          <div className="eh-card overflow-hidden max-w-2xl">
            <div className="relative aspect-[16/9] sm:aspect-[21/10] w-full overflow-hidden">
              <img
                src={heroCampusImg}
                alt="GLA University campus building and grounds"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-transparent" />
              <div className="absolute bottom-4 left-4 right-4 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-teal-300 mb-1">
                    CONNECTED CAMPUS ECOSYSTEM
                  </div>
                  <div className="text-lg sm:text-xl font-extrabold text-white">
                    Real-Time Event Discovery & Registration
                  </div>
                </div>
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/95 text-white shadow-sm whitespace-nowrap">
                  8 Seats Left • Live
                </span>
              </div>
            </div>

            <div className="p-4 flex flex-wrap items-center justify-between gap-3 bg-white/95 dark:bg-slate-900/90">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white font-extrabold text-sm flex items-center justify-center shrink-0">
                  TN
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white">
                    Tech Navya • Main Auditorium
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Fest • 3 Guests • 5 Sponsors
                  </div>
                </div>
              </div>
              <div className="text-xs sm:text-sm font-bold text-indigo-600 dark:text-indigo-400 whitespace-nowrap">
                Registered 92% • Waitlist Open
              </div>
            </div>
          </div>
        </div>

        {/* 7. Bottom Trust Row */}
        <div className="mt-6 lg:mt-8 pt-4 flex flex-wrap items-center gap-6 text-xs font-semibold text-slate-600 dark:text-slate-400">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span>Secure Login</span>
          </div>
          <div className="flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            <span>Live Seat Tracking</span>
          </div>
          <div className="flex items-center gap-2">
            <QrCode className="w-4 h-4 text-violet-600 dark:text-violet-400" />
            <span>QR Check-in</span>
          </div>
        </div>
      </section>

      {/* RIGHT SIGN-IN CARD (~45%) */}
      <section className="relative z-10 w-full lg:w-[45%] flex items-center justify-center p-6 sm:p-10 bg-white/80 dark:bg-[#1f2940]/92 backdrop-blur-sm">
        <div className="w-full max-w-[520px] eh-card p-6 sm:p-8">
          <div className="mb-6">
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              {mode === 'signin' ? 'Sign in to Event Hive' : 'Create your Event Hive account'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              Step 1: Choose your portal • Step 2: Launch workspace
            </p>
          </div>

          {/* THREE PORTAL SELECTOR CARDS IN ONE HORIZONTAL ROW */}
          <div className="overflow-x-auto pb-1 mb-6">
            <div
              className="grid grid-cols-3 gap-2.5 min-w-[330px]"
              role="radiogroup"
              aria-label="Choose your portal"
            >
              {PORTALS.map((p) => {
                const selected = selectedRole === p.role;
                const Icon = p.icon;
                return (
                  <button
                    key={p.role}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => handlePortalSelect(p.role)}
                    className={`relative text-left p-3 rounded-2xl border transition-all flex flex-col justify-between min-h-[108px] ${
                      selected
                        ? 'border-indigo-600 dark:border-indigo-400 bg-indigo-50/70 dark:bg-indigo-950/50 shadow-[0_0_0_3px_rgba(79,70,229,0.14)]'
                        : 'border-[var(--border-subtle)] bg-slate-50/60 dark:bg-slate-900/50 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-1">
                      <span className={`w-8 h-8 rounded-xl flex items-center justify-center ${p.iconBg} shadow-xs`}>
                        <Icon className="w-4 h-4" />
                      </span>
                      {selected && (
                        <CheckCircle2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                      )}
                    </div>
                    <div className="mt-2.5">
                      <div className="text-xs sm:text-[13px] font-bold text-slate-900 dark:text-white leading-tight">
                        {p.title}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                        {p.desc}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="mb-4 px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-300"
            >
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <>
                <div>
                  <label
                    htmlFor="eh-name"
                    className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5"
                  >
                    FULL NAME
                  </label>
                  <input
                    id="eh-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Aarav Sharma"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-slate-50/80 dark:bg-slate-900/80 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                {selectedRole === 'student' ? (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="eh-roll"
                        className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5"
                      >
                        GLA ROLL NUMBER
                      </label>
                      <input
                        id="eh-roll"
                        type="text"
                        required
                        value={rollNumber}
                        onChange={(e) => setRollNumber(e.target.value)}
                        placeholder="2315000842"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-slate-50/80 dark:bg-slate-900/80 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="eh-course"
                        className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5"
                      >
                        COURSE / YEAR
                      </label>
                      <input
                        id="eh-course"
                        type="text"
                        required
                        value={courseYear}
                        onChange={(e) => setCourseYear(e.target.value)}
                        placeholder="B.Tech CSE • 3rd Year"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-slate-50/80 dark:bg-slate-900/80 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                  </div>
                ) : (
                  <div>
                    <label
                      htmlFor="eh-club"
                      className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5"
                    >
                      CLUB NAME
                    </label>
                    <input
                      id="eh-club"
                      type="text"
                      required
                      value={clubName}
                      onChange={(e) => setClubName(e.target.value)}
                      placeholder="e.g. Coding Club"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-slate-50/80 dark:bg-slate-900/80 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                )}
              </>
            )}

            <div>
              <label
                htmlFor="eh-email"
                className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5"
              >
                COLLEGE OR PERSONAL EMAIL
              </label>
              <input
                id="eh-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@gla.ac.in"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-slate-50/80 dark:bg-slate-900/80 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label
                htmlFor="eh-password"
                className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5"
              >
                PASSWORD
              </label>
              <div className="relative">
                <input
                  id="eh-password"
                  type={showPw ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-[var(--border-subtle)] bg-slate-50/80 dark:bg-slate-900/80 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  aria-label={showPw ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full eh-gradient-btn rounded-xl py-3 px-4 font-bold text-sm flex items-center justify-center gap-2 shadow-md"
            >
              <span>
                {busy
                  ? 'Launching Workspace...'
                  : mode === 'signin'
                  ? activePortal.cta
                  : `Create ${activePortal.title} Account ↗`}
              </span>
            </button>
          </form>

          {/* Divider + Instant Demo Access */}
          <div className="my-6 flex items-center gap-3">
            <div className="h-px flex-1 bg-[var(--border-subtle)]" />
            <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500 whitespace-nowrap">
              INSTANT ONE-CLICK LIVE DEMO ACCESS
            </span>
            <div className="h-px flex-1 bg-[var(--border-subtle)]" />
          </div>

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => handleDemo('student')}
              className="px-2 sm:px-2.5 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-white dark:bg-slate-900/70 hover:border-indigo-400 hover:bg-indigo-50/60 dark:hover:bg-indigo-950/40 text-[11px] sm:text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center justify-center gap-1.5 transition-all whitespace-nowrap"
            >
              <GraduationCap className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <span>Demo Student</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => handleDemo('organizer')}
              className="px-2 sm:px-2.5 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-white dark:bg-slate-900/70 hover:border-teal-400 hover:bg-teal-50/60 dark:hover:bg-teal-950/40 text-[11px] sm:text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center justify-center gap-1.5 transition-all whitespace-nowrap"
            >
              <Users className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
              <span>Demo Organizer</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => handleDemo('faculty')}
              className="px-2 sm:px-2.5 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-white dark:bg-slate-900/70 hover:border-amber-400 hover:bg-amber-50/60 dark:hover:bg-amber-950/40 text-[11px] sm:text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center justify-center gap-1.5 transition-all whitespace-nowrap"
            >
              <Award className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400 shrink-0" />
              <span>Demo Faculty</span>
            </button>
          </div>

          {/* Footer Sign Up link (hidden for Faculty) */}
          {selectedRole !== 'faculty' && (
            <div className="mt-6 text-center text-xs text-slate-500 dark:text-slate-400">
              {mode === 'signin' ? (
                <>
                  New to Event Hive?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setMode('signup');
                      setErrorMsg('');
                    }}
                    className="font-bold text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-0.5"
                  >
                    Create free account <ArrowUpRight className="w-3 h-3" />
                  </button>
                </>
              ) : (
                <>
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setMode('signin');
                      setErrorMsg('');
                    }}
                    className="font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    Back to Sign in
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
