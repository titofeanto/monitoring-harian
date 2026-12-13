// Model.gs dihasilkan dari assets/app.js: harus sama persis dengan hasil generator, supaya server dan halaman memakai mesin yang sama.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
test('Model.gs sinkron dengan assets/app.js', () => {
  const sebelum = fs.readFileSync('google-apps-script/Model.gs', 'utf8');
  execFileSync('node', ['google-apps-script/gen-model.mjs']);
  assert.equal(fs.readFileSync('google-apps-script/Model.gs', 'utf8'), sebelum, 'jalankan: node google-apps-script/gen-model.mjs');
});
