import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../apps/mobile/App.js', import.meta.url), 'utf8');

test('admin mobile workspace loads tenant-scoped procurement reconciliation', () => {
  assert.match(source, /apiRequest\('\/admin\/procurement\/reconciliation', \{ token: activeToken \}\)/);
  assert.match(source, /setProcurementReconciliation\(Array\.isArray\(reconciliation\) \? reconciliation : \[\]\)/);
  assert.match(source, /principal\?\.roles\?\.includes\('admin'\) && <View style=\{styles\.card\}>[\s\S]*?Procurement & payable reconciliation/);
});

test('admin mobile reconciliation exposes quantity and payable balance categories', () => {
  for (const field of ['ordered', 'farmerAccepted', 'received', 'qualityAccepted', 'rejected', 'grossMinor', 'netMinor', 'openMinor', 'inSettlementMinor', 'settledMinor', 'onHoldMinor']) {
    assert.ok(source.includes(field), 'mobile reconciliation should display ' + field);
  }
  assert.match(source, /not a bank payout confirmation/);
});
