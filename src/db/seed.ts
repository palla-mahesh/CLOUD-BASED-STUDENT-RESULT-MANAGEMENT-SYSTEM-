import { count } from 'drizzle-orm';
import { db } from './index.ts';
import {
  academicYears,
  attendance,
  auditLogs,
  courses,
  departments,
  enrollments,
  examinations,
  faculty,
  facultyAllocations,
  grades,
  marks,
  notifications,
  revaluationRequests,
  semesters,
  students,
  subjects,
  timetableSlots,
  users,
} from './schema.ts';
import { computeMarkEvaluation, GRADE_SCALE, recalculateSemesterResults } from './academic-engine.ts';

export const CSE24_ROSTER: Array<{ srn: string; name: string; isLateral?: boolean }> = [
  { srn: '24SUUBECS1388', name: 'NUTHAN GOWDA S P' },
  { srn: '24SUUBECS1389', name: 'NUTHAN PRASAD K G' },
  { srn: '24SUUBECS1390', name: 'OJUS ANIL NAIK' },
  { srn: '24SUUBECS1391', name: 'OMKAR UDAS THAKARKAR' },
  { srn: '24SUUBECS1393', name: 'P AMRUTHA VARSHINI' },
  { srn: '24SUUBECS1394', name: 'P HEMANTH KUMAR' },
  { srn: '24SUUBECS1395', name: 'P SAHANA' },
  { srn: '24SUUBECS1396', name: 'PAAVANI JAYARAM' },
  { srn: '24SUUBECS1397', name: 'P KOMAL KUMAR' },
  { srn: '24SUUBECS1398', name: 'PADMALATHA H N' },
  { srn: '24SUUBECS1399', name: 'PADMASHREE K V' },
  { srn: '24SUUBECS1401', name: 'PALLA VENKATA MAHESH' },
  { srn: '24SUUBECS1402', name: 'PALLAVI D N' },
  { srn: '24SUUBECS1403', name: 'PALLAVI K' },
  { srn: '24SUUBECS1404', name: 'PALLAVI M' },
  { srn: '24SUUBECS1405', name: 'PALLAVI PATIL' },
  { srn: '24SUUBECS1407', name: 'PALLAVI S K' },
  { srn: '24SUUBECS1408', name: 'PALLAVI T B' },
  { srn: '24SUUBECS1409', name: 'PAMPAPATI' },
  { srn: '24SUUBECS1410', name: 'PANDITI SRESTI RAHUL' },
  { srn: '24SUUBECS1411', name: 'PANIBHUSHAN AARADHYA B' },
  { srn: '24SUUBECS1412', name: 'PANDIKUNTA JASSMITHA' },
  { srn: '24SUUBECS1413', name: 'PANKAJ GONDA S' },
  { srn: '24SUUBECS1414', name: 'PARIKSHITH K R' },
  { srn: '24SUUBECS1415', name: 'PARNIKA M' },
  { srn: '24SUUBECS1416', name: 'PASALA RAVISANKAR' },
  { srn: '24SUUBECS1417', name: 'PASUPULA KIRANKUMAR' },
  { srn: '24SUUBECS1418', name: 'PATAN MOHAMMED GAYAS AS' },
  { srn: '24SUUBECS1420', name: 'PAVAN B R' },
  { srn: '24SUUBECS1421', name: 'PAVAN D' },
  { srn: '24SUUBECS1422', name: 'PAVAN D G' },
  { srn: '24SUUBECS1423', name: 'PAVAN G M' },
  { srn: '24SUUBECS1424', name: 'PAVAN GOWDA M S' },
  { srn: '24SUUBECS1425', name: 'PAVAN H D' },
  { srn: '24SUUBECS1426', name: 'PAVAN H G' },
  { srn: '24SUUBECS1427', name: 'PAVAN K' },
  { srn: '24SUUBECS1428', name: 'PAVAN K' },
  { srn: '24SUUBECS1429', name: 'PAVAN K Y' },
  { srn: '24SUUBECS1430', name: 'PAVAN KUMAR' },
  { srn: '24SUUBECS1431', name: 'PAVAN KUMAR L' },
  { srn: '24SUUBECS1432', name: 'PAVAN KUMAR S' },
  { srn: '24SUUBECS1433', name: 'PAVAN KUMAR S' },
  { srn: '24SUUBECS1434', name: 'PAVAN KUMAR U' },
  { srn: '24SUUBECS1436', name: 'PAVAN N' },
  { srn: '24SUUBECS1437', name: 'PAVANA H' },
  { srn: '24SUUBECS1438', name: 'PAVAN M C' },
  { srn: '24SUUBECS1439', name: 'PAVANI' },
  { srn: '24SUUBECS1440', name: 'PAVANI M S' },
  { srn: '24SUUBECS1441', name: 'PAVITHRA B' },
  { srn: '24SUUBECS1442', name: 'PAVITHRA C' },
  { srn: '24SUUBECS1443', name: 'PAVITHRA N' },
  { srn: '24SUUBECS1444', name: 'PAVITHRA S MOKASHI' },
  { srn: '24SUUBECS1445', name: 'PAVITHRA V' },
  { srn: '24SUUBECS1446', name: 'PAVITHRA V' },
  { srn: '24SUUBECS1447', name: 'PAVITHRA H' },
  { srn: '24SUUBECS1448', name: 'PAWAN KUMAR G' },
  { srn: '24SUUBECS1449', name: 'PIHU OJHA' },
  { srn: '24SUUBELCS054', name: 'PAVAN C (LE)', isLateral: true },
  { srn: '24SUUBELCS055', name: 'PAVAN KUMAR H N (LE)', isLateral: true },
];

