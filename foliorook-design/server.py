"""Local stdio MCP. Docs renders its own synthetic file without desktop access."""
import base64
import io
import site
import json
import os
from pathlib import Path
import struct
import subprocess
import sys
import tempfile
import zipfile

sys.path.append(site.getusersitepackages())
from PIL import Image

HERE = Path(__file__).resolve().parent
sys.path.insert(0,str(HERE))
from desktop import isolated
import shutil
import time

LOCAL = HERE/"paths.local.json"
SUITE = Path(os.environ.get("FOLIOROOK_ROOT") or (json.loads(LOCAL.read_text(encoding='utf-8-sig'))["root"] if LOCAL.is_file() else ""))
EXE = Path(os.environ.get("FOLIOROOK_DOCS_EXE") or SUITE/"docutine/target/debug/docutine.exe")
APPS = dict(workspace="workspace",mail="mailtine",calendar="caltine",manuals="knowtine",support="helptine")
DOCS = {"home":"","insert":300,"layout":359,"references":417,"review":466,"view":515,
        "navigation":"editor-improvements","sections":"editor-sections","find":"office-find"}
def env_for(temp):
    keys="SYSTEMROOT WINDIR COMSPEC SYSTEMDRIVE PROGRAMFILES PROGRAMFILES(X86) PROGRAMDATA PATH LOCALAPPDATA APPDATA USERPROFILE NUMBER_OF_PROCESSORS PROCESSOR_ARCHITECTURE".split()
    return dict({k:v for k,v in os.environ.items() if k.upper() in keys},TEMP=temp,TMP=temp)

def suite_call(args,listing):
    if not isinstance(args,dict) or args.keys()-({"app"} if listing else {"app","width","screen","theme"}):
        raise ValueError("Unsupported input fields")
    app=args.get("app")
    if not isinstance(app,str) or app not in [*APPS,"docs"]:
        raise ValueError("Unknown app")
    screen=args.get("screen","home")
    width=args.get("width",1280)
    theme=args.get("theme","light")
    if not isinstance(screen,str) or not 0<len(screen)<=80 or type(width)!=int or width not in WIDTHS or theme not in ("dark","light"):
        raise ValueError("Invalid screen, width or theme")
    if app=="docs":
        if listing:
            return [metadata(dict(app=app,pages=list(DOCS)))]
        if screen not in DOCS:
            raise ValueError("Unknown Docs screen")
        return capture(dict(width=width,theme=theme,state=screen),True)
    exe=SUITE/"target/debug"/(APPS[app]+".exe")
    if not SUITE.is_absolute() or not exe.is_file() or exe.resolve()!=exe or not (SUITE/"tests/e2e/cdp.mjs").is_file():
        raise ValueError("Set FOLIOROOK_ROOT to a trusted suite checkout with debug builds")
    node=shutil.which("node.exe")
    if not node:
        raise RuntimeError("Node.js 22+ required")
    with tempfile.TemporaryDirectory(prefix="foliorook-design-") as temp:
        root=Path(temp)
        config=dict(root=str(SUITE),product=APPS[app],width=width,theme=theme,screen=screen,mode="list" if listing else "capture")
        (root/"request.json").write_text(json.dumps(config),encoding="utf8")
        try:
            code=isolated([node,str(HERE/"webview.mjs")],root,env_for(temp),90)
        finally:
            time.sleep(.6)
        if code or not (root/"result.json").is_file():
            error=(root/"failure.txt").read_text(encoding="utf8") if (root/"failure.txt").exists() else str(code)
            raise RuntimeError("WebView capture failed: "+error)
        result=json.loads((root/"result.json").read_text(encoding="utf8"))
        if listing:
            return [metadata(dict(app=app,pages=["home",*result["pages"]]))]
        png=(root/"preview.png").read_bytes()
        with Image.open(io.BytesIO(png)) as img:
            if img.size!=(width,800):
                raise ValueError("Unexpected screenshot size")
            img.verify()
        info=dict(app=app,screen=screen,active=result.get("active"),pixels=[width,800],theme=theme,
                  source="Local debug WebView2, isolated demo profile",buildMtime=exe.stat().st_mtime)
        return [metadata(info),{"type":"image","mimeType":"image/png","data":base64.b64encode(png).decode()}]

def metadata(info):
    return {"type":"text","text":json.dumps(info,ensure_ascii=False)}
WIDTHS = [976, 1080, 1280, 1480]
STATES = {"home": "", "font": "wait; wait; left 443 98", "paragraph": "wait; wait; left 610 98"}
TOOL = {
    "name": "docs_ribbon",
    "description": "Capture the FolioRook Docs Home ribbon using the local debug app's own screenshot callback on a disposable Word file. Uses normal app sign-in with isolated Docs preferences. No capture of other windows, desktop input or uploads. Returns a PNG and provenance. Popup presets use the default narrow layout.",
    "inputSchema": {"type":"object", "additionalProperties":False, "properties":{
        "width":{"type":"integer","enum":WIDTHS,"default":1080},
        "theme":{"type":"string","enum":["dark","light"],"default":"dark"},
        "state":{"type":"string","enum":list(STATES),"default":"home"}
    }}
}

def make_sample(path):
    with zipfile.ZipFile(path, "x") as z:
        z.writestr("[Content_Types].xml", '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>')
        z.writestr("_rels/.rels", '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>')
        z.writestr("word/document.xml", '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p/><w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr></w:body></w:document>')

