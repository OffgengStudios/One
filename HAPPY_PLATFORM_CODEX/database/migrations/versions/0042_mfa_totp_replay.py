"""Record the last accepted TOTP time step so a code cannot be used twice."""

import re

import sqlalchemy as sa
from alembic import op

revision = "0042_mfa_totp_replay"
down_revision = "0041_income_availability"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("users", sa.Column("mfa_last_totp_step", sa.BigInteger()))


def downgrade() -> None:
    schema = op.get_bind().execute(sa.text("SELECT current_schema()")).scalar_one()
    if not re.fullmatch(r"happy_test_[0-9a-f]{32}", schema):
        raise RuntimeError("Use a forward migration; MFA replay protection must be retained.")
    op.drop_column("users", "mfa_last_totp_step")
