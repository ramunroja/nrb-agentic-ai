
import mysql from 'mysql2/promise';
import dotenv from 'dotenv';

dotenv.config();

export const db = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'nrb_agentic_ai_db',

  waitForConnections: true,
  connectionLimit: Number(process.env.DB_CONNECTION_LIMIT || 10),
  queueLimit: 0,
  charset: 'utf8mb4',

  // Local development only. Use verified TLS in production.
  allowPublicKeyRetrieval: true
});

export async function testDatabaseConnection(): Promise<void> {
  const connection = await db.getConnection();

  try {
    const [rows] = await connection.query(
      'SELECT DATABASE() AS databaseName, VERSION() AS version'
    );

    console.log('MySQL connected successfully:', rows);
  } finally {
    connection.release();
  }
}