let seedDone = false;
let seedPromise: Promise<void> | null = null;

function splitName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length === 1) return { firstName: parts[0], lastName: 'CSE' };
  return { firstName: parts[0], lastName: parts.slice(1).join(' ') };
}

function deterministicScore(index: number, subjectOffset: number, isLab: boolean): { internal: number; external: number } {
  if (index === 11) {
    const cie = isLab ? 47 : 44 + ((subjectOffset * 3) % 5);
    const see = isLab ? 46 : 42 + ((subjectOffset * 2) % 7);
    return { internal: Math.min(50, cie), external: Math.min(50, see) };
  }
  if (
    (index === 8 && subjectOffset === 3) ||
    (index === 22 && subjectOffset === 1) ||
    (index === 37 && subjectOffset === 2) ||
    (index === 52 && subjectOffset === 4)
  ) {
    return { internal: 21, external: 14 };
  }
  const baseCie = isLab ? 41 + ((index + subjectOffset) % 9) : 33 + ((index * 3 + subjectOffset * 5) % 16);
  const baseSee = isLab ? 40 + ((index * 2 + subjectOffset) % 10) : 29 + ((index * 7 + subjectOffset * 3) % 20);
  return {
    internal: Math.min(50, Math.max(18, baseCie)),
    external: Math.min(50, Math.max(19, baseSee)),
  };
}

async function insertInChunks<T extends Record<string, unknown>>(
  table: Parameters<typeof db.insert>[0],
  rows: T[],
  chunkSize = 250
) {
  for (let i = 0; i < rows.length; i += chunkSize) {
    await db.insert(table).values(rows.slice(i, i + chunkSize)).onConflictDoNothing();
  }
}

