package com.wipro.student.controller;
import com.wipro.student.entity.Student;
import com.wipro.student.repository.StudentRepository;
import org.springframework.data.domain.*;
import org.springframework.web.bind.annotation.*;
import java.util.List;

@RestController
@RequestMapping("/students/advanced")
public class StudentAdvancedController {
    private final StudentRepository repo;
    public StudentAdvancedController(StudentRepository repo) { this.repo = repo; }

    @GetMapping("/page")
    public Page<Student> getPaged(@RequestParam(defaultValue = "0") int page,
                                  @RequestParam(defaultValue = "5") int size,
                                  @RequestParam(defaultValue = "studentName") String sortBy) {
        return repo.findAll(PageRequest.of(page, size, Sort.by(sortBy)));
    }

    @GetMapping("/department/{dept}")
    public Page<Student> byDept(@PathVariable String dept,
                                @RequestParam(defaultValue = "0") int page,
                                @RequestParam(defaultValue = "5") int size) {
        return repo.findByDepartment(dept, PageRequest.of(page, size, Sort.by("marks").descending()));
    }

    @GetMapping("/top")
    public List<Student> top(@RequestParam(defaultValue = "80") double minMarks) {
        return repo.findTopPerformers(minMarks);
    }
}
