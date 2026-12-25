import fs from 'node:fs';
import path from 'node:path';
import { bindingHints } from './design-commands.mjs';

// Extract a bounded vocabulary, never arbitrary lines, URLs, file paths or component bodies.
const source = /\.(rs|css|scss|less|vue|svelte|tsx|jsx|dart|swift|kt|qml|html|xml|js|ts)$/i;
const skip = /^(?:\.|node_modules$|target$|out$|dist$|coverage$|vendor$|build$|generated$|androidTest$|tests?$|fixtures?$|Pods$)/i;
const ui = /theme|design|tokens?|typography|colors?|radius|spacing|styles?|palette|global|layout|components?|screen|views?|widgets?|pages?|tailwind/i;
const controls = /\b(Button|TextField|IconButton|Card|NavigationBar|TabBar|AppBar|Scaffold|Dialog|Sidebar|ListView|LazyColumn|HStack|VStack|Row|Column|Grid|TextInput|Dropdown|Switch|Checkbox|Tabs|Toolbar|Badge|Chip|Avatar|Stack|ListTile|input|button|nav|aside|header|footer|main|select|textarea)\b/gi;

function rustPalette(source, token) {
  const text = source.replace(/\/\/[^\n]*/g,'');
  const color = expression => {
    if (expression==='Color32::WHITE') return '#ffffff';
    if (expression==='Color32::BLACK') return '#000000';
    const match = /^(?:Color32::from_rgb|rgb)\(\s*(0x[\da-f]+|\d+),\s*(0x[\da-f]+|\d+),\s*(0x[\da-f]+|\d+)\s*\)$/i.exec(expression);
    if (match && match.slice(1).every(n=>Number(n)<256))
      return '#'+match.slice(1).map(n=>Number(n).toString(16).padStart(2,'0')).join('');
  };
  for (const [,key,n] of text.matchAll(/\bconst\s+([A-Z_0-9]+)\s*:\s*(?:[uf]\d+|usize)\s*=\s*(\d+(?:\.\d*)?)\s*;/g))
    token('base',key,String(Number(n)));
  for (const [,key,value] of text.matchAll(/\bconst\s+(\w+)\s*:\s*Color32\s*=\s*([^;\n]+);/g))
    if (color(value)) token('base',key,color(value));
  // Resolve only literal, positionally matched pairs. Skip computed or ambiguous themes.
  for (const [,names,dark,light] of text.matchAll(/\blet\s*\(([\w,\s]+)\)\s*=\s*if\s+(?:self\.)?dark\s*\{\s*\(([^{}]*)\)\s*\}\s*else\s*\{\s*\(([^{}]*)\)\s*\}/g)) {
    const keys=names.split(',').map(s=>s.trim()).filter(Boolean);
    for (const [theme,body] of [['dark',dark],['light',light]]) {
      const values=body.split(/,(?![^()]*\))/).map(s=>s.trim()).filter(Boolean).map(color);
      if (keys.length===values.length && values.every(Boolean)) keys.forEach((key,i)=>token(theme,key,values[i]));
    }
  }
  for (const [,key,dark,light] of text.matchAll(/\b(\w+)\s*[:=]\s*if\s+(?:self\.)?dark\s*\{([^{}]+)\}\s*else\s*\{([^{}]+)\}/g))
    for (const [theme,value] of [['dark',dark],['light',light]]) {
      const hex=color(value.trim());
      if (hex) token(theme,key,hex);
    }
}

