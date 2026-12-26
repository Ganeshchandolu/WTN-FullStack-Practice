const http = require('node:http');

const STUDENTS = [
  { studentId: 101, studentName: 'Aarav Sharma', department: 'CSE', marks: 92 },
  { studentId: 102, studentName: 'Priya Nair', department: 'ECE', marks: 88 },
];

const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Content-Type', 'application/json');
  if (req.url === '/students') {
    res.end(JSON.stringify(STUDENTS));
    return;
  }
  const match = req.url.match(/^\/students\/(\d+)$/);
  if (match) {
    const found = STUDENTS.find((s) => s.studentId === Number(match[1]));
    res.statusCode = found ? 200 : 404;
    res.end(JSON.stringify(found || { error: 'Not found' }));
    return;
  }
  res.statusCode = 404;
  res.end(JSON.stringify({ error: 'Route not found' }));
});

server.listen(5000, () => console.log('Node Student JSON Server running on http://localhost:5000/students'));
