# Multi-Tenant SaaS Task & Billing Platform

A beginner-friendly MERN application. Phase 1 establishes company registration, authentication and isolated company workspaces.

## Phase 1 features
- Register a company and its first Company Admin in one flow.
- Sign in with email and password.
- Passwords are hashed with bcryptjs; API sessions use JWT.
- Authenticated users can load their company workspace.
- Each user belongs to one company. Protected company endpoints derive the tenant from the verified user token, not a client-supplied company ID.

## Project structure
- backend/ — Express API, MongoDB models, authentication and protected routes.
- frontend/ — React + Vite registration, login and workspace UI.

## Requirements
- Node.js 18 or later
- MongoDB Community Server or MongoDB Atlas

## Run locally

### 1. Configure the backend
Open a terminal in the project folder:
```bash
cd backend
npm install
```
Copy `.env.example` to `.env` and set your MongoDB connection string and a long random JWT secret.
```bash
npm run dev
```
The API runs at http://localhost:5000.

### 2. Configure the frontend
Open a second terminal:
```bash
cd frontend
npm install
```
Copy `.env.example` to `.env` if your API is not at the default URL.
```bash
npm run dev
```
Open the local URL printed by Vite (normally http://localhost:5173).

## API endpoints
| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| GET | /api/health | Public | API health check |
| POST | /api/auth/register | Public | Create company and first admin |
| POST | /api/auth/login | Public | Authenticate |
| GET | /api/auth/me | Bearer token | Get current user |
| GET | /api/company/workspace | Bearer token | Load current user's company workspace |

Registration JSON:
```json
{
  "name": "Alex Johnson",
  "email": "alex@example.com",
  "password": "password123",
  "companyName": "Acme Studio"
}
```

## Beginner notes
1. A Company document represents one tenant (one customer organization).
2. The User document contains a reference to its Company.
3. The requireAuth middleware verifies the JWT and loads the user's company.
4. Company routes use that authenticated company reference. Later tenant-owned collections (projects, tasks, invoices) should also store a company reference and always query by it.

## Current scope and next phase
Phase 1 creates only the initial Company Admin. Employee invitations, additional roles, projects, tasks, billing, email verification, password reset, production cookie-based sessions, rate limiting and automated tests are future work. Before production, use HTTPS, secure HttpOnly cookies or another carefully reviewed token-storage approach, rate limiting, input validation and a managed secret store.
