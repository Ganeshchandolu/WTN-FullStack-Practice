import { Component, OnInit, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-student-api',
  standalone: true,
  imports: [CommonModule],
  template: `
    @if (loading) { <p>Loading students...</p> }
    @if (error) { <p style="color:red">{{ error }}</p> }
    <ul>@for (s of students; track s.studentId) { <li>{{ s.studentName }} ({{ s.department }})</li> }</ul>
  `
})
export class StudentApiComponent implements OnInit {
  private http = inject(HttpClient);
  students: any[] = [];
  loading = false;
  error = '';

  ngOnInit() {
    this.loading = true;
    this.http.get<any[]>('http://localhost:8080/students').subscribe({
      next: (data) => { this.students = data; this.loading = false; },
      error: (err) => { this.error = err.message; this.loading = false; }
    });
  }
}
