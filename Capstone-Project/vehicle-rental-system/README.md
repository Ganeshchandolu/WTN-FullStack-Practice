# DriveFlow — Vehicle Rental Management System

An online **Vehicle Rental Management System** built with **6 independent Node.js microservices**, an **API Gateway**, isolated per-service data stores (database-per-service pattern), and a modern responsive web interface — with **zero external npm dependencies**.

---

## Quick Start

Requires **Node.js 18+**.

```bash
npm start
```

Open **http://localhost:4000** in your browser.

### Demo Credentials
| Role | Email | Password |
| :--- | :--- | :--- |
| **Customer** | `alex@driveflow.io` | `Customer@123` |
| **Customer** | `maya@driveflow.io` | `Customer@123` |
| **Administrator** | `admin@driveflow.io` | `Admin@123` |

*(You can also register a brand-new customer account from the Sign In modal or use the one-click Quick Demo fill buttons.)*

### Supabase OTP Login (Email & Phone SMS)

The Sign In modal includes **Continue with Supabase OTP (Email / SMS)** powered by Supabase Auth REST APIs with zero extra npm dependencies.

- **Without keys configured (Dev Mode)**: A 6-digit OTP is shown inside the modal so you can test the full login flow immediately.
- **For live Supabase OTP delivery**:
  1. Copy `.env.example` to `.env`.
  2. In your Supabase Dashboard go to **Project Settings → API** and paste `SUPABASE_URL` and `SUPABASE_ANON_KEY` into `.env`.
  3. Enable **Email** (include `{{ .Token }}` in the Email Template for 6-digit OTPs) and/or **Phone** SMS provider under **Authentication → Sign In / Providers**.
  4. **Restart** the server (`Ctrl+C`, then `npm run dev`).

---

## Microservices Architecture

| Service | Port | Data Store | Responsibility |
| :--- | :---: | :--- | :--- |
| **APIGateway** | `4000` | — | Reverse proxy (`/api/*`), blocks `/internal/*`, aggregates `/api/health`, serves web UI |
| **AuthService** | `4001` | `data/auth-db.json` | Customer registration, login, `scrypt` password hashing, HS256 JWT issuance & verification |
| **UserService** | `4002` | `data/user-db.json` | Customer/admin profiles, driver license info, status management, rental summary stats |
| **VehicleService** | `4003` | `data/vehicle-db.json` | Fleet CRUD (Admin), category/spec search, date-range availability checking via `BookingService` |
| **BookingService** | `4004` | `data/booking-db.json` | Quote & pricing engine, reservation locking, double-booking prevention, pickup/return desk, history & feedback |
| **PaymentService** | `4005` | `data/payment-db.json` | Multi-method payments (Card/UPI/Net Banking/Wallet), invoice generation (`INV-2026-XXXX`), refunds |
| **NotificationService** | `4006` | `data/notification-db.json` | Multi-channel confirmation alerts (`In-App`, `Email`, `SMS`), read/unread tracking |

Each microservice can also be started independently via `npm run service:<name>`.

---

## Functional Modules Covered

1. **Customer Registration and Login** (`AuthService` + `UserService` + `NotificationService`)
2. **Vehicle Management — Add, Update, Delete & View** (`VehicleService`, Admin RBAC)
3. **Vehicle Search and Availability Checking** (`VehicleService` ↔ `BookingService` overlap check)
4. **Vehicle Booking and Reservation** (`BookingService` atomic conflict prevention)
5. **Rental Duration and Pricing Calculation** (Base rate, automatic 5% discount for 3–6 days / 10% for 7+ days, add-ons, 10% tax, refundable deposit)
6. **Payment and Invoice Management** (`PaymentService` transaction ledger, printable invoices, refunds)
7. **Vehicle Pickup and Return Management** (Odometer, fuel/charge level, excess mileage, late & damage fees)
8. **Booking History and Feedback** (Lifecycle stepper, 1–5 star ratings synced back to `VehicleService`)

---

## Case Study Scenario: 3-Day Car Rental

Click **Try 3-Day Case Study** in the hero banner to launch the guided 4-step walkthrough:

1. **Search**: Filters available vehicles for a 3-day window (automatic 5% multi-day discount applied).
2. **Reserve & Price**: Choose optional add-ons (Insurance, GPS, Child Seat, Extra Driver) and review the live server-calculated quote.
3. **Pay & Invoice**: Complete payment via Card, UPI, Net Banking, or Wallet to generate a sequential printable invoice (`INV-2026-XXXX`).
4. **Confirmation Notification**: `PaymentService` confirms the booking with `BookingService` and dispatches an `In-App`, `Email`, and `SMS` confirmation via `NotificationService`.

---

## Automated End-to-End Verification

Run the automated test suite (uses an isolated temporary database directory):

```bash
npm test
```

Verifies:
- Health of all 6 microservices + API Gateway
- Gateway security blocking `/internal/*` endpoints
- Registration, login, and RBAC enforcement
- Vehicle CRUD (add, update, delete)
- Full 3-day Case Study flow (search → quote → book → double-booking prevention → pay → invoice → confirmation notification)
- Pickup & return workflow with mileage computation
- Customer feedback & vehicle review aggregation
