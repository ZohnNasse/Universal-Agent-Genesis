import itertools,json,subprocess,sys,tempfile,unittest
from pathlib import Path
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/"scripts"))
import persona_tool as pt
class PersonaTest(unittest.TestCase):
    def test_all_combinations_and_examples(self):
        cat=pt.catalog();templates=cat["presets"]
        self.assertEqual(len(templates),16)
        self.assertEqual({t["id"] for t in templates},{"".join(c) for c in itertools.product("WN","DT","PS","CE")})
        self.assertEqual(len(set(cat["quick_choices"])),6)
        self.assertTrue(set(cat["quick_choices"]).issubset({t["id"] for t in templates}))
        for t in templates:
            p=pt.pick("User-selected","agent",t["id"]);self.assertEqual(pt.validate(p),[])
            self.assertGreaterEqual(p["identity"]["fictional_age"],18)
            self.assertEqual(set(t["examples"]),set(cat["scenarios"]))
            self.assertTrue(all(v.strip() for v in t["examples"].values()))
    def test_user_name_preserved_random_is_fixed_template(self):
        ids={x["id"] for x in pt.catalog()["presets"]}
        for _ in range(10):
            p=pt.pick("My name","sample","random")
            self.assertEqual(p["display_name"],"My name")
            self.assertIn(p["type"],ids)
            self.assertEqual(pt.resolve(p)["profile"],p)
    def test_challenge_override_does_not_add_authority_fields(self):
        p=pt.pick("Chloe","clo","WTPC",challenge="red_team")
        self.assertEqual(p["challenge"],"red_team")
        p["allow_delete"]=True
        self.assertTrue(pt.validate(p))
    def test_invalid_fictional_age(self):
        p=pt.pick("Chloe","clo","WTPC");p["identity"]["fictional_age"]=16
        self.assertIn("Fictional adult age only",pt.validate(p))
    def test_selected_profile_only_rendered_at_top(self):
        p=pt.pick("Coco","coco","NTSC")
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/"p.json";path.write_text(json.dumps(p))
            cmd=[sys.executable,str(HERE.parent/"scripts/persona_tool.py"),"render",str(path)]
            r=subprocess.run(cmd+["--standalone"],capture_output=True,text=True)
            self.assertEqual(r.returncode,0,r.stderr)
            self.assertTrue(r.stdout.startswith("# Active Persona"))
            self.assertLess(r.stdout.index('"display_name": "Coco"'),r.stdout.index("# Genesis core"))
            self.assertLess(r.stdout.index("# Genesis core"),r.stdout.index("Universal Agent Genesis"))
            self.assertNotIn('"display_name": "Example"',r.stdout)
    def test_choice_menu_is_bounded(self):
        r=subprocess.run([sys.executable,str(HERE.parent/"scripts/persona_tool.py"),"list"],capture_output=True,text=True)
        self.assertEqual(len(json.loads(r.stdout)),6)
        r=subprocess.run([sys.executable,str(HERE.parent/"scripts/persona_tool.py"),"list","--all"],capture_output=True,text=True)
        self.assertEqual(len(json.loads(r.stdout)),16)
