"""Environment settings, Synology NAS folder discovery, and match_config.json helpers."""

from __future__ import annotations

import os
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Optional

from dotenv import load_dotenv

from .models import MatchConfig

VIDEO_EXTENSIONS = {".mp4", ".mov", ".mkv", ".avi", ".m4v"}
SKIP_DIR_NAMES = {"assets", "output", "scratch", ".venv", "__pycache__", "proxies", "render_parts"}

MATCH_ID_PATTERN = re.compile(r"(?:^|[_\-\s])(m\d+)(?:$|[_\-\s])", re.IGNORECASE)
# Matches both "2026.11.21 - Toasty FC vs Deportivo de Loco" and "2026-11-21_Opponent"
DATE_PATTERN = re.compile(r"(20\d{2})[.\-/](\d{2})[.\-/](\d{2})")
VS_OPPONENT_PATTERN = re.compile(r"\bvs\.?\s+(.+)$", re.IGNORECASE)


@dataclass
class PipelineSettings:
    gemini_api_key: str
    gemini_model: str
    gemini_fallback_models: list[str]
    spreadsheet_id: str
    service_account_json_path: Optional[str]
    nas_root: Path
    nvme_scratch: Path
    toasty_shorthand: str
    toasty_kit_color: str
    chunk_seconds: int
    chunk_overlap_seconds: int
    proxy_fps: int
    gemini_rpm_delay_seconds: int
    review_ui_port: int
    calibration_dir: Path
    assets_dir: Path

    @classmethod
    def load(cls, env_file: Optional[Path] = None) -> "PipelineSettings":
        pkg_root = Path(__file__).resolve().parents[2]
        default_env = pkg_root / ".env"
        if env_file and env_file.exists():
            load_dotenv(env_file, override=True)
        elif default_env.exists():
            load_dotenv(default_env, override=True)
        else:
            load_dotenv()

        fallbacks_raw = os.getenv(
            "GEMINI_FALLBACK_MODELS", "gemini-3.6-flash,gemini-3.5-flash-lite"
        )
        fallbacks = [m.strip() for m in fallbacks_raw.split(",") if m.strip()]

        return cls(
            gemini_api_key=os.getenv("GEMINI_API_KEY", ""),
            gemini_model=os.getenv("GEMINI_MODEL", "gemini-3.8-flash"),
            gemini_fallback_models=fallbacks,
            spreadsheet_id=os.getenv(
                "TOASTY_SPREADSHEET_ID", "1194eXv6isWkB-UYZejnki6I3J25FguxVMJZS26PgdeM"
            ),
            service_account_json_path=os.getenv("GOOGLE_SERVICE_ACCOUNT_JSON_PATH") or None,
            nas_root=Path(os.getenv("NAS_ROOT", r"V:\[01] Soccer")),
            nvme_scratch=Path(os.getenv("NVME_SCRATCH", str(pkg_root / "scratch"))),
            toasty_shorthand=os.getenv("TOASTY_SHORTHAND", "TOA"),
            toasty_kit_color=os.getenv("TOASTY_KIT_COLOR", "#cabba2"),
            chunk_seconds=int(os.getenv("CHUNK_SECONDS", "360")),
            chunk_overlap_seconds=int(os.getenv("CHUNK_OVERLAP_SECONDS", "10")),
            proxy_fps=int(os.getenv("PROXY_FPS", "2")),
            gemini_rpm_delay_seconds=int(os.getenv("GEMINI_RPM_DELAY_SECONDS", "15")),
            review_ui_port=int(os.getenv("REVIEW_UI_PORT", "8765")),
            calibration_dir=Path(os.getenv("CALIBRATION_DIR", str(pkg_root / "calibration"))),
            assets_dir=Path(os.getenv("ASSETS_DIR", str(pkg_root / "assets"))),
        )


def infer_match_id_from_folder(folder: Path) -> Optional[str]:
    m = MATCH_ID_PATTERN.search(folder.name)
    if m:
        return m.group(1).lower()
    return None


def infer_date_and_opponent_from_folder(folder: Path) -> tuple[Optional[str], Optional[str]]:
    """
    Parses folder names like:
      - '2026.11.21 - Toasty FC vs Deportivo de Loco' -> ('2026-11-21', 'Deportivo de Loco')
      - '2026.06.11 - Toasty FC vs Almost Athletic FC' -> ('2026-06-11', 'Almost Athletic FC')
      - '2026-11-29_m95_Semline' -> ('2026-11-29', 'Semline')
    """
    name = folder.name
    date_str: Optional[str] = None
    dm = DATE_PATTERN.search(name)
    if dm:
        date_str = f"{dm.group(1)}-{dm.group(2)}-{dm.group(3)}"

    opp: Optional[str] = None
    vm = VS_OPPONENT_PATTERN.search(name)
    if vm:
        opp = vm.group(1).strip()
    return date_str, opp


