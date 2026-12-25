const API = "https://api.telegram.org";

export default async function handler(req, res) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;

  if (req.method === "GET") {
    res.setHeader("content-type", "text/html; charset=utf-8");
    res.status(200).send(`<!doctype html>
<html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Подключение бота БСС</title>
<style>body{font:16px system-ui;max-width:520px;margin:48px auto;padding:0 20px;color:#202124}input,button{box-sizing:border-box;width:100%;padding:14px;margin:8px 0;border:1px solid #bbb;border-radius:10px;font:inherit}button{background:#202124;color:white;border:0;cursor:pointer}#status{white-space:pre-wrap;margin-top:16px}</style>
<h2>Подключение Telegram-бота БСС</h2>
<p>Введите значение TELEGRAM_WEBHOOK_SECRET, которое вы сохранили в Vercel. Оно не отправляется в чат и используется только для регистрации webhook.</p>
<form id="f"><input id="key" type="password" autocomplete="off" placeholder="Webhook secret" required><button>Подключить Telegram</button></form>
<div id="status"></div>
<script>
document.getElementById('f').addEventListener('submit',async e=>{e.preventDefault();const s=document.getElementById('status');s.textContent='Подключаем…';try{const r=await fetch(location.pathname,{method:'POST',headers:{'x-setup-key':document.getElementById('key').value}});const j=await r.json();s.textContent=j.ok?'Webhook подключён. Теперь откройте бота и отправьте /start, затем /whoami.':('Ошибка: '+(j.error||'не удалось подключить'));}catch(_){s.textContent='Не удалось выполнить запрос. Проверьте настройки Vercel.'}});
</script></html>`);
    return;
  }

  if (req.method !== "POST") {
    res.status(405).json({ ok: false, error: "Method not allowed" });
    return;
  }
  if (!token || !secret) {
    res.status(503).json({ ok: false, error: "Environment variables are missing" });
    return;
  }
  if (req.headers["x-setup-key"] !== secret) {
    res.status(401).json({ ok: false, error: "Неверный webhook secret" });
    return;
  }

  try {
    const host = req.headers.host;
    const url = "https://" + host + "/api/telegram/webhook";
    const response = await fetch(API + "/bot" + token + "/setWebhook", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        url,
        secret_token: secret,
        allowed_updates: ["message", "callback_query"],
      }),
    });
    const result = await response.json();
    if (!response.ok || !result.ok) {
      res.status(502).json({ ok: false, error: result.description || "Telegram API error" });
      return;
    }
    res.status(200).json({ ok: true, description: result.description || "Webhook was set" });
  } catch (error) {
    console.error("BSS webhook setup error:", error);
    res.status(500).json({ ok: false, error: "Webhook setup failed" });
  }
}
