(() => {
  "use strict";
  const API="https://api.nettlegroup.space";
  const $=id=>document.getElementById(id);
  const state={admin:false,promocodes:[],tickets:[],selectedTicketId:null,busy:false};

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
      const data=await api("/api/admin/support/tickets");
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
    if(!state.tickets.length){root.append(node("p","admin-empty","Новых обращений пока нет."));return;}
    state.tickets.forEach(ticket=>{
      const button=node("button","management-support-ticket");
      button.type="button";button.setAttribute("aria-pressed",String(Number(ticket.id)===Number(state.selectedTicketId)));
      button.append(node("strong","",ticket.ticket_code+" · "+ticket.subject));
      const identity=[ticket.display_name||("Профиль #"+ticket.user_id),ticket.telegram_username?"@"+ticket.telegram_username:null].filter(Boolean).join(" · ");
      const labels={open:"Открыто",waiting_admin:"Ждёт ответа",waiting_user:"Ждёт пользователя",closed:"Закрыто"};
      button.append(node("span","",identity+" · "+(labels[ticket.status]||ticket.status)));
      if(ticket.last_message)button.append(node("span","",ticket.last_message));
      button.addEventListener("click",()=>selectSupportTicket(Number(ticket.id)));
      root.append(button);
    });
  }
  function clearSupportConversation(){
    $("adminSupportHeading").replaceChildren(node("strong","","Выбери обращение"),node("span","","Ответы клиентам отправляются с сайта."));
    $("adminSupportMessages").replaceChildren(node("p","admin-empty","Сообщения появятся здесь."));
    $("adminSupportReplyForm").hidden=true;
  }
  function renderSupportMessages(messages){
    const root=$("adminSupportMessages");root.replaceChildren();
    if(!messages.length){root.append(node("p","admin-empty","Сообщений пока нет."));return;}
    messages.forEach(item=>{
      const admin=item.sender_role==="admin",assistant=item.sender_role==="assistant";
      const bubble=node("article","management-support-message"+(admin?" admin":assistant?" assistant":""));
      bubble.append(node("small","",(admin?"Администрация":assistant?"AI-помощник":"Пользователь")+" · "+date(item.created_at)+(item.source==="telegram"?" · Telegram":" · Сайт")));
      bubble.append(node("p","",item.body));
      root.append(bubble);
    });
    root.scrollTop=root.scrollHeight;
  }
  async function loadSupportConversation(ticketId){
    const ticket=state.tickets.find(item=>Number(item.id)===Number(ticketId));
    if(!ticket){clearSupportConversation();return;}
    const heading=$("adminSupportHeading");heading.replaceChildren(
      node("strong","",ticket.ticket_code+" · "+ticket.subject),
      node("span","", (ticket.display_name||("Профиль #"+ticket.user_id))+" · "+ticket.status)
    );
    $("adminSupportReplyForm").hidden=ticket.status==="closed";
    $("adminSupportClose").hidden=ticket.status==="closed";
    const data=await api("/api/admin/support/messages?ticketId="+encodeURIComponent(ticketId));
    if(Number(state.selectedTicketId)===Number(ticketId))renderSupportMessages(Array.isArray(data.messages)?data.messages:[]);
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
    state.busy=true;$("adminSupportSend").disabled=true;$("adminSupportSend").textContent="Отправляем…";
    try{
      const result=await api("/api/admin/support/reply",{method:"POST",body:JSON.stringify({ticketId:state.selectedTicketId,body})});
      $("adminSupportReply").value="";
      await loadSupportTickets();
      status("adminSupportMessage",result.telegramNotified?"Ответ отправлен на сайте и продублирован пользователю в Telegram.":"Ответ сохранён на сайте. Telegram не привязан или уведомление не доставлено.");
    }catch(error){status("adminSupportMessage","Не удалось отправить ответ: "+error.message,true);}
    finally{state.busy=false;$("adminSupportSend").disabled=false;$("adminSupportSend").textContent="Ответить";}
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
  async function loadMobilePushConfig(){
    try{
      const data=await api("/api/admin/mobile/push-config");
      $("mobilePushStatus").textContent=data.configured?"Firebase подключён":"Не настроено";
      $("firebaseProjectId").value=data.projectId||"";
      status("mobilePushMessage",data.configured
        ?"Firebase-проект "+data.projectId+" сохранён. Приватный ключ хранится зашифрованным. Для замены вставь новый JSON Service Account."
        :"Добавь Firebase Project ID и Service Account JSON, чтобы включить push-уведомления.");
    }catch(error){
      status("mobilePushMessage","Не удалось проверить Firebase: "+error.message,true);
    }
  }
  async function saveMobilePushConfig(event){
    event.preventDefault();
    const projectId=$("firebaseProjectId").value.trim();
    const serviceAccountJson=$("firebaseServiceAccountJson").value.trim();
    if(!projectId||!serviceAccountJson){
      status("mobilePushMessage","Для первичной настройки нужны Project ID и полный JSON Service Account.",true);
      return;
    }
    const button=$("mobilePushSave");button.disabled=true;button.textContent="Проверяем Firebase…";
    try{
      const result=await api("/api/admin/mobile/push-config",{
        method:"POST",body:JSON.stringify({projectId,serviceAccountJson})
      });
      $("firebaseServiceAccountJson").value="";
      $("mobilePushStatus").textContent="Firebase подключён";
      status("mobilePushMessage","Firebase подключён, сервер успешно получил OAuth access token для отправки FCM. Проект: "+result.projectId+".");
    }catch(error){
      const messages={
        firebase_config_required:"Укажи Project ID и JSON Service Account.",
        firebase_service_account_invalid_json:"JSON Service Account повреждён или содержит синтаксическую ошибку.",
        firebase_service_account_invalid:"Project ID не совпадает с проектом Service Account или в JSON нет приватного ключа.",
        firebase_service_account_auth_failed:"Google отклонил Service Account. Проверь приватный ключ и права Firebase Cloud Messaging Admin."
      };
      status("mobilePushMessage",messages[error.message]||("Не удалось подключить Firebase: "+error.message),true);
    }finally{
      button.disabled=false;button.textContent="Сохранить Firebase и проверить доступ";
    }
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
      await Promise.all([loadPromocodes(),loadSupportTickets(),loadBotStatus(),loadMobilePushConfig()]);
    }catch(_){}
  }

  $("promoForm").addEventListener("submit",createPromo);
  $("refreshPromocodes").addEventListener("click",loadPromocodes);
  $("refreshAdminSupport").addEventListener("click",loadSupportTickets);
  $("adminSupportReplyForm").addEventListener("submit",replySupport);
  $("adminSupportClose").addEventListener("click",closeSupport);
  $("supportBotForm").addEventListener("submit",saveBot);
  $("mobilePushConfigForm").addEventListener("submit",saveMobilePushConfig);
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