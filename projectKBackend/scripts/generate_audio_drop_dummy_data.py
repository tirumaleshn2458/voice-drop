#!/usr/bin/env python3
from __future__ import annotations

import argparse
import asyncio
import os
import random
import sys
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from math import asin, atan2, cos, degrees, radians, sin
from pathlib import Path
from uuid import uuid4

from motor.motor_asyncio import AsyncIOMotorClient

ROOT_DIR = Path(__file__).resolve().parents[1]
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from app.core.config import get_settings

EARTH_RADIUS_M = 6378137.0
SEED_SOURCE = "dev-audio-drop-generator"

TOPICS = [
    "Late-night studio run",
    "Southside coffee and thoughts",
    "Quick update from the block",
    "Freestyle check-in",
    "Morning walk voice note",
    "Creative idea dump",
    "Local spot review",
    "Traffic rant and vibe",
    "Workout wrap-up",
    "Neighborhood soundtrack",
]

CAPTION_PREFIXES = [
    "Dropped this while moving through",
    "Quick note from",
    "Live from around",
    "Voice update near",
    "Signal check around",
]

AUDIO_URL_POOL = [
    "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3",
    "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3",
    "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3",
    "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-4.mp3",
    "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-5.mp3",
    "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-6.mp3",
    "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-7.mp3",
    "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-8.mp3",
]

AVATAR_EMOJI_POOL = [
    "😀",
    "😃",
    "😄",
    "😁",
    "😆",
    "😅",
    "🤣",
    "😂",
    "🙂",
    "🙃",
    "😉",
    "😊",
    "😇",
    "😎",
    "🤓",
    "🧐",
    "🤠",
    "🥳",
    "🤩",
    "😍",
    "😘",
    "😗",
    "😙",
    "😚",
    "😋",
    "😛",
    "😜",
    "🤪",
    "😝",
    "🫠",
    "🤗",
    "🤭",
    "🫢",
    "🫡",
    "🤔",
    "🫣",
    "🤫",
    "🤥",
    "😶",
    "🫥",
    "😐",
    "🫤",
    "😑",
    "😬",
    "🙄",
    "😮",
    "🫨",
    "😴",
    "🤤",
    "😪",
    "😵",
    "🤯",
    "🥶",
    "🥵",
    "😤",
    "😡",
    "🤬",
    "😈",
    "👻",
    "🤖",
    "🤘",
    "🎧",
    "🎤",
    "🔥",
    "🚀",
    "✨",
    "💫",
    "⭐",
    "🌟",
    "💥",
    "🌈",
    "☀️",
    "🌙",
    "⚡",
    "☁️",
    "🌊",
    "🌪️",
    "❄️",
    "🌋",
    "🧠",
    "👀",
    "💪",
    "🫶",
    "🫰",
    "🙌",
    "👏",
    "🫳",
    "🫴",
    "👍",
    "👎",
    "👌",
    "✌️",
    "🤟",
    "🤙",
    "🖖",
    "👑",
    "💎",
    "🔮",
    "🎯",
    "🎮",
    "🎲",
    "🎬",
    "🎨",
    "📸",
    "💿",
    "🎵",
    "🎶",
    "🥁",
    "🎸",
    "🎻",
    "🎺",
    "📻",
    "🧩",
    "🧪",
    "🧬",
    "🛰️",
    "🛸",
    "🦾",
    "🧿",
    "🍀",
    "🍎",
    "🍉",
    "🍓",
    "🍇",
    "🍍",
    "🍒",
    "🍔",
    "🍕",
    "🌮",
    "🍜",
    "☕",
    "🧋",
    "🧃",
    "🦄",
    "🦊",
    "🐶",
    "🐱",
    "🐭",
    "🐹",
    "🐰",
    "🐻",
    "🐨",
    "🐸",
    "🐵",
    "🦁",
    "🐯",
    "🐮",
    "🐷",
    "🐙",
    "🦋",
    "🐝",
    "🐢",
    "🐬",
    "🦈",
    "🦅",
    "🐼",
    "🦉",
    "🐺",
]


