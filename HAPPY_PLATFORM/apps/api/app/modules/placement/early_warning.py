"""Early warning in a placement's first weeks: simple, explainable rules that flag
placements for a supportive check-in call before they fail.

Rules only, no scoring or AI. Each signal states the fact behind it, and every
source is included only for staff allowed to see it. A flag never changes a
placement; staff decide what to do.
"""

from datetime import date, timedelta
from typing import Any
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.demand.models import Organization
from app.modules.iam.models import User
from app.modules.merl.models import FollowUp, Outcome
from app.modules.placement.follow_through import OPEN_FOLLOW_UP
from app.modules.placement.models import (
    FirstIncomeAttestation,
    FirstIncomeVerification,
    Placement,
)
from app.modules.supply.models import Participant, Person
from app.modules.supply.service import full_name

# The window and the contact gap were agreed when this feature was requested. If
# the programme sets different numbers, change them here.
WINDOW_DAYS = 30
NO_CONTACT_DAYS = 10
LOW_SATISFACTION = 2  # on the 1-5 scale outcomes use
ACTIVE = ("STARTED", "AWAITING_FIRST_INCOME", "CONFIRMED")
LATE_INCOME = {"OVERDUE", "PAYMENT_DELAYED"}
CHECK_IN_TYPE = "CHECK_IN"


def _signal(code: str, text: str, tone: str) -> dict[str, str]:
    return {"code": code, "text": text, "tone": tone}


def _short(text: str, limit: int = 140) -> str:
    text = " ".join(text.split())
    return text if len(text) <= limit else text[: limit - 1].rstrip() + "…"


