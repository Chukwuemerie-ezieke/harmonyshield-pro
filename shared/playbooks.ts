/**
 * Ready-made safety kits: short checklists a school works through, and messages it can copy
 * and send. Content lives in code (like the training courses' answer keys, it is the same for
 * every school); each school's ticks are stored in playbook_checks.
 *
 * Messages contain [placeholders] the school must fill in before sending.
 */

export const PLAYBOOK_CATEGORIES = {
  safety_kit: "Safety kits",
  exams: "Exams and results",
} as const;
export type PlaybookCategory = keyof typeof PLAYBOOK_CATEGORIES;

export interface PlaybookItem {
  key: string;
  text: string;
  /** Why it matters or how to do it, in one or two sentences. */
  detail?: string;
}

export interface PlaybookMessage {
  key: string;
  title: string;
  text: string;
}

export interface Playbook {
  slug: string;
  title: string;
  category: PlaybookCategory;
  audience: string;
  summary: string;
  items: PlaybookItem[];
  messages?: PlaybookMessage[];
  /** Shows the payment check log under the checklist. */
  hasPaymentLog?: boolean;
}

const whatsappGroups: Playbook = {
  slug: "whatsapp-groups",
  title: "WhatsApp group safety",
  category: "safety_kit",
  audience: "Class teachers, form masters and anyone who runs a school WhatsApp group",
  summary: "Keep class and parent groups useful without leaking pupils' details or helping scammers.",
  items: [
    {
      key: "admin_only_settings",
      text: "Set every school group so only admins can change the group name, picture and settings.",
      detail: "In the group, open Group settings and set Edit group settings to Only admins. Scammers often rename a hijacked group to look official.",
    },
    {
      key: "approve_members",
      text: "Turn on Approve new participants, and never post group invite links on public pages.",
      detail: "Anyone with an invite link can join and see every parent's phone number.",
    },
    {
      key: "two_admins",
      text: "Make sure each group has at least two staff admins, and remove staff who leave the school straight away.",
    },
    {
      key: "two_step_pin",
      text: "Turn on WhatsApp two-step verification (a 6-digit PIN) on every phone that admins a school group.",
      detail: "WhatsApp: Settings → Account → Two-step verification. It stops someone who tricks you into sharing an SMS code from taking over your account.",
    },
    {
      key: "never_post",
      text: "Agree what is never posted in groups: result sheets, class lists with phone numbers, fee debtor lists, medical or special needs details, home addresses.",
      detail: "Send anything about one child privately to that child's parent.",
    },
    {
      key: "photo_consent",
      text: "Only post pupils' photos where the consent register allows Class and parent WhatsApp groups.",
    },
    {
      key: "official_payments",
      text: "Pin a message saying the school never asks for payment into a new account through WhatsApp.",
    },
    {
      key: "school_number",
      text: "Use a school-owned phone number for official groups where possible, not a teacher's personal line.",
    },
    {
      key: "lost_phone",
      text: "Agree what to do when a phone that admins a group is lost or stolen: another admin removes it at once, the SIM is blocked, and it is reported as an incident.",
    },
    {
      key: "end_of_session",
      text: "At the end of each session, close or reset groups for classes that have moved on.",
    },
  ],
  messages: [
    {
      key: "group_rules",
      title: "Group rules to pin",
      text: [
        "Welcome to the [class] parents' group of [school name].",
        "",
        "1. This group is for school notices and questions about the class.",
        "2. Please do not share other children's photos or details outside this group.",
        "3. Results, fees owed and anything about one child are never posted here. The school will contact you directly.",
        "4. The school will NEVER ask you to pay into a new account through WhatsApp. Our only fees account is [bank name, account name and number]. If in doubt, call the bursary on [school number].",
        "5. Ignore anyone in this group or outside it who asks for money, a PIN or a code sent to your phone.",
        "",
        "Thank you for helping keep our children safe.",
      ].join("\n"),
    },
    {
      key: "hijack_warning",
      title: "Warning if a staff WhatsApp account is taken over",
      text: [
        "Important notice from [school name]:",
        "",
        "[Name]'s WhatsApp account has been taken over by someone else. Please ignore any messages from that number asking for money, codes or personal details, and do not click links sent from it.",
        "",
        "We will tell you when it is safe again. For anything urgent, call the school on [school number].",
      ].join("\n"),
    },
  ],
};

