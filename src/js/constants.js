export const APP_VERSION = '1.0.0';

/** "kind" tells analytics what a (possibly renamed/custom) status means. */
export const KINDS = {
  wishlist: 'Not yet applied',
  applied: 'Applied / waiting',
  assessment: 'Assessment',
  interview: 'Interview stage',
  offer: 'Offer stage',
  accepted: 'Accepted',
  rejected: 'Rejected / closed',
  withdrawn: 'Withdrawn',
};

export const DEFAULT_STATUSES = [
  { id: 'interested', name: 'Interested', color: '#8b8fb3', kind: 'wishlist' },
  { id: 'preparing', name: 'Preparing', color: '#a78bfa', kind: 'wishlist' },
  { id: 'applied', name: 'Applied', color: '#3b82f6', kind: 'applied' },
  { id: 'review', name: 'Under Review', color: '#06b6d4', kind: 'applied' },
  { id: 'assessment', name: 'Assessment', color: '#f59e0b', kind: 'assessment' },
  { id: 'interview', name: 'Interview', color: '#7c6cf0', kind: 'interview' },
  { id: 'offer', name: 'Offer Received', color: '#10b981', kind: 'offer' },
  { id: 'accepted', name: 'Accepted', color: '#059669', kind: 'accepted' },
  { id: 'rejected', name: 'Rejected', color: '#ef4444', kind: 'rejected' },
  { id: 'withdrawn', name: 'Withdrawn', color: '#6b7280', kind: 'withdrawn' },
];

export const EMP_TYPES = ['Full-time', 'Part-time', 'Contract', 'Freelance', 'Internship', 'Temporary', 'Apprenticeship'];
export const WORKPLACES = ['Remote', 'Hybrid', 'On-site'];
export const PRIORITIES = ['High', 'Medium', 'Low'];
export const SOURCES = [
  'LinkedIn', 'Company Website', 'Indeed', 'Glassdoor', 'Referral', 'Recruiter', 'Job Fair', 'Networking', 'Job Board', 'Other',
];
export const CURRENCIES = [
  'USD', 'EUR', 'GBP', 'CAD', 'AUD', 'NZD', 'CHF', 'JPY', 'CNY', 'INR', 'BRL', 'MXN', 'SEK', 'NOK', 'DKK', 'PLN',
  'CZK', 'ZAR', 'AED', 'SAR', 'SGD', 'HKD', 'KRW', 'TRY', 'NGN', 'KES', 'EGP', 'ILS', 'PHP', 'THB', 'IDR', 'MYR', 'VND',
];
export const INTERVIEW_STAGES = [
  'Initial Screening', 'Phone Interview', 'Technical Interview', 'Assessment', 'Hiring Manager Interview', 'Final Interview',
];
export const INTERVIEW_FORMATS = ['Video call', 'Phone call', 'On-site', 'Online assessment', 'Panel', 'Other'];
export const INTERVIEW_OUTCOMES = [
  'Scheduled', 'Completed – awaiting result', 'Passed / advanced', 'Not selected', 'Rescheduled', 'Cancelled',
];
export const DOC_TYPES = ['Resume', 'Cover Letter', 'Portfolio', 'Certificate', 'Other'];
export const NOTE_CATEGORIES = [
  'General', 'Company Research', 'Interview Preparation', 'Common Questions', 'STAR Examples', 'Career Goals',
  'Skills to Improve', 'Job Search Strategy',
];

export const EVENT_TYPES = {
  deadline: { label: 'Application deadline', color: '#e0493e' },
  assessment: { label: 'Assessment deadline', color: '#e59a1a' },
  interview: { label: 'Interview', color: '#7c6cf0' },
  followup: { label: 'Follow-up', color: '#2b8fd6' },
  event: { label: 'Career event', color: '#1fa37a' },
};

export const STAR_TEMPLATE =
  'SITUATION\nDescribe the context and the challenge.\n\nTASK\nWhat was your responsibility or goal?\n\nACTION\nWhat did you do, specifically? Use "I", not "we".\n\nRESULT\nWhat happened? Add numbers where you can.\n\nREFLECTION\nWhat did you learn?';

export const TEMPLATE_VARS = [
  ['{{name}}', 'Your name (Settings)'],
  ['{{company}}', 'Company name'],
  ['{{title}}', 'Job title'],
  ['{{contact}}', 'Contact person'],
  ['{{appliedDate}}', 'Date you applied'],
  ['{{interviewDate}}', 'Next interview date'],
  ['{{today}}', "Today's date"],
];

