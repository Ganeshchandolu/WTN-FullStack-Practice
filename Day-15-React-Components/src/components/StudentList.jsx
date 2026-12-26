import StudentCard from './StudentCard.jsx';
export default function StudentList({ students, onSelect }) {
  return <div style={{ display: 'grid', gap: 10 }}>{students.map((s) => <StudentCard key={s.id} student={s} onSelect={onSelect} />)}</div>;
}
