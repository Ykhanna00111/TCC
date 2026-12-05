
export const platform = {
  env: {
    dbUrl: process.env.DATABASE_URL,
    resendApiKey: process.env.RESEND_API_KEY,
    publicAppUrl: process.env.PUBLIC_APP_URL,
    port: process.env.PORT || 5000,
  },
};
