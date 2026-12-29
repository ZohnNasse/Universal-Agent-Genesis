#!/usr/bin/env python3
"""Genesis vault enforcement tool (genesis.md 제6장).

LLM을 호출하지 않는 결정론적 도구다. 표준 라이브러리만 쓴다.

    python3 scripts/vault_tool.py detect <vault>           # 폴더 구조 감지, genesis.config.json 제안
    python3 scripts/vault_tool.py index  <vault>           # Regenerate Vault-Index.md
    python3 scripts/vault_tool.py index  <vault> --check   # Check freshness without writing
    python3 scripts/vault_tool.py lint   <vault> [--json]  # lint (1 errors, 2 incomplete)
    python3 scripts/vault_tool.py daily  <vault>           # independent daily validation
    python3 scripts/vault_tool.py health <vault>           # read last result and freshness

<vault> 는 마크다운 볼트 루트(e.g. 로컬로 동기화한 `Second Brain/`)다.
폴더 이름이 기본값(00_Inbox, 03_Resources, Daily/YYYY/MM ...)과 달라도 자동으로 감지한다.
감지가 틀리면 볼트 루트의 genesis.config.json 으로 고정한다(genesis.md 6.7).
"""

from __future__ import annotations

import argparse
import json
import hashlib
import tempfile
import os
import re
import sys
import subprocess
import unicodedata
import storage_profile
from dataclasses import dataclass, asdict, field
from datetime import datetime, timezone
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
SCHEMA_DIR = REPO_ROOT / "schemas"

VAULT_INDEX = "Vault-Index.md"
HEALTH_FILE = "Genesis-Health.md"
HEALTH_MARKER = "<!-- generated: Genesis v1.4 health; do not edit -->"
VERSION = "1.4"
VAULT_CONFIG = "genesis.config.json"
GENERATED_MARKER = "<!-- generated: scripts/vault_tool.py index — do not edit directly -->"
GAS_MARKER_PREFIX = "<!-- generated: scripts/gas/VaultTool.gs"
FALLBACK_MARKER_PREFIX = "<!-- agent-fallback"

ROLES = ["inbox", "projects", "areas", "resources", "archive", "daily"]
DEFAULT_DIRS = {
    "inbox": "00_Inbox", "projects": "01_Projects", "areas": "02_Areas",
    "resources": "03_Resources", "archive": "04_Archive", "daily": "Daily",
}
ROLE_WORDS = {
    "inbox": r"inbox", "projects": r"projects?", "areas": r"areas?",
    "resources": r"resources?", "archive": r"archives?", "daily": r"daily(\s*notes?)?",
}
DAILY_LAYOUTS = ("YYYY/MM", "YYYY-MM", "flat")

CORE_STEMS = {
    "README", "Routing-Table", "Vault-Index", "TaskCodes", "FinishedTasks", "Storage-Profile", "Agent-Registry",
    "Procedure-Learning", "Failure-Prevention-Ledger", "genesis", "index", "Dashboard",
}
SKIP_DIRS = {".git", ".obsidian", ".trash", "node_modules", "_agent-log"}
TEMP_COPY_RE = re.compile(
    r"([-_ ](temp|tmp|new|backup|bak|old|copy)|사본|복사본|중복구버전)$", re.IGNORECASE
)
FOLDER_INDEX_RE = re.compile(r"(-Index|인덱스)$")
WIKILINK_RE = re.compile(r"\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]")
DAILY_FILE_RE = re.compile(r"^(\d{4})-(\d{2})-(\d{2})$")


# ---------------------------------------------------------------- utilities

def load_schema(name: str) -> dict:
    with open(SCHEMA_DIR / name, encoding="utf-8") as f:
        return json.load(f)


def load_config(vault: Path) -> dict:
    cfg = vault / VAULT_CONFIG
    if not cfg.exists():
        return {}
    return json.loads(cfg.read_text(encoding="utf-8"))


def taskcode_profile(vault: Path) -> tuple[str, dict, dict]:
    """(프로필 이름, 프로필, 전체 스키마). 볼트의 genesis.config.json 이 기본 프로필을 덮어쓴다."""
    schema = load_schema("taskcode.json")
    name = load_config(vault).get("taskcode_profile", schema["default_profile"])
    if name not in schema["profiles"]:
        raise ValueError(f"Unknown taskcode_profile '{name}' in {VAULT_CONFIG}; not in schemas/taskcode.json.")
    return name, schema["profiles"][name], schema


def nfc(text: str) -> str:
    # macOS 파일명은 NFD로 올 수 있어 한글 비교 전에 NFC로 맞춘다.
    return unicodedata.normalize("NFC", text)


def normalize_name(stem: str) -> str:
    return re.sub(r"[\s\-_]+", "", nfc(stem)).casefold()


