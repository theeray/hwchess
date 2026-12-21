import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, writeFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';

const require=createRequire(import.meta.url);
const sorted=files=>files.map(file=>file.replaceAll('\\','/')).sort();
async function fixture(t){
 const root=await mkdtemp(path.join(tmpdir(),'hwchess-tooling-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 for(const [name,content] of Object.entries({
  'plain.txt':'Plain file', 'name with spaces.txt':'Spaced filename', 'café.txt':'Unicode filename',
  '.hidden.txt':'Hidden file', 'nested/keep.txt':'Nested file', 'nested/omit.txt':'Excluded file',
  'controllers/root.js':'module.exports = {name: "root"};',
  'controllers/group/index.js':'module.exports = {name: "index"};',
  'controllers/group/action.js':'module.exports = {name: "action"};',
  'controllers/group/readme.txt':'Not a controller',
 })){
  const target=path.join(root,name);await mkdir(path.dirname(target),{recursive:true});await writeFile(target,content);
 }
 return root;
}

test('patched glob preserves the archive helper’s file selection and mapping',async t=>{
 const root=await fixture(t),files=require('archiver-utils/file');
 const parentRequire=createRequire(require.resolve('archiver-utils'));
 assert.equal(parentRequire('glob/package.json').version,'14.0.9');
 assert.equal(typeof parentRequire('glob').sync,'function');
 assert.deepEqual(sorted(files.expand({cwd:root,nodir:true},['**/*.txt','!nested/omit.txt','!controllers/**'])),
  ['café.txt','name with spaces.txt','nested/keep.txt','plain.txt']);
 assert.deepEqual(files.expand({cwd:root,matchBase:true,nodir:true},['keep.txt']),['nested/keep.txt']);
 assert.deepEqual(sorted(files.expand({cwd:root,dot:true,nodir:true,ignore:['nested/**','controllers/**']},['**/*.txt'])),
  ['.hidden.txt','café.txt','name with spaces.txt','plain.txt']);
 const mappings=files.expandMapping(['nested/*.txt','!nested/omit.txt'],'archive',{cwd:root,flatten:true,ext:'.md'});
 assert.deepEqual(mappings,[{src:[path.join(root,'nested/keep.txt').replaceAll('\\','/')],dest:'archive/keep.md'}]);
});

test('patched glob preserves OpenAPI controller discovery and index aliases',async t=>{
 const root=await fixture(t),parentRequire=createRequire(require.resolve('exegesis'));
 assert.equal(parentRequire('glob/package.json').version,'14.0.9');
 assert.equal(typeof parentRequire('glob').sync,'function');
 const {loadControllersSync}=require('exegesis/lib/controllers/loadControllers.js');
 const controllers=loadControllersSync(path.join(root,'controllers'),'**/*.js');
 assert.deepEqual(Object.keys(controllers).sort(),['group','group/action','group/action.js','group/index','group/index.js','root','root.js']);
 assert.equal(controllers.root.name,'root');assert.equal(controllers.group.name,'index');
 assert.equal(controllers['group/action'].name,'action');
 assert.equal(controllers['group/index.js'],controllers.group);
 assert.ok(!Object.hasOwn(controllers,'group/readme.txt'));
});
