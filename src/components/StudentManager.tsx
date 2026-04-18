import React, { useState, useEffect, useRef } from 'react';
import { db } from '../firebase';
import { collection, onSnapshot, addDoc, deleteDoc, doc, serverTimestamp } from 'firebase/firestore';
import { Student } from '../types';
import { UserPlus, Trash2, Camera, ShieldCheck, Search, Loader2 } from 'lucide-react';
import * as faceapi from 'face-api.js';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';

const MODEL_URL = 'https://raw.githubusercontent.com/justadudewhohacks/face-api.js/master/weights';

export default function StudentManager() {
  const [students, setStudents] = useState<Student[]>([]);
  const [isAdding, setIsAdding] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  
  // Form State
  const [name, setName] = useState('');
  const [nim, setNim] = useState('');
  const [phone, setPhone] = useState('');
  const [isCapturing, setIsCapturing] = useState(false);
  const [faceDescriptor, setFaceDescriptor] = useState<number[] | null>(null);
  const [isModelReady, setIsModelReady] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'students'), (snap) => {
      setStudents(snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Student)));
      setIsLoading(false);
    });

    const loadModels = async () => {
      await Promise.all([
        faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
        faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
        faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
      ]);
      setIsModelReady(true);
    };
    loadModels();

    return () => unsub();
  }, []);

  const startRegistrationCamera = async () => {
    setIsCapturing(true);
    const stream = await navigator.mediaDevices.getUserMedia({ video: {} });
    if (videoRef.current) {
      videoRef.current.srcObject = stream;
    }
  };

  const captureFace = async () => {
    if (!videoRef.current) return;
    
    // Detect face and get descriptor
    const detection = await faceapi.detectSingleFace(
      videoRef.current, 
      new faceapi.TinyFaceDetectorOptions()
    ).withFaceLandmarks().withFaceDescriptor();

    if (detection) {
      setFaceDescriptor(Array.from(detection.descriptor));
      // Stop stream
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach(track => track.stop());
      setIsCapturing(false);
    } else {
      alert("Face not detected. Please try again.");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!faceDescriptor) return alert("Please capture face data first.");

    try {
      await addDoc(collection(db, 'students'), {
        name,
        nim,
        parentPhone: phone,
        faceDescriptor,
        createdAt: serverTimestamp()
      });
      setIsAdding(false);
      resetForm();
    } catch (err) {
      console.error(err);
    }
  };

  const resetForm = () => {
    setName('');
    setNim('');
    setPhone('');
    setFaceDescriptor(null);
  };

  const deleteStudent = async (id: string) => {
    if (confirm("Delete student data?")) {
      await deleteDoc(doc(db, 'students', id));
    }
  };

  const filteredStudents = students.filter(s => 
    s.name.toLowerCase().includes(search.toLowerCase()) || 
    s.nim.includes(search)
  );

  return (
    <div className="p-8 space-y-8 animate-in fade-in duration-500">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-sm font-bold uppercase tracking-widest text-accent-primary mb-1">Administrative</h2>
          <h1 className="text-3xl font-bold tracking-tight">Student <span className="font-light opacity-50">Database</span></h1>
        </div>
        <button
          onClick={() => setIsAdding(!isAdding)}
          className="flex items-center gap-2 px-6 py-3 bg-accent-primary text-white font-bold uppercase text-xs tracking-widest hover:brightness-110 active:scale-95 transition-all rounded-lg shadow-lg"
        >
          <UserPlus className="w-4 h-4" />
          {isAdding ? 'Cancel Entry' : 'Manual Enrollment'}
        </button>
      </div>

      <AnimatePresence>
        {isAdding && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <form onSubmit={handleSubmit} className="bg-sidebar-bg border border-border-color p-8 rounded-2xl grid grid-cols-1 lg:grid-cols-2 gap-10 mb-8 shadow-xl">
              <div className="space-y-6">
                <div className="space-y-2">
                  <label className="text-[10px] text-text-muted uppercase font-bold tracking-widest">Full Identity Name</label>
                  <input
                    required
                    type="text"
                    value={name}
                    onChange={e => setName(e.target.value)}
                    className="w-full bg-[#0F172A] border border-border-color p-3.5 rounded-lg text-text-main focus:border-accent-primary outline-none transition-all placeholder:text-zinc-700"
                    placeholder="e.g. Aditya Rahman"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] text-text-muted uppercase font-bold tracking-widest">Identification Code (NIM)</label>
                  <input
                    required
                    type="text"
                    value={nim}
                    onChange={e => setNim(e.target.value)}
                    className="w-full bg-[#0F172A] border border-border-color p-3.5 rounded-lg text-text-main focus:border-accent-primary outline-none transition-all font-mono"
                    placeholder="202410110"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] text-text-muted uppercase font-bold tracking-widest">Parent Gateway (WhatsApp)</label>
                  <input
                    required
                    type="tel"
                    value={phone}
                    onChange={e => setPhone(e.target.value)}
                    className="w-full bg-[#0F172A] border border-border-color p-3.5 rounded-lg text-text-main focus:border-accent-primary outline-none transition-all"
                    placeholder="62812..."
                  />
                </div>
                <div className="pt-4 flex flex-col gap-4">
                  {faceDescriptor ? (
                    <div className="flex items-center gap-3 text-accent-success bg-accent-success/10 p-4 border border-accent-success/20 rounded-xl">
                      <ShieldCheck className="w-5 h-5 shrink-0" />
                      <span className="text-[11px] font-bold uppercase tracking-widest">Biometric Hash Calculated</span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={startRegistrationCamera}
                      disabled={!isModelReady}
                      className="w-full flex items-center justify-center gap-2 bg-sidebar-bg border border-border-color hover:bg-zinc-800 p-4 rounded-xl text-text-main font-bold transition-all disabled:opacity-50"
                    >
                      {isModelReady ? <><Camera className="w-4 h-4" /> Initialize Imaging</> : <><Loader2 className="w-4 h-4 animate-spin" /> Loading Core Models...</>}
                    </button>
                  )}
                  
                  <button
                    type="submit"
                    disabled={!faceDescriptor}
                    className="w-full bg-accent-primary text-white p-4 font-bold uppercase text-xs tracking-[0.2em] rounded-xl hover:brightness-110 active:scale-95 transition-all shadow-lg disabled:opacity-30 disabled:pointer-events-none"
                  >
                    Authorize Entry
                  </button>
                </div>
              </div>

              <div className="bg-[#0F172A] border border-border-color rounded-2xl flex items-center justify-center relative overflow-hidden group min-h-[350px] shadow-inner">
                <div className="absolute inset-0 scanner-grid-pattern opacity-10" />
                {isCapturing ? (
                  <>
                    <video ref={videoRef} autoPlay muted playsInline className="absolute inset-0 w-full h-full object-cover scale-x-[-1]" />
                    <button
                      type="button"
                      onClick={captureFace}
                      className="absolute bottom-8 left-1/2 -translate-x-1/2 bg-white text-black px-8 py-3 font-bold uppercase text-xs tracking-widest rounded-full shadow-2xl hover:scale-105 transition-transform"
                    >
                      Process Scan
                    </button>
                  </>
                ) : (
                  <div className="text-border-color flex flex-col items-center gap-4 z-10 transition-colors group-hover:text-text-muted">
                    <Camera className="w-16 h-16 opacity-30" />
                    <p className="text-[10px] uppercase font-bold tracking-[0.3em]">Imaging Module Offline</p>
                  </div>
                )}
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="bg-sidebar-bg border border-border-color rounded-2xl overflow-hidden shadow-xl">
        <div className="p-5 bg-sidebar-bg border-b border-border-color flex items-center gap-4">
          <Search className="w-4 h-4 text-text-muted" />
          <input
            type="text"
            placeholder="Search index..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="bg-transparent border-none outline-none text-text-main w-full font-mono text-xs uppercase tracking-widest placeholder:text-zinc-700"
          />
        </div>

        <div className="grid grid-cols-4 bg-[#111827] px-6 py-3 border-b border-border-color text-[10px] font-bold uppercase tracking-[0.2em] text-text-muted">
          <div>ID Code</div>
          <div>Identity Name</div>
          <div>Link Gateway</div>
          <div className="text-right">Manage</div>
        </div>

        <div className="divide-y divide-border-color/50">
          {isLoading ? (
            <div className="p-20 flex flex-col items-center gap-4 justify-center">
              <Loader2 className="w-8 h-8 animate-spin text-accent-primary opacity-50" />
              <span className="text-[10px] font-mono uppercase tracking-widest text-text-muted">Synchronizing Data...</span>
            </div>
          ) : filteredStudents.length > 0 ? (
            filteredStudents.map((s, i) => (
              <div key={s.id} className="grid grid-cols-4 px-6 py-4 items-center hover:bg-[#111827] transition-all group">
                <div className="font-mono text-xs text-text-muted">{s.nim}</div>
                <div className="text-sm font-bold text-text-main uppercase tracking-tight">{s.name}</div>
                <div className="text-[11px] text-text-muted font-mono tracking-tighter">{s.parentPhone}</div>
                <div className="flex justify-end">
                  <button
                    onClick={() => deleteStudent(s.id)}
                    className="p-2.5 bg-border-color/30 text-text-muted hover:bg-red-500/10 hover:text-red-500 border border-border-color rounded-lg transition-all"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          ) : (
            <div className="p-20 text-center flex flex-col items-center justify-center gap-4 text-text-muted">
              <div className="w-12 h-12 border border-dashed border-border-color rounded-full flex items-center justify-center opacity-30">
                <Search className="w-5 h-5" />
              </div>
              <p className="text-xs uppercase font-bold tracking-widest opacity-30">Query Returned Null</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

