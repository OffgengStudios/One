"""Placement follow-through: automatic follow-ups, reminders, the queue and
retention, through real routes on rollback-only synthetic data."""

import os
from datetime import date, timedelta
from uuid import UUID

import pytest
from sqlalchemy import func, select, update
from test_matching_integration import login, parents
from test_participant_lifecycle import lifecycle_db as lifecycle_db
from test_participant_lifecycle import lifecycle_engine as lifecycle_engine

from app.modules.iam.models import now
from app.modules.matching.models import CandidateVacancy
from app.modules.merl.models import FollowUp, FollowUpTemplate, Outcome
from app.modules.merl.service import OFFICIAL_FOLLOW_UPS
from app.modules.placement import reminders, service
from app.modules.placement.models import Placement
from app.modules.work.models import Notification

pytestmark = [
    pytest.mark.integration,
    pytest.mark.skipif(os.environ.get("HAPPY_RUN_INTEGRATION") != "1", reason="Local DB required"),
]


def template(client, code: str, anchor: str, offset: int, *, active: bool = True) -> str:
    response = client.post(
        "/api/v1/follow-up-templates",
        json={
            "template_code": code,
            "name": f"Synthetic {code}",
            "follow_up_type": "RETENTION_CHECK",
            "anchor": anchor,
            "offset_days": offset,
            "required_questions": ["currently_working"],
            "owner_role_code": "MERL",
        },
    )
    assert response.status_code == 201, response.text
    identifier = response.json()["id"]
    if not active:
        patched = client.patch(
            f"/api/v1/follow-up-templates/{identifier}",
            json={
                **{
                    key: response.json()[key]
                    for key in (
                        "template_code",
                        "name",
                        "follow_up_type",
                        "anchor",
                        "offset_days",
                        "required_questions",
                        "owner_role_code",
                        "version",
                    )
                },
                "is_active": False,
            },
        )
        assert patched.status_code == 200, patched.text
    return identifier


def pending_placement(db, client, user) -> dict:
    participant, vacancy = parents(db, user, complete=True)
    candidate = CandidateVacancy(
        participant_id=participant.id,
        vacancy_id=vacancy.id,
        status="SELECTED",
        source="STAFF",
        priority="NORMAL",
        submitted_at=now(),
        selected_at=now(),
        created_by=user.id,
    )
    db.add(candidate)
    db.commit()
    response = client.post(
        "/api/v1/placements",
        json={
            "candidate_vacancy_id": str(candidate.id),
            "payroll_frequency": "MONTHLY",
            "payday_rule_json": {"day": 25},
        },
    )
    assert response.status_code == 201, response.text
    return response.json()


def start(client, row: dict) -> dict:
    response = client.post(
        f"/api/v1/placements/{row['id']}/confirm-start",
        json={"version": row["version"], "actual_start_date": "2026-10-01"},
    )
    assert response.status_code == 200, response.text
    return response.json()


def follow_ups(db, placement_id: str) -> list[FollowUp]:
    db.expire_all()
    return list(
        db.scalars(
            select(FollowUp)
            .where(FollowUp.placement_id == UUID(placement_id))
            .order_by(FollowUp.scheduled_for)
        )
    )


@pytest.fixture
def admin(lifecycle_db, monkeypatch):
    monkeypatch.setattr(service, "programme_today", lambda: date(2026, 10, 30))
    client, user = login(lifecycle_db, "ADMIN")
    return lifecycle_db, client, user


def without_official_templates(db) -> None:
    """Isolate a test's own templates from the seeded 30/90/180-day ones."""
    db.execute(
        update(FollowUpTemplate)
        .where(FollowUpTemplate.template_code.in_(OFFICIAL_FOLLOW_UPS))
        .values(is_active=False)
    )
    db.commit()


def test_official_follow_ups_are_scheduled_at_30_90_and_180_days(admin):
    db, client, user = admin
    row = start(client, pending_placement(db, client, user))
    placement = db.get(Placement, UUID(row["id"]))
    assert placement and placement.actual_start_date
    assert [item.scheduled_for for item in follow_ups(db, row["id"])] == [
        placement.actual_start_date + timedelta(days=days) for days in (30, 90, 180)
    ]


