# Python Complete Reference

## Basics
```python
# Variables (no declaration needed)
name    = "Kipros"
age     = 1
score   = 3.14
is_ai   = True
nothing = None

# Multiple assignment
x, y, z = 1, 2, 3
a = b = c = 0
```

## Data Types & Collections
```python
# List (mutable, ordered)
fruits = ["apple", "banana", "cherry"]
fruits.append("mango")
fruits.insert(1, "grape")
fruits.remove("banana")
fruits.sort()
fruits.pop()

# Tuple (immutable)
coords = (10, 20)
x, y = coords

# Dictionary
user = {"name": "Kipros", "age": 1}
user["role"] = "AI"
user.get("missing", "default")
user.keys(), user.values(), user.items()

# Set (unique values)
nums = {1, 2, 3, 2, 1}  # {1, 2, 3}
nums.add(4)
nums.discard(1)
```

## Functions
```python
def greet(name, greeting="Hello"):
    return f"{greeting}, {name}!"

# *args (variable positional)
def sum_all(*nums):
    return sum(nums)

# **kwargs (variable keyword)
def create_user(**kwargs):
    return kwargs

# Lambda
square = lambda n: n ** 2

# Type hints (Python 3.5+)
def add(a: int, b: int) -> int:
    return a + b
```

## List Comprehensions
```python
squares    = [n**2 for n in range(10)]
evens      = [n for n in range(20) if n % 2 == 0]
nested     = [x*y for x in range(3) for y in range(3)]
dict_comp  = {k: v*2 for k, v in data.items()}
set_comp   = {x**2 for x in range(5)}
gen_exp    = (n**2 for n in range(100))  # generator (lazy)
```

## Classes & OOP
```python
class Animal:
    species = "Unknown"  # class variable

    def __init__(self, name: str, sound: str):
        self.name  = name   # instance variable
        self._sound = sound  # "protected"

    def speak(self) -> str:
        return f"{self.name} says {self._sound}"

    @classmethod
    def create(cls, name):
        return cls(name, "...")

    @staticmethod
    def is_animal(obj) -> bool:
        return isinstance(obj, Animal)

    def __repr__(self):
        return f"Animal({self.name!r})"

class Dog(Animal):
    def __init__(self, name):
        super().__init__(name, "Woof")

    def fetch(self, item: str) -> str:
        return f"{self.name} fetches {item}!"
```

## Error Handling
```python
try:
    result = 10 / 0
    data   = json.loads(bad_input)
except ZeroDivisionError:
    print("Cannot divide by zero")
except (ValueError, json.JSONDecodeError) as e:
    print(f"Value error: {e}")
except Exception as e:
    print(f"Unexpected: {e}")
    raise  # re-raise
else:
    print("No error!")  # runs if no exception
finally:
    print("Always runs")

# Context managers
with open("file.txt", "r") as f:
    content = f.read()

# Custom exception
class AppError(Exception):
    def __init__(self, message, code):
        super().__init__(message)
        self.code = code
```

## File I/O
```python
import json
from pathlib import Path

# Read
text = Path("file.txt").read_text(encoding="utf-8")
data = json.loads(Path("data.json").read_text())

# Write
Path("output.txt").write_text("Hello!", encoding="utf-8")
Path("data.json").write_text(json.dumps(data, indent=2))

# CSV
import csv
with open("data.csv") as f:
    reader = csv.DictReader(f)
    rows = list(reader)
```

## Async Python
```python
import asyncio
import aiohttp

async def fetch(url: str) -> dict:
    async with aiohttp.ClientSession() as session:
        async with session.get(url) as resp:
            return await resp.json()

async def main():
    results = await asyncio.gather(
        fetch("https://api.example.com/a"),
        fetch("https://api.example.com/b"),
    )
    return results

asyncio.run(main())
```

## Decorators
```python
import functools, time

def timer(func):
    @functools.wraps(func)
    def wrapper(*args, **kwargs):
        start  = time.perf_counter()
        result = func(*args, **kwargs)
        elapsed = time.perf_counter() - start
        print(f"{func.__name__} took {elapsed:.4f}s")
        return result
    return wrapper

@timer
def slow_function():
    time.sleep(1)
```

## Common Libraries
```python
# Standard library
import os, sys, re, math, random, datetime, json, csv
from collections import defaultdict, Counter, deque
from itertools import chain, product, combinations
from functools import reduce, partial, lru_cache
from pathlib import Path
from typing import List, Dict, Optional, Union, Tuple

# Popular packages
# pip install requests numpy pandas matplotlib scikit-learn
import requests       # HTTP
import numpy as np    # arrays
import pandas as pd   # dataframes
```

## Useful Patterns
```python
# Walrus operator (3.8+)
if (n := len(data)) > 10:
    print(f"Too much data: {n}")

# Match statement (3.10+)
match command:
    case "quit": exit()
    case "help": show_help()
    case _: print("Unknown command")

# f-string advanced
name = "World"
print(f"{name!r}")      # repr
print(f"{3.14:.2f}")    # format spec
print(f"{name=}")       # debug: name='World'
```
