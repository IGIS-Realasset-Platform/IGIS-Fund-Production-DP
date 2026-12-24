import {createHash} from 'node:crypto';
import {cp, mkdir, readFile, readdir, rm, writeFile} from 'node:fs/promises';
import {join} from 'node:path';

export const reviewDirectory = 'public/idm-reviews';
const legacyDirectory = 'public/idm-review';

// The site's shared 404 sends unknown paths to its home page. Keep old
// index files inert, without linking to the active review or its data.
const retiredPage = '<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex,nofollow"><title></title><body></body>\n';
const oldRedirectSha256 = '3d10c9b653c53cb4581f18ea10aaed7f975f28733b751af85fc8a0b5787866e2';
const isPage = file => file === 'index.html' || file.endsWith('/index.html');

async function previousPackage(dir) {
  let entries;
  try { entries = await readdir(dir, {recursive:true, withFileTypes:true}); }
  catch (e) { if (e.code === 'ENOENT') return []; throw e; }
  const files = entries.filter(entry => !entry.isDirectory());
  if (files.some(entry => !entry.isFile())) throw Error('Unexpected review file type');
  const names = files.map(entry => join(entry.parentPath, entry.name).slice(dir.length + 1));
  if (!names.length) return [];
  if (dir.endsWith('/'+legacyDirectory) && !names.includes('review-version.json')) {
    const redirects = [];
    for (const file of names) {
      const content = await readFile(join(dir,file),'utf8');
      if (isPage(file) && content === retiredPage) continue;
      if (!isPage(file) || createHash('sha256').update(content).digest('hex') !== oldRedirectSha256)
        throw Error('Unexpected legacy review file: '+file);
      redirects.push(file);
    }
    return redirects;
  }
  const version = JSON.parse(await readFile(join(dir,'review-version.json'),'utf8'));
  if (version.schemaVersion !== 1 || !version.files?.['review-client.js'] ||
      names.some(file => file !== 'review-version.json' && !Object.hasOwn(version.files,file)))
    throw Error('Unexpected files in '+dir);
  return names;
}

export async function installReview(built, checkout) {
  const destination = join(checkout,reviewDirectory);
  const legacy = join(checkout,legacyDirectory);
  const oldFiles = await previousPackage(legacy);
  await previousPackage(destination);
  await rm(destination,{recursive:true,force:true});
  await mkdir(destination,{recursive:true});
  await cp(built,destination,{recursive:true});
  for (const file of oldFiles) {
    const path = join(legacy,file);
    if (isPage(file)) await writeFile(path,retiredPage);
    else await rm(path);
  }
  return oldFiles.length ? [reviewDirectory,legacyDirectory] : [reviewDirectory];
}
