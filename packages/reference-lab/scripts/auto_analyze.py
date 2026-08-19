"""Local, deterministic motion-first video analyzer for Reference Lab.

It deliberately reports visual evidence and confidence rather than claiming
semantic certainty. OpenCV stays behind the TypeScript provider boundary.
"""

from __future__ import annotations

import argparse
import json
import math
import sys
import uuid
from dataclasses import dataclass

import cv2
import numpy as np


@dataclass
class Box:
    x: float
    y: float
    w: float
    h: float
    confidence: float

    @property
    def center(self) -> tuple[float, float]:
        return self.x + self.w / 2, self.y + self.h / 2


def clamp(value: float, low: float = 0.0, high: float = 1.0) -> float:
    return max(low, min(high, float(value)))


def box_from_pixels(xs: np.ndarray, ys: np.ndarray, width: int, height: int, confidence: float) -> Box:
    x1, x2 = np.percentile(xs, [5, 95])
    y1, y2 = np.percentile(ys, [5, 95])
    pad_x, pad_y = width * 0.035, height * 0.035
    x = clamp((x1 - pad_x) / width)
    y = clamp((y1 - pad_y) / height)
    w = clamp((x2 - x1 + pad_x * 2) / width, 0.055, 0.42)
    h = clamp((y2 - y1 + pad_y * 2) / height, 0.055, 0.42)
    return Box(x, y, min(w, 1 - x), min(h, 1 - y), confidence)


def fallback_boxes(previous: list[Box] | None) -> list[Box]:
    if previous:
        return [Box(box.x, box.y, box.w, box.h, max(0.18, box.confidence * 0.92)) for box in previous]
    return [Box(0.20, 0.40, 0.16, 0.16, 0.15), Box(0.64, 0.40, 0.16, 0.16, 0.15)]


def detect_two_subjects(mask: np.ndarray, residual: np.ndarray, previous: list[Box] | None) -> list[Box]:
    height, width = mask.shape
    contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    candidates: list[tuple[float, Box]] = []
    frame_area = width * height
    for contour in contours:
        area = cv2.contourArea(contour)
        if area < frame_area * 0.0012 or area > frame_area * 0.22:
            continue
        x, y, w, h = cv2.boundingRect(contour)
        aspect = w / max(1, h)
        if aspect < 0.18 or aspect > 4.5:
            continue
        region = residual[y:y + h, x:x + w]
        motion = float(np.mean(region)) if region.size else 0.0
        padded = Box(clamp((x - w * .18) / width), clamp((y - h * .18) / height), clamp(w * 1.36 / width, .055, .38), clamp(h * 1.36 / height, .055, .38), clamp(.35 + motion / 12, .25, .86))
        candidates.append((area * (1 + motion), padded))
    candidates.sort(key=lambda item: item[0], reverse=True)
    selected: list[Box] = []
    for _, candidate in candidates:
        if all(math.dist(candidate.center, existing.center) > .13 for existing in selected):
            selected.append(candidate)
        if len(selected) == 2:
            break

    if len(selected) < 2:
        ys, xs = np.where(mask > 0)
        if len(xs) >= 80:
            points = np.column_stack((xs / width, ys / height)).astype(np.float32)
            criteria = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 30, .01)
            _, labels, _ = cv2.kmeans(points, 2, None, criteria, 4, cv2.KMEANS_PP_CENTERS)
            clustered: list[Box] = []
            for label in range(2):
                group = labels.ravel() == label
                if np.count_nonzero(group) >= 30:
                    clustered.append(box_from_pixels(xs[group], ys[group], width, height, .52))
            if len(clustered) == 2 and math.dist(clustered[0].center, clustered[1].center) > .08:
                selected = clustered

    if len(selected) < 2:
        return fallback_boxes(previous)
    if previous:
        direct = math.dist(previous[0].center, selected[0].center) + math.dist(previous[1].center, selected[1].center)
        swapped = math.dist(previous[0].center, selected[1].center) + math.dist(previous[1].center, selected[0].center)
        if swapped < direct:
            selected.reverse()
    else:
        selected.sort(key=lambda box: box.center[0])
    return selected


def frame_record(frame_number: int, timestamp_ms: float, box: Box) -> dict:
    center_x, center_y = box.center
    return {"frame": frame_number, "timestampMs": timestamp_ms, "x": clamp(box.x), "y": clamp(box.y), "width": clamp(box.w), "height": clamp(box.h), "centerX": clamp(center_x), "centerY": clamp(center_y), "confidence": clamp(box.confidence)}


def distance(a: dict, b: dict) -> float:
    return math.hypot(a["centerX"] - b["centerX"], a["centerY"] - b["centerY"])