const bursarPaymentCheck: Playbook = {
  slug: "bursar-payment-check",
  title: "Bursar payment-fraud check",
  category: "safety_kit",
  audience: "Bursar, accounts staff, proprietor and head of school",
  summary: "Stop fake invoices and \"new bank account\" messages before the school pays a fraudster.",
  hasPaymentLog: true,
  items: [
    {
      key: "no_change_by_message",
      text: "Never change a supplier's or staff member's bank details because of an email, SMS or WhatsApp message alone.",
      detail: "Fake \"we have changed our account\" messages are the most common way schools lose money.",
    },
    {
      key: "call_known_number",
      text: "Before paying a new or changed account, call the supplier on the number already in your records, not a number in the message.",
    },
    {
      key: "second_approval",
      text: "A second person (head or proprietor) approves every change to bank details before the next payment.",
    },
    {
      key: "urgent_requests",
      text: "Confirm by a voice call any urgent payment request that seems to come from the proprietor or head by WhatsApp or email.",
      detail: "Scammers copy profile photos and write \"I'm in a meeting, pay this now\".",
    },
    {
      key: "bank_codes",
      text: "Nobody shares bank tokens, OTPs or online banking passwords, even with colleagues or callers who say they are from the bank.",
    },
    {
      key: "two_signatories",
      text: "Agree a limit above which two people must approve a transfer, and set it up with the bank.",
    },
    {
      key: "refunds",
      text: "Pay fee refunds only into the account the payment came from, unless the parent confirms a change in person.",
    },
    {
      key: "log_every_check",
      text: "Record every check in the log below, whatever the outcome.",
    },
    {
      key: "if_money_sent",
      text: "Know what to do if money goes to a fraudster: call the school's bank at once to try to stop it, report it as an incident here, and report it to the police.",
    },
  ],
};

const parentAwareness: Playbook = {
  slug: "parent-awareness",
  title: "Parent awareness pack",
  category: "safety_kit",
  audience: "Head of school, admin office and class teachers",
  summary: "Short messages to send parents at the start of term and before fee and exam deadlines.",
  items: [
    { key: "official_channels", text: "List the school's official phone numbers, social media pages, website and fees account, and fill them into the messages below." },
    { key: "start_of_term", text: "Send the fees and fake-account message at the start of each term." },
    { key: "before_exams", text: "Send the results and PIN message before exam results are released." },
    { key: "photos_message", text: "Send the photo-sharing message after events where parents take photos." },
    { key: "pin_messages", text: "Pin the most important message in each parents' group." },
  ],
  messages: [
    {
      key: "fake_accounts",
      title: "Fees and fake accounts",
      text: [
        "Dear parents,",
        "",
        "[School name] will NEVER ask you to pay school fees or levies into a new account by phone call, SMS or WhatsApp. Our only fees account is [bank name, account name and number].",
        "",
        "If you get a message about a new account, do not pay. Call the bursary on [school number] or visit the school.",
        "",
        "Thank you.",
      ].join("\n"),
    },
    {
      key: "fake_pages",
      title: "Fake school pages",
      text: [
        "Dear parents,",
        "",
        "Our only official pages are: [website], [Facebook page], [Instagram]. Please ignore any other page or group using our name, especially ones offering admission, scholarships or forms for a fee.",
        "",
        "If you see a fake page, please tell us on [school number].",
      ].join("\n"),
    },
    {
      key: "results_pins",
      title: "Results and PINs",
      text: [
        "Dear parents,",
        "",
        "Results will only be released through [result portal or method]. Never pay anyone who offers to \"upgrade\" results, sell exam questions or send result PINs by WhatsApp.",
        "",
        "Keep your child's result PIN private. School staff will never ask you for a code sent to your phone.",
      ].join("\n"),
    },
    {
      key: "photo_sharing",
      title: "Sharing photos of children",
      text: [
        "Dear parents,",
        "",
        "Thank you for joining us at [event]. Please share photos of your own child only, and do not post photos of other children online without their parents' agreement.",
        "",
        "Some families have asked that their child's photo is not shared. Let's respect every family's choice.",
      ].join("\n"),
    },
    {
      key: "codes",
      title: "Codes sent to your phone",
      text: [
        "Dear parents,",
        "",
        "No member of staff will ever ask you to send them a code you received by SMS or WhatsApp. Sharing that code can let someone take over your WhatsApp or bank account.",
        "",
        "If someone asks, even with a teacher's name or photo, do not send it and call the school on [school number].",
      ].join("\n"),
    },
  ],
};

