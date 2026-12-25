const API = "https://api.telegram.org";

async function telegram(method, token, body) {
  const response = await fetch("https://api.telegram.org/bot" + token + "/" + method, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok || !result.ok) throw new Error(result.description || "Telegram API error");
  return result.result;
}

const mainMenu = {
  inline_keyboard: [
    [{ text: "Услуги", callback_data: "menu:services" }, { text: "Портфолио", callback_data: "menu:portfolio" }],
    [{ text: "Оставить заявку", callback_data: "menu:request" }],
    [{ text: "Связаться с БСС", callback_data: "menu:contact" }],
  ],
};

const services = [
  ["demolition", "Демонтаж"],
  ["floors", "Наливные полы и стяжка"],
  ["laminate", "Укладка ламината"],
  ["finishing", "Штукатурка, шпаклёвка и покраска"],
  ["complex", "Комплексная отделка"],
];

function servicesKeyboard() {
  return {
    inline_keyboard: services.map(([id, title]) => [{ text: title, callback_data: "service:" + id }]).concat([
      [{ text: "← Главное меню", callback_data: "menu:home" }],
    ]),
  };
}

function serviceTitle(id) {
  return services.find(([key]) => key === id)?.[1] || "Не указана";
}

function serviceDescription(id) {
  const descriptions = {
    demolition: "Демонтажные работы любой сложности: отделка, перегородки, стены, стяжка и подготовка помещений.",
    floors: "Устройство наливных полов и стяжек. Подбор технологии и подготовка основания под задачу объекта.",
    laminate: "Профессиональная укладка ламината, подготовка основания, подрезка и монтаж плинтуса.",
    finishing: "Штукатурка, шпаклёвка, грунтование и окраска стен и потолков.",
    complex: "Комплексные строительные и отделочные работы на объектах.",
  };
  return descriptions[id] || "Расскажите, какая работа требуется — мы уточним детали.";
}

