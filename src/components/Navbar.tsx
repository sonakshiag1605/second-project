import React, { useEffect, useState } from 'react';
import { Bell, CheckCheck, Hexagon, LogOut, Menu, Moon, Sparkles, Sun, X } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import type { NotificationItem, Role } from '../types';
import { apiFetch } from '../utils/api';

export interface NavTab {
  key: string;
  label: string;
}

export const ROLE_TABS: Record<Role, NavTab[]> = {
  student: [
    { key: 'events', label: 'Events' },
    { key: 'past', label: 'Past Events' },
    { key: 'calendar', label: 'Calendar' },
    { key: 'registrations', label: 'My Registrations' },
    { key: 'attended', label: 'Attended & Certificates' },
    { key: 'profile', label: 'Profile' },
  ],
  organizer: [
    { key: 'dashboard', label: 'Dashboard' },
    { key: 'my-events', label: 'My Events' },
    { key: 'create', label: 'Create Event' },
    { key: 'clone', label: 'Clone Event' },
    { key: 'budget', label: 'Budget Planner' },
    { key: 'sponsors', label: 'Sponsors' },
    { key: 'guests-winners', label: 'Guests & Winners' },
    { key: 'past', label: 'Past Events' },
    { key: 'checkin', label: 'Check-in' },
    { key: 'reports', label: 'Reports' },
    { key: 'club-performance', label: 'Club Analytics' },
    { key: 'calendar', label: 'Calendar' },
  ],
  faculty: [
    { key: 'queue', label: 'Approval Queue' },
    { key: 'all-events', label: 'All Events' },
    { key: 'club-performance', label: 'Club Performance' },
    { key: 'calendar', label: 'Calendar' },
  ],
};

