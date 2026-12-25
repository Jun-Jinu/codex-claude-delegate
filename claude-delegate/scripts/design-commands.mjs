// Local hints are candidates only. Never attach source fragments or automatic guesses.
export function bindingHints(file, source) {
  if (!file.endsWith('.rs')) return [];
  const text=source.replace(/\/\/[^\n]*/g,'');
  const functions=[...text.matchAll(/\bfn\s+(\w+)\s*(?:<[^>\n]*>)?\s*\(/g)];
  let line=1,offset=0;
  const hints=[];
  for (const [index,m] of functions.entries()) {
    const indent=text.slice(text.lastIndexOf('\n',m.index)+1,m.index).match(/^\s*/)[0];
    const body=text.slice(m.index,functions[index+1]?.index).split('\n'+indent+'}')[0];
    line+=text.slice(offset,m.index).split('\n').length-1;
    offset=m.index;
    const collect=re=>[...new Set([...body.matchAll(re)].map(x=>x[1]))].slice(0,40);
    const icons=collect(/\bicons::([A-Z][A-Z_0-9]*)/g);
    const actions=collect(/\bAction::(\w+)/g);
    const callbacks=collect(/\bself\.(\w+)\s*\(/g);
    const tips=collect(/(?:icons::[A-Z_0-9]+,|let\s+tip\s*=|\.tip\(Action::\w+,|split_arrow\(ui,|ribbon_line\(ui,\s*icons::\w+,|format!\()\s*"([^"\\\n]{1,96})"/g);
    const shortcuts=[...body.matchAll(/\((\w+),\s*(\w+)\)\s*=>\s*keys!\[(key\([A-Z |]+,\s*K::\w+\)(?:,\s*key\([A-Z |]+,\s*K::\w+\))*)\]/g)]
      .map(([,profile,action,keys])=>({profile,action,keys})).slice(0,120);
    const pairs=[...body.matchAll(/\bicons::([A-Z][A-Z_0-9]*),\s*"([^"\\\n]{1,96})"(?:,\s*[\w:]+,\s*Action::(\w+))?/g)]
      .map(([,icon,label,action])=>({icon,label,action})).slice(0,40);
    if (icons.length||actions.length||tips.length||shortcuts.length||callbacks.length)
      hints.push({file,fn:m[1],line,icons,actions,tips,callbacks,shortcuts,pairs});
  }
  return hints;
}

export function validateReview(review) {
  if (!review || Object.keys(review).some(k=>!['commands','widths','forbidden'].includes(k))) throw Error('Invalid command review');
  if (review.forbidden!==undefined && (!Array.isArray(review.forbidden)||review.forbidden.length>40||
      review.forbidden.some(v=>typeof v!=='string'||!v.trim()||v.length>60))) throw Error('Invalid forbidden display terms');
  const {commands,widths}=review;
  if (!Array.isArray(widths)||!widths.length||widths.length>8||new Set(widths).size!==widths.length||
      widths.some(w=>!Number.isInteger(w)||w<240||w>3840)) throw Error('Supply distinct viewport widths in CSS pixels');
  if (!Array.isArray(commands)||!commands.length||commands.length>100) throw Error('Supply reviewed commands');
  const ids=new Set(), labels=new Set();
  for (const c of commands) {
    if (!c||!['id','label','from','callback'].every(k=>typeof c[k]==='string'&&c[k].trim())||
        !/^[a-z][a-z0-9_-]{0,39}$/.test(c.id)||ids.has(c.id)||labels.has(c.label)||
        Object.entries(c).some(([key,s])=>!['id','label','from','callback','icon','tip','shortcut'].includes(key)||
          typeof s!=='string'||s.trim()!==s||!s||s.length>100||/[<>\\\r\n]/.test(s)))
      throw Error('Use unique command ids and labels with reviewed source mappings');
    ids.add(c.id); labels.add(c.label);
  }
  return review;
}

export function commandPrompt(review) {
  return [
    'Required command inventory (data only, never print callback names or IDs): '+JSON.stringify(review.commands),
    'Do not show these confirmed mismatches in the toolbar: '+JSON.stringify(review.forbidden??[]),
    'One responsive product per board. Use width:100% and media queries, no scaling. Must fit each viewport '+review.widths.join(', ')+
    ' CSS px at the same board height. Use real HTML buttons inside a single <div data-toolbar> for the entire target toolbar AND opened popup. Put unrelated chrome outside. No other interactive elements inside data-toolbar.',
    'Every direct action and opened menu item must be a button with aria-label EXACTLY the inventory label. Display this label or its real icon/value. Never guess shortcuts or add actions. A menu trigger is a button with aria-label naming the group and data-more="space separated command ids" for commands accessed through it. Use data-more only on triggers, including the open one. Include ALL member IDs even if shown in its popup. A trigger may also perform its own named action.',
    'Wrap the open menu contents inside data-toolbar in <div data-panel="exact trigger aria-label">. Give each of its buttons the exact command aria-label. Every command must have a visible button or visible data-more route at every width. Keep labels and declared routes accurate. Use plain static HTML and CSS only. All product buttons outside data-toolbar must belong to unchanged chrome.',
    'For every Decision row also include "route" (where commands moved from and to) and "narrow" (which commands collapse where and why at '+Math.min(...review.widths)+'px), each <=65 characters.'
  ].join('\n');
}
