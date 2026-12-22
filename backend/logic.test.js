import {test} from 'node:test';
import assert from 'node:assert/strict';
import {missingIngredients,validRecipe} from './logic.js';
const rice={name:'Rice',quantity:200,unit:'g'};
test('combines meals and subtracts pantry',()=>assert.deepEqual(missingIngredients([{ingredients:[rice]},{ingredients:[rice]}],[{...rice,quantity:150}],'2026-01-01'),[{...rice,quantity:250}]));
test('ignores expired stock and different units',()=>assert.deepEqual(missingIngredients([{ingredients:[rice]}],[{...rice,expiry:'2025-01-01'},{...rice,unit:'kg'}],'2026-01-01'),[rice]));
test('fully stocked recipe needs no purchases',()=>assert.deepEqual(missingIngredients([{ingredients:[rice]}],[rice]),[]));
test('validates recipe structure',()=>{const r={name:'Rice',servings:2,ingredients:[rice],instructions:['Cook rice']};assert.ok(validRecipe(r));assert.ok(!validRecipe({...r,servings:0}));assert.ok(!validRecipe({...r,ingredients:[{...rice,quantity:-1}]}));});
