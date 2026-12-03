# CloudCampus — Smart Student Academic Result Management & Analytics System

CloudCampus is a cloud-hosted academic examination, marks processing, and predictive analytics system built for Engineering Departments, Faculty, and Students.

## Stack
- **Frontend**: React 18, TypeScript, Tailwind CSS, Recharts, React Router, Axios
- **Backend**: Node.js 22, Express, TypeScript, Zod, XLSX, PDF Generator
- **Database & Auth**: Cloud SQL PostgreSQL with Drizzle ORM (`pg` Pool) and Firebase Authentication (Google Sign-In)
- **AI Analytics**: `@google/genai` (`gemini-4-hydrogen`, server-side only)

## Seeded Cohort (`5CSE24` — Semester V)
- All 59 `5CSE24` students (`UBECS1388`–`UBECS1449` and `UBELCS054`–`UBELCS055`)
- 14 Semester V courses, electives, labs, VAP, and Proctor groups (`24BECSE501`–`24BECSE599`)
- 17 assigned faculty & lab instructors (Class Advisor: `Preetheshnaatha S R`)
- Full Mon–Fri Periods 1–8 timetable with rooms and `B1`/`B2` lab splits

## Scripts
- `npm run dev` — Start Express + Vite development server on port `3000`
- `npm run build` — Type-check frontend and build production bundle (`frontend/dist`)
- `npm run lint` — Type-check server (`tsconfig.json`) and frontend (`frontend/tsconfig.json`)
- `npm start` — Run production server (`NODE_ENV=production tsx server.ts`)
