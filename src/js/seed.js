// Optional sample data. Every record is flagged `demo: true` so it can be removed in one click.
import * as db from './db.js';
import { state, loadAll, saveSettings, emit } from './store.js';
import { uid, addDays, today } from './util.js';

const DAY = 86400000;

// title, school/employer, location, workplace, type, status, source, priority, industry, appliedOffset, deadlineOffset, min, max, currency, expected, offer
const APPS = [
  ['Mathematics Teacher', 'Willow Creek Academy', 'Austin, TX', 'Hybrid', 'Full-time', 'interview', 'LinkedIn', 'High', 'K–12 Education', -21, null, 65000, 82000, 'USD', 78000, null],
  ['Instructional Designer', 'BrightPath Virtual School', 'Remote', 'Remote', 'Full-time', 'review', 'School Website', 'Medium', 'Online Education', -12, null, 70000, 90000, 'USD', 85000, null],
  ['Student Data Analyst', 'Lumen Learning Trust', 'London, UK', 'On-site', 'Full-time', 'applied', 'TES', 'Medium', 'Education', -9, null, 42000, 52000, 'GBP', 48000, null],
  ['Assistant Principal', 'Atlas Public Schools', 'Boston, MA', 'Hybrid', 'Full-time', 'offer', 'Referral', 'High', 'K–12 Education', -40, null, 100000, 125000, 'USD', 120000, 118000],
  ['School Counselor', 'Verde Community School', 'Berlin, Germany', 'Remote', 'Contract', 'rejected', 'LinkedIn', 'Low', 'Education', -35, null, 50000, 65000, 'EUR', 60000, null],
  ['Learning Technology Specialist', 'Pixel & Pine Academy', 'Toronto, Canada', 'Remote', 'Full-time', 'assessment', 'Referral', 'High', 'Education Technology', -6, null, 80000, 105000, 'CAD', 95000, null],
  ['Family Engagement Coordinator', 'Harbor District Schools', 'Chicago, IL', 'On-site', 'Full-time', 'rejected', 'Indeed', 'Low', 'K–12 Education', -50, null, 55000, 70000, 'USD', 65000, null],
  ['Online Assessment Coordinator', 'Orbit Virtual Academy', 'Remote', 'Remote', 'Full-time', 'interested', 'LinkedIn', 'High', 'Online Education', null, 5, 60000, 78000, 'USD', 72000, null],
  ['Admissions Coordinator', 'Meridian College', 'New York, NY', 'Hybrid', 'Full-time', 'preparing', 'College Website', 'Medium', 'Higher Education', null, 2, 50000, 65000, 'USD', 60000, null],
  ['STEM Teacher', 'Kite Education', 'Remote', 'Remote', 'Contract', 'applied', 'TES', 'Medium', 'Education', -4, null, 55000, 75000, 'USD', 68000, null],
  ['Special Education Teacher', 'Summit Charter School', 'Denver, CO', 'On-site', 'Full-time', 'interview', 'Recruiter', 'Medium', 'K–12 Education', -28, null, 58000, 76000, 'USD', 70000, null],
  ['Arts Teacher', 'Nova Arts Academy', 'Los Angeles, CA', 'Remote', 'Part-time', 'withdrawn', 'Job Board', 'Low', 'Arts Education', -30, null, 40000, 55000, 'USD', 50000, null],
  ['School Operations Analyst', 'Helio Preparatory School', 'Phoenix, AZ', 'Hybrid', 'Full-time', 'applied', 'Networking', 'Medium', 'K–12 Education', -2, null, 60000, 75000, 'USD', 70000, null],
  ['Computer Science Teacher', 'Quanta Technical Academy', 'Remote', 'Remote', 'Full-time', 'review', 'LinkedIn', 'High', 'Career & Technical Education', -16, null, 70000, 92000, 'USD', 85000, null],
];

