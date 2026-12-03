"""Everything due at the placement end, in one list: late starts, first income and
follow-ups. Each source is included only for staff allowed to see it."""

from datetime import date, timedelta
from typing import Any
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.demand.models import Organization
from app.modules.iam.models import User
from app.modules.merl.models import FollowUp
from app.modules.placement.models import FirstIncomeVerification, Placement
from app.modules.supply.models import Participant, Person
from app.modules.supply.service import full_name

RESOLVED_INCOME = {"CONFIRMED", "PAYMENT_DELAYED", "CANDIDATE_LEFT", "EXCEPTION"}
OPEN_FOLLOW_UP = {"SCHEDULED", "DUE", "OVERDUE"}


def items(
    db: Session,
    permissions: set[str],
    user_id: UUID,
    *,
    today: date,
    days: int,
    mine: bool,
) -> list[dict[str, Any]]:
    horizon = today + timedelta(days=days)
    rows: list[tuple[str, str, date, Placement, UUID | None, UUID | None]] = []
    for placement in db.scalars(
        select(Placement).where(
            Placement.archived_at.is_(None),
            Placement.status == "START_PENDING",
            Placement.expected_start_date.is_not(None),
            Placement.expected_start_date <= horizon,
        )
    ):
        assert placement.expected_start_date
        rows.append(
            (
                "START",
                "Confirm start",
                placement.expected_start_date,
                placement,
                None,
                placement.owner_id,
            )
        )
    if "first_income:view" in permissions:
        for placement, first in db.execute(
            select(Placement, FirstIncomeVerification)
            .join(FirstIncomeVerification, FirstIncomeVerification.placement_id == Placement.id)
            .where(
                Placement.archived_at.is_(None),
                Placement.status == "AWAITING_FIRST_INCOME",
                FirstIncomeVerification.status.not_in(RESOLVED_INCOME),
                FirstIncomeVerification.verification_due_date.is_not(None),
                FirstIncomeVerification.verification_due_date <= horizon,
            )
        ):
            assert first.verification_due_date
            rows.append(
                (
                    "FIRST_INCOME",
                    "Verify first income",
                    first.verification_due_date,
                    placement,
                    None,
                    placement.owner_id,
                )
            )
    if "follow_up:view" in permissions:
        for follow_up, placement in db.execute(
            select(FollowUp, Placement)
            .join(Placement, Placement.id == FollowUp.placement_id)
            .where(
                Placement.archived_at.is_(None),
                FollowUp.archived_at.is_(None),
                FollowUp.status.in_(OPEN_FOLLOW_UP),
                FollowUp.scheduled_for <= horizon,
            )
        ):
            rows.append(
                (
                    "FOLLOW_UP",
                    "Follow-up: " + follow_up.follow_up_type.replace("_", " ").lower(),
                    follow_up.scheduled_for,
                    placement,
                    follow_up.id,
                    follow_up.owner_id or placement.owner_id,
                )
            )
    if mine:
        rows = [row for row in rows if row[5] == user_id]
    if not rows:
        return []
    participants = {
        participant.id: (participant, person)
        for participant, person in db.execute(
            select(Participant, Person)
            .join(Person, Person.id == Participant.person_id)
            .where(Participant.id.in_({row[3].participant_id for row in rows}))
        )
    }
    employers = {
        organization.id: organization.name
        for organization in db.scalars(
            select(Organization).where(
                Organization.id.in_({row[3].organization_id for row in rows})
            )
        )
    }
    owners = {
        user.id: user.full_name
        for user in db.scalars(select(User).where(User.id.in_({row[5] for row in rows if row[5]})))
    }
    show_phone = "participant:view" in permissions
    result = []
    for kind, title, due, placement, follow_up_id, owner_id in sorted(
        rows, key=lambda row: (row[2], row[0], str(row[3].id))
    ):
        participant, person = participants[placement.participant_id]
        result.append(
            {
                "kind": kind,
                "title": title,
                "due_date": due.isoformat(),
                "days_overdue": (today - due).days,
                "placement_id": str(placement.id),
                "placement_code": placement.placement_code,
                "follow_up_id": str(follow_up_id) if follow_up_id else None,
                "participant_name": full_name(person),
                "participant_code": participant.participant_code,
                "participant_phone": person.phone_raw if show_phone else None,
                "organization_name": employers.get(placement.organization_id),
                "owner_id": str(owner_id) if owner_id else None,
                "owner_name": owners.get(owner_id) if owner_id else None,
            }
        )
    return result