def iter_docs(vault: Path) -> list[Path]:
    docs = []
    def raise_scan_error(error):
        raise error
    for dirpath, dirnames, filenames in os.walk(vault, onerror=raise_scan_error):
        dirnames[:] = sorted(d for d in dirnames if d not in SKIP_DIRS and not d.startswith("."))
        for fn in sorted(filenames):
            if fn.endswith(".md") and not fn.startswith("."):
                path = Path(dirpath) / fn
                if path != vault / HEALTH_FILE:
                    docs.append(path)
    return docs


def rel(vault: Path, path: Path) -> str:
    return nfc(path.relative_to(vault).as_posix())


def read(path: Path) -> str:
    if path.is_symlink():
        raise OSError("Symlink document: not read")
    return path.read_text(encoding="utf-8")


@dataclass
class Finding:
    code: str
    level: str  # "error" | "warning"
    path: str
    message: str


# ------------------------------------------------------------- vault layout

@dataclass
class Layout:
    dirs: dict[str, str] = field(default_factory=lambda: dict(DEFAULT_DIRS))
    daily_layout: str = "YYYY/MM"
    source: dict[str, str] = field(default_factory=dict)  # role -> config|detected|default

    def config_suggestion(self) -> dict:
        return {"dirs": self.dirs, "daily_layout": self.daily_layout}


def detect_role(names: list[str], role: str) -> str | None:
    pattern = re.compile(r"^(\d+[-_. ]*)?" + ROLE_WORDS[role] + r"$", re.IGNORECASE)
    hits = sorted(n for n in names if pattern.match(nfc(n)))
    return hits[0] if hits else None


def detect_daily_layout(daily_dir: Path) -> str:
    if not daily_dir.is_dir():
        return "YYYY/MM"
    children = [c for c in daily_dir.iterdir() if not c.name.startswith(".")]
    if any(c.is_dir() and re.fullmatch(r"\d{4}", c.name) for c in children):
        return "YYYY/MM"
    if any(c.is_dir() and re.fullmatch(r"\d{4}-\d{2}", c.name) for c in children):
        return "YYYY-MM"
    if any(c.is_file() and c.suffix == ".md" for c in children):
        return "flat"
    return "YYYY/MM"


def vault_layout(vault: Path) -> Layout:
    """폴더 역할을 config > 자동 감지 > 기본값 순으로 정한다."""
    cfg = load_config(vault)
    top = sorted(p.name for p in vault.iterdir() if p.is_dir() and not p.name.startswith("."))
    layout = Layout()
    for role in ROLES:
        if role in cfg.get("dirs", {}):
            layout.dirs[role], layout.source[role] = cfg["dirs"][role], "config"
        else:
            hit = detect_role(top, role)
            if hit:
                layout.dirs[role], layout.source[role] = nfc(hit), "detected"
            else:
                layout.source[role] = "default"
    if cfg.get("daily_layout") in DAILY_LAYOUTS:
        layout.daily_layout = cfg["daily_layout"]
        layout.source["daily_layout"] = "config"
    else:
        layout.daily_layout = detect_daily_layout(vault / layout.dirs["daily"])
        layout.source["daily_layout"] = "detected"
    return layout


def resolve_doc(default_rel: str, layout: Layout, rels: set[str], override: str | None) -> str | None:
    """스키마의 기본 경로(03_Resources/...)를 실제 볼트 경로로 바꾼다. 없으면 이름으로 찾는다."""
    if override:
        return override if override in rels else None
    head, _, tail = default_rel.partition("/")
    for role, name in DEFAULT_DIRS.items():
        if head == name:
            candidate = f"{layout.dirs[role]}/{tail}"
            if candidate in rels:
                return candidate
    if default_rel in rels:
        return default_rel
    stem = Path(default_rel).stem
    hits = sorted(r for r in rels if Path(r).stem == stem)
    return hits[0] if len(hits) == 1 else None


def daily_path_ok(rel_path: str, layout: Layout) -> bool:
    daily = layout.dirs["daily"]
    if not rel_path.startswith(daily + "/"):
        return False
    parts = rel_path[:-3].split("/")[len(daily.split("/")):]
    m = DAILY_FILE_RE.match(parts[-1])
    if not m:
        return False
    try:
        datetime.strptime(parts[-1], "%Y-%m-%d")
    except ValueError:
        return False
    y, mo = m.group(1), m.group(2)
    if layout.daily_layout == "YYYY/MM":
        return parts[:-1] == [y, mo]
    if layout.daily_layout == "YYYY-MM":
        return parts[:-1] == [f"{y}-{mo}"]
    return parts[:-1] == []


def daily_rule(layout: Layout) -> str:
    d = layout.dirs["daily"]
    return {"YYYY/MM": f"{d}/YYYY/MM/YYYY-MM-DD", "YYYY-MM": f"{d}/YYYY-MM/YYYY-MM-DD",
            "flat": f"{d}/YYYY-MM-DD"}[layout.daily_layout]


# -------------------------------------------------------------------- index

