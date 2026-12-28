"""vault_tool.py 단위 테스트.  실행: python3 -m unittest discover tests"""

import shutil
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "scripts"))

import vault_tool  # noqa: E402

GOOD = HERE / "fixtures" / "good_vault"
BAD = HERE / "fixtures" / "bad_vault"


def codes(findings, level=None):
    return {(f.code, f.path) for f in findings if level is None or f.level == level}


class GoodVaultTest(unittest.TestCase):
    def test_lint_clean(self):
        findings = vault_tool.lint(GOOD)
        self.assertEqual(findings, [], [f.message for f in findings])

    def test_index_is_up_to_date(self):
        self.assertEqual(vault_tool.cmd_index(GOOD, check=True), 0)

    def test_index_is_deterministic(self):
        self.assertEqual(vault_tool.build_index(GOOD), vault_tool.build_index(GOOD))


class BadVaultTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.findings = vault_tool.lint(BAD)
        cls.found = codes(cls.findings)

    def assertFound(self, code, path):
        self.assertIn((code, path), self.found)

    def test_broken_link(self):
        self.assertFound("BROKEN_LINK", "Routing-Table.md")

    def test_daily_path_with_weekday(self):
        self.assertFound("DAILY_PATH", "Daily/2026/12/2026-12-21 (월).md")

    def test_duplicate_names(self):
        self.assertFound("DUP_NAME", "02_Areas/Key Words.md")
        self.assertFound("DUP_NAME", "02_Areas/key-words.md")

    def test_folder_index_missing(self):
        self.assertFound("FOLDER_INDEX_MISSING", "00_Inbox/Tools/beta.md")
        self.assertNotIn(("FOLDER_INDEX_MISSING", "00_Inbox/Tools/alpha.md"), self.found)

    def test_hand_written_index(self):
        self.assertFound("INDEX_STALE", "Vault-Index.md")

    def test_procedure_fields(self):
        msgs = [f.message for f in self.findings if f.code == "PROCEDURE_FIELDS"]
        self.assertEqual(len(msgs), 3)

    def test_taskcodes(self):
        self.assertFound("TASKCODE_DUP", "03_Resources/TaskCodes.md")
        self.assertFound("TASKCODE_FORMAT", "03_Resources/TaskCodes.md")
        self.assertFound("TASKCODE_UNREGISTERED", "Daily/2026/12/2026-12-20.md")
        rollover = [f.message for f in self.findings if f.code == "ROLLOVER_MISSING"]
        self.assertTrue(any("TzZ9-XDE01" in m for m in rollover))

    def test_temp_copy(self):
        self.assertFound("TEMP_COPY", "03_Resources/Work-Rules/Procedure-Learning-temp.md")

    def test_exit_code(self):
        self.assertEqual(vault_tool.main(["lint", str(BAD)]), 1)


class IndexRegenerationTest(unittest.TestCase):
    def test_new_doc_makes_index_stale_until_regenerated(self):
        with tempfile.TemporaryDirectory() as tmp:
            vault = Path(tmp) / "v"
            shutil.copytree(GOOD, vault)
            new = vault / "00_Inbox" / "새-메모.md"
            new.parent.mkdir(parents=True, exist_ok=True)
            new.write_text("# 새 메모\n", encoding="utf-8")
            stale = codes(vault_tool.lint(vault))
            self.assertIn(("INDEX_STALE", "Vault-Index.md"), stale)
            self.assertEqual(vault_tool.cmd_index(vault, check=False), 0)
            self.assertNotIn(("INDEX_STALE", "Vault-Index.md"), codes(vault_tool.lint(vault)))


class TaskCodeSchemaTest(unittest.TestCase):
    def profile(self, name):
        import re
        return re.compile(vault_tool.load_schema("taskcode.json")["profiles"][name]["pattern"])

    def test_default_profile(self):
        pattern = self.profile("date")
        for ok in ["T-20261221-a7Q", "P-20270101-ZZ9", "D-20261231-000"]:
            self.assertRegex(ok, pattern)
        for bad in ["T-2026122-a7Q", "T-20261321-a7Q", "T-20261221-a7", "TaSZ-XJN18", "t-20261221-a7Q"]:
            self.assertNotRegex(bad, pattern)

    def test_month_code_profile(self):
        pattern = self.profile("month-code")
        for ok in ["TaSZ-XJN18", "PqRs-XAU20", "RwX4-XDE01", "T8Z7-XSE08"]:
            self.assertRegex(ok, pattern)
        for bad in ["RqZ-XDE09", "Abcdefgh", "TaSZ-XZZ18", "TaSZ-XJN32", "taSZ-XJN18"]:
            self.assertNotRegex(bad, pattern)


class ProfileSelectionTest(unittest.TestCase):
    def make_vault(self, tmp, config, code):
        vault = Path(tmp) / "v"
        (vault / "03_Resources").mkdir(parents=True)
        (vault / "03_Resources" / "TaskCodes.md").write_text(
            f"| Code | Content |\n| --- | --- |\n| {code} | 예시 |\n", encoding="utf-8")
        if config is not None:
            (vault / "genesis.config.json").write_text(config, encoding="utf-8")
        return vault

    def format_errors(self, vault):
        return [f for f in vault_tool.lint(vault) if f.code in ("TASKCODE_FORMAT", "CONFIG")]

    def test_default_profile_without_config(self):
        with tempfile.TemporaryDirectory() as tmp:
            self.assertEqual(self.format_errors(self.make_vault(tmp, None, "T-20261221-a7Q")), [])
        with tempfile.TemporaryDirectory() as tmp:
            self.assertEqual(len(self.format_errors(self.make_vault(tmp, None, "TaSZ-XJN18"))), 1)

    def test_config_selects_profile(self):
        with tempfile.TemporaryDirectory() as tmp:
            vault = self.make_vault(tmp, '{"taskcode_profile": "month-code"}', "TaSZ-XJN18")
            self.assertEqual(self.format_errors(vault), [])

    def test_unknown_profile_is_reported(self):
        with tempfile.TemporaryDirectory() as tmp:
            vault = self.make_vault(tmp, '{"taskcode_profile": "nope"}', "T-20261221-a7Q")
            self.assertEqual([f.code for f in self.format_errors(vault)], ["CONFIG"])


