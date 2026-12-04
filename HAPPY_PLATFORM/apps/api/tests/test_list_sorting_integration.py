"""Sorted list pages: stable order across pages, both directions, safe input."""

import os

import pytest
from test_follow_through_integration import admin as admin
from test_matching_integration import parents
from test_participant_lifecycle import lifecycle_db as lifecycle_db
from test_participant_lifecycle import lifecycle_engine as lifecycle_engine

from app.modules.demand.models import Organization

pytestmark = [
    pytest.mark.integration,
    pytest.mark.skipif(os.environ.get("HAPPY_RUN_INTEGRATION") != "1", reason="Local DB required"),
]


def names(client, path: str, **params) -> list[str]:
    collected: list[str] = []
    cursor = None
    while True:
        query = {**params, "limit": 2, **({"cursor": cursor} if cursor else {})}
        response = client.get(path, params=query)
        assert response.status_code == 200, response.text
        body = response.json()
        collected += [item.get("name") or item.get("title") for item in body["items"]]
        cursor = body["next_cursor"]
        if not cursor:
            return collected


def test_employers_sort_by_name_across_pages_in_both_directions(admin):
    db, client, user = admin
    created = []
    for _ in range(3):
        _, vacancy = parents(db, user, complete=True)
        organization = db.get(Organization, vacancy.organization_id)
        assert organization
        created.append(organization.name)
    query = {"q": "Synthetic Employer"}
    ascending = [
        n for n in names(client, "/api/v1/organizations", sort="name", **query) if n in created
    ]
    assert ascending == sorted(created, key=str.lower)
    descending = [
        n for n in names(client, "/api/v1/organizations", sort="-name", **query) if n in created
    ]
    assert descending == sorted(created, key=str.lower, reverse=True)

    # Vacancies and participants accept their own columns.
    assert client.get("/api/v1/vacancies", params={"sort": "-updated"}).status_code == 200
    assert client.get("/api/v1/participants", params={"sort": "name"}).status_code == 200


def test_unknown_sort_and_bad_cursor_are_rejected(admin):
    _, client, _ = admin
    response = client.get("/api/v1/organizations", params={"sort": "password_hash"})
    assert response.status_code == 422
    assert client.get("/api/v1/participants", params={"sort": "drop table"}).status_code == 422
    response = client.get("/api/v1/vacancies", params={"sort": "title", "cursor": "not-a-cursor"})
    assert response.status_code == 422
