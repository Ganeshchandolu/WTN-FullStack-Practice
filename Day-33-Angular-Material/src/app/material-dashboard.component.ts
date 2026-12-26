import { Component } from '@angular/core';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatTableModule } from '@angular/material/table';
import { MatPaginatorModule } from '@angular/material/paginator';
import { MatSortModule } from '@angular/material/sort';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule } from '@angular/material/dialog';

@Component({
  selector: 'app-material-dashboard',
  standalone: true,
  imports: [MatToolbarModule, MatSidenavModule, MatTableModule, MatPaginatorModule, MatSortModule, MatFormFieldModule, MatInputModule, MatButtonModule, MatDialogModule],
  template: `
    <mat-toolbar color="primary">Student Management Dashboard</mat-toolbar>
    <table mat-table [dataSource]="students" matSort>
      <ng-container matColumnDef="name"><th mat-header-cell *matHeaderCellDef mat-sort-header>Name</th><td mat-cell *matCellDef="let s">{{ s.name }}</td></ng-container>
      <ng-container matColumnDef="dept"><th mat-header-cell *matHeaderCellDef>Dept</th><td mat-cell *matCellDef="let s">{{ s.dept }}</td></ng-container>
      <tr mat-header-row *matHeaderRowDef="['name', 'dept']"></tr>
      <tr mat-row *matRowDef="let row; columns: ['name', 'dept'];"></tr>
    </table>
    <mat-paginator [pageSize]="5"></mat-paginator>
  `
})
export class MaterialDashboardComponent {
  students = [{ name: 'Aarav', dept: 'CSE' }, { name: 'Priya', dept: 'ECE' }];
}