def is_finished_highlight_video(filename: str) -> bool:
    """Detects already-edited highlight exports stored alongside raw camera files."""
    low = filename.lower()
    if "_highlights_1080p" in low:
        return True
    if "highlight" in low:
        return True
    if "toasty fc vs" in low or "toasty_fc_vs" in low:
        return True
    return False


def discover_all_videos(match_folder: Path) -> list[str]:
    """Lists every video file in raw/ or directly inside match_folder (for UI checkboxes)."""
    raw_dir = match_folder / "raw"
    search_dir = raw_dir if raw_dir.is_dir() else match_folder
    files = sorted(
        p
        for p in search_dir.iterdir()
        if p.is_file() and p.suffix.lower() in VIDEO_EXTENSIONS
    )
    return [p.relative_to(match_folder).as_posix() for p in files]


def discover_raw_videos(match_folder: Path) -> list[str]:
    r"""
    Finds raw camera video clips in raw/ subfolder (if present) OR directly inside match_folder
    (matching V:\[01] Soccer\2026\2026.06.11 - Toasty FC vs ...\Cam01.MP4, 2026-11-21.mp4, etc.),
    automatically skipping finished highlight videos like '2023.11.04 - Toasty FC vs Semline Highlights.mp4'.
    """
    return [v for v in discover_all_videos(match_folder) if not is_finished_highlight_video(Path(v).name)]


def load_or_create_match_config(
    match_folder: Path,
    match_id: Optional[str] = None,
    save: bool = True,
) -> MatchConfig:
    """Loads match_config.json if present, or auto-generates a smart default for Veo / Mevo."""
    cfg_path = match_folder / "match_config.json"
    if cfg_path.exists():
        cfg = MatchConfig.model_validate_json(cfg_path.read_text(encoding="utf-8"))
        if match_id and cfg.match_id != match_id:
            cfg.match_id = match_id
            if save:
                cfg_path.write_text(cfg.model_dump_json(indent=2) + "\n", encoding="utf-8")
        return cfg

    resolved_id = match_id or infer_match_id_from_folder(match_folder) or match_folder.name
    raw_videos = discover_raw_videos(match_folder)

    if len(raw_videos) == 1 or any("veo" in v.lower() for v in raw_videos):
        veo_files = [v for v in raw_videos if "veo" in v.lower()]
        if veo_files and len(raw_videos) > len(veo_files):
            camera_setup = "hybrid"
            primary = veo_files
            bonus = [v for v in raw_videos if v not in veo_files]
        else:
            camera_setup = "veo"
            primary = raw_videos
            bonus = []
    else:
        camera_setup = "mevo"
        goal_cams = [v for v in raw_videos if "goal" in v.lower()]
        non_goal = [v for v in raw_videos if v not in goal_cams]
        primary = non_goal if non_goal else raw_videos[:1]
        bonus = goal_cams

    cfg = MatchConfig(
        match_id=resolved_id,
        camera_setup=camera_setup,
        primary_videos=primary,
        bonus_angles=bonus,
    )
    if save:
        cfg_path.write_text(cfg.model_dump_json(indent=2) + "\n", encoding="utf-8")
    return cfg


def discover_match_folders(root: Path, max_depth: int = 3) -> list[Path]:
    r"""
    Discovers match folders under NAS_ROOT (e.g. V:\[01] Soccer\2023..2026\YYYY.MM.DD - Toasty FC vs ...).
    Supports BOTH raw/ subfolders AND videos stored directly inside the match folder,
    while skipping Assets/, output/, scratch/, etc.
    """
    if not root.exists():
        return []

    found: list[Path] = []
    root_depth = len(root.resolve().parts)

    def _walk(current: Path) -> None:
        if current.name.lower() in SKIP_DIR_NAMES:
            return
        depth = len(current.resolve().parts) - root_depth
        if depth > max_depth:
            return

        if depth > 0:
            has_raw_sub = (current / "raw").is_dir()
            has_cfg = (current / "match_config.json").exists()
            has_direct_videos = any(
                p.is_file()
                and p.suffix.lower() in VIDEO_EXTENSIONS
                and "_highlights_1080p" not in p.name.lower()
                for p in current.iterdir()
            )
            if has_raw_sub or has_cfg or has_direct_videos:
                found.append(current)
                return  # Don't recurse inside a discovered match folder's raw/ or output/

        try:
            subdirs = sorted(p for p in current.iterdir() if p.is_dir())
        except OSError:
            return
        for sub in subdirs:
            _walk(sub)

    _walk(root)
    return sorted(found, key=lambda p: p.name, reverse=True)
