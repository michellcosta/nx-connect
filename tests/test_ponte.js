const http=require("http"),crypto=require("crypto"),fs=require("fs"),os=require("os"),assert=require("assert");
const code=fs.readFileSync("nx-connect-webos/js/ponte.js","utf8");
const win={SAIMO_VERSAO:"2.1.5"};
const SaimoPonte=new Function("window","WebSocket",code+";return SaimoPonte;")(win,WebSocket);
const ip=Object.values(os.networkInterfaces()).flat().find(i=>i.family==="IPv4"&&!i.internal&&/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address));
assert(ip,"sem IP privado");
// validação de URL
assert(SaimoPonte.urlLocalValida("ws://192.168.0.5:8080"));
assert(!SaimoPonte.urlLocalValida("ws://8.8.8.8:80"));
assert(!SaimoPonte.urlLocalValida("wss://192.168.0.5:80"));
assert(!SaimoPonte.urlLocalValida("ws://evil.com:80"));
assert(!SaimoPonte.urlLocalValida("ws://192.168.0.5:80/../x?a=b"));
// servidor
function frame(txt){const p=Buffer.from(txt);let h;if(p.length<126)h=Buffer.from([0x81,p.length]);else{h=Buffer.alloc(4);h[0]=0x81;h[1]=126;h.writeUInt16BE(p.length,2);}return Buffer.concat([h,p]);}
function parse(buf,cb){let o=0;while(buf.length-o>=2){const op=buf[o]&15,m=(buf[o+1]&128)!==0;let l=buf[o+1]&127,h=2;if(l===126){l=buf.readUInt16BE(o+2);h=4;}if(buf.length-o<h+(m?4:0)+l)break;let mask=m?buf.slice(o+h,o+h+4):null;let pl=Buffer.from(buf.slice(o+h+(m?4:0),o+h+(m?4:0)+l));if(m)for(let i=0;i<pl.length;i++)pl[i]^=mask[i%4];cb(op,pl.toString());o+=h+(m?4:0)+l;}return buf.slice(o);}
const got=[];let sock=null;let hello=false;
const srv=http.createServer();
srv.on("upgrade",(req,s)=>{const k=req.headers["sec-websocket-key"];s.write("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: "+crypto.createHash("sha1").update(k+"258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest("base64")+"\r\n\r\n");sock=s;let b=Buffer.alloc(0);s.on("data",d=>{b=parse(Buffer.concat([b,d]),(op,t)=>{if(op!==1)return;const j=JSON.parse(t);got.push(j);if(j.t==="hello"){if(j.token==="tok")s.write(frame('{"t":"ok"}'));else s.destroy();}});});});
const wait=(f,ms=6000)=>new Promise((r,j)=>{const t0=Date.now();const i=setInterval(()=>{if(f()){clearInterval(i);r();}else if(Date.now()-t0>ms){clearInterval(i);j(new Error("timeout: "+f));}},20);});
srv.listen(0,"0.0.0.0",async()=>{try{
 const port=srv.address().port;
 let estado={tela:"home"};const ordens=[];
 SaimoPonte.definirEstado(()=>estado);SaimoPonte.definirExecutor(o=>ordens.push(o));
 SaimoPonte.responder("soma",(a,cb)=>cb(null,{r:a.x+1}));
 SaimoPonte.responder("erro",(a,cb)=>cb("falhou"));
 assert(SaimoPonte.conectar("ws://"+ip.address+":"+port,"tok"));
 await wait(()=>SaimoPonte.conectada());
 assert.strictEqual(got[0].t,"hello");assert.strictEqual(got[0].token,"tok");
 await wait(()=>got.some(m=>m.t==="estado"));
 assert.deepStrictEqual(got.find(m=>m.t==="estado").e,{tela:"home"});
 // estado novo é empurrado sozinho
 estado={tela:"player",tocando:{pos:5}};
 await wait(()=>got.some(m=>m.t==="estado"&&m.e.tela==="player"));
 // ordem
 sock.write(frame(JSON.stringify({t:"ordem",ordem:{acao:"playPausa",id:1}})));
 await wait(()=>ordens.length===1);assert.strictEqual(ordens[0].acao,"playPausa");
 // req ok / erro / desconhecida
 sock.write(frame(JSON.stringify({t:"req",id:7,q:"soma",args:{x:1}})));
 await wait(()=>got.some(m=>m.t==="res"&&m.id===7));
 assert.deepStrictEqual(got.find(m=>m.id===7),{t:"res",id:7,ok:true,dados:{r:2}});
 sock.write(frame(JSON.stringify({t:"req",id:8,q:"erro"})));
 await wait(()=>got.some(m=>m.id===8));assert.strictEqual(got.find(m=>m.id===8).ok,false);
 sock.write(frame(JSON.stringify({t:"req",id:9,q:"nada"})));
 await wait(()=>got.some(m=>m.id===9));assert.strictEqual(got.find(m=>m.id===9).erro,"desconhecida");
 // pedir
 const n=got.filter(m=>m.t==="estado").length;sock.write(frame('{"t":"pedir"}'));
 await wait(()=>got.filter(m=>m.t==="estado").length>n);
 // queda → reconecta
 const antes=got.filter(m=>m.t==="hello").length;sock.destroy();
 await wait(()=>got.filter(m=>m.t==="hello").length>antes,8000);
 await wait(()=>SaimoPonte.conectada());
 // bye não reconecta
 const h2=got.filter(m=>m.t==="hello").length;sock.write(frame('{"t":"bye"}'));
 await wait(()=>!SaimoPonte.conectada());await new Promise(r=>setTimeout(r,3500));
 assert.strictEqual(got.filter(m=>m.t==="hello").length,h2);
 console.log("PONTE.JS OK");
}catch(e){console.error("FALHOU",e.message);process.exitCode=1;}finally{SaimoPonte.desconectar();srv.close();process.exit();}});
