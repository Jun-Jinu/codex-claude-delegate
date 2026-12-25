import {randomBytes} from 'node:crypto';
import {decisionFile} from './design-comparison.mjs';

// This function also runs in the local preview. Keep it independent of Node.
export function auditRows({commands,widths,forbidden=[]}, boards, rows) {
  if (!Array.isArray(rows) || rows.length!==widths.length*boards.length)
    throw Error('Expected a render for every product board at every requested width');
  const ids=new Map(commands.map(c=>[c.id,c]));
  const names=new Map(commands.map(c=>[c.label,c]));
  const results=[];
  for (const board of boards) for (const width of widths) {
    const row=rows.find(r=>r.board===board && r.width===width);
    if (!row || !Array.isArray(row.errors) || !Array.isArray(row.panels) || !Array.isArray(row.buttons) || row.viewport!==width)
      throw Error('Missing or mismatched render: '+board+' '+width);
    const errors=new Set(row.errors);
    const paths=new Map(commands.map(c=>[c.id,new Set()]));
    const menus=new Map();
    for (const {label,more,panel,shortcut,display} of row.buttons) {
      if (typeof label!=='string'||!label.trim()||typeof display!=='string'||!Array.isArray(more)) throw Error('Invalid button evidence');
      const command=names.get(label);
      if (forbidden.some(term=>display.includes(term)||label.includes(term)) ||
          (command && names.has(display) && label!==display)) errors.add('명령 표시 불일치 '+label+' / '+display);
      if (!command && !more.length) errors.add('미등록 명령 '+label);
      if (shortcut && command?.shortcut!==shortcut) errors.add('단축키 불일치 '+label+' '+shortcut);
      if (more.length) {
        if (panel || menus.has(label)) errors.add('모호한 메뉴 '+label);
        menus.set(label,more);
        for (const id of more) {
          if (!ids.has(id)) errors.add('미등록 메뉴 항목 '+id);
          else paths.get(id).add(label);
        }
      }
      if (command) paths.get(command.id).add(panel || '직접');
    }
    for (const {label,panel} of row.buttons) {
      if (panel && (!row.panels.includes(panel) || !menus.get(panel)?.includes(names.get(label)?.id)))
        errors.add('열린 메뉴 경로 불일치 '+panel+' → '+label);
    }
    for (const panel of row.panels) {
      if (!menus.has(panel)) errors.add('열기 버튼 없음 '+panel);
      for (const id of menus.get(panel)??[]) {
        const name=ids.get(id)?.label;
        if (!row.buttons.some(b=>b.panel===panel && b.label===name))
          errors.add('열린 메뉴 누락 '+panel+' → '+(name||id));
      }
    }
    const routes=commands.map(c=>{
      const destinations=[...paths.get(c.id)];
      if (!destinations.length) errors.add('누락 '+c.label);
      return {id:c.id,from:c.from,to:destinations};
    });
    results.push({board,width,errors:[...errors],routes});
  }
  return results;
}

export function reviewSpec(snapshot,snapshotHash) {
  if (!snapshot.review) throw Error('This design has no command review');
  const layout=JSON.parse(snapshot.files['canvas.json']).boards;
  const boards=Object.keys(layout).filter(name=>name!==decisionFile);
  if (!boards.length) throw Error('No product mockups');
  return {review:snapshot.review,boards,version:snapshot.version,snapshotHash};
}

export function verifyMeasurements(snapshot,hash,measurements) {
  const spec=reviewSpec(snapshot,hash);
  if (measurements?.version!==spec.version || measurements?.snapshotHash!==hash)
    throw Error('Render evidence must match this snapshot and version');
  const results=auditRows(spec.review,spec.boards,measurements.rows);
  const failed=results.filter(r=>r.errors.length);
  if (failed.length) throw Error('Unresolved design findings: '+JSON.stringify(failed.map(({board,width,errors})=>({board,width,errors}))));
  return results;
}

