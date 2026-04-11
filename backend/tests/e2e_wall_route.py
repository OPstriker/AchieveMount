"""
End-to-end test for the wall route planning endpoint.

Creates a test user, logs in, generates a synthetic climbing wall image,
posts it to /ai/plan-wall-route, and streams the response.

Run inside Docker:
  docker compose exec backend python tests/e2e_wall_route.py
"""
import io
import json
import struct
import sys
import zlib

import httpx

BASE_URL = "http://localhost:8000/api/v1"
TEST_EMAIL = "e2e_wall_test@example.com"
TEST_PASSWORD = "testpassword123"


# ── Minimal synthetic PNG (grey 200×200 climbing-wall placeholder) ──────────

def _make_png_chunk(chunk_type: bytes, data: bytes) -> bytes:
    crc = zlib.crc32(chunk_type + data) & 0xFFFFFFFF
    return struct.pack(">I", len(data)) + chunk_type + data + struct.pack(">I", crc)


def make_test_png(width: int = 200, height: int = 200) -> bytes:
    """Create a minimal valid grayscale PNG."""
    # IHDR
    ihdr_data = struct.pack(">IIBBBBB", width, height, 8, 0, 0, 0, 0)
    # Raw image: filter byte (0) + grey pixels alternating 80/160
    raw_rows = b"".join(
        b"\x00" + bytes([80 if (x + y) % 2 == 0 else 160 for x in range(width)])
        for y in range(height)
    )
    idat_data = zlib.compress(raw_rows)

    return (
        b"\x89PNG\r\n\x1a\n"
        + _make_png_chunk(b"IHDR", ihdr_data)
        + _make_png_chunk(b"IDAT", idat_data)
        + _make_png_chunk(b"IEND", b"")
    )


# ── Helpers ──────────────────────────────────────────────────────────────────

def step(msg: str) -> None:
    print(f"\n{'='*60}\n  {msg}\n{'='*60}")


def ok(msg: str) -> None:
    print(f"  ✓  {msg}")


def fail(msg: str) -> None:
    print(f"  ✗  {msg}", file=sys.stderr)
    sys.exit(1)


# ── Test ─────────────────────────────────────────────────────────────────────

def main() -> None:
    client = httpx.Client(base_url=BASE_URL, timeout=120)

    # 1. Register test user (ignore 400 if already exists)
    step("1 · Register test user")
    r = client.post("/users/signup", json={
        "email": TEST_EMAIL,
        "password": TEST_PASSWORD,
        "full_name": "E2E Wall Tester",
    })
    if r.status_code in (200, 201):
        ok(f"User created: {TEST_EMAIL}")
    elif r.status_code == 400 and "already" in r.text.lower():
        ok("User already exists — continuing")
    else:
        fail(f"Signup failed {r.status_code}: {r.text}")

    # 2. Login
    step("2 · Login")
    r = client.post("/login/access-token", data={
        "username": TEST_EMAIL,
        "password": TEST_PASSWORD,
    })
    if r.status_code != 200:
        fail(f"Login failed {r.status_code}: {r.text}")
    token = r.json()["access_token"]
    ok(f"Token obtained (…{token[-12:]})")
    auth = {"Authorization": f"Bearer {token}"}

    # 3. Set a basic climbing profile so AI has context
    step("3 · Set climbing profile")
    r = client.put("/profiles/me", headers=auth, json={
        "experience_level": "intermediate",
        "preferred_discipline": "bouldering",
        "max_boulder_grade": "V5",
        "physical_limitations": "minor left shoulder tightness",
        "goals": "improve technique on overhangs",
    })
    if r.status_code != 200:
        fail(f"Profile update failed {r.status_code}: {r.text}")
    ok("Profile set: intermediate boulderer, V5 max, shoulder limitation")

    # 4. Generate synthetic climbing wall PNG
    step("4 · Generate synthetic climbing wall image")
    png_bytes = make_test_png(200, 200)
    ok(f"PNG generated: {len(png_bytes)} bytes ({200}×{200} px, grayscale)")

    # 5. POST to /ai/plan-wall-route and stream response
    step("5 · POST /ai/plan-wall-route (streaming)")
    preferences = json.dumps({
        "challenge_level": "moderate",
        "notes": "End-to-end test — synthetic image",
    })
    full_response: list[str] = []
    chunk_count = 0

    with client.stream(
        "POST",
        "/ai/plan-wall-route",
        headers=auth,
        files={"image": ("wall.png", io.BytesIO(png_bytes), "image/png")},
        data={"preferences": preferences},
    ) as resp:
        if resp.status_code != 200:
            body = resp.read()
            fail(f"Endpoint returned {resp.status_code}: {body.decode()}")

        ok(f"HTTP 200 · streaming started")
        print()

        for line in resp.iter_lines():
            if not line.startswith("data: ") or "[DONE]" in line:
                continue
            try:
                text = json.loads(line[6:])
            except json.JSONDecodeError:
                text = line[6:]
            full_response.append(text)
            chunk_count += 1
            print(text, end="", flush=True)

    print("\n")

    # 6. Assertions
    step("6 · Assertions")
    if chunk_count == 0:
        fail("No chunks received from stream")
    ok(f"Received {chunk_count} chunks")

    full_text = "".join(full_response)
    if len(full_text) < 100:
        fail(f"Response too short ({len(full_text)} chars): {full_text!r}")
    ok(f"Response length: {len(full_text)} chars")

    # Claude should mention holds, moves, or technique
    keywords = ["hold", "move", "foot", "hand", "wall", "route", "step", "reach", "position", "grade"]
    matched = [k for k in keywords if k.lower() in full_text.lower()]
    if len(matched) < 3:
        fail(f"Response doesn't look like a route plan. Matched keywords: {matched}")
    ok(f"Content check passed — matched keywords: {matched[:5]}")

    step("ALL TESTS PASSED ✓")
    client.close()


if __name__ == "__main__":
    main()
