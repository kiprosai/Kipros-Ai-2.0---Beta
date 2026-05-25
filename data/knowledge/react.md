# React — Modern Frontend Framework

## Hooks
```jsx
import { useState, useEffect, useCallback, useMemo, useRef, useContext } from 'react';

// useState
const [count, setCount] = useState(0);
const [user, setUser]   = useState(null);
setCount(prev => prev + 1); // functional update

// useEffect
useEffect(() => {
  document.title = `Count: ${count}`;
  return () => { /* cleanup */ };
}, [count]); // runs when count changes

useEffect(() => { fetchData(); }, []); // run once on mount

// useRef
const inputRef = useRef(null);
inputRef.current.focus();

// useMemo (memoize expensive computation)
const sorted = useMemo(() => [...items].sort(), [items]);

// useCallback (stable function reference)
const handleClick = useCallback(() => { doSomething(id); }, [id]);
```

## Context API
```jsx
const ThemeContext = createContext('light');

function App() {
  const [theme, setTheme] = useState('light');
  return (
    <ThemeContext.Provider value={{ theme, setTheme }}>
      <Child />
    </ThemeContext.Provider>
  );
}

function Child() {
  const { theme, setTheme } = useContext(ThemeContext);
  return <button onClick={() => setTheme('dark')}>{theme}</button>;
}
```

## Custom Hooks
```jsx
function useFetch(url) {
  const [data,    setData]    = useState(null);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState(null);

  useEffect(() => {
    let cancelled = false;
    fetch(url)
      .then(r => r.json())
      .then(d  => { if (!cancelled) { setData(d); setLoading(false); } })
      .catch(e => { if (!cancelled) { setError(e); setLoading(false); } });
    return () => { cancelled = true; };
  }, [url]);

  return { data, loading, error };
}

// Usage
const { data, loading, error } = useFetch('/api/users');
```

## React Router
```jsx
import { BrowserRouter, Routes, Route, Link, useNavigate, useParams } from 'react-router-dom';

function App() {
  return (
    <BrowserRouter>
      <nav>
        <Link to="/">Home</Link>
        <Link to="/about">About</Link>
      </nav>
      <Routes>
        <Route path="/"         element={<Home />} />
        <Route path="/about"    element={<About />} />
        <Route path="/user/:id" element={<UserPage />} />
        <Route path="*"         element={<NotFound />} />
      </Routes>
    </BrowserRouter>
  );
}

function UserPage() {
  const { id }      = useParams();
  const navigate    = useNavigate();
  return <button onClick={() => navigate(-1)}>Back</button>;
}
```

## Performance Patterns
```jsx
// React.memo — prevent re-render if props unchanged
const ExpensiveChild = React.memo(({ data, onClick }) => {
  return <div onClick={onClick}>{data}</div>;
});

// Lazy loading
const HeavyComponent = React.lazy(() => import('./HeavyComponent'));

function App() {
  return (
    <Suspense fallback={<Loading />}>
      <HeavyComponent />
    </Suspense>
  );
}

// Virtualization for long lists — use react-window or tanstack/virtual
```
