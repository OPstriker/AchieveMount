"""AI service using Anthropic Claude for route planning and coaching."""
import base64
import json
from collections.abc import AsyncGenerator
from typing import Any

import anthropic

from app.core.config import settings

_client: anthropic.AsyncAnthropic | None = None


def get_client() -> anthropic.AsyncAnthropic:
    global _client
    if _client is None:
        _client = anthropic.AsyncAnthropic(api_key=settings.ANTHROPIC_API_KEY)
    return _client


def _profile_context(profile: Any | None) -> str:
    if not profile:
        return "No profile set yet (treat as beginner)."
    return (
        f"Experience: {profile.experience_level}, "
        f"climbing for {profile.years_climbing or 'unknown'} years. "
        f"Max boulder grade: {profile.max_boulder_grade or 'unknown'}, "
        f"max sport grade: {profile.max_sport_grade or 'unknown'}. "
        f"Preferred discipline: {profile.preferred_discipline or 'any'}. "
        f"Physical limitations: {profile.physical_limitations or 'none'}. "
        f"Injury history: {profile.injury_history or 'none'}. "
        f"Goals: {profile.goals or 'general improvement'}."
    )


async def stream_wall_route_plan(
    image_bytes: bytes,
    media_type: str,
    profile: Any | None,
    preferences: dict[str, Any],
) -> AsyncGenerator[str, None]:
    """
    PRIMARY FEATURE: Analyze a climbing wall image and stream a step-by-step
    route recommendation tailored to the user's profile and preferences.
    """
    image_b64 = base64.standard_b64encode(image_bytes).decode("utf-8")
    system = (
        "You are an expert rock climbing coach and route setter with elite-level ability "
        "to read climbing walls. You analyze images of climbing walls and suggest optimal "
        "routes tailored to the climber's ability, physical limitations, and preferences. "
        "Be specific, practical, and safety-conscious. Focus on injury prevention."
    )
    # Build path context if the user pre-selected a path
    path_context = ""
    if preferences.get("path_pct"):
        pts = preferences["path_pct"]
        sp = preferences.get("start_pct", {})
        ep = preferences.get("end_pct", {})
        path_context = (
            f"\n\nIMPORTANT: The climber has pre-selected a {len(pts)}-hold path. "
            f"It starts at approximately x={sp.get('x', '?'):.1f}%, y={sp.get('y', '?'):.1f}% "
            f"and ends at approximately x={ep.get('x', '?'):.1f}%, y={ep.get('y', '?'):.1f}% "
            "(measured from top-left of the image). "
            "Anchor your move-by-move sequence to this specific path — describe the holds "
            "the climber would encounter moving from the start position to the end position."
        )
    elif preferences.get("start_pct") and preferences.get("end_pct"):
        sp = preferences["start_pct"]
        ep = preferences["end_pct"]
        path_context = (
            f"\n\nThe climber has selected a start hold at approximately "
            f"x={sp.get('x', '?'):.1f}%, y={sp.get('y', '?'):.1f}% and an end hold at "
            f"x={ep.get('x', '?'):.1f}%, y={ep.get('y', '?'):.1f}% (from top-left). "
            "Focus your route description on the path between these two points."
        )

    user_text = f"""Analyze this climbing wall image and suggest the best route for this climber.

Climber profile:
{_profile_context(profile)}

Session preferences: {json.dumps({k: v for k, v in preferences.items() if k not in ("path_pct", "start_pct", "end_pct")}) if preferences else "none specified"}{path_context}

Please provide:
1. **Wall Overview** - Hold types, wall angle, and key features you can see
2. **Recommended Starting Position** - Foot placement and hand holds for the start
3. **Move-by-Move Sequence** - Describe each move clearly (e.g. "Step right foot to the blue jug at hip height, reach left hand to the crimp above...")
4. **Key Technique Tips** - Balance, body positioning, breathing, and footwork
5. **Injury Risk Notes** - Any moves that could stress their limitations, and how to modify
6. **Estimated Difficulty** - Your assessment of the grade for this line

Be specific and actionable. If you cannot clearly see holds, describe what you can identify and note uncertainty."""

    user_content: list[dict[str, Any]] = [
        {
            "type": "image",
            "source": {
                "type": "base64",
                "media_type": media_type,
                "data": image_b64,
            },
        },
        {"type": "text", "text": user_text},
    ]

    client = get_client()
    async with client.messages.stream(
        model="claude-sonnet-4-6",
        max_tokens=2048,
        system=system,
        messages=[{"role": "user", "content": user_content}],
    ) as stream:
        async for text in stream.text_stream:
            yield text


