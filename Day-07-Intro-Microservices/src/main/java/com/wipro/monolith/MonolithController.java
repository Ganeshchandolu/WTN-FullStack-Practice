package com.wipro.monolith;
import org.springframework.web.bind.annotation.*;
import java.util.*;

@RestController
@RequestMapping("/monolith")
public class MonolithController {
    @GetMapping("/students") public List<String> students() { return List.of("Aarav", "Priya"); }
    @GetMapping("/courses") public List<String> courses() { return List.of("Spring Boot", "React", "Angular"); }
    @GetMapping("/marks") public Map<String, Integer> marks() { return Map.of("Aarav", 92, "Priya", 88); }
    @GetMapping("/departments") public List<String> departments() { return List.of("CSE", "ECE"); }
}