function inspectBoard(frame,board,width) {
  const d=frame.contentDocument;
  const viewport=d.documentElement.clientWidth;
  const rect=e=>e.getBoundingClientRect();
  const css=e=>d.defaultView.getComputedStyle(e);
  function visible(e) {
    if (!e.offsetWidth||!e.offsetHeight||css(e).visibility!=='visible') return false;
    for (let p=e;p;p=p.parentElement) if (css(p).opacity==='0'||p.hidden) return false;
    return true;
  }
  const errors=[];
  const bars=[...d.querySelectorAll('[data-toolbar]')].filter(visible);
  if (bars.length!==1) errors.push('명령 영역 수 '+bars.length);
  const buttons=[],panels=[];
  const bounds=[];
  if (d.documentElement.scrollWidth>width+1) errors.push('화면 가로 넘침');
  for (const bar of bars) {
    for (const panel of [...bar.querySelectorAll('[data-panel]')].filter(visible))
      panels.push(panel.getAttribute('data-panel'));
    if ([...bar.querySelectorAll('input,select,textarea,a[href],[role=button]:not(button)')].some(visible))
      errors.push('버튼이 아닌 명령 확인 필요');
    for (const el of [...bar.querySelectorAll('button')].filter(visible)) {
      const label=el.getAttribute('aria-label')?.trim()||'';
      if (!label) { errors.push('이름 없는 버튼'); continue; }
      const more=(el.dataset.more||'').split(/\s+/).filter(Boolean);
      const panel=el.closest('[data-panel]')?.getAttribute('data-panel')||'';
      const text=[el.innerText,el.title,el.getAttribute('aria-keyshortcuts')].filter(Boolean).join(' ');
      const shortcut=text.match(/(?:Ctrl|Alt|Shift|Cmd|Meta)(?:\s*\+\s*(?:Ctrl|Alt|Shift|Cmd|Meta))*\s*\+\s*(?:\w+|[^\s])/i)?.[0]?.replace(/\s/g,'');
      buttons.push({label,more,panel,shortcut,display:el.innerText.trim().replace(/\s+/g,' ')});
      const b=rect(el);
      let clipped=b.left< -1||b.top< -1||b.right>width+1||b.bottom>frame.height*1+1||
        el.scrollWidth>el.clientWidth+1||el.scrollHeight>el.clientHeight+1;
      for (let p=el.parentElement;p;p=p.parentElement) {
        const box=rect(p),s=css(p);
        if ((s.overflowX!=='visible'&&(b.left<box.left-1||b.right>box.right+1))||
            (s.overflowY!=='visible'&&(b.top<box.top-1||b.bottom>box.bottom+1))) clipped=true;
      }
      if (clipped) errors.push('잘림 '+label);
      for (const [other,a] of bounds)
        if (Math.min(a.right,b.right)-Math.max(a.left,b.left)>1 && Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)
          errors.push('버튼 겹침 '+other+' / '+label);
      bounds.push([label,b]);
    }
  }
  if (!buttons.length) errors.push('보이는 명령 없음');
  return {board,width,viewport,buttons,panels,errors};
}

