# Day 09 — Netflix OSS Eureka & OpenFeign

- `eureka-server` runs on `http://localhost:8761` (`@EnableEurekaServer`).
- `student-service`, `course-service`, and `marks-service` register with Eureka.
- `CourseClient` uses `@FeignClient(name = "course-service")` + Spring Cloud LoadBalancer.
