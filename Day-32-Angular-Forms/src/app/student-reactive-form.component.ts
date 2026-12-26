import { Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-student-reactive-form',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  template: `
    <form [formGroup]="form" (ngSubmit)="submit()">
      <input formControlName="name" placeholder="Student Name" />
      <input formControlName="email" placeholder="Email" />
      <input type="number" formControlName="marks" placeholder="Marks (0-100)" />
      <button type="submit" [disabled]="form.invalid">Submit</button>
    </form>
  `
})
export class StudentReactiveFormComponent {
  private fb = inject(FormBuilder);
  form = this.fb.group({
    name: ['', [Validators.required, Validators.minLength(2)]],
    email: ['', [Validators.required, Validators.email]],
    marks: [80, [Validators.required, Validators.min(0), Validators.max(100)]]
  });
  submit() { console.log('Submitted:', this.form.value); }
}
