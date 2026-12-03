"""Employer attestation of first pay through real routes on rollback-only data."""

import os
from datetime import date, timedelta
from uuid import UUID

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from test_follow_through_integration import admin as admin
from test_follow_through_integration import pending_placement, start
from test_matching_integration import login
from test_participant_lifecycle import lifecycle_db as lifecycle_db
from test_participant_lifecycle import lifecycle_engine as lifecycle_engine

from app.main import app
from app.modules.iam.models import now
from app.modules.iam.security import digest
from app.modules.placement import attestation
from app.modules.placement.models import FirstIncomeAttestation, FirstIncomeVerification
from app.modules.work.models import Notification

pytestmark = [
    pytest.mark.integration,
    pytest.mark.skipif(os.environ.get("HAPPY_RUN_INTEGRATION") != "1", reason="Local DB required"),
]


@pytest.fixture
def started(admin, monkeypatch):
    db, client, user = admin
    monkeypatch.setattr(attestation, "programme_today", lambda: date(2026, 10, 30))
    row = start(client, pending_placement(db, client, user))
    return db, client, user, row


def public() -> TestClient:
    # A fresh client carries no staff session: the link is the only credential.
    return TestClient(app)


def test_employer_answers_once_and_staff_still_confirm(started):
    db, client, user, row = started
    created = client.post(f"/api/v1/placements/{row['id']}/first-income/attestation")
    assert created.status_code == 201, created.text
    token = created.json()["token"]
    stored = db.scalar(
        select(FirstIncomeAttestation).where(FirstIncomeAttestation.placement_id == UUID(row["id"]))
    )
    assert stored and stored.token_hash == digest(token) and token not in stored.token_hash

    employer = public()
    shown = employer.get(f"/api/v1/employer-attestations/{token}")
    assert shown.status_code == 200, shown.text
    body = shown.json()
    assert body["answered"] is False and body["start_date"] == "2026-10-01"
    assert body["employee"].endswith(".") and "phone" not in body
    assert shown.headers["cache-control"] == "no-store"

    too_early = employer.post(
        f"/api/v1/employer-attestations/{token}",
        json={"response": "RECEIVED", "received_date": "2026-09-01", "respondent_name": "Kofi"},
    )
    assert too_early.status_code == 422
    answered = employer.post(
        f"/api/v1/employer-attestations/{token}",
        json={
            "response": "RECEIVED",
            "received_date": "2026-10-25",
            "approximate_amount": "1200",
            "respondent_name": "Kofi Mensah",
        },
    )
    assert answered.status_code == 200, answered.text
    again = employer.post(
        f"/api/v1/employer-attestations/{token}",
        json={"response": "LEFT", "respondent_name": "Someone else"},
    )
    assert again.status_code == 409

    view = client.get(f"/api/v1/placements/{row['id']}/first-income/attestation").json()
    assert view["attestation"]["state"] == "ANSWERED"
    assert view["attestation"]["received_date"] == "2026-10-25"
    assert view["attestation"]["respondent_name"] == "Kofi Mensah"
    # The employer's answer is evidence only: first income stays unconfirmed.
    db.expire_all()
    first = db.scalar(
        select(FirstIncomeVerification).where(
            FirstIncomeVerification.placement_id == UUID(row["id"])
        )
    )
    assert first and first.status != "CONFIRMED"
    note = db.scalar(
        select(Notification).where(
            Notification.entity_id == UUID(row["id"]),
            Notification.title.startswith("Employer answered:"),
        )
    )
    assert note and note.recipient_user_id == user.id


def test_new_link_replaces_old_and_expired_or_revoked_links_fail(started):
    db, client, _, row = started
    path = f"/api/v1/placements/{row['id']}/first-income/attestation"
    first = client.post(path).json()["token"]
    second = client.post(path).json()["token"]
    employer = public()
    assert employer.get(f"/api/v1/employer-attestations/{first}").status_code == 404
    assert employer.get(f"/api/v1/employer-attestations/{second}").status_code == 200

    revoked = client.post(path + "/revoke").json()
    assert revoked["attestation"]["state"] == "REVOKED"
    assert employer.get(f"/api/v1/employer-attestations/{second}").status_code == 404

    third = client.post(path).json()["token"]
    stored = db.scalar(
        select(FirstIncomeAttestation).where(FirstIncomeAttestation.token_hash == digest(third))
    )
    assert stored
    stored.expires_at = now() - timedelta(minutes=1)
    db.commit()
    assert employer.get(f"/api/v1/employer-attestations/{third}").status_code == 404
    assert employer.get("/api/v1/employer-attestations/not-a-real-token").status_code == 404


def test_only_started_unconfirmed_placements_and_income_editors_can_ask(admin):
    db, client, user = admin
    pending = pending_placement(db, client, user)
    early = client.post(f"/api/v1/placements/{pending['id']}/first-income/attestation")
    assert early.status_code == 422
    row = start(client, pending)
    merl, _ = login(db, "MERL")
    denied = merl.post(f"/api/v1/placements/{row['id']}/first-income/attestation")
    assert denied.status_code == 403
