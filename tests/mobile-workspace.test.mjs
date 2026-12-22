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


test('admin mobile finance workspace loads settlement register and tenant-scoped audit detail', () => {
  assert.match(source, /apiRequest\('\/admin\/farmer-settlements', \{ token: activeToken \}\)/);
  assert.match(source, /apiRequest\('\/admin\/farmer-settlements\/' \+ settlementId, \{ token \}\)/);
  assert.match(source, /Farmer settlement register/);
  assert.match(source, /View audit & payable items/);
});

test('mobile settlement audit detail exposes maker, checker, payment and released item history', () => {
  for (const field of ['createdBy?.name', 'approvedBy?.name', 'paidBy?.name', 'bankReference', 'approvedAt', 'paidAt', 'releasedAt']) {
    assert.ok(source.includes(field), 'settlement detail should display ' + field);
  }
  assert.match(source, /read-only; approvals and payout recording remain controlled finance actions/);
});


test('farmer mobile workspace loads and displays own settlement and payment history', () => {
  assert.match(source, /apiRequest\('\/farmers\/me\/settlements', \{ token: activeToken \}\)/);
  assert.match(source, /setFarmerSettlementHistory\(Array\.isArray\(settlementHistory\) \? settlementHistory : \[\]\)/);
  assert.match(source, /My settlements & payments/);
  for (const field of ['settlementNumber', 'grossMinor', 'deductionMinor', 'netMinor', 'bankReference', 'paidAt']) {
    assert.ok(source.includes(field), 'farmer settlement history should display ' + field);
  }
  assert.match(source, /No settlements have been recorded for your farm yet/);
});


test('farmer mobile workspace loads and displays the farmer-scoped payable register', () => {
  assert.match(source, /apiRequest\('\/farmers\/me\/payables', \{ token: activeToken \}\)/);
  assert.match(source, /setFarmerPayables\(Array\.isArray\(payables\) \? payables : \[\]\)/);
  assert.match(source, /My payable register/);
  for (const field of ['quantityAccepted', 'grossMinor', 'deductionMinor', 'netMinor', 'procurementOrderId']) {
    assert.ok(source.includes(field), 'farmer payable register should display ' + field);
  }
  assert.match(source, /No farmer payables have been generated yet/);
});


test('farmer mobile compliance workspace explains expired and rejected document states',()=>{
 const source=readFileSync(new URL('../apps/mobile/App.js',import.meta.url),'utf8');
 assert.ok(source.includes("document.status === 'EXPIRED'"));
 assert.ok(source.includes('This document has expired and is no longer valid for compliance approval.'));
 assert.ok(source.includes("document.status === 'REJECTED'"));
 assert.ok(source.includes('This document was rejected. Review the note below'));
 assert.ok(source.includes('Secure private file upload is not yet enabled in this mobile build.'));
});
