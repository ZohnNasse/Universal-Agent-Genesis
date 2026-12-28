#!/usr/bin/env python3
"""Genesis vault enforcement tool (genesis.md 제6장).

LLM을 호출하지 않는 결정론적 도구다. 표준 라이브러리만 쓴다.

    python3 scripts/vault_tool.py detect <vault>           # 폴더 구조 감지, genesis.config.json 제안
    python3 scripts/vault_tool.py index  <vault>           # Regenerate Vault-Index.md
    python3 scripts/vault_tool.py index  <vault> --check   # Check freshness without writing
    python3 scripts/vault_tool.py lint   <vault> [--json]  # 린트 (오류 시 종료 코드 1)

<vault> 는 마크다운 볼트 루트(e.g. 로컬로 동기화한 `Second Brain/`)다.
폴더 이름이 기본값(00_Inbox, 03_Resources, Daily/YYYY/MM ...)과 달라도 자동으로 감지한다.
감지가 틀리면 볼트 루트의 genesis.config.json 으로 고정한다(genesis.md 6.7).
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
import unicodedata
from dataclasses import dataclass, asdict, field
from datetime import datetime
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
SCHEMA_DIR = REPO_ROOT / "schemas"

VAULT_INDEX = "Vault-Index.md"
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
    "README", "Routing-Table", "Vault-Index", "TaskCodes", "FinishedTasks",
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
    for dirpath, dirnames, filenames in os.walk(vault):
        dirnames[:] = sorted(d for d in dirnames if d not in SKIP_DIRS and not d.startswith("."))
        for fn in sorted(filenames):
            if fn.endswith(".md") and not fn.startswith("."):
                docs.append(Path(dirpath) / fn)
    return docs


def rel(vault: Path, path: Path) -> str:
    return nfc(path.relative_to(vault).as_posix())


def read(path: Path) -> str:
    return path.read_text(encoding="utf-8", errors="replace")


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
    docs = [d for d in iter_docs(vault) if rel(vault, d) != VAULT_INDEX]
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


def lint(vault: Path) -> list[Finding]:
    findings: list[Finding] = []
    add = lambda c, lv, p, m: findings.append(Finding(c, lv, p, m))  # noqa: E731

    cfg = load_config(vault)
    layout = vault_layout(vault)
    daily_dir = layout.dirs["daily"]
    docs = iter_docs(vault)
    by_rel = {rel(vault, d): d for d in docs}
    rels = set(by_rel)
    texts = {r: read(p) for r, p in by_rel.items()}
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
    for r, n in incoming.items():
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
        if not path:
            continue
        for code, done in parse_ledger(texts[path], done_marker):
            ledger_codes.setdefault(code, []).append((path, done))
            if code_re and not code_re.match(code):
                add("TASKCODE_FORMAT", "error", path, f"Invalid code format: {code} (e.g. {profile['example']})")
    for code, places in ledger_codes.items():
        if len(places) > 1 and len({p for p, _ in places}) == 1:
            add("TASKCODE_DUP", "error", places[0][0], f"Duplicate code: {code}")
    if open_path and search_re:
        known = set(ledger_codes)
        for r in daily_files:
            for code in sorted(set(search_re.findall(texts[r]))):
                if code not in known:
                    add("TASKCODE_UNREGISTERED", "error", r, f"Code not in ledger: {code}")
        if daily_files:
            latest = max(daily_files, key=lambda p: Path(p).stem)
            latest_text = texts[latest]
            for code, places in ledger_codes.items():
                is_open = any(p == open_path and not d for p, d in places)
                finished = any(p == fin_path for p, _ in places)
                if is_open and not finished and code not in latest_text:
                    add("ROLLOVER_MISSING", "warning", latest,
                        f"Open ledger code absent from latest Daily note: {code}")

    # PROCEDURE_FIELDS
    pb = load_schema("procedure-block.json")
    proc_path = resolve_doc(pb["file"], layout, rels, cfg.get("procedure_file"))
    if proc_path:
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
    else:
        current = read(target)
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
    return 1 if errors else 0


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
    args = ap.parse_args(argv)

    vault = args.vault.resolve()
    if not vault.is_dir():
        print(f"Vault folder not found: {vault}", file=sys.stderr)
        return 2
    if args.cmd == "detect":
        return cmd_detect(vault)
    if args.cmd == "index":
        return cmd_index(vault, args.check)
    return cmd_lint(vault, args.json)


if __name__ == "__main__":
    sys.exit(main())