def items(
    db: Session,
    permissions: set[str],
    user_id: UUID,
    *,
    today: date,
    mine: bool,
) -> list[dict[str, Any]]:
    placements = list(
        db.scalars(
            select(Placement).where(
                Placement.archived_at.is_(None),
                Placement.status.in_(ACTIVE),
                Placement.employment_end_date.is_(None),
                Placement.actual_start_date.is_not(None),
                Placement.actual_start_date <= today,
                Placement.actual_start_date >= today - timedelta(days=WINDOW_DAYS),
            )
        )
    )
    if mine:
        placements = [row for row in placements if row.owner_id == user_id]
    if not placements:
        return []
    ids = [row.id for row in placements]
    see_follow_ups = "follow_up:view" in permissions
    see_income = "first_income:view" in permissions
    see_outcomes = "outcome:view" in permissions

    completed: dict[UUID, list[FollowUp]] = {}
    open_check: dict[UUID, FollowUp] = {}
    if see_follow_ups:
        for follow_up in db.scalars(
            select(FollowUp)
            .where(FollowUp.placement_id.in_(ids), FollowUp.archived_at.is_(None))
            .order_by(FollowUp.scheduled_for)
        ):
            if follow_up.status == "COMPLETED" and follow_up.completed_at:
                completed.setdefault(follow_up.placement_id, []).append(follow_up)
            elif follow_up.status in OPEN_FOLLOW_UP:
                open_check.setdefault(follow_up.placement_id, follow_up)
    income: dict[UUID, FirstIncomeVerification] = {}
    employer_said: dict[UUID, FirstIncomeAttestation] = {}
    if see_income:
        income = {
            row.placement_id: row
            for row in db.scalars(
                select(FirstIncomeVerification).where(
                    FirstIncomeVerification.placement_id.in_(ids)
                )
            )
        }
        for answer in db.scalars(
            select(FirstIncomeAttestation)
            .where(
                FirstIncomeAttestation.placement_id.in_(ids),
                FirstIncomeAttestation.responded_at.is_not(None),
            )
            .order_by(FirstIncomeAttestation.responded_at)
        ):
            employer_said[answer.placement_id] = answer  # the latest wins
    latest_outcome: dict[UUID, Outcome] = {}
    if see_outcomes:
        for outcome in db.scalars(
            select(Outcome)
            .where(Outcome.placement_id.in_(ids), Outcome.archived_at.is_(None))
            .order_by(Outcome.as_of_date, Outcome.created_at)
        ):
            assert outcome.placement_id
            latest_outcome[outcome.placement_id] = outcome

    flagged: list[tuple[Placement, int, list[dict[str, str]]]] = []
    for placement in placements:
        assert placement.actual_start_date
        since_start = (today - placement.actual_start_date).days
        signals: list[dict[str, str]] = []
        if see_follow_ups:
            done = completed.get(placement.id, [])
            reached = [
                row.completed_at.date()
                for row in done
                if row.contact_result == "REACHED" and row.completed_at
            ]
            last_reached = max(reached) if reached else None
            gap = (today - last_reached).days if last_reached else since_start
            if gap >= NO_CONTACT_DAYS:
                signals.append(
                    _signal(
                        "NO_CONTACT",
                        f"Last reached {gap} days ago"
                        if last_reached
                        else f"Not reached since starting {since_start} days ago",
                        "warning",
                    )
                )
            if done:
                last = max(done, key=lambda row: row.completed_at or row.created_at)
                if last.contact_result in {"NOT_REACHED", "DECLINED"}:
                    signals.append(
                        _signal(
                            "LAST_ATTEMPT_FAILED",
                            "Last call: not reached"
                            if last.contact_result == "NOT_REACHED"
                            else "Last call: declined to talk",
                            "warning",
                        )
                    )
        first = income.get(placement.id)
        if first and first.status in LATE_INCOME:
            signals.append(
                _signal(
                    "FIRST_PAY_LATE",
                    "First pay overdue"
                    if first.status == "OVERDUE"
                    else "First pay delayed",
                    "danger",
                )
            )
        said = employer_said.get(placement.id)
        if said and said.response == "LEFT":
            signals.append(_signal("EMPLOYER_SAYS_LEFT", "Employer says they left", "danger"))
        elif said and said.response == "NOT_YET" and first and first.status in LATE_INCOME:
            signals.append(
                _signal("EMPLOYER_NOT_PAID", "Employer says not paid yet", "warning")
            )
        latest = latest_outcome.get(placement.id)
        if latest:
            if latest.currently_working is False:
                signals.append(_signal("NOT_WORKING", "Recorded as not working", "danger"))
            if (
                latest.job_satisfaction is not None
                and latest.job_satisfaction <= LOW_SATISFACTION
            ):
                signals.append(
                    _signal(
                        "LOW_SATISFACTION",
                        f"Low job satisfaction ({latest.job_satisfaction}/5)",
                        "warning",
                    )
                )
            if latest.challenges_text and latest.challenges_text.strip():
                signals.append(
                    _signal(
                        "CHALLENGE",
                        "Challenge: " + _short(latest.challenges_text),
                        "warning",
                    )
                )
            if latest.support_needed_text and latest.support_needed_text.strip():
                signals.append(
                    _signal(
                        "SUPPORT_NEEDED",
                        "Asked for support: " + _short(latest.support_needed_text),
                        "warning",
                    )
                )
        if signals:
            flagged.append((placement, since_start, signals))
    if not flagged:
        return []

    participants = {
        participant.id: (participant, person)
        for participant, person in db.execute(
            select(Participant, Person)
            .join(Person, Person.id == Participant.person_id)
            .where(Participant.id.in_({row[0].participant_id for row in flagged}))
        )
    }
    employers = {
        organization.id: organization.name
        for organization in db.scalars(
            select(Organization).where(
                Organization.id.in_({row[0].organization_id for row in flagged})
            )
        )
    }
    owner_ids = {row[0].owner_id for row in flagged if row[0].owner_id}
    owners = {
        user.id: user.full_name
        for user in db.scalars(select(User).where(User.id.in_(owner_ids)))
    }
    show_phone = "participant:view" in permissions
    severity = {"danger": 2, "warning": 1}
    flagged.sort(
        key=lambda row: (
            -sum(severity.get(signal["tone"], 0) for signal in row[2]),
            row[1],
            str(row[0].id),
        )
    )
    result = []
    for placement, since_start, signals in flagged:
        participant, person = participants[placement.participant_id]
        check = open_check.get(placement.id)
        result.append(
            {
                "placement_id": str(placement.id),
                "placement_code": placement.placement_code,
                "status": placement.status,
                "actual_start_date": placement.actual_start_date.isoformat()
                if placement.actual_start_date
                else None,
                "days_since_start": since_start,
                "signals": signals,
                "next_follow_up_date": check.scheduled_for.isoformat() if check else None,
                "participant_name": full_name(person),
                "participant_code": participant.participant_code,
                "participant_phone": person.phone_raw if show_phone else None,
                "organization_name": employers.get(placement.organization_id),
                "owner_id": str(placement.owner_id) if placement.owner_id else None,
                "owner_name": owners.get(placement.owner_id) if placement.owner_id else None,
            }
        )
    return result
