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
        self.assertFound("FOLDER_INDEX_MISSING", "00_Inbox/도구/beta.md")
        self.assertNotIn(("FOLDER_INDEX_MISSING", "00_Inbox/도구/alpha.md"), self.found)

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
        self.assertFound("TEMP_COPY", "03_Resources/업무-규칙/절차-학습-temp.md")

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


if __name__ == "__main__":
    unittest.main()