@dataclass
class SeedConfig:
    latitude: float
    longitude: float
    count: int
    near_count: int
    near_radius_meters: float
    max_radius_meters: float
    random_seed: int
    clear_existing: bool
    reset_only: bool


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Generate dummy audio drops around a center point.")
    parser.add_argument("--server-mode", default="development", choices=["development", "production"])
    parser.add_argument("--latitude", type=float, default=41.84142775050059)
    parser.add_argument("--longitude", type=float, default=-87.61676324406028)
    parser.add_argument("--count", type=int, default=1000)
    parser.add_argument("--near-count", type=int, default=150)
    parser.add_argument("--near-radius-meters", type=float, default=600.0)
    parser.add_argument("--max-radius-meters", type=float, default=10000.0)
    parser.add_argument("--seed", type=int, default=20260415)
    parser.add_argument("--append", action="store_true", help="Append data instead of replacing prior seeded records.")
    parser.add_argument(
        "--reset-only",
        action="store_true",
        help="Delete all records from audio_drops collection and exit without inserting new records.",
    )
    return parser.parse_args()


def destination_point(lat: float, lng: float, distance_m: float, bearing_rad: float) -> tuple[float, float]:
    lat1 = radians(lat)
    lng1 = radians(lng)
    ang_dist = distance_m / EARTH_RADIUS_M

    lat2 = asin(sin(lat1) * cos(ang_dist) + cos(lat1) * sin(ang_dist) * cos(bearing_rad))
    lng2 = lng1 + atan2(
        sin(bearing_rad) * sin(ang_dist) * cos(lat1),
        cos(ang_dist) - sin(lat1) * sin(lat2),
    )

    return degrees(lat2), degrees(lng2)


def uniform_distance(max_radius_m: float, min_radius_m: float = 0.0) -> float:
    low = max(0.0, min_radius_m)
    high = max(low, max_radius_m)
    return (random.random() ** 0.5) * (high - low) + low


def build_avatar_emoji_sequence(count: int) -> list[str]:
    if count <= 0:
        return []
    if not AVATAR_EMOJI_POOL:
        return ["🎙️"] * count

    sequence: list[str] = []
    last_emoji = ""
    while len(sequence) < count:
        shuffled = AVATAR_EMOJI_POOL[:]
        random.shuffle(shuffled)

        if last_emoji and len(shuffled) > 1 and shuffled[0] == last_emoji:
            shuffled[0], shuffled[1] = shuffled[1], shuffled[0]

        sequence.extend(shuffled)
        last_emoji = sequence[-1]

    return sequence[:count]


def build_waveform_peaks(bar_count: int = 64) -> list[int]:
    if bar_count <= 0:
        return []

    peaks: list[int] = []
    current = random.uniform(18, 62)
    for _ in range(bar_count):
        drift = random.uniform(-16, 16)
        next_value = current + drift
        if random.random() < 0.18:
            next_value += random.uniform(8, 24)

        current = max(8.0, min(100.0, next_value))
        peaks.append(int(round(current)))

    return peaks


