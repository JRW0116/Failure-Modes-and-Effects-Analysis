import {test} from 'node:test';import assert from 'node:assert/strict';import {validateAnalysis} from '../netlify/functions/analyses.mjs';
test('accepts a FMEA worksheet',()=>assert.equal(validateAnalysis({project:{owner:'A'},rows:[{item:'Test',severity:8}]}),true));
test('rejects injected keys and malformed rows',()=>{assert.equal(validateAnalysis({project:{},rows:[],owner_id:'other'}),false);assert.equal(validateAnalysis({project:{},rows:[{item:{}}]}),false);});
