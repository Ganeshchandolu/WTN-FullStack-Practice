import { useEffect } from 'react';

function withLogger(WrappedComponent, label) {
  return function LoggedComponent(props) {
    useEffect(() => { console.log(`[withLogger] Rendered ${label}`); });
    return <WrappedComponent {...props} />;
  };
}

function StudentList() { return <ul><li>Aarav</li><li>Priya</li></ul>; }
function CourseList() { return <ul><li>Spring Boot</li><li>ReactJS</li></ul>; }

const LoggedStudents = withLogger(StudentList, 'StudentList');
const LoggedCourses = withLogger(CourseList, 'CourseList');

function DataProvider({ items, render }) { return <div>{render(items)}</div>; }

export default function App() {
  return (
    <div style={{ fontFamily: 'sans-serif', padding: 24 }}>
      <h2>HOC (withLogger) &amp; Render Props</h2>
      <LoggedStudents />
      <LoggedCourses />
      <DataProvider items={['CSE', 'ECE']} render={(depts) => <p>Departments: {depts.join(', ')}</p>} />
    </div>
  );
}
