"""Local FastAPI Review UI server (http://localhost:8765) with NAS browser, background AI analysis, benchmark, and Byte-Range video streaming."""

from __future__ import annotations

import threading
import uuid
from pathlib import Path
from typing import Any, Optional

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import HTMLResponse, StreamingResponse
from pydantic import BaseModel

from .analyzer import analyze_match_folder
from .benchmark import compare_draft_to_ground_truth, format_benchmark_report
from .calibration import CalibrationStore
from .config import (
    PipelineSettings,
    discover_all_videos,
    discover_match_folders,
    discover_raw_videos,
    infer_date_and_opponent_from_folder,
    is_finished_highlight_video,
    load_or_create_match_config,
)
from .fcpxml import export_davinci_fcpxml
from .models import MatchDraft, MatchEvent, aggregate_match_stats
from .renderer import render_highlight_reel
from .sheets_client import SheetsClient


class ApproveRequest(BaseModel):
    dry_run: bool = True
    player_of_the_match: Optional[str] = None


class AddRuleRequest(BaseModel):
    rule: str


class AnalyzeFolderRequest(BaseModel):
    folder_path: str
    match_id: str
    selected_videos: Optional[list[str]] = None
    force: bool = False
    clear_checkpoints: bool = False


def _recompute_and_save(draft: MatchDraft, calibration_dir: Path) -> MatchDraft:
    cal = CalibrationStore(calibration_dir).load()
    t_stats, o_stats, p_stats, warnings = aggregate_match_stats(
        draft.context,
        draft.events,
        confidence_threshold=float(cal.get("confidence_threshold", 0.95)),
    )
    draft.team_stats_toasty = t_stats
    draft.team_stats_opponent = o_stats
    draft.player_stats = p_stats
    draft.warnings = warnings
    draft_path = Path(draft.match_folder) / "draft_review.json"
    draft_path.write_text(draft.model_dump_json(indent=2) + "\n", encoding="utf-8")
    return draft