def build_index(vault: Path, layout: Layout | None = None) -> str:
    """Vault-Index 본문을 만든다. 같은 볼트에 대해 항상 같은 결과를 낸다(타임스탬프 없음)."""
    layout = layout or vault_layout(vault)
    docs = [d for d in iter_docs(vault) if rel(vault, d) != VAULT_INDEX and not rel(vault, d).startswith(layout.dirs["resources"] + "/TaskRegistry/") and not rel(vault, d).startswith(layout.dirs["resources"] + "/FollowUps/")]
    groups: dict[str, list[str]] = {}
    for d in docs:
        r = rel(vault, d)
        top = r.split("/", 1)[0] if "/" in r else "Root"
        groups.setdefault(top, []).append(r[:-3])

    para = [layout.dirs[role] for role in ROLES]
    order = [g for g in para if g in groups]
    order += sorted(g for g in groups if g not in para and g != "Root")
    if "Root" in groups:
        order.append("Root")

    lines = [
        GENERATED_MARKER,
        "# Vault Index",
        "",
        f"- Total documents: {len(docs)}",
        "- This index is generated. Edit the source documents and rerun `index`.",
        "",
    ]
    for g in order:
        items = sorted(groups[g])
        lines.append(f"## {g} ({len(items)})")
        lines.append("")
        if g == layout.dirs["daily"]:
            folders: dict[str, list[str]] = {}
            for it in items:
                parts = it.split("/")
                folders.setdefault("/".join(parts[:-1]), []).append(parts[-1])
            for key in sorted(folders, reverse=True):
                names = sorted(folders[key])
                lines.append(f"- {key} ({names[0]} ~ {names[-1]}, {len(names)} notes)")
        else:
            for it in items:
                lines.append(f"- [[{it}]]")
        lines.append("")
    return "\n".join(lines).rstrip() + "\n"


def cmd_index(vault: Path, check: bool) -> int:
    expected = build_index(vault)
    target = vault / VAULT_INDEX
    current = read(target) if target.exists() else None
    if check:
        if current == expected:
            print("Vault-Index is current")
            return 0
        print("Vault-Index is stale. Rerun `index`.")
        return 1
    if current != expected:
        target.write_text(expected, encoding="utf-8")
        print(f"Vault-Index regenerated: {target}")
    else:
        print("Vault-Index unchanged")
    return 0


def cmd_detect(vault: Path) -> int:
    layout = vault_layout(vault)
    print(json.dumps({"layout": layout.config_suggestion(), "source": layout.source},
                     ensure_ascii=False, indent=2))
    print(f"\nIf detection is incorrect, edit the layout above and put it in {vault / VAULT_CONFIG}.")
    return 0


# --------------------------------------------------------------------- lint

def parse_ledger(text: str, done_marker: str) -> list[tuple[str, bool]]:
    """원장 표의 첫 열에서 (코드, 완료여부)를 뽑는다. 머리글·구분 행은 건너뛴다."""
    rows = []
    for line in text.splitlines():
        s = line.strip()
        if not s.startswith("|"):
            continue
        cell = s.strip("|").split("|", 1)[0].strip()
        cell = cell.replace("*", "").replace("\\", "").strip()
        if not cell or set(cell) <= set(":- ") or cell.lower() == "code":
            continue
        done = cell.startswith(done_marker)
        code = cell.replace(done_marker, "").strip()
        if code:
            rows.append((code, done))
    return rows


