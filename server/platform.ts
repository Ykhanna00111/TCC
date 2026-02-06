
export const isReplit = !!process.env.REPL_ID;

export const platform = {
  isReplit,
  env: {
    dbUrl: process.env.DATABASE_URL,
    sessionSecret: process.env.SESSION_SECRET,
    resendApiKey: process.env.RESEND_API_KEY,
    port: process.env.PORT || 5000,
  },
  replit: {
    domains: process.env.REPLIT_DOMAINS,
    identity: process.env.REPL_IDENTITY,
    connectorsHostname: process.env.REPLIT_CONNECTORS_HOSTNAME,
  }
};