def test_active_templates_schedule_on_start_and_on_confirmed_income(admin):
    db, client, user = admin
    without_official_templates(db)
    after_start = template(client, "SYN_START_30", "ACTUAL_START", 30)
    after_confirm = template(client, "SYN_CONFIRM_60", "CONFIRMED", 60)
    template(client, "SYN_INACTIVE_10", "ACTUAL_START", 10, active=False)

    row = start(client, pending_placement(db, client, user))
    scheduled = follow_ups(db, row["id"])
    assert [(str(item.template_id), item.scheduled_for) for item in scheduled] == [
        (after_start, date(2026, 10, 31))
    ]
    assert scheduled[0].participant_id == UUID(row["participant_id"])

    confirmed = client.post(
        f"/api/v1/placements/{row['id']}/first-income/confirm",
        json={
            "version": row["first_income"]["version"],
            "actual_income_received_date": "2026-10-25",
            "amount_received": "100.00",
            "notes": "Synthetic verification",
        },
    )
    assert confirmed.status_code == 200, confirmed.text
    placement = db.get(Placement, UUID(row["id"]))
    assert placement and placement.confirmed_at
    by_template = {str(item.template_id): item for item in follow_ups(db, row["id"])}
    assert set(by_template) == {after_start, after_confirm}
    assert by_template[after_confirm].scheduled_for == placement.confirmed_at.date() + timedelta(
        days=60
    )

    # Applying a template never duplicates a follow-up it already scheduled.
    applied = client.post(f"/api/v1/follow-up-templates/{after_start}/apply")
    assert applied.status_code == 200 and applied.json() == {"created": 0}


def test_new_template_can_be_applied_to_existing_placements(admin):
    db, client, user = admin
    without_official_templates(db)
    row = start(client, pending_placement(db, client, user))
    assert follow_ups(db, row["id"]) == []
    later = template(client, "SYN_LATER_90", "ACTUAL_START", 90)
    applied = client.post(f"/api/v1/follow-up-templates/{later}/apply")
    assert applied.status_code == 200 and applied.json()["created"] >= 1
    assert [item.scheduled_for for item in follow_ups(db, row["id"])] == [date(2026, 12, 30)]
    again = client.post(f"/api/v1/follow-up-templates/{later}/apply")
    assert again.json() == {"created": 0}

    merl, _ = login(db, "MERL")
    assert merl.post(f"/api/v1/follow-up-templates/{later}/apply").status_code == 403


def test_follow_through_queue_and_reminders_without_duplicates(admin):
    db, client, user = admin
    row = pending_placement(db, client, user)
    placement = db.get(Placement, UUID(row["id"]))
    assert placement
    today = date.today()
    placement.expected_start_date = today - timedelta(days=2)
    placement.owner_id = user.id
    db.commit()

    queue = client.get("/api/v1/placements/follow-through").json()
    item = next(entry for entry in queue["items"] if entry["placement_id"] == row["id"])
    assert item["kind"] == "START" and item["days_overdue"] == 2
    assert item["owner_name"] == user.full_name and item["participant_phone"]
    mine = client.get("/api/v1/placements/follow-through", params={"mine": "true"}).json()
    assert row["id"] in {entry["placement_id"] for entry in mine["items"]}
    other, _ = login(db, "MATCHING")
    theirs = other.get("/api/v1/placements/follow-through", params={"mine": "true"}).json()
    assert row["id"] not in {entry["placement_id"] for entry in theirs["items"]}

    assert reminders.send(db, today) >= 1
    sent = db.scalars(
        select(Notification).where(
            Notification.recipient_user_id == user.id,
            Notification.entity_id == UUID(row["id"]),
        )
    ).all()
    assert len(sent) == 1 and sent[0].title.startswith("Start date passed:")
    assert sent[0].kind == "SYSTEM"
    # A second pass the same day sends nothing new for this placement.
    reminders.send(db, today)
    assert (
        db.scalar(
            select(func.count())
            .select_from(Notification)
            .where(Notification.entity_id == UUID(row["id"]))
        )
        == 1
    )


def test_retention_counts_working_at_each_interval(admin):
    db, client, user = admin
    interval = template(client, "SYN_RETAIN_30", "ACTUAL_START", 30)
    row = start(client, pending_placement(db, client, user))
    confirmed = client.post(
        f"/api/v1/placements/{row['id']}/first-income/confirm",
        json={
            "version": row["first_income"]["version"],
            "actual_income_received_date": "2026-10-25",
            "notes": "Synthetic verification",
        },
    )
    assert confirmed.status_code == 200, confirmed.text
    follow_up = next(
        item for item in follow_ups(db, row["id"]) if str(item.template_id) == interval
    )
    db.add(
        Outcome(
            participant_id=follow_up.participant_id,
            placement_id=follow_up.placement_id,
            follow_up_id=follow_up.id,
            as_of_date=date(2026, 10, 31),
            currently_working=True,
            verified_by=user.id,
            created_by=user.id,
        )
    )
    db.commit()

    result = client.get("/api/v1/merl/retention").json()
    assert result["provisional"] is False and "30, 90 and 180" in result["note"]
    official = {i["template_code"] for i in result["intervals"] if i["official"]}
    assert official == {"FOLLOW_UP_30_DAY", "FOLLOW_UP_90_DAY", "FOLLOW_UP_180_DAY"}
    entry = next(item for item in result["intervals"] if item["template_id"] == interval)
    assert entry["due"] >= 1 and entry["working"] >= 1
    assert entry["retention_rate"] == round(entry["working"] / entry["due"], 4)
    assert entry["awaiting_outcome"] == entry["due"] - entry["with_outcome"]
