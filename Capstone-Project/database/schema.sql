-- Relational Schema Equivalent for Vehicle Rental Management System
CREATE DATABASE IF NOT EXISTS vehicle_rental_db;
USE vehicle_rental_db;

CREATE TABLE users (
    id VARCHAR(32) PRIMARY KEY,
    full_name VARCHAR(120) NOT NULL,
    email VARCHAR(160) UNIQUE NOT NULL,
    phone VARCHAR(30),
    driver_license VARCHAR(50),
    address VARCHAR(255),
    role ENUM('customer', 'admin') DEFAULT 'customer',
    status ENUM('active', 'suspended') DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE vehicles (
    id VARCHAR(32) PRIMARY KEY,
    make VARCHAR(60) NOT NULL,
    model VARCHAR(80) NOT NULL,
    year INT NOT NULL,
    category ENUM('Sedan', 'SUV', 'Electric', 'Luxury', 'Compact', 'Van') NOT NULL,
    plate_number VARCHAR(30) UNIQUE NOT NULL,
    transmission VARCHAR(30),
    fuel_type VARCHAR(30),
    seats INT DEFAULT 5,
    daily_rate DECIMAL(10,2) NOT NULL,
    deposit DECIMAL(10,2) DEFAULT 200.00,
    location VARCHAR(100),
    mileage INT DEFAULT 0,
    status ENUM('available', 'maintenance', 'retired') DEFAULT 'available',
    rating DECIMAL(3,1) DEFAULT 5.0
);

CREATE TABLE bookings (
    id VARCHAR(32) PRIMARY KEY,
    user_id VARCHAR(32) NOT NULL,
    vehicle_id VARCHAR(32) NOT NULL,
    pickup_date DATE NOT NULL,
    return_date DATE NOT NULL,
    pickup_location VARCHAR(100),
    status ENUM('pending_payment', 'confirmed', 'picked_up', 'completed', 'cancelled') NOT NULL,
    grand_total DECIMAL(10,2) NOT NULL,
    invoice_number VARCHAR(40),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (vehicle_id) REFERENCES vehicles(id)
);

CREATE TABLE payments (
    id VARCHAR(32) PRIMARY KEY,
    transaction_id VARCHAR(40) UNIQUE NOT NULL,
    invoice_number VARCHAR(40) UNIQUE NOT NULL,
    booking_id VARCHAR(32) NOT NULL,
    user_id VARCHAR(32) NOT NULL,
    amount DECIMAL(10,2) NOT NULL,
    method VARCHAR(30) NOT NULL,
    status ENUM('paid', 'refunded') NOT NULL,
    paid_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (booking_id) REFERENCES bookings(id)
);

CREATE TABLE notifications (
    id VARCHAR(32) PRIMARY KEY,
    user_id VARCHAR(32) NOT NULL,
    type VARCHAR(50) NOT NULL,
    title VARCHAR(180) NOT NULL,
    message TEXT NOT NULL,
    is_read BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
