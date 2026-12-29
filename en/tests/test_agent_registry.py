import unittest, subprocess, shutil
from pathlib import Path
class AgentRegistryTests(unittest.TestCase):
    @unittest.skipUnless(shutil.which("node"), "Node required")
    def test_agent_registry(self):
        p=subprocess.run(["node",str(Path(__file__).with_name("agent_registry_runner.js"))],capture_output=True,text=True,timeout=120)
        self.assertEqual(p.returncode,0,p.stdout+chr(10)+p.stderr)
        self.assertIn("AR-1 registration",p.stdout)
