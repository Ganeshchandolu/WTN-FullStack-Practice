import { Injectable } from '@angular/core';

export interface Student { id: number; name: string; dept: string; marks: number; }

@Injectable({ providedIn: 'root' })
export class StudentService {
  private students: Student[] = [
    { id: 1, name: 'Aarav', dept: 'CSE', marks: 92 },
    { id: 2, name: 'Priya', dept: 'ECE', marks: 88 },
  ];

  getStudents(): Student[] { return this.students; }
  getStudentById(id: number): Student | undefined { return this.students.find(s => s.id === id); }
  addStudent(s: Student) { this.students.push(s); }
  updateStudent(s: Student) {
    const idx = this.students.findIndex(x => x.id === s.id);
    if (idx >= 0) this.students[idx] = s;
  }
  deleteStudent(id: number) { this.students = this.students.filter(s => s.id !== id); }
}
