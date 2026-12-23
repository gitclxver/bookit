"""Saved colour theme for providers and customers."""

from alembic import op

revision = "013_theme"
down_revision = "012_cash_checkout"
branch_labels = None
depends_on = None


def upgrade() -> None:
    for table in ("providers", "customers"):
        op.execute(f"ALTER TABLE {table} ADD COLUMN IF NOT EXISTS theme VARCHAR(5)")


def downgrade() -> None:
    for table in ("customers", "providers"):
        op.execute(f"ALTER TABLE {table} DROP COLUMN IF EXISTS theme")
