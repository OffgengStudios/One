"""Executive summary for Management: Jobberman's HAPPY indicators, the participant
journey and a monthly trend, using the programme's DQA definitions.

- Outreach indicators count participants onboarded in the period.
- Youth is 15-35 at onboarding; 36 and over is Non-Youth.
- Employment indicators count confirmed placements (actual start plus verified
  first income) confirmed in the period.
- The journey follows the participants onboarded in the period.
- Figures are aggregates. Sex, location status, disability and refugee status
  are stored as entered, so they are matched case-insensitively.
"""

import calendar
from collections import Counter
from datetime import date
from typing import Any
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.modules.matching.models import CandidateVacancy
from app.modules.placement.models import Placement
from app.modules.reporting import schemas as data
from app.modules.reporting.dqa import age_type, period_label
from app.modules.reporting.service import target_for
from app.modules.supply.ages import event_age
from app.modules.supply.models import Participant, Person, SensitiveProfile


def sex_of(value: str | None) -> str | None:
    text = (value or "").strip().casefold()
    if text.startswith("f"):
        return "Female"
    if text.startswith("m"):
        return "Male"
    return None


def location_of(value: str | None) -> str | None:
    text = (value or "").strip().casefold()
    if "peri" in text:
        return "Peri-Urban"
    if "rural" in text:
        return "Rural"
    if "urban" in text:
        return "Urban"
    return None


def yes(value: str | None) -> bool:
    return (value or "").strip().casefold() in {"yes", "y", "true"}


def quarters(today: date) -> list[dict[str, str]]:
    """Programme quarters from Y1Q1 to the current quarter, newest first."""
    result = []
    for year in range(settings.programme_first_year, today.year + 1):
        for quarter in range(4):
            start = date(year, quarter * 3 + 1, 1)
            if start > today:
                break
            end_month = quarter * 3 + 3
            end = date(year, end_month, calendar.monthrange(year, end_month)[1])
            label = period_label(start)
            if label:
                result.append({"label": label, "from": start.isoformat(), "to": end.isoformat()})
    return list(reversed(result))


def months_between(start: date, end: date) -> list[str]:
    keys: list[str] = []
    year, month = start.year, start.month
    while (year, month) <= (end.year, end.month) and len(keys) < 36:
        keys.append(f"{year}-{month:02d}")
        year, month = (year + 1, 1) if month == 12 else (year, month + 1)
    return keys


