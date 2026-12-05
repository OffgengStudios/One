"""Management executive summary: indicators, journey and trend."""

import os
from datetime import date
from uuid import UUID

import pytest
from test_follow_through_integration import admin as admin
from test_follow_through_integration import pending_placement, start
from test_participant_lifecycle import lifecycle_db as lifecycle_db
from test_participant_lifecycle import lifecycle_engine as lifecycle_engine

from app.modules.placement.models import Placement
from app.modules.supply.models import Participant, Person

pytestmark = [
    pytest.mark.integration,
    pytest.mark.skipif(os.environ.get("HAPPY_RUN_INTEGRATION") != "1", reason="Local DB required"),
]


def value(body: dict, group: str, label: str) -> int:
    items = next(g["items"] for g in body["indicators"] if g["group"] == group)
    return next(i["value"] for i in items if i["label"] == label)


def test_confirmed_young_woman_counts_through_indicators_and_journey(admin):
    db, client, user = admin
    row = start(client, pending_placement(db, client, user))  # actual start 2026-10-01
    placement = db.get(Placement, UUID(row["id"]))
    assert placement
    participant = db.get(Participant, placement.participant_id)
    assert participant
    person = db.get(Person, participant.person_id)
    assert person
    participant.onboarding_date = date(2026, 9, 15)
    person.sex, person.location_status = "female", "Rural"
    person.date_of_birth = date(2001, 5, 1)
    db.commit()
    confirmed = client.post(
        f"/api/v1/placements/{row['id']}/first-income/confirm",
        json={
            "version": row["first_income"]["version"],
            "actual_income_received_date": "2026-10-25",
            "notes": "Synthetic verification",
        },
    )
    assert confirmed.status_code == 200, confirmed.text

    today = date.today().isoformat()
    body = client.get(
        "/api/v1/reports/executive", params={"date_from": "2026-01-01", "date_to": today}
    ).json()
    assert value(body, "Outreach", "Total outreach") >= 1
    assert value(body, "Outreach", "Female youth") >= 1
    assert value(body, "Female youth by location", "Rural") >= 1
    assert value(body, "Youth in work", "Youth in work (confirmed)") >= 1
    journey = {stage["stage"]: stage["value"] for stage in body["journey"]}
    assert journey["Registered"] >= journey["Started work"] >= 1
    assert journey["Confirmed (first pay verified)"] >= 1
    assert any(month["onboarded"] for month in body["trend"])
    assert body["quarters"][0]["label"].startswith("Y")

    # Without dates it covers the programme to date.
    assert client.get("/api/v1/reports/executive").status_code == 200
    bad = client.get(
        "/api/v1/reports/executive", params={"date_from": "2026-12-01", "date_to": "2026-01-01"}
    )
    assert bad.status_code == 422
