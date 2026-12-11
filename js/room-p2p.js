// Megyeharc – peer-to-peer szoba (WebRTC, PeerJS) saját szerver nélkül.
// A házigazda böngészője a "hub": mindenki hozzá kapcsolódik, ő továbbítja az üzeneteket.
// Ugyanazt a felületet adja, amit a játék a szobától vár:
//   join(name,{host}) -> {presence, onPeers, onConnection, on, emit, peers, connected, leave}
(function(){
  const PEERJS_URL='https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js';
  const PREFIX='megyeharc-v1-';
  const OPEN_TIMEOUT=15000;

  function loadPeerJS(){
    if(window.Peer)return Promise.resolve();
    return new Promise((res,rej)=>{
      const s=document.createElement('script');
      s.src=PEERJS_URL;s.async=true;
      s.onload=()=>window.Peer?res():rej(new Error('PeerJS missing'));
      s.onerror=()=>rej(new Error('PeerJS load failed'));
      document.head.appendChild(s);
    });
  }

  function makeRoom(){
    let peer=null,myId=null,isHub=false,hubConn=null,closed=false,connOk=false;
    const conns=new Map();            // hub: peerId -> DataConnection
    let roster=new Map();             // peerId -> presence (null until known)
    let lastPeers=[];
    const evH=new Map(),peersH=new Set(),connH=new Set();

    const list=()=>Array.from(roster,([id,p])=>({peer:id,presence:p,isMe:id===myId,sameTab:id===myId,kind:'viewer'}));
    function notifyPeers(){
      setTimeout(()=>{
        const now=list(),prev=new Set(lastPeers.map(x=>x.peer)),cur=new Set(now.map(x=>x.peer));
        const joined=now.filter(x=>!prev.has(x.peer)),left=lastPeers.filter(x=>!cur.has(x.peer));
        lastPeers=now;
        peersH.forEach(f=>{try{f({peers:now,joined,left})}catch(e){console.error(e)}});
      },0);
    }
    function notifyConn(){setTimeout(()=>connH.forEach(f=>{try{f()}catch(e){}}),0)}
    function deliver(e,d,from){(evH.get(e)||[]).forEach(f=>{try{f({data:d,peer:from,isMe:from===myId})}catch(err){console.error(err)}})}
    const safeSend=(c,m)=>{try{if(c&&c.open)c.send(m)}catch(e){}};
    const rosterMsg=()=>({t:'roster',list:Array.from(roster,([id,p])=>[id,p])});
    function broadcast(m,except){conns.forEach((c,id)=>{if(id!==except)safeSend(c,m)})}

    function openPeer(id){
      return new Promise((res,rej)=>{
        const p=id?new Peer(id,{debug:0}):new Peer({debug:0});
        const to=setTimeout(()=>{p.destroy();rej(new Error('timeout'))},OPEN_TIMEOUT);
        p.once('open',pid=>{clearTimeout(to);res([p,pid])});
        p.once('error',err=>{clearTimeout(to);p.destroy();rej(err)});
      });
    }
    function keepSignal(p){
      p.on('disconnected',()=>{if(!closed&&!p.destroyed)setTimeout(()=>{try{p.reconnect()}catch(e){}},1000)});
    }

    // ---- hub (házigazda) ----
    function hubAccept(c){
      c.on('open',()=>{
        conns.set(c.peer,c);
        if(!roster.has(c.peer))roster.set(c.peer,null);
        safeSend(c,rosterMsg());
      });
      c.on('data',m=>{
        if(!m||typeof m!=='object')return;
        if(m.t==='pres'){roster.set(c.peer,m.p);broadcast(rosterMsg());notifyPeers()}
        else if(m.t==='ev'&&typeof m.e==='string'){deliver(m.e,m.d,c.peer);broadcast({t:'ev',e:m.e,d:m.d,from:c.peer},c.peer)}
      });
      const gone=()=>{if(conns.get(c.peer)===c){conns.delete(c.peer);roster.delete(c.peer);broadcast(rosterMsg());notifyPeers()}};
      c.on('close',gone);c.on('error',gone);
    }

    // ---- kliens ----
    function clientConnect(hubId){
      return new Promise((res,rej)=>{
        const c=peer.connect(hubId,{reliable:true,serialization:'json'});
        let ok=false;
        const to=setTimeout(()=>{if(!ok){try{c.close()}catch(e){}rej(new Error('timeout'))}},OPEN_TIMEOUT);
        const onErr=err=>{if(!ok&&err&&err.type==='peer-unavailable'){clearTimeout(to);rej(new Error('no-room'))}};
        peer.on('error',onErr);
        c.on('open',()=>{ok=true;clearTimeout(to);peer.off('error',onErr);hubConn=c;connOk=true;notifyConn();res()});
        c.on('data',m=>{
          if(!m||typeof m!=='object')return;
          if(m.t==='roster'&&Array.isArray(m.list)){roster=new Map(m.list);notifyPeers()}
          else if(m.t==='ev'&&typeof m.e==='string')deliver(m.e,m.d,m.from);
        });
        const lost=()=>{if(hubConn!==c)return;connOk=false;hubConn=null;roster=new Map();notifyPeers();notifyConn()};
        c.on('close',lost);c.on('error',lost);
      });
    }

    build();
    return {
      async join(name,opts){
        await loadPeerJS();
        isHub=!!(opts&&opts.host);
        const hubId=PREFIX+String(name).toLowerCase().replace(/[^a-z0-9-]/g,'');
        if(isHub){
          [peer,myId]=await openPeer(hubId);
          roster.set(myId,null);connOk=true;
          peer.on('connection',hubAccept);
        }else{
          [peer,myId]=await openPeer(null);
          try{await clientConnect(hubId)}catch(e){peer.destroy();throw e}
        }
        keepSignal(peer);
        return G;
      }
    };

    // the room handle returned by join()
    var G;
    function build(){
      G={
        async presence(p){
          if(isHub){roster.set(myId,p);broadcast(rosterMsg());notifyPeers()}
          else safeSend(hubConn,{t:'pres',p});
        },
        onPeers(f){peersH.add(f);setTimeout(()=>{if(peersH.has(f)){lastPeers=list();f({peers:lastPeers,joined:[],left:[]})}},0);return()=>peersH.delete(f)},
        onConnection(f){connH.add(f);return()=>connH.delete(f)},
        on(e,f){if(!evH.has(e))evH.set(e,[]);evH.get(e).push(f);return()=>{const a=evH.get(e)||[];const i=a.indexOf(f);if(i>=0)a.splice(i,1)}},
        async emit(e,d){
          if(isHub)broadcast({t:'ev',e,d,from:myId});
          else if(hubConn&&hubConn.open)safeSend(hubConn,{t:'ev',e,d});
          else throw new Error('not connected');
        },
        peers:()=>list(),
        connected:()=>connOk&&!!peer&&!peer.destroyed,
        async leave(){closed=true;try{conns.forEach(c=>c.close());if(hubConn)hubConn.close();if(peer)peer.destroy()}catch(e){}}
      };
    }
  }

  window.MegyeharcP2P={
    load:loadPeerJS,
    room:()=>{
      // each join gets a fresh, independent room state
      return {join:(name,opts)=>makeRoom().join(name,opts)};
    }
  };
})();