def create_app(
    settings: Optional[PipelineSettings] = None,
    extra_folders: Optional[list[Path]] = None,
) -> FastAPI:
    cfg = settings or PipelineSettings.load()
    app = FastAPI(title="Toasty FC Film Room — Local Review UI")
    ui_html_path = Path(__file__).parent / "review_ui" / "index.html"
    jobs: dict[str, dict[str, Any]] = {}

    def all_known_folders() -> list[Path]:
        folders: list[Path] = []
        seen: set[str] = set()
        for f in list(extra_folders or []) + (discover_match_folders(cfg.nas_root) if cfg.nas_root.exists() else []):
            key = str(f.resolve())
            if key not in seen:
                seen.add(key)
                folders.append(f)
        return folders

    def find_drafts() -> dict[str, Path]:
        by_id: dict[str, Path] = {}
        for folder in all_known_folders():
            dp = folder / "draft_review.json"
            if dp.exists():
                try:
                    d = MatchDraft.model_validate_json(dp.read_text(encoding="utf-8"))
                    by_id[d.context.match_id] = dp
                except Exception:
                    continue
        return by_id

    def load_draft(match_id: str) -> MatchDraft:
        drafts = find_drafts()
        if match_id not in drafts:
            raise HTTPException(status_code=404, detail=f"No draft_review.json found for {match_id}")
        return MatchDraft.model_validate_json(drafts[match_id].read_text(encoding="utf-8"))

    @app.get("/", response_class=HTMLResponse)
    def index() -> str:
        return ui_html_path.read_text(encoding="utf-8")

    @app.get("/api/nas/folders")
    def list_nas_folders() -> dict[str, Any]:
        r"""Lists every match folder under NAS_ROOT (e.g. V:\[01] Soccer\2023..2026) auto-matched to Sheets."""
        match_rows: list[dict[str, str]] = []
        sheets_error: Optional[str] = None
        try:
            match_rows = SheetsClient(cfg).list_matches_index()
        except Exception as err:
            sheets_error = str(err)

        items = []
        for folder in all_known_folders():
            all_videos = discover_all_videos(folder)
            raw_videos = discover_raw_videos(folder)
            goal_cams = [v for v in raw_videos if "goal" in v.lower()]
            default_selected = [v for v in raw_videos if v not in goal_cams] or raw_videos[:1]

            matched = SheetsClient.match_folder_to_sheet_row(folder, match_rows) if match_rows else None
            date_hint, opp_hint = infer_date_and_opponent_from_folder(folder)
            dp = folder / "draft_review.json"
            draft_status = "not_analyzed"
            draft_match_id = matched["id"] if matched else None
            if dp.exists():
                try:
                    d = MatchDraft.model_validate_json(dp.read_text(encoding="utf-8"))
                    draft_status = d.status
                    draft_match_id = d.context.match_id
                except Exception:
                    pass

            video_items = [
                {
                    "path": v,
                    "selected": v in default_selected,
                    "is_highlight": is_finished_highlight_video(Path(v).name),
                    "is_goal_cam": "goal" in v.lower(),
                }
                for v in all_videos
            ]

            items.append(
                {
                    "folder_name": folder.name,
                    "folder_path": str(folder),
                    "year": folder.parent.name if folder.parent else "",
                    "match_id": draft_match_id,
                    "sheet_opponent": matched.get("opponent") if matched else (opp_hint or ""),
                    "sheet_date": matched.get("date") if matched else (date_hint or ""),
                    "sheet_score": (
                        f"{matched.get('toastyScore', '')}-{matched.get('opponentScore', '')}"
                        if matched and matched.get("toastyScore", "") != ""
                        else ""
                    ),
                    "sheet_stats_status": matched.get("statsStatus", "") if matched else "",
                    "videos": raw_videos,
                    "video_items": video_items,
                    "status": draft_status,
                }
            )

        return {
            "nas_root": str(cfg.nas_root),
            "nas_exists": cfg.nas_root.exists(),
            "sheets_error": sheets_error,
            "folders": items,
        }

    @app.post("/api/nas/analyze")
    def start_nas_analysis(body: AnalyzeFolderRequest) -> dict[str, Any]:
        """Launches unattended AI video analysis on a NAS match folder in a background thread."""
        folder = Path(body.folder_path)
        if not folder.is_dir():
            raise HTTPException(status_code=404, detail=f"Folder not found: {folder}")

        job_id = str(uuid.uuid4())[:8]
        jobs[job_id] = {
            "job_id": job_id,
            "match_id": body.match_id,
            "folder": folder.name,
            "state": "running",
            "message": f"Starting NVENC proxy & Gemini AI analysis for {body.match_id} ({folder.name})...",
            "error": None,
        }

        def _worker() -> None:
            try:
                sheets = SheetsClient(cfg)
                jobs[job_id]["message"] = f"Loading match context for {body.match_id} from Google Sheets..."
                ctx = sheets.load_match_context(body.match_id)
                mcfg = load_or_create_match_config(folder, match_id=body.match_id)
                if body.selected_videos:
                    mcfg.primary_videos = body.selected_videos
                    mcfg.camera_setup = "veo" if len(body.selected_videos) == 1 else "mevo"
                    (folder / "match_config.json").write_text(
                        mcfg.model_dump_json(indent=2) + "\n", encoding="utf-8"
                    )
                jobs[job_id]["message"] = (
                    f"Building NVENC proxies on {cfg.nvme_scratch} & running Gemini video pass "
                    f"(this takes a few minutes — safe to let run)..."
                )

                def _on_progress(msg: str) -> None:
                    jobs[job_id]["message"] = msg

                draft = analyze_match_folder(
                    folder,
                    ctx,
                    cfg,
                    progress_cb=_on_progress,
                    clear_checkpoints=body.clear_checkpoints,
                )
                flagged = sum(1 for e in draft.events if e.needs_review)
                jobs[job_id]["state"] = "done"
                jobs[job_id]["message"] = (
                    f"Done! Detected {len(draft.events)} events ({flagged} flagged for your review)."
                )
            except Exception as err:
                jobs[job_id]["state"] = "error"
                jobs[job_id]["error"] = str(err)
                jobs[job_id]["message"] = f"Analysis failed: {err}"

        threading.Thread(target=_worker, daemon=True).start()
        return jobs[job_id]

    @app.get("/api/jobs/{job_id}")
    def get_job(job_id: str) -> dict[str, Any]:
        if job_id not in jobs:
            raise HTTPException(status_code=404, detail="Job not found")
        return jobs[job_id]

    @app.get("/api/matches")
    def list_matches() -> list[dict[str, Any]]:
        out = []
        for mid, dp in sorted(find_drafts().items()):
            d = MatchDraft.model_validate_json(dp.read_text(encoding="utf-8"))
            flagged = sum(1 for e in d.events if e.needs_review)
            out.append(
                {
                    "match_id": mid,
                    "date": d.context.date,
                    "opponent": d.context.opponent,
                    "score": f"{d.context.toasty_score if d.context.toasty_score is not None else d.team_stats_toasty.goals}-{d.context.opponent_score if d.context.opponent_score is not None else d.team_stats_opponent.goals}",
                    "status": d.status,
                    "events_total": len(d.events),
                    "events_flagged": flagged,
                    "warnings_count": len(d.warnings),
                }
            )
        return out

    @app.get("/api/matches/{match_id}")
    def get_match(match_id: str) -> dict[str, Any]:
        return load_draft(match_id).model_dump()

    @app.get("/api/matches/{match_id}/benchmark")
    def benchmark_match(match_id: str) -> dict[str, Any]:
        draft = load_draft(match_id)
        sheets = SheetsClient(cfg)
        raw = sheets.read_tabs(["Matches", "MatchStats"])
        matches = sheets._rows_to_dicts(raw.get("Matches", []))
        mstats = sheets._rows_to_dicts(raw.get("MatchStats", []))

        gt_match = next((m for m in matches if m.get("id", "").lower() == match_id.lower()), None)
        if not gt_match:
            raise HTTPException(status_code=404, detail=f"Match {match_id} not found in Google Sheets.")
        gt_players = [r for r in mstats if r.get("matchId", "").lower() == match_id.lower()]
        report = compare_draft_to_ground_truth(draft, gt_match, gt_players)
        return {"report": report, "text": format_benchmark_report(report)}

    @app.put("/api/matches/{match_id}/events/{event_id}")
    def update_event(match_id: str, event_id: str, updated: MatchEvent) -> dict[str, Any]:
        draft = load_draft(match_id)
        cal = CalibrationStore(cfg.calibration_dir)
        player_names = {p.player_id: p.name for p in draft.context.attendees}
        if updated.player_id:
            updated.player_name = player_names.get(updated.player_id, updated.player_name)
        else:
            updated.player_name = None
        if updated.assist_player_id:
            updated.assist_player_name = player_names.get(
                updated.assist_player_id, updated.assist_player_name
            )
        else:
            updated.assist_player_name = None

        found = False
        for i, ev in enumerate(draft.events):
            if ev.event_id == event_id:
                for field in ("event_type", "team", "player_id", "assist_player_id", "keep_in_highlight"):
                    old_val = getattr(ev, field)
                    new_val = getattr(updated, field)
                    if old_val != new_val:
                        cal.record_correction(
                            match_id=match_id,
                            event_id=event_id,
                            field=field,
                            ai_value=old_val,
                            human_value=new_val,
                            ai_confidence=ev.confidence,
                            note=updated.notes,
                        )
                draft.events[i] = updated
                found = True
                break
        if not found:
            raise HTTPException(status_code=404, detail=f"Event {event_id} not found")

        return _recompute_and_save(draft, cfg.calibration_dir).model_dump()

    @app.post("/api/matches/{match_id}/events")
    def add_event(match_id: str, event: MatchEvent) -> dict[str, Any]:
        draft = load_draft(match_id)
        if not event.event_id:
            event.event_id = f"{match_id}_e{len(draft.events)+1:03d}"
        event.match_id = match_id
        draft.events.append(event)
        draft.events.sort(key=lambda e: (e.half, e.video_time_sec))
        return _recompute_and_save(draft, cfg.calibration_dir).model_dump()

    @app.delete("/api/matches/{match_id}/events/{event_id}")
    def delete_event(match_id: str, event_id: str) -> dict[str, Any]:
        draft = load_draft(match_id)
        before = len(draft.events)
        draft.events = [e for e in draft.events if e.event_id != event_id]
        if len(draft.events) == before:
            raise HTTPException(status_code=404, detail=f"Event {event_id} not found")
        return _recompute_and_save(draft, cfg.calibration_dir).model_dump()

    @app.post("/api/matches/{match_id}/approve")
    def approve_match(match_id: str, body: ApproveRequest) -> dict[str, Any]:
        draft = load_draft(match_id)
        if body.player_of_the_match is not None:
            draft.context.player_of_the_match = body.player_of_the_match
        if not body.dry_run:
            for ev in draft.events:
                ev.verified = True
            draft.status = "approved"
            draft = _recompute_and_save(draft, cfg.calibration_dir)

        client = SheetsClient(cfg)
        result = client.push_approved_draft(draft, dry_run=body.dry_run)
        return {"draft": draft.model_dump(), "sheets_result": result}

    @app.post("/api/matches/{match_id}/render")
    def render_match(match_id: str) -> dict[str, Any]:
        draft = load_draft(match_id)
        mp4_path, chapters_path = render_highlight_reel(draft, cfg)
        fcpxml_path = export_davinci_fcpxml(draft)
        draft.status = "rendered"
        _recompute_and_save(draft, cfg.calibration_dir)
        return {
            "mp4": str(mp4_path),
            "chapters": str(chapters_path),
            "fcpxml": str(fcpxml_path),
        }

    @app.post("/api/calibration/rules")
    def add_calibration_rule(body: AddRuleRequest) -> dict[str, Any]:
        cal = CalibrationStore(cfg.calibration_dir)
        cal.add_rule(body.rule)
        return cal.load()

    @app.get("/api/video/{match_id}")
    def stream_video(match_id: str, file: str, request: Request) -> StreamingResponse:
        """Streams local PC/NAS video files with HTTP Byte-Range support for instant seeking."""
        draft = load_draft(match_id)
        base = Path(draft.match_folder).resolve()
        target = (base / file).resolve()
        if not str(target).startswith(str(base)) or not target.is_file():
            raise HTTPException(status_code=404, detail="Video file not found")

        file_size = target.stat().st_size
        range_header = request.headers.get("range")
        start = 0
        end = file_size - 1
        status_code = 200
        headers = {
            "Accept-Ranges": "bytes",
            "Content-Type": "video/mp4",
        }

        if range_header and range_header.startswith("bytes="):
            parts = range_header.replace("bytes=", "").split("-")
            start = int(parts[0]) if parts[0] else 0
            end = int(parts[1]) if len(parts) > 1 and parts[1] else min(start + 4 * 1024 * 1024, file_size - 1)
            end = min(end, file_size - 1)
            status_code = 206
            headers["Content-Range"] = f"bytes {start}-{end}/{file_size}"

        length = end - start + 1
        headers["Content-Length"] = str(length)

        def iter_file():
            with target.open("rb") as f:
                f.seek(start)
                remaining = length
                while remaining > 0:
                    chunk = f.read(min(256 * 1024, remaining))
                    if not chunk:
                        break
                    remaining -= len(chunk)
                    yield chunk

        return StreamingResponse(iter_file(), status_code=status_code, headers=headers)

    return app
