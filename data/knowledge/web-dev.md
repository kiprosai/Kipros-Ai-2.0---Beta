# Web Development — HTML, CSS, Frontend

## HTML5 Essentials
```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <title>Page Title</title>
  <link rel="stylesheet" href="style.css"/>
</head>
<body>
  <!-- Semantic structure -->
  <header><nav></nav></header>
  <main>
    <section><article></article></section>
    <aside></aside>
  </main>
  <footer></footer>
  <script src="app.js" defer></script>
</body>
</html>
```

## CSS Layouts

### Flexbox
```css
.container {
  display: flex;
  flex-direction: row;        /* or column */
  justify-content: center;    /* main axis */
  align-items: center;        /* cross axis */
  flex-wrap: wrap;
  gap: 16px;
}
.item { flex: 1; min-width: 200px; }
.item-fixed { flex: 0 0 300px; }
```

### Grid
```css
.grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
  gap: 20px;
}
.span2 { grid-column: span 2; }
```

### CSS Variables
```css
:root {
  --color-primary: #6366f1;
  --color-bg:      #ffffff;
  --font-size:     16px;
  --radius:        8px;
  --shadow:        0 2px 8px rgba(0,0,0,.1);
}
.btn { background: var(--color-primary); border-radius: var(--radius); }
```

## Responsive Design
```css
/* Mobile-first */
.card { padding: 16px; font-size: 14px; }

@media (min-width: 768px) {
  .card { padding: 24px; font-size: 16px; }
}

@media (min-width: 1200px) {
  .card { padding: 32px; }
}

/* Container query (modern) */
@container (min-width: 400px) {
  .item { flex-direction: row; }
}
```

## DOM Manipulation
```js
// Select
const el    = document.getElementById('myId');
const items = document.querySelectorAll('.item');
const first = document.querySelector('h1');

// Modify
el.textContent = 'New text';
el.innerHTML   = '<b>Bold</b>';
el.style.color = 'red';
el.classList.add('active');
el.classList.remove('hidden');
el.classList.toggle('selected');
el.setAttribute('data-id', '123');

// Create
const div = document.createElement('div');
div.className = 'card';
div.textContent = 'Hello';
document.body.appendChild(div);
parent.insertBefore(div, sibling);
el.remove();

// Events
btn.addEventListener('click', handler);
btn.removeEventListener('click', handler);
btn.addEventListener('click', handler, { once: true });
```

## Fetch API
```js
// GET
const res  = await fetch('/api/data');
if (!res.ok) throw new Error(`HTTP ${res.status}`);
const data = await res.json();

// POST
const res = await fetch('/api/users', {
  method:  'POST',
  headers: { 'Content-Type': 'application/json' },
  body:    JSON.stringify(payload),
});

// With timeout
const controller = new AbortController();
setTimeout(() => controller.abort(), 10000);
const res = await fetch(url, { signal: controller.signal });

// Error handling
async function apiFetch(url, options) {
  try {
    const res  = await fetch(url, options);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return { data, error: null };
  } catch (err) {
    return { data: null, error: err.message };
  }
}
```

## Local Storage & Session Storage
```js
// localStorage (persists until cleared)
localStorage.setItem('user', JSON.stringify(user));
const user = JSON.parse(localStorage.getItem('user'));
localStorage.removeItem('user');
localStorage.clear();

// sessionStorage (cleared when tab closes)
sessionStorage.setItem('draft', text);
```

## Animations (CSS)
```css
/* Keyframes */
@keyframes fadeIn {
  from { opacity: 0; transform: translateY(20px); }
  to   { opacity: 1; transform: translateY(0); }
}

.animate { animation: fadeIn 0.3s ease forwards; }

/* Transition */
.btn {
  transition: background 0.2s, transform 0.2s;
}
.btn:hover {
  background: #4f46e5;
  transform: translateY(-2px);
}
```

## Performance Tips
- Use `loading="lazy"` on images
- Defer non-critical JS with `defer` or `async`
- Use CSS transforms instead of position for animations (GPU)
- Debounce scroll/resize handlers
- Virtualize long lists (only render visible items)
- Use `will-change: transform` for animated elements
- Compress images (WebP, AVIF)
- Use code splitting and tree shaking
