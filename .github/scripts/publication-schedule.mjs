import fs from 'node:fs';
import path from 'node:path';

const root = process.argv[2] || '_site';
const now = process.argv[3] ? new Date(process.argv[3]) : new Date();
if (!Number.isFinite(+now)) throw new Error('Data de execucao invalida');

const schedule = new Map([
  [60, '2026-12-22T08:05:00-03:00'],
  [61, '2026-12-25T08:05:00-03:00'],
  [62, '2026-12-28T08:05:00-03:00'],
  [63, '2026-12-31T08:05:00-03:00'],
  [64, '2027-01-03T08:05:00-03:00'],
  [65, '2027-01-06T08:05:00-03:00'],
  [66, '2027-01-09T08:05:00-03:00'],
  [67, '2027-01-12T08:05:00-03:00'],
  [68, '2027-01-15T08:05:00-03:00'],
]);

const pending = new Set([...schedule].filter(([, date]) => now < new Date(date)).map(([num]) => num));
const languages = [
  {prefix: '', locale: 'pt-BR', count: 'edições', search: 'index.js'},
  {prefix: 'en', locale: 'en-US', count: 'editions', search: 'index-en.js'},
  {prefix: 'es', locale: 'es-ES', count: 'ediciones', search: 'index-es.js'}
];
const read = p => fs.readFileSync(p, 'utf8');
const write = (p, s) => fs.writeFileSync(p, s, 'utf8');
const dateText = (iso, locale) => {
  const d = new Date(iso);
  const month = new Intl.DateTimeFormat(locale, {month:'long', timeZone:'America/Fortaleza'}).format(d);
  return month[0].toUpperCase() + month.slice(1) + ' ' + Number(iso.slice(8,10)) + ', ' + iso.slice(0,4);
};
const rssDate = iso => {
  const d = new Date(iso);
  const parts = new Intl.DateTimeFormat('en-GB', {weekday:'short', day:'2-digit', month:'short', year:'numeric', timeZone:'America/Fortaleza'}).formatToParts(d);
  const get = type => parts.find(v=>v.type===type).value;
  return `${get('weekday')}, ${get('day')} ${get('month')} ${get('year')} 08:05:00 -0300`;
};

for (const lang of languages) {
  const base = path.join(root, lang.prefix);
  const newsletter = path.join(base,'newsletter','index.html');
  let html = read(newsletter);
  let cardCount = 0;
  html = html.replace(/<li\b[^>]*\bdata-number="(\d+)"[^>]*>[\s\S]*?<\/li>/g, (card, number) => {
    const n = Number(number);
    if (pending.has(n)) return '';
    cardCount++;
    if (!schedule.has(n)) return card;
    const iso = schedule.get(n);
    const replacement = `<span class="edition-number">Ed. #${number} - <time datetime="${iso.slice(0,10)}">${dateText(iso, lang.locale)}</time></span>`;
    if (!/<span class="edition-number">[\s\S]*?<\/span>/.test(card)) throw new Error('Formato de cartao inesperado:'+n);
    return card.replace(/<span class="edition-number">[\s\S]*?<\/span>/, replacement);
  });
  if (!cardCount) throw new Error('Nenhuma edicao encontrada: ' + newsletter);
  html = html.replace(/(<p id="results"[^>]*>)[\s\S]*?(<\/p>)/, `$1${cardCount} ${lang.count}$2`);
  write(newsletter, html);

  const rss = path.join(base,'feed.xml');
  let xml = read(rss);
  xml = xml.replace(/<item>[\s\S]*?<\/item>/g, item => {
    const match = item.match(/<link>[^<]*\/edicoes\/(\d+)\/<\/link>/);
    if (!match) return item;
    const n = Number(match[1]);
    if (pending.has(n)) return '';
    if (!schedule.has(n)) return item;
    const pub = '<pubDate>' + rssDate(schedule.get(n)) + '</pubDate>';
    return /<pubDate>[\s\S]*?<\/pubDate>/.test(item)
      ? item.replace(/<pubDate>[\s\S]*?<\/pubDate>/, pub)
      : item.replace('</item>', pub + '</item>');
  });
  write(rss, xml);

  const indexPath = path.join(root,'assets',lang.search);
  const indexSource = read(indexPath);
  const match = indexSource.match(/^\s*const editionIndex\s*=\s*([\s\S]*);\s*$/);
  if (!match) throw new Error('Formato inesperado do indice de busca: ' + indexPath);
  const index = JSON.parse(match[1]);
  for (const n of pending) {
    delete index[String(n)];
    // Only remove generated site files, not the repository's source archive.
    fs.rmSync(path.join(base,'edicoes',String(n)), {recursive:true,force:true});
  }
  write(indexPath, 'const editionIndex = ' + JSON.stringify(index) + ';\n');
}
for (const n of pending) {
  for (const ext of ['jpg','webp','png']) fs.rmSync(path.join(root,'assets',n+'.'+ext),{force:true});
  fs.rmSync(path.join(root,'assets',`Notas_Ed_${n}.png`),{force:true});
}
console.log('Edicoes aguardando publicacao:', [...pending].join(', ') || 'nenhuma');
