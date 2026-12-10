package space.nettlegroup.vpnadmin

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Divider
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter

private val Forest = Color(0xFF28583D)
private val ForestDark = Color(0xFF183B28)
private val Canvas = Color(0xFFF4F6F1)
private val Ink = Color(0xFF1D2A22)
private val Muted = Color(0xFF738075)
private val Border = Color(0xFFE0E7DF)
private val White = Color(0xFFFFFEFC)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun NettleAdminApp(viewModel: MainViewModel) {
    val state by viewModel.state.collectAsState()
    val loginContext = androidx.compose.ui.platform.LocalContext.current
    val scheme = lightColorScheme(
        primary = Forest,
        onPrimary = Color.White,
        secondary = Color(0xFF78957F),
        background = Canvas,
        surface = White,
        onSurface = Ink,
        onBackground = Ink,
        error = Color(0xFFB34335)
    )

    MaterialTheme(colorScheme = scheme) {
        Surface(modifier = Modifier.fillMaxSize(), color = Canvas) {
            if (!state.authenticated) {
                LoginScreen(state, onLogin = {
                    val activity = loginContext as? android.app.Activity
                    activity?.let(viewModel::startLogin)
                })
            } else {
                val selected = state.tickets.firstOrNull { it.id == state.selectedTicketId }
                Scaffold(
                    containerColor = Canvas,
                    contentWindowInsets = WindowInsets.navigationBars,
                    topBar = {
                        TopAppBar(
                            title = {
                                Column {
                                    Text(
                                        selected?.ticketCode ?: "NettleVPN Admin",
                                        fontWeight = FontWeight.Bold,
                                        fontSize = 17.sp
                                    )
                                    Text(
                                        if (selected == null) "ПОДДЕРЖКА" else selected.subject,
                                        fontSize = 11.sp,
                                        color = Muted,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                            },
                            navigationIcon = {
                                if (state.selectedTicketId != null) {
                                    IconButton(onClick = viewModel::backToTickets) {
                                        Text("‹", fontSize = 30.sp, color = Forest)
                                    }
                                }
                            },
                            actions = {
                                IconButton(onClick = viewModel::refreshTickets) {
                                    Text("↻", fontSize = 24.sp, color = Forest)
                                }
                                IconButton(onClick = viewModel::logout) {
                                    Text("⇥", fontSize = 23.sp, color = Muted)
                                }
                            }
                        )
                    }
                ) { padding ->
                    Column(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(padding)
                            .imePadding()
                    ) {
                        if (state.error != null) {
                            StatusBanner(state.error!!, isError = true, onDismiss = viewModel::clearMessages)
                        } else if (state.notice != null && state.selectedTicketId == null) {
                            StatusBanner(state.notice!!, isError = false, onDismiss = viewModel::clearMessages)
                        }

                        if (state.selectedTicketId == null) {
                            TicketListScreen(
                                state = state,
                                onOpenTicket = viewModel::openTicket
                            )
                        } else {
                            ConversationScreen(
                                state = state,
                                ticket = selected,
                                onSend = viewModel::sendReply,
                                onClose = viewModel::closeTicket
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun LoginScreen(
    state: AdminUiState,
    onLogin: () -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Canvas)
            .padding(horizontal = 26.dp, vertical = 34.dp),
        verticalArrangement = Arrangement.Center
    ) {
        Surface(
            color = Forest,
            shape = RoundedCornerShape(17.dp),
            modifier = Modifier.size(58.dp)
        ) {
            Box(contentAlignment = Alignment.Center) {
                Text("N", color = Color.White, fontWeight = FontWeight.Black, fontSize = 28.sp)
            }
        }
        Spacer(Modifier.height(26.dp))
        Text("NETTLEVPN / ADMIN", fontSize = 11.sp, color = Forest, fontWeight = FontWeight.ExtraBold, letterSpacing = 1.8.sp)
        Spacer(Modifier.height(10.dp))
        Text("Поддержка\nвсегда под рукой.", fontSize = 34.sp, lineHeight = 39.sp, fontWeight = FontWeight.Bold, color = Ink)
        Spacer(Modifier.height(13.dp))
        Text(
            "Новые обращения, переписка с пользователями и быстрые ответы. Уведомления приходят даже когда приложение закрыто.",
            fontSize = 15.sp,
            color = Muted,
            lineHeight = 22.sp
        )
        Spacer(Modifier.height(28.dp))
        Button(
            onClick = onLogin,
            modifier = Modifier.fillMaxWidth().height(54.dp),
            shape = RoundedCornerShape(16.dp),
            colors = ButtonDefaults.buttonColors(containerColor = Forest)
        ) {
            Text("Войти через Nettle Verify", fontWeight = FontWeight.Bold)
        }
        if (state.busy) {
            Spacer(Modifier.height(18.dp))
            LinearProgressIndicator(modifier = Modifier.fillMaxWidth(), color = Forest)
        }
        state.error?.let {
            Spacer(Modifier.height(18.dp))
            StatusBanner(it, true, null)
        }
        state.notice?.let {
            Spacer(Modifier.height(18.dp))
            StatusBanner(it, false, null)
        }
        Spacer(Modifier.height(18.dp))
        Text("Доступ только для аккаунтов с правами администратора.", fontSize = 12.sp, color = Muted)
    }
}

@Composable
private fun TicketListScreen(
    state: AdminUiState,
    onOpenTicket: (Long) -> Unit
) {
    Column(modifier = Modifier.fillMaxSize()) {
        Row(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Column {
                Text("Обращения", fontSize = 24.sp, fontWeight = FontWeight.Bold, color = Ink)
                Text(
                    state.tickets.size.toString() + " всего · " +
                        state.tickets.count { it.status == "waiting_admin" }.toString() + " ждут ответа",
                    fontSize = 13.sp,
                    color = Muted
                )
            }
            if (state.refreshing) CircularProgressIndicator(modifier = Modifier.size(22.dp), strokeWidth = 2.dp, color = Forest)
        }

        if (state.pushStatus.isNotBlank()) {
            Text(
                state.pushStatus,
                modifier = Modifier.padding(horizontal = 20.dp, vertical = 4.dp),
                fontSize = 11.sp,
                color = if (state.pushStatus.contains("Нужна") || state.pushStatus.contains("Не удалось")) Color(0xFF94602A) else Muted
            )
        }

        if (state.tickets.isEmpty() && !state.refreshing) {
            Box(modifier = Modifier.fillMaxSize().padding(28.dp), contentAlignment = Alignment.Center) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Surface(color = Color(0xFFE7EEE7), shape = CircleShape, modifier = Modifier.size(72.dp)) {
                        Box(contentAlignment = Alignment.Center) {
                            Text("✓", fontSize = 30.sp, color = Forest)
                        }
                    }
                    Spacer(Modifier.height(16.dp))
                    Text("Пока тихо", fontSize = 20.sp, fontWeight = FontWeight.Bold, color = Ink)
                    Text("Новые обращения появятся здесь.", fontSize = 14.sp, color = Muted)
                }
            }
        } else {
            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                verticalArrangement = Arrangement.spacedBy(11.dp),
                contentPadding = androidx.compose.foundation.layout.PaddingValues(
                    start = 16.dp, end = 16.dp, top = 4.dp, bottom = 28.dp
                )
            ) {
                items(state.tickets, key = { it.id }) { ticket ->
                    TicketCard(ticket = ticket, onClick = { onOpenTicket(ticket.id) })
                }
            }
        }
    }
}

@Composable
private fun TicketCard(ticket: SupportTicket, onClick: () -> Unit) {
    Card(
        modifier = Modifier.fillMaxWidth().clickable(onClick = onClick),
        shape = RoundedCornerShape(20.dp),
        colors = CardDefaults.cardColors(containerColor = White),
        border = BorderStroke(1.dp, Border),
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
    ) {
        Column(modifier = Modifier.padding(17.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                Text(ticket.ticketCode, fontSize = 11.sp, color = Forest, fontWeight = FontWeight.ExtraBold, letterSpacing = .7.sp)
                StatusPill(ticket.status)
            }
            Spacer(Modifier.height(8.dp))
            Text(ticket.subject, fontWeight = FontWeight.Bold, color = Ink, fontSize = 16.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
            Spacer(Modifier.height(5.dp))
            Text(
                ticket.displayName + (ticket.telegramUsername?.let { " · @" + it } ?: ""),
                fontSize = 12.sp,
                color = Muted,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            if (ticket.lastMessage.isNotBlank()) {
                Spacer(Modifier.height(10.dp))
                Text(ticket.lastMessage, fontSize = 13.sp, color = Color(0xFF536057), maxLines = 2, overflow = TextOverflow.Ellipsis, lineHeight = 18.sp)
            }
            Spacer(Modifier.height(11.dp))
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                Text(prettyDate(ticket.updatedAt), fontSize = 11.sp, color = Muted)
            }
        }
    }
}

@Composable
private fun StatusPill(status: String) {
    val (label, background, foreground) = when (status) {
        "waiting_admin" -> Triple("ЖДЁТ ОТВЕТА", Color(0xFFFFEBD2), Color(0xFF87521D))
        "waiting_user" -> Triple("ЖДЁТ КЛИЕНТА", Color(0xFFE5EEE6), Forest)
        "closed" -> Triple("ЗАКРЫТО", Color(0xFFECEFED), Muted)
        else -> Triple("ОТКРЫТО", Color(0xFFE7EEF5), Color(0xFF395F83))
    }
    Surface(color = background, shape = RoundedCornerShape(50)) {
        Text(label, modifier = Modifier.padding(horizontal = 9.dp, vertical = 5.dp), color = foreground, fontSize = 9.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = .4.sp)
    }
}

@Composable
private fun ConversationScreen(
    state: AdminUiState,
    ticket: SupportTicket?,
    onSend: (String) -> Unit,
    onClose: () -> Unit
) {
    var draft by remember(state.selectedTicketId) { mutableStateOf("") }
    val listState = rememberLazyListState()

    LaunchedEffect(state.messages.size) {
        if (state.messages.isNotEmpty()) listState.animateScrollToItem(state.messages.lastIndex)
    }

    Column(modifier = Modifier.fillMaxSize()) {
        Row(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 17.dp, vertical = 8.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(ticket?.displayName ?: "Пользователь", fontSize = 14.sp, fontWeight = FontWeight.Bold, color = Ink)
                Text(ticket?.let { it.ticketCode + " · " + it.status } ?: "Загрузка обращения…", fontSize = 11.sp, color = Muted)
            }
            if (ticket?.status != "closed") {
                OutlinedButton(
                    onClick = onClose,
                    enabled = !state.busy,
                    shape = RoundedCornerShape(12.dp),
                    border = BorderStroke(1.dp, Border),
                    contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 12.dp, vertical = 8.dp)
                ) {
                    Text("Закрыть", fontSize = 12.sp, color = Muted)
                }
            }
        }
        Divider(color = Border)
        if (state.loadingMessages && state.messages.isEmpty()) {
            Box(modifier = Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) {
                CircularProgressIndicator(color = Forest)
            }
        } else if (state.messages.isEmpty()) {
            Box(modifier = Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) {
                Text("В этом обращении пока нет сообщений.", color = Muted, fontSize = 13.sp)
            }
        } else {
            LazyColumn(
                state = listState,
                modifier = Modifier.weight(1f).fillMaxWidth(),
                verticalArrangement = Arrangement.spacedBy(10.dp),
                contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 13.dp, vertical = 15.dp)
            ) {
                items(state.messages, key = { it.id }) { message ->
                    MessageBubble(message)
                }
            }
        }
        if (ticket?.status == "closed") {
            Text("Обращение закрыто", modifier = Modifier.fillMaxWidth().padding(16.dp), color = Muted, fontSize = 13.sp)
        } else {
            Row(
                modifier = Modifier.fillMaxWidth().background(White).padding(horizontal = 12.dp, vertical = 10.dp),
                verticalAlignment = Alignment.Bottom
            ) {
                OutlinedTextField(
                    value = draft,
                    onValueChange = { draft = it.take(4000) },
                    modifier = Modifier.weight(1f),
                    placeholder = { Text("Ответ пользователю…", fontSize = 14.sp) },
                    minLines = 1,
                    maxLines = 4,
                    shape = RoundedCornerShape(17.dp)
                )
                Spacer(Modifier.width(8.dp))
                Button(
                    onClick = {
                        val value = draft.trim()
                        if (value.isNotEmpty() && !state.sendingReply) {
                            onSend(value)
                            draft = ""
                        }
                    },
                    enabled = draft.isNotBlank() && !state.sendingReply,
                    modifier = Modifier.height(54.dp),
                    shape = RoundedCornerShape(16.dp),
                    contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 16.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = Forest)
                ) {
                    Text(if (state.sendingReply) "…" else "Отпр.")
                }
            }
        }
    }
}

@Composable
private fun MessageBubble(message: SupportMessage) {
    val isAdmin = message.senderRole == "admin"
    val isAssistant = message.senderRole == "assistant"
    val label = when {
        isAdmin -> "Вы"
        isAssistant -> "AI-помощник"
        else -> "Пользователь"
    }
    val bubbleColor = when {
        isAdmin -> Color(0xFFE3F0E5)
        isAssistant -> Color(0xFFF0F1ED)
        else -> White
    }
    val horizontal = if (isAdmin) Alignment.End else Alignment.Start

    Column(
        modifier = Modifier.fillMaxWidth(),
        horizontalAlignment = horizontal
    ) {
        Surface(
            color = bubbleColor,
            shape = RoundedCornerShape(
                topStart = 17.dp, topEnd = 17.dp,
                bottomStart = if (isAdmin) 17.dp else 5.dp,
                bottomEnd = if (isAdmin) 5.dp else 17.dp
            ),
            border = BorderStroke(1.dp, Border),
            modifier = Modifier.fillMaxWidth(if (isAdmin) .88f else .94f)
        ) {
            Column(modifier = Modifier.padding(horizontal = 14.dp, vertical = 11.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(label, fontSize = 10.sp, fontWeight = FontWeight.ExtraBold, color = if (isAssistant) Color(0xFF6D716D) else Forest)
                    Spacer(Modifier.width(7.dp))
                    Text(if (message.source == "telegram") "TELEGRAM" else "САЙТ", fontSize = 8.sp, color = Muted, letterSpacing = .5.sp)
                }
                Spacer(Modifier.height(6.dp))
                Text(message.body, fontSize = 14.sp, lineHeight = 20.sp, color = Ink)
                Spacer(Modifier.height(6.dp))
                Text(prettyDate(message.createdAt), fontSize = 9.sp, color = Muted, modifier = Modifier.align(Alignment.End))
            }
        }
    }
}

@Composable
private fun StatusBanner(message: String, isError: Boolean, onDismiss: (() -> Unit)?) {
    val background = if (isError) Color(0xFFF8E8E4) else Color(0xFFE8F0E6)
    val foreground = if (isError) Color(0xFF9B4034) else ForestDark
    Row(
        modifier = Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 5.dp)
            .background(background, RoundedCornerShape(13.dp))
            .padding(start = 13.dp, end = 7.dp, top = 10.dp, bottom = 10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(message, modifier = Modifier.weight(1f), color = foreground, fontSize = 12.sp, lineHeight = 17.sp)
        if (onDismiss != null) {
            TextButton(onClick = onDismiss) { Text("×", color = foreground, fontSize = 18.sp) }
        }
    }
}

private fun prettyDate(value: String): String {
    if (value.isBlank()) return ""
    return try {
        val instant = Instant.parse(value)
        DateTimeFormatter.ofPattern("dd.MM · HH:mm").withZone(ZoneId.systemDefault()).format(instant)
    } catch (_: Exception) {
        value.replace("T", " ").take(16)
    }
}
