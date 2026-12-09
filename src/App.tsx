import React, { useCallback, useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { WatermarkBackground } from './components/WatermarkBackground';
import { Navbar, ROLE_TABS } from './components/Navbar';
import { LoginPage } from './pages/LoginPage';
import { PublicEventPage } from './pages/PublicEventPage';
import { StudentEventsPage } from './pages/student/StudentEventsPage';
import { StudentRegistrationsPage } from './pages/student/StudentRegistrationsPage';
import { StudentAttendedPage } from './pages/student/StudentAttendedPage';
import { StudentProfilePage } from './pages/student/StudentProfilePage';
import { PastEventsPage } from './pages/shared/PastEventsPage';
import { CalendarPage } from './pages/shared/CalendarPage';
import { ClubPerformancePage } from './pages/shared/ClubPerformancePage';
import { EventDetailsModal } from './pages/shared/EventDetailsModal';
import { OrganizerDashboardPage } from './pages/organizer/OrganizerDashboardPage';
import { OrganizerEventsPage } from './pages/organizer/OrganizerEventsPage';
import { BudgetPlannerPage } from './pages/organizer/BudgetPlannerPage';
import { SponsorsPage } from './pages/organizer/SponsorsPage';
import { CheckInPage } from './pages/organizer/CheckInPage';
import { ReportsPage } from './pages/organizer/ReportsPage';
import { GuestsWinnersPage } from './pages/organizer/GuestsWinnersPage';
import { FacultyQueuePage } from './pages/faculty/FacultyQueuePage';
import { FacultyAllEventsPage } from './pages/faculty/FacultyAllEventsPage';
import type { EventRecord } from './types';
import { apiFetch } from './utils/api';

function EventHiveShell() {
  const { user, loading: authLoading, notify } = useAuth();
  const [publicSlug, setPublicSlug] = useState<string | null>(() => {
    const m = window.location.pathname.match(/^\/e\/([^/]+)/);
    return m ? decodeURIComponent(m[1]) : null;
  });

  const [activeTab, setActiveTab] = useState<string>('events');
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [eventsLoading, setEventsLoading] = useState(false);
  const [selectedEventId, setSelectedEventId] = useState<number | null>(null);
  const [editingEvent, setEditingEvent] = useState<EventRecord | null>(null);

  const loadEvents = useCallback(() => {
    if (!user) return;
    setEventsLoading(true);
    apiFetch<{ events: EventRecord[] }>('/api/events')
      .then((res) => setEvents(res.events))
      .catch(() => {})
      .finally(() => setEventsLoading(false));
  }, [user]);

  useEffect(() => {
    if (user) {
      const defaultTab = ROLE_TABS[user.role][0].key;
      setActiveTab((curr) =>
        ROLE_TABS[user.role].some((t) => t.key === curr) ? curr : defaultTab
      );
      loadEvents();
    }
  }, [user, loadEvents]);

  useEffect(() => {
    const handler = (e: Event) => {
      const ev = (e as CustomEvent<EventRecord>).detail;
      if (user?.role === 'organizer') {
        setEditingEvent(ev);
        setActiveTab('create');
      }
    };
    window.addEventListener('eh-edit-event', handler);
    return () => window.removeEventListener('eh-edit-event', handler);
  }, [user]);

  const handleCloneAndEdit = async (ev: EventRecord) => {
    try {
      const res = await apiFetch<{ event: EventRecord }>(`/api/events/${ev.id}/clone`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setEvents((prev) => [res.event, ...prev.filter((e) => e.id !== res.event.id)]);
      loadEvents();
      setEditingEvent(res.event);
      setActiveTab('create');
      notify(`Cloned "${ev.title}" as Draft "${res.event.title}"! Set dates when ready to submit.`, 'success');
    } catch (err: any) {
      notify(err?.message || 'Could not clone event.', 'error');
    }
  };

  // Handle /e/:slug public share route without requiring login
  if (publicSlug) {
    return (
      <PublicEventPage
        slug={publicSlug}
        onGoLogin={() => {
          window.history.pushState({}, '', '/');
          setPublicSlug(null);
        }}
      />
    );
  }

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="eh-card p-8 text-sm font-bold text-slate-600 dark:text-slate-300 animate-pulse">
          Loading Event Hive...
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  // Enforce role permissions on activeTab
  const allowedKeys = ROLE_TABS[user.role].map((t) => t.key);
  const safeTab = allowedKeys.includes(activeTab) ? activeTab : allowedKeys[0];

  const handleSelectTab = (tab: string) => {
    if (!allowedKeys.includes(tab)) return;
    if (tab !== 'create') setEditingEvent(null);
    setActiveTab(tab);
  };

  return (
    <div className="relative min-h-screen flex flex-col">
      <WatermarkBackground />
      <Navbar activeTab={safeTab} onSelectTab={handleSelectTab} />

      <main className="relative z-10 flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-7">
        {/* STUDENT PORTAL */}
        {user.role === 'student' && (
          <>
            {safeTab === 'events' && (
              <StudentEventsPage
                events={events}
                loading={eventsLoading}
                onSelectEvent={(id) => setSelectedEventId(id)}
              />
            )}
            {safeTab === 'past' && <PastEventsPage events={events} />}
            {safeTab === 'calendar' && (
              <CalendarPage
                events={events.filter((e) => e.status === 'approved')}
                onSelectEvent={(id) => setSelectedEventId(id)}
              />
            )}
            {safeTab === 'registrations' && (
              <StudentRegistrationsPage onRefreshEvents={loadEvents} />
            )}
            {safeTab === 'attended' && <StudentAttendedPage events={events} />}
            {safeTab === 'profile' && <StudentProfilePage />}
          </>
        )}

        {/* ORGANIZER PORTAL */}
        {user.role === 'organizer' && (
          <>
            {safeTab === 'dashboard' && (
              <OrganizerDashboardPage
                events={events}
                onNavigate={handleSelectTab}
                onSelectEvent={(id) => setSelectedEventId(id)}
                onEditEvent={(ev) => {
                  setEditingEvent(ev);
                  setActiveTab('create');
                }}
                onCloneEvent={handleCloneAndEdit}
              />
            )}
            {(safeTab === 'my-events' || safeTab === 'create' || safeTab === 'clone') && (
              <OrganizerEventsPage
                mode={safeTab === 'create' ? 'create' : safeTab === 'clone' ? 'clone' : 'list'}
                events={events}
                editingEvent={editingEvent}
                onClearEditing={() => {
                  setEditingEvent(null);
                  setActiveTab('my-events');
                }}
                onSaved={() => {
                  loadEvents();
                  setActiveTab('my-events');
                }}
                onSelectEvent={(id) => setSelectedEventId(id)}
                onCloneEvent={handleCloneAndEdit}
              />
            )}
            {safeTab === 'budget' && <BudgetPlannerPage />}
            {safeTab === 'sponsors' && <SponsorsPage events={events} />}
            {safeTab === 'guests-winners' && <GuestsWinnersPage events={events} />}
            {safeTab === 'past' && <PastEventsPage events={events} />}
            {safeTab === 'checkin' && <CheckInPage events={events} />}
            {safeTab === 'reports' && <ReportsPage events={events} />}
            {safeTab === 'club-performance' && <ClubPerformancePage />}
            {safeTab === 'calendar' && (
              <CalendarPage events={events} onSelectEvent={(id) => setSelectedEventId(id)} />
            )}
          </>
        )}

        {/* FACULTY PORTAL */}
        {user.role === 'faculty' && (
          <>
            {safeTab === 'queue' && (
              <FacultyQueuePage events={events} onReviewed={loadEvents} />
            )}
            {safeTab === 'all-events' && (
              <FacultyAllEventsPage
                events={events}
                onSelectEvent={(id) => setSelectedEventId(id)}
              />
            )}
            {safeTab === 'club-performance' && <ClubPerformancePage />}
            {safeTab === 'calendar' && (
              <CalendarPage events={events} onSelectEvent={(id) => setSelectedEventId(id)} />
            )}
          </>
        )}
      </main>

      {selectedEventId !== null && (
        <EventDetailsModal
          eventId={selectedEventId}
          onClose={() => setSelectedEventId(null)}
          onUpdated={loadEvents}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <EventHiveShell />
      </AuthProvider>
    </ThemeProvider>
  );
}
