"""The programme's HAMIS Data Quality Assessment (DQA) workbook, version 2.

Implementing partners submit this workbook monthly. Column headings, sheet names
and dropdown values match the programme's DQA Tool v2 (4 May 2026) exactly, so
the export can be submitted without retyping. Rows are cumulative up to the end
of the chosen month, like the partner's master workbook; each row carries the
programme period of its own event date.
"""

import calendar
from datetime import date
from decimal import Decimal
from typing import Any
from uuid import UUID

from cryptography.fernet import Fernet, InvalidToken
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.errors import ApiError
from app.modules.demand.models import Organization
from app.modules.external_references.models import ExternalReference
from app.modules.merl.models import Outcome
from app.modules.placement.models import Placement
from app.modules.reporting.programme import bounded
from app.modules.supply.ages import event_age
from app.modules.supply.models import Education, Participant, Person, SensitiveProfile
from app.modules.training.models import Training, TrainingAttendance

ONBOARDING = "1. Participant Onboarding"
CAPACITY = "2. Capacity Building"
EMPLOYMENT = "3. Employment"
HEADERS: dict[str, list[str]] = {
    ONBOARDING: [
        "Participant ID",
        "HAMIS ID",
        "Onboarding Date (YYYY-MM-DD)",
        "Program Period",
        "Sector",
        "Sector Type",
        "Job Role",
        "Implementing Partner (or Sub-Partner)",
        "Region",
        "District",
        "Community",
        "Location Status",
        "Region - Site",
        "District - Site",
        "Community - Site",
        "Location Status - Site",
        "Participant Type - Support",
        "Surname",
        "First Name",
        "Other Name(s)",
        "Sex",
        "Date of Birth (YYYY-MM-DD)",
        "Age",
        "Participant Type - Age",
        "Participant Primary Telephone (E.g. 0244111111)",
        "Participant Secondary Telephone (E.g. 0244111111)",
        "Referral Telephone (E.g. 0244111111)",
        "Relationship with Referral",
        "Guarantor's  Name",  # two spaces, as in the official template
        "ID Type",
        "Ghana Card ID Number (e.g.: GHA-111111111-1)",
        "Voter's ID Number (1111111111)",
        "Refugee Status",
        'Nationality (If "Yes" to Refugee)',
        "Disability Status",
        "Specify Disability",
        "Education Level",
        "Employment Status",
        "Occupation",
        "Income (GHS)",
        "Income Frequency",
    ],
    CAPACITY: [
        "Participant ID",
        "HAMIS ID",
        "Program Period",
        "Start Date",
        "End Date",
        "Training Location",
        "IP (Sub-partner)",
        "Region",
        "District",
        "Community",
        "Location Status",
        "Participant Type - Support",
        "Surname",
        "First Name",
        "Other Name(s)",
        "Sex",
        "Date of Birth",
        "Age",
        "Participant Type - Age",
        "Telephone",
        "Sector",
        "Industry",
        "Job Role",
        "IT Skills",
        "Completion Status",
        "Certificate",
        "Training Partner",
        "Trainer Type",
    ],
    EMPLOYMENT: [
        "Participant ID",
        "HAMIS ID",
        "Program Period",
        "Start Date (YYYY–MM–DD)",  # en dashes, as in the official template
        "IP (Sub-Partner)",
        "Region",
        "District",
        "Community",
        "Location Status",
        "PT - Support",
        "Surname",
        "First Name",
        "Other Name(s)",
        "Sex",
        "Date of Birth",
        "Age",
        "Participant Type - Age",
        "Telephone",
        "Refugee Status",
        "Disability Status",
        "Specify Disability",
        "Baseline Employment Status",
        "Sector",
        "Industry",
        "Job Type",
        "Job Role",
        "Income (GHS)",
        "Employment Type",
        "Employment Category",
    ],
}

