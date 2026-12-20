import type { Incident } from "@shared/schema";
import { breachClock, NDPC_DEADLINE_HOURS } from "@shared/breach";

/**
 * Draft wording for a personal data breach, filled in from the incident record. The school's
 * DPO checks it, fills the gaps marked [like this], and sends it through the NDPC's official
 * channel and to the people affected. HavonaShield never sends these itself.
 *
 * The NDPC notice covers what NDPA s.40(3) asks for: what happened, the kinds and rough
 * number of people and records, a contact, the likely consequences, and what is being done.
 */

const TYPE_WORDS: Record<string, string> = {
  phishing: "a phishing attack (a fake message that tricked someone into giving away access or information)",
  malware: "harmful software on a school computer or system",
  ransomware: "ransomware, which locked school files or systems",
  data_breach: "personal data being lost, shared or seen by people who should not have it",
  unauthorized_access: "someone getting into a school account or system without permission",
  ddos: "an attack that overloaded a school website or system",
  insider_threat: "a person with school access misusing it",
  other: "a security incident",
};

function lagosTime(iso: string | null | undefined): string {
  if (!iso) return "[date and time]";
  return new Intl.DateTimeFormat("en-NG", {
    timeZone: "Africa/Lagos",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso)) + " (Lagos time)";
}

function people(count: number | null): string {
  return count && count > 0 ? `about ${count.toLocaleString("en-NG")} people` : "[number of people, even a rough estimate]";
}

export interface NoticeInput {
  incident: Incident;
  schoolName: string;
  contact: { name: string; email: string };
}

export interface Notice {
  title: string;
  subject: string;
  body: string;
}

export function breachNotices({ incident, schoolName, contact }: NoticeInput): { ndpc: Notice; people: Notice } {
  const clock = breachClock(incident);
  const what = TYPE_WORDS[incident.type] ?? TYPE_WORDS.other;
  const systems = incident.affectedSystems?.trim() || "[which systems or records, e.g. the school portal, result sheets, a staff laptop]";
  const reference = `Incident #${incident.id}`;

  const ndpcBody = [
    "To: The Nigeria Data Protection Commission",
    `From: ${schoolName}`,
    `Subject: Notification of a personal data breach (${reference})`,
    "",
    `1. Who we are`,
    `${schoolName} is notifying the Commission of a personal data breach under section 40 of the Nigeria Data Protection Act 2023.`,
    `Contact for this matter: ${contact.name}, ${contact.email}, [phone number].`,
    "",
    "2. What happened",
    `We became aware on ${lagosTime(clock?.awareAt)} of ${what}.`,
    `Summary: [describe in two or three sentences what happened and how it was found. Do not include pupils' names.]`,
    `Systems or records involved: ${systems}.`,
    "",
    "3. People and records affected",
    `Kinds of people: [pupils / parents and guardians / staff].`,
    `Number of people: ${people(incident.affectedCount)}.`,
    `Kinds of personal data: [e.g. names, class, dates of birth, home addresses, phone numbers, results, health or special needs records].`,
    `Number of records: [estimate].`,
    "",
    "4. Likely consequences",
    `[e.g. risk of scam calls or messages to parents pretending to be the school; exposure of children's details; fraud.]`,
    "",
    "5. What we have done and will do",
    `[e.g. reset passwords and removed access; contacted the service provider; told the people affected on [date]; extra staff training.]`,
    "",
    "6. Timing",
    clock && clock.minutesLeft < 0 && !incident.ndpcNotifiedAt
      ? `This notice is sent after the ${NDPC_DEADLINE_HOURS}-hour period. Reason for the delay: [explain].`
      : `This notice is sent within ${NDPC_DEADLINE_HOURS} hours of becoming aware of the breach. We will send further details as we learn them.`,
  ].join("\n");

  const peopleBody = [
    `Dear parent, guardian or member of staff,`,
    "",
    `We are writing to let you know about a data protection incident at ${schoolName} that may affect your information or your child's information.`,
    "",
    "What happened",
    `On ${lagosTime(clock?.awareAt)} we found ${what}. [Explain in one or two plain sentences.]`,
    "",
    "What information was involved",
    `[e.g. names, class, phone numbers. Say clearly what was NOT involved, such as bank details, if that is true.]`,
    "",
    "What we are doing",
    `[e.g. we have secured the account, changed passwords, informed the Nigeria Data Protection Commission and are reviewing how this happened.]`,
    "",
    "What you can do",
    "- Be careful with calls, SMS, WhatsApp messages or emails that claim to be from the school, especially any asking for payment or a PIN.",
    "- The school will never ask you to pay fees into a new account by phone or WhatsApp. Check with the bursary in person or on our known number first.",
    "- If you use the same password elsewhere, change it.",
    "",
    "Questions",
    `Please contact ${contact.name} at ${contact.email} or [phone number]. You also have the right to complain to the Nigeria Data Protection Commission.`,
    "",
    `We are sorry for any worry this causes.`,
    "",
    `[Name of the head of school]`,
    schoolName,
  ].join("\n");

  return {
    ndpc: {
      title: "Notice to the NDPC",
      subject: `Notification of a personal data breach: ${schoolName} (${reference})`,
      body: ndpcBody,
    },
    people: {
      title: "Letter to the people affected",
      subject: `Important: a data protection incident at ${schoolName}`,
      body: peopleBody,
    },
  };
}
