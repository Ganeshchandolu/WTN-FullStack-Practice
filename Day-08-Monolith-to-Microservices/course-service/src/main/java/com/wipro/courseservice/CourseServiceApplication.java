package com.wipro.courseservice;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.web.bind.annotation.*;
import java.util.*;

@SpringBootApplication
@RestController
public class CourseServiceApplication {
    public static void main(String[] args) { SpringApplication.run(CourseServiceApplication.class, args); }

    @GetMapping("/health")
    public Map<String, Object> health() {
        return Map.of("service", "course-service", "port", 8082, "status", "UP");
    }
}
