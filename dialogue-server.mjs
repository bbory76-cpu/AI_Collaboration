import {readFile,mkdtemp} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {dialogueStore} from './dialogue-store.mjs';
import {conductDialogue} from './dialogue-workflow.mjs';
import {roomDir} from './dashboard-store.mjs';

export async function installDialogue({server,db,send,isBusy,lock,unlock}) {
  const store=dialogueStore(db);
  store.recover();
  store.remember('user:communication','상대의 이해·질문·실행 근거를 확인하고 대화 이력과 합의를 기억한다. 단순 수신 답변을 검증 완료로 표시하지 않는다.','user-20261202');
  store.remember('user:updates','엘도 자동 업데이트는 하지 않는다. 사용자가 원할 때 직접 진행한다.','user-20261202');
  store.remember('user:separation','라라월드는 엘도와 별개의 개발 프로젝트다. 코드·엔진·설정·로그인을 독립적으로 유지한다.','user-20261202');
  const cwd=await mkdtemp(join(tmpdir(),'dialogue-room-'));
  let active=null;
  const delegates=server.listeners('request');
  server.removeAllListeners('request');
  server.on('request',async(req,res)=>{
    try {
      const url=new URL(req.url || '/','http://127.0.0.1:43127');
      const origin=req.headers.origin;
      const allowed=req.headers.host==='127.0.0.1:43127'&&(!origin||origin==='http://127.0.0.1:43127');
      if(url.pathname.startsWith('/api/dialogues')) {
        if(!allowed||req.headers['x-review-room']!=='1'||(req.method==='POST'&&origin!=='http://127.0.0.1:43127')) return send(res,403,{error:'이 PC의 대화 방에서 요청하세요.'});
        if(req.method==='GET'&&url.pathname==='/api/dialogues') return send(res,200,{threads:store.list(),memory:store.memory(),active});
        const id=url.pathname.split('/')[3];
        if(req.method==='GET'&&id) {const t=store.get(id);return send(res,t?200:404,t||{error:'대화를 찾지 못했습니다.'});}
        if(req.method==='POST'&&(url.pathname==='/api/dialogues'||url.pathname.endsWith('/messages'))) {
          if(active||isBusy()) return send(res,409,{error:'진행 중인 대화·검수가 끝난 후 보내주세요.'});
          let body='';for await(const chunk of req){body+=chunk.toString('utf8');if(Buffer.byteLength(body)>20000)return send(res,413,{error:'메시지가 너무 깁니다.'});}
          let input;try{input=JSON.parse(body);}catch{return send(res,400,{error:'메시지 형식이 올바르지 않습니다.'});}
          if(typeof input.message!=='string'||!input.message.trim()||input.message.length>6000)return send(res,400,{error:'대화할 내용을 입력하세요.'});
          const thread=id?store.get(id):store.create(input.message.trim());
          if(!thread)return send(res,404,{error:'대화를 찾지 못했습니다.'});
          thread.requiredActions=/last30days/i.test(thread.goal+' '+input.message)?['last30days-preflight','room-memory-check']:['room-memory-check'];
          store.add(thread,'user',input.message.trim());
          active=thread.id;lock();
          send(res,202,thread);
          void conductDialogue(thread,store,{cwd}).finally(()=>{active=null;unlock();}).catch(error=>console.error('공동 대화 저장 오류:',error));
          return;
        }
        return send(res,404,{error:'대화 경로를 찾지 못했습니다.'});
      }
      if(allowed&&req.method==='GET'&&['/dialogue-ui.js','/dialogue-ui.css'].includes(url.pathname)) {
        res.writeHead(200,{'Content-Type':url.pathname.endsWith('.js')?'text/javascript; charset=utf-8':'text/css; charset=utf-8','Cache-Control':'no-store'});
        return res.end(await readFile(join(roomDir,'dist',url.pathname.slice(1))));
      }
      if(allowed&&req.method==='GET'&&['/','/index.html'].includes(url.pathname)) {
        let html=await readFile(join(roomDir,'dist/index.html'),'utf8');
        html=html.replace('</head>','<script defer src="/persistence.js"></script><script defer src="/dialogue-ui.js"></script><link rel="stylesheet" href="/persistence.css"><link rel="stylesheet" href="/dialogue-ui.css"></head>');
        html=html.replaceAll('9개 채널','10개 채널').replaceAll('내일(Day 5)','기록 불러오는 중').replace('Day 5 개선 분석','날짜별 개선 분석');
        res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});return res.end(html);
      }
      for(const handler of delegates) await handler.call(server,req,res);
    }catch(error){console.error('대화 방 오류:',error);if(!res.headersSent)send(res,500,{error:'대화 기록을 처리하지 못했습니다.'});else if(!res.writableEnded)res.end();}
  });
  return {store};
}
