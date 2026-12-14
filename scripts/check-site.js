const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const load = (file, name) => vm.runInNewContext(read(file) + '\n' + name);
const data = load('data.js', 'portfolioData');
const manifest = load('photo-manifest.js', 'photoManifest');
const available = new Set();
const errors = [];

function checkAsset(file, label) {
    if (!file || /^(?:[a-z]+:|\/)|(?:^|\/)\.\.(?:\/|$)/i.test(file) ||
        !fs.statSync(path.join(root, file), { throwIfNoEntry: false })?.isFile()) {
        errors.push(`${label}: missing or invalid local file: ${file}`);
    }
}

const ids = new Set(data.projects.map(project => project.id));
if (!ids.size || ids.size !== data.projects.length) errors.push('Missing or duplicate project IDs');
for (const id of Object.keys(manifest)) {
    if (!ids.has(id)) errors.push('Unknown project in manifest: ' + id);
}
for (const id of ids) {
    const photos = manifest[id];
    if (!Array.isArray(photos) || !photos.length) {
        errors.push('Missing or empty project: ' + id);
        continue;
    }
    for (const photo of photos) {
        if (!photo.file?.startsWith(id + '/') || available.has(photo.file) ||
            !photo.optimized?.startsWith(id + '/') || !photo.optimized.endsWith('.webp') ||
            ![photo.width, photo.height].every(n => Number.isInteger(n) && n > 0)) {
            errors.push('Invalid manifest entry: ' + JSON.stringify(photo));
        }
        available.add(photo.file);
        checkAsset('photos-optimized/' + photo.optimized, photo.file);
        for (const variant of photo.variants) {
            checkAsset('photos-optimized/' + variant.file, photo.file);
        }
    }
}
for (const file of data.homePhotoFiles) {
    if (!available.has(file)) errors.push('Missing featured photo: ' + file);
}
checkAsset(data.avatar?.file, 'Avatar');
const fonts = [...read('index.html').matchAll(/url\('(fonts\/[^']+\.woff2)'\)/g)];
if (fonts.length !== 3) errors.push('Expected three local font faces');
for (const [, file] of fonts) checkAsset(file, 'Font');
for (const family of ['ebgaramond', 'notoserifsc']) checkAsset(`fonts/${family}-OFL.txt`, 'Font license');
const cover = read('index.html').match(/<meta\s+property="og:image"\s+content="([^"]+)"/i);
checkAsset(cover?.[1], 'Share cover');
if (errors.length) {
    console.error(errors.join('\n'));
    process.exitCode = 1;
} else {
    console.log(`Site check passed: ${ids.size} projects, ${available.size} photos`);
}
