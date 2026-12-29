![Wipro TalentNext — Full Stack Banner](./docs/images/banner.jpg)

# Wipro TalentNext — Full Stack Practice

## Repository Structure

```text
WTN-FullStack-Practice/
├── Day-01-Spring-REST/                 # Spring Boot REST API Fundamentals
├── Day-02-Spring-Data-JPA/             # Spring Data JPA & MySQL Connectivity
├── Day-03-JPA-Advanced/                # Pagination, Sorting, Relationships & JPQL
├── Day-04-Exception-Handling/          # @ControllerAdvice & Bean Validation
├── Day-05-Spring-Testing/              # JUnit 5, Mockito & MockMvc Tests
├── Day-06-OpenAPI-Swagger/             # Springdoc OpenAPI & Swagger UI
├── Day-07-Intro-Microservices/         # Monolith vs Microservices Architecture
├── Day-08-Monolith-to-Microservices/   # Student, Course & Marks Services (8081–8083)
├── Day-09-Eureka-Feign/                # Eureka Discovery & OpenFeign Client
├── Day-10-Spring-Cloud-Gateway/        # API Gateway & Discovery Routing
├── Day-11-Resilience4J/                # Circuit Breaker & Fallback Patterns
├── Day-12-Apache-Kafka/                # Event-Driven Kafka Producer & Consumer
├── Day-13-GenAI-Backend-MiniProject/   # Backend Microservices Mini-Project
├── Day-14-React-Setup/                 # Vite + React Project Setup
├── Day-15-React-Components/            # Reusable Components & Composition
├── Day-16-React-Props-State/           # Props, useState & Marks Calculator
├── Day-17-React-Events-Refs/           # Events, useRef & useEffect Lifecycle
├── Day-18-React-Forms-Validation/      # Controlled/Uncontrolled Forms & Validation
├── Day-19-React-HOC-RenderProps/       # Higher Order Components & Render Props
├── Day-20-React-Context-Router/        # Context API, Auth & Protected Routes
├── Day-21-React-Routing-NodeJS/        # Dynamic Routing & Node.js HTTP Server
├── Day-22-React-Backend-Integration/   # React + Spring Boot CRUD Integration
├── Day-24-TypeScript/                  # TypeScript Classes, Interfaces & Inheritance
├── Day-25-Angular-CLI/                 # Angular CLI & Core Components
├── Day-26-Angular-DataBinding/         # Interpolation, Property, Event & ngModel
├── Day-27-Angular-Directives-Pipes/    # @if/@for/@switch, ngClass & Built-in Pipes
├── Day-28-Angular-Nested-Components/   # @Input, @Output & EventEmitter
├── Day-29-Angular-Lifecycle/           # ngOnInit, ngOnChanges & ngOnDestroy
├── Day-30-Angular-Services-DI/         # Services & Dependency Injection
├── Day-31-Angular-Routing-HTTP/        # RouterLink, Dynamic Routes & HttpClient
├── Day-32-Angular-Forms/               # Template-Driven & Reactive Forms
├── Day-33-Angular-Material/            # Angular Material Dashboard & CRUD
├── docs/images/                        # README Banner & Architecture Diagrams
└── Capstone-Project/                   # Vehicle Rental Management System
    ├── vehicle-rental-system/          # 6 Microservices + API Gateway + CarEmpire UI
    ├── architecture/                   # System Architecture & Microservices Docs
    ├── database/                       # SQL Schema & Seed Scripts
    ├── postman/                        # Postman API Collection
    ├── screenshots/                    # UI & API Verification Screenshots
    └── README.md                       # Capstone Documentation
```

---

## Contents

### 1. [Lab Practice Exercises](./Day-01-Spring-REST)

![Lab Practice Exercises Overview](./docs/images/labs-overview.jpg)

- **Backend Spring Boot & REST (Days 01–06):** [Day-01-Spring-REST](./Day-01-Spring-REST), [Day-02-Spring-Data-JPA](./Day-02-Spring-Data-JPA), [Day-03-JPA-Advanced](./Day-03-JPA-Advanced), [Day-04-Exception-Handling](./Day-04-Exception-Handling), [Day-05-Spring-Testing](./Day-05-Spring-Testing), [Day-06-OpenAPI-Swagger](./Day-06-OpenAPI-Swagger)
- **Microservices & Event-Driven Architecture (Days 07–13):** [Day-07-Intro-Microservices](./Day-07-Intro-Microservices) through [Day-13-GenAI-Backend-MiniProject](./Day-13-GenAI-Backend-MiniProject)
- **React JS & Node.js (Days 14–22):** [Day-14-React-Setup](./Day-14-React-Setup) through [Day-22-React-Backend-Integration](./Day-22-React-Backend-Integration)
- **TypeScript & Angular (Days 24–33):** [Day-24-TypeScript](./Day-24-TypeScript) through [Day-33-Angular-Material](./Day-33-Angular-Material)
- **Postman Collection:** `Capstone-Project/postman/Vehicle-Rental-Management-System.postman_collection.json`
- **Verification Screenshots:** [`Capstone-Project/screenshots`](./Capstone-Project/screenshots)

---

### 2. [Capstone Project — Vehicle Rental Management System](./Capstone-Project)

![Capstone Microservices Architecture](./docs/images/capstone-architecture.jpg)

- **Full-Stack Vehicle Rental Management System** (`API Gateway :4000` + 6 Node.js Microservices `:4001–4006`: `AuthService`, `UserService`, `VehicleService`, `BookingService`, `PaymentService`, `NotificationService`)
- **Key Features:** 6-digit Email OTP & JWT Auth, 28+ multi-category vehicles across 14 Indian city hubs, Pickup/Drop Hub validation, ₹ pricing & multi-day discounts, single-page PDF invoices, automatic refunds on cancellation, Gmail SMTP notifications, profile photo upload, and Help Center with live Support Chat Box (`ganeshchandolu9@gmail.com` / `+91 7396941335`).
- See [`Capstone-Project/README.md`](./Capstone-Project/README.md) for architecture, ports, database schema, and setup instructions.

---

## Quick Start

### Capstone Project

```bash
# Start all 6 microservices + API Gateway (http://localhost:4000)
cd Capstone-Project/vehicle-rental-system
node start.js

# Run end-to-end API & workflow tests
node test-e2e.js
```

### Lab Practice Exercises

```bash
# Run any Spring Boot / Microservices lab (e.g., Day 01)
cd Day-01-Spring-REST
mvn spring-boot:run

# Run ReactJS labs (e.g., Day 22)
cd Day-22-React-Backend-Integration
npm install
npm run dev

# Run Angular labs (e.g., Day 33)
cd Day-33-Angular-Material
npm install
ng serve -o
```
