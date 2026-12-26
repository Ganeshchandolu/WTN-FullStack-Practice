package com.wipro.student.controller;
import com.wipro.student.exception.*;
import com.wipro.student.model.StudentDto;
import jakarta.validation.Valid;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import java.util.*;

@RestController
@RequestMapping("/students")
public class StudentValidatedController {
    private final Map<Long, StudentDto> store = new LinkedHashMap<>();
    private long seq = 1;

    @PostMapping
    public ResponseEntity<StudentDto> create(@Valid @RequestBody StudentDto dto) {
        if (dto.getMarks() < 0 || dto.getMarks() > 100) throw new InvalidMarksException("Marks must be 0..100");
        boolean dup = store.values().stream().anyMatch(s -> s.getEmail().equalsIgnoreCase(dto.getEmail()));
        if (dup) throw new DuplicateStudentException("Email already exists: " + dto.getEmail());
        dto.setStudentId(seq++);
        store.put(dto.getStudentId(), dto);
        return ResponseEntity.status(HttpStatus.CREATED).body(dto);
    }

    @GetMapping("/{id}")
    public StudentDto get(@PathVariable Long id) {
        StudentDto s = store.get(id);
        if (s == null) throw new StudentNotFoundException("Student not found with id: " + id);
        return s;
    }
}
