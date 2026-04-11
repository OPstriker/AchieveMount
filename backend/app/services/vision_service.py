"""OpenCV-based climbing hold detector."""
import cv2
import numpy as np

# HSV color ranges per color name.
# Red wraps around the hue wheel so it needs two ranges.
COLOR_RANGES: dict[str, list[tuple[tuple[int, int, int], tuple[int, int, int]]]] = {
    "red":    [((0, 100, 60), (10, 255, 255)), ((165, 100, 60), (180, 255, 255))],
    "blue":   [((95, 80, 40), (130, 255, 255))],
    "green":  [((38, 60, 40), (85, 255, 255))],
    "yellow": [((20, 100, 80), (35, 255, 255))],
    "purple": [((125, 50, 40), (155, 255, 255))],
    "orange": [((8, 130, 80), (20, 255, 255))],
    "pink":   [((145, 50, 80), (170, 255, 255))],
    "teal":   [((80, 60, 40), (100, 255, 255))],
}


def detect_colored_holds(image_bytes: bytes) -> list[dict]:
    """
    Detect climbing holds by color using OpenCV.

    Returns a list of dicts: {"color": str, "x": float, "y": float}
    where x/y are 0–100 % of the image dimensions (origin = top-left).
    """
    arr = np.frombuffer(image_bytes, np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        return []

    h, w = img.shape[:2]
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
    # Slight blur to reduce noise before masking
    hsv = cv2.GaussianBlur(hsv, (7, 7), 0)

    # Size thresholds — ignore tiny specks and huge wall sections
    min_area = w * h * 0.0003   # ~0.03 % of image area
    max_area = w * h * 0.06     # ~6 %  of image area

    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))
    holds: list[dict] = []

    for color_name, ranges in COLOR_RANGES.items():
        mask = np.zeros(hsv.shape[:2], dtype=np.uint8)
        for lo, hi in ranges:
            mask |= cv2.inRange(hsv, np.array(lo), np.array(hi))

        # Morphological cleanup: remove noise, fill small gaps
        mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, kernel)
        mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, kernel)

        contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        for cnt in contours:
            area = cv2.contourArea(cnt)
            if min_area < area < max_area:
                M = cv2.moments(cnt)
                if M["m00"] > 0:
                    cx = M["m10"] / M["m00"]
                    cy = M["m01"] / M["m00"]
                    holds.append({
                        "color": color_name,
                        "x": round((cx / w) * 100, 1),
                        "y": round((cy / h) * 100, 1),
                    })

    return holds


def find_route_color(holds: list[dict], start_pct: tuple[float, float]) -> str | None:
    """Return the color of the hold whose centroid is nearest to start_pct (x%, y%)."""
    if not holds:
        return None
    sx, sy = start_pct
    nearest = min(holds, key=lambda h: (h["x"] - sx) ** 2 + (h["y"] - sy) ** 2)
    return nearest["color"]
