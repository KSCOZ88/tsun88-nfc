'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {commission,units,date}=require('../server/merchant-finance');
test('percentage and fixed per tag use cents and only paid amounts',()=>{assert.equal(commission('percent',1000,25000,1),2500);assert.equal(commission('fixed',3000,25000,2),6000);assert.equal(commission('fixed',3000,0,2),0);assert.equal(commission('percent',333,100,1),3);});
test('validate amounts and date',()=>{assert.equal(units('250.01'),25001);assert.throws(()=>units('100.01',10000));assert.throws(()=>units('1.001'));assert.throws(()=>date('2026-02-31'));assert.equal(date('2026-12-01'),'2026-12-01');});
