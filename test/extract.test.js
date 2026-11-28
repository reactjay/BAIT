import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractUrl } from '../src/extract.js';

test('finds a full link inside an SMS', () => {
  assert.equal(extractUrl('Your parcel is on hold. Pay here: https://pay.example/x?id=1 thanks'), 'https://pay.example/x?id=1');
});

test('adds http:// to a bare domain', () => {
  assert.equal(extractUrl('verify at paylagoon-verify.link/r1 now'), 'http://paylagoon-verify.link/r1');
});

test('returns null when there is no link', () => {
  assert.equal(extractUrl('hello, call me back'), null);
});
