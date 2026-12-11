// Megyeharc – online szoba Supabase Realtime csatornán (broadcast + presence).
// A házigazda böngészője futtatja a játékot; a többiek a csatornán át küldik a válaszaikat.
// Ugyanazt a felületet adja, amit a játék a szobától vár:
//   join(name,{host}) -> {presence, onPeers, onConnection, on, emit, peers, connected, leave}
(function(){
  const LIB_URL='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js';
  const JOIN_TIMEOUT=12000, FIND_HOST_TIMEOUT=6000;
  let client=null;

  function load(){
    const cfg=window.MEGYEHARC_CONFIG||{};
    if(!cfg.supabaseUrl||!cfg.supabaseKey)return Promise.reject(new Error('no-config'));
    const make=()=>{client=client||window.supabase.createClient(cfg.supabaseUrl,cfg.supabaseKey,{auth:{persistSession:false}})};
    if(window.supabase&&window.supabase.createClient){make();return Promise.resolve()}
    return new Promise((res,rej)=>{
      const s=document.createElement('script');
      s.src=LIB_URL;s.async=true;
      s.onload=()=>{if(window.supabase&&window.supabase.createClient){make();res()}else rej(new Error('lib'))};
      s.onerror=()=>rej(new Error('lib'));
      document.head.appendChild(s);
    });
  }
  const rid=()=>Math.random().toString(36).slice(2,10)+Date.now().toString(36).slice(-4);

  async function join(name,opts){
    await load();
    const isHost=!!(opts&&opts.host);
    const myId=rid();
    const evH=new Map(),peersH=new Set(),connH=new Set();
    let lastPeers=[],status='',closed=false;

    const ch=client.channel('megyeharc-'+String(name).toLowerCase(),{config:{broadcast:{self:false,ack:false},presence:{key:myId}}});
    const list=()=>{
      const st=ch.presenceState(),out=[];
      for(const k in st){const m=st[k]&&st[k][st[k].length-1];if(!m)continue;const {presence_ref,...p}=m;out.push({peer:k,presence:p,isMe:k===myId,sameTab:k===myId,kind:'viewer'})}
      return out;
    };
    const notifyPeers=()=>{
      const now=list(),prev=new Set(lastPeers.map(x=>x.peer)),cur=new Set(now.map(x=>x.peer));
      const joined=now.filter(x=>!prev.has(x.peer)),left=lastPeers.filter(x=>!cur.has(x.peer));
      lastPeers=now;
      peersH.forEach(f=>{try{f({peers:now,joined,left})}catch(e){console.error(e)}});
    };
    const notifyConn=()=>connH.forEach(f=>{try{f()}catch(e){}});

    ch.on('presence',{event:'sync'},notifyPeers);
    ch.on('broadcast',{event:'m'},({payload})=>{
      if(!payload||typeof payload.e!=='string')return;
      (evH.get(payload.e)||[]).forEach(f=>{try{f({data:payload.d,peer:payload.from,isMe:payload.from===myId})}catch(err){console.error(err)}});
    });

    await new Promise((res,rej)=>{
      let done=false;
      const to=setTimeout(()=>{if(!done){done=true;client.removeChannel(ch);rej(new Error('timeout'))}},JOIN_TIMEOUT);
      ch.subscribe(s=>{
        status=s;notifyConn();
        if(done)return;
        if(s==='SUBSCRIBED'){done=true;clearTimeout(to);res()}
        else if(s==='CHANNEL_ERROR'||s==='TIMED_OUT'||s==='CLOSED'){done=true;clearTimeout(to);client.removeChannel(ch);rej(new Error(s))}
      });
    });

    // Vendég: csak létező szobába (ahol van házigazda) engedjük be.
    if(!isHost){
      const hasHost=()=>list().some(x=>x.presence&&x.presence.host===true);
      const t0=Date.now();
      while(!hasHost()&&Date.now()-t0<FIND_HOST_TIMEOUT)await new Promise(r=>setTimeout(r,250));
      if(!hasHost()){client.removeChannel(ch);throw new Error('no-room')}
    }

    return {
      async presence(p){const r=await ch.track(p);if(r!=='ok')throw new Error('track '+r)},
      onPeers(f){peersH.add(f);setTimeout(()=>{if(peersH.has(f)){lastPeers=list();f({peers:lastPeers,joined:[],left:[]})}},0);return()=>peersH.delete(f)},
      onConnection(f){connH.add(f);return()=>connH.delete(f)},
      on(e,f){if(!evH.has(e))evH.set(e,[]);evH.get(e).push(f);return()=>{const a=evH.get(e)||[];const i=a.indexOf(f);if(i>=0)a.splice(i,1)}},
      async emit(e,d){const r=await ch.send({type:'broadcast',event:'m',payload:{e,d,from:myId}});if(r!=='ok')throw new Error('send '+r)},
      peers:list,
      connected:()=>!closed&&status==='SUBSCRIBED',
      async leave(){closed=true;try{await ch.untrack()}catch(e){}try{await client.removeChannel(ch)}catch(e){}}
    };
  }

  window.MegyeharcOnline={load,room:()=>({join})};
})();
