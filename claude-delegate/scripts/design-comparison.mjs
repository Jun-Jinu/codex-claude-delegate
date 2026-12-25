// The decision board is supporting material. Only actual alternatives can be implemented.
export const decisionFile = 'Decision.dc.html';
const maxima = [30,25,20,10,10,5];

export function comparisonPrompt(count, review) {
  return [
    'Create '+count+' comparable product mockups PLUS one separate decision board. Use the same viewport, data and task. Keep all mandatory flows, theme and unaffected chrome. Vary task structure, hierarchy or interaction, never just cosmetics.',
    'Before designing, identify the current layout, constraints, user pain and uncertainties from supplied evidence. Do not invent measurements, sources, or user research. Keep commentary outside the mockups. Use distinct descriptive canvas titles.',
    'Use stage_design for each mockup first. Then use stage_design with name Decision.dc.html and content a JSON STRING (not HTML) in the language of the brief:',
    '{"baseline":"observed current layout and problem or explicit assumption","winner":"B.dc.html","why":"specific evidence linking winner to goal and tradeoff versus runner-up","check":"risk and next validation","rows":[{"file":"A.dc.html","name":"short concept","change":"structural change","benefit":"why it helps","cost":"tradeoff","scores":[25,20,16,8,9,4]}]}',
    'One row per actual variant in canvas order. Score integers for goal / consistency / efficiency / readability / accessibility / feasibility out of 30/25/20/10/10/5 respectively. Recommend a highest total. Each row text <= 65 characters, name <= 22. Baseline, why and check each <= 180. Label estimates honestly.',
    'The tool generates a visible Korean comparison board from this data. Include Decision.dc.html in canvas.json and upload it too. Size it 1160 x '+decisionHeight(count,review)+' at top left. Arrange variants below with ample gaps. No overlap. Stage canvas.json last, then publish all files together once.'
  ].join('\n');
}

export const decisionHeight = (count,review) => 550 + (review ? 258 : 146) * count;
const esc = value => value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  .replaceAll('{','&#123;').replaceAll('}','&#125;');

export function comparisonBoard(data, variants, review) {
  const {baseline, winner, why, check, rows} = data;
  const valid = (v, max) => typeof v === 'string' && v.trim() && [...v].length <= max;
  if (![baseline,why,check].every(v=>valid(v,180)) || !Array.isArray(rows) || rows.length !== variants.length ||
      !variants.includes(winner) || new Set(rows.map(r=>r.file)).size !== rows.length)
    throw Error('Supply baseline, why, check, winner and one row per staged mockup: '+variants.join(', '));
  const totals = rows.map(r=>{
    if (review && (![r.route,r.narrow].every(v=>valid(v,65)) || r.route===r.narrow))
      throw Error('Give a command route and a distinct narrow-width rule per variant');
    if (!variants.includes(r.file) || !valid(r.name,22) || ![r.change,r.benefit,r.cost].every(v=>valid(v,65)) ||
        !Array.isArray(r.scores) || r.scores.length!==maxima.length ||
        !r.scores.every((n,i)=>Number.isInteger(n) && n>=0 && n<=maxima[i]))
      throw Error('Check text lengths, board filename and six scores in row '+r.file);
    return r.scores.reduce((a,b)=>a+b,0);
  });
  const best = rows.findIndex(r=>r.file===winner);
  if (totals[best]!==Math.max(...totals)) throw Error('Align recommendation with highest total');
  const items = rows.map((r,i)=>`
    <div style="display:grid;grid-template-columns:200px 1fr 196px;gap:22px;align-items:center;min-height:140px;border-top:1px solid #d7dce2;background:${i===best?'#edf5ff':'#fff'};padding:0 18px">
      <div><b style="color:#1b58ae">${esc(r.file.slice(0,-8))}${i===best?' / 추천':''}</b><div style="font-size:19px;font-weight:700">${esc(r.name)}</div></div>
      <div style="padding:12px 0"><div><b>변경</b>　${esc(r.change)}</div><div><b>효과</b>　${esc(r.benefit)}</div><div style="color:#536174"><b>한계</b>　${esc(r.cost)}</div>${review ? `<div data-route="${r.file}"><b>명령 이동</b>　${esc(r.route)}</div><div data-narrow="${r.file}"><b>좁은 창</b>　${esc(r.narrow)}</div>` : ''}</div>
      <div><b style="font-size:26px">${totals[i]}점</b><div>${r.scores.join(' / ')}</div></div>
    </div>`).join('');
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>시안 비교와 추천</title><script src="./support.js"></script></head><body><x-dc>
<helmet><style>body{margin:0}</style></helmet>
<div data-design-winner="${winner}" style="width:1160px;height:${decisionHeight(rows.length,review)}px;box-sizing:border-box;padding:36px;background:white;color:#172439;font:16px/1.42 Pretendard,'Malgun Gothic',sans-serif;overflow-wrap:anywhere">
<div style="font-size:16px;font-weight:700;color:#1b58ae">시안 비교 / 설계 판단</div>
<div style="font-size:32px;font-weight:750;margin:10px 0 16px">추천　${esc(winner.slice(0,-8))}　${esc(rows[best].name)}</div>
<div style="margin-bottom:12px"><b>현재 기준</b>　${esc(baseline)}</div>
<div style="margin-bottom:12px"><b>추천 근거</b>　${esc(why)}</div>
<div style="margin-bottom:24px"><b>검증 필요</b>　${esc(check)}</div>
<div style="font-size:15px;color:#526178;margin-bottom:14px">목표 30 / 일관성 25 / 효율 20 / 가독성 10 / 접근성 10 / 구현 용이성 5　　예상 효과와 점수는 설계 평가입니다.</div>
${items}</div></x-dc></body></html>`;
}