# Official "Monthly Income" dropdown. The template lists GHS 1,000 in two bands;
# exactly 1,000 is reported in the lower band.
INCOME_BANDS: list[tuple[Decimal, str]] = [
    (Decimal("200"), "1 - 200"),
    (Decimal("500"), "201 - 500"),
    (Decimal("700"), "501 - 700"),
    (Decimal("1000"), "701 - 1,000"),
    (Decimal("1200"), "1,000 - 1,200"),
    (Decimal("1500"), "1,201 - 1,500"),
    (Decimal("1700"), "1,501 - 1,700"),
    (Decimal("2000"), "1,701 - 2,000"),
]
EDUCATION = {
    "PRIMARY": "Primary",
    "JHS": "JHS",
    "JSS": "JHS",
    "BECE": "JHS",
    "SHS": "SHS",
    "SSS": "SHS",
    "WASSCE": "SHS",
    "SSCE": "SHS",
    "SSSCE": "SHS",
    "COLLEGE": "College",
    "DIPLOMA": "College",
    "CERTIFICATE": "College",
    "VOCATIONAL": "Vocational",
    "TECHNICAL": "Technical",
    "HND": "Technical",
    "UNIVERSITY": "University",
    "DEGREE": "University",
    "BACHELOR": "University",
    "MASTERS": "University",
    "PHD": "University",
    "NONE": "None",
}
IT_SKILLS = ("cofed", "e-agripreneurship", "happytech ambassador")
NOTES = [
    "Format: HAMIS DQA Tool v2 (4 May 2026). Sheet names, headings and dropdown values match it.",
    "Rows are cumulative to the end of the chosen month; Program Period is each row's own.",
    "Participant ID is the original programme ID where one was imported, otherwise the HAPPY code.",
    "Participant Type - Age: Youth is 15-35 at the event date; 36 and over is Non-Youth.",
    "Employment rows are confirmed placements (actual start plus verified first income) and "
    "independently verified employment outcomes.",
    "Income is the monthly GHS amount mapped to the official bands; other currencies or "
    "frequencies are left blank.",
    "Blank means not recorded or restricted. Sex, date of birth, age, refugee, disability and "
    "income need a sensitive export; identity numbers need it too, plus explicit inclusion.",
]


def period_label(day: date | None) -> str | None:
    """Programme period such as Y3Q3, from calendar quarters and the first programme year."""
    if day is None:
        return None
    year = day.year - settings.programme_first_year + 1
    return f"Y{year}Q{(day.month - 1) // 3 + 1}" if year >= 1 else None


def age_type(age: int | None) -> str | None:
    if age is None or age < 15:
        return None
    return "Youth" if age <= 35 else "Non-Youth"


def income_band(amount: Decimal | None, frequency: str | None, currency: str = "GHS") -> str | None:
    if amount is None or frequency != "MONTHLY" or currency != "GHS":
        return None
    if amount <= 0:
        return "None"
    for limit, label in INCOME_BANDS:
        if amount <= limit:
            return label
    return "Above 2,000"


def education_label(value: str | None) -> str | None:
    if not value:
        return None
    key = value.strip().upper().replace(".", "")
    return EDUCATION.get(key) or EDUCATION.get(key.split()[0], value.strip())


def yes_no(value: Any) -> str | None:
    if value is None:
        return None
    text = str(value).strip().upper()
    if text in {"YES", "TRUE", "EMPLOYED"}:
        return "Yes"
    if text in {"NO", "FALSE", "UNEMPLOYED"}:
        return "No"
    return str(value)


def word(value: str | None) -> str | None:
    """Stored codes in the template's wording: WAGE -> Wage, PERI_URBAN -> Peri-Urban."""
    if not value:
        return None
    special = {"PERI_URBAN": "Peri-Urban", "PERI URBAN": "Peri-Urban"}
    upper = value.strip().upper()
    if upper in special:
        return special[upper]
    if value.isupper() or "_" in value:
        return value.replace("_", " ").strip().capitalize()
    return value


