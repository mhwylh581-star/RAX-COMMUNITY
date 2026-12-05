
const {
  Client,
  GatewayIntentBits,
  EmbedBuilder
} = require("discord.js");

const fs = require("fs");

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent
  ]
});

const PREFIX = "!";
const FILE = "./database.json";

const companies = {
  AAPL: { name: "Apple", price: 180 },
  MSFT: { name: "Microsoft", price: 420 },
  GOOG: { name: "Google", price: 170 },
  AMZN: { name: "Amazon", price: 190 },
  TSLA: { name: "Tesla", price: 250 },
  NVDA: { name: "NVIDIA", price: 140 },
  META: { name: "Meta", price: 600 },
  NFLX: { name: "Netflix", price: 900 },
  KO: { name: "Coca-Cola", price: 70 },
  SSNLF: { name: "Samsung", price: 55 }
};

let data = {
  users: {},
  prices: {}
};

if (fs.existsSync(FILE)) {
  try {
    data = JSON.parse(fs.readFileSync(FILE, "utf8"));
  } catch {
    console.log("Database error");
  }
}

data.users ||= {};
data.prices ||= {};

for (const [symbol, company] of Object.entries(companies)) {
  data.prices[symbol] ||= company.price;
}

function save() {
  fs.writeFileSync(FILE, JSON.stringify(data, null, 2));
}

function getUser(id) {
  if (!data.users[id]) {
    data.users[id] = {
      balance: 1000,
      daily: 0,
      stocks: {},
      stolen: 0,
      protectedUntil: 0,
      lastRob: 0
    };
  }

  const user = data.users[id];
  user.stocks ||= {};
  user.stolen ||= 0;
  user.protectedUntil ||= 0;
  user.lastRob ||= 0;

  return user;
}

function money(amount) {
  return "$" + Math.floor(amount).toLocaleString("en-US");
}

function embed(title, description) {
  return new EmbedBuilder()
    .setColor("#5865F2")
    .setTitle(title)
    .setDescription(description)
    .setFooter({ text: "RAX COMMUNITY" })
    .setTimestamp();
}

function portfolioValue(user) {
  let total = 0;

  for (const [symbol, quantity] of Object.entries(user.stocks)) {
    total += (data.prices[symbol] || 0) * quantity;
  }

  return total;
}

client.once("ready", () => {
  console.log(`RAX COMMUNITY ONLINE: ${client.user.tag}`);
  save();
});

// تحديث أسعار البورصة كل 5 دقائق
setInterval(() => {
  for (const symbol of Object.keys(companies)) {
    const change = (Math.random() * 0.10) - 0.05;
    const oldPrice = data.prices[symbol];

    data.prices[symbol] = Math.max(
      1,
      Math.round(oldPrice * (1 + change) * 100) / 100
    );
  }

  save();
  console.log("Stock market updated!");
}, 5 * 60 * 1000);