def build(db: Session, period: data.Period) -> dict[str, Any]:
    start, end = period.date_from, period.date_to
    rows = db.execute(
        select(Participant, Person)
        .join(Person, Person.id == Participant.person_id)
        .where(
            Participant.archived_at.is_(None),
            Participant.onboarding_date.is_not(None),
            Participant.onboarding_date >= start,
            Participant.onboarding_date <= end,
        )
    ).all()
    cohort: dict[UUID, tuple[Participant, Person]] = {p.id: (p, person) for p, person in rows}
    profiles = {
        profile.participant_id: profile
        for profile in db.scalars(
            select(SensitiveProfile).where(SensitiveProfile.participant_id.in_(list(cohort)))
        )
    }

    youth: set[UUID] = set()
    women: set[UUID] = set()
    female_youth_by_location: Counter[str] = Counter()
    disability: set[UUID] = set()
    displaced: set[UUID] = set()
    for participant, person in cohort.values():
        age = event_age(person.date_of_birth, participant.onboarding_date)
        is_youth = age_type(age) == "Youth"
        if is_youth:
            youth.add(participant.id)
        if sex_of(person.sex) == "Female":
            women.add(participant.id)
            if is_youth:
                female_youth_by_location[location_of(person.location_status) or "Not recorded"] += 1
        profile = profiles.get(participant.id)
        if profile and yes(profile.disability_status):
            disability.add(participant.id)
        if profile and (yes(profile.refugee_status) or yes(profile.displacement_status)):
            displaced.add(participant.id)

    regions = {person.region_code for _, person in cohort.values() if person.region_code}
    districts = {person.district_code for _, person in cohort.values() if person.district_code}
    communities = {
        (person.community or "").strip().casefold()
        for _, person in cohort.values()
        if person.community
    }

    # Employment: placements confirmed in the period (any onboarding date).
    confirmed = [
        placement
        for placement in db.scalars(
            select(Placement).where(
                Placement.archived_at.is_(None), Placement.confirmed_at.is_not(None)
            )
        )
        if placement.confirmed_at and start <= placement.confirmed_at.date() <= end
    ]
    placed_people = {
        participant.id: (participant, person)
        for participant, person in db.execute(
            select(Participant, Person)
            .join(Person, Person.id == Participant.person_id)
            .where(Participant.id.in_({p.participant_id for p in confirmed}))
        )
    }
    placed_profiles = {
        profile.participant_id: profile
        for profile in db.scalars(
            select(SensitiveProfile).where(SensitiveProfile.participant_id.in_(list(placed_people)))
        )
    }
    youth_in_work: set[UUID] = set()
    still_working: set[UUID] = set()
    category: Counter[str] = Counter()
    kind: Counter[str] = Counter()
    new_women = 0
    pwd_youth_in_work: set[UUID] = set()
    for placement in confirmed:
        found = placed_people.get(placement.participant_id)
        if not found:
            continue
        participant, person = found
        start_age = event_age(person.date_of_birth, placement.actual_start_date)
        if age_type(start_age) == "Youth":
            youth_in_work.add(participant.id)
            profile = placed_profiles.get(participant.id)
            if profile and yes(profile.disability_status):
                pwd_youth_in_work.add(participant.id)
        if placement.employment_end_date is None and placement.currently_working is not False:
            still_working.add(participant.id)
        label = (placement.employment_category or "Not recorded").capitalize()
        category[label] += 1
        kind[(placement.employment_type or "Not recorded").capitalize()] += 1
        if label == "New" and sex_of(person.sex) == "Female":
            new_women += 1

    def target(code: str) -> Any:
        row = target_for(db, code, period)
        return row.target_value if row else None

    total = len(cohort)
    indicators: list[dict[str, Any]] = [
        {
            "group": "Outreach",
            "items": [
                {"label": "Total outreach", "value": total},
                {
                    "label": "Women",
                    "value": len(women),
                    "share": round(len(women) / total, 4) if total else None,
                },
                {"label": "Youth (15–35 at onboarding)", "value": len(youth)},
                {"label": "Female youth", "value": len(women & youth)},
            ],
        },
        {
            "group": "Female youth by location",
            "items": [
                {"label": name, "value": female_youth_by_location.get(name, 0)}
                for name in ("Rural", "Urban", "Peri-Urban")
            ],
        },
        {
            "group": "Operational scope",
            "items": [
                {"label": "Regions", "value": len(regions)},
                {"label": "Districts", "value": len(districts)},
                {"label": "Communities", "value": len(communities)},
            ],
        },
        {
            "group": "Youth in work",
            "items": [
                {
                    "label": "Confirmed placements",
                    "value": len(confirmed),
                    "target": target("KPI-PLC-001"),
                },
                {
                    "label": "Youth in work (confirmed)",
                    "value": len(youth_in_work),
                    "target": target("KPI-PLC-002"),
                },
                {"label": "Still working (no recorded exit)", "value": len(still_working)},
            ],
        },
        {
            "group": "Employment",
            "items": [
                {"label": "New employment", "value": category.get("New", 0)},
                {"label": "Improved employment", "value": category.get("Improved", 0)},
                {"label": "Additional employment", "value": category.get("Additional", 0)},
                {"label": "Wage employment", "value": kind.get("Wage", 0)},
                {"label": "Self-employment", "value": kind.get("Self", 0)},
                {"label": "New employment – women", "value": new_women},
            ],
        },
        {
            "group": "Inclusion",
            "items": [
                {"label": "Persons with disabilities", "value": len(disability)},
                {"label": "Youth with disabilities in work", "value": len(pwd_youth_in_work)},
                {"label": "Refugees or displaced persons", "value": len(displaced)},
            ],
        },
    ]
    for group in indicators:
        for item in group["items"]:
            item.setdefault("target", None)
            item["gap"] = (
                max(item["target"] - item["value"], 0) if item["target"] is not None else None
            )

    # Journey of the participants onboarded in the period.
    ids = list(cohort)
    submitted = set(
        db.scalars(
            select(CandidateVacancy.participant_id).where(
                CandidateVacancy.participant_id.in_(ids),
                CandidateVacancy.submitted_at.is_not(None),
            )
        )
    )
    cohort_placements = list(
        db.scalars(
            select(Placement).where(
                Placement.archived_at.is_(None), Placement.participant_id.in_(ids)
            )
        )
    )
    started = {p.participant_id for p in cohort_placements if p.actual_start_date}
    confirmed_cohort = {p.participant_id for p in cohort_placements if p.confirmed_at}
    working_cohort = {
        p.participant_id
        for p in cohort_placements
        if p.confirmed_at and p.employment_end_date is None and p.currently_working is not False
    }
    journey = [
        {"stage": "Registered", "value": total},
        {
            "stage": "Onboarding complete",
            "value": sum(1 for p, _ in cohort.values() if p.onboarding_status == "COMPLETE"),
        },
        {
            "stage": "Job ready",
            "value": sum(1 for p, _ in cohort.values() if p.readiness_status == "JOB_READY"),
        },
        {"stage": "Put forward to employers", "value": len(submitted)},
        {"stage": "Started work", "value": len(started)},
        {"stage": "Confirmed (first pay verified)", "value": len(confirmed_cohort)},
        {"stage": "Still working", "value": len(working_cohort)},
    ]

    trend_keys = months_between(start, end)
    onboarded_by_month = Counter(
        p.onboarding_date.strftime("%Y-%m") for p, _ in cohort.values() if p.onboarding_date
    )
    confirmed_by_month = Counter(
        p.confirmed_at.strftime("%Y-%m") for p in confirmed if p.confirmed_at
    )
    trend = [
        {
            "month": key,
            "onboarded": onboarded_by_month.get(key, 0),
            "confirmed": confirmed_by_month.get(key, 0),
        }
        for key in trend_keys
    ]
    return {
        "period": {"from": start.isoformat(), "to": end.isoformat()},
        "indicators": indicators,
        "journey": journey,
        "trend": trend,
        "notes": [
            "Outreach and the journey count participants onboarded in the period; "
            "employment counts placements confirmed in the period.",
            "Youth is 15–35 at onboarding (employment: at the start date). 36 and over "
            "is Non-Youth.",
            "Still working means no recorded exit; follow-ups confirm it at 30, 90 and 180 days.",
            "Targets come from Reports & Targets for the same dates.",
        ],
    }