function collectTokens(name, text, tokens, breakpoints) {
  // Limit extraction to design vocabulary and literal values. Do not send selectors or source lines.
  const role = /^(?:bg|chrome2?|canvas|muted|warn|ok|side|surface|face|hover|selected|card|border|text|primary|on-primary|accent|success|warning|danger|info|radius|shadow|titlebar|ctl|fs|fw|pad|gap|space|icon|font|line|window)(?:-(?:\d+|h\d?|xxs|xs|sm|md|small|base|large|lg|x{1,3}l|button|compact|input|full|hairline|tight|snug|size|height|width|weight|card|pill|item|control|popup|surface|strong|fill|hover|body|ui|stroke|close|muted|secondary|disabled|default))*$/;
  function token(theme,key,value) {
    key=key.replace(/([a-z])([A-Z])/g,'$1-$2').toLowerCase().replaceAll('_','-');
    if (key.length>40 || !role.test(key) || value.length>60) return;
    const group=tokens[theme];
    // Do not silently pick a component override as the global theme.
    if (Object.hasOwn(group,key)) {
      if (group[key]!==value) group[key]=null;
    } else if (Object.keys(group).length<52) group[key]=value;
  }
  for (const [,selector,body] of text.matchAll(/(?:^|(?<=[{}]))([^{}]+)\{([^{}]*)\}/g)) {
    const scope=selector.trim();
    const variant=/^(?::root|html)?(?:\.(dark|light)|\[data-(?:theme|density)=["']?(dark|light|compact|comfortable)["']?\])$/i.exec(scope);
    if (!variant && !/^(?::root|html)$/.test(scope)) continue;
    const theme=variant ? (variant[1] || variant[2]).toLowerCase() : 'base';
    tokens[theme] ??= {};

    for (const [,key,v,ref] of body.matchAll(/--([\w-]+)\s*:\s*(#[a-f0-9]{3,8}|none|\d*\.?\d+(?:px|rem|em|%)?|var\(--([\w-]+)\))\s*(?:;|$)/gi))
      if (!ref || (ref.length<=40 && role.test(ref))) token(theme,key,v);
  }
  for (const [,limit] of text.matchAll(/@media[^{]*?\b((?:min|max)-width:\s*\d+(?:px|em|rem))/gi))
    if (limit.length<=38 && breakpoints.size<12) breakpoints.add(limit);
  if (/\.dart$/i.test(name)) {
    for (const [,key,hex] of text.matchAll(/\b(\w+)\s*[:=]\s*(?:const\s+)?Color\(0x([a-f0-9]{8})\)/gi))
      token('base',key,'0x'+hex);
    const prefix = /radius/i.test(path.basename(name))?'radius-':/spacing/i.test(path.basename(name))?'space-':'';
    for (const [,key,n] of text.matchAll(/\bconst\s+(?:(?:double|int)\s+)?(\w+)\s*=\s*(\d+(?:\.\d+)?)\s*;/g))
      token('base',prefix+key,n);
  }
  if (/\.rs$/i.test(name)) rustPalette(text,token);
}

export function analyzeProject({ root, files, bindings = false } = {}) {
  if (bindings && !Array.isArray(files)) throw Error('Select explicit source files for local command hints');
  const hints=[];
  if (typeof root !== 'string' || !path.isAbsolute(root)) throw Error('Specify an absolute UI project root');
  root = fs.realpathSync(root);
  if (path.parse(root).root === root || !fs.statSync(root).isDirectory()) throw Error('Choose a project or UI subdirectory');
  const paths = [];
  let truncated = false;
  if (files !== undefined) {
    if (!Array.isArray(files) || !files.length || files.length > 80) throw Error('Select 1–80 UI files');
    paths.push(...files);
  } else {
    const queue = [''];
    let visited = 0;
    while (queue.length && !truncated) {
      const dir = queue.shift();
      for (const item of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
        if (++visited > 12000) { truncated = true; break; }
        if (item.isSymbolicLink() || skip.test(item.name)) continue;
        const name = path.join(dir, item.name);
        if (item.isDirectory()) queue.push(name);
        else if (item.isFile() && source.test(name) && (ui.test(name) || /\.(css|scss|less|tsx|jsx|vue|svelte|qml|html)$/i.test(name))) paths.push(name);
      }
    }
    const priority = name => /theme|tokens?|color|palette|global|typography/i.test(name) ? 0 : 1;
    paths.sort((a, b) => priority(a) - priority(b) || a.localeCompare(b));
    if (paths.length > 80) { paths.length = 80; truncated = true; }
  }
  const signals = {};
  const tokens = {base:{},dark:{},light:{}};
  const breakpoints = new Set();
  function add(key, value) {
    const counts = signals[key] ??= new Map();
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  const analyzed = [];
  let bytes = 0;
  for (const name of paths) {
    if (typeof name !== 'string' || !source.test(name) || /[:\0]|^[/\\]|(?:^|[/\\])\./.test(name)) throw Error('Invalid UI file');
    const full = path.resolve(root, name);
    if (path.relative(full, fs.realpathSync(full)) !== '') throw Error('UI file must use a canonical path');
    const stat = fs.statSync(full);
    if (!stat.isFile() || stat.size > 256 * 1024 || bytes + stat.size > 4 * 1024 * 1024) {
      if (files) throw Error('UI input too large or not a regular file');
      truncated = true;
      continue;
    }
    const text = fs.readFileSync(full, 'utf8').replace(/\/\*[\s\S]*?\*\//g,'');
    collectTokens(name,text,tokens,breakpoints);
    if (bindings) hints.push(...bindingHints(name,text));
    bytes += stat.size;
    analyzed.push(name);
    add('formats', path.extname(name).slice(1).toLowerCase());
    for (const [value] of text.matchAll(/(?:#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})|0x[\da-f]{8})\b/gi)) add('colors', value.toUpperCase());
    for (const [, prop, val] of text.matchAll(/\b(font-?size|line-?height|border-?radius|cornerRadius|spacing|padding|gap|margin|font-?weight)\s*[:=(]\s*(?:BorderRadius\.circular\(|EdgeInsets\.all\()?(\d+(?:\.\d+)?(?:px|rem|em|sp|dp|%)?)/gi)) add(prop.replaceAll('-', '').toLowerCase(), val);
    for (const [value] of text.matchAll(controls)) add('controls', value.toLowerCase());
    for (const [value] of text.matchAll(/\b(Pretendard|Inter|Noto Sans KR|Roboto|system-ui|SF Pro|Apple SD Gothic Neo|Segoe UI|sans-serif|monospace|serif)\b/gi)) add('fonts', value);
    if (/prefers-color-scheme|darkTheme|ThemeMode\.dark|\.dark\b|isSystemInDarkTheme|colorScheme\s*==\s*\.dark/i.test(text)) add('themes','dark');
  }
  if (!analyzed.length) throw Error('No eligible UI files. Select a narrower UI directory or explicit files.');
  for (const group of Object.values(tokens))
    for (const [key,value] of Object.entries(group)) if (value===null) delete group[key];
  if (Object.keys(tokens.dark).length) add('themes','dark');
  const summary = Object.fromEntries(Object.entries(signals).map(([key, counts]) =>
    [key, [...counts].sort((a,b) => b[1] - a[1]).slice(0, 12).map(([value]) => value)]));
  if (Object.values(tokens).some(t=>Object.keys(t).length)) summary.tokens=tokens;
  if (breakpoints.size) summary.breakpoints=[...breakpoints];
  return { analyzed, truncated, summary, ...(bindings ? {bindingHints:hints} : {}) };
}
