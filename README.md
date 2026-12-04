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

## Phase 3 – Project & Task Management
- Company Admins create projects and assign an active Project Manager from their own company.
- Project Managers see only projects assigned to them and can create tasks within those projects.
- Tasks are assigned to active employees in the same company, with descriptions, priority and due dates.
- Kanban workflow: TODO, IN_PROGRESS, REVIEW and DONE.
- Employees see only projects/tasks assigned to them and can update their own task status.
- Company Admins and the assigned Project Manager can manage task details and assignments.
- Project Managers, assigned employees and Company Admins can add task comments and attach supporting documents through HTTP(S) links (file storage/upload is not configured).
- Project and task queries are tenant-scoped on the server; IDs from another company cannot be used to access records.
- Project list shows task counts by status for progress tracking.

### Phase 3 API endpoints
| Method | Endpoint | Access |
|---|---|---|
| GET | /api/projects | Signed-in tenant users (role-scoped) |
| POST | /api/projects | Company Admin |
| GET | /api/projects/:projectId/tasks | Project Admin/Manager or assigned employee |
| POST | /api/projects/:projectId/tasks | Company Admin or assigned Project Manager |
| PATCH | /api/tasks/:taskId | Company Admin, assigned Project Manager, or assigned employee (status only) |
| POST | /api/tasks/:taskId/comments | Company Admin, assigned Project Manager, or assigned employee |
| POST | /api/tasks/:taskId/attachments | Company Admin, assigned Project Manager, or assigned employee |
| GET | /api/team-members | Company Admin or Project Manager |

## Phase 4 – Billing, Subscription Plans & Invoicing
- Company Admins can view Free, Starter and Pro plans with monthly/yearly INR pricing; backend enforcement applies team-member and project caps per plan.
- Each tenant has its own subscription record and billing period.
- Selecting a paid plan creates a tenant-scoped invoice and marks the subscription as awaiting payment.
- Company Admins can create custom invoices with line items, quantities, unit prices, tax percentage and due dates.
- Invoice history, outstanding totals, payment status, manual payment recording and voiding are supported.
- Billing endpoints are protected by authentication, Company Admin role checks and company-scoped queries.
- Payment recording is manual. No payment gateway, automatic recurring collection, tax filing, or automatic renewal is configured.

### Phase 4 API endpoints
| Method | Endpoint | Access |
|---|---|---|
| GET | /api/billing/plans | Signed-in Company Admin |
| GET | /api/billing/overview | Company Admin, own tenant |
| PUT | /api/billing/subscription | Company Admin, own tenant |
| POST | /api/billing/invoices | Company Admin, own tenant |
| POST | /api/billing/invoices/:id/mark-paid | Company Admin, own tenant |
| POST | /api/billing/invoices/:id/void | Company Admin, own tenant |
| POST | /api/billing/subscription/cancel | Company Admin, own tenant |

## Phase 5 – Notifications & Audit Logs
- Tenant-scoped in-app notifications for project assignment, task assignment, task updates and comments.
- Users can view unread counts, refresh notifications, mark individual notifications read or mark all as read.
- Company Admins can review a tenant-scoped audit trail for invitations, member changes, project/task actions, subscription changes and invoice actions.
- Notification and audit records are isolated by company and recipient; audit history is read-only through the API.

### Phase 5 API endpoints
| Method | Endpoint | Access |
|---|---|---|
| GET | /api/notifications | Signed-in tenant user, own notifications |
| PATCH | /api/notifications/:id/read | Signed-in user, own notification |
| POST | /api/notifications/read-all | Signed-in user, own notifications |
| GET | /api/audit | Company Admin, own company |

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
- PROJECT_MANAGER: manages tasks in projects assigned by the Company Admin.
- EMPLOYEE: basic team member role.

## Invitation delivery
This phase creates a secure, single-use invitation URL and displays it to the Company Admin to copy and share. No email provider is connected yet. Add email delivery before production use.

## Important production hardening
Before public deployment, add email verification, password reset, rate limiting, schema validation, audit logs, secure HttpOnly cookie sessions, CSRF protection where applicable, invitation resend/revocation UI, and automated tests. Configure HTTPS and protect the Super Admin seed credentials.


## Production deployment

### Frontend on Netlify
This repository includes a root `netlify.toml`. Connect the public GitHub repository to Netlify and use:
- Production branch: `main`
- Base directory: `frontend`
- Build command: `npm run build`
- Publish directory: `dist` (relative to the frontend base directory)

Add the following Netlify environment variable before deploying:
- `VITE_API_URL` = `https://YOUR-BACKEND-HOST/api`

The frontend is a static React/Vite application. Netlify does **not** host the Express API or MongoDB database. The production API URL must be public HTTPS and reachable from the browser. Vite embeds this variable at build time, so trigger a fresh deploy after changing it.

### Backend hosting
Deploy the `backend` directory to a Node.js host (for example Render or Railway), attach a MongoDB database, and configure:
- `MONGO_URI`: production MongoDB connection string
- `JWT_SECRET`: long, unique random secret
- `CLIENT_URL`: exact public Netlify site origin, without a trailing slash (for example `https://your-site.netlify.app`)
- `SUPER_ADMIN_NAME`, `SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_PASSWORD`: secure initial platform administrator credentials

Use the host's assigned HTTPS domain as the value of `VITE_API_URL` plus `/api`. Confirm the API health endpoint returns JSON at `https://YOUR-BACKEND-HOST/api/health`. Run the Super Admin seed command once from the backend deployment environment if required by your hosting provider.

### Public access and security
The GitHub repository and frontend site can be public. Application dashboards and company data remain protected by authentication and tenant-scoped API authorization. Do not put database credentials, JWT secrets, or Super Admin passwords in frontend environment variables or commit them to Git. Keep the backend and database credentials private.
