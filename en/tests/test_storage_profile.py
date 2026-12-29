import copy,json,shutil,subprocess,tempfile,sys,unittest
from pathlib import Path
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/"scripts"))
import storage_profile,vault_tool
class StorageProfileTest(unittest.TestCase):
    def example(self):
        p=json.loads((HERE.parent/"examples/storage-profile.example.json").read_text())
        p["root_ref"]="synthetic-test-vault"
        return p
    def test_provider_profiles(self):
        for provider in ("google_drive","onedrive","dropbox","box","icloud_drive","local","other"):
            p=self.example();p["provider"]=provider;p["representation"]="google_docs" if provider=="google_drive" else "markdown_text"
            self.assertEqual(storage_profile.validate(p),[],provider)
    def test_example_not_live(self):
        p=json.loads((HERE.parent/"examples/storage-profile.example.json").read_text())
        self.assertIn("Verified root reference required",storage_profile.validate(p))
    def test_bad_writer_and_misconfigured_validator(self):
        p=self.example();p["writer"]["policy"]="multi_writer";p["provider"]="onedrive"
        p["validator"]={"kind":"google_apps_script","binding":"test","timezone":"UTC"}
        a=storage_profile.validate(p)
        self.assertIn("Single designated writer required",a)
        self.assertIn("Current GAS registry writer requires native Docs",a)
    def test_collision_and_layout(self):
        p=self.example();p["dirs"]["daily"]="00_Inbox"
        self.assertIn("Duplicate directory role: daily",storage_profile.validate(p))
        self.assertIn("Storage profile and runtime daily layout differ",storage_profile.validate(p,daily_layout="flat"))
    def test_lint_required_profile(self):
        with tempfile.TemporaryDirectory() as tmp:
            v=Path(tmp)/"vault";shutil.copytree(HERE/"fixtures"/"good_vault",v)
            cfg=vault_tool.load_config(v);cfg["storage_profile_required"]=True
            (v/"genesis.config.json").write_text(json.dumps(cfg))
            self.assertTrue(any(f.code=="STORAGE_PROFILE" for f in vault_tool.lint(v)))
            lay=vault_tool.vault_layout(v);p=self.example();p["dirs"]=lay.dirs;p["daily_layout"]=lay.daily_layout
            (v/"Storage-Profile.md").write_text(json.dumps(p))
            self.assertFalse(any(f.code=="STORAGE_PROFILE" for f in vault_tool.lint(v)))
            p["root_ref"]="EXAMPLE_ONLY";(v/"Storage-Profile.md").write_text(json.dumps(p))
            self.assertTrue(any(f.code=="STORAGE_PROFILE" for f in vault_tool.lint(v)))
    @unittest.skipUnless(shutil.which("node"),"Node required")
    def test_gas_parity(self):
        valid=self.example();bad=copy.deepcopy(valid);bad["provider"]="box";bad["dirs"]["daily"]="00_Inbox";bad["writer"]["policy"]="multi_writer"
        variants=[valid,bad,{},{**valid,"root_ref":"EXAMPLE_ONLY"}]
        for p in variants:
            proc=subprocess.run(["node",str(HERE/"storage_profile_runner.js")],input=json.dumps(p),text=True,capture_output=True)
            self.assertEqual(proc.returncode,0,proc.stderr)
            self.assertEqual(set(json.loads(proc.stdout)),set(storage_profile.validate(p)))
