"""Optional customer-chosen length and longest booking per service."""

from alembic import op
import sqlalchemy as sa

revision = "014_flexible_duration"
down_revision = "013_theme"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("services", sa.Column("flexible_duration", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.add_column("services", sa.Column("max_duration_minutes", sa.Integer(), nullable=True))
    op.execute("UPDATE services SET flexible_duration = true WHERE pricing_type = 'HOURLY'")


def downgrade() -> None:
    op.drop_column("services", "max_duration_minutes")
    op.drop_column("services", "flexible_duration")
