import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-student-profile',
  standalone: true,
  imports: [FormsModule],
  template: `
    <h2>{{ title }}</h2>
    <img [src]="avatarUrl" alt="Avatar" width="64" />
    <p>Name: {{ studentName }} | Dept: {{ department }}</p>
    <input [(ngModel)]="studentName" placeholder="Edit name (two-way binding)" />
    <button (click)="saveProfile()">Save</button>
    <p>{{ statusMsg }}</p>
  `
})
export class StudentProfileComponent {
  title = 'Student Profile';
  studentName = 'Aarav Sharma';
  department = 'CSE';
  avatarUrl = 'https://via.placeholder.com/64';
  statusMsg = '';

  saveProfile() {
    this.statusMsg = `Profile saved for ${this.studentName}`;
  }
}
