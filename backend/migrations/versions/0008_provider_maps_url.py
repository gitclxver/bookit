"""Optional Google Maps link on a provider's profile."""

from alembic import op
import sqlalchemy as sa

revision = "008_provider_maps_url"
down_revision = "007_booking_email"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("providers", sa.Column("maps_url", sa.String(500), nullable=True))


def downgrade() -> None:
    op.drop_column("providers", "maps_url")
