import React, { useState, useEffect } from 'react';
import { db } from '../firebase';
import { collection, query, orderBy, limit, onSnapshot, where, getDocs } from 'firebase/firestore';
import { Attendance, Student } from '../types';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { Activity, Clock, Users, CheckCircle, Search, Calendar as CalendarIcon } from 'lucide-react';
import { formatTime, formatDate } from '../lib/utils';

export default function Dashboard() {
  const [recentLogs, setRecentLogs] = useState<Attendance[]>([]);
  const [totalStudents, setTotalStudents] = useState(0);
  const [presentToday, setPresentToday] = useState(0);
  const [statsData, setStatsData] = useState<any[]>([]);

  useEffect(() => {
    // 1. Fetch Total Students
    const studentUnsub = onSnapshot(collection(db, 'students'), (snap) => {
      setTotalStudents(snap.size);
    });

    // 2. Fetch Recent Attendance (Last 50)
    const q = query(collection(db, 'attendance'), orderBy('timestamp', 'desc'), limit(50));
    const attendanceUnsub = onSnapshot(q, (snap) => {
      const logs = snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Attendance));
      setRecentLogs(logs);

      // 3. Calc Present Today
      const today = new Date().toISOString().split('T')[0];
      setPresentToday(logs.filter(l => l.dateKey === today).length);

      // 4. Generate Chart Data (Last 7 days)
      const last7Days = Array.from({ length: 7 }, (_, i) => {
        const d = new Date();
        d.setDate(d.getDate() - i);
        return d.toISOString().split('T')[0];
      }).reverse();

      const counts = last7Days.map(date => ({
        date: date.split('-').slice(1).join('/'),
        fullDate: date,
        count: logs.filter(l => l.dateKey === date).length
      }));
      setStatsData(counts);
    });

    return () => {
      studentUnsub();
      attendanceUnsub();
    };
  }, []);

  return (
    <div className="p-8 space-y-8 animate-in fade-in duration-500">
      <div className="flex justify-between items-end">
        <div>
          <h2 className="text-sm font-bold uppercase tracking-widest text-accent-primary mb-1">System Overview</h2>
          <h1 className="text-3xl font-bold tracking-tight">Analytics <span className="font-light opacity-50">Pulse</span></h1>
        </div>
        <div className="text-right">
          <p className="text-[10px] font-mono text-text-muted uppercase tracking-widest">{formatDate(new Date())}</p>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-sidebar-bg border border-border-color p-6 rounded-2xl relative overflow-hidden group hover:border-accent-primary/50 transition-colors">
          <div className="absolute top-0 left-0 w-1 h-full bg-accent-primary" />
          <div className="flex flex-col gap-1">
            <span className="text-[10px] font-bold text-text-muted uppercase tracking-widest">Enrollment</span>
            <span className="text-4xl font-bold text-text-main">{totalStudents}</span>
            <span className="text-[10px] text-accent-primary font-mono mt-2 flex items-center gap-1">
              <Users className="w-3 h-3" /> Database Records
            </span>
          </div>
        </div>

        <div className="bg-sidebar-bg border border-border-color p-6 rounded-2xl relative overflow-hidden group hover:border-accent-success/50 transition-colors">
          <div className="absolute top-0 left-0 w-1 h-full bg-accent-success" />
          <div className="flex flex-col gap-1">
            <span className="text-[10px] font-bold text-text-muted uppercase tracking-widest">Today's Present</span>
            <span className="text-4xl font-bold text-accent-success">{presentToday}</span>
            <span className="text-[10px] text-accent-success/60 font-mono mt-2 flex items-center gap-1">
              <CheckCircle className="w-3 h-3" /> Live Verification
            </span>
          </div>
        </div>

        <div className="bg-sidebar-bg border border-border-color p-6 rounded-2xl relative overflow-hidden group hover:border-accent-warning/50 transition-colors">
          <div className="absolute top-0 left-0 w-1 h-full bg-accent-warning" />
          <div className="flex flex-col gap-1">
            <span className="text-[10px] font-bold text-text-muted uppercase tracking-widest">Attendance Rate</span>
            <span className="text-4xl font-bold text-text-main">
              {totalStudents > 0 ? Math.round((presentToday / totalStudents) * 100) : 0}%
            </span>
            <span className="text-[10px] text-text-muted font-mono mt-2">Daily Quota Fulfilled</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Chart */}
        <div className="lg:col-span-2 bg-sidebar-bg border border-border-color p-8 rounded-2xl">
          <div className="flex justify-between items-center mb-10">
            <h3 className="text-xs font-bold uppercase tracking-widest text-text-muted">7-Day Attendance Trend</h3>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-sm bg-accent-primary" />
              <span className="text-[10px] font-bold text-text-muted uppercase">Verification Hits</span>
            </div>
          </div>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={statsData}>
                <XAxis 
                  dataKey="date" 
                  stroke="#475569" 
                  fontSize={10} 
                  tickLine={false} 
                  axisLine={false} 
                  dy={10}
                />
                <YAxis hide />
                <Tooltip 
                  cursor={{ fill: 'rgba(255,255,255,0.03)' }}
                  contentStyle={{ 
                    backgroundColor: '#1e293b', 
                    border: '1px solid #334155',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#f8fafc'
                  }}
                />
                <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                  {statsData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.fullDate === new Date().toISOString().split('T')[0] ? '#06b6d4' : '#334155'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Activity Feed */}
        <div className="bg-[#111827] border border-border-color p-6 rounded-2xl flex flex-col">
          <div className="flex justify-between items-center mb-6">
            <h3 className="text-xs font-bold uppercase tracking-widest text-text-muted">Live Feed</h3>
            <span className="text-[9px] font-mono text-accent-primary px-2 py-0.5 bg-accent-primary/10 rounded">RT</span>
          </div>
          <div className="flex-1 overflow-y-auto space-y-4 pr-2 custom-scrollbar">
            {recentLogs.length > 0 ? (
              recentLogs.map((log) => (
                <div key={log.id} className="group p-3 hover:bg-sidebar-bg border border-transparent hover:border-border-color rounded-xl transition-all">
                  <div className="flex justify-between items-start">
                    <div className="flex flex-col">
                      <span className="text-sm font-bold text-text-main group-hover:text-accent-primary transition-colors uppercase tracking-tight">
                        {log.name}
                      </span>
                      <span className="text-[10px] text-text-muted font-mono tracking-tighter">{log.nim}</span>
                    </div>
                    <span className="text-[9px] text-text-muted font-mono bg-border-color px-1.5 py-0.5 rounded">
                      {log.timestamp?.toDate ? formatTime(log.timestamp.toDate()).split(' ')[0] : '...'}
                    </span>
                  </div>
                </div>
              ))
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-text-muted opacity-20 py-12">
                <Activity className="w-10 h-10 mb-2" />
                <p className="text-[10px] uppercase font-bold">No Records</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

