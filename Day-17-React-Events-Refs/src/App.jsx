import { useEffect, useRef, useState } from 'react';

export default function App() {
  const inputRef = useRef(null);
  const [name, setName] = useState('');
  const [submitted, setSubmitted] = useState('');

  useEffect(() => {
    console.log('Mounted (equivalent to componentDidMount)');
    return () => console.log('Unmounted (equivalent to componentWillUnmount)');
  }, []);

  useEffect(() => {
    if (submitted) console.log('Updated (equivalent to componentDidUpdate):', submitted);
  }, [submitted]);

  const handleSubmit = (e) => {
    e.preventDefault();
    setSubmitted(inputRef.current?.value || name);
  };

  return (
    <form onSubmit={handleSubmit} style={{ fontFamily: 'sans-serif', padding: 24 }}>
      <h2>Events, useRef &amp; useEffect</h2>
      <input ref={inputRef} value={name} onChange={(e) => setName(e.target.value)} placeholder="Student name" />
      <button type="button" onClick={() => inputRef.current?.focus()}>Focus Input</button>
      <button type="submit">Submit</button>
      {submitted && <p>Submitted: {submitted}</p>}
    </form>
  );
}
