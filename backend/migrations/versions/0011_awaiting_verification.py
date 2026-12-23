"""Only new sign-ups wait for their email to be confirmed."""

from alembic import op
import sqlalchemy as sa

revision = "011_awaiting_verification"
down_revision = "010_discounts"
branch_labels = None
depends_on = None


def upgrade() -> None:
    for table in ("providers", "customers"):
        op.add_column(table, sa.Column("awaiting_verification", sa.Boolean(), nullable=False, server_default=sa.false()))


def downgrade() -> None:
    for table in ("customers", "providers"):
        op.drop_column(table, "awaiting_verification")
