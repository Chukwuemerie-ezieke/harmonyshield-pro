# Onboarding a school (operator checklist)

Follow this for every school that books HavonaShield. Tick each step in your own records.

## 1. Enquiry (day 0)
- [ ] Reply to the "Book onboarding" email within one working day with the quote, the invoice details and two possible onboarding dates.
- [ ] Ask who will be the school's HavonaShield **administrator** and who is its **Data Protection Officer** (or responsible person).
- [ ] Only keep what you need from the enquiry: school name, contact name, role, email, phone.

## 2. Paperwork
- [ ] Send the invoice.
- [ ] Send the [data processing agreement](https://havonashield.tech/dpa) for the school to sign. Print the page, or save it as PDF. Both sides sign.
- [ ] File the signed agreement and the paid invoice.

## 3. Set up the workspace (after payment)
```bash
npm run school:create -- --name "Exact School Name" --admin-email admin@school.edu.ng \
  --admin-name "Full Name" --state Anambra --remote
```
- [ ] Give the printed **temporary password** to the administrator by phone or in person, never in the same email as the sign-in address.
- [ ] Tell them they will choose their own password at first sign-in, at https://app.havonashield.tech.

## 4. Onboarding session (about 60 minutes)
- [ ] Administrator adds the DPO and staff under **Settings → Team**.
- [ ] Fill in the school profile in **Settings**, including the NDPC registration number if the school has one.
- [ ] Go through the first checklist item together: is the school a data controller of major importance? Agree who confirms the level (a licensed DPCO if unsure).
- [ ] Set due dates for the first five checklist items.
- [ ] Show incident reporting and the 72-hour breach plan.
- [ ] Ask every staff member to finish "NDPA 2023 Fundamentals for Educators" within two weeks.
- [ ] Show how to print the school report (Reports & Audit → Export report).

## 5. Follow-up
- [ ] Day 14: check **Training → Staff training progress** with the DPO and nudge staff who haven't started.
- [ ] Day 30: review the compliance score and next due dates.
- [ ] Before 31 March: if the school must file a compliance audit return, remind them to book their DPCO early.

## 6. When a school leaves
- [ ] Ask the administrator to download their data (**Settings → Your school's data**).
- [ ] Delete the school: `npm run school:delete -- --id <id> --confirm "Exact School Name" --remote`
- [ ] Confirm the deletion to the school in writing.
