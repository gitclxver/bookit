"""Cash payments have no payment method."""

from alembic import op
import sqlalchemy as sa

revision = "009_cash_payments"
down_revision = "008_provider_maps_url"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.alter_column("payments", "payment_method_id", existing_type=sa.Integer(), nullable=True)


def downgrade() -> None:
    op.alter_column("payments", "payment_method_id", existing_type=sa.Integer(), nullable=False)
