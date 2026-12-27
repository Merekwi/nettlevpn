(() => {
  "use strict";
  const API="https://api.nettlegroup.space";
  const $=id=>document.getElementById(id);
  const requestedProject=new URLSearchParams(location.search).get("project")||"";
  const sourceProject=/^[a-z0-9][a-z0-9-]{1,39}$/i.test(requestedProject)?requestedProject.toLowerCase():"";
  const projectNames={nettlegroup:"Nettle Group",nettlevpn:"NettleVPN",palitra:"Palitra",springvision:"SpringVision",znarium:"Знариум",pokazateli:"Показатели","rbc-agency":"RBN Agency","royal-flight":"Royal Alliance","presidential-simulator":"Presidential Simulator",econscope:"EconScope",ubm:"UBM"};
  const state={user:null,tickets:[],selectedId:null,loading:false,sending:false,renderedTicketId:null,messageSignature:""};

  async function api(path,options={}) {
    const headers={Accept:"application/json",...(options.headers||{})};
    if(options.body!==undefined)headers["Content-Type"]="application/json";
    const response=await fetch(API+path,{method:options.method||"GET",credentials:"include",cache:"no-store",mode:"cors",headers,body:options.body});
    let data={};try{data=await response.json()}catch(_){}
    if(!response.ok){const error=new Error(data.error||("HTTP "+response.status));error.status=response.status;throw error;}
    return data;
  }
  function message(text,error=false){$("supportPageMessage").textContent=text||"";$("supportPageMessage").classList.toggle("error",!!error);}
  function projectLabel(slug){return ({nettlegroup:"Nettle Group",nettlevpn:"NettleVPN",palitra:"Palitra",springvision:"SpringVision",znarium:"Знариум",pokazateli:"Показатели","rbc-agency":"RBN Agency","royal-flight":"Royal Alliance","presidential-simulator":"Presidential Simulator",econscope:"EconScope",ubm:"UBM"})[String(slug||"").toLowerCase()]||String(slug||"Проект").replace(/-/g," ").toUpperCase();}
  function formatDate(value){const date=new Date(value);return Number.isNaN(date.getTime())?"":date.toLocaleString("ru-RU",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"});}
  function statusLabel(status,ticket){if(ticket?.status==="closed")return "Закрыто";if(ticket?.support_mode==="human")return status==="waiting_admin"?"Ждёт оператора":"Оператор подключён";return "ИИ-помощник";}
  function node(tag,className,text){const el=document.createElement(tag);if(className)el.className=className;if(text!==undefined)el.textContent=text;return el;}

  function renderTickets(){
    const root=$("supportTickets");root.replaceChildren();
    if(!state.tickets.length){
      const empty=node("div","support-empty-state");
      empty.append(node("span","support-empty-icon","✦"),node("strong","","Здесь пока тихо"),node("p","","Начни новый диалог. ИИ-помощник сначала попробует решить вопрос самостоятельно."));
      root.append(empty);return;
    }
    state.tickets.forEach(ticket=>{
      const button=node("button","support-ticket support-ticket-enter");
      button.type="button";button.setAttribute("aria-pressed",String(Number(ticket.id)===Number(state.selectedId)));
      const top=node("span","support-ticket-top");
      top.append(node("span","support-ticket-project-tag",projectLabel(ticket.project_slug)),node("span","support-ticket-code",ticket.ticket_code),node("span","support-ticket-status",statusLabel(ticket.status,ticket)));
      button.append(top,node("span","support-ticket-title",ticket.subject),node("span","support-ticket-preview",ticket.last_message||"Нет сообщений"),node("span","support-ticket-date",formatDate(ticket.updated_at)));
      button.style.animationDelay=(root.children.length*35)+"ms";
      button.addEventListener("click",()=>selectTicket(Number(ticket.id)));
      root.append(button);
    });
  }

  async function loadTickets(keepSelection=true){
    const data=await api("/api/support/tickets");
    state.tickets=Array.isArray(data.tickets)?data.tickets:[];
    if(keepSelection&&state.selectedId&&!state.tickets.some(item=>Number(item.id)===Number(state.selectedId)))state.selectedId=null;
    if(!state.selectedId&&state.tickets.length)state.selectedId=Number(state.tickets[0].id);
    renderTickets();
    if(state.selectedId)await loadMessages(state.selectedId);
    else showNewTicket();
  }

  function showNewTicket(){
    $("newTicketForm").hidden=false;
    $("supportConversation").hidden=true;
    const heading=node("div","support-chat-heading-copy");
    heading.append(node("h2","","Начнём с вопроса"),node("p","","ИИ-помощник NettleVPN поможет разобраться."));
    $("supportChatHeading").replaceChildren(heading);
  }

  function renderMessages(messages){
    const root=$("supportMessages");root.replaceChildren();
    if(!messages.length){
      const empty=node("div","support-chat-empty");
      empty.append(node("span","support-empty-icon","✦"),node("strong","","Диалог начался"),node("p","","Напиши сообщение ниже, и мы продолжим здесь."));
      root.append(empty);return;
    }
    messages.forEach(item=>{
      const admin=item.sender_role==="admin",assistant=item.sender_role==="assistant";
      const bubble=node("article","support-message support-message-enter"+(admin?" admin":assistant?" assistant":""));
      bubble.style.animationDelay=(root.children.length*45)+"ms";
      const meta=node("div","support-message-meta");
      meta.append(node("span","support-message-author",admin?"Поддержка NettleVPN":assistant?"AI-помощник NettleVPN":"Вы"),node("time","",formatDate(item.created_at)));
      bubble.append(meta,node("p","support-message-body",item.body));
      if(item.source==="telegram")bubble.append(node("div","support-message-source","Отправлено через Telegram"));
      root.append(bubble);
    });
    root.scrollTop=root.scrollHeight;
  }

  function showMessageSkeleton(){
    const root=$("supportMessages");root.replaceChildren();
    for(let i=0;i<4;i++){const skeleton=node("div","support-message-skeleton");skeleton.style.width=(i%2?"72%":"86%");skeleton.style.marginLeft=i%2?"auto":"0";root.append(skeleton);}
  }
  function appendTypingIndicator(){
    const root=$("supportMessages");
    const ticket=state.tickets.find(item=>Number(item.id)===Number(state.selectedId));
    const human=ticket?.support_mode==="human";
    const typing=node("div","support-typing"+(human?" is-human":""),"");
    const labelText=human?"Передаём сообщение оператору":"ИИ-помощник готовит ответ";
    typing.setAttribute("aria-label",labelText);
    const label=node("span","",labelText);
    const dots=node("span","support-typing-dots");
    for(let i=0;i<3;i++)dots.append(node("i"));
    typing.append(label,dots);root.append(typing);root.scrollTop=root.scrollHeight;
  }

  async function loadMessages(ticketId){
    const ticket=state.tickets.find(item=>Number(item.id)===Number(ticketId));
    if(!ticket)return showNewTicket();
    $("newTicketForm").hidden=true;
    $("supportConversation").hidden=false;
    $("supportChatHeading").replaceChildren();
    const meta=node("div","support-chat-heading-copy");
    meta.append(node("h2","",ticket.subject),node("p","",ticket.ticket_code+" · "+(ticket.support_mode==="human"?"Диалог с оператором":"Диалог с ИИ-помощником")));
    $("supportChatHeading").append(meta);
    const mode=node("span","support-mode-pill"+(ticket.support_mode==="human"?" human":""));
    mode.textContent=ticket.support_mode==="human"?(ticket.status==="waiting_admin"?"Передано оператору · ожидает ответа":"Оператор подключён"):"ИИ-помощник";
    $("supportChatHeading").append(mode);
    $("replyTicketBody").placeholder=ticket.support_mode==="human"?"Написать оператору…":"Написать ИИ-помощнику…";
    $("supportClosedNote").hidden=ticket.status!=="closed";
    $("replyTicketForm").hidden=ticket.status==="closed";
    if(state.renderedTicketId!==Number(ticketId))showMessageSkeleton();
    const data=await api("/api/support/messages?ticketId="+encodeURIComponent(ticketId));
    if(Number(state.selectedId)===Number(ticketId)){
      const messages=Array.isArray(data.messages)?data.messages:[];
      const signature=messages.map(item=>String(item.id)).join(":");
      if(state.renderedTicketId!==Number(ticketId)||signature!==state.messageSignature){
        renderMessages(messages);
        state.renderedTicketId=Number(ticketId);
        state.messageSignature=signature;
      }
    }
    renderTickets();
  }

  async function selectTicket(ticketId){
    state.selectedId=ticketId;
    renderTickets();
    try{await loadMessages(ticketId);message("");}
    catch(error){message("Не удалось загрузить переписку: "+error.message,true);}
  }

  async function loadTelegramStatus(){
    try{
      const data=await api("/api/support/status");
      if(data.telegramLinked){
        $("telegramStatus").textContent="Telegram подключён"+(data.telegramUsername?" · @"+data.telegramUsername:"")+". Ответы поддержки будут приходить в бот.";
        $("connectTelegram").hidden=false;$("connectTelegram").textContent="Переподключить Telegram";
      }else if(data.telegramBotUsername){
        $("telegramStatus").textContent="Telegram не подключён. Можно получать уведомления о новых ответах в боте @"+data.telegramBotUsername+".";
        $("connectTelegram").hidden=false;$("connectTelegram").textContent="Подключить Telegram";
      }else{
        $("telegramStatus").textContent="Чат на сайте уже доступен. Telegram-бот поддержки пока не настроен.";
        $("connectTelegram").hidden=true;
      }
    }catch(error){$("telegramStatus").textContent="Не удалось проверить подключение Telegram.";}
  }

  async function connectTelegram(){
    const button=$("connectTelegram");button.disabled=true;button.textContent="Создаём ссылку…";
    try{const data=await api("/api/support/telegram-link",{method:"POST",body:"{}"});location.href=data.url;}
    catch(error){message(error.message==="support_telegram_not_configured"?"Telegram-бот ещё не настроен администратором.": "Не удалось создать ссылку: "+error.message,true);}
    finally{button.disabled=false;button.textContent="Подключить Telegram";}
  }

  async function createTicket(event){
    event.preventDefault();if(state.sending)return;
    const subject=$("newTicketSubject").value.trim(),body=$("newTicketBody").value.trim();
    if(!subject||!body){message("Укажи тему и текст обращения.",true);return;}
    state.sending=true;$("createTicketButton").disabled=true;$("createTicketButton").classList.add("is-loading");$("createTicketButton").textContent="Отправляем…";
    try{
      const payload={subject,body};
      if(sourceProject)payload.projectSlug=sourceProject;
      const data=await api("/api/support/messages",{method:"POST",body:JSON.stringify(payload)});
      $("newTicketForm").reset();state.selectedId=Number(data.ticket.id);
      await loadTickets();message("Обращение "+data.ticket.ticket_code+" создано.");
    }catch(error){message("Не удалось отправить обращение: "+error.message,true);}
    finally{state.sending=false;$("createTicketButton").disabled=false;$("createTicketButton").classList.remove("is-loading");$("createTicketButton").textContent="Начать диалог";}
  }

  async function sendReply(event){
    event.preventDefault();if(state.sending||!state.selectedId)return;
    const body=$("replyTicketBody").value.trim();if(!body)return;
    state.sending=true;$("replyTicketButton").disabled=true;$("replyTicketButton").classList.add("is-loading");$("replyTicketButton").textContent="Отправляем…";
    try{
      appendTypingIndicator();
      const result=await api("/api/support/messages",{method:"POST",body:JSON.stringify({ticketId:state.selectedId,body})});
      $("replyTicketBody").value="";await loadTickets();
      message(result.assistant?.humanHandoff?"Сообщение передано оператору. ИИ больше не вмешивается.":result.assistant?.escalated?"Обращение передано оператору.":"Ответ ИИ получен.");
    }catch(error){message(error.message==="support_ticket_closed"?"Обращение закрыто. Создай новое.":"Не удалось отправить сообщение: "+error.message,true);}
    finally{state.sending=false;$("replyTicketButton").disabled=false;$("replyTicketButton").classList.remove("is-loading");$("replyTicketButton").textContent="Отправить";}
  }

  async function boot(){
    try{
      const sourceNode=$("supportSourceProject");
      if(sourceNode&&sourceProject){
        sourceNode.hidden=false;
        sourceNode.textContent="Проект: "+(projectNames[sourceProject]||sourceProject);
      }
      const session=await api("/api/session");
      if(!session.authenticated||!session.user){$("supportLogin").hidden=false;$("supportWorkspace").hidden=true;return;}
      state.user=session.user;$("supportIdentity").textContent=session.user.displayName||"Аккаунт NettleVPN";
      $("supportLogin").hidden=true;$("supportWorkspace").hidden=false;
      await Promise.all([loadTelegramStatus(),loadTickets()]);
    }catch(error){
      if(error.status===401){$("supportLogin").hidden=false;$("supportWorkspace").hidden=true;}
      else message("Не удалось загрузить поддержку. Обнови страницу.",true);
    }
  }

  $("newTicket").addEventListener("click",()=>{state.selectedId=null;renderTickets();showNewTicket();message("");});
  $("refreshSupport").addEventListener("click",async()=>{try{await loadTickets();await loadTelegramStatus();message("Обращения обновлены.");}catch(error){message("Не удалось обновить обращения: "+error.message,true);}});
  $("connectTelegram").addEventListener("click",connectTelegram);
  $("newTicketForm").addEventListener("submit",createTicket);
  $("replyTicketForm").addEventListener("submit",sendReply);
  $("replyTicketBody").addEventListener("keydown",event=>{
    if(event.key==="Enter"&&!event.shiftKey&&!event.isComposing){
      event.preventDefault();
      if(!$("replyTicketButton").disabled)$("replyTicketForm").requestSubmit();
    }
  });
  boot();
  window.setInterval(async()=>{if(document.visibilityState!=="visible"||!state.user||state.sending)return;try{await loadTickets();}catch(_){}},20000);
})();