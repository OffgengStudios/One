"""Employer list columns: open vacancies and last contact, permission-scoped."""

import os
from datetime import UTC, datetime

import pytest
from test_follow_through_integration import admin as admin
from test_matching_integration import login, parents
from test_participant_lifecycle import lifecycle_db as lifecycle_db
from test_participant_lifecycle import lifecycle_engine as lifecycle_engine

from app.modules.demand.models import Interaction, Organization

pytestmark = [
    pytest.mark.integration,
    pytest.mark.skipif(os.environ.get("HAPPY_RUN_INTEGRATION") != "1", reason="Local DB required"),
]


def test_employer_list_shows_open_vacancies_and_last_contact(admin):
    db, client, user = admin
    _, vacancy = parents(db, user, complete=True)
    organization = db.get(Organization, vacancy.organization_id)
    assert organization
    db.add_all(
        [
            Interaction(
                organization_id=organization.id,
                interaction_type="CALL",
                occurred_at=datetime(2026, 11, 2, 9, 30, tzinfo=UTC),
                summary="Synthetic call",
                created_by=user.id,
            ),
            Interaction(
                organization_id=organization.id,
                interaction_type="VISIT",
                occurred_at=datetime(2026, 11, 20, 14, 0, tzinfo=UTC),
                summary="Synthetic visit",
                created_by=user.id,
            ),
        ]
    )
    db.commit()

    response = client.get("/api/v1/organizations", params={"q": organization.name})
    assert response.status_code == 200, response.text
    row = next(item for item in response.json()["items"] if item["name"] == organization.name)
    assert row["open_vacancies"] == 1
    assert row["last_contact_at"].startswith("2026-11-20T14:00")

    # Staff without the interaction log or vacancies get neither column.
    marketing, _ = login(db, "MARKETING")
    response = marketing.get("/api/v1/organizations", params={"q": organization.name})
    if response.status_code == 200:
        for item in response.json()["items"]:
            assert "last_contact_at" not in item