const cbtExamDay: Playbook = {
  slug: "cbt-exam-day",
  title: "CBT and exam-day security",
  category: "exams",
  audience: "Exam officer, ICT teacher and invigilators",
  summary:
    "Protect the school's own CBT and paper exams, from the question bank to the last candidate. For WAEC, NECO and JAMB exams, the exam body's own rules come first.",
  items: [
    {
      key: "question_bank_access",
      text: "Limit who can open the question bank to two named staff, and never send questions by WhatsApp or email.",
      detail: "Most leaks start with a question file forwarded \"just for typing\" or \"just for checking\".",
    },
    {
      key: "question_storage",
      text: "Keep question files and exam papers on an encrypted or offline computer, or locked away, until the exam starts.",
    },
    {
      key: "default_passwords",
      text: "Change default passwords on the CBT software's admin account, the exam server and the lab router.",
      detail: "Keep the new passwords in a sealed envelope with the head of school.",
    },
    {
      key: "exam_accounts",
      text: "Use exam-only accounts on lab computers, with no access to email, social media, shared folders or the internet beyond the CBT.",
    },
    {
      key: "update_scan",
      text: "Update and scan every exam computer for malware a week before the exam, not on the morning.",
    },
    {
      key: "usb_policy",
      text: "No flash drives in the lab during exams. Switch off USB storage on exam computers where the software allows.",
    },
    {
      key: "network_plan",
      text: "Run the CBT on a separate lab network or wired connection, and change or switch off the lab Wi-Fi password for the exam.",
      detail: "A shared Wi-Fi password lets anyone nearby join, slow the network or knock candidates offline.",
    },
    {
      key: "power_backup",
      text: "Test the power backup and the CBT software's save-and-resume before the day.",
    },
    {
      key: "phones",
      text: "Collect phones, smart watches and earpieces at the door, or seal them in labelled bags.",
    },
    {
      key: "seat_plan",
      text: "Print a seating plan that links each candidate to a computer number, and check identity at the door.",
    },
    {
      key: "invigilator_log",
      text: "Keep an invigilator log: start and end times, computer faults, and anyone who leaves the room.",
    },
    {
      key: "after_exam",
      text: "After the exam, save results only to the agreed place, end every candidate session and sign out of admin accounts.",
    },
    {
      key: "report_same_day",
      text: "Report any leak, hidden device, hacking attempt or lost exam file as an incident in HavonaShield the same day.",
    },
  ],
  messages: [
    {
      key: "candidate_rules",
      title: "Exam rules for candidates",
      text: [
        "[School name] exam rules for [exam name]:",
        "",
        "1. Phones, smart watches and earpieces are not allowed in the exam room. Hand them in at the door.",
        "2. No flash drives, notes or papers near the computers.",
        "3. Sign in only with the exam account you are given. Do not share it.",
        "4. Tell the invigilator at once if your computer freezes or shows anything unusual. Do not try to fix it yourself.",
        "5. Anyone selling \"expo\" or leaked questions is a scammer or is cheating. Report them to [exam officer].",
      ].join("\n"),
    },
    {
      key: "parents_exam_notice",
      title: "Exam notice to parents",
      text: [
        "Dear parents,",
        "",
        "[Exam name] starts on [date]. Phones and smart watches will not be allowed in the exam rooms.",
        "",
        "Please do not pay anyone who offers exam questions, \"expo\" or help with results. These offers are scams or cheating, and candidates found with leaked questions will be dealt with under the school's rules.",
        "",
        "For any question, call [exam officer] on [school number].",
      ].join("\n"),
    },
  ],
};

const resultsRelease: Playbook = {
  slug: "results-release",
  title: "Safe results release",
  category: "exams",
  audience: "Exam officer, head of school, admin office and class teachers",
  summary: "Get results to the right parents only, without exposing other children or helping result scammers.",
  items: [
    {
      key: "one_channel",
      text: "Release results through one official channel (result portal, printed report cards, or password-protected PDFs) and tell parents which one in advance.",
    },
    {
      key: "no_public_lists",
      text: "Never post result sheets, broadsheets or rankings with full names in WhatsApp groups, on social media or on notice boards.",
    },
    {
      key: "pin_handling",
      text: "Hand result PINs or scratch cards to parents in sealed envelopes, or send each one privately, and keep a record of who received which.",
    },
    {
      key: "pdf_passwords",
      text: "If you send report cards by email or WhatsApp, protect each PDF with a password and send the password separately, for example by SMS.",
    },
    {
      key: "check_contacts",
      text: "Check parents' phone numbers and emails before sending. One wrong digit sends a child's result to a stranger.",
    },
    {
      key: "portal_security",
      text: "Before release, check the result portal uses HTTPS, staff accounts have strong passwords and two-step sign-in, and leavers' accounts are removed.",
    },
    {
      key: "minimum_data",
      text: "Put only what parents need on report cards. Leave out health notes, home addresses and fee balances.",
    },
    {
      key: "fees_privately",
      text: "If results are held back for unpaid fees, tell those parents privately. Never post debtor lists.",
    },
    {
      key: "changes_logged",
      text: "Record every change to a result after it is approved, with who approved it and why.",
    },
    {
      key: "warn_parents",
      text: "Send the Results and PINs message from the Parent awareness pack a few days before release.",
    },
    {
      key: "wrong_send",
      text: "Tell parents how to report a wrong result or a result sent to the wrong person, and treat a wrong send as a possible data breach (report it as an incident).",
    },
  ],
  messages: [
    {
      key: "release_notice",
      title: "Results release notice to parents",
      text: [
        "Dear parents,",
        "",
        "[Term] results will be released on [date] through [result portal or method] only.",
        "",
        "Your child's result PIN will be [given in a sealed envelope / sent to your phone number on our records]. Please keep it private.",
        "",
        "The school will never ask you to pay to see, change or \"upgrade\" a result. If you receive a result that is not your child's, or think a result is wrong, please call [exam officer] on [school number].",
      ].join("\n"),
    },
  ],
};

export const PLAYBOOKS: Playbook[] = [whatsappGroups, bursarPaymentCheck, parentAwareness, cbtExamDay, resultsRelease];

export function findPlaybook(slug: string): Playbook | undefined {
  return PLAYBOOKS.find((p) => p.slug === slug);
}
