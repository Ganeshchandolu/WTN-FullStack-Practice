package com.wipro.student;
import io.github.resilience4j.circuitbreaker.annotation.CircuitBreaker;
import org.springframework.web.bind.annotation.*;
import java.util.*;

@RestController
@RequestMapping("/students")
public class StudentResilienceController {
    @GetMapping("/with-courses")
    @CircuitBreaker(name = "courseServiceCB", fallbackMethod = "courseFallback")
    public Map<String, Object> getStudentWithCourses(@RequestParam(defaultValue = "false") boolean fail) {
        if (fail) throw new RuntimeException("Course Service unavailable");
        return Map.of("student", "Aarav", "courses", List.of("Spring Boot", "Microservices"));
    }

    public Map<String, Object> courseFallback(boolean fail, Throwable ex) {
        return Map.of("student", "Aarav", "courses", List.of("Cached Fallback Course"), "fallback", true, "reason", ex.getMessage());
    }
}