function runPreview({review,boards,version,snapshotHash,sources}) {
  const el=(parent,tag,text)=>{
    const child=document.createElement(tag);
    if (text!==undefined) child.textContent=text;
    parent.append(child);
    return child;
  };
  const main=document.querySelector('main'),nav=document.querySelector('nav');
  const zoom=document.querySelector('#zoom');
  function fit() {
    for (const frame of main.querySelectorAll('iframe')) {
      const pane=frame.parentElement;
      if (!pane.clientWidth) continue;
      const scale=zoom.checked?Math.min(1,pane.clientWidth/Number(frame.width)):1;
      frame.style.transform='scale('+scale+')';
      pane.style.height=scale<1?Math.ceil(scale*Number(frame.height))+'px':'auto';
      pane.style.overflow=scale<1?'hidden':'auto';
    }
  }
  const pending=[];
  for (const [i,board] of boards.entries()) {
    const section=el(main,'section');
    const tab=el(nav,'button',sources[i].title||board.replace(/\.dc\.html$/,''));
    tab.onclick=()=>{
      for (const s of main.children) s.hidden=s!==section;
      for (const b of nav.children) b.setAttribute('aria-pressed',String(b===tab));
      fit();
    };
    for (const width of review.widths) {
      const title=el(section,'h2',width+'px');
      const pane=el(section,'div');
      const frame=document.createElement('iframe');
      frame.setAttribute('sandbox','allow-same-origin');
      frame.setAttribute('inert','');
      frame.width=width;
      frame.height=sources[i].height;
      frame.title=title.textContent;
      pending.push(new Promise((resolve,reject)=>{
        frame.onload=async()=>{
          try {
            await frame.contentDocument.fonts.ready;
            resolve(inspectBoard(frame,board,width));
          } catch(error) { reject(error); }
        };
      }));
      frame.srcdoc='<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src \'none\';style-src \'unsafe-inline\';img-src data:;base-uri \'none\';form-action \'none\'">'+sources[i].html;
      pane.append(frame);
    }
  }
  Promise.all(pending).then(rows=>{
    const results=auditRows(review,boards,rows);
    const titles=main.querySelectorAll('h2');
    results.forEach(({errors,routes},i)=>{
      const title=titles[i];
      title.textContent+='　'+(errors.length?errors.join(' / '):'명령 '+routes.length+'개 확인');
      if (errors.length) title.className='error';
      const details=document.createElement('details');
      el(details,'summary','명령별 이동 경로');
      const table=el(details,'table');
      for (const route of routes) {
        const cmd=review.commands.find(c=>c.id===route.id),tr=el(table,'tr');
        for (const v of [cmd.label,cmd.from,'→',route.to.join(' / ')||'누락',cmd.shortcut||'']) el(tr,'td',v);
      }
      title.nextElementSibling.after(details);
    });
    document.querySelector('textarea').value=JSON.stringify({version,snapshotHash,rows});
    const passed=results.filter(r=>!r.errors.length).length;
    document.querySelector('output').textContent=passed+' / '+rows.length+'개 화면 통과';
    nav.firstElementChild.click();
    zoom.onchange=fit;
    addEventListener('resize',fit);
  }).catch(e=>{document.querySelector('output').textContent=e.message});
}

// The runner never executes an uploaded script. Only the fixed parent measures the sandbox.
export function previewHtml(snapshot,hash) {
  const spec=reviewSpec(snapshot,hash);
  const layout=JSON.parse(snapshot.files['canvas.json']).boards;
  const sources=spec.boards.map(name=>{
    const {h,title}=layout[name];
    if (!Number.isInteger(h)||h<1||h>6000) throw Error('Expected a board height in CSS pixels');
    const html=snapshot.files[name].replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi,'')
      .replace(/<\/?(?:x-dc|helmet)\b[^>]*>/gi,'').replace(/<!doctype html>/i,'');
    if (/<(?:script|iframe|object|embed|link|base|form)\b|<meta[^>]*http-equiv|\son\w+\s*=|@import\b/i.test(html))
      throw Error('Static preview requires self-contained product markup: '+name);
    return {html,height:h,title};
  });
  const nonce=randomBytes(18).toString('base64');
  const data=JSON.stringify({...spec,sources}).replaceAll('<','\\u003c');
  return `<!doctype html><html lang="ko"><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline';img-src data:;script-src 'nonce-${nonce}';frame-src 'self' about:;base-uri 'none';form-action 'none'">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>리본 및 메뉴 검증</title><style>
body{margin:24px;background:#f3f5f8;color:#172539;font:14px/1.5 system-ui,sans-serif}
h1{font-size:23px}h2{font-size:15px;margin-top:22px}.error{color:#a02726}
nav{display:flex;flex-wrap:wrap;gap:6px}button{padding:9px 14px;border:1px solid #d5dce6;color:#173459;background:white;border-radius:6px;cursor:pointer}
button[aria-pressed=true]{background:#183d70;color:white}section>div{overflow-x:auto}iframe{border:0;display:block;pointer-events:none;transform-origin:top left}
details{margin:12px 0}summary{cursor:pointer}textarea{width:98%}td{padding:4px 16px;border-bottom:1px solid #d8dfe8}
</style><h1>시안별 명령과 화면 너비　<output>측정 중</output></h1>
<p>접힌 메뉴는 시안에 표시된 진입 경로를 검사합니다. 실제 앱의 클릭 동작과 단축키는 따로 확인하세요.</p>
<nav></nav><p><label><input type="checkbox" id="zoom" checked> 창 너비에 맞춰 보기</label></p><main></main><details><summary>검증용 JSON</summary><textarea readonly></textarea></details>
<script nonce="${nonce}">${auditRows};${inspectBoard};(${runPreview})(${data})</script></html>`;
}
