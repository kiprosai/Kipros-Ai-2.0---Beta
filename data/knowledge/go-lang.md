# Go (Golang) Programming Language

## Why Go?
- Fast compilation, garbage collected
- Built-in concurrency (goroutines + channels)
- Simple syntax, strong standard library
- Used by: Docker, Kubernetes, Terraform, Grafana

## Basics
```go
package main

import (
    "fmt"
    "strings"
    "strconv"
)

func main() {
    name := "Kipros"
    age  := 1
    fmt.Printf("Hello, %s! Age: %d\n", name, age)

    // Multiple return values
    result, err := strconv.Atoi("42")
    if err != nil {
        panic(err)
    }
    fmt.Println(result)
}
```

## Functions & Multiple Returns
```go
func divide(a, b float64) (float64, error) {
    if b == 0 {
        return 0, fmt.Errorf("division by zero")
    }
    return a / b, nil
}

result, err := divide(10, 2)
if err != nil {
    log.Fatal(err)
}
```

## Structs & Methods
```go
type User struct {
    Name  string
    Email string
    Age   int
}

func (u User) Greet() string {
    return fmt.Sprintf("Hi, I'm %s", u.Name)
}

func (u *User) Birthday() {
    u.Age++  // pointer receiver to modify
}

user := User{Name: "Kipros", Email: "ai@kipros.dev", Age: 1}
fmt.Println(user.Greet())
user.Birthday()
```

## Interfaces
```go
type Animal interface {
    Sound() string
    Name()  string
}

type Dog struct{ name string }
func (d Dog) Sound() string { return "Woof" }
func (d Dog) Name()  string { return d.name }

func makeNoise(a Animal) {
    fmt.Printf("%s says %s\n", a.Name(), a.Sound())
}
```

## Goroutines & Channels
```go
// Goroutine (lightweight thread)
go func() {
    fmt.Println("Running concurrently!")
}()

// Channel (communication between goroutines)
ch := make(chan int, 5)  // buffered

go func() {
    for i := 0; i < 5; i++ {
        ch <- i * i
    }
    close(ch)
}()

for val := range ch {
    fmt.Println(val)
}

// WaitGroup
var wg sync.WaitGroup
for i := 0; i < 10; i++ {
    wg.Add(1)
    go func(n int) {
        defer wg.Done()
        process(n)
    }(i)
}
wg.Wait()
```

## Error Handling
```go
// Custom error
type NotFoundError struct {
    ID int
}
func (e *NotFoundError) Error() string {
    return fmt.Sprintf("item %d not found", e.ID)
}

// errors.Is / errors.As
if errors.Is(err, io.EOF) { /* handle */ }
var notFound *NotFoundError
if errors.As(err, &notFound) { fmt.Println(notFound.ID) }
```

## HTTP Server
```go
package main

import (
    "encoding/json"
    "net/http"
    "log"
)

type Response struct {
    Message string `json:"message"`
    Status  int    `json:"status"`
}

func handler(w http.ResponseWriter, r *http.Request) {
    w.Header().Set("Content-Type", "application/json")
    json.NewEncoder(w).Encode(Response{Message: "Hello!", Status: 200})
}

func main() {
    http.HandleFunc("/api/hello", handler)
    log.Println("Server on :8080")
    log.Fatal(http.ListenAndServe(":8080", nil))
}
```
