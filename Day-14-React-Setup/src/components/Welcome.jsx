export default function Welcome({ student }) {
  return (
    <div style={{ padding: 20, border: '1px solid #cbd5e1', borderRadius: 10 }}>
      <h2>Welcome, {student.name}</h2>
      <p>ID: {student.id} | Department: {student.department} | Marks: {student.marks}</p>
    </div>
  );
}
