import Welcome from './components/Welcome.jsx';

export default function App() {
  const student = { id: 101, name: 'Aarav Sharma', department: 'CSE', marks: 92 };
  return (
    <main style={{ fontFamily: 'sans-serif', padding: 24 }}>
      <h1>Student Management — Vite + React</h1>
      <Welcome student={student} />
    </main>
  );
}
