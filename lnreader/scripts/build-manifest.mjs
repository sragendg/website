import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const cfg = JSON.parse(readFileSync('repo.config.json', 'utf8'));
const base = `https://raw.githubusercontent.com/${cfg.username}/${cfg.repo}/${cfg.branch}`;
const manifest = cfg.plugins.map(p => ({
  id: p.id, name: p.name, site: p.site, lang: p.lang, version: p.version,
  url: `${base}/${p.file}`, iconUrl: p.iconUrl || `${base}/${p.icon}`,
}));
mkdirSync('.dist', { recursive: true });
writeFileSync('.dist/plugins.min.json', JSON.stringify(manifest));
console.log('Wrote .dist/plugins.min.json with', manifest.length, 'plugin(s)');
