import React, { useState, useEffect } from 'react';
import { auth, signIn, signOut } from './firebase';
import { onAuthStateChanged, User } from 'firebase/auth';
import { 
  LayoutDashboard, 
  Camera, 
  Users, 
  LogOut, 
  LogIn,
  Fingerprint,
  Menu,
  X
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { View } from './types';
import Dashboard from './components/Dashboard';
import AttendanceSystem from './components/AttendanceSystem';
import StudentManager from './components/StudentManager';
import { cn } from './lib/utils';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [currentView, setCurrentView] = useState<View>('attendance');
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setIsAuthReady(true);
    });
    return () => unsub();
  }, []);

  if (!isAuthReady) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-zinc-800 border-t-white rounded-full animate-spin" />
          <p className="font-mono text-zinc-500 text-xs uppercase tracking-widest">Initializing Core...</p>
        </div>
      </div>
    );
  }

  // Login Screen
  if (!user) {
    return (
      <div className="min-h-screen bg-bg-dark flex items-center justify-center p-4">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-md w-full p-12 bg-sidebar-bg border border-border-color rounded-3xl text-center shadow-2xl space-y-8"
        >
          <div className="inline-flex p-4 bg-accent-primary/10 border border-accent-primary/20 rounded-2xl">
            <Fingerprint className="w-12 h-12 text-accent-primary" />
          </div>
          <div>
            <h1 className="text-3xl font-black text-white tracking-tighter uppercase italic">Face-Attend System</h1>
            <p className="text-text-muted text-sm mt-2 font-sans italic">Authorized Personnel Access Only</p>
          </div>
          <button 
            onClick={signIn}
            className="w-full flex items-center justify-center gap-3 bg-accent-primary text-white p-4 font-bold uppercase tracking-widest hover:brightness-110 transition-all rounded-xl shadow-[0_0_20px_rgba(6,182,212,0.3)]"
          >
            <LogIn className="w-5 h-5" />
            Sign in with Google
          </button>
          <div className="pt-4 border-t border-border-color">
            <p className="text-[10px] text-text-muted font-mono uppercase tracking-widest leading-relaxed">
              Real-time Face-ID Identification & <br />
              Automated WhatsApp Relay v1.0
            </p>
          </div>
        </motion.div>
      </div>
    );
  }

  const navItems = [
    { id: 'attendance', label: 'Face Scan', icon: Camera },
    { id: 'dashboard', label: 'Analytics', icon: LayoutDashboard },
    { id: 'students', label: 'Students', icon: Users },
  ];

  return (
    <div className="min-h-screen bg-bg-dark text-text-main flex overflow-hidden">
      {/* Sidebar - Geometric Balance Style */}
      <nav className="w-20 bg-sidebar-bg border-r border-border-color flex flex-col items-center py-6 gap-8 z-50">
        <div className="w-10 h-10 bg-gradient-to-br from-accent-primary to-accent-success rounded-lg flex items-center justify-center font-bold text-lg text-white">
          F
        </div>
        
        <div className="flex flex-col gap-4 mt-8 flex-1">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => setCurrentView(item.id as View)}
              title={item.label}
              className={cn(
                "w-11 h-11 rounded-xl flex items-center justify-center transition-all cursor-pointer",
                currentView === item.id 
                  ? "bg-accent-primary/10 text-accent-primary border border-accent-primary/30" 
                  : "text-text-muted hover:text-text-main"
              )}
            >
              <item.icon className="w-5 h-5" />
            </button>
          ))}
        </div>

        <button 
          onClick={signOut}
          className="w-11 h-11 rounded-xl flex items-center justify-center text-text-muted hover:text-red-500 hover:bg-red-500/10 transition-all"
        >
          <LogOut className="w-5 h-5" />
        </button>
      </nav>

      {/* Main Layout Area */}
      <div className="flex-1 flex flex-col h-screen overflow-hidden">
        {/* Header */}
        <header className="h-20 border-b border-border-color px-8 flex items-center justify-between shrink-0">
          <div>
            <h1 className="text-xl font-bold">
              FaceLink <span className="font-light opacity-60">Dashboard</span>
            </h1>
          </div>

          <div className="flex items-center gap-6">
            <div className="hidden md:flex items-center gap-6">
              <div className="flex items-center gap-2 text-xs text-text-muted">
                <div className="w-2 h-2 rounded-full bg-accent-success" />
                AI Engine Active
              </div>
              <div className="flex items-center gap-2 text-xs text-text-muted">
                <div className="w-2 h-2 rounded-full bg-accent-success" />
                WhatsApp API Online
              </div>
            </div>
            
            <div className="flex items-center gap-3 pl-6 border-l border-border-color">
              <div className="flex flex-col items-end">
                <span className="text-[10px] font-bold uppercase tracking-tight">{user.displayName}</span>
                <span className="text-[9px] text-text-muted font-mono uppercase">{user.email}</span>
              </div>
              {user.photoURL && (
                <img src={user.photoURL} alt="" className="w-8 h-8 rounded-full border border-border-color" referrerPolicy="no-referrer" />
              )}
            </div>
          </div>
        </header>

        {/* Content View */}
        <main className="flex-1 overflow-y-auto custom-scrollbar">
          <AnimatePresence mode="wait">
            <motion.div
              key={currentView}
              initial={{ opacity: 0, scale: 0.99 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.99 }}
              transition={{ duration: 0.2 }}
              className="h-full"
            >
              {currentView === 'dashboard' && <Dashboard />}
              {currentView === 'attendance' && <AttendanceSystem />}
              {currentView === 'students' && <StudentManager />}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}

