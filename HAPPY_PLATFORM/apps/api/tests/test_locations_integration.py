"""Ghana regions and districts for location dropdowns."""

import os

import pytest
from test_follow_through_integration import admin as admin
from test_matching_integration import login
from test_participant_lifecycle import lifecycle_db as lifecycle_db
from test_participant_lifecycle import lifecycle_engine as lifecycle_engine

pytestmark = [
    pytest.mark.integration,
    pytest.mark.skipif(os.environ.get("HAPPY_RUN_INTEGRATION") != "1", reason="Local DB required"),
]


def test_any_staff_member_reads_sixteen_regions_and_their_districts(admin):
    db, _, _ = admin
    client, _ = login(db, "MARKETING")  # not a Demand or Supply role
    response = client.get("/api/v1/reference/locations")
    assert response.status_code == 200, response.text
    body = response.json()
    regions = [region["value"] for region in body["regions"]]
    assert len(regions) == 16 and "Greater Accra" in regions and "Western North" in regions
    assert sum(len(items) for items in body["districts"].values()) == 261
    assert set(body["districts"]) == set(regions)
    accra = [item["value"] for item in body["districts"]["Greater Accra"]]
    assert "Accra Metropolitan" in accra and "Tema Metropolitan" in accra
    assert "Kumasi Metropolitan" in [item["value"] for item in body["districts"]["Ashanti"]]


def test_locations_stay_out_of_the_demand_option_lists(admin):
    _, client, _ = admin
    groups = client.get("/api/v1/demand/reference-data").json()
    assert "region" not in groups and "district" not in groups and "priority" in groups


def test_locations_need_a_signed_in_user(admin):
    from fastapi.testclient import TestClient

    from app.main import app

    assert TestClient(app).get("/api/v1/reference/locations").status_code == 401