client.on("messageCreate", async message => {
  if (message.author.bot || !message.guild) return;
  if (!message.content.startsWith(PREFIX)) return;

  const args = message.content.slice(PREFIX.length).trim().split(/ +/);
  const command = args.shift()?.toLowerCase();

  const user = getUser(message.author.id);

  // الرصيد
  if (command === "رصيدي") {
    return message.reply({
      embeds: [
        embed("💵 BANK BALANCE",
          `رصيدك: **${money(user.balance)}**`)
      ]
    });
  }

  // المكافأة اليومية
  if (command === "يومي") {
    if (Date.now() - user.daily < 86400000) {
      return message.reply("⏳ استلمت مكافأتك اليومية بالفعل.");
    }

    user.balance += 500;
    user.daily = Date.now();
    save();

    return message.reply("🎁 استلمت مكافأتك اليومية: **$500**");
  }

  // التحويل
  if (command === "تحويل") {
    const target = message.mentions.users.first();
    const amount = Number(args[1]);

    if (!target || target.bot || target.id === message.author.id)
      return message.reply("❌ منشن عضو صحيح.");

    if (!Number.isSafeInteger(amount) || amount <= 0)
      return message.reply("❌ اكتب مبلغ صحيح.");

    if (user.balance < amount)
      return message.reply("❌ رصيدك غير كافٍ.");

    user.balance -= amount;
    getUser(target.id).balance += amount;
    save();

    return message.reply(`✅ حولت ${money(amount)} إلى ${target.username}`);
  }

  // عرض البورصة
  if (command === "بورصة") {
    const list = Object.entries(companies).map(([symbol, company]) => {
      return `**${company.name}** (${symbol})\n💵 ${money(data.prices[symbol])}`;
    }).join("\n\n");

    return message.reply({
      embeds: [embed("📈 RAX STOCK EXCHANGE", list)]
    });
  }

  // شراء الأسهم
  if (command === "شراء") {
    const symbol = (args[0] || "").toUpperCase();
    const quantity = Number(args[1]);

    if (!companies[symbol])
      return message.reply("❌ الشركة غير موجودة. استخدم !بورصة");

    if (!Number.isSafeInteger(quantity) || quantity <= 0 || quantity > 100000)
      return message.reply("❌ اكتب عدد أسهم صحيح.");

    const price = data.prices[symbol];
    const cost = price * quantity;

    if (!Number.isSafeInteger(Math.round(cost)) && !Number.isFinite(cost))
      return message.reply("❌ المبلغ غير صالح.");

    if (user.balance < cost)
      return message.reply("❌ رصيدك لا يكفي لشراء الأسهم.");

    user.balance -= cost;
    user.stocks[symbol] = (user.stocks[symbol] || 0) + quantity;

    save();

    return message.reply({
      embeds: [
        embed("📈 STOCK PURCHASE",
          `اشتريت **${quantity}** سهم من **${companies[symbol].name}**\n` +
          `💵 التكلفة: **${money(cost)}**`)
      ]
    });
  }

  // بيع الأسهم
  if (command === "بيع") {
    const symbol = (args[0] || "").toUpperCase();
    const quantity = Number(args[1]);

    if (!companies[symbol])
      return message.reply("❌ الشركة غير موجودة.");

    if (!Number.isSafeInteger(quantity) || quantity <= 0)
      return message.reply("❌ اكتب عدد أسهم صحيح.");

    if ((user.stocks[symbol] || 0) < quantity)
      return message.reply("❌ لا تملك هذا العدد من الأسهم.");

    const earnings = data.prices[symbol] * quantity;

    user.stocks[symbol] -= quantity;
    user.balance += earnings;

    save();

    return message.reply({
      embeds: [
        embed("📉 STOCK SOLD",
          `بعت **${quantity}** سهم من **${companies[symbol].name}**\n` +
          `💵 حصلت على: **${money(earnings)}**`)
      ]
    });
  }

  // المحفظة
  if (command === "محفظتي") {
    const stocks = Object.entries(user.stocks)
      .filter(([symbol, quantity]) => quantity > 0)
      .map(([symbol, quantity]) =>
        `**${companies[symbol].name}**: ${quantity} سهم — ${money(quantity * data.prices[symbol])}`
      );

    return message.reply({
      embeds: [
        embed("💼 MY PORTFOLIO",
          `💵 رصيد البنك: ${money(user.balance)}\n` +
          `📊 قيمة الأسهم: ${money(portfolioValue(user))}\n\n` +
          (stocks.join("\n") || "لا تمتلك أسهماً حالياً."))
      ]
    });
  }

  // توب التداول
  if (command === "توب تداول") {
    const ranking = Object.entries(data.users)
      .map(([id, u]) => ({
        id,
        value: portfolioValue(u)
      }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 10);

    const result = ranking.map((u, i) =>
      `**${i + 1}.** <@${u.id}> — ${money(u.value)}`
    ).join("\n");

    return message.reply({
      embeds: [embed("🏆 TOP TRADERS", result || "لا يوجد مستثمرون بعد.")]
    });
  }

  // توب الأغنياء
  if (command === "توب") {
    const ranking = Object.entries(data.users)
      .map(([id, u]) => ({
        id,
        value: u.balance + portfolioValue(u)
      }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 10);

    const result = ranking.map((u, i) =>
      `**${i + 1}.** <@${u.id}> — ${money(u.value)}`
    ).join("\n");

    return message.reply({
      embeds: [embed("👑 RAX RICHEST MEMBERS", result || "لا يوجد أعضاء بعد.")]
    });
  }

  // النهب
  if (command === "نهب") {
    const target = message.mentions.users.first();

    if (!target || target.bot || target.id === message.author.id)
      return message.reply("❌ منشن عضو صحيح.");

    const victim = getUser(target.id);

    if (Date.now() - user.lastRob < 3600000)
      return message.reply("⏳ لازم تستنى ساعة بين كل محاولة نهب.");

    if (Date.now() < victim.protectedUntil)
      return message.reply("🛡️ العضو عنده حماية من النهب.");

    if (victim.balance < 100)
      return message.reply("❌ العضو رصيده قليل جداً.");

    user.lastRob = Date.now();

    if (Math.random() < 0.5) {
      const amount = Math.min(
        Math.floor(victim.balance * (0.05 + Math.random() * 0.15)),
        1000
      );

      victim.balance -= amount;
      user.balance += amount;
      user.stolen += amount;

      save();

      return message.reply({
        embeds: [
          embed("🥷 SUCCESSFUL ROBBERY",
            `نجحت عملية النهب!\nسرقت **${money(amount)}** من ${target.username}`)
        ]
      });
    }

    const fine = Math.min(200, user.balance);
    user.balance -= fine;

    save();

    return message.reply({
      embeds: [
        embed("🚨 ROBBERY FAILED",
          `فشلت عملية النهب!\nتم تغريمك **${money(fine)}**`)
      ]
    });
  }

  // شراء الحماية
  if (command === "حماية") {
    if (Date.now() < user.protectedUntil)
      return message.reply("🛡️ الحماية مفعلة بالفعل.");

    if (user.balance < 300)
      return message.reply("❌ تحتاج إلى $300 لشراء الحماية.");

    user.balance -= 300;
    user.protectedUntil = Date.now() + 86400000;

    save();

    return message.reply("🛡️ اشتريت حماية لمدة 24 ساعة مقابل $300.");
  }

  // لعبة التخمين
  if (command === "تخمين") {
    const guess = Number(args[0]);

    if (!Number.isInteger(guess) || guess < 1 || guess > 5)
      return message.reply("🎮 استخدم !تخمين رقم من 1 إلى 5.");

    const number = Math.floor(Math.random() * 5) + 1;

    if (guess === number) {
      user.balance += 100;
      save();
      return message.reply("🎉 كسبت $100!");
    }

    return message.reply("❌ حظ أوفر! الرقم الصحيح كان " + number);
  }

  // المساعدة
  if (command === "مساعدة") {
    return message.reply({
      embeds: [
        embed("💎 RAX COMMUNITY COMMANDS",
          "**💵 البنك**\n" +
          "`!رصيدي` `!يومي` `!تحويل @عضو مبلغ`\n\n" +
          "**📈 البورصة**\n" +
          "`!بورصة` `!شراء AAPL 2` `!بيع AAPL 1`\n" +
          "`!محفظتي` `!توب تداول`\n\n" +
          "**🥷 النهب**\n" +
          "`!نهب @عضو` `!حماية`\n\n" +
          "**🏆 التوبات والألعاب**\n" +
          "`!توب` `!تخمين 3`")
      ]
    });
  }

});

client.login(process.env.DISCORD_TOKEN);
    
