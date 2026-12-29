"""v1.4 daily-job, incomplete scan and persistent health regression tests."""
import contextlib
import io
import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "scripts"))
import vault_tool as vt


class HealthTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.vault = Path(self.temp.name) / "vault"
        shutil.copytree(HERE / "fixtures" / "good_vault", self.vault)
        (self.vault / "genesis.md").write_text("Synthetic seed fixture")
        with contextlib.redirect_stdout(io.StringIO()):
            vt.cmd_index(self.vault, False)

    def run_daily(self):
        with contextlib.redirect_stdout(io.StringIO()):
            return vt.daily_job(self.vault)

    def test_clean_daily_records_health_and_excludes_generated_report(self):
        self.assertEqual(self.run_daily(), 0)
        state = vt.load_health(self.vault)
        self.assertEqual(state["status"], "PASS")
        self.assertEqual(state["documents_expected"], state["documents_read"])
        self.assertEqual(len(state["last_complete_manifest"]), state["documents_read"])
        self.assertEqual(vt.build_index(self.vault), (self.vault / vt.VAULT_INDEX).read_text())
        self.assertNotIn("Genesis-Health", state["last_complete_manifest"])
        self.assertEqual(vt.lint(self.vault), [])

    def test_read_error_is_incomplete_preserves_findings_and_baseline(self):
        self.assertEqual(self.run_daily(), 0)
        before = vt.load_health(self.vault)
        index = (self.vault / vt.VAULT_INDEX).read_bytes()
        route = self.vault / "Routing-Table.md"
        route.write_bytes(b"\xff\xfe")
        other = self.vault / "README.md"
        other.write_text(other.read_text() + "\n[[missing-v14-target]]\n")
        self.assertEqual(self.run_daily(), 2)
        state = vt.load_health(self.vault)
        codes = {f["code"] for f in state["findings"]}
        self.assertEqual(state["status"], "INCOMPLETE")
        self.assertIn("READ_INCOMPLETE", codes)
        self.assertIn("BROKEN_LINK", codes)
        self.assertNotIn("ORPHAN", codes)
        self.assertEqual(state["index_status"], "SKIPPED_INCOMPLETE")
        self.assertEqual(before["last_complete_manifest"], state["last_complete_manifest"])
        self.assertEqual(index, (self.vault / vt.VAULT_INDEX).read_bytes())
        with contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(vt.cmd_lint(self.vault, True), 2)

    def test_removed_document_is_candidate_not_auto_recovered(self):
        self.assertEqual(self.run_daily(), 0)
        target = self.vault / "README.md"
        target.unlink()
        self.assertEqual(self.run_daily(), 1)
        state = vt.load_health(self.vault)
        self.assertIn("README", state["changes"]["removed"])
        self.assertIn("DOCUMENT_REMOVED", {f["code"] for f in state["findings"]})
        self.assertFalse(target.exists())

    def test_change_fingerprints_without_document_content(self):
        self.assertEqual(self.run_daily(), 0)
        p = self.vault / "README.md"
        p.write_text(p.read_text() + "\nprivate-fixture-token\n")
        self.assertEqual(self.run_daily(), 0)
        state = vt.load_health(self.vault)
        self.assertIn("README", state["changes"]["changed"])
        self.assertNotIn("private-fixture-token", (self.vault / vt.HEALTH_FILE).read_text())

    def test_legacy_finished_ledger_absence_stays_non_green(self):
        self.assertEqual(self.run_daily(), 0)
        (self.vault/"03_Resources"/"FinishedTasks.md").unlink()
        for _ in range(2):
            self.assertEqual(self.run_daily(), 1)
            state=vt.load_health(self.vault)
            self.assertTrue(any(f["code"]=="CORE_MISSING" and "FinishedTasks" in f["path"] for f in state["findings"]))

    def test_first_run_missing_seed_is_not_green(self):
        (self.vault / "genesis.md").unlink()
        self.assertEqual(self.run_daily(), 1)
        self.assertIn("CORE_MISSING", {f["code"] for f in vt.load_health(self.vault)["findings"]})

    def test_scan_list_changes_preserve_previous_manifest(self):
        self.assertEqual(self.run_daily(), 0)
        prev = vt.load_health(self.vault)
        original_lint = vt.lint
        def mutate_after_scan(vault, audit):
            findings = original_lint(vault, audit)
            (vault / "new-note.md").write_text("during scan")
            return findings
        with mock.patch.object(vt, "lint", side_effect=mutate_after_scan):
            self.assertEqual(self.run_daily(), 2)
        state = vt.load_health(self.vault)
        self.assertEqual(state["index_status"], "SKIPPED_INCOMPLETE")
        self.assertEqual(state["last_complete_manifest"], prev["last_complete_manifest"])

    def test_fatal_scan_is_not_a_pass(self):
        with mock.patch.object(vt, "lint", side_effect=OSError("private provider text")):
            self.assertEqual(self.run_daily(), 2)
        state = vt.load_health(self.vault)
        self.assertEqual(state["status"], "FAILED")
        self.assertNotIn("private provider text", str(state))

    def test_unknown_stale_running_health(self):
        with contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(vt.cmd_health(self.vault, 30), 2)
            self.assertEqual(self.run_daily(), 0)
            self.assertEqual(vt.cmd_health(self.vault, 30), 0)
            state = vt.load_health(self.vault)
            state["finished_at"] = "2000-01-01T00:00:00+00:00"
            vt.save_health(self.vault, state)
            self.assertEqual(vt.cmd_health(self.vault, 30), 2)
            state.update(status="RUNNING")
            state.pop("finished_at")
            vt.save_health(self.vault, state)
            self.assertEqual(vt.cmd_health(self.vault, 30), 2)

    def test_reserved_user_document_is_not_overwritten(self):
        p = self.vault / vt.HEALTH_FILE
        p.write_text("user notes")
        with self.assertRaises(ValueError):
            self.run_daily()
        self.assertEqual(p.read_text(), "user notes")

    def test_ledger_read_failure_does_not_invent_unregistered_code(self):
        self.assertEqual(self.run_daily(), 0)
        next(self.vault.rglob("FinishedTasks.md")).write_bytes(b"\xff")
        self.assertEqual(self.run_daily(), 2)
        self.assertNotIn("TASKCODE_UNREGISTERED",
                         {f["code"] for f in vt.load_health(self.vault)["findings"]})


@unittest.skipUnless(shutil.which("node"), "Node needed for GAS wrapper tests")
class GasHealthTest(unittest.TestCase):
    def test_mock_drive_wrapper_and_daily_job(self):
        result = subprocess.run(["node", str(HERE / "gas_health_runner.js")],
                                capture_output=True, text=True, check=True)
        self.assertEqual(json.loads(result.stdout)["passed"], 17)


if __name__ == "__main__":
    unittest.main()
