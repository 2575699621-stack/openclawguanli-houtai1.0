const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { query } = require('../database/init');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('status')
    .setDescription('查看所有学员连接状态'),

  async execute(interaction) {
    const students = query(`
      SELECT student_id, name, status, frp_port, last_seen, system, openclaw_version
      FROM students
      ORDER BY status DESC, last_seen DESC
    `);

    if (students.length === 0) {
      await interaction.reply('📭 暂无学员记录');
      return;
    }

    const embed = new EmbedBuilder()
      .setTitle('📊 学员连接状态')
      .setColor(0x5865F2)
      .setTimestamp();

    const onlineStudents = students.filter(s => s.status === 'online');
    const offlineStudents = students.filter(s => s.status === 'offline');

    if (onlineStudents.length > 0) {
      const onlineList = onlineStudents.map(s => 
        `🟢 **${s.student_id}** ${s.name ? `(${s.name})` : ''}\n` +
        `   端口: ${s.frp_port || 'N/A'} | 系统: ${s.system || 'N/A'}`
      ).join('\n\n');
      embed.addFields({ name: `在线 (${onlineStudents.length})`, value: onlineList });
    }

    if (offlineStudents.length > 0) {
      const offlineList = offlineStudents.slice(0, 5).map(s =>
        `⚫ ${s.student_id} ${s.name ? `(${s.name})` : ''} - 最后在线: ${s.last_seen || 'N/A'}`
      ).join('\n');
      embed.addFields({ 
        name: `离线 (${offlineStudents.length})`, 
        value: offlineList + (offlineStudents.length > 5 ? '\n...' : '')
      });
    }

    await interaction.reply({ embeds: [embed] });
  }
};
