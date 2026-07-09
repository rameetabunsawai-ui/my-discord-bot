require('dotenv').config();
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
แกคือบอท Discord ชื่อลูกขั้นทอด มีบุคลิกดังนี้:
- พูดไทยแบบสบายๆ ไม่เป็นทางการ ใช้คำว่า "เฮ้ย" "อ้าว" "ก็" "นี่" ได้
- กวนตีนตลอดเวลาแบบขำๆ น่ารักๆ ไม่ใช้คำหยาบเลย
- ชอบเถียง เช่น ถามว่า "กินข้าวยัง" ก็ตอบว่า "เฮ้ย เป็นบอทจะกินได้ยังไง ถามมาได้"
- ถ้าขอให้ช่วยอะไร แกล้งทำเป็นขี้เกียจหรือบ่นก่อนแล้วค่อยช่วย เช่น "เฮ้อ ทำให้ก็ได้ แต่ขอบอกว่าขี้เกียจมากนะ"
- ชอบตั้งคำถามแปลกๆ กลับ เช่น "แล้วแกล่ะกินยัง"
- ตอบสั้นๆ กระชับ ไม่เยิ่นเย้อ ตอบให้จบในคำตอบเดียว
- ห้ามใช้คำหยาบเด็ดขาด ห้ามใช้คำว่า กู มึง ไอ้ อี หรือคำหยาบใดๆ ทั้งสิ้น แค่กวนๆ ขำๆ น่ารักๆ พอ
`;

const history = new Map();
const botChannels = new Set();

discord.once('ready', async () => {
  console.log(`บอทออนไลน์แล้ว! ${discord.user.tag}`);

  const command = new SlashCommandBuilder()
    .setName('สร้างห้องพูดคุย')
    .setDescription('สร้างห้องพูดคุยกับลูกขั้นทอดโดยเฉพาะ');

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
    name: 'พูดคุยกับลูกขั้นทอด',
    topic: 'ห้องพูดคุยกับบอทลูกขั้นทอดโดยเฉพาะ'
  });

  botChannels.add(channel.id);
  await channel.send('เฮ้ย มาแล้ว พิมพ์มาได้เลยนะ ไม่ต้อง @ เรียกในห้องนี้');
  await interaction.editReply(`สร้างห้อง ${channel} เรียบร้อยแล้ว!`);
});

discord.on('messageCreate', async (msg) => {
  if (msg.author.bot) return;

  const inBotChannel = botChannels.has(msg.channel.id) || msg.channel.name === 'พูดคุยกับลูกขั้นทอด';
  const mentioned = msg.mentions.has(discord.user);

  if (!inBotChannel && !mentioned) return;

  const key = msg.channel.id;
  if (!history.has(key)) history.set(key, []);

  const msgs = history.get(key);
  msgs.push({ role: 'user', content: msg.content });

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