import subprocess, unittest, shutil
from pathlib import Path
class FollowupPlannerTest(unittest.TestCase):
    @unittest.skipUnless(shutil.which("node"),"Node required")
    def test_planner_scenarios(self):
        p=subprocess.run(["node",str(Path(__file__).with_name("followup_runner.js"))],capture_output=True,text=True,timeout=120)
        self.assertEqual(p.returncode,0,p.stdout+"\n"+p.stderr)
        self.assertIn("PASS_COUNT=18",p.stdout)