def analyze(video_path: str, reference_id: str, target_fps: float) -> dict:
    capture = cv2.VideoCapture(video_path)
    if not capture.isOpened():
        raise RuntimeError("OpenCV tidak dapat membuka stream video")
    source_fps = float(capture.get(cv2.CAP_PROP_FPS) or 30.0)
    frame_total = int(capture.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
    duration_seconds = frame_total / source_fps if frame_total else 0
    sampling_fps = min(target_fps, source_fps)
    stride = max(1, round(source_fps / sampling_fps))
    tracks: list[list[dict]] = [[], []]
    projectile_frames: list[dict] = []
    timeline: list[dict] = []
    previous_gray: np.ndarray | None = None
    previous_boxes: list[Box] | None = None
    sampled = 0
    scene_changes = 0
    motion_scores: list[float] = []
    burst_threshold_samples: list[float] = []
    frame_index = -1

    while True:
        ok, frame = capture.read()
        if not ok:
            break
        frame_index += 1
        if frame_index % stride != 0:
            continue
        sampled += 1
        scale = 240 / frame.shape[1]
        resized = cv2.resize(frame, (240, max(100, round(frame.shape[0] * scale))), interpolation=cv2.INTER_AREA)
        gray = cv2.cvtColor(resized, cv2.COLOR_BGR2GRAY)
        timestamp_ms = frame_index / source_fps * 1000
        if previous_gray is None:
            boxes = fallback_boxes(None)
            residual = np.zeros_like(gray, dtype=np.float32)
        else:
            flow = cv2.calcOpticalFlowFarneback(previous_gray, gray, None, .5, 3, 17, 3, 5, 1.1, 0)
            median_x, median_y = np.median(flow[..., 0]), np.median(flow[..., 1])
            residual = np.hypot(flow[..., 0] - median_x, flow[..., 1] - median_y)
            global_motion = float(math.hypot(float(median_x), float(median_y)))
            motion_scores.append(global_motion)
            threshold = max(.45, float(np.percentile(residual, 82)))
            mask = (residual >= threshold).astype(np.uint8) * 255
            mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
            mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
            boxes = detect_two_subjects(mask, residual, previous_boxes)
            difference = float(np.mean(cv2.absdiff(previous_gray, gray)))
            if difference > 35:
                scene_changes += 1
                if len(timeline) < 80:
                    timeline.append({"timestampMs": timestamp_ms, "type": "scene-change", "observation": "Perubahan visual global yang konsisten dengan cut atau transisi besar.", "confidence": clamp((difference - 25) / 45)})
            moving_pixels = int(np.count_nonzero(mask))
            burst_threshold_samples.append(moving_pixels / mask.size)
            contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
            small = []
            for contour in contours:
                area = cv2.contourArea(contour)
                if mask.size * .00015 < area < mask.size * .006:
                    x, y, w, h = cv2.boundingRect(contour)
                    local_motion = float(np.mean(residual[y:y + h, x:x + w]))
                    if local_motion > 1.2:
                        small.append((local_motion * area, x, y, w, h, local_motion))
            if small:
                _, x, y, w, h, local_motion = max(small)
                projectile_frames.append({"frame": frame_index, "timestampMs": timestamp_ms, "x": x / mask.shape[1], "y": y / mask.shape[0], "width": w / mask.shape[1], "height": h / mask.shape[0], "centerX": (x + w / 2) / mask.shape[1], "centerY": (y + h / 2) / mask.shape[0], "confidence": clamp(.35 + local_motion / 15)})
        for index, box in enumerate(boxes):
            tracks[index].append(frame_record(frame_index, timestamp_ms, box))
        previous_boxes = boxes
        previous_gray = gray
    capture.release()

    count = min(len(tracks[0]), len(tracks[1]))
    separations: list[float] = []
    speeds: list[float] = []
    contact_duration = 0.0
    knockback = 0.0
    wall_bounce = 0.0
    contact_events = 0
    wall_events = 0
    in_contact = False
    for index in range(count):
        actor_a, actor_b = tracks[0][index], tracks[1][index]
        gap = distance(actor_a, actor_b)
        separations.append(gap)
        touching = gap <= (actor_a["width"] + actor_b["width"]) * .58
        if touching and not in_contact:
            contact_events += 1
            timeline.append({"timestampMs": actor_a["timestampMs"], "type": "contact", "observation": "Dua region gerak utama memasuki ambang kontak visual.", "confidence": .64})
        if touching and index > 0:
            contact_duration += max(0, actor_a["timestampMs"] - tracks[0][index - 1]["timestampMs"])
        if not touching and in_contact:
            timeline.append({"timestampMs": actor_a["timestampMs"], "type": "separation", "observation": "Dua region gerak utama kembali terpisah setelah kontak.", "confidence": .61})
        in_contact = touching
        if index == 0:
            continue
        previous_a, previous_b = tracks[0][index - 1], tracks[1][index - 1]
        delta_seconds = max(.001, (actor_a["timestampMs"] - previous_a["timestampMs"]) / 1000)
        speeds.extend([distance(actor_a, previous_a) / delta_seconds, distance(actor_b, previous_b) / delta_seconds])
        if gap - separations[index - 1] > .015:
            knockback += gap - separations[index - 1]
        if index > 1:
            for current, previous, older in ((actor_a, previous_a, tracks[0][index - 2]), (actor_b, previous_b, tracks[1][index - 2])):
                reversed_x = math.copysign(1, current["centerX"] - previous["centerX"] or 1) != math.copysign(1, previous["centerX"] - older["centerX"] or 1)
                near_wall = current["centerX"] < .09 or current["centerX"] > .91 or current["centerY"] < .06 or current["centerY"] > .94
                if near_wall and reversed_x:
                    wall_events += 1
                    travel = distance(current, previous)
                    wall_bounce += travel
                    if len(timeline) < 100:
                        timeline.append({"timestampMs": current["timestampMs"], "type": "wall-bounce", "observation": "Region gerak membalik arah dekat batas frame.", "confidence": .56})

    projectile_episodes: list[dict] = []
    for sample in projectile_frames:
        if not projectile_episodes or sample["timestampMs"] - projectile_episodes[-1]["timestampMs"] > 700:
            projectile_episodes.append(sample)
    projectile_candidates = len(projectile_episodes)
    if projectile_candidates:
        for sample in projectile_episodes[:12]:
            timeline.append({"timestampMs": sample["timestampMs"], "type": "projectile-like-motion", "observation": "Objek kecil dengan kecepatan residual tinggi terdeteksi; klasifikasi projectile masih inferred.", "confidence": sample["confidence"]})
    if burst_threshold_samples:
        burst_level = float(np.percentile(burst_threshold_samples, 92))
        if burst_level > .05:
            timeline.append({"timestampMs": 0, "endTimestampMs": duration_seconds * 1000, "type": "motion-burst", "observation": "Video memiliki burst gerak luas yang relevan untuk pacing atau efek impact.", "confidence": clamp(burst_level * 4)})

    average_confidence = float(np.mean([frame["confidence"] for track in tracks for frame in track])) if count else 0
    camera_score = float(np.mean(motion_scores)) if motion_scores else 0
    focuses = ["fighter-movement", "pacing"]
    if contact_events:
        focuses.append("fighter-collision")
    if wall_events:
        focuses.append("wall-collision")
    if projectile_candidates >= 1:
        focuses.append("projectile-movement")
    if scene_changes:
        focuses.append("visual-effects")
    if camera_score > .35:
        focuses.append("camera-motion")
    summary_parts = [f"Dua region gerak dominan terlacak pada {count} frame sampel"]
    summary_parts.append(f"{contact_events} kandidat kontak")
    summary_parts.append(f"{wall_events} kandidat interaksi batas")
    summary_parts.append(f"{projectile_candidates} kandidat objek kecil berkecepatan tinggi")
    if scene_changes:
        summary_parts.append(f"{scene_changes} perubahan scene")
    summary = ". ".join(summary_parts) + ". Fokus analisis dipilih otomatis dari bukti gerak, bukan dari nama file."
    metrics = {"units": {"distance": "arena-widths", "velocity": "arena-widths-per-second", "duration": "milliseconds"}, "averageFighterSeparation": float(np.mean(separations)) if separations else 0, "minimumFighterSeparation": min(separations) if separations else 0, "maximumFighterSpeed": max(speeds) if speeds else 0, "averageFighterSpeed": float(np.mean(speeds)) if speeds else 0, "contactDurationMs": contact_duration, "knockbackDistance": knockback, "wallBounceDistance": wall_bounce, "sampleCount": count}
    entities = [{"entityType": "fighter-a", "label": "Auto subject A", "frames": tracks[0]}, {"entityType": "fighter-b", "label": "Auto subject B", "frames": tracks[1]}]
    if projectile_frames:
        entities.append({"entityType": "projectile", "label": "Auto projectile-like motion", "frames": projectile_frames})
    return {"id": str(uuid.uuid4()), "referenceId": reference_id, "provider": "local-opencv-motion", "status": "needs-review" if average_confidence < .62 else "completed", "summary": summary, "detectedFocus": focuses, "confidence": clamp(average_confidence), "entities": entities, "metrics": metrics, "timeline": sorted(timeline, key=lambda event: event["timestampMs"])[:120], "diagnostics": {"sampledFrames": sampled, "sceneChanges": scene_changes, "contactEvents": contact_events, "wallEvents": wall_events, "projectileCandidates": projectile_candidates, "cameraMotionScore": camera_score, "trackingCoverage": 1.0 if count == sampled and sampled else 0.0, "limitations": ["Deteksi lokal bersifat motion-first: label fighter dan projectile adalah inferred, bukan identifikasi karakter.", "Camera movement, cuts, captions, atau UI bergerak dapat menurunkan akurasi.", "Bounding box manual sekarang hanya diperlukan untuk mengoreksi hasil yang salah."]}, "createdAt": ""}


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--video", required=True)
    parser.add_argument("--reference-id", required=True)
    parser.add_argument("--fps", type=float, default=3.0)
    args = parser.parse_args()
    result = analyze(args.video, args.reference_id, args.fps)
    print(json.dumps(result, separators=(",", ":"), allow_nan=False))


if __name__ == "__main__":
    try:
        main()
    except Exception as error:  # noqa: BLE001 - CLI boundary must return actionable text
        print(str(error), file=sys.stderr)
        raise
