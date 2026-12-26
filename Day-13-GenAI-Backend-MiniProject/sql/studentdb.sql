CREATE DATABASE IF NOT EXISTS studentdb;
USE studentdb;
CREATE TABLE IF NOT EXISTS students (
    student_id BIGINT AUTO_INCREMENT PRIMARY KEY,
    student_name VARCHAR(100) NOT NULL,
    department VARCHAR(50) NOT NULL,
    email VARCHAR(120) UNIQUE NOT NULL,
    marks DOUBLE CHECK (marks >= 0 AND marks <= 100)
);
INSERT INTO students (student_name, department, email, marks) VALUES
('Aarav Sharma', 'CSE', 'aarav@wipro.com', 92.5),
('Priya Nair', 'ECE', 'priya@wipro.com', 88.0);
