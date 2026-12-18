# Smart Event Registration & Seat Booking System
## Project Requirements, Architecture & Implementation Context

**Deadline:** 18 December 2026  
**Time budget:** 45 minutes  
**Priority:** Working core implementation, backend correctness, authentication, and database consistency.

---

## 1. Project Objective

Build a full-stack event registration and seat booking application. Admin users can create and manage events with limited seating capacity. Normal users can browse events, register, view their registrations, and cancel bookings.

The backend and database must prevent duplicate active registrations and overbooking, including when multiple users attempt to book the final seats simultaneously.

## 2. Technology Stack

- Frontend: React.js with Vite
- Styling: Tailwind CSS
- Backend: Node.js + Express.js
- Database: MongoDB + Mongoose
- Authentication: JWT
- Password hashing: bcryptjs
- HTTP client: Axios
- Notifications: react-hot-toast
- Backend validation: express-validator (or an equally consistent validation approach)

Use JavaScript unless the existing repository is already configured for TypeScript. Inspect the existing repository before changing its structure. Do not overwrite useful existing work.

## 3. User Roles

### User
- Register and log in.
- Browse available events.
- Search events by name.
- See event name, description, date, total seats, and available seats.
- Register for an event if seats are available.
- View their own registrations and statuses.
- Cancel an active registration.

### Admin
- Log in using an Admin account.
- Create, edit, and delete events.
- View registrations for each event, including registered user details.
- See total confirmed registrations and remaining seats.
- Admin-only APIs must enforce role authorization on the backend, not merely hide frontend controls.

Never allow public registration to assign the Admin role. Provide a safe way to create the initial admin account, such as a one-time seed script using environment variables. Do not hardcode production credentials.

## 4. Data Models

### User
Fields:
- `_id`: ObjectId
- `name`: required string
- `email`: required, normalized, unique string
- `password`: required hashed password; never return it in API responses
- `role`: enum `Admin` or `User`, default `User`
- timestamps

Indexes:
- Unique index on normalized email.

### Event
Fields:
- `_id`: ObjectId
- `eventName`: required string
- `description`: required string
- `eventDate`: required date
- `totalSeats`: required positive integer
- `availableSeats`: required integer, between zero and totalSeats
- timestamps (including `createdAt`)

Indexes:
- Add appropriate indexes for event date and event name if useful.

### Registration
Fields:
- `_id`: ObjectId
- `userId`: ObjectId reference to User
- `eventId`: ObjectId reference to Event
- `status`: enum `Confirmed` or `Cancelled`
- `registeredAt`: date
- timestamps

Important index and data-model decision:
- Use a unique compound index on `{ userId: 1, eventId: 1 }` if retaining one registration document per user-event pair.
- A cancelled registration is reactivated by changing its status back to `Confirmed`; do not create another document for the same pair.
- This guarantees at most one registration record per user-event pair and prevents duplicate active bookings.
- If choosing a different model that stores booking history as multiple documents, use a partial unique index for active registrations instead. Do not mix these approaches.

## 5. REST API Requirements

All protected routes require a valid JWT. Use a consistent response structure and appropriate HTTP status codes.

### Authentication
- `POST /api/auth/register`
  - Accept name, email, password.
  - Create a normal User account only.
  - Hash password.
- `POST /api/auth/login`
  - Validate credentials.
  - Return a JWT and safe user details.
- Optional: `GET /api/auth/me` to retrieve the logged-in user's profile.

### Events
- `GET /api/events`
  - Return events.
  - Support optional search by event name.
  - Public or authenticated access is acceptable; choose one and apply consistently.
- `POST /api/events` — Admin only
  - Create an event.
  - Set `availableSeats` equal to `totalSeats` on creation; never trust a client-supplied available seat count.
- `PUT /api/events/:id` — Admin only
  - Update event details.
  - Validate changes.
  - Do not allow total seats to be reduced below the number of confirmed registrations.
  - Recalculate available seats safely when total capacity changes.
- `DELETE /api/events/:id` — Admin only
  - Define and enforce a consistent policy for deleting events with confirmed registrations. Prefer preventing deletion while confirmed registrations exist, or explicitly cancel registrations and reconcile data transactionally.
- `GET /api/events/:id/registrations` — Admin only
  - Return registrations and safe user details.
  - Include confirmed count and remaining seats where useful.

### Registrations
- `POST /api/events/:id/register`
  - Authenticated User only.
  - Reject invalid event IDs and missing events.
  - Reject duplicate active registrations.
  - Reject when the event date has passed if this is the chosen business rule.
  - Atomically reserve one seat only if `availableSeats > 0`.
  - Create or reactivate the user's registration.
  - Handle simultaneous requests safely.
