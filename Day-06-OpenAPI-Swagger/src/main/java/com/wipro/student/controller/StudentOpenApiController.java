package com.wipro.student.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.*;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.bind.annotation.*;
import java.util.*;

@RestController
@RequestMapping("/students")
@Tag(name = "Student Management", description = "CRUD operations for Students")
public class StudentOpenApiController {
    private final Map<Long, Map<String, Object>> db = new LinkedHashMap<>();

    @Operation(summary = "List all students", description = "Returns all student records")
    @ApiResponse(responseCode = "200", description = "Successful retrieval")
    @GetMapping
    public Collection<Map<String, Object>> list() { return db.values(); }

    @Operation(summary = "Create student", description = "Registers a new student")
    @ApiResponse(responseCode = "201", description = "Student created")
    @PostMapping
    public Map<String, Object> create(@RequestBody Map<String, Object> body) {
        long id = db.size() + 1L;
        body.put("studentId", id);
        db.put(id, body);
        return body;
    }

    @Operation(summary = "Update student")
    @PutMapping("/{id}")
    public Map<String, Object> update(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        body.put("studentId", id);
        db.put(id, body);
        return body;
    }

    @Operation(summary = "Delete student")
    @DeleteMapping("/{id}")
    public Map<String, String> delete(@PathVariable Long id) {
        db.remove(id);
        return Map.of("deleted", String.valueOf(id));
    }
}
