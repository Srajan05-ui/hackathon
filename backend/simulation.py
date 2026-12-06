"""Deterministic, wall-clock-driven simulation for railway runs."""

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
import json
from math import asin, cos, radians, sin, sqrt
from pathlib import Path

MINUTE = timedelta(minutes=1)
IST = timezone(timedelta(hours=5, minutes=30))
CORRIDOR = {
    code: (name, lat, lon)
    for code, name, lat, lon in json.loads(Path(__file__).with_name("corridor.json").read_text())
}


@dataclass(frozen=True)
class Stop:
    code: str
    sequence: int
    arrival: datetime | None
    departure: datetime | None
    platform: str | None
    gate: str | None


@dataclass(frozen=True)
class Run:
    number: str
    name: str
    stops: list[Stop]

    @classmethod
    def from_schedule(cls, schedule):
        def time(value):
            return datetime.fromisoformat(value) if value else None

        return cls(schedule["number"], schedule["name"], [
            Stop(row["code"], row["sequence"], time(row["arrival"]), time(row["departure"]),
                 row["platform"], row["gate"])
            for row in schedule["stops"]
        ])


def sample_run(wall_time):
    # The cycle is anchored to the Unix clock, so tabs and workers agree.
    cycle_start = datetime.fromtimestamp(int(wall_time.timestamp()) // 300 * 300, timezone.utc)
    first = cycle_start + 45 * MINUTE
    stops = [
        Stop(code, index + 1, first + (index * 17 - 2) * MINUTE if index else None,
             first + index * 17 * MINUTE if index < len(CORRIDOR) - 1 else None, "1", "A")
        for index, code in enumerate(CORRIDOR)
    ]
    return Run("HSR-DEMO", "Corridor demonstration", stops), cycle_start + (wall_time - cycle_start) * 60


def operating_stops(run, now):
    first_departure = run.stops[0].departure
    delay = 8 if now >= first_departure - 35 * MINUTE else 0
    effective = []
    for stop in run.stops:
        changed = stop.departure and now >= stop.departure - 25 * MINUTE
        platform = {"1": "2", "2": "1"}.get(stop.platform) if changed else None
        effective.append(Stop(
            stop.code, stop.sequence,
            stop.arrival + delay * MINUTE if stop.arrival else None,
            stop.departure + delay * MINUTE if stop.departure else None,
            platform or stop.platform, {"1": "A", "2": "B"}.get(platform, stop.gate),
        ))
    return delay, effective


def distance_km(origin, destination):
    a, b, c, d = map(radians, [*origin, *destination])
    haversine = sin((c - a) / 2) ** 2 + cos(a) * cos(c) * sin((d - b) / 2) ** 2
    return 12742 * asin(sqrt(min(1, haversine)))


def timestamp(value):
    return value.isoformat() if value else None


def snapshot(run, now, wall_time):
    delay, stops = operating_stops(run, now)
    coordinates = [CORRIDOR[stop.code][1:] for stop in stops]
    index = 0
    fraction = 0
    speed = 0
    state = "scheduled"
    current = stops[0]
    previous = None
    following = stops[1]
    if now >= stops[-1].arrival:
        index, current, previous, following, state = len(stops) - 1, stops[-1], stops[-2], None, "arrived"
    elif now >= stops[0].departure:
        for leg, (origin, destination) in enumerate(zip(stops, stops[1:])):
            if now < origin.departure:
                index, current, previous, following, state = leg, origin, stops[leg - 1], destination, "stopped"
                break
            if now < destination.arrival:
                seconds = (destination.arrival - origin.departure).total_seconds()
                index, current, previous, following, state = leg, None, origin, destination, "moving"
                fraction = (now - origin.departure).total_seconds() / seconds
                speed = min(320, round(distance_km(coordinates[leg], coordinates[leg + 1]) * 3600 / seconds))
                break
    here = coordinates[index]
    there = coordinates[min(index + 1, len(coordinates) - 1)]
    location = [round(start + (end - start) * fraction, 6) for start, end in zip(here, there)]

    def code(stop):
        return stop.code if stop else None

    return {
        "number": run.number, "name": run.name, "simulated": True, "clock": timestamp(now),
        "updated_at": timestamp(wall_time), "state": state, "location": location, "speed_kmh": speed,
        "progress": round((index + fraction) / (len(stops) - 1) * 100),
        "current": code(current), "previous": code(previous), "next": code(following),
        "eta": timestamp(stops[-1].arrival), "delay_minutes": delay,
        "stops": [
            {"code": stop.code, "name": CORRIDOR[stop.code][0], "coordinates": point,
             "arrival": timestamp(stop.arrival), "departure": timestamp(stop.departure),
             "platform": stop.platform, "gate": stop.gate}
            for stop, point in zip(stops, coordinates)
        ],
    }


def due_events(run, now):
    delay, effective = operating_stops(run, now)
    events = []

    def record(kind, stop, when, message):
        if when <= now:
            events.append({"kind": kind, "sequence": stop.sequence, "effective_at": timestamp(when),
                           "message": message})

    if delay:
        record("delay", run.stops[0], run.stops[0].departure - 35 * MINUTE,
               f"{run.number} has a simulated {delay}-minute delay.")
    for index, (planned, stop) in enumerate(zip(run.stops, effective)):
        name = CORRIDOR[stop.code][0]
        if stop.departure:
            record("departure", stop, planned.departure - 40 * MINUTE, f"Upcoming departure from {name}.")
            record("boarding", stop, stop.departure - 20 * MINUTE, f"Boarding is open at {name}.")
            if planned.platform != stop.platform:
                record("platform", stop, planned.departure - 25 * MINUTE, f"{name} platform changed to {stop.platform}.")
            if planned.gate != stop.gate:
                record("gate", stop, planned.departure - 25 * MINUTE, f"{name} boarding gate changed to {stop.gate}.")
        if stop.arrival:
            record("next_station", stop, effective[index - 1].departure, f"Next station is {name}.")
            record("approaching", stop, stop.arrival - 5 * MINUTE, f"Approaching your destination, {name}.")
            record("arrival", stop, stop.arrival, f"Arrived at {name}.")
    return sorted(events, key=lambda event: (event["effective_at"], event["sequence"], event["kind"]))