async def stream_route_suggestions(
    profile: Any | None,
    recent_sessions: list[Any],
    available_routes: list[Any],
) -> AsyncGenerator[str, None]:
    """Stream Claude's route recommendations from the database."""
    session_summary = f"{len(recent_sessions)} sessions in the last 30 days"
    if recent_sessions:
        total_duration = sum(s.duration_minutes or 0 for s in recent_sessions)
        session_summary += f", ~{total_duration} minutes total"

    routes_text = "\n".join(
        f"- {r.name} ({r.discipline}, {'V' + str(r.grade_v) if r.grade_v is not None else r.grade_yds or 'ungraded'})"
        f"{' @ ' + r.location_name if r.location_name else ''}"
        for r in available_routes[:30]
    ) or "No routes in database yet."

    system = (
        "You are an expert rock climbing coach specializing in personalized route selection "
        "and progressive training. Recommend routes that match the climber's current level "
        "while considering their physical limitations and goals."
    )
    user_text = f"""Recommend climbing routes for this climber.

Climber profile:
{_profile_context(profile)}

Recent activity: {session_summary}

Available routes:
{routes_text}

Please recommend 5-7 routes with reasoning for each. For each route explain:
- Why it suits this climber right now
- What they'll learn or gain from it
- Any precautions given their limitations

Also suggest an order to attempt them (easiest to hardest warm-up progression)."""

    client = get_client()
    async with client.messages.stream(
        model="claude-sonnet-4-6",
        max_tokens=1500,
        system=system,
        messages=[{"role": "user", "content": user_text}],
    ) as stream:
        async for text in stream.text_stream:
            yield text


async def stream_injury_assessment(
    profile: Any | None,
    recent_sessions: list[Any],
) -> AsyncGenerator[str, None]:
    """Stream an injury risk assessment based on recent climbing patterns."""
    if not recent_sessions:
        yield "No recent sessions found to analyze. Log some climbing sessions first!"
        return

    session_data = []
    for s in recent_sessions:
        session_data.append(
            f"- {s.session_date}: {s.duration_minutes or '?'} min, "
            f"fatigue {s.fatigue_level or '?'}/10, location: {s.location or 'unknown'}"
        )

    system = (
        "You are a sports medicine specialist and climbing coach focused on injury prevention. "
        "Analyze climbing patterns to identify overuse, high-risk movements, and recovery needs. "
        "Be honest about risks but constructive. Rate severity as: ℹ️ info, ⚠️ warning, or 🚨 critical."
    )
    user_text = f"""Analyze this climber's recent session pattern for injury risk.

Climber profile:
{_profile_context(profile)}

Recent sessions (last 30 days):
{chr(10).join(session_data)}

Please assess:
1. **Overall Pattern** - Volume, frequency, recovery adequacy
2. **Risk Factors** - Specific concerns given their history and recent load
3. **Severity Rating** - ℹ️ info / ⚠️ warning / 🚨 critical
4. **Recommendations** - Specific, actionable steps to reduce risk
5. **When to Seek Help** - Signs that would warrant seeing a physio or doctor"""

    client = get_client()
    async with client.messages.stream(
        model="claude-sonnet-4-6",
        max_tokens=1200,
        system=system,
        messages=[{"role": "user", "content": user_text}],
    ) as stream:
        async for text in stream.text_stream:
            yield text


async def stream_training_plan(
    profile: Any | None,
    grade_pyramid: list[dict[str, Any]],
) -> AsyncGenerator[str, None]:
    """Stream a personalized 4-week training plan."""
    pyramid_text = (
        ", ".join(f"V{d['grade']}×{d['count']}" for d in grade_pyramid)
        if grade_pyramid
        else "No data yet"
    )

    system = (
        "You are an expert climbing coach specializing in structured training programs. "
        "Design evidence-based, progressive training plans tailored to the climber's "
        "current level and goals."
    )
    user_text = f"""Create a personalized 4-week climbing training plan.

Climber profile:
{_profile_context(profile)}

Recent grade pyramid (sent routes): {pyramid_text}

Please provide a detailed 4-week plan including:
1. **Week 1-4 Structure** - Day-by-day breakdown (climbing days + rest days)
2. **Session Types** - Technique, strength, endurance, projects
3. **Finger/Grip Training** - Specific hangboard or climbing exercises with sets/reps
4. **Antagonist Training** - Push exercises to prevent imbalances
5. **Progression** - How to increase difficulty week over week
6. **Recovery Protocol** - Sleep, nutrition, stretching recommendations
7. **Metrics to Track** - How to know if the plan is working

Format as a clear, week-by-week schedule."""

    client = get_client()
    async with client.messages.stream(
        model="claude-sonnet-4-6",
        max_tokens=2000,
        system=system,
        messages=[{"role": "user", "content": user_text}],
    ) as stream:
        async for text in stream.text_stream:
            yield text


