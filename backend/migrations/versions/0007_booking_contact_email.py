"""Store a guest's confirmed email on the booking itself."""

from alembic import op
import sqlalchemy as sa

revision = "007_booking_email"
down_revision = "006_admins"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("bookings", sa.Column("contact_email", sa.String(255), nullable=True))
    op.add_column("bookings", sa.Column("contact_email_verified", sa.Boolean(), server_default=sa.false(), nullable=False))
    op.add_column("bookings", sa.Column("contact_email_sent_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("bookings", sa.Column("contact_email_sends", sa.Integer(), server_default="0", nullable=False))
    op.execute(
        """
        UPDATE bookings SET contact_email = customers.email, contact_email_verified = true
        FROM customers
        WHERE customers.id = bookings.customer_id
          AND customers.password_hash IS NULL
          AND customers.email IS NOT NULL
        """
    )


def downgrade() -> None:
    for column in ("contact_email_sends", "contact_email_sent_at", "contact_email_verified", "contact_email"):
        op.drop_column("bookings", column)
