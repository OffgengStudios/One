# Open Decisions — Do Not Invent

Codex must not silently resolve these as programme policy.

Participant lifecycle update, 29 October 2026: the user confirmed Ghana Card at
onboarding completion, independent Ghana Card/Voter's ID storage, an explicit
Onboarding Date, current age plus event-specific ages, and the 16 placement fields.
Drafts remain available. See [implementation and reporting rules](52-PARTICIPANT-LIFECYCLE.md).
Age-36 classification and income bands are settled (see the 5 Dec 2026 table).
Outreach support treatment and official multi-job/outcome counting remain open.

## Approved programme policies, 5 Dec 2026

Approved by the user on 5 Dec 2026. Applied in migration
`0047_approved_policies` unless marked otherwise.

| # | Policy | Decision |
| --- | --- | --- |
| 2 | Onboarding policy | Approved. Goes live with the approved privacy notice. |
| 3 | Data retention | Full records while someone is in HAPPY and for 5 years after the programme ends. Then names, phone numbers and Ghana Card numbers are removed and anonymised data is kept for analysis. *To build: the anonymisation job, before the programme end date.* |
| 4 | Who uses the data | Jobberman Ghana is responsible for the data. Employers see a candidate's profile and CV only when the candidate is put forward to them, never the Ghana Card number. Agri-Impact and the Mastercard Foundation receive totals and anonymised reports. |
| 5 | Data protection details | Jobberman supplies its legal name, contact person and Data Protection Commission number for the privacy notice. |
| 6 | First-income proof | Confirmed only with a payslip, a bank or mobile money record, or the employer's confirmation (the one-time employer link or a written notice). Staff notes alone are not enough. *To build: require proof in Confirm income.* |
| 7 | Partial first pay | The first payment counts whatever period it covers. No minimum amount or full month. |
| 8 | Who sees what | All staff roles view full participant records, including Ghana Card, date of birth and disability. Editing restricted fields is unchanged. |
| 9 | Exports | Only M&E (MERL) exports participant data, including sensitive exports. Management keeps report viewing. Every export is logged. |
| 10 | Hosting and recovery | At most 1 hour of data loss (RPO) and back within 2 hours (RTO). Provider still to choose. |
| 11 | Youth in Work | Two figures: placed (confirmed placement of a youth) and retained (still working at a follow-up). |
| 12 | Follow-ups | 30, 90 and 180 days after the actual start date (templates `FOLLOW_UP_30_DAY`, `FOLLOW_UP_90_DAY`, `FOLLOW_UP_180_DAY`, scheduled automatically). |
| 13 | Retention (KPI-MERL-002) | Of confirmed placements that have reached a follow-up point, the share recorded as still working there. Reported for each point; the KPI headline is the 90-day point. Placements not yet at a point are left out. |
| 16 | Age | From the HAMIS DQA tool: youth is 15–35 at onboarding (employment: at the start date); 36 and over is Non-Youth. Nobody is reclassified later. |
| 17 | Income bands | From the HAMIS DQA tool: None, 1–200, 201–500, 501–700, 701–1,000, 1,000–1,200, 1,201–1,500, 1,501–1,700, 1,701–2,000, Above 2,000 (GHS per month). |

## Business

Mandatory fields, decided by the user on 5 Dec 2026:
- Vacancies need a job description, region, district, location, minimum
  salary, pay frequency, working days, working hours, additional benefits and
  a demand owner before they can be activated. That is on top of the title,
  positions and currency. Drafts, including employer-intake drafts, may stay
  incomplete. Change the list with `DEMAND_VACANCY_REQUIRED_FIELDS`.
- Participants need employment status, region, district, date of birth, sex
  and onboarding date before onboarding can be completed. That is on top of
  name, phone, community and Ghana Card. Change the list with
  `SUPPLY_REQUIRED_FIELDS`.


