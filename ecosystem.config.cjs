// PM2 process file. Start with: pm2 start ecosystem.config.cjs
module.exports = {
  apps: [{
    name: 'nanma-kyc',
    script: 'node_modules/next/dist/bin/next',
    args: 'start -p 3000 -H 127.0.0.1',
    cwd: __dirname,
    instances: 1, // keep one process: rate limits are kept in memory
    exec_mode: 'fork',
    max_memory_restart: '700M',
    env: { NODE_ENV: 'production' },
  }],
};
