# CloudCampus — Security, Compliance & Data Privacy Standard

> Security specifications, access control models, and data protection policies for CloudCampus.

---

## 1. Authentication & Session Management

- **Password Hashing**: Bcrypt with work factor cost 12 (`rounds=12`) ensuring brute-force resistance. Passwords are never stored in plaintext or logged.
- **JSON Web Tokens (JWT)**:
  - Short-lived Access Tokens (default: 60 minutes) signed with HMAC-SHA256 (`HS256`).
  - Long-lived Rotating Refresh Tokens (default: 7 days) stored securely in `localStorage` / HTTP-only cookies.
  - Revocation: Deactivated user accounts (`is_active = FALSE`) immediately invalidate all token refresh requests.

---

## 2. Role-Based Access Control (RBAC) & Student Data Isolation

### Strict Backend Authorization Enforced at API Layer:
- **`AdminUser`**: Full institution administrative access.
- **`FacultyUser`**: Scoped to courses, subjects, attendance registers, and assignments taught by the faculty.
- **`StudentUser`**: **Strictly isolated**. Student endpoints enforce ownership checks:
  ```python
  if current_user.role == UserRole.STUDENT:
      if not current_user.student or current_user.student.id != target_student_id:
          raise HTTPException(status_code=403, detail="Students can only access their own records")
  ```
- **Automated Verification**: Verified via unit tests in `tests/backend/test_permissions.py` — attempts by Student A to view Student B's profile, attendance, or marks are rejected with `403 Forbidden`.

---

## 3. AI Assistant Security & Privacy Scoping

- **No Peer Data Access**: The AI chatbot backend compiles an authorized context snapshot containing ONLY the authenticated student's enrolled subjects, attendance, upcoming exams, pending coursework, and scores.
- **Zero Raw Database Access for LLM**: The LLM provider is never given direct SQL or connection string access. It receives sanitized, scoped prompt parameters.
- **No PII Leaks**: Sensitive student data (home address, guardian phone numbers) is excluded from AI prompts.

---

## 4. Network & Application Defenses

- **CORS Policy**: Configured in `app/middleware/cors.py` with explicit allowed origin whitelist.
- **Rate Limiting**: Sliding window rate limiting (`120 requests/minute`) on all public endpoints.
- **SQL Injection Prevention**: 100% parameterized queries via SQLAlchemy 2.0 ORM.
- **Secure File Upload Validation**: Restricted extensions (`.pdf`, `.docx`, `.zip`, `.png`, `.jpg`), file signature checks, and 25 MB max payload ceiling.
- **Audit Logging**: Immutable logging in `audit_logs` tracking user, action, entity mutated, IP address, and timestamp.
