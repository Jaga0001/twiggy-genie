from alembic import op
import sqlalchemy as sa

revision = "0001"
down_revision = None


def col(name, kind, *args, primary=False):
    return sa.Column(name, kind, *args, primary_key=primary, nullable=False)


def ref(name, kind, target, primary=False):
    return col(name, kind, sa.ForeignKey(target), primary=primary)


def upgrade():
    s, i, j = sa.String, sa.Integer, sa.JSON
    op.create_table("users", col("id", i, primary=True), col("email", s(254)), col("password", s),
                    sa.UniqueConstraint("email"))
    op.create_table("preferences", ref("user_id", i, "users.id", True), col("profile", j))
    op.create_table("restaurants", col("id", s, primary=True), col("raw", j))
    op.create_table("dishes", col("id", s, primary=True), ref("restaurant_id", s, "restaurants.id"),
                    col("raw", j), col("price", i))
    op.create_table("carts", ref("user_id", i, "users.id", True), col("version", i))
    op.create_table("cart_items", ref("user_id", i, "carts.user_id", True),
                    ref("dish_id", s, "dishes.id", True), col("quantity", i))
    op.create_table("order_previews", col("id", s, primary=True), ref("user_id", i, "users.id"),
                    col("version", i), col("expires", i), col("quote", j), col("confirmed", sa.Boolean))
    op.create_table("orders", col("id", s, primary=True), ref("user_id", i, "users.id"),
                    ref("preview_id", s, "order_previews.id"), col("created", i), col("quote", j),
                    col("status", s), sa.UniqueConstraint("preview_id"))
    op.create_table("order_items", ref("order_id", s, "orders.id", True),
                    ref("dish_id", s, "dishes.id", True), col("quantity", i), col("unit_price", i))
    op.create_table("order_status_history", col("id", i, primary=True), ref("order_id", s, "orders.id"),
                    col("status", s), col("timestamp", i), sa.UniqueConstraint("order_id", "status"))
    for table, key in (("dishes", "restaurant_id"), ("order_previews", "user_id"),
                       ("orders", "user_id"), ("order_status_history", "order_id")):
        op.create_index(f"ix_{table}_{key}", table, [key])


def downgrade():
    for table in ("order_status_history", "order_items", "orders", "order_previews", "cart_items",
                  "carts", "dishes", "restaurants", "preferences", "users"):
        op.drop_table(table)

