'use strict';

// A small, isolated Git repository exercises both verifier modes without MSFS.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync, spawnSync } = require('node:child_process');

test('B77W package verification is read-only and independent of current workspace edits', t => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'b77w-check-'));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const work = path.join(root, 'all-in-one-pack', 'horizonsim-captainsim-b77w-ge90');
    const installed = path.join(root, 'Community fixture');
    const verifier = path.join(root, 'scripts', 'verify-b77w-package.cjs');
    fs.mkdirSync(path.dirname(verifier));
    fs.copyFileSync(path.join(__dirname, path.basename(verifier)), verifier);
    fs.mkdirSync(work, { recursive: true });
    const write = (dir, file, value) => fs.writeFileSync(path.join(dir, file), value);
    const entries = [{ path: 'panel.js', size: 4, date: 123 }, { path: 'font.ttf', size: 3, date: 123 }];
    const layout = content => write(work, 'layout.json', JSON.stringify({ content }));
    const manifest = (version, size) => write(work, 'manifest.json', JSON.stringify({
        package_version: version, total_package_size: String(size).padStart(20, '0')
    }));
    layout(entries);
    manifest('0.7.0', 7);
    write(work, 'panel.js', 'ok\r\n');
    write(work, 'font.ttf', Buffer.from([0, 13, 10]));
    const git = (...args) => execFileSync('git', ['-c', 'core.autocrlf=false', ...args], { cwd: root });
    git('init', '-q');
    write(root, '.gitattributes', '*.js text\n*.ttf -text\n');
    git('add', '.gitattributes', 'all-in-one-pack');
    git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid',
        '-c', 'commit.gpgSign=false', 'commit', '-qm', 'fixture');
    fs.cpSync(work, installed, { recursive: true });
    const compare = ['--installed', installed, '--revision', 'HEAD'];
    function check(status, patterns, args = []) {
        const result = spawnSync(process.execPath, [verifier, ...args], { cwd: installed, encoding: 'utf8' });
        const output = result.stdout + result.stderr;
        assert.equal(result.status, status, output);
        for (const pattern of patterns) assert.match(output, pattern);
    }
    check(0, [/PASS/]);
    check(0, [/PASS/, /1 matched after CRLF normalization/], compare);
    manifest('0.7.0', 8);
    check(1, [/Total mismatch/]);
    manifest('0.9', 7);
    check(0, [/Local version override/, /PASS/]);
    layout([entries[0], { ...entries[0], path: 'PANEL.JS' },
        { ...entries[1], path: 'missing.ttf' }, { ...entries[0], path: '../outside.js' }]);
    write(work, 'panel.js', 'edited');
    check(1, [/Duplicate layout path/, /Missing file/, /Size mismatch/, /Total mismatch/,
        /Invalid layout path/, /Unlisted file/]);
    check(0, [/PASS/], compare);
    write(installed, 'panel.js', 'no\r\n');
    write(installed, 'font.ttf', Buffer.from([0, 10, 13]));
    check(1, [/Content differs from revision: panel.js/, /Content differs from revision: font.ttf/], compare);
    assert.equal(fs.readFileSync(path.join(installed, 'panel.js'), 'utf8'), 'no\r\n');
    check(2, [/revision/], ['--installed', installed]);
    write(work, 'layout.json', '{');
    check(2, [/ERROR/]);
});
