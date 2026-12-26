# Capstone Architecture — Vehicle Rental Management System

## Microservices Topology
```
[ Web Frontend SPA (HTML/CSS/JS) ]
               |
        [ API Gateway (:4000) ]
    +------+------+------+------+------+------+
    |      |      |      |      |      |      |
  Auth   User  Vehicle Booking Payment Notification
 (:4001)(:4002) (:4003) (:4004) (:4005)  (:4006)
    |      |      |      |      |      |      |
  auth   user  vehicle booking payment notification
   db     db     db      db      db      db
```

## Inter-Service Communication
- **AuthService -> UserService & NotificationService**: Registers user profile + sends welcome notification (+ optional Supabase Email/SMS OTP).
- **VehicleService -> BookingService**: Checks date-range overlap before marking vehicles available.
- **BookingService -> VehicleService & NotificationService**: Quotes pricing (3+ day 5% discount, 7+ day 10% discount, add-ons, 10% tax, deposit), reserves vehicle, records pickup/return mileage & ratings.
- **PaymentService -> BookingService & NotificationService**: Processes Card/UPI/NetBanking/Wallet payment, generates sequential invoice (`INV-2026-XXXX`), confirms booking, and dispatches Email/SMS/In-App confirmation notification.
