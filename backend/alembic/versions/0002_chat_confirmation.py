import sqlalchemy as sa
from alembic import op

revision = "0002"
down_revision = "0001"


def upgrade():
    op.add_column("order_previews", sa.Column("chat_accepted", sa.Boolean(), nullable=False,
                                             server_default=sa.false()))


def downgrade():
    op.drop_column("order_previews", "chat_accepted")