- `GET /api/registrations/my`
  - Return only the authenticated user's registrations, with event details.
- `DELETE /api/registrations/:id`
  - Cancel only the authenticated user's own active registration (unless an explicitly authorized admin policy is implemented).
  - Restore exactly one seat.
  - Repeated cancellation must not restore extra seats.

## 6. Critical Booking Logic

### Preferred approach: MongoDB transaction

Use a MongoDB session and transaction to keep the event seat count and registration status in sync.

Registration transaction:
1. Start a session and transaction.
2. Check whether this user already has a registration for this event.
3. If it is already `Confirmed`, reject as a duplicate.
4. Atomically decrement the event seat count using a conditional update equivalent to:
   `findOneAndUpdate({ _id: eventId, availableSeats: { $gt: 0 } }, { $inc: { availableSeats: -1 } }, { new: true, session })`
5. If no event is returned, reject because the event does not exist or has no seats. Distinguish these cases where practical.
6. If a cancelled registration exists, reactivate it. Otherwise create a registration.
7. Commit the transaction.
8. On any error, abort the transaction and end the session.

Cancellation transaction:
1. Start a session and transaction.
2. Find the registration belonging to the authenticated user and ensure its status is `Confirmed`.
3. Change status to `Cancelled` conditionally, so two concurrent cancellation requests cannot both restore a seat.
4. Increment the event's available seats exactly once.
5. Commit. Abort on failure.

**Deployment requirement:** MongoDB multi-document transactions require a replica set or sharded cluster. MongoDB Atlas generally supports transactions on replica-set clusters. Verify the actual database environment.

### If transactions are unavailable

Do not silently use a naive sequence of independent writes. The seat decrement must still be atomic, and every failure path must be handled. Use a robust reservation/rollback strategy and explain its limitations. For this short assessment, prefer MongoDB Atlas and transactions if available.

### Concurrency and duplicate protection

- Never read `availableSeats` in React and rely on that value to authorize a booking.
- Never perform a separate read-then-save seat decrement.
- Use the conditional atomic database update.
- Enforce uniqueness at the database level.
- Handle duplicate-key errors (`E11000`) gracefully.
- Cancellation must be idempotent: only a transition from `Confirmed` to `Cancelled` can increment seats.
- Keep `availableSeats` between `0` and `totalSeats`.
- Do not trust userId, role, or availableSeats sent by the client; derive identity and role from the verified JWT and derive seat values on the server.

## 7. Authentication and Authorization

- Hash passwords with bcryptjs and an appropriate work factor.
- Sign JWTs using a secret stored in environment variables.
- Include user ID and role in the token payload.
- Verify token in authentication middleware.
- Add `requireAdmin` middleware for Admin-only endpoints.
- Do not accept a role from the registration request.
- Do not expose password hashes.
- Use safe error messages; do not reveal whether a password was correct for an existing account.
- Keep secrets out of Git.

Suggested environment variables:

### Backend `.env`
```env
PORT=5000
MONGO_URI=your_mongodb_connection_string
JWT_SECRET=replace_with_a_long_random_secret
JWT_EXPIRES_IN=1d
CLIENT_URL=http://localhost:5173
ADMIN_NAME=Initial Admin
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=use_a_strong_password
```

### Frontend `.env`
```env
VITE_API_URL=http://localhost:5000/api
```

Commit `.env.example` with placeholder values, never the real `.env`.

## 8. Frontend Requirements

Build a clean, responsive, functional dashboard. Keep styling simple and consistent; do not spend the limited time on elaborate animations.

### Shared
- Responsive layout for desktop and mobile.
- Login and registration pages.
- Clear loading, empty, and error states.
- Protected routes.
- Role-aware navigation.
- Toast feedback for success and failure.
- Centralized Axios instance with API base URL and JWT attachment.
- Handle expired/invalid tokens by signing the user out and redirecting to login.

### User dashboard
- List events with event name, description, date, total seats, available seats.
- Search by event name (server-side query preferred).
- Register button disabled visually when no seats remain, but backend remains authoritative.
- Show clear booking success/error feedback.
- My Registrations page showing event details and registration status.
- Cancel button for confirmed registrations.
- Refresh event availability after registration/cancellation.

### Admin dashboard
- Create event form with name, description, date, total seats.
- Edit event details.
- Delete event with confirmation.
- View registrations for a selected event.
- Show confirmed registration count and remaining seats.
- Validate form inputs client-side for usability, but always validate again on the backend.

## 9. Suggested Project Structure

