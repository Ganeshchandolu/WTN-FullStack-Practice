import { Component, EventEmitter, Input, Output } from '@angular/core';

@Component({
  selector: 'app-student-card',
  standalone: true,
  template: `
    <div (click)="selectStudent.emit(student)" style="border:1px solid #cbd5e1;padding:10px;cursor:pointer;">
      <strong>{{ student.name }}</strong> — {{ student.dept }} ({{ student.marks }})
    </div>
  `
})
export class StudentCardComponent {
  @Input() student!: { id: number; name: string; dept: string; marks: number };
  @Output() selectStudent = new EventEmitter<any>();
}
