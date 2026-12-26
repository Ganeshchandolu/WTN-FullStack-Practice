# Day 03 — Spring Data JPA Advanced Operations

- Pagination & Sorting (`PageRequest`, `Sort` by `studentName` and `marks`).
- Relationships:
  - `Student` ↔ `Address` (`@OneToOne`)
  - `Department` ↔ `Student` (`@OneToMany` / `@ManyToOne`)
  - `Student` ↔ `Course` (`@ManyToMany`)
- Custom JPQL queries in `StudentRepository`.
