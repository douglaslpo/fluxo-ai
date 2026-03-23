from collections.abc import Generator

from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

from app.config import settings

pool = ConnectionPool(conninfo=settings.postgres_dsn, open=False)


def init_pool() -> None:
    if pool.closed:
        pool.open()


def close_pool() -> None:
    if not pool.closed:
        pool.close()


def get_conn() -> Generator:
    with pool.connection() as conn:
        conn.row_factory = dict_row
        yield conn
