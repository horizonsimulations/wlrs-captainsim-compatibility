#!/usr/bin/env node
'use strict';

// Read-only. Run from any directory with Node.js 18 or newer.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { parseArgs } = require('node:util');

const repo = path.resolve(__dirname, '..');
const packagePath = 'all-in-one-pack/horizonsim-captainsim-b77w-ge90';
const workspace = path.join(repo, packagePath);
const metadata = ['manifest.json', 'layout.json'];
const usage = `node scripts/verify-b77w-package.cjs
node scripts/verify-b77w-package.cjs --installed "<B77W package folder>" --revision <commit>

Default: check the working package against its own layout and manifest.
Installed: also compare every installed file with the named Git revision.
Exit codes: 0 verified, 1 package discrepancies, 2 invalid arguments or unreadable input.`;

function git(...args) {
    return execFileSync('git', args, { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

function inventory(root, errors) {
    const files = new Map();
    function visit(dir) {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            const file = path.join(dir, entry.name);
            const name = path.relative(root, file).split(path.sep).join('/');
            if (entry.isDirectory()) visit(file);
            else if (entry.isFile()) files.set(name, fs.statSync(file).size);
            else errors.push('Unsupported link or special file: ' + name);
        }
    }
    visit(root);
    return files;
}

function checkLayout(files, layout, manifest, errors) {
    if (!Array.isArray(layout?.content)) throw Error('layout.json must contain a content array');
    const listed = new Map();
    let declared = 0n;
    for (const [index, entry] of layout.content.entries()) {
        const name = entry?.path;
        // Never open a path supplied by layout.json. Match against the disk inventory.
        if (typeof name !== 'string' || /[\\:\x00-\x1f]/.test(name) ||
            name.split('/').some(part => !part || part === '.' || part === '..')) {
            errors.push('Invalid layout path at content[' + index + ']: ' + JSON.stringify(name));
            continue;
        }
        const key = name.toLowerCase();
        if (metadata.includes(key)) {
            errors.push('Metadata listed as payload: ' + name);
            continue;
        }
        if (listed.has(key)) {
            errors.push('Duplicate layout path: ' + name + ' conflicts with ' + listed.get(key));
            continue;
        }
        listed.set(key, name);
        if (!files.has(name)) errors.push('Missing file or incorrect casing: ' + name);
        if (!Number.isSafeInteger(entry.size) || entry.size < 0) {
            errors.push('Invalid layout size: ' + name);
        } else {
            declared += BigInt(entry.size);
            if (files.has(name) && files.get(name) !== entry.size) {
                errors.push(`Size mismatch: ${name} (layout ${entry.size}, disk ${files.get(name)})`);
            }
        }
        // FILETIME can exceed the safe integer range. Checkout timestamps are not build dates.
        if (!Number.isInteger(entry.date) || entry.date <= 0) errors.push('Invalid layout date: ' + name);
    }

    let actual = 0n;
    for (const [name, size] of files) {
        if (metadata.includes(name)) continue;
        actual += BigInt(size);
        if (listed.get(name.toLowerCase()) !== name) errors.push('Unlisted file: ' + name);
    }
    const total = manifest?.total_package_size;
    if (typeof total !== 'string' || !/^\d+$/.test(total) ||
        BigInt(total) !== declared || BigInt(total) !== actual) {
        errors.push(`Total mismatch: manifest ${total}, layout ${declared}, disk ${actual}`);
    }
    console.log(`${files.size} files including metadata, ${actual} payload bytes`);
}

function blobId(data, algorithm) {
    return crypto.createHash(algorithm).update('blob ' + data.length + '\0').update(data).digest('hex');
}

function compareRevision(root, files, revision, errors) {
    const commit = git('rev-parse', '--verify', '--end-of-options', revision + '^{commit}').trim();
    const tree = git('ls-tree', '-rz', commit + ':' + packagePath);
    const expected = new Set();
    let normalized = 0;
    for (const row of tree.split('\0')) {
        if (!row) continue;
        const tab = row.indexOf('\t');
        const name = row.slice(tab + 1);
        const [mode, type, id] = row.slice(0, tab).split(' ');
        expected.add(name);
        if (type !== 'blob' || !mode.startsWith('100')) {
            errors.push('Unsupported revision entry: ' + name);
            continue;
        }
        if (!files.has(name)) {
            errors.push('Missing revision file: ' + name);
            continue;
        }
        const data = fs.readFileSync(path.join(root, name));
        const algorithm = id.length === 64 ? 'sha256' : 'sha1';
        if (blobId(data, algorithm) === id) continue;
        // Git stores LF for text. The Windows build includes CRLF and mixed endings.
        // The layout still has to match the actual deployed byte sizes.
        if (/\.(?:cfg|css|flt|fx|html|js|json|sfd|svg|xml)$/i.test(name) && !data.includes(0)) {
            const lf = Buffer.from(data.toString('latin1').replaceAll('\r\n', '\n'), 'latin1');
            if (blobId(lf, algorithm) === id) {
                normalized++;
                continue;
            }
        }
        errors.push('Content differs from revision: ' + name);
    }
    for (const name of files.keys()) {
        if (!expected.has(name)) errors.push('Extra installed file: ' + name);
    }
    console.log(`Git ${commit}: ${expected.size} files, ${normalized} matched after CRLF normalization`);
}

function main() {
    const { values } = parseArgs({ options: {
        installed: { type: 'string' }, revision: { type: 'string' }, help: { type: 'boolean', short: 'h' }
    } });
    if (values.help) return console.log(usage);
    const installed = values.installed !== undefined || values.revision !== undefined;
    if (installed && (!values.installed?.trim() || !values.revision?.trim())) throw Error(usage);
    const root = installed ? path.resolve(values.installed) : workspace;
    console.log((installed ? 'Installed' : 'Workspace') + ' package: ' + root);
    const errors = [];
    const files = inventory(root, errors);
    for (const name of metadata) {
        if (!files.has(name)) throw Error('Missing package metadata: ' + name);
    }
    const json = name => JSON.parse(fs.readFileSync(path.join(root, name), 'utf8').replace(/^\uFEFF/, ''));
    const manifest = json('manifest.json');
    if (typeof manifest?.package_version !== 'string' || !manifest.package_version.trim()) {
        errors.push('Missing or invalid manifest package_version');
    } else {
        console.log('Package version: ' + manifest.package_version);
        if (!installed) {
            const head = JSON.parse(git('show', 'HEAD:' + packagePath + '/manifest.json'));
            if (head.package_version !== manifest.package_version) {
                console.log(`Local version override: ${head.package_version} (HEAD) -> ${manifest.package_version} (workspace only)`);
            }
        }
    }
    checkLayout(files, json('layout.json'), manifest, errors);
    if (installed) compareRevision(root, files, values.revision, errors);
    for (const message of errors) console.error('ERROR: ' + message);
    if (errors.length) {
        console.error(`FAIL: ${errors.length} discrepancies`);
        process.exitCode = 1;
    } else {
        console.log('PASS: package verified');
    }
}

try {
    main();
} catch (error) {
    console.error('ERROR: ' + error.message);
    process.exitCode = 2;
}
