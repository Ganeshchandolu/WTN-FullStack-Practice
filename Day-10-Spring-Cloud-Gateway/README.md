# Day 10 — Spring Cloud Gateway

Routes all external requests through port `8080` using Eureka service discovery (`lb://`):
- `/api/students/**` -> `student-service`
- `/api/courses/**` -> `course-service`
- `/api/marks/**` -> `marks-service`
