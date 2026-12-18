# EventFlow — Smart Event Registration & Seat Booking System

A full-stack MERN (MongoDB, Express.js, React.js, Node.js) event registration and seat booking platform featuring role-based access control (Admin & User), JWT authentication, atomic seat management, duplicate-booking protection, and concurrency safety under simultaneous booking requests.

---

## Key Features

### User Features
- **Authentication:** Secure registration and login with `bcryptjs` password hashing and JWT tokens.
- **Event Discovery:** Browse upcoming events with live seat availability indicators and server-side search by event name.
- **Seat Booking:** Reserve a seat with real-time availability updates and clear error/success notifications.
- **My Registrations:** View booking history (`Confirmed` / `Cancelled`), event schedules, and cancel active bookings with confirmation dialogs.
- **Re-registration:** Cancelled registrations can be reactivated if seats remain available without creating duplicate records.

### Admin Features
- **Event Management:** Create, edit, and delete events with server-side validation.
- **Capacity Safeguards:** Server sets `availableSeats = totalSeats` on creation, prevents reducing `totalSeats` below confirmed bookings, and prevents deleting events with active confirmed registrations.
- **Attendee Management:** View registered attendees, confirmation counts, and remaining seats per event.

---

## Technology Stack

- **Frontend:** React 18, Vite, Tailwind CSS, Axios, React Router DOM, React Hot Toast, Lucide Icons
- **Backend:** Node.js, Express.js, Mongoose, JWT (`jsonwebtoken`), `bcryptjs`, `express-validator`, `helmet`, `cors`
- **Database:** MongoDB (Replica Set recommended for multi-document ACID transactions; atomic conditional fallback included for standalone instances)
- **Testing:** Node.js built-in test runner (`node --test`), `supertest`, `mongodb-memory-server` (`MongoMemoryReplSet`)

---

## Project Structure

```text
event-registration-task/
  client/
    src/
      api/
        axios.js
      components/
        ConfirmDialog.jsx
        EmptyState.jsx
        Layout.jsx
        LoadingSpinner.jsx
        StatusBadge.jsx
      context/
        AuthContext.jsx
      pages/
        Login.jsx
        Register.jsx
        user/
          UserDashboard.jsx
          MyRegistrations.jsx
        admin/
          AdminDashboard.jsx
          EventForm.jsx
          EventRegistrations.jsx
      routes/
        ProtectedRoute.jsx
      App.jsx
      index.css
      main.jsx
    .env.example
    index.html
    package.json
    postcss.config.js
    tailwind.config.js
    vite.config.js
  server/
    src/
      config/
        db.js
      controllers/
        authController.js
        eventController.js
        registrationController.js
      middleware/
        authMiddleware.js
        errorMiddleware.js
        validate.js
      models/
        User.js
        Event.js
        Registration.js
      routes/
        authRoutes.js
        eventRoutes.js
        registrationRoutes.js
      utils/
        AppError.js
        asyncHandler.js
        transactionHelper.js
      app.js
      seedAdmin.js
      server.js
    tests/
      api.test.js
    .env.example
    package.json
  .gitignore
  PROJECT_REQUIREMENTS.md
  README.md
```

---

## Environment Variables

### Backend (`server/.env`)
Copy `server/.env.example` to `server/.env` and fill in your values:

```env
PORT=5000
MONGO_URI=mongodb://127.0.0.1:27017/smart_event_booking
JWT_SECRET=replace_with_a_long_random_secret_at_least_32_chars
JWT_EXPIRES_IN=1d
CLIENT_URL=http://localhost:5173
ADMIN_NAME=Initial Admin
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=ChangeMeStrong123!
```

### Frontend (`client/.env`)
Copy `client/.env.example` to `client/.env`:

```env
VITE_API_URL=http://localhost:5000/api
```

> **Security Note:** `.env` files are listed in `.gitignore` and must never be committed to version control.

---

## Setup & Running Locally

### 1. Install Dependencies

