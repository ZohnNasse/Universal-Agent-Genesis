import unittest,subprocess,shutil
from pathlib import Path
class LongTaskWatchdogTests(unittest.TestCase):
    @unittest.skipUnless(shutil.which("node"), "Node required")
    def test_watchdog(self):
        p=subprocess.run(["node",str(Path(__file__).with_name("watchdog_runner.js"))],capture_output=True,text=True,timeout=120)
        self.assertEqual(p.returncode,0,p.stdout+chr(10)+p.stderr)
        self.assertIn("LR-1:",p.stdout)
