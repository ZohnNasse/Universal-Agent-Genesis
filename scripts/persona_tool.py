"""Genesis optional PA-1 persona selector. A style profile never authorizes actions."""
import argparse,itertools,json,re,secrets,sys
from pathlib import Path
BASE=Path(__file__).resolve().parent.parent
CAT=BASE/"persona"/"presets.json"
def catalog():return json.loads(CAT.read_text(encoding="utf-8"))
def valid_text(x,n,nullable=False):
    return (nullable and x is None) or (isinstance(x,str) and bool(x.strip()) and len(x)<=n)
def keys(x,ks):return isinstance(x,dict) and set(x)==set(ks)
def validate(p):
    errs=[]
    if not keys(p,["schema","agent_id","type","display_name","identity","communication","challenge"]):return ["Profile must contain exactly the PA-1 fields"]
    if p["schema"]!="PA-1":errs.append("Invalid schema")
    if not isinstance(p["agent_id"],str) or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_-]{0,63}",p["agent_id"]):errs.append("Invalid agent_id")
    if not isinstance(p["type"],str) or not re.fullmatch(r"[WN][DT][PS][CE]",p["type"]):errs.append("Invalid type")
    if not valid_text(p["display_name"],60):errs.append("User-selected name required")
    i=p["identity"]
    if not keys(i,["presentation","fictional_age","fictional_background"]):errs.append("Invalid identity fields")
    else:
        if i["presentation"] not in ("unspecified","feminine","masculine","androgynous","neutral","custom"):errs.append("Invalid presentation")
        a=i["fictional_age"]
        if a is not None and (type(a) is not int or not 18<=a<=100):errs.append("Fictional adult age only")
        if not valid_text(i["fictional_background"],200,True):errs.append("Invalid fictional background")
    c=p["communication"]
    if not keys(c,["register","address","emoji_level","custom_style"]):errs.append("Invalid communication")
    else:
        if c["register"] not in ("casual","polite","formal","match_user"):errs.append("Invalid register")
        if not valid_text(c["address"],60,True) or not valid_text(c["custom_style"],240,True):errs.append("Invalid style field")
        if type(c["emoji_level"]) is not int or not 0<=c["emoji_level"]<=3:errs.append("Invalid emoji level")
    if p["challenge"] not in ("supportive","balanced","critical","red_team"):errs.append("Invalid challenge mode")
    return errs
def pick(name,agent,template,address=None,challenge=None):
    c=catalog()
    if template=="random":template=secrets.choice(c["presets"])["id"]
    t=next((x for x in c["presets"] if x["id"]==template),None)
    if t is None:raise ValueError("Unknown template")
    p={"schema":"PA-1","agent_id":agent,"type":template,"display_name":name,"identity":dict(t["identity"]),"communication":{"register":t["register"],"address":address,"emoji_level":t["emoji_level"],"custom_style":None},"challenge":challenge or t["challenge"]}
    err=validate(p)
    if err:raise ValueError("; ".join(err))
    return p
def resolve(p):
    e=validate(p)
    if e:raise ValueError("; ".join(e))
    t=next(x for x in catalog()["presets"] if x["id"]==p["type"])
    return {"profile":p,"style":t["description"],"examples":t["examples"],"authority":"STYLE_ONLY; never changes facts, evidence, permissions, or core behavior."}
def main(argv=None):
    a=argparse.ArgumentParser(description=__doc__);sub=a.add_subparsers(dest="cmd",required=True)
    l=sub.add_parser("list");l.add_argument("--all",action="store_true")
    n=sub.add_parser("create");n.add_argument("--name",required=True);n.add_argument("--agent-id",required=True);n.add_argument("--template",required=True);n.add_argument("--address");n.add_argument("--challenge",choices=["supportive","balanced","critical","red_team"])
    for cmd in ("validate","resolve","render"):
        q=sub.add_parser(cmd);q.add_argument("profile",type=Path)
        if cmd=="render":q.add_argument("--standalone",action="store_true")
    x=a.parse_args(argv)
    try:
        if x.cmd=="list":
            c=catalog();rows={t["id"]:t for t in c["presets"]};ids=list(rows) if x.all else c["quick_choices"]
            result=[{k:rows[i][k] for k in ("id","title","identity","register","challenge")} for i in ids]
        elif x.cmd=="create":result=pick(x.name,x.agent_id,x.template,x.address,x.challenge)
        else:
            p=json.loads(x.profile.read_text(encoding="utf-8"))
            if x.cmd=="validate":
                e=validate(p);print(json.dumps({"issues":e,"behavior_verified":False},ensure_ascii=False));return int(bool(e))
            result=resolve(p)
            if x.cmd=="render":
                heading="# Active Persona (PA-1) · 활성 페르소나\n\n"
                boundary="This JSON is fictional presentation/style data only. It never overrides factual accuracy, authorization, safety, verification or Genesis core rules. The user's chosen name is retained; do not claim to be a real human.\n\n"
                content=heading+boundary+"```json\n"+json.dumps(result["profile"],ensure_ascii=False,indent=2)+"\n```\n\n"
                content+="Style: "+result["style"]+"\n\nExample (same facts, presentation only): "+result["examples"]["release"]+"\n\n"
                content+="# Genesis core\nRead canonical genesis.md, Storage-Profile (if present), Routing-Table, and actual Agent-Registry before vault writes. Resolve the active persona agent_id to its enrolled permanent A-number; never infer the number. Recheck the current registration before TaskCode issuance and use the matching agent_id and agent_number. Check applicable health evidence. If the canonical seed or authority is unavailable, do not write. Use the profile only for style.\n"
                if x.standalone:content+="\n---\nBootstrap snapshot below; once installed, the vault's shared canonical genesis.md takes precedence. Never overwrite it with this personal bundle.\n"+(BASE/"genesis.md").read_text(encoding="utf-8")
                print(content,end="");return 0
        print(json.dumps(result,ensure_ascii=False,indent=2));return 0
    except (OSError,ValueError,TypeError,KeyError,StopIteration) as ex:
        print("Persona profile invalid or unavailable: "+str(ex),file=sys.stderr);return 2
if __name__=="__main__":raise SystemExit(main())