```text
smart-event-booking/
  client/
    src/
      api/
        axios.js
      components/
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
      main.jsx
    .env.example
    package.json
  server/
    src/
      config/
        db.js
      models/
        User.js
        Event.js
        Registration.js
      controllers/
        authController.js
        eventController.js
        registrationController.js
      middleware/
        authMiddleware.js
        errorMiddleware.js
        validate.js
      routes/
        authRoutes.js
        eventRoutes.js
        registrationRoutes.js
      utils/
      app.js
      server.js
      seedAdmin.js
    .env.example
    package.json
  README.md
  PROJECT_REQUIREMENTS.md
```

You may adapt this structure if the existing repository already has a sensible organization.

## 10. Validation Rules

At minimum:
- Name is not empty and has a reasonable maximum length.
- Email is valid and normalized to lowercase.
- Password meets a minimum length (e.g. 8 characters).
- Event name and description are not empty and have maximum lengths.
- Event date is a valid date; reject past dates if required by the chosen rule.
- Total seats is a positive integer.
- MongoDB IDs are validated before database queries.
- Event capacity cannot be reduced below confirmed registrations.
- All authorization checks happen on the server.
- Reject malformed request bodies and unexpected values where practical.

## 11. Error Handling and HTTP Status Codes

Use consistent JSON responses, for example:
```json
{
  "success": false,
  "message": "No seats are available for this event."
}
```

Suggested status codes:
- `200`: successful read/update/cancellation
- `201`: successful creation/registration
- `400`: invalid input or business-rule violation
- `401`: missing/invalid authentication
- `403`: authenticated but not authorized
- `404`: resource not found
- `409`: duplicate registration or conflicting state
- `500`: unexpected server error

Do not send stack traces or secrets to the client in production.

## 12. README and Submission

README should include:
- Project overview and features.
- Tech stack.
- Setup instructions for frontend and backend.
- Environment variable setup.
- How to run the app locally.
- How to seed/create the initial Admin.
- API endpoint summary.
- Explanation of atomic seat updates, duplicate protection, and transaction requirement.
- Screenshots or demo link if available.

Submission must contain:
- Complete React frontend source.
- Complete Node/Express backend source.
- Mongoose schemas and indexes.
- GitHub repository or ZIP.
- Screenshot or short video of working application.

## 13. Implementation Priority (45-minute assessment)

Follow this order. Do not start bonus features until the core flow works.

### P0 — Must work
1. Inspect repository and set up client/server.
2. Connect MongoDB.
3. Implement User, Event, Registration models and indexes.
4. Implement register/login, JWT middleware, and Admin authorization.
5. Implement event listing and Admin CRUD.
6. Implement safe registration with atomic seat decrement and duplicate prevention.
7. Implement cancellation with exactly-once seat restoration.
8. Connect React login, event listing, booking, and My Registrations.
9. Add a basic Admin event creation/listing UI.
10. Test the critical booking cases.

### P1 — If time remains
- Admin registration list.
- Edit/delete event UI.
- Search and date filtering.
- Pagination.
- Rate limiting.
- Basic automated tests.

### P2 — Optional only
- Refresh tokens.
- Advanced analytics.
- Elaborate animations.
- Complex design system.

## 14. Mandatory Test Scenarios

Test these manually or with automated tests:

1. A new user can register and log in.
2. A normal user cannot create, edit, or delete events.
3. An Admin can create an event with a known capacity.
4. A user can book an event with available seats.
5. The available seat count decreases by exactly one.
6. The same user cannot book the same event twice while confirmed.
7. A user can cancel their booking and the seat count increases by exactly one.
8. Repeated cancellation does not increase seats again.
9. A cancelled user can register again if a seat is available.
10. Booking fails when available seats are zero.
11. Two or more concurrent requests for the final seat cannot both succeed.
12. A user cannot cancel another user's registration.
13. A capacity edit cannot make totalSeats lower than confirmed registrations.
14. Invalid IDs and malformed inputs return controlled errors.

For concurrency testing, send multiple booking requests at nearly the same time against an event with one remaining seat. Exactly one request should succeed.

## 15. Instructions to the AI Coding Agent

- First inspect the entire existing repository and identify what is already implemented.
- Create a concise implementation plan, then start coding immediately.
- Do not stop after generating a plan or asking for confirmation.
- Build and connect the frontend and backend end to end.
- Prioritize correctness over visual polish.
- Do not use mock data as a substitute for real API/database functionality.
- Do not leave core flows as TODOs or placeholder buttons.
- Do not claim a feature works unless it has been tested.
- Install only necessary dependencies.
- Create `.env.example` files and ensure `.env`, secrets, and credentials are in `.gitignore`.
- Add useful error handling and loading states.
- Run the backend and frontend, fix build/runtime errors, and test the core flows.
- If a requirement conflicts with the existing project, preserve working code and explain the chosen resolution.
- At completion, report what is implemented, how to run it, required environment variables, tests performed, and any remaining limitations.
