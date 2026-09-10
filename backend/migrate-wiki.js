const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..', 'frontend', 'public', 'lore');
const categoryTypes = {
  characters: 'character',
  poi: 'city',
  buildings: 'building',
  clippings: 'clipping',
  timeline: 'timeline',
  home: 'home',
};

function titleFromFile(fileName) {
  return fileName.replace(/\.md$/i, '').trim();
}

function tagsFor(type, title, content) {
  const tags = [type];
  if (/газет|хроник|губернатор|мэр|выбор/i.test(`${title}\n${content}`)) tags.push('newspaper');
  if (type === 'city') tags.push('Эль-Тарина');
  return [...new Set(tags)];
}

function hasFrontmatter(content) {
  return /^---\r?\n[\s\S]*?\r?\n---\r?\n?/.test(content);
}

function serializeFrontmatter(title, type, tags) {
  return ['---', `title: ${title}`, `tags: [${tags.join(', ')}]`, `type: ${type}`, '---', ''].join('\n');
}

function walk(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const fullPath = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(fullPath) : fullPath.endsWith('.md') ? [fullPath] : [];
  });
}

const pages = [];
for (const filePath of walk(root)) {
  const relative = path.relative(root, filePath);
  const folder = relative.split(path.sep)[0];
  const type = categoryTypes[folder];
  if (!type) continue;
  const fileName = path.basename(filePath);
  const content = fs.readFileSync(filePath, 'utf8');
  if (!hasFrontmatter(content)) {
    fs.writeFileSync(filePath, `${serializeFrontmatter(titleFromFile(fileName), type, tagsFor(type, fileName, content))}${content.trimStart()}`, 'utf8');
  }
  pages.push({ id: fileName, title: titleFromFile(fileName), type, fileName });
}

for (const [folder, type] of Object.entries(categoryTypes)) {
  const folderPages = pages.filter(page => page.type === type);
  const target = path.join(root, folder, 'index.json');
  fs.writeFileSync(target, `${JSON.stringify({ type, pages: folderPages }, null, 2)}\n`, 'utf8');
}
fs.writeFileSync(path.join(root, 'index.json'), `${JSON.stringify({ pages }, null, 2)}\n`, 'utf8');
console.log(`Migrated ${pages.length} wiki pages`);