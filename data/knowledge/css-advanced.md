# CSS Advanced Techniques

## Custom Properties (Variables)
```css
:root {
  --primary: #2563eb;
  --secondary: #7c3aed;
  --bg: #ffffff;
  --text: #111827;
  --border: #e5e7eb;
  --radius: 8px;
  --shadow: 0 2px 8px rgba(0,0,0,.1);
}

[data-theme="dark"] {
  --bg: #0f172a;
  --text: #f1f5f9;
  --border: #1e293b;
}

.btn { background: var(--primary); border-radius: var(--radius); }
```

## Container Queries
```css
.card-container { container-type: inline-size; }

@container (min-width: 400px) {
  .card { flex-direction: row; }
}
```

## CSS Grid Advanced
```css
.layout {
  display: grid;
  grid-template-areas:
    "header header"
    "sidebar main"
    "footer footer";
  grid-template-columns: 250px 1fr;
  grid-template-rows: auto 1fr auto;
  min-height: 100vh;
}

header  { grid-area: header; }
sidebar { grid-area: sidebar; }
main    { grid-area: main; }
footer  { grid-area: footer; }
```

## Animations & Keyframes
```css
@keyframes fadeSlideIn {
  from { opacity: 0; transform: translateY(-10px); }
  to   { opacity: 1; transform: translateY(0); }
}

.modal {
  animation: fadeSlideIn 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}

/* Scroll-driven animations (modern) */
@keyframes reveal {
  from { opacity: 0; transform: translateY(30px); }
  to   { opacity: 1; transform: translateY(0); }
}

.animate-on-scroll {
  animation: reveal linear both;
  animation-timeline: view();
  animation-range: entry 0% entry 30%;
}
```

## Pseudo-classes & Pseudo-elements
```css
/* Selectors */
a:hover, a:focus   { color: var(--primary); }
li:first-child     { font-weight: 600; }
li:nth-child(odd)  { background: var(--gray50); }
input:valid        { border-color: green; }
input:invalid      { border-color: red; }
:is(h1,h2,h3):hover { color: var(--primary); }
:not(.disabled)    { cursor: pointer; }
:has(> img)        { padding: 0; } /* parent selector */

/* Pseudo-elements */
p::first-line      { font-weight: 600; }
.card::before      { content: ""; display: block; }
.card::after       { content: "→"; }
::selection        { background: var(--primary); color: #fff; }
::placeholder      { color: var(--gray400); }
```

## Glassmorphism
```css
.glass {
  background: rgba(255, 255, 255, 0.1);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  border: 1px solid rgba(255, 255, 255, 0.2);
  border-radius: 16px;
}
```

## Logical Properties (RTL-friendly)
```css
.element {
  margin-inline: auto;      /* margin-left + margin-right */
  padding-block: 16px;      /* padding-top + padding-bottom */
  border-inline-start: 3px solid blue; /* left in LTR, right in RTL */
  inset-inline-start: 0;   /* left in LTR */
}
```
