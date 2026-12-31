import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";
import fs from "node:fs/promises";
import path from "node:path";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");

  const workerPath = path.resolve(
    "public/firebase-messaging-sw.js"
  );

  function configureWorker(source) {
    const keys = [
      "API_KEY",
      "AUTH_DOMAIN",
      "PROJECT_ID",
      "STORAGE_BUCKET",
      "MESSAGING_SENDER_ID",
      "APP_ID",
    ];

    for (const key of keys) {
      const value = env[`VITE_FIREBASE_${key}`];

      if (!value) {
        throw new Error(`Missing Firebase configuration: ${key}`);
      }

      source = source.replaceAll(
        `"__FIREBASE_${key}__"`,
        JSON.stringify(value)
      );
    }

    if (source.includes("__FIREBASE_")) {
      throw new Error("Firebase worker placeholders remain");
    }

    return source;
  }

  return {
    plugins: [
      react(),
      {
        name: "pillsync-firebase-worker",

        configureServer(server) {
          server.middlewares.use(async (req, res, next) => {
            if (
              req.url?.split("?")[0] !==
              "/firebase-messaging-sw.js"
            ) {
              return next();
            }

            try {
              const source = await fs.readFile(
                workerPath,
                "utf8"
              );

              res.setHeader(
                "Content-Type",
                "application/javascript"
              );
              res.end(configureWorker(source));
            } catch (error) {
              res.statusCode = 500;
              res.end(error.message);
            }
          });
        },

        async closeBundle() {
          const source = await fs.readFile(
            workerPath,
            "utf8"
          );

          const output = path.resolve(
            "dist/firebase-messaging-sw.js"
          );

          await fs.mkdir(path.dirname(output), {
            recursive: true,
          });

          await fs.writeFile(
            output,
            configureWorker(source)
          );
        },
      },
    ],
  };
});
