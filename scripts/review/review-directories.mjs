import {cp, mkdir, readFile, readdir, rm, writeFile} from 'node:fs/promises';
import {join} from 'node:path';

export const reviewDirectory = 'public/idm-reviews';
const legacyDirectory = 'public/idm-review';

// The first publication retires the old package, leaving only its page links.
const redirect = `<!doctype html><html lang="ko"><meta charset="utf-8">
<meta name="robots" content="noindex,nofollow"><title>IGIS 프로젝트</title>
<script>
const url = new URL(location.href);
url.pathname = '/idm-reviews/' + url.pathname.slice('/idm-review/'.length);
location.replace(url.href);
</script><a href="/idm-reviews/">IGIS 프로젝트</a></html>
`;

async function previousPackage(dir) {
  let entries;
  try { entries = await readdir(dir, {recursive:true, withFileTypes:true}); }
  catch (e) { if (e.code === 'ENOENT') return []; throw e; }
  const files = entries.filter(entry => !entry.isDirectory());
  if (files.some(entry => !entry.isFile())) throw Error('Unexpected review file type');
  const names = files.map(entry => join(entry.parentPath, entry.name).slice(dir.length + 1));
  if (!names.length) return [];
  if (dir.endsWith('/'+legacyDirectory) && !names.includes('review-version.json')) {
    for (const file of names) {
      if (!file.endsWith('index.html') || await readFile(join(dir,file),'utf8') !== redirect)
        throw Error('Unexpected legacy review file: '+file);
    }
    return [];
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
    if (file === 'index.html' || file.endsWith('/index.html')) await writeFile(path,redirect);
    else await rm(path);
  }
  return oldFiles.length ? [reviewDirectory,legacyDirectory] : [reviewDirectory];
}
