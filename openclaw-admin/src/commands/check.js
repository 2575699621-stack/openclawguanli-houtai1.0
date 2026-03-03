const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { get, query } = require('../database/init');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('check')
    .setDescription('检查特定学员详细信息')
    .addStringOption(option =>
      option.setName('student_id')
        .setDescription('学员ID')
        .setRequired(true)
    ),

  async execute(interaction) {
    const studentId = interaction.options.getString('student_id');

    const student = get(`
      SELECT * FROM students WHERE student_id = ?
    `, [studentId]);

    if (!student) {
      await interaction.reply(`❌ 未找到学员: ${studentId}`);
      return;
    }

    const recentLogs = query(`
      SELECT event_type, frp_port, created_at
      FROM connection_logs
      WHERE student_id = ?
      ORDER BY created_at DESC
      LIMIT 5
    `, [studentId]);

    const embed = new EmbedBuilder()
      .setTitle(`🔍 学员详情: ${studentId}`)
      .setColor(student.status === 'online' ? 0x57F287 : 0x99AAB5)
      .addFields(
        { name: '状态', value: student.status === 'online' ? '🟢 在线' : '⚫ 离线', inline: true },
        { name: 'frp 端口', value: student.frp_port?.toString() || 'N/A', inline: true },
        { name: 'SSH 端口', value: student.ssh_port?.toString() || '22', inline: true },
        { name: '用户名', value: student.username || 'N/A', inline: true },
        { name: '系统', value: student.system || 'N/A', inline: true },
        { name: 'OpenClaw', value: student.openclaw_version || 'N/A', inline: true },
        { name: '最后在线', value: student.last_seen || 'N/A', inline: false }
      )
      .setTimestamp();

    if (recentLogs.length > 0) {
      const logText = recentLogs.map(log =>
        `${log.event_type} - ${log.created_at}${log.frp_port ? ` (端口: ${log.frp_port})` : ''}`
      ).join('\n');
      embed.addFields({ name: '最近活动', value: logText });
    }

    await interaction.reply({ embeds: [embed] });
  }
};
