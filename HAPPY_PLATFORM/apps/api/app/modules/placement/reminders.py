"""Daily in-app reminders for the placement end.

The worker calls `run_once` every loop; it does real work at most every
REMINDER_INTERVAL_SECONDS and never sends the same reminder for the same record to
the same person twice in a day, so restarts and frequent polling do not spam.
"""

import logging
import time
from datetime import UTC, date, datetime
from datetime import time as day_time
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.session import get_session_factory
from app.modules.demand.models import Organization
from app.modules.merl.models import FollowUp
from app.modules.placement.follow_through import OPEN_FOLLOW_UP, RESOLVED_INCOME
from app.modules.placement.models import FirstIncomeVerification, Placement
from app.modules.supply.models import Participant, Person
from app.modules.supply.service import full_name
from app.modules.work.models import Notification

logger = logging.getLogger("happy.reminders")
REMINDER_INTERVAL_SECONDS = 15 * 60
_last_run = float("-inf")


def _name(db: Session, placement: Placement) -> tuple[str, str]:
    participant = db.get(Participant, placement.participant_id)
    person = db.get(Person, participant.person_id) if participant else None
    employer = db.get(Organization, placement.organization_id)
    return (full_name(person) if person else "A participant", employer.name if employer else "")


def send(db: Session, today: date | None = None) -> int:
    """Create today's reminders; returns how many were new."""
    current = today or date.today()
    start_of_day = datetime.combine(current, day_time.min, tzinfo=UTC)
    reminders: list[tuple[UUID, str, str, str, UUID]] = []

    for placement in db.scalars(
        select(Placement).where(
            Placement.archived_at.is_(None),
            Placement.status == "START_PENDING",
            Placement.owner_id.is_not(None),
            Placement.expected_start_date < current,
        )
    ):
        person, employer = _name(db, placement)
        assert placement.owner_id
        reminders.append(
            (
                placement.owner_id,
                f"Start date passed: {person}",
                f"{person} was expected to start at {employer} on "
                f"{placement.expected_start_date:%d %b %Y}. Confirm the start or record what "
                "happened.",
                "PLACEMENT",
                placement.id,
            )
        )
    for placement, first in db.execute(
        select(Placement, FirstIncomeVerification)
        .join(FirstIncomeVerification, FirstIncomeVerification.placement_id == Placement.id)
        .where(
            Placement.archived_at.is_(None),
            Placement.status == "AWAITING_FIRST_INCOME",
            Placement.owner_id.is_not(None),
            FirstIncomeVerification.status.not_in(RESOLVED_INCOME),
            FirstIncomeVerification.verification_due_date <= current,
        )
    ):
        person, employer = _name(db, placement)
        assert placement.owner_id and first.verification_due_date
        late = first.verification_due_date < current
        reminders.append(
            (
                placement.owner_id,
                f"First income {'overdue' if late else 'due'}: {person}",
                f"First pay from {employer} was due {first.verification_due_date:%d %b %Y}. "
                "Verify it, or record a delay or exception.",
                "PLACEMENT",
                placement.id,
            )
        )
    for follow_up, placement in db.execute(
        select(FollowUp, Placement)
        .join(Placement, Placement.id == FollowUp.placement_id)
        .where(
            Placement.archived_at.is_(None),
            FollowUp.archived_at.is_(None),
            FollowUp.status.in_(OPEN_FOLLOW_UP),
            FollowUp.scheduled_for <= current,
        )
    ):
        recipient = follow_up.owner_id or placement.owner_id
        if not recipient:
            continue
        person, employer = _name(db, placement)
        reminders.append(
            (
                recipient,
                f"Follow-up due: {person}",
                f"{follow_up.follow_up_type.replace('_', ' ').capitalize()} with {person} "
                f"({employer}) was scheduled for {follow_up.scheduled_for:%d %b %Y}.",
                "FOLLOW_UP",
                follow_up.id,
            )
        )

    created = 0
    for recipient, title, body, entity_type, entity_id in reminders:
        already = db.scalar(
            select(Notification.id).where(
                Notification.recipient_user_id == recipient,
                Notification.entity_id == entity_id,
                Notification.kind == "SYSTEM",
                Notification.title == title,
                Notification.created_at >= start_of_day,
            )
        )
        if already:
            continue
        db.add(
            Notification(
                recipient_user_id=recipient,
                kind="SYSTEM",
                title=title[:200],
                body=body,
                entity_type=entity_type,
                entity_id=entity_id,
            )
        )
        created += 1
    db.commit()
    return created


def run_once() -> bool:
    """Throttled entry point for the worker loop. Never reports work done, so the
    worker keeps its normal idle sleep."""
    global _last_run
    if time.monotonic() - _last_run < REMINDER_INTERVAL_SECONDS:
        return False
    _last_run = time.monotonic()
    try:
        with get_session_factory()() as db:
            count = send(db)
        if count:
            logger.info("placement_reminders_sent", extra={"count": count})
    except Exception:
        logger.exception("placement_reminders_failed")
    return False
