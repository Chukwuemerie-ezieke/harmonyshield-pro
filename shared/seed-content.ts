// Seed content: NDPA 2023 compliance checklist, training courses, and SAMPLE data for the demo school.
// Sample threats/news below are illustrative only and are shown exclusively in the demo.

// The checklist follows the Nigeria Data Protection Act 2023 (NDPA) and the NDPC's General Application
// and Implementation Directive 2025 (GAID). Section and article numbers are given so schools can check
// the source. Which duties apply depends on whether the school is a data controller of major importance;
// a licensed Data Protection Compliance Organisation (DPCO) can confirm a school's tier.
// `status` values are only used for the demo school; real schools start at "not_started".
export const complianceTemplate = [
  { itemKey: "dcpmi_assess", title: "Check if the school is of major importance", description: "Using the NDPC's GAID criteria (how many pupils, parents and staff the school holds data on), decide whether the school is a data controller of major importance and at which level. Record the answer: it decides which items below apply.", status: "compliant", weight: 8, category: "registration" },
  { itemKey: "ndpc_reg", title: "NDPC registration (if of major importance)", description: "If the school is a data controller of major importance, register with the Nigeria Data Protection Commission and renew every year (NDPA s.44; GAID Art. 9). Record the registration number in Settings.", status: "compliant", weight: 9, category: "registration" },
  { itemKey: "car_filing", title: "Annual compliance audit return (if required)", description: "Ultra-high and extra-high level controllers file a Compliance Audit Return through a DPCO licensed by the NDPC by 31 March each year (GAID Arts. 7 and 10). Late filing adds a penalty.", status: "partial", weight: 8, category: "registration" },
  { itemKey: "dpo_appt", title: "Data Protection Officer", description: "Designate a Data Protection Officer, publish their contact details and send them to the NDPC (NDPA s.32; GAID Art. 11). Schools not of major importance should still name a responsible person.", status: "compliant", weight: 8, category: "governance" },
  { itemKey: "data_inventory", title: "Record of what data the school holds", description: "Keep a register of the personal data held about pupils, parents and staff: what it is, why it is kept, where it is stored, who can see it and for how long.", status: "partial", weight: 8, category: "documentation" },
  { itemKey: "lawful_basis", title: "Lawful basis for each purpose", description: "Record the lawful basis for each use of personal data, such as admissions, teaching, fees, health records, CCTV and photos (NDPA s.25). Consent is only one of six bases.", status: "partial", weight: 7, category: "documentation" },
  { itemKey: "privacy_policy", title: "Privacy notice for parents, pupils and staff", description: "Publish a clear privacy notice covering purposes, lawful basis, who receives the data, how long it is kept, people's rights and how to complain to the NDPC (NDPA s.27; GAID Art. 27).", status: "partial", weight: 7, category: "documentation" },
  { itemKey: "consent_forms", title: "Parent or guardian consent for children's data", description: "Pupils under 18 are children under the NDPA. Where consent is the basis (for example, photos on social media), get it from a parent or guardian, keep a record and make it easy to withdraw (NDPA ss.26 and 31).", status: "compliant", weight: 9, category: "consent" },
  { itemKey: "dpia", title: "Impact assessment for pupil records", description: "The GAID makes a data protection impact assessment mandatory for educational services that process pupil records (GAID Art. 28). Complete it, and review it before adding new systems (NDPA s.28).", status: "not_started", weight: 8, category: "assessment" },
  { itemKey: "access_control", title: "Access control", description: "Give staff access only to the records they need, use individual accounts, and remove access when people leave.", status: "compliant", weight: 9, category: "security" },
  { itemKey: "encryption", title: "Encryption and backups", description: "Encrypt laptops, phones and storage that hold personal data, and keep tested backups (NDPA s.39).", status: "non_compliant", weight: 8, category: "security" },
  { itemKey: "breach_procedure", title: "Breach response plan (72 hours)", description: "Have a written plan: tell the NDPC within 72 hours of becoming aware of a breach likely to put people at risk, and tell affected people straight away when the risk is high (NDPA s.40; GAID Art. 33).", status: "partial", weight: 9, category: "incident_response" },
  { itemKey: "staff_training", title: "Staff data protection training", description: "Train all staff on data protection and security at least once a year, and keep a record of who completed it.", status: "non_compliant", weight: 7, category: "training" },
  { itemKey: "third_party", title: "Agreements with service providers", description: "Have a written data processing agreement with every provider that handles personal data for the school, such as the school portal, payment, cloud storage and email providers (NDPA s.29).", status: "not_started", weight: 6, category: "contracts" },
  { itemKey: "cross_border", title: "Data stored or sent outside Nigeria", description: "List services that store or send personal data abroad (many cloud services do) and make sure each transfer has a lawful basis under NDPA ss.41 to 43.", status: "not_started", weight: 6, category: "contracts" },
  { itemKey: "retention_policy", title: "Retention and deletion schedule", description: "Decide how long each kind of record is kept, and delete or anonymise it when that time ends (storage limitation, NDPA s.24).", status: "partial", weight: 7, category: "documentation" },
  { itemKey: "student_rights", title: "Requests from parents, pupils and staff", description: "Have a process to answer requests to see, correct, delete, restrict, move or object to the use of personal data (NDPA ss.34 to 38).", status: "partial", weight: 8, category: "rights" },
  { itemKey: "incident_log", title: "Security incident log", description: "Record every security incident and personal data breach, what was done and when, including those not reported to the NDPC.", status: "compliant", weight: 6, category: "monitoring" },
  { itemKey: "network_security", title: "Network and device security checks", description: "Check the school network, Wi-Fi and devices for weaknesses regularly, and keep systems updated.", status: "non_compliant", weight: 8, category: "security" },
  { itemKey: "cookie_notice", title: "School website cookie notice", description: "If the school website uses cookies that are not strictly needed (such as analytics), show a clear notice with a way to accept or decline (GAID Arts. 7 and 19).", status: "not_started", weight: 4, category: "documentation" },
];

