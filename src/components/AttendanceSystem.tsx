import React, { useEffect, useRef, useState } from 'react';
import * as faceapi from 'face-api.js';
import { db } from '../firebase';
import { collection, query, onSnapshot, addDoc, serverTimestamp, getDocs, where } from 'firebase/firestore';
import { Student, Attendance } from '../types';
import { Camera, Users, CheckCircle, AlertCircle, Loader2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn, formatTime } from '../lib/utils';

const MODEL_URL = 'https://raw.githubusercontent.com/justadudewhohacks/face-api.js/master/weights';

export default function AttendanceSystem() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isModelLoading, setIsModelLoading] = useState(true);
  const [students, setStudents] = useState<Student[]>([]);
  const [faceMatcher, setFaceMatcher] = useState<faceapi.FaceMatcher | null>(null);
  const [lastAttendance, setLastAttendance] = useState<{ name: string; time: string } | null>(null);
  const [debugInfo, setDebugInfo] = useState<string>('');
  const processingIds = useRef<Set<string>>(new Set());
  const [activeLogs, setActiveLogs] = useState<Attendance[]>([]);
  const [detectedCount, setDetectedCount] = useState(0);

  // Load models and students
  useEffect(() => {
    const loadData = async () => {
      try {
        setDebugInfo('Loading AI models...');
        await Promise.all([
          faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
          faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
          faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
        ]);

        setDebugInfo('Fetching students...');
        const studentsSnap = await getDocs(collection(db, 'students'));
        const studentsList = studentsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Student));
        setStudents(studentsList);

        if (studentsList.length > 0) {
          const labeledDescriptors = studentsList.map(s => {
            const descriptor = new Float32Array(s.faceDescriptor);
            return new faceapi.LabeledFaceDescriptors(s.id, [descriptor]);
          });
          // Changed distance threshold to 0.4 to allow 60% confidence matches
          setFaceMatcher(new faceapi.FaceMatcher(labeledDescriptors, 0.4));
        }

        setIsModelLoading(false);
        setDebugInfo('Ready');
        startVideo();
      } catch (err) {
        console.error("Error loading models/students:", err);
        setDebugInfo('Error loading system. Check console.');
      }
    };
    loadData();
  }, []);

  const startVideo = () => {
    navigator.mediaDevices.getUserMedia({ video: {} })
      .then(stream => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      })
      .catch(err => console.error(err));
  };

  const handleAttendance = async (studentId: string) => {
    if (processingIds.current.has(studentId)) return;
    processingIds.current.add(studentId);

    const student = students.find(s => s.id === studentId);
    if (!student) {
      processingIds.current.delete(studentId);
      return;
    }

    const today = new Date().toISOString().split('T')[0];
    const dateKey = today;

    try {
      // Check for double attendance in DB
      const q = query(
        collection(db, 'attendance'), 
        where('studentId', '==', studentId),
        where('dateKey', '==', dateKey)
      );
      const existing = await getDocs(q);

      if (existing.empty) {
        const timeNow = new Date();
        const formattedTime = formatTime(timeNow);
        
        const docRef = await addDoc(collection(db, 'attendance'), {
          studentId: student.id,
          name: student.name,
          nim: student.nim,
          timestamp: serverTimestamp(),
          status: 'HADIR',
          dateKey
        });

        const newLog: Attendance = {
          id: docRef.id,
          studentId: student.id,
          name: student.name,
          nim: student.nim,
          timestamp: timeNow,
          status: 'HADIR',
          dateKey
        };

        setLastAttendance({ name: student.name, time: formattedTime });
        setActiveLogs(prev => [newLog, ...prev].slice(0, 5));

        // Trigger WhatsApp Notification
        fetch('/api/notify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: student.name,
            nim: student.nim,
            time: formattedTime,
            phone: student.parentPhone
          })
        }).catch(e => console.error("Notification failed", e));
        
        setTimeout(() => {
          setLastAttendance(null);
          setActiveLogs(prev => prev.filter(l => l.studentId !== studentId));
        }, 5000);
      }
    } catch (err) {
      console.error("Attendance log failed", err);
    } finally {
      // We keep it in processingIds for a while to prevent rapid re-triggering in the same session
      setTimeout(() => processingIds.current.delete(studentId), 30000); 
    }
  };

  useEffect(() => {
    if (isModelLoading || !faceMatcher) return;

    const interval = setInterval(async () => {
      if (!videoRef.current || !canvasRef.current) return;

      const detections = await faceapi.detectAllFaces(
        videoRef.current, 
        new faceapi.TinyFaceDetectorOptions()
      ).withFaceLandmarks().withFaceDescriptors();

      setDetectedCount(detections.length);

      const displaySize = { width: videoRef.current.videoWidth, height: videoRef.current.videoHeight };
      faceapi.matchDimensions(canvasRef.current, displaySize);

      const resizedDetections = faceapi.resizeResults(detections, displaySize);
      const results = resizedDetections.map(d => faceMatcher.findBestMatch(d.descriptor));

      const ctx = canvasRef.current.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, displaySize.width, displaySize.height);
        
        results.forEach((result, i) => {
          const originalBox = resizedDetections[i].detection.box;
          const isKnown = result.label !== 'unknown';
          const confidence = Math.round((1 - result.distance) * 100);

          // Calculate mirrored coordinates for the box
          // Visual X = Width - Original X - Box Width
          const box = {
            x: displaySize.width - originalBox.x - originalBox.width,
            y: originalBox.y,
            width: originalBox.width,
            height: originalBox.height,
            right: displaySize.width - originalBox.x,
            bottom: originalBox.y + originalBox.height
          };

          // Draw geometric corners for bounding box
          const cornerSize = 15;
          ctx.strokeStyle = isKnown ? '#06b6d4' : '#f43f5e';
          ctx.lineWidth = 3;
          
          // Top Left
          ctx.beginPath();
          ctx.moveTo(box.x, box.y + cornerSize);
          ctx.lineTo(box.x, box.y);
          ctx.lineTo(box.x + cornerSize, box.y);
          ctx.stroke();

          // Top Right
          ctx.beginPath();
          ctx.moveTo(box.right - cornerSize, box.y);
          ctx.lineTo(box.right, box.y);
          ctx.lineTo(box.right, box.y + cornerSize);
          ctx.stroke();

          // Bottom Left
          ctx.beginPath();
          ctx.moveTo(box.x, box.bottom - cornerSize);
          ctx.lineTo(box.x, box.bottom);
          ctx.lineTo(box.x + cornerSize, box.bottom);
          ctx.stroke();

          // Bottom Right
          ctx.beginPath();
          ctx.moveTo(box.right - cornerSize, box.bottom);
          ctx.lineTo(box.right, box.bottom);
          ctx.lineTo(box.right, box.bottom - cornerSize);
          ctx.stroke();

          // Status indicator bar
          ctx.fillStyle = isKnown ? 'rgba(6, 182, 212, 0.2)' : 'rgba(244, 63, 94, 0.2)';
          ctx.fillRect(box.x, box.y - 25, box.width, 22);

          // Label text
          const studentName = isKnown ? (students.find(s => s.id === result.label)?.name || 'Unknown') : 'UNKNOWN';
          ctx.fillStyle = isKnown ? '#06b6d4' : '#f43f5e';
          ctx.font = 'bold 10px Inter';
          ctx.fillText(`${studentName.toUpperCase()} • ${confidence}%`, box.x + 5, box.y - 10);

          // Changed attendance threshold to 60%
          if (isKnown && confidence > 60) {
            handleAttendance(result.label);
          }
        });
      }
    }, 500); // Faster interval for better tracking

    return () => clearInterval(interval);
  }, [isModelLoading, faceMatcher, students]);

  return (
    <div className="flex h-full lg:grid lg:grid-cols-[1fr_340px] overflow-hidden">
      {/* Scanning Section */}
      <div className="flex-1 flex flex-col p-6 gap-6 overflow-hidden">
        <div className="flex justify-between items-center shrink-0">
          <h2 className="text-lg font-bold">Scanning Station</h2>
          <div className="flex items-center gap-2 px-3 py-1.5 bg-accent-success/10 border border-accent-success/20 rounded-full">
            <div className="w-2 h-2 bg-accent-success rounded-full animate-pulse" />
            <span className="text-[10px] uppercase font-bold text-accent-success tracking-widest">Live Cam</span>
          </div>
        </div>

        <div className="flex-1 min-h-0 relative bg-black rounded-2xl overflow-hidden border-2 border-border-color shadow-inner group">
          {isModelLoading ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-sidebar-bg text-white gap-4">
              <Loader2 className="w-10 h-10 animate-spin text-accent-primary" />
              <p className="font-mono text-xs uppercase tracking-widest text-text-muted">{debugInfo}</p>
            </div>
          ) : (
            <>
              {/* Geometric Decoration */}
              <div className="absolute top-5 left-5 w-10 h-10 border-t-2 border-l-2 border-white/30 z-20 pointer-events-none" />
              <div className="absolute top-5 right-5 w-10 h-10 border-t-2 border-r-2 border-white/30 z-20 pointer-events-none" />
              <div className="absolute bottom-5 left-5 w-10 h-10 border-b-2 border-l-2 border-white/30 z-20 pointer-events-none" />
              <div className="absolute bottom-5 right-5 w-10 h-10 border-b-2 border-r-2 border-white/30 z-20 pointer-events-none" />
              
              <div className="absolute inset-0 scanner-grid-pattern opacity-20 pointer-events-none" />
              
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                className="absolute inset-0 w-full h-full object-cover opacity-100 brightness-100 scale-x-[-1]"
              />
              <canvas
                ref={canvasRef}
                className="absolute inset-0 w-full h-full z-10"
              />
            </>
          )}
        </div>

        <div className="flex justify-between items-center shrink-0 p-4 bg-sidebar-bg/50 border border-border-color rounded-xl">
          <div className="flex flex-col">
            <span className="text-[10px] font-bold text-text-muted uppercase tracking-widest leading-none mb-1">System Load</span>
            <div className="h-1.5 w-32 bg-border-color rounded-full overflow-hidden">
              <motion.div 
                className="h-full bg-accent-primary"
                initial={{ width: 0 }}
                animate={{ width: isModelLoading ? '20%' : '65%' }}
              />
            </div>
          </div>
          <button className="px-6 py-2 bg-accent-primary text-white text-sm font-bold uppercase tracking-wider rounded-lg shadow-lg hover:brightness-110 active:scale-95 transition-all">
            Manual Capture
          </button>
        </div>
      </div>

      {/* Activity Panel */}
      <aside className="hidden lg:flex flex-col w-[340px] bg-[#111827] border-l border-border-color p-6 overflow-hidden">
        <div className="flex justify-between items-center mb-6 shrink-0">
          <span className="text-sm font-bold uppercase tracking-widest">Recent Activity</span>
          <span className="text-[10px] font-mono text-accent-primary uppercase cursor-pointer hover:underline">View History</span>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto pr-2 custom-scrollbar space-y-4">
          <AnimatePresence mode="popLayout">
            {activeLogs.map((log) => (
              <motion.div
                key={log.id}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="bg-sidebar-bg border border-border-color border-l-4 border-l-accent-success rounded-xl p-4 relative"
              >
                <div className="absolute top-4 right-4 text-[10px] font-mono text-text-muted">
                  {formatTime(log.timestamp).split(' ')[0]}
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-border-color flex items-center justify-center">
                    <CheckCircle className="w-5 h-5 text-accent-success" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-white uppercase">{log.name}</h4>
                    <p className="text-[10px] text-text-muted font-mono leading-none mt-1">Status: HADIR</p>
                  </div>
                </div>
                <div className="mt-4 pt-3 border-t border-border-color flex items-center gap-2 text-[10px] text-accent-success font-bold uppercase tracking-tighter">
                  <CheckCircle className="w-3 h-3" />
                  WhatsApp Sent
                </div>
              </motion.div>
            ))}

            {activeLogs.length === 0 && students.length === 0 && (
              <div className="flex flex-col items-center justify-center py-12 text-text-muted opacity-30">
                <Camera className="w-12 h-12 mb-4" />
                <p className="text-xs font-bold uppercase">No Active Session</p>
              </div>
            )}
            
            {/* Template log items to fill space if empty (per design spec) */}
            {activeLogs.length === 0 && students.length > 0 && (
               <div className="flex flex-col items-center justify-center py-20 text-text-muted opacity-10">
                 <Camera className="w-16 h-16 mb-4" />
                 <p className="text-xs font-bold uppercase tracking-[0.2em]">Waiting for match</p>
               </div>
            )}
          </AnimatePresence>
        </div>

        <div className="mt-6 pt-6 border-t border-border-color block shrink-0">
          <div className="text-[10px] font-bold text-text-muted uppercase tracking-widest mb-4">Multi-Session Context</div>
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-sidebar-bg border border-border-color p-3 rounded-xl">
              <div className="text-[10px] text-text-muted uppercase mb-1">In Frame</div>
              <div className="text-xl font-bold font-mono text-accent-primary">
                {detectedCount.toString().padStart(2, '0')}
              </div>
            </div>
            <div className="bg-sidebar-bg border border-border-color p-3 rounded-xl">
              <div className="text-[10px] text-text-muted uppercase mb-1">Dataset</div>
              <div className="text-xl font-bold font-mono text-text-main">{students.length}</div>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}

