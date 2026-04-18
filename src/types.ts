export interface Student {
  id: string;
  name: string;
  nim: string;
  parentPhone: string;
  faceDescriptor: number[];
  createdAt: any;
}

export interface Attendance {
  id: string;
  studentId: string;
  name: string;
  nim: string;
  timestamp: any;
  status: 'HADIR';
  dateKey: string;
}

export type View = 'dashboard' | 'attendance' | 'students' | 'login';
