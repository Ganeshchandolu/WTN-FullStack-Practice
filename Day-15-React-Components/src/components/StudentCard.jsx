export default function StudentCard({ student, onSelect }) {
  return (
    <div onClick={() => onSelect(student)} style={{ padding: 12, border: '1px solid #e2e8f0', borderRadius: 8, cursor: 'pointer' }}>
      <strong>{student.name}</strong> ({student.department}) — {student.marks} marks
    </div>
  );
}