def capture(args,full=False):
    if not isinstance(args,dict) or args.keys()-{"width","theme","state"}:
        raise ValueError("Only width, theme and state are accepted")
    w,theme,state = args.get("width",1080),args.get("theme","dark"),args.get("state","home")
    if type(w) is not int or w not in WIDTHS or theme not in ("dark","light") or not isinstance(state,str) or state not in (DOCS if full else STATES):
        raise ValueError("Unsupported ribbon settings")
    if not full and state!="home" and w>=1120:
        raise ValueError("Use 976 or 1080 for the narrow-layout menus")
    if (not EXE.is_absolute() or EXE.name.lower() != "docutine.exe" or
            EXE.parent.name.lower() != "debug" or not EXE.is_file() or EXE.resolve() != EXE):
        raise FileNotFoundError("Set FOLIOROOK_DOCS_EXE to an absolute path ending in debug/docutine.exe")
    with tempfile.TemporaryDirectory(prefix="foliorook-design-") as temp:
        root=Path(temp)
        profile=root/"profile"
        profile.mkdir()
        doc=root/"리본 확인.docx"
        make_sample(doc)
        (profile/"settings.json").write_text(json.dumps(dict(welcome_done=True,theme=theme,
            full_ribbon=False,last_release_seen="0.14.114",crash_reports=False,chat_closed=True)),encoding="utf-8")
        shot=root/"preview.png"
        env=env_for(temp)
        env.update(TEMP=temp,TMP=temp,
            DOCUTINE_DATA_DIR=str(profile),CORETINE_EXCHANGE_DIR=str(root/"exchange"),
            DOCUTINE_SHOT=str(shot),DOCUTINE_SHOT_SIZE=f"{w}x680")
        if full:
            mode=DOCS[state]
            if type(mode)==int:
                env["DOCUTINE_POINTER"]=f"wait; wait; left {mode} 59"
            elif mode:
                env["DOCUTINE_SHOW"]=mode
        elif STATES[state]:
            env["DOCUTINE_POINTER"]=STATES[state]
        code=isolated([str(EXE),str(doc)],root,env,45)
        if code or not shot.is_file() or shot.stat().st_size>2*1024*1024:
            raise RuntimeError(f"Docs capture failed ({code}); check debug build and display")
        png=shot.read_bytes()
        if not png.startswith(b"\x89PNG\r\n\x1a\n"):
            raise RuntimeError("Invalid PNG")
        width,height=struct.unpack(">II",png[16:24])
        # Only the menu and ribbon, plus the upper blank paper for popup presets.
        scale=width/w
        if scale<0.95 or scale>3 or abs(height-680*scale)>5:
            raise ValueError("Unexpected viewport. Refusing to export the capture")
        with Image.open(io.BytesIO(png)) as source:
            band=source.crop((0,round(40*scale),width,round((680 if full else 122 if state=="home" else 335)*scale)))
            out=io.BytesIO()
            band.save(out,"PNG")
            png=out.getvalue()
        info=dict(app="docs",screen=state,source="Docs local debug build, synthetic Word document",build=EXE.name,
                  buildMtime=EXE.stat().st_mtime,requestedWidth=w,pixels=list(band.size),theme=theme,requestedState=state)
        return [{"type":"text","text":json.dumps(info,ensure_ascii=False)},
                {"type":"image","mimeType":"image/png","data":base64.b64encode(png).decode()}]

def suite_tool(name,description,listing):
    properties={"app":{"type":"string","enum":["docs",*APPS]}}
    if not listing:
        properties.update(screen={"type":"string","maxLength":80,"default":"home"},
                          width={"type":"integer","enum":WIDTHS,"default":1280},theme={"type":"string","enum":["light","dark"],"default":"light"})
    return {"name":name,"description":description,"inputSchema":{"type":"object","required":["app"],"additionalProperties":False,"properties":properties}}

TOOLS=[TOOL,suite_tool("list_screens","List capture targets. Launches a disposable demo for WebView apps.",True),
       suite_tool("capture_screen","Capture a listed desktop page PNG from a local debug build. Docs uses the existing sign-in and a synthetic document. Other apps use temporary demo data. No uploads.",False)]

def request(m):
    method=m.get("method")
    p=m.get("params") or {}
    if method=="initialize":
        v=p.get("protocolVersion")
        return dict(protocolVersion=v if v in ("2024-11-05","2025-03-26","2025-06-18","2025-11-25") else "2025-06-18",
                    capabilities={"tools":{}},serverInfo={"name":"foliorook-design","version":"2.0.0"})
    if method=="ping":
        return {}
    if method=="tools/list":
        return {"tools":TOOLS}
    if method=="tools/call" and p.get("name") in [t["name"] for t in TOOLS]:
        try:
            args=p.get("arguments",{})
            return {"content":capture(args) if p["name"]=="docs_ribbon" else suite_call(args,p["name"]=="list_screens")}
        except (ValueError,RuntimeError,OSError,subprocess.TimeoutExpired) as ex:
            return {"isError":True,"content":[{"type":"text","text":str(ex)}]}
    raise LookupError("Unsupported method")

if __name__=="__main__":
    for line in sys.stdin.buffer:
        msg={}
        try:
            msg=json.loads(line)
            if not isinstance(msg,dict) or "id" not in msg:
                continue
            reply={"result":request(msg)}
        except Exception as ex:
            reply={"error":{"code":-32601 if isinstance(ex,LookupError) else -32602,"message":str(ex)}}
        print(json.dumps({"jsonrpc":"2.0","id":msg.get("id"),**reply}), flush=True)
