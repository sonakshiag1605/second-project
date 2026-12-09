import React, { useEffect, useState } from 'react';
import { Plus, Trash2, Trophy, UserPlus } from 'lucide-react';
import type { EventRecord, Guest, Winner } from '../../types';
import { apiFetch } from '../../utils/api';
import { useAuth } from '../../context/AuthContext';

export function GuestsWinnersPage({ events }: { events: EventRecord[] }) {
  const { user, notify } = useAuth();
  const myEvents = events.filter((e) => e.club === user?.club_name || e.organizer_id === user?.id);
  const [selectedId, setSelectedId] = useState<number>(myEvents[0]?.id || events[0]?.id || 0);
  const [detail, setDetail] = useState<EventRecord | null>(null);

  const [gName, setGName] = useState('');
  const [gDesig, setGDesig] = useState('');
  const [gOrg, setGOrg] = useState('');
  const [gBio, setGBio] = useState('');
  const [gType, setGType] = useState<Guest['type']>('speaker');

  const [wPos, setWPos] = useState<Winner['position']>('1st');
  const [wTeam, setWTeam] = useState('');
  const [wProject, setWProject] = useState('');
  const [wPrize, setWPrize] = useState('');

  const loadDetail = (id: number) => {
    if (!id) return;
    apiFetch<{ event: EventRecord }>(`/api/events/${id}`)
      .then((res) => setDetail(res.event))
      .catch(() => {});
  };

  useEffect(() => {
    if (!selectedId && myEvents.length > 0) setSelectedId(myEvents[0].id);
  }, [myEvents.length]);

  useEffect(() => {
    if (selectedId) loadDetail(selectedId);
  }, [selectedId]);

  const addGuest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    await apiFetch(`/api/events/${detail.id}/guests`, {
      method: 'POST',
      body: JSON.stringify({ name: gName, designation: gDesig, organization: gOrg, bio: gBio, type: gType }),
    });
    setGName('');
    setGDesig('');
    setGOrg('');
    setGBio('');
    notify('Guest added.', 'success');
    loadDetail(detail.id);
  };

  const addWinner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    await apiFetch(`/api/events/${detail.id}/winners`, {
      method: 'POST',
      body: JSON.stringify({ position: wPos, team_or_person_name: wTeam, project_or_title: wProject, prize: wPrize }),
    });
    setWTeam('');
    setWProject('');
    setWPrize('');
    notify('Winner added.', 'success');
    loadDetail(detail.id);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
            Guests, Speakers & Winners
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Manage chief guests, judges, performers, and competition podiums (sample data)
          </p>
        </div>

        <select
          aria-label="Select event"
          value={selectedId}
          onChange={(e) => setSelectedId(Number(e.target.value))}
          className="px-3.5 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-white dark:bg-slate-900 text-xs font-bold"
        >
          {myEvents.map((e) => (
            <option key={e.id} value={e.id}>
              {e.title} ({e.is_past ? 'Past' : 'Upcoming'})
            </option>
          ))}
        </select>
      </div>

      {detail && (
        <div className="grid lg:grid-cols-2 gap-6">
          {/* Guests */}
          <div className="eh-card p-5 space-y-4">
            <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
              <UserPlus className="w-4 h-4 text-indigo-600" /> Guests & Speakers ({detail.guests?.length || 0})
            </div>
            <div className="space-y-2.5">
              {(detail.guests || []).map((g) => (
                <div key={g.id} className="flex items-center justify-between gap-2 p-3 rounded-xl border border-[var(--border-subtle)]">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-full bg-indigo-600 text-white text-xs font-bold flex items-center justify-center">
                      {g.name.split(' ').map((x) => x[0]).join('').slice(0, 2)}
                    </div>
                    <div>
                      <div className="text-xs font-extrabold text-slate-900 dark:text-white">{g.name}</div>
                      <div className="text-[11px] text-slate-500">
                        {g.designation} · {g.organization} · {g.type}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiFetch(`/api/guests/${g.id}`, { method: 'DELETE' });
                      loadDetail(detail.id);
                    }}
                    aria-label={`Delete guest ${g.name}`}
                    className="text-rose-500 hover:text-rose-700"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
            <form onSubmit={addGuest} className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
              <div className="grid grid-cols-2 gap-2">
                <input
                  required
                  value={gName}
                  onChange={(e) => setGName(e.target.value)}
                  placeholder="Guest Name"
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
              </div>
              <input
                value={gBio}
                onChange={(e) => setGBio(e.target.value)}
                placeholder="Short bio"
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 text-xs"
              />
              <button type="submit" className="eh-gradient-btn w-full py-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1">
                <Plus className="w-3.5 h-3.5" /> Add Guest
              </button>
            </form>
          </div>

          {/* Winners */}
          <div className="eh-card p-5 space-y-4">
            <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
              <Trophy className="w-4 h-4 text-amber-500" /> Winners & Honours ({detail.winners?.length || 0})
            </div>
            <div className="space-y-2.5">
              {(detail.winners || []).map((w) => (
                <div key={w.id} className="flex items-center justify-between gap-2 p-3 rounded-xl border border-[var(--border-subtle)]">
                  <div>
                    <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                      [{w.position.toUpperCase()}] {w.team_or_person_name}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {w.project_or_title} · {w.prize}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiFetch(`/api/winners/${w.id}`, { method: 'DELETE' });
                      loadDetail(detail.id);
                    }}
                    aria-label={`Delete winner ${w.team_or_person_name}`}
                    className="text-rose-500 hover:text-rose-700"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
            <form onSubmit={addWinner} className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={wPos}
                  onChange={(e) => setWPos(e.target.value as Winner['position'])}
                  className="px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 text-xs"
                >
                  <option value="1st">1st Place</option>
                  <option value="2nd">2nd Place</option>
                  <option value="3rd">3rd Place</option>
                  <option value="special">Special Award / Honour</option>
                </select>
                <input
                  required
                  value={wTeam}
                  onChange={(e) => setWTeam(e.target.value)}
                  placeholder="Team / Winner Name"
                  className="px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 text-xs"
                />
                <input
                  required
                  value={wProject}
                  onChange={(e) => setWProject(e.target.value)}
                  placeholder="Project / Award Title"
                  className="px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 text-xs"
                />
                <input
                  value={wPrize}
                  onChange={(e) => setWPrize(e.target.value)}
                  placeholder="Prize"
                  className="px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900 text-xs"
                />
              </div>
              <button type="submit" className="eh-gradient-btn w-full py-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1">
                <Plus className="w-3.5 h-3.5" /> Add Winner / Honour
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
