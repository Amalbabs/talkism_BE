# Talkism ERP API

Express and MongoDB backend for employee management and self-service. This guide covers the HTTP API and includes a `fetch` client for a React frontend.

## Local setup

Use Node.js 22.15.0 or later and a running MongoDB instance. Install the dependencies with `npm ci`, then configure `.env` in the backend directory.

```dotenv
PORT=3000
MONGO_URI=mongodb://127.0.0.1:27017/talkism_erp
JWT_SECRET=<generate a random secret of at least 32 bytes>
CORS_ORIGINS=http://localhost:5173
SUPERADMIN_EMAIL=admin@example.com
SUPERADMIN_PASSWORD=<choose a strong password>
```

Replace the placeholder values before running `npm run dev` or `npm start`. Set the SuperAdmin credentials when the database has no SuperAdmin. The backend creates that account at startup. Keep the database URI, JWT secret, and bootstrap credentials in the backend environment.

The default API base URL is `http://localhost:3000`. Set `CORS_ORIGINS` to the exact browser origin of your React app, including its scheme and port. Use commas for multiple origins. For example, `http://localhost:5173` and `http://127.0.0.1:5173` are different origins.

For the Netlify frontend, add `https://talkismlive.netlify.app` to `CORS_ORIGINS` on the Render backend service and save with a deploy. An origin contains the scheme and hostname, so leave `/login` out of the value. When `CORS_ORIGINS` is unset, the backend defaults to the Netlify origin.

## Endpoints

| Method | Path | Access | Request | Success |
| --- | --- | --- | --- | --- |
| `POST` | `/api/auth/login` | Public | JSON with `email` and `password` | `200` with `token` and `user` |
| `GET` | `/api/employees/me` | Employee or SuperAdmin | No body | `200` with your account |
| `PUT` | `/api/employees/me` | Employee or SuperAdmin | JSON with personal fields | `200` with your updated account |
| `PUT` | `/api/employees/me/password` | Employee or SuperAdmin | JSON with `newPassword` | `200` with a confirmation message |
| `GET` | `/api/employees` | SuperAdmin | Optional query parameters | `200` with `employees`, `total`, `page`, and `limit` |
| `POST` | `/api/employees` | SuperAdmin | JSON with employee fields | `201` with the new employee |
| `GET` | `/api/employees/:id` | SuperAdmin | Employee `id` in the path | `200` with the employee |
| `PUT` | `/api/employees/:id` | SuperAdmin | Employee `id` and JSON with editable fields | `200` with the updated account |
| `DELETE` | `/api/employees/:id` | SuperAdmin | Employee `id` in the path | `200` with `{"message":"Employee deleted."}` |

Use the returned `id` (a MongoDB ObjectId string) for `:id`. `employeeId` is the employee's business identifier. The management routes list and target accounts with the `employee` role, including inactive accounts. Both roles use `/me` for their own account.

### Login

Send `Content-Type: application/json` and a body such as this to `POST /api/auth/login`.

```json
{
  "email": "admin@example.com",
  "password": "<your password>"
}
```

The response contains a JWT and a user summary.

```json
{
  "token": "<JWT>",
  "user": {
    "id": "507f1f77bcf86cd799439011",
    "name": "SuperAdmin",
    "email": "admin@example.com",
    "role": "superadmin"
  }
}
```

Send `Authorization: Bearer <JWT>` on every employee API request. Tokens expire after one hour. Changing an account's password, role, or status invalidates its existing tokens. The frontend should clear the session on a protected `401` response and prompt the user to sign in again. Signing out clears the token and user state in React.

### Create an employee

`POST /api/employees` requires `name`, `email`, and `password`. You can also send `employeeId`, `department`, `designation`, `phone`, and `address`. The backend generates `employeeId` when omitted and sets `role` to `employee` and `status` to `active`.

```json
{
  "name": "Asha Rao",
  "email": "asha@example.com",
  "password": "<employee password>",
  "employeeId": "EMP-1042",
  "department": "Finance",
  "designation": "Analyst",
  "phone": "+91 55501 23456",
  "address": "Bengaluru"
}
```

### Update an account

Both `PUT` endpoints accept partial updates. Send a nonempty JSON object with string values and include only the fields you want to change.

| Endpoint | Accepted fields |
| --- | --- |
| `PUT /api/employees/me` | `name`, `phone`, `address`, `password` |
| `PUT /api/employees/:id` | `name`, `email`, `password`, `employeeId`, `department`, `designation`, `phone`, `address`, `status`, `role` |

For `/me`, a user can send `{"phone":"+91 55501 23456"}` to update their phone. For `/:id`, a SuperAdmin can send `{"department":"Operations","status":"inactive"}`. `status` accepts `active` or `inactive`. `role` accepts `employee` or `superadmin`. An employee promoted to `superadmin` drops out of the employee list and `/:id` management routes.

### Change your password

Call `PUT /api/employees/me/password` with a valid Bearer token for your own account and `Content-Type: application/json`. Send `newPassword` as a string with at least 8 characters and at most 72 UTF-8 bytes.

```json
{
  "newPassword": "<your new password>"
}
```