export async function ensureDatabaseSeeded(): Promise<void> {
  if (seedDone) return;
  if (seedPromise) {
    await seedPromise;
    return;
  }

  seedPromise = (async () => {
    try {
      const existing = await db.select({ value: count() }).from(departments);
      if ((existing[0]?.value ?? 0) > 0) {
        seedDone = true;
        return;
      }

      // 1. Grade scale
      await db
        .insert(grades)
        .values(
          GRADE_SCALE.map((g) => ({
            letter: g.letter,
            minPercentage: g.minPercentage,
            maxPercentage: g.maxPercentage,
            gradePoints: g.gradePoints,
            description: g.description,
          }))
        )
        .onConflictDoNothing();

      // 2. Departments
      const insertedDepts = await db
        .insert(departments)
        .values([
          {
            code: 'CSE',
            name: 'Computer Science & Engineering',
            headName: 'Dr. Raghavendrarao B',
            description: 'Core computing, cloud infrastructure, machine learning, and data engineering.',
          },
          {
            code: 'ISE',
            name: 'Information Science & Engineering',
            headName: 'Dr. Kavitha Rao',
            description: 'Enterprise software systems, networks, and cybersecurity.',
          },
          {
            code: 'ECE',
            name: 'Electronics & Communication Engineering',
            headName: 'Dr. Arvind Kulkarni',
            description: 'VLSI, embedded architectures, and signal processing.',
          },
        ])
        .returning();
      const cseDept = insertedDepts.find((d) => d.code === 'CSE')!;

      // 3. Academic Years & Courses & Semester
      const insertedYears = await db
        .insert(academicYears)
        .values([
          { label: '2025-26', startDate: '2025-08-01', endDate: '2026-06-30', isCurrent: true },
          { label: '2024-25', startDate: '2024-08-01', endDate: '2025-06-30', isCurrent: false },
        ])
        .returning();
      const currentYear = insertedYears.find((y) => y.label === '2025-26')!;

      const [beCse] = await db
        .insert(courses)
        .values([
          {
            departmentId: cseDept.id,
            code: 'BE-CSE',
            name: 'B.E. Computer Science & Engineering',
            durationSemesters: 8,
            totalCredits: 160,
            description: 'Four-year undergraduate engineering degree program.',
          },
        ])
        .returning();

      const [sem5] = await db
        .insert(semesters)
        .values([
          {
            academicYearId: currentYear.id,
            courseId: beCse.id,
            number: 5,
            name: 'Semester V',
            section: '5CSE24',
            classAdvisor: 'Preetheshnaatha S R',
            startDate: '2025-08-18',
            endDate: '2025-12-20',
            isActive: true,
          },
        ])
        .returning();

      // 4. Admin + Faculty users in batch
      const [adminUser] = await db
        .insert(users)
        .values({
          uid: 'seed-admin-controller',
          email: 'controller@cloudcampus.edu',
          firstName: 'Examination',
          lastName: 'Controller',
          role: 'admin',
          avatarUrl: '/assets/images/avatar_faculty_advisor.jpg',
          phone: '+91-80-4100-9000',
        })
        .returning();

      const facultyDirectory = [
        { empId: 'FAC-PREETHESH', courseCode: '24BECSE503', name: 'Preetheshnaatha S R', email: 'preethesh@cloudcampus.edu', designation: 'Assistant Professor & Class Advisor', spec: 'Machine Learning', isAdvisor: true },
        { empId: 'FAC-LOKESH', courseCode: '24BECSE501', name: 'LOKESH HD', email: 'lokesh.hd@cloudcampus.edu', designation: 'Associate Professor', spec: 'Cloud Computing Technology', isAdvisor: false },
        { empId: 'FAC-RAGHAVENDRA', courseCode: '24BECSE502', name: 'DR. RAGHAVENDRARAO B', email: 'raghavendra.b@cloudcampus.edu', designation: 'Professor & HOD', spec: 'Big Data Tools & Techniques', isAdvisor: false },
        { empId: 'FAC-DEEPASHREE', courseCode: '24BECSE504', name: 'Deepashree H L', email: 'deepashree@cloudcampus.edu', designation: 'Assistant Professor', spec: 'Formal Languages & Automata Theory', isAdvisor: false },
        { empId: 'FAC-BHAVYA', courseCode: '24BECSE505', name: 'Bhavya A', email: 'bhavya.a@cloudcampus.edu', designation: 'Assistant Professor', spec: 'Digital Marketing', isAdvisor: false },
        { empId: 'FAC-NIKITHA', courseCode: '24BECSE506', name: 'Nikitha K', email: 'nikitha.k@cloudcampus.edu', designation: 'Assistant Professor', spec: 'Professional Ethics & Human Values', isAdvisor: false },
        { empId: 'FAC-SHIVAKUMARA', courseCode: '24BECSE521', name: 'Shivakumara B', email: 'shivakumara.b@cloudcampus.edu', designation: 'Associate Professor', spec: 'Data Mining & Wrangling', isAdvisor: false },
        { empId: 'FAC-VIJAYALAKSHMI', courseCode: '25BECSE522', name: 'Vijayalakshmi H R', email: 'vijayalakshmi@cloudcampus.edu', designation: 'Assistant Professor', spec: 'Software Testing', isAdvisor: false },
        { empId: 'FAC-SHRUTHI', courseCode: '25BECSE533', name: 'Shruthi', email: 'shruthi@cloudcampus.edu', designation: 'Assistant Professor', spec: 'Foundations of DevOps', isAdvisor: false },
        { empId: 'FAC-INDRANIL', courseCode: '24BECSE501L-B1', name: 'Indranil rakshith', email: 'indranil.r@cloudcampus.edu', designation: 'Lab Instructor', spec: 'Cloud Computing Lab (B1)', isAdvisor: false },
        { empId: 'FAC-CHANDAN', courseCode: '24BECSE501L-B2', name: 'Chandan Gowda BM', email: 'chandan.bm@cloudcampus.edu', designation: 'Lab Instructor', spec: 'Cloud Computing Lab (B2)', isAdvisor: false },
        { empId: 'FAC-KRUTHIKA', courseCode: '24BECSE502L-B1', name: 'Kruthika G C', email: 'kruthika.gc@cloudcampus.edu', designation: 'Lab Instructor', spec: 'Big Data Lab (B1)', isAdvisor: false },
        { empId: 'FAC-DURGA', courseCode: '24BECSE502L-B2', name: 'T Durga Prasad', email: 'durga.prasad@cloudcampus.edu', designation: 'Lab Instructor', spec: 'Big Data Lab (B2)', isAdvisor: false },
        { empId: 'FAC-PRABODH', courseCode: '24BECSE503L-B1', name: 'Prabodh C P', email: 'prabodh.cp@cloudcampus.edu', designation: 'Lab Instructor', spec: 'Machine Learning Lab (B1)', isAdvisor: false },
        { empId: 'FAC-AKSHITHA', courseCode: '24BECSE503L-B2', name: 'Akshitha', email: 'akshitha@cloudcampus.edu', designation: 'Lab Instructor', spec: 'Machine Learning Lab (B2)', isAdvisor: false },
        { empId: 'FAC-MUTHUPANDIAN', courseCode: 'PWM-P1', name: 'Muthupandian V', email: 'muthupandian@cloudcampus.edu', designation: 'Proctor', spec: 'Proctor Group P1', isAdvisor: false },
        { empId: 'FAC-MANASA', courseCode: 'PWM-P2', name: 'Manasa P M', email: 'manasa.pm@cloudcampus.edu', designation: 'Proctor', spec: 'Proctor Group P2', isAdvisor: false },
      ];

      const facUsers = await db
        .insert(users)
        .values(
          facultyDirectory.map((f) => {
            const { firstName, lastName } = splitName(f.name);
            return {
              uid: `seed-faculty-${f.empId}`,
              email: f.email,
              firstName,
              lastName,
              role: 'faculty',
              avatarUrl: '/assets/images/avatar_faculty_advisor.jpg',
            };
          })
        )
        .returning();

      const facRows = await db
        .insert(faculty)
        .values(
          facultyDirectory.map((f, idx) => ({
            userId: facUsers[idx].id,
            employeeId: f.empId,
            courseCode: f.courseCode,
            fullName: f.name,
            departmentId: cseDept.id,
            designation: f.designation,
            specialization: f.spec,
            qualification: f.name.startsWith('DR.') ? 'Ph.D. Computer Science' : 'M.Tech CSE',
            isClassAdvisor: f.isAdvisor,
          }))
        )
        .returning();

      const facultyByEmpId = new Map(facRows.map((r, idx) => [facultyDirectory[idx].empId, r]));

      // 5. Subjects
      const subjectDefs = [
        { code: '24BECSE501', shortCode: 'CCT', name: 'Cloud Computing Technology', type: 'theory', credits: 4, room: 'A404', facultyEmp: 'FAC-LOKESH', batch: 'ALL' },
        { code: '24BECSE502', shortCode: 'BDT', name: 'Big Data Tools and Techniques', type: 'theory', credits: 4, room: 'A403', facultyEmp: 'FAC-RAGHAVENDRA', batch: 'ALL' },
        { code: '24BECSE503', shortCode: 'ML', name: 'Machine Learning', type: 'theory', credits: 4, room: 'A409', facultyEmp: 'FAC-PREETHESH', batch: 'ALL' },
        { code: '24BECSE504', shortCode: 'FLAT', name: 'Formal Languages and Automata Theory', type: 'theory', credits: 3, room: 'A409', facultyEmp: 'FAC-DEEPASHREE', batch: 'ALL' },
        { code: '24BECSE505', shortCode: 'DM', name: 'Digital Marketing', type: 'theory', credits: 3, room: 'A409', facultyEmp: 'FAC-BHAVYA', batch: 'ALL' },
        { code: '24BECSE506', shortCode: 'PEHV', name: 'Professional Ethics and Human Values', type: 'theory', credits: 2, room: 'A409', facultyEmp: 'FAC-NIKITHA', batch: 'ALL' },
        { code: '24BECSE521', shortCode: 'DWM', name: 'Data Mining and Wrangling (PE-II)', type: 'elective', credits: 3, room: 'DWM-407', facultyEmp: 'FAC-SHIVAKUMARA', batch: 'ALL' },
        { code: '25BECSE522', shortCode: 'ST', name: 'Software Testing (PE-II)', type: 'elective', credits: 3, room: 'A409', facultyEmp: 'FAC-VIJAYALAKSHMI', batch: 'ALL' },
        { code: '25BECSE533', shortCode: 'FOD', name: 'Foundations of DevOps (PE-III)', type: 'elective', credits: 3, room: 'A404', facultyEmp: 'FAC-SHRUTHI', batch: 'ALL' },
        { code: '24BECSE501L', shortCode: 'CCTL', name: 'Cloud Computing Technology Lab', type: 'lab', credits: 1, room: 'A321 / A408', facultyEmp: 'FAC-INDRANIL', batch: 'B1' },
        { code: '24BECSE502L', shortCode: 'BDTL', name: 'Big Data Tools and Techniques Lab', type: 'lab', credits: 1, room: 'A42* / A41*', facultyEmp: 'FAC-SHIVAKUMARA', batch: 'ALL' },
        { code: '24BECSE503L', shortCode: 'MLL', name: 'Machine Learning Lab', type: 'lab', credits: 1, room: 'A322', facultyEmp: 'FAC-PRABODH', batch: 'B1' },
        { code: '24BECSE507', shortCode: 'VAP', name: 'Value Added Program-I (CTVA1 / CTVA2)', type: 'vap', credits: 1, room: 'A407 / HRD3', facultyEmp: 'FAC-PREETHESH', batch: 'ALL' },
        { code: '24BECSE599', shortCode: 'PWM', name: 'Proctor Ward Meeting', type: 'proctor', credits: 0, room: 'A409', facultyEmp: 'FAC-MUTHUPANDIAN', batch: 'P1' },
      ];

      const subRows = await db
        .insert(subjects)
        .values(
          subjectDefs.map((s) => ({
            courseId: beCse.id,
            departmentId: cseDept.id,
            semesterNumber: 5,
            code: s.code,
            shortCode: s.shortCode,
            name: s.name,
            subjectType: s.type,
            credits: s.credits,
            maxInternalMarks: 50,
            maxExternalMarks: 50,
            maxTotalMarks: 100,
            passMinTotal: 40,
            passMinExternal: 18,
          }))
        )
        .returning();

      const subjectByShort = new Map(subRows.map((r) => [r.shortCode, r]));

      const allocationValues = subjectDefs
        .map((s) => {
          const fac = facultyByEmpId.get(s.facultyEmp);
          const sub = subjectByShort.get(s.shortCode);
          if (!fac || !sub) return null;
          return {
            facultyId: fac.id,
            subjectId: sub.id,
            semesterId: sem5.id,
            section: '5CSE24',
            batchGroup: s.batch,
            roomCode: s.room,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      const extraAllocations = [
        { fac: 'FAC-CHANDAN', short: 'CCTL', batch: 'B2', room: 'A408' },
        { fac: 'FAC-DURGA', short: 'BDTL', batch: 'B2', room: 'A42*' },
        { fac: 'FAC-KRUTHIKA', short: 'BDTL', batch: 'B1', room: 'A41*' },
        { fac: 'FAC-AKSHITHA', short: 'MLL', batch: 'B2', room: 'A322' },
        { fac: 'FAC-MANASA', short: 'PWM', batch: 'P2', room: 'A409' },
      ];
      for (const ex of extraAllocations) {
        const f = facultyByEmpId.get(ex.fac);
        const sub = subjectByShort.get(ex.short);
        if (f && sub) {
          allocationValues.push({
            facultyId: f.id,
            subjectId: sub.id,
            semesterId: sem5.id,
            section: '5CSE24',
            batchGroup: ex.batch,
            roomCode: ex.room,
          });
        }
      }
      await db.insert(facultyAllocations).values(allocationValues);

      // 6. Timetable slots in 1 batch
      const periodTimes: Record<number, string> = {
        1: '9:00 - 10:00',
        2: '10:00 - 11:00',
        3: '11:15 - 12:15',
        4: '12:15 - 1:15',
        5: '1:15 - 2:15',
        6: '2:15 - 3:10',
        7: '3:10 - 4:05',
        8: '4:05 - 5:00',
      };
      const timetableData = [
        { day: 'MON', period: 1, short: 'DM', label: 'DM', fac: 'Bhavya A', room: 'A409', batch: 'ALL', type: 'lecture' },
        { day: 'MON', period: 2, short: 'BDT', label: 'BDT', fac: 'DR. RAGHAVENDRARAO B', room: 'A409', batch: 'ALL', type: 'lecture' },
        { day: 'MON', period: 3, short: 'ML', label: 'ML', fac: 'Preetheshnaatha S R', room: 'A409', batch: 'ALL', type: 'lecture' },
        { day: 'MON', period: 4, short: 'FLAT', label: 'FLAT', fac: 'Deepashree H L', room: 'A409', batch: 'ALL', type: 'lecture' },
        { day: 'MON', period: 5, short: '', label: 'Lunch Break', fac: null, room: null, batch: 'ALL', type: 'break' },
        { day: 'MON', period: 6, short: 'FOD', label: 'FOD', fac: 'Shruthi', room: 'A409', batch: 'ALL', type: 'lecture' },
        { day: 'MON', period: 7, short: 'DWM', label: 'PE-2 (DWM/ST)', fac: 'Shivakumara B / Vijayalakshmi H R', room: 'DWM-407', batch: 'ALL', type: 'lecture' },
        { day: 'MON', period: 8, short: 'PWM', label: 'PWM', fac: 'Muthupandian V (P1) / Manasa P M (P2)', room: 'A409', batch: 'P1/P2', type: 'proctor' },
        { day: 'TUE', period: 1, short: 'VAP', label: 'CTVA 2', fac: 'HRD6', room: 'A407', batch: 'CTVA2', type: 'vap' },
        { day: 'TUE', period: 2, short: 'VAP', label: 'CTVA 2', fac: 'HRD6', room: 'A407', batch: 'CTVA2', type: 'vap' },
        { day: 'TUE', period: 3, short: 'MLL', label: 'MLL B1 / B2', fac: 'Prabodh C P (B1) / Akshitha (B2)', room: 'A322', batch: 'B1/B2', type: 'lab' },
        { day: 'TUE', period: 4, short: 'MLL', label: 'MLL B1 / B2', fac: 'Prabodh C P (B1) / Akshitha (B2)', room: 'A322', batch: 'B1/B2', type: 'lab' },
        { day: 'TUE', period: 5, short: '', label: 'Lunch Break', fac: null, room: null, batch: 'ALL', type: 'break' },
        { day: 'TUE', period: 6, short: 'DM', label: 'DM', fac: 'Bhavya A', room: 'A409', batch: 'ALL', type: 'lecture' },
        { day: 'TUE', period: 7, short: 'ML', label: 'ML', fac: 'Preetheshnaatha S R', room: 'A409', batch: 'ALL', type: 'lecture' },
        { day: 'WED', period: 1, short: 'DWM', label: 'PE-2 (DWM/ST)', fac: 'Shivakumara B / Vijayalakshmi H R', room: 'DWM-A407', batch: 'ALL', type: 'lecture' },
        { day: 'WED', period: 2, short: 'CCT', label: 'CCT', fac: 'LOKESH HD', room: 'A403', batch: 'ALL', type: 'lecture' },
        { day: 'WED', period: 3, short: 'BDT', label: 'BDT', fac: 'DR. RAGHAVENDRARAO B', room: 'A403', batch: 'ALL', type: 'lecture' },
        { day: 'WED', period: 4, short: 'PEHV', label: 'PEHV', fac: 'Nikitha K', room: 'A403', batch: 'ALL', type: 'lecture' },
        { day: 'WED', period: 5, short: '', label: 'Lunch Break', fac: null, room: null, batch: 'ALL', type: 'break' },
        { day: 'WED', period: 6, short: 'FLAT', label: 'FLAT', fac: 'Deepashree H L', room: 'A403', batch: 'ALL', type: 'lecture' },
        { day: 'WED', period: 7, short: 'DM', label: 'DM', fac: 'Bhavya A', room: 'A403', batch: 'ALL', type: 'lecture' },
        { day: 'WED', period: 8, short: '', label: 'SPORTS', fac: 'Physical Education', room: 'Ground', batch: 'ALL', type: 'activity' },
        { day: 'THUR', period: 1, short: 'CCTL', label: 'CCTL (B1) / BDTL (B2)', fac: 'Indranil rakshith (B1) / T Durga Prasad (B2)', room: 'A321 / A42*', batch: 'B1/B2', type: 'lab' },
        { day: 'THUR', period: 2, short: 'BDTL', label: 'CCTL (B1) / BDTL (B2)', fac: 'Indranil rakshith (B1) / T Durga Prasad (B2)', room: 'A321 / A42*', batch: 'B1/B2', type: 'lab' },
        { day: 'THUR', period: 3, short: 'FOD', label: 'FOD', fac: 'Shruthi', room: 'A409', batch: 'ALL', type: 'lecture' },
        { day: 'THUR', period: 4, short: 'FLAT', label: 'FLAT', fac: 'Deepashree H L', room: 'A409', batch: 'ALL', type: 'lecture' },
        { day: 'THUR', period: 5, short: '', label: 'Lunch Break', fac: null, room: null, batch: 'ALL', type: 'break' },
        { day: 'THUR', period: 6, short: 'BDT', label: 'BDT', fac: 'DR. RAGHAVENDRARAO B', room: 'A403', batch: 'ALL', type: 'lecture' },
        { day: 'THUR', period: 7, short: 'DWM', label: 'PE-2 (DWM/ST)', fac: 'Shivakumara B / Vijayalakshmi H R', room: 'DWM-407', batch: 'ALL', type: 'lecture' },
        { day: 'THUR', period: 8, short: '', label: 'LIBRARY', fac: 'Central Library', room: 'LIB', batch: 'ALL', type: 'activity' },
        { day: 'FRI', period: 1, short: 'FOD', label: 'FOD', fac: 'Shruthi', room: 'A404', batch: 'ALL', type: 'lecture' },
        { day: 'FRI', period: 2, short: 'CCT', label: 'CCT', fac: 'LOKESH HD', room: 'A404', batch: 'ALL', type: 'lecture' },
        { day: 'FRI', period: 3, short: 'VAP', label: 'CTVA 1', fac: 'HRD3', room: 'A407', batch: 'CTVA1', type: 'vap' },
        { day: 'FRI', period: 4, short: 'VAP', label: 'CTVA 1', fac: 'HRD3', room: 'A407', batch: 'CTVA1', type: 'vap' },
        { day: 'FRI', period: 5, short: '', label: 'Lunch Break', fac: null, room: null, batch: 'ALL', type: 'break' },
        { day: 'FRI', period: 6, short: 'CCTL', label: 'CCTL (B2) / BDTL (B1)', fac: 'Chandan Gowda BM (B2) / Kruthika G C (B1)', room: 'A408 / A41*', batch: 'B1/B2', type: 'lab' },
        { day: 'FRI', period: 7, short: 'BDTL', label: 'CCTL (B2) / BDTL (B1)', fac: 'Chandan Gowda BM (B2) / Kruthika G C (B1)', room: 'A408 / A41*', batch: 'B1/B2', type: 'lab' },
      ];
      await db.insert(timetableSlots).values(
        timetableData.map((slot) => ({
          semesterId: sem5.id,
          section: '5CSE24',
          dayOfWeek: slot.day,
          periodNumber: slot.period,
          timeRange: periodTimes[slot.period],
          subjectId: slot.short ? subjectByShort.get(slot.short)?.id ?? null : null,
          shortLabel: slot.label,
          facultyName: slot.fac,
          roomCode: slot.room,
          batchGroup: slot.batch,
          slotType: slot.type,
        }))
      );

      // 7. All 59 5CSE24 student users + students in 2 batch inserts
      const stuUsers = await db
        .insert(users)
        .values(
          CSE24_ROSTER.map((row) => {
            const { firstName, lastName } = splitName(row.name);
            return {
              uid: `seed-student-${row.srn}`,
              email: `${row.srn.toLowerCase()}@cloudcampus.edu`,
              firstName,
              lastName,
              role: 'student',
              avatarUrl: '/assets/images/avatar_student_profile.jpg',
            };
          })
        )
        .returning();

      const studentRecords = await db
        .insert(students)
        .values(
          CSE24_ROSTER.map((row, idx) => {
            const firstName = splitName(row.name).firstName;
            return {
              userId: stuUsers[idx].id,
              srn: row.srn,
              fullName: row.name,
              departmentId: cseDept.id,
              courseId: beCse.id,
              currentSemester: 5,
              section: '5CSE24',
              batch: idx < 30 ? 'B1' : 'B2',
              proctorGroup: idx < 30 ? 'P1' : 'P2',
              isLateralEntry: Boolean(row.isLateral),
              admissionYear: 2024,
              guardianName: `Parent of ${firstName}`,
              guardianPhone: `+91-98450-${String(10000 + idx).slice(-5)}`,
              address: 'Bengaluru, Karnataka',
              sem1Sgpa: idx === 11 ? 9.29 : Number((7.5 + ((idx * 3) % 16) * 0.1).toFixed(2)),
              sem2Sgpa: idx === 11 ? 9.49 : Number((7.65 + ((idx * 5) % 16) * 0.1).toFixed(2)),
              sem3Sgpa: idx === 11 ? 9.53 : Number((7.8 + ((idx * 7) % 15) * 0.1).toFixed(2)),
              sem4Sgpa: idx === 11 ? 9.57 : Number((7.95 + ((idx * 4) % 15) * 0.1).toFixed(2)),
              creditsCompleted: row.isLateral ? 90 : 141,
            };
          })
        )
        .returning();

      // 8. Enrollments in chunked batches
      const gradedShorts = ['CCT', 'BDT', 'ML', 'FLAT', 'DM', 'PEHV', 'DWM', 'FOD', 'CCTL', 'BDTL', 'MLL'];
      const enrollmentValues = studentRecords.flatMap((stu) =>
        gradedShorts.map((sc) => ({
          studentId: stu.id,
          subjectId: subjectByShort.get(sc)!.id,
          semesterId: sem5.id,
          academicYearId: currentYear.id,
          status: 'active',
        }))
      );
      await insertInChunks(enrollments, enrollmentValues, 250);

      // 9. Examinations in 1 batch
      const examConfigs = [
        { short: 'CCT', status: 'published', date: '2025-12-08', room: 'A404', fac: 'FAC-LOKESH' },
        { short: 'BDT', status: 'published', date: '2025-12-10', room: 'A403', fac: 'FAC-RAGHAVENDRA' },
        { short: 'ML', status: 'published', date: '2025-12-12', room: 'A409', fac: 'FAC-PREETHESH' },
        { short: 'FLAT', status: 'published', date: '2025-12-14', room: 'A409', fac: 'FAC-DEEPASHREE' },
        { short: 'DM', status: 'published', date: '2025-12-16', room: 'A409', fac: 'FAC-BHAVYA' },
        { short: 'PEHV', status: 'published', date: '2025-12-18', room: 'A409', fac: 'FAC-NIKITHA' },
        { short: 'DWM', status: 'submitted', date: '2025-12-19', room: 'DWM-407', fac: 'FAC-SHIVAKUMARA' },
        { short: 'FOD', status: 'draft', date: '2025-12-21', room: 'A404', fac: 'FAC-SHRUTHI' },
        { short: 'CCTL', status: 'published', date: '2025-12-02', room: 'A321', fac: 'FAC-INDRANIL' },
        { short: 'BDTL', status: 'published', date: '2025-12-03', room: 'A42*', fac: 'FAC-SHIVAKUMARA' },
        { short: 'MLL', status: 'published', date: '2025-12-04', room: 'A322', fac: 'FAC-PRABODH' },
      ];

      const examRows = await db
        .insert(examinations)
        .values(
          examConfigs.map((cfg) => {
            const sub = subjectByShort.get(cfg.short)!;
            const fac = facultyByEmpId.get(cfg.fac)!;
            const isLab = sub.subjectType === 'lab';
            return {
              semesterId: sem5.id,
              subjectId: sub.id,
              name: `Sem V ${sub.shortCode} Examination`,
              examType: isLab ? 'practical' : 'final',
              examDate: cfg.date,
              startTime: '09:30',
              roomCode: cfg.room,
              maxInternal: 50,
              maxExternal: 50,
              maxTotal: 100,
              publishStatus: cfg.status,
              submittedByFacultyId: cfg.status !== 'draft' ? fac.id : null,
              approvedByUserId: cfg.status === 'published' ? adminUser.id : null,
              publishedAt: cfg.status === 'published' ? new Date() : null,
            };
          })
        )
        .returning();

      // 10. Marks in chunked batches
      const markValues: Array<typeof marks.$inferInsert> = [];
      for (let eIdx = 0; eIdx < examConfigs.length; eIdx += 1) {
        const cfg = examConfigs[eIdx];
        const sub = subjectByShort.get(cfg.short)!;
        const fac = facultyByEmpId.get(cfg.fac)!;
        const examRow = examRows[eIdx];
        const isLab = sub.subjectType === 'lab';
        const limit = cfg.status === 'draft' ? 20 : studentRecords.length;

        for (let sIdx = 0; sIdx < limit; sIdx += 1) {
          const stu = studentRecords[sIdx];
          const { internal, external } = deterministicScore(sIdx, eIdx, isLab);
          const evalRes = computeMarkEvaluation({
            internalMarks: internal,
            externalMarks: external,
            maxTotal: 100,
            passMinTotal: 40,
            passMinExternal: 18,
          });
          markValues.push({
            studentId: stu.id,
            examinationId: examRow.id,
            subjectId: sub.id,
            semesterId: sem5.id,
            internalMarks: internal,
            externalMarks: external,
            totalMarks: evalRes.totalMarks,
            percentage: evalRes.percentage,
            grade: evalRes.grade,
            gradePoints: evalRes.gradePoints,
            isPass: evalRes.isPass,
            isBacklog: evalRes.isBacklog,
            status: cfg.status,
            enteredByUserId: fac.userId,
          });
        }
      }
      await insertInChunks(marks, markValues, 250);

      // 11. Recalculate SGPA / CGPA / Section Rank
      await recalculateSemesterResults(sem5.id);

      // 12. Seed 2 Revaluation Requests
      const flatSub = subjectByShort.get('FLAT')!;
      const flatExamIdx = examConfigs.findIndex((c) => c.short === 'FLAT');
      const flatExam = examRows[flatExamIdx];
      const flatMarks = await db.select().from(marks);
      const stu1401 = studentRecords.find((s) => s.srn === '24SUUBECS1401');
      const stu1397 = studentRecords.find((s) => s.srn === '24SUUBECS1397');
      const m1401 = stu1401 ? flatMarks.find((m) => m.studentId === stu1401.id && m.examinationId === flatExam.id) : null;
      const m1397 = stu1397 ? flatMarks.find((m) => m.studentId === stu1397.id && m.examinationId === flatExam.id) : null;

      const revalSeeds: Array<typeof revaluationRequests.$inferInsert> = [];
      if (m1401 && stu1401) {
        revalSeeds.push({
          studentId: stu1401.id,
          markId: m1401.id,
          subjectId: flatSub.id,
          examinationId: flatExam.id,
          component: 'external',
          reason: 'Requesting verification of Part-B Q5 Turing Machine proof totaling.',
          originalInternal: m1401.internalMarks,
          originalExternal: m1401.externalMarks,
          originalTotal: m1401.totalMarks,
          status: 'pending',
        });
      }
      if (m1397 && stu1397) {
        const facDeepa = facultyByEmpId.get('FAC-DEEPASHREE')!;
        revalSeeds.push({
          studentId: stu1397.id,
          markId: m1397.id,
          subjectId: flatSub.id,
          examinationId: flatExam.id,
          component: 'external',
          reason: 'Paper recount requested for Section B.',
          originalInternal: m1397.internalMarks,
          originalExternal: m1397.externalMarks,
          originalTotal: m1397.totalMarks,
          proposedInternal: m1397.internalMarks,
          proposedExternal: 22,
          proposedTotal: m1397.internalMarks + 22,
          status: 'faculty_reviewed',
          facultyComment: 'Answer script re-checked; 8 ungraded marks on Q6b confirmed.',
          reviewedByFacultyId: facDeepa.id,
        });
      }
      if (revalSeeds.length > 0) {
        await db.insert(revaluationRequests).values(revalSeeds);
      }

      // 13. Attendance snapshot in chunked batches
      const coreShorts = ['CCT', 'BDT', 'ML', 'FLAT', 'DM'];
      const dates = ['2025-11-10', '2025-11-12', '2025-11-14', '2025-11-17', '2025-11-19'];
      const attValues: Array<typeof attendance.$inferInsert> = [];
      for (let sIdx = 0; sIdx < studentRecords.length; sIdx += 1) {
        const stu = studentRecords[sIdx];
        for (const sc of coreShorts) {
          const sub = subjectByShort.get(sc)!;
          for (let dIdx = 0; dIdx < dates.length; dIdx += 1) {
            const absent = (sIdx + dIdx) % 11 === 0;
            attValues.push({
              studentId: stu.id,
              subjectId: sub.id,
              semesterId: sem5.id,
              date: dates[dIdx],
              status: absent ? 'absent' : 'present',
              markedByUserId: adminUser.id,
            });
          }
        }
      }
      await insertInChunks(attendance, attValues, 350);

      // 14. Notifications & Audit Logs
      await db.insert(notifications).values([
        {
          targetRole: 'student',
          title: 'Semester V Results Published (5CSE24)',
          message:
            'Core theory & laboratory results for CCT, BDT, ML, FLAT, DM, and PEHV are now published. Download official PDF marksheets anytime.',
          category: 'result',
        },
        {
          targetRole: 'admin',
          title: 'DWM Marks Sheet Submitted for Approval',
          message:
            'Prof. Shivakumara B submitted 59 student scores for 24BECSE521 (Data Mining and Wrangling). Pending Controller publication.',
          category: 'exam',
        },
        {
          targetRole: 'faculty',
          title: 'Revaluation Appeal Pending Review',
          message:
            'New external marks verification request submitted by 24SUUBECS1401 (Palla Venkata Mahesh) for FLAT (24BECSE504).',
          category: 'revaluation',
        },
      ]);

      await db.insert(auditLogs).values([
        {
          userId: adminUser.id,
          actorEmail: adminUser.email,
          actorRole: 'admin',
          action: 'SEED_COHORT_5CSE24',
          resourceType: 'semester',
          resourceId: String(sem5.id),
          details: 'Provisioned 59 5CSE24 students, 14 courses/activities, faculty allocations, and Mon–Fri Semester V timetable.',
          ipAddress: '127.0.0.1',
        },
        {
          userId: adminUser.id,
          actorEmail: adminUser.email,
          actorRole: 'admin',
          action: 'PUBLISH_EXAM_RESULTS',
          resourceType: 'semester',
          resourceId: String(sem5.id),
          details: 'Published 9 core Semester V examinations and computed section rankings.',
          ipAddress: '127.0.0.1',
        },
      ]);

      seedDone = true;
    } catch (error) {
      seedPromise = null;
      console.error('Database seeding failed:', error);
      throw error;
    }
  })();

  await seedPromise;
}
