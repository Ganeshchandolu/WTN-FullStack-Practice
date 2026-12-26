package com.wipro.student.controller;

import com.wipro.student.model.Student;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.util.*;
import java.util.concurrent.atomic.AtomicLong;

@RestController
@RequestMapping("/students")
public class StudentController {
    private final Map<Long, Student> store = new LinkedHashMap<>();
    private final AtomicLong seq = new AtomicLong(101);

    public StudentController() {
        saveInitial(new Student(101L, "Aarav Sharma", "CSE", "aarav@wipro.com", 91.5));
        saveInitial(new Student(102L, "Priya Nair", "ECE", "priya@wipro.com", 87.0));
        seq.set(103);
    }

    private void saveInitial(Student s) { store.put(s.getStudentId(), s); }

    @GetMapping
    public List<Student> getAllStudents() {
        return new ArrayList<>(store.values());
    }

    @GetMapping("/{id}")
    public ResponseEntity<Student> getStudentById(@PathVariable Long id) {
        Student s = store.get(id);
        return s != null ? ResponseEntity.ok(s) : ResponseEntity.notFound().build();
    }

    @PostMapping
    public ResponseEntity<Student> createStudent(@RequestBody Student student) {
        long id = student.getStudentId() != null ? student.getStudentId() : seq.getAndIncrement();
        student.setStudentId(id);
        store.put(id, student);
        return ResponseEntity.status(HttpStatus.CREATED).body(student);
    }

    @PutMapping("/{id}")
    public ResponseEntity<Student> updateStudent(@PathVariable Long id, @RequestBody Student updated) {
        if (!store.containsKey(id)) return ResponseEntity.notFound().build();
        updated.setStudentId(id);
        store.put(id, updated);
        return ResponseEntity.ok(updated);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Map<String, String>> deleteStudent(@PathVariable Long id) {
        Student removed = store.remove(id);
        if (removed == null) return ResponseEntity.notFound().build();
        return ResponseEntity.ok(Map.of("message", "Deleted student " + id));
    }
}
