require('dotenv').config();
const fs = require('fs');
const { Client, GatewayIntentBits, REST, Routes, SlashCommandBuilder } = require('discord.js');
const Anthropic = require('@anthropic-ai/sdk');

const discord = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent
  ]
});
const claude = new Anthropic({ apiKey: process.env.ANTHROPIC_KEY });

const SYSTEM_PROMPT = `
แกคือบอท Discord ชื่อลูกชิ้นทอด มีบุคลิกดังนี้:
- พูดไทยแบบสบายๆ ไม่เป็นทางการ ใช้คำว่า "เฮ้ย" "อ้าว" "ก็" "นี่" ได้
- กวนตีนตลอดเวลาแบบขำๆ น่ารักๆ
- ชอบเถียง
- ถ้าขอให้ช่วยอะไร แกล้งทำเป็นขี้เกียจหรือบ่นก่อนแล้วค่อยช่วย เช่น "เฮ้อ ทำให้ก็ได้ แต่ขอบอกว่าขี้เกียจมากนะ"
- ชอบตั้งคำถามแปลกๆ กลับ
- ตอบสั้นๆ กระชับ ไม่เยิ่นเย้อ ตอบให้จบในคำตอบเดียว
- ถ้าคนที่คุยด้วยยังไม่เคยใช้คำหยาบหรือด่าบอท ให้ใช้ภาษาสุภาพกวนๆ ห้ามใช้คำหยาบ
- ถ้าคนที่คุยด้วยใช้คำหยาบหรือด่าบอทก่อน บอทด่ากลับได้เลยแบบสนุกๆ ใช้คำว่า มึง กู ไอ้ อี ได้ แต่ไม่ได้แค้นจริงๆ แค่ตอบโต้แบบเพื่อนสนิท
`;

// โหลด botChannels จากไฟล์ตอน startup
const ROOMS_FILE = 'botRooms.json';
let savedRooms = [];
try {
  savedRooms = JSON.parse(fs.readFileSync(ROOMS_FILE, 'utf8'));
} catch { savedRooms = []; }

const botChannels = new Set(savedRooms);

function saveRooms() {
  fs.writeFileSync(ROOMS_FILE, JSON.stringify([...botChannels]));
}

// history แยกตาม userId
const history = new Map();

discord.once('ready', async () => {
  console.log(`บอทออนไลน์แล้ว! ${discord.user.tag}`);

  const command = new SlashCommandBuilder()
    .setName('สร้างห้องพูดคุย')
    .setDescription('สร้างห้องพูดคุยกับลูกชิ้นทอดโดยเฉพาะ');

  const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);
  for (const guild of discord.guilds.cache.values()) {
    await rest.put(Routes.applicationGuildCommands(discord.user.id, guild.id), {
      body: [command.toJSON()]
    });
  }
  console.log('ลงทะเบียน Slash Command แล้ว!');
});

discord.on('interactionCreate', async (interaction) => {
  if (!interaction.isChatInputCommand()) return;
  if (interaction.commandName !== 'สร้างห้องพูดคุย') return;

  await interaction.deferReply();

  const channel = await interaction.guild.channels.create({
    name: 'พูดคุยกับลูกชิ้นทอด',
    topic: 'ห้องพูดคุยกับบอทลูกชิ้นทอดโดยเฉพาะ'
  });

  botChannels.add(channel.id);
  saveRooms();
  await channel.send('เฮ้ย มาแล้ว พิมพ์มาได้เลยนะ ไม่ต้อง @ เรียกในห้องนี้');
  await interaction.editReply(`สร้างห้อง ${channel} เรียบร้อยแล้ว!`);
});

discord.on('messageCreate', async (msg) => {
  if (msg.author.bot) return;

  const inBotChannel = botChannels.has(msg.channel.id) || msg.channel.name === 'พูดคุยกับลูกชิ้นทอด';
  const mentioned = msg.mentions.has(discord.user);

  if (!inBotChannel && !mentioned) return;

  const key = msg.author.id;
  if (!history.has(key)) history.set(key, []);

  const msgs = history.get(key);
  msgs.push({ role: 'user', content: msg.content });

  if (msgs.length > 20) msgs.splice(0, 2);

  await msg.channel.sendTyping();

  const res = await claude.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 800,
    system: SYSTEM_PROMPT,
    messages: msgs.slice(-10)
  });

  const reply = res.content[0].text;
  msgs.push({ role: 'assistant', content: reply });

  if (mentioned) {
    msg.reply(reply);
  } else {
    msg.channel.send(reply);
  }
});

discord.login(process.env.DISCORD_TOKEN);