async def _parse_claude_json(raw: str) -> dict[str, Any]:
    """Strip markdown fences and parse JSON from Claude's response."""
    raw = raw.strip()
    if raw.startswith("```"):
        raw = raw.split("```")[1]
        if raw.startswith("json"):
            raw = raw[4:]
    raw = raw.strip()
    try:
        return json.loads(raw)  # type: ignore[no-any-return]
    except json.JSONDecodeError:
        return {
            "route_color": "unknown",
            "holds": [],
            "route": [],
            "estimated_grade": "unknown",
            "description": "Could not parse hold data.",
        }


async def _detect_holds_vision_fallback(
    image_bytes: bytes,
    media_type: str,
    profile: Any | None,
    preferences: dict[str, Any],
    start_pos: tuple[float, float] | None,
    end_pos: tuple[float, float] | None,
) -> dict[str, Any]:
    """Pure-vision fallback: ask Claude to both detect holds AND pick the path."""
    image_b64 = base64.standard_b64encode(image_bytes).decode("utf-8")
    challenge = preferences.get("challenge_level", "moderate")

    json_format_colored = """{
  "route_color": "<the single hold color for this route>",
  "holds": [
    {"id": 1, "x": <0-100>, "y": <0-100>, "color": "<color>", "type": "<crimp|jug|sloper|pinch|pocket|foothold|unknown>"},
    ...
  ],
  "route": [<hold id>, <hold id>, ...],
  "estimated_grade": "<V-grade or YDS>",
  "description": "<one sentence route overview>"
}"""

    if start_pos and end_pos:
        user_text = f"""Analyze this climbing wall image carefully.

Climber profile:
{_profile_context(profile)}

Challenge preference: {challenge}

CLIMBING RULE: Routes are color-coded. Climbers may ONLY use holds of ONE color per route.

The climber marked:
  START: x≈{start_pos[0]:.1f}%, y≈{start_pos[1]:.1f}% from top-left
  END:   x≈{end_pos[0]:.1f}%, y≈{end_pos[1]:.1f}% from top-left

Step-by-step instructions:
1. Find the hold closest to START and note its color. That is the route color.
2. Find the hold closest to END — it must be the same color.
3. Build the shortest logical path of same-color holds between them.
4. Spacing rule: each consecutive hold must be at least 8% of image height apart.
5. Total holds (including START and END): minimum 3, maximum 6.
6. Every coordinate must be the CENTER of a real, physically visible hold.
7. List holds in climbing order from START (id=1) to END (id=last).

Return ONLY valid JSON — no markdown, no explanation:
{json_format_colored}"""
    else:
        user_text = f"""Analyze this climbing wall image carefully.

Climber profile:
{_profile_context(profile)}

Challenge preference: {challenge}

CLIMBING RULE: Routes are color-coded. Climbers may ONLY use holds of ONE color per route.

Step-by-step instructions:
1. Choose the color route best suited for this climber's level.
2. Find same-color holds forming a path from lowest to highest of that color.
3. Spacing rule: each consecutive hold must be at least 8% of image height apart.
4. Total holds: minimum 4, maximum 6.
5. Every coordinate must be the CENTER of a real, physically visible hold.
6. List holds in climbing order bottom to top.

Return ONLY valid JSON — no markdown, no explanation:
{json_format_colored}"""

    user_content: list[dict[str, Any]] = [
        {"type": "image", "source": {"type": "base64", "media_type": media_type, "data": image_b64}},
        {"type": "text", "text": user_text},
    ]
    client = get_client()
    message = await client.messages.create(
        model="claude-sonnet-4-6",
        max_tokens=2000,
        system=(
            "You are an expert climbing coach with elite ability to read climbing walls. "
            "When asked for JSON, return ONLY valid JSON with no extra text, markdown, or explanation."
        ),
        messages=[{"role": "user", "content": user_content}],
    )
    raw = message.content[0].text if message.content else "{}"
    return await _parse_claude_json(raw)


