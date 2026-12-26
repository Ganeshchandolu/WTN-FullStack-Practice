import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-student-filter',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <select [(ngModel)]="selectedDept">
      <option value="ALL">All Departments</option>
      <option value="CSE">CSE</option>
      <option value="ECE">ECE</option>
    </select>
    @for (s of filteredStudents; track s.id) {
      <div [ngClass]="{ 'top-score': s.marks >= 90 }" [ngStyle]="{ padding: '8px' }">
        {{ s.name | uppercase }} ({{ s.dept | lowercase }}) — {{ s.marks | number:'1.1-1' }} | Fee: {{ s.fee | currency:'INR' }} | Joined: {{ s.joined | date:'mediumDate' }}
      </div>
    } @empty {
      <p>No students found.</p>
    }
  `
})
export class StudentFilterComponent {
  selectedDept = 'ALL';
  students = [
    { id: 1, name: 'Aarav', dept: 'CSE', marks: 92, fee: 45000, joined: new Date() },
    { id: 2, name: 'Priya', dept: 'ECE', marks: 86, fee: 42000, joined: new Date() },
  ];
  get filteredStudents() {
    return this.selectedDept === 'ALL' ? this.students : this.students.filter(s => s.dept === this.selectedDept);
  }
}
