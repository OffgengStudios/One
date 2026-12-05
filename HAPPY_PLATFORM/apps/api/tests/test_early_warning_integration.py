"""Early warning in a placement's first weeks, through real routes on rollback-only
synthetic data."""

import os
from datetime import date
from uuid import UUID

import pytest
from test_follow_through_integration import admin as admin
from test_follow_through_integration import pending_placement, start
from test_participant_lifecycle import lifecycle_db as lifecycle_db
from test_participant_lifecycle import lifecycle_engine as lifecycle_engine

from app.modules.merl.models import Outcome
from app.modules.placement import early_warning
from app.modules.placement.models import FirstIncomeVerification, Placement
from app.modules.supply import ages

pytestmark = [
    pytest.mark.integration,
    pytest.mark.skipif(os.environ.get("HAPPY_RUN_INTEGRATION") != "1", reason="Local DB required"),
]
TODAY = date(2026, 10, 30)  # the shared fixture's programme date; start is 1 Oct


@pytest.fixture
def warned(admin, monkeypatch):
    monkeypatch.setattr(ages, "programme_today", lambda: TODAY)
    return admin


def entry(client, placement_id: str) -> dict | None:
    response = client.get("/api/v1/placements/early-warning")
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["window_days"] == early_warning.WINDOW_DAYS
    return next((row for row in body["items"] if row["placement_id"] == placement_id), None)


def codes(row: dict | None) -> set[str]:
    return {signal["code"] for signal in row["signals"]} if row else set()


def test_signals_explain_why_and_clear_after_a_call(warned):
    db, client, user = warned
    row = start(client, pending_placement(db, client, user))
    first = db.get(FirstIncomeVerification, UUID(row["first_income"]["id"]))
    assert first
    first.status = "OVERDUE"
    db.add(
        Outcome(
            participant_id=UUID(row["participant_id"]),
            placement_id=UUID(row["id"]),
            as_of_date=date(2026, 10, 20),
            currently_working=True,
            job_satisfaction=2,
            challenges_text="Transport   to the site is expensive",
            verified_by=user.id,
            created_by=user.id,
        )
    )
    db.commit()

    flagged = entry(client, row["id"])
    assert flagged and flagged["days_since_start"] == 29
    assert codes(flagged) == {"NO_CONTACT", "FIRST_PAY_LATE", "LOW_SATISFACTION", "CHALLENGE"}
    texts = {signal["code"]: signal["text"] for signal in flagged["signals"]}
    assert texts["NO_CONTACT"] == "Not reached since starting 29 days ago"
    assert texts["CHALLENGE"] == "Challenge: Transport to the site is expensive"
    # The official 30-day follow-up falls tomorrow (start 1 Oct).
    assert flagged["participant_phone"] and flagged["next_follow_up_date"] == "2026-10-31"

    # Staff without income or outcome access see only what they may see.
    limited = early_warning.items(
        db, {"placement:view", "follow_up:view"}, user.id, today=TODAY, mine=False
    )
    mine = next(item for item in limited if item["placement_id"] == row["id"])
    assert codes(mine) == {"NO_CONTACT"} and mine["participant_phone"] is None

    check = client.post(
        "/api/v1/follow-ups",
        json={
            "placement_id": row["id"],
            "follow_up_type": early_warning.CHECK_IN_TYPE,
            "scheduled_for": TODAY.isoformat(),
            "owner_id": str(user.id),
        },
    )
    assert check.status_code == 201, check.text
    assert entry(client, row["id"])["next_follow_up_date"] == TODAY.isoformat()

    done = client.post(
        f"/api/v1/follow-ups/{check.json()['id']}/complete",
        json={
            "version": check.json()["version"],
            "contact_result": "REACHED",
            "notes": "Synthetic check-in",
        },
    )
    assert done.status_code == 200, done.text
    assert "NO_CONTACT" not in codes(entry(client, row["id"]))


def test_only_active_placements_inside_the_window(warned):
    db, client, user = warned
    row = start(client, pending_placement(db, client, user))
    assert entry(client, row["id"])  # 29 days in, never reached
    placement = db.get(Placement, UUID(row["id"]))
    assert placement
    placement.actual_start_date = date(2026, 9, 1)
    db.commit()
    assert entry(client, row["id"]) is None
    placement.actual_start_date = date(2026, 10, 25)
    db.commit()
    # 5 days in: too early to call it a contact gap.
    assert "NO_CONTACT" not in codes(entry(client, row["id"]))
    placement.actual_start_date = date(2026, 10, 1)
    placement.employment_end_date = date(2026, 10, 20)
    db.commit()
    assert entry(client, row["id"]) is None
