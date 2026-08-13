import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import bcrypt from "bcrypt";
import dotenv from "dotenv";

dotenv.config();

async function run() {
  const connection = await mysql.createConnection(process.env.DATABASE_URL);
  const db = drizzle(connection);

  const passwordHash = await bcrypt.hash("Da12ni23", 10);
  console.log("Generated hash:", passwordHash);

  await connection.execute(
    "UPDATE admin_credentials SET login = ?, email = ?, passwordHash = ? WHERE userId = ?",
    ["daniel", "danieldasilvasanders@gmail.com", passwordHash, 1]
  );

  // Garantir que a tabela tenha também uma linha para email como login
  const [rows] = await connection.execute("SELECT * FROM admin_credentials WHERE userId = 1");
  console.log("Updated admin_credentials:", rows);

  await connection.end();
}

run().catch(console.error);