def lint(vault: Path, audit: dict | None = None) -> list[Finding]:
    findings: list[Finding] = []
    add = lambda c, lv, p, m: findings.append(Finding(c, lv, p, m))  # noqa: E731

    cfg = load_config(vault)
    layout = vault_layout(vault)
    daily_dir = layout.dirs["daily"]
    docs = iter_docs(vault)
    by_rel = {rel(vault, d): d for d in docs}
    rels = set(by_rel)
    texts = {}
    unread = []
    for r, p in by_rel.items():
        try:
            texts[r] = read(p)
        except (OSError, UnicodeError):
            unread.append(r)
            add("READ_INCOMPLETE", "warning", r, "Document could not be read; dependent checks are incomplete.")
    if audit is not None:
        audit.update(expected=len(docs) - int(VAULT_INDEX in by_rel),
                     read=sum(r != VAULT_INDEX for r in texts),
                     incomplete=bool(unread) or len(docs) != len(by_rel),
                     manifest={r[:-3]: hashlib.sha256(t.encode("utf-8")).hexdigest()
                               for r, t in texts.items() if r != VAULT_INDEX})
    if len(docs) != len(by_rel):
        add("READ_INCOMPLETE", "warning", "(vault)", "Ambiguous normalized paths; scan not complete.")
    scan_complete = not unread and len(docs) == len(by_rel)
    profile_path="Storage-Profile.md"
    if profile_path in texts:
        try:
            profile=json.loads(texts[profile_path])
            for issue in storage_profile.validate(profile, layout.dirs, layout.daily_layout):
                add("STORAGE_PROFILE", "error", profile_path, issue)
        except (ValueError, TypeError):
            add("STORAGE_PROFILE", "error", profile_path, "Profile is not valid SA-1 JSON")
    elif cfg.get("storage_profile_required") and profile_path not in rels:
        add("STORAGE_PROFILE", "error", profile_path, "Required storage profile is absent")
    agent_path="Agent-Registry.md"
    if cfg.get("agent_registry_required") or agent_path in rels or any(re.match(r"A[0-9]+--",Path(r).stem) for r in rels):
        try:
            marked={r[:-3]:t for r,t in texts.items() if re.match(r"A[0-9]+--",Path(r).stem) or t.startswith("<!-- genesis-agent: ")}
            writer=json.loads(texts[profile_path]).get("writer",{}).get("id") if profile_path in texts else None
            result=subprocess.run(["node",str(REPO_ROOT/"scripts"/"task_registry_cli.js"),"agents-check",str(vault),layout.dirs["resources"]],input=json.dumps({"paths":list(marked),"texts":marked,"writer":writer}),capture_output=True,text=True,timeout=60)
            data=json.loads(result.stdout)
            for issue in data["issues"]:add(issue["code"],"error",issue["path"],issue["message"])
        except (OSError,ValueError,KeyError,TypeError,AttributeError,subprocess.SubprocessError):
            add("READ_INCOMPLETE","warning",agent_path,"Agent registry validator unavailable")
            if audit is not None:audit["incomplete"]=True
    fp_prefix=layout.dirs["resources"]+"/FollowUps/"
    fp_present=any(r.startswith(fp_prefix) for r in rels)
    if profile_path in texts and fp_prefix+"Planner-Header.md" in texts:
        try:
            if json.loads(texts[profile_path]).get("writer",{}).get("id")!=json.loads(texts[fp_prefix+"Planner-Header.md"]).get("writer"):
                add("FP_CONFIG","error",fp_prefix,"Follow-up writer differs from storage profile")
        except (ValueError,TypeError,AttributeError):
            pass

    if fp_present and not cfg.get("followup_enabled"):
        add("FP_CONFIG","error",fp_prefix,"Follow-up ledger exists but configuration disabled")
    if cfg.get("followup_enabled") and scan_complete:
        try:
            result=subprocess.run(["node",str(REPO_ROOT/"scripts"/"followup_cli.js"),"check",str(vault),layout.dirs["resources"]],capture_output=True,text=True,timeout=240)
            fp=json.loads(result.stdout)
            if result.returncode==2 or "error" in fp:raise ValueError("Planner unreadable")
            for issue in fp["issues"]:add(issue["code"],"error",fp_prefix,issue["message"])
        except (OSError,ValueError,KeyError,TypeError,subprocess.SubprocessError):
            add("READ_INCOMPLETE","warning",fp_prefix,"Follow-up validator unavailable")
            if audit is not None:audit["incomplete"]=True
    registry_prefix = layout.dirs["resources"] + "/TaskRegistry/"
    if profile_path in texts and registry_prefix+"Registry-Header.md" in texts:
        try:
            prof=json.loads(texts[profile_path]);head=json.loads(texts[registry_prefix+"Registry-Header.md"])
            if prof.get("writer",{}).get("id")!=head.get("writer"):
                add("STORAGE_PROFILE","error",profile_path,"Storage profile and TaskRegistry writer differ")
        except (ValueError,TypeError,AttributeError):
            pass  # invalid profile/header separately reported
    registry_present = any(r.startswith(registry_prefix) for r in rels)
    permanent = cfg.get("task_registry", {}).get("mode") == "permanent"
    registry_tasks = None
    if registry_present and not permanent:
        add("TASK_CONFIG", "error", registry_prefix, "Registry present but permanent mode not enabled")
    if permanent and not unread and len(docs) == len(by_rel):
        try:
            result = subprocess.run(["node", str(REPO_ROOT/"scripts"/"task_registry_cli.js"), "lint-data", str(vault), layout.dirs["resources"]], capture_output=True, text=True, timeout=240)
            data = json.loads(result.stdout)
            if result.returncode == 2 or "error" in data:
                raise ValueError("Registry could not be read")
            for issue in data["issues"]:
                add(issue["code"], "error", registry_prefix, issue["message"])
            registry_tasks = {t["code"]: t["state"] for t in data["tasks"]} if data.get("valid") else None
        except (OSError, ValueError, subprocess.SubprocessError, KeyError, TypeError):
            add("READ_INCOMPLETE", "warning", registry_prefix, "Registry validator unavailable or incomplete (Node.js required)")
            if audit is not None:
                audit["incomplete"] = True
    by_rel = {r: p for r, p in by_rel.items() if not r.startswith(registry_prefix) and not r.startswith(fp_prefix)}
    rels = set(by_rel)
    texts = {r:t for r,t in texts.items() if r in rels}
    stems: dict[str, list[str]] = {}
    for r in by_rel:
        stems.setdefault(nfc(Path(r).stem), []).append(r)
    rel_no_ext = {r[:-3] for r in by_rel}

    # DUP_NAME / TEMP_COPY
    norm: dict[str, list[str]] = {}
    for r in by_rel:
        norm.setdefault(normalize_name(Path(r).stem), []).append(r)
    for paths in norm.values():
        if len(paths) > 1:
            for p in paths:
                others = ", ".join(x for x in paths if x != p)
                add("DUP_NAME", "error", p, f"Duplicate document name: {others}")
    for r in by_rel:
        if TEMP_COPY_RE.search(nfc(Path(r).stem)):
            add("TEMP_COPY", "warning", r, "Temporary copy name. Merge into the canonical document and remove only after user approval.")

    # BROKEN_LINK + incoming references
    incoming: dict[str, int] = {r: 0 for r in by_rel}
    for r, text in texts.items():
        for raw in WIKILINK_RE.findall(text):
            target = nfc(raw.strip())
            if target.endswith(".md"):
                target = target[:-3]
            hits = stems.get(Path(target).name, []) if "/" not in target else (
                [target + ".md"] if target in rel_no_ext else [])
            if not hits:
                add("BROKEN_LINK", "error", r, f"[[{raw.strip()}]] has no target document.")
            for h in hits:
                if h != r and r != VAULT_INDEX:
                    incoming[h] += 1

    # FOLDER_INDEX_MISSING (+ index mentions count as references)
    for r, text in texts.items():
        stem = nfc(Path(r).stem)
        # 하위 폴더의 인덱스만 폴더 인덱스로 본다(e.g. 00_Inbox/읽을거리/읽을거리-Index).
        # 02_Areas/키워드-인덱스 같은 최상위 폴더의 주제 인덱스는 전체 목록 의무가 없다.
        if not FOLDER_INDEX_RE.search(stem) or len(Path(r).parts) < 3:
            continue
        prefix = Path(r).parent.as_posix() + "/"
        for other in by_rel:
            if other == r or not other.startswith(prefix):
                continue
            if nfc(Path(other).stem) in text:
                incoming[other] += 1
            else:
                add("FOLDER_INDEX_MISSING", "error", other, f"Document is missing from folder index {r}.")

    # ORPHAN
    for r, n in incoming.items() if scan_complete else []:
        stem = nfc(Path(r).stem)
        if n or r.startswith(daily_dir + "/") or stem in CORE_STEMS or FOLDER_INDEX_RE.search(stem):
            continue
        if r.startswith("proposals/"):
            continue
        add("ORPHAN", "warning", r, "No wikilink or index points to this document.")

    # DAILY_PATH
    daily_files = []
    for r in by_rel:
        if not r.startswith(daily_dir + "/"):
            continue
        if daily_path_ok(r, layout):
            daily_files.append(r)
        else:
            add("DAILY_PATH", "error", r, f"Expected path {daily_rule(layout)}(no weekday or copy suffix; date must match folder).")

    if not permanent:
        # TaskCodes
        try:
            _, profile, tc = taskcode_profile(vault)
        except ValueError as e:
            add("CONFIG", "error", VAULT_CONFIG, str(e))
            profile, tc = None, load_schema("taskcode.json")
        code_re = re.compile(profile["pattern"]) if profile else None
        search_re = re.compile(profile["search_pattern"]) if profile else None
        done_marker = tc["done_marker"]
        ledger_cfg = cfg.get("ledgers", {})
        open_path = resolve_doc(tc["ledgers"]["open"], layout, rels, ledger_cfg.get("open"))
        fin_path = resolve_doc(tc["ledgers"]["finished"], layout, rels, ledger_cfg.get("finished"))
        ledger_codes: dict[str, list[tuple[str, bool]]] = {}
        for path in (open_path, fin_path):
            if not path or path not in texts:
                continue
            for code, done in parse_ledger(texts[path], done_marker):
                ledger_codes.setdefault(code, []).append((path, done))
                if code_re and not code_re.match(code):
                    add("TASKCODE_FORMAT", "error", path, f"Invalid code format: {code} (e.g. {profile['example']})")
        for code, places in ledger_codes.items():
            if len(places) > 1 and not (len(places) == 2 and open_path != fin_path and (open_path, True) in places and any(p == fin_path for p, _ in places)):
                add("TASKCODE_DUP", "error", places[0][0], f"Duplicate code: {code}")
        if open_path in texts and (fin_path is None or fin_path in texts) and search_re:
            known = set(ledger_codes)
            for r in daily_files:
                if r not in texts:
                    continue
                for code in sorted(set(search_re.findall(texts[r]))):
                    if code not in known:
                        add("TASKCODE_UNREGISTERED", "error", r, f"Code not in ledger: {code}")
            if daily_files and max(daily_files, key=lambda p: Path(p).stem) in texts:
                latest = max(daily_files, key=lambda p: Path(p).stem)
                latest_text = texts[latest]
                for code, places in ledger_codes.items():
                    is_open = any(p == open_path and not d for p, d in places)
                    finished = any(p == fin_path for p, _ in places)
                    if is_open and not finished and code not in latest_text:
                        add("ROLLOVER_MISSING", "warning", latest,
                            f"Open ledger code absent from latest Daily note: {code}")

    elif registry_tasks is not None:
        for r in daily_files:
            if r not in texts:
                continue
            for code in set(re.findall(r"\b(?:[A-Z]{4}-[0-9]{8}-A(?:0[1-9]|[1-9][0-9]+)|[A-Z]-[0-9]{8}-[A-Za-z0-9]{3}|[A-Z][A-Za-z0-9]{3}-X[A-Z]{2}[0-9]{2})\b", texts[r])):
                if code not in registry_tasks:
                    add("TASKCODE_UNREGISTERED", "error", r, f"Unregistered code: {code}")
        if daily_files:
            latest = max(daily_files, key=lambda p: Path(p).stem)
            if latest in texts:
                for code, status in registry_tasks.items():
                    if status == "OPEN" and code not in texts[latest]:
                        add("ROLLOVER_MISSING", "warning", latest, f"Open task absent: {code}")

    # PROCEDURE_FIELDS
    pb = load_schema("procedure-block.json")
    proc_path = resolve_doc(pb["file"], layout, rels, cfg.get("procedure_file"))
    if proc_path in texts:
        blocks = re.split(r"(?m)^(?=" + re.escape(pb["block_heading_prefix"]) + ")", texts[proc_path])
        for block in blocks:
            if not block.startswith(pb["block_heading_prefix"]):
                continue
            title = block.splitlines()[0][len(pb["block_heading_prefix"]):].strip()
            for fld in pb["required_fields"]:
                if not re.search(r"(?m)^\s*-\s*" + re.escape(fld) + r"\s*:\s*\S", block):
                    add("PROCEDURE_FIELDS", "error", proc_path,
                        f"Trigger '{title}' block is missing field '{fld}'.")

    # INDEX_STALE / INDEX_FALLBACK
    target = vault / VAULT_INDEX
    if not target.exists():
        add("INDEX_STALE", "error", VAULT_INDEX, "Vault-Index is missing. Run `index`.")
    elif VAULT_INDEX in texts:
        current = texts[VAULT_INDEX]
        if current.startswith(GAS_MARKER_PREFIX):
            pass  # 구글 드라이브의 VaultTool.gs 가 관리하는 인덱스. 최신 여부는 그쪽 runLint 가 본다.
        elif current.startswith(FALLBACK_MARKER_PREFIX):
            add("INDEX_FALLBACK", "warning", VAULT_INDEX,
                "Agent fallback index (6.1.1). Run `index` to replace it.")
        elif not current.startswith(GENERATED_MARKER):
            add("INDEX_STALE", "error", VAULT_INDEX, "Missing generated marker; appears to be a manually edited index.")
        elif current != build_index(vault, layout):
            add("INDEX_STALE", "error", VAULT_INDEX, "Index differs from actual file list. Rerun `index`.")

    findings.sort(key=lambda f: (f.level != "error", f.code, f.path, f.message))
    return findings


