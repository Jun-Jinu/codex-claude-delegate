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

EXE = Path(os.environ.get("FOLIOROOK_DOCS_EXE", ""))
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

def capture(args):
    if not isinstance(args,dict) or args.keys()-{"width","theme","state"}:
        raise ValueError("Only width, theme and state are accepted")
    w,theme,state = args.get("width",1080),args.get("theme","dark"),args.get("state","home")
    if type(w) is not int or w not in WIDTHS or theme not in ("dark","light") or state not in STATES:
        raise ValueError("Unsupported ribbon settings")
    if state!="home" and w>=1120:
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
        env={k:v for k,v in os.environ.items() if k.upper() in {"SYSTEMROOT","WINDIR","COMSPEC","SYSTEMDRIVE","PROGRAMFILES","PROGRAMFILES(X86)","PROGRAMDATA","PATH","LOCALAPPDATA","APPDATA","USERPROFILE","NUMBER_OF_PROCESSORS","PROCESSOR_ARCHITECTURE"}}
        env.update(TEMP=temp,TMP=temp,
            DOCUTINE_DATA_DIR=str(profile),CORETINE_EXCHANGE_DIR=str(root/"exchange"),
            DOCUTINE_SHOT=str(shot),DOCUTINE_SHOT_SIZE=f"{w}x680")
        if STATES[state]:
            env["DOCUTINE_POINTER"]=STATES[state]
        with subprocess.Popen([str(EXE),str(doc)],cwd=temp,env=env,stdin=subprocess.DEVNULL,
                              stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL) as proc:
            try:
                code=proc.wait(timeout=45)
            finally:
                if proc.poll() is None:
                    proc.kill()
                    proc.wait()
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
            band=source.crop((0,round(40*scale),width,round((122 if state=="home" else 335)*scale)))
            out=io.BytesIO()
            band.save(out,"PNG")
            png=out.getvalue()
        info=dict(source="Docs local debug build, synthetic Word document",build=str(EXE),
                  buildMtime=EXE.stat().st_mtime,requestedWidth=w,pixels=list(band.size),theme=theme,requestedState=state)
        return [{"type":"text","text":json.dumps(info,ensure_ascii=False)},
                {"type":"image","mimeType":"image/png","data":base64.b64encode(png).decode()}]

def request(m):
    method=m.get("method")
    p=m.get("params") or {}
    if method=="initialize":
        v=p.get("protocolVersion")
        return dict(protocolVersion=v if v in ("2024-11-05","2025-03-26","2025-06-18","2025-11-25") else "2025-06-18",
                    capabilities={"tools":{}},serverInfo={"name":"foliorook-design","version":"1.0.0"})
    if method=="ping":
        return {}
    if method=="tools/list":
        return {"tools":[TOOL]}
    if method=="tools/call" and p.get("name")==TOOL["name"]:
        try:
            return {"content":capture(p.get("arguments",{}))}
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
