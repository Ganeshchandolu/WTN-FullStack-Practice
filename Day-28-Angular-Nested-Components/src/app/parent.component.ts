import { Component } from '@angular/core';
import { StudentCardComponent } from './student-card.component';

@Component({
  selector: 'app-parent',
  standalone: true,
  imports: [StudentCardComponent],
  template: `
    <h3>Selected: {{ selected?.name || 'None' }}</h3>
    @for (s of students; track s.id) {
      <app-student-card [student]="s" (selectStudent)="selected = $event"></app-student-card>
    }
  `
})
export class ParentComponent {
  selected: any = null;
  students = [
    { id: 1, name: 'Aarav', dept: 'CSE', marks: 92 },
    { id: 2, name: 'Priya', dept: 'ECE', marks: 88 },
  ];
}
