"""Validate SA-1 structure only; no proof of provider execution."""
import json,re,unicodedata
from pathlib import Path
SCHEMA=Path(__file__).resolve().parent.parent/"schemas"/"storage-profile.json"
def validate(p,dirs=None,daily_layout=None):
    spec=json.loads(SCHEMA.read_text(encoding="utf-8"))
    out=[]
    def text(s,n):return isinstance(s,str) and bool(s.strip()) and len(s)<=n
    def keys(o,k):return isinstance(o,dict) and set(o)==set(k)
    if not keys(p,spec["required"]):return ["Profile must contain exactly the SA-1 fields"]
    if p["schema"]!="SA-1":out.append("Unsupported storage schema")
    if not isinstance(p["vault_id"],str) or not re.fullmatch(spec["properties"]["vault_id"]["pattern"],p["vault_id"]):out.append("Invalid vault UUID")
    if p["provider"] not in spec["properties"]["provider"]["enum"]:out.append("Unknown provider")
    if not text(p["root_ref"],512) or p["root_ref"].startswith("EXAMPLE_ONLY"):out.append("Verified root reference required")
    if p["representation"] not in spec["properties"]["representation"]["enum"]:out.append("Unknown representation")
    if p["representation"]=="google_docs" and p["provider"]!="google_drive":out.append("Native Google Docs mode requires Google Drive")
    roles=spec["properties"]["dirs"]["required"];d=p["dirs"]
    if not keys(d,roles):out.append("Six directory roles required")
    else:
        seen=set()
        for role,v in d.items():
            if not text(v,120) or v.startswith(".") or "/" in v or "\\" in v or any(ord(c)<32 for c in v):out.append("Invalid directory role: "+role);continue
            k=unicodedata.normalize("NFC",v).lower()
            if k in seen:out.append("Duplicate directory role: "+role)
            seen.add(k)
        if dirs is not None and d!=dirs:out.append("Storage profile and runtime directory mapping differ")
    if p["daily_layout"] not in spec["properties"]["daily_layout"]["enum"]:out.append("Unknown daily layout")
    if daily_layout is not None and p["daily_layout"]!=daily_layout:out.append("Storage profile and runtime daily layout differ")
    w=p["writer"]
    if not keys(w,["policy","id"]) or w.get("policy")!="single_writer" or not text(w.get("id"),100):out.append("Single designated writer required")
    v=p["validator"]
    if not keys(v,["kind","binding","timezone"]) or v.get("kind") not in ("google_apps_script","local_node_python","unconfigured"):out.append("Invalid validator configuration")
    else:
        if v["timezone"] is not None and not text(v["timezone"],80):out.append("Invalid timezone")
        if v["kind"]=="unconfigured":
            if v["binding"] is not None:out.append("Unconfigured validator must not claim a binding")
        elif not text(v["binding"],512) or not text(v["timezone"],80):out.append("Configured validator needs binding and timezone")
        if v["kind"]=="google_apps_script" and (p["provider"],p["representation"])!=("google_drive","google_docs"):out.append("Current GAS registry writer requires native Docs")
        if v["kind"]=="local_node_python" and p["representation"]!="markdown_text":out.append("Local writer requires hydrated Markdown/text files")
    return out
if __name__=="__main__":
    import sys
    try: issues=validate(json.loads(Path(sys.argv[1]).read_text(encoding="utf-8")))
    except (OSError,ValueError,TypeError,IndexError):issues=["Profile could not be parsed/read"]
    print(json.dumps({"structural_issues":issues,"provider_execution_verified":False},ensure_ascii=False));sys.exit(int(bool(issues)))
