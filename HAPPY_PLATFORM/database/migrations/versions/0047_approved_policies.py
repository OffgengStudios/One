"""Apply the programme policies approved on 5 December 2026

- Every staff role can view participant records, including restricted fields
  (Ghana Card, date of birth, disability).
- Only M&E (MERL) exports participant data; Management keeps report viewing.
- Official follow-ups at 30, 90 and 180 days after the actual start date.

Revision ID: 0047_approved_policies
Revises: 0046_ghana_locations
Create Date: 2026-12-05
"""

from collections.abc import Sequence
from uuid import uuid4

import sqlalchemy as sa
from alembic import op

revision: str = "0047_approved_policies"
down_revision: str | None = "0046_ghana_locations"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

ALL_STAFF = ("DEMAND", "SUPPLY", "MATCHING", "MERL", "MARKETING", "MANAGEMENT")
GRANTS = [
    (role, code)
    for role in ALL_STAFF
    for code in ("participant:view", "participant_sensitive:view")
] + [
    ("MERL", "report:view"),
    ("MERL", "report:export"),
    ("MERL", "report:sensitive_export"),
]
REVOKES = [("MANAGEMENT", "report:export")]
TEMPLATES = [(30, "FOLLOW_UP_30_DAY"), (90, "FOLLOW_UP_90_DAY"), (180, "FOLLOW_UP_180_DAY")]


def _grant(role: str, code: str) -> None:
    op.execute(
        sa.text(
            "INSERT INTO role_permissions (role_id,permission_id) "
            "SELECT roles.id,permissions.id FROM roles,permissions "
            "WHERE roles.code=:role AND permissions.code=:code ON CONFLICT DO NOTHING"
        ).bindparams(role=role, code=code)
    )


def _revoke(role: str, code: str) -> None:
    op.execute(
        sa.text(
            "DELETE FROM role_permissions WHERE role_id IN "
            "(SELECT id FROM roles WHERE code=:role) AND permission_id IN "
            "(SELECT id FROM permissions WHERE code=:code)"
        ).bindparams(role=role, code=code)
    )


def upgrade() -> None:
    for role, code in GRANTS:
        _grant(role, code)
    for role, code in REVOKES:
        _revoke(role, code)
    for days, code in TEMPLATES:
        op.execute(
            sa.text(
                "INSERT INTO follow_up_templates (id,template_code,name,follow_up_type,anchor,"
                "offset_days,required_questions,owner_role_code,is_active,created_at,"
                "updated_at,version) VALUES (:id,:code,:name,'RETENTION_CHECK','ACTUAL_START',"
                ":days,'[\"currently_working\"]','MERL',true,now(),now(),1) "
                "ON CONFLICT (template_code) DO NOTHING"
            ).bindparams(id=uuid4(), code=code, name=f"{days}-day follow-up", days=days)
        )


def downgrade() -> None:
    op.execute(
        sa.text(
            "UPDATE follow_up_templates SET is_active=false WHERE template_code IN "
            "('FOLLOW_UP_30_DAY','FOLLOW_UP_90_DAY','FOLLOW_UP_180_DAY')"
        )
    )
    for role, code in REVOKES:
        _grant(role, code)
    for role, code in GRANTS:
        if (role, code) not in {
            ("SUPPLY", "participant:view"),
            ("MATCHING", "participant:view"),
            ("MERL", "participant:view"),
        }:
            _revoke(role, code)
