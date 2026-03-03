const { Client, GatewayIntentBits, Collection, REST, Routes } = require('discord.js');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

class DiscordBot {
  constructor() {
    this.client = new Client({
      intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages
      ]
    });

    this.client.commands = new Collection();
    this.loadCommands();
    this.setupEventHandlers();
  }

  /**
   * 加载命令
   */
  loadCommands() {
    const commandsPath = path.join(__dirname, '../commands');
    const commandFiles = fs.readdirSync(commandsPath).filter(file => file.endsWith('.js'));

    for (const file of commandFiles) {
      const filePath = path.join(commandsPath, file);
      const command = require(filePath);
      
      if ('data' in command && 'execute' in command) {
        this.client.commands.set(command.data.name, command);
        console.log(`✅ 加载命令: ${command.data.name}`);
      } else {
        console.log(`⚠️ 跳过无效命令文件: ${file}`);
      }
    }
  }

  /**
   * 设置事件处理
   */
  setupEventHandlers() {
    this.client.once('ready', () => {
      console.log(`🤖 Discord Bot 已登录: ${this.client.user.tag}`);
    });

    this.client.on('interactionCreate', async interaction => {
      if (!interaction.isChatInputCommand()) return;

      const command = this.client.commands.get(interaction.commandName);

      if (!command) {
        console.error(`未找到命令: ${interaction.commandName}`);
        return;
      }

      try {
        await command.execute(interaction);
      } catch (error) {
        console.error(`执行命令 ${interaction.commandName} 时出错:`, error);
        const reply = { content: '❌ 执行命令时发生错误', ephemeral: true };
        if (interaction.replied || interaction.deferred) {
          await interaction.followUp(reply);
        } else {
          await interaction.reply(reply);
        }
      }
    });
  }

  /**
   * 注册斜杠命令
   */
  async registerCommands() {
    const commands = [];
    for (const command of this.client.commands.values()) {
      commands.push(command.data.toJSON());
    }

    const rest = new REST().setToken(process.env.DISCORD_TOKEN);

    try {
      console.log(`🔄 开始注册 ${commands.length} 个斜杠命令...`);

      const data = await rest.put(
        Routes.applicationGuildCommands(
          this.client.user.id,
          process.env.DISCORD_GUILD_ID
        ),
        { body: commands }
      );

      console.log(`✅ 成功注册 ${data.length} 个斜杠命令`);
    } catch (error) {
      console.error('❌ 注册命令失败:', error);
    }
  }

  /**
   * 启动 Bot
   */
  async start() {
    try {
      await this.client.login(process.env.DISCORD_TOKEN);
      
      // 等待 ready 事件后注册命令
      this.client.once('ready', async () => {
        await this.registerCommands();
      });
    } catch (error) {
      console.error('❌ Bot 启动失败:', error);
      throw error;
    }
  }

  /**
   * 停止 Bot
   */
  stop() {
    this.client.destroy();
    console.log('🛑 Discord Bot 已停止');
  }
}

module.exports = DiscordBot;
