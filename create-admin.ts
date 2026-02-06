
import { Pool } from "pg";
import bcrypt from "bcryptjs";
import { crypto } from "node:crypto";

// This script will create an admin user in your database
// Run it with: npx tsx create-admin.ts

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

async function createAdmin() {
  const username = "owner_app";
  const password = "Gamerzone@11";
  const email = "metainfinium@gmail.com";
  
  try {
    console.log(`Attempting to create admin user: ${username}...`);
    const hashedPassword = await bcrypt.hash(password, 10);
    const userId = crypto.randomUUID();
    
    // Check if user exists
    const check = await pool.query("SELECT id FROM users WHERE username = $1", [username]);
    
    if (check.rows.length > 0) {
      console.log("User already exists. Updating credentials and setting role to admin...");
      await pool.query(
        "UPDATE users SET password = $1, email = $2, role = $3, first_name = $4, last_name = $5 WHERE username = $6",
        [hashedPassword, email, "admin", "App", "Owner", username]
      );
    } else {
      console.log("Creating new admin user...");
      await pool.query(
        "INSERT INTO users (id, username, password, email, first_name, last_name, role) VALUES ($1, $2, $3, $4, $5, $6, $7)",
        [userId, username, hashedPassword, email, "App", "Owner", "admin"]
      );
    }
    
    console.log("Success! Admin user is ready.");
    const verify = await pool.query("SELECT id, username, email, role FROM users WHERE username = $1", [username]);
    console.log("Verified User:", verify.rows[0]);
    
  } catch (error) {
    console.error("Failed to create admin:", error.message);
  } finally {
    await pool.end();
  }
}

createAdmin();
