package com.wipro.studentservice;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.web.bind.annotation.*;
import java.util.*;

@SpringBootApplication
@RestController
public class StudentServiceApplication {
    public static void main(String[] args) { SpringApplication.run(StudentServiceApplication.class, args); }

    @GetMapping("/health")
    public Map<String, Object> health() {
        return Map.of("service", "student-service", "port", 8081, "status", "UP");
    }
}