- final MOU requirement policy per employer type
- payroll cutoff edge cases beyond partial first pay (settled: it counts)
- final vacancy/readiness enum wording if programme owners want different labels
- training stipend workflow
- approval matrix for certain overrides

## Permissions

- exact management drill-down depth
- multi-role user production workspace UX

## Reporting

- final programme targets
- target dimensions
- official PWD/female denominator definitions
- forecast methodology
- locked reporting-period policy

## Marketing

- approved publishing channels
- content approval chain
- exact marketing consent wording
- attribution model for multi-touch sources
- available channel performance integrations

## Technical / Infrastructure

- production cloud provider
- production object-storage provider
- production authentication provider / SSO
- production background queue provider, worker recovery/retry and job retention
  (local report export jobs use a replaceable in-process executor)
- observability vendor
- email/SMS provider if later needed

## Future Integration Contracts

### HAPPY-ONE decisions confirmed by the user

HAMIS is a direct public participant data-collection flow with no participant
accounts, sign-in, authentication sessions, participant RBAC identities or account
dashboards. Drafts stay in the browser. HAPPY exposes narrowly scoped intake APIs;
staff and database credentials never reach either public frontend. HAPPY owns the
record after submission. Render is intended for staging but has not been set up.

The implementation now defines a versioned stateless parser transport and public
intake contracts. See [integration contracts](../../docs/INTEGRATION-CONTRACTS.md)
and [verification and acceptance status](../../docs/archive/INTEGRATION-PROGRESS.md).
These technical contracts do not approve programme privacy wording, mandatory
fields, confidence thresholds, MOU rules, retention policy or production providers.

Sequencing is decided: CV Parser Phase 7, HAMIS Phase 12, Employer Portal Phase 13.
The remaining production acceptance decisions must not be inferred from supplied links:
- parser confidence thresholds and deployed service acceptance
- approved participant privacy-notice wording/version and mandatory onboarding fields
- deployed public intake abuse-control tuning and staging acceptance
- Employer Intake document/MOU acceptance policy and staging acceptance
- machine credential provisioning/rotation for the private parser and retained legacy adapters

Keep staff users separate from future service identities. Header-only spreadsheet
inspection is reference evidence, not policy approval or permission to import.
See [integration readiness](27-INTEGRATION-READINESS.md).

## Brand

- official HAPPY/Jobberman logo assets
- final visual acceptance of the implemented blue recruitment theme
- official font licensing/assets. On 04 Dec 2026 the user chose Montserrat
  for headings and Arial for body text. Montserrat is self-hosted from the
  `@fontsource/montserrat` package (SIL Open Font License). Swap it if the
  programme or Agri-Impact has an official brand font.

Theme direction resolved by the user on 07 Oct 2026: adapt Jobberman blue-accent
recruitment styling and add Apple-like fluid UI animation. The implementation
now follows the supplied `index-1.html` prototype: #004AB9 blue, #101A38 full-height
desktop sidebar, pale #F5F8FB background, white search/account bar and blue avatar.
HAPPY remains the name, with separate semantic status colours.
The ZIP manifest's RedMERL name and third-party logo are not installed or treated
as platform rebranding instructions.

Arial matches the prototype's actual fallback without an external font download. Short
eased workspace/menu/sheet/drawer entrances and control feedback implement the
motion direction without scroll takeover. Reduced-motion preferences disable
nonessential motion, including when changed during use. Existing permission,
focus, save and privacy behavior must remain independently verified.
The direction is confirmed; user acceptance of the rendered implementation and
official logo/font asset choices remain open. The supplied prototype is a visual
reference, not permission to activate its unrestricted role switcher or sample
programme metrics. See [prototype adaptation](32-VISUAL-REFERENCE.md) and the
latest UI checkpoint in [10-UI-SCREEN-SPEC.md](10-UI-SCREEN-SPEC.md).

## Policy for Open Decisions

Where an implementation seam is required now:
- use configuration
- use provider interface
- document default
- do not present the default as an approved programme policy
