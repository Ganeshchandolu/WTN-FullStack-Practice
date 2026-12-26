package com.wipro.marksservice;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.web.bind.annotation.*;
import java.util.*;

@SpringBootApplication
@RestController
public class MarksServiceApplication {
    public static void main(String[] args) { SpringApplication.run(MarksServiceApplication.class, args); }

    @GetMapping("/health")
    public Map<String, Object> health() {
        return Map.of("service", "marks-service", "port", 8083, "status", "UP");
    }
}
