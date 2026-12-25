module.exports = {
  apps: [
    {
      name: "delta-web",
      script: "node_modules/.bin/next",
      args: "start -p 3000",
      cwd: "/opt/delta",
      env: {
        NODE_ENV: "production",
        PORT: 3000,
      },
    },
    {
      name: "senai-bridge",
      script: "node_modules/.bin/tsx",
      args: "index.ts",
      cwd: "/opt/delta/services/senai-bridge",
      env: {
        NODE_ENV: "production",
        BRIDGE_PORT: 3001,
      },
    },
  ],
};
