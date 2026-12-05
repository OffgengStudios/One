# Importing existing HAPPY data from Google Sheets: plan

Status: PLAN, not started. Nothing is imported until the decisions in section
8 are made and the rehearsal in step 6 is signed off. Field mapping builds on
[31-SUPPLY-FIELD-INVENTORY.md](31-SUPPLY-FIELD-INVENTORY.md).

## 1. What we are importing

Jobberman Ghana keeps HAPPY records in Google Sheets, written by an old web
form and Apps Script (reviewed 5 Dec 2026, files outside this repository):

| Source | Sheets | Written by |
| --- | --- | --- |
| A. HAPPY questionnaire sheet | `General`, `CapacityBuilding`, `Placement`, `Counters` | The old registration form (`Code.gs` web app) |
| B. Jobberman DQA workbook | `1. Participant Onboarding`, `2. Capacity Building`, `3. Employment` | Staff entry, with an `onEdit` sync script and report generator |

To confirm first: are A and B the same people, or does B hold records that
were never in A? The plan assumes **B is the cleaned master** and A is
cross-checked against it. Change that if Jobberman says otherwise.

### Source B profile (reviewed 5 Dec 2026, counts only)

Workbook "HAMIS DQA - Jobberman v3" is the programme's DQA Tool v2 (dated 4
May 2026). Implementing partners submit it monthly, it is reviewed within
five days, and it holds up to 5,500 rows per sheet. Programme period: Y3Q3.

- Onboarding: 590 participants (447 female, 142 male, 1 invalid sex value;
  531 youth, 59 non-youth). None has a HAMIS ID yet.
- Capacity building: 144 trainings. Completion, certificate, trainer type and
  training partner are blank for all of them.
- Employment: 88 records. All are wage jobs in the "Additional" category held
  by people already employed at onboarding; 19 of them are non-youth. These
  are not placements made by the programme (rule 5.1).
