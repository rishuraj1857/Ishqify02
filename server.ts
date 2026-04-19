import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import { initializeApp, cert, getApp, getApps } from "firebase-admin/app";
import { getFirestore, Timestamp, FieldValue } from "firebase-admin/firestore";
import fs from "fs";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Initialize Firebase Admin
const firebaseConfig = JSON.parse(fs.readFileSync(path.join(process.cwd(), "firebase-applet-config.json"), "utf8"));

if (!getApps().length) {
  initializeApp({
    projectId: firebaseConfig.projectId,
  });
}

const db = getFirestore();
// Use the specific database ID if provided in config
if (firebaseConfig.firestoreDatabaseId) {
  // Note: In firebase-admin, you typically set the databaseId in the settings or use the default.
  // For multiple databases, you might need a different approach, but usually the default is fine if it matches the project.
}

async function cleanupInactiveMatches() {
  console.log("Starting inactive match cleanup...");
  const SEVEN_DAYS_AGO = new Date();
  SEVEN_DAYS_AGO.setDate(SEVEN_DAYS_AGO.getDate() - 7);
  const threshold = Timestamp.fromDate(SEVEN_DAYS_AGO);

  try {
    // 1. Find inactive users
    const inactiveUsersSnapshot = await db.collection("users")
      .where("lastActive", "<", threshold)
      .get();

    if (inactiveUsersSnapshot.empty) {
      console.log("No inactive users found.");
      return;
    }

    const inactiveUserIds = inactiveUsersSnapshot.docs.map(doc => doc.id);
    console.log(`Found ${inactiveUserIds.length} inactive users.`);

    // 2. Find likes involving these users
    // We need to check both userId and targetId
    const batch = db.batch();
    let count = 0;

    // This is a bit expensive, in a real app we'd optimize this
    // For now, we'll process in chunks if needed, but here we'll just do a simple loop
    for (const userId of inactiveUserIds) {
      const likesAsUser = await db.collection("likes").where("userId", "==", userId).get();
      const likesAsTarget = await db.collection("likes").where("targetId", "==", userId).get();

      likesAsUser.forEach(doc => {
        batch.delete(doc.ref);
        count++;
      });
      likesAsTarget.forEach(doc => {
        batch.delete(doc.ref);
        count++;
      });

      // Commit in batches of 500
      if (count >= 400) {
        await batch.commit();
        console.log(`Deleted ${count} stale likes...`);
        count = 0;
      }
    }

    if (count > 0) {
      await batch.commit();
      console.log(`Cleanup complete. Total stale likes deleted: ${count}`);
    }
  } catch (error) {
    console.error("Cleanup error:", error);
  }
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
    
    // Run cleanup on start
    cleanupInactiveMatches();
    
    // Set up daily cleanup
    setInterval(cleanupInactiveMatches, 24 * 60 * 60 * 1000);
  });
}

startServer();