def cmd_lint(vault: Path, as_json: bool) -> int:
    findings = lint(vault)
    errors = sum(f.level == "error" for f in findings)
    warnings = len(findings) - errors
    if as_json:
        print(json.dumps({"errors": errors, "warnings": warnings,
                          "findings": [asdict(f) for f in findings]},
                         ensure_ascii=False, indent=2))
    else:
        for f in findings:
            mark = "E" if f.level == "error" else "W"
            print(f"[{mark}] {f.code:<22} {f.path}: {f.message}")
        print(f"\n{errors} errors, {warnings} warnings")
    return 2 if any(f.code == "READ_INCOMPLETE" for f in findings) else (1 if errors else 0)


def utc_now():
    return datetime.now(timezone.utc).isoformat()


def write_atomic(path: Path, text: str):
    """Replace generated state atomically; the temp name is excluded from scans."""
    with tempfile.NamedTemporaryFile("w", encoding="utf-8", dir=path.parent,
                                     prefix=".genesis-", delete=False) as f:
        tmp = Path(f.name)
        try:
            f.write(text)
            f.flush()
            os.fsync(f.fileno())
        except BaseException:
            tmp.unlink(missing_ok=True)
            raise
    try:
        os.replace(tmp, path)
    finally:
        tmp.unlink(missing_ok=True)


