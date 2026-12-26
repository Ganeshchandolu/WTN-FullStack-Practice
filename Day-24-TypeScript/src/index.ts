interface Evaluable {
  getGrade(): string;
}

class Person {
  constructor(public name: string, public email: string) {}
}

class Student extends Person implements Evaluable {
  constructor(
    public studentId: number,
    name: string,
    email: string,
    public department: string,
    public marks: number
  ) {
    super(name, email);
  }

  getGrade(): string {
    if (this.marks >= 90) return 'A+';
    if (this.marks >= 75) return 'A';
    return this.marks >= 40 ? 'B' : 'F';
  }

  display(): void {
    console.log(`${this.studentId} | ${this.name} (${this.department}) - ${this.marks} [${this.getGrade()}]`);
  }
}

const students: Student[] = [
  new Student(101, 'Aarav Sharma', 'aarav@wipro.com', 'CSE', 92),
  new Student(102, 'Priya Nair', 'priya@wipro.com', 'ECE', 84),
  new Student(103, 'Rohan Verma', 'rohan@wipro.com', 'IT', 71),
];

for (const s of students) {
  s.display();
}
