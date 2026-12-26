# Day 07 — Introduction to Microservices

## Monolith Architecture
```
[ Client ] -> [ Single Spring Boot App: Student + Course + Marks + Department ] -> [ Single DB ]
```

## Module Dependencies
- `MarksModule` depends on `StudentModule` (studentId) and `CourseModule` (courseId).
- `StudentModule` depends on `DepartmentModule` (departmentId).

## Monolith vs Microservices
| Aspect | Monolithic | Microservices |
| :--- | :--- | :--- |
| Deployment | Single JAR/WAR | Independent services (`8081`, `8082`, `8083`) |
| Database | Shared database | Database-per-service |
| Scaling | Scale entire app | Scale individual bottlenecks |
| Fault Isolation | One crash affects all | Isolated with Circuit Breakers |
