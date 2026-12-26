import { useRef, useState } from 'react';

export default function App() {
  const [form, setForm] = useState({ name: '', rollNo: '', email: '', department: 'CSE', gender: 'Female' });
  const [errors, setErrors] = useState({});
  const [submitted, setSubmitted] = useState(null);
  const uncontrolledNoteRef = useRef(null);

  const validate = () => {
    const e = {};
    if (!form.name.trim()) e.name = 'Name is required';
    if (!/^[A-Z]{2,4}\d{3}$/.test(form.rollNo)) e.rollNo = 'Roll number must match e.g. CS101';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) e.email = 'Valid email required';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const onSubmit = (ev) => {
    ev.preventDefault();
    if (!validate()) return;
    setSubmitted({ ...form, note: uncontrolledNoteRef.current?.value || '' });
  };

  return (
    <div style={{ fontFamily: 'sans-serif', padding: 24, maxWidth: 460 }}>
      <h2>Student Registration Form</h2>
      <form onSubmit={onSubmit} style={{ display: 'grid', gap: 10 }}>
        <input placeholder="Student Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        {errors.name && <small style={{ color: 'red' }}>{errors.name}</small>}
        <input placeholder="Roll Number (e.g. CS101)" value={form.rollNo} onChange={(e) => setForm({ ...form, rollNo: e.target.value })} />
        {errors.rollNo && <small style={{ color: 'red' }}>{errors.rollNo}</small>}
        <input placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        {errors.email && <small style={{ color: 'red' }}>{errors.email}</small>}
        <select value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })}>
          <option>CSE</option><option>ECE</option><option>IT</option>
        </select>
        <select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })}>
          <option>Female</option><option>Male</option><option>Other</option>
        </select>
        <input ref={uncontrolledNoteRef} placeholder="Uncontrolled Note (useRef)" />
        <button type="submit">Register Student</button>
      </form>
      {submitted && <pre>{JSON.stringify(submitted, null, 2)}</pre>}
    </div>
  );
}
