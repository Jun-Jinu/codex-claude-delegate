import fs from 'node:fs';
import path from 'node:path';

// Extract a bounded vocabulary, never arbitrary lines, URLs, file paths or component bodies.
const source = /\.(css|scss|less|vue|svelte|tsx|jsx|dart|swift|kt|qml|html|xml|js|ts)$/i;
const skip = /^(?:\.|node_modules$|target$|out$|dist$|coverage$|vendor$|build$|generated$|androidTest$|tests?$|fixtures?$|Pods$)/i;
const ui = /theme|design|tokens?|typography|colors?|styles?|palette|global|layout|components?|screen|views?|widgets?|pages?|tailwind/i;
const controls = /\b(Button|TextField|IconButton|Card|NavigationBar|TabBar|AppBar|Scaffold|Dialog|Sidebar|ListView|LazyColumn|HStack|VStack|Row|Column|Grid|TextInput|Dropdown|Switch|Checkbox|Tabs|Toolbar|Badge|Chip|Avatar|Stack|ListTile|input|button|nav|aside|header|footer|main|select|textarea)\b/gi;

export function analyzeProject({ root, files } = {}) {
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
    const text = fs.readFileSync(full, 'utf8');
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
  const summary = Object.fromEntries(Object.entries(signals).map(([key, counts]) =>
    [key, [...counts].sort((a,b) => b[1] - a[1]).slice(0, 12).map(([value]) => value)]));
  return { analyzed, truncated, summary };
}
