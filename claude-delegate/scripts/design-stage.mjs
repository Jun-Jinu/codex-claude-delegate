import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';

import { checkAppend } from './design-versions.mjs';
import { comparisonBoard, decisionFile } from './design-comparison.mjs';

const [work,operation,board,comparisonCount,review] = process.argv.slice(2);
const existing = operation === 'append' ? JSON.parse(fs.readFileSync(path.join(work,'canvas.json'),'utf8')) : null;
const root = fs.mkdtempSync(path.join(work, 'artboards-'));
// A blank-canvas resume can reuse boards written by the interrupted attempt.
function stagedNames() {
  return new Set([...fs.readdirSync(root), ...(operation==='resume' ? fs.readdirSync(work) : [])]);
}
const tool = {
  name: 'stage_design',
  description: 'Write a UTF-8 Claude Design file for publish_files. Returns absolute local path. Use canvas.json or a simple .dc.html filename.',
  inputSchema: {type:'object',properties:{name:{type:'string'},content:{type:'string'}},required:['name','content'],additionalProperties:false}
};
let total = 0;
for await (const line of readline.createInterface({input:process.stdin})) {
  const {id, method, params} = JSON.parse(line);
  if (id == null) continue;
  const reply = {jsonrpc:'2.0',id};
  try {
    if (method === 'initialize') reply.result = {protocolVersion:params.protocolVersion,capabilities:{tools:{}},serverInfo:{name:'design-stage',version:'1.0.0'}};
    else if (method === 'ping') reply.result = {};
    else if (method === 'tools/list') reply.result = {tools:[tool]};
    else if (method === 'tools/call' && params.name === tool.name) {
      let {name,content} = params.arguments;
      if (typeof name !== 'string' || !/^(canvas\.json|[a-zA-Z0-9_-]{1,80}\.dc\.html)$/.test(name) || typeof content !== 'string') throw Error('Invalid design file');
      if (operation === 'restore' || (operation === 'revise' && name !== board)) throw Error('Outside the requested board');
      if (existing && Object.hasOwn(existing.boards,name)) throw Error('Use a new filename for variants');
      if (comparisonCount && name===decisionFile) {
        const variants = [...stagedNames()].filter(f=>f.endsWith('.dc.html') && f!==decisionFile);
        if (variants.length!==Number(comparisonCount)) throw Error('Stage all '+comparisonCount+' product boards first');
        content = comparisonBoard(JSON.parse(content),variants,review);
      }
      if (name === 'canvas.json') {
        const canvas = JSON.parse(content);
        if (existing) checkAppend(existing,canvas);
        const staged = stagedNames();
        if (comparisonCount && (!canvas.boards?.[decisionFile] ||
            Object.keys(canvas.boards).length!==Number(comparisonCount)+1 ||
            !Object.keys(canvas.boards).every(f=>staged.has(f))))
          throw Error('Canvas must list every staged board including '+decisionFile);
      }
      total += Buffer.byteLength(content);
      if (total > 2*1024*1024) throw Error('Design size limit exceeded');
      const target = path.join(root,name);
      fs.writeFileSync(target,content,{flag:'wx'});
      reply.result = {content:[{type:'text',text:target}]};
    } else reply.error = {code:-32601,message:'Unknown method'};
  } catch (err) { reply.error = {code:-32602,message:err.message}; }
  console.log(JSON.stringify(reply));
}
