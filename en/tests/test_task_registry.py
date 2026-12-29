import subprocess, unittest, shutil
from pathlib import Path
class PermanentRegistryTest(unittest.TestCase):
    @unittest.skipUnless(shutil.which("node"), "Node required")
    def test_permanent_registry(self):
        p=subprocess.run(["node",str(Path(__file__).with_name("task_registry_runner.js"))],capture_output=True,text=True,timeout=120)
        self.assertEqual(p.returncode,0,p.stdout+"\n"+p.stderr)
        self.assertIn("PASS_COUNT=16",p.stdout)
