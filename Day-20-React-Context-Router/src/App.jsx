import { createContext, useContext, useState } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';

const AuthContext = createContext(null);

function ProtectedRoute({ children }) {
  const { user } = useContext(AuthContext);
  return user ? children : <Navigate to="/" replace />;
}

export default function App() {
  const [user, setUser] = useState(null);
  return (
    <AuthContext.Provider value={{ user, setUser }}>
      <BrowserRouter>
        <nav style={{ display: 'flex', gap: 12, padding: 16 }}>
          <Link to="/">Home</Link>
          <Link to="/students">Student</Link>
          <Link to="/courses">Courses</Link>
          <Link to="/about">About</Link>
          {user ? <button onClick={() => setUser(null)}>Logout</button> : <button onClick={() => setUser('Aarav')}>Login</button>}
        </nav>
        <Routes>
          <Route path="/" element={<h2 style={{ padding: 16 }}>Home</h2>} />
          <Route path="/students" element={<ProtectedRoute><h2 style={{ padding: 16 }}>Protected Student Dashboard ({user})</h2></ProtectedRoute>} />
          <Route path="/courses" element={<h2 style={{ padding: 16 }}>Courses</h2>} />
          <Route path="/about" element={<h2 style={{ padding: 16 }}>About</h2>} />
        </Routes>
      </BrowserRouter>
    </AuthContext.Provider>
  );
}