def load_health(vault: Path) -> dict:
    path = vault / HEALTH_FILE
    if path.is_symlink():
        raise ValueError("Genesis-Health is a symlink; refusing overwrite.")
    if not path.exists():
        return {}
    text = read(path)
    if not text.startswith(HEALTH_MARKER + "\n"):
        raise ValueError("Genesis-Health exists without the generated marker; refusing overwrite.")
    state = json.loads(text.split("\n", 1)[1])
    if not isinstance(state, dict) or not isinstance(state.get("last_complete_manifest", {}), dict):
        raise ValueError("Invalid generated health state")
    return state


def save_health(vault: Path, state: dict):
    write_atomic(vault / HEALTH_FILE, HEALTH_MARKER + "\n" +
                 json.dumps(state, ensure_ascii=False, indent=2, sort_keys=True) + "\n")


def daily_job(vault: Path) -> int:
    # OS lock is released even after a crash. The persistent lock file is not a document.
    lock_path = vault / ".genesis-daily.lock"
    if lock_path.is_symlink():
        raise ValueError("Genesis lock is a symlink")
    with lock_path.open("a+b") as lock:
        try:
            if os.name == "nt":
                import msvcrt
                if lock.tell() == 0:
                    lock.write(b"0")
                    lock.flush()
                lock.seek(0)
                msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl
                fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError:
            print("Genesis daily job already running", file=sys.stderr)
            return 2
        previous = load_health(vault)
        baseline = previous.get("last_complete_manifest", {})
        state = {"version": VERSION, "status": "RUNNING", "started_at": utc_now(),
                 "last_complete_at": previous.get("last_complete_at"),
                 "last_complete_manifest": baseline, "index_status": "NOT_RUN",
                 "required_task_ledgers": previous.get("required_task_ledgers", []), "registry_required": previous.get("registry_required", False), "followup_required": previous.get("followup_required",False)}
        save_health(vault, state)
        audit = {}
        try:
            findings = lint(vault, audit)
            incomplete = audit["incomplete"]
            manifest = audit["manifest"]
            if not incomplete:
                current_paths = {rel(vault, d)[:-3] for d in iter_docs(vault)
                                 if rel(vault, d) != VAULT_INDEX}
                if current_paths != set(manifest):
                    incomplete = True
                    findings.append(Finding("READ_INCOMPLETE", "warning", "(vault)", "Document list changed during the scan; retry."))
            if not incomplete:
                for required in ("genesis", "Routing-Table"):
                    if required not in manifest:
                        findings.append(Finding("CORE_MISSING", "error", required, "Required seed or router is absent."))
            if not incomplete:
                cfg=load_config(vault); layout=vault_layout(vault)
                enabled=cfg.get("task_registry", {}).get("mode")=="permanent"
                if enabled:
                    state["registry_required"]=True
                if cfg.get("followup_enabled"):
                    state["followup_required"]=True
                if state["followup_required"] and not cfg.get("followup_enabled"):
                    findings.append(Finding("FP_CONFIG","error","FollowUps","Previously enabled planner config absent"))

                if state["registry_required"] and not enabled:
                    findings.append(Finding("TASK_CONFIG","error","TaskRegistry","Previously enabled permanent mode is missing"))
                if not state["registry_required"]:
                    lc=cfg.get("ledgers",{}); rels={p+".md" for p in manifest}
                    schema=load_schema("taskcode.json")
                    resolved=[resolve_doc(schema["ledgers"][k],layout,rels,lc.get(k)) for k in ("open","finished")]
                    prior=state["required_task_ledgers"]
                    if any(resolved) or lc or prior:
                        required=[(resolved[i] or (prior[i] if len(prior)>i else None) or lc.get(k) or layout.dirs["resources"]+"/"+name+".md") for i,(k,name) in enumerate((("open","TaskCodes"),("finished","FinishedTasks")))]
                        state["required_task_ledgers"]=required
                        for p in required:
                            if p not in rels:
                                findings.append(Finding("CORE_MISSING","error",p,"Required legacy task ledger absent"))
            state.update(documents_expected=audit["expected"], documents_read=audit["read"])
            if not incomplete:
                if state["registry_required"]:
                    prefix=vault_layout(vault).dirs["resources"]+"/TaskRegistry/"
                    manifest={p:h for p,h in manifest.items() if not p.startswith(prefix)}
                if state["followup_required"]:
                    prefix=vault_layout(vault).dirs["resources"]+"/FollowUps/"
                    manifest={p:h for p,h in manifest.items() if not p.startswith(prefix)}
                removed = sorted(set(baseline) - set(manifest))
                changed = sorted(k for k in baseline.keys() & manifest.keys() if baseline[k] != manifest[k])
                added = sorted(set(manifest) - set(baseline))
                for path in removed:
                    findings.append(Finding("DOCUMENT_REMOVED", "warning", path, "Previously scanned document is absent; may have been moved or deleted."))
                state["changes"] = {"added": added, "changed": changed, "removed": removed}
                state.update(errors=sum(f.level == "error" for f in findings),
                             warnings=sum(f.level == "warning" for f in findings),
                             findings=[asdict(f) for f in findings])
                expected = build_index(vault)
                target = vault / VAULT_INDEX
                current = read(target) if target.exists() else None
                if current != expected:
                    write_atomic(target, expected)
                    state["index_status"] = "REGENERATED"
                else:
                    state["index_status"] = "UNCHANGED"
                state.update(last_complete_manifest=manifest, last_complete_at=utc_now())
            else:
                state["index_status"] = "SKIPPED_INCOMPLETE"
            state.update(status="INCOMPLETE" if incomplete else ("FINDINGS" if findings else "PASS"),
                         errors=sum(f.level == "error" for f in findings),
                         warnings=sum(f.level == "warning" for f in findings),
                         findings=[asdict(f) for f in findings])
        except Exception as exc:
            # Do not persist raw provider/OS exception text or a false green result.
            state.update(status="FAILED", failure_type=type(exc).__name__)
        state["finished_at"] = utc_now()
        save_health(vault, state)
        print(json.dumps({k: v for k, v in state.items() if k != "last_complete_manifest"},
                         ensure_ascii=False, indent=2))
        return 2 if state["status"] in ("INCOMPLETE", "FAILED") else (1 if state["status"] == "FINDINGS" else 0)


