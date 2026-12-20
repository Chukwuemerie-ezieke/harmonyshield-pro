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

export const PLAYBOOKS: Playbook[] = [whatsappGroups, bursarPaymentCheck, parentAwareness];

export function findPlaybook(slug: string): Playbook | undefined {
  return PLAYBOOKS.find((p) => p.slug === slug);
}
