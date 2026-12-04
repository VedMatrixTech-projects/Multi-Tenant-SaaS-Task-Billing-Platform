# Multi-Tenant SaaS Task & Billing Platform

Beginner-friendly MERN application developed in phases.

## Phase 1
Company registration, secure login, JWT authentication and private company workspaces.

## Phase 2 – Role-Based Access & Employee Management
- Super Admin dashboard with company and user totals.
- Company Admin dashboard with team counts.
- Employee and Project Manager invitation links (valid for 7 days).
- Invitation acceptance creates the account with the invited role and company.
- Company Admin can list team members, change employee/project-manager roles, deactivate and reactivate accounts.
- API role middleware protects privileged endpoints.
- Every company employee query is scoped by the authenticated user's company ID.
- Super Admin account is created through a local seed script and is not a member of a tenant company.
- Super Admin can activate/deactivate a company; inactive company users are blocked from tenant endpoints.

## Run locally
Requirements: Node.js 18+ and MongoDB.

### Backend
```bash
cd backend
npm install
```
Copy `.env.example` to `.env`. Set MONGO_URI, a long random JWT_SECRET, and the SUPER_ADMIN_NAME, SUPER_ADMIN_EMAIL and SUPER_ADMIN_PASSWORD values.
```bash
npm run create-super-admin
npm run dev
```
The API runs on http://localhost:5000.

### Frontend
In a second terminal:
```bash
cd frontend
npm install
npm run dev
```
Open http://localhost:5173.

## Main API endpoints
| Method | Endpoint | Access |
|---|---|---|
| POST | /api/auth/register | Public company signup |
| POST | /api/auth/login | Public |
| GET | /api/auth/me | Signed in |
| POST | /api/auth/accept-invitation | Public invitation token |
| GET | /api/company/dashboard | Company Admin |
| GET | /api/company/employees | Company Admin |
| POST | /api/company/invitations | Company Admin |
| PATCH | /api/company/employees/:id | Company Admin, own tenant only |
| DELETE | /api/company/invitations/:id | Company Admin, own tenant only |
| GET | /api/super-admin/dashboard | Super Admin |
| PATCH | /api/super-admin/companies/:id/status | Super Admin |

## Role rules
- SUPER_ADMIN: platform-wide company overview and company activation control.
- COMPANY_ADMIN: manage members and invitations within their own company.
- PROJECT_MANAGER: team role reserved for project-management features in the next phase.
- EMPLOYEE: basic team member role.

## Invitation delivery
This phase creates a secure, single-use invitation URL and displays it to the Company Admin to copy and share. No email provider is connected yet. Add email delivery before production use.

## Important production hardening
Before public deployment, add email verification, password reset, rate limiting, schema validation, audit logs, secure HttpOnly cookie sessions, CSRF protection where applicable, invitation resend/revocation UI, and automated tests. Configure HTTPS and protect the Super Admin seed credentials.