def cmd_health(vault: Path, max_age_hours: float) -> int:
    try:
        state = load_health(vault)
        stamp = state.get("finished_at", state.get("started_at"))
        age = (datetime.now(timezone.utc) - datetime.fromisoformat(stamp)).total_seconds() / 3600
        if state.get("version") != VERSION or age < 0 or age > max_age_hours:
            status = "STALE"
        else:
            status = state.get("status", "UNKNOWN")
    except (OSError, ValueError, TypeError, KeyError, AttributeError):
        state, status = {}, "UNKNOWN"
    print(json.dumps({"health": status, **{k: v for k, v in state.items()
                     if k not in ("last_complete_manifest", "status")}}, ensure_ascii=False, indent=2))
    return 0 if status == "PASS" else (1 if status == "FINDINGS" else 2)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    p_detect = sub.add_parser("detect", help="Detect layout and suggest genesis.config.json")
    p_detect.add_argument("vault", type=Path)
    p_index = sub.add_parser("index", help="Regenerate Vault-Index.md")
    p_index.add_argument("vault", type=Path)
    p_index.add_argument("--check", action="store_true", help="Check freshness without writing")
    p_lint = sub.add_parser("lint", help="Lint vault")
    p_lint.add_argument("vault", type=Path)
    p_lint.add_argument("--json", action="store_true")
    p_daily = sub.add_parser("daily", help="Run independent lint, index maintenance and persist health")
    p_daily.add_argument("vault", type=Path)
    p_health = sub.add_parser("health", help="Read persisted health and check its age")
    p_health.add_argument("vault", type=Path)
    p_health.add_argument("--max-age-hours", type=float, default=30)
    p_task = sub.add_parser("task", help="Permanent task registry (Node.js required)")
    p_task.add_argument("vault", type=Path)
    p_task.add_argument("operation", choices=("init","write","query","check","rebuild","migration-plan","migrate","rollover","agents-init","agents-write","agents-list","agents-check"))
    p_task.add_argument("request", nargs="?")
    p_fp=sub.add_parser("followup",help="Follow-up planner control plane (Node.js required)")
    p_fp.add_argument("vault",type=Path)
    p_fp.add_argument("operation",choices=("init","write","query","check"))
    p_fp.add_argument("request",nargs="?")
    args = ap.parse_args(argv)

    vault = args.vault.resolve()
    if not vault.is_dir():
        print(f"Vault folder not found: {vault}", file=sys.stderr)
        return 2
    if args.cmd == "followup":
        command=["node",str(REPO_ROOT/"scripts"/"followup_cli.js"),args.operation,str(vault),vault_layout(vault).dirs["resources"]]
        if args.request is not None:command.append(args.request)
        try:return subprocess.run(command).returncode
        except OSError:
            print("Node.js required for follow-up planner",file=sys.stderr);return 2
    if args.cmd == "task":
        command=["node",str(REPO_ROOT/"scripts"/"task_registry_cli.js"),args.operation,str(vault),vault_layout(vault).dirs["resources"]]
        if args.operation == "rollover":
            request=json.loads(args.request) if args.request is not None else json.load(sys.stdin)
            layout=vault_layout(vault);request["daily_dir"]=layout.dirs["daily"];request["daily_layout"]=layout.daily_layout
            command.append(json.dumps(request,ensure_ascii=False))
        elif args.request is not None: command.append(args.request)
        try: return subprocess.run(command).returncode
        except OSError:
            print("Node.js required for permanent registry",file=sys.stderr);return 2
    if args.cmd == "detect":
        return cmd_detect(vault)
    if args.cmd == "index":
        return cmd_index(vault, args.check)
    if args.cmd == "daily":
        try:
            return daily_job(vault)
        except (OSError, ValueError) as exc:
            print("Genesis daily health unavailable: " + type(exc).__name__, file=sys.stderr)
            return 2
    if args.cmd == "health":
        return cmd_health(vault, args.max_age_hours)
    return cmd_lint(vault, args.json)


if __name__ == "__main__":
    sys.exit(main())
