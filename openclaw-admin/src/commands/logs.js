const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { query } = require('../database/init');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('logs')
    .setDescription('查看学员连接日志')
    .addStringOption(option =>
      option.setName('student_id')
        .setDescription('学员ID（可选，不填则显示所有）')
        .setRequired(false)
    )
    .addIntegerOption(option =>
      option.setName('limit')
        .setDescription('显示条数（默认10）')
        .setRequired(false)
    ),

  async execute(interaction) {
    const studentId = interaction.options.getString('student_id');
    const limit = interaction.options.getInteger('limit') || 10;

    let logs;
    if (studentId) {
      logs = query(`
        SELECT * FROM connection_logs
        WHERE student_id = ?
        ORDER BY created_at DESC
        LIMIT ?
      `, [studentId, limit]);
    } else {
      logs = query(`
        SELECT * FROM connection_logs
        ORDER BY created_at DESC
        LIMIT ?
      `, [limit]);
    }

    if (logs.length === 0) {
      await interaction.reply('📭 暂无日志记录');
      return;
    }

    const embed = new EmbedBuilder()
      .setTitle(`📜 连接日志${studentId ? ` - ${studentId}` : ''}`)
      .setColor(0x5865F2)
      .setTimestamp();

    const logText = logs.map(log => {
      const icon = log.event_type === 'login' ? '🟢' : 
                   log.event_type === 'logout' ? '🔴' : '🔌';
      return `${icon} **${log.student_id}** - ${log.event_type}${log.frp_port ? ` (端口: ${log.frp_port})` : ''}\n` +
             `   ${log.created_at}`;
    }).join('\n\n');

    embed.setDescription(logText);

    await interaction.reply({ embeds: [embed] });
  }
};
