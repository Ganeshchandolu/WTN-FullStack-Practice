export default function StudentDetails({ student }) {
  if (!student) return <p>Select a student to view details.</p>;
  return <div style={{ marginTop: 16, padding: 14, background: '#f8fafc', borderRadius: 8 }}><h3>{student.name}</h3><p>ID: {student.id} | Dept: {student.department} | Marks: {student.marks}</p></div>;
}
