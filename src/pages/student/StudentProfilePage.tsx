import React from 'react';
import { Award, GraduationCap, Mail, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export function StudentProfilePage() {
  const { user } = useAuth();
  if (!user) return null;

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">Student Profile</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">GLA University verified campus identity</p>
      </div>

      <div className="eh-card p-6 space-y-5">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-indigo-600 to-teal-500 text-white text-xl font-extrabold flex items-center justify-center">
            {user.name
              .split(' ')
              .map((p) => p[0])
              .join('')
              .slice(0, 2)}
          </div>
          <div>
            <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">{user.name}</h2>
            <div className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
              {user.course_year || 'GLA University Student'}
            </div>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex items-center gap-2.5">
            <Mail className="w-4 h-4 text-indigo-500" />
            <div>
              <div className="text-slate-500 dark:text-slate-400">Email</div>
              <div className="font-bold text-slate-900 dark:text-white">{user.email}</div>
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex items-center gap-2.5">
            <GraduationCap className="w-4 h-4 text-teal-500" />
            <div>
              <div className="text-slate-500 dark:text-slate-400">GLA Roll Number</div>
              <div className="font-mono-tabular font-bold text-slate-900 dark:text-white">
                {user.roll_number || '2315000842'}
              </div>
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex items-center gap-2.5">
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
            <div>
              <div className="text-slate-500 dark:text-slate-400">Portal Role</div>
              <div className="font-bold text-slate-900 dark:text-white capitalize">{user.role}</div>
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex items-center gap-2.5">
            <Award className="w-4 h-4 text-amber-500" />
            <div>
              <div className="text-slate-500 dark:text-slate-400">Department</div>
              <div className="font-bold text-slate-900 dark:text-white">{user.department || 'Computer Science'}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
