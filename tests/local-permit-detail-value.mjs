import assert from 'node:assert/strict';
import {inlineDOMHarness} from './inline-dom-harness.mjs';
// Isolated modal DOM: save/re-edit/cancel must preserve the entry style.
for(const activation of ['value','button']){
 const {A,document}=inlineDOMHarness();A.ui.projectId='QA-P';A.render=()=>{};
 let value='이전 담당자';A.onInline('isolated',({value:next})=>{value=next;});
 A.modal('격리 상세',A.editable({entity:'isolated',id:'ROW',field:'owner',value,projectId:'QA-P',label:'담당자',activation}));
 const dialog=document.getElementById('app-dialog'),getCell=()=>dialog.querySelector('[data-inline-entity]');
 A.inlineEditor.begin(getCell());A.inlineEditor.setRaw('새 담당자');assert.equal(A.inlineEditor.save(),true);
 assert.equal(value,'새 담당자');assert.equal(getCell().querySelectorAll('.cell-edit-trigger').length,1);
 assert.equal(!!getCell().querySelector('.cell-value-trigger'),activation==='value');
 assert.match(getCell().innerHTML,/새 담당자/);
 A.inlineEditor.begin(getCell());A.inlineEditor.setRaw('취소할 담당자');A.inlineEditor.cancel();
 assert.equal(value,'새 담당자');assert.equal(!!getCell().querySelector('.cell-value-trigger'),activation==='value');assert.match(getCell().innerHTML,/새 담당자/);
}
console.log('LOCAL-UI-264: modal save, repeat edit, cancel and both trigger styles passed');
