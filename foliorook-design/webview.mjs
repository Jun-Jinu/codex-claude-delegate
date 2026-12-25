// Trusted local suite test helper, never an installed account or an existing browser.
import {readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

const {root,product,width,theme,screen,mode}=JSON.parse(readFileSync('request.json','utf8'));
const {launch,sleep}=await import(pathToFileURL(join(root,'tests/e2e/cdp.mjs')));
const home=join(process.cwd(),'profile');
const allowed={
  workspace:['AI 어시스턴트','메모','자동화','개인 폴더','기업 정보','제품·서비스','표준 양식'],
  mailtine:['모든 받은편지함','임시보관함','보낸편지함','보관함','주소록'],
  caltine:['캘린더','할 일'],
  knowtine:['업무 홈','기록 목록','매뉴얼 보관함','검토 및 승인','질문하기','데이터 관리'],
  helptine:['상담함','문서 찾기','FAQ','상담 현황','품질·평가']
}[product];
const exe=join(root,'target/debug',product+'.exe');
const names=`()=>[...document.querySelectorAll('.sidebar .sb-scroll .nav-item')].filter(e=>e.getClientRects().length&&!e.disabled).map(e=>({e,name:[...e.childNodes].filter(n=>!n.classList?.contains('nav-count')).map(n=>n.textContent).join('').trim()}))`;
let app;
try {
  if(screen!=="home" && !allowed.includes(screen)) throw Error("Unsupported screen. Use list_screens first.");
  app=await launch(exe,{product,home,savedMailAccount:product==='mailtine'});
  await app.setViewport(width,800);
  if(product==='workspace'){
    await app.waitFor("!!document.querySelector('.ws-first,.sidebar .nav-item')",30000);
    if(await app.eval("!!document.querySelector('.ws-first')")) await app.click('샘플로 보기','.ws-first-sample');
  }
  await app.waitFor("!!document.querySelector('main') && !!document.querySelector('.sidebar .nav-item')",30000);
  await sleep(650);
  const visible=await app.eval(`(${names})().map(x=>x.name)`);
  const pages=allowed.filter(label=>visible.filter(p=>p===label).length===1);
  if(mode==='capture'){
    if(screen!=='home'){
      if(pages.filter(p=>p===screen).length!==1) throw Error('Unavailable or ambiguous sidebar page');
      const target=`(${names})().find(x=>x.name===${JSON.stringify(screen)})?.e`;
      await app.eval(target+'?.click()');
      await app.waitFor(target+"?.matches('.active,[aria-current=page],[aria-selected=true]')",6000);
    }
    await app.eval(`(()=>{const r=document.documentElement;r.dataset.theme=${JSON.stringify(theme)};
      for(const key of ['--accent','--primary','--primary-hover','--primary-fill','--primary-fill-hover','--on-primary'])r.style.removeProperty(key);
    })()`);
    await app.eval('document.fonts.ready.then(()=>true)');
    await sleep(650);
    if(!await app.eval(`innerWidth===${width} && document.documentElement.dataset.theme===${JSON.stringify(theme)} && !!document.querySelector('main')`))throw Error('Viewport or theme not applied');
    await app.eval(`document.querySelector('.update-card-close[aria-label="나중에"]')?.click()`);
    await app.waitFor("!document.querySelector('.update-card')",2000);
    await app.screenshot(join(process.cwd(),'preview.png'));
  }
  const active=await app.eval(`(${names})().find(x=>x.e.classList.contains('active'))?.name`);
  if(screen!=='home' && active!==screen) throw Error('Page changed during capture');
  writeFileSync('result.json',JSON.stringify({pages,active}));
} catch(e) {
  writeFileSync('failure.txt',String(e.message).slice(0,160));
  process.exitCode=1;
} finally { if(app)await app.close(); }