async def detect_wall_holds(
    image_bytes: bytes,
    media_type: str,
    profile: Any | None,
    preferences: dict[str, Any],
    start_pos: tuple[float, float] | None = None,
    end_pos: tuple[float, float] | None = None,
) -> dict[str, Any]:
    """
    Detect climbing holds and return a suggested route path.

    Two-stage pipeline when start_pos/end_pos are provided:
      1. OpenCV detects real hold positions (HSV color masking → contour centroids)
      2. Claude receives the verified hold list and picks the best path ordering

    Falls back to pure Claude vision if OpenCV finds no holds.
    """
    from app.services import vision_service  # local import avoids circular deps

    if start_pos and end_pos:
        # --- Stage 1: OpenCV hold detection ---
        all_holds = vision_service.detect_colored_holds(image_bytes)

        if all_holds:
            route_color = vision_service.find_route_color(all_holds, start_pos) or "unknown"
            same_color = [h for h in all_holds if h["color"] == route_color]

            import logging
            logging.getLogger(__name__).info(
                "OpenCV detected %d holds total, route_color=%s, filtered to %d same-color holds",
                len(all_holds), route_color, len(same_color),
            )

            if same_color:
                # --- Stage 2: Claude picks path from verified hold list ---
                challenge = preferences.get("challenge_level", "moderate")
                holds_list = "\n".join(
                    f"  Hold {i + 1}: x={h['x']}%, y={h['y']}%"
                    for i, h in enumerate(same_color)
                )
                prompt = f"""You are given a list of {route_color} climbing holds detected by computer vision. \
These are the ONLY holds you may use — do NOT invent coordinates.

Detected {route_color} holds (positions as % of image, 0,0 = top-left):
{holds_list}

Climber profile: {_profile_context(profile)}
Challenge: {challenge}

START is nearest to x={start_pos[0]:.1f}%, y={start_pos[1]:.1f}%
END   is nearest to x={end_pos[0]:.1f}%, y={end_pos[1]:.1f}%

Select the best climbing path from START to END:
- Use ONLY x/y values copied exactly from the list above
- Include 3–6 holds total (including start and end)
- Each step must progress toward END (generally upward, y decreasing)
- Skip a hold if it causes backtracking or is redundant

Return ONLY valid JSON (no markdown, no explanation):
{{
  "route_color": "{route_color}",
  "holds": [
    {{"id": 1, "x": <x from list>, "y": <y from list>, "color": "{route_color}", "type": "unknown"}},
    ...
  ],
  "route": [1, 2, ...],
  "estimated_grade": "<V-grade>",
  "description": "<one sentence>"
}}"""

                client = get_client()
                message = await client.messages.create(
                    model="claude-sonnet-4-6",
                    max_tokens=800,
                    system="Return ONLY valid JSON. No markdown, no explanation.",
                    messages=[{"role": "user", "content": prompt}],
                )
                raw = message.content[0].text if message.content else "{}"
                return await _parse_claude_json(raw)

    # Fallback: pure Claude vision (no start/end, or OpenCV found nothing)
    return await _detect_holds_vision_fallback(
        image_bytes, media_type, profile, preferences, start_pos, end_pos
    )


async def analyze_route_sync(route: Any) -> str:
    """Non-streaming: analyze a route and return full text for storage."""
    system = (
        "You are an expert climbing coach and route setter. "
        "Analyze climbing routes and provide concise, useful descriptions for climbers."
    )
    user_text = f"""Analyze this climbing route:

Name: {route.name}
Discipline: {route.discipline}
Grade: {'V' + str(route.grade_v) if route.grade_v is not None else route.grade_yds or 'ungraded'}
Description: {route.description or 'none'}
Beta/Tips: {route.beta or 'none'}
Location: {route.location_name or 'unknown'}, {route.crag_name or 'unknown area'}
Tags: {route.tags or 'none'}

Provide a brief analysis covering:
1. Likely movement style (crimpy, slopey, overhang, technical footwork, etc.)
2. Key sequences or crux moves based on the description
3. Who this route is suitable for
4. Training value of this route"""

    client = get_client()
    message = await client.messages.create(
        model="claude-sonnet-4-6",
        max_tokens=600,
        system=system,
        messages=[{"role": "user", "content": user_text}],
    )
    return message.content[0].text if message.content else ""
