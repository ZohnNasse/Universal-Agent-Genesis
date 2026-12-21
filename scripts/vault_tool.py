#!/usr/bin/env python3
"""Genesis vault enforcement tool (genesis.md 제6장).

LLM을 호출하지 않는 결정론적 도구다. 표준 라이브러리만 쓴다.

    python3 scripts/vault_tool.py index <vault>            # Vault-Index.md 재생성
    python3 scripts/vault_tool.py index <vault> --check    # 쓰지 않고 최신인지만 확인
    python3 scripts/vault_tool.py lint  <vault> [--json]   # 린트 (오류 시 종료 코드 1)

<vault> 는 마크다운 볼트 루트(예: 로컬로 동기화한 `Second Brain/`)다.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
import unicodedata
from dataclasses import dataclass, asdict
from datetime import datetime
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
SCHEMA_DIR = REPO_ROOT / "schemas"

VAULT_INDEX = "Vault-Index.md"
VAULT_CONFIG = "genesis.config.json"
GENERATED_MARKER = "<!-- generated: scripts/vault_tool.py index — 직접 수정 금지 -->"
GAS_MARKER_PREFIX = "<!-- generated: scripts/gas/VaultTool.gs"

PARA_ORDER = ["00_Inbox", "01_Projects", "02_Areas", "03_Resources", "04_Archive", "Daily"]
CORE_STEMS = {
    "README", "Routing-Table", "Vault-Index", "TaskCodes", "FinishedTasks",
    "절차-학습", "실패-회피-원장", "genesis", "index", "Dashboard",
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


def taskcode_profile(vault: Path) -> tuple[str, dict, dict]:
    """(프로필 이름, 프로필, 전체 스키마). 볼트의 genesis.config.json 이 기본 프로필을 덮어쓴다."""
    schema = load_schema("taskcode.json")
    name = schema["default_profile"]
    cfg = vault / VAULT_CONFIG
    if cfg.exists():
        name = json.loads(cfg.read_text(encoding="utf-8")).get("taskcode_profile", name)
    if name not in schema["profiles"]:
        raise ValueError(f"{VAULT_CONFIG}의 taskcode_profile '{name}' 이(가) schemas/taskcode.json 에 없다.")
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


# -------------------------------------------------------------------- index

def build_index(vault: Path) -> str:
    """Vault-Index 본문을 만든다. 같은 볼트에 대해 항상 같은 결과를 낸다(타임스탬프 없음)."""
    docs = [d for d in iter_docs(vault) if rel(vault, d) != VAULT_INDEX]
    groups: dict[str, list[str]] = {}
    for d in docs:
        r = rel(vault, d)
        top = r.split("/", 1)[0] if "/" in r else "Root"
        groups.setdefault(top, []).append(r[:-3])

    order = [g for g in PARA_ORDER if g in groups]
    order += sorted(g for g in groups if g not in PARA_ORDER and g != "Root")
    if "Root" in groups:
        order.append("Root")

    lines = [
        GENERATED_MARKER,
        "# Vault Index",
        "",
        f"- 총 문서 수: {len(docs)}",
        "- 이 문서는 스크립트가 만든다. 내용을 고치려면 해당 문서를 고치고 `index`를 다시 실행한다.",
        "",
    ]
    for g in order:
        items = sorted(groups[g])
        lines.append(f"## {g} ({len(items)})")
        lines.append("")
        if g == "Daily":
            months: dict[str, list[str]] = {}
            for it in items:
                parts = it.split("/")
                key = "/".join(parts[:3]) if len(parts) >= 4 else "/".join(parts[:-1]) or "Daily"
                months.setdefault(key, []).append(parts[-1])
            for key in sorted(months, reverse=True):
                names = sorted(months[key])
                lines.append(f"- {key} ({names[0]} ~ {names[-1]}, {len(names)}건)")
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
            print("Vault-Index 최신")
            return 0
        print("Vault-Index가 최신이 아니다. `index`를 다시 실행한다.")
        return 1
    if current != expected:
        target.write_text(expected, encoding="utf-8")
        print(f"Vault-Index 재생성: {target}")
    else:
        print("Vault-Index 변경 없음")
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

    docs = iter_docs(vault)
    by_rel = {rel(vault, d): d for d in docs}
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
                add("DUP_NAME", "error", p, f"이름이 같은 문서가 있다: {others}")
    for r in by_rel:
        if TEMP_COPY_RE.search(nfc(Path(r).stem)):
            add("TEMP_COPY", "warning", r, "임시 사본 이름이다. 정본에 합치고 지운다(사용자 승인 후).")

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
                add("BROKEN_LINK", "error", r, f"[[{raw.strip()}]] 대상 문서가 없다.")
            for h in hits:
                if h != r and r != VAULT_INDEX:
                    incoming[h] += 1

    # FOLDER_INDEX_MISSING (+ index mentions count as references)
    for r, text in texts.items():
        stem = nfc(Path(r).stem)
        # 하위 폴더의 인덱스만 폴더 인덱스로 본다(예: 00_Inbox/AI-도구-스택/AI-도구-스택-Index).
        # 02_Areas/키워드-인덱스 같은 최상위 폴더의 주제 인덱스는 전체 목록 의무가 없다.
        if not FOLDER_INDEX_RE.search(stem) or len(Path(r).parts) < 3:
            continue
        folder = str(Path(r).parent.as_posix())
        prefix = "" if folder == "." else folder + "/"
        for other in by_rel:
            if other == r or not other.startswith(prefix):
                continue
            ostem = nfc(Path(other).stem)
            if ostem in text:
                incoming[other] += 1
            else:
                add("FOLDER_INDEX_MISSING", "error", other, f"폴더 인덱스 {r} 에 이 문서가 없다.")

    # ORPHAN
    for r, n in incoming.items():
        stem = nfc(Path(r).stem)
        if n or r.startswith("Daily/") or stem in CORE_STEMS or FOLDER_INDEX_RE.search(stem):
            continue
        if r.startswith("proposals/"):
            continue
        add("ORPHAN", "warning", r, "어떤 위키링크나 인덱스도 이 문서를 가리키지 않는다.")

    # DAILY_PATH
    daily_files = []
    for r in by_rel:
        if not r.startswith("Daily/"):
            continue
        parts = r[:-3].split("/")
        m = DAILY_FILE_RE.match(parts[-1])
        ok = (len(parts) == 4 and m is not None
              and parts[1] == m.group(1) and parts[2] == m.group(2))
        if ok:
            try:
                datetime.strptime(parts[-1], "%Y-%m-%d")
            except ValueError:
                ok = False
        if ok:
            daily_files.append(r)
        else:
            add("DAILY_PATH", "error", r, "경로는 Daily/YYYY/MM/YYYY-MM-DD 이어야 한다(요일·사본 금지).")

    # TaskCodes
    try:
        _, profile, tc = taskcode_profile(vault)
    except ValueError as e:
        add("CONFIG", "error", VAULT_CONFIG, str(e))
        profile, tc = None, load_schema("taskcode.json")
    code_re = re.compile(profile["pattern"]) if profile else None
    search_re = re.compile(profile["search_pattern"]) if profile else None
    done_marker = tc["done_marker"]
    ledger_codes: dict[str, list[tuple[str, bool]]] = {}
    for key in ("open", "finished"):
        path = tc["ledgers"][key]
        if path not in texts:
            continue
        for code, done in parse_ledger(texts[path], done_marker):
            ledger_codes.setdefault(code, []).append((path, done))
            if code_re and not code_re.match(code):
                add("TASKCODE_FORMAT", "error", path, f"코드 형식 위반: {code} (예: {profile['example']})")
    for code, places in ledger_codes.items():
        if len(places) > 1 and len({p for p, _ in places}) == 1:
            add("TASKCODE_DUP", "error", places[0][0], f"코드가 중복 발급됐다: {code}")
    open_path, fin_path = tc["ledgers"]["open"], tc["ledgers"]["finished"]
    if open_path in texts and search_re:
        known = set(ledger_codes)
        for r in daily_files:
            for code in sorted(set(search_re.findall(texts[r]))):
                if code not in known:
                    add("TASKCODE_UNREGISTERED", "error", r, f"원장에 없는 코드: {code}")
        if daily_files:
            latest = max(daily_files)
            latest_text = texts[latest]
            for code, places in ledger_codes.items():
                is_open = any(p == open_path and not d for p, d in places)
                finished = any(p == fin_path for p, _ in places)
                if is_open and not finished and code not in latest_text:
                    add("ROLLOVER_MISSING", "warning", latest,
                        f"원장의 미완료 코드가 최신 데일리 노트에 없다: {code}")

    # PROCEDURE_FIELDS
    pb = load_schema("procedure-block.json")
    if pb["file"] in texts:
        blocks = re.split(r"(?m)^(?=" + re.escape(pb["block_heading_prefix"]) + ")",
                          texts[pb["file"]])
        for block in blocks:
            if not block.startswith(pb["block_heading_prefix"]):
                continue
            title = block.splitlines()[0][len(pb["block_heading_prefix"]):].strip()
            for field in pb["required_fields"]:
                if not re.search(r"(?m)^\s*-\s*" + re.escape(field) + r"\s*:\s*\S", block):
                    add("PROCEDURE_FIELDS", "error", pb["file"],
                        f"트리거 '{title}' 블록에 '{field}' 필드가 없다.")

    # INDEX_STALE
    target = vault / VAULT_INDEX
    if not target.exists():
        add("INDEX_STALE", "error", VAULT_INDEX, "Vault-Index가 없다. `index`를 실행한다.")
    else:
        current = read(target)
        if current.startswith(GAS_MARKER_PREFIX):
            pass  # 구글 드라이브의 VaultTool.gs 가 관리하는 인덱스. 최신 여부는 그쪽 runLint 가 본다.
        elif not current.startswith(GENERATED_MARKER):
            add("INDEX_STALE", "error", VAULT_INDEX, "생성 머리말이 없다. 손으로 쓴 인덱스로 보인다.")
        elif current != build_index(vault):
            add("INDEX_STALE", "error", VAULT_INDEX, "실제 파일 목록과 다르다. `index`를 다시 실행한다.")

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
        print(f"\n오류 {errors}건, 경고 {warnings}건")
    return 1 if errors else 0


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    p_index = sub.add_parser("index", help="Vault-Index.md 재생성")
    p_index.add_argument("vault", type=Path)
    p_index.add_argument("--check", action="store_true", help="쓰지 않고 최신인지만 확인")
    p_lint = sub.add_parser("lint", help="볼트 린트")
    p_lint.add_argument("vault", type=Path)
    p_lint.add_argument("--json", action="store_true")
    args = ap.parse_args(argv)

    vault = args.vault.resolve()
    if not vault.is_dir():
        print(f"볼트 폴더가 없다: {vault}", file=sys.stderr)
        return 2
    if args.cmd == "index":
        return cmd_index(vault, args.check)
    return cmd_lint(vault, args.json)


if __name__ == "__main__":
    sys.exit(main())
