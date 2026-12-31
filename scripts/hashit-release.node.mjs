import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {existsSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {createServer} from 'node:net';
import {createHash} from 'node:crypto';
import {once} from 'node:events';
import vm from 'node:vm';

test('running release is safely embedded, served no-store, and hashing is unchanged',{timeout:15000},async()=>{
  const path='src/release-manifest.json';
  const backup=existsSync(path)?readFileSync(path):null;
  const fixture={version:'1.1.0',build:'a'.repeat(40),history:[{version:'1.1.0',date:'2026-12-26',notes:[{type:'fix',summary:'Literal $& </script> is safe.'}]}],roadmap:[]};
  const reservation=createServer();reservation.listen(0,'127.0.0.1');await once(reservation,'listening');
  const port=reservation.address().port;await new Promise(resolve=>reservation.close(resolve));
  writeFileSync(path,JSON.stringify(fixture));
  const app=spawn(process.execPath,['src/index.js'],{env:{...process.env,PORT:String(port)},stdio:['ignore','pipe','pipe']});
  const origin='http://127.0.0.1:'+port;
  try {
    const [buf]=await once(app.stdout,'data');assert.match(String(buf),/started successfully/);
    const manifest=await fetch(origin+'/version.json');
    assert.equal(manifest.headers.get('cache-control'),'no-store');
    assert.deepEqual(await manifest.json(),fixture);
    const html=await (await fetch(origin+'/')).text();
    const embedded=html.match(/id="running-release">([\s\S]*?)<\/script>/)?.[1];
    assert.deepEqual(JSON.parse(embedded),fixture);
    assert.equal((await fetch(origin+'/release-ui.js')).status,200);
    const order=['release-pending','release-later','release-refresh'].map(id=>html.indexOf('id="'+id+'"'));
    assert.ok(order[0]>0&&order[0]<order[1]&&order[1]<order[2],'Update now is the last update action');
    assert.match(html,/<a href="\/privacy">Privacy Policy<\/a><a href="https:\/\/davidlwatsonjr\.com">David Watson<\/a>/);
    const privacy=await fetch(origin+'/privacy');
    assert.equal(privacy.status,200);assert.match(await privacy.text(),/<h1>Privacy Policy<\/h1>/);
    const manifestResponse=await fetch(origin+'/manifest.webmanifest');
    assert.match(manifestResponse.headers.get('content-type'),/^application\/manifest\+json/);
    const icons=(await manifestResponse.json()).icons.map(icon=>icon.src);
    const worker=await fetch(origin+'/sw.js');
    assert.match(worker.headers.get('content-type'),/javascript/);
    const shell=JSON.parse((await worker.text()).match(/SHELL = (\[[\s\S]*?\]);/)[1].replace(/,\s*\]/,']'));
    assert.ok(!shell.includes('/version.json'),'release checks are never cached');
    const linked=[...html.matchAll(/<link rel="[^"]+" href="([^"]+)"/g)].map(match=>match[1]);
    assert.ok(linked.length>=4);
    for(const asset of new Set([...icons,...shell,...linked])) assert.equal((await fetch(origin+asset)).status,200,asset);
    const scripts=[...html.matchAll(/<script src="(\/vendor\/[^"]+)"/g)].map(match=>match[1]);
    assert.equal(scripts.length,4);
    const context=vm.createContext({WebAssembly,Uint8Array,TextEncoder,atob});context.globalThis=context;
    for(const src of scripts){
      assert.ok(shell.includes(src),src+' is available offline');
      vm.runInContext(await (await fetch(origin+src)).text(),context);
    }
    for(const [name,create] of [['md5','createMD5'],['sha1','createSHA1'],['sha256','createSHA256'],['sha512','createSHA512']]){
      const hasher=await context.hashwasm[create]();
      hasher.update(new Uint8Array(Buffer.from('release-')));hasher.update(new Uint8Array(Buffer.from('smoke')));
      assert.equal(hasher.digest('hex'),createHash(name).update('release-smoke').digest('hex'),name);
    }
    const data=new FormData();data.append('file',new Blob(['release-smoke']),'smoke.txt');
    const response=await fetch(origin+'/',{method:'POST',body:data});
    assert.equal(await response.text(),createHash('sha256').update('release-smoke').digest('hex'));
  } finally {
    if(app.exitCode===null && app.signalCode===null){const exit=once(app,'exit');app.kill();await exit;}
    if(backup)writeFileSync(path,backup);else rmSync(path,{force:true});
  }
});
