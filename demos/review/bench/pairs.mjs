// Pairs every version with Flinch on the same round, group and line of a phone run. node bench/pairs.mjs FILE (race 4 on)
import {readFileSync} from 'node:fs';
const F=process.argv[2];
const d=JSON.parse(readFileSync('data/diff.json')),R=JSON.parse(readFileSync(F)).raw,ids=Object.keys(R);
const n=d.lines.length,file=i=>d.files.findIndex(f=>i>=f.start&&i<f.end);
console.log('rows',n,'files',d.files.length);
const med=x=>{x=[...x].sort((a,b)=>a-b);const k=x.length>>1;return x.length%2?x[k]:(x[k-1]+x[k])/2};
for(let r=0;r<5;r++){let s=99+r;const rnd=m=>(s=(s*48271)%2147483647)%m;for(let i=0;i<4;i++){let a;do a=rnd(n-6);while(file(a)!==file(a+5));const f=d.files[file(a)],q=r*4+i;
const all=(k)=>med(ids.flatMap(id=>k==='drag'?R[id].drawn.drag.slice(q*3,q*3+3):[R[id].drawn[k][q]]));
console.log(`r${r+1} g${i+1} row ${String(a).padStart(5)} file ${String(file(a)).padStart(3)} size ${String(f.end-f.start).padStart(4)} | all-version median pick ${all('pick')} drag ${all('drag')} open ${all('open')} comment ${all('comment')} fold ${all('fold')} | Flinch pick ${R.blood.drawn.pick[q]} by hand ${R.bloodWebSlots.drawn.pick[q]}`)}}
// paired within the same round and group
for(const k of['pick','drag','open','comment','fold','unfold']){const m=k==='drag'?3:1;console.log('\n'+k+' Flinch minus each, same round, group and line: median diff, Flinch faster/slower');for(const id of ids)if(id!=='blood'){const x=R.blood.drawn[k].map((v,i)=>v-R[id].drawn[k][i]);console.log(' ',id.padEnd(13),med(x),x.filter(v=>v<0).length+'/'+x.filter(v=>v>0).length,' rounds:',[0,1,2,3,4].map(r=>med(x.slice(r*4*m,(r+1)*4*m))).join(' '))}}
// by place in the round
console.log('\npick groups 2-4, rounds 2-5, by place:',[0,1,2,3,4].map(p=>{const o=JSON.parse(readFileSync(F)).order;return med([1,2,3,4].flatMap(r=>R[o[r][p]].drawn.pick.slice(r*4+1,r*4+4)))}).join(' '));
