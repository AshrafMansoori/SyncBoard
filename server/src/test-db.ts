
import "dotenv/config";
import prisma from "./config/prisma.js";

async function testDatabaseConnection() {
  try {
    await prisma.$connect();

    console.log("PostgreSQL connected successfully through Prisma!");
  } catch (error) {
    console.error("Database connection failed:", error);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

testDatabaseConnection();