export async function loadDemo() {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const t = today();
  const rec = (o) => ({ id: uid(), demo: true, createdAt: Date.now(), updatedAt: Date.now(), ...o });
  const out = { applications: [], interviews: [], followups: [], documents: [], notes: [], companies: [], events: [], activity: [], resumes: [] };
  const byCompany = {};
  const statusName = (id) => state.settings.statuses.find((s) => s.id === id)?.name || id;
  const kindOf = (id) => state.settings.statuses.find((s) => s.id === id)?.kind;

  for (const a of APPS) {
    const [title, company, location, workplace, empType, status, source, priority, industry, applied, deadline, min, max, currency, expected, offer] = a;
    const created = Date.now() + (applied != null ? applied - 1 : -(deadline || 3)) * DAY;
    const app = rec({
      title, company, location, workplace, empType, status, source, priority, industry, currency,
      salaryMin: min, salaryMax: max, expectedSalary: expected, offerSalary: offer ?? '',
      appliedDate: applied != null ? addDays(t, applied) : '',
      deadline: deadline != null ? addDays(t, deadline) : '',
      assessmentDate: status === 'assessment' ? addDays(t, 3) : '',
      website: `https://www.${company.toLowerCase().replace(/[^a-z]/g, '')}.example`,
      url: '', refNo: '', description: `Sample listing for the ${title} position at ${company}. Replace or delete this sample data any time.`,
      contactName: ['Jordan Lee', 'Sam Rivera', 'Priya Nair', 'Alex Chen'][out.applications.length % 4],
      contactEmail: `recruiting@${company.toLowerCase().replace(/[^a-z]/g, '')}.example`, contactPhone: '', recruiter: '',
      notes: 'Sample note: reviewed the school’s values and prepared classroom examples that match the role.', archived: false, createdAt: created, updatedAt: created,
    });
    out.applications.push(app);
    byCompany[company] = app;
    const act = (offsetDays, type, text, extra = {}) =>
      out.activity.push(rec({ appId: app.id, type, text, ts: Date.now() + offsetDays * DAY, ...extra }));
    act(applied != null ? applied - 1 : -(deadline || 3), 'created', 'Application added');
    if (kindOf(status) !== 'wishlist') {
      act(applied, 'status', 'Status changed from Interested to Applied', { from: 'interested', to: 'applied' });
      if (status !== 'applied') {
        act(Math.min(0, applied + 6), 'status', `Status changed from Applied to ${statusName(status)}`, { from: 'applied', to: status });
      }
    }
  }

  const app = (c) => byCompany[c];
  const iv = (c, stage, off, time, format, outcome, extra = {}) => {
    const a = app(c);
    out.interviews.push(rec({
      appId: a.id, company: a.company, title: a.title, date: addDays(t, off), time, timezone: tz, format, stage, outcome,
      location: format === 'Video call' ? 'https://meet.example/sample' : format === 'On-site' ? a.location : '',
      interviewerName: 'Jordan Lee', interviewerContact: '', prepNotes: 'Review the school’s mission, prepare two classroom-impact STAR stories, and bring a sample lesson outline.',
      questionsToAsk: 'What does success look like in the first term?\nHow does the school support planning and professional development?', questionsAsked: '', feedback: '', ...extra,
    }));
  };
  iv('Willow Creek Academy', 'Initial HR Screen', -14, '10:00', 'Phone call', 'Passed / advanced', { feedback: 'A strong discussion about differentiated instruction and family communication.' });
  iv('Willow Creek Academy', 'Panel Interview', 2, '14:00', 'Video call', 'Scheduled');
  iv('Atlas Public Schools', 'Principal Interview', -25, '11:00', 'Video call', 'Passed / advanced');
  iv('Atlas Public Schools', 'Final Interview', -12, '09:30', 'On-site', 'Passed / advanced', { feedback: 'Strong rapport with the leadership panel. An offer followed within a week.' });
  iv('Summit Charter School', 'Initial HR Screen', -20, '13:00', 'Phone call', 'Passed / advanced');
  iv('Summit Charter School', 'Principal Interview', 5, '10:30', 'Video call', 'Scheduled');
  iv('Verde Community School', 'Initial HR Screen', -28, '15:00', 'Phone call', 'Not selected', { feedback: 'The school needed more experience with its bilingual family programme.' });
  iv('Harbor District Schools', 'Initial HR Screen', -42, '16:00', 'Phone call', 'Not selected');

  const fu = (c, off, msg, done = false) => {
    const a = app(c);
    out.followups.push(rec({
      appId: a.id, date: addDays(t, off), subject: `Following up on my ${a.title} application`, message: msg,
      status: done ? 'done' : 'pending', completedAt: done ? Date.now() + off * DAY : null,
    }));
  };
  fu('Lumen Learning Trust', -2, 'Check in with the recruitment team about the status of my student data application.');
  fu('BrightPath Virtual School', 0, 'Send a short follow-up and attach my instructional design portfolio.');
  fu('Kite Education', 3, 'Follow up if there is no response after one week.');
  fu('Quanta Technical Academy', 6, 'Ask about the expected timeline for next steps.');
  fu('Willow Creek Academy', -5, 'Thank-you note after the initial interview.', true);
  fu('Verde Community School', -26, 'Thank-you note after the initial interview.', true);

  out.documents.push(
    rec({ name: 'Teaching CV – 2026 master', type: 'Resume', fileRef: 'Documents/Teaching_CV_2026.pdf', appIds: [app('Willow Creek Academy').id, app('BrightPath Virtual School').id], notes: 'Reference only (sample).', addedAt: Date.now() - 20 * DAY }),
    rec({ name: 'Teaching statement – general', type: 'Cover Letter', fileRef: 'Documents/TeachingStatement.docx', appIds: [app('Lumen Learning Trust').id], notes: '', addedAt: Date.now() - 10 * DAY }),
    rec({ name: 'Lesson and teaching portfolio', type: 'Portfolio', fileRef: 'https://teaching-portfolio.example', appIds: [app('BrightPath Virtual School').id], notes: '', addedAt: Date.now() - 30 * DAY }),
  );
  out.companies.push(
    rec({ name: 'Willow Creek Academy', website: 'https://www.willowcreekacademy.example', industry: 'K–12 Education', size: '500–1,000', location: 'Austin, TX', research: 'Student-centred independent school with a project-based curriculum. The school highlights family partnership and teacher development.', recruiterName: 'Jordan Lee', recruiterEmail: 'jordan@willowcreekacademy.example', recruiterPhone: '', notes: '' }),
    rec({ name: 'Atlas Public Schools', website: 'https://www.atlaspublicschools.example', industry: 'K–12 Education', size: '1,000+', location: 'Boston, MA', research: 'Growing public-school district with an instructional leadership focus. Hybrid central-office roles have a three-day on-site policy.', recruiterName: 'Priya Nair', recruiterEmail: '', recruiterPhone: '', notes: '' }),
  );
  out.notes.push(
    rec({ title: 'STAR example: improved reading engagement', category: 'STAR Examples', pinned: true, tags: 'teaching, literacy, impact', body: 'SITUATION\nA Year 7 class had low participation in independent reading.\n\nTASK\nI needed to build a consistent reading habit while supporting different ability levels.\n\nACTION\nI introduced student book talks, choice-based reading groups and short weekly conferences.\n\nRESULT\nLibrary borrowing increased by 40% and 86% of students met their personal reading goal by the end of term.' }),
    rec({ title: 'Common teaching interview questions', category: 'Common Questions', pinned: false, tags: 'teaching, interview', body: '1. How do you create an inclusive classroom?\n2. How do you use assessment to adapt teaching?\n3. Describe a challenging behaviour situation.\n4. How do you communicate with families?\n5. Why do you want to teach at this school?' }),
    rec({ title: 'My teacher job search strategy', category: 'Job Search Strategy', pinned: false, tags: 'weekly plan', body: 'Apply to 5 suitable roles every week.\nResearch each school’s values and curriculum before applying.\nSpend Fridays on recruitment fairs, networking and follow-ups.' }),
    rec({ title: 'Skills to improve', category: 'Skills to Improve', pinned: false, tags: 'professional development', body: '- Adaptive teaching and SEND strategies\n- Classroom technology\n- Safeguarding refresher' }),
  );
  out.events.push(
    rec({ title: 'District teacher recruitment fair', date: addDays(t, 9), notes: 'Sample event. Prepare copies of your teaching CV and a short introduction.' }),
    rec({ title: 'Teaching CV and application workshop', date: addDays(t, 14), notes: '' }),
  );
  out.resumes.push(rec({
    name: 'Mathematics Teacher – sample resume', template: 'modern', accent: '#2a3170', fullName: 'Alex Morgan', role: 'Mathematics Teacher',
    email: 'alex.morgan@example.com', phone: '', location: 'Austin, TX', website: '', linkedin: 'https://www.linkedin.com/in/example',
    summary: 'Student-centred mathematics teacher with six years of classroom experience. Skilled at making abstract concepts practical, using assessment to adapt teaching and building positive relationships with families.',
    experience: [
      { id: uid(), title: 'Mathematics Teacher', company: 'Riverdale High School', location: 'Austin, TX', start: 'Aug 2022', end: '', current: true, details: 'Plan and teach algebra and geometry to classes of 25–30 students.\nUse formative assessment to adjust instruction for mixed-attainment groups.\nMentor two new teachers through the school induction programme.' },
      { id: uid(), title: 'Student Teacher', company: 'Northside School', location: 'Austin, TX', start: 'Sep 2021', end: 'Jun 2022', current: false, details: 'Delivered lessons across two year groups and contributed to curriculum planning.' },
    ],
    education: [{ id: uid(), qualification: 'BSc Mathematics with QTS', school: 'University of Texas at Austin', location: 'Austin, TX', start: '2018', end: '2022', details: '' }],
    skills: 'Algebra, Geometry, Formative assessment, Differentiated instruction, Classroom management',
    certifications: 'Qualified Teacher Status (QTS)\nSafeguarding Level 2',
    languages: 'English, Spanish',
    appIds: [app('Willow Creek Academy').id],
    createdAt: Date.now() - 30 * DAY, updatedAt: Date.now() - 2 * DAY,
  }));

  for (const [store, list] of Object.entries(out)) await db.putMany(store, list);
  await loadAll();
  await saveSettings({ demoLoaded: true, weeklyGoal: state.settings.weeklyGoal || 5 });
  emit();
  return out.applications.length;
}

export function demoCounts() {
  const c = {};
  for (const s of ['applications', 'interviews', 'followups', 'documents', 'notes', 'companies', 'events', 'activity', 'resumes']) {
    c[s] = state[s].filter((r) => r.demo).length;
  }
  return c;
}

export async function removeDemo() {
  const ops = [];
  for (const s of ['applications', 'interviews', 'followups', 'documents', 'notes', 'companies', 'events', 'activity', 'resumes']) {
    state[s].filter((r) => r.demo).forEach((r) => ops.push({ store: s, op: 'delete', key: r.id }));
  }
  await db.atomicWrite(ops);
  await loadAll();
  await saveSettings({ demoLoaded: false });
  emit();
  return ops.length;
}
