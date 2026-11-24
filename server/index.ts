import express, { type Request, Response, NextFunction } from "express";
import { registerRoutes } from "./routes";
import { serveStatic } from "./static";
import { log } from "./log";
import { platform } from "./platform";
import { createSessionMiddleware } from "./session";
import { cleanupExpiredAuthState } from "./otp";
import { pool } from "./db";
import { purgeExpiredOpportunityApplications } from "./opportunity-storage";

const app = express();
app.set("trust proxy", 1);
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: false, limit: "1mb" }));
app.use(createSessionMiddleware());

app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;

  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      log(`${req.method} ${path} ${res.statusCode} in ${duration}ms`);
    }
  });

  next();
});

(async () => {
  const server = await registerRoutes(app);

  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    const status = err.status || err.statusCode || 500;
    const message = status < 500 ? err.message : "Internal Server Error";

    console.error("Unhandled request error", {
      status,
      errorName: err instanceof Error ? err.name : "UnknownError",
    });
    if (!res.headersSent) {
      res.status(status).json({ message });
    }
  });

  if (pool) {
    const cleanupTimer = setInterval(() => {
      void cleanupExpiredAuthState().catch((error: unknown) => {
        console.error("Expired authentication state cleanup failed", {
          errorName: error instanceof Error ? error.name : "UnknownError",
        });
      });
    }, 60 * 1000);
    cleanupTimer.unref();

    const applicationRetentionTimer = setInterval(() => {
      void purgeExpiredOpportunityApplications().catch((error: unknown) => {
        console.error("Expired opportunity application cleanup failed", {
          errorName: error instanceof Error ? error.name : "UnknownError",
        });
      });
    }, 60 * 60 * 1000);
    applicationRetentionTimer.unref();
  }

  // importantly only setup vite in development and after
  // setting up all the other routes so the catch-all route
  // doesn't interfere with the other routes
  if (app.get("env") === "development") {
    const viteModulePath = "./vite";
    const { setupVite } = await import(viteModulePath);
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  const port = platform.env.port;
  server.listen({
    port,
    host: "0.0.0.0",
    reusePort: true,
  }, () => {
    log(`serving on port ${port}`);
  });
})();
