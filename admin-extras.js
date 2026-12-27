(() => {
  "use strict";
  const API="https://api.nettlegroup.space";
  const $=id=>document.getElementById(id);
  const state={admin:false,promocodes:[],tickets:[],selectedTicketId:null,busy:false,renderedSupportTicketId:null,supportMessageSignature:""};

  async function api(path,options={}) {
    const headers={Accept:"application/json",...(options.headers||{})};
    if(options.body!==undefined)headers["Content-Type"]="application/json";
    const response=await fetch(API+path,{
      method:options.method||"GET",credentials:"include",cache:"no-store",mode:"cors",headers,body:options.body
    });
    let data={};try{data=await response.json()}catch(_){}
    if(!response.ok){const error=new Error(data.error||("HTTP "+response.status));error.status=response.status;error.data=data;throw error;}
    return data;
  }
  function node(tag,className,text){const el=document.createElement(tag);if(className)el.className=className;if(text!==undefined)el.textContent=text;return el;}
  function status(id,text,error=false){const el=$(id);if(!el)return;el.textContent=text||"";el.classList.toggle("error",!!error);}
  function date(value){if(!value)return "Без срока";const d=new Date(value);return Number.isNaN(d.getTime())?"—":d.toLocaleString("ru-RU",{dateStyle:"medium",timeStyle:"short"});}
  function projectLabel(slug){
    return ({nettlegroup:"Nettle Group",nettlevpn:"NettleVPN",palitra:"Palitra",springvision:"SpringVision",znarium:"Знариум",pokazateli:"Показатели","rbc-agency":"RBN Agency","royal-flight":"Royal Alliance","presidential-simulator":"Presidential Simulator",econscope:"EconScope",ubm:"UBM"})[String(slug||"").toLowerCase()]||String(slug||"Другой проект").replace(/-/g," ").toUpperCase();
  }
  function rubles(kopecks){return new Intl.NumberFormat("ru-RU",{maximumFractionDigits:2}).format(Number(kopecks||0)/100)+" ₽";}

  async function loadPromocodes(){
    status("promocodesMessage","Загружаем промокоды…");
    try{
      const data=await api("/api/admin/promocodes");
      state.promocodes=Array.isArray(data.promocodes)?data.promocodes:[];
      renderPromocodes();
      status("promocodesMessage","Загружено кодов: "+state.promocodes.length+".");
    }catch(error){status("promocodesMessage","Не удалось загрузить промокоды: "+error.message,true);}
  }
  function renderPromocodes(){
    const body=$("promocodesTable");body.replaceChildren();
    if(!state.promocodes.length){const row=node("tr");const cell=node("td","admin-empty","Промокодов пока нет.");cell.colSpan=6;row.append(cell);body.append(row);return;}
    state.promocodes.forEach(promo=>{
      const row=node("tr");
      const code=node("strong","admin-promo-code",promo.code);
      const codeCell=node("td");codeCell.append(code);row.append(codeCell);
      const discount=promo.discount_type==="percent"?Number(promo.discount_value)+"%":rubles(promo.discount_value);
      row.append(node("td","",discount));
      const cap=promo.max_redemptions==null?"без лимита":String(promo.max_redemptions);
      row.append(node("td","",String(promo.redeemed_count||0)+" / "+cap));
      row.append(node("td","",date(promo.ends_at)));
      const active=!!promo.is_active;
      const stateCell=node("td");stateCell.append(node("span","admin-role"+(active?" admin":""),active?"Активен":"Отключён"));row.append(stateCell);
      const actionCell=node("td");
      const copy=node("button","admin-inline-button","Копировать");
      copy.type="button";copy.addEventListener("click",async()=>{
        try{await navigator.clipboard.writeText(promo.code);status("promocodesMessage","Код "+promo.code+" скопирован.");}
        catch(_){status("promocodesMessage","Не удалось скопировать код. Выдели его в таблице.",true);}
      });
      const button=node("button","admin-inline-button",active?"Отключить":"Включить");
      button.type="button";button.addEventListener("click",()=>togglePromo(promo.id,!active));
      actionCell.append(copy,document.createTextNode(" "),button);row.append(actionCell);body.append(row);
    });
  }
  async function togglePromo(id,isActive){
    try{
      await api("/api/admin/promocodes/update",{method:"POST",body:JSON.stringify({id,isActive})});
      status("promocodesMessage",isActive?"Промокод включён.":"Промокод отключён.");
      await loadPromocodes();
    }catch(error){status("promocodesMessage","Не удалось изменить промокод: "+error.message,true);}
  }
  async function createPromo(event){
    event.preventDefault();
    const button=$("promoCreate");if(button.disabled)return;
    const type=$("promoDiscountType").value;
    const value=Number($("promoDiscountValue").value);
    const maxUses=$("promoMaxRedemptions").value.trim();
    const starts=$("promoStartsAt").value;
    const ends=$("promoEndsAt").value;
    if(!Number.isInteger(value)||value<1||(type==="percent"&&value>90)||(type==="fixed"&&value>1000000)){
      status("promocodesMessage",type==="percent"?"Процент должен быть от 1 до 90.":"Сумма скидки должна быть положительным числом до 1 000 000 ₽.",true);return;
    }
    button.disabled=true;button.textContent="Создаём…";
    try{
      const payload={
        code:$("promoCode").value.trim(),
        discountType:type,
        discountValue:value,
        maxRedemptions:maxUses?Number(maxUses):null,
        maxPerUser:Number($("promoMaxPerUser").value||1),
        minOrderRub:Number($("promoMinOrderRub").value||0),
        startsAt:starts?new Date(starts).toISOString():null,
        endsAt:ends?new Date(ends).toISOString():null
      };
      const data=await api("/api/admin/promocodes",{method:"POST",body:JSON.stringify(payload)});
      $("promoForm").reset();
      $("promoDiscountValue").value="10";$("promoMaxPerUser").value="1";$("promoMinOrderRub").value="0";
      status("promocodesMessage","Промокод "+data.promocode.code+" выпущен. Его можно скопировать из таблицы.");
      await loadPromocodes();
    }catch(error){status("promocodesMessage","Не удалось выпустить промокод: "+error.message,true);}
    finally{button.disabled=false;button.textContent="Выпустить промокод";}
  }

  async function loadSupportTickets(){
    try{
      const project=$("adminSupportProjectFilter")?.value||"";
      const data=await api("/api/admin/support/tickets"+(project?"?project="+encodeURIComponent(project):""));
      state.tickets=Array.isArray(data.tickets)?data.tickets:[];
      if(state.selectedTicketId&&!state.tickets.some(item=>Number(item.id)===Number(state.selectedTicketId)))state.selectedTicketId=null;
      if(!state.selectedTicketId&&state.tickets.length)state.selectedTicketId=Number(state.tickets[0].id);
      renderSupportTickets();
      if(state.selectedTicketId)await loadSupportConversation(state.selectedTicketId);
      else clearSupportConversation();
    }catch(error){status("adminSupportMessage","Не удалось загрузить обращения: "+error.message,true);}
  }
  function renderSupportTickets(){
    const root=$("adminSupportTickets");root.replaceChildren();
    if(!state.tickets.length){
      const empty=node("div","admin-support-empty");
      empty.append(node("strong","","Очередь свободна"),node("span","","Здесь появятся обращения из всех подключённых проектов NettleGroup."));
      root.append(empty);return;
    }
    state.tickets.forEach(ticket=>{
      const button=node("button","management-support-ticket management-support-ticket-enter");
      button.type="button";button.setAttribute("aria-pressed",String(Number(ticket.id)===Number(state.selectedTicketId)));
      const labels={open:"Новое",waiting_admin:"Нужен ответ",waiting_user:"Ждём клиента",closed:"Закрыто"};
      const top=node("span","management-support-ticket-top");
      top.append(node("span","management-support-project-tag",projectLabel(ticket.project_slug)),node("span","management-support-ticket-code",ticket.ticket_code),node("span","management-support-ticket-status "+ticket.status,labels[ticket.status]||ticket.status));
      const identity=[ticket.display_name||("Профиль #"+ticket.user_id),ticket.telegram_username?"@"+ticket.telegram_username:null].filter(Boolean).join(" · ");
      button.append(top,node("strong","management-support-ticket-subject",ticket.subject),node("span","management-support-ticket-identity",identity));
      if(ticket.last_message)button.append(node("span","management-support-ticket-preview",ticket.last_message));
      button.append(node("span","management-support-ticket-date",date(ticket.updated_at)));
      button.style.animationDelay=(root.children.length*35)+"ms";
      button.addEventListener("click",()=>selectSupportTicket(Number(ticket.id)));
      root.append(button);
    });
  }
  function clearSupportConversation(){
    const info=node("div","management-support-heading-info");
    info.append(node("strong","","Очередь оператора"),node("span","","Выбери переданный диалог, чтобы продолжить переписку."));
    $("adminSupportHeading").replaceChildren(info,node("span","management-support-mode","Операторская линия"));
    const empty=node("div","admin-support-empty");
    empty.append(node("strong","","Выбери диалог"),node("span","","История сообщений появится здесь. Ответы отправляются пользователю на сайте и в Telegram, если он подключён."));
    $("adminSupportMessages").replaceChildren(empty);
    $("adminSupportReplyForm").hidden=true;
    state.renderedSupportTicketId=null;
    state.supportMessageSignature="";
  }
  function showAdminMessageSkeleton(){
    const root=$("adminSupportMessages");root.replaceChildren();
    for(let i=0;i<4;i++){
      const skeleton=node("div","admin-support-skeleton");
      skeleton.style.width=(i%2?"69%":"82%");
      skeleton.style.marginLeft=i%2?"auto":"0";
      root.append(skeleton);
    }
  }
  function renderSupportMessages(messages){
    const root=$("adminSupportMessages");root.replaceChildren();
    if(!messages.length){
      const empty=node("div","admin-support-empty");
      empty.append(node("strong","","Пока нет сообщений"),node("span","","Сообщение пользователя появится в этом окне."));
      root.append(empty);return;
    }
    messages.forEach(item=>{
      const admin=item.sender_role==="admin",assistant=item.sender_role==="assistant";
      const roleClass=admin?"admin":assistant?"assistant":"user";
      const bubble=node("article","management-support-message "+roleClass);
      bubble.style.animationDelay=(root.children.length*45)+"ms";
      bubble.append(node("small","management-support-message-meta", (admin?"Вы · оператор":assistant?"ИИ-помощник":"Пользователь")+" · "+date(item.created_at)+(item.source==="telegram"?" · Telegram":" · Сайт")));
      bubble.append(node("p","",item.body));
      root.append(bubble);
    });
    root.scrollTop=root.scrollHeight;
  }
  async function loadSupportConversation(ticketId){
    const ticket=state.tickets.find(item=>Number(item.id)===Number(ticketId));
    if(!ticket){clearSupportConversation();return;}
    const heading=$("adminSupportHeading");
    const info=node("div","management-support-heading-info");
    info.append(
      node("strong","",ticket.ticket_code+" · "+ticket.subject),
      node("span","",(ticket.display_name||("Профиль #"+ticket.user_id))+" · "+(ticket.telegram_username?"@"+ticket.telegram_username:"аккаунт Nettle Group")),
      node("span","management-support-heading-project","Проект · "+projectLabel(ticket.project_slug))
    );
    heading.replaceChildren(info,node("span","management-support-mode",ticket.status==="waiting_admin"?"Нужен ответ оператора":ticket.status==="waiting_user"?(ticket.support_mode==="ai"?"ИИ отвечает · можно подключиться":"Ответ отправлен · ждём клиента"):"Диалог закрыт"));
    $("adminSupportReplyForm").hidden=ticket.status==="closed";
    $("adminSupportClose").hidden=ticket.status==="closed";
    if(state.renderedSupportTicketId!==Number(ticketId))showAdminMessageSkeleton();
    const data=await api("/api/admin/support/messages?ticketId="+encodeURIComponent(ticketId));
    if(Number(state.selectedTicketId)===Number(ticketId)){
      const messages=Array.isArray(data.messages)?data.messages:[];
      const signature=messages.map(item=>String(item.id)).join(":");
      if(state.renderedSupportTicketId!==Number(ticketId)||signature!==state.supportMessageSignature){
        renderSupportMessages(messages);
        state.renderedSupportTicketId=Number(ticketId);
        state.supportMessageSignature=signature;
      }
    }
    renderSupportTickets();
  }
  async function selectSupportTicket(ticketId){
    state.selectedTicketId=ticketId;renderSupportTickets();
    try{await loadSupportConversation(ticketId);status("adminSupportMessage","");}
    catch(error){status("adminSupportMessage","Не удалось открыть переписку: "+error.message,true);}
  }
  async function replySupport(event){
    event.preventDefault();if(state.busy||!state.selectedTicketId)return;
    const body=$("adminSupportReply").value.trim();if(!body)return;
    state.busy=true;$("adminSupportSend").disabled=true;$("adminSupportSend").classList.add("is-loading");$("adminSupportSend").textContent="Отправляем…";
    try{
      const result=await api("/api/admin/support/reply",{method:"POST",body:JSON.stringify({ticketId:state.selectedTicketId,body})});
      $("adminSupportReply").value="";
      await loadSupportTickets();
      status("adminSupportMessage",result.telegramNotified?"Ответ отправлен на сайте и продублирован пользователю в Telegram.":"Ответ сохранён на сайте. Telegram не привязан или уведомление не доставлено.");
    }catch(error){status("adminSupportMessage","Не удалось отправить ответ: "+error.message,true);}
    finally{state.busy=false;$("adminSupportSend").disabled=false;$("adminSupportSend").classList.remove("is-loading");$("adminSupportSend").textContent="Ответить";}
  }
  async function closeSupport(){
    if(!state.selectedTicketId)return;
    const button=$("adminSupportClose");button.disabled=true;
    try{
      await api("/api/admin/support/close",{method:"POST",body:JSON.stringify({ticketId:state.selectedTicketId})});
      status("adminSupportMessage","Обращение закрыто.");
      await loadSupportTickets();
    }catch(error){status("adminSupportMessage","Не удалось закрыть обращение: "+error.message,true);}
    finally{button.disabled=false;}
  }
  async function loadBotStatus(){
    try{
      const data=await api("/api/admin/support/bot");
      $("supportBotStatus").textContent=data.configured?"Подключён":"Не настроен";
      if(data.configured){
        $("supportBotUsername").value=data.username||"";
        $("supportBotToken").required=false;
        $("supportBotToken").placeholder="Токен сохранён. Заполни только при замене.";
        status("supportBotMessage","Бот @"+data.username+" подключён. Вебхук и кнопка меню настроены.");
      }else{
        $("supportBotToken").required=true;
        status("supportBotMessage","Создай отдельного бота через @BotFather и введи его токен.");
      }
    }catch(error){status("supportBotMessage","Не удалось проверить бота: "+error.message,true);}
  }
  async function saveBot(event){
    event.preventDefault();
    const token=$("supportBotToken").value.trim(),username=$("supportBotUsername").value.trim().replace(/^@/,"");
    if(!username||(!token&&$("supportBotToken").required)){status("supportBotMessage","Нужны имя и токен бота.",true);return;}
    const button=$("supportBotSave");button.disabled=true;button.textContent="Проверяем бота…";
    try{
      await api("/api/admin/support/bot",{method:"POST",body:JSON.stringify({botToken:token,botUsername:username})});
      $("supportBotToken").value="";$("supportBotToken").required=false;
      $("supportBotToken").placeholder="Токен сохранён. Заполни только при замене.";
      $("supportBotStatus").textContent="Подключён";
      status("supportBotMessage","Бот @"+username+" проверен. Вебхук, команды и кнопка Mini App настроены.");
    }catch(error){
      const messages={support_bot_username_mismatch:"Имя бота не совпадает с токеном.",support_bot_credentials_invalid:"Проверь токен и имя пользователя бота.",support_bot_credentials_required:"Для другого имени бота нужен его токен.",support_bot_connection_failed:"Telegram не подтвердил токен или не удалось установить вебхук."};
      status("supportBotMessage",messages[error.message]||("Не удалось подключить бота: "+error.message),true);
    }finally{button.disabled=false;button.textContent="Подключить и проверить бота";}
  }

  async function testSupportAI(){
    const button=$("supportAiTest");
    button.disabled=true;button.textContent="Проверяем модель…";
    status("supportAiStatus","Проверяем доступ к OpenRouter и отправляем тестовый запрос…");
    try{
      const data=await api("/api/admin/support/ai-test",{method:"POST",body:"{}"});
      const quota=data.quota;
      const quotaText=quota&&Number.isFinite(Number(quota.remaining))
        ?" · лимит: "+quota.remaining+" из "+quota.limit+" запросов осталось"
        :"";
      status("supportAiStatus","AI отвечает. Модель: "+data.model+(data.provider?" · провайдер: "+data.provider:"")+quotaText+" · ответ: "+data.response);
    }catch(error){
      const data=error.data||{};
      const quota=data.quota;
      if(error.message==="openrouter_free_daily_limit"){
        status("supportAiStatus","Суточная квота бесплатных моделей исчерпана: использовано "+(quota?.used??"?")+" из "+(quota?.limit??"?")+". Общая квота OpenRouter для всех проектов с этим ключом.",true);
      }else if(Array.isArray(data.details)&&data.details.length){
        status("supportAiStatus","AI недоступен: "+data.details.join(" | "),true);
      }else{
        status("supportAiStatus","Проверка AI не прошла: "+error.message,true);
      }
    }finally{
      button.disabled=false;button.textContent="Проверить AI-помощника";
    }
  }

  async function boot(){
    try{
      const session=await api("/api/session");
      if(!session.authenticated||!session.user?.isAdmin)return;
      state.admin=true;
      await Promise.all([loadPromocodes(),loadSupportTickets(),loadBotStatus()]);
    }catch(_){}
  }

  $("promoForm").addEventListener("submit",createPromo);
  $("refreshPromocodes").addEventListener("click",loadPromocodes);
  $("refreshAdminSupport").addEventListener("click",loadSupportTickets);
  $("adminSupportProjectFilter").addEventListener("change",()=>{state.selectedTicketId=null;state.renderedSupportTicketId=null;state.supportMessageSignature="";loadSupportTickets();});
  $("adminSupportReplyForm").addEventListener("submit",replySupport);
  $("adminSupportClose").addEventListener("click",closeSupport);
  $("supportBotForm").addEventListener("submit",saveBot);
  $("supportAiTest").addEventListener("click",testSupportAI);
  $("promoDiscountType").addEventListener("change",()=>{
    const input=$("promoDiscountValue");
    if($("promoDiscountType").value==="percent"){input.max="90";input.value=Math.min(90,Number(input.value)||10);}
    else{input.max="1000000";input.value="100";}
  });
  boot();
  window.setInterval(async()=>{
    if(document.visibilityState!=="visible"||!state.admin||state.busy)return;
    try{await loadSupportTickets();}catch(_){}
  },20000);
})();