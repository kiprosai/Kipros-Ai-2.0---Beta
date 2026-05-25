# Rust Programming Language

## Why Rust?
- Memory safety without garbage collector
- Zero-cost abstractions
- Fearless concurrency
- Systems programming speed with high-level ergonomics

## Basics
```rust
fn main() {
    let x: i32 = 5;           // immutable
    let mut y: i32 = 10;      // mutable
    y += 1;
    
    let name: &str = "Kipros";
    let owned: String = String::from("Kipros");
    let combo = format!("{} AI", owned);
    
    println!("{} = {} + {}", combo, x, y);
}
```

## Ownership & Borrowing
```rust
// Ownership — each value has one owner
let s1 = String::from("hello");
let s2 = s1;        // s1 MOVED to s2, s1 invalid
// println!("{}", s1); // ERROR

let s1 = String::from("hello");
let s2 = s1.clone(); // explicit deep copy

// Borrowing — references don't take ownership
fn print_str(s: &String) { println!("{}", s); }
let s = String::from("hello");
print_str(&s); // borrow
println!("{}", s); // still valid!

// Mutable borrow (only one at a time)
fn change(s: &mut String) { s.push_str(", world"); }
let mut s = String::from("hello");
change(&mut s);
```

## Structs & Impl
```rust
#[derive(Debug, Clone)]
struct User {
    name:   String,
    email:  String,
    active: bool,
}

impl User {
    fn new(name: &str, email: &str) -> Self {
        Self { name: name.to_string(), email: email.to_string(), active: true }
    }
    
    fn deactivate(&mut self) { self.active = false; }
    
    fn greet(&self) -> String {
        format!("Hello, {}!", self.name)
    }
}

let mut user = User::new("Kipros", "ai@kipros.dev");
println!("{}", user.greet());
user.deactivate();
```

## Enums & Pattern Matching
```rust
enum Result<T, E> { Ok(T), Err(E) }
enum Option<T>    { Some(T), None }

fn divide(a: f64, b: f64) -> Result<f64, String> {
    if b == 0.0 { Err("Division by zero".to_string()) }
    else         { Ok(a / b) }
}

match divide(10.0, 2.0) {
    Ok(result)  => println!("Result: {}", result),
    Err(e)      => eprintln!("Error: {}", e),
}

// if let (simpler match)
if let Some(val) = some_option { println!("{}", val); }

// ? operator (propagate errors)
fn read_config() -> Result<String, std::io::Error> {
    let content = std::fs::read_to_string("config.toml")?;
    Ok(content)
}
```

## Traits (Interfaces)
```rust
trait Greet {
    fn greet(&self) -> String;
    fn farewell(&self) -> String {
        format!("Goodbye from {}", self.greet())
    }
}

impl Greet for User {
    fn greet(&self) -> String { format!("Hi, I'm {}", self.name) }
}

// Generic with trait bound
fn print_greeting<T: Greet>(item: &T) {
    println!("{}", item.greet());
}
```

## Concurrency
```rust
use std::thread;
use std::sync::{Arc, Mutex};

// Spawn threads
let handle = thread::spawn(|| {
    println!("Hello from thread!");
});
handle.join().unwrap();

// Shared state
let counter = Arc::new(Mutex::new(0));
let c = Arc::clone(&counter);
thread::spawn(move || {
    *c.lock().unwrap() += 1;
});
```

## Common Collections
```rust
// Vec<T>
let mut v: Vec<i32> = Vec::new();
v.push(1); v.push(2); v.push(3);
let doubled: Vec<i32> = v.iter().map(|x| x * 2).collect();

// HashMap
use std::collections::HashMap;
let mut map: HashMap<String, i32> = HashMap::new();
map.insert("one".to_string(), 1);
map.entry("two".to_string()).or_insert(2);
```