def write(root, path, text):
    p = Path(root) / path
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(text, encoding="utf-8")


class LayoutAdapterTest(unittest.TestCase):
    """기본값과 다른 폴더 구조(0-Inbox, 3-Resources, 4-Archives, Daily/YYYY-MM)."""

    def make_alt_vault(self, tmp):
        v = Path(tmp) / "alt"
        write(v, "0-Inbox/메모.md", "# 메모\n")
        write(v, "3-Resources/TaskCodes.md", "| Code | Content |\n| --- | --- |\n| T-20261221-a7Q | 예시 |\n")
        write(v, "3-Resources/Work-Rules/Procedure-Learning.md", "## Trigger: 보고\n- Action: a\n- Sources: b\n- Query conditions: c\n- Destination: d\n- Format: e\n")
        write(v, "4-Archives/old.md", "x\n")
        write(v, "Daily/2026-12/2026-12-21.md", "- T-20261221-a7Q [[메모]] [[old]]\n")
        return v

    def test_detects_roles_and_daily_layout(self):
        with tempfile.TemporaryDirectory() as tmp:
            layout = vault_tool.vault_layout(self.make_alt_vault(tmp))
            self.assertEqual(layout.dirs["inbox"], "0-Inbox")
            self.assertEqual(layout.dirs["resources"], "3-Resources")
            self.assertEqual(layout.dirs["archive"], "4-Archives")
            self.assertEqual(layout.daily_layout, "YYYY-MM")
            self.assertEqual(layout.source["inbox"], "detected")

    def test_alt_vault_lints_clean_after_index(self):
        with tempfile.TemporaryDirectory() as tmp:
            v = self.make_alt_vault(tmp)
            vault_tool.cmd_index(v, check=False)
            self.assertEqual([(f.code, f.path) for f in vault_tool.lint(v)], [])

    def test_ledger_found_in_renamed_resources(self):
        with tempfile.TemporaryDirectory() as tmp:
            v = self.make_alt_vault(tmp)
            write(v, "Daily/2026-12/2026-12-22.md", "- T-20261222-zzz\n")
            found = {(f.code, f.path) for f in vault_tool.lint(v)}
            self.assertIn(("TASKCODE_UNREGISTERED", "Daily/2026-12/2026-12-22.md"), found)

    def test_config_overrides_detection(self):
        with tempfile.TemporaryDirectory() as tmp:
            v = self.make_alt_vault(tmp)
            write(v, "genesis.config.json", '{"daily_layout": "YYYY/MM"}')
            codes = [f.code for f in vault_tool.lint(v)]
            self.assertIn("DAILY_PATH", codes)

    def test_note_in_wrong_month_folder(self):
        with tempfile.TemporaryDirectory() as tmp:
            v = Path(tmp) / "v"
            write(v, "Daily/2026/10/2026-11-09.md", "x\n")
            found = {(f.code, f.path) for f in vault_tool.lint(v)}
            self.assertIn(("DAILY_PATH", "Daily/2026/10/2026-11-09.md"), found)


class FallbackIndexTest(unittest.TestCase):
    def test_agent_fallback_index_is_warning_not_error(self):
        with tempfile.TemporaryDirectory() as tmp:
            v = Path(tmp) / "v"
            write(v, "Vault-Index.md", "<!-- agent-fallback: 스크립트 미설치, 미검증 -->\n# Vault Index\n")
            fs = [f for f in vault_tool.lint(v) if f.path == "Vault-Index.md"]
            self.assertEqual([(f.code, f.level) for f in fs], [("INDEX_FALLBACK", "warning")])


@unittest.skipUnless(shutil.which("node"), "node 가 없어 GAS 동등성 테스트를 건너뛴다")
class GasParityTest(unittest.TestCase):
    """VaultTool.gs 와 vault_tool.py 가 같은 볼트에서 같은 결과를 내는지 본다."""

    def gas_findings(self, vault):
        import json, subprocess
        layout = vault_tool.vault_layout(vault)
        docs = [vault_tool.rel(vault, d) for d in vault_tool.iter_docs(vault)]
        paths = [d[:-3] for d in docs if d != vault_tool.VAULT_INDEX]
        texts = {d[:-3]: (vault / d).read_text(encoding="utf-8") for d in docs if d != vault_tool.VAULT_INDEX}
        idx = vault / vault_tool.VAULT_INDEX
        payload = {"paths": paths, "texts": texts,
                   "layout": {"dirs": layout.dirs, "daily_layout": layout.daily_layout},
                   "indexText": idx.read_text(encoding="utf-8") if idx.exists() else None,
                   "config": vault_tool.load_config(vault)}
        out = subprocess.run(["node", str(HERE / "gas_runner.js")], input=json.dumps(payload),
                             capture_output=True, text=True, check=True).stdout
        return {(f["code"], f["path"].removesuffix(".md")) for f in json.loads(out)}

    def py_findings(self, vault):
        return {(f.code, f.path.removesuffix(".md")) for f in vault_tool.lint(vault)}

    def test_bad_vault_parity(self):
        self.assertEqual(self.gas_findings(BAD), self.py_findings(BAD))

    def test_good_vault_parity(self):
        self.assertEqual(self.gas_findings(GOOD), set())


if __name__ == "__main__":
    unittest.main()