async function sendAdmin(token, text, chatId) {
  const adminId = process.env.ADMIN_CHAT_ID;
  if (!adminId) {
    await telegram("sendMessage", token, {
      chat_id: chatId,
      text: "Бот проходит настройку. Контакт получен, но уведомления владельцу ещё не подключены.",
    });
    return false;
  }
  await telegram("sendMessage", token, { chat_id: adminId, text, disable_web_page_preview: true });
  return true;
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(200).send("BSS Telegram bot is running");
    return;
  }

  const token = process.env.TELEGRAM_BOT_TOKEN;
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!token || !secret) {
    res.status(503).json({ ok: false, error: "Bot environment is not configured" });
    return;
  }
  if (req.headers["x-telegram-bot-api-secret-token"] !== secret) {
    res.status(401).json({ ok: false });
    return;
  }

  try {
    const update = req.body || {};

    if (update.callback_query) {
      const query = update.callback_query;
      const chatId = query.message?.chat?.id;
      const data = query.data || "";
      await telegram("answerCallbackQuery", token, { callback_query_id: query.id });

      if (data === "menu:home") {
        await telegram("sendMessage", token, {
          chat_id: chatId,
          text: "БСС — строительные и отделочные работы.\n\nВыберите нужный раздел:",
          reply_markup: mainMenu,
        });
      } else if (data === "menu:services") {
        await telegram("sendMessage", token, { chat_id: chatId, text: "Выберите направление работ:", reply_markup: servicesKeyboard() });
      } else if (data.startsWith("service:")) {
        const id = data.slice(8);
        await telegram("sendMessage", token, {
          chat_id: chatId,
          text: "*" + serviceTitle(id) + "*\n\n" + serviceDescription(id) + "\n\nЧтобы обсудить задачу, оставьте заявку.",
          parse_mode: "Markdown",
          reply_markup: { inline_keyboard: [[{ text: "Оставить заявку", callback_data: "request:" + id }], [{ text: "← Все услуги", callback_data: "menu:services" }]] },
        });
      } else if (data === "menu:portfolio") {
        await telegram("sendMessage", token, {
          chat_id: chatId,
          text: "Портфолио БСС\n\nВыполняем демонтаж, подготовку оснований, устройство полов и отделочные работы.\n\nФотографии и описания объектов добавляются после подготовки подтверждённых материалов. Напишите, какой тип работ вас интересует — подберём релевантные примеры.",
          reply_markup: { inline_keyboard: [[{ text: "Запросить примеры работ", callback_data: "menu:request" }], [{ text: "← Главное меню", callback_data: "menu:home" }]] },
        });
      } else if (data === "menu:contact") {
        await telegram("sendMessage", token, {
          chat_id: chatId,
          text: "Оставьте заявку через меню — мы получим ваши контакты и описание задачи. Также можно написать в этот чат.",
          reply_markup: mainMenu,
        });
      } else if (data === "menu:request" || data.startsWith("request:")) {
        const selected = data.startsWith("request:") ? data.slice(8) : "";
        await telegram("sendMessage", token, {
          chat_id: chatId,
          text: "Заявка в БСС" + (selected ? "\nНаправление: " + serviceTitle(selected) : "") + "\n\nНажмите кнопку ниже, чтобы отправить номер телефона. После этого напишите одним сообщением адрес объекта, примерную площадь и что требуется сделать.",
          reply_markup: { keyboard: [[{ text: "Отправить мой номер телефона", request_contact: true }], [{ text: "Отмена" }]], resize_keyboard: true, one_time_keyboard: true },
        });
      }
      res.status(200).json({ ok: true });
      return;
    }

    const message = update.message;
    if (!message) {
      res.status(200).json({ ok: true });
      return;
    }

    const chatId = message.chat.id;
    const user = message.from || {};
    const identity = [user.first_name, user.last_name, user.username ? "@" + user.username : null, "Telegram ID: " + user.id].filter(Boolean).join(" | ");

    if (message.text === "/whoami") {
      await telegram("sendMessage", token, { chat_id: chatId, text: "Ваш Telegram ID: " + user.id + "\n\nСохраните его для подключения уведомлений владельцу." });
    } else if (message.text === "/start" || message.text?.startsWith("/start ")) {
      await telegram("sendMessage", token, {
        chat_id: chatId,
        text: "Здравствуйте! Это БСС — строительные и отделочные работы.\n\nПомогаем с демонтажом, устройством полов, укладкой ламината и отделкой. Выберите, что вас интересует:",
        reply_markup: mainMenu,
      });
    } else if (message.contact) {
      const contact = message.contact;
      const ownContact = !contact.user_id || contact.user_id === user.id;
      const phone = contact.phone_number || "не указан";
      const contactName = [contact.first_name, contact.last_name].filter(Boolean).join(" ");
      const adminText = [
        "📩 Новая заявка БСС — контакт клиента",
        "Клиент: " + identity,
        "Имя из контакта: " + (contactName || "не указано"),
        "Телефон: " + phone,
        "Контакт отправлен самим пользователем: " + (ownContact ? "да" : "не подтверждено"),
        "Чат: " + chatId,
        "",
        "Ожидаем описание объекта следующим сообщением.",
      ].join("\n");
      const sent = await sendAdmin(token, adminText, chatId);
      await telegram("sendMessage", token, {
        chat_id: chatId,
        text: sent
          ? "Контакт получен. Теперь отправьте одним сообщением адрес или город объекта, примерную площадь и описание необходимых работ. Если есть фотографии, отправьте их следующим сообщением."
          : "Контакт получен. Бот ещё не подключён к личному чату владельца. Напишите /whoami и сохраните свой Telegram ID для настройки.",
        reply_markup: { remove_keyboard: true },
      });
    } else if (message.photo?.length) {
      const photo = message.photo[message.photo.length - 1];
      const caption = "📷 Фото от клиента\n" + identity + "\nChat ID: " + chatId;
      const adminId = process.env.ADMIN_CHAT_ID;
      if (adminId) {
        await telegram("sendPhoto", token, { chat_id: adminId, photo: photo.file_id, caption });
        await telegram("sendMessage", token, { chat_id: chatId, text: "Фото передано специалисту БСС." });
      } else {
        await telegram("sendMessage", token, { chat_id: chatId, text: "Фото получено. Уведомления владельцу ещё не подключены." });
      }
    } else if (message.text && !message.text.startsWith("/")) {
      const adminText = ["📝 Сообщение от клиента БСС", "Клиент: " + identity, "Chat ID: " + chatId, "", message.text].join("\n");
      const sent = await sendAdmin(token, adminText, chatId);
      if (sent) {
        await telegram("sendMessage", token, { chat_id: chatId, text: "Спасибо! Информация передана специалисту БСС. Мы свяжемся с вами.", reply_markup: mainMenu });
      }
    }

    res.status(200).json({ ok: true });
  } catch (error) {
    console.error("BSS Telegram webhook error:", error);
    res.status(200).json({ ok: true });
  }
}