export const DEFAULT_TEMPLATES = [
  {
    id: 'tpl-followup', builtin: true, category: 'Application follow-up', name: 'Application follow-up',
    subject: 'Following up on my {{title}} application',
    body: `Hello {{contact}},

I hope you are doing well. I applied for the {{title}} position at {{company}} on {{appliedDate}} and wanted to follow up to express my continued interest in the role.

I believe my background is a strong match for the team, and I would welcome the chance to discuss how I can contribute. Please let me know if there is any additional information I can provide.

Thank you for your time and consideration.

Best regards,
{{name}}`,
  },
  {
    id: 'tpl-confirm', builtin: true, category: 'Interview confirmation', name: 'Interview confirmation',
    subject: 'Confirming our interview for the {{title}} role',
    body: `Hello {{contact}},

Thank you for inviting me to interview for the {{title}} position at {{company}}. I am writing to confirm that I will attend on {{interviewDate}}.

Please let me know if there is anything I should prepare or bring, or if the details change.

I look forward to speaking with you.

Best regards,
{{name}}`,
  },
  {
    id: 'tpl-thanks', builtin: true, category: 'Thank-you', name: 'Post-interview thank-you',
    subject: 'Thank you – {{title}} interview',
    body: `Hello {{contact}},

Thank you for taking the time to speak with me about the {{title}} role at {{company}}. I enjoyed learning more about the team and the work ahead, and I am even more enthusiastic about the opportunity.

Our conversation reinforced that my experience would help me contribute quickly. If you need anything further from me, I would be glad to help.

Thank you again for your time.

Best regards,
{{name}}`,
  },
  {
    id: 'tpl-reschedule', builtin: true, category: 'Interview rescheduling', name: 'Request to reschedule interview',
    subject: 'Request to reschedule – {{title}} interview',
    body: `Hello {{contact}},

Thank you for scheduling my interview for the {{title}} position on {{interviewDate}}. Unfortunately, I have a conflict and would like to ask if we could find another time.

I am available on [proposed dates and times] and am happy to work around your schedule. I apologize for the inconvenience and appreciate your flexibility.

Best regards,
{{name}}`,
  },
  {
    id: 'tpl-accept', builtin: true, category: 'Offer acceptance', name: 'Offer acceptance',
    subject: 'Acceptance of the {{title}} offer',
    body: `Hello {{contact}},

Thank you for offering me the {{title}} position at {{company}}. I am delighted to accept the offer under the terms we discussed.

Please let me know the next steps, including paperwork, onboarding details and my start date of [start date].

I am excited to join the team.

Best regards,
{{name}}`,
  },
  {
    id: 'tpl-negotiate', builtin: true, category: 'Offer negotiation', name: 'Salary negotiation',
    subject: 'Regarding the {{title}} offer',
    body: `Hello {{contact}},

Thank you very much for the offer to join {{company}} as {{title}}. I am excited about the role and the team.

After reviewing the offer, I would like to discuss the compensation. Based on my experience, the scope of the role and market data for similar positions, I was hoping for a base salary of [target amount]. I am also open to discussing the overall package.

I would welcome the chance to talk this through and am confident we can find an arrangement that works for both of us.

Best regards,
{{name}}`,
  },
  {
    id: 'tpl-withdraw', builtin: true, category: 'Professional withdrawal', name: 'Withdraw application',
    subject: 'Withdrawing my application – {{title}}',
    body: `Hello {{contact}},

Thank you for considering me for the {{title}} position at {{company}} and for the time you and your team have invested.

After careful thought, I have decided to withdraw my application. This was not an easy decision, and I appreciate the opportunity to have learned about {{company}}.

I wish you and the team every success and hope our paths cross again.

Best regards,
{{name}}`,
  },
  {
    id: 'tpl-checkin', builtin: true, category: 'Application follow-up', name: 'Post-interview status check',
    subject: 'Checking in on the {{title}} hiring process',
    body: `Hello {{contact}},

I wanted to check in on the status of the {{title}} hiring process. I enjoyed our conversation on {{interviewDate}} and remain very interested in joining {{company}}.

If there is an expected timeline for next steps, I would appreciate hearing it. Please let me know if I can provide anything else.

Best regards,
{{name}}`,
  },
];