// Demo-only sample threats. Every source and headline is invented and says so, so nobody can mistake
// them for real reports by a real agency, company or newspaper.
const SAMPLE_THREAT_SOURCE = "Sample feed (fictional)";
export const sampleThreats = [
  { title: "Sample: ransomware aimed at school records systems", description: "Fictional example. A ransomware strain encrypts school management databases and demands payment to unlock them.", severity: "critical", type: "ransomware", publishedAt: "2025-03-28T10:00:00Z" },
  { title: "Sample: fake exam-portal pages collecting pupils' logins", description: "Fictional example. Look-alike exam registration pages trick pupils and parents into entering their usernames and passwords.", severity: "high", type: "phishing", publishedAt: "2025-03-27T14:30:00Z" },
  { title: "Sample: school websites knocked offline during exams", description: "Fictional example. Floods of traffic make school websites and result portals unreachable in exam weeks.", severity: "high", type: "ddos", publishedAt: "2025-03-26T09:15:00Z" },
  { title: "Sample: tampered software update for a school management app", description: "Fictional example. A hijacked update channel installs malware on computers that run the school's management software.", severity: "critical", type: "malware", publishedAt: "2025-03-25T16:45:00Z" },
  { title: "Sample: reused passwords used to break into e-learning accounts", description: "Fictional example. Attackers try passwords leaked from other sites against school e-learning accounts.", severity: "medium", type: "unauthorized_access", publishedAt: "2025-03-24T11:20:00Z" },
  { title: "Sample: fake supplier invoices sent to bursars", description: "Fictional example. Emails posing as a regular supplier ask the bursar to pay into a new bank account.", severity: "high", type: "phishing", publishedAt: "2025-03-23T08:00:00Z" },
  { title: "Sample: database flaw in a student information system", description: "Fictional example. A coding flaw lets an outsider read student records without signing in.", severity: "critical", type: "vulnerability", publishedAt: "2025-03-22T13:30:00Z" },
  { title: "Sample: Wi-Fi jamming tool shared online", description: "Fictional example. A free tool can disconnect devices from campus Wi-Fi during computer-based tests.", severity: "medium", type: "ddos", publishedAt: "2025-03-21T15:00:00Z" },
  { title: "Sample: staff member copies student records to a flash drive", description: "Fictional example. Records are taken home on an unencrypted drive and later lost.", severity: "medium", type: "insider_threat", publishedAt: "2025-03-20T10:45:00Z" },
  { title: "Sample: crypto-mining software on a school server", description: "Fictional example. Hidden mining software slows a school's server and raises its electricity use.", severity: "low", type: "malware", publishedAt: "2025-03-19T09:00:00Z" },
  { title: "Sample: fee-payment page intercepted on public Wi-Fi", description: "Fictional example. Parents paying school fees over unsecured Wi-Fi have their card details intercepted.", severity: "high", type: "unauthorized_access", publishedAt: "2025-03-18T14:00:00Z" },
  { title: "Sample: open cloud folder exposes pupils' records", description: "Fictional example. A shared cloud folder set to 'anyone with the link' exposes report cards and addresses.", severity: "critical", type: "data_breach", publishedAt: "2025-03-17T11:30:00Z" },
].map((t) => ({ ...t, source: SAMPLE_THREAT_SOURCE, country: "Nigeria", isEducationSector: 1, iocData: null }));

