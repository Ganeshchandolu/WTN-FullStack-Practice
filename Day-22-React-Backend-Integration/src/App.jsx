import { useEffect, useState } from 'react';
import axios from 'axios';

const API = 'http://localhost:8080/students';

export default function App() {
  const [students, setStudents] = useState([]);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState({ studentName: '', department: 'CSE', email: '', marks: 85 });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true); setError('');
    try {
      const res = await axios.get(API);
      setStudents(res.data || []);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  const addStudent = async (e) => {
    e.preventDefault();
    await axios.post(API, form);
    setForm({ studentName: '', department: 'CSE', email: '', marks: 85 });
    load();
  };

  const deleteStudent = async (id) => { await axios.delete(`${API}/${id}`); load(); };

  const visible = students.filter((s) => (s.studentName || '').toLowerCase().includes(search.toLowerCase()));

  return (
    <div style={{ fontFamily: 'sans-serif', padding: 24 }}>
      <h2>React + Spring Boot Student CRUD</h2>
      {loading && <p>Loading...</p>}
      {error && <p style={{ color: 'red' }}>{error}</p>}
      <form onSubmit={addStudent} style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        <input placeholder="Name" value={form.studentName} onChange={(e) => setForm({ ...form, studentName: e.target.value })} required />
        <input placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
        <input type="number" value={form.marks} onChange={(e) => setForm({ ...form, marks: Number(e.target.value) })} />
        <button type="submit">Add</button>
      </form>
      <input placeholder="Search..." value={search} onChange={(e) => setSearch(e.target.value)} style={{ marginBottom: 12 }} />
      <ul>
        {visible.map((s) => (
          <li key={s.studentId}>{s.studentName} ({s.department}) — {s.marks} <button onClick={() => deleteStudent(s.studentId)}>Delete</button></li>
        ))}
      </ul>
    </div>
  );
}
