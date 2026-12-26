package com.wipro.student;

import com.wipro.student.service.StudentService;
import com.wipro.student.service.StudentService.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.*;
import org.mockito.junit.jupiter.MockitoExtension;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class StudentServiceTest {
    @Mock private StudentRepo repo;
    @InjectMocks private StudentService service;

    @Test
    void testCreateStudent() {
        Student s = new Student(1L, "Aarav", "CSE", 92.0);
        when(repo.save(s)).thenReturn(s);
        Student saved = service.createStudent(s);
        assertEquals("Aarav", saved.name());
        verify(repo, times(1)).save(s);
    }

    @Test
    void testGetStudentFound() {
        Student s = new Student(1L, "Priya", "ECE", 88.0);
        when(repo.findById(1L)).thenReturn(Optional.of(s));
        assertEquals("Priya", service.getStudent(1L).name());
        verify(repo).findById(1L);
    }

    @Test
    void testGetStudentNotFound() {
        when(repo.findById(99L)).thenReturn(Optional.empty());
        assertThrows(NoSuchElementException.class, () -> service.getStudent(99L));
    }

    @Test
    void testDeleteStudent() {
        when(repo.existsById(1L)).thenReturn(true);
        service.deleteStudent(1L);
        verify(repo).deleteById(1L);
    }
}
