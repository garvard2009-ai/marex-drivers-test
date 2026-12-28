import assert from 'node:assert/strict';
import {blankContent,normalizePoint,composeAddressNote} from './core.js?v=mpoint4';
import {lookup,pair} from './finder.js?v=mpoint4';
import {cityTest} from './cities.js?v=mpoint4';
import {mapsKML,mapsCSV,recognize,applySuggestions} from './mymaps.js?v=mpoint4';
const sample=(id,lat,lng,notes='')=>normalizePoint({id,authorEmail:'not-for-map@example.org',content:{...blankContent(),name:'Logistics Nord',lat,lng,notes}});
const a=sample('1',51.13,4.445,'Есть туалет, душа нет. Стоянка 20 евро. Wi-Fi вроде есть.');
const b=sample('2',51.081,4.445,'Kontich');
for(const q of ['Kontich','Контих','КОНТИХ','Коньчик'])assert.deepEqual(lookup([a,b],{query:q}).map(x=>x.p.id),['1']);
for(const q of ['51.13,4.445','51.13 4.445','51,13; 4,445','https://maps.google.com/?q=51.13,4.445','51°7′48″N 4°26′42″E','Nord Logistics'])assert.equal(lookup([a],{query:q}).length,1,q);
const c=sample('3',51,18,composeAddressNote({city:'Łódź',street:'Długa',house:'7',postcode:'90-001'},''));
assert.equal(lookup([c],{query:'lodz dluga 7'}).length,1);
assert.equal(lookup([c],{query:'90001'}).length,1);
assert.equal(pair('91, 4'),null);
const inside=cityTest({type:'MultiPolygon',coordinates:[[[[0,0],[4,0],[4,4],[0,4],[0,0]],[[1,1],[2,1],[2,2],[1,2],[1,1]]],[[[5,5],[6,5],[6,6],[5,6],[5,5]]]]});
assert(inside({lat:3,lng:3})&&!inside({lat:1.5,lng:1.5})&&inside({lat:5.5,lng:5.5}));
const result=applySuggestions(a.content,recognize(a.content).changes);
assert.equal(result.facilityStatus['Душ'],'no');assert.equal(result.facilityStatus['Туалет'],'yes');
assert.equal(result.facilityStatus['Wi-Fi'],'unknown');assert.equal(result.parkingAmount,'20');
assert.equal(result.notes,a.content.notes);assert.equal(recognize(result).changes.length,0);
const loading={...a.content,category:'Выгрузка',notes:'Работают с 06:00 до 22:00. Без рефа не выгрузят.'};
const processed=applySuggestions(loading,recognize(loading).changes);
assert.equal(processed.opens,'06:00');assert.equal(processed.referenceRequired,'yes');
for(const fn of [mapsCSV,mapsKML]){
 const value=fn([a,b,c]);
 assert(value.includes('Łódź')&&!value.includes('not-for-map'));
 assert.throws(()=>fn([a,a]));
}
console.log('PASS');
