package com.wipro.student.model;
import jakarta.validation.constraints.*;

public class StudentDto {
    private Long studentId;
    @NotBlank(message = "Student name cannot be empty")
    private String studentName;
    @NotBlank(message = "Department is required")
    private String department;
    @Email(message = "Email must be valid")
    @NotBlank(message = "Email is required")
    private String email;
    @Min(value = 0, message = "Marks must be between 0 and 100")
    @Max(value = 100, message = "Marks must be between 0 and 100")
    private double marks;

    public Long getStudentId() { return studentId; }
    public void setStudentId(Long studentId) { this.studentId = studentId; }
    public String getStudentName() { return studentName; }
    public void setStudentName(String studentName) { this.studentName = studentName; }
    public String getDepartment() { return department; }
    public void setDepartment(String department) { this.department = department; }
    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }
    public double getMarks() { return marks; }
    public void setMarks(double marks) { this.marks = marks; }
}