export function Navbar({
  activeTab,
  onSelectTab,
}: {
  activeTab: string;
  onSelectTab: (tab: string) => void;
}) {
  const { theme, toggleTheme } = useTheme();
  const { user, logout } = useAuth();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const loadNotifications = () => {
    apiFetch<{ notifications: NotificationItem[] }>('/api/notifications')
      .then((res) => setNotifications(res.notifications))
      .catch(() => {});
  };

  useEffect(() => {
    loadNotifications();
  }, [activeTab]);

  if (!user) return null;
  const tabs = ROLE_TABS[user.role];
  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const markAllRead = async () => {
    await apiFetch('/api/notifications/read-all', { method: 'POST' }).catch(() => {});
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
  };

  const initials = user.name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-white/85 dark:bg-[#212b44]/90 backdrop-blur-md">
      <div className="max-w-[1440px] mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-4">
        {/* Brand */}
        <button
          type="button"
          onClick={() => onSelectTab(tabs[0].key)}
          className="flex items-center gap-2 sm:gap-2.5 shrink-0 text-left focus:outline-none"
        >
          <span className="relative w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-br from-indigo-600 via-violet-600 to-teal-500 flex items-center justify-center text-white shadow-sm">
            <Hexagon className="w-4 h-4 sm:w-5 sm:h-5" />
            <Sparkles className="w-2.5 h-2.5 absolute top-1.5 right-1.5" />
          </span>
          <span className="font-extrabold text-base sm:text-lg tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
            Event Hive
          </span>
          <span className="hidden sm:inline-block px-2 py-0.5 text-[11px] font-bold rounded-full bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 whitespace-nowrap">
            GLA
          </span>
        </button>

        {/* Inline Desktop Nav Links (for <= 7 tabs, e.g. Student & Faculty) */}
        {tabs.length <= 7 && (
          <nav
            aria-label="Portal Navigation"
            className="hidden lg:flex items-center gap-1 py-1"
          >
            {tabs.map((t) => {
              const active = activeTab === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => onSelectTab(t.key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </nav>
        )}

        {/* Right Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-semibold border border-[var(--border-subtle)] bg-slate-100/80 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
          >
            {theme === 'light' ? (
              <>
                <Moon className="w-3.5 h-3.5 text-indigo-600" />
                <span className="hidden sm:inline">Dark</span>
              </>
            ) : (
              <>
                <Sun className="w-3.5 h-3.5 text-amber-400" />
                <span className="hidden sm:inline">Light</span>
              </>
            )}
          </button>

          {/* Notifications */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setNotifOpen((v) => !v);
                setProfileOpen(false);
              }}
              aria-label="Notifications"
              className="relative w-8 h-8 sm:w-9 sm:h-9 rounded-full border border-[var(--border-subtle)] bg-white dark:bg-slate-900 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 mt-2 w-80 sm:w-96 eh-card p-3 z-50">
                <div className="flex items-center justify-between pb-2 mb-2 border-b border-[var(--border-subtle)]">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Notifications ({unreadCount} unread)
                  </span>
                  <button
                    type="button"
                    onClick={markAllRead}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    <CheckCheck className="w-3.5 h-3.5" /> Mark all read
                  </button>
                </div>
                <div className="max-h-72 overflow-y-auto space-y-2">
                  {notifications.length === 0 ? (
                    <p className="text-xs text-slate-500 py-4 text-center">No notifications yet.</p>
                  ) : (
                    notifications.map((n) => (
                      <div
                        key={n.id}
                        className={`p-2.5 rounded-xl border text-xs ${
                          n.is_read
                            ? 'border-transparent bg-slate-50/70 dark:bg-slate-800/40 text-slate-600 dark:text-slate-400'
                            : 'border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/60 dark:bg-indigo-950/40 text-slate-800 dark:text-slate-100'
                        }`}
                      >
                        <div className="font-bold">{n.title}</div>
                        <div className="mt-0.5 leading-relaxed opacity-90">{n.message}</div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Profile Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setProfileOpen((v) => !v);
                setNotifOpen(false);
              }}
              aria-label="Account menu"
              className="flex items-center gap-2 p-1 sm:pl-1.5 sm:pr-3 sm:py-1 rounded-full border border-[var(--border-subtle)] bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <span className="w-7 h-7 rounded-full bg-gradient-to-br from-indigo-600 to-teal-500 text-white text-xs font-bold flex items-center justify-center">
                {initials}
              </span>
              <span className="hidden sm:inline text-xs font-semibold text-slate-800 dark:text-slate-100 max-w-[120px] truncate">
                {user.name}
              </span>
            </button>

            {profileOpen && (
              <div className="absolute right-0 mt-2 w-60 eh-card p-3 z-50">
                <div className="pb-2.5 mb-2.5 border-b border-[var(--border-subtle)]">
                  <div className="text-sm font-bold text-slate-900 dark:text-white">{user.name}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">{user.email}</div>
                  <div className="mt-1 inline-block px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300">
                    {user.role === 'organizer'
                      ? `${user.club_name} Organizer`
                      : user.role === 'faculty'
                      ? 'Faculty Coordinator'
                      : 'Student'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={logout}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                  Sign out
                </button>
              </div>
            )}
          </div>

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className="md:hidden w-8 h-8 rounded-xl border border-[var(--border-subtle)] flex items-center justify-center text-slate-700 dark:text-slate-200"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Full-Width Secondary Workspace Nav (always visible on md+ for >7 tabs like Organizer, or on tablet for <=7 tabs, or when mobile menu open) */}
      <div
        className={`border-t border-[var(--border-subtle)] px-3 sm:px-6 py-2 ${
          tabs.length > 7
            ? mobileMenuOpen
              ? 'block'
              : 'hidden md:block'
            : mobileMenuOpen
            ? 'block lg:hidden'
            : 'hidden md:block lg:hidden'
        }`}
      >
        <nav
          aria-label={tabs.length > 7 ? 'Portal Navigation' : 'Tablet Navigation'}
          className="max-w-[1440px] mx-auto flex flex-wrap items-center gap-1"
        >
          {tabs.map((t) => {
            const active = activeTab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => {
                  onSelectTab(t.key);
                  setMobileMenuOpen(false);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