The API returns `200` with `{"message":"Password changed. Sign in again."}` and invalidates the account's existing tokens. A validation error returns `400`, and a missing or invalid token returns `401`.

With the React session hook below, submit the change and clear the session after it succeeds.

```js
await request('/api/employees/me/password', {
  method: 'PUT',
  body: { newPassword },
});
signOut();
```

### Field limits

| Field | Validation |
| --- | --- |
| `name` | Up to 150 characters |
| `email` | Valid email format, up to 254 characters with up to 64 before `@`. Trimmed, normalized to lowercase, and unique. |
| `password` | At least 8 characters when creating or updating and at most 72 UTF-8 bytes |
| `employeeId` | Up to 64 characters, unique and normalized to uppercase. Starts with a letter or digit and may contain letters, digits, `_`, and `-`. `SUPERADMIN-BOOTSTRAP` is reserved. |
| `department`, `designation` | Up to 100 characters each |
| `phone` | Optional string with 7 to 15 digits and up to 40 characters. Accepts a leading `+`, spaces, dashes, periods, and parentheses around digit groups. Send `""` to clear it. |
| `address` | Up to 500 characters |

### List employees

For example, `GET /api/employees?department=Finance&search=asha&page=1` returns up to 25 matching employees on the first page.

| Query parameter | Behavior |
| --- | --- |
| `name` | Case-insensitive substring match on name, up to 150 characters |
| `department` | Case-insensitive exact department match, up to 100 characters |
| `search` | Case-insensitive substring match on name or department, up to 150 characters |
| `page` | Whole number from 1 to 10000, defaults to 1 |
| `limit` | Whole number from 1 to 100, defaults to 25 |

Filters combine when supplied together. The list is sorted by name with `id` as a tiebreaker. `total` counts all matching accounts before pagination.

```json
{
  "employees": [
    {
      "id": "507f1f77bcf86cd799439012",
      "employeeId": "EMP-1042",
      "name": "Asha Rao",
      "email": "asha@example.com",
      "department": "Finance",
      "designation": "Analyst",
      "phone": "+91 55501 23456",
      "address": "Bengaluru",
      "role": "employee",
      "status": "active",
      "createdAt": "2026-12-01T09:00:00.000Z",
      "updatedAt": "2026-12-01T09:00:00.000Z"
    }
  ],
  "total": 1,
  "page": 1,
  "limit": 25
}
```

The create, fetch, and update endpoints return a single account object like the item above. Optional profile fields can be absent. Account responses exclude passwords and session data.

### Errors

API errors use `{ "error": "message" }`. Model validation errors also include `fields`, an array of field names, such as `{ "error": "Validation failed.", "fields": ["email"] }`.

| Status | Meaning |
| --- | --- |
| `400` | Invalid input, such as malformed JSON, an unsupported field, or an invalid `id` |
| `401` | Invalid login credentials, or a missing, expired, or invalid employee API token |
| `403` | The current role cannot access the endpoint |
| `404` | Employee or route not found |
| `409` | Duplicate email or employee ID, or the account changed during the request. Reload the account before retrying a stale edit. |
| `413` | JSON body exceeds 16 KB |
| `415` | Unsupported request encoding or charset |
| `429` | Login rate limit reached. The limit is 20 unsuccessful requests per 15 minutes per IP. |
| `500` | Unexpected server error |

## React integration

Copy this into `src/api.js` in your frontend and set `API_BASE_URL` to the backend URL for your environment.

```js
const API_BASE_URL = 'http://localhost:3000';

export async function api(path, { method = 'GET', token, body, signal } = {}) {
  const headers = new Headers({ Accept: 'application/json' });
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (body !== undefined) headers.set('Content-Type', 'application/json');

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal,
  });

  const contentType = response.headers.get('content-type') ?? '';
  const data = contentType.includes('application/json') ? await response.json() : null;
  if (!response.ok) {
    const error = new Error(data?.error ?? `Request failed (${response.status})`);
    error.status = response.status;
    error.fields = data?.fields ?? [];
    throw error;
  }

  return data;
}
```

Use this hook in a React auth provider or a component that owns the session. Call `signIn` with values from the login form and display `error.message` in your form if the request fails. The example keeps the token in React state, so a page reload requires signing in again.

```js
import { useState } from 'react';
import { api } from './api.js';

export function useErpSession() {
  const [session, setSession] = useState(null);

  async function signIn(email, password) {
    const nextSession = await api('/api/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    setSession(nextSession);
    return nextSession.user;
  }

  function signOut() {
    setSession(null);
  }

  async function request(path, options = {}) {
    try {
      return await api(path, { ...options, token: session?.token });
    } catch (error) {
      if (error.status === 401) {
        setSession((current) => (current === session ? null : current));
      }
      throw error;
    }
  }

  return { user: session?.user ?? null, signIn, signOut, request };
}
```

After signing in, `await request('/api/employees/me')` loads the full profile. For the SuperAdmin list, create query parameters with `new URLSearchParams({ page: '1', search: 'asha' })` and call `await request('/api/employees?' + params)` to use the default page size of 25. Use `user.role === 'superadmin'` to show management controls. The backend checks authorization on every request.