- Data quality to fix or map:
  - spelling variants ("Greater_Accra", "Peri Urban", "… Municipal
    District", community spellings, job-role capitalisation);
  - 68 participants recorded with a guarantor's Ghana Card;
  - Excel date serial numbers.
- Reference lists to adopt:
  - income bands;
  - education mapping;
  - disability types;
  - 634 sector → industry → job type → job role rows;
  - training thematic areas per value chain;
  - job pathways;
  - definitions of Youth, Non-Youth, New/Improved/Additional employment,
    and enterprise sizes (GEA L.I. 2470).

Source B is the master to import.

## 2. Before anything else: close the old form's exposure

The old Apps Script web app returns every participant row, including Ghana
Card and Voter ID numbers, to anyone with its address
(`?action=getSheetData`). The form page also contains its admin password. If
it is still deployed, archive or restrict the web app and change that
password. Jobberman's data protection contact must decide whether this is a
reportable breach. The import does not depend on that web app; it reads
exported files.

## 3. Principles

- **One system of record.** After cutover, records are created and changed
  only in HAPPY. The sheets become a read-only archive.
- **Rehearse before the real run.** Every import runs as a dry run first. A
  dry run validates and reports, and writes nothing.
- **Never auto-merge people.** Suspected duplicates go to the existing
  duplicate-review queue for staff to decide.
- **Keep the trail.** Every imported record is marked as imported from
  legacy sheets, keeps its old Participant ID and HAMIS ID as external
  references, and produces an audit event.
- **Safe to re-run.** An import can run again without creating copies. Rows
  already imported, matched on their old Participant ID, are skipped or
  reported.
- **Real data never touches a laptop or Git.** Exports move through an
  encrypted, access-controlled location. The import runs on the staging and
  then the production server, never on a development machine. Reports show
  row numbers and counts, never names, phones or ID numbers.

## 4. Field mapping

| Old column(s) | HAPPY field | Rule |
| --- | --- | --- |
| ParticipantID | External reference `LEGACY_SHEET` | Kept for lookup; HAPPY issues its own participant code |
| HAMISID | External reference `HAMIS` | As today |
| OnboardingDate | onboarding_date | Required. Accept ISO and MM/DD/YYYY; flag anything else |
| ImplementingPartner | implementing_partner | Jobberman, Agrico, YouthEmpower, SkillsGH, Other |
| Region / District | region_code / district_code | Matched to the official list of 16 regions and 261 districts. Close spellings are matched and listed; no match goes to review |
| Community, LocationStatus | community, location_status | Rural / Urban / Peri-Urban |
| Surname, FirstName, OtherNames | Person names | Trimmed; title case is not forced |
| Sex, DOB | Person sex, date_of_birth | DOB before onboarding; age is recalculated, not imported |
| Age, ParticipantTypeAge | Not imported | Derived from DOB and the onboarding date |
| Telephone | phone_raw / phone_normalized | Ghana numbers: 10 digits starting 0, normalised to +233 |
| IDType, GhanaCardID, VoterID | Protected ID slots | Encrypted on import. Invalid formats are flagged, not dropped |
| RefugeeStatus, Nationality, Displacement*, Original/HostCommunity, Disability* | Sensitive profile | Restricted fields |
| EducationLevel | Education record (highest) | |
| EmploymentStatus, CurrentOccupation, MonthlyIncome, IncomeFrequency | Baseline employment and income | Baseline only; never a placement |
| Sector, Industry, JobType, JobRole, Work* | Employment fields | Job types: Management, Technical, Administrative, Support |
| CapacityBuilding rows and Training* columns | Training enrolment and completion | Mode, platform, trainer type, completion, certificate, modules, digital-skills track |
| Placement rows and Placement*, Pl*, Employer*, Contract, WorkHours | Placement plus employer | See rule 5.1 |
| CurrentlyEmployed, CurrentEmployer, CurrentJobRoleAlt, CurrentIncomeAlt | Follow-up outcome | Dated to the row's timestamp |
| SubmissionID, CollectorName, DeviceID, Timestamp | Import notes and audit | For traceability only |

## 5. Rules that need care

**5.1 Old placements.** HAPPY confirms a placement only with an actual start
and proof of first pay. The sheets have neither. Recommended: import them as
**started placements awaiting first-income proof**, with their employer, role
and start date. They show up in Follow-through so staff can collect the proof
(the employer first-pay link, a payslip or mobile money record). They count
as confirmed only once that proof is recorded. Reports can also show a
separate "reported before HAPPY" figure for continuity with past reports.

**5.2 Consent.** People registered on the old form agreed to its declaration,
but no notice version was recorded. They are imported with consent version
`LEGACY-FORM` dated to their onboarding date. Staff ask them to agree to the
new notice (`HAPPY-PN-1`) at their next contact.

**5.3 Employers.** Employer names in placement rows are matched to existing
employer records using the platform's duplicate check. Close matches are
listed for staff instead of being merged automatically.

**5.4 Region and district names.** Values that do not match the official list
exactly are matched where the spelling is close, and those matches are
listed. The rest go to a review sheet for M&E to correct before the real run.

## 6. Steps

1. **Close the exposure** (section 2). Jobberman.
2. **Export.** The sheet owner downloads each sheet as `.xlsx` (not CSV, which
   loses leading zeros in phone numbers), puts it in the agreed secure
   location and shares a checksum.
3. **Profile.** A read-only report covering:
   - rows and columns per sheet;
   - how complete each column is;
   - invalid phone numbers, Ghana Card numbers and dates;
   - region and district names that need matching;
   - likely duplicates;
   - capacity-building or placement rows that point to no participant.

   M&E decides which fixes to make in the sheet before import.
4. **Build the importer:** `scripts/api.py import-legacy --file … --dry-run`.
   It is safe to re-run, works in batches inside transactions, writes audit
   events and produces a report without personal details. It is tested
   against a synthetic workbook with the same headers and edge cases (bad
   dates, duplicates, missing districts, orphan rows), included in CI.
5. **Rehearse on staging** with the real export. M&E checks that totals match
   the sheets and Jobberman's last executive report: participants by region,
   sex and partner, plus training completions and placements. Differences are
   explained or fixed.
6. **Sign-off.** M&E records the reconciliation result and approves the real
   run.
7. **Cutover.**
   - Announce a freeze date.
   - Stop the old form and switch HAPPY-COLLECT live.
   - Export the final sheets and import them (only rows that are new or
     changed since the rehearsal).
   - Set the sheets to read-only.
8. **Afterwards:**
   - Staff work through the duplicate-review queue and the placements waiting
     for first-pay proof.
   - The sheets are archived under the agreed retention rule.

## 7. Prerequisites

- A staging environment (hosting is not set up yet).
- The participant privacy notice approved (for the re-consent step).
- The decisions in section 8.

## 8. Decisions needed

1. Which workbook is the master: A, B, or both merged?
2. Old placements: import them as started and awaiting first-pay proof
   (recommended), or as confirmed?
3. Re-consent of legacy participants at next contact: yes (recommended) or no?
4. Who exports the sheets, where they are stored securely, and who signs off
   the reconciliation (suggested: the M&E lead)?
5. Freeze date for the old form and sheets.
6. How long the archived sheets are kept after cutover.