def build(
    db: Session,
    month: date,
    *,
    sensitive: bool = False,
    identity_numbers: bool = False,
    month_only: bool = False,
) -> dict[str, Any]:
    if identity_numbers and not sensitive:
        raise ApiError(422, "SENSITIVE_EXPORT_REQUIRED", "Identity export requires sensitive mode.")
    end = month.replace(day=calendar.monthrange(month.year, month.month)[1])
    start = month.replace(day=1) if month_only else date.min

    def identity(ciphertext: str | None) -> str | None:
        if not identity_numbers or not ciphertext:
            return None
        try:
            key = settings.identity_encryption_key.get_secret_value().encode()
            return Fernet(key).decrypt(ciphertext.encode()).decode()
        except (ValueError, InvalidToken):
            raise ApiError(
                503, "IDENTITY_EXPORT_UNAVAILABLE", "Protected identity export failed."
            ) from None

    people: dict[UUID, tuple[Participant, Person]] = {
        participant.id: (participant, person)
        for participant, person in db.execute(
            select(Participant, Person)
            .join(Person, Person.id == Participant.person_id)
            .where(Participant.archived_at.is_(None))
        )
    }
    references: dict[tuple[UUID, str], str] = {
        (row.entity_id, row.external_system): row.external_id
        for row in db.scalars(
            select(ExternalReference).where(
                ExternalReference.entity_type == "PARTICIPANT",
                ExternalReference.external_system.in_(("HAMIS", "LEGACY_SHEET")),
            )
        )
    }
    profiles = (
        {p.participant_id: p for p in db.scalars(select(SensitiveProfile))} if sensitive else {}
    )
    education: dict[UUID, str] = {}
    for row in db.scalars(
        select(Education)
        .where(Education.archived_at.is_(None))
        .order_by(Education.is_highest, Education.created_at)
    ):
        education[row.participant_id] = row.education_level  # highest last wins
    partners = {o.id: o.name for o in db.scalars(select(Organization))}
    sheets: dict[str, list[list[Any]]] = {name: [] for name in HEADERS}
    issues: list[dict[str, str]] = []

    def code(participant: Participant) -> str:
        return references.get((participant.id, "LEGACY_SHEET")) or participant.participant_code

    def hamis(participant: Participant) -> str | None:
        return references.get((participant.id, "HAMIS"))

    def person_block(person: Person, reference: date | None) -> list[Any]:
        """Surname .. Participant Type - Age (7 columns)."""
        age = event_age(person.date_of_birth, reference)
        return [
            person.surname,
            person.first_name,
            person.other_names,
            word(person.sex) if sensitive else None,
            person.date_of_birth.isoformat() if sensitive and person.date_of_birth else None,
            age if sensitive else None,
            age_type(age),
        ]

    def location(participant: Participant, person: Person) -> list[Any]:
        return [
            person.region_code,
            person.district_code,
            person.community,
            word(person.location_status),
        ]

    def issue(participant: Participant, text: str) -> None:
        issues.append({"participant": code(participant), "issue": text})

    for participant, person in people.values():
        onboarded = participant.onboarding_date
        if onboarded is None:
            issue(participant, "No onboarding date; left out of the onboarding sheet")
            continue
        if not start <= onboarded <= end:
            continue
        profile = profiles.get(participant.id)
        age = event_age(person.date_of_birth, onboarded)
        if person.date_of_birth and age_type(age) is None:
            issue(participant, "Age at onboarding is under 15")
        has_card = person.government_id_type == "GHANA_CARD" and bool(
            person.government_id_ciphertext
        )
        sheets[ONBOARDING].append(
            [
                code(participant),
                hamis(participant),
                onboarded.isoformat(),
                period_label(onboarded),
                participant.sector_code,
                participant.job_type,
                participant.job_role,
                participant.implementing_partner,
                *location(participant, person),
                participant.work_region_code,
                participant.work_district_code,
                participant.work_community,
                None,
                word(participant.support_type),
                *person_block(person, onboarded),
                person.phone_raw,
                None,
                None,
                None,
                None,
                "Ghana Card" if has_card else "Voter's" if person.voter_id_ciphertext else None,
                identity(person.government_id_ciphertext) if has_card else None,
                identity(person.voter_id_ciphertext),
                yes_no(profile.refugee_status) if profile else None,
                person.nationality if sensitive else None,
                yes_no(profile.disability_status) if profile else None,
                profile.disability_specify if profile else None,
                education_label(education.get(participant.id)),
                yes_no(participant.baseline_employment_status),
                participant.baseline_occupation,
                income_band(profile.baseline_income_amount, profile.baseline_income_frequency)
                if profile
                else None,
                word(profile.baseline_income_frequency) if profile else None,
            ]
        )

    for enrolment in bounded(
        db,
        select(TrainingAttendance)
        .join(Training)
        .where(
            TrainingAttendance.archived_at.is_(None),
            Training.archived_at.is_(None),
            Training.start_date >= start,
            Training.start_date <= end,
        )
        .order_by(Training.start_date, TrainingAttendance.id),
    ):
        if enrolment.participant_id not in people:
            continue
        participant, person = people[enrolment.participant_id]
        training = db.get(Training, enrolment.training_id)
        assert training
        it_skills = [
            module
            for module in enrolment.received_modules
            if module.strip().casefold() in IT_SKILLS
        ]
        sheets[CAPACITY].append(
            [
                code(participant),
                hamis(participant),
                period_label(training.start_date),
                training.start_date.isoformat(),
                training.end_date.isoformat() if training.end_date else None,
                training.location_text or training.location_community,
                participant.implementing_partner,
                *location(participant, person),
                word(participant.support_type),
                *person_block(person, training.start_date),
                person.phone_raw,
                participant.sector_code,
                participant.industry_code,
                participant.job_role,
                "; ".join(it_skills) or None,
                "Complete"
                if enrolment.completion_status == "COMPLETED"
                else "Incomplete"
                if enrolment.completion_status == "NOT_COMPLETED"
                else None,
                "Yes" if enrolment.certificate_issued else "No",
                partners.get(training.partner_organization_id)
                if training.partner_organization_id
                else None,
                {"INTERNAL": "Internal", "EXTERNAL": "Partner", "PARTNER": "Partner"}.get(
                    training.trainer_type, word(training.trainer_type)
                ),
            ]
        )

    def employment_row(
        participant: Participant,
        person: Person,
        started: date | None,
        sector: str | None,
        industry: str | None,
        job_type: str | None,
        job_role: str | None,
        band: str | None,
        employment_type: str | None,
        category: str | None,
    ) -> None:
        profile = profiles.get(participant.id)
        sheets[EMPLOYMENT].append(
            [
                code(participant),
                hamis(participant),
                period_label(started),
                started.isoformat() if started else None,
                participant.implementing_partner,
                *location(participant, person),
                word(participant.support_type),
                *person_block(person, started),
                person.phone_raw,
                yes_no(profile.refugee_status) if profile else None,
                yes_no(profile.disability_status) if profile else None,
                profile.disability_specify if profile else None,
                yes_no(participant.baseline_employment_status),
                sector,
                industry,
                job_type,
                job_role,
                band if sensitive else None,
                word(employment_type),
                word(category),
            ]
        )

    for placement in bounded(
        db,
        select(Placement)
        .where(
            Placement.archived_at.is_(None),
            Placement.actual_start_date >= start,
            Placement.actual_start_date <= end,
        )
        .order_by(Placement.actual_start_date, Placement.id),
    ):
        if placement.participant_id not in people:
            continue
        participant, person = people[placement.participant_id]
        if placement.confirmed_at is None or placement.confirmed_at.date() > end:
            issue(participant, "Started, but first income not yet verified; not in Employment")
            continue
        employment_row(
            participant,
            person,
            placement.actual_start_date,
            placement.sector,
            placement.industry,
            placement.job_type,
            placement.job_role,
            income_band(
                placement.salary_amount, placement.salary_frequency, placement.salary_currency
            ),
            placement.employment_type,
            placement.employment_category,
        )

    for outcome in bounded(
        db,
        select(Outcome)
        .where(
            Outcome.placement_id.is_(None),
            Outcome.archived_at.is_(None),
            Outcome.currently_working.is_(True),
            Outcome.as_of_date >= start,
            Outcome.as_of_date <= end,
        )
        .order_by(Outcome.as_of_date, Outcome.id),
    ):
        if outcome.participant_id not in people:
            continue
        participant, person = people[outcome.participant_id]
        employment_row(
            participant,
            person,
            outcome.employment_start_date or outcome.as_of_date,
            (outcome.agriculture or {}).get("sector"),
            None,
            outcome.job_type,
            outcome.current_role,
            income_band(outcome.current_income_amount, outcome.income_frequency),
            outcome.employment_type,
            outcome.employment_category,
        )

    if any(len(rows) > 5500 for rows in sheets.values()):
        raise ApiError(
            422,
            "REPORT_TOO_LARGE",
            "The DQA template holds 5,500 participants per workbook; export one month at a time.",
        )
    return {
        "headers": HEADERS,
        "sheets": sheets,
        "issues": issues,
        "counts": {name: len(rows) for name, rows in sheets.items()},
        "notes": NOTES,
    }


def workbook(result: dict[str, Any]) -> bytes:
    """Same formula-safe writer as the programme report, with DQA headings and notes."""
    from app.modules.reporting.programme import workbook as write

    return write(
        {
            "headers": result["headers"],
            "sheets": result["sheets"],
            "notes": result["notes"],
            "placement_links": [],
            "issues": [
                {"participant_code": item["participant"], "issue": item["issue"]}
                for item in result["issues"]
            ],
        }
    )
