import { useState } from 'react';

function StudentCard({ studentId, studentName, department, marks }) {
  return <div style={{ border: '1px solid #cbd5e1', padding: 10, borderRadius: 8 }}>{studentId} — {studentName} ({department}): <strong>{marks}</strong></div>;
}

export default function App() {
  const [count, setCount] = useState(0);
  const [m1, setM1] = useState(80);
  const [m2, setM2] = useState(85);
  const [m3, setM3] = useState(90);
  const [query, setQuery] = useState('');

  const students = [
    { studentId: 1, studentName: 'Aarav', department: 'CSE', marks: 92 },
    { studentId: 2, studentName: 'Priya', department: 'ECE', marks: 88 },
    { studentId: 3, studentName: 'Rohan', department: 'IT', marks: 74 },
  ];
  const filtered = students.filter((s) => s.studentName.toLowerCase().includes(query.toLowerCase()));
  const total = Number(m1) + Number(m2) + Number(m3);
  const avg = (total / 3).toFixed(1);
  const result = avg >= 40 ? 'Pass' : 'Fail';

  return (
    <div style={{ fontFamily: 'sans-serif', padding: 24, display: 'grid', gap: 20 }}>
      <section>
        <h2>Counter (useState)</h2>
        <button onClick={() => setCount((c) => c + 1)}>Count: {count}</button>
      </section>
      <section>
        <h2>Marks Calculator</h2>
        <input type="number" value={m1} onChange={(e) => setM1(e.target.value)} />
        <input type="number" value={m2} onChange={(e) => setM2(e.target.value)} />
        <input type="number" value={m3} onChange={(e) => setM3(e.target.value)} />
        <p>Total: {total} | Average: {avg} | Result: <strong>{result}</strong></p>
      </section>
      <section>
        <h2>Student Search</h2>
        <input placeholder="Search student..." value={query} onChange={(e) => setQuery(e.target.value)} />
        <div style={{ display: 'grid', gap: 8, marginTop: 10 }}>
          {filtered.map((s) => <StudentCard key={s.studentId} {...s} />)}
        </div>
      </section>
    </div>
  );
}