```bash
# Install backend dependencies
cd server
npm install

# Install frontend dependencies
cd ../client
npm install
```

### 2. Configure Environment & Seed Initial Admin

Public registration (`POST /api/auth/register`) strictly creates `User` accounts and rejects attempts to self-assign the `Admin` role. To create the initial Admin account:

1. Ensure `MONGO_URI`, `ADMIN_NAME`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` are configured in `server/.env`.
2. Run the idempotent admin seed script:

```bash
cd server
npm run seed:admin
```

### 3. Run the Backend & Frontend

```bash
# Terminal 1 — Start backend API (default port 5000)
cd server
npm run dev

# Terminal 2 — Start React dev server (default port 5173)
cd client
npm run dev
```

---

## API Endpoint Summary

### Authentication
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Public | Register a normal `User` account |
| `POST` | `/api/auth/login` | Public | Authenticate user/admin and return JWT |
| `GET` | `/api/auth/me` | Authenticated | Return current authenticated user profile |

### Events
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/events` | Public | List events (supports `?search=...` and `?upcoming=true`) |
| `GET` | `/api/events/:id` | Public | Get single event details |
| `POST` | `/api/events` | Admin | Create an event (`availableSeats` initialized to `totalSeats`) |
| `PUT` | `/api/events/:id` | Admin | Update event details and safely recalculate `availableSeats` |
| `DELETE` | `/api/events/:id` | Admin | Delete event (blocked if confirmed registrations exist) |
| `GET` | `/api/events/:id/registrations` | Admin | View registrations, confirmed count, and remaining seats |

### Registrations
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/events/:id/register` | User | Atomically book a seat or reactivate a cancelled booking |
| `GET` | `/api/registrations/my` | Authenticated | List current user's registrations with event details |
| `DELETE` | `/api/registrations/:id` | Owner | Cancel own confirmed registration and restore 1 seat |

---

## Concurrency, Duplicate Protection & Transaction Architecture

1. **Single-Document Registration Model with Compound Unique Index:**
   - `Registration` enforces a unique compound index on `{ userId: 1, eventId: 1 }`.
   - Cancelled bookings are reactivated (`Cancelled` → `Confirmed`) rather than inserting duplicate documents.
2. **Atomic Conditional Seat Decrement:**
   - Seat reservation never reads `availableSeats` in application memory and saves a decremented number. Instead, it uses:
     ```js
     Event.findOneAndUpdate(
       { _id: eventId, availableSeats: { $gt: 0 } },
       { $inc: { availableSeats: -1 } },
       { new: true, session }
     )
     ```
   - This guarantees `availableSeats` can never drop below `0`, even under concurrent requests for the final seat.
3. **Exactly-Once Seat Restoration on Cancellation:**
   - Cancellation atomically transitions `status` from `Confirmed` to `Cancelled` using `{ _id: regId, userId, status: 'Confirmed' }`. Only the winning transition increments `availableSeats` by `1` (bounded by `availableSeats < totalSeats`). Repeated or concurrent cancel calls receive `409 Conflict` and never over-restore seats.
4. **MongoDB ACID Transactions & Fallback:**
   - At startup, `server/src/config/db.js` runs `{ hello: 1 }` to detect whether the MongoDB deployment is a Replica Set or `mongos` cluster (such as MongoDB Atlas).
   - When transactions are supported, `transactionHelper.js` runs booking/cancellation/event-update workflows inside a MongoDB session/transaction with automatic retry on transient `WriteConflict` errors.
   - If connected to a standalone MongoDB instance without replica-set transactions, operations fall back to atomic conditional updates paired with compensating rollbacks (e.g., restoring the decremented seat if registration persistence fails). For full multi-document ACID guarantees in production, run MongoDB as a Replica Set or MongoDB Atlas cluster.

---

## Automated Testing

Run the integration and concurrency test suite (uses `MongoMemoryReplSet` to verify ACID transactions and simultaneous final-seat contention):

```bash
cd server
npm test
```
