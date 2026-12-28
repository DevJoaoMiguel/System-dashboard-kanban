require('dotenv').config();
const mysql = require('mysql2/promise');
const { Client } = require('pg');

const tables = [
  'User',
  'Board',
  'Setting',
  'PlannerItem',
  'PlannerOccurrence',
  'Column',
  'Idea',
  'Task',
  'Comment',
  'Activity'
];

function getMysqlConfig(connectionString) {
  const url = new URL(connectionString);
  return {
    host: url.hostname,
    port: Number(url.port || 3306),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: decodeURIComponent(url.pathname.replace(/^\//, '')),
    timezone: 'Z',
    connectTimeout: 10000
  };
}

async function main() {
  const sourceUrl = process.env.SOURCE_DATABASE_URL;
  const targetUrl = process.env.DIRECT_URL || process.env.DATABASE_URL;
  if (!sourceUrl || !targetUrl) {
    throw new Error('Defina SOURCE_DATABASE_URL (MySQL antigo) e DIRECT_URL (Supabase) no .env.');
  }

  const source = await mysql.createConnection(getMysqlConfig(sourceUrl));
  const target = new Client({ connectionString: targetUrl, connectionTimeoutMillis: 10000 });

  try {
    await target.connect();

    for (const table of tables) {
      const { rows } = await target.query(`SELECT COUNT(*)::int AS count FROM "${table}"`);
      if (rows[0].count !== 0) {
        throw new Error(`A tabela ${table} no Supabase não está vazia. A cópia foi cancelada para evitar duplicação.`);
      }
    }

    await target.query('BEGIN');
    const counts = [];
    for (const table of tables) {
      const [rows] = await source.query(`SELECT * FROM \`${table}\``);
      if (rows.length === 0) {
        counts.push(`${table}: 0`);
        continue;
      }

      const columns = Object.keys(rows[0]);
      const quotedColumns = columns.map(column => `"${column}"`).join(', ');
      const placeholders = columns.map((_, index) => `$${index + 1}`).join(', ');
      const insert = `INSERT INTO "${table}" (${quotedColumns}) VALUES (${placeholders})`;
      for (const row of rows) {
        await target.query(insert, columns.map(column => row[column]));
      }
      counts.push(`${table}: ${rows.length}`);
    }

    for (const table of tables.filter(name => name !== 'Session')) {
      if (table === 'User' || table === 'Board' || table === 'Setting' || table === 'PlannerItem' || table === 'PlannerOccurrence' || table === 'Column' || table === 'Idea' || table === 'Task' || table === 'Comment' || table === 'Activity') {
        await target.query(`SELECT setval(pg_get_serial_sequence('"${table}"', 'id'), COALESCE(MAX("id"), 1), MAX("id") IS NOT NULL) FROM "${table}"`);
      }
    }

    await target.query('COMMIT');
    console.log(`Cópia concluída do MySQL para o Supabase: ${counts.join(', ')}`);
    console.log('Sessões de login não são copiadas; todos precisarão entrar novamente.');
  } catch (error) {
    try { await target.query('ROLLBACK'); } catch {}
    throw error;
  } finally {
    await source.end();
    await target.end();
  }
}

main().catch(error => {
  console.error(`Falha na cópia: ${error.message}`);
  process.exitCode = 1;
});
