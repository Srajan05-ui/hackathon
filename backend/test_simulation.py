from datetime import datetime, timedelta, timezone
import unittest

from .simulation import due_events, sample_run, snapshot


class SimulationTests(unittest.TestCase):
    def setUp(self):
        self.wall = datetime(2026, 10, 21, 10, tzinfo=timezone.utc)
        self.run, self.clock = sample_run(self.wall)
        self.departure = self.run.stops[0].departure

    def test_delay_boarding_changes_and_stable_position(self):
        initial = snapshot(self.run, self.departure - timedelta(minutes=40), self.wall)
        self.assertEqual((initial["state"], initial["delay_minutes"], initial["progress"]),
                         ("scheduled", 0, 0))
        boarding = self.departure - timedelta(minutes=10)
        changed = snapshot(self.run, boarding, self.wall)
        self.assertEqual((changed["delay_minutes"], changed["stops"][0]["platform"], changed["stops"][0]["gate"]),
                         (8, "2", "B"))
        running = self.departure + timedelta(minutes=14)
        moving = snapshot(self.run, running, self.wall)
        self.assertEqual(moving, snapshot(self.run, running, self.wall))
        self.assertEqual((moving["state"], moving["current"], moving["previous"], moving["next"]),
                         ("moving", None, "BKC", "THN"))
        self.assertGreater(moving["speed_kmh"], 0)
        self.assertGreater(moving["progress"], 0)
        stopped = snapshot(self.run, self.departure + timedelta(minutes=24), self.wall)
        self.assertEqual((stopped["state"], stopped["current"], stopped["speed_kmh"]), ("stopped", "THN", 0))
        arrived = snapshot(self.run, self.departure + timedelta(hours=4), self.wall)
        self.assertEqual((arrived["state"], arrived["progress"], arrived["next"]), ("arrived", 100, None))

    def test_all_notification_types_and_stable_event_keys(self):
        eventual = due_events(self.run, self.departure + timedelta(hours=4))
        self.assertEqual({item["kind"] for item in eventual},
                         {"departure", "boarding", "platform", "gate", "delay", "next_station", "approaching", "arrival"})
        keys = [(item["kind"], item["sequence"]) for item in eventual]
        self.assertEqual(len(keys), len(set(keys)))
        first_reminder = due_events(self.run, self.departure - timedelta(minutes=38))[0]
        self.assertIn(first_reminder, eventual)


if __name__ == "__main__":
    unittest.main()
