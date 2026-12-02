"""Log calls, meetings, visits, emails and notes with employers."""

import re

import sqlalchemy as sa
from alembic import op

revision = "0043_employer_interactions"
down_revision = "0042_mfa_totp_replay"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "organization_interactions",
        sa.Column("organization_id", sa.Uuid(), nullable=False),
        sa.Column("partnership_id", sa.Uuid(), nullable=True),
        sa.Column("contact_id", sa.Uuid(), nullable=True),
        sa.Column("interaction_type", sa.String(length=20), nullable=False),
        sa.Column("occurred_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("summary", sa.Text(), nullable=False),
        sa.Column("outcome", sa.String(length=20), nullable=True),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_by", sa.Uuid(), nullable=True),
        sa.Column("updated_by", sa.Uuid(), nullable=True),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("source_system", sa.String(length=30), server_default="INTERNAL", nullable=False),
        sa.Column("created_via", sa.String(length=30), server_default="STAFF", nullable=False),
        sa.CheckConstraint(
            "interaction_type IN ('CALL','MEETING','VISIT','EMAIL','NOTE')",
            name="ck_interaction_type",
        ),
        sa.CheckConstraint(
            "outcome IS NULL OR outcome IN ('POSITIVE','NEUTRAL','NEGATIVE','NO_RESPONSE')",
            name="ck_interaction_outcome",
        ),
        sa.CheckConstraint(
            "source_system IN ('INTERNAL','HAMIS','EMPLOYER_PORTAL','API','UNIJAY_FASHION')",
            name="ck_source_system",
        ),
        sa.CheckConstraint(
            "created_via IN ('STAFF','PARTICIPANT','EMPLOYER','INTEGRATION','SYSTEM')",
            name="ck_created_via",
        ),
        sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"]),
        sa.ForeignKeyConstraint(["partnership_id"], ["partnerships.id"]),
        sa.ForeignKeyConstraint(["contact_id"], ["organization_contacts.id"]),
        sa.ForeignKeyConstraint(["created_by"], ["users.id"]),
        sa.ForeignKeyConstraint(["updated_by"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_interactions_organization_occurred",
        "organization_interactions",
        ["organization_id", "occurred_at"],
    )


def downgrade() -> None:
    schema = op.get_bind().execute(sa.text("SELECT current_schema()")).scalar_one()
    if not re.fullmatch(r"happy_test_[0-9a-f]{32}", schema):
        raise RuntimeError("Use a forward migration; interaction history must be retained.")
    op.drop_index("ix_interactions_organization_occurred", "organization_interactions")
    op.drop_table("organization_interactions")
