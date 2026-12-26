import { useState } from 'react';
import Header from './components/Header.jsx';
import Footer from './components/Footer.jsx';
import StudentList from './components/StudentList.jsx';
import StudentDetails from './components/StudentDetails.jsx';

const STUDENTS = [
  { id: 101, name: 'Aarav Sharma', department: 'CSE', marks: 92 },
  { id: 102, name: 'Priya Nair', department: 'ECE', marks: 88 },
  { id: 103, name: 'Rohan Verma', department: 'IT', marks: 81 },
  { id: 104, name: 'Sneha Reddy', department: 'CSE', marks: 95 },
  { id: 105, name: 'Kiran Patel', department: 'MECH', marks: 76 },
];

export default function App() {
  const [selected, setSelected] = useState(STUDENTS[0]);
  return (
    <div style={{ fontFamily: 'sans-serif', padding: 24 }}>
      <Header />
      <StudentList students={STUDENTS} onSelect={setSelected} />
      <StudentDetails student={selected} />
      <Footer />
    </div>
  );
}