def build_drop(
    index: int,
    center_lat: float,
    center_lng: float,
    distance_m: float,
    cluster_name: str,
    avatar_emoji: str,
) -> dict:
    bearing = random.random() * 2.0 * 3.141592653589793
    lat, lng = destination_point(center_lat, center_lng, distance_m, bearing)

    listens = random.randint(20, 6000)
    likes = min(listens, random.randint(5, 2200))

    username = f"voice_user_{random.randint(1000, 9999)}"
    title = random.choice(TOPICS)
    caption = f"{random.choice(CAPTION_PREFIXES)} {round(lat, 4)}, {round(lng, 4)}."

    created_at = datetime.now(timezone.utc) - timedelta(
        hours=random.randint(0, 24 * 30),
        minutes=random.randint(0, 59),
        seconds=random.randint(0, 59),
    )

    return {
        "_id": f"seed_drop_{uuid4().hex[:20]}",
        "title": title,
        "note_title": title,
        "text": {"caption": caption},
        "user": {"username": username, "avatar_emoji": avatar_emoji},
        "username": username,
        "avatar_emoji": avatar_emoji,
        "engagement": {"listens": listens, "likes": likes},
        "listens_n": listens,
        "likes": likes,
        "location": {
            "type": "Point",
            "coordinates": [lng, lat],
        },
        "audio_url": AUDIO_URL_POOL[index % len(AUDIO_URL_POOL)],
        "duration_seconds": random.randint(7, 95),
        "waveform_peaks": build_waveform_peaks(64),
        "created_at": created_at,
        "seed": {
            "source": SEED_SOURCE,
            "cluster": cluster_name,
            "distance_meters": round(distance_m, 2),
            "generated_at": datetime.now(timezone.utc),
        },
    }


def build_drops(config: SeedConfig) -> list[dict]:
    near_count = max(0, min(config.near_count, config.count))
    radius_count = config.count - near_count
    avatar_emoji_sequence = build_avatar_emoji_sequence(config.count)

    docs: list[dict] = []
    for i in range(near_count):
        distance_m = uniform_distance(config.near_radius_meters, 0.0)
        docs.append(
            build_drop(
                i,
                config.latitude,
                config.longitude,
                distance_m,
                "near",
                avatar_emoji_sequence[i],
            )
        )

    for i in range(radius_count):
        distance_m = uniform_distance(config.max_radius_meters, config.near_radius_meters)
        docs.append(
            build_drop(
                i + near_count,
                config.latitude,
                config.longitude,
                distance_m,
                "radius_10km",
                avatar_emoji_sequence[i + near_count],
            )
        )

    random.shuffle(docs)
    return docs


async def seed_audio_drops(config: SeedConfig) -> None:
    settings = get_settings()
    if not settings.mongodb_uri:
        raise RuntimeError("No MongoDB URI configured for current server mode.")

    client = AsyncIOMotorClient(settings.mongodb_uri, serverSelectionTimeoutMS=2000)
    try:
        await client.admin.command("ping")
        db = client[settings.mongodb_database]
        collection = db["audio_drops"]

        await collection.create_index([("location", "2dsphere")])
        await collection.create_index([("created_at", -1)])
        await collection.create_index([("seed.source", 1)])

        if config.clear_existing:
            deleted = await collection.delete_many({})
            print(f"deleted_all_audio_drop_records={deleted.deleted_count}")

        if config.reset_only:
            print("reset_only_completed=true")
            return

        docs = build_drops(config)
        if not docs:
            print("no_docs_generated")
            return

        result = await collection.insert_many(docs, ordered=False)
        near_count = sum(1 for doc in docs if doc["seed"]["cluster"] == "near")
        radius_count = len(docs) - near_count

        print(f"server_mode={settings.server_mode}")
        print(f"mongodb_uri={settings.mongodb_uri}")
        print(f"database={settings.mongodb_database}")
        print("collection=audio_drops")
        print(f"inserted_count={len(result.inserted_ids)}")
        print(f"near_count={near_count}")
        print(f"radius_10km_count={radius_count}")
        print(
            "center="
            f"{config.latitude},{config.longitude}"
        )
    finally:
        client.close()


async def async_main() -> None:
    args = parse_args()
    os.environ["SERVER_MODE"] = args.server_mode

    random.seed(args.seed)
    config = SeedConfig(
        latitude=args.latitude,
        longitude=args.longitude,
        count=max(1, args.count),
        near_count=max(0, args.near_count),
        near_radius_meters=max(1.0, args.near_radius_meters),
        max_radius_meters=max(1.0, args.max_radius_meters),
        random_seed=args.seed,
        clear_existing=(not args.append) or args.reset_only,
        reset_only=args.reset_only,
    )

    await seed_audio_drops(config)


if __name__ == "__main__":
    asyncio.run(async_main())
