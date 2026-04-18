import axios from "axios";
import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API Route: Send WhatsApp Notification
  app.post("/api/notify", async (req, res) => {
    const { name, nim, time, phone } = req.body;
    const token = process.env.FONNTE_TOKEN;

    if (!name || !nim || !time || !phone) {
      return res.status(400).json({ error: "Missing required fields" });
    }

    console.log(`[WHATSAPP NOTIFICATION] Preparing message for ${phone}...`);

    if (!token) {
      console.error("[WHATSAPP NOTIFICATION] Error: FONNTE_TOKEN is not set.");
      return res.status(500).json({ 
        success: false, 
        message: "FONNTE_TOKEN environment variable is missing" 
      });
    }

    try {
      // Integration with Fonnte API
      // Note: phone should be in international format (e.g., 628123...)
      const message = `*ABSENSI BERHASIL*\n\nNAMA: ${name}\nNIM: ${nim}\nHadir pada pukul: ${time} WIB.\n\nMahasiswa terpantau sudah berada di lingkungan kampus.`;
      
      const response = await axios.post('https://api.fonnte.com/send', {
        target: phone,
        message: message
      }, {
        headers: {
          'Authorization': token
        }
      });

      console.log(`[WHATSAPP NOTIFICATION] Fonnte response:`, response.data);

      return res.json({ 
        success: true, 
        message: "Notification sent via Fonnte",
        fonnteResponse: response.data
      });
    } catch (error: any) {
      console.error(`[WHATSAPP NOTIFICATION] Error sending via Fonnte:`, error.response?.data || error.message);
      return res.status(500).json({ 
        success: false, 
        message: "Failed to send notification via Fonnte API",
        error: error.message 
      });
    }
  });

  // API Route: Health check
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { 
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true'
      },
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
    console.log(`Face-Attend AI Server running on http://localhost:${PORT}`);
  });
}

startServer();
