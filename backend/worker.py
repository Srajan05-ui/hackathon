"""Run the simulation publisher separately from production API workers."""

import logging

from .server import Database, notification_worker


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    database = Database()
    if not database.origin or not database.worker_key:
        raise SystemExit("Configure SUPABASE_URL and the worker's SUPABASE_SERVICE_ROLE_KEY")
    notification_worker(database)
