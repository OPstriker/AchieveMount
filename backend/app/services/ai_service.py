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
    user_text = f"""Analyze this climbing wall image and suggest the best route for this climber.

Climber profile:
{_profile_context(profile)}

Session preferences: {json.dumps(preferences) if preferences else "none specified"}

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
