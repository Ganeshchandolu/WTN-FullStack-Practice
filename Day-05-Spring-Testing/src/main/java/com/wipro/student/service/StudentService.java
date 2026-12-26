package com.wipro.student.service;

import java.util.*;

public class StudentService {
    public record Student(Long id, String name, String dept, double marks) {}
    public interface StudentRepo {
        Student save(Student s);
        Optional<Student> findById(Long id);
        void deleteById(Long id);
        boolean existsById(Long id);
    }

    private final StudentRepo repo;
    public StudentService(StudentRepo repo) { this.repo = repo; }

    public Student createStudent(Student s) { return repo.save(s); }
    public Student getStudent(Long id) {
        return repo.findById(id).orElseThrow(() -> new NoSuchElementException("Student not found: " + id));
    }
    public void deleteStudent(Long id) {
        if (!repo.existsById(id)) throw new NoSuchElementException("Student not found: " + id);
        repo.deleteById(id);
    }
}