export const courses = [
  {
    title: "NDPA 2023 Fundamentals for Educators",
    description: "What the Nigeria Data Protection Act 2023 means for teachers and school staff, and how to handle pupils' and parents' data.",
    durationMin: 45,
    icon: "Shield",
    contentMd: `# NDPA 2023 Fundamentals for Educators

## The law that applies today
The **Nigeria Data Protection Act 2023 (NDPA)** was signed on 12 June 2023. It created the **Nigeria Data Protection Commission (NDPC)**, which enforces it. In March 2025 the NDPC issued the **General Application and Implementation Directive (GAID)**, which explains how the Act works in practice. The older NDPR of 2019 has been replaced.

## What counts as personal data in a school
- Pupils' names, photos, report cards, admission and exam records
- Parents' and guardians' contact details and fee payments
- Staff records, salaries and appraisals
- Health information, special needs and disciplinary records. These are **sensitive** and need extra care.

Under the NDPA, a **child is anyone under 18**. Where a school relies on consent to use a pupil's data, it needs consent from a **parent or legal guardian** (s.31).

## The principles (s.24)
1. **Lawful, fair and transparent**: tell people what you do with their data.
2. **Purpose limitation**: use data only for the reason it was collected.
3. **Data minimisation**: collect only what you need.
4. **Accuracy**: keep records correct and up to date.
5. **Storage limitation**: delete records you no longer need.
6. **Integrity and confidentiality**: keep data secure.
7. **Accountability**: be able to show how you comply.

## Everyday rules for staff
- Don't share pupil lists, results or photos in public WhatsApp groups or social media without the school's approval.
- Lock your screen and never share your password.
- Don't take pupils' records home on personal devices or flash drives unless the school allows it and the device is encrypted.
- Pass any request from a parent to see or delete their child's data to the Data Protection Officer.

## What the school must do
- Decide whether it is a **data controller of major importance**. If so, register with the NDPC, appoint a **Data Protection Officer** and, at the higher levels, file an annual **compliance audit return** by **31 March**.
- Carry out a **data protection impact assessment**: the GAID makes one mandatory for educational services handling pupil records.
- Report a personal data breach that puts people at risk to the NDPC **within 72 hours**, and tell affected people straight away when the risk is high (s.40).

## Fines
For a data controller of major importance, the NDPC can fine the higher of **₦10 million or 2%** of annual gross revenue; for others, the higher of **₦2 million or 2%**.`,
    quizJson: JSON.stringify([
      { question: "Which law governs data protection in Nigeria today?", options: ["NDPR 2019", "Nigeria Data Protection Act 2023", "Cybercrimes Act 2015", "NITDA Act 2007"], correct: 1 },
      { question: "Under the NDPA, a child is anyone under what age?", options: ["13", "16", "18", "21"], correct: 2 },
      { question: "Who must give consent where a school relies on consent to use a pupil's data?", options: ["The pupil's class teacher", "A parent or legal guardian", "The school proprietor", "The NDPC"], correct: 1 },
      { question: "How soon must a risky personal data breach be reported to the NDPC?", options: ["24 hours", "48 hours", "72 hours", "7 days"], correct: 2 },
      { question: "Which principle means collecting only the data you need?", options: ["Purpose limitation", "Data minimisation", "Accuracy", "Storage limitation"], correct: 1 },
      { question: "A parent asks you for a copy of their child's records. What should you do?", options: ["Ignore it", "Post it in the class WhatsApp group", "Pass the request to the Data Protection Officer", "Email the whole class list"], correct: 2 },
    ]),
    passMark: 70,
  },
  {
    title: "Recognizing Phishing Attacks",
    description: "Learn to identify and respond to phishing attempts targeting educational staff.",
    durationMin: 30,
    icon: "Mail",
    contentMd: `# Recognizing Phishing Attacks

## What is Phishing?
Phishing is a social engineering attack where cybercriminals send fraudulent messages designed to trick recipients into revealing sensitive information or installing malware.

## Common Phishing Tactics in Schools
1. **Impersonation of Authority** - Emails pretending to be from the principal, ministry, or WAEC
2. **Urgent Payment Requests** - Fake invoices or urgent fund transfer requests
3. **JAMB/WAEC Result Scams** - Fake portals mimicking examination result sites
4. **Staff Salary Alerts** - Fake HR emails about salary changes requiring credential verification

## Red Flags to Watch
- Urgent language creating pressure to act immediately
- Unfamiliar sender addresses (check carefully for misspellings)
- Generic greetings like "Dear Sir/Madam"
- Requests for personal information or passwords
- Suspicious links (hover before clicking!)
- Unexpected attachments
- Poor grammar and formatting

## What to Do
1. **Don't click** any links or download attachments
2. **Report** the email to your ICT department immediately
3. **Verify** by contacting the supposed sender through known channels
4. **Delete** the email after reporting`,
    quizJson: JSON.stringify([
      { question: "What is the primary goal of a phishing attack?", options: ["Slow down your computer", "Trick you into revealing sensitive information", "Install updates", "Improve email security"], correct: 1 },
      { question: "Which is a red flag in a phishing email?", options: ["Sender's correct email", "No urgency", "Generic greeting", "Expected attachment"], correct: 2 },
      { question: "What should you do first when you suspect a phishing email?", options: ["Click links to verify", "Reply asking for confirmation", "Report to ICT department", "Forward to colleagues"], correct: 2 },
      { question: "Which Nigerian exam body is commonly impersonated in phishing?", options: ["NECO only", "NABTEB only", "JAMB and WAEC", "NUC only"], correct: 2 },
    ]),
    passMark: 70,
  },
  {
    title: "Password Security Best Practices",
    description: "Create and manage strong passwords to protect school systems and student data.",
    durationMin: 25,
    icon: "Lock",
    contentMd: `# Password Security Best Practices

## Why Strong Passwords Matter
Weak passwords are the #1 cause of unauthorized access to school systems. A compromised password can expose student records, financial data, and staff information.

## Creating Strong Passwords
- Minimum 12 characters
- Mix of uppercase, lowercase, numbers, and symbols
- Avoid personal information (names, birthdays)
- Use passphrases: "MySchool$Enugu2024!" is stronger than "password123"
- Never reuse passwords across systems

## Password Management
- Use a password manager to store credentials securely
- Enable two-factor authentication (2FA) wherever available
- Change passwords every 90 days for sensitive systems
- Never share passwords with colleagues

## School-Specific Guidelines
- Each staff member must have individual login credentials
- Shared accounts are prohibited for systems containing student data
- Admin accounts require stronger passwords (16+ characters)
- Student accounts should have age-appropriate password requirements`,
    quizJson: JSON.stringify([
      { question: "What is the minimum recommended password length?", options: ["6 characters", "8 characters", "10 characters", "12 characters"], correct: 3 },
      { question: "How often should sensitive system passwords be changed?", options: ["Every 30 days", "Every 90 days", "Every year", "Never"], correct: 1 },
      { question: "Which is the strongest password?", options: ["password123", "School2024", "MySchool$Enugu2024!", "12345678"], correct: 2 },
      { question: "What is prohibited for systems containing student data?", options: ["Long passwords", "Shared accounts", "Two-factor authentication", "Password managers"], correct: 1 },
    ]),
    passMark: 70,
  },
  {
    title: "Incident Response Procedures",
    description: "Know how to respond to cybersecurity incidents following the school's incident response plan.",
    durationMin: 40,
    icon: "AlertTriangle",
    contentMd: `# Incident Response Procedures

## The 5-Step Process
1. **Identify** - Detect and confirm the incident
2. **Contain** - Limit the damage and prevent spread
3. **Investigate** - Determine the root cause
4. **Remediate** - Fix the vulnerability and restore systems
5. **Review** - Document lessons learned

## Common School Incidents
- Unauthorized access to student records
- Malware infection on school computers
- Phishing attacks on staff email
- Website defacement
- Data leaks or breaches

## Your Role
Every staff member plays a role in incident response:
- **Report immediately** to the ICT department
- **Preserve evidence** - don't delete or modify anything
- **Follow instructions** from the incident response team
- **Document** what you observed and when

## Reporting a personal data breach (NDPA s.40)
When a breach involves personal data:
- Tell the school's management and Data Protection Officer **immediately**
- The school tells the **NDPC within 72 hours** of becoming aware, if the breach is likely to put people at risk
- The school tells **affected pupils, parents or staff straight away** when the risk to them is high
- Keep a record of every breach, including ones not reported to the NDPC`,
    quizJson: JSON.stringify([
      { question: "What is the first step in incident response?", options: ["Contain", "Investigate", "Identify", "Remediate"], correct: 2 },
      { question: "Within how many hours must breaches be reported to NDPC?", options: ["24 hours", "48 hours", "72 hours", "1 week"], correct: 2 },
      { question: "What should you NOT do when you discover an incident?", options: ["Report to ICT", "Preserve evidence", "Delete suspicious files", "Document observations"], correct: 2 },
      { question: "How many steps are in the incident response process?", options: ["3", "4", "5", "6"], correct: 2 },
    ]),
    passMark: 70,
  },
  {
    title: "Safe Internet Use in Schools",
    description: "Guidelines for safe internet usage for both staff and students.",
    durationMin: 30,
    icon: "Globe",
    contentMd: `# Safe Internet Use in Schools

## Staff Guidelines
- Only access work-related websites on school networks
- Use VPN when accessing school systems remotely
- Don't download unauthorized software
- Keep browsers and plugins updated
- Report suspicious websites to ICT

## Student Safety
- Implement content filtering on school networks
- Monitor computer lab usage
- Teach students about online safety
- Set clear acceptable use policies
- Report cyberbullying incidents

## Social Media Policy
- Don't share student information on social media
- Official school accounts must be managed by authorized staff
- Personal social media use should not reference students
- Staff should maintain professional boundaries online

## Network Security
- Connect only to authorized WiFi networks
- Don't use personal hotspots for school work
- Report unusual network behavior
- Don't share WiFi passwords with unauthorized persons`,
    quizJson: JSON.stringify([
      { question: "What should staff use when accessing school systems remotely?", options: ["Public WiFi", "VPN", "Personal email", "Social media"], correct: 1 },
      { question: "Who should manage official school social media accounts?", options: ["Any staff member", "Students", "Authorized staff only", "Parents"], correct: 2 },
      { question: "What should be implemented on school networks for student safety?", options: ["No restrictions", "Content filtering", "Social media access", "Gaming sites"], correct: 1 },
      { question: "What should you report to ICT?", options: ["Normal websites", "Suspicious websites", "Social media posts", "News articles"], correct: 1 },
    ]),
    passMark: 70,
  },
  {
    title: "Physical Security & Device Management",
    description: "Protecting school hardware, devices, and physical access to data systems.",
    durationMin: 35,
    icon: "HardDrive",
    contentMd: `# Physical Security & Device Management

## Device Security
- Lock computers when stepping away (Win+L or Cmd+L)
- Don't leave laptops/tablets unattended
- Use cable locks for equipment in public areas
- Encrypt portable storage devices
- Report lost or stolen devices immediately

## Access Control
- Server rooms must be locked at all times
- Maintain visitor logs for ICT areas
- Don't prop open secured doors
- Report broken locks or security cameras
- Key/card access for sensitive areas only

## Data Disposal
- Shred paper documents containing personal data
- Wipe hard drives before disposing of equipment
- Don't throw away documents in regular bins
- Follow the school's data retention schedule

## Backup Procedures
- Regular automated backups of student records
- Store backup copies securely offsite
- Test backup restoration quarterly
- Document backup schedules and procedures`,
    quizJson: JSON.stringify([
      { question: "What keyboard shortcut locks a Windows computer?", options: ["Ctrl+L", "Alt+L", "Win+L", "Shift+L"], correct: 2 },
      { question: "How should hard drives be handled before disposal?", options: ["Thrown away", "Wiped/destroyed", "Given to students", "Left in storage"], correct: 1 },
      { question: "How often should backup restoration be tested?", options: ["Monthly", "Quarterly", "Annually", "Never"], correct: 1 },
      { question: "What should be maintained for ICT area visitors?", options: ["Nothing", "Visitor logs", "Social media posts", "Email records"], correct: 1 },
    ]),
    passMark: 70,
  },
];

