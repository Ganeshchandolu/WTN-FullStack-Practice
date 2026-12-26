package com.wipro.student.controller;

import com.wipro.student.entity.Student;
import com.wipro.student.repository.StudentRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.util.List;

@RestController
@RequestMapping("/students")
public class StudentController {
    private final StudentRepository repo;
    public StudentController(StudentRepository repo) { this.repo = repo; }

    @PostMapping public Student save(@RequestBody Student s) { return repo.save(s); }
    @GetMapping public List<Student> findAll() { return repo.findAll(); }
    @GetMapping("/{id}") public ResponseEntity<Student> findById(@PathVariable Long id) {
        return repo.findById(id).map(ResponseEntity::ok).orElse(ResponseEntity.notFound().build());
    }
    @DeleteMapping("/{id}") public ResponseEntity<Void> deleteById(@PathVariable Long id) {
        repo.deleteById(id);
        return ResponseEntity.noContent().build();
    }
    @GetMapping("/department/{dept}") public List<Student> byDept(@PathVariable String dept) { return repo.findByDepartment(dept); }
    @GetMapping("/name/{name}") public List<Student> byName(@PathVariable String name) { return repo.findByStudentName(name); }
    @GetMapping("/marks/above/{min}") public List<Student> byMarks(@PathVariable double min) { return repo.findByMarksGreaterThan(min); }
}