// Demo-only sample news. Invented headlines from an invented source, with no links.
const SAMPLE_NEWS_SOURCE = "Sample news (fictional)";
export const sampleNews = [
  { title: "Sample: schools prepare for data protection audits", summary: "Fictional example. Head teachers review their checklists before the annual compliance audit season.", publishedAt: "2025-03-27T08:00:00Z", keywords: "compliance,audit,schools" },
  { title: "Sample: secondary school completes a cybersecurity review", summary: "Fictional example. A school finds weak Wi-Fi passwords and unencrypted laptops and fixes both within a month.", publishedAt: "2025-03-25T10:30:00Z", keywords: "audit,cybersecurity,schools" },
  { title: "Sample: rise in phishing emails aimed at teachers", summary: "Fictional example. Teachers receive fake salary and promotion emails that ask them to sign in.", publishedAt: "2025-03-23T14:00:00Z", keywords: "phishing,teachers" },
  { title: "Sample: free data protection workshop for school leaders", summary: "Fictional example. A one-day workshop shows school leaders how to handle parents' data requests.", publishedAt: "2025-03-20T09:00:00Z", keywords: "training,schools" },
  { title: "Sample: ransomware disrupts a college's exam timetable", summary: "Fictional example. A college restores its systems from backups after ransomware locks its files.", publishedAt: "2025-03-18T11:00:00Z", keywords: "ransomware,exams" },
].map((n) => ({ ...n, source: SAMPLE_NEWS_SOURCE, url: null as string | null }));